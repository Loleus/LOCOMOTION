#!/usr/bin/env python3
"""Trace the embedded [I] PRG bootstrap through its raster intro path.

This starts at the BASIC SYS target ($0803), not at a post-depack snapshot.
It models a zero-filled 64KB RAM image plus the original PRG, PAL scanline
timing, the ROM's $FF48 IRQ dispatcher, and the source-verified $FEBC
PREND/RTI epilogue used by this handler. It is still not a full KERNAL/CIA/
disk/power-on environment, so it cannot claim a complete authentic boot.
Pass an optional instruction budget (default: 5,000,000) to extend the trace.
"""
from __future__ import annotations

import collections
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from c64_raster_machine import C64RasterCPU

PRG = ROOT / 'prg/LOCOMOTION   [I].PRG'


class BootTraceCPU(C64RasterCPU):
    def __init__(self, memory: bytes):
        super().__init__(memory)
        self.reads = collections.Counter()
        self.io_reads = collections.Counter()
        self.io_access_pc_reads = collections.Counter()
        self.io_write_values = collections.Counter()
        self.ram_reads = collections.Counter()
        self.ram_writes = collections.Counter()
        self.access_pc_reads = collections.Counter()
        self.access_pc_writes = collections.Counter()
        self.current_pc = 0
        self.timing_probe = False
        self.events: list[tuple[int, int, int, int, int]] = []
        self.checkpoint_counts = collections.Counter()
        self.interrupts: list[tuple[int, int, int, int, int]] = []
        self.irq_returns: list[tuple[int, int, int, int, int]] = []
        self.irq_flag_edges: list[tuple[int, int, int, int, int]] = []
        self.vic_writes: list[tuple[int, int, int, int, int]] = []

    @staticmethod
    def is_ram_read(port: int, address: int) -> bool:
        if 0xD000 <= address < 0xE000:
            return not (bool(port & 3) and bool(port & 4)) and not (bool(port & 3) and not bool(port & 4))
        if 0xA000 <= address < 0xC000:
            return not (port & 1 and port & 2)
        if 0xE000 <= address:
            return not (port & 2)
        return True

    def rd(self, address: int) -> int:
        address &= 0xFFFF
        if self.timing_probe:
            return super().rd(address)
        self.reads[address] += 1
        io_visible = bool((self.mem[1] & 3) and (self.mem[1] & 4))
        if 0xD000 <= address < 0xE000 and io_visible:
            self.io_reads[address] += 1
            if self.current_pc:
                self.io_access_pc_reads[(self.current_pc, address)] += 1
        if self.is_ram_read(self.mem[1], address):
            self.ram_reads[address] += 1
            if self.current_pc:
                self.access_pc_reads[(self.current_pc, self.mem[1], address)] += 1
        return super().rd(address)

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        io_visible = bool((self.mem[1] & 3) and (self.mem[1] & 4))
        if 0xD000 <= address < 0xE000 and io_visible:
            if address in (0xDC00, 0xDC01) and self.current_pc:
                self.io_write_values[(self.current_pc, address, value & 0xFF)] += 1
            if address in (0xD011, 0xD012, 0xD016, 0xD018, 0xD019, 0xD020, 0xD021, 0xD022, 0xD023):
                self.vic_writes.append((self.current_pc, address, value & 0xFF, self.raster, self.frame))
        else:
            self.ram_writes[address] += 1
            if self.current_pc:
                self.access_pc_writes[(self.current_pc, self.mem[1], address)] += 1
        super().wr(address, value)

    def _instruction_cycles(self, opcode: int, pc: int) -> int:
        # The timing model rereads operands to calculate penalties; these are
        # emulator bookkeeping, not additional C64 bus accesses.
        self.timing_probe = True
        try:
            return super()._instruction_cycles(opcode, pc)
        finally:
            self.timing_probe = False

    def _interrupt(self) -> None:
        self.interrupts.append((self.cycles, self.raster, self.frame, self.PC, self.mem[1]))
        super()._interrupt()

    def step(self) -> None:
        checkpoint_pcs = (0x0803, 0x0707, 0x080B, 0x0C00, 0x0C60, 0x0C63,
                          0x9EA8, 0x9EDE, 0x9F88, 0x6885)
        if self.PC in checkpoint_pcs:
            self.checkpoint_counts[self.PC] += 1
            quota = 2 if self.PC == 0x080B else 1
            if self.checkpoint_counts[self.PC] <= quota:
                source = self.mem[0xFC] | self.mem[0xFD] << 8
                destination = self.mem[0xFE] | self.mem[0xFF] << 8
                self.events.append((self.PC, self.mem[1], self.irq_count, source, destination))

        # The only NMOS illegal opcode observed so far is $EB, the SBC-immediate
        # synonym. Substitute the documented opcode for this one instruction;
        # retain the PRG byte and otherwise execute the existing CPU semantics.
        pc = self.PC
        self.current_pc = pc
        old_opcode = None
        if super().rd(pc) == 0xEB:
            old_opcode = self.mem[pc]
            self.mem[pc] = 0xE9
        i_before = self.I
        returns_before = len(self.irq_stack_checks)
        try:
            super().step()
        finally:
            if old_opcode is not None:
                self.mem[pc] = old_opcode
        if len(self.irq_stack_checks) > returns_before:
            self.irq_returns.append((self.cycles, self.raster, self.frame, self.PC, self.SP))
        if self.irq_count and self.I != i_before:
            self.irq_flag_edges.append((pc, i_before, self.I, self.SP, self.raster))


def make_machine() -> BootTraceCPU:
    blob = PRG.read_bytes()
    load = blob[0] | blob[1] << 8
    memory = bytearray(0x10000)
    memory[load:load + len(blob) - 2] = blob[2:]
    cpu = BootTraceCPU(memory)
    # Approximate BASIC SYS entry: SYS 2051 enters $0803 with V clear.
    # The BASIC/KERNAL stack frame and power-on RAM pattern are not present.
    cpu.mem[1] = 0x37
    cpu.PC = 0x0803
    cpu.SP = 0xFF
    cpu.V = 0

    # Source-verified KERNAL ROM fragments. $FF48 saves A/X/Y, checks the
    # stacked B flag, then dispatches through $0314 (IRQ) or $0316 (BRK).
    # The game's no-key IRQ branch jumps to $FEBC, the actual PREND epilogue
    # (PLA/TAY/PLA/TAX/PLA/RTI); it does not return through $EA31.
    cpu.kernal[0x1FFE:0x2000] = bytes((0x48, 0xFF))  # $FFFE -> $FF48
    cpu.kernal[0x1F48:0x1F5B] = bytes.fromhex(
        '48 8a 48 98 48 ba bd 04 01 29 10 f0 03 6c 16 03 6c 14 03'
    )
    cpu.kernal[0x1EBC:0x1EC2] = bytes.fromhex('68 a8 68 aa 68 40')
    return cpu


def main() -> None:
    cpu = make_machine()
    stop_pc = 0x6885
    limit = int(sys.argv[1], 0) if len(sys.argv) > 1 else 5_000_000
    if limit <= 0:
        raise ValueError('instruction budget must be positive')
    stop_reason = 'instruction budget'
    executed = 0
    for step in range(limit):
        # Stop before executing the first observed post-IRQ transition if it
        # occurs; otherwise report the fixed-span endpoint without guessing.
        if cpu.irq_count and cpu.PC == stop_pc:
            stop_reason = f'first post-IRQ ${stop_pc:04X}'
            break
        cpu.step()
        executed = step + 1

    regions = ((0xD000, 0xE000), (0xE000, 0xF000), (0xF000, 0x10000))
    print(f'Embedded PRG SYS trace: {executed:,} instructions, stopped at {stop_reason};')
    print(f'  PC=${cpu.PC:04X}, $01=${cpu.mem[1]:02X}, SP=${cpu.SP:02X}, '
          f'A/X/Y=${cpu.A:02X}/${cpu.X:02X}/${cpu.Y:02X}, '
          f'{cpu.irq_count} IRQ(s), raster={cpu.raster}, frame={cpu.frame}; '
          f'RAM bytes at PC: {cpu.mem[cpu.PC:cpu.PC + 8].hex(" ")}')
    print('  Reached $0803 -> relocated $0707 -> $0C00 boot code -> $0C60 raster wait -> IRQ $0C63.')
    print(f'  $0314 vector=${cpu.mem[0x0314] | cpu.mem[0x0315] << 8:04X}; '
          f'IRQ RTI checks={len(cpu.irq_stack_checks)}, '
          f'balanced={all(ok for _, _, ok in cpu.irq_stack_checks)}.')
    for i, (cycles, line, frame, pc, sp) in enumerate(cpu.irq_returns[:5], 1):
        print(f'  IRQ RTI {i}: cycle={cycles:,}, frame={frame}, line={line}, '
              f'return PC=${pc:04X}, SP=${sp:02X}.')
    mode_pcs = {0x0C80, 0x0C85, 0x0C9C, 0x0CA1, 0x0CA6, 0x0CB8, 0x0CBD}
    mode_writes = [event for event in cpu.vic_writes if event[0] in mode_pcs]
    if mode_writes:
        print('  First [I] raster-screen register writes: ' + ', '.join(
            f'${pc:04X}->${address:04X}=${value:02X}@line{line}'
            for pc, address, value, line, _frame in mode_writes[:20]))
    if cpu.irq_count:
        if not cpu.irq_stack_checks:
            raise AssertionError('IRQ entered but no source epilogue/RTI completed')
        if not all(ok for _, _, ok in cpu.irq_stack_checks):
            raise AssertionError('IRQ RTI did not restore the entry stack pointer')
        wrong_returns = [pc for _, _, _, pc, _ in cpu.irq_returns if pc != 0x0C60]
        if wrong_returns:
            raise AssertionError(f'no-key IRQ returned to unexpected PC ${wrong_returns[0]:04X}, expected $0C60')
    if cpu.interrupts:
        cycles, line, frame, interrupted_pc, port = cpu.interrupts[0]
        print(f'  First raster IRQ: cycle={cycles:,}, frame={frame}, line={line}, '
              f'interrupted PC=${interrupted_pc:04X}, $01=${port:02X}.')
    edge_preview = ', '.join(
        f'${pc:04X} {before}->{after} (SP=${sp:02X}, line={line})'
        for pc, before, after, sp, line in cpu.irq_flag_edges[:12])
    if len(cpu.irq_flag_edges) > 12:
        edge_preview += f', … ({len(cpu.irq_flag_edges)} total transitions)'
    print('  I-flag transitions after IRQ: ' + edge_preview)
    print('  VIC registers at endpoint: ' + ', '.join(
        f'${address:04X}=${cpu.vic[address - 0xD000]:02X}'
        for address in (0xD011, 0xD012, 0xD016, 0xD018, 0xD019, 0xD01A)))
    print('  VIC register write counts: ' + ', '.join(
        f'${address:04X}×{cpu.writes[address]}'
        for address in (0xD011, 0xD012, 0xD016, 0xD018, 0xD019, 0xD01A)))
    for address in (0xD011, 0xD016, 0xD018):
        values = collections.Counter(value for _, target, value, _, _ in cpu.vic_writes
                                     if target == address)
        print(f'  ${address:04X} write values: ' + ', '.join(
            f'${value:02X}×{count}' for value, count in sorted(values.items())))
    print('  RAM-mapped footprint by 4KB region (includes instruction/operand fetches; ROM/I/O reads excluded):')
    for start in range(0, 0x10000, 0x1000):
        end = start + 0x1000
        reads = sum(count for address, count in cpu.ram_reads.items()
                    if start <= address < end)
        writes = sum(count for address, count in cpu.ram_writes.items()
                     if start <= address < end)
        read_addrs = sum(1 for address, count in cpu.ram_reads.items()
                         if start <= address < end and count)
        write_addrs = sum(1 for address, count in cpu.ram_writes.items()
                          if start <= address < end and count)
        print(f'    ${start:04X}-${end - 1:04X}: {reads:,} reads/{read_addrs:,} addresses; '
              f'{writes:,} writes/{write_addrs:,} addresses')
    print('  RAM-mapped read/write footprint by upper region (reads exclude ROM/I/O views):')
    for start, end in regions:
        reads = sum(count for address, count in cpu.ram_reads.items()
                    if start <= address < end)
        writes = sum(count for address, count in cpu.ram_writes.items()
                     if start <= address < end)
        read_addrs = sum(1 for address, count in cpu.ram_reads.items()
                         if start <= address < end and count)
        write_addrs = sum(1 for address, count in cpu.ram_writes.items()
                          if start <= address < end and count)
        print(f'    ${start:04X}-${end - 1:04X}: {reads:,} RAM reads / {read_addrs:,} addresses; '
              f'{writes:,} writes / {write_addrs:,} addresses')

    print('  Screen/Color page reads from underlying RAM:')
    for start in (0xF000, 0xF400, 0xF800, 0xFC00):
        reads = sum(count for address, count in cpu.ram_reads.items()
                    if start <= address < start + 0x400)
        writes = sum(count for address, count in cpu.ram_writes.items()
                     if start <= address < start + 0x400)
        print(f'    ${start:04X}-${start + 0x3FF:04X}: {reads:,} reads, {writes:,} writes')

    print('  Dominant instruction PCs by RAM write region:')
    for start, end in regions:
        by_pc = collections.Counter()
        for (pc, _port, address), count in cpu.access_pc_writes.items():
            if start <= address < end:
                by_pc[pc] += count
        print(f'    ${start:04X}-${end - 1:04X}: ' + ', '.join(
            f'${pc:04X}×{count:,}' for pc, count in by_pc.most_common(6)))
    print('  Reads over PRG text-looking ranges (includes possible depacker input reads):')
    for label, start, end in (
        ('IFFL tag', 0x3D7B, 0x3D8F),
        ('PHS crack credit', 0x4035, 0x406B),
    ):
        count = sum(value for address, value in cpu.ram_reads.items()
                    if start <= address < end)
        by_pc = collections.Counter()
        for (pc, _port, address), value in cpu.access_pc_reads.items():
            if start <= address < end:
                by_pc[pc] += value
        print(f'    {label} ${start:04X}-${end - 1:04X}: {count} RAM reads; '
              + ', '.join(f'${pc:04X}×{value}' for pc, value in by_pc.most_common(5)))
    print('  CIA keyboard-port reads (only addresses actually exposed as I/O):')
    for address in (0xDC00, 0xDC01):
        by_pc = collections.Counter({pc: count for (pc, target), count in cpu.io_access_pc_reads.items()
                                     if target == address})
        print(f'    ${address:04X}×{cpu.io_reads[address]}: ' + ', '.join(
            f'${pc:04X}×{count}' for pc, count in by_pc.most_common(8)))
    key_writes = [(pc, address, value, count)
                  for (pc, address, value), count in cpu.io_write_values.items()]
    print('  CIA keyboard-port writes: ' + ', '.join(
        f'${address:04X}=${value:02X} at ${pc:04X}×{count}'
        for pc, address, value, count in sorted(key_writes)))
    print('  Runtime bytes around raster/key checkpoints:')
    for address in (0x07D8, 0x0B40, 0x0C80, 0x0DE0):
        print(f'    ${address:04X}: {cpu.mem[address:address + 24].hex(" ")}')
    print('  Exact writes in the four screen/color source pages:')
    for start in (0xF000, 0xF400, 0xF800, 0xFC00):
        by_pc = collections.Counter()
        for (pc, _port, address), count in cpu.access_pc_writes.items():
            if start <= address < start + 0x400:
                by_pc[pc] += count
        if by_pc:
            print(f'    ${start:04X}: ' + ', '.join(
                f'${pc:04X}×{count}' for pc, count in by_pc.most_common(8)))
    high_writes = [(address, count) for address, count in cpu.ram_writes.items()
                   if address >= 0xF000 and count]
    print('  High-RAM write addresses: ' + ', '.join(
        f'${address:04X}×{count}' for address, count in sorted(high_writes)))
    print('  Checkpoints:')
    for pc, port, irq_count, source, destination in cpu.events:
        print(f'    PC=${pc:04X}, $01=${port:02X}, IRQs={irq_count}, '
              f'ZP source=${source:04X}, destination=${destination:04X}')
    screen_writes = sum(value for address, value in cpu.writes.items()
                        if 0x0400 <= address < 0x0800)
    screen_pc = collections.Counter()
    for (pc, _port, address), value in cpu.access_pc_writes.items():
        if 0x0400 <= address < 0x0800:
            screen_pc[pc] += value
    print(f'  Screen RAM $0400-$07FF writes: {screen_writes}; dominant PCs: ' + ', '.join(
        f'${pc:04X}×{value}' for pc, value in screen_pc.most_common(8)))
    print('  Screen-RAM text-like rows at endpoint ($0400, 40 columns):')
    for row in range(25):
        cells = cpu.mem[0x0400 + row * 40:0x0400 + (row + 1) * 40]
        def decode_screen_code(value: int) -> str:
            # Runtime intro uses paired codes differing by $40; fold that bit
            # for a text-oriented diagnostic, not a VIC glyph renderer.
            if 0x40 <= value < 0x80:
                value ^= 0x40
            if 1 <= value <= 26:
                return chr(value + 64)
            if 32 <= value <= 63:
                return chr(value)
            return '@' if value == 0 else '?'
        text = ''.join(decode_screen_code(value) for value in cells)
        if sum(character.isalnum() for character in text) >= 4:
            print(f'    row {row:02d}: {text.rstrip()}')
    print('  Runtime scroll bytes:')
    for address in (0x0D2F, 0x0D3D, 0x0D4A):
        print(f'    ${address:04X}: {cpu.mem[address:address + 24].hex(" ")}')
    print(f'    source pointer operand $0D4B/C=${cpu.mem[0x0D4B] | cpu.mem[0x0D4C] << 8:04X}')
    print('  Scope: simulated SYS/register/ROM environment, not a full BASIC/KERNAL/disk boot.')


if __name__ == '__main__':
    main()
