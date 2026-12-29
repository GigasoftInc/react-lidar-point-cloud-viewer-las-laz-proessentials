import { useEffect, useState } from 'react';

interface Gpu {
  requestAdapter: () => Promise<{
    limits: { maxBufferSize: number };
    requestDevice: () => Promise<{ destroy: () => void }>;
  } | null>;
}

const MOST_POINTS = 2_500_000;
const POINTS_ON_A_PHONE = 1_000_000;
/** The six corners of the small diamond that is drawn for a point. */
const BYTES_PER_POINT = 240;

async function askForWebGpu() {
  if (!('gpu' in navigator)) return 0;
  const adapter = await (navigator.gpu as Gpu).requestAdapter();
  if (!adapter) return 0;
  // Chrome can need seconds until the graphics card is free again after another page. The charts start when it is.
  const device = await adapter.requestDevice();
  device.destroy();
  const isPhone = Math.min(window.screen.width, window.screen.height) < 600;
  return Math.min(isPhone ? POINTS_ON_A_PHONE : MOST_POINTS, Math.floor(adapter.limits.maxBufferSize / BYTES_PER_POINT));
}

/** How many points this computer can show, 0 without WebGPU, undefined until the browser has answered. */
export function useWebGpu() {
  const [mostPoints, setMostPoints] = useState<number>();

  useEffect(() => {
    let mounted = true;
    askForWebGpu().catch(() => 0).then(found => { if (mounted) setMostPoints(found); });
    return () => { mounted = false; };
  }, []);

  return mostPoints;
}
