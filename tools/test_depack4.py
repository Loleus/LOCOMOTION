"""Regression tests for the C64 game's depacker and its DATA files."""
import unittest
from pathlib import Path
from depack4 import run

ROOT = Path(__file__).resolve().parent.parent
START, SIZE = 0x7B00, 0x1C8

class DepackTest(unittest.TestCase):
    def test_all_data_a_to_l_and_reference(self):
        reference = (ROOT / 'tools/unpacked_game.bin').read_bytes()
        for letter in 'ABCDEFGHIJKL':
            with self.subTest(letter=letter):
                cpu, _, _, _, _, _, ok, note = run(ROOT / f'asm/LOCOMOTION DATA{letter}.PRG', False)
                self.assertTrue(ok, note)
                written = {addr for _, addr, _ in cpu.wlog}
                self.assertTrue(all(addr in written for addr in range(START, START + SIZE)))
                if letter == 'A':
                    self.assertEqual(cpu.mem[START:START+SIZE], reference[START:START+SIZE])
                if letter == 'B':
                    # 8th record: 20 orders × 7 per order + 20 = 160.
                    offset = 0x7BF0 + 7*24
                    words = [int.from_bytes(cpu.mem[offset+2*i:offset+2*i+2], 'big') for i in range(8)]
                    self.assertEqual(words, [1, 20, 7, 6, 1, 6, 3, 1])

if __name__ == '__main__':
    unittest.main()
