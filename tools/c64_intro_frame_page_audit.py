#!/usr/bin/env python3
"""Map and execute the intro's two source screen/Color-RAM frame copies.

The title-card routines decode into the same bitmap at $2000, then copy one
of two stored Screen-RAM/Color-RAM pairs into the active VIC addresses. This
runs the actual 6502 copy helpers and labels the source/destination pages.
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from c64_raster_machine import C64RasterCPU

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
PAGE_PAIRS = (
    ('PRESTIGE candidate', 0x9EA8, 0xF000, 0xF400),
    ('LOCOMOTION final card', 0x9EDE, 0xF800, 0xFC00),
)


class CopyTrace(C64RasterCPU):
    def __init__(self, memory: bytes):
        super().__init__(memory)
        self.source_reads: list[int] = []
        self.destination_writes: list[int] = []

    def rd(self, address: int) -> int:
        address &= 0xFFFF
        if 0xF000 <= address <= 0xFFFF:
            self.source_reads.append(address)
        return super().rd(address)

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        if 0x0400 <= address <= 0x07FF or 0xD800 <= address <= 0xDBFF:
            self.destination_writes.append(address)
        super().wr(address, value)


def execute_copy(entry: int) -> CopyTrace:
    cpu = CopyTrace(MEMORY)
    # $35 exposes Color RAM at $D800 and program RAM at $E000-$FFFF.
    cpu.mem[1] = 0x35
    cpu.SP = 0xFD
    cpu.push(0x01)
    cpu.push(0xFF)
    cpu.PC = entry
    for steps in range(20_000):
        if cpu.PC == 0x0200:
            return cpu
        cpu.step()
    raise AssertionError(f'frame copy ${entry:04X} did not return; PC=${cpu.PC:04X}')


def describe(memory: bytes, start: int) -> str:
    page = memory[start:start + 0x400]
    return f'${start:04X}-${start + 0x3FF:04X}: {len(set(page))} values, {page.count(0)} zero bytes'


for title, entry, screen_source, color_source in PAGE_PAIRS:
    cpu = execute_copy(entry)
    expected_screen = MEMORY[screen_source:screen_source + 0x400]
    expected_color = MEMORY[color_source:color_source + 0x400]
    expected_reads = set(range(screen_source, screen_source + 0x400)) | set(range(color_source, color_source + 0x400))
    assert set(cpu.source_reads) == expected_reads, f'{title}: source read-set mismatch'
    assert len(cpu.source_reads) == 0x800, f'{title}: expected exactly 2,048 source reads'
    assert bytes(cpu.mem[0x0400:0x0800]) == expected_screen, f'{title}: screen-page copy mismatch'
    assert bytes(cpu.color_ram) == bytes(value & 0x0F for value in expected_color), f'{title}: Color-RAM-page copy mismatch'
    assert len(cpu.destination_writes) == 0x800, f'{title}: expected exactly 2,048 destination writes'
    print(f'{title}: ${entry:04X} -> screen ${screen_source:04X} / color ${color_source:04X};')
    print(f'  copied to $0400-$07FF / Color RAM $D800-$DBFF; {describe(MEMORY, screen_source)}; {describe(MEMORY, color_source)}')
    print(f'  resulting VIC D016=${cpu.vic[0x16]:02X}, D018=${cpu.vic[0x18]:02X}; writes D016={cpu.writes[0xD016]}, D018={cpu.writes[0xD018]}')

assert PAGE_PAIRS[1][2] - PAGE_PAIRS[0][2] == 0x800
assert PAGE_PAIRS[1][3] - PAGE_PAIRS[0][3] == 0x800
print('Intro frame map ok: two forward-ordered 2KB Screen/Color page pairs reuse the bitmap at $2000.')
