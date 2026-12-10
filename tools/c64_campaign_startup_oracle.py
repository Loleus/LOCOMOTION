#!/usr/bin/env python3
"""Original start-of-level chain for the whole campaign.

For every one of the 108 campaign levels and every possible raster low byte
the real seeding routine ($6802), the real level start ($69D8/$6A29/$7856/
$7321) and the real station-counter routine ($6A76) are executed on the 6502
emulator. The original scheduler ($6AB3) is then driven, so the RNG state
after the bootstrap becomes observable: pointer $58/$59, counters $5A/$5B and
the drawn value of the first station warning.

Controlled VIC register values are inputs, not a raster timing model. No IRQ,
movement, drawing, delivery or hardware raster runs.

Two scheduler runs are used per level:
  * a perturbed run (every station counter set to 1) that reaches the warning
    on the first firing, so the RNG draw is observable for every raster byte;
    the draw depends only on the bootstrap RNG state and the memory byte, not
    on the counter values;
  * a natural run on a sample of raster bytes, which waits for the first
    counter to reach zero exactly as the original does.
"""
import argparse
import json
from pathlib import Path

from depack4 import run
from emu6502 import CPU

ROOT = Path(__file__).resolve().parent.parent
MEMORY = (ROOT / 'tools/unpacked_game.bin').read_bytes()


class Raster(CPU):
    """$D012/$D011 as controlled VIC reads; everything else is shared."""

    def __init__(self, mem, low=0, control=0):
        super().__init__(mem)
        self.low = low
        self.control = control

    def rd(self, address):
        if address == 0xD012:
            return self.low
        if address == 0xD011:
            return self.control
        return super().rd(address)


def call(cpu, addr, limit=400000):
    """Run a routine that ends in RTS."""
    cpu.SP = 255
    cpu.push(1)
    cpu.push(255)
    cpu.PC = addr
    for _ in range(limit):
        if cpu.PC == 0x0200:
            return
        cpu.step()
    raise RuntimeError(f'${addr:04X} at ${cpu.PC:04X}')


def payloads():
    out = []
    for letter in 'ABCDEFGHIJKL':
        data, _, _, _, _, _, ok, note = run(str(ROOT / f'asm/LOCOMOTION DATA{letter}.PRG'), False)
        if not ok:
            raise RuntimeError(note)
        out.append(bytes(data.mem[0x7b00:0x7cc8]))
    return out


def apply_level(cpu, group, level, payload):
    """Copy the DATA payload and the level record, then run the level start.

    $69D8 resets the screen and sets $59=$68; $6A29 copies the level
    parameters, $7856 copies the tile map, $7321 discovers the stations.
    """
    cpu.mem[0x7b00:0x7cc8] = payload
    record = 0x7BF0 + 24 * level
    w = [cpu.mem[record + 2 * i + 1] for i in range(8)]
    for address, value in zip((0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19),
                              (w[0], w[1], w[3], w[4], w[5], w[6], w[7])):
        cpu.mem[address] = value
    call(cpu, 0x69D8)
    for address in (0x6A29, 0x7856, 0x7321):
        call(cpu, address)


def level_cpu(group, level, payload):
    """CPU after the original level start, ready for $6A76."""
    cpu = Raster(MEMORY)
    cpu.mem[1] = 0x36
    before = (cpu.mem[0x58], cpu.mem[0x5a], cpu.mem[0x5b])
    apply_level(cpu, group, level, payload)
    after = (cpu.mem[0x58], cpu.mem[0x5a], cpu.mem[0x5b])
    if before != after:
        raise RuntimeError('the level start changes the RNG state')
    if cpu.mem[0x59] != 0x68:
        raise RuntimeError('$69D8 does not set the RNG pointer high byte to $68')
    return cpu


def seed_rng(cpu, low, control):
    """The real $6802 seeding: $D012 -> $5A/$58, $D011 -> $5B."""
    cpu.low = low
    cpu.control = control
    cpu.PC = 0x6802
    while cpu.PC != 0x680E:
        cpu.step()
    if (cpu.mem[0x58], cpu.mem[0x5a], cpu.mem[0x5b]) != (low, low, control):
        raise RuntimeError('the seeding routine did not store the VIC bytes')


def scheduler_step(cpu):
    """One $6AB3 scheduler firing (the $3C timer is forced to expire)."""
    cpu.mem[0x3C] = 0
    call(cpu, 0x6AB3)


def warning_state(cpu, count):
    """The station whose blink counter is 100, with the RNG state."""
    blinks = list(cpu.mem[0x6C6A:0x6C6A + count])
    if 100 not in blinks:
        return None
    station = blinks.index(100)
    return {
        'station': station,
        'counter': cpu.mem[0x6C7E + station],
        'destination': cpu.mem[0x6C22],
        'reserved': cpu.mem[0x6C24],
        'pointer': cpu.mem[0x58] | cpu.mem[0x59] << 8,
        'counterA': cpu.mem[0x5A],
        'counterB': cpu.mem[0x5B],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--level', type=int, choices=range(1, 109), metavar='1..108')
    parser.add_argument('--seeds', type=int, default=256, help='raster low bytes 0..seeds-1')
    parser.add_argument('--control', type=lambda s: int(s, 0), default=0, choices=range(256))
    parser.add_argument('--natural', type=int, default=32,
                        help='raster bytes per level that also wait for the natural first warning')
    args = parser.parse_args()
    if args.seeds < 1 or args.seeds > 256:
        parser.error('--seeds must be 1..256')

    data = payloads()
    cases = []
    for group in range(12):
        for level in range(9):
            campaign = group * 9 + level + 1
            if args.level and campaign != args.level:
                continue
            cpu = level_cpu(group, level, data[group])
            count = cpu.mem[0x6C23] + 1
            interval = cpu.mem[0x3D]
            cap = cpu.mem[0x6C18]
            divider = cpu.mem[0x6C17]
            # The whole RNG read path $6800-$6BFF must not depend on the level.
            path = bytes(cpu.mem[0x6800:0x6C00])
            snapshot = bytes(cpu.mem)
            seeds = []
            for low in range(args.seeds):
                cpu.mem[:] = snapshot
                seed_rng(cpu, low, args.control)
                call(cpu, 0x6A76)
                counters = list(cpu.mem[0x6C7E:0x6C7E + count])
                pointer = cpu.mem[0x58] | cpu.mem[0x59] << 8
                counter_a = cpu.mem[0x5A]
                counter_b = cpu.mem[0x5B]
                reads = [cpu.mem[0x6800 + low + k] for k in range(count)]
                # Perturbed run: the warning (and with it the RNG draw) is
                # reached on the first firing for every raster byte.
                for station in range(count):
                    cpu.mem[0x6C7E + station] = 1
                cpu.mem[0x3C] = 0
                draw_pointer = cpu.mem[0x58] | cpu.mem[0x59] << 8
                draw_byte = cpu.mem[draw_pointer]
                draw_a = cpu.mem[0x5A]
                draw_b = cpu.mem[0x5B]
                call(cpu, 0x6AB3)
                warning = warning_state(cpu, count)
                if warning is None:
                    raise RuntimeError(f'no station warning for level {campaign} seed {low}')
                warning['rawDraw'] = draw_byte ^ draw_a ^ draw_b
                warning['drawByte'] = draw_byte
                warning['pointerBefore'] = draw_pointer
                warning['counterABefore'] = [draw_a, draw_b]
                # Natural run: wait for the first counter to reach zero.
                natural = None
                if low < args.natural:
                    cpu.mem[:] = snapshot
                    seed_rng(cpu, low, args.control)
                    call(cpu, 0x6A76)
                    for firing in range(1, 300):
                        draw_pointer = cpu.mem[0x58] | cpu.mem[0x59] << 8
                        draw_byte = cpu.mem[draw_pointer]
                        draw_a = cpu.mem[0x5A]
                        draw_b = cpu.mem[0x5B]
                        scheduler_step(cpu)
                        found = warning_state(cpu, count)
                        if found:
                            found['firings'] = firing
                            found['logicTicks'] = firing * (interval + 1)
                            found['rawDraw'] = draw_byte ^ draw_a ^ draw_b
                            found['drawByte'] = draw_byte
                            natural = found
                            break
                    if natural is None:
                        raise RuntimeError(f'no natural warning for level {campaign} seed {low}')
                seeds.append({
                    'seed': low,
                    'counters': counters,
                    'reads': reads,
                    'pointer': pointer,
                    'counterA': counter_a,
                    'counterB': counter_b,
                    'warning': warning,
                    'natural': natural,
                })
            # Campaign transition: the next level starts on the same CPU and
            # must re-seed the generator and rebuild the station counters.
            transition = None
            if campaign < 108:
                nxt = campaign + 1
                g2, l2 = (nxt - 1) // 9, (nxt - 1) % 9
                apply_level(cpu, g2, l2, data[g2])
                low2 = 1
                seed_rng(cpu, low2, args.control)
                call(cpu, 0x6A76)
                count2 = cpu.mem[0x6C23] + 1
                transition = {
                    'level': nxt,
                    'seed': low2,
                    'stations': count2,
                    'counters': list(cpu.mem[0x6C7E:0x6C7E + count2]),
                    'pointer': cpu.mem[0x58] | cpu.mem[0x59] << 8,
                    'counterA': cpu.mem[0x5A],
                    'counterB': cpu.mem[0x5B],
                }
            cases.append({
                'level': campaign,
                'name': chr(65 + group) + str(level + 1),
                'stations': count,
                'interval': interval,
                'cap': cap,
                'divider': divider,
                'rngPath': path.hex(),
                'seeds': seeds,
                'transition': transition,
            })
    print(json.dumps(cases, separators=(',', ':')))


if __name__ == '__main__':
    main()
