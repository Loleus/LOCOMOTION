#!/usr/bin/env python3
"""Disassemble the original on the instruction boundaries the 6502 used.

The linear sweep of a ROM is wrong: the program image mixes code and
data.  This helper prints a region of the original, but only at the
addresses the emulator really executed, so the listing is the code that
ran and not a guess.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

from dis6502 import OPS  # noqa: E402

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()


def listing(start, end, executed=None):
    out = []
    pc = start
    while pc <= end:
        op = MEMORY[pc]
        mark = ' ' if (executed is None or pc in executed) else '?'
        if op in OPS:
            mnemonic, length = OPS[op]
            if length == 3:
                operand = MEMORY[pc + 1] | (MEMORY[pc + 2] << 8)
                text = f'{mnemonic} ${operand:04X}'
            elif length == 2:
                operand = MEMORY[pc + 1]
                text = f'{mnemonic} ${operand:02X}'
            else:
                operand = None
                text = mnemonic
        else:
            length = 1
            operand = None
            text = f'.BYTE ${op:02X}'
        raw = MEMORY[pc:pc + length].hex(' ').ljust(9)
        out.append(f'{mark}{pc:04X}  {raw}  {text}')
        pc += length
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('start', type=lambda v: int(v, 16))
    ap.add_argument('end', type=lambda v: int(v, 16))
    args = ap.parse_args()
    for line in listing(args.start, args.end):
        print(line)


if __name__ == '__main__':
    main()
