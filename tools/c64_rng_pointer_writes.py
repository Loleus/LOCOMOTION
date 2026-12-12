#!/usr/bin/env python3
"""Which bytes inside the RNG pointer path does the original write at runtime?

$71F1 reads RAM at the pointer ($58/$59) and XORs it with $5A/$5B. The
pointer starts at $68xx, so the bytes it walks over are the program's own
memory. This script decodes the executable on real instruction boundaries and
lists every store into $6800-$6BFF, i.e. the mutable bytes the RNG can read.
It decodes instructions only: no game logic is executed.
"""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from dis6502 import OPS

mem = (Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes()

# opcodes that write to an absolute address
ABS_STORE = {0x8D: 'STA', 0x8C: 'STY', 0x8E: 'STX', 0x99: 'STA', 0x9D: 'STA',
             0xEE: 'INC', 0xCE: 'DEC', 0x0E: 'ASL', 0x4E: 'LSR', 0x2E: 'ROL', 0x6E: 'ROR'}


def decode(start, end):
    """Linear decode; yields (pc, opcode, operand)."""
    pc = start
    while pc <= end:
        op = mem[pc]
        m, l = OPS.get(op, ('.BYTE', 1))
        operand = None
        if l == 3:
            operand = mem[pc+1] | (mem[pc+2] << 8)
        yield pc, op, m, operand
        pc += l


def main():
    hits = {}
    # The program code lives in $6800-$9FFF; decode it in blocks and keep the
    # stores whose target is inside the RNG pointer path.
    for pc, op, m, operand in decode(0x6800, 0xA000):
        if op in ABS_STORE and operand is not None and 0x6800 <= operand < 0x6C00:
            hits.setdefault(operand, set()).add((pc, m))
    print('Stores into the RNG pointer path $6800-$6BFF (decoded on instruction boundaries):')
    for addr in sorted(hits):
        where = ', '.join(f'${p:04X} {m}' for p, m in sorted(hits[addr]))
        print(f'  ${addr:04X}: {where}')


if __name__ == '__main__':
    main()
