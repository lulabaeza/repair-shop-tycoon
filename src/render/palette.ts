/** Palette from docs/art-style.md. Change colours here, nowhere else. */
export const palette = {
  wall: 0xf6e9dc,
  floor: 0xe8cdb5,
  wood: 0xb98f6e,
  woodDark: 0x9a7b63,
  sky: 0xbfd7ea,
  deviceBlueGray: 0x7c8fb0,
  deviceDark: 0x4f5b73,
  screenMint: 0xa7e0d0,
  lilac: 0xc8a2c8,
  mint: 0x9bbf9b,
  plant: 0x7fb38a,
  terracotta: 0xe59a7a,
  lampWarm: 0xf2b880,
  coin: 0xf2c14e,
  coinText: 0x8a6414,
  uiText: 0x4a3b30,
  uiPanel: 0xfff8f0,
} as const;

/** Soft grounding shadow colour (darker floor tone) and its alpha. */
export const shadow = { color: 0x4a3b30, alpha: 0.12 } as const;
