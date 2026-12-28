# Backup format, version 1

For anyone who wants to read Ridgeline's data elsewhere, such as a future native app.

## The file

A ZIP file (UTF-8 names, stored or deflated entries).

- `ridgeline.json`: `{ format: "ridgeline-backup", version: 1, made, rides: [paths], photos: [...], settings }`
- `rides/<id>.json`: one ride each
- `photos/<id>.jpg` (longest side up to 2560 px) and `photos/<id>.small.jpg` (420 px)

### Ride

| Field | Meaning |
| --- | --- |
| `format`, `version` | `"ridgeline-ride"`, `1` |
| `id` | stable name: start time in milliseconds, a dash, number of points |
| `start` | ISO 8601, UTC |
| `name`, `title` | name in the recording; name to show, if different |
| `type`, `sport` | sport as recorded; sport chosen by hand: `bike moto scoot skate run foot snow ski` |
| `garminId`, `garminKm` | if it came from Garmin |
| `track` | equally long lists: `time` (seconds from start), `latitude`, `longitude` (degrees), `elevation` (m), and where recorded `heartRate`, `power`, `cadence`, `temperature` (°C, `null` = no reading) |
| `more` | derived or optional: `wx` weather, `zo` zones, `x` extra sensor channels present, `sum` season summary. Safe to ignore |

### Photo

`{ id, ride, at, ms, cam, w, h, by, file, small }`: `ride` is the ride's id, `at` the moment on the ride in milliseconds since 1970 (this places the photo), `ms` the time in the picture or `null`, `by` how it was placed (`gps`, `time`, `hand`).

### Settings

`{ hr, skip }`: maximum heart rate or `null`, and Garmin ids that were removed on purpose and should not be imported again.

## Sync

The relay stores numbered pieces. `GET /sync/list?since=N` gives `{ mark, bytes, items: [{ id, seq, size, gone }], more }`; `GET /sync/item/<id>` the bytes; `POST /sync/item/<id>?if=<seq known>` writes (409 if somebody else was faster), with `&gone=1` it deletes; `POST /sync/wipe` deletes all and changes `mark`.

- **Code:** 24 characters of `0-9 A-Z` without `I L O U` (120 random bits) and one check character.
- **Keys:** HKDF-SHA-256 over the 25 characters without dashes, salt `ridgeline-sync-1`; info `content` gives the AES-256-GCM key, info `names` the HMAC-SHA-256 key.
- **Names:** the first 32 characters of base64url(HMAC(`r:<ride id>`)), likewise `p:<photo id>` (data and small picture), `f:<photo id>` (large picture) and `prefs`. The piece `head` proves that a code fits.
- **Piece:** 12 bytes IV, then the ciphertext; the name is the additional data. Inside: one byte (1 = the rest is gzip), 4 bytes length (big endian), JSON, then the picture if there is one. The JSON holds `id`, `fp` (a fingerprint used to see changes) and `ride`, `photo` or `prefs` as above.
