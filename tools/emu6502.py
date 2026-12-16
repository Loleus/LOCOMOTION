# 6502 emulator with C64 bank mapping ($01), illegal opcodes, KERNAL stub
class CPU:
    def __init__(self, mem):
        self.mem = bytearray(mem)
        self.kernal = bytearray([0x60])*0x2000   # stub: RTS everywhere
        self.basic  = bytearray([0x60])*0x2000
        self.char   = bytearray([0x60])*0x1000
        self.A=0; self.X=0; self.Y=0; self.SP=0xFF; self.PC=0
        self.C=0; self.Z=0; self.I=1; self.D=0; self.V=0; self.N=0

    def rd(self,a):
        a &= 0xFFFF
        b = self.mem[1]
        hiram, loram, charen = b & 2, b & 1, b & 4
        # 6510 memory configuration: I/O or character ROM appears at
        # $D000-$DFFF when either HIRAM or LORAM is set, not only HIRAM.
        io_visible = bool((hiram or loram) and charen)
        if io_visible:
            if a == 0xD012:
                self.raster = (getattr(self, 'raster', 0) + 1) % 313
                return self.raster & 255
            if a == 0xD011:
                return 0x1B
            if a in (0xDC00, 0xDC01):
                return getattr(self, 'keyval', 0xFF)
        if 0xA000 <= a < 0xC000 and hiram and loram:
            return self.basic[a - 0xA000]
        if 0xD000 <= a < 0xE000 and (hiram or loram):
            return 0 if charen else self.char[a - 0xD000]
        if 0xE000 <= a < 0x10000 and hiram:
            return self.kernal[a - 0xE000]
        return self.mem[a]

    def wr(self,a,v):
        a &= 0xFFFF; v &= 0xFF
        b = self.mem[1]
        hiram, loram, charen = b & 2, b & 1, b & 4
        if 0xD000 <= a < 0xE000 and (hiram or loram) and charen:
            return  # I/O write: peripheral not modeled
        # Writes go to RAM underneath visible BASIC/KERNAL/character ROM.
        self.mem[a] = v
    def rd16(self,a): return self.rd(a)|(self.rd(a+1)<<8)
    def push(self,v): self.wr(0x100+self.SP, v); self.SP=(self.SP-1)&0xFF
    def pop(self): self.SP=(self.SP+1)&0xFF; return self.rd(0x100+self.SP)
    def nz(self,v):
        v&=0xFF; self.Z=(v==0); self.N=(v&0x80)!=0; return v
    def step(self):
        pc=self.PC
        op=self.rd(pc); self.PC=(pc+1)&0xFFFF
        def imm(): a=self.PC; self.PC=(a+1)&0xFFFF; return a
        def zp(): return self.rd(imm())
        def zpx(): return (self.rd(imm())+self.X)&0xFF
        def zpy(): return (self.rd(imm())+self.Y)&0xFF
        def ab(): a=self.PC; self.PC=(a+2)&0xFFFF; return self.rd16(a)
        def abx(): return (ab()+self.X)&0xFFFF
        def aby(): return (ab()+self.Y)&0xFFFF
        def izx(): return self.rd16((self.rd(imm())+self.X)&0xFF)
        def izy():
            z=self.rd(imm()); return ((self.rd(z)|(self.rd((z+1)&0xFF)<<8))+self.Y)&0xFFFF
        C=self.C
        def branch(cond):
            off=self.rd(imm())
            if cond:
                self.PC=(self.PC + (off-256 if off>127 else off))&0xFFFF
        def adc(v):
            s=self.A+v+(1 if C else 0)
            self.V=((~(self.A^v))&(self.A^s)&0x80)!=0
            self.C=s>0xFF
            self.A=self.nz(s)
        def sbc(v):
            s=self.A-v-(1 if not C else 0)
            self.V=((self.A^v)&(self.A^s)&0x80)!=0
            self.C=s>=0
            self.A=self.nz(s&0xFF)
        def cmp(r,v):
            s=r-v; self.C=s>=0; self.nz(s&0xFF)
        def aslm(v): self.C=(v&0x80)!=0; return self.nz((v<<1)&0xFF)
        def lsrm(v): self.C=(v&1)!=0; return self.nz(v>>1)
        def rolm(v):
            nc=(v&0x80)!=0; r=self.nz(((v<<1)|(1 if C else 0))&0xFF); self.C=nc; return r
        def rorm(v):
            nc=(v&1)!=0; r=self.nz(((v>>1)|(0x80 if C else 0))&0xFF); self.C=nc; return r
        def RMW(fn, addr): v=self.rd(addr); self.wr(addr, v); self.wr(addr, fn(v))
        if   op in (0xA9,0xA5,0xB5,0xAD,0xBD,0xB9,0xA1,0xB1):
            a = {0xA9:imm,0xA5:zp,0xB5:zpx,0xAD:ab,0xBD:abx,0xB9:aby,0xA1:izx,0xB1:izy}[op]()
            self.A=self.nz(self.rd(a))
        elif op in (0xA2,0xA6,0xB6,0xAE,0xBE):
            a = {0xA2:imm,0xA6:zp,0xB6:zpy,0xAE:ab,0xBE:aby}[op]()
            self.X=self.nz(self.rd(a))
        elif op in (0xA0,0xA4,0xB4,0xAC,0xBC):
            a = {0xA0:imm,0xA4:zp,0xB4:zpx,0xAC:ab,0xBC:abx}[op]()
            self.Y=self.nz(self.rd(a))
        elif op==0x85: self.wr(zp(),self.A)
        elif op==0x95: self.wr(zpx(),self.A)
        elif op==0x8D: self.wr(ab(),self.A)
        elif op==0x9D: self.wr(abx(),self.A)
        elif op==0x99: self.wr(aby(),self.A)
        elif op==0x81: self.wr(izx(),self.A)
        elif op==0x91: self.wr(izy(),self.A)
        elif op==0x86: self.wr(zp(),self.X)
        elif op==0x96: self.wr(zpy(),self.X)
        elif op==0x8E: self.wr(ab(),self.X)
        elif op==0x84: self.wr(zp(),self.Y)
        elif op==0x94: self.wr(zpx(),self.Y)
        elif op==0x8C: self.wr(ab(),self.Y)
        elif op==0xAA: self.X=self.nz(self.A)
        elif op==0xA8: self.Y=self.nz(self.A)
        elif op==0x8A: self.A=self.nz(self.X)
        elif op==0x98: self.A=self.nz(self.Y)
        elif op==0xBA: self.X=self.nz(self.SP)
        elif op==0x9A: self.SP=self.X
        elif op==0x48: self.push(self.A)
        elif op==0x68: self.A=self.nz(self.pop())
        elif op==0x08: self.push(self.N<<7|self.V<<6|0x20|self.Z<<1|self.C)
        elif op==0x28:
            f=self.pop(); self.N=(f>>7)&1; self.V=(f>>6)&1; self.Z=(f>>1)&1; self.C=f&1
        elif op==0x4C: self.PC=ab()
        elif op==0x6C:
            a=ab(); lo=self.rd(a); hi=self.rd((a&0xFF00)|((a+1)&0xFF)); self.PC=lo|(hi<<8)
        elif op==0x20:
            a=ab(); r=(self.PC-1)&0xFFFF; self.push(r>>8); self.push(r&0xFF); self.PC=a
        elif op==0x60:
            lo=self.pop(); hi=self.pop(); self.PC=((hi<<8)|lo)+1 & 0xFFFF
        elif op==0x40:
            f=self.pop(); lo=self.pop(); hi=self.pop(); self.PC=(hi<<8)|lo
            self.N=(f>>7)&1; self.V=(f>>6)&1; self.D=(f>>3)&1; self.I=(f>>2)&1; self.Z=(f>>1)&1; self.C=f&1
        elif op==0x18: self.C=0
        elif op==0x38: self.C=1
        elif op==0x58: self.I=0
        elif op==0x78: self.I=1
        elif op==0xB8: self.V=0
        elif op==0xD8: self.D=0
        elif op==0xF8: self.D=1
        elif op==0xEA: pass
        elif op in (0x09,0x05,0x15,0x0D,0x1D,0x19,0x01,0x11):
            a={0x09:imm,0x05:zp,0x15:zpx,0x0D:ab,0x1D:abx,0x19:aby,0x01:izx,0x11:izy}[op]()
            self.A=self.nz(self.A|self.rd(a))
        elif op in (0x29,0x25,0x35,0x2D,0x3D,0x39,0x21,0x31):
            a={0x29:imm,0x25:zp,0x35:zpx,0x2D:ab,0x3D:abx,0x39:aby,0x21:izx,0x31:izy}[op]()
            self.A=self.nz(self.A&self.rd(a))
        elif op in (0x49,0x45,0x55,0x4D,0x5D,0x59,0x41,0x51):
            a={0x49:imm,0x45:zp,0x55:zpx,0x4D:ab,0x5D:abx,0x59:aby,0x41:izx,0x51:izy}[op]()
            self.A=self.nz(self.A^self.rd(a))
        elif op in (0x69,0x65,0x75,0x6D,0x7D,0x79,0x61,0x71):
            a={0x69:imm,0x65:zp,0x75:zpx,0x6D:ab,0x7D:abx,0x79:aby,0x61:izx,0x71:izy}[op]()
            adc(self.rd(a))
        elif op in (0xE9,0xE5,0xF5,0xED,0xFD,0xF9,0xE1,0xF1):
            a={0xE9:imm,0xE5:zp,0xF5:zpx,0xED:ab,0xFD:abx,0xF9:aby,0xE1:izx,0xF1:izy}[op]()
            sbc(self.rd(a))
        elif op in (0xC9,0xC5,0xD5,0xCD,0xDD,0xD9,0xC1,0xD1):
            a={0xC9:imm,0xC5:zp,0xD5:zpx,0xCD:ab,0xDD:abx,0xD9:aby,0xC1:izx,0xD1:izy}[op]()
            cmp(self.A,self.rd(a))
        elif op in (0xE0,0xE4,0xEC): a={0xE0:imm,0xE4:zp,0xEC:ab}[op](); cmp(self.X,self.rd(a))
        elif op in (0xC0,0xC4,0xCC): a={0xC0:imm,0xC4:zp,0xCC:ab}[op](); cmp(self.Y,self.rd(a))
        elif op in (0x24,0x2C):
            v=self.rd(zp() if op==0x24 else ab())
            self.Z=(self.A&v)==0; self.N=(v&0x80)!=0; self.V=(v&0x40)!=0
        elif op==0x0A: self.A=aslm(self.A)
        elif op==0x4A: self.A=lsrm(self.A)
        elif op==0x2A: self.A=rolm(self.A)
        elif op==0x6A: self.A=rorm(self.A)
        elif op in (0x06,0x16,0x0E,0x1E):
            a={0x06:zp,0x16:zpx,0x0E:ab,0x1E:abx}[op](); RMW(aslm,a)
        elif op in (0x46,0x56,0x4E,0x5E):
            a={0x46:zp,0x56:zpx,0x4E:ab,0x5E:abx}[op](); RMW(lsrm,a)
        elif op in (0x26,0x36,0x2E,0x3E):
            a={0x26:zp,0x36:zpx,0x2E:ab,0x3E:abx}[op](); RMW(rolm,a)
        elif op in (0x66,0x76,0x6E,0x7E):
            a={0x66:zp,0x76:zpx,0x6E:ab,0x7E:abx}[op](); RMW(rorm,a)
        elif op in (0xE6,0xF6,0xEE,0xFE):
            a={0xE6:zp,0xF6:zpx,0xEE:ab,0xFE:abx}[op]()
            v=self.rd(a); self.wr(a,v); self.nz(v+1); self.wr(a,v+1)
        elif op in (0xC6,0xD6,0xCE,0xDE):
            a={0xC6:zp,0xD6:zpx,0xCE:ab,0xDE:abx}[op]()
            v=self.rd(a); self.wr(a,v); self.nz(v-1); self.wr(a,v-1)
        elif op==0xE8: self.X=self.nz(self.X+1)
        elif op==0xCA: self.X=self.nz(self.X-1)
        elif op==0xC8: self.Y=self.nz(self.Y+1)
        elif op==0x88: self.Y=self.nz(self.Y-1)
        elif op==0x10: branch(self.N==0)
        elif op==0x30: branch(self.N!=0)
        elif op==0x50: branch(self.V==0)
        elif op==0x70: branch(self.V!=0)
        elif op==0x90: branch(self.C==0)
        elif op==0xB0: branch(self.C!=0)
        elif op==0xD0: branch(self.Z==0)
        elif op==0xF0: branch(self.Z!=0)
        elif op==0x00:
            r=(self.PC+1); self.push(r>>8); self.push(r&0xFF)
            self.push(self.N<<7|self.V<<6|0x20|self.Z<<1|self.C|0x10)
            self.I=1; lo=self.rd(0xFFFE); hi=self.rd(0xFFFF); self.PC=(hi<<8)|lo
        else:
            self._illegal(op, pc, imm, zp, zpx, zpy, ab, abx, aby, izx, izy, C)
    def _illegal(self, op, pc, imm, zp, zpx, zpy, ab, abx, aby, izx, izy, C):
        def dcp(addr):
            v=(self.rd(addr)-1)&0xFF; self.wr(addr,v)
            s=self.A-v; self.C=s>=0; self.nz(s&0xFF)
        def isc(addr):
            v=(self.rd(addr)+1)&0xFF; self.wr(addr,v)
            s=self.A-v-(1 if not C else 0)
            self.V=((self.A^v)&(self.A^s)&0x80)!=0; self.C=s>=0; self.A=self.nz(s&0xFF)
        def slo(addr):
            v=self.rd(addr); self.C=(v&0x80)!=0; v=(v<<1)&0xFF; self.wr(addr,v)
            self.A=self.nz(self.A|v)
        def rla(addr):
            v=self.rd(addr); nc=(v&0x80)!=0; v=((v<<1)|(1 if C else 0))&0xFF; self.wr(addr,v)
            self.A=self.nz(self.A&v); self.C=nc
        def sre(addr):
            v=self.rd(addr); self.C=(v&1)!=0; v>>=1; self.wr(addr,v)
            self.A=self.nz(self.A^v)
        def rra(addr):
            v=self.rd(addr); nc=(v&1)!=0; v=((v>>1)|(0x80 if C else 0))&0xFF; self.wr(addr,v)
            s=self.A+v+(1 if nc else 0)
            self.V=((~(self.A^v))&(self.A^s)&0x80)!=0; self.C=s>0xFF; self.A=self.nz(s)
        def sax(addr): self.wr(addr, self.A&self.X)
        def lax(addr): self.A=self.X=self.nz(self.rd(addr))
        def sbx():
            v=self.rd(imm()); s=(self.A&self.X)-v; self.C=s>=0; self.X=self.nz(s&0xFF)
        def anc():
            v=self.rd(imm()); self.A=self.nz(self.A&v); self.C=(self.A>>7)&1
        def alr():
            v=self.rd(imm()); self.A=self.A&v; self.C=self.A&1; self.A=self.nz(self.A>>1)
        def arr():
            v=self.rd(imm()); r=((self.A&v)>>1)|(0x80 if C else 0)
            self.C=(r>>7)&1; self.V=((r>>6)&1)^((r>>5)&1); self.A=self.nz(r)
        table = {
            0xC7:(lambda: dcp(zp())),0xD7:(lambda: dcp(zpx())),0xCF:(lambda: dcp(ab())),
            0xDF:(lambda: dcp(abx())),0xDB:(lambda: dcp(aby())),0xC3:(lambda: dcp(izx())),0xD3:(lambda: dcp(izy())),
            0xE7:(lambda: isc(zp())),0xF7:(lambda: isc(zpx())),0xEF:(lambda: isc(ab())),
            0xFF:(lambda: isc(abx())),0xFB:(lambda: isc(aby())),0xE3:(lambda: isc(izx())),0xF3:(lambda: isc(izy())),
            0x07:(lambda: slo(zp())),0x17:(lambda: slo(zpx())),0x0F:(lambda: slo(ab())),
            0x1F:(lambda: slo(abx())),0x1B:(lambda: slo(aby())),0x03:(lambda: slo(izx())),0x13:(lambda: slo(izy())),
            0x27:(lambda: rla(zp())),0x37:(lambda: rla(zpx())),0x2F:(lambda: rla(ab())),
            0x3F:(lambda: rla(abx())),0x3B:(lambda: rla(aby())),0x23:(lambda: rla(izx())),0x33:(lambda: rla(izy())),
            0x47:(lambda: sre(zp())),0x57:(lambda: sre(zpx())),0x4F:(lambda: sre(ab())),
            0x5F:(lambda: sre(abx())),0x5B:(lambda: sre(aby())),0x43:(lambda: sre(izx())),0x53:(lambda: sre(izy())),
            0x67:(lambda: rra(zp())),0x77:(lambda: rra(zpx())),0x6F:(lambda: rra(ab())),
            0x7F:(lambda: rra(abx())),0x7B:(lambda: rra(aby())),0x63:(lambda: rra(izx())),0x73:(lambda: rra(izy())),
            0x83:(lambda: sax(izx())),0x87:(lambda: sax(zp())),0x8F:(lambda: sax(ab())),0x97:(lambda: sax(zpy())),
            0xA3:(lambda: lax(izx())),0xA7:(lambda: lax(zp())),0xAF:(lambda: lax(ab())),0xB3:(lambda: lax(izy())),
            0xB7:(lambda: lax(zpy())),0xBF:(lambda: lax(aby())),
            0xCB:sbx, 0x0B:anc, 0x2B:anc, 0x4B:alr, 0x6B:arr,
            0x1A:lambda:None,0x3A:lambda:None,0x5A:lambda:None,0x7A:lambda:None,0xDA:lambda:None,0xFA:lambda:None,
            0x04:lambda:imm(),0x14:lambda:imm(),0x34:lambda:imm(),0x44:lambda:imm(),0x54:lambda:imm(),
            0x64:lambda:imm(),0x74:lambda:imm(),0x80:lambda:imm(),0x82:lambda:imm(),0x89:lambda:imm(),
            0xC2:lambda:imm(),0xD4:lambda:imm(),0xE2:lambda:imm(),0xF4:lambda:imm(),
            0x0C:lambda:ab(),0x1C:lambda:abx(),0x3C:lambda:abx(),0x5C:lambda:abx(),0x7C:lambda:abx(),
            0xDC:lambda:abx(),0xFC:lambda:abx(),
        }
        if op==0x02:  # JAM encountered in level-blob unwind path (DATAL): treat as 1-byte NOP
            return
        if op==0x9F:  # SHA abs,Y : store A&X&(high+1)
            a=self.PC; self.PC=(a+2)&0xFFFF
            base=self.rd(a)|(self.rd(a+1)<<8); addr=(base+self.Y)&0xFFFF
            val=self.A & self.X & (((base+self.Y)>>8)&0xFF)
            self.wr(addr,val); return
        if op==0x9C:  # SHY abs,X : store Y & (high+1)
            a=self.PC; self.PC=(a+2)&0xFFFF
            base=self.rd(a)|(self.rd(a+1)<<8); addr=(base+self.X)&0xFFFF
            val=self.Y & (((base>>8)+1)&0xFF)
            self.wr(addr,val); return
        if op==0x9E:  # SHS/SHX abs,Y variant (SHA): store A&X&(high+1)
            a=self.PC; self.PC=(a+2)&0xFFFF
            base=self.rd(a)|(self.rd(a+1)<<8); addr=(base+self.Y)&0xFFFF
            val=(self.A&self.X&(((base>>8)+1)&0xFF))
            self.wr(addr,val); return
        if op==0xBB:  # LAS abs,Y : A=X=S=M & SP
            a=self.PC; self.PC=(a+2)&0xFFFF
            base=self.rd(a)|(self.rd(a+1)<<8); addr=(base+self.Y)&0xFFFF
            v=self.rd(addr)&self.SP
            self.A=self.X=self.nz(v); self.SP=v; return
        if op==0x93:  # SHA (zp),Y : store A&X&(high+1)
            z=imm(); base=self.rd(z)|(self.rd((z+1)&0xFF)<<8); addr=(base+self.Y)&0xFFFF
            self.wr(addr, self.A&self.X&((((base+self.Y)>>8)&0xFF))); return
        if op==0x9B:  # TAS abs,Y : S=A&X, store A&X&(high+1)
            a=self.PC; self.PC=(a+2)&0xFFFF
            base=self.rd(a)|(self.rd(a+1)<<8); addr=(base+self.Y)&0xFFFF
            self.SP=self.A&self.X
            self.wr(addr, self.SP&((((base+self.Y)>>8)&0xFF))); return
        if op==0x8B:  # XAA/ANE (unstable): A = A & X & imm (common approximation)
            v=self.rd(imm()); self.A=self.nz(self.A&self.X&v); return
        if op==0xAB:  # LXA (unstable): A = A & imm
            v=self.rd(imm()); self.A=self.nz(self.A&v); return
        if op in table:
            table[op]()
            return
        raise Exception(f"unimpl opcode ${op:02X} at ${pc:04X}")
