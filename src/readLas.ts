import type { Bounds, Cloud } from './cloud';

/** Unpacks the points of a LAZ file, one after the other. */
export interface Unpacker {
  /** The bytes of the next point. The view is only valid until the next call. */
  next: () => DataView;
  close: () => void;
}

export type OpenLaz = (file: ArrayBuffer, recordLength: number) => Promise<Unpacker>;

interface Header {
  version: string;
  format: number;
  packed: boolean;
  recordLength: number;
  start: number;
  count: number;
  scale: number[];
  offset: number[];
  bounds: { min: number[]; max: number[] };
  unit: Cloud['unit'];
  system: string;
}

const PART = 4e6;
const NOISE = [7, 18];
/** Points with a waveform, laz-perf does not unpack them. */
const NOT_IN_LAZ = [4, 5, 9, 10];
/** Where red, green and blue begin in the formats that have them. */
const COLOR_AT: Record<number, number> = { 2: 20, 3: 28, 5: 28, 7: 30, 8: 30, 10: 30 };

/** Reads LAS and LAZ files as one cloud, for example neighboring tiles. Of a large survey it takes every second, third or tenth point. */
export async function readLas(files: { name: string; blob: Blob }[], mostPoints: number, openLaz: OpenLaz, onProgress: (share: number) => void): Promise<Cloud> {
  const headers = await Promise.all(files.map(({ blob }) => readHeader(blob)));
  const total = headers.reduce((sum, header) => sum + header.count, 0);
  if (total === 0) throw new Error('There are no points in this file.');
  const room = Math.min(total, mostPoints);
  const hasColors = headers.every(header => header.format in COLOR_AT);
  const middle = [0, 1].map(axis => Math.round((Math.min(...headers.map(h => h.bounds.min[axis])) + Math.max(...headers.map(h => h.bounds.max[axis]))) / 2));

  const x = new Float32Array(room), y = new Float32Array(room), z = new Float32Array(room);
  const intensity = new Uint16Array(room), classes = new Uint8Array(room), returns = new Uint8Array(room);
  const colors = hasColors ? new Uint16Array(room * 3) : undefined;
  let count = 0;
  let seen = 0;

  for (const [i, header] of headers.entries()) {
    const { format, scale, offset } = header;
    const isNew = format >= 6;
    const colorAt = COLOR_AT[format];

    const add = (record: DataView, at: number) => {
      // Of all points an even share, however many there are.
      const taken = Math.floor((seen + 1) * room / total) > Math.floor(seen * room / total);
      seen++;
      if (!taken) return;
      const flags = record.getUint8(at + 15);
      const kind = isNew ? record.getUint8(at + 16) : flags & 31;
      const withheld = isNew ? flags & 4 : flags & 128;
      if (withheld || NOISE.includes(kind)) return;
      x[count] = record.getInt32(at, true) * scale[0] + offset[0] - middle[0];
      y[count] = record.getInt32(at + 4, true) * scale[1] + offset[1] - middle[1];
      z[count] = record.getInt32(at + 8, true) * scale[2] + offset[2];
      intensity[count] = record.getUint16(at + 12, true);
      classes[count] = kind;
      returns[count] = record.getUint8(at + 14) & (isNew ? 15 : 7);
      if (colors) for (let c = 0; c < 3; c++) colors[count * 3 + c] = record.getUint16(at + colorAt + c * 2, true);
      count++;
    };

    const { blob } = files[i];
    if (header.packed) {
      if (NOT_IN_LAZ.includes(format)) throw new Error(`This viewer cannot unpack LAZ files with point format ${format}.`);
      const points = await openLaz(await blob.arrayBuffer(), header.recordLength);
      try {
        for (let p = 0; p < header.count; p++) {
          add(points.next(), 0);
          if (p % 50_000 === 0) onProgress(seen / total);
        }
      } finally {
        points.close();
      }
    } else {
      const records = Math.floor(PART / header.recordLength);
      for (let p = 0; p < header.count; p += records) {
        const from = header.start + p * header.recordLength;
        const part = new DataView(await blob.slice(from, from + Math.min(records, header.count - p) * header.recordLength).arrayBuffer());
        for (let at = 0; at + header.recordLength <= part.byteLength; at += header.recordLength) add(part, at);
        onProgress(seen / total);
      }
    }
  }

  count = dropStrays(count, z, [x, y, intensity, classes, returns], colors);
  if (count === 0) throw new Error('There are no usable points in this file.');
  const { unit, system, version, format, packed } = headers[0];
  const cloud = { x: x.slice(0, count), y: y.slice(0, count), z: z.slice(0, count) };
  return {
    ...cloud,
    name: files.length === 1 ? files[0].name : `${files.length} files`,
    count,
    intensity: intensity.slice(0, count),
    classes: classes.slice(0, count),
    returns: returns.slice(0, count),
    colors: colors && toBytes(colors.subarray(0, count * 3)),
    bounds: boundsOf(cloud),
    unit,
    system,
    total,
    format: `${packed ? 'LAZ' : 'LAS'} ${version}, point format ${format}`,
  };
}

async function readHeader(blob: Blob): Promise<Header> {
  const head = new DataView(await blob.slice(0, 375).arrayBuffer());
  if (head.byteLength < 227 || text(head, 0, 4) !== 'LASF') throw new Error('This is not a LAS or LAZ file.');
  const minor = head.getUint8(25);
  const size = head.getUint16(94, true);
  const start = head.getUint32(96, true);
  const format = head.getUint8(104);
  const three = (at: number) => [0, 1, 2].map(i => head.getFloat64(at + i * 8, true));
  const pairs = [0, 1, 2].map(i => [head.getFloat64(179 + i * 16, true), head.getFloat64(187 + i * 16, true)]);
  const legacy = head.getUint32(107, true);
  return {
    version: `${head.getUint8(24)}.${minor}`,
    format: format & 63,
    packed: (format & 128) !== 0,
    recordLength: head.getUint16(105, true),
    start,
    count: minor >= 4 && size >= 375 ? Number(head.getBigUint64(247, true)) || legacy : legacy,
    scale: three(131),
    offset: three(155),
    bounds: { max: pairs.map(pair => pair[0]), min: pairs.map(pair => pair[1]) },
    ...await readSystem(blob, [
      { at: size, count: head.getUint32(100, true), head: 54 },
      // LAS 1.4 can have more of them behind the points.
      ...(minor >= 4 && size >= 375 ? [{ at: Number(head.getBigUint64(235, true)), count: head.getUint32(243, true), head: 60 }] : []),
    ]),
  };
}

/** The name and the unit of the coordinate system. They stand in records before or behind the points, as text (WKT) or as numbers (GeoTIFF keys). */
async function readSystem(blob: Blob, lists: { at: number; count: number; head: number }[]): Promise<Pick<Header, 'unit' | 'system'>> {
  let system = '';
  let unit: Header['unit'] = 'm';
  for (const { at, count, head } of lists) {
    for (let i = 0, from = at; i < count; i++) {
      const record = new DataView(await blob.slice(from, from + head).arrayBuffer());
      if (record.byteLength < head) break;
      const id = record.getUint16(18, true);
      const length = head === 54 ? record.getUint16(20, true) : Number(record.getBigUint64(20, true));
      if (id === 2112) {
        const wkt = await blob.slice(from + head, from + head + length).text();
        system = wkt.match(/PROJC[RS]+\["([^"]+)"/)?.[1] ?? wkt.match(/\["([^"]+)"/)?.[1] ?? '';
        if (/UNIT\["[^"]*(foot|feet)/i.test(wkt)) unit = 'ft';
      } else if (id === 34735) {
        const keys = new DataView(await blob.slice(from + head, from + head + length).arrayBuffer());
        for (let key = 8; key + 8 <= keys.byteLength; key += 8) {
          const isLinearUnit = keys.getUint16(key, true) === 3076;
          if (isLinearUnit && [9002, 9003].includes(keys.getUint16(key + 6, true))) unit = 'ft';
        }
      } else if (id === 34737 && !system) {
        system = (await blob.slice(from + head, from + head + length).text()).split(/[|\0]/)[0].trim();
      }
      from += head + length;
    }
  }
  return { unit, system };
}

function text(view: DataView, at: number, length: number) {
  return new TextDecoder().decode(new Uint8Array(view.buffer, view.byteOffset + at, length)).replace(/\0+$/, '');
}

/** Birds and false echoes stand alone, far above or below everything else. They would press the rest of the chart flat. */
function dropStrays(count: number, z: Float32Array, others: (Float32Array | Uint16Array | Uint8Array)[], colors?: Uint16Array) {
  const STEPS = 400;
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < count; i++) {
    low = Math.min(low, z[i]);
    high = Math.max(high, z[i]);
  }
  if (!(high > low)) return count;
  const step = (high - low) / STEPS;
  const heights = new Uint32Array(STEPS + 1);
  for (let i = 0; i < count; i++) heights[Math.floor((z[i] - low) / step)]++;

  // Goes from each end to the middle and stops where the points are close together.
  const few = Math.max(count / 20_000, 5);
  const GAP = STEPS / 20;
  const trim = (at: (k: number) => number) => {
    let edge = 0, sum = 0, empty = 0;
    for (let k = 0; k <= STEPS && sum <= few; k++) {
      const n = heights[at(k)];
      if (n === 0) empty++;
      else {
        if (empty >= GAP && sum > 0) edge = k;
        empty = 0;
      }
      sum += n;
    }
    return edge;
  };
  const from = low + trim(k => k) * step;
  const above = trim(k => STEPS - k);
  const to = above === 0 ? high : low + (STEPS - above + 1) * step;

  let kept = 0;
  for (let i = 0; i < count; i++) {
    if (z[i] < from || z[i] > to) continue;
    if (kept !== i) {
      z[kept] = z[i];
      for (const values of others) values[kept] = values[i];
      if (colors) colors.copyWithin(kept * 3, i * 3, i * 3 + 3);
    }
    kept++;
  }
  return kept;
}

/** Some programs write colors from 0 to 255, others up to 65535. */
function toBytes(colors: Uint16Array) {
  const isWide = colors.some(value => value > 255);
  return Uint8Array.from(colors, value => (isWide ? value >> 8 : value));
}

export function boundsOf({ x, y, z }: Pick<Cloud, 'x' | 'y' | 'z'>): Bounds {
  const range = (values: Float32Array) => {
    let low = Infinity, high = -Infinity;
    for (const value of values) {
      if (value < low) low = value;
      if (value > high) high = value;
    }
    return [low, high];
  };
  const [west, east] = range(x), [south, north] = range(y), [low, high] = range(z);
  return { west, east, south, north, low, high };
}
