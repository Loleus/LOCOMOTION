#!/usr/bin/env python3
"""Build the immutable entropy snapshot used by the HD $71F1 rule model.
This is not live C64 RAM and does not execute or emulate processor instructions.
"""
import base64
from pathlib import Path
root=Path(__file__).resolve().parent.parent
memory=(root/'tools/unpacked_game.bin').read_bytes()[0x6800:0x7200]
assert len(memory)==0xa00
encoded=base64.b64encode(memory).decode()
text='''/** Original executable snapshot used as a bounded entropy source for $71F1.
 * Not live C64 RAM: mutable bytes and reads outside this range are approximate. */
const encoded =\n'''
text+=''.join("  '"+encoded[i:i+100]+"'"+(" +" if i+100<len(encoded) else "")+"\n" for i in range(0,len(encoded),100))
text+='''const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
export function sourceRandomSnapshotByte(address: number, fallback: () => number): number {
  return address >= 0x6800 && address < 0x7200 ? bytes[address - 0x6800] : fallback()
}
'''
(root/'game/src/game/engine/c64RandomSnapshot.ts').write_text(text)
print(f'Wrote {len(memory)} source snapshot bytes')
