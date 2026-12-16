"""depack4.py — MPIC depack with CORRECT semantics.

Model derived from driver $CF60-$CF9F + installer $CFA0-$CFC3:
- KERNAL LOAD ($FFD5) loads PRG to its header address and leaves $AE/$AF = end pointer.
- Driver: DEC $AF (high byte), LDY #$F2 -> reads last 14 bytes of file via ($AE),Y wrap:
  tail[0]->stack, tail[1..3]->$B682/$B692/$B693 (len-table patches), tail[4..13]->ZP $F6-$FF.
- ZP: F7/F8 = stream end marker, FA/FB = bitbyte/bitcount init, FC/FD = output ptr,
  FE/FF = stream ptr (reads downward), F6 = param, F9 = param.
- Stream read via LDA ($FF,X) with X=$FF == pointer at $FE/$FF, decremented per byte.
"""
import sys
from pathlib import Path
from emu6502 import CPU

GAME = Path(__file__).resolve().parent / 'unpacked_game.bin'

def run(prg_path, verbose=True):
    game = GAME.read_bytes()
    prg = Path(prg_path).read_bytes()
    load = prg[0] | prg[1] << 8
    payload = prg[2:]
    end = load + len(payload)

    class CPUX(CPU):
        def __init__(self, mem):
            super().__init__(mem)
            self.wlog = []          # (pc, addr, val) writes from depack code only
        def wr(self, a, v):
            a &= 0xFFFF; v &= 0xFF
            if 0xB400 <= self.PC < 0xB700 and len(self.wlog) < 400000:
                self.wlog.append((self.PC, a, v))
            super().wr(a, v)

    mem = bytearray(game)
    mem[load:load + len(payload)] = payload
    mem[0xAE] = end & 0xFF
    mem[0xAF] = end >> 8
    below = bytes(mem[0x3FFD:0x4000])   # 3 stream bytes below file start

    cpu = CPUX(mem)
    cpu.mem[1] = 0x37
    cpu.SP = 0xFF
    cpu.PC = 0xCFA0                     # installer: template copy -> LOAD -> JSR $B500

    exhausted = [False]
    steps = [0]

    def ret():
        # 6502 JSR pushes the address of the last operand byte. A hooked
        # KERNAL routine must return like RTS, i.e. increment that address.
        lo = cpu.pop(); hi = cpu.pop()
        cpu.PC = (((hi << 8) | lo) + 1) & 0xFFFF

    try:
        while steps[0] < 30_000_000:
            pc = cpu.PC
            if pc == 0xFFD5:            # LOAD: file already injected; set end pointer, A=0
                cpu.mem[0xAE] = end & 0xFF
                cpu.mem[0xAF] = end >> 8
                cpu.A = 0; cpu.C = 0
                ret(); continue
            if pc in (0xFFBA, 0xFFBD, 0xFFC0, 0xFFC9, 0xFFCF, 0xFFD2):
                ret(); continue
            if pc == 0xCFC2:            # depacker returned; installer restores its template
                return cpu, payload, load, end, below, steps[0], True, exhausted[0]
            fe = cpu.mem[0xFE] | cpu.mem[0xFF] << 8
            if fe == 0x3FFC and not exhausted[0] and steps[0] > 1000:
                exhausted[0] = True
                if verbose:
                    print('  stream exhausted (FE/FF=$3FFC) at step', steps[0])
            cpu.step(); steps[0] += 1
    except Exception as e:
        return cpu, payload, load, end, below, steps[0], False, '%s at $%04X' % (e, cpu.PC)
    return cpu, payload, load, end, below, steps[0], False, 'step cap'

def report(cpu, payload, load, end, below, steps, ok, note, name):
    print('=== %s: load=$%04X end=$%04X steps=%d ok=%s note=%s' % (name, load, end, steps, ok, note))
    print('  below-file $3FFD-$3FFF:', ' '.join('%02X' % b for b in below))
    print('  patched len table $B680:', ' '.join('%02X' % b for b in cpu.mem[0xB680:0xB694]))
    print('  ZP F6-FF:', ' '.join('%02X' % cpu.mem[a] for a in range(0xF6, 0x100)))
    print('  $4A=%02X  AE/AF=$%02X%02X' % (cpu.mem[0x4A], cpu.mem[0xAF], cpu.mem[0xAE]))
    wl = cpu.wlog
    if wl:
        addrs = [a for _, a, _ in wl]
        lo, hi = min(addrs), max(addrs)
        print('  writes from depack code: %d, span $%04X-$%04X' % (len(wl), lo, hi))
        print('  first 12:', ' '.join('%02X' % v for _, _, v in wl[:12]))
        print('  last 12: ', ' '.join('%02X' % v for _, _, v in wl[-12:]))
    return wl

if __name__ == '__main__':
    import glob
    files = sys.argv[1:] or sorted(glob.glob('/home/user/LOCOMOTION/asm/SHAPES*'))
    for f in files:
        cpu, payload, load, end, below, steps, ok, note = run(f)
        report(cpu, payload, load, end, below, steps, ok, note, f.split('/')[-1])
        out = open('/home/user/LOCOMOTION/tools/mem_depack4.bin', 'wb')
        out.write(bytes(cpu.mem)); out.close()
        break   # first file only for now
