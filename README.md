# Balloon Bonk!

> **The silliest way to beat gravity.**

Bonk responsibly. The floor is NOT an option.

Pick a room, tap the balloon to bonk it, and bounce it off the furniture. Bounce off everything in the room for a **Grand Tour**, which drops in another balloon. When the last balloon touches the floor, it's all over.

## Play

| | Touch and mouse | Keyboard |
| --- | --- | --- |
| Bonk | Tap on the balloon for up, beside it for sideways, just above it for down | <kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> |
| Pause | Button | <kbd>P</kbd> or <kbd>Esc</kbd> |
| Mute | Button | <kbd>M</kbd> |

- **Gentle** is slow and forgiving. **Bonkers** has a smaller target and keeps speeding up.
- A bonk is 1 point, or 4 if you save it just above the floor. A new piece of furniture is 5, and a Grand Tour is 25 more.
- Each room has three stars: stay up for 30 seconds, finish a Grand Tour, and score 100 points.
- Your hand can't reach the ceiling. Watch out for the fan and the draught from the window.

It plays in landscape, and works offline once it has loaded. Add it to the Home Screen on an iPad or iPhone to play full screen.

## Develop

Needs Node 24 or later.

```sh
npm install
npm run dev      # then open the Network address on an iPad
npm test
npm run build
```

- `?room=living` or `?room=bedroom` goes straight into a room.
- `?boxes` draws the collision boxes over the furniture.

The rules are in `src/sim/`, with no graphics, so the tests can play them. Rooms are tables in `src/sim/Rooms.ts`. After moving anything, run the tests: one drops a balloon from every part of every room and checks it can't get stuck.

Pushing to `main` deploys to GitHub Pages. See [docs/artwork.md](docs/artwork.md) for the logo and other artwork.

## Credits

Furniture from the [Furniture Kit](https://kenney.nl/assets/furniture-kit) by [Kenney](https://kenney.nl) (CC0).
