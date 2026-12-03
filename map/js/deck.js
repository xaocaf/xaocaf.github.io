// deck: the stops as packs of cards, dealt by the page's own scroll.
//
// each stop is a tall <section> whose stage sticks to the viewport. scrolling through the
// section deals its cards: the top card lifts away and the next one rises from the pack.
// nothing hijacks the scroll; the deck only reads the scroll position and draws from it,
// so momentum, the back gesture, keyboard scrolling and screen readers all keep working.
//
// with reduced motion (or `list: true`) the same markup is shown as a plain column.

import { coordinates, describe } from "./data.js";
import { placeIcon } from "./icons.js";

const STEP = 0.62; // scroll distance per card, as a share of the viewport height
const DEPTH = 3; // cards visible under the top one
const pad = (n) => String(n).padStart(2, "0");

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}

// one media card: the picture, and under it the story's own words (or its date)
function mediaCard(stop, item, i, onOpen) {
  const label = `${item.type === "video" ? "video" : "photo"} ${i + 1} of ${stop.items.length}, ${stop.name}`;
  const open = el("button", { className: "card-open", type: "button", tabIndex: -1 },
    el("img", { alt: item.text ?? "", decoding: "async", draggable: false }));
  open.setAttribute("aria-label", `open ${label}`);
  open.querySelector("img").dataset.src = item.card;
  open.addEventListener("click", () => onOpen(stop, i, open));
  const words = item.text
    ? el("p", { className: "card-text", textContent: item.text })
    : el("p", { className: "card-date", textContent: item.date ?? "" });
  const card = el("figure", { className: `card${item.type === "video" ? " is-video" : ""}` }, open, el("figcaption", {}, words));
  card.item = item;
  return card;
}

// the first card of each pack: where you are, a drawing of what the place is known for,
// and its name. every name is set at one size, chosen so the longest word of any stop
// fits a card: consistent from card to card, and nothing ever runs off the edge
const longestWord = (stops) => Math.max(6, ...stops.flatMap((s) => s.name.split(/\s+/).map((w) => w.length)));

function titleCard(stop, index, total, chars) {
  const name = stop.name.toLowerCase();
  const nameEl = el("p", { className: "tc-name", textContent: name });
  nameEl.style.setProperty("--chars", String(chars));
  return el("div", { className: "card title-card" },
    placeIcon(stop.id),
    el("p", { className: "tc-stop", textContent: `stop ${index + 1} of ${total}` }),
    nameEl,
    el("p", { className: "tc-meta", textContent: describe(stop.items) }),
    el("p", { className: "tc-coords", textContent: coordinates(stop) }));
}

export function createDeck(stops, { before, onOpen, onChange, list = false }) {
  const chars = longestWord(stops);
  const sections = stops.map((stop, index) => {
    const cards = [titleCard(stop, index, stops.length, chars), ...stop.items.map((item, i) => mediaCard(stop, item, i, onOpen))];
    const count = el("span", { className: "stop-count" });
    const bar = el("span", { className: "stop-bar" });
    const section = el("section", { className: "stop", id: `stop-${stop.id}` },
      el("div", { className: "stage" },
        // the progress line sits above the pack: the cards fanned below can never cover it
        el("header", { className: "stop-head" },
          el("div", { className: "stop-title" }, el("h2", { textContent: stop.name.toLowerCase() }), count),
          el("div", { className: "stop-progress", ariaHidden: "true" }, bar)),
        el("div", { className: "pack" }, ...cards)));
    section.setAttribute("aria-label", `${stop.name}, stop ${index + 1} of ${stops.length}`);
    before.before(section);
    return { stop, index, section, cards, count, bar, pos: -1, current: -1 };
  });

  let step = 1; // px of scroll per card
  let vh = 1; // the small viewport height (100svh), stable while mobile toolbars move
  let video = null; // the one playing video, if any
  let last = { stop: -2, card: -1 };

  const probe = el("div", { className: "svh-probe" });
  document.body.append(probe);

  function measure() {
    vh = probe.offsetHeight || window.innerHeight;
    step = Math.round(vh * STEP);
    for (const s of sections) {
      // the stage stays pinned while the pack is dealt, then scrolls away with the last card on top
      s.section.style.height = list ? "" : `${(s.cards.length - 1) * step + vh}px`;
    }
  }

  // load a card's picture once it is close to the top of its pack
  function load(card) {
    const img = card.querySelector("img[data-src]");
    if (img) {
      img.src = img.dataset.src;
      delete img.dataset.src;
    }
  }

  function playVideo(card) {
    if (video?.card === card) return;
    stopVideo();
    if (!card?.item || card.item.type !== "video") return;
    const v = el("video", { src: card.item.full, poster: card.item.poster, muted: true, playsInline: true, loop: true, autoplay: true });
    v.setAttribute("aria-hidden", "true");
    card.querySelector(".card-open").append(v);
    v.play()?.catch(() => {}); // blocked autoplay just leaves the poster
    video = { card, v };
  }
  function stopVideo() {
    if (!video) return;
    video.v.pause();
    video.v.remove();
    video = null;
  }

  // draw one pack at scroll position `pos` (0 = title card on top, 1 = first photo, ...)
  function deal(s, pos) {
    if (s.pos === pos) return;
    s.pos = pos;
    s.cards.forEach((card, k) => {
      const d = k - pos; // > 0: still in the pack, 0: on top, < 0: dealt
      let transform;
      let shade = 0;
      let visible = true;
      if (d <= -1) visible = false;
      else if (d <= 0) {
        const t = -d; // lifting away, up and slightly turned
        transform = `translate3d(0, ${(-t * 115).toFixed(2)}%, 0) rotate(${(-t * 5).toFixed(2)}deg)`;
      } else {
        const z = Math.min(d, DEPTH);
        visible = d < DEPTH + 1;
        transform = `translate3d(0, ${(z * 12).toFixed(1)}px, 0) scale(${(1 - z * 0.045).toFixed(4)})`;
        shade = Math.min(z * 0.22, 0.66);
      }
      card.style.visibility = visible ? "" : "hidden";
      if (visible) {
        card.style.transform = transform;
        card.style.setProperty("--shade", shade.toFixed(3));
        card.style.zIndex = String(500 - k);
      }
    });
  }

  function setCurrent(s, current) {
    if (s.current === current) return;
    s.current = current;
    const n = s.stop.items.length;
    // on the title card the card itself gives the counts; the header keeps room for the name
    s.count.textContent = current === 0 ? "" : `${current} of ${n}`;
    s.cards.forEach((card, k) => {
      const open = card.querySelector(".card-open");
      if (open) open.tabIndex = k === current ? 0 : -1; // only the top card is in the tab order
      if (k >= current - 1 && k <= current + DEPTH) load(card);
    });
  }

  function update() {
    let active = -1;
    const tops = sections.map((s) => s.section.getBoundingClientRect().top);
    tops.forEach((top, i) => { if (top <= 0.5) active = i; });

    for (const s of sections) {
      const top = tops[s.index];
      const visible = top < vh * 2 && top + s.section.offsetHeight > -vh;
      if (!visible) continue;
      if (list) {
        s.cards.forEach(load);
        continue;
      }
      const pos = Math.min(Math.max(-top / step, 0), s.cards.length - 1);
      deal(s, pos);
      setCurrent(s, Math.min(Math.floor(pos + 0.35), s.cards.length - 1));
      s.bar.style.transform = `scaleX(${(pos / Math.max(s.cards.length - 1, 1)).toFixed(4)})`;
    }

    // the journey position: which stop, plus how far the next one has come up the screen
    let u = 0;
    if (active >= 0) {
      const next = tops[active + 1];
      const travel = !list && next !== undefined && next < vh ? 1 - next / vh : 0;
      u = active + Math.min(Math.max(travel, 0), 1);
    }
    const s = sections[Math.max(active, 0)];
    const card = active < 0 ? -1 : list ? 0 : s.current;

    // only a settled top card plays its video
    if (!list && active >= 0 && Math.abs(s.pos - s.current) < 0.15) playVideo(s.cards[s.current]);
    else stopVideo();

    if (active !== last.stop || card !== last.card) {
      last = { stop: active, card };
      onChange({ u, stop: active, card, intro: active < 0 });
    } else onChange({ u, stop: active, card, intro: active < 0, quiet: true });
  }

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; update(); });
  };

  // scroll positions of every card, in page order: what the arrow keys step between
  function anchors() {
    const marks = [0];
    for (const s of sections) {
      const top = s.section.getBoundingClientRect().top + window.scrollY;
      s.cards.forEach((_, k) => marks.push(Math.round(top + k * step)));
    }
    return marks;
  }

  measure();
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", () => { measure(); schedule(); });
  update();

  return {
    update: schedule,
    // scroll so that card k of stop i is on top
    goTo(i, k = 0, smooth = true) {
      const s = sections[i];
      if (!s) return;
      const top = s.section.getBoundingClientRect().top + window.scrollY + (list ? 0 : Math.min(k, s.cards.length - 1) * step);
      // a long jump would flick through every pack on the way; land directly instead,
      // and let the map's own easing show the pin travelling there
      const far = Math.abs(top - window.scrollY) > vh * 3;
      window.scrollTo({ top: Math.ceil(top) + 1, behavior: smooth && !far ? "smooth" : "instant" });
    },
    // one card down or up
    step(dir, smooth = true) {
      const y = window.scrollY;
      const all = anchors();
      const target = dir > 0 ? all.find((a) => a > y + 4) : [...all].reverse().find((a) => a < y - 4);
      if (target !== undefined) window.scrollTo({ top: target + 1, behavior: smooth ? "smooth" : "instant" });
    },
    // the media card on top of stop i, for the keyboard's enter
    topCard(i) {
      const s = sections[i];
      return s?.cards[s.current]?.querySelector(".card-open") ?? null;
    },
    sections,
  };
}
