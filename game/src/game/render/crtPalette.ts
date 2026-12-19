export const CURRENT_C64_PALETTE = [
  0x000000, 0xffffff, 0x883932, 0x73e4ee, 0xbf57bf, 0x65cd65, 0x5759e4, 0xe2e256,
  0xdd8831, 0x8e592e, 0xed7b62, 0x5b5b5b, 0xaaaaaa, 0xadffad, 0x75ddff, 0xe2e2e2,
] as const

/** The original in-game palette above is distinct from each named alternative. */
export const C64_CRT_PALETTES = {
  current: CURRENT_C64_PALETTE,
  pepto: [
    0x000000, 0xffffff, 0x68372b, 0x70a4b2, 0x6f3d86, 0x588d43, 0x352879, 0xb8c76f,
    0x6f4f25, 0x433900, 0x9a6759, 0x444444, 0x6c6c6c, 0x9ad284, 0x6c5eb5, 0x959595,
  ],
  colodore: [
    0x000000, 0xffffff, 0x813338, 0x75cec8, 0x8e3c97, 0x56ac4d, 0x2e2c9b, 0xedf171,
    0x8e5029, 0x553800, 0xc46c71, 0x4a4a4a, 0x7b7b7b, 0xa9ff9f, 0x706deb, 0xb2b2b2,
  ],
  vice: [
    0x000000, 0xffffff, 0x880000, 0xaaffee, 0xcc44cc, 0x00cc55, 0x0000aa, 0xeeee77,
    0xdd8855, 0x664400, 0xff7777, 0x333333, 0x777777, 0xaaff66, 0x0088ff, 0xbbbbbb,
  ],
} as const satisfies Record<string, readonly number[]>

export type C64CrtPalette = keyof typeof C64_CRT_PALETTES

export function isC64PaletteModeActive(graphicsMode: 'hd' | 'c64'): boolean {
  return graphicsMode === 'c64'
}

export const C64_CRT_PALETTE_LABELS: Record<C64CrtPalette, string> = {
  current: 'BROWSER',
  pepto: 'PEPTO',
  colodore: 'COLODORE',
  vice: 'ORG C64',
}

export function paletteUniformData(palette: readonly number[]): Float32Array {
  return new Float32Array(palette.flatMap((color) => [
    ((color >>> 16) & 0xff) / 255,
    ((color >>> 8) & 0xff) / 255,
    (color & 0xff) / 255,
  ]))
}
