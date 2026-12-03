// data: loads places and media and turns them into the journey: stops, north to south,
// each with its media in the order it was posted.

const idOf = (file) => file.split("/").pop().replace(/\.[^.]+$/, "");

// where the web files for one item live (built by scripts/make-thumbnails.mjs)
function toItem({ file, type, date, text }) {
  const id = idOf(file);
  const video = type === "video";
  return {
    id,
    type,
    date,
    text: text?.trim() || null, // the story's own words, verbatim
    thumb: `media/thumbs/${id}.webp`,
    card: video ? `media/posters/${id}.webp` : `media/cards/${id}.webp`,
    full: video ? `media/full/${id}.mp4` : `media/full/${id}.webp`,
    poster: video ? `media/posters/${id}.webp` : null,
  };
}

async function json(url) {
  // revalidate every time: a cached copy of an older media.json would ask for photos that were removed
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

// "11 photos, 4 videos", leaving out whichever is zero
export function describe(items) {
  const videos = items.filter((i) => i.type === "video").length;
  const photos = items.length - videos;
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  return [photos && count(photos, "photo", "photos"), videos && count(videos, "video", "videos")].filter(Boolean).join(", ");
}

// 36.80°N 10.18°E
export const coordinates = (stop) => `${stop.lat.toFixed(2)}°N ${stop.lon.toFixed(2)}°E`;

// stops with at least one item, north to south; media in posting order (file names sort by date)
export async function loadJourney() {
  const [locations, media] = await Promise.all([json("data/locations.json"), json("data/media.json")]);
  const stops = locations.map((loc) => ({ ...loc, items: [] }));
  const byId = new Map(stops.map((s) => [s.id, s]));

  for (const entry of media.items) {
    const stop = byId.get(entry.locationId);
    if (stop) stop.items.push(toItem(entry));
    else console.warn(`media ${entry.file} points at unknown place "${entry.locationId}"`);
  }
  return stops.filter((s) => s.items.length).sort((a, b) => b.lat - a.lat);
}

export const loadCountry = () => json("data/tunisia.geojson");
