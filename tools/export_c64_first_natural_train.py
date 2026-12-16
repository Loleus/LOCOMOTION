#!/usr/bin/env python3
"""Capture the first train born in a natural C64 SPIEL -> START run.

Unlike the controlled $6AE5 startup/training oracles, this follows the source
menu and raster/IRQ handoff, then waits for the game's own $6BAF -> $6AE5 birth
path. It does not seed a train slot, station, destination, or sprite. The capture
is a static 320x200 VIC bitmap/sprite composite from the post-depack FLT trace,
not a full power-on/PRG [I] boot or cycle-exact raster emulation.
"""
from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tools'))

from export_c64_followup_menu_screens import (  # noqa: E402
    JoystickTraceCPU,
    run_irq_ticks,
    wait_for,
)
from export_c64_german_menu_base import (  # noqa: E402
    png_rgb,
    render_source_bitmap_pixels,
    run_to_natural_menu,
)
from export_c64_game_start_bitmap import (  # noqa: E402
    composite_bitmap_and_sprites,
    render_source_sprite_pixels,
    rgba_png,
)

BITMAP_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-bitmap.png'
SPRITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-sprites.png'
COMPOSITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train.png'
FIRST_IRQ_BITMAP_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-first-irq-bitmap.png'
FIRST_IRQ_SPRITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-first-irq-sprites.png'
FIRST_IRQ_COMPOSITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-first-irq.png'
FIRST_VISIBLE_BITMAP_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-first-visible-bitmap.png'
FIRST_VISIBLE_SPRITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-first-visible-sprites.png'
FIRST_VISIBLE_COMPOSITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-natural-train-first-visible.png'
FIRST_MOVE_BITMAP_OUTPUT = ROOT / 'tools/visuals/c64-game-first-train-first-move-bitmap.png'
FIRST_MOVE_SPRITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-train-first-move-sprites.png'
FIRST_MOVE_COMPOSITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-train-first-move.png'
FIRST_TURN_BITMAP_OUTPUT = ROOT / 'tools/visuals/c64-game-first-train-first-turn-bitmap.png'
FIRST_TURN_SPRITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-train-first-turn-sprites.png'
FIRST_TURN_COMPOSITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-train-first-turn.png'
SECOND_TURN_BITMAP_OUTPUT = ROOT / 'tools/visuals/c64-game-first-train-second-turn-bitmap.png'
SECOND_TURN_SPRITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-train-second-turn-sprites.png'
SECOND_TURN_COMPOSITE_OUTPUT = ROOT / 'tools/visuals/c64-game-first-train-second-turn.png'
GAME_CHOOSER_WAIT = 0x8164
START_HITBOX = 0x18
GAME_STATE = 6
FIRST_BIRTH_PC = 0x6AE5
MAX_INSTRUCTIONS_TO_BIRTH = 14_000_000
IRQS_AFTER_BIRTH = 8
SOURCE_TRAIN_FRAMES = json.loads((ROOT / 'game/src/data/c64TrainFrames.json').read_text())


def snapshot_sprite_window(cpu) -> dict[str, object]:
    vic_bank = ((~cpu.rd(0xDD00)) & 0x03) * 0x4000
    screen_base = vic_bank + ((cpu.vic[0x18] >> 4) & 0x0F) * 0x400
    pointer_base = screen_base + 0x3F8
    return {
        'vicBank': f'${vic_bank:04X}',
        'spritePointers': [f'${cpu.mem[(pointer_base + slot) & 0xFFFF]:02X}' for slot in range(8)],
        'memoryE00toE7F': bytes(cpu.mem[0x0E00:0x0E80]).hex(' '),
    }


class BirthTraceCPU(JoystickTraceCPU):
    def __init__(self, memory: bytes | bytearray):
        super().__init__(memory)
        self.birth_events: list[dict[str, object]] = []
        self.sprite_glyph_writes: list[dict[str, object]] = []
        self.unofficial_trace: list[dict[str, object]] = []
        self.trace_turn_positions = False
        self._turn_position_write_pending = False
        self.turn_position_trace: list[dict[str, object]] = []

    def wr(self, address: int, value: int) -> None:
        address &= 0xFFFF
        if self.trace_turn_positions and address in (0x781D, 0x781E):
            self._turn_position_write_pending = True
        if (self.birth_events and len(self.sprite_glyph_writes) < 64
                and 0x0E45 <= address <= 0x0E5F and (address - 0x0E40) % 3 == 2):
            self.sprite_glyph_writes.append({
                'pc': f'${self.PC:04X}',
                'irq': self.irq_count,
                'frame': f'${self.mem[0x70]:02X}',
                'address': f'${address:04X}',
                'value': f'${value & 255:02X}',
                'slotStates': bytes(self.mem[0x6C26:0x6C2D]).hex(' '),
                'vicSpriteEnableMask': f'${self.vic[0x15]:02X}',
                'vicX': self.vic[0],
                'vicY': self.vic[1],
            })
        super().wr(address, value)

    def step(self) -> None:
        pc = self.PC
        opcode = self.rd(pc)
        if pc == FIRST_BIRTH_PC:
            self.birth_events.append({
                'irq': self.irq_count,
                'cycles': self.cycles,
                'x': self.X,
                'destination': self.mem[0x6C22],
                'slotStatesBeforeBirth': bytes(self.mem[0x6C26:0x6C2D]),
                'frameBytesBeforeBirth': bytes(self.mem[0x70:0x77]),
                'spriteWindowBeforeBirth': snapshot_sprite_window(self),
                'unofficialOpcodeCountsBeforeBirth': {
                    f'${code:02X}': count for code, count in sorted(self.unofficial_opcodes.items())
                },
                'lastUnofficialOpcodesBeforeBirth': self.unofficial_trace[-32:],
            })
        prior_unofficial_total = sum(self.unofficial_opcodes.values())
        self._turn_position_write_pending = False
        super().step()
        if self.trace_turn_positions and self._turn_position_write_pending:
            self.turn_position_trace.append(snapshot_turn_position(self, pc))
        current_unofficial_total = sum(self.unofficial_opcodes.values())
        if current_unofficial_total > prior_unofficial_total:
            self.unofficial_trace.append({
                'pc': f'${pc:04X}',
                'opcode': f'${opcode:02X}',
                'irq': self.irq_count,
            })


def source_sprite_third_column(cpu, slot: int) -> tuple[int, bytes]:
    vic_bank = ((~cpu.rd(0xDD00)) & 0x03) * 0x4000
    screen_base = vic_bank + ((cpu.vic[0x18] >> 4) & 0x0F) * 0x400
    pointer = cpu.mem[(screen_base + 0x3F8 + slot) & 0xFFFF]
    sprite_data = vic_bank + pointer * 64
    rows = bytes(cpu.mem[sprite_data + row * 3 + 2] for row in range(1, 7))
    return pointer, rows


def snapshot_slot0_phase(cpu) -> dict[str, object]:
    pointer, third_column = source_sprite_third_column(cpu, 0)
    vic_bank = ((~cpu.rd(0xDD00)) & 0x03) * 0x4000
    sprite_address = vic_bank + pointer * 64
    sprite = bytes(cpu.mem[sprite_address:sprite_address + 63])
    body = bytes(sprite[row * 3 + column] for row in range(21) for column in (0, 1))
    body_matches = []
    for frame_id, frame in SOURCE_TRAIN_FRAMES.items():
        expected = bytes(frame[row * 3 + column] for row in range(21) for column in (0, 1))
        if body == expected:
            body_matches.append(f'${int(frame_id, 16):02X}')
    source_layer = render_source_sprite_pixels(cpu, {0})
    points = [(offset // 4 % 320, offset // 4 // 320)
              for offset in range(0, len(source_layer), 4) if source_layer[offset + 3]]
    return {
        'irq': cpu.irq_count,
        'pc': f'${cpu.PC:04X}',
        'cycles': cpu.cycles,
        'frameTable': f'${cpu.mem[0x70]:02X}',
        'sourcePosition': list(cpu.mem[0x781D:0x781F]),
        'vicPosition': [cpu.vic[0], cpu.vic[1]],
        'spritePointer': f'${pointer:02X}',
        'spriteDataAddress': f'${sprite_address:04X}',
        'bodyFrameMatches': body_matches,
        'thirdSpriteByteRows1to6': third_column.hex(' '),
        'opaquePixels': len(points),
        'bbox': ([min(x for x, _ in points), min(y for _, y in points),
                  max(x for x, _ in points), max(y for _, y in points)]
                 if points else None),
    }


def snapshot_turn_position(cpu, pc: int) -> dict[str, object]:
    pointer, third_column = source_sprite_third_column(cpu, 0)
    vic_bank = ((~cpu.rd(0xDD00)) & 0x03) * 0x4000
    sprite_address = vic_bank + pointer * 64
    sprite = bytes(cpu.mem[sprite_address:sprite_address + 63])
    body = bytes(sprite[row * 3 + column] for row in range(21) for column in (0, 1))
    matches = []
    for frame_id, frame in SOURCE_TRAIN_FRAMES.items():
        expected = bytes(frame[row * 3 + column] for row in range(21) for column in (0, 1))
        if body == expected:
            matches.append(f'${int(frame_id, 16):02X}')
    return {
        'pc': f'${pc:04X}',
        'irq': cpu.irq_count,
        'sourcePosition': list(cpu.mem[0x781D:0x781F]),
        'frameTable': f'${cpu.mem[0x70]:02X}',
        'vicPosition': [cpu.vic[0], cpu.vic[1]],
        'bodyFrameMatches': matches,
        'thirdSpriteByteRows1to6': third_column.hex(' '),
    }


def summarize_sprite_slots(cpu) -> dict[str, dict[str, object]]:
    report: dict[str, dict[str, object]] = {}
    vic_bank = ((~cpu.rd(0xDD00)) & 0x03) * 0x4000
    screen_base = vic_bank + ((cpu.vic[0x18] >> 4) & 0x0F) * 0x400
    sprite_pointer_base = screen_base + 0x3F8
    for slot in range(8):
        layer = render_source_sprite_pixels(cpu, {slot})
        points = [(offset // 4 % 320, offset // 4 // 320)
                  for offset in range(0, len(layer), 4) if layer[offset + 3]]
        pointer = cpu.mem[(sprite_pointer_base + slot) & 0xFFFF]
        sprite_data = vic_bank + pointer * 64
        report[str(slot)] = {
            'frame': f'${cpu.mem[0x70 + slot]:02X}',
            'sourcePositionBytes': list(cpu.mem[0x781D + 2 * slot:0x781F + 2 * slot]),
            'vicX': cpu.vic[slot * 2],
            'vicY': cpu.vic[slot * 2 + 1],
            'vicPointer': f'${pointer:02X}',
            'spriteDataAddress': f'${sprite_data:04X}',
            'thirdSpriteByteRows1to6': bytes(
                cpu.mem[sprite_data + row * 3 + 2] for row in range(1, 7)
            ).hex(' '),
            'opaquePixels': len(points),
            'bbox': ([min(x for x, _ in points), min(y for _, y in points),
                     max(x for x, _ in points), max(y for _, y in points)]
                     if points else None),
        }
    return report


def run_capture(check: bool = False) -> dict[str, object]:
    cpu, startup_steps, main_wipe_steps, menu_irqs = run_to_natural_menu(BirthTraceCPU)
    assert cpu.PC == 0x8130 and cpu.mem[0x9E0C] == 1

    # Natural main-menu path: SPIEL, then the source START hitbox.
    run_irq_ticks(cpu, 0xF7, 45)  # RIGHT
    run_irq_ticks(cpu, 0xFD, 37)  # DOWN to SPIEL
    run_irq_ticks(cpu, 0xEF, 1)   # FIRE
    run_irq_ticks(cpu, 0xFF, 3)   # release
    wait_for(cpu,
             lambda: cpu.PC == GAME_CHOOSER_WAIT and cpu.mem[0x9E0C] == 2
                     and cpu.mem[0x879A] == 0xFF,
             'SPIEL-AUSWAHL input wait', 2_000_000)

    chooser_wipe_irq = cpu.irq_count
    chooser_wipe_steps = wait_for(
        cpu,
        lambda: cpu.PC == GAME_CHOOSER_WAIT and cpu.mem[0x9A97] == 0
                and cpu.mem[0x9A98] == 23 and cpu.irq_count > chooser_wipe_irq,
        'SPIEL-AUSWAHL source wipe completion', 1_000_000,
    )
    run_irq_ticks(cpu, 0xFB, 40)  # LEFT onto START
    assert (cpu.mem[0x955A], cpu.mem[0x955B]) == (110, 174)
    run_irq_ticks(cpu, 0xEF, 1)
    assert cpu.mem[0x939A] == START_HITBOX
    run_irq_ticks(cpu, 0xFF, 3)
    assert cpu.mem[0x879A] == START_HITBOX and cpu.mem[0x9E0C] == GAME_STATE

    start_irq = cpu.irq_count
    startup_slots = bytes(cpu.mem[0x6C26:0x6C2D])
    materialized_slot = None
    sprite_window_at_materialization = None
    first_birth_instruction_offset = None
    for instructions in range(MAX_INSTRUCTIONS_TO_BIRTH):
        cpu.step()
        if cpu.birth_events and first_birth_instruction_offset is None:
            first_birth_instruction_offset = instructions + 1
        if not cpu.birth_events:
            continue
        before_states = cpu.birth_events[0]['slotStatesBeforeBirth']
        transitions = [slot for slot, before in enumerate(before_states)
                       if before != 2 and cpu.mem[0x6C26 + slot] == 2]
        if transitions:
            materialized_slot = transitions[0]
            sprite_window_at_materialization = snapshot_sprite_window(cpu)
            break
    else:
        raise RuntimeError(
            f'no natural $6AE5 train birth/materialized slot within {MAX_INSTRUCTIONS_TO_BIRTH:,} instructions; '
            f'PC=${cpu.PC:04X}, state=${cpu.mem[0x9E0C]:02X}, '
            f'slots={bytes(cpu.mem[0x6C26:0x6C2D]).hex(" ")}')

    birth = cpu.birth_events[0]
    assert materialized_slot is not None and sprite_window_at_materialization is not None
    assert first_birth_instruction_offset is not None
    birth['materializedSlot'] = materialized_slot
    birth['slotStatesAfterMaterialization'] = bytes(cpu.mem[0x6C26:0x6C2D])
    birth['frameBytesAtMaterialization'] = bytes(cpu.mem[0x70:0x77])
    birth['spriteWindowAtMaterialization'] = sprite_window_at_materialization
    assert cpu.mem[0x9E0C] == GAME_STATE
    # The slot claim precedes the source's six destination-glyph stores; compare
    # the pre-birth and immediate post-claim RAM after the first IRQ runs them.
    first_train_base = int(birth['spriteWindowBeforeBirth']['spritePointers'][materialized_slot][1:], 16) * 64
    before_ram = bytes.fromhex(birth['spriteWindowBeforeBirth']['memoryE00toE7F'])
    at_claim_ram = bytes.fromhex(birth['spriteWindowAtMaterialization']['memoryE00toE7F'])
    first_train_window_offset = first_train_base - 0x0E00
    assert not any(before_ram[first_train_window_offset:first_train_window_offset + 63]), (
        'train VIC sprite block was not clean before the first natural birth')
    assert not any(at_claim_ram[first_train_window_offset:first_train_window_offset + 63]), (
        'slot claim altered sprite data before the source glyph writer ran')
    # Finish the natural $6AE5 glyph stores, then capture one IRQ later while
    # the source frame is still the blank-body birth frame where possible.
    for _ in range(20_000):
        if len(cpu.sprite_glyph_writes) >= 6:
            break
        cpu.step()
    else:
        raise AssertionError('natural $6AE5 did not write all six destination glyph bytes')
    first_irq_target = birth['irq'] + 1
    while cpu.irq_count < first_irq_target:
        cpu.step()
    first_irq_elapsed = cpu.irq_count - birth['irq']
    first_irq_slots = summarize_sprite_slots(cpu)
    first_irq_bitmap = render_source_bitmap_pixels(cpu)
    first_irq_sprites = render_source_sprite_pixels(cpu)
    first_irq_composite = composite_bitmap_and_sprites(first_irq_bitmap, first_irq_sprites)

    birth_frame_trace: list[dict[str, object]] = []
    first_visible_capture: dict[str, object] | None = None
    first_visible_bitmap = first_visible_sprites = first_visible_composite = b''
    for elapsed in range(1, IRQS_AFTER_BIRTH + 1):
        target_irq = birth['irq'] + elapsed
        while cpu.irq_count < target_irq:
            cpu.step()
        frame = cpu.mem[0x70 + materialized_slot]
        position = bytes(cpu.mem[0x781D + 2 * materialized_slot:0x781F + 2 * materialized_slot])
        pointer, third_column = source_sprite_third_column(cpu, materialized_slot)
        vic_bank = ((~cpu.rd(0xDD00)) & 0x03) * 0x4000
        sprite_data_address = vic_bank + pointer * 64
        sprite_bytes = bytes(cpu.mem[sprite_data_address:sprite_data_address + 63])
        slot_layer = render_source_sprite_pixels(cpu, {materialized_slot})
        points = [(offset // 4 % 320, offset // 4 // 320)
                  for offset in range(0, len(slot_layer), 4) if slot_layer[offset + 3]]
        pose = {
            'irqsAfterBirth': elapsed,
            'frame': f'${frame:02X}',
            'sourcePositionBytes': list(position),
            'vicX': cpu.vic[materialized_slot * 2],
            'vicY': cpu.vic[materialized_slot * 2 + 1],
            'vicPointer': f'${pointer:02X}',
            'spriteDataAddress': f'${sprite_data_address:04X}',
            'spriteDataBytes': sprite_bytes.hex(' '),
            'thirdSpriteByteRows1to6': third_column.hex(' '),
            'vicSpriteEnableMask': f'${cpu.vic[0x15]:02X}',
            'unofficialOpcodeCounts': {
                f'${code:02X}': count for code, count in sorted(cpu.unofficial_opcodes.items())
            },
            'opaquePixels': len(points),
            'bbox': ([min(x for x, _ in points), min(y for _, y in points),
                      max(x for x, _ in points), max(y for _, y in points)]
                     if points else None),
        }
        birth_frame_trace.append(pose)
        if points and first_visible_capture is None:
            expected_birth_sprite = bytearray(63)
            for row, value in enumerate(bytes.fromhex('3c 33 3c 33 33 3c')):
                expected_birth_sprite[5 + row * 3] = value
            assert sprite_bytes == bytes(expected_birth_sprite), (
                'first visible source train sprite contains data beyond its six destination glyph bytes')
            assert frame == 0x2A and len(points) == 24
            first_visible_capture = pose
            first_visible_bitmap = render_source_bitmap_pixels(cpu)
            first_visible_sprites = render_source_sprite_pixels(cpu)
            first_visible_composite = composite_bitmap_and_sprites(first_visible_bitmap, first_visible_sprites)
    if first_visible_capture is None:
        raise AssertionError('natural train sprite stayed invisible for all eight IRQs after birth')

    expected_glyph = bytes.fromhex('3c 33 3c 33 33 3c')
    expected_glyph_addresses = [first_train_base + 5 + 3 * row for row in range(6)]
    first_birth_glyph_writes = cpu.sprite_glyph_writes[:6]
    actual_glyph_addresses = [int(write['address'][1:], 16) for write in first_birth_glyph_writes]
    assert actual_glyph_addresses == expected_glyph_addresses, (
        f'first $6AE5 glyph writes {actual_glyph_addresses!r} do not match '
        f'train sprite addresses {expected_glyph_addresses!r}')
    assert bytes(int(write['value'][1:], 16) for write in first_birth_glyph_writes) == expected_glyph
    assert all(write['pc'] == '$6B63' and write['frame'] == '$34' for write in first_birth_glyph_writes)
    birth['firstGlyphWrites'] = first_birth_glyph_writes
    active_slots = [i for i, state in enumerate(cpu.mem[0x6C26:0x6C2D]) if state == 2]
    assert active_slots, 'source $6AE5 did not leave a materialized train slot'
    birth_capture_irq = cpu.irq_count
    slots_at_birth_capture = bytes(cpu.mem[0x6C26:0x6C2D])
    sprite_slots_at_birth = summarize_sprite_slots(cpu)

    bitmap = render_source_bitmap_pixels(cpu)
    sprites = render_source_sprite_pixels(cpu)
    composite = composite_bitmap_and_sprites(bitmap, sprites)
    first_train_position = bytes(cpu.mem[0x781D:0x781F])
    first_train_frame = cpu.mem[0x70]
    move_trace_start = cpu.pc_hits.get(0x750E, 0)

    # Keep following the natural game IRQ until the source train's coordinate
    # bytes move. This is the first live $750E movement, not a direct call.
    for instructions_to_move in range(4_000_000):
        if bytes(cpu.mem[0x781D:0x781F]) != first_train_position:
            break
        cpu.step()
    else:
        raise RuntimeError('natural train did not move within four million further instructions')
    first_moved_position = bytes(cpu.mem[0x781D:0x781F])
    first_moved_frame = cpu.mem[0x70]
    movement_calls_to_first_move = cpu.pc_hits.get(0x750E, 0) - move_trace_start
    if movement_calls_to_first_move <= 0:
        raise AssertionError('train coordinates changed without a natural $750E movement call')
    first_move_irq = cpu.irq_count
    target_irq = first_move_irq + IRQS_AFTER_BIRTH
    while cpu.irq_count < target_irq:
        cpu.step()
    slots_at_first_move = bytes(cpu.mem[0x6C26:0x6C2D])
    active_slots_at_first_move = [
        i for i, state in enumerate(slots_at_first_move) if state == 2
    ]
    sprite_slots_at_first_move = summarize_sprite_slots(cpu)
    moved_bitmap = render_source_bitmap_pixels(cpu)
    moved_sprites = render_source_sprite_pixels(cpu)
    moved_composite = composite_bitmap_and_sprites(moved_bitmap, moved_sprites)

    turn_sprite_frame_trace: list[dict[str, object]] = []

    def record_slot0_turn_pose(frame: int, position: bytes) -> None:
        pointer, third_column = source_sprite_third_column(cpu, 0)
        turn_sprite_frame_trace.append({
            'frame': f'${frame:02X}',
            'sourcePositionBytes': list(position),
            'vicPointer': f'${pointer:02X}',
            'thirdSpriteByteRows1to6': third_column.hex(' '),
        })

    record_slot0_turn_pose(first_moved_frame, first_moved_position)

    # Continue the untouched source IRQ stream until the first authored frame
    # transition away from the initial eastbound $2A pose. This is a natural
    # route/turn observation, not a forced movement or selected destination.
    turn_search_start = cpu.pc_hits.get(0x750E, 0)
    for instructions_to_turn in range(20_000_000):
        if cpu.mem[0x70] != first_moved_frame:
            break
        cpu.step()
    else:
        raise RuntimeError('natural train did not change source frame within twenty million further instructions')
    first_turn_frame = cpu.mem[0x70]
    first_turn_position = bytes(cpu.mem[0x781D:0x781F])
    first_turn_irq = cpu.irq_count
    # Pin the frame-table transition against the actual live sprite RAM and VIC
    # registers. The source may update these on different IRQs, so don't infer
    # rendered pixels from $70 alone. This is the first east-to-north turn tick.
    cpu.trace_turn_positions = True
    cpu.turn_position_trace.append(snapshot_turn_position(cpu, cpu.PC))
    first_turn_entry_phases = [snapshot_slot0_phase(cpu)]
    for irq_delta in range(1, 5):
        target_irq = first_turn_irq + irq_delta
        while cpu.irq_count < target_irq:
            cpu.step()
        first_turn_entry_phases.append(snapshot_slot0_phase(cpu))
    assert first_turn_entry_phases[0]['frameTable'] == '$29'
    assert first_turn_entry_phases[0]['bodyFrameMatches'] == ['$2A']
    assert first_turn_entry_phases[0]['vicPosition'] == [185, 145]
    assert first_turn_entry_phases[2]['bodyFrameMatches'] == ['$29']
    assert first_turn_entry_phases[2]['vicPosition'] == [186, 144]
    assert all(phase['thirdSpriteByteRows1to6'] == '3c 33 3c 33 33 3c'
               for phase in first_turn_entry_phases), 'destination glyph bytes changed during turn entry'
    turn_frame_sequence = [first_moved_frame, first_turn_frame]
    record_slot0_turn_pose(first_turn_frame, first_turn_position)
    last_observed_frame = first_turn_frame
    for instructions_to_turn_end in range(20_000_000):
        current_frame = cpu.mem[0x70]
        if current_frame != last_observed_frame:
            turn_frame_sequence.append(current_frame)
            record_slot0_turn_pose(current_frame, bytes(cpu.mem[0x781D:0x781F]))
            last_observed_frame = current_frame
        if current_frame == 0x20:
            break
        cpu.step()
    else:
        raise RuntimeError('natural train did not complete its first source turn within twenty million instructions')
    turn_completion_frame = cpu.mem[0x70]
    turn_completion_position = bytes(cpu.mem[0x781D:0x781F])
    turn_completion_irq = cpu.irq_count
    cpu.trace_turn_positions = False
    target_irq = turn_completion_irq + IRQS_AFTER_BIRTH
    while cpu.irq_count < target_irq:
        cpu.step()
    turn_bitmap = render_source_bitmap_pixels(cpu)
    turn_sprites = render_source_sprite_pixels(cpu)
    turn_composite = composite_bitmap_and_sprites(turn_bitmap, turn_sprites)
    first_turn_movement_calls = cpu.pc_hits.get(0x750E, 0) - turn_search_start
    turn_sprite_slots = summarize_sprite_slots(cpu)

    # Continue the same natural stream to the next orientation-changing source
    # sequence, ending when the train returns to horizontal frame $2A.
    second_turn_start_frame = cpu.mem[0x70]
    second_turn_start_position = bytes(cpu.mem[0x781D:0x781F])
    second_turn_frame_sequence = [second_turn_start_frame]
    second_turn_sprite_trace: list[dict[str, object]] = []

    def record_second_turn_pose(frame: int, position: bytes) -> None:
        pointer, third_column = source_sprite_third_column(cpu, 0)
        second_turn_sprite_trace.append({
            'frame': f'${frame:02X}',
            'sourcePositionBytes': list(position),
            'vicPointer': f'${pointer:02X}',
            'thirdSpriteByteRows1to6': third_column.hex(' '),
        })

    record_second_turn_pose(second_turn_start_frame, second_turn_start_position)
    second_turn_search_start = cpu.pc_hits.get(0x750E, 0)
    for instructions_to_second_turn in range(25_000_000):
        current_frame = cpu.mem[0x70]
        if current_frame != second_turn_start_frame:
            break
        cpu.step()
    else:
        raise RuntimeError('natural train did not begin its next turn within twenty-five million instructions')
    second_turn_entry_frame = cpu.mem[0x70]
    second_turn_entry_position = bytes(cpu.mem[0x781D:0x781F])
    second_turn_frame_sequence.append(second_turn_entry_frame)
    record_second_turn_pose(second_turn_entry_frame, second_turn_entry_position)
    last_second_turn_frame = second_turn_entry_frame
    for instructions_to_second_turn_end in range(25_000_000):
        current_frame = cpu.mem[0x70]
        if current_frame != last_second_turn_frame:
            second_turn_frame_sequence.append(current_frame)
            record_second_turn_pose(current_frame, bytes(cpu.mem[0x781D:0x781F]))
            last_second_turn_frame = current_frame
        if current_frame == 0x2A:
            break
        cpu.step()
    else:
        raise RuntimeError('natural train did not complete its next turn within twenty-five million instructions')
    second_turn_completion_frame = cpu.mem[0x70]
    second_turn_completion_position = bytes(cpu.mem[0x781D:0x781F])
    second_turn_completion_irq = cpu.irq_count
    target_irq = second_turn_completion_irq + IRQS_AFTER_BIRTH
    while cpu.irq_count < target_irq:
        cpu.step()
    second_turn_bitmap = render_source_bitmap_pixels(cpu)
    second_turn_sprites = render_source_sprite_pixels(cpu)
    second_turn_composite = composite_bitmap_and_sprites(second_turn_bitmap, second_turn_sprites)
    second_turn_sprite_slots = summarize_sprite_slots(cpu)

    outputs = (
        (BITMAP_OUTPUT, png_rgb(320, 200, bitmap)),
        (SPRITE_OUTPUT, rgba_png(320, 200, sprites)),
        (COMPOSITE_OUTPUT, png_rgb(320, 200, composite)),
        (FIRST_IRQ_BITMAP_OUTPUT, png_rgb(320, 200, first_irq_bitmap)),
        (FIRST_IRQ_SPRITE_OUTPUT, rgba_png(320, 200, first_irq_sprites)),
        (FIRST_IRQ_COMPOSITE_OUTPUT, png_rgb(320, 200, first_irq_composite)),
        (FIRST_VISIBLE_BITMAP_OUTPUT, png_rgb(320, 200, first_visible_bitmap)),
        (FIRST_VISIBLE_SPRITE_OUTPUT, rgba_png(320, 200, first_visible_sprites)),
        (FIRST_VISIBLE_COMPOSITE_OUTPUT, png_rgb(320, 200, first_visible_composite)),
        (FIRST_MOVE_BITMAP_OUTPUT, png_rgb(320, 200, moved_bitmap)),
        (FIRST_MOVE_SPRITE_OUTPUT, rgba_png(320, 200, moved_sprites)),
        (FIRST_MOVE_COMPOSITE_OUTPUT, png_rgb(320, 200, moved_composite)),
        (FIRST_TURN_BITMAP_OUTPUT, png_rgb(320, 200, turn_bitmap)),
        (FIRST_TURN_SPRITE_OUTPUT, rgba_png(320, 200, turn_sprites)),
        (FIRST_TURN_COMPOSITE_OUTPUT, png_rgb(320, 200, turn_composite)),
        (SECOND_TURN_BITMAP_OUTPUT, png_rgb(320, 200, second_turn_bitmap)),
        (SECOND_TURN_SPRITE_OUTPUT, rgba_png(320, 200, second_turn_sprites)),
        (SECOND_TURN_COMPOSITE_OUTPUT, png_rgb(320, 200, second_turn_composite)),
    )
    if check:
        for path, data in outputs:
            if not path.exists() or path.read_bytes() != data:
                raise AssertionError(f'stale natural first-train capture: {path.relative_to(ROOT)}')
    else:
        for path, data in outputs:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)

    active_sprite_pixels = sum(sprites[offset + 3] != 0
                               for offset in range(0, len(sprites), 4))
    moved_active_sprite_pixels = sum(moved_sprites[offset + 3] != 0
                                     for offset in range(0, len(moved_sprites), 4))
    return {
        'sourcePath': 'natural post-depack FLT menu -> SPIEL -> START -> game IRQ',
        'startHitbox': f'${START_HITBOX:02X}',
        'gameState': cpu.mem[0x9E0C],
        'startupInstructions': startup_steps,
        'mainMenuWipeInstructions': main_wipe_steps,
        'gameChooserWipeInstructions': chooser_wipe_steps,
        'instructionsUntilFirstSourceBirth': first_birth_instruction_offset,
        'instructionsFromFirstBirthToSlotMaterialization': instructions + 1 - first_birth_instruction_offset,
        'irqsFromStartSelectionToBirth': birth['irq'] - start_irq,
        'firstBirthPC': f'${FIRST_BIRTH_PC:04X}',
        'sourceBirthEventsObservedThroughSecondTurn': [
            {
                'irq': event['irq'],
                'destinationIndex': event['destination'],
                'sourceSlotStatesBeforeBirth': event['slotStatesBeforeBirth'].hex(' '),
                'frameBytesBeforeBirth': event['frameBytesBeforeBirth'].hex(' '),
                'unofficialOpcodeCountsBeforeBirth': event['unofficialOpcodeCountsBeforeBirth'],
                'lastUnofficialOpcodesBeforeBirth': event['lastUnofficialOpcodesBeforeBirth'],
                'spriteWindowBeforeBirth': event['spriteWindowBeforeBirth'],
                'materializedSlot': event.get('materializedSlot'),
                'slotStatesAfterMaterialization': event.get('slotStatesAfterMaterialization', b'').hex(' '),
                'frameBytesAtMaterialization': event.get('frameBytesAtMaterialization', b'').hex(' '),
                'spriteWindowAtMaterialization': event.get('spriteWindowAtMaterialization'),
                'firstGlyphWrites': event.get('firstGlyphWrites', []),
            }
            for event in cpu.birth_events
        ],
        'spriteGlyphWriteTrace': cpu.sprite_glyph_writes,
        'destinationIndexAtBirth': birth['destination'],
        'sourceSlotStatesAtGameEntry': startup_slots.hex(' '),
        'sourceSlotStatesBeforeBirth': birth['slotStatesBeforeBirth'].hex(' '),
        'sourceSlotStatesAtBirthCapture': slots_at_birth_capture.hex(' '),
        'activeTrainSlotsAtBirthCapture': active_slots,
        'irqsAfterBirthAtCapture': birth_capture_irq - birth['irq'],
        'firstIrqAfterBirth': {
            'irqsAfterBirth': first_irq_elapsed,
            'spriteSlots': first_irq_slots,
            'opaqueSpritePixels': sum(first_irq_sprites[offset + 3] != 0
                                      for offset in range(0, len(first_irq_sprites), 4)),
        },
        'birthFrameTrace': birth_frame_trace,
        'firstVisibleTrainSprite': first_visible_capture,
        'sourceSlotStatesAtFirstMoveCapture': slots_at_first_move.hex(' '),
        'activeTrainSlotsAtFirstMoveCapture': active_slots_at_first_move,
        'firstLiveMovement': {
            'instructionOffsetAfterBirthCapture': instructions_to_move + 1,
            'sourceMovementCalls': movement_calls_to_first_move,
            'sourcePositionBefore': list(first_train_position),
            'sourcePositionAfter': list(first_moved_position),
            'frameBefore': f'${first_train_frame:02X}',
            'frameAfter': f'${first_moved_frame:02X}',
            'irqsAfterCoordinateChangeAtCapture': cpu.irq_count - first_move_irq,
        },
        'liveSpriteEnabled': f'${cpu.vic[0x15]:02X}',
        'liveSpriteX': cpu.vic[0],
        'liveSpriteY': cpu.vic[1],
        'opaqueSpritePixelsAtBirthCapture': active_sprite_pixels,
        'opaqueSpritePixelsAtFirstMoveCapture': moved_active_sprite_pixels,
        'firstSourceFrameChange': {
            'instructionOffsetAfterFirstMoveCapture': instructions_to_turn + 1,
            'movementCallsSinceFirstMoveCapture': first_turn_movement_calls,
            'position': list(first_turn_position),
            'frameBefore': f'${first_moved_frame:02X}',
            'frameAfter': f'${first_turn_frame:02X}',
            'irqsFromFirstFrameChangeToCompletion': turn_completion_irq - first_turn_irq,
            'turnFrameSequence': [f'${frame:02X}' for frame in turn_frame_sequence],
            'slot0ThirdByteTrace': turn_sprite_frame_trace,
            'entryPhases': first_turn_entry_phases,
            'positionTrace': cpu.turn_position_trace,
            'completionPosition': list(turn_completion_position),
            'completionFrame': f'${turn_completion_frame:02X}',
            'instructionsUntilCompletion': instructions_to_turn_end + 1,
            'irqsAfterCompletionAtCapture': cpu.irq_count - turn_completion_irq,
            'spriteSlots': turn_sprite_slots,
        },
        'secondSourceTurn': {
            'instructionOffsetAfterFirstTurnCapture': instructions_to_second_turn + 1,
            'movementCallsSinceFirstTurnCapture': cpu.pc_hits.get(0x750E, 0) - second_turn_search_start,
            'startFrame': f'${second_turn_start_frame:02X}',
            'startPosition': list(second_turn_start_position),
            'entryFrame': f'${second_turn_entry_frame:02X}',
            'entryPosition': list(second_turn_entry_position),
            'frameSequence': [f'${frame:02X}' for frame in second_turn_frame_sequence],
            'spriteTrace': second_turn_sprite_trace,
            'completionFrame': f'${second_turn_completion_frame:02X}',
            'completionPosition': list(second_turn_completion_position),
            'instructionsUntilCompletion': instructions_to_second_turn_end + 1,
            'irqsAfterCompletionAtCapture': cpu.irq_count - second_turn_completion_irq,
            'spriteSlots': second_turn_sprite_slots,
        },
        'spriteSlotsAtBirthCapture': sprite_slots_at_birth,
        'spriteSlotsAtFirstMoveCapture': sprite_slots_at_first_move,
        'bitmapLayer': str(BITMAP_OUTPUT.relative_to(ROOT)),
        'spriteLayer': str(SPRITE_OUTPUT.relative_to(ROOT)),
        'composite': str(COMPOSITE_OUTPUT.relative_to(ROOT)),
        'firstIrqBitmapLayer': str(FIRST_IRQ_BITMAP_OUTPUT.relative_to(ROOT)),
        'firstIrqSpriteLayer': str(FIRST_IRQ_SPRITE_OUTPUT.relative_to(ROOT)),
        'firstIrqComposite': str(FIRST_IRQ_COMPOSITE_OUTPUT.relative_to(ROOT)),
        'firstVisibleBitmapLayer': str(FIRST_VISIBLE_BITMAP_OUTPUT.relative_to(ROOT)),
        'firstVisibleSpriteLayer': str(FIRST_VISIBLE_SPRITE_OUTPUT.relative_to(ROOT)),
        'firstVisibleComposite': str(FIRST_VISIBLE_COMPOSITE_OUTPUT.relative_to(ROOT)),
        'firstMoveBitmapLayer': str(FIRST_MOVE_BITMAP_OUTPUT.relative_to(ROOT)),
        'firstMoveSpriteLayer': str(FIRST_MOVE_SPRITE_OUTPUT.relative_to(ROOT)),
        'firstMoveComposite': str(FIRST_MOVE_COMPOSITE_OUTPUT.relative_to(ROOT)),
        'firstTurnBitmapLayer': str(FIRST_TURN_BITMAP_OUTPUT.relative_to(ROOT)),
        'firstTurnSpriteLayer': str(FIRST_TURN_SPRITE_OUTPUT.relative_to(ROOT)),
        'firstTurnComposite': str(FIRST_TURN_COMPOSITE_OUTPUT.relative_to(ROOT)),
        'secondTurnBitmapLayer': str(SECOND_TURN_BITMAP_OUTPUT.relative_to(ROOT)),
        'secondTurnSpriteLayer': str(SECOND_TURN_SPRITE_OUTPUT.relative_to(ROOT)),
        'secondTurnComposite': str(SECOND_TURN_COMPOSITE_OUTPUT.relative_to(ROOT)),
        'note': 'The original source $6AE5 birth path ran naturally; renderer samples the current VIC bitmap and sprite RAM. No train, slot, destination, or sprite data were seeded by this probe.',
    }


def main() -> int:
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='compare all three PNGs byte-for-byte')
    args = parser.parse_args()
    print(json.dumps(run_capture(args.check), indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
