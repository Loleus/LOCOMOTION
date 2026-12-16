#!/usr/bin/env python3
"""Trace the intro hold table and delay loops from the FLT post-depack image.

The two text cards are executed from $8000 through the original IRQ handler.
The source table at $9F43 changes screen RAM at $0591-$0607; $9F14 consumes
its per-IRQ delays and clears $9F58 when the card is over.  This is a trace of
the FLT-derived post-depack snapshot, not a full C64 boot and not evidence for
PRG [I].
"""
from __future__ import annotations

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from c64_raster_machine import C64RasterCPU

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
PAL_CLOCK_HZ = 985_248
PAL_FRAME_CYCLES = 312 * 63
SCREEN_TABLE = 0x9F43
WAIT_FLAG = 0x9F58
SCREEN_COLOR_START = 0x0591
SCREEN_COLOR_END = 0x0607
EXPECTED_TABLE = bytes.fromhex(
    '00 32 b0 02 c0 02 f0 02 10 56 f0 02 c0 02 b0 02 00 32 ff'
)
EXPECTED_COLORS = [0x00, 0xB0, 0xC0, 0xF0, 0x10, 0xF0, 0xC0, 0xB0, 0x00]
EXPECTED_EVENT_TICKS = [1, 52, 55, 58, 61, 148, 151, 154, 157]
RETURN_PC = 0x0200


class IntroTraceCPU(C64RasterCPU):
    def __init__(self, memory: bytes):
        super().__init__(memory)
        self.flag_edges: list[tuple[int, int, int, int]] = []
        self.color_writes: list[tuple[int, int, int, int]] = []

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        value &= 0xFF
        if address == WAIT_FLAG:
            old = self.mem[address]
            if old != value:
                self.flag_edges.append((value, self.irq_count, self.frame, self.PC))
        # $9F2F stores the same color to 119 screen cells. The first cell in
        # address order is $0607 (Y=$77); one sample records each table event.
        if address == SCREEN_COLOR_END and self.PC == 0x9F32:
            self.color_writes.append((value, self.irq_count, self.frame, self.PC))
        super().wr(address, value)


def run_text_trace() -> IntroTraceCPU:
    cpu = IntroTraceCPU(MEMORY)
    cpu.PC = 0x8000
    cpu.SP = 0xFF
    cpu.mem[1] = 0x37
    assert MEMORY[SCREEN_TABLE:SCREEN_TABLE + len(EXPECTED_TABLE)] == EXPECTED_TABLE
    # Stop as the second card's wait has returned, before entering RLE $D000.
    for _ in range(2_800_000):
        if cpu.PC == 0x9E34 and len([edge for edge in cpu.flag_edges if edge[0] == 0]) == 2:
            return cpu
        cpu.step()
    raise AssertionError(f'text trace did not reach the first bitmap card; PC=${cpu.PC:04X}')


def measure_delay(x: int) -> int:
    cpu = C64RasterCPU(MEMORY)
    cpu.mem[1] = 0x37
    cpu.SP = 0xFD
    cpu.push((RETURN_PC - 1) >> 8)
    cpu.push((RETURN_PC - 1) & 0xFF)
    cpu.PC = 0x857F
    cpu.X = x
    start = cpu.cycles
    for _ in range(1_100_000):
        if cpu.PC == RETURN_PC:
            return cpu.cycles - start
        cpu.step()
    raise AssertionError(f'$857F did not return for X=${x:02X}; PC=${cpu.PC:04X}')


cpu = run_text_trace()
starts = [edge for edge in cpu.flag_edges if edge[0] == 1]
ends = [edge for edge in cpu.flag_edges if edge[0] == 0]
assert len(starts) == 2 and len(ends) == 2, (starts, ends)
card_ticks = [end[1] - start[1] for start, end in zip(starts, ends)]
assert card_ticks == [208, 208], card_ticks
assert starts[1][1] - ends[0][1] == 6, (starts, ends)

for card_index, start in enumerate(starts):
    colors = [event for event in cpu.color_writes if start[1] <= event[1] < ends[card_index][1]]
    assert [event[0] for event in colors] == EXPECTED_COLORS, colors
    ticks = [event[1] - start[1] for event in colors]
    assert ticks == EXPECTED_EVENT_TICKS, (card_index, ticks)

# Source X values at $9E4C/$9E69/$9E71/$9E83. Pin cycle counts, not rounded
# browser milliseconds, so the player can retain PAL cadence.
DELAY_CYCLES = {2: 786_089, 3: 1_048_117, 10: 2_882_313, 14: 3_930_425}
for x, expected in DELAY_CYCLES.items():
    actual = measure_delay(x)
    assert actual == expected, (x, actual, expected)

# A valid final-card RLE and plane copy are part of the original source path.
# Keep these independently measured operations separate from the screen hold.
def call(cpu: C64RasterCPU, address: int, limit: int) -> int:
    cpu.SP = 0xFD
    cpu.push((RETURN_PC - 1) >> 8)
    cpu.push((RETURN_PC - 1) & 0xFF)
    cpu.PC = address
    start = cpu.cycles
    for _ in range(limit):
        if cpu.PC == RETURN_PC:
            return cpu.cycles - start
        cpu.step()
    raise AssertionError(f'${address:04X} did not return; PC=${cpu.PC:04X}')


prestige_memory = bytearray(MEMORY)
assert prestige_memory[0xD123:0xD125] == bytes.fromhex('ff ff')
prestige_memory[0xD123:0xD125] = bytes.fromhex('06 80')
prestige_cpu = C64RasterCPU(prestige_memory)
prestige_cpu.mem[1] = 0x37
prestige_cpu.mem[0xDA] = 0x00
prestige_cpu.mem[0xDB] = 0xD0
prestige_rle_cycles = call(prestige_cpu, 0x9F88, 200_000)
assert prestige_rle_cycles == 204_694, prestige_rle_cycles
assert (prestige_cpu.mem[0xDA] | prestige_cpu.mem[0xDB] << 8) == 0xD7DF
assert (prestige_cpu.mem[0xDC] | prestige_cpu.mem[0xDD] << 8) == 0x3F40
prestige_copy_cycles = call(prestige_cpu, 0x9EA8, 10_000)
assert prestige_copy_cycles == 19_719, prestige_copy_cycles

final_cpu = C64RasterCPU(MEMORY)
final_cpu.mem[1] = 0x37
final_cpu.mem[0xDA] = 0x00
final_cpu.mem[0xDB] = 0xD8
final_rle_cycles = call(final_cpu, 0x9F88, 200_000)
assert final_rle_cycles == 323_698, final_rle_cycles
assert (final_cpu.mem[0xDA] | final_cpu.mem[0xDB] << 8) == 0xEBAF
assert (final_cpu.mem[0xDC] | final_cpu.mem[0xDD] << 8) == 0x3F40
final_copy_cycles = call(final_cpu, 0x9EDE, 10_000)
assert final_copy_cycles == 19_974, final_copy_cycles

print('FLT intro timing trace ok:')
print('  text cards: 208 IRQs each; source screen-color events at ticks '
      + ', '.join(map(str, EXPECTED_EVENT_TICKS)) + '; 6 IRQs between the two cards')
print('  source $857F busy waits: ' + ', '.join(f'X={x:02X}: {cycles:,} cycles' for x, cycles in DELAY_CYCLES.items()))
print(f'  recovered PRESTIGE: $9F88 = {prestige_rle_cycles:,} cycles (D123/D124 = 06/80); $9EA8 = {prestige_copy_cycles:,} cycles;')
print(f'  final LOCOMOTION bitmap: $9F88 = {final_rle_cycles:,} cycles; $9EDE = {final_copy_cycles:,} cycles')
print('  boundary: this verifies the FLT-derived snapshot path only; it does not prove a full boot or PRG [I].')
