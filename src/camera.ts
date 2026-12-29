import type { Pe3doChart } from 'proessentials-react';

/** What decides how far away the camera stands. */
export interface View {
  /** The size of the scene. Micro is the smallest point, and in a scene of twice the size it looks half as large. */
  size: number;
  /** The height of the scene when its size is 1. */
  tall: number;
  /** The shape of the window, height divided by width. */
  shape: number;
}

/** The distance that the chart itself gives the camera, with DxZoom 0. */
function usualDistance(shape: number, tall: number) {
  return Math.max(5 * shape, 2 + 2 * tall);
}

/** Keeps what the user sees: in a larger scene the camera stands farther away, and the mouse moves it faster. */
export function moveCamera({ PePlot: { Option }, PeUserInterface: { Scrollbar } }: Pe3doChart, before: View, now: View) {
  const zoom = usualDistance(before.shape, before.tall)
    - (usualDistance(before.shape, before.tall * before.size) - Option.DxZoom) / before.size;
  Option.DxZoom = usualDistance(now.shape, now.tall * now.size) - (usualDistance(now.shape, now.tall) - zoom) * now.size;
  const grown = now.size / before.size;
  Option.DxZoomMin *= grown;
  Option.DxViewportX *= grown;
  Option.DxViewportY *= grown;
  Option.DxViewportPanFactor *= grown;
  Scrollbar.MouseWheelZoomFactor *= grown;
}
