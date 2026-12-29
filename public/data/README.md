# Golden Gate Bridge, survey from the air

`golden-gate-bridge.bin.gz` has 2,461,708 points, chosen from 33,921,517 points of ten files: one for each cube of 0.9 m, and of 0.45 m on the bridge.

## Source

U.S. Geological Survey, 3D Elevation Program (3DEP), lidar point cloud CA_SanFrancisco_B23, San Francisco, 2023. Public domain.

- Files: `USGS_LPC_CA_SanFrancisco_B23_*.laz`, 04500305 to 04500325 and 04550305 to 04550325
- Find and download surveys: https://apps.nationalmap.gov/lidar-explorer/

Data available from the U.S. Geological Survey. The USGS has not endorsed this project.

## Format

Packed with gzip. First the length of a text as a 32 bit number, then the text, JSON with the number of points, the bounds and the source. Then eight blocks with one byte for each point:

| block | content |
| --- | --- |
| 1, 2 | x, from the western to the eastern bound in 65,535 steps, low byte and high byte |
| 3, 4 | y, from south to north |
| 5, 6 | height |
| 7 | intensity, from 0 to 255 |
| 8 | class in the lower 5 bits, number of the echo in the upper 3 |

All numbers are little endian. `src/loadScene.ts` reads the file.
