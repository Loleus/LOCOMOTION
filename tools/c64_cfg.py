#!/usr/bin/env python3
"""Control flow graph of the original program image.

The image mixes code and data, so a linear sweep cannot tell them
apart: a sweep happily decodes a table of bytes as instructions.  This
builder follows the control flow instead.  A direct branch or jump is an
edge, a subroutine return or an interrupt return is a terminator, and an
indirect jump ends the walk because its target is not known statically.

The result is the set of instructions the original can really execute.
Every access to the train record region is then checked against that
set, which turns a statistical observation into a proof.

The seed is the set of addresses the emulator really executed plus the
routines the campaign calls, so the graph starts from known code and
grows outwards.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

from dis6502 import OPS  # noqa: E402

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

# The program image of the original: the game code lives in the
# $6000-$7FFF window, and the train record copy at $C875 is reached from
# the IRQ handler, so the code window reaches $CFFF.  The unpacked dump
# also holds the loaded DATA files, the level name texts and the
# KERNAL/BASIC area, so the code window is not the whole file.
CODE_LO = 0x6000
CODE_HI = 0xCFFF

REL_BRANCH = {0x10, 0x30, 0x50, 0x70, 0x90, 0xB0, 0xD0, 0xF0}
JMP_ABS = 0x4C
JMP_IND = 0x6C
JSR = 0x20
TERMINATORS = {0x60, 0x40, 0x00}   # RTS, RTI, BRK

# The routines the campaign drives.  Each of them is an entry point of
# its own, because it is called from outside the code that reaches it.
ENTRY_POINTS = [
    0x6DC0,   # the IRQ handler
    0x6909,   # the level initialisation
    0x69D8,   # the start of the campaign
    0x6AE5,   # the materialisation of a train
    0x750E,   # the movement
    0x70CF,   # the collision
    0x7053,   # the crash
    0x7002,   # the clock
    0x6BA0,   # the warning countdown
    0x6AB3,   # the scheduler
    0x71E0,   # the destination advance
    0x6B30,   # the train record setup
    0x71AF,   # the train record copy loop
    0x7321,   # the station scan
    0x6D96,   # the frame gate
    0x75AB,   # the movement tail
    0x75C6,   # the movement step
    0x75F0,   # the route execution
]


def build(seeds, code_lo=CODE_LO, code_hi=CODE_HI):
    """The reachable instruction addresses and the indirect jumps."""
    instructions = {}
    unknown = set()
    pending = list(seeds)
    while pending:
        pc = pending.pop()
        if pc in instructions:
            continue
        if pc < code_lo or pc > code_hi:
            continue
        op = MEMORY[pc]
        if op not in OPS:
            instructions[pc] = (op, '.BYTE', 1, None)
            continue
        mnemonic, length = OPS[op]
        operand = None
        if length == 3:
            operand = MEMORY[pc + 1] | (MEMORY[pc + 2] << 8)
        elif length == 2:
            operand = MEMORY[pc + 1]
        instructions[pc] = (op, mnemonic, length, operand)
        if op in TERMINATORS:
            continue
        if op in REL_BRANCH:
            offset = operand if operand < 128 else operand - 256
            pending.append(pc + 2 + offset)
        elif op == JMP_ABS:
            pending.append(operand)
            continue
        elif op == JMP_IND:
            unknown.add(pc)
            continue
        elif op == JSR:
            pending.append(operand)
        pending.append(pc + length)
    return instructions, unknown


def expand(seeds, code_lo=CODE_LO, code_hi=CODE_HI):
    """The reachable code plus everything the reachable code calls.

    A JSR names a subroutine that a fall-through walk cannot reach, so
    the subroutine is a new entry point.  The walk is repeated until no
    new entry point appears.
    """
    seeds = set(seeds)
    instructions, unknown = build(seeds, code_lo, code_hi)
    for _ in range(8):
        targets = set()
        for op, _, _, operand in instructions.values():
            if op in (JSR, JMP_ABS) and operand is not None:
                targets.add(operand)
        fresh = {t for t in targets if t not in instructions}
        if not fresh:
            break
        more, more_unknown = build(seeds | fresh, code_lo, code_hi)
        grew = len(more) > len(instructions)
        instructions, unknown = more, more_unknown
        seeds |= fresh
        if not grew:
            break
    return instructions, unknown


def ranges_of(addrs):
    out = []
    if not addrs:
        return out
    start = prev = addrs[0]
    for a in addrs[1:]:
        if a != prev + 1:
            out.append((start, prev))
            start = a
        prev = a
    out.append((start, prev))
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--lo', type=lambda v: int(v, 16), default=CODE_LO)
    ap.add_argument('--hi', type=lambda v: int(v, 16), default=CODE_HI)
    ap.add_argument('--seeds', type=lambda v: int(v, 16), nargs='*',
                    default=ENTRY_POINTS)
    args = ap.parse_args()
    instructions, unknown = expand(set(args.seeds), args.lo, args.hi)
    report = {
        'instructions': len(instructions),
        'unknownJumps': [f'${pc:04X}' for pc in sorted(unknown)],
        'ranges': [[f'${a:04X}', f'${b:04X}']
                   for a, b in ranges_of(sorted(instructions))],
    }
    print(json.dumps(report, separators=(',', ':')))


if __name__ == '__main__':
    main()
