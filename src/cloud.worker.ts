import type { Cloud } from './cloud';
import { openLaz } from './openLaz';
import { readLas } from './readLas';

export interface Request {
  files: { name: string; blob: Blob }[];
  mostPoints: number;
}

export type Reply =
  | { kind: 'progress'; share: number }
  | { kind: 'cloud'; cloud: Cloud }
  | { kind: 'failed'; message: string };

const reply = (message: Reply, transfer: Transferable[] = []) => postMessage(message, { transfer });

onmessage = async ({ data: { files, mostPoints } }: MessageEvent<Request>) => {
  let last = 0;
  try {
    const cloud = await readLas(files, mostPoints, openLaz, share => {
      if (performance.now() - last < 50) return;
      last = performance.now();
      reply({ kind: 'progress', share });
    });
    const { x, y, z, intensity, classes, returns, colors } = cloud;
    reply({ kind: 'cloud', cloud }, [x, y, z, intensity, classes, returns, ...(colors ? [colors] : [])].map(values => values.buffer));
  } catch (error) {
    // The module for LAZ throws numbers, when a file is damaged or of a kind that it does not know.
    const message = error instanceof RangeError ? 'This file needs more memory than the browser gives.' : error instanceof Error && !(error instanceof WebAssembly.RuntimeError) ? error.message : 'This LAZ file could not be unpacked.';
    reply({ kind: 'failed', message });
  }
};
