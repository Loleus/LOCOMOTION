#!/usr/bin/env python3
"""Station discovery of the original, for every campaign level.

$6909 calls $7321 right before it drops into $6A76.  $7321 walks the tile
map at $78E5 and treats every entry between $1E and $21 as a station: it
counts them into $6C23, which is the modulus the destination index wraps
against in $71E0, and it stores the map index of each station in $6C92.

The tile map is a copy of the level chunk, made by $7856 with a stride of 13
bytes per row out of a 10 column source.  The source address is patched into
the instruction itself: $785E is `LDA $7B00,Y` and its low operand byte sits
at $785F, which is exactly where $6A29 stores the chunk offset taken from
the level parameter record through $6A6D.  So $7856 copies $7B00+$785F into
$78E5, one row of 10 bytes per row of 13.  A station tile code carries the
port mask of the station in the $9A21 table: $1E=$08 (left), $1F=$04 (down),
$20=$02 (right), $21=$01 (up).

Emitted per level:
  level       campaign level number, 1..108
  stations    number of stations
  chunk       the chunk offset in $785F, the source board in the DATA image
  reshape     True when $78E5 is the 13 column reshape of $7B00+$785F
  addrs       the map index of every station, $6C92
  positions   the (column, row) of every station in the 10 column tile grid
  geometry    the same position, read from the original tables $C768/$C7D0
  tiles       the station tile code $1E..$21 of every station
  masks       the port mask of every station, $9A21
  parameters  $6C18 maxRobots, $3D spawnInterval, $6C17 tick divisor
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from depack4 import run
from emu6502 import CPU

ROOT = Path(__file__).resolve().parent.parent
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()


def call(cpu, addr):
    """Run a routine that ends in RTS."""
    cpu.SP = 0xFF
    cpu.push(0x01)
    cpu.push(0xFF)
    cpu.PC = addr
    for _ in range(400000):
        if cpu.PC == 0x0200:
            return
        cpu.step()
    raise RuntimeError(hex(addr))


def depack(group):
    data, _, _, _, _, _, ok, note = run(
        str(ROOT / f'asm/LOCOMOTION DATA{chr(65 + group)}.PRG'), False)
    if not ok:
        raise RuntimeError(note)
    return data.mem


def main():
    rows = []
    blobs = {}
    for index in range(108):
        group, level_in_group = divmod(index, 9)
        if group not in blobs:
            blobs[group] = depack(group)
        blob = blobs[group]
        cpu = CPU(MEMORY)
        cpu.mem[1] = 0x36
        cpu.mem[0x7B00:0x7CC8] = blob[0x7B00:0x7CC8]
        record = 0x7BF0 + 24 * level_in_group
        words = [cpu.mem[record + 2 * i + 1] for i in range(8)]
        for addr, value in zip([0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19],
                               [words[0], words[1], words[3], words[4],
                                words[5], words[6], words[7]]):
            cpu.mem[addr] = value
        cpu.mem[0x20] = 0
        call(cpu, 0x6909)
        count = cpu.mem[0x6C23] + 1
        addrs = [cpu.mem[0x6C92 + i] for i in range(count)]
        # $785E is `LDA $7B00,Y` and its low operand byte lives at $785F, the
        # variable $6A29 stores the chunk offset in.  $7856 therefore copies
        # $7B00+$785F into $78E5, ten source bytes per row of thirteen.
        chunk = cpu.mem[0x785F]
        reshape = all(cpu.mem[0x78E5 + row * 13 + col] ==
                      cpu.mem[0x7B00 + chunk + row * 10 + col]
                      for row in range(8) for col in range(10))
        # The tile map at $78E5 has a stride of 13 bytes per row and holds the
        # 10 columns of the chunk, so the column of a station is the map
        # index modulo 13 and the row is the map index divided by 13.
        positions = [[addr % 13, addr // 13] for addr in addrs]
        tiles = [cpu.mem[0x78E5 + addr] for addr in addrs]
        # The original keeps its own pixel geometry for the 104 map slots in
        # the tables $C768 (x) and $C7D0 (y).  $6AFD reads them with the map
        # index of the station, so they are the authoritative position of a
        # station.  Column c sits at x = 24 + 24*c and row r at y = 50 + 24*r.
        geometry = [[(cpu.mem[0xC768 + addr] - 24) // 24,
                     (cpu.mem[0xC7D0 + addr] - 50) // 24] for addr in addrs]
        # The station tile code carries the port mask of the station in the
        # table at $9A21: $1E=$08 (left), $1F=$04 (down), $20=$02 (right),
        # $21=$01 (up).
        masks = [cpu.mem[0x9A21 + tile] for tile in tiles]
        rows.append({
            'level': index + 1,
            'stations': count,
            'chunk': chunk,
            'reshape': reshape,
            'addrs': addrs,
            'positions': positions,
            'geometry': geometry,
            'tiles': tiles,
            'masks': masks,
            'maxRobots': cpu.mem[0x6C18],
            'spawnInterval': cpu.mem[0x3D],
            'divider': cpu.mem[0x6C17],
        })
    print(json.dumps(rows, separators=(',', ':')))


if __name__ == '__main__':
    main()
