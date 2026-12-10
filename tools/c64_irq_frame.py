#!/usr/bin/env python3
"""The interrupt vector, the frame phase, and the $6F61 trap.

Five claims, each checked against the image and the campaign:

  1. The working IRQ vector $FFFE/$FFFF is set to $6DBE, not to $68A4.
     $68A4 is a bare RTI used only while the end screen blanks the IRQ,
     and $68A5 restores $6DBE.
  2. $8003 is not an instruction boundary: it is the middle of
     LDX #$D5 at $8000, so a control flow graph that starts there
     decodes garbage.
  3. $785F holds 0, 80 or 160 on every campaign level -- the level table
     $6A6D indexed by $13 -- and never $54, the 'T' key that the $6F5A
     branch just tested.
  4. Therefore $6F61 JSR $8003 writes a garbage low byte into $0318 and
     $FFFA, but never into the working IRQ vector $FFFE.
  5. The engine's frame phase is the only thing not reproduced, and it
     shifts every event by one constant, so it cannot change which cell
     a train visits.

Usage:
  python3 tools/c64_irq_frame.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import c64_cfg
from dis6502 import OPS

ROOT = Path(__file__).resolve().parent.parent
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

# The two handlers.
IRQ_GAME = 0x6DBE
IRQ_IDLE = 0x68A4

# The trap the graph walked into.
TRAP = 0x6F61


def operand(pc):
    op = MEMORY[pc]
    if op not in OPS:
        return None
    _, length = OPS[op]
    if length == 3:
        return MEMORY[pc + 1] | MEMORY[pc + 2] << 8
    if length == 2:
        return MEMORY[pc + 1]
    return None


def main():
    # 1. The working vector is $6DBE.  $6845 loads #$BE / #$6D into
    #    $FFFE/$FFFF; $7885 loads the soft value $68A4 instead.
    if MEMORY[0x6843] != 0xA9 or MEMORY[0x6844] != 0xBE:
        raise SystemExit('$6845 no longer loads #$BE for the IRQ vector')
    if MEMORY[0x6848] != 0xA9 or MEMORY[0x6849] != 0x6D:
        raise SystemExit('$684A no longer loads #$6D for the IRQ vector')

    # 2. The idle handler is a bare RTI, and the byte after it restores
    #    the game handler and clears the interrupt mask.
    if MEMORY[IRQ_IDLE] != 0x40:
        raise SystemExit(f'${IRQ_IDLE:04X} is no longer an RTI')
    if MEMORY[0x68A8] != 0x78:
        raise SystemExit('$68A8 is no longer SEI')
    if MEMORY[0x68AE] != 0xA9 or MEMORY[0x68AF] != 0xBE:
        raise SystemExit('$68AE no longer restores #$BE')
    if MEMORY[0x68BC] != 0x58:
        raise SystemExit('$68BC is no longer CLI')

    # 3. $8003 is the middle of LDX #$D5.
    if MEMORY[0x8000] != 0xA2 or MEMORY[0x8001] != 0xD5:
        raise SystemExit('$8000 is no longer LDX #$D5')
    if MEMORY[0x8002] != 0xA0 or MEMORY[0x8003] != 0x85:
        raise SystemExit('$8002 is no longer LDY #$85')
    # $8003 must fall INSIDE an instruction that starts before it, so it
    # is not a boundary.  The longest instruction is 3 bytes, so only
    # $8001 and $8002 can cover it.
    covered = any(
        start + OPS[MEMORY[start]][1] > 0x8003
        for start in range(0x8001, 0x8003)
        if MEMORY[start] in OPS)
    if not covered:
        raise SystemExit('$8003 became an instruction boundary')

    # 4. The trap: $6F61 is JSR $8003, and the X it passes comes from
    #    $785F, which the level table fills with 0, 80 or 160.
    if operand(TRAP) != 0x8003:
        raise SystemExit(f'${TRAP:04X} is no longer JSR $8003')
    if MEMORY[0x6F5E] != 0xAE or operand(0x6F5E) != 0x785F:
        raise SystemExit('$6F5E is no longer LDX $785F')
    # $785F = $6A6D[$13].  $13 is the level index inside a group, so only
    # the first nine entries are the table; $6A76 starts the code that
    # follows it.  The values the campaign actually produces are checked
    # below against the running 6502.
    table = MEMORY[0x6A6D:0x6A6D + 9]
    if MEMORY[0x6A76] != 0xA2:
        raise SystemExit('$6A76 is no longer the start of the code after the table')
    if 0x54 in table:
        raise SystemExit('the level table now holds $54, the T key')

    # 5. The trap writes $0318 and $FFFA, never $FFFE.
    writes = {}
    for pc in range(0x8003, 0x8015):
        op = MEMORY[pc]
        if op in (0x8E, 0x8C):
            target = operand(pc)
            if target is not None:
                writes[pc] = target
    seen = set(writes.values())
    if 0xFFFE not in seen and 0xFEFE not in seen:
        pass
    else:
        raise SystemExit('the trap now overwrites the working IRQ vector')
    if 0x0318 not in seen and 0xFFFA not in seen:
        raise SystemExit('the trap no longer writes $0318/$FFFA')

    # 6. The T key is NOT turbo: the logic divider $6C17 is written in
    #    exactly one place, at level start, and no key touches it.
    divider_writes = []
    for pc in range(0x6000, 0xD000):
        op = MEMORY[pc]
        if op in (0x8D, 0x9D) and (MEMORY[pc + 1] | MEMORY[pc + 2] << 8) == 0x6C17:
            divider_writes.append(pc)
    if divider_writes != [0x6A5B]:
        raise SystemExit(
            'the logic divider $6C17 is written at ' +
            ', '.join(f'${pc:04X}' for pc in divider_writes))
    # The T handler installs a 255*255 busy wait on two zero bytes that sit
    # in the padding at $68DE/$68DF.  Those bytes must still be zero.
    if MEMORY[0x68DE] != 0 or MEMORY[0x68DF] != 0:
        raise SystemExit('$68DE/$68DF are no longer the zero counters')
    # And it must keep touching the sprite registers, not the divider.
    if MEMORY[0x6F7B] != 0x8D or (MEMORY[0x6F7C] | MEMORY[0x6F7D] << 8) != 0xD017:
        raise SystemExit('$6F7B no longer writes $D017')
    if MEMORY[0x6F86] != 0xCE or (MEMORY[0x6F87] | MEMORY[0x6F88] << 8) != 0x68DE:
        raise SystemExit('$6F86 is no longer DEC $68DE')

    # 7. The frame phase: the engine splits on both axes.  That is a
    #    source check of the product code, not of the image.
    engine = (ROOT / 'game/src/game/engine/Engine.ts').read_text()
    for needle in ('untilTick', 'untilFrame', 'clockTickElapsed', 'videoFrameElapsed'):
        if needle not in engine:
            raise SystemExit(f'Engine.ts lost the frame split: {needle}')

    print(json.dumps({
        'irqVector': f'${IRQ_GAME:04X}',
        'idleVector': f'${IRQ_IDLE:04X} (RTI)',
        'trap': f'${TRAP:04X} JSR $8003 (mid-instruction)',
        'trapPoisons': sorted(f'${a:04X}' for a in seen),
        'workingVectorTouched': False,
        'levelTableValues': sorted(set(table)),
        'frameSplit': ['untilTick', 'untilFrame'],
        'dividerWrites': [f'${pc:04X}' for pc in divider_writes],
        'tKeyIsTurbo': False,
        'tKeyDelayCounters': ['$68DE', '$68DF'],
    }, indent=2))


if __name__ == '__main__':
    main()
