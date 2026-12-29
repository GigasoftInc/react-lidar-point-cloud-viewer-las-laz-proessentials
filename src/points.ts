import type { Cloud } from './cloud';
import type { Range } from './colors';

/** The points that are shown, ready for the charts. */
export interface Points {
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  colors: Uint32Array;
}

/** Only the classes that are switched on, and of those an even share. */
export function selectPoints(cloud: Cloud, colors: Uint32Array, hidden: ReadonlySet<number>, share: number): Points {
  if (hidden.size === 0 && share >= 1) return { count: cloud.count, x: cloud.x, y: cloud.y, z: cloud.z, colors };
  const chosen = new Uint32Array(cloud.count);
  const shown = Uint8Array.from({ length: 256 }, (_, k) => (hidden.has(k) ? 0 : 1));
  let count = 0, seen = 0;
  for (let i = 0; i < cloud.count; i++) {
    if (!shown[cloud.classes[i]]) continue;
    if (Math.floor((seen + 1) * share) > Math.floor(seen * share)) chosen[count++] = i;
    seen++;
  }
  const pick = <T extends Float32Array | Uint32Array>(from: T, to: T) => {
    for (let n = 0; n < count; n++) to[n] = from[chosen[n]];
    return to;
  };
  return {
    count,
    x: pick(cloud.x, new Float32Array(count)),
    y: pick(cloud.y, new Float32Array(count)),
    z: pick(cloud.z, new Float32Array(count)),
    colors: pick(colors, new Uint32Array(count)),
  };
}

export interface Histogram extends Range {
  counts: Uint32Array;
}

export function createHistogram(values: Float32Array | Uint16Array, bins = 128): Histogram {
  let low = Infinity, high = -Infinity;
  for (const value of values) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  if (!(high > low)) high = low + 1;
  const counts = new Uint32Array(bins);
  const scale = bins / (high - low);
  for (const value of values) counts[Math.min(Math.floor((value - low) * scale), bins - 1)]++;
  return { low, high, counts };
}

/** From the value that 1 in 200 points stay below to the one that 1 in 200 are above. */
export function usualRange({ low, high, counts }: Histogram): Range {
  const total = counts.reduce((a, b) => a + b, 0);
  const step = (high - low) / counts.length;
  const find = (share: number) => {
    let sum = 0;
    const k = counts.findIndex(count => (sum += count) >= total * share);
    return low + k * step;
  };
  return { low: find(0.005), high: Math.min(find(0.995) + step, high) };
}

/** A line across the map, with the ground to both sides of it. */
export interface Section {
  from: Place;
  to: Place;
  width: number;
}

export interface Place {
  x: number;
  y: number;
}

export const lengthOf = ({ from, to }: Section) => Math.hypot(to.x - from.x, to.y - from.y);

export interface Cut {
  count: number;
  /** How far along the line. */
  along: Float32Array;
  height: Float32Array;
  colors: Uint32Array;
}

/** All points near the line. When there are too many, an even share of them. */
export function cutPoints(points: Points, section: Section, most: number): Cut {
  const { from, to, width } = section;
  const length = Math.max(lengthOf(section), 1e-6);
  const dx = (to.x - from.x) / length, dy = (to.y - from.y) / length;
  const { x, y, z, colors } = points;
  const near = new Uint32Array(points.count);
  let found = 0;
  for (let i = 0; i < points.count; i++) {
    const px = x[i] - from.x, py = y[i] - from.y;
    const along = px * dx + py * dy;
    if (along < 0 || along > length) continue;
    const beside = px * dy - py * dx;
    if (beside * 2 <= width && beside * 2 >= -width) near[found++] = i;
  }
  const count = Math.min(found, most);
  const cut = { count, along: new Float32Array(count), height: new Float32Array(count), colors: new Uint32Array(count) };
  for (let n = 0; n < count; n++) {
    const i = near[Math.floor(n * found / count)];
    cut.along[n] = (x[i] - from.x) * dx + (y[i] - from.y) * dy;
    cut.height[n] = z[i];
    cut.colors[n] = colors[i];
  }
  return cut;
}
