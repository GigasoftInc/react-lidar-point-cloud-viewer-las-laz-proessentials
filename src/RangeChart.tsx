import { useRef, type MouseEvent, type PointerEvent } from 'react';
import { Pesgo, type PesgoChart, type PesgoEnums } from 'proessentials-react';
import { chartColor, gradient, hasRamp, type ColorBy, type Range } from './colors';
import type { Histogram } from './points';
import { prepareFlat, setColors } from './prepare';
import { useTheme } from './theme';
import { useArea } from './useArea';

interface Props {
  histogram: Histogram;
  label: string;
  colorBy: ColorBy;
  range: Range;
  onRange: (range: Range) => void;
  onCreate: () => void;
}

/** How often each value occurs. The band has the values that get the colors: drag it, or one of its ends. */
export function RangeChart({ histogram, label, colorBy, range, onRange, onCreate }: Props) {
  const theme = useTheme();
  const chart = useRef<PesgoChart>(null);
  const { host, area, measure } = useArea(chart);
  const drag = useRef<{ part: 'middle' | 'low' | 'high'; x: number; range: Range }>(undefined);
  const { low: first, high: last } = histogram;
  const span = last - first;

  function show(Pesgo1: PesgoChart) {
    const { counts } = histogram;
    // Most points can lie at a few heights, like water, so the columns grow with the root.
    const columns = Float32Array.from(counts, count => Math.sqrt(count));
    Pesgo1.PeData.Points = counts.length;
    Pesgo1.PeData.X.CopyFrom(Float32Array.from(counts, (_, i) => first + (i + 0.5) / counts.length * span), 1, counts.length);
    Pesgo1.PeData.Y.CopyFrom(columns, 1, counts.length);
    const { Configure } = Pesgo1.PeGrid;
    Configure.ManualMinX = first;
    Configure.ManualMaxX = last;
    Configure.ManualMinY = 0;
    Configure.ManualMaxY = columns.reduce((a, b) => Math.max(a, b)) * 1.05;
    Pesgo1.PeString.XAxisLabel = label;
    Pesgo1.PeColor.SubsetColors[0] = chartColor(theme.area);
    setColors(Pesgo1, theme);
    Pesgo1.PeFunction.ReinitializeResetImage();
    measure(Pesgo1);
  }

  function start(part: 'middle' | 'low' | 'high') {
    return (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { part, x: event.clientX, range };
    };
  }

  function dragTo(event: PointerEvent<HTMLElement>) {
    if (!drag.current || !area || !(event.buttons & 1)) return;
    const { part, x, range: { low, high } } = drag.current;
    const by = (event.clientX - x) / area.width * span;
    const smallest = span / 100;
    if (part === 'low') onRange({ low: Math.min(Math.max(low + by, first), high - smallest), high });
    else if (part === 'high') onRange({ low, high: Math.max(Math.min(high + by, last), low + smallest) });
    else {
      const free = Math.min(Math.max(by, first - low), last - high);
      onRange({ low: low + free, high: high + free });
    }
  }

  /** The band lies above the chart, so it hands a right click on. */
  function openMenu(event: MouseEvent<HTMLElement>) {
    event.preventDefault();
    host.current!.querySelector('canvas')!.dispatchEvent(new globalThis.MouseEvent('contextmenu', event.nativeEvent));
  }

  const share = (value: number) => Math.min(Math.max((value - first) / span, 0), 1);
  return (
    <div className="range" ref={host}>
      <Pesgo
        ref={chart}
        className="chart"
        deps={[histogram, label, theme]}
        onInit={(Pesgo1, E) => {
          initialize(Pesgo1, E);
          show(Pesgo1);
          onCreate();
        }}
        onUpdate={show}
      />
      {area && hasRamp(colorBy) && (
        <div
          className="band"
          style={{ left: area.left + share(range.low) * area.width, top: area.top, width: Math.max(share(range.high) - share(range.low), 0.01) * area.width, height: area.height }}
          onPointerDown={start('middle')} onPointerMove={dragTo} onContextMenu={openMenu}
        >
          <span className="colors" style={{ background: gradient(colorBy) }} />
          <span className="end" onPointerDown={start('low')} onPointerMove={dragTo} />
          <span className="end" onPointerDown={start('high')} onPointerMove={dragTo} />
        </div>
      )}
    </div>
  );
}

function initialize(Pesgo1: PesgoChart, E: PesgoEnums) {
  Pesgo1.PeData.Subsets = 1;
  Pesgo1.PePlot.Method = E.SGraphPlottingMethod.Area;
  prepareFlat(Pesgo1, E, 'histogram');
  Pesgo1.PeGrid.Option.ShowYAxis = E.ShowAxis.Empty;
}
