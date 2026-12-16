#!/usr/bin/env python3
"""What the original does with the route buffer and the level flag $3E.

$6B50 fills the route buffer slot of a train with six bytes taken from
$C678 + destination*8 (XOR $FF).  $7540 clears the same slot again every
80 logic ticks, unless the level flag $3E is 1.  $C875 copies a 64 byte
train record from a template into the slot, and it deliberately skips the
six route bytes: it writes every third byte of the record except the
route bytes.

This audit answers the two open questions of the movement model:

  * is the route buffer ever read?  (static + dynamic access log)
  * what else does $3E do?  (every read of $3E in the original)

The static part is a control flow graph, not a linear sweep: only the
instructions the original can really execute are decoded, so a data
table is never mistaken for code.  The dynamic part runs the real 6502
over the real campaign and logs every read and write of the region.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

import c64_startup_order  # noqa: E402
from c64_startup_order import (  # noqa: E402
    TracedCPU, call, call_irq, depack, prepare,
)
from c64_cfg import CODE_HI, CODE_LO, ENTRY_POINTS, expand  # noqa: E402
from c64_route_execution import DIR_HEADING, destination_for  # noqa: E402
from c64_route_oracle import flat_map, spawn_script, station_direction  # noqa: E402
from c64_route_export import route_of  # noqa: E402
from dis6502 import OPS  # noqa: E402

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

# The train record of a slot lives at $0E40 + 64*slot.  Its route buffer
# is the six bytes at offset 5, 8, 11, 14, 17 and 20 of the record, that
# is $0E45 + 64*slot + 3*k.
RECORD_BASE = 0x0E40
RECORD_STRIDE = 64
SLOTS = 7
ROUTE_OFFSETS = (5, 8, 11, 14, 17, 20)

# The whole region the train records occupy.
REGION_LO = RECORD_BASE
REGION_HI = RECORD_BASE + RECORD_STRIDE * SLOTS - 1

# The pointer pair $5C/$5D and $5E/$5F.
POINTERS = (0x5C, 0x5D, 0x5E, 0x5F)

# The two routines that use the pointer pairs, and the role each pair
# has there.  $6B50 fills the route buffer of a train that is
# materialised: $5C/$5D holds the address of the buffer, $5C is written.
# $7540 clears the same buffer: again $5C/$5D holds the address.
# $C875 copies a train record: $5C/$5D is the SOURCE of the copy and
# $5E/$5F its DESTINATION, so its reads through $5C do not read the
# route buffer at all.
ROUTE_BUFFER_WRITE = (0x6B61, 0x754D)
RECORD_COPY = 0xC875

# The flag $3E.
FLAG = 0x3E


def route_addresses():
    """Every address of the seven route buffers."""
    out = []
    for slot in range(SLOTS):
        base = RECORD_BASE + RECORD_STRIDE * slot
        for offset in ROUTE_OFFSETS:
            out.append(base + offset)
    return out


ROUTE_ADDRESSES = route_addresses()
ROUTE_SET = set(ROUTE_ADDRESSES)


def decode(pc):
    """One instruction of the original at pc."""
    op = MEMORY[pc]
    if op not in OPS:
        return op, '.BYTE', 1, None
    mnemonic, length = OPS[op]
    operand = None
    if length == 3:
        operand = MEMORY[pc + 1] | (MEMORY[pc + 2] << 8)
    elif length == 2:
        operand = MEMORY[pc + 1]
    return op, mnemonic, length, operand


class AccessLog:
    """Every read and write of the region, with the running instruction."""

    def __init__(self):
        self.reads = []
        self.writes = []
        self.executed = set()


def watched_cpu(base):
    """A CPU class that logs region accesses and the executed code.

    The emulator advances self.PC past the opcode and the operand before
    it touches memory, so self.PC is not the instruction address any more
    when a read or a write happens.  The address of the running
    instruction is kept separately in self.ip.
    """
    log = AccessLog()

    class Logged(base):
        ip = 0

        def step(self):
            log.executed.add(self.PC)
            self.ip = self.PC
            super().step()

        def rd(self, a):
            a &= 0xFFFF
            if REGION_LO <= a <= REGION_HI:
                log.reads.append((self.ip, a))
            return super().rd(a)

        def wr(self, a, v):
            a &= 0xFFFF
            if REGION_LO <= a <= REGION_HI:
                log.writes.append((self.ip, a))
            super().wr(a, v)

    return Logged, log


def static_scan(executed=None):
    """Every access to the region in the reachable code.

    The control flow graph gives the instructions the original can
    really execute.  Only those are decoded, so a data table cannot be
    mistaken for code.

    An access to the region can be absolute or it can go through one of
    the two pointer pairs: $5C/$5D addresses the route buffer of a slot
    and $5E/$5F the train record itself.  The pair is decided by the
    routine: $6B50 and $7540 use $5C/$5D, the record copy $C875 uses
    $5E/$5F as the destination and $5C/$5D as the source.
    """
    instructions, unknown = expand(set(ENTRY_POINTS))
    reachable = set(instructions)
    reads, writes, pointers, flags = [], [], [], []
    for pc in sorted(reachable):
        op, mnemonic, length, operand = decode(pc)
        if operand is None:
            continue
        if op in (0xAD, 0xAE, 0xAC, 0xBD, 0xB9, 0xBE, 0xBC):
            if REGION_LO <= operand <= REGION_HI:
                reads.append((pc, 'abs', operand))
        elif op in (0x8D, 0x8E, 0x8C, 0x9D, 0x99):
            if REGION_LO <= operand <= REGION_HI:
                writes.append((pc, 'abs', operand))
        if op in (0xB1, 0x91) and operand in POINTERS:
            (reads if op == 0xB1 else writes).append((pc, '(zp),Y', operand))
        if op in (0x85, 0x86, 0x84) and operand in POINTERS:
            pointers.append((pc, 'zp', operand))
        if op in (0xA5, 0xA4, 0xA6, 0xC5, 0xE5, 0x24) and operand == FLAG:
            flags.append((pc, 'zp', op, mnemonic))
    return instructions, unknown, reads, writes, pointers, flags


def level_flags():
    """The $3E flag of every campaign level, read from the DATA record."""
    out = []
    for group in range(12):
        blob = depack(group)
        for level in range(9):
            cpu = prepare(group * 9 + level + 1, 1, 0, blob)
            out.append({'level': group * 9 + level + 1, 'flag': cpu.mem[FLAG]})
    return out


def audit_route(cpu, station_index, destination, steps=140):
    """Materialise a train and move it long enough for the junction wait.

    The timer $77 is NOT shortened here: it must expire, so the $7540
    clearing of the route buffer really runs.
    """
    cpu.mem[0x6C22] = destination
    for slot in range(SLOTS):
        cpu.mem[0x6C26 + slot] = 1
    cpu.X = station_index
    call(cpu, 0x6AE5)
    for _ in range(steps):
        call(cpu, 0x750E)
    return cpu


def dynamic_routes(levels, log, Logged):
    """Materialise and move a train for every station of the given levels."""
    per_level = []
    routes = 0
    original = c64_startup_order.TracedCPU
    c64_startup_order.TracedCPU = Logged
    try:
        for index in levels:
            before = (len(log.reads), len(log.writes))
            blob = depack(index // 9)
            cpu = prepare(index + 1, 1, 0, blob)
            grid = [[cpu.mem[0x78E5 + row * 13 + col] for col in range(10)]
                    for row in range(8)]
            cells = flat_map(grid)
            for station_index, addr in enumerate(cpu.station_addrs):
                tile = cells[addr]
                heading = DIR_HEADING.get(station_direction(tile))
                route, steps, final = route_of(cells, addr, heading,
                                               spawn_script(tile))
                destination = destination_for(route, final,
                                              list(cpu.station_addrs),
                                              station_index)
                audit_route(cpu, station_index, destination)
                routes += 1
            per_level.append({
                'level': index + 1,
                'flag': cpu.mem[FLAG],
                'stations': len(cpu.station_addrs),
                'reads': len(log.reads) - before[0],
                'writes': len(log.writes) - before[1],
            })
    finally:
        c64_startup_order.TracedCPU = original
    return routes, per_level


def irq_frame(cpu):
    """Run one IRQ frame.

    Returns None when the handler finished normally, and the address
    where the handler left the game code when it called into the KERNAL
    or the BASIC ROM, which the repository emulator stubs.
    """
    cpu.SP = 0xFF
    cpu.push(0x34)
    cpu.push(0x00)
    cpu.push(0x00)
    cpu.PC = 0x6DC0
    for _ in range(400000):
        if not (CODE_LO <= cpu.PC < CODE_HI):
            return cpu.PC
        try:
            cpu.step()
        except Exception:
            return cpu.PC
        if cpu.PC == 0x0000:
            return None
    return cpu.PC


def dynamic_irq(levels, log, Logged, frames=40):
    """Run the real IRQ handler of every campaign level.

    The IRQ handler of the original calls the KERNAL and the BASIC ROM,
    which the repository emulator replaces by stubs.  When the handler
    leaves the game code window for such a call, the frame is stopped at
    that point: the accesses to the region that already happened are
    real, and the ones that would happen inside the stub are not the
    original's behaviour but the stub's.
    """
    per_level = []
    exits = {}
    original = c64_startup_order.TracedCPU
    c64_startup_order.TracedCPU = Logged
    try:
        for index in levels:
            before = (len(log.reads), len(log.writes))
            blob = depack(index // 9)
            cpu = prepare(index + 1, 1, 0, blob)
            done = 0
            for _ in range(frames):
                left = irq_frame(cpu)
                if left is None:
                    done += 1
                else:
                    exits[index + 1] = f'${left:04X}'
                    break
            per_level.append({
                'level': index + 1,
                'flag': cpu.mem[FLAG],
                'frames': done,
                'exit': exits.get(index + 1),
                'reads': len(log.reads) - before[0],
                'writes': len(log.writes) - before[1],
            })
    finally:
        c64_startup_order.TracedCPU = original
    return per_level


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--level', type=int, default=0, help='one level (1..108), default: all')
    ap.add_argument('--frames', type=int, default=40, help='IRQ frames per level')
    ap.add_argument('--quiet', action='store_true', help='summary only')
    args = ap.parse_args()
    levels = list(range(108)) if not args.level else [args.level - 1]

    Logged, log = watched_cpu(TracedCPU)
    routes, per_route_level = dynamic_routes(levels, log, Logged)
    per_irq_level = dynamic_irq(levels, log, Logged, args.frames)

    instructions, unknown, sreads, swrites, pointers, flags = static_scan()

    report = {
        'levels': [i + 1 for i in levels],
        'routes': routes,
        'executedInstructions': len(log.executed),
        'reachableInstructions': len(instructions),
        'unknownJumps': [f'${pc:04X}' for pc in sorted(unknown)],
        'region': f'${REGION_LO:04X}-${REGION_HI:04X}',
        'routeAddresses': [f'${a:04X}' for a in ROUTE_ADDRESSES],
        'staticReads': [{'pc': f'${pc:04X}', 'mode': m, 'address': f'${addr:04X}',
                         'onRouteBuffer': addr in ROUTE_SET}
                        for pc, m, addr in sreads],
        'staticWrites': [{'pc': f'${pc:04X}', 'mode': m, 'address': f'${addr:04X}',
                          'onRouteBuffer': addr in ROUTE_SET}
                         for pc, m, addr in swrites],
        'routeBufferReads': [f'${pc:04X}' for pc, m, zp in sreads
                             if m == '(zp),Y' and zp == 0x5C
                             and pc not in range(RECORD_COPY, RECORD_COPY + 0x200)],
        'routeBufferWrites': [f'${pc:04X}' for pc, m, zp in swrites
                              if m == '(zp),Y' and zp == 0x5C],
        'recordWrites': [f'${pc:04X}' for pc, m, zp in swrites
                         if m == '(zp),Y' and zp == 0x5E],
        'recordCopyReads': [f'${pc:04X}' for pc, m, zp in sreads
                            if m == '(zp),Y' and zp == 0x5C
                            and pc in range(RECORD_COPY, RECORD_COPY + 0x200)],
        'pointerWrites': [{'pc': f'${pc:04X}', 'mode': m, 'zp': f'${zp:02X}'}
                          for pc, m, zp in pointers],
        'flagAccesses': [{'pc': f'${pc:04X}', 'mode': m, 'opcode': f'${op:02X}',
                          'mnemonic': mnemonic}
                         for pc, m, op, mnemonic in flags],
        'dynamicReads': len(log.reads),
        'dynamicReadAddresses': sorted({f'${a:04X}' for _, a in log.reads}),
        'dynamicReadPCs': sorted({f'${pc:04X}' for pc, _ in log.reads}),
        'dynamicWrites': len(log.writes),
        'dynamicWriteAddresses': sorted({f'${a:04X}' for _, a in log.writes}),
        'dynamicWritePCs': sorted({f'${pc:04X}' for pc, _ in log.writes}),
        'perLevelRoutes': per_route_level,
        'perLevelIRQ': per_irq_level,
        'flagValues': level_flags(),
    }
    if args.quiet:
        print(json.dumps({
            'routes': report['routes'],
            'reachableInstructions': report['reachableInstructions'],
            'dynamicReads': report['dynamicReads'],
            'dynamicWrites': report['dynamicWrites'],
            'dynamicWritePCs': report['dynamicWritePCs'],
            'routeBufferReads': report['routeBufferReads'],
            'routeBufferWrites': report['routeBufferWrites'],
            'recordWrites': report['recordWrites'],
            'recordCopyReads': report['recordCopyReads'],
            'staticReads': report['staticReads'],
            'flagAccesses': report['flagAccesses'],
        }, separators=(',', ':')))
        return
    print(json.dumps(report, separators=(',', ':')))


if __name__ == '__main__':
    main()
