import { PERGB } from 'proessentials-react';
import { classOf, type Cloud } from './cloud';

export type ColorBy = 'Height' | 'Intensity' | 'Class' | 'Echo' | 'Photo';

/** The values that get the first and the last color. */
export interface Range {
  low: number;
  high: number;
}

type Rgb = [red: number, green: number, blue: number];

/** From the lowest to the highest value. */
const RAMPS: Record<'Height' | 'Intensity', Rgb[]> = {
  Height: [[58, 76, 192], [62, 140, 245], [32, 200, 225], [60, 225, 140], [160, 240, 70], [240, 215, 50], [250, 140, 40], [225, 60, 25], [150, 15, 25]],
  Intensity: [[12, 14, 18], [110, 118, 126], [255, 255, 255]],
};

const ECHOES = ['#5ab0ff', '#ffd24a', '#ff7a4a', '#d070ff', '#60e090', '#ffffff', '#ffffff', '#ffffff'];

/** A color of the page as a color of the chart. */
export function chartColor(color: string) {
  const value = parseInt(color.slice(1), 16);
  return PERGB(255, value >> 16, (value >> 8) & 255, value & 255);
}

export const hasRamp = (by: ColorBy): by is keyof typeof RAMPS => by in RAMPS;

export function gradient(by: keyof typeof RAMPS) {
  return `linear-gradient(to right, ${RAMPS[by].map(color => `rgb(${color.join(' ')})`).join(', ')})`;
}

function createTable(by: keyof typeof RAMPS) {
  const stops = RAMPS[by];
  return Uint32Array.from({ length: 256 }, (_, i) => {
    const place = i / 255 * (stops.length - 1);
    const k = Math.min(Math.floor(place), stops.length - 2);
    const [red, green, blue] = stops[k].map((value, c) => Math.round(value + (stops[k + 1][c] - value) * (place - k)));
    return PERGB(255, red, green, blue);
  });
}

/** One color for each point. */
export function colorPoints(cloud: Cloud, by: ColorBy, { low, high }: Range) {
  const { count, classes, returns, colors } = cloud;
  const result = new Uint32Array(count);
  if (hasRamp(by)) {
    const table = createTable(by);
    const values = by === 'Height' ? cloud.z : cloud.intensity;
    const scale = 255 / Math.max(high - low, 1e-6);
    for (let i = 0; i < count; i++) result[i] = table[Math.min(Math.max((values[i] - low) * scale, 0), 255) | 0];
  } else if (by === 'Photo' && colors) {
    for (let i = 0; i < count; i++) result[i] = PERGB(255, colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
  } else {
    const kinds = by === 'Class' ? classes : returns;
    const table = Uint32Array.from({ length: 256 }, (_, k) => chartColor(by === 'Class' ? classOf(k).color : ECHOES[Math.min(Math.max(k, 1), 8) - 1]));
    for (let i = 0; i < count; i++) result[i] = table[kinds[i]];
  }
  return result;
}
