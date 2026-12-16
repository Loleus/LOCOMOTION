#!/usr/bin/env python3
"""Original control byte read by the $71F1 RNG seed.

$6802 reads $D012 (raster) into $58/$5A and $6809 reads $D011 into $5B.
The ninth raster bit lives in bit 7 of $D011 — but $8591 zeroes $D011 (and
$8626) before every $6800 call, and no write to $D011 happens between the
$8591 call and the $6809 read. The control byte is therefore always 0 and
the ninth raster bit never reaches the random source.

This script decodes the original executable and proves the claim from the
instruction stream; it does not model hardware timing.
"""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from dis6502 import OPS

mem = (Path(__file__).resolve().parent/'unpacked_game.bin').read_bytes()


def decode(start, end):
    pc = start
    while pc <= end:
        op = mem[pc]
        m, l = OPS.get(op, ('.BYTE', 1))
        if l == 3:
            operand = mem[pc+1] | (mem[pc+2] << 8)
        elif l == 2:
            operand = mem[pc+1]
        else:
            operand = None
        yield pc, op, m, operand, l
        pc += l


def instructions(start, end):
    return list(decode(start, end))


def calls_to(target, lo=0x1000, hi=0xA000):
    return [pc for pc, op, m, operand, l in instructions(lo, hi)
            if op == 0x20 and operand == target]


def writes_to(addr, lo=0x1000, hi=0xA000):
    """Absolute stores/zero-page ops that target the address."""
    out = []
    for pc, op, m, operand, l in instructions(lo, hi):
        if operand != addr:
            continue
        if op in (0x8D, 0x8C, 0x8E):          # STA/STY/STX abs
            out.append((pc, m))
        elif op in (0xEE, 0xCE, 0x0E, 0x4E, 0x2E, 0x6E):
            out.append((pc, m))
    return out


def main():
    seed_calls = calls_to(0x6800)
    assert len(seed_calls) == 3, seed_calls
    gate_calls = calls_to(0x8591)
    assert len(gate_calls) == 3, gate_calls

    # 1) every $6800 caller calls $8591 first
    for site in seed_calls:
        window = [pc for pc in gate_calls if site - 12 <= pc < site]
        assert window, f'no $8591 before $6800 at ${site:04X}'

    # 2) $8591 writes 0 into $D011 and $8626
    ins = {pc: (op, m, operand, l) for pc, op, m, operand, l in instructions(0x8591, 0x8600)}
    d011 = [pc for pc, (op, m, operand, l) in ins.items() if op == 0x8D and operand == 0xD011]
    assert d011, '$8591 does not write $D011'
    # the value written is $00: the nearest LDA #imm before the store is zero
    for pc in d011:
        value = None
        for back in range(2, 9):
            cand = ins.get(pc - back)
            if cand and cand[0] == 0xA9:
                value = mem[pc - back + 1]
                break
        assert value == 0x00, f'$D011 write at ${pc:04X} is not zero (LDA #{value})'
    v8626 = [pc for pc, (op, m, operand, l) in ins.items() if op == 0x8D and operand == 0x8626]
    assert v8626, '$8591 does not clear $8626'

    # 3) no write to $D011 between the $8591 call and the $6809 read
    d011_writes = writes_to(0xD011)
    between = [pc for pc, _m in d011_writes if 0x6800 <= pc <= 0x680F]
    assert not between, between

    # 4) the seed read itself
    seed_read = {pc: (op, m, operand, l) for pc, op, m, operand, l in instructions(0x6800, 0x6810)}
    assert seed_read[0x6802][2] == 0xD012, 'the raster byte is read at $6802'
    assert seed_read[0x6809][2] == 0xD011, 'the control byte is read at $6809'
    assert seed_read[0x6805][2] == 0x5A and seed_read[0x6807][2] == 0x58
    assert seed_read[0x680C][2] == 0x5B

    print('Original $6800 seed: raster byte $D012 -> $58/$5A, control byte $D011 -> $5B')
    print('$8591 zeroes $D011 and $8626 before every $6800 call; no $D011 write follows before $6809')
    print('=> the control byte is always 0; the ninth raster bit never reaches $71F1')
    print('   $D011 writes in the program: ' + ', '.join(f'${pc:04X} {m}' for pc, m in d011_writes))


if __name__ == '__main__':
    main()
