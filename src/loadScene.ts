import type { Bounds, Cloud } from './cloud';

const SCENE = './data/golden-gate-bridge.bin.gz';

type About = Pick<Cloud, 'name' | 'unit' | 'system' | 'total' | 'format' | 'section'> & { count: number; bounds: Bounds };

/**
 * The survey that the app begins with. Each point has 8 bytes: x, y and height in 65,535 steps between the bounds, then intensity, and class with echo.
 * All first bytes stand together, then all second ones and so on, that packs better.
 */
export async function loadScene(mostPoints: number, onProgress: (share: number) => void, signal: AbortSignal): Promise<Cloud> {
  const response = await fetch(SCENE, { signal });
  if (!response.ok || !response.body) throw new Error(`The survey could not be loaded: HTTP ${response.status}`);
  const size = Number(response.headers.get('content-length')) || 12e6;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  const reader = response.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    parts.push(part.value);
    loaded += part.value.length;
    onProgress(Math.min(loaded / size, 1));
  }
  const blob = new Blob(parts);
  // Some servers unpack the file on the way.
  const [first, second] = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const isPacked = first === 0x1f && second === 0x8b;
  const file = await new Response(isPacked ? blob.stream().pipeThrough(new DecompressionStream('gzip')) : blob).arrayBuffer();

  const textLength = new DataView(file).getUint32(0, true);
  const { count: all, bounds, ...about } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, textLength))) as About;
  const column = (k: number) => new Uint8Array(file, 4 + textLength + k * all, all);
  const [xLow, xHigh, yLow, yHigh, zLow, zHigh, brightness, kinds] = Array.from({ length: 8 }, (_, k) => column(k));

  const count = Math.min(all, mostPoints);
  const cloud: Cloud = {
    ...about, bounds, count,
    x: new Float32Array(count), y: new Float32Array(count), z: new Float32Array(count),
    intensity: new Uint16Array(count), classes: new Uint8Array(count), returns: new Uint8Array(count),
  };
  const { west, east, south, north, low, high } = bounds;
  const [width, depth, height] = [(east - west) / 65_535, (north - south) / 65_535, (high - low) / 65_535];
  for (let n = 0; n < count; n++) {
    const i = Math.floor(n * all / count);
    cloud.x[n] = west + (xLow[i] | xHigh[i] << 8) * width;
    cloud.y[n] = south + (yLow[i] | yHigh[i] << 8) * depth;
    cloud.z[n] = low + (zLow[i] | zHigh[i] << 8) * height;
    cloud.intensity[n] = brightness[i] * 257;
    cloud.classes[n] = kinds[i] & 31;
    cloud.returns[n] = kinds[i] >> 5;
  }
  return cloud;
}
