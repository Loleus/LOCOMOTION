"""6510 bank decode and visibility, not a peripheral emulation test."""
import unittest
from emu6502 import CPU

class BankingTest(unittest.TestCase):
 def test_all_processor_port_combinations(self):
  for config in range(8):
   with self.subTest(config=config):
    c=CPU(bytes(65536));c.mem[1]=0x30|config
    c.mem[0xa000]=0x11;c.mem[0xd000]=0x22;c.mem[0xd012]=0x33;c.mem[0xdc00]=0x44;c.mem[0xe000]=0x55
    c.basic[0]=0x66;c.char[0]=0x77;c.kernal[0]=0x88
    h,l,ch=bool(config&2),bool(config&1),bool(config&4)
    self.assertEqual(c.rd(0xa000),0x66 if h and l else 0x11)
    self.assertEqual(c.rd(0xd000),(0 if ch else 0x77) if h or l else 0x22)
    self.assertEqual(c.rd(0xe000),0x88 if h else 0x55)
    io=(h or l) and ch
    self.assertEqual(c.rd(0xd012),1 if io else (0x60 if h or l else 0x33))
    self.assertEqual(c.rd(0xdc00),0xff if io else (0x60 if h or l else 0x44))
    c.wr(0xa000,1);c.wr(0xd000,2);c.wr(0xe000,3)
    self.assertEqual(c.mem[0xa000],1)
    self.assertEqual(c.mem[0xd000],0x22 if io else 2)
    self.assertEqual(c.mem[0xe000],3)

if __name__=='__main__':unittest.main()
