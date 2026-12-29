/// <reference types="emscripten" />
import type { LazPerf } from 'laz-perf/lib/worker/laz-perf.js';
import type { OpenLaz } from './readLas';

export function unpackWith(load: () => Promise<LazPerf>): OpenLaz {
  return async (file, recordLength) => {
    // A new module for each file, because its memory only grows.
    const laz = await load();
    const data = laz._malloc(file.byteLength);
    if (data === 0) throw new RangeError('This file needs more memory than the browser gives.');
    laz.HEAPU8.set(new Uint8Array(file), data);
    const point = laz._malloc(recordLength);
    const zip = new laz.LASZip();
    zip.open(data, file.byteLength);
    let view = new DataView(laz.HEAPU8.buffer, point, recordLength);
    return {
      next() {
        zip.getPoint(point);
        // The memory gets a new buffer when it grows.
        if (view.buffer !== laz.HEAPU8.buffer) view = new DataView(laz.HEAPU8.buffer, point, recordLength);
        return view;
      },
      close() {
        zip.delete();
        laz._free(point);
        laz._free(data);
      },
    };
  };
}
