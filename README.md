# Ridgeline

Replay bike rides, motorcycle tours, runs, hikes, snowboard and ski days in 3D, on real terrain, in the light of the day you rode.

Open a GPX, TCX or FIT file, or connect Garmin, and Ridgeline finds the runs, lifts, climbs and laps, matches runs to pistes, and builds the landscape around the track. Files are read in the browser and stay there. Map servers see which area is loaded, not the track.

## On iPhone

Open the site in Safari, tap Share, then Add to Home Screen. It runs full screen and works offline for rides whose area you have already viewed. The installed app keeps its own ride list, separate from Safari.

The map fills the screen, and everything else steps back. One wheel moves through whatever is open: the minutes of a ride, the list of rides, the days of a season, the sun over a mountain, the length of a route, the directions of the compass. On a phone it is a slim strip at the bottom and comes up as a large dial under the thumb; on the inner screen of an iPhone Duo in landscape it grows into the same dial from the side. Buttons and wheel fade while a ride plays; tap the map to bring them back.

The layout follows the window rather than the device. In wide windows, and on an iPhone Duo open or closed, the wheel and the buttons stand on the trailing edge, clear of the fold, and panels open beside the map. With an iPhone Duo folded on a table the map stands on the upper half and the wheel lies full size on the lower one. Safari reports the fold only with the feature flags **Device Posture API** and **Viewport Segments API** on (Settings, Apps, Safari, Advanced, Feature Flags). Without them the split view comes up whenever an open Duo is turned upright, and the table button at the top switches to the full map and back.

## Cameras

Map shows the whole ride; pinch or double-tap and it comes down to the rider, slowing the replay on the way. Follow keeps about 20 metres away, swinging from side to side and leaning into bends. Close rides along a few metres back. The track line can be switched off under Map look.

## Highlights, analysis and season

- **Highlights** finds the best moments of each ride: top speed, biggest climb or drop, steepest part, hardest five minutes, fastest lap. Tap one to jump there, or play them all as a reel.
- **Analysis** shows heart rate zones, power, best efforts, cadence and climbing speed, and turns on snow. Zones come from the Garmin file when it has them, else from a maximum you set. Turns are read from the GPS track, so quick ones are often missed.
- **Eight sports**, each with its own figure, movement, numbers, highlights and season page: bike, motorcycle, e-scooter, longboard, running, hiking, snowboard and ski. The sport comes from the file and can be corrected under Ride details, because watches save many rides as "Other".
- **Motorcycle tours** count bends, find the twistiest three kilometres and estimate the lean from speed and bend. **Runs** show pace, kilometre splits and the best 1, 5 and 10 km. **Longboard** days treat the drive back up as a break.
- **Hikes** show metres up and down, steps, breaks and the fastest kilometre. A cable car or chairlift taken on the way is recognised from the height change and left out of the distance and climbing. Files marked as hike, walk, mountaineering or snowshoeing count as hiking; a file without a sport does if it moves at walking pace.
- **Season** adds up all rides on the device, with records and places. A place opens as one 3D map with all its rides. Rides of the last year can be fetched from Garmin in one go.

All of this is computed in the browser. Tracks are read from storage one at a time.

## Photos

Add photos to a ride and they stand on the route where they were taken, come up during the replay and join the highlights. Place comes from the GPS and time stored in the picture; a camera clock that is off by an hour or two is corrected, and any photo can be moved by hand. JPEG, PNG, WebP and, where the browser can open it, HEIC. Two sizes of each picture are kept in this browser; the originals are not changed and nothing is uploaded.

## Videos

**Make a video** films the highlights or the whole route as an MP4 (9:16, 4:5 or 16:9; 15, 30 or 60 seconds; 4K on a computer), with title, numbers, photos and closing credits. Every frame is drawn and encoded on the device, waiting for the map to be sharp, so the result does not depend on how fast the device is. It needs a browser with H.264 WebCodecs, such as Safari 16.4 or later, or Chrome. There is no sound. `film.js` holds the MP4 writer and lettering, `photos.js` the photo reader and storage.

## Explore, terrain shading and planning

**Explore** (in the bar at the bottom, or on the welcome screen) opens any place in 3D without a ride: search for a peak, resort or town, type coordinates, or use your position, in today's landscape or in winter or summer. Drag to move, pinch to zoom and turn, two fingers up or down to tilt. Tap the ground for its height, steepness and direction.

**Terrain shading** (under Settings, on rides too) colours steepness from 30°, the direction a slope faces, flat spots or extreme ground, and adds contour lines. It is worked out from the terrain model on the graphics chip. The model smooths out short steep pitches and knows nothing about snow, so it is no basis for avalanche decisions.

**Plan a route** by tapping points. Between them the route follows paths (hiking, bike), pistes and lifts, or a straight line. Drag a point to move it, tap the line to add one in between. Length, height, time and gradient update as you go; times are estimates. A saved plan sits among the rides, can be flown, filmed, edited, synced and exported as GPX, and stays out of the season and the heatmap. A GPX route without times opens as a plan.

Paths come from the public [BRouter](https://brouter.de) server (with the FOSSGIS OSRM server as a reserve), which receives only the tapped points. Pistes and lifts are joined up on the device. Places are looked up with [Nominatim](https://nominatim.org), heights of single points with Open-Meteo.

**No loading screen:** while another ride or place loads, the current map stays in view and a small pill shows the progress; the new one fades in. For the next start the last map is kept as a picture on the device (`localStorage`, replaced with every ride) and shown until the live map is ready. Only a start without such a picture shows the start screen.

**Edit track** (ride details of a ski or snowboard day) cuts the start or the end off: turn the wheel to a moment and set it there, or extends the track: tap the map where you finished, and the way there follows the pistes and lifts of OpenStreetMap, open or closed. The added part is an estimate from your average speed that day and the speed of the day's lifts. It counts for metres, distance and runs, but not for speeds, records or segments, and is marked as added. The full recording is kept with the ride and can be brought back at any time.

**Open today** colours pistes and lifts in Explore by the resort's own report: open pistes in their colour, closed ones grey and dashed, lifts green or red. It covers Grindelwald, Wengen, First and Mürren ([Jungfrau Railways](https://www.jungfrau.ch/en-gb/jungfrau-ski-region/slope-report/)) and Kitzsteinhorn with Maiskogel ([Kitzsteinhorn](https://www.kitzsteinhorn.at/en/winter/information/ski-map-opening-times), through the resort's Intermaps live map). Conditions lists every lift and piste. The visitor's own browser reads the report, at most every five minutes while such a map is open, and does not store it. Shapes and numbers on the map come from OpenStreetMap; where the two cannot be matched with certainty, no status is shown. These are the feeds behind the resorts' websites, not public services: ask the resorts before offering this to others.

**Conditions** (in Explore) shows the next ten days for that mountain: new snow overnight and during the day, temperatures at two heights, gusts and freezing level, from Open-Meteo. In Europe it adds the avalanche danger level of the official warning service, collected through avalanche.report, with its problems, slopes and a link to the full bulletin. The level covers a region and does not replace the bulletin.

## Where I am

The arrow button shows your position on the 3D map, with the name and number of the run or lift under you, height, speed and, with a planned route, the way still to go. Tap it again to turn the map the way you face. Nothing of it is stored: no ride, no place. The area is opened around a point rounded to about a kilometre, so map and weather servers do not see the exact spot. It works while the app is open.

## Segments

**Segments** (under You or Sections) are stretches to time yourself on: a climb, a run, any piece cut from a ride. `segs.js` finds them in every ride by following the track point by point within 40 metres, so direction and detours count. Each one shows the best time, every attempt and how the latest compares, and any attempt can be put next to the best. Segments are part of the backup file and of sync.

## Your rides and seasons

**Rides** is the first place in the bar: turn the wheel to go through them by date, or open the full list. It shows a small 3D picture of every ride and can be filtered by sport. Each season stands in the list as a card with its totals: snow days by winter, everything else by year.

Tap a card for the **season overview**: how the season grows day by day against earlier ones, every day out with its runs, a calendar, averages, how fast or far you went, the runs and climbs you came back to, records, places and all its rides. The 3D pictures are taken on the device while a ride is open, or for all rides in one go, and are kept only there.

**Settings** (the gear under You) holds the map and light options, language, backup and sync, Garmin import, and the notes on data, accuracy and map credits.

Under Sections, runs and climbs can be sorted, and **Compare two** lays two of them over each other: speed along the way, time gap and numbers. The same run is also found on other days. The average speed of a run on snow counts from the moment you really start going down until you stop at the bottom. Walking over from the lift, buckling up, queueing and standing on the slope are left out; standing time on the way is shown on its own.

## Share cards

**Share card** (under Ride details, or on a season) makes a picture in 9:16, 4:5 or 1:1: the 3D scene, a poster, a contour map, your own photo, or a transparent sticker with only the line and the numbers. Drag to turn the view, choose the numbers, change the title. Seasons come as layered ridges, one per day, or as a grid of tracks. A card shows where you were, so mind routes that start at home.

## Heatmap

**Heatmap** (under You) lays every track of a region over a darkened landscape and lets the ground you cover most glow brightest. A stretch counts once per visit, lifts are left out, and the same road is drawn once however many tracks run along it. Filter by sport and year, switch region, or fly to your most travelled spot. It is computed on the device from the full tracks.

## Backup and sync

- **Backup file:** one ZIP with every ride, photo and setting as plain JSON and JPEG. Restoring adds what is missing and leaves the rest alone. The format is described in `docs/backup-format.md`, so another app can read it.
- **Sync:** through your own relay, between all devices that know the sync code. Rides, photos and settings are encrypted on the device (AES-256-GCM) before they leave it; the relay sees only the number, size and time of the pieces. If two devices change the same thing, the change that arrives last wins. Only what you remove is removed elsewhere, never something that is merely missing.
- **The code** is the only key. It is shown when sync is switched on and on any synced device. Lose the code and all devices, and the copy is unreadable; the backup file is the second safety net.

## Automatic import

Once switched on (Your rides, with Face ID), Ridgeline looks for new rides each time it opens or comes back to the front. The device signs in to the relay with its own non-exportable key, which can only read rides. New rides are stored with their landscape, weather and place names, so they open offline; the finest close-up detail still needs a connection. A web app cannot run while it is closed. See `garmin-relay/README.md`.

## Languages

English and Hungarian. The app follows the device's language; the switch is under About and on the welcome screen. `i18n.js` holds the texts, and `node tools/check-language.js` lists anything not translated.

## Seasons

The landscape follows the date of the ride. Spring climbs the mountains and autumn comes down them: fresh leaves and flowers, dry lowland grass in late summer, coloured woods, bare branches, and a snow line that moves through the year. The cyclist wears a long-sleeved top with bare legs, leg warmers and full gloves, or winter kit depending on the usual temperature for that date, hour and height. That is a typical year; the weather of the day comes on top.

## Weather

Cloud, light, rain, snowfall, wet roads, mist, fresh snow and the cyclist's kit follow the hourly weather history of the ride, from [Open-Meteo](https://open-meteo.com/). It gets the date and a position rounded to a tenth of a degree, never the track. The result is kept with the ride, so it is asked for once. Values are estimates for an area of several kilometres. Turn it off under Map and light.

## Lifts

Gondolas, tricable gondolas, funitels, cable cars, chairs (with or without bubbles), T-bars and platters each have their own towers, cables and cabins, and the rider sits, stands or is towed on the lift actually used. Kitzsteinhorn, Maiskogel, Grindelwald First and Kleine Scheidegg–Männlichen use a hand-checked list with real tower positions. Elsewhere the type comes from OpenStreetMap.

## Running it

It is a static site with no build step. Serve the folder with any web server, for example:

    python3 -m http.server

## Files

- `index.html`: page and interface
- `app.js`: WebGL2 renderer, camera and controls
- `dial.js`: the wheel in its five forms
- `core.js`: file import, ride analysis, base map
- `snow.js`: forecast, avalanche levels and the curves for comparing runs
- `card.js`: drawing of the share cards and season pictures
- `world.js`: streaming terrain and photos, houses, trees, shadows and the animated rider
- `lifts.js`: lift lists, towers, cables, cabins and chairs
- `figure.js`, `models/`: the riders, runner, hiker, bike, motorcycle, scooter and boards; `node tools/build-models.js` rebuilds the packed models
- `i18n.js`: languages
- `edit.js`: trimming and extending a snow track
- `live.js`: open lifts and pistes, matched to the map
- `segs.js`: cutting a segment and finding it in other rides
- `plan.js`: place search, path finding over pistes and lifts, height and time of a route, GPX
- `insight.js`: highlights, zones, power, turns and season totals
- `weather.js`: weather history of the ride
- `worker.js`, `geo.js`: background building of map squares, vector tile and height decoding, levelled roads and filled stream beds. One worker prepares the terrain, two to four build map squares
- `sw.js`, `manifest.webmanifest`, `icons/`: Home Screen app and offline use
- `sights.js`: landmarks around Normafa and János-hegy, modelled one by one
- `swiss.js`: measured shapes of 93 buildings around Grindelwald, First and the Jungfrau (swissBUILDINGS3D 3.0, © swisstopo), with roof colours read from the aerial photos
- `jungfrau.js`: decodes them and adds materials, windows and rope openings; also the First Cliff Walk and the Sphinx terrace
- `kitz.js`: the lift buildings of Kitzsteinhorn and Maiskogel, modelled one by one; it also sets the floor height at a few lift ends
- `garmin.js`, `garmin-relay/`: optional Garmin connection through your own private relay

If map tiles cannot be reached, the terrain is rebuilt from the altitude recorded in the file.

In Hungary the open terrain comes from radar and includes rooftops. `Geo.bare` takes them off in flat, built-up areas, so streets are level. Everywhere, the ground under a road is levelled from kerb to kerb with small banks either side, and in winter narrow stream beds that cross a piste are filled with snow; beds that run along a piste stay. Paved roads are drawn from the map's own lines, not from the photo.

Pistes are groomed: `groom` in `worker.js` takes the mapped lines and areas, evens out the ground under them, cuts runs that cross a steep face into the slope, and hands the ground shader the distance to the edge and the position across the run. The shader draws corduroy, machine lanes and the edge from that. Freeride routes and ungroomed runs stay wild. Boards at the start of a run and round signs along it carry its number, name and difficulty from OpenStreetMap; from above the numbers float over the runs.

## Data credits

- Live terrain: [Mapterhorn and its sources](https://mapterhorn.com/attribution)
- Live imagery: [EOxCloudless 2024](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024), non-commercial use; aerial photos by swisstopo (also swissBUILDINGS3D), [basemap.at](https://basemap.at/en) and, in Hungary, [Lechner Tudásközpont](https://lechnerkozpont.hu) 2015–2016 through the openstreetmap.hu community server
- Buildings, roads, water and woods: [OpenFreeMap](https://openfreemap.org) © [OpenMapTiles](https://www.openmaptiles.org/)
- Names, pistes, lifts and roads: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL
- Weather: [Open-Meteo](https://open-meteo.com/), CC BY 4.0, adapted; contains Copernicus Climate Change Service information
