/**
 * Zero-allocation 2D Spatial Hash Grid on the XZ plane for O(1) neighbor queries.
 * Uses integer cell keys and preallocated bucket pools to eliminate GC churn.
 */
export interface SpatialEntity {
  id: number;
  x: number;
  z: number;
  radius: number;
  active: boolean;
}

export class SpatialHashGrid<T extends SpatialEntity> {
  private readonly invCellSize: number;
  private readonly buckets: Map<number, T[]> = new Map();
  private readonly activeKeys: number[] = [];
  private readonly bucketPool: T[][] = [];
  private readonly queryBuffer: T[] = [];

  constructor(cellSize = 2.6) {
    this.invCellSize = 1 / cellSize;
  }

  private hashCell(cx: number, cz: number): number {
    // Offset coordinates to handle negative world coords without string keys
    return ((cx + 2048) << 12) | ((cz + 2048) & 0xfff);
  }

  clear(): void {
    for (let i = 0; i < this.activeKeys.length; i++) {
      const key = this.activeKeys[i];
      const bucket = this.buckets.get(key);
      if (bucket) {
        bucket.length = 0;
        this.bucketPool.push(bucket);
        this.buckets.delete(key);
      }
    }
    this.activeKeys.length = 0;
  }

  insert(entity: T): void {
    if (!entity.active) return;
    const cx = Math.floor(entity.x * this.invCellSize);
    const cz = Math.floor(entity.z * this.invCellSize);
    const key = this.hashCell(cx, cz);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = this.bucketPool.pop() || [];
      this.buckets.set(key, bucket);
      this.activeKeys.push(key);
    }
    bucket.push(entity);
  }

  /**
   * Returns a shared internal array of candidates within `radius` of (x, z).
   * Do not retain the returned array reference across subsequent query calls.
   */
  queryRadius(x: number, z: number, radius: number): T[] {
    const out = this.queryBuffer;
    out.length = 0;
    const minCx = Math.floor((x - radius) * this.invCellSize);
    const maxCx = Math.floor((x + radius) * this.invCellSize);
    const minCz = Math.floor((z - radius) * this.invCellSize);
    const maxCz = Math.floor((z + radius) * this.invCellSize);
    const rSq = radius * radius;

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.buckets.get(this.hashCell(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!item.active) continue;
          const dx = item.x - x;
          const dz = item.z - z;
          const sumR = radius + item.radius;
          if (dx * dx + dz * dz <= Math.max(rSq, sumR * sumR)) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  /**
   * Query using a caller-provided array when nested queries are needed.
   */
  queryRadiusInto(x: number, z: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const minCx = Math.floor((x - radius) * this.invCellSize);
    const maxCx = Math.floor((x + radius) * this.invCellSize);
    const minCz = Math.floor((z - radius) * this.invCellSize);
    const maxCz = Math.floor((z + radius) * this.invCellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.buckets.get(this.hashCell(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!item.active) continue;
          const dx = item.x - x;
          const dz = item.z - z;
          const sumR = radius + item.radius;
          if (dx * dx + dz * dz <= sumR * sumR) {
            out.push(item);
          }
        }
      }
    }
    return out;
  }
}
