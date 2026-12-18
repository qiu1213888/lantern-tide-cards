// Seeded randomness for Lantern Tide.
//
// Every shuffle, deal and rival quip draws from one small generator so a
// ?seed= link always deals the same match. That makes screenshot staging
// and automated play-testing reproducible, while an unseeded visit still
// gets a fresh harbor every time.

export function makeRng(seed) {
  // mulberry32: tiny, fast, and good enough for shuffling 28 cards.
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(rng, items) {
  // Fisher-Yates on a copy, so callers keep their canonical deck order.
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

export function seedFromLocation() {
  // ?seed=123 pins the match; anything else seeds from the clock.
  const raw = new URLSearchParams(location.search).get('seed');
  const parsed = raw === null ? NaN : Number.parseInt(raw, 10);
  if (Number.isFinite(parsed)) return parsed >>> 0;
  return (Date.now() % 2147483647) >>> 0;
}
