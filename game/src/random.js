// The Gilded Wake — random.js
// One seeded random source for the whole game, so a seed always deals the same
// chart, the same prices and the same weather. Screenshot scenes rely on that.

// mulberry32: a small, fast, well-mixed 32-bit generator.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A number in [lo, hi).
export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

// An integer in [lo, hi], both ends included.
export function intRange(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

// One element of an array.
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// The shortest signed turn from angle a to angle b, in (-PI, PI].
export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Clamp v into [lo, hi].
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Linear interpolation.
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
