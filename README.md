# xaocaf.github.io

the site at [xaocaf.github.io](https://xaocaf.github.io): development work, project pages and photography.

## journey

`map/` is a journey through tunisia, north to south, told with photos and videos from instagram stories. scrolling is the journey: each stop is a pack of cards that the page's own scroll deals one by one, and a line-drawn map of the country follows along, drawing the route up to where you are. on phones the map sits in a corner (tap it for every stop); on desktop it takes the left half.

the home page teases it with a small svg of the same map and route, under Development. like the rest of the site there is no build step: three.js r186 loads as ES modules from jsdelivr through an import map, only on the journey page.

run it locally from the repo root (the page fetches its data, so it needs a server, not `file://`):

```
python3 -m http.server 4321
```

then open http://localhost:4321/map/. links like `map/#sousse/4` open on that card. add `?flat` to see the page without the map, as it looks when WebGL is missing. with reduced motion turned on, the packs become a plain column.

```
map/
  index.html            the page: intro, the stops (inserted by deck.js), outro, lightbox
  map.css               extends assets/css/style.css, same tokens
  data/
    locations.json      places: { id, name, lat, lon }
    media.json          media: { file, type, locationId, date, text }
    tunisia.geojson     country outline (geoBoundaries, CC BY 4.0)
  media/                generated, see below
    thumbs/  cards/  full/  posters/
  js/
    main.js             wires the deck to the map, the stops list and the address bar
    deck.js             the packs: sticky stages, cards dealt by scroll position
    journey-map.js      renderer and camera, driven by one number: the position on the route
    map-geometry.js     projection, the country as lines, the route's curves
    lightbox.js         one photo or video full screen
    data.js             stops north to south, media in posting order
scripts/
  make-thumbnails.mjs   builds map/media from the instagram dump (needs ffmpeg)
  make-teaser.mjs       draws the home page teaser into index.html
```

### add a place

add an entry to `map/data/locations.json`:

```json
{ "id": "tabarka", "name": "Tabarka", "lat": 36.9544, "lon": 8.7580 }
```

it becomes a stop, in its place north to south, as soon as one media item points at it.

### add a photo or a video

1. add an item to `map/data/media.json`. `file` is the path inside the dump's `media/` folder, and `text` is the story's own text, copied verbatim from the export (leave it out if there is none):

   ```json
   { "file": "stories/202405/18012345678901234.jpg", "type": "image", "locationId": "tabarka", "date": "2024-05", "text": "rainy" }
   ```

2. build its web files, then redraw the teaser:

   ```
   node scripts/make-thumbnails.mjs --src ../instagram-xaocaf-dump/media
   node scripts/make-teaser.mjs
   ```

   the first skips files that already exist (`--force` rebuilds them) and writes a 400px thumbnail, a 900px card, a 1600px image or a muted mp4, and a poster frame for videos. every output is re-encoded with all metadata removed, so no EXIF or GPS reaches the site. the 1600px files and videos load only full screen or on the top card.

the current `locationId`s in `media.json` are placeholders (see its `_todo`); only the sousse sign and the tunis clock towers are in the right place.

## license

the code (html, css, javascript) is MIT, see [`LICENSE`](LICENSE).

the photographs in `assets/fragments/` and `map/media/` are not covered by it. all rights reserved.
