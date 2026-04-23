// Mulberry32 - seeded PRNG that produces identical sequences from the same seed
// This is how every device sees the exact same race

function createRNG(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Generate a random seed (used once when all players are locked in)
function generateSeed() {
  return Math.floor(Math.random() * 2147483647);
}
