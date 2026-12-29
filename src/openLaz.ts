import createLazPerf from 'laz-perf/lib/worker/laz-perf.js';
import { unpackWith } from './unpack';

const wasm = new URL('../node_modules/laz-perf/lib/worker/laz-perf.wasm', import.meta.url);

/** Unpacks LAZ files with laz-perf, a WebAssembly module. */
export const openLaz = unpackWith(() => createLazPerf({ locateFile: () => wasm.href }));
