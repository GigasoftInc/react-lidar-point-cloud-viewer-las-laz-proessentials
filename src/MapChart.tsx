import { useMemo, useRef, type MouseEvent, type PointerEvent } from 'react';
import { Pesgo, type PesgoChart, type PesgoEnums } from 'proessentials-react';
import type { Bounds, Cloud } from './cloud';
import { chartColor } from './colors';
import type { Place, Points, Section } from './points';
import { prepareFlat, setColors } from './prepare';
import { useTheme } from './theme';
import { useArea } from './useArea';

/** The pictures that a chart can show as its background, by name. */
declare const PeImages: { registerNamed: (name: string, picture: OffscreenCanvas) => void };

const PICTURE = 'survey-from-above';
/** Pixels of the picture along its longer side. */
const LONGEST = 900;

interface Props {
  points: Points;
  bounds: Bounds;
  unit: Cloud['unit'];
  section: Section;
  onSection: (section: Section) => void;
  /** The drag is over. */
  onDone: () => void;
  /** The place under the mouse in the cross section. */
  mark?: Place;
  onCreate: () => void;
}

/** The survey from above, with the line of the cross section. Drag the line or one of its ends, or draw a new line. */
export function MapChart({ points, bounds, unit, section, onSection, onDone, mark, onCreate }: Props) {
  const theme = useTheme();
  const chart = useRef<PesgoChart>(null);
  const { host, area, measure } = useArea(chart, fit);
  const drag = useRef<{ part: 'from' | 'to' | 'line'; at: Place; section: Section }>(undefined);
  const { west, east, south, north } = bounds;
  // Large enough that hardly any cell stays without a point.
  const cell = Math.max(Math.max(east - west, north - south) / LONGEST, Math.sqrt((east - west) * (north - south) / points.count) * 1.4);
  const columns = Math.max(Math.ceil((east - west) / cell), 1), rows = Math.max(Math.ceil((north - south) / cell), 1);
  const picture = useMemo(() => paint(points, bounds, cell, columns, rows, chartColor(theme.background)), [points, bounds, cell, columns, rows, theme]);

  /** One meter gets the same length in both directions. */
  function fit(Pesgo1: PesgoChart) {
    const grid = Pesgo1.PeFunction.GetRectGraph();
    const wide = grid.right - grid.left, high = grid.bottom - grid.top;
    if (wide < 1 || high < 1) return;
    const perPixel = Math.max((east - west) / wide, (north - south) / high) * 1.02;
    const { Configure } = Pesgo1.PeGrid;
    const x = (west + east) / 2, y = (south + north) / 2;
    Configure.ManualMinX = x - wide * perPixel / 2;
    Configure.ManualMaxX = x + wide * perPixel / 2;
    Configure.ManualMinY = y - high * perPixel / 2;
    Configure.ManualMaxY = y + high * perPixel / 2;
    Pesgo1.PeFunction.ReinitializeResetImage();
  }

  function show(Pesgo1: PesgoChart) {
    PeImages.registerNamed(PICTURE, picture);
    const { Configure } = Pesgo1.PeGrid;
    Configure.GraphBmpMinX = west;
    Configure.GraphBmpMaxX = west + columns * cell;
    Configure.GraphBmpMinY = north - rows * cell;
    Configure.GraphBmpMaxY = north;
    Pesgo1.PeString.XAxisLabel = `East (${unit})`;
    Pesgo1.PeString.YAxisLabel = `North (${unit})`;
    setColors(Pesgo1, theme);
    Pesgo1.PeColor.GraphBackground = 0; // the picture is behind it
    Pesgo1.PeFunction.ReinitializeResetImage();
    fit(Pesgo1);
    measure(Pesgo1);
  }

  function place(event: PointerEvent): Place {
    const box = host.current!.getBoundingClientRect();
    const across = (event.clientX - box.left - area!.left) / area!.width, down = (event.clientY - box.top - area!.top) / area!.height;
    return { x: area!.minX + across * (area!.maxX - area!.minX), y: area!.maxY - down * (area!.maxY - area!.minY) };
  }

  function start(part: 'from' | 'to' | 'line' | 'new') {
    return (event: PointerEvent<SVGElement>) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
      if (part === 'new') event.currentTarget.setPointerCapture(event.pointerId);
      const at = place(event);
      drag.current = { part: part === 'new' ? 'to' : part, at, section: part === 'new' ? { ...section, from: at, to: at } : section };
    };
  }

  function move(event: PointerEvent) {
    if (!drag.current || !(event.buttons & 1)) return;
    const { part, at, section: before } = drag.current;
    const now = place(event);
    const inside = ({ x, y }: Place) => ({ x: Math.min(Math.max(x, west), east), y: Math.min(Math.max(y, south), north) });
    if (part !== 'line') {
      const next = { ...before, [part]: inside(now) };
      // A press without a drag is no line.
      if (Math.hypot(next.to.x - next.from.x, next.to.y - next.from.y) > cell * 8) onSection(next);
      return;
    }
    const x = now.x - at.x, y = now.y - at.y;
    onSection({ ...before, from: { x: before.from.x + x, y: before.from.y + y }, to: { x: before.to.x + x, y: before.to.y + y } });
  }

  function stop() {
    if (drag.current) onDone();
    drag.current = undefined;
  }

  /** The drawing lies above the chart, so it hands a right click on. */
  function openMenu(event: MouseEvent) {
    event.preventDefault();
    host.current!.querySelector('canvas')!.dispatchEvent(new globalThis.MouseEvent('contextmenu', event.nativeEvent));
  }

  const perPixel = area && (area.maxX - area.minX) / area.width;
  const at = ({ x, y }: Place) => ({ x: (x - area!.minX) / perPixel!, y: (area!.maxY - y) / perPixel! });
  return (
    <div className="map" ref={host}>
      <Pesgo
        ref={chart}
        className="chart"
        deps={[picture, bounds, unit, theme]}
        onInit={(Pesgo1, E) => {
          PeImages.registerNamed(PICTURE, picture);
          initialize(Pesgo1, E);
          show(Pesgo1);
          onCreate();
        }}
        onUpdate={show}
      />
      {area && perPixel && (
        <svg
          style={{ left: area.left, top: area.top, width: area.width, height: area.height, color: theme.section }}
          onPointerDown={start('new')} onPointerMove={move} onPointerUp={stop} onContextMenu={openMenu}
        >
          <Line from={at(section.from)} to={at(section.to)} width={Math.max(section.width / perPixel, 2)} className="strip" />
          <Line from={at(section.from)} to={at(section.to)} width={1.5} />
          <Line from={at(section.from)} to={at(section.to)} width={Math.max(section.width / perPixel, 16)} className="grip" onPointerDown={start('line')} />
          {(['from', 'to'] as const).map(end => (
            <g key={end} className="end" transform={`translate(${at(section[end]).x} ${at(section[end]).y})`} onPointerDown={start(end)}>
              <circle r="14" />
              <circle r="6" />
              <text x={at(section[end]).x > area.width - 24 ? -20 : 10} y="4">{end === 'from' ? 'A' : 'B'}</text>
            </g>
          ))}
          {mark && <circle className="mark" cx={at(mark).x} cy={at(mark).y} r="4" />}
        </svg>
      )}
    </div>
  );
}

function Line({ from, to, width, ...rest }: { from: Place; to: Place; width: number; className?: string; onPointerDown?: (event: PointerEvent<SVGElement>) => void }) {
  return <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} strokeWidth={width} {...rest} />;
}

/** One pixel for each cell of the ground, in the color of its highest point. */
function paint({ count, x, y, z, colors }: Points, { west, north }: Bounds, cell: number, columns: number, rows: number, background: number) {
  const canvas = new OffscreenCanvas(columns, rows);
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(columns, rows);
  const pixels = new Uint32Array(image.data.buffer).fill(background);
  const highest = new Float32Array(columns * rows).fill(-Infinity);
  for (let i = 0; i < count; i++) {
    const at = Math.min(Math.floor((north - y[i]) / cell), rows - 1) * columns + Math.min(Math.floor((x[i] - west) / cell), columns - 1);
    if (z[i] <= highest[at]) continue;
    highest[at] = z[i];
    pixels[at] = colors[i];
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function initialize(Pesgo1: PesgoChart, E: PesgoEnums) {
  Pesgo1.PeData.Subsets = 1;
  Pesgo1.PeData.Points = 1;
  Pesgo1.PeData.X[0][0] = Pesgo1.PeData.Y[0][0] = -9999999;
  Pesgo1.PePlot.Method = E.SGraphPlottingMethod.Point;
  prepareFlat(Pesgo1, E, 'map');
  Pesgo1.PeGrid.LineControl = E.GridLineControl.None;
  Pesgo1.PeConfigure.ImageAdjustTop = 40;
  // The picture is the background of the grid.
  Pesgo1.PeColor.BitmapGradientMode = true;
  Pesgo1.PeColor.DeskBmpStyle = E.BitmapStyle.NoBmp;
  Pesgo1.PeColor.DeskGradientStyle = E.GradientStyle.NoGradient;
  Pesgo1.PeColor.GraphGradientStyle = E.GradientStyle.Horizontal;
  Pesgo1.PeColor.GraphBmpAlways = true;
  Pesgo1.PeColor.GraphBmpFilename = PICTURE;
  Pesgo1.PeColor.GraphBmpStyle = E.BitmapStyle.BitBltZooming;
  Pesgo1.PeColor.GraphBmpOpacity = 100;
}
