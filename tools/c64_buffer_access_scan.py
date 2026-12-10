#!/usr/bin/env python3
"""Static access map of the train record region in the program image.

The train record of a slot lives at $0E40 + 64*slot.  The route buffer of
that slot is the six bytes at offset 5, 8, 11, 14, 17 and 20 of the
record, that is $0E45 + 64*slot + 3*k.

This scan walks the whole program image as data and lists every
instruction that could reach the region with an absolute address.  The
image mixes code and data, so the list is a superset: it contains false
positives, but it cannot miss an access.  Zero page pointers are handled
separately, because a pointer needs two bytes and can address the region
from anywhere.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

from dis6502 import OPS  # noqa: E402

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

REGION_LO = 0x0E00
REGION_HI = 0x0FFF
RECORD_BASE = 0x0E40
RECORD_STRIDE = 64
SLOTS = 7
ROUTE_OFFSETS = (5, 8, 11, 14, 17, 20)

# absolute and absolute,X/Y addressing
ABS_READ = {0xAD, 0xAE, 0xAC, 0xBD, 0xB9, 0xBE, 0xBC}
ABS_WRITE = {0x8D, 0x8E, 0x8C, 0x9D, 0x99}
ABS_MODIFY = {0xCE, 0xEE, 0x0E, 0x4E, 0x6E, 0x2E, 0x2C, 0xCC, 0xEC, 0x4C, 0x6C}
# zero page and (zp),Y / (zp,X)
ZP_READ = {0xA5, 0xA6, 0xA4, 0xC5, 0xE5, 0x24}
ZP_WRITE = {0x85, 0x86, 0x84}
IZY_READ = {0xB1, 0xD1, 0xF1, 0xB9 - 0xB9, 0x11, 0x31, 0x71}
IZY_WRITE = {0x91}
IZX_READ = {0xA1, 0xC1, 0xE1}
IZX_WRITE = {0x81}


def route_addresses():
    """Every address of the seven route buffers."""
    out = []
    for slot in range(SLOTS):
        base = RECORD_BASE + RECORD_STRIDE * slot
        for offset in ROUTE_OFFSETS:
            out.append(base + offset)
    return out


def scan():
    """Every absolute access to the region in the whole image."""
    hits = []
    pc = 0
    while pc < len(MEMORY):
        op = MEMORY[pc]
        if op in OPS:
            mnemonic, length = OPS[op]
            if length == 3:
                operand = MEMORY[pc + 1] | (MEMORY[pc + 2] << 8)
                if REGION_LO <= operand <= REGION_HI:
                    kind = ('read' if op in ABS_READ else
                            'write' if op in ABS_WRITE else
                            'modify' if op in ABS_MODIFY else 'other')
                    hits.append({'pc': pc, 'mnemonic': mnemonic, 'address': operand,
                                 'kind': kind, 'mode': 'abs'})
            pc += length
        else:
            pc += 1
    return hits


def zero_page_pointers():
    """Every zero page address used as an indirect pointer."""
    used = {}
    pc = 0
    while pc < len(MEMORY):
        op = MEMORY[pc]
        if op in OPS:
            mnemonic, length = OPS[op]
            if length == 2:
                operand = MEMORY[pc + 1]
                if op in (IZY_READ | IZY_WRITE | IZX_READ | IZX_WRITE):
                    used.setdefault(operand, {'read': set(), 'write': set()})
                    if op in (IZY_READ | IZX_READ):
                        used[operand]['read'].add(pc)
                    else:
                        used[operand]['write'].add(pc)
            pc += length
        else:
            pc += 1
    return used


def main() -> None:
    hits = scan()
    used = zero_page_pointers()
    routes = route_addresses()
    route_set = set(routes)
    on_route = [h for h in hits if h['address'] in route_set]
    report = {
        'region': f'${REGION_LO:04X}-${REGION_HI:04X}',
        'routeAddresses': [f'${a:04X}' for a in routes],
        'absoluteAccesses': len(hits),
        'absoluteAccessesOnRouteBuffer': on_route,
        'absoluteAccesses': [
            {'pc': f"${h['pc']:04X}", 'mnemonic': h['mnemonic'],
             'address': f"${h['address']:04X}", 'kind': h['kind']}
            for h in hits],
        'indirectPointers': sorted(used),
    }
    print(json.dumps(report, separators=(',', ':')))


if __name__ == '__main__':
    main()
