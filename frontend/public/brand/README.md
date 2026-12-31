# SalesNest brand assets

Canonical identity: nest mark in brand blue `#4F8CFF`, wordmark **SalesNest** in Inter SemiBold. `Sales` is ink (`#0F1728` light / `#F5F5F7` dark). `Nest` is brand blue.

The product UI still composes the full logo in `SalesNestLogo` from `logo-mark.png` plus live text, so light and dark themes stay correct. Raster lockups below are for decks, email, social, and print.

Regenerate with ` /usr/bin/python3 scripts/generate-brand-kit.py ` (needs `potrace` and `rsvg-convert`).

## App files

| File | Purpose |
|------|---------|
| `logo-mark.png` | Nest mark, transparent. Used everywhere in the product. |
| `logo-full.png` | Horizontal lockup for light surfaces. |
| `favicon-32.png` | Browser tab. Brand-blue tile so the nest stays readable at 32px. |
| `favicon-512.png` | Large mark on transparent. |
| `apple-touch-icon.png` | Home-screen icon, 180×180. |
| `source/logo-mark.svg` | Vector source for the nest. |

## Kit

PNG masters live in `kit/png/` (transparent lockups, wordmarks, marks, favicons, app icons, OG, brand sheet).

JPG exports live in `kit/jpg/` on white, dark, canvas, or brand-blue fields, plus OG and social squares.

Use transparent PNG on product UI and photography. Use JPG when the destination cannot keep alpha (slides, some email clients, social uploads).

## Clear space

Keep padding around the lockup equal to about half the mark height. Do not recolor `Nest` independently of the mark, stretch the nest, or place the light lockup on a dark field.
