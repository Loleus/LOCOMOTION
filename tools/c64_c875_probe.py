#!/usr/bin/env python3
"""Probe: who calls $C875 and what does it copy?

$C875 copies a 64 byte block from a pointer pair $5C/$5D to $5E/$5F with
an unrolled loop.  Its caller $71AF passes the block index in Y and the
slot in X.  This probe records the caller, the pointer values, the block
index and the real source and destination addresses of every byte the
copy touches, and it dumps the runtime contents of the tables the
routine indexes.
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

import c64_startup_order  # noqa: E402
from c64_startup_order import TracedCPU, call_irq, depack, prepare  # noqa: E402

MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()
COPY = 0xC875
COPY_END = 0xC980


def main() -> None:
    calls = []
    reads = []
    writes = []
    state = {'ip': 0}

    class Probe(TracedCPU):
        def step(self):
            state['ip'] = self.PC
            if self.PC == COPY:
                lo = self.mem[0x100 + self.SP + 1]
                hi = self.mem[0x100 + self.SP + 2]
                calls.append({
                    'caller': lo | (hi << 8),
                    'src': self.mem[0x5C] | (self.mem[0x5D] << 8),
                    'dst': self.mem[0x5E] | (self.mem[0x5F] << 8),
                    'x': self.X,
                    'y': self.Y,
                })
            super().step()

        def rd(self, a):
            a &= 0xFFFF
            if COPY <= state['ip'] < COPY_END:
                reads.append((state['ip'], a))
            return super().rd(a)

        def wr(self, a, v):
            a &= 0xFFFF
            if COPY <= state['ip'] < COPY_END:
                writes.append((state['ip'], a))
            super().wr(a, v)

    original = c64_startup_order.TracedCPU
    c64_startup_order.TracedCPU = Probe
    try:
        for level in (1, 79):
            blob = depack((level - 1) // 9)
            cpu = prepare(level, 1, 0, blob)
            print('--- level {} ---'.format(level))
            print('zero page $70..$76 =', [cpu.mem[0x70 + i] for i in range(7)])
            print('runtime $C810..$C83A =', cpu.mem[0xC810:0xC83A].hex(' '))
            print('runtime $C860..$C875 =', cpu.mem[0xC860:0xC875].hex(' '))
            calls.clear()
            reads.clear()
            writes.clear()
            for _ in range(5):
                call_irq(cpu)
    finally:
        c64_startup_order.TracedCPU = original

    print('calls of $C875:', len(calls))
    for e in calls[:8]:
        print('  caller=${:04X} x={} y={} src=${:04X} dst=${:04X}'.format(
            e['caller'], e['x'], e['y'], e['src'], e['dst']))
    print('bytes read :', len(reads))
    print('bytes write:', len(writes))
    if writes:
        addrs = sorted({w[1] for w in writes})
        print('  write range: ${:04X}..${:04X}'.format(addrs[0], addrs[-1]))
        print('  write addrs:', ' '.join('${:04X}'.format(a) for a in addrs))
    if reads:
        addrs = sorted({r[1] for r in reads})
        print('  read range : ${:04X}..${:04X}'.format(addrs[0], addrs[-1]))


if __name__ == '__main__':
    main()
