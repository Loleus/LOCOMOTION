#!/usr/bin/env python3
"""Build the A1 experimental browser fixture from original 6502 initialization.
Requires tools/unpacked_game.bin, the same input used by the component oracles.
The selected fixed seed corresponds to the first c64_core_oracle test case.
"""
import json
from pathlib import Path
from c64_core_oracle import CPU, reference, call, snapshot

cpu=CPU(reference); cpu.mem[1]=0x36
call(cpu,0x69d8)
cpu.mem[0x10]=1;cpu.mem[0x11]=4;cpu.mem[0x12]=5
for address,value in {0x13:2,0x14:5,0x15:10,0x16:3,0x17:3,0x18:4,0x19:1}.items():cpu.mem[address]=value
cpu.mem[0x58]=8;cpu.mem[0x5a]=8;cpu.mem[0x5b]=27
for address in [0x6a29,0x7856,0x7321,0x6a76]:call(cpu,address)
cpu.mem[0x6c0f]=2
out=Path(__file__).resolve().parent.parent/'game/public/c64'
out.mkdir(parents=True,exist_ok=True)
(out/'a1-memory.bin').write_bytes(cpu.mem)
(out/'a1-initial.json').write_text(json.dumps(snapshot(cpu),separators=(',',':'))+'\n')
