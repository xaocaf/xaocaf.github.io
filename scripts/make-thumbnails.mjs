#!/usr/bin/env node
// make-thumbnails.mjs: turn the raw media listed in map/data/media.json into web files.
//
//   node scripts/make-thumbnails.mjs --src <dump media folder> [--src <another>] [--force] [--prune]
//
// --prune deletes web files for items no longer in media.json.
//
// for every item it writes, keyed by the file's id (its name without extension):
//   map/media/thumbs/<id>.webp   400px wide, what the grid shows
//   map/media/cards/<id>.webp    900px wide, the cards in the journey's packs (images)
//   map/media/full/<id>.webp     1600px long edge, only loaded full screen (images)
//   map/media/full/<id>.mp4      720px, re-encoded small, audio and metadata dropped (videos)
//   map/media/posters/<id>.webp  a frame from the video, shown before it plays
//
// privacy: every output is re-encoded with all metadata dropped (-map_metadata -1),
// so EXIF, GPS and camera fields never reach the site. the only dependency is ffmpeg.

import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "map", "media");

const args = process.argv.slice(2);
// --src can be given more than once; each item's file is looked for in each, in order
// (the dump's media folder, and the picker folder for graded older stories: "graded/...")
const srcs = args.flatMap((a, i) => (a === "--src" && args[i + 1] ? [resolve(args[i + 1])] : []));
if (!srcs.length) {
  console.error("usage: node scripts/make-thumbnails.mjs --src <folder> [--src <folder>] [--force] [--prune]");
  process.exit(1);
}
const force = args.includes("--force");

const { items } = JSON.parse(readFileSync(join(root, "map", "data", "media.json"), "utf8"));
for (const dir of ["thumbs", "cards", "full", "posters"]) mkdirSync(join(out, dir), { recursive: true });

// common ffmpeg flags: quiet, overwrite, and no metadata of any kind in the output
const base = ["-nostdin", "-loglevel", "error", "-y"];
const strip = ["-map_metadata", "-1", "-map_chapters", "-1"];
const webp = (quality) => ["-c:v", "libwebp", "-quality", String(quality), "-frames:v", "1"];

function ffmpeg(input, extra, target) {
  if (!force && existsSync(target)) return Promise.resolve("skip");
  return run("ffmpeg", [...base, ...input, ...strip, ...extra, target]).then(() => "made");
}

async function image(file, id) {
  return Promise.all([
    ffmpeg(["-i", file], ["-vf", "scale=400:-2", ...webp(72)], join(out, "thumbs", `${id}.webp`)),
    ffmpeg(["-i", file], ["-vf", "scale='min(900,iw)':-2", ...webp(78)], join(out, "cards", `${id}.webp`)),
    ffmpeg(["-i", file], ["-vf", "scale='min(1600,iw)':'min(1600,ih)':force_original_aspect_ratio=decrease", ...webp(82)], join(out, "full", `${id}.webp`)),
  ]);
}

async function video(file, id) {
  // poster from half a second in: past any black first frame
  const frame = ["-ss", "0.5", "-i", file];
  return Promise.all([
    ffmpeg(frame, ["-vf", "scale=400:-2", ...webp(72)], join(out, "thumbs", `${id}.webp`)),
    ffmpeg(frame, ["-vf", "scale='min(1080,iw)':-2", ...webp(80)], join(out, "posters", `${id}.webp`)),
    // re-encoded for the web: instagram's files run at ~6 Mbps; this keeps them sharp at a fraction
    ffmpeg(["-i", file], ["-an", "-vf", "scale='min(720,iw)':-2", "-c:v", "libx264", "-preset", "slow", "-crf", "26",
      "-maxrate", "1800k", "-bufsize", "3600k", "-pix_fmt", "yuv420p", "-movflags", "+faststart"], join(out, "full", `${id}.mp4`)),
  ]);
}

// a small pool so ffmpeg runs a few files at a time
const queue = [...items];
let made = 0;
async function worker() {
  for (let item = queue.shift(); item; item = queue.shift()) {
    const file = srcs.map((s) => join(s, item.file)).find(existsSync) ?? join(srcs[0], item.file);
    const id = basename(item.file, extname(item.file));
    if (!existsSync(file)) { console.warn(`missing: ${item.file}`); continue; }
    const results = await (item.type === "video" ? video(file, id) : image(file, id));
    if (results.includes("made")) made++;
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
console.log(`${items.length} items, ${made} (re)built, output in ${out}`);

// --prune: remove web files whose item has left media.json
if (args.includes("--prune")) {
  const keep = new Set(items.map((i) => basename(i.file, extname(i.file))));
  let removed = 0;
  for (const dir of ["thumbs", "cards", "full", "posters"]) {
    for (const name of readdirSync(join(out, dir))) {
      if (!keep.has(basename(name, extname(name)))) {
        unlinkSync(join(out, dir, name));
        removed++;
      }
    }
  }
  console.log(`pruned ${removed} files no longer in the journey`);
}
