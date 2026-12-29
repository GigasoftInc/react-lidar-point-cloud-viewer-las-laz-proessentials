import { useRef, useState, type PointerEvent } from 'react';
import { Pesgo, type PesgoChart, type PesgoEnums } from 'proessentials-react';
import type { Cloud } from './cloud';
import type { Cut, Place } from './points';
import { prepareFlat, setColors } from './prepare';
import { useTheme } from './theme';
import { useArea } from './useArea';

interface Props {
  cut: Cut;
  length: number;
  unit: Cloud['unit'];
  /** How far along the line the mouse is, undefined outside of the chart. */
  onMark: (along: number | undefined) => void;
  onCreate: () => void;
}

/** The points along the line, from A to B. A drag measures the distance and the height between two places. */
export function SectionChart({ cut, length, unit, onMark, onCreate }: Props) {
  const theme = useTheme();
  const chart = useRef<PesgoChart>(null);
  const { host, area, measure } = useArea(chart);
  const start = useRef<Place>(undefined);
  const [measured, setMeasured] = useState<{ cut: Cut; from: Place; to: Place }>();

  function show(Pesgo1: PesgoChart) {
    const { count, along, height, colors } = cut;
    let low = Infinity, high = -Infinity;
    for (const value of height) {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    if (count === 0) [low, high] = [0, 1];
    const space = Math.max((high - low) * 0.06, 0.5);
    Pesgo1.PeData.Points = Math.max(count, 1);
    if (count === 0) Pesgo1.PeData.X[0][0] = Pesgo1.PeData.Y[0][0] = -9999999;
    Pesgo1.PeData.X.CopyFrom(along, 1, count);
    Pesgo1.PeData.Y.CopyFrom(height, 1, count);
    Pesgo1.PePlot.PointColors.fastCopyFromCount(colors, count);
    const { Configure } = Pesgo1.PeGrid;
    Configure.ManualMinX = 0;
    Configure.ManualMaxX = length;
    Configure.ManualMinY = low - space;
    Configure.ManualMaxY = high + space;
    Pesgo1.PeString.XAxisLabel = `From A to B (${unit})`;
    Pesgo1.PeString.YAxisLabel = `Height (${unit})`;

    setColors(Pesgo1, theme);
    Pesgo1.PeFunction.ReinitializeResetImage();
    measure(Pesgo1);
  }

  /** The place of the mouse in the units of the axes. */
  function place(event: PointerEvent<HTMLDivElement>) {
    if (!chart.current) return undefined;
    const box = event.currentTarget.getBoundingClientRect();
    const at = { x: event.clientX - box.left, y: event.clientY - box.top };
    const { ConvPixelToGraph, GetRectGraph } = chart.current.PeFunction;
    if (!GetRectGraph().contains(at)) return undefined;
    const { graphX, graphY } = ConvPixelToGraph(at.x, at.y);
    return { x: graphX, y: graphY };
  }

  /** In pixels of the grid. */
  const at = ({ x, y }: Place) => ({ x: (x - area!.minX) / (area!.maxX - area!.minX) * area!.width, y: (area!.maxY - y) / (area!.maxY - area!.minY) * area!.height });
  // Another line has other points, so an old measurement says nothing there.
  const [from, to] = area && measured?.cut === cut ? [at(measured.from), at(measured.to)] : [];
  const line = from && to && { from, to, top: Math.min(from.y, to.y), bottom: Math.max(from.y, to.y), text: describe(measured!.from, measured!.to, unit) };
  return (
    <div
      className="cut" ref={host}
      onPointerDown={event => {
        if (event.button !== 0) return;
        // The chart itself does not get the drag, it would draw all its points again.
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = place(event);
        setMeasured(undefined);
      }}
      onPointerMove={event => {
        const now = place(event);
        onMark(now?.x);
        if (now && start.current && event.buttons & 1) setMeasured({ cut, from: start.current, to: now });
      }}
      onPointerLeave={() => onMark(undefined)}
    >
      <Pesgo
        ref={chart}
        className="chart"
        deps={[cut, length, unit, theme]}
        onInit={(Pesgo1, E) => {
          initialize(Pesgo1, E);
          show(Pesgo1);
          onCreate();
        }}
        onUpdate={show}
      />
      {area && line && (
        <svg style={{ left: area.left, top: area.top, width: area.width, height: area.height, color: theme.section }}>
          <line x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} strokeWidth="2" />
          <circle cx={line.from.x} cy={line.from.y} r="4" />
          <circle cx={line.to.x} cy={line.to.y} r="4" />
          <text x={(line.from.x + line.to.x) / 2} y={line.top > 24 ? line.top - 10 : line.bottom + 20} textAnchor="middle">{line.text}</text>
        </svg>
      )}
    </div>
  );
}

function describe(from: Place, to: Place, unit: string) {
  const across = Math.abs(to.x - from.x), up = to.y - from.y;
  return `${across.toFixed(1)} ${unit} across, ${up.toFixed(1)} ${unit} up, ${Math.hypot(across, up).toFixed(1)} ${unit} direct`;
}

function initialize(Pesgo1: PesgoChart, E: PesgoEnums) {
  Pesgo1.PeData.Subsets = 1;
  Pesgo1.PePlot.Method = E.SGraphPlottingMethod.Point;
  prepareFlat(Pesgo1, E, 'cross-section');
  Pesgo1.PePlot.SubsetPointTypes[0] = E.PointType.SquareSolid;
  Pesgo1.PePlot.PointSize = E.PointSize.Micro;
  Pesgo1.PeColor.PointBorderColor = 0x010101; // no border
  Pesgo1.PeData.Precision = E.DataPrecision.OneDecimal;
  // The tooltip shows distance and height.
  const { Cursor } = Pesgo1.PeUserInterface;
  Cursor.PromptTracking = true;
  Cursor.PromptStyle = E.CursorPromptStyle.XYValues;
  Cursor.PromptLocation = E.CursorPromptLocation.ToolTip;
}
