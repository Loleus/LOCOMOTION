#!/usr/bin/env python3
"""Bounded source-path probe for the alternate $8628 raster IRQ branch.

This is deliberately a seeded diagnostic fixture, not an authentic boot or a
claim that this combined RAM state was observed on a C64. See
C64_RASTER_IRQ_ANALYSIS.md for the source-derived fixture and its limits.
"""
from pathlib import Path
import sys
from collections import Counter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from c64_raster_machine import C64RasterCPU

image = Path(__file__).resolve().with_name('unpacked_game.bin').read_bytes()
cpu = C64RasterCPU(image)

# Reproduce the source-installed IRQ vector and game memory configuration;
# entry is otherwise a deliberately controlled interrupted context.
cpu.PC = 0x6000
cpu.SP = 0xFF
cpu.mem[1] = 0x35
cpu.mem[0xFFFE:0x10000] = bytes((0x28, 0x86))
cpu.A, cpu.X, cpu.Y = 0x12, 0x34, 0x56
cpu.I, cpu.D, cpu.V, cpu.N, cpu.Z, cpu.C = 0, 0, 1, 1, 0, 1

# Source-selected branch inputs: $9F59=0 takes $8646 -> $8659;
# $8626!=0 passes the display-enable branch; $9F58=0 chooses that path.
cpu.mem[0x9F59] = 0
cpu.mem[0x8626] = 0x3B
cpu.mem[0x9F58] = 0

# Raise a modelled line-5 VIC compare (rather than directly calling _interrupt).
cpu.vic[0x12] = 5
cpu.vic[0x1A] = 1
cpu._advance_cycles(4 * cpu.cycles_per_line)
assert cpu.raster == 4 and cpu.vic[0x19] == 0
cpu._advance_cycles(cpu.cycles_per_line)
assert cpu.raster == 5 and (cpu.vic[0x19] & 1)
cpu.step()
assert cpu.irq_count == 1 and cpu.PC == 0x8628

call_targets = (0x8659, 0x9504, 0x866F, 0x92C2, 0x867A, 0x91F7, 0x867D,
                0x8680, 0x86A4, 0x86B5)
visits = Counter()
limit = 10_000
for _ in range(limit):
    if cpu.PC in call_targets:
        visits[cpu.PC] += 1
    if cpu.irq_stack_checks:
        break
    cpu.step()
else:
    raise AssertionError(f'IRQ did not reach RTI in {limit} steps; PC=${cpu.PC:04X}')

assert cpu.irq_stack_checks == [(0xFF, 0xFF, True)], cpu.irq_stack_checks
assert cpu.SP == 0xFF and cpu.I == 0
assert (cpu.A, cpu.X, cpu.Y) == (0x12, 0x34, 0x56)
assert (cpu.N, cpu.V, cpu.D, cpu.Z, cpu.C) == (1, 1, 0, 0, 1)
assert cpu.unofficial_opcodes == {}, f'unmodelled opcode(s): {cpu.unofficial_opcodes}'
for target in (0x8659, 0x9504, 0x866F, 0x92C2, 0x867A, 0x91F7, 0x867D, 0x8680, 0x86A4, 0x86B5):
    assert visits[target], f'expected to visit ${target:04X}, visits={visits}'
assert visits[0x92C2] == 2, f'expected both keyboard/update calls: {visits[0x92C2]}'
assert visits[0x91F7] == 1, f'expected the $92B0=0 keyboard poll call: {visits[0x91F7]}'
assert cpu.writes[0xD000] and cpu.writes[0xD008], 'sprite X registers were not updated'
assert cpu.writes[0x07F8], 'sprite pointer was not updated'
for address in (0xD001, 0xD003, 0xD005, 0xD007, 0xD009, 0xD00B, 0xD00D):
    assert cpu.writes[address] >= 4, f'polling path did not clear ${address:04X} four times'
assert cpu.writes[0xD019] >= 2 and cpu.vic[0x19] == 0, 'VIC IRQ was not acknowledged'

print('seeded alternate raster IRQ path ok: $8659 sprite update, $92C2 x2, $91F7 keyboard poll, $8680 raster polling, D019 acknowledge, RTI/register/stack restore')

# A separate repeated-interrupt fixture exercises the $9A97-gated timer call.
# These values model inputs assigned by $9A5E/$9A92, but are not copied from
# the natural boot capture. A tiny synthetic main loop waits between IRQs.
timer = C64RasterCPU(image)
timer.PC = 0x6000
timer.mem[0x6000:0x6003] = bytes((0x4C, 0x00, 0x60))  # JMP $6000
timer.SP = 0xFF
timer.mem[1] = 0x35
timer.mem[0xFFFE:0x10000] = bytes((0x28, 0x86))
timer.A, timer.X, timer.Y = 0x12, 0x34, 0x56
timer.I, timer.D, timer.V, timer.N, timer.Z, timer.C = 0, 0, 1, 1, 0, 1
timer.mem[0x9F59] = 0
timer.mem[0x8626] = 0x3B
timer.mem[0x9F58] = 0
timer.mem[0x9A96] = 1
timer.mem[0x9A97] = 0x40
timer.mem[0x9A98] = 0
timer.vic[0x12] = 5
timer.vic[0x1A] = 1
timer._advance_cycles(5 * timer.cycles_per_line)
assert timer.raster == 5 and (timer.vic[0x19] & 1)

timer_visits = Counter()
timer_targets = (0x8659, 0x9A4B, 0x86A4, 0x86B5)
for _ in range(160_000):
    if timer.PC in timer_targets:
        timer_visits[timer.PC] += 1
    if timer.irq_count == 24 and len(timer.irq_stack_checks) == 24:
        break
    timer.step()
else:
    raise AssertionError(f'timer fixture did not complete 24 IRQs; PC=${timer.PC:04X}')

assert timer_visits[0x9A4B] == 23, timer_visits
assert timer_visits[0x8659] == timer_visits[0x86A4] == timer_visits[0x86B5] == 24
assert timer.mem[0x9A96] == timer.mem[0x9A97] == 0
assert timer.mem[0x9A98] == 23
assert len(timer.irq_stack_checks) == 24 and all(ok for _, _, ok in timer.irq_stack_checks)
assert all(expected == restored for expected, restored, _ in timer.irq_stack_checks)
assert timer.SP == 0xFF and timer.I == 0
assert (timer.A, timer.X, timer.Y) == (0x12, 0x34, 0x56)
assert (timer.N, timer.V, timer.D, timer.Z, timer.C) == (1, 1, 0, 0, 1)
assert timer.unofficial_opcodes == {}, timer.unofficial_opcodes
assert timer.vic[0x19] == 0, 'repeated IRQs must all be acknowledged'
print('seeded $9A97 timer path ok: 23 $9A4B ticks clear $9A96/$9A97; 24 IRQs return with balanced SP')

# Seed a source-compatible keyboard queue so $91F7 parses Return and sets
# $92B0 at $9233; the next IRQ must then take the BNE gate around $91F7/$87CD.
# The KERNAL scan itself remains a stub; this is buffer/parser execution only.
gate = C64RasterCPU(image)
gate.PC = 0x6000
gate.mem[0x6000:0x6003] = bytes((0x4C, 0x00, 0x60))  # JMP $6000 between IRQs
gate.SP = 0xFF
gate.mem[1] = 0x35
gate.mem[0xFFFE:0x10000] = bytes((0x28, 0x86))
gate.I = 0
gate.mem[0x9F59] = 0
gate.mem[0x8626] = 0x3B
gate.mem[0x9F58] = 0
gate.mem[0x92B0] = 0
gate.mem[0x92AF] = 1
gate.mem[0x00C6] = 1
gate.mem[0x0277] = 0x0D
gate.mem[0x0278] = 0
gate.vic[0x12] = 5
gate.vic[0x1A] = 1
gate._advance_cycles(5 * gate.cycles_per_line)
assert gate.vic[0x19] & 1

gate_visits = Counter()
gate_targets = (0x8675, 0x867A, 0x91F7, 0x9233, 0x867D, 0x8680, 0x86A4, 0x86B5)
for _ in range(20_000):
    if gate.PC in gate_targets:
        gate_visits[gate.PC] += 1
    if gate.irq_count == 2 and len(gate.irq_stack_checks) == 2:
        break
    gate.step()
else:
    raise AssertionError(f'$92B0 producer fixture did not complete two IRQs; PC=${gate.PC:04X}')
assert gate.irq_count == 2 and len(gate.irq_stack_checks) == 2
assert gate_visits[0x91F7] == gate_visits[0x9233] == gate_visits[0x867A] == 1, gate_visits
assert gate_visits[0x8675] == gate_visits[0x8680] == gate_visits[0x86A4] == gate_visits[0x86B5] == 2
assert gate_visits[0x867D] == 1, f'$87CD should run before, but not after, the gate is set: {gate_visits}'
assert gate.mem[0x92B0] == 1 and gate.mem[0x00C6] == 0
assert gate.mem[0x9563] == 0x38
assert gate.mem[0x955A] == gate.mem[0x00BD] and gate.mem[0x955B] == gate.mem[0x00BE]
assert gate.irq_stack_checks == [(0xFF, 0xFF, True)] * 2
assert gate.vic[0x19] == 0 and gate.unofficial_opcodes == {}
print('seeded $92B0 producer ok: queued Return sets gate at $9233; next IRQ skips $91F7/$87CD; both RTIs balanced')

# Follow the $92C2 input-state transition with its guard initially clear.
# C64RasterCPU currently returns fixed $FF for CIA reads, so this covers the
# modeled no-key/no-joystick path only, not configurable peripheral input.
input_cpu = C64RasterCPU(image)
input_cpu.PC = 0x6000
input_cpu.SP = 0xFF
input_cpu.mem[1] = 0x35
input_cpu.mem[0xFFFE:0x10000] = bytes((0x28, 0x86))
input_cpu.I = 0
input_cpu.mem[0x9F59] = 0
input_cpu.mem[0x8626] = 0x3B
input_cpu.mem[0x9F58] = 0
input_cpu.mem[0x939A] = 0
input_cpu.mem[0x92B0] = 0
input_cpu.vic[0x12] = 5
input_cpu.vic[0x1A] = 1
input_cpu._advance_cycles(5 * input_cpu.cycles_per_line)
assert input_cpu.vic[0x19] & 1
input_cpu.step()

input_visits = Counter()
input_targets = (0x92C2, 0x92C7, 0x92CE, 0x92D9, 0x92DA, 0x9399, 0x86B5)
for _ in range(10_000):
    if input_cpu.PC in input_targets:
        input_visits[input_cpu.PC] += 1
    if input_cpu.irq_stack_checks:
        break
    input_cpu.step()
else:
    raise AssertionError(f'input-state fixture did not reach RTI; PC=${input_cpu.PC:04X}')
assert input_visits[0x92C2] == 2
for target in (0x92C7, 0x92CE, 0x92D9, 0x92DA, 0x9399):
    assert input_visits[target] == 1, f'expected $92C2 input path at ${target:04X}: {input_visits}'
assert input_cpu.mem[0x939A] == 0xFF and input_cpu.mem[0x879A] == 0
assert input_cpu.irq_stack_checks == [(0xFF, 0xFF, True)]
assert input_cpu.vic[0x19] == 0 and input_cpu.unofficial_opcodes == {}
print('seeded $92C2 input path ok: guard transition, fixed-$FF CIA no-input scan, RTI balanced')
