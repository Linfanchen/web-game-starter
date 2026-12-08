/** Small deterministic PRNG for reproducible gameplay generation and tests. */
export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    if (!Number.isFinite(seed) || !Number.isInteger(seed)) {
      throw new Error('Seed must be a finite integer.');
    }
    const normalized = seed >>> 0;
    this.state = normalized === 0 ? 0x6d2b79f5 : normalized;
  }

  next(): number {
    let value = this.state;
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    this.state = value >>> 0;
    return this.state / 0x1_0000_0000;
  }

  nextInt(minInclusive: number, maxInclusive: number): number {
    if (!Number.isSafeInteger(minInclusive) || !Number.isSafeInteger(maxInclusive)) {
      throw new Error('Integer bounds must be safe integers.');
    }
    if (maxInclusive < minInclusive) {
      throw new Error('maxInclusive must be greater than or equal to minInclusive.');
    }
    const range = maxInclusive - minInclusive + 1;
    if (range > 0x1_0000_0000) throw new Error('Integer range cannot exceed 2^32 values.');
    return Math.floor(this.next() * range) + minInclusive;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Cannot pick from an empty array.');
    return items[this.nextInt(0, items.length - 1)]!;
  }
}
