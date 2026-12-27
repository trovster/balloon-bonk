![Balloon Bonk! The silliest way to beat gravity.](public/assets/img/og-image.jpg)

# Balloon Bonk!

> **The silliest way to beat gravity.**

[![Play Balloon Bonk!](play-the-game.svg)](https://balloon-bonk.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/balloon-bonk/)

Bonk responsibly. The floor is NOT an option.

Pick a room, tap the balloon to bonk it, and bounce it off the furniture. Bounce off everything in the room to collect every item, which drops in another balloon. Balloons bounce off each other too. When the last balloon touches the floor, it's all over.

## Play

| | Touch and mouse | Keyboard |
| --- | --- | --- |
| Bonk | Tap on the balloon for up, beside it for sideways, just above it for down | <kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> |
| Pause | Button | <kbd>P</kbd> or <kbd>Esc</kbd> |
| Mute | Button | <kbd>M</kbd> |

- There are four rooms: the living room, bedroom, kitchen and bathroom.
- **Gentle** is 15% slower and easier to hit. **Bonkers** is full speed with a smaller target, and gets 40% faster every minute.
- A bonk is 1 point, or 4 if you save it just above the floor. A new item is 5, and collecting them all is 25 more.
- Each room has three stars: stay up for 30 seconds, collect all items, and score 100 points.
- Your hand can't reach the ceiling. Watch out for the fan, the draught from the window, the shower, and the cooker hood, which sucks the balloon up.

Phones vibrate when you bonk, and when the balloon hits something. An iPhone only does so when a finger on the screen moves, or lifts after a short press.

It plays in landscape, and works offline once it has loaded. Add it to the Home Screen on an iPad or iPhone to play full screen.

## Develop

Needs Node 24 or later.

```sh
npm install
npm run dev      # then open the Network address on an iPad
npm test
npm run build
```

- `?room=living`, `bedroom`, `kitchen` or `bathroom` goes straight into a room.
- `?boxes` draws the collision boxes over the furniture.

`src/Haptics.ts` is shared with the other games: the patterns are `FEEL` in `src/game/Game.ts`.

The rules are in `src/sim/`, with no graphics, so the tests can play them. Rooms are tables in `src/sim/Rooms.ts`. After moving anything, run the tests: one drops a balloon from every part of every room and checks it can't get stuck.

Pushing to `main` deploys to GitHub Pages. See [docs/artwork.md](docs/artwork.md) for the logo and other artwork.

## Credits

Furniture from the [Furniture Kit](https://kenney.nl/assets/furniture-kit) by [Kenney](https://kenney.nl) (CC0).
