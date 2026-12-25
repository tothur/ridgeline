# Ridgeline

Replay snowboard days and bike rides in 3D, on real terrain, in the light of the day you rode.

Open a GPX or TCX file and Ridgeline finds the runs, lifts, climbs and laps, matches runs to pistes, and builds the landscape around the track. Files are read in the browser and stay there. Map servers see which area is loaded, not the track.

## On iPhone

Open the site in Safari, tap Share, then Add to Home Screen. It runs full screen and works offline for the samples and for areas you have already viewed. The installed app keeps its own ride list, separate from Safari.

The layout follows the window rather than the device: a side rail and slim player on a small or landscape window, such as a closed iPhone Duo, and the run list beside the mountain on a wide one, such as an open iPhone Duo.

## Running it

It is a static site with no build step. Serve the folder with any web server, for example:

    python3 -m http.server

## Files

- `index.html`: page and interface
- `app.js`: WebGL2 renderer, camera and controls
- `core.js`: file import, ride analysis, map tiles
- `sw.js`, `manifest.webmanifest`, `icons/`: Home Screen app and offline use
- `data/`: two sample rides at Axamer Lizum; the pistes, lifts and roads are real, the rider is simulated

If map tiles cannot be reached, the terrain is rebuilt from the altitude recorded in the file.

## Data credits

- Live terrain: [Mapterhorn and its sources](https://mapterhorn.com/attribution)
- Live imagery: [EOxCloudless 2024](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024), non-commercial use; aerial photos by swisstopo and [basemap.at](https://basemap.at/en)
- Names, pistes, lifts and roads: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL
- Sample terrain: AW3D30 © JAXA, through MapLibre demo tiles
- Sample imagery: [Sentinel-2 cloudless](https://s2maps.eu) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0, relit and recoloured
