#!/usr/bin/env python3
"""record-demo.py: a 9:16 video of a smooth scroll through the journey page, for a story.

    python3 brand/site/scripts/record-demo.py                       # needs the site served on :4330
    python3 brand/site/scripts/record-demo.py --url http://127.0.0.1:4321/map/ --out demo.mp4

it doesn't screen-record in real time (that drops frames). the page runs on a virtual clock:
for every frame the scroll moves one step, the page's animation clock advances exactly 1/30 s,
the map and the cards draw, and the frame is captured. so the video is an even 30 fps however
slow the machine is.

the page is shown at phone size (360x640 at 3x = 1080x1920), the real mobile layout. the scroll:
the intro held on the whole country, the tilt into the first stop, then for every stop a quick
flick through its pack and a slower travel to the next, and the outro, where the map lays the
whole route flat again. the speed changes smoothly throughout (no stop-and-go), and the video
ends with a 0.5 s fade to black. silent: pick the sound in instagram.

needs python playwright and a chromium (/usr/bin/chromium by default), and ffmpeg.
"""

import argparse
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

FPS = 30
HERE = Path(__file__).resolve().parent

ap = argparse.ArgumentParser()
ap.add_argument("--url", default="http://127.0.0.1:4330/map/")
ap.add_argument("--out", default=str(HERE.parent.parent / "content-demo" / "stories" / "journey-scroll-story.mp4"))
ap.add_argument("--chromium", default="/usr/bin/chromium")
ap.add_argument("--preview", action="store_true", help="every 6th frame only, to check the path quickly")
opts = ap.parse_args()

# timing, in seconds
HOLD_START = 1.0  # the whole country, flat, before anything moves
INTO_FIRST = 1.7  # intro -> first stop: the map tilts and closes in
PACK = 0.5  # a quick flick through each stop's pack
TRAVEL = 0.75  # the pin travels to the next stop
TO_OUTRO = 2.0  # last stop -> outro: the map lays flat again
HOLD_END = 1.4  # the whole route, flat, before the fade
FADE = 0.5

# a virtual clock: requestAnimationFrame and performance.now only move when the recorder says so
CLOCK = """
(() => {
  let now = 0, id = 0;
  const queue = [];
  performance.now = () => now;
  window.requestAnimationFrame = (cb) => { queue.push([++id, cb]); return id; };
  window.cancelAnimationFrame = (i) => { const k = queue.findIndex((e) => e[0] === i); if (k >= 0) queue.splice(k, 1); };
  // advance the clock, then run what was waiting; a second pass lets work scheduled by the
  // first (the deck reads the scroll, then the map draws) land in the same frame
  window.__tick = (ms) => {
    now += ms;
    for (let pass = 0; pass < 2; pass++) {
      const run = queue.splice(0);
      for (const [, cb] of run) cb(now);
    }
  };
})();
"""


def pchip(xs, ys):
    """a smooth, monotone curve through the keyframes: speed changes gently, never overshoots."""
    n = len(xs)
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])

    def f(x):
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        i = max(k for k in range(n - 1) if xs[k] <= x)
        t = (x - xs[i]) / h[i]
        h00, h10, h01, h11 = 2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t, -2 * t**3 + 3 * t**2, t**3 - t**2
        return h00 * ys[i] + h10 * h[i] * m[i] + h01 * ys[i + 1] + h11 * h[i] * m[i + 1]

    return f


def main():
    out = Path(opts.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    frames_dir = Path(tempfile.mkdtemp(prefix="journey-frames-"))
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=opts.chromium, args=[
                "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
                "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"])
            page = browser.new_page(viewport={"width": 360, "height": 640}, device_scale_factor=3, is_mobile=True, has_touch=True)
            page.add_init_script(CLOCK)
            page.goto(opts.url + ("&" if "?" in opts.url else "?") + "rec=" + str(int(time.time())))
            # polling on a timer: animation frames only run when the recorder ticks the clock
            page.wait_for_function("document.querySelectorAll('.stop').length > 0 && !!document.querySelector('canvas')", polling=100)
            page.evaluate("document.documentElement.style.scrollBehavior = 'auto'")
            for _ in range(20):  # let the map settle on its first view
                page.evaluate("window.__tick(1000 / 30)")

            # the page's own measurements: where each stop starts, where its pack ends
            m = page.evaluate("""() => {
              const vh = document.querySelector('.svh-probe').offsetHeight;
              const stops = [...document.querySelectorAll('.stop')].map((s) => s.offsetTop);
              const outro = document.getElementById('outro').offsetTop;
              return { vh, stops, outro, end: document.documentElement.scrollHeight - innerHeight };
            }""")
            vh, stops, end = m["vh"], m["stops"], m["end"]

            # keyframes (time, scroll): hold, tilt in, then pack / travel per stop, then the outro
            keys = [(0.0, 0.0), (HOLD_START, 0.0)]
            t = HOLD_START + INTO_FIRST
            keys.append((t, stops[0] + 1))
            for i, top in enumerate(stops):
                nxt = stops[i + 1] if i + 1 < len(stops) else m["outro"]
                pack_end = nxt - vh  # the last card is on top; next, the following stop rises
                t += PACK
                keys.append((t, max(pack_end, top + 1)))
                if i + 1 < len(stops):
                    t += TRAVEL
                    keys.append((t, nxt + 1))
            t += TO_OUTRO
            keys.append((t, end))
            t += HOLD_END
            keys.append((t, end))
            total = t + FADE
            scroll_at = pchip([k[0] for k in keys], [k[1] for k in keys])

            n_frames = int(round(total * FPS))
            step = 6 if opts.preview else 1
            print(f"{len(stops)} stops, {total:.1f} s, {n_frames} frames" + (" (preview: every 6th)" if opts.preview else ""))
            for f in range(0, n_frames, step):
                y = scroll_at(f / FPS)
                page.evaluate(f"window.scrollTo(0, {y:.2f}); window.dispatchEvent(new Event('scroll')); window.__tick({1000 * step / FPS})")
                # wait (in real time) for the pictures now on screen to have loaded
                page.wait_for_function("[...document.querySelectorAll('.card img[src]')].every((i) => i.complete)", timeout=5000, polling=50)
                page.screenshot(path=str(frames_dir / f"{f // step:05d}.jpg"), type="jpeg", quality=94)
                if f % (FPS * 2) == 0:
                    print(f"  {f / FPS:5.1f} s", flush=True)
            browser.close()

        fps = FPS // step if opts.preview else FPS
        fade_start = max(total - FADE, 0)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(fps), "-i", str(frames_dir / "%05d.jpg"),
                        "-vf", f"fade=t=out:st={fade_start:.2f}:d={FADE}", "-c:v", "libx264", "-preset", "slow", "-crf", "17",
                        "-pix_fmt", "yuv420p", "-r", str(FPS), "-movflags", "+faststart", "-an", str(out)], check=True)
        print(f"wrote {out}")
    finally:
        shutil.rmtree(frames_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
