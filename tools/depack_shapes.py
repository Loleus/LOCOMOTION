"""depack_shapes.py — emulate the game's resident depacker ($CFA0 -> $B500)
to decompress SHAPES files. KERNAL LOAD intercepted: file payload injected
at $4000. Stream cursor ($AE),Y expected to read the buffer."""
import sys
sys.path.insert(0,'/home/user/LOCOMOTION/tools')
from emu6502 import CPU

g = open('/home/user/LOCOMOTION/tools/unpacked_game.bin','rb').read()
sh = open('/home/user/LOCOMOTION/asm/SHAPES1     MPIC.PRG','rb').read()[2:]

mem = bytearray(g)
# inject payload at $4000
mem[0x4000:0x4000+len(sh)] = sh
# stream cursor base: driver reads ($AE),Y starting Y=$F2 -> buffer $4000
# => pointer $AE/$AF = $4000 - $F2 = $3F0E
mem[0xAE] = 0x0E; mem[0xAF] = 0x3F

cpu = CPU(mem)
cpu.SP = 0x80
cpu.mem[1] = 0x37
cpu.PC = 0xCFA0

sentinel = 0xFFFF
cpu.mem[0xFFFE] = 0xFF; cpu.mem[0xFFFF] = 0xFF  # RTS to $FFFF if anything RTSes wild

def kernal_hook():
    pc = cpu.PC
    if pc == 0xFFD5:  # LOAD
        # file already injected at $4000; A=0 (load), return success
        cpu.A = 0
        cpu.C = 0
        hi = cpu.mem[0x0100 + ((cpu.SP+1) & 0xFF)]
        lo = cpu.mem[0x0100 + ((cpu.SP+2) & 0xFF)]
        cpu.SP = (cpu.SP + 2) & 0xFF
        cpu.PC = (hi << 8) | lo
        return True
    if pc == 0xFFBA:  # SETNAM - ignore
        hi = cpu.mem[0x0100 + ((cpu.SP+1) & 0xFF)]
        lo = cpu.mem[0x0100 + ((cpu.SP+2) & 0xFF)]
        cpu.SP = (cpu.SP + 2) & 0xFF
        cpu.PC = (hi << 8) | lo
        return True
    return False

steps = 0
watch = {}
try:
    while steps < 15_000_000:
        if cpu.PC in (0xFFD5, 0xFFBA):
            if kernal_hook(): continue
        if cpu.PC == sentinel:
            print("RTS to sentinel at", steps); break
        if cpu.PC == 0x0000:
            print("PC=0000 at", steps); break
        cpu.step()
        steps += 1
        if steps % 2_000_000 == 0:
            print("... %dM PC=$%04X 01=%02X AE=%04X" % (steps//1_000_000, cpu.PC, cpu.mem[1], cpu.mem[0xAE]|cpu.mem[0xAF]<<8), flush=True)
except Exception as e:
    print("EXC", e, "at $%04X" % cpu.PC, "after", steps)

out = bytes(cpu.mem)
open('/home/user/LOCOMOTION/tools/mem_after_depack.bin','wb').write(out)
# which regions changed vs unpacked_game?
regions = {}
for base in range(0x0000, 0x10000, 0x400):
    d = sum(1 for a,b in zip(g[base:base+0x400], out[base:base+0x400]) if a!=b)
    if d: regions[base] = d
print("changed 1K regions:")
for base,d in sorted(regions.items()):
    print("  $%04X-$%04X: %d bytes" % (base, base+0x3FF, d))
