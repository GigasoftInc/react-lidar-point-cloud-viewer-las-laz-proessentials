import { useEffect, useRef } from 'react';
import { Pe3do, type Pe3doChart, type Pe3doEnums } from 'proessentials-react';
import { moveCamera, type View } from './camera';
import type { Bounds, Cloud } from './cloud';
import { chartColor } from './colors';
import type { Place, Points, Section } from './points';
import { prepare, prepareMenu, setColors } from './prepare';
import { useTheme } from './theme';

interface Props {
  points: Points;
  bounds: Bounds;
  unit: Cloud['unit'];
  /** How much heights are stretched. With 1 they have the same scale as the ground. */
  stretch: number;
  /** 1 is the smallest point of the chart, smaller values make the scene larger instead. */
  pointSize: number;
  section: Section;
  onCreate: () => void;
}

/** The points in 3D. A drag turns them, the mouse wheel zooms, a drag with the shift key moves them. */
export function CloudChart({ points, bounds, unit, stretch, pointSize, section, onCreate }: Props) {
  const theme = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<Pe3doChart>(null);
  const enums = useRef<Pe3doEnums>(undefined);
  const view = useRef<View>(undefined);
  /** The points that the chart has already. Millions of them are copied again only when they are others. */
  const shown = useRef<Points>(undefined);

  function setView(Pe3do1: Pe3doChart, change: Partial<View>) {
    const before = view.current!;
    view.current = { ...before, ...change };
    moveCamera(Pe3do1, before, view.current);
  }

  useEffect(() => {
    // Before the chart draws itself in the new size.
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (chart.current && width && height) setView(chart.current, { shape: height / width });
    });
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);

  function show(Pe3do1: Pe3doChart) {
    const { west, east, south, north, low, high } = bounds;
    if (shown.current !== points) {
      shown.current = points;
      const { count, x, y, z, colors } = points;
      Pe3do1.PeData.Points = count;
      Pe3do1.PeData.X.CopyFrom(x, 1, count);
      // In the chart Y is the height, so north is Z.
      Pe3do1.PeData.Y.CopyFrom(z, 1, count);
      Pe3do1.PeData.Z.CopyFrom(y, 1, count);
      Pe3do1.PePlot.PointColors.fastCopyFromCount(colors, count);
      Pe3do1.PeFunction.Force3dxNewColors = true;
    }
    Pe3do1.PeFunction.Force3dxVerticeRebuild = true;

    const { Configure, Option } = Pe3do1.PeGrid;
    Configure.ManualMinX = west;
    Configure.ManualMaxX = east;
    Configure.ManualMinY = low;
    Configure.ManualMaxY = high;
    Configure.ManualMinZ = south;
    Configure.ManualMaxZ = north;
    const longest = Math.max(east - west, north - south);
    const size = 1 / pointSize, tall = (high - low) * stretch / longest;
    Option.GridAspectX = size * (east - west) / longest;
    Option.GridAspectY = size * tall;
    Option.GridAspectZ = size * (north - south) / longest;
    setView(Pe3do1, { size, tall });
    Pe3do1.PeString.XAxisLabel = `East (${unit})`;
    Pe3do1.PeString.YAxisLabel = `Height (${unit})`;
    Pe3do1.PeString.ZAxisLabel = `North (${unit})`;

    // The cross section stands in the cloud as a frame.
    const { StartPoly, AddPolyPoint, EndPolyLineMedium } = enums.current!.GraphAnnotationType;
    const { Graph } = Pe3do1.PeAnnotation;
    const { from, to } = section;
    [[from, low], [from, high], [to, high], [to, low]].forEach(([place, height], n) => {
      Graph.X[n] = (place as Place).x;
      Graph.Y[n] = height as number;
      Graph.Z[n] = (place as Place).y;
      Graph.Type[n] = n === 0 ? StartPoly : n < 3 ? AddPolyPoint : EndPolyLineMedium;
      Graph.Color[n] = chartColor(theme.section);
    });
    Pe3do1.PeFunction.Force3dxAnnotVerticeRebuild = true;
    setColors(Pe3do1, theme);
    Pe3do1.PeFunction.ReinitializeResetImage();
  }

  return (
    <div className="chart" ref={host}>
      <Pe3do
        ref={chart}
        className="chart"
        deps={[points, bounds, unit, stretch, pointSize, section, theme]}
        onInit={(Pe3do1, E, { width, height }) => {
          enums.current = E;
          shown.current = undefined;
          initialize(Pe3do1, E);
          // 0 for a square area, nearly 1 for a strip. A strip leaves more room around it, so the camera can stand closer.
          const sides = [bounds.east - bounds.west, bounds.north - bounds.south];
          const narrow = 1 - Math.min(...sides) / Math.max(...sides);
          Pe3do1.PePlot.Option.DxZoom = 0.3 + narrow;
          // Then the labels of the axes fit on both sides, also while the scene turns.
          Pe3do1.PePlot.Option.DxViewportX = 0.093 * narrow;
          view.current = { size: 1, tall: (bounds.high - bounds.low) * stretch / Math.max(...sides), shape: height / width };
          show(Pe3do1);
          onCreate();
        }}
        onUpdate={show}
      />
    </div>
  );
}

function initialize(Pe3do1: Pe3doChart, E: Pe3doEnums) {
  Pe3do1.PeConfigure.RenderEngine = E.RenderEngine.Direct3D;
  Pe3do1.PePlot.PolyMode = E.PolyMode.Scatter;
  Pe3do1.PePlot.Method = E.ThreeDGraphPlottingMethod.Zero; // points without lines
  prepare(Pe3do1, E);
  prepareMenu(Pe3do1, E, 'point-cloud');
  Pe3do1.PeData.NullDataValueZ = -9999999;
  Pe3do1.PeData.Subsets = 1;
  // The small diamond has six corners, a round dot would have fifteen. With millions of points that is the difference.
  Pe3do1.PePlot.SubsetPointTypes[0] = E.PointType.DiamondSolid;
  Pe3do1.PePlot.PointSize = E.PointSize.Micro;
  Pe3do1.PeColor.SubsetColors[0] = chartColor('#ffffff');
  Pe3do1.PeData.SkipRanging = true;
  const { Configure } = Pe3do1.PeGrid;
  Configure.ManualScaleControlX = Configure.ManualScaleControlY = Configure.ManualScaleControlZ = E.ManualScaleControl.MinMax;

  Pe3do1.PeAnnotation.Show = Pe3do1.PeAnnotation.Graph.Show = true;

  // Where the camera stands.
  const { Scrollbar } = Pe3do1.PeUserInterface;
  Scrollbar.ViewingHeight = 16;
  Scrollbar.DegreeOfRotation = 232;
  Pe3do1.PePlot.Option.DxViewportY = -0.03;
  Pe3do1.PePlot.Option.DxFitControlShape = false;
  Pe3do1.PePlot.Option.DxZoomMin = -16;
  Pe3do1.PePlot.Option.DxZoomMax = 20;
  Pe3do1.PePlot.Option.DxViewportPanFactor = 1.5;
  Scrollbar.HorzScrollBar = false;
  Scrollbar.VertScrollBar = false;
  Scrollbar.MouseDraggingX = true;
  Scrollbar.MouseDraggingY = true;
  Scrollbar.MouseWheelZoomFactor = 1.8;
  Scrollbar.MouseWheelZoomSmoothness = 4;
  Scrollbar.ScrollSmoothness = 3;
}
