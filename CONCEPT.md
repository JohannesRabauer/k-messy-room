# Concept: Messy Room / Chaos im Kinderzimmer

Status: approved with additions (co-op, versus, random homes). Repository: `k-messy-room`.

## The idea in one sentence

You tidy your room for pocket money, buy tools with it, and need them, because every new home brings a new toy that makes more mess.

## Why mess is good

Mess is your income. An empty room earns nothing, and wilder toys drop more valuable mess. The tools keep you in control of it. Without them the chaos wins from about the fourth home on.

## What you do, minute to minute

1. Walk over things to pick them up. They stack into a wobbling tower in your arms.
2. Carry them to the right place: clothes to the laundry basket, books to the shelf, toys to the toy box, rubbish to the bin.
3. Each correct item pays coins. Several in a row build a combo.
4. Spend the coins on tools from the wish list.

**Chaos meter.** It rises with the mess on the floor. A tidy room pays a bonus; a very messy one slows you down and pays less. There is no game over.

**Under the bed.** You can shove anything under the bed for an instantly tidy floor. The bed bulges, and at some point it bursts and throws everything back out.

**Parent inspection.** Every few minutes there is a knock and a short countdown. The tidier the room, the more stars and pocket money. Whatever is under the bed might be noticed.

## Shop

| Helps you tidy | Effect |
|---|---|
| Bigger arms, then a backpack | Carry more |
| Slippers, then a skateboard | Move faster |
| Grabber | Pick up from further away |
| Better boxes and shelves | Higher pay per item |
| Robot vacuum | Collects crumbs and rubbish by itself |

Toys are not for sale. They come with the homes, so the difficulty rises by itself: every one of the first five homes brings a new toy, and each toy gets wilder every second home.

| Toy, from home | What it leaves behind |
|---|---|
| 1 Building bricks | Bricks everywhere; slow you down when stepped on. The brick box takes them back. |
| 2 Craft table | Paper balls and books |
| 3 Car track | Cars that shoot across the room. The track takes them back. |
| 4 Snack corner | Wrappers, cans, apple cores |
| 5 Pet | Steals socks and carries them off |

Some of these get in each other's way. The pet rides the robot vacuum, for example, and scatters what it collected.

## Homes: random, and bigger every time

Every home is generated from a random number, so no two games have the same rooms. The generator checks that everything can be reached.

1. One room
2. One bigger room
3. Two rooms with a doorway
4. Two storeys with stairs
5. Two rooms downstairs, one big room upstairs
6. Two rooms on each floor, two staircases
7. From here on a random mix, without end

The upper storey sits behind and above the lower one, like a terrace, so nothing is ever hidden from the camera.

Enough stars from the inspections unlock the move to the next home. Tools and toys come along.

## Playing with others (2 to 4 players, one device each)

One player opens a room and gets a code, a link and a QR code. The devices then talk to each other directly (WebRTC). There is no game server of our own.

- **Co-op:** everybody tidies the same home with one shared purse. More players also means more mess. You can join in the middle of a game. The host's progress is saved.
- **Versus:** everybody gets an identical random home on their own screen and starts at the same time. Ten items in one combo dump mess into the home of whoever is ahead. Three rounds with points; ties are possible.
- **Speed tidy:** the versus rules alone, against your own best time.

## Perspective and art style

- **Perspective:** a dollhouse view from above at an angle, with the two front walls removed. The whole room fits on the screen and the camera needs no control, which matters on a phone.
- **Style:** colourful, rounded low-poly, warm afternoon light and soft shadows, like a toy playset. Items squash, bounce and pop into place.
- **Phone:** drag anywhere to walk; portrait and landscape. **Laptop:** WASD or arrow keys, or the mouse.
- **Language:** German if the browser is set to German, otherwise English, with a switch in the menu.
- Progress is saved in the browser. No accounts, ads or real-money purchases.

## 3D models

All CC0: free to use, change and publish. Credits are in the game and in the README.

| Pack | Used for |
|---|---|
| KayKit Furniture Bits | Furniture and decoration |
| Kenney Food Kit | Snacks and leftovers |
| Kenney Toy Car Kit | Toy cars |
| Kenney Mini Characters | The children and the parent |
| Kenney Cube Pets | The pet |

The Kenney Furniture Kit is not used: its download has no web format and KayKit covers the furniture. Clothes, books, teddy, bricks, robot vacuum, boxes, walls and stairs are modelled in code.

## Technology

Three.js, TypeScript and Vite, PeerJS for the connection between devices. It runs in the browser with nothing to install, and all models are shipped with the game.

## Publishing

- A GitHub Actions pipeline tests, builds and publishes to GitHub Pages on every push to `main`.
- GitHub does not charge for standard Actions runners in public repositories, so the used-up budget should not matter here.
- Fallback: build and test on this computer and push the finished files to a `gh-pages` branch. GitHub still uses Actions internally for that last step, so it only helps if the custom pipeline is what fails.
