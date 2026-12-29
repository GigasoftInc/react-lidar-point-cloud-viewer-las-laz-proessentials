import { useCallback, useEffect, useRef, useState } from 'react';
import type { Cloud } from './cloud';
import type { Reply, Request } from './cloud.worker';
import { loadScene } from './loadScene';

/** Begins with the scene of the app and opens the files of a person in a worker, so that the page does not stop. */
export function useCloud(mostPoints: number | undefined) {
  const [cloud, setCloud] = useState<Cloud>();
  /** From 0 to 1 while something is read. */
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState<string>();
  /** Ends what is being read when something else is opened. */
  const stop = useRef<() => void>(undefined);

  const begin = useCallback((end: () => void) => {
    stop.current?.();
    stop.current = end;
    setError(undefined);
    setProgress(0);
  }, []);
  const finish = useCallback((result: Cloud | string) => {
    stop.current = undefined;
    setProgress(undefined);
    if (typeof result === 'string') setError(result);
    else setCloud(result);
  }, []);

  const openScene = useCallback(() => {
    if (!mostPoints) return;
    const loading = new AbortController();
    begin(() => loading.abort());
    loadScene(mostPoints, setProgress, loading.signal).then(
      result => { if (!loading.signal.aborted) finish(result); },
      (reason: Error) => { if (!loading.signal.aborted) finish(reason.message); },
    );
  }, [mostPoints, begin, finish]);

  const openFiles = useCallback((files: File[]) => {
    const surveys = files.filter(({ name }) => /\.la[sz]$/i.test(name));
    if (surveys.length === 0) {
      setError('Please choose LAS or LAZ files.');
      return;
    }
    const worker = new Worker(new URL('./cloud.worker.ts', import.meta.url), { type: 'module' });
    begin(() => worker.terminate());
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.kind === 'progress') {
        setProgress(data.share);
        return;
      }
      worker.terminate();
      finish(data.kind === 'cloud' ? data.cloud : data.message);
    };
    worker.onerror = () => {
      worker.terminate();
      finish('This file could not be read.');
    };
    worker.postMessage({ files: surveys.map(file => ({ name: file.name, blob: file })), mostPoints: mostPoints! } satisfies Request);
  }, [mostPoints, begin, finish]);

  useEffect(() => {
    openScene();
    return () => {
      stop.current?.();
      stop.current = undefined;
    };
  }, [openScene]);

  return { cloud, progress, error, openFiles, openScene };
}
