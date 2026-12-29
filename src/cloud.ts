import type { Section } from './points';

/** Points of a survey. x goes to the east, y to the north, both from the middle of the area. z is the height. */
export interface Cloud {
  name: string;
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** How bright the echo was, from 0 to 65535. */
  intensity: Uint16Array;
  /** What the point belongs to, see CLASSES. */
  classes: Uint8Array;
  /** Which echo of its pulse the point is, 1 for the first. */
  returns: Uint8Array;
  /** Red, green and blue of each point, when the survey has photos too. */
  colors?: Uint8Array;
  bounds: Bounds;
  unit: 'm' | 'ft';
  /** The coordinate system, when the file names it. */
  system: string;
  /** Points in the files. More than count when only a part of them is shown. */
  total: number;
  format: string;
  /** A good line for the cross section. */
  section?: Section;
}

export interface Bounds {
  west: number;
  east: number;
  south: number;
  north: number;
  low: number;
  high: number;
}

/** The classes of the ASPRS, with a color for each. */
export const CLASSES: Record<number, { name: string; color: string }> = {
  0: { name: 'Not classified', color: '#a8b0b8' },
  1: { name: 'Unclassified', color: '#a8b0b8' },
  2: { name: 'Ground', color: '#b98a5a' },
  3: { name: 'Low vegetation', color: '#9bd36a' },
  4: { name: 'Medium vegetation', color: '#55b548' },
  5: { name: 'High vegetation', color: '#1f8a3a' },
  6: { name: 'Building', color: '#f0604a' },
  9: { name: 'Water', color: '#3f8fe0' },
  10: { name: 'Rail', color: '#c77dff' },
  11: { name: 'Road', color: '#8c96a0' },
  13: { name: 'Wire guard', color: '#ffe14d' },
  14: { name: 'Wire', color: '#ffe14d' },
  15: { name: 'Power tower', color: '#ffb000' },
  17: { name: 'Bridge', color: '#ff7a3c' },
  20: { name: 'Ignored ground', color: '#c9ab88' },
  21: { name: 'Snow', color: '#f2f6fa' },
};

export const classOf = (id: number) => CLASSES[id] ?? { name: `Class ${id}`, color: '#d98cc0' };
