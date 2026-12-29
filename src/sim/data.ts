export type Cat = 'laundry' | 'books' | 'toys' | 'trash';
export const CATS: Cat[] = ['laundry', 'books', 'toys', 'trash'];

export type Kind =
  | 'sock' | 'shirt' | 'book' | 'brick' | 'teddy' | 'car' | 'ball'
  | 'paper' | 'apple' | 'can' | 'wrapper' | 'pizza' | 'bones' | 'banana';

export const CAT_OF: Record<Kind, Cat> = {
  sock: 'laundry', shirt: 'laundry', book: 'books',
  brick: 'toys', teddy: 'toys', car: 'toys', ball: 'toys',
  paper: 'trash', apple: 'trash', can: 'trash', wrapper: 'trash', pizza: 'trash', bones: 'trash', banana: 'trash'
};
/** What lies around in any home, without buying anything. */
export const EVERYDAY: Kind[] = ['sock', 'sock', 'shirt', 'shirt', 'book', 'book', 'book', 'teddy', 'ball', 'paper', 'wrapper', 'apple'];

export type Source = 'bricks' | 'craft' | 'cars' | 'snacks' | 'pet';
export const SOURCES: Source[] = ['bricks', 'craft', 'cars', 'snacks', 'pet'];
export type Helper = 'arms' | 'shoes' | 'grabber' | 'boxes' | 'robot';
export const HELPERS: Helper[] = ['arms', 'shoes', 'grabber', 'boxes', 'robot'];
/** Only tools can be bought; the toys that make a mess come with the homes. */
export type ShopId = Helper;

export const SHOP: Record<ShopId, { cost: number; grow: number; max: number }> = {
  arms: { cost: 20, grow: 2.5, max: 6 },
  shoes: { cost: 30, grow: 2.6, max: 5 },
  grabber: { cost: 60, grow: 2.8, max: 4 },
  boxes: { cost: 80, grow: 2.5, max: 12 },
  robot: { cost: 300, grow: 3.2, max: 4 }
};
export const costOf = (id: ShopId, level: number) => Math.round(SHOP[id].cost * SHOP[id].grow ** level);

/** Pay per item, seconds between two items, and what a toy throws around. */
export const SOURCE: Record<Source, { pay: number; every: number; reach: number; kinds: Kind[] }> = {
  bricks: { pay: 2, every: 7, reach: 3, kinds: ['brick'] },
  craft: { pay: 4, every: 8, reach: 3, kinds: ['paper', 'paper', 'book'] },
  cars: { pay: 7, every: 9, reach: 8, kinds: ['car'] },
  snacks: { pay: 11, every: 9, reach: 4, kinds: ['apple', 'can', 'wrapper', 'pizza', 'banana'] },
  pet: { pay: 18, every: 12, reach: 99, kinds: ['sock', 'sock', 'shirt', 'bones'] }
};

const ARMS = [4, 6, 9, 12, 15, 18, 22];
export type Levels = Record<Source | Helper, number>;
export const noLevels = (): Levels => ({ arms: 0, shoes: 0, grabber: 0, boxes: 0, robot: 0, bricks: 0, craft: 0, cars: 0, snacks: 0, pet: 0 });
/** Every home brings a new toy, and the older ones get wilder every second home. */
export const withToys = (l: Levels, stage: number): Levels => ({ ...l, ...Object.fromEntries(SOURCES.map((s, i) => [s, stage < i ? 0 : Math.min(10, 1 + Math.floor((stage - i) / 2))])) });
export const newToy = (stage: number): Source | undefined => SOURCES[stage];
/** Toys that also take their own things back. */
export const TAKES_BACK: Partial<Record<Source, Kind>> = { bricks: 'brick', cars: 'car' };
export const armsOf = (l: Levels) => ARMS[l.arms];
export const speedOf = (l: Levels) => 3.5 + 0.45 * l.shoes;
export const grabOf = (l: Levels) => 0.75 + 0.35 * l.grabber;
export const robotCargo = (l: Levels) => 2 + 2 * l.robot;
export const robotSpeed = (l: Levels) => 1.4 + 0.45 * l.robot;

export const INSPECT_EVERY = 60;
export const KNOCK = 12;
export const BED_MAX = 12;
export const FLOOR_MAX = 60;
export const RACE_TIME = 150;
export const RACE_ROUNDS = 3;
export const COMBO_TIME = 4;
export const ATTACK_EVERY = 10;
export const MAX_PLAYERS = 4;
export const starsFor = (chaos: number) => (chaos <= 0.12 ? 3 : chaos <= 0.3 ? 2 : chaos <= 0.55 ? 1 : 0);
export const starGoal = (stage: number) => Math.min(16, 6 + 2 * stage);
