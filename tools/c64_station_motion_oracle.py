#!/usr/bin/env python3
"""Run original A1 board initialization, B→A creation and movement.

Uses the DATAA payload already in the captured game memory. Invokes original
6502 routines for board preparation, station discovery, train creation and
movement, including route transitions and accepted clicks at blocked switches.
Stops before delivery; this is a focused oracle, not a complete playable emulator.
"""
import json
from pathlib import Path
from emu6502 import CPU

cpu=CPU((Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes());cpu.mem[1]=0x36
cpu.mem[0x10]=0;cpu.mem[0x11]=2;cpu.mem[0x12]=0
for address,value in {0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1}.items():cpu.mem[address]=value
cpu.mem[0x58]=0;cpu.mem[0x59]=0x68;cpu.mem[0x5a]=0;cpu.mem[0x5b]=27

def call(address,x=None):
    cpu.SP=0xff;cpu.push(1);cpu.push(0xff);cpu.PC=address
    if x is not None:cpu.X=x
    for _ in range(400000):
        if cpu.PC==0x200:return
        cpu.step()
    raise RuntimeError(f'${address:04x} did not return')

for address in [0x6a29,0x7856,0x7321,0x6a76]:call(address)
if cpu.mem[0x6c23] != 2:raise AssertionError('A1 should have three stations')
cpu.mem[0x6c22]=0 # destination A
call(0x6ae5,x=1)  # station B
# Capture the actual current board, route-pointer tables and path instructions.
import base64
memory=base64.b64encode(cpu.mem).decode('ascii')
def state():
    return {'pointer':cpu.mem[0xa0]|cpu.mem[0xa1]<<8,'x':cpu.mem[0x781d],
            'y':cpu.mem[0x781e],'delay':cpu.mem[0x77],'animation':cpu.mem[0x70],
            'tileIndex':cpu.mem[0xa2], 'entry':cpu.mem[0xa3]}
initial=state();states=[]
blocked=0
for _ in range(1200):
    pointer=cpu.mem[0xa0]|cpu.mem[0xa1]<<8
    if pointer and cpu.mem[pointer] == 0xfe: break
    click=None
    if pointer == 0:
        blocked+=1
        if blocked==10:
            tile=cpu.mem[0xa2];before=cpu.mem[0x78e5+tile]
            cpu.mem[0x52]=tile
            # Enter the original click handler just after its button check.
            call(0x7183)
            click={'tile':tile,'before':before,'after':cpu.mem[0x78e5+tile]}
            if click['after']==before:raise AssertionError('click did not change switch')
            blocked=0
    else:
        blocked=0
    call(0x750e)
    if cpu.mem[0x6c26] != 2: break  # delivery/destruction not handled here
    states.append({**state(),'click':click})
print(json.dumps({'memory':memory,'initial':initial,'states':states},separators=(',',':')))
