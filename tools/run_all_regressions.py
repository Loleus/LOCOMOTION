#!/usr/bin/env python3
"""Run every Python regression that asserts something about the original.

`game/tools` has `npm run test:all` for the TypeScript side; this is the
counterpart for the 6502 oracles.  Only scripts that actually assert are
listed -- the rest are exploration tools that print findings.

Usage:
  python3 tools/run_all_regressions.py
"""
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent

# Scripts that raise SystemExit / assert when the original stops matching.
REGRESSIONS = [
    'c64_irq_frame.py',             # IRQ vectors, trap, turbo bypass, T key
    'c64_kernal_audit.py',          # $EA87 = SCNKEY; no plain TI reads or $D011
    'c64_tile_table.py',            # all 256 tile codes vs TILE_PAIRS
    'c64_route_buffer_audit.py',    # 575 routes, route buffer never read
    'c64_raster_memory_audit.py',   # RNG dump covers the campaign read path
    'c64_vic_train_raster_audit.py', # A1 sprite RAM/VIC/body and glyph-only birth frame
    'c64_spawn_visibility_oracle.py', # real IRQ: blank $34 birth until divider-gated $750E
    'c64_turbo_gate_oracle.py',     # $6DF5 gate: 24 (divider, button, gate)
    'c64_tile_duration_oracle.py',  # 24 straight / 15 curve ticks, 48 entries
    'c64_clock_rate_oracle.py',     # logic clock vs the divider

    'c64_turbo_dependencies.py',    # what the turbo path touches
    'c64_turbo_input_oracle.py',    # $53/$37 are the only turbo inputs
    'c64_active_rng_collision_oracle.py',
    'c64_bootstrap_control_oracle.py',
    'c64_clock_lifecycle_oracle.py',
    'c64_collision_count_oracle.py',
    'c64_control_byte_oracle.py',
    'c64_pipeline_oracle.py',
    'c64_same_station_oracle.py',
    'c64_stop_signal_oracle.py',
    'c64_menu_transition_sprite_audit.py', # source-driven 23-frame menu screen wipe
    'c64_menu_circle_background_audit.py', # exact $9573 wallpaper vs menu reference
    'c64_intro_timing_audit.py',       # source PAL waits and text-card timing table
    'c64_intro_rle_bounds_audit.py',   # execute $9F88; pin PRESTIGE overrun vs clean final-card return
    'c64_flt_prestige_source_compare.py', # distinguish pre-input PRG memory from later snapshot
    ('export_c64_title_card_wordmark.py', '--check'), # recovered PRESTIGE/final-card PNGs and metadata
    ('export_c64_german_menu_base.py', '--check'), # German FLT source wallpaper/title base; no English raster input
    ('export_c64_followup_menu_screens.py', '--check'), # natural joystick paths to game/editor choice screens
    ('export_c64_game_start_bitmap.py', '--check'), # natural START path and source VIC layers
    ('export_c64_game_start_bitmap.py', '--cell', '1,0', '--check'), # source cursor movement + FIRE on grid cell
    ('export_c64_game_start_bitmap.py', '--cell', '3,5', '--check'), # second independently sourced track-cell action
    'export_c64_menu_wipe.py',         # exported 23-frame source sprite masks
]


def main():
    failures = []
    for regression in REGRESSIONS:
        name, *args = regression if isinstance(regression, tuple) else (regression,)
        path = HERE / name
        if not path.exists():
            failures.append((name, 'missing'))
            print(f'{name:36s} MISSING')
            continue
        proc = subprocess.run([sys.executable, str(path), *args], cwd=HERE,
                              capture_output=True, text=True, timeout=1800)
        if proc.returncode == 0:
            print(f'{name:36s} ok')
        else:
            detail = (proc.stderr or proc.stdout).strip().splitlines()
            reason = detail[-1] if detail else f'exit {proc.returncode}'
            failures.append((name, reason))
            print(f'{name:36s} FAIL  {reason}')

    total = len(REGRESSIONS)
    print(f'\nok: {total - len(failures)}, failed: {len(failures)} (of {total})')
    if failures:
        print('FAILED: ' + ', '.join(n for n, _ in failures))
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
