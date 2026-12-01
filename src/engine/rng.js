// Deterministic PRNG and hashing utilities for reproducible card archives.

export function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngFor(idOrSeed, salt = 0) {
  const base = typeof idOrSeed === 'string' ? fnv1a32(idOrSeed) : (Number(idOrSeed) >>> 0);
  const mixed = (base ^ Math.imul((salt >>> 0) + 1, 0x9e3779b9)) >>> 0;
  return mulberry32(mixed);
}

export function pick(arr, rng = Math.random) {
  return arr[Math.floor(rng() * arr.length)];
}

export function pickWeighted(items, weightFn, rng = Math.random) {
  let total = 0;
  for (let i = 0; i < items.length; i += 1) {
    total += Math.max(0, weightFn(items[i], i));
  }
  if (total <= 0) return items[0];
  let r = rng() * total;
  for (let i = 0; i < items.length; i += 1) {
    r -= Math.max(0, weightFn(items[i], i));
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

// Mixes sequential citizen archive IDs into pseudo-random feature space
export function scrambleId(id) {
  let x = (Number(id) ^ 0x5a3c96e1) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}
