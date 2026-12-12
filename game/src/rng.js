// rng.js — deterministic randomness for Wick & Gate.
//
// Every maze is grown from a seed, so a floor can be restarted exactly, a
// screenshot can be staged from a fixed seed, and "New maze" is just a new
// seed. mulberry32 is tiny, fast and good enough for hedge-dark labyrinths;
// hashSeed turns words ("floor-5", a date, a player's seed) into numbers.

/** Hash a string or number into a 32-bit unsigned seed (FNV-1a + avalanche). */
export function hashSeed(value) {
  const text = String(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

/** A seeded PRNG: same seed, same stream, on every machine. */
export class Rng {
  constructor(seed) {
    this.state = hashSeed(seed) || 0x9e3779b9;
  }

  /** Next float in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [0, n). */
  int(n) {
    return Math.floor(this.next() * n);
  }

  /** Integer in [lo, hi], inclusive. */
  range(lo, hi) {
    return lo + this.int(hi - lo + 1);
  }

  /** A random element of a non-empty array. */
  pick(list) {
    return list[this.int(list.length)];
  }

  /** True with probability p. */
  chance(p) {
    return this.next() < p;
  }

  /** Fisher–Yates shuffle in place; returns the same array. */
  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /** A fresh child stream, so decoration never perturbs maze growth. */
  fork(label) {
    return new Rng(`${this.state}:${label}`);
  }
}

/** A seed for "New maze": time plus entropy, still just a number. */
export function freshSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}
