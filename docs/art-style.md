# Art style: flat vector, cozy pastel

Warm, soft and slightly chunky: rounded shapes, pastel colors, cozy lighting. A tidy workbench on a rainy afternoon.

## Rules

- Flat fills only: no gradients, no outlines, no hard drop shadows. A soft darker shape under objects is fine for grounding.
- Rounded corners everywhere (radius 6 to 16 px at 1x).
- Chunky proportions: devices slightly oversized and friendly.
- One bright accent: golden coin yellow. Everything else stays soft.
- Text: a rounded sans-serif (e.g. Nunito or Quicksand via a self-hosted font file).
- Motion: gentle easing (ease-out-back for pops), small squash and stretch on taps, coins arc out and float to the counter.

## Palette (starting point)

| Role | Hex |
| --- | --- |
| Wall / background | #F6E9DC |
| Floor | #E8CDB5 |
| Wood (bench, shelves) | #B98F6E |
| Wood dark (legs, frames) | #9A7B63 |
| Window / sky | #BFD7EA |
| Device blue-gray | #7C8FB0 |
| Device dark (phone body) | #4F5B73 |
| Screen glow mint | #A7E0D0 |
| Lilac | #C8A2C8 |
| Mint green | #9BBF9B |
| Plant green | #7FB38A |
| Terracotta | #E59A7A |
| Lamp warm | #F2B880 |
| Coin yellow (accent) | #F2C14E |
| Coin text | #8A6414 |
| UI text dark | #4A3B30 |
| UI panel | #FFF8F0 |

## Placeholder art

Early milestones use simple shapes in this palette drawn with PixiJS `Graphics`. Real art can be swapped in later without changing logic. Keep every sprite in `src/render/` behind a small factory so swapping is one place.
