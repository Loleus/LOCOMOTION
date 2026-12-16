#!/usr/bin/env python3
"""Trace visible-memory/I/O writes made by the [I] PRG's relocated depacker.

Starts at the wrapper's BASIC SYS target ($0803) in the checked-in PRG image,
then stops before the depacker's handoff JMP at $0704. This is a subset-CPU
instruction trace: it counts memory-mapped writes but does not model VIC pixels,
PAL cycles, KERNAL startup state, or an authentic C64 boot.
"""
from collections import Counter
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from emu6502 import CPU

ROOT = Path(__file__).resolve().parent.parent
PRG = ROOT / 'prg/LOCOMOTION   [I].PRG'
HANDOFF_PC = 0x0704
MAX_STEPS = 12_000_000


class DepackTraceCPU(CPU):
    def __init__(self, memory: bytes):
        super().__init__(memory)
        self.steps = 0
        # RMW instructions issue two writes on the NMOS bus. Keep raw bus
        # write counts; report INC-operation counts as half of each pair.
        self.rmw_bus_writes: Counter[str] = Counter()
        self.screen_cell_writes: Counter[int] = Counter()
        self.color_cell_writes: Counter[int] = Counter()
        self.ports_seen: set[int] = set()

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        port = self.mem[0x01]
        if 0x06E8 <= self.PC <= 0x07E8:
            self.ports_seen.add(port)
            if self.PC == 0x07DA and address == 0xD020:
                self.rmw_bus_writes['border'] += 1
            elif self.PC == 0x07DD and address == 0xD418:
                self.rmw_bus_writes['sid-volume'] += 1
            elif self.PC == 0x07E0 and 0x0400 <= address < 0x0500:
                self.screen_cell_writes[address] += 1
            elif self.PC == 0x07E3 and 0xD800 <= address < 0xD900:
                self.color_cell_writes[address] += 1
        super().wr(address, value)

    def step(self) -> None:
        self.steps += 1
        super().step()


def main() -> None:
    blob = PRG.read_bytes()
    load = blob[0] | (blob[1] << 8)
    memory = bytearray(0x10000)
    memory[load:load + len(blob) - 2] = blob[2:]

    cpu = DepackTraceCPU(memory)
    cpu.PC = 0x0803                   # BASIC line's SYS 2051 target
    cpu.SP = 0xFF
    cpu.mem[0x01] = 0x37              # assumed post-BASIC C64 memory map
    cpu.V = 0                         # condition expected by the wrapper

    for _ in range(MAX_STEPS):
        if cpu.PC == HANDOFF_PC:
            break
        cpu.step()
    else:
        raise AssertionError(f'depacker did not reach handoff; PC=${cpu.PC:04X}')

    assert cpu.mem[0x01] == 0x37, f'unexpected port at handoff: ${cpu.mem[0x01]:02X}'
    assert cpu.rmw_bus_writes['border'] == cpu.rmw_bus_writes['sid-volume']
    assert cpu.rmw_bus_writes['border'] == sum(cpu.screen_cell_writes.values())
    assert sum(cpu.screen_cell_writes.values()) == sum(cpu.color_cell_writes.values())
    assert len(cpu.screen_cell_writes) == 256

    rows = [sum(1 for address in cpu.screen_cell_writes
                if 0x0400 + row * 40 <= address < 0x0400 + (row + 1) * 40)
            for row in range(7)]
    increment_count = sum(cpu.screen_cell_writes.values()) // 2
    per_cell = [count // 2 for count in cpu.screen_cell_writes.values()]

    print(f'[I] depacker display-side-effect trace: {cpu.steps:,} instructions to PC=${cpu.PC:04X}')
    print(f'  $D020 border INC operations: {cpu.rmw_bus_writes["border"] // 2:,}')
    print(f'  $D418 SID-volume INC operations: {cpu.rmw_bus_writes["sid-volume"] // 2:,}')
    print(f'  $0400,X screen INC operations: {increment_count:,} across '
          f'{len(cpu.screen_cell_writes)} cells; row widths={rows}')
    print(f'  $D800,X color-RAM INC operations: {sum(cpu.color_cell_writes.values()) // 2:,} '
          f'across {len(cpu.color_cell_writes)} cells')
    print(f'  increments per touched screen cell: min={min(per_cell)}, max={max(per_cell)}')
    print(f'  $01 values observed during writes: '
          + ', '.join(f'${value:02X}' for value in sorted(cpu.ports_seen)))
    print('  This is an instruction/memory trace, not a raster-timed screen capture.')


if __name__ == '__main__':
    main()
