# Balloon Bonk! artwork

The brand background is sky blue, `#56c1f2`: the page, splash, theme colour and app icon. The balloon is `#ff2f45`, with `#ffc21f` and `#2f9bff` for the second and third.

Everything in `public/assets/ui/` and `public/assets/img/` is generated:

```sh
npm run dev          # in one terminal
npm run artwork      # in another (set ARTWORK_URL if the server is not on :5173)
```

It needs Chrome (or Playwright's headless Chromium; set `CHROME_BIN` to point elsewhere), ImageMagick, and Python with Pillow. `node scripts/artwork.mjs --brand` redraws only the logo and icons, and doesn't need the dev server.

- **Logo:** `brand/logo.svg` → `ui/logo.webp`. The lettering is Arial Rounded MT Bold, which comes with macOS, so render it on a Mac.
- **App icons:** `brand/icon.svg` → `ui/favicon-32.png`, `icon-192.png`, `icon-512.png` and `apple-touch-icon.png`. Square and full-bleed, because phones round the corners themselves.
- **Room pictures:** `img/living.webp`, `bedroom.webp`, `kitchen.webp` and `bathroom.webp` are captures of the running game, for the title screen. Redraw them after changing a room.
- **Social card:** `img/og-image.jpg` (1200 × 630) is the living room with the logo on top.
- **iOS launch images:** `scripts/startup-images.py` draws the logo on the brand background for every iPhone and iPad, and prints the matching tags for `index.html`. They are not committed: CI draws them before the build.

The checklist icons in the game are drawn from the furniture itself when it loads, so they always match.
