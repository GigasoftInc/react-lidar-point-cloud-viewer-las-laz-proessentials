import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { Cloud } from './cloud';
import { ClassList } from './ClassList';
import { CloudChart } from './CloudChart';
import { colorPoints, type ColorBy, type Range } from './colors';
import { MapChart } from './MapChart';
import { createHistogram, cutPoints, lengthOf, selectPoints, usualRange, type Section } from './points';
import { RangeChart } from './RangeChart';
import { SectionChart } from './SectionChart';
import { THEMES, ThemeProvider } from './theme';
import { useCloud } from './useCloud';
import { useDrop } from './useDrop';
import { usePrint } from './usePrint';
import { useWebGpu } from './useWebGpu';

/** Points in the cross section. More of them would only cover each other. */
const MOST_IN_SECTION = 60_000;

const number = new Intl.NumberFormat('en-US');
const short = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export function App() {
  const mostPoints = useWebGpu();
  const { cloud, progress, error, openFiles, openScene } = useCloud(mostPoints);
  const [light, setLight] = useState(false);
  const { dragging, handlers } = useDrop(openFiles);
  usePrint();

  useEffect(() => { document.documentElement.dataset.theme = light ? 'light' : 'dark'; }, [light]);

  return (
    <ThemeProvider value={light ? THEMES.Light : THEMES.Dark}>
      <main {...handlers} data-dragging={dragging}>
        <header>
          <h1>React LiDAR Viewer with Charts</h1>
          <p>
            <a href="https://gigasoft.com/react-chart-library">React chart library by Gigasoft</a>
            <a href="https://github.com/GigasoftInc/react-lidar-point-cloud-viewer-las-laz-proessentials">Source on GitHub</a>
          </p>
          <div className="open">
            <label className="button">
              Open LAS or LAZ files
              <input
                type="file" multiple accept=".las,.laz" disabled={!mostPoints}
                onChange={event => {
                  openFiles([...event.target.files ?? []]);
                  event.target.value = '';
                }}
              />
            </label>
            {cloud && !cloud.section && <button onClick={openScene}>Golden Gate Bridge</button>}
            {progress !== undefined && <progress value={progress} aria-label="Reading the points" />}
          </div>
          <button aria-pressed={light} onClick={() => setLight(!light)}>Light theme</button>
        </header>
        {error && <p role="alert">{error}</p>}
        {mostPoints === 0
          ? <p className="notice" role="alert">This viewer draws with WebGPU, and this browser does not offer it. A current Chrome or Edge does.</p>
          : cloud
            ? <Viewer key={`${cloud.name} ${cloud.total}`} cloud={cloud} />
            : <p className="notice" role="status">Loading the Golden Gate Bridge{progress ? `, ${Math.round(progress * 100)} %` : ''}</p>}
      </main>
    </ThemeProvider>
  );
}

/** Four charts of one survey. They share the colors, the line of the cross section and the classes. */
function Viewer({ cloud }: { cloud: Cloud }) {
  const { bounds, unit } = cloud;
  const kinds = useMemo(() => countKinds(cloud.classes), [cloud]);
  const modes = (['Height', 'Intensity', 'Class', 'Echo', 'Photo'] as const).filter(by => (
    by === 'Photo' ? cloud.colors : by === 'Class' ? kinds.length > 1 : by === 'Echo' ? cloud.returns.some(echo => echo > 1) : true
  ));
  const [colorBy, setColorBy] = useState<ColorBy>('Height');
  const [ranges, setRanges] = useState<Partial<Record<ColorBy, Range>>>({});
  const [hidden, setHidden] = useState<ReadonlySet<number>>(new Set());
  const [share, setShare] = useState(100);
  const [stretch, setStretch] = useState(() => usualStretch(cloud));
  const [pointSize, setPointSize] = useState(0.3);
  const [section, setSection] = useState<Section>(() => cloud.section ?? usualSection(cloud));
  /** The line in the 3D view. It follows when the drag is over, because the graphics card then gets all points again. */
  const [frame, setFrame] = useState(section);
  const [along, setAlong] = useState<number>();
  const [charts, setCharts] = useState(0);
  const ready = () => setCharts(count => count + 1);

  const histogram = useMemo(() => createHistogram(colorBy === 'Intensity' ? cloud.intensity : cloud.z), [cloud, colorBy]);
  const range = ranges[colorBy] ?? usualRange(histogram);
  // The 3D view needs a moment for new values, the band and the sliders do not wait for it.
  const colorRange = useDeferredValue(useStable(range));
  const shownShare = useDeferredValue(share), shownStretch = useDeferredValue(stretch), shownPointSize = useDeferredValue(pointSize);
  const colors = useMemo(() => colorPoints(cloud, colorBy, colorRange), [cloud, colorBy, colorRange]);
  const points = useMemo(() => selectPoints(cloud, colors, hidden, shownShare / 100), [cloud, colors, hidden, shownShare]);
  const cut = useMemo(() => cutPoints(points, section, MOST_IN_SECTION), [points, section]);

  const length = lengthOf(section);
  const mark = along === undefined ? undefined : {
    x: section.from.x + (section.to.x - section.from.x) * along / length,
    y: section.from.y + (section.to.y - section.from.y) * along / length,
  };
  const longest = Math.max(bounds.east - bounds.west, bounds.north - bounds.south);
  const area = (bounds.east - bounds.west) * (bounds.north - bounds.south);

  return (
    <>
      <div className="controls">
        <div role="group" aria-label="Color">
          <span className="name">Color</span>
          {modes.map(by => <button key={by} aria-pressed={colorBy === by} onClick={() => setColorBy(by)}>{by}</button>)}
        </div>
        <label>
          <span>Heights x {stretch}</span>
          <input type="range" min="1" max="10" step="0.5" value={stretch} onChange={event => setStretch(event.target.valueAsNumber)} />
        </label>
        <label>
          <span>Points {number.format(points.count)}</span>
          <input type="range" min="10" max="100" step="10" value={share} onChange={event => setShare(event.target.valueAsNumber)} />
        </label>
        <label>
          <span>Point size {pointSize}</span>
          <input type="range" min="0.15" max="1.5" step="0.05" value={pointSize} onChange={event => setPointSize(event.target.valueAsNumber)} />
        </label>
        <label className="width">
          <span>Section {short.format(section.width)} {unit} wide</span>
          <input
            type="range" min={longest / 1000} max={longest / 20} step={longest / 1000} value={section.width}
            onChange={event => setSection({ ...section, width: event.target.valueAsNumber })}
          />
        </label>
      </div>
      <div className="viewer" data-charts={charts}>
        <figure className="cloud">
          <CloudChart points={points} bounds={bounds} unit={unit} stretch={shownStretch} pointSize={shownPointSize} section={frame} onCreate={ready} />
        </figure>
        <figure className="above">
          <figcaption>Map</figcaption>
          <MapChart points={points} bounds={bounds} unit={unit} section={section} onSection={setSection} onDone={() => setFrame(section)} mark={mark} onCreate={ready} />
        </figure>
        <figure className="values">
          <RangeChart
            histogram={histogram} label={colorBy === 'Intensity' ? 'Intensity' : `Height (${unit})`} colorBy={colorBy} range={range}
            onRange={changed => setRanges({ ...ranges, [colorBy]: changed })} onCreate={ready}
          />
          {kinds.length > 1 && <ClassList kinds={kinds} total={cloud.count} hidden={hidden} onHidden={setHidden} />}
        </figure>
        <figure className="section">
          <figcaption>Cross section, {number.format(Math.round(length))} {unit}</figcaption>
          <SectionChart cut={cut} length={length} unit={unit} onMark={setAlong} onCreate={ready} />
        </figure>
      </div>
      <footer>
        {cloud.name}: {number.format(cloud.total)} points{cloud.total > cloud.count && `, ${number.format(cloud.count)} of them here`}
        {', '}{number.format(Math.round(bounds.east - bounds.west))} x {number.format(Math.round(bounds.north - bounds.south))} {unit}
        {', '}{short.format(cloud.total / area)} per square {unit === 'm' ? 'meter' : 'foot'}, {cloud.format}{cloud.system && `, ${cloud.system}`}
      </footer>
    </>
  );
}

/** The same object as long as the values are the same. */
function useStable({ low, high }: Range) {
  return useMemo(() => ({ low, high }), [low, high]);
}

/** The classes in the survey, the most frequent first. */
function countKinds(classes: Uint8Array) {
  const counts = new Uint32Array(256);
  for (const kind of classes) counts[kind]++;
  return [...counts].map((count, id) => ({ id, count })).filter(({ count }) => count > 0).sort((a, b) => b.count - a.count);
}

/** Flat land gets higher, so that something is visible of it. */
function usualStretch({ bounds: { west, east, south, north, low, high } }: Cloud) {
  const share = (high - low) / Math.max(east - west, north - south);
  return share > 0.08 ? 1 : Math.min(Math.max(Math.round(0.12 / share * 2) / 2, 1), 10);
}

/** From west to east through the middle. */
function usualSection({ bounds: { west, east, south, north } }: Cloud): Section {
  const y = (south + north) / 2;
  return { from: { x: west, y }, to: { x: east, y }, width: Math.max(east - west, north - south) / 100 };
}
