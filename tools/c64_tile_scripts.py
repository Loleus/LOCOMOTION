"""Oracle for the original LOCOMOTION tile-script movement model.

The original game does NOT route trains with a graph search.  Every tile code
owns an eight byte table entry holding four *direction scripts*; a train that
enters a tile executes the script that belongs to its current heading and the
script physically walks the train along the track (one pixel per step) until
it reaches the next map cell, where an ``$FF`` record carries the map index
delta and the new heading.

Provenance (all addresses in the unpacked original image):

``$75C6``  per-robot movement entry point.
``$75CA``  reads the tile code of the current map cell from ``$78E5`` and looks
           the tile's table entry up through the 16 bit offset table at
           ``$6D3A`` (base ``$C979``).  Four two byte script pointers live at
           byte offsets 0/2/4/6 of the entry; the heading stored per robot in
           ``$A3`` selects the slot directly.
``$75F0``  script interpreter.  Every record is ``(opcode, delay)``:
           ``$FE`` = arrive at a station, ``$FD`` = junction (one byte), and
           ``$FF <delta> <heading>`` = next map cell.  Every other opcode is a
           pixel step whose low nibble is the movement mask
           (01 up, 02 right, 04 down, 08 left).
``$75B6``  ``$FF`` handler: the map index is advanced by the *unsigned* delta
           (mod 256) and the new heading byte is stored verbatim.
``$752E``  ``$FD`` handler: the train waits for the per-train junction timer
           ``$77`` before it continues with the next record.
``$7559``  ``$FE`` handler: the train has reached its station.
``$6D3A``  16-bit offsets of the per-tile table entries.
``$C768`` / ``$C7D0``  pixel origin of every map slot (13 byte row stride).

The map window ``$78E5`` holds eight rows of ten columns with a stride of
thirteen bytes per row, so a map index is ``row * 13 + column`` and the pixel
geometry tables cover the full 8x13 slot space.

The module is import-safe: ``main()`` prints a human readable dump.
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

# --- addresses -------------------------------------------------------------
TILE_OFFSETS = 0x6D3A      # 16-bit offset per tile code
TILE_TABLE = 0xC979        # base of the per-tile script-pointer table
CELL_X = 0xC768            # pixel x origin per map slot
CELL_Y = 0xC7D0            # pixel y origin per map slot
MAP_WINDOW = 0x78E5        # runtime map window
MAP_ROWS = 8
MAP_COLS = 10
MAP_STRIDE = 13
MAP_SLOTS = MAP_ROWS * MAP_STRIDE

# --- opcodes ---------------------------------------------------------------
OP_ARRIVE = 0xFE
OP_JUNCTION = 0xFD
OP_NEXT = 0xFF

# movement mask bits
DIR_UP = 0x01
DIR_RIGHT = 0x02
DIR_DOWN = 0x04
DIR_LEFT = 0x08

# The heading byte is used directly as the byte offset of the script pointer
# inside the eight byte tile table entry.
HEADINGS = (0, 2, 4, 6)
HEADING_NAME = {0: 'down', 2: 'left', 4: 'up', 6: 'right'}
HEADING_OF_NAME = {v: k for k, v in HEADING_NAME.items()}


def movement_name(mask: int) -> str:
    parts = []
    for bit, name in ((DIR_UP, 'up'), (DIR_RIGHT, 'right'),
                      (DIR_DOWN, 'down'), (DIR_LEFT, 'left')):
        if mask & bit:
            parts.append(name)
    return '+'.join(parts) if parts else 'none'


def tile_base(tile: int) -> int:
    offset = (MEMORY[TILE_OFFSETS + 2 * tile] |
              (MEMORY[TILE_OFFSETS + 2 * tile + 1] << 8))
    return TILE_TABLE + offset


def tile_slots(tile: int) -> dict:
    """Return {heading index: script address} for a tile code."""
    base = tile_base(tile)
    slots = {}
    for heading in HEADINGS:
        lo = MEMORY[base + heading]
        hi = MEMORY[base + heading + 1]
        slots[heading] = (hi << 8 | lo) or None
    return slots


def decode_script(address: int, limit: int = 1024):
    """Decode one direction script into a list of records.

    ``$FF`` consumes three bytes (opcode, unsigned delta, heading) and ends the
    script, ``$FE`` (arrive) ends it as well, ``$FD`` (junction) is a one byte
    record the interpreter walks over, every other record consumes two bytes.
    """
    ops = []
    i = 0
    while i < limit:
        opcode = MEMORY[(address + i) & 0xFFFF]
        if opcode == OP_NEXT:
            delta = MEMORY[(address + i + 1) & 0xFFFF]
            heading = MEMORY[(address + i + 2) & 0xFFFF]
            ops.append(('next', delta, heading))
            break
        if opcode == OP_ARRIVE:
            ops.append(('arrive',))
            break
        if opcode == OP_JUNCTION:
            ops.append(('junction',))
            i += 1
            continue
        ops.append(('move', opcode, MEMORY[(address + i + 1) & 0xFFFF]))
        i += 2
    return ops


def tile_scripts(tile: int) -> dict:
    """Return {heading index: decoded script} for a tile code."""
    out = {}
    for heading, address in tile_slots(tile).items():
        out[heading] = decode_script(address) if address else None
    return out


def slot_for(tile: int, heading: int):
    """Return the script of ``tile`` for ``heading`` (None when absent)."""
    address = tile_slots(tile).get(heading)
    return decode_script(address) if address else None


def cell_origin(index: int):
    """Pixel origin (x, y) of a map slot."""
    x = (MEMORY[CELL_X + index] + 4) & 0xFF
    y = (MEMORY[CELL_Y + index] - 1) & 0xFF
    return x, y


def cell_position(index: int):
    """(column, row) of a map slot."""
    return index % MAP_STRIDE, index // MAP_STRIDE


def classify(tile: int) -> str:
    """Classify a tile code from its script table."""
    slots = tile_scripts(tile)
    live = [h for h in HEADINGS if slots[h]]
    if not live:
        return 'blank'
    if len(live) == 1:
        return 'stub'
    if len(live) == 2:
        return 'straight'
    if len(live) == 3:
        return 'junction'
    return 'crossing'


def describe_script(script):
    """Short one line summary of a decoded script."""
    if script is None:
        return 'NULL'
    moves = sum(1 for op in script if op[0] == 'move')
    kinds = []
    for op in script:
        if op[0] not in kinds:
            kinds.append(op[0])
    tail = ''
    for op in reversed(script):
        if op[0] == 'next':
            tail = (f' -> next d={op[1] if op[1] < 128 else op[1] - 256:+d} '
                    f'h={HEADING_NAME.get(op[2], op[2])}')
            break
        if op[0] in ('arrive', 'junction'):
            tail = f' -> {op[0]}'
            break
    return f'{moves} moves [{",".join(kinds)}]{tail}'


def dump_tile(tile: int) -> None:
    print(f'tile ${tile:02X} base=${tile_base(tile):04X} class={classify(tile)}')
    for heading in HEADINGS:
        address = tile_slots(tile)[heading]
        label = HEADING_NAME[heading]
        if not address:
            print(f'   {label:5s} -> NULL')
            continue
        print(f'   {label:5s} -> ${address:04X}  {describe_script(tile_scripts(tile)[heading])}')


def main() -> None:
    if len(sys.argv) > 1:
        for arg in sys.argv[1:]:
            dump_tile(int(arg, 0))
        return
    for tile in range(0, 0x30):
        dump_tile(tile)


if __name__ == '__main__':
    main()
