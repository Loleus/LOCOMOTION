# C64 graphics gallery and asset map

This document indexes **every exported PNG currently present** in the two C64 artwork collections: source/reference exports in `tools/visuals/` and runtime-ready graphics in `game/public/gfx/c64/`. The gallery links each preview to its original file; it does not copy or re-encode assets.

The runtime `game/public/gfx/c64/menu-original-screen.png` is a 320×200 German Fairlight main-menu screen captured from a natural post-depack FLT execution: the source draws the wallpaper, title panel, LOCOMOTION wordmark, green buttons, `SPIEL`, and `EDITOR` through its own bitmap renderer and IRQ path. `tools/export_c64_german_menu_base.py --check` reruns that trace and compares the PNG byte-for-byte. The follow-up source captures [`c64-game-selection-source.png`](../tools/visuals/c64-game-selection-source.png) and [`c64-editor-menu-source.png`](../tools/visuals/c64-editor-menu-source.png) continue from that menu with original active-low joystick input; `tools/export_c64_followup_menu_screens.py --check` reproduces them. A further natural `SPIEL` → `START` trace recovers the 320×200 multicolor bitmap/screen/Color-RAM layer at `tools/visuals/c64-game-start-bitmap-layer.png`, reproduced by `tools/export_c64_game_start_bitmap.py --check`. The same exporter also rasterizes live VIC sprite pointers/registers into the transparent `c64-game-start-sprite-layer.png` and composites them into `c64-game-start-source.png`. Its `--cell 1,0` and `--cell 3,5` paths naturally move the in-game cursor and press FIRE, reproducing distinct source bitmap/sprite/composite sets. For example, `c64-game-start-bitmap-layer-cell-1-0.png`, `c64-game-start-sprite-layer-cell-1-0.png`, and `c64-game-start-source-cell-1-0.png` preserve the 1,0 action; the 3,5 variants use the same suffix. Each action changes 106 bitmap pixels within its selected 24×24 cell. This validates interactive tile-level image updates, but the clicked cells' game meaning is not yet assigned. These are source-faithful snapshots from state 6, not evidence of the subsequent gameplay animation. The empty board-editor and parameter screens have been reached naturally; the parameter values use the test-payload limitation noted in the editor audit. A separate natural SPIEL → START trace now reaches the game's first original `$6AE5` train birth and first `$750E` movement; it captures the first train, the next live step with two trains active, and their bitmap/sprite/composite layers below. The hiscore and later gameplay states remain pending. The English `tools/visuals/c64-menu-title-source.png` is not an input to any natural FLT export. The 245×45 `menu-title-logo.png` is a separate crop from the original menu raster using the full logo bounds (including the bottom of every wheel, through source row 58); it excludes the copyright below the mark and keys only the gray panel to transparency. No logo pixels are synthesized. Intro images remain their own assets; the recovered `PRESTIGE` card is never used as the LOCOMOTION menu logo.

The two text masks and their transparent ink layers come from the executed source glyph blitter. Bitmap title cards remain clearly identified as candidates where the natural boot path is not established. See [`C64_MENU_TRANSITION_AUDIT.md`](C64_MENU_TRANSITION_AUDIT.md), [`C64_TITLE_CARD_SOURCE_AUDIT.md`](C64_TITLE_CARD_SOURCE_AUDIT.md), and [`C64_INTRO_PLAYBACK_AUDIT.md`](C64_INTRO_PLAYBACK_AUDIT.md) for evidence and limitations.

There are 115 reference PNGs and 97 runtime C64 PNGs in this gallery (212 total, including retained candidates and partial masks). Dimensions are shown under each thumbnail.

## Reference / extracted source images

### `tools/visuals/` (103 files)

<table><tbody>

<tr>

<td align="center"><a href="../tools/visuals/board_A1.png"><img src="../tools/visuals/board_A1.png" alt="board_A1.png" width="150"></a><br><code>board_A1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_A2.png"><img src="../tools/visuals/board_A2.png" alt="board_A2.png" width="150"></a><br><code>board_A2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_A3.png"><img src="../tools/visuals/board_A3.png" alt="board_A3.png" width="150"></a><br><code>board_A3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_B1.png"><img src="../tools/visuals/board_B1.png" alt="board_B1.png" width="150"></a><br><code>board_B1.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/board_B2.png"><img src="../tools/visuals/board_B2.png" alt="board_B2.png" width="150"></a><br><code>board_B2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_B3.png"><img src="../tools/visuals/board_B3.png" alt="board_B3.png" width="150"></a><br><code>board_B3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_C1.png"><img src="../tools/visuals/board_C1.png" alt="board_C1.png" width="150"></a><br><code>board_C1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_C2.png"><img src="../tools/visuals/board_C2.png" alt="board_C2.png" width="150"></a><br><code>board_C2.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/board_C3.png"><img src="../tools/visuals/board_C3.png" alt="board_C3.png" width="150"></a><br><code>board_C3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_D1.png"><img src="../tools/visuals/board_D1.png" alt="board_D1.png" width="150"></a><br><code>board_D1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_D2.png"><img src="../tools/visuals/board_D2.png" alt="board_D2.png" width="150"></a><br><code>board_D2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_D3.png"><img src="../tools/visuals/board_D3.png" alt="board_D3.png" width="150"></a><br><code>board_D3.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/board_E1.png"><img src="../tools/visuals/board_E1.png" alt="board_E1.png" width="150"></a><br><code>board_E1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_E2.png"><img src="../tools/visuals/board_E2.png" alt="board_E2.png" width="150"></a><br><code>board_E2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_E3.png"><img src="../tools/visuals/board_E3.png" alt="board_E3.png" width="150"></a><br><code>board_E3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_F1.png"><img src="../tools/visuals/board_F1.png" alt="board_F1.png" width="150"></a><br><code>board_F1.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/board_F2.png"><img src="../tools/visuals/board_F2.png" alt="board_F2.png" width="150"></a><br><code>board_F2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_F3.png"><img src="../tools/visuals/board_F3.png" alt="board_F3.png" width="150"></a><br><code>board_F3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_G1.png"><img src="../tools/visuals/board_G1.png" alt="board_G1.png" width="150"></a><br><code>board_G1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_G2.png"><img src="../tools/visuals/board_G2.png" alt="board_G2.png" width="150"></a><br><code>board_G2.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/board_G3.png"><img src="../tools/visuals/board_G3.png" alt="board_G3.png" width="150"></a><br><code>board_G3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_H1.png"><img src="../tools/visuals/board_H1.png" alt="board_H1.png" width="150"></a><br><code>board_H1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_H2.png"><img src="../tools/visuals/board_H2.png" alt="board_H2.png" width="150"></a><br><code>board_H2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_H3.png"><img src="../tools/visuals/board_H3.png" alt="board_H3.png" width="150"></a><br><code>board_H3.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/board_I1.png"><img src="../tools/visuals/board_I1.png" alt="board_I1.png" width="150"></a><br><code>board_I1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_I2.png"><img src="../tools/visuals/board_I2.png" alt="board_I2.png" width="150"></a><br><code>board_I2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_I3.png"><img src="../tools/visuals/board_I3.png" alt="board_I3.png" width="150"></a><br><code>board_I3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_J1.png"><img src="../tools/visuals/board_J1.png" alt="board_J1.png" width="150"></a><br><code>board_J1.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/board_J2.png"><img src="../tools/visuals/board_J2.png" alt="board_J2.png" width="150"></a><br><code>board_J2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_J3.png"><img src="../tools/visuals/board_J3.png" alt="board_J3.png" width="150"></a><br><code>board_J3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_K1.png"><img src="../tools/visuals/board_K1.png" alt="board_K1.png" width="150"></a><br><code>board_K1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_K2.png"><img src="../tools/visuals/board_K2.png" alt="board_K2.png" width="150"></a><br><code>board_K2.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/board_K3.png"><img src="../tools/visuals/board_K3.png" alt="board_K3.png" width="150"></a><br><code>board_K3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_L1.png"><img src="../tools/visuals/board_L1.png" alt="board_L1.png" width="150"></a><br><code>board_L1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_L2.png"><img src="../tools/visuals/board_L2.png" alt="board_L2.png" width="150"></a><br><code>board_L2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/board_L3.png"><img src="../tools/visuals/board_L3.png" alt="board_L3.png" width="150"></a><br><code>board_L3.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-menu-title-source.png"><img src="../tools/visuals/c64-menu-title-source.png" alt="c64-menu-title-source.png" width="150"></a><br><code>c64-menu-title-source.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/logo-brand.png"><img src="../tools/visuals/logo-brand.png" alt="logo-brand.png" width="150"></a><br><code>logo-brand.png</code><br><small>70x193</small></td>

<td align="center"><a href="../tools/visuals/logo.png"><img src="../tools/visuals/logo.png" alt="logo.png" width="150"></a><br><code>logo.png</code><br><small>80x200</small></td>

<td align="center"><a href="../tools/visuals/switch_A1.png"><img src="../tools/visuals/switch_A1.png" alt="switch_A1.png" width="150"></a><br><code>switch_A1.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-selection-source.png"><img src="../tools/visuals/c64-game-selection-source.png" alt="c64-game-selection-source.png" width="150"></a><br><code>c64-game-selection-source.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-editor-menu-source.png"><img src="../tools/visuals/c64-editor-menu-source.png" alt="c64-editor-menu-source.png" width="150"></a><br><code>c64-editor-menu-source.png</code><br><small>320x200</small></td>

<td></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/switch_A2.png"><img src="../tools/visuals/switch_A2.png" alt="switch_A2.png" width="150"></a><br><code>switch_A2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_A3.png"><img src="../tools/visuals/switch_A3.png" alt="switch_A3.png" width="150"></a><br><code>switch_A3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_B1.png"><img src="../tools/visuals/switch_B1.png" alt="switch_B1.png" width="150"></a><br><code>switch_B1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_B2.png"><img src="../tools/visuals/switch_B2.png" alt="switch_B2.png" width="150"></a><br><code>switch_B2.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/switch_B3.png"><img src="../tools/visuals/switch_B3.png" alt="switch_B3.png" width="150"></a><br><code>switch_B3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_C1.png"><img src="../tools/visuals/switch_C1.png" alt="switch_C1.png" width="150"></a><br><code>switch_C1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_C2.png"><img src="../tools/visuals/switch_C2.png" alt="switch_C2.png" width="150"></a><br><code>switch_C2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_C3.png"><img src="../tools/visuals/switch_C3.png" alt="switch_C3.png" width="150"></a><br><code>switch_C3.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/switch_D1.png"><img src="../tools/visuals/switch_D1.png" alt="switch_D1.png" width="150"></a><br><code>switch_D1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_D2.png"><img src="../tools/visuals/switch_D2.png" alt="switch_D2.png" width="150"></a><br><code>switch_D2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_D3.png"><img src="../tools/visuals/switch_D3.png" alt="switch_D3.png" width="150"></a><br><code>switch_D3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_E1.png"><img src="../tools/visuals/switch_E1.png" alt="switch_E1.png" width="150"></a><br><code>switch_E1.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/switch_E2.png"><img src="../tools/visuals/switch_E2.png" alt="switch_E2.png" width="150"></a><br><code>switch_E2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_E3.png"><img src="../tools/visuals/switch_E3.png" alt="switch_E3.png" width="150"></a><br><code>switch_E3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_F1.png"><img src="../tools/visuals/switch_F1.png" alt="switch_F1.png" width="150"></a><br><code>switch_F1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_F2.png"><img src="../tools/visuals/switch_F2.png" alt="switch_F2.png" width="150"></a><br><code>switch_F2.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/switch_F3.png"><img src="../tools/visuals/switch_F3.png" alt="switch_F3.png" width="150"></a><br><code>switch_F3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_G1.png"><img src="../tools/visuals/switch_G1.png" alt="switch_G1.png" width="150"></a><br><code>switch_G1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_G2.png"><img src="../tools/visuals/switch_G2.png" alt="switch_G2.png" width="150"></a><br><code>switch_G2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_G3.png"><img src="../tools/visuals/switch_G3.png" alt="switch_G3.png" width="150"></a><br><code>switch_G3.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/switch_H1.png"><img src="../tools/visuals/switch_H1.png" alt="switch_H1.png" width="150"></a><br><code>switch_H1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_H2.png"><img src="../tools/visuals/switch_H2.png" alt="switch_H2.png" width="150"></a><br><code>switch_H2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_H3.png"><img src="../tools/visuals/switch_H3.png" alt="switch_H3.png" width="150"></a><br><code>switch_H3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_I1.png"><img src="../tools/visuals/switch_I1.png" alt="switch_I1.png" width="150"></a><br><code>switch_I1.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/switch_I2.png"><img src="../tools/visuals/switch_I2.png" alt="switch_I2.png" width="150"></a><br><code>switch_I2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_I3.png"><img src="../tools/visuals/switch_I3.png" alt="switch_I3.png" width="150"></a><br><code>switch_I3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_J1.png"><img src="../tools/visuals/switch_J1.png" alt="switch_J1.png" width="150"></a><br><code>switch_J1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_J2.png"><img src="../tools/visuals/switch_J2.png" alt="switch_J2.png" width="150"></a><br><code>switch_J2.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/switch_J3.png"><img src="../tools/visuals/switch_J3.png" alt="switch_J3.png" width="150"></a><br><code>switch_J3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_K1.png"><img src="../tools/visuals/switch_K1.png" alt="switch_K1.png" width="150"></a><br><code>switch_K1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_K2.png"><img src="../tools/visuals/switch_K2.png" alt="switch_K2.png" width="150"></a><br><code>switch_K2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_K3.png"><img src="../tools/visuals/switch_K3.png" alt="switch_K3.png" width="150"></a><br><code>switch_K3.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/switch_L1.png"><img src="../tools/visuals/switch_L1.png" alt="switch_L1.png" width="150"></a><br><code>switch_L1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_L2.png"><img src="../tools/visuals/switch_L2.png" alt="switch_L2.png" width="150"></a><br><code>switch_L2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/switch_L3.png"><img src="../tools/visuals/switch_L3.png" alt="switch_L3.png" width="150"></a><br><code>switch_L3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/tiles_1.png"><img src="../tools/visuals/tiles_1.png" alt="tiles_1.png" width="150"></a><br><code>tiles_1.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/tiles_2.png"><img src="../tools/visuals/tiles_2.png" alt="tiles_2.png" width="150"></a><br><code>tiles_2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/tiles_3.png"><img src="../tools/visuals/tiles_3.png" alt="tiles_3.png" width="150"></a><br><code>tiles_3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/tiles_4.png"><img src="../tools/visuals/tiles_4.png" alt="tiles_4.png" width="150"></a><br><code>tiles_4.png</code><br><small>240x192</small></td>

<td align="center"><a href="../tools/visuals/tiles_5.png"><img src="../tools/visuals/tiles_5.png" alt="tiles_5.png" width="150"></a><br><code>tiles_5.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/tiles_6.png"><img src="../tools/visuals/tiles_6.png" alt="tiles_6.png" width="150"></a><br><code>tiles_6.png</code><br><small>240x192</small></td>

<td></td>

<td></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-editor-empty-board-bitmap.png"><img src="../tools/visuals/c64-editor-empty-board-bitmap.png" alt="c64-editor-empty-board-bitmap.png" width="150"></a><br><code>c64-editor-empty-board-bitmap.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-editor-empty-board-sprites.png"><img src="../tools/visuals/c64-editor-empty-board-sprites.png" alt="c64-editor-empty-board-sprites.png" width="150"></a><br><code>c64-editor-empty-board-sprites.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-editor-parameter-bitmap.png"><img src="../tools/visuals/c64-editor-parameter-bitmap.png" alt="c64-editor-parameter-bitmap.png" width="150"></a><br><code>c64-editor-parameter-bitmap.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-editor-parameter-screen.png"><img src="../tools/visuals/c64-editor-parameter-screen.png" alt="c64-editor-parameter-screen.png" width="150"></a><br><code>c64-editor-parameter-screen.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-editor-parameter-sprites.png"><img src="../tools/visuals/c64-editor-parameter-sprites.png" alt="c64-editor-parameter-sprites.png" width="150"></a><br><code>c64-editor-parameter-sprites.png</code><br><small>320x200</small></td>

<td></td>

<td></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-first-natural-train-bitmap.png"><img src="../tools/visuals/c64-game-first-natural-train-bitmap.png" alt="c64-game-first-natural-train-bitmap.png" width="150"></a><br><code>c64-game-first-natural-train-bitmap.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-natural-train-sprites.png"><img src="../tools/visuals/c64-game-first-natural-train-sprites.png" alt="c64-game-first-natural-train-sprites.png" width="150"></a><br><code>c64-game-first-natural-train-sprites.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-natural-train.png"><img src="../tools/visuals/c64-game-first-natural-train.png" alt="c64-game-first-natural-train.png" width="150"></a><br><code>c64-game-first-natural-train.png</code><br><small>320x200</small></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-first-natural-train-first-irq-bitmap.png"><img src="../tools/visuals/c64-game-first-natural-train-first-irq-bitmap.png" alt="c64-game-first-natural-train-first-irq-bitmap.png" width="150"></a><br><code>c64-game-first-natural-train-first-irq-bitmap.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-natural-train-first-irq-sprites.png"><img src="../tools/visuals/c64-game-first-natural-train-first-irq-sprites.png" alt="c64-game-first-natural-train-first-irq-sprites.png" width="150"></a><br><code>c64-game-first-natural-train-first-irq-sprites.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-natural-train-first-irq.png"><img src="../tools/visuals/c64-game-first-natural-train-first-irq.png" alt="c64-game-first-natural-train-first-irq.png" width="150"></a><br><code>c64-game-first-natural-train-first-irq.png</code><br><small>320x200</small></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-first-natural-train-first-visible-bitmap.png"><img src="../tools/visuals/c64-game-first-natural-train-first-visible-bitmap.png" alt="c64-game-first-natural-train-first-visible-bitmap.png" width="150"></a><br><code>c64-game-first-natural-train-first-visible-bitmap.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-natural-train-first-visible-sprites.png"><img src="../tools/visuals/c64-game-first-natural-train-first-visible-sprites.png" alt="c64-game-first-natural-train-first-visible-sprites.png" width="150"></a><br><code>c64-game-first-natural-train-first-visible-sprites.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-natural-train-first-visible.png"><img src="../tools/visuals/c64-game-first-natural-train-first-visible.png" alt="c64-game-first-natural-train-first-visible.png" width="150"></a><br><code>c64-game-first-natural-train-first-visible.png</code><br><small>320x200</small></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-first-train-first-move-bitmap.png"><img src="../tools/visuals/c64-game-first-train-first-move-bitmap.png" alt="c64-game-first-train-first-move-bitmap.png" width="150"></a><br><code>c64-game-first-train-first-move-bitmap.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-train-first-move-sprites.png"><img src="../tools/visuals/c64-game-first-train-first-move-sprites.png" alt="c64-game-first-train-first-move-sprites.png" width="150"></a><br><code>c64-game-first-train-first-move-sprites.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-train-first-move.png"><img src="../tools/visuals/c64-game-first-train-first-move.png" alt="c64-game-first-train-first-move.png" width="150"></a><br><code>c64-game-first-train-first-move.png</code><br><small>320x200</small></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-first-train-first-turn-bitmap.png"><img src="../tools/visuals/c64-game-first-train-first-turn-bitmap.png" alt="c64-game-first-train-first-turn-bitmap.png" width="150"></a><br><code>c64-game-first-train-first-turn-bitmap.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-train-first-turn-sprites.png"><img src="../tools/visuals/c64-game-first-train-first-turn-sprites.png" alt="c64-game-first-train-first-turn-sprites.png" width="150"></a><br><code>c64-game-first-train-first-turn-sprites.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-train-first-turn.png"><img src="../tools/visuals/c64-game-first-train-first-turn.png" alt="c64-game-first-train-first-turn.png" width="150"></a><br><code>c64-game-first-train-first-turn.png</code><br><small>320x200</small></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-first-train-second-turn-bitmap.png"><img src="../tools/visuals/c64-game-first-train-second-turn-bitmap.png" alt="c64-game-first-train-second-turn-bitmap.png" width="150"></a><br><code>c64-game-first-train-second-turn-bitmap.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-train-second-turn-sprites.png"><img src="../tools/visuals/c64-game-first-train-second-turn-sprites.png" alt="c64-game-first-train-second-turn-sprites.png" width="150"></a><br><code>c64-game-first-train-second-turn-sprites.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-first-train-second-turn.png"><img src="../tools/visuals/c64-game-first-train-second-turn.png" alt="c64-game-first-train-second-turn.png" width="150"></a><br><code>c64-game-first-train-second-turn.png</code><br><small>320x200</small></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-start-bitmap-layer-cell-1-0.png"><img src="../tools/visuals/c64-game-start-bitmap-layer-cell-1-0.png" alt="c64-game-start-bitmap-layer-cell-1-0.png" width="150"></a><br><code>c64-game-start-bitmap-layer-cell-1-0.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-start-bitmap-layer-cell-3-5.png"><img src="../tools/visuals/c64-game-start-bitmap-layer-cell-3-5.png" alt="c64-game-start-bitmap-layer-cell-3-5.png" width="150"></a><br><code>c64-game-start-bitmap-layer-cell-3-5.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-start-bitmap-layer.png"><img src="../tools/visuals/c64-game-start-bitmap-layer.png" alt="c64-game-start-bitmap-layer.png" width="150"></a><br><code>c64-game-start-bitmap-layer.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-start-source-cell-1-0.png"><img src="../tools/visuals/c64-game-start-source-cell-1-0.png" alt="c64-game-start-source-cell-1-0.png" width="150"></a><br><code>c64-game-start-source-cell-1-0.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-start-source-cell-3-5.png"><img src="../tools/visuals/c64-game-start-source-cell-3-5.png" alt="c64-game-start-source-cell-3-5.png" width="150"></a><br><code>c64-game-start-source-cell-3-5.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-start-source.png"><img src="../tools/visuals/c64-game-start-source.png" alt="c64-game-start-source.png" width="150"></a><br><code>c64-game-start-source.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-start-sprite-layer-cell-1-0.png"><img src="../tools/visuals/c64-game-start-sprite-layer-cell-1-0.png" alt="c64-game-start-sprite-layer-cell-1-0.png" width="150"></a><br><code>c64-game-start-sprite-layer-cell-1-0.png</code><br><small>320x200</small></td>

<td align="center"><a href="../tools/visuals/c64-game-start-sprite-layer-cell-3-5.png"><img src="../tools/visuals/c64-game-start-sprite-layer-cell-3-5.png" alt="c64-game-start-sprite-layer-cell-3-5.png" width="150"></a><br><code>c64-game-start-sprite-layer-cell-3-5.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../tools/visuals/c64-game-start-sprite-layer.png"><img src="../tools/visuals/c64-game-start-sprite-layer.png" alt="c64-game-start-sprite-layer.png" width="150"></a><br><code>c64-game-start-sprite-layer.png</code><br><small>320x200</small></td>

<td></td>

<td></td>

<td></td>

</tr>

</tbody></table>

## Runtime C64 graphics

### `game/public/gfx/c64/` (6 files)

<table><tbody>

<tr>

<td align="center"><a href="../game/public/gfx/c64/logo-brand.png"><img src="../game/public/gfx/c64/logo-brand.png" alt="logo-brand.png" width="150"></a><br><code>logo-brand.png</code><br><small>70x193</small></td>

<td align="center"><a href="../game/public/gfx/c64/logo.png"><img src="../game/public/gfx/c64/logo.png" alt="logo.png" width="150"></a><br><code>logo.png</code><br><small>80x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/menu-original-screen.png"><img src="../game/public/gfx/c64/menu-original-screen.png" alt="menu-original-screen.png" width="150"></a><br><code>menu-original-screen.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/menu-title-logo.png"><img src="../game/public/gfx/c64/menu-title-logo.png" alt="menu-title-logo.png" width="150"></a><br><code>menu-title-logo.png</code><br><small>245x45</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/title-card-wordmark-source.png"><img src="../game/public/gfx/c64/title-card-wordmark-source.png" alt="title-card-wordmark-source.png" width="150"></a><br><code>title-card-wordmark-source.png</code><br><small>282x41</small></td>

<td></td>

<td></td>

<td></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/editor-empty-board.png"><img src="../game/public/gfx/c64/editor-empty-board.png" alt="editor-empty-board.png" width="150"></a><br><code>editor-empty-board.png</code><br><small>320x200</small></td>

<td></td>

<td></td>

<td></td>

</tr>

</tbody></table>

### `game/public/gfx/c64/boards/` (36 files)

<table><tbody>

<tr>

<td align="center"><a href="../game/public/gfx/c64/boards/board_A1.png"><img src="../game/public/gfx/c64/boards/board_A1.png" alt="board_A1.png" width="150"></a><br><code>board_A1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_A2.png"><img src="../game/public/gfx/c64/boards/board_A2.png" alt="board_A2.png" width="150"></a><br><code>board_A2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_A3.png"><img src="../game/public/gfx/c64/boards/board_A3.png" alt="board_A3.png" width="150"></a><br><code>board_A3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_B1.png"><img src="../game/public/gfx/c64/boards/board_B1.png" alt="board_B1.png" width="150"></a><br><code>board_B1.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/boards/board_B2.png"><img src="../game/public/gfx/c64/boards/board_B2.png" alt="board_B2.png" width="150"></a><br><code>board_B2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_B3.png"><img src="../game/public/gfx/c64/boards/board_B3.png" alt="board_B3.png" width="150"></a><br><code>board_B3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_C1.png"><img src="../game/public/gfx/c64/boards/board_C1.png" alt="board_C1.png" width="150"></a><br><code>board_C1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_C2.png"><img src="../game/public/gfx/c64/boards/board_C2.png" alt="board_C2.png" width="150"></a><br><code>board_C2.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/boards/board_C3.png"><img src="../game/public/gfx/c64/boards/board_C3.png" alt="board_C3.png" width="150"></a><br><code>board_C3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_D1.png"><img src="../game/public/gfx/c64/boards/board_D1.png" alt="board_D1.png" width="150"></a><br><code>board_D1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_D2.png"><img src="../game/public/gfx/c64/boards/board_D2.png" alt="board_D2.png" width="150"></a><br><code>board_D2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_D3.png"><img src="../game/public/gfx/c64/boards/board_D3.png" alt="board_D3.png" width="150"></a><br><code>board_D3.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/boards/board_E1.png"><img src="../game/public/gfx/c64/boards/board_E1.png" alt="board_E1.png" width="150"></a><br><code>board_E1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_E2.png"><img src="../game/public/gfx/c64/boards/board_E2.png" alt="board_E2.png" width="150"></a><br><code>board_E2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_E3.png"><img src="../game/public/gfx/c64/boards/board_E3.png" alt="board_E3.png" width="150"></a><br><code>board_E3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_F1.png"><img src="../game/public/gfx/c64/boards/board_F1.png" alt="board_F1.png" width="150"></a><br><code>board_F1.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/boards/board_F2.png"><img src="../game/public/gfx/c64/boards/board_F2.png" alt="board_F2.png" width="150"></a><br><code>board_F2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_F3.png"><img src="../game/public/gfx/c64/boards/board_F3.png" alt="board_F3.png" width="150"></a><br><code>board_F3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_G1.png"><img src="../game/public/gfx/c64/boards/board_G1.png" alt="board_G1.png" width="150"></a><br><code>board_G1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_G2.png"><img src="../game/public/gfx/c64/boards/board_G2.png" alt="board_G2.png" width="150"></a><br><code>board_G2.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/boards/board_G3.png"><img src="../game/public/gfx/c64/boards/board_G3.png" alt="board_G3.png" width="150"></a><br><code>board_G3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_H1.png"><img src="../game/public/gfx/c64/boards/board_H1.png" alt="board_H1.png" width="150"></a><br><code>board_H1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_H2.png"><img src="../game/public/gfx/c64/boards/board_H2.png" alt="board_H2.png" width="150"></a><br><code>board_H2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_H3.png"><img src="../game/public/gfx/c64/boards/board_H3.png" alt="board_H3.png" width="150"></a><br><code>board_H3.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/boards/board_I1.png"><img src="../game/public/gfx/c64/boards/board_I1.png" alt="board_I1.png" width="150"></a><br><code>board_I1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_I2.png"><img src="../game/public/gfx/c64/boards/board_I2.png" alt="board_I2.png" width="150"></a><br><code>board_I2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_I3.png"><img src="../game/public/gfx/c64/boards/board_I3.png" alt="board_I3.png" width="150"></a><br><code>board_I3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_J1.png"><img src="../game/public/gfx/c64/boards/board_J1.png" alt="board_J1.png" width="150"></a><br><code>board_J1.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/boards/board_J2.png"><img src="../game/public/gfx/c64/boards/board_J2.png" alt="board_J2.png" width="150"></a><br><code>board_J2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_J3.png"><img src="../game/public/gfx/c64/boards/board_J3.png" alt="board_J3.png" width="150"></a><br><code>board_J3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_K1.png"><img src="../game/public/gfx/c64/boards/board_K1.png" alt="board_K1.png" width="150"></a><br><code>board_K1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_K2.png"><img src="../game/public/gfx/c64/boards/board_K2.png" alt="board_K2.png" width="150"></a><br><code>board_K2.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/boards/board_K3.png"><img src="../game/public/gfx/c64/boards/board_K3.png" alt="board_K3.png" width="150"></a><br><code>board_K3.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_L1.png"><img src="../game/public/gfx/c64/boards/board_L1.png" alt="board_L1.png" width="150"></a><br><code>board_L1.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_L2.png"><img src="../game/public/gfx/c64/boards/board_L2.png" alt="board_L2.png" width="150"></a><br><code>board_L2.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/boards/board_L3.png"><img src="../game/public/gfx/c64/boards/board_L3.png" alt="board_L3.png" width="150"></a><br><code>board_L3.png</code><br><small>320x200</small></td>

</tr>

</tbody></table>

### `game/public/gfx/c64/fonts/` (7 files)

<table><tbody>

<tr>

<td align="center"><a href="../game/public/gfx/c64/fonts/charset-1.png"><img src="../game/public/gfx/c64/fonts/charset-1.png" alt="charset-1.png" width="150"></a><br><code>charset-1.png</code><br><small>128x128</small></td>

<td align="center"><a href="../game/public/gfx/c64/fonts/charset-2.png"><img src="../game/public/gfx/c64/fonts/charset-2.png" alt="charset-2.png" width="150"></a><br><code>charset-2.png</code><br><small>128x128</small></td>

<td align="center"><a href="../game/public/gfx/c64/fonts/charset-3.png"><img src="../game/public/gfx/c64/fonts/charset-3.png" alt="charset-3.png" width="150"></a><br><code>charset-3.png</code><br><small>128x128</small></td>

<td align="center"><a href="../game/public/gfx/c64/fonts/charset-4.png"><img src="../game/public/gfx/c64/fonts/charset-4.png" alt="charset-4.png" width="150"></a><br><code>charset-4.png</code><br><small>128x128</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/fonts/charset-5.png"><img src="../game/public/gfx/c64/fonts/charset-5.png" alt="charset-5.png" width="150"></a><br><code>charset-5.png</code><br><small>128x128</small></td>

<td align="center"><a href="../game/public/gfx/c64/fonts/charset-6.png"><img src="../game/public/gfx/c64/fonts/charset-6.png" alt="charset-6.png" width="150"></a><br><code>charset-6.png</code><br><small>128x128</small></td>

<td align="center"><a href="../game/public/gfx/c64/fonts/intro-title-24px.png"><img src="../game/public/gfx/c64/fonts/intro-title-24px.png" alt="intro-title-24px.png" width="150"></a><br><code>intro-title-24px.png</code><br><small>128x96</small></td>

<td></td>

</tr>

</tbody></table>

### `game/public/gfx/c64/intro/` (6 files)

<table><tbody>

<tr>

<td align="center"><a href="../game/public/gfx/c64/intro/intro-final-screen-source-candidate.png"><img src="../game/public/gfx/c64/intro/intro-final-screen-source-candidate.png" alt="intro-final-screen-source-candidate.png" width="150"></a><br><code>intro-final-screen-source-candidate.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/intro/intro-logo-source-candidate.png"><img src="../game/public/gfx/c64/intro/intro-logo-source-candidate.png" alt="intro-logo-source-candidate.png" width="150"></a><br><code>intro-logo-source-candidate.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/intro/intro-text-01-ink.png"><img src="../game/public/gfx/c64/intro/intro-text-01-ink.png" alt="intro-text-01-ink.png" width="150"></a><br><code>intro-text-01-ink.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/intro/intro-text-01-mask.png"><img src="../game/public/gfx/c64/intro/intro-text-01-mask.png" alt="intro-text-01-mask.png" width="150"></a><br><code>intro-text-01-mask.png</code><br><small>320x200</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/intro/intro-text-02-ink.png"><img src="../game/public/gfx/c64/intro/intro-text-02-ink.png" alt="intro-text-02-ink.png" width="150"></a><br><code>intro-text-02-ink.png</code><br><small>320x200</small></td>

<td align="center"><a href="../game/public/gfx/c64/intro/intro-text-02-mask.png"><img src="../game/public/gfx/c64/intro/intro-text-02-mask.png" alt="intro-text-02-mask.png" width="150"></a><br><code>intro-text-02-mask.png</code><br><small>320x200</small></td>

<td></td>

<td></td>

</tr>

</tbody></table>

### `game/public/gfx/c64/switches/` (36 files)

<table><tbody>

<tr>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_A1.png"><img src="../game/public/gfx/c64/switches/switch_A1.png" alt="switch_A1.png" width="150"></a><br><code>switch_A1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_A2.png"><img src="../game/public/gfx/c64/switches/switch_A2.png" alt="switch_A2.png" width="150"></a><br><code>switch_A2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_A3.png"><img src="../game/public/gfx/c64/switches/switch_A3.png" alt="switch_A3.png" width="150"></a><br><code>switch_A3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_B1.png"><img src="../game/public/gfx/c64/switches/switch_B1.png" alt="switch_B1.png" width="150"></a><br><code>switch_B1.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_B2.png"><img src="../game/public/gfx/c64/switches/switch_B2.png" alt="switch_B2.png" width="150"></a><br><code>switch_B2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_B3.png"><img src="../game/public/gfx/c64/switches/switch_B3.png" alt="switch_B3.png" width="150"></a><br><code>switch_B3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_C1.png"><img src="../game/public/gfx/c64/switches/switch_C1.png" alt="switch_C1.png" width="150"></a><br><code>switch_C1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_C2.png"><img src="../game/public/gfx/c64/switches/switch_C2.png" alt="switch_C2.png" width="150"></a><br><code>switch_C2.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_C3.png"><img src="../game/public/gfx/c64/switches/switch_C3.png" alt="switch_C3.png" width="150"></a><br><code>switch_C3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_D1.png"><img src="../game/public/gfx/c64/switches/switch_D1.png" alt="switch_D1.png" width="150"></a><br><code>switch_D1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_D2.png"><img src="../game/public/gfx/c64/switches/switch_D2.png" alt="switch_D2.png" width="150"></a><br><code>switch_D2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_D3.png"><img src="../game/public/gfx/c64/switches/switch_D3.png" alt="switch_D3.png" width="150"></a><br><code>switch_D3.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_E1.png"><img src="../game/public/gfx/c64/switches/switch_E1.png" alt="switch_E1.png" width="150"></a><br><code>switch_E1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_E2.png"><img src="../game/public/gfx/c64/switches/switch_E2.png" alt="switch_E2.png" width="150"></a><br><code>switch_E2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_E3.png"><img src="../game/public/gfx/c64/switches/switch_E3.png" alt="switch_E3.png" width="150"></a><br><code>switch_E3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_F1.png"><img src="../game/public/gfx/c64/switches/switch_F1.png" alt="switch_F1.png" width="150"></a><br><code>switch_F1.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_F2.png"><img src="../game/public/gfx/c64/switches/switch_F2.png" alt="switch_F2.png" width="150"></a><br><code>switch_F2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_F3.png"><img src="../game/public/gfx/c64/switches/switch_F3.png" alt="switch_F3.png" width="150"></a><br><code>switch_F3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_G1.png"><img src="../game/public/gfx/c64/switches/switch_G1.png" alt="switch_G1.png" width="150"></a><br><code>switch_G1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_G2.png"><img src="../game/public/gfx/c64/switches/switch_G2.png" alt="switch_G2.png" width="150"></a><br><code>switch_G2.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_G3.png"><img src="../game/public/gfx/c64/switches/switch_G3.png" alt="switch_G3.png" width="150"></a><br><code>switch_G3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_H1.png"><img src="../game/public/gfx/c64/switches/switch_H1.png" alt="switch_H1.png" width="150"></a><br><code>switch_H1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_H2.png"><img src="../game/public/gfx/c64/switches/switch_H2.png" alt="switch_H2.png" width="150"></a><br><code>switch_H2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_H3.png"><img src="../game/public/gfx/c64/switches/switch_H3.png" alt="switch_H3.png" width="150"></a><br><code>switch_H3.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_I1.png"><img src="../game/public/gfx/c64/switches/switch_I1.png" alt="switch_I1.png" width="150"></a><br><code>switch_I1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_I2.png"><img src="../game/public/gfx/c64/switches/switch_I2.png" alt="switch_I2.png" width="150"></a><br><code>switch_I2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_I3.png"><img src="../game/public/gfx/c64/switches/switch_I3.png" alt="switch_I3.png" width="150"></a><br><code>switch_I3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_J1.png"><img src="../game/public/gfx/c64/switches/switch_J1.png" alt="switch_J1.png" width="150"></a><br><code>switch_J1.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_J2.png"><img src="../game/public/gfx/c64/switches/switch_J2.png" alt="switch_J2.png" width="150"></a><br><code>switch_J2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_J3.png"><img src="../game/public/gfx/c64/switches/switch_J3.png" alt="switch_J3.png" width="150"></a><br><code>switch_J3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_K1.png"><img src="../game/public/gfx/c64/switches/switch_K1.png" alt="switch_K1.png" width="150"></a><br><code>switch_K1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_K2.png"><img src="../game/public/gfx/c64/switches/switch_K2.png" alt="switch_K2.png" width="150"></a><br><code>switch_K2.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_K3.png"><img src="../game/public/gfx/c64/switches/switch_K3.png" alt="switch_K3.png" width="150"></a><br><code>switch_K3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_L1.png"><img src="../game/public/gfx/c64/switches/switch_L1.png" alt="switch_L1.png" width="150"></a><br><code>switch_L1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_L2.png"><img src="../game/public/gfx/c64/switches/switch_L2.png" alt="switch_L2.png" width="150"></a><br><code>switch_L2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/switches/switch_L3.png"><img src="../game/public/gfx/c64/switches/switch_L3.png" alt="switch_L3.png" width="150"></a><br><code>switch_L3.png</code><br><small>240x192</small></td>

</tr>

</tbody></table>

### `game/public/gfx/c64/tiles/` (6 files)

<table><tbody>

<tr>

<td align="center"><a href="../game/public/gfx/c64/tiles/tiles_1.png"><img src="../game/public/gfx/c64/tiles/tiles_1.png" alt="tiles_1.png" width="150"></a><br><code>tiles_1.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/tiles/tiles_2.png"><img src="../game/public/gfx/c64/tiles/tiles_2.png" alt="tiles_2.png" width="150"></a><br><code>tiles_2.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/tiles/tiles_3.png"><img src="../game/public/gfx/c64/tiles/tiles_3.png" alt="tiles_3.png" width="150"></a><br><code>tiles_3.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/tiles/tiles_4.png"><img src="../game/public/gfx/c64/tiles/tiles_4.png" alt="tiles_4.png" width="150"></a><br><code>tiles_4.png</code><br><small>240x192</small></td>

</tr>

<tr>

<td align="center"><a href="../game/public/gfx/c64/tiles/tiles_5.png"><img src="../game/public/gfx/c64/tiles/tiles_5.png" alt="tiles_5.png" width="150"></a><br><code>tiles_5.png</code><br><small>240x192</small></td>

<td align="center"><a href="../game/public/gfx/c64/tiles/tiles_6.png"><img src="../game/public/gfx/c64/tiles/tiles_6.png" alt="tiles_6.png" width="150"></a><br><code>tiles_6.png</code><br><small>240x192</small></td>

<td></td>

<td></td>

</tr>

</tbody></table>
