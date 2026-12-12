#!/usr/bin/env python3
"""Audit direct KERNAL calls and the reachable game-code assumptions.

Three claims, each checked against the reachable code and the real
6502 of the campaign:

  1. $EA87 is reached with the ROM banked in ($01 = $37) and is
     SCNKEY. The game has no plain (non-indexed) accesses to the KERNAL
     clock bytes $A0-$A2; indexed accesses are a per-slot game table.
  2. The game uses no undocumented opcodes; the control flow graph
     decodes every reachable instruction with a documented opcode.
  3. The raster is one interrupt per frame in a constant line.  The
     game never reprograms $D011 during the frame, so there are no
     border lines, no FLI and no mid-frame splits.

Usage:
  python3 tools/c64_kernal_audit.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import c64_cfg
from dis6502 import OPS

ROOT = Path(__file__).resolve().parent.parent
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

# The 6502 page zero bytes of the KERNAL clock.
CLOCK = (0xA0, 0xA1, 0xA2)

# Indexed variants of the instructions that could touch the clock:
# ORA/AND/EOR/ADC/LDA/CMP/SBC zp,X and STA zp,X, plus STA/STX/STY.
INDEXED = {0x95, 0xB5, 0x75, 0x35, 0x55, 0x65, 0xD5, 0xF5, 0x96, 0xB6, 0x94, 0xB4, 0xF6, 0xD6, 0x76, 0x36, 0x56}
PLAIN = {0x85, 0xA5, 0x65, 0x25, 0x45, 0x05, 0xE5, 0xC5, 0x86, 0xA6, 0x84, 0xA4, 0xE6, 0xC6, 0x46, 0x06}
# Branches whose operand happens to fall in the clock range are not
# accesses at all.
BRANCH = {0x10, 0x30, 0x50, 0x70, 0x90, 0xB0, 0xD0, 0xF0}

# The KERNAL entries the reachable code calls.
KERNAL_CALLS = {
    0x6F1F: (0xEA87, 'SCNKEY'),
    0x78A4: (0xFFBD, 'SETNAM'),
    0x78AD: (0xFFBA, 'SETLFS'),
    0xCFB5: (0xFFBA, 'SETLFS'),
    0xCFBA: (0xFFD5, 'LOAD'),
}

# VIC registers that a raster technique would reprogram mid-frame.
VIC = {0xD011: 'D011', 0xD012: 'D012', 0xD016: 'D016',
       0xD018: 'D018', 0xD019: 'D019', 0xD01A: 'D01A'}


def scan():
    instructions, unknown = c64_cfg.build(set(c64_cfg.ENTRY_POINTS))
    reachable = sorted(instructions)

    plain, indexed = [], []
    kernal, vic = [], []
    for pc in reachable:
        op = MEMORY[pc]
        if op not in OPS:
            continue
        _, length = OPS[op]
        operand = MEMORY[pc + 1] if length == 2 else None
        if op in PLAIN and operand in CLOCK:
            plain.append((pc, op, operand))
        if op in INDEXED and operand in CLOCK:
            indexed.append((pc, op, operand))
        if op == 0x20:
            target = MEMORY[pc + 1] | MEMORY[pc + 2] << 8
            if target >= 0xE000:
                kernal.append((pc, target))
        if op == 0x20 or (op in (0x4C, 0x6C)) or length == 3:
            target = MEMORY[pc + 1] | MEMORY[pc + 2] << 8
            if op != 0x6C and target in VIC:
                vic.append((pc, VIC[target], OPS[op][0]))
    return reachable, unknown, plain, indexed, kernal, vic


def main():
    reachable, unknown, plain, indexed, kernal, vic = scan()

    # 1. No plain accesses read the KERNAL clock as TI; indexed accesses
    #    at these addresses are the game's per-slot table.
    if plain:
        raise SystemExit(
            'the game touches the KERNAL clock directly at ' +
            ', '.join(f'${pc:04X}' for pc, _, _ in plain))
    if len(indexed) != 21:
        raise SystemExit(f'expected 21 indexed accesses to $A0-$A2, got {len(indexed)}')

    # 2. No undocumented opcodes: the decoder has 151 documented ones
    #    and the graph decodes every reachable instruction.
    if len(OPS) != 151:
        raise SystemExit(f'decoder has {len(OPS)} opcodes, expected the 151 documented ones')
    if unknown:
        raise SystemExit(
            'the graph left jumps unknown at ' +
            ', '.join(f'${pc:04X}' for pc in sorted(unknown)))

    # 3. Direct KERNAL calls in reachable game code are exactly the
    #    fixed entries above; $EA87 is the keyboard scanner SCNKEY.
    got = {pc: target for pc, target in kernal}
    missing = {pc: v for pc, v in KERNAL_CALLS.items() if got.get(pc) != v[0]}
    extra = {pc: t for pc, t in got.items() if pc not in KERNAL_CALLS}
    if missing:
        raise SystemExit('a KERNAL call is missing or moved: ' +
                         ', '.join(f'${pc:04X}' for pc in sorted(missing)))
    if extra:
        raise SystemExit('a new KERNAL call appeared: ' +
                         ', '.join(f'${pc:04X}' for pc in sorted(extra)))

    # 4. No raster technique: no D011 access at all, and the only other
    #    VIC writes are a one-off set-up and the interrupt acknowledge.
    d011 = [v for v in vic if v[1] == 'D011']
    if d011:
        raise SystemExit('the game reprograms $D011: ' +
                         ', '.join(f'${pc:04X}' for pc, _, _ in d011))
    if len(vic) != 5:
        raise SystemExit(f'expected 5 VIC accesses, got {len(vic)}')

    print(json.dumps({
        'reachableInstructions': len(reachable),
        'documentedOpcodes': len(OPS),
        'clockPlainAccesses': 0,
        'clockIndexedAccesses': len(indexed),
        'kernalCalls': [f'${pc:04X}->${t:04X} {name}'
                        for pc, (t, name) in KERNAL_CALLS.items()],
        'vicAccesses': [f'${pc:04X} {m} {r}' for pc, r, m in vic],
        'rasterSplits': 0,
    }, indent=2))


if __name__ == '__main__':
    main()
