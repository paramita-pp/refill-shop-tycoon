export function hashSeed(seed) {
  if (Number.isSafeInteger(seed)) {
    return seed >>> 0;
  }

  const text = String(seed);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createSeededRng(seed) {
  const state = hashSeed(seed);
  return {
    algorithm: "mulberry32",
    algorithmVersion: 1,
    state,
    next() {
      const nextState = (this.state + 0x6D2B79F5) >>> 0;
      this.state = nextState;
      let value = nextState;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      const result = ((value ^ (value >>> 14)) >>> 0) / 4294967296;
      return { value: result, state: this.state };
    }
  };
}

export function restoreSeededRng(randomState) {
  if (
    !randomState ||
    randomState.algorithm !== "mulberry32" ||
    randomState.algorithmVersion !== 1 ||
    !Number.isInteger(randomState.state) ||
    randomState.state < 0 ||
    randomState.state > 0xFFFFFFFF
  ) {
    throw new Error("Unsupported RNG state");
  }
  const rng = createSeededRng(randomState.state);
  rng.state = randomState.state >>> 0;
  return rng;
}
