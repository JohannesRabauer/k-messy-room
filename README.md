# Messy Room / Chaos im Kinderzimmer

Tidy your room, earn pocket money, and spend it on tools that help you with the next chaos. A 3D game for phones and computers, in German and English (it follows the browser).

**Play: https://johannesrabauer.github.io/k-messy-room/**

## How it works

- Walk over things to pick them up, and take them to the place with the same sign. Several in a row build a combo.
- Every home brings a new toy that makes its own mess, and mess brings money. The older toys get wilder. The tools on the wish list keep you in control.
- Building bricks and toy cars can also go back to the brick box and the car track.
- Every minute there is a room check. The tidier the room, the more stars. In a hurry, shove everything under the bed, until it bursts.
- Enough stars unlock the next home. Every home is random: one room, several rooms, two storeys, and from the seventh home on an endless mix.

| | Phone | Computer |
|---|---|---|
| Walk | Drag anywhere | WASD, arrow keys, or hold the mouse button |
| Dash | Blue button | Space |
| Under the bed | Red button beside the bed | F |
| Wish list (shop) | Button | E |
| Pause | ☰ | Esc |

## Playing together

Two to four players, each on their own device. One opens a room, the others scan the QR code, open the link or type the code.

- **Co-op:** one home, one purse. The host's progress is saved, and players can join during the game.
- **Versus:** everybody gets the same random home at the same time. Ten things in one combo dump mess on the leader. Three rounds.

The devices connect directly (WebRTC). There is no game server; the free public service of [PeerJS](https://peerjs.com) only introduces them to each other. The host has to keep the page open. Some guest, company and mobile networks block direct connections; the same Wi-Fi is the safest choice.

## Development

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Game logic, random homes, pacing |
| `npm run build` | Type check and build into `dist/` |
| `npm run test:e2e` | Co-op and versus with four real browsers each (needs Chrome and a build; `node scripts/e2e.mjs coop` or `versus` runs one part) |

`src/sim` is the game without any graphics, `src/view` the 3D picture, `src/net` the connection, `src/main.ts` ties them together. When messages between devices change, raise `PROTOCOL` in `src/net/net.ts`. The idea behind the game is in [CONCEPT.md](CONCEPT.md).

Every push to `main` is tested and published by GitHub Actions (`.github/workflows/pages.yml`).

## Credits

All 3D models are CC0. The licence texts are next to the files in `public/models`.

- [KayKit Furniture Bits](https://kaylousberg.itch.io/furniture-bits) by Kay Lousberg
- [Food Kit](https://kenney.nl/assets/food-kit), [Toy Car Kit](https://kenney.nl/assets/toy-car-kit), [Mini Characters](https://kenney.nl/assets/mini-characters) and [Cube Pets](https://kenney.nl/assets/cube-pets) by Kenney

Code from others: [three.js](https://threejs.org), [PeerJS](https://peerjs.com) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), font [Fredoka](https://github.com/hafontia/Fredoka-One) (SIL Open Font License).
