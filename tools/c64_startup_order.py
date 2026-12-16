#!/usr/bin/env python3
"""Source-derived startup order and scheduler frequency for the original.

Runs the real IRQ handler at $6DC0 once per simulated PAL frame after a full
$6909 initialization and records which source routines the handler calls, in
which order, and with which state.  Nothing here models the VIC, the raster
IRQ or sprite DMA: the frame boundary is the handler entry, so the frame
number is an index, not a hardware timestamp.

Emitted per run:
  initial       $6C7E station counters after $6A76
  interval      $3D, the $6AB3 timer reload
  divider       $6C17, the frame gate of the IRQ handler's logic chain
  required      $6C18, the maximum number of trains in flight
  stations      number of stations, $6C23 plus one
  station_addrs $6C92, the tile map index of every station
  station_tiles the station tile code $1E..$21 of every station
  destination0  $6C22 after initialization
  frames        the tracked calls of every handler run
  dest          $6C22 sampled at every $6BAF entry
  bodies        number of $71E0 destination advances
  births        slot, home station and destination of every materialisation

Usage:
  python3 tools/c64_startup_order.py --level 1 --seed 1 --frames 600
  python3 tools/c64_startup_order.py --level 1 --seeds 4 --frames 600
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from depack4 import run
from emu6502 import CPU

ROOT = Path(__file__).resolve().parent.parent
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()

# $6BAF materialises, $6AB3 schedules, $6BA0 counts the warning down and
# $750E/$70CF/$7053/$7002 are the movement, collision, crash and clock steps.
# $71E0 is the destination advance inside $6AB3.
TRACKED = {
    0x6BAF: 'materialise',
    0x6AB3: 'schedule',
    0x6BA0: 'warn',
    0x750E: 'move',
    0x70CF: 'collide',
    0x7053: 'crash',
    0x7002: 'clock',
    0x71E0: 'destination',
}
CHAIN = ['schedule', 'move', 'collide', 'crash', 'clock', 'warn']


class TracedCPU(CPU):
    def __init__(self, mem):
        super().__init__(mem)
        self.calls = []
        self.dest = []
        self.bodies = 0

    def step(self):
        if self.PC in TRACKED:
            self.calls.append(TRACKED[self.PC])
            if self.PC == 0x6BAF:
                self.dest.append(self.mem[0x6C22])
            elif self.PC == 0x71E0:
                self.bodies += 1
        super().step()


def call(c, addr):
    """Run a routine that ends in RTS."""
    c.SP = 0xFF
    c.push(0x01)
    c.push(0xFF)
    c.PC = addr
    for _ in range(400000):
        if c.PC == 0x0200:
            return
        c.step()
    raise RuntimeError(hex(addr))


def call_irq(c):
    """Run the $6DC0 IRQ handler, which ends in RTI."""
    c.SP = 0xFF
    c.push(0x34)      # processor status
    c.push(0x00)      # return address low
    c.push(0x00)      # return address high
    c.PC = 0x6DC0
    for _ in range(400000):
        if c.PC == 0x0000:
            return
        c.step()
    raise RuntimeError('irq')


def depack(group):
    """Unpack one DATA executable; the result is reused for every seed."""
    data, _, _, _, _, _, ok, note = run(
        str(ROOT / f'asm/LOCOMOTION DATA{chr(65 + group)}.PRG'), False)
    if not ok:
        raise RuntimeError(note)
    return data.mem


def prepare(level, seed, control, blob=None):
    """Full $6909 initialization of one campaign level."""
    group, level_in_group = divmod(level - 1, 9)
    if blob is None:
        blob = depack(group)
    c = TracedCPU(MEMORY)
    c.mem[1] = 0x36
    c.mem[0x7B00:0x7CC8] = blob[0x7B00:0x7CC8]
    call(c, 0x69D8)
    record = 0x7BF0 + 24 * level_in_group
    w = [c.mem[record + 2 * i + 1] for i in range(8)]
    for a, v in zip([0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19],
                    [w[0], w[1], w[3], w[4], w[5], w[6], w[7]]):
        c.mem[a] = v
    c.mem[0x58] = seed
    c.mem[0x5A] = seed
    c.mem[0x5B] = control
    c.mem[0x20] = 0
    call(c, 0x6909)
    size = c.mem[0x6C23] + 1
    c.initial = list(c.mem[0x6C7E:0x6C7E + size])
    c.destination0 = c.mem[0x6C22]
    # $7321 scans the tile map at $78E5 and stores the map index of every
    # station tile in $6C92; the station count minus one is $6C23, the
    # modulus the destination index wraps against in $71E0.
    c.station_addrs = list(c.mem[0x6C92:0x6C92 + size])
    c.station_tiles = [c.mem[0x78E5 + a] for a in c.station_addrs]
    return c


def trace(c, frames):
    """Run the IRQ handler once per frame and collect the source state."""
    size = c.mem[0x6C23] + 1
    calls = []
    dest = []
    births = []
    bodies = 0
    previous = list(c.mem[0x6C26:0x6C2D])
    for frame in range(1, frames + 1):
        c.calls = []
        c.dest = []
        call_irq(c)
        calls.append(list(c.calls))
        dest.extend(c.dest)
        bodies += c.bodies
        c.bodies = 0
        # $6BAF sets $6C26,X to 2 for a materialised slot; $6C2D,X keeps the
        # destination that $6AE5 read at that moment.
        current = list(c.mem[0x6C26:0x6C2D])
        for slot in range(7):
            if previous[slot] != 2 and current[slot] == 2:
                births.append({
                    'frame': frame,
                    'slot': slot,
                    'home': c.mem[0x6CA6 + c.mem[0xA2 + 4 * slot]],
                    'dest': c.mem[0x6C2D + slot],
                })
        previous = current
    return {
        'initial': list(c.initial),
        'interval': c.mem[0x3D],
        'divider': c.mem[0x6C17],
        'required': c.mem[0x6C18],
        'stations': c.mem[0x6C23] + 1,
        'station_addrs': list(c.station_addrs),
        'station_tiles': list(c.station_tiles),
        'destination0': c.destination0,
        'frames': calls,
        'dest': dest,
        'bodies': bodies,
        'births': births,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--level', type=int, default=1, choices=range(1, 109))
    ap.add_argument('--seed', type=int, default=1, choices=range(0, 257))
    ap.add_argument('--seeds', type=int, default=0, choices=range(0, 257),
                    help='run the seeds 0..N-1 instead of a single --seed')
    ap.add_argument('--seed-list', type=str, default='',
                    help='comma separated seeds, for example 1,2,3')
    ap.add_argument('--frames', type=int, default=600)
    ap.add_argument('--control', type=lambda s: int(s, 0), default=0,
                    help='$5B; the original control byte is always 0')
    args = ap.parse_args()

    if args.seed_list:
        seeds = [int(part) for part in args.seed_list.split(',') if part != '']
    elif args.seeds:
        seeds = list(range(args.seeds))
    else:
        seeds = [args.seed]
    blob = depack((args.level - 1) // 9)
    rows = []
    for seed in seeds:
        c = prepare(args.level, seed, args.control, blob)
        row = trace(c, args.frames)
        row.update({'level': args.level, 'seed': seed, 'control': args.control})
        rows.append(row)
    print(json.dumps(rows if (args.seeds or args.seed_list) else rows[0],
                     separators=(',', ':')))


if __name__ == '__main__':
    main()
