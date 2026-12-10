#!/usr/bin/env python3
"""Source-execution audit of raster bit 8 and mutable RNG input.

Controlled register values and artificially positioned RNG pointer are test
inputs, not a claim about real VIC timing or how often a long game reaches
that address. No runtime CPU emulation is used by the HD game.
"""
from pathlib import Path
from depack4 import run
from emu6502 import CPU

root = Path(__file__).resolve().parent.parent
snapshot = (root / 'tools/unpacked_game.bin').read_bytes()
data, _, _, _, _, _, ok, note = run(str(root / 'asm/LOCOMOTION DATAA.PRG'), False)
if not ok:
    raise RuntimeError(note)

def call(c, pc):
    c.SP = 255
    c.push(1)
    c.push(255)
    c.PC = pc
    for _ in range(400000):
        if c.PC == 0x200:
            return
        c.step()
    raise RuntimeError(hex(pc))

class RasterReads(CPU):
    def __init__(self, mem, low, control):
        super().__init__(mem)
        self.low, self.control = low, control
    def rd(self, address):
        if address == 0xd012:
            return self.low
        if address == 0xd011:
            return self.control
        return super().rd(address)

# Independent reads also cover the representation of a line boundary; this
# does not simulate its probability or calculate its VIC cycle timing.
for low, control in ((42, 0), (42, 0x80), (255, 0x80), (55, 0)):
    raster = RasterReads(snapshot, low, control)
    raster.PC = 0x6802
    while raster.PC != 0x680e:
        raster.step()
    assert (raster.mem[0x58], raster.mem[0x5a], raster.mem[0x5b]) == (low, low, control)
print('$6802 reads the low byte and control byte independently, including boundary inputs')

c = CPU(snapshot)
c.mem[1] = 0x36
c.mem[0x7b00:0x7cc8] = data.mem[0x7b00:0x7cc8]
call(c, 0x69d8)
record = 0x7bf0
words = [c.mem[record + 2*i + 1] for i in range(8)]
for a, v in zip((0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19),
                (words[0], words[1], words[3], words[4], words[5], words[6], words[7])):
    c.mem[a] = v
for a in (0x6a29, 0x7856, 0x7321):
    call(c, a)
pre = bytes(c.mem)
count = c.mem[0x6c23] + 1

# $5B differs in bit 7 only, so incrementing modulo 256 preserves that
# difference at every draw. Test the actual $6A76 instructions as well.
for seed in range(256):
    states = []
    for control in (0, 0x80):
        c = CPU(pre)
        c.mem[0x58] = c.mem[0x5a] = seed
        c.mem[0x5b] = control
        call(c, 0x6a76)
        states.append(list(c.mem[0x6c7e:0x6c7e + count]))
    assert states[1] == [x ^ 0x80 for x in states[0]], (seed, states)
print(f'256 paired $6A76 seeds: all {count} counters XOR $80 when raster high bit flips')

# Original $71E0 advances the destination byte in mutable RAM. Positioning
# the pointer here isolates the effect; it does not imply when it occurs.
c = CPU(pre)
c.mem[0x6c22] = 0
c.mem[0x6c23] = 2
call(c, 0x71e0)
assert c.mem[0x6c22] == 1 and snapshot[0x6c22] == 0
c.mem[0x58], c.mem[0x59], c.mem[0x5a], c.mem[0x5b] = 0x22, 0x6c, 0, 0
call(c, 0x71f1)
assert c.A == 1
print('$71E0 changed $6C22 from snapshot 0 to live 1; $71F1 reads 1, not 0')
