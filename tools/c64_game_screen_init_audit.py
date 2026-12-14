#!/usr/bin/env python3
"""Trace the natural menu -> board mode handoff through the first train birth.

This follows the post-depack FLT menu path with original joystick/IRQ code,
then waits for the game's own first train materialization. It does not invoke
EXTRA/cargo code. Around the first birth it also reports real $6DC0 IRQ
entry-to-RTI timing and the display-memory/VIC writes inside each handler.
C64RasterCPU models scanline timing but not VIC DMA steals or per-pixel output,
so this is a source/IRQ audit, not a raster screenshot or full hardware emu.
Write timestamps are the start of the executing 6502 instruction; this subset
records no individual bus phase, DMA stalls, or pixel fetch slot.
"""
from __future__ import annotations

import sys
from collections import deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

from export_c64_followup_menu_screens import (  # noqa: E402
    JoystickTraceCPU,
    run_irq_ticks,
    wait_for,
)
from export_c64_game_start_bitmap import GAME_CHOOSER_WAIT, START_HIT  # noqa: E402
from export_c64_german_menu_base import run_to_natural_menu  # noqa: E402

MENU_STATE = 0x9E0C
MENU_SELECTION = 0x879A
WIPE_REMAINING = 0x9A97
WIPE_FRAME = 0x9A98
MODE_REGISTERS = {0xD011, 0xD016, 0xD018}


class VICModeTraceCPU(JoystickTraceCPU):
    """Keep mode-register writes with their source PC and current IRQ/raster."""

    def __init__(self, memory: bytes | bytearray):
        super().__init__(memory)
        self.mode_writes: list[tuple[int, int, int, int, int, int]] = []
        self.first_birth_entry: tuple[int, int, int, bytes] | None = None
        self.materialization: tuple[int, int, int, int, int] | None = None
        self.birth_sprite_writes: list[tuple[int, int, int, int, int]] = []
        self.birth_sprite_position_writes: list[tuple[int, int, int, int, int, int]] = []
        self.birth_watch = False
        self.current_instruction_pc: int | None = None
        self.active_irq_timing: dict | None = None
        self.irq_timing_records: deque[dict] = deque(maxlen=16)

    def _interrupt(self) -> None:
        entry_pc = self.PC
        super()._interrupt()
        self.active_irq_timing = {
            "irq": self.irq_count,
            "return_pc": entry_pc,
            "handler_pc": self.PC,
            "start_cycles": self.cycles,
            "start_raster": self.raster,
            "counts": {},
            "changed_counts": {},
            "changed_events": {},
            "addresses": {},
            "first_by_category": {},
            "last_by_category": {},
            "old_values": {},
            "samples": [],
        }

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        value &= 0xFF
        old_slot = self.mem[address] if 0x6C26 <= address <= 0x6C2C else None
        if self.active_irq_timing is not None:
            if 0xD000 <= address <= 0xD03F:
                category = "VIC"
            elif 0xD800 <= address <= 0xDBFF:
                category = "color"
            elif 0x2000 <= address < 0x4000:
                category = "bitmap"
            elif 0x0400 <= address < 0x0800:
                category = "screen"
            elif 0x0E00 <= address < 0x1000:
                category = "sprite RAM"
            else:
                category = None
            if category is not None:
                record = self.active_irq_timing
                if category == "VIC":
                    old_value = self.vic[address - 0xD000]
                elif category == "color":
                    old_value = self.color_ram[address - 0xD800] & 0x0F
                    value &= 0x0F
                else:
                    old_value = self.mem[address]
                record["counts"][category] = record["counts"].get(category, 0) + 1
                changed = old_value != value
                record["changed_counts"][category] = (
                    record["changed_counts"].get(category, 0) + changed)
                if changed:
                    record["changed_events"].setdefault(category, []).append(
                        (self.cycles, self.raster,
                         self.current_instruction_pc or 0, address, old_value, value))
                addresses = record["addresses"].setdefault(category, set())
                addresses.add(address)
                event = (self.cycles, self.raster,
                         self.current_instruction_pc or 0, address, value)
                record["first_by_category"].setdefault(category, event)
                record["last_by_category"][category] = event
                record["old_values"][category] = old_value
                if (len(record["samples"]) < 16 or address in
                        (0xD011, 0xD012, 0xD016, 0xD018, 0xD019, 0xD01A)):
                    record["samples"].append(event)
        if self.birth_watch and 0x0E00 <= address < 0x1000:
            self.birth_sprite_writes.append((self.irq_count, self.raster,
                                             self.PC, address, value))
        if self.birth_watch and (0xD000 <= address <= 0xD00F or address == 0xD010):
            old_position = self.vic[address - 0xD000]
            self.birth_sprite_position_writes.append((self.irq_count, self.raster,
                                                       self.PC, address, old_position, value))
        if address in MODE_REGISTERS:
            old = self.vic[address - 0xD000]
            # Preserve explicit D018 reasserts even when the value is unchanged.
            if old != value or address == 0xD018:
                self.mode_writes.append((self.irq_count, self.raster, self.PC,
                                         address, old, value))
        super().wr(address, value)
        if (self.birth_watch and old_slot is not None and old_slot != 2 and value == 2
                and self.materialization is None):
            self.materialization = (self.irq_count, self.raster, self.PC,
                                    address - 0x6C26, old_slot)

    def step(self) -> None:
        self.current_instruction_pc = self.PC
        if self.PC == 0x6AE5 and self.first_birth_entry is None:
            self.first_birth_entry = (self.irq_count, self.raster, self.PC,
                                      bytes(self.mem[0x6C26:0x6C2D]))
            self.birth_watch = True
        check_count = len(self.irq_stack_checks)
        super().step()
        if len(self.irq_stack_checks) > check_count and self.active_irq_timing is not None:
            record = self.active_irq_timing
            record["end_cycles"] = self.cycles
            record["end_raster"] = self.raster
            record["stack_balanced"] = self.irq_stack_checks[-1][2]
            self.irq_timing_records.append(record)
            self.active_irq_timing = None


def screen_shape(d011: int, d016: int) -> tuple[int, int]:
    """Decode CSEL/RSEL in 8-pixel units; DEN controls whether it is visible."""
    columns = 40 if d016 & 0x08 else 38
    rows = 25 if d011 & 0x08 else 24
    return columns * 8, rows * 8


def describe(label: str, cpu: VICModeTraceCPU) -> None:
    d011, d016, d018 = cpu.vic[0x11], cpu.vic[0x16], cpu.vic[0x18]
    width, height = screen_shape(d011, d016)
    screen_base = ((d018 >> 4) & 0x0F) * 0x400
    bitmap_base = (d018 & 0x08) << 10
    print(
        f"{label}: state=${cpu.mem[MENU_STATE]:02X}, PC=${cpu.PC:04X}, "
        f"IRQ={cpu.irq_count}, raster={cpu.raster}; "
        f"D011=${d011:02X}, D016=${d016:02X}, D018=${d018:02X}; "
        f"CSEL/RSEL={int(bool(d016 & 8))}/{int(bool(d011 & 8))} => "
        f"{width}x{height}, DEN={int(bool(d011 & 0x10))}, "
        f"YSCROLL={d011 & 7}, XSCROLL={d016 & 7}, "
        f"MCM={int(bool(d016 & 0x10))}, screen=${screen_base:04X}, "
        f"bitmap=${bitmap_base:04X}"
    )


def print_writes(label: str, writes: list[tuple[int, int, int, int, int, int]]) -> None:
    print(label)
    for irq, raster, pc, address, old, value in writes:
        print(f"  IRQ {irq:4d}, raster {raster:3d}, PC=${pc:04X}: "
              f"${address:04X} ${old:02X}->${value:02X}")


def main() -> None:
    cpu, boot_steps, initial_wipe_steps, _ = run_to_natural_menu(VICModeTraceCPU)
    if cpu.PC != 0x8130 or cpu.mem[MENU_STATE] != 1:
        raise AssertionError("natural FLT startup did not reach the main menu wait")
    if (cpu.vic[0x11], cpu.vic[0x16], cpu.vic[0x18]) != (0x3B, 0xC8, 0x18):
        raise AssertionError("unexpected stable main-menu VIC mode")
    describe("stable main menu", cpu)
    print(f"  reached naturally after {boot_steps:,} startup instructions and "
          f"{initial_wipe_steps:,} wipe instructions")

    menu_write_start = len(cpu.mode_writes)
    run_irq_ticks(cpu, 0xF7, 45)  # RIGHT
    run_irq_ticks(cpu, 0xFD, 37)  # DOWN to SPIEL
    run_irq_ticks(cpu, 0xEF, 1)   # FIRE
    run_irq_ticks(cpu, 0xFF, 3)   # release
    wait_for(cpu,
             lambda: cpu.PC == GAME_CHOOSER_WAIT and cpu.mem[MENU_STATE] == 2
                     and cpu.mem[MENU_SELECTION] == 0xFF,
             "SPIEL chooser input wait", 2_000_000)
    chooser_irq = cpu.irq_count
    chooser_wipe_steps = wait_for(
        cpu,
        lambda: cpu.PC == GAME_CHOOSER_WAIT and cpu.mem[WIPE_REMAINING] == 0
                and cpu.mem[WIPE_FRAME] == 23 and cpu.irq_count > chooser_irq,
        "SPIEL chooser wipe completion", 1_000_000,
    )
    if (cpu.vic[0x11], cpu.vic[0x16], cpu.vic[0x18]) != (0x3B, 0xC8, 0x18):
        raise AssertionError("stable chooser changed the menu viewport geometry")
    describe("stable SPIEL chooser", cpu)
    print_writes("menu -> chooser VIC register transitions:",
                 cpu.mode_writes[menu_write_start:])

    run_irq_ticks(cpu, 0xFB, 40)  # LEFT onto the original START hitbox
    run_irq_ticks(cpu, 0xEF, 1)   # FIRE
    if cpu.mem[0x939A] != START_HIT:
        raise AssertionError(f"expected original START hitbox ${START_HIT:02X}")
    run_irq_ticks(cpu, 0xFF, 3)   # release commits the state transition
    if cpu.mem[MENU_SELECTION] != START_HIT or cpu.mem[MENU_STATE] != 6:
        raise AssertionError("original START selection did not enter game state 6")
    start_irq = cpu.irq_count
    start_write = len(cpu.mode_writes)
    describe("START accepted, before board VIC setup", cpu)

    mode_switch = None
    for _ in range(2_000_000):
        cpu.step()
        for event in cpu.mode_writes[start_write:]:
            irq, _raster, _pc, address, old, value = event
            if address == 0xD016 and old == 0xC8 and value == 0xD8:
                mode_switch = event
                break
        if mode_switch is not None:
            break
    if mode_switch is None:
        raise AssertionError("gameboard did not execute the original D016 C8->D8 switch")

    # The multicolor mode change happens mid-screen; the IRQ that performs it
    # does not yet re-enable display. Keep following natural execution until
    # the later raster IRQ restores D011 (the first pass incorrectly stopped
    # at the D016 write and therefore missed this second half of the handoff).
    for _ in range(200_000):
        if any(event[0] >= mode_switch[0] and event[3] == 0xD011
               and event[5] == 0x3B for event in cpu.mode_writes[start_write:]):
            break
        cpu.step()
    else:
        raise AssertionError("gameboard did not re-enable DEN after multicolor setup")

    transition = [event for event in cpu.mode_writes[start_write:] if event[0] >= start_irq]
    d011_off = next((event for event in transition
                     if event[3] == 0xD011 and event[5] == 0), None)
    d011_on = next((event for event in transition
                    if event[0] >= mode_switch[0] and event[3] == 0xD011
                    and event[5] == 0x3B), None)
    d018_board = next((event for event in transition
                       if event[3] == 0xD018 and event[5] == 0x18
                       and event[0] == mode_switch[0]), None)
    if d011_off is None or d011_on is None or d018_board is None:
        print_writes("Observed START -> mode-switch writes:", transition)
        raise AssertionError("missing expected screen-disable/reconfigure/re-enable sequence")
    if transition.index(d011_off) >= transition.index(mode_switch):
        raise AssertionError("source did not disable the display before changing bitmap mode")
    if transition.index(d018_board) >= transition.index(mode_switch):
        raise AssertionError("bitmap base was not asserted before the mode switch")
    if transition.index(d011_on) <= transition.index(mode_switch):
        raise AssertionError("source re-enabled the display before changing bitmap mode")
    if (cpu.vic[0x11], cpu.vic[0x16], cpu.vic[0x18]) != (0x3B, 0xD8, 0x18):
        raise AssertionError("gameboard did not finish in the expected 320x200 multicolor mode")
    describe(f"first game bitmap-mode switch after {cpu.irq_count - start_irq} IRQs", cpu)
    print_writes("START -> original game-board VIC setup (before any train birth):", transition)
    print("Source instruction addresses: screen/bitmap base reassert at $6A1F; "
          "D016 multicolor switch at $6A24; D011 display re-enable at $683B.")
    print("Resolution conclusion: both stable menu and game are 320x200 at the same "
          "D018 bases ($0400/$2000); only D016 MCM changes (hires -> multicolor).")
    print("IRQ stack checks:", len(cpu.irq_stack_checks), "balanced:",
          all(ok for _, _, ok in cpu.irq_stack_checks))

    # Continue through the untouched source IRQ stream until the first natural
    # $6AE5 invocation claims a train slot. No state, station, slot or sprite is
    # seeded; the loop stops after this birth's six destination-glyph byte stores.
    for instructions_to_birth in range(14_000_000):
        if cpu.materialization is not None:
            break
        cpu.step()
    else:
        raise AssertionError("no natural first train materialization within 14M instructions")
    if cpu.first_birth_entry is None:
        raise AssertionError("slot materialized without observing source $6AE5 entry")

    birth_irq, birth_raster, birth_pc, slots_before = cpu.first_birth_entry
    claim_irq, claim_raster, claim_pc, slot, old_state = cpu.materialization
    vic_bank = ((~cpu.rd(0xDD00)) & 0x03) * 0x4000
    screen_base = vic_bank + ((cpu.vic[0x18] >> 4) & 0x0F) * 0x400
    sprite_pointer = cpu.mem[(screen_base + 0x3F8 + slot) & 0xFFFF]
    sprite_base = vic_bank + sprite_pointer * 64
    glyph_addresses = [sprite_base + 5 + 3 * row for row in range(6)]
    glyph_values: list[int] = []
    for _ in range(20_000):
        seen = {address: value for _, _, _, address, value in cpu.birth_sprite_writes}
        if all(address in seen for address in glyph_addresses):
            glyph_values = [seen[address] for address in glyph_addresses]
            break
        cpu.step()
    else:
        raise AssertionError("natural train birth did not write its six destination glyph bytes")
    if glyph_values != [0x3C, 0x33, 0x3C, 0x33, 0x33, 0x3C]:
        raise AssertionError(f"unexpected first natural destination glyph: {glyph_values!r}")

    print(f"natural first train birth: $6AE5 at IRQ {birth_irq}, raster {birth_raster}; "
          f"entry PC=${birth_pc:04X}, prior slot states={slots_before.hex(' ')}")
    print(f"  slot {slot} claimed at IRQ {claim_irq}, raster {claim_raster}, "
          f"PC=${claim_pc:04X}, old state=${old_state:02X}; "
          f"{instructions_to_birth + 1:,} instructions after mode setup")
    print(f"  VIC bank=${vic_bank:04X}, sprite pointer=${sprite_pointer:02X}, "
          f"sprite data=${sprite_base:04X}, D015=${cpu.vic[0x15]:02X}")
    print("  original source glyph writes (IRQ/raster/PC/address/value):")
    for row, expected_address in enumerate(glyph_addresses):
        event = next(event for event in cpu.birth_sprite_writes if event[3] == expected_address)
        print(f"    IRQ {event[0]}, raster {event[1]}, PC=${event[2]:04X}: "
              f"${event[3]:04X}=${event[4]:02X}")
    print("  Six stores target sprite byte 3, rows 1-6; no EXTRA/cargo path was invoked.")
    glyph_irq = max(event[0] for event in cpu.birth_sprite_writes
                    if event[3] in glyph_addresses)
    while cpu.irq_count <= glyph_irq:
        cpu.step()
    # A train slot claim and sprite-RAM writes precede the raster routine that
    # projects its source coordinates into VIC registers. Follow through those
    # first coordinate stores rather than treating the IRQ boundary as a frame.
    for _ in range(200_000):
        written = {event[3] for event in cpu.birth_sprite_position_writes
                   if event[0] > glyph_irq}
        if 0xD000 + 2 * slot in written and 0xD001 + 2 * slot in written:
            break
        cpu.step()
    else:
        raise AssertionError("no natural VIC X/Y writes for the newly born slot")
    slot_x = cpu.vic[slot * 2] | (((cpu.vic[0x10] >> slot) & 1) << 8)
    slot_y = cpu.vic[slot * 2 + 1]
    print(f"  first post-birth VIC X/Y projection: IRQ={cpu.irq_count}, "
          f"source frame=${cpu.mem[0x70 + slot]:02X}, "
          f"source position=({cpu.mem[0x781D + 2 * slot]},"
          f"{cpu.mem[0x781E + 2 * slot]}), VIC sprite=({slot_x},{slot_y}), "
          f"D015=${cpu.vic[0x15]:02X}")
    print("  source writes projecting this slot to VIC registers:")
    slot_position_registers = {0xD000 + 2 * slot, 0xD001 + 2 * slot, 0xD010}
    for event in cpu.birth_sprite_position_writes:
        if event[0] > glyph_irq and event[3] in slot_position_registers:
            print(f"    IRQ {event[0]}, raster {event[1]}, PC=${event[2]:04X}: "
                  f"${event[3]:04X} ${event[4]:02X}->${event[5]:02X}")
    later_mode_writes = [event for event in cpu.mode_writes
                         if event[0] > mode_switch[0] and event[0] <= cpu.irq_count]
    print_writes("VIC mode-register writes after board setup through first sprite projection:",
                 later_mode_writes)
    print(f"  VIC mode after first sprite projection: D011/D016/D018="
          f"${cpu.vic[0x11]:02X}/${cpu.vic[0x16]:02X}/${cpu.vic[0x18]:02X}; "
          f"IRQ stack checks={len(cpu.irq_stack_checks)}, balanced="
          f"{all(ok for _, _, ok in cpu.irq_stack_checks)}")

    timing_records = list(cpu.irq_timing_records)
    if cpu.active_irq_timing is not None:
        timing_records.append(cpu.active_irq_timing)
    print("Natural IRQ timing around the first train birth:")
    for record in timing_records:
        if not birth_irq - 2 <= record["irq"] <= birth_irq + 1:
            continue
        start = record["start_cycles"]
        end = record.get("end_cycles")
        duration = "still active" if end is None else f"{end - start} cycles"
        counts = ", ".join(
            f"{name}={count} writes/{record['changed_counts'].get(name, 0)} changed/"
            f"{len(record['addresses'].get(name, set()))} addresses"
            for name, count in record["counts"].items()) or "no tracked display writes"
        print(f"  IRQ {record['irq']}: vector PC=${record['handler_pc']:04X}, "
              f"start line {record['start_raster']} cycle {start % cpu.cycles_per_line}; "
              f"{duration}; {counts}; "
              f"RTI balanced={record.get('stack_balanced', 'not reached')}")
        for category, changes in record["changed_events"].items():
            for cycles, raster, pc, address, old, value in changes:
                print(f"    changed by instruction starting at line {raster} cycle "
                      f"{cycles % cpu.cycles_per_line}, PC=${pc:04X}: "
                      f"${address:04X} ${old:02X}->${value:02X} "
                      f"(bus-write phase unmodeled)")
        for category in ("sprite RAM", "bitmap", "color", "screen", "VIC"):
            first = record["first_by_category"].get(category)
            last = record["last_by_category"].get(category)
            if first is not None:
                print(f"    {category}: first instruction starts line {first[1]} "
                      f"cycle {first[0] % cpu.cycles_per_line} PC=${first[2]:04X} "
                      f"${first[3]:04X}=${first[4]:02X}; last starts line {last[1]} "
                      f"cycle {last[0] % cpu.cycles_per_line} PC=${last[2]:04X} "
                      f"${last[3]:04X}=${last[4]:02X} "
                      f"(bus phase unmodeled)")
                if category == "bitmap":
                    cells = set()
                    for address in record["addresses"][category]:
                        offset = address - 0x2000
                        row_block, cell_byte = divmod(offset, 320)
                        cell_column, pixel_row = divmod(cell_byte, 8)
                        cells.add((cell_column, row_block))
                    x0, x1 = min(x for x, _ in cells) * 8, (max(x for x, _ in cells) + 1) * 8 - 1
                    y0, y1 = min(y for _, y in cells) * 8, (max(y for _, y in cells) + 1) * 8 - 1
                    next_scan = (50 + y0) % cpu.lines_per_frame
                    margin = (next_scan - last[1]) % cpu.lines_per_frame
                    print(f"      bitmap cells: {len(cells)} cells, pixels x={x0}..{x1}, "
                          f"y={y0}..{y1}; last write precedes the next estimated "
                          f"scan near raster {next_scan} by {margin} lines")
                elif category == "screen":
                    screen_base = ((cpu.vic[0x18] >> 4) & 0x0F) * 0x400
                    index = last[3] - screen_base
                    if 0 <= index < 1000:
                        column, row = index % 40, index // 40
                        next_scan = (50 + row * 8) % cpu.lines_per_frame
                        margin = (next_scan - last[1]) % cpu.lines_per_frame
                        print(f"      final cell: column {column}, row {row}, "
                              f"pixels x={column * 8}..{column * 8 + 7}, "
                              f"y={row * 8}..{row * 8 + 7}; matrix "
                              f"${record['old_values']['screen']:02X}->${last[4]:02X}; "
                              f"estimated scan near raster {next_scan}, "
                              f"{margin} lines after update")
        for cycles, raster, pc, address, value in record["samples"]:
            if address in (0xD011, 0xD012, 0xD016, 0xD018, 0xD019, 0xD01A):
                print(f"    VIC store instruction starts line {raster} "
                      f"cycle {cycles % cpu.cycles_per_line}, PC=${pc:04X}: "
                      f"${address:04X}=${value:02X} (bus phase unmodeled)")


if __name__ == "__main__":
    main()
