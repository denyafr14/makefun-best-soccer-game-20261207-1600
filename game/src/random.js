// A small seeded generator (mulberry32) so a screenshot scene staged from a
// seed always plays out the same way.

/** Build a generator from an unsigned 32-bit seed. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value in [min, max) from `random`. */
export function randomRange(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one entry of `items` with `random`. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length)];
}
