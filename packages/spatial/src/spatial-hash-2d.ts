export interface Aabb2D {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

interface Entry<TId> {
  readonly bounds: Aabb2D;
  readonly cellKeys: readonly string[];
  readonly id: TId;
}

export interface SpatialHashOptions {
  readonly cellSize: number;
  readonly maxCellsPerEntry?: number;
}

/** Broad-phase 2D spatial index. Exact AABB/circle checks filter cell candidates. */
export class SpatialHash2D<TId> {
  private readonly buckets = new Map<string, Set<TId>>();
  private readonly entries = new Map<TId, Entry<TId>>();
  private readonly maxCellsPerEntry: number;
  readonly cellSize: number;

  constructor(options: SpatialHashOptions) {
    this.cellSize = options.cellSize;
    this.maxCellsPerEntry = options.maxCellsPerEntry ?? 4096;
    if (!Number.isFinite(this.cellSize) || this.cellSize <= 0)
      throw new Error('cellSize must be finite and greater than zero.');
    if (!Number.isInteger(this.maxCellsPerEntry) || this.maxCellsPerEntry < 1)
      throw new Error('maxCellsPerEntry must be a positive integer.');
  }

  insert(id: TId, bounds: Aabb2D): void {
    if (this.entries.has(id))
      throw new Error('Spatial entry already exists; use update() to change its bounds.');
    this.write(id, bounds);
  }

  update(id: TId, bounds: Aabb2D): boolean {
    if (!this.entries.has(id)) return false;
    const nextEntry = this.createEntry(id, bounds);
    this.remove(id);
    this.insertEntry(nextEntry);
    return true;
  }

  upsert(id: TId, bounds: Aabb2D): void {
    const nextEntry = this.createEntry(id, bounds);
    if (this.entries.has(id)) this.remove(id);
    this.insertEntry(nextEntry);
  }

  remove(id: TId): boolean {
    const entry = this.entries.get(id);
    if (!entry) return false;
    for (const key of entry.cellKeys) {
      const bucket = this.buckets.get(key);
      bucket?.delete(id);
      if (bucket?.size === 0) this.buckets.delete(key);
    }
    this.entries.delete(id);
    return true;
  }

  queryAabb(bounds: Aabb2D): TId[] {
    this.validateBounds(bounds);
    const candidates = this.collectCandidates(bounds);
    return [...candidates].filter((id) => {
      const entry = this.entries.get(id);
      return entry !== undefined && intersects(entry.bounds, bounds);
    });
  }

  queryRadius(center: Point2D, radius: number): TId[] {
    if (!Number.isFinite(center.x) || !Number.isFinite(center.y))
      throw new Error('Center coordinates must be finite.');
    if (!Number.isFinite(radius) || radius < 0)
      throw new Error('radius must be finite and non-negative.');
    const queryBounds = {
      x: center.x - radius,
      y: center.y - radius,
      width: radius * 2,
      height: radius * 2,
    };
    this.validateBounds(queryBounds);
    const candidates = this.collectCandidates(queryBounds);
    const radiusSquared = radius * radius;
    return [...candidates].filter((id) => {
      const bounds = this.entries.get(id)?.bounds;
      if (!bounds) return false;
      const nearestX = clamp(center.x, bounds.x, bounds.x + bounds.width);
      const nearestY = clamp(center.y, bounds.y, bounds.y + bounds.height);
      const dx = center.x - nearestX;
      const dy = center.y - nearestY;
      return dx * dx + dy * dy <= radiusSquared;
    });
  }

  getBounds(id: TId): Aabb2D | undefined {
    const bounds = this.entries.get(id)?.bounds;
    return bounds ? { ...bounds } : undefined;
  }

  clear(): void {
    this.buckets.clear();
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }
  get occupiedCellCount(): number {
    return this.buckets.size;
  }

  private write(id: TId, bounds: Aabb2D): void {
    this.insertEntry(this.createEntry(id, bounds));
  }

  private createEntry(id: TId, bounds: Aabb2D): Entry<TId> {
    this.validateBounds(bounds);
    const storedBounds = Object.freeze({ ...bounds });
    return { id, bounds: storedBounds, cellKeys: this.getCellKeys(storedBounds) };
  }

  private insertEntry(entry: Entry<TId>): void {
    this.entries.set(entry.id, entry);
    for (const key of entry.cellKeys) {
      let bucket = this.buckets.get(key);
      if (!bucket) {
        bucket = new Set<TId>();
        this.buckets.set(key, bucket);
      }
      bucket.add(entry.id);
    }
  }

  private collectCandidates(bounds: Aabb2D): Set<TId> {
    const candidates = new Set<TId>();
    for (const key of this.getCellKeys(bounds)) {
      for (const id of this.buckets.get(key) ?? []) candidates.add(id);
    }
    return candidates;
  }

  private getCellKeys(bounds: Aabb2D): string[] {
    const minX = Math.floor(bounds.x / this.cellSize);
    const minY = Math.floor(bounds.y / this.cellSize);
    const maxX = Math.floor((bounds.x + bounds.width) / this.cellSize);
    const maxY = Math.floor((bounds.y + bounds.height) / this.cellSize);
    if (![minX, minY, maxX, maxY].every(Number.isSafeInteger)) {
      throw new Error('Spatial bounds exceed safe integer cell coordinates.');
    }
    const cellCount = (maxX - minX + 1) * (maxY - minY + 1);
    if (!Number.isSafeInteger(cellCount) || cellCount > this.maxCellsPerEntry) {
      throw new Error(`Spatial bounds span ${cellCount} cells; limit is ${this.maxCellsPerEntry}.`);
    }
    const keys: string[] = [];
    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) keys.push(`${x},${y}`);
    }
    return keys;
  }

  private validateBounds(bounds: Aabb2D): void {
    if (![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)) {
      throw new Error('AABB coordinates and dimensions must be finite.');
    }
    if (bounds.width < 0 || bounds.height < 0)
      throw new Error('AABB width and height cannot be negative.');
  }
}

function intersects(a: Aabb2D, b: Aabb2D): boolean {
  return (
    a.x <= b.x + b.width && a.x + a.width >= b.x && a.y <= b.y + b.height && a.y + a.height >= b.y
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
