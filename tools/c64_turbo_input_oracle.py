#!/usr/bin/env python3
"""Original fire edge/hold, switch gating and turbo divider decisions.
Runs $717E and $6DF5 from the unpacked executable; drawing is intercepted.
$DC00 is a controlled joystick value; this does not emulate hardware timing.
"""
from pathlib import Path
from emu6502 import CPU

mem = (Path(__file__).parent/'unpacked_game.bin').read_bytes()
cpu = CPU(mem); cpu.mem[1] = 0x36; cpu.mem[0x52] = 10

def call(addr):
    cpu.SP=0xff; cpu.push(1); cpu.push(0xff); cpu.PC=addr
    for _ in range(1000):
        if cpu.PC == 0x200: return
        if cpu.PC == 0x7465:
            lo=cpu.pop(); hi=cpu.pop(); cpu.PC=(((hi<<8)|lo)+1)&0xffff
        else: cpu.step()
    raise AssertionError('routine did not return')

def input_step(fire, tile):
    cpu.keyval = 0xef if fire else 0xff
    cpu.mem[0x78e5+10] = tile
    call(0x717e)
    return cpu.mem[0x53],cpu.mem[0x37],cpu.mem[0x78e5+10]

def decision(divider):
    cpu.mem[0x3f]=divider; cpu.mem[0x6c17]=2; cpu.PC=0x6df5
    for _ in range(30):
        if cpu.PC in (0x6e0e,0x6e20): return cpu.PC == 0x6e0e
        cpu.step()
    raise AssertionError('decision did not terminate')

assert input_step(False, 1)[:1] == (0,)
a=input_step(True, 0); assert a[:2] == (255,255) and decision(2)
assert input_step(True, 1)[:2] == (255,255) and decision(2) # hold: no new edge
assert input_step(False, 1)[0] == 0 and not decision(2)
a=input_step(True,1); assert a[0:2] == (255,0) and a[2] != 1 and not decision(2)
assert input_step(True,0)[:2] == (255,0) and not decision(2) # switch press stays gated until release
assert input_step(False,0)[0] == 0
assert input_step(True,0)[:2] == (255,255) and decision(2)
print('Original fire edge/hold and switch gate: verified; turbo is momentary, binary, divider bypass')
