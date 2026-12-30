import { randomInt } from 'node:crypto';

// Friendly, neutral English words (easy to type on any keyboard, no names, no personal data).
const COLORS = [
  'blue',
  'green',
  'red',
  'gold',
  'silver',
  'purple',
  'orange',
  'teal',
  'pink',
  'sky',
];
const THINGS = [
  'fox',
  'owl',
  'cat',
  'bear',
  'panda',
  'tiger',
  'eagle',
  'whale',
  'robot',
  'rocket',
  'comet',
  'star',
  'planet',
  'falcon',
  'koala',
  'otter',
  'lion',
  'zebra',
  'dolphin',
  'turtle',
];

/** e.g. "blue-fox-42". Longer digit runs are used when the short space is crowded. */
export function makeUsername(attempt: number): string {
  const digits =
    attempt < 5 ? randomInt(10, 100) : attempt < 10 ? randomInt(100, 1000) : randomInt(1000, 10000);
  return `${COLORS[randomInt(COLORS.length)]}-${THINGS[randomInt(THINGS.length)]}-${digits}`;
}
