# React LiDAR Viewer for LAS and LAZ Point Clouds, with Charts

A LiDAR viewer in React and TypeScript that opens LAS and LAZ files in the browser. It shows 2.5 million points in 3D, a map from above, a cross section along any line, and a height histogram.
The charts are drawn by the C++ engine of ProEssentials on WebGPU.

**See this repo live now in your browser:**
**[LiDAR viewer online, LAS and LAZ](https://gigasoft.com/react-lidar-las-laz-viewer-live-demo/)**. Nothing to install, and your own files stay in your browser.

![React LiDAR viewer: point cloud of the Golden Gate Bridge in 3D, colored by height, a map with the line of the cross section, and the cross section with both towers and the cables](docs/React-LiDAR-Viewer-LAS-LAZ-Point-Cloud-Cross-Section-ProEssentials.jpg)

- [React chart library](https://gigasoft.com/react-chart-library), what the library does
- [proessentials-react on npm](https://www.npmjs.com/package/proessentials-react)
- [28 React chart examples](https://github.com/GigasoftInc/react-chart-examples-typescript-proessentials), one file each: line, bar, pie, contour, real-time, 3D
- [React 3D surface chart](https://github.com/GigasoftInc/react-3d-surface-chart-webgpu-proessentials), 1.8 million points on WebGPU, or your own picture
- [React 3D animation of DNA repair](https://github.com/GigasoftInc/react-3d-animation-molecular-modeling-visualization-dna-repair-proessentials), a molecular model with four enzymes at work
- [React real-time 3D surface](https://github.com/GigasoftInc/react-realtime-3d-surface-spectrogram-webgpu-proessentials), a ripple tank and a 3D spectrogram, all points new in every picture
- [React CT and MRI viewer](https://github.com/GigasoftInc/react-ct-mri-dicom-nifti-viewer-proessentials), opens DICOM and NIfTI
- [React 3D weather radar](https://github.com/GigasoftInc/react-nexrad-3d-weather-radar-viewer-proessentials), live NEXRAD scans, storms in 3D
- [React high performance chart](https://github.com/GigasoftInc/react-fastest-high-performance-chart-webgpu-proessentials), 100 million points, all new in every frame
- [React real-time heatmap](https://github.com/GigasoftInc/react-realtime-heatmap-spectrogram-proessentials), live audio spectrogram with microphone
- [React candlestick chart with trading signals](https://github.com/GigasoftInc/react-candlestick-chart-trading-signals-proessentials)
- [React 3D surface, heatmap and candlestick examples](https://github.com/GigasoftInc/proessentials-js-react-charts), a smaller start with four charts
- A LiDAR point cloud in C#, with 2.5 million points of Mount Tamalpais:
  [WPF](https://github.com/GigasoftInc/wpf-3d-lidar-point-cloud-computeshader-proessentials),
  [WinForms](https://github.com/GigasoftInc/winforms-3d-lidar-point-cloud-computeshader-proessentials),
  [WinUI](https://github.com/GigasoftInc/winui-3d-lidar-point-cloud-computeshader-proessentials)

---

## Run it

```
git clone https://github.com/GigasoftInc/react-lidar-point-cloud-viewer-las-laz-proessentials.git
cd react-lidar-point-cloud-viewer-las-laz-proessentials
npm install
npm start
```

Then open the address it prints, in a browser with WebGPU, such as a current Chrome or Edge. The survey of the Golden Gate Bridge is in the repo, 11 MB.

---

## Open your own LAS or LAZ files

Choose the files, or drop them on the page. Several files open as one survey, for example neighboring tiles.

| | |
| --- | --- |
| LAS | 1.0 to 1.4, point formats 0 to 8 and 10 |
| LAZ | Point formats 0 to 3 and 6 to 8, unpacked by [laz-perf](https://github.com/hobuinc/laz-perf) in a web worker |
| Large files | Up to 2.5 million points are shown, an even share of all. LAS files are read in parts, so they can be larger than the memory |
| Units | Meters and feet, and the name of the coordinate system, from the file |
| Left out | Points that are marked as noise or withheld, and stray points far above or below everything else |
| Not sent | The files stay on the computer |

A LAS file with 3.2 million points opens in about 1 second, two LAZ files with 3.7 million points in about 4 seconds. Measured in Chrome on a GeForce RTX 3090.

Free surveys of most of the United States: [USGS LidarExplorer](https://apps.nationalmap.gov/lidar-explorer/).

---

## The cross section

The line on the map is one object in React state. Every drag gives it a new value, `cutPoints` picks the points beside the line, and the chart draws up to 60,000 of them, each in its own color:

```tsx
const cut = useMemo(() => cutPoints(points, section, MOST_IN_SECTION), [points, section]);

<MapChart points={points} section={section} onSection={setSection} />
<SectionChart cut={cut} length={lengthOf(section)} unit={unit} />
```

A drag in the cross section measures between two places. In the picture above it says 1,281 m from tower to tower, the official main span of the bridge is 1,280 m (4,200 feet).

---

## 2.5 million points in 3D

The points are one series with one color for each point. They go into the chart as typed arrays, `src/CloudChart.tsx`:

```ts
Pe3do1.PePlot.PolyMode = E.PolyMode.Scatter;
Pe3do1.PePlot.SubsetPointTypes[0] = E.PointType.DiamondSolid;
Pe3do1.PePlot.PointSize = E.PointSize.Micro;

Pe3do1.PeData.Points = count;
Pe3do1.PeData.X.CopyFrom(x, 1, count);
Pe3do1.PeData.Y.CopyFrom(z, 1, count); // the height
Pe3do1.PeData.Z.CopyFrom(y, 1, count);
Pe3do1.PePlot.PointColors.fastCopyFromCount(colors, count);
Pe3do1.PeFunction.Force3dxVerticeRebuild = true;
Pe3do1.PeFunction.ReinitializeResetImage();
```

`DiamondSolid` has six corners for each point, a round dot has fifteen. The engine uses about 1 GB of memory for 2.5 million points. On a phone the viewer shows up to 1 million.

`Micro` is the smallest point of the chart. The slider for the point size goes further down: `src/camera.ts` makes the scene larger with `GridAspectX`, `GridAspectY` and `GridAspectZ`, and moves the camera back as far with `DxZoom`. The survey stays where it is, and only the points get finer.

---

## What is in it

| file | shows |
| --- | --- |
| `src/App.tsx` | The page and the shared state, the file to read first |
| `src/CloudChart.tsx`, `src/MapChart.tsx`, `src/SectionChart.tsx`, `src/RangeChart.tsx` | One component for each chart |
| `src/readLas.ts`, `src/openLaz.ts`, `src/unpack.ts` | The reader for LAS and LAZ |
| `src/cloud.worker.ts`, `src/useCloud.ts` | The web worker, and the hook that talks to it |
| `src/points.ts` | Classes, cross section and histogram, from typed arrays |
| `src/camera.ts` | The size of the points, and the camera in a new size of the window |
| `src/colors.ts`, `src/cloud.ts` | Colors by height, intensity, class, echo or photo, and the names of the classes |
| `src/useArea.ts` | Where the grid of a chart stands, for the line, the band and the measurement above it |
| `src/theme.tsx`, `src/prepare.ts`, `src/usePrint.ts` | Light and dark, the common look, printing |
| `src/loadScene.ts`, `public/data` | The Golden Gate Bridge |

It works with Strict Mode, with React 18 and 19, and with Next.js. In Next.js, load the page as a client component and set the path in `src/openLaz.ts` to your `node_modules`.

---

## Controls

| Input | Action |
| --- | --- |
| Drag the line, or A or B | Moves the cross section |
| Drag beside the line | Draws a new line |
| Drag in the cross section | Measures the distance across, the height and the direct way |
| Height, Intensity, Class, Echo, Photo | What the colors show. Photo is there when the file has colors |
| Band in the histogram | The values that get the colors, drag it or one of its ends |
| List of the classes | Shows and hides ground, vegetation, buildings, water and others |
| Heights | Stretches the heights, 1 is the real scale |
| Point size | From fine points, 0.15, to a closed surface, 1.5 |
| Drag in 3D | Turns the points, with the shift key it moves them |
| Mouse wheel in 3D | Zooms |
| Double click in 3D | Starts and stops a rotation |
| Right click on a chart | Export as PNG or JPG, print, titles |

---

## Data

Golden Gate Bridge: U.S. Geological Survey, 3D Elevation Program, San Francisco 2023, public domain. Details in [public/data](public/data/README.md).

## License

The chart engine of ProEssentials is free for commercial use under USD 250,000 annual revenue, see [PEJS-LICENSE.md](PEJS-LICENSE.md) and [gigasoft.com/license](https://gigasoft.com/license).
Above that it needs a license, perpetual and royalty free. `proessentials-react` is under the MIT license, laz-perf under the Apache License 2.0, see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
