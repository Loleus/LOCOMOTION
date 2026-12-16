#!/usr/bin/env python3
"""Instruction-timed C64 subset for a post-depack raster/IRQ investigation.

This is deliberately a diagnostic machine, not a full VIC renderer: 6510
instructions consume PAL cycles, raster lines compare against D011/D012, IRQs
are delivered through the RAM vector, and VIC/color RAM writes are retained.
It models scanline timing (63 cycles x 312 lines); sprite DMA/badline bus steals
and per-pixel VIC fetches are not modeled.
"""
from __future__ import annotations

import collections
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU

# NMOS 6502 base instruction cycle counts. Branch and indexed-read penalties
# are added below; zero entries are undocumented opcodes with explicit
# overrides for the NOP/SBC forms used in these binaries.
CYCLES = (
    7,6,0,0,0,3,5,0,3,2,2,0,0,4,6,0, 2,5,0,0,0,4,6,0,2,4,0,0,0,4,7,0,
    6,6,0,0,3,3,5,0,4,2,2,0,4,4,6,0, 2,5,0,0,0,4,6,0,2,4,0,0,0,4,7,0,
    6,6,0,0,0,3,5,0,3,2,2,0,3,4,6,0, 2,5,0,0,0,4,6,0,2,4,0,0,0,4,7,0,
    6,6,0,0,0,3,5,0,4,2,2,0,5,4,6,0, 2,5,0,0,0,4,6,0,2,4,0,0,0,4,7,0,
    6,6,0,0,3,3,3,0,2,0,2,0,4,4,4,0, 2,6,0,0,4,4,4,0,2,5,2,0,0,5,0,0,
    2,6,2,0,3,3,3,0,2,2,2,0,4,4,4,0, 2,5,0,0,4,4,4,0,2,4,2,0,4,4,4,0,
    3,6,0,0,3,3,5,0,2,2,2,0,4,4,3,0, 2,5,0,0,0,4,6,0,2,4,0,0,0,4,7,0,
    2,6,0,0,3,3,5,0,2,2,2,0,4,4,6,0, 2,5,0,0,0,4,6,0,2,4,0,0,0,4,7,0,
)

BRANCHES = {0x10, 0x30, 0x50, 0x70, 0x90, 0xB0, 0xD0, 0xF0}
ABS_X_READ = {0x1D, 0x3D, 0x5D, 0x7D, 0xBD, 0xDD, 0xFD}
ABS_Y_READ = {0x19, 0x39, 0x59, 0x79, 0xB9, 0xD9, 0xF9}
IND_Y_READ = {0x11, 0x31, 0x51, 0x71, 0xB1, 0xD1, 0xF1}
ILLEGAL_CYCLES = {
    0x04:3, 0x0C:4, 0x14:4, 0x1A:2, 0x1C:5, 0x34:4, 0x3A:2, 0x3C:5,
    0x44:3, 0x54:4, 0x5A:2, 0x5C:5, 0x64:3, 0x74:4, 0x7A:2, 0x7C:5,
    0x80:2, 0x82:2, 0x89:2, 0xC2:2, 0xD4:4, 0xDA:2, 0xDC:5, 0xE2:2,
    0xEB:2, 0xF4:4, 0xFA:2, 0xFC:5,
}


class C64RasterCPU(CPU):
    """6510 CPU plus scanline raster compare, IRQ latch, VIC and color RAM."""
    cycles_per_line = 63
    lines_per_frame = 312

    def __init__(self, memory: bytes | bytearray):
        super().__init__(memory)
        self.vic = bytearray(0x40)
        self.color_ram = bytearray(0x400)
        self.io = bytearray(0x1000)
        self.cycles = 0
        self.raster = 0
        self.frame = 0
        self.irq_count = 0
        self.irq_entries: collections.Counter[int] = collections.Counter()
        self.irq_stack_expected_sp: int | None = None
        self.irq_stack_checks: list[tuple[int, int, bool]] = []
        self.writes: collections.Counter[int] = collections.Counter()
        self.unofficial_opcodes: collections.Counter[int] = collections.Counter()
        self.kernal = bytearray([0x60]) * 0x2000
        self.basic = bytearray([0x60]) * 0x2000
        self.char = bytearray(0x1000)

    def io_visible(self) -> bool:
        port = self.mem[1]
        return bool((port & 4) and (port & 3))

    def rd(self, address: int) -> int:
        address &= 0xFFFF
        port = self.mem[1]
        hiram, loram, charen = port & 2, port & 1, port & 4
        if self.io_visible() and 0xD000 <= address < 0xE000:
            if address == 0xD011:
                return (self.vic[0x11] & 0x7F) | (0x80 if self.raster & 0x100 else 0)
            if address == 0xD012:
                return self.raster & 0xFF
            if address == 0xD019:
                pending = self.vic[0x19] & 0x0F
                return pending | (0x80 if pending & self.vic[0x1A] & 0x0F else 0)
            if 0xD000 <= address <= 0xD03F:
                return self.vic[address - 0xD000]
            if 0xD800 <= address <= 0xDBFF:
                return self.color_ram[address - 0xD800]
            if 0xDC00 <= address <= 0xDDFF:
                return 0xFF
            return self.io[address - 0xD000]
        if 0xA000 <= address < 0xC000 and hiram and loram:
            return self.basic[address - 0xA000]
        if 0xD000 <= address < 0xE000 and (hiram or loram):
            return 0 if charen else self.char[address - 0xD000]
        if 0xE000 <= address < 0x10000 and hiram:
            return self.kernal[address - 0xE000]
        return self.mem[address]

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        value &= 0xFF
        self.writes[address] += 1
        port = self.mem[1]
        if 0xD000 <= address < 0xE000 and (port & 3) and (port & 4):
            if 0xD000 <= address <= 0xD03F:
                index = address - 0xD000
                if index == 0x19:  # VIC IRQ status is write-one-to-clear.
                    self.vic[index] &= ~(value & 0x0F) & 0xFF
                else:
                    self.vic[index] = value
                return
            if 0xD800 <= address <= 0xDBFF:
                self.color_ram[address - 0xD800] = value & 0x0F
                return
            self.io[address - 0xD000] = value
            return
        self.mem[address] = value

    def _advance_cycles(self, count: int) -> None:
        old_line = self.cycles // self.cycles_per_line
        self.cycles += count
        new_line = self.cycles // self.cycles_per_line
        for absolute_line in range(old_line + 1, new_line + 1):
            line = absolute_line % self.lines_per_frame
            if line < self.raster:
                self.frame += 1
            self.raster = line
            compare = self.vic[0x12] | ((self.vic[0x11] & 0x80) << 1)
            if line == compare:
                self.vic[0x19] |= 0x01

    def _irq_pending(self) -> bool:
        return bool(self.vic[0x19] & self.vic[0x1A] & 0x0F) and not self.I

    def _interrupt(self) -> None:
        self.irq_count += 1
        self.irq_entries[self.PC] += 1
        if self.irq_stack_expected_sp is not None:
            raise RuntimeError('nested raster IRQ before previous RTI')
        self.irq_stack_expected_sp = self.SP
        self.push(self.PC >> 8)
        self.push(self.PC & 0xFF)
        status = (self.N << 7) | (self.V << 6) | 0x20 | (self.D << 3) | (self.I << 2) | (self.Z << 1) | self.C
        self.push(status)
        self.I = 1
        self.PC = self.rd(0xFFFE) | (self.rd(0xFFFF) << 8)
        self._advance_cycles(7)

    def _instruction_cycles(self, opcode: int, pc: int) -> int:
        count = CYCLES[opcode]
        if count == 0:
            self.unofficial_opcodes[opcode] += 1
            count = ILLEGAL_CYCLES.get(opcode, 2)
        if opcode in BRANCHES:
            condition = {
                0x10: not self.N, 0x30: bool(self.N), 0x50: not self.V, 0x70: bool(self.V),
                0x90: not self.C, 0xB0: bool(self.C), 0xD0: not self.Z, 0xF0: bool(self.Z),
            }[opcode]
            if condition:
                offset = self.rd((pc + 1) & 0xFFFF)
                offset = offset - 256 if offset & 0x80 else offset
                destination = (pc + 2 + offset) & 0xFFFF
                count += 1 + (((pc + 2) & 0xFF00) != (destination & 0xFF00))
        elif opcode in ABS_X_READ | ABS_Y_READ:
            base = self.rd(pc + 1) | (self.rd(pc + 2) << 8)
            index = self.X if opcode in ABS_X_READ else self.Y
            if (base & 0xFF00) != ((base + index) & 0xFF00):
                count += 1
        elif opcode in IND_Y_READ:
            zero = self.rd(pc + 1)
            base = self.rd(zero) | (self.rd((zero + 1) & 0xFF) << 8)
            if (base & 0xFF00) != ((base + self.Y) & 0xFF00):
                count += 1
        return count

    def step(self) -> None:
        if self._irq_pending():
            self._interrupt()
            return
        pc = self.PC
        opcode = self.rd(pc)
        tracks_irq_rti = opcode == 0x40 and self.irq_stack_expected_sp is not None
        super().step()
        self._advance_cycles(self._instruction_cycles(opcode, pc))
        if tracks_irq_rti:
            expected_sp = self.irq_stack_expected_sp
            assert expected_sp is not None
            self.irq_stack_checks.append((expected_sp, self.SP, self.SP == expected_sp))
            self.irq_stack_expected_sp = None


def capture_path(path: str | Path | None = None, instructions: int = 1_000_000) -> C64RasterCPU:
    """Execute a bounded diagnostic continuation from $8000 in the checked snapshot.

    `unpacked_game.bin` is a post-depack snapshot generated by
    `tools/unpack_space.py` from the FairLight FLT PRG, not the `[I]` PRG and
    not a power-on RAM image. This starts at the game's unpacked entry, not at
    the loader; it therefore cannot establish the authentic boot sequence or
    original loader return address. The default capture follows this snapshot's
    raster wait and title-card path. An optional path saves the resulting raw
    64KB CPU memory for binary asset analysis.
    """
    if instructions <= 0:
        raise ValueError('instructions must be positive')
    root = Path(__file__).resolve().parent.parent
    cpu = C64RasterCPU((root / 'tools/unpacked_game.bin').read_bytes())
    cpu.PC = 0x8000
    cpu.SP = 0xFF
    cpu.mem[1] = 0x37
    for _ in range(instructions):
        cpu.step()
    if cpu.irq_count == 0:
        raise RuntimeError(f'no raster IRQ in {instructions} instructions; PC=${cpu.PC:04X}, line {cpu.raster}')
    if path:
        Path(path).write_bytes(bytes(cpu.mem))
    return cpu
