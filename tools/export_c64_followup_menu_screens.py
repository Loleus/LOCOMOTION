#!/usr/bin/env python3
"""Capture the German game- and editor-choice screens via natural menu input.

Continues the same post-depack Fairlight FLT startup used by
export_c64_german_menu_base.py. It simulates active-low CIA joystick input to
select SPIEL or EDITOR from the naturally reached main menu, lets the game's
own dispatcher draw each next screen and waits for its source IRQ wipe to end.
No menu state is forced and no screen text or controls are synthesized.
This remains a FLT snapshot trace, not a full power-on or PRG [I] emulation.
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))
from export_c64_german_menu_base import (  # noqa: E402
    MENU_WAIT,
    WIPE_FRAME,
    WIPE_MODE,
    WIPE_REMAINING,
    MenuTraceCPU,
    render_source_bitmap,
    run_to_natural_menu,
)

MENU_STATE = 0x9E0C
MENU_SELECTION = 0x879A


class JoystickTraceCPU(MenuTraceCPU):
    """Menu CPU with a controllable, active-low joystick on CIA port 1."""

    def __init__(self, memory: bytes | bytearray):
        super().__init__(memory)
        self.joystick = 0xFF

    def rd(self, address: int) -> int:
        if address == 0xDC00 and self.io_visible():
            return self.joystick
        return super().rd(address)


def run_irq_ticks(cpu: JoystickTraceCPU, value: int, count: int) -> None:
    cpu.joystick = value
    target = cpu.irq_count + count
    steps = 0
    while cpu.irq_count < target and steps < 1_000_000:
        cpu.step()
        steps += 1
    if cpu.irq_count < target:
        raise AssertionError(f'joystick input ${value:02X} did not span {count} IRQ ticks')


def wait_for(cpu: JoystickTraceCPU, predicate, label: str, max_steps: int) -> int:
    for steps in range(max_steps):
        if predicate():
            return steps
        cpu.step()
    raise AssertionError(
        f'{label} not reached; PC=${cpu.PC:04X}, state=${cpu.mem[MENU_STATE]:02X}, '
        f'selection=${cpu.mem[MENU_SELECTION]:02X}, wipe='
        f'{bytes(cpu.mem[WIPE_MODE:WIPE_FRAME + 1]).hex()}')


def capture_choice(name: str, down_ticks: int, expected_selection: int,
                   next_state: int, wait_pc: int, check: bool) -> tuple[int, int, int]:
    cpu, boot_steps, initial_wipe_steps, initial_irqs = run_to_natural_menu(JoystickTraceCPU)
    assert cpu.PC == MENU_WAIT and cpu.mem[MENU_STATE] == 1
    assert cpu.mem[MENU_SELECTION] == 0xFF

    # A real joystick route through the game's own pointer/hit-test loop:
    # begin from its initialized position, move right to the menu column,
    # then down onto SPIEL or EDITOR, click (active-low FIRE), and release.
    run_irq_ticks(cpu, 0xF7, 45)  # RIGHT
    run_irq_ticks(cpu, 0xFD, down_ticks)  # DOWN
    run_irq_ticks(cpu, 0xEF, 1)  # FIRE
    run_irq_ticks(cpu, 0xFF, 3)  # release
    assert cpu.mem[MENU_SELECTION] == expected_selection, (
        f'{name}: joystick hit-test selected ${cpu.mem[MENU_SELECTION]:02X}, '
        f'expected ${expected_selection:02X}')
    assert cpu.mem[0x939A] == 0xFF, 'source hit candidate should clear after release'

    # The root handler consumes that selection and dispatches to the next
    # original state. Wait for its input loop, which means its bitmap renderer
    # and first source wipe have both run (without forcing the screen routine).
    wait_for(cpu,
             lambda: cpu.PC == wait_pc and cpu.mem[MENU_STATE] == next_state
                     and cpu.mem[MENU_SELECTION] == 0xFF,
             f'{name} state input wait', 2_000_000)

    wipe_start_irq = cpu.irq_count
    followup_wipe_steps = wait_for(
        cpu,
        lambda: cpu.PC == wait_pc and cpu.mem[WIPE_REMAINING] == 0
                and cpu.mem[WIPE_FRAME] == 23 and cpu.irq_count > wipe_start_irq,
        f'{name} completed source wipe',
        1_000_000,
    )
    assert cpu.mem[WIPE_MODE] == 0
    assert cpu.vic[0x11] & 0x20, 'screen must remain in bitmap mode'
    assert not (cpu.vic[0x16] & 0x10), 'screen must be hires, not multicolor'
    assert cpu.vic[0x18] == 0x18, f'unexpected screen layout: D018=${cpu.vic[0x18]:02X}'
    assert (cpu.vic[0x11], cpu.vic[0x16], cpu.vic[0x18]) == (0x3B, 0xC8, 0x18)
    assert all(ok for _, _, ok in cpu.irq_stack_checks), 'source IRQ stack did not balance'

    output = ROOT / 'tools' / 'visuals' / name
    rendered = render_source_bitmap(cpu)
    if check:
        if not output.exists() or output.read_bytes() != rendered:
            raise AssertionError(f'stale natural-source follow-up screen: {output.relative_to(ROOT)}')
    else:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(rendered)
    print(f'{name}: state ${next_state:02X}, choice {expected_selection}; '
          f'{boot_steps:,} startup steps, {initial_irqs} initial IRQs, '
          f'{initial_wipe_steps:,} initial-wipe steps, '
          f'{followup_wipe_steps:,} follow-up steps, {cpu.irq_count} IRQs total; '
          '320x200, D011=$3B/D016=$C8/D018=$18')
    return boot_steps, followup_wipe_steps, cpu.irq_count


def main() -> int:
    check = '--check' in sys.argv[1:]
    capture_choice('c64-game-selection-source.png', 37, 0, 2, 0x8164, check)
    capture_choice('c64-editor-menu-source.png', 58, 1, 4, 0x8231, check)
    print('Both screens come from natural post-depack FLT startup and original joystick, bitmap and IRQ code; not PRG [I].')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
