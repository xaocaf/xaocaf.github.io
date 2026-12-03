// main: builds the journey. the deck (the packs) reads the scroll position and reports
// where you are; main passes that to the map and the address bar.

import { loadCountry, loadJourney } from "./data.js";
import { createDeck } from "./deck.js";
import { createLightbox } from "./lightbox.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const desktop = window.matchMedia("(min-width: 900px)"); // keep in step with map.css
const $ = (id) => document.getElementById(id);

// ?flat checks the no-WebGL path on any machine
function hasWebGL() {
  if (new URLSearchParams(location.search).has("flat")) return false;
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

// the nav is fixed; stages start below it
function trackNav() {
  const nav = document.querySelector("body > nav");
  const set = () => document.documentElement.style.setProperty("--nav-h", `${nav.offsetHeight}px`);
  new ResizeObserver(set).observe(nav);
  set();
}

async function start() {
  // the address already says where you were; don't let the browser restore a different spot
  history.scrollRestoration = "manual";
  trackNav();
  const stops = await loadJourney();
  const total = stops.reduce((n, s) => n + s.items.length, 0);
  $("intro-line").textContent =
    `from ${stops[0].name.toLowerCase()} to ${stops.at(-1).name.toLowerCase()}, ${stops.length} stops, ${total} photos and videos`;

  // lightbox over the current stop's media; stepping in it keeps the pack in step
  let openStop = 0;
  const lightbox = createLightbox({ onStep: (i) => deck.goTo(openStop, i + 1, false) });

  // the map is optional: everything else works without WebGL
  let map = null;
  if (hasWebGL()) {
    const [{ createJourneyMap }, country] = await Promise.all([import("./journey-map.js"), loadCountry()]);
    // the names on the map are the way to jump between stops
    map = createJourneyMap($("map-frame"), { country, stops, reducedMotion, onSelect: (i) => deck.goTo(i, 0, !reducedMotion) });
  } else {
    document.body.classList.add("no-map");
  }

  // where you are, written to the address bar so a refresh or a shared link comes back here
  let hashTimer;
  let restored = false; // leave the address alone until a deep link has been followed
  function remember(stop, card) {
    if (!restored) return;
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => {
      const hash = stop < 0 ? "" : `#${stops[stop].id}${card > 0 ? `/${card}` : ""}`;
      if (hash !== location.hash) history.replaceState(null, "", hash || location.pathname + location.search);
    }, 250);
  }

  // how the map frames itself, from the scroll position.
  // depth: 0 while the intro or the outro fills the screen (the whole country, flat, from
  // above), 1 once a stop is pinned (tilted and closer); in between it follows the scroll.
  // desktop: the whole route, leaning in a little during a stop.
  // phones: the map is the background, so it follows the pin in the band above the cards,
  // and at the start and end it fits between the words at the top and the bottom.
  const nav = document.querySelector("body > nav");
  const none = { top: 0, right: 0, bottom: 0, left: 0 };
  const clamp = (x) => Math.min(Math.max(x, 0), 1);

  // the space left between a section's top and bottom words, measured inside the section
  function between(section) {
    const box = section.getBoundingClientRect();
    const top = section.querySelector(".ends-top").getBoundingClientRect();
    const bottom = section.querySelector(".ends-bottom").getBoundingClientRect();
    return { top: top.bottom - box.top + 12, right: 0, bottom: box.bottom - bottom.top + 12, left: 0 };
  }

  function view() {
    const vh = window.innerHeight;
    const firstStop = document.querySelector(".stop");
    const enter = clamp(1 - firstStop.getBoundingClientRect().top / vh);
    const exit = clamp($("outro").getBoundingClientRect().top / vh);
    const depth = Math.min(enter, exit);
    if (desktop.matches) return { mode: "route", zoom: 1, depth, insets: none, flatInsets: none };
    const head = firstStop.querySelector(".stop-head");
    const cardsTop = head.offsetTop; // the stage is the head's offset parent
    return {
      mode: "follow",
      zoom: 0,
      depth,
      insets: { top: nav.offsetHeight, right: 0, bottom: Math.max(vh - cardsTop, 0), left: 0 },
      flatInsets: between(exit < enter ? $("outro") : $("intro")),
    };
  }

  const list = reducedMotion;
  if (list) document.body.classList.add("list");
  const hint = document.querySelector(".intro-hint");

  const deck = createDeck(stops, {
    before: $("outro"),
    list,
    onOpen(stop, i, from) {
      openStop = stops.indexOf(stop);
      lightbox.open(stop.items, i, from);
    },
    onChange({ u, stop, card, quiet }) {
      // "scroll to begin" has done its job once you scroll: gone within the first 12% of a screen
      hint.style.opacity = String(1 - Math.min(window.scrollY / (window.innerHeight * 0.12), 1));
      const outro = $("outro").getBoundingClientRect().top < window.innerHeight;
      if (map) {
        map.setProgress(outro ? stops.length - 1 : u);
        map.setView(view());
      }
      if (quiet) return;
      remember(stop, card);
    },
  });

  $("restart").addEventListener("click", (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
  });

  // keys: arrows step one card, enter opens the top card, escape closes what is open
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape") {
      if (lightbox.isOpen) lightbox.close();
      return;
    }
    if (lightbox.isOpen || list) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (typing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      deck.step(e.key === "ArrowDown" ? 1 : -1, !reducedMotion);
    }
  });

  // a link like map/#sousse/4 opens on that card
  const [id, card] = decodeURIComponent(location.hash.slice(1)).split("/");
  const at = stops.findIndex((s) => s.id === id);
  if (at >= 0) deck.goTo(at, Number(card) || 0, false);
  // from the next scroll on, the address follows you
  setTimeout(() => { restored = true; deck.update(); }, 300);
}

start().catch((err) => {
  console.error(err);
  $("intro-line").textContent = "the journey didn't load. reload the page to try again.";
});
