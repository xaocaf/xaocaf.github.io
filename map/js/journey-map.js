// journey-map: the line-drawn country, the route, a pin that travels along it, and the
// name of every stop, which jumps to that stop's pack when clicked.
//
// it is driven by two numbers from the scroll position:
//   u, the journey position: 0 at the first stop, 1 at the second, 1.5 halfway between
//   depth: 0 at the start and the end, where the whole country lies flat, seen from
//          straight above; 1 during the journey, tilted and closer
// during the journey the camera never turns; it only moves and zooms:
//   "route":  the whole route in view, leaning a little toward the pin (desktop)
//   "follow": centred on the pin, close enough to see it travel (phone background)
// main tells it how much of the screen is covered by html (insets, one set for the
// journey and one for the flat start and end), and the map keeps its subject in the part
// that is left. it renders only while something still moves.

import * as THREE from "three";
import { SAMPLES, FG, DIM, buildCountry, buildRoute, routePoints, toWorld, SLAB } from "./map-geometry.js";

const FOV = 30;
const POLAR = 0.55; // the journey's viewing angle, radians from straight down
const FLAT = 0.002; // the start and end: straight down (not exactly 0, so "north" stays up)
const PIN = 0.5; // height of the "you are here" pin
const EAST_COAST = 10.3; // stops east of this longitude get their name on the right, out to sea

export function createJourneyMap(frame, { country, stops, reducedMotion, onSelect }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  frame.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(buildCountry(country));

  const points = routePoints(stops);
  const route = buildRoute(points);
  scene.add(route.ahead, route.travelled);

  const at = stops.map((s) => toWorld(s.lon, s.lat, SLAB + 0.012));
  const dotGeometry = new THREE.CircleGeometry(0.022, 24).rotateX(-Math.PI / 2);
  const dots = at.map((p) => {
    const dot = new THREE.Mesh(dotGeometry, new THREE.MeshBasicMaterial({ color: DIM }));
    dot.position.copy(p);
    scene.add(dot);
    return dot;
  });

  // the pin: a hairline standing on the route with a dot on top, and a ring at its foot
  const pin = new THREE.Group();
  pin.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, PIN, 0)]),
    new THREE.LineBasicMaterial({ color: FG })));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 8), new THREE.MeshBasicMaterial({ color: FG }));
  head.position.y = PIN;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.058, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: FG, side: THREE.DoubleSide }));
  pin.add(head, ring);
  scene.add(pin);

  // the stops' names: real buttons over the canvas, moved onto their dots every frame
  const layer = Object.assign(document.createElement("div"), { className: "map-labels" });
  frame.append(layer);
  const labels = stops.map((stop, i) => {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "map-label" });
    button.append(Object.assign(document.createElement("span"), { textContent: stop.name.toLowerCase() }));
    button.prefersEast = stop.lon > EAST_COAST;
    button.setAttribute("aria-label", `go to ${stop.name}, stop ${i + 1} of ${stops.length}`);
    button.addEventListener("click", () => onSelect(i));
    layer.append(button);
    return button;
  });

  // the route's footprint, which the "route" view always keeps in frame
  const box = new THREE.Box3().setFromPoints(points);
  const routeCenter = box.getCenter(new THREE.Vector3());
  const routeSize = box.getSize(new THREE.Vector3());

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  const look = { target: new THREE.Vector3(), distance: 10, polar: FLAT }; // where the camera is
  const goal = { target: new THREE.Vector3(), distance: 10, polar: FLAT }; // where it is heading
  const none = { top: 0, right: 0, bottom: 0, left: 0 };
  const view = { mode: "route", zoom: 0, depth: 0, insets: none, flatInsets: none };
  const offset = { x: 0, y: 0 };
  let u = 0; // shown position, eased toward `want`
  let want = 0;
  let size = { w: 1, h: 1 };
  let running = false;
  let first = true;
  let last = performance.now();
  let current = -1;
  const point = new THREE.Vector3();

  // the point on the route at position p
  function routeAt(p) {
    const f = Math.min(Math.max(p, 0), stops.length - 1) * SAMPLES;
    const i = Math.min(Math.floor(f), points.length - 2);
    return points[i].clone().lerp(points[i + 1], f - i);
  }

  // the free rectangle, as fractions of the canvas
  function free(ins) {
    const { top, right, bottom, left } = ins;
    return {
      w: Math.max(size.w - left - right, 80) / size.w,
      h: Math.max(size.h - top - bottom, 80) / size.h,
    };
  }

  // distance at which a box of half-extents (hx east-west, hz north-south) fills the free rectangle
  function fit(hx, hz, ins) {
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const f = free(ins);
    const tilt = Math.cos(POLAR) * 0.85 + 0.15; // a tilted map is shorter on screen than it is deep
    return Math.max((hz * tilt) / (t * f.h), hx / (t * camera.aspect * f.w));
  }

  // a stand-in camera for testing a view before the real camera moves there
  const probe = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  const routeChecks = [...at, ...points.filter((_, i) => i % 8 === 0)];
  // the whole country: every few points of its outline, plus the stops
  const countryChecks = [...at];
  for (const polygon of country.features[0].geometry.coordinates) {
    polygon[0].forEach(([lon, lat], i) => { if (i % 6 === 0) countryChecks.push(toWorld(lon, lat, SLAB)); });
  }
  const countryBox = new THREE.Box3().setFromPoints(countryChecks);
  const countryCenter = countryBox.getCenter(new THREE.Vector3());

  // pull back from `target` until every checkpoint sits inside the free rectangle,
  // with room for the names beside the dots
  function pullBackToFit(target, distance, polar, checks, ins) {
    const { top, right, bottom, left } = ins;
    probe.aspect = camera.aspect;
    probe.setViewOffset(size.w, size.h, (right - left) / 2, (bottom - top) / 2, size.w, size.h);
    const marginX = 90 / size.w; // a name is up to ~90px wide
    const marginY = 24 / size.h;
    const xMin = -1 + (2 * left) / size.w + marginX * 2;
    const xMax = 1 - (2 * right) / size.w - marginX * 2;
    const yMin = -1 + (2 * bottom) / size.h + marginY * 2;
    const yMax = 1 - (2 * top) / size.h - marginY * 2;
    for (let tries = 0; tries < 24; tries++) {
      probe.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(distance, polar, 0));
      probe.lookAt(target);
      probe.updateMatrixWorld();
      const inside = checks.every((q) => {
        point.copy(q).project(probe);
        return point.x >= xMin && point.x <= xMax && point.y >= yMin && point.y <= yMax;
      });
      if (inside) break;
      distance *= 1.07;
    }
    return distance;
  }

  const smooth = (x) => x * x * (3 - 2 * x);
  const mix = (a, b, t) => ({
    top: a.top + (b.top - a.top) * t, right: a.right + (b.right - a.right) * t,
    bottom: a.bottom + (b.bottom - a.bottom) * t, left: a.left + (b.left - a.left) * t,
  });

  // the journey view: tilted, following the pin or framing the route
  function journeyView() {
    const p = routeAt(want);
    const ins = view.insets;
    if (view.mode === "follow") return { target: p, distance: fit(0.9, 1.1, ins) };
    // the whole route always in view; "zoom" leans in toward the pin, never cropping the route
    const target = routeCenter.clone().lerp(p, 0.25 * view.zoom);
    const close = fit(routeSize.x / 2, routeSize.z / 2, ins) * (1 - 0.15 * view.zoom);
    return { target, distance: pullBackToFit(target, close, POLAR, routeChecks, ins) };
  }

  // the flat view: the whole country from straight above, fitted between the texts
  let flatCache = null;
  function flatView() {
    const key = JSON.stringify([size, view.flatInsets]);
    if (flatCache?.key !== key) {
      const ins = view.flatInsets;
      const start = fit((countryBox.max.x - countryBox.min.x) / 2, (countryBox.max.z - countryBox.min.z) / 2, ins) * 0.8;
      flatCache = { key, target: countryCenter, distance: pullBackToFit(countryCenter, start, FLAT, countryChecks, ins) };
    }
    return flatCache;
  }

  // blend the two by depth: the country tilts up and the camera closes in as you scroll
  function aim() {
    const d = smooth(Math.min(Math.max(view.depth, 0), 1));
    const a = flatView();
    const b = journeyView();
    goal.target.copy(a.target).lerp(b.target, d);
    goal.distance = Math.exp(Math.log(a.distance) + (Math.log(b.distance) - Math.log(a.distance)) * d);
    goal.polar = FLAT + (POLAR - FLAT) * d;
    goal.insets = mix(view.flatInsets, view.insets, d);
  }

  // stops close together (douira and chebba, tunis and sidi bou said) would print their names
  // on top of each other. place them one by one, top to bottom: the usual side first, then the
  // other side, then nudged down or up, keeping whichever spot overlaps nothing placed so far.
  // a name with no clear spot is left out (its dot stays), unless it is the current stop.
  // returns true when a name was measured for the first time, so the caller draws once more
  const LINE = 17; // a name's height on screen, with a little air
  function placeNames(spots, near) {
    const taken = [];
    let measured = false;
    const box = (s, east, dy) => {
      // measured once it has a width (a hidden name measures 0); a typical name until then
      if (!s.label.width && s.label.firstChild.offsetWidth) {
        s.label.width = s.label.firstChild.offsetWidth + 8;
        measured = true;
      }
      const w = s.label.width || 70;
      const left = east ? s.x + 8 : s.x - 8 - w;
      return { left, right: left + w, top: s.y + dy - LINE / 2, bottom: s.y + dy + LINE / 2 };
    };
    const clear = (b) => taken.every((t) => b.right < t.left || b.left > t.right || b.bottom < t.top || b.top > t.bottom);
    // the current stop first, so it always gets its best spot
    const order = spots.sort((a, b) => (b.i === near) - (a.i === near) || a.y - b.y);
    for (const s of order) {
      const pref = s.label.prefersEast;
      const tries = [[pref, 0], [!pref, 0], [pref, LINE], [!pref, LINE], [pref, -LINE], [!pref, -LINE], [pref, 2 * LINE], [!pref, 2 * LINE]];
      const pick = tries.find((t) => clear(box(s, ...t)));
      if (!pick && s.i !== near) {
        s.label.hidden = true;
        continue;
      }
      const [east, dy] = pick ?? tries[0];
      taken.push(box(s, east, dy));
      s.label.classList.toggle("east", east);
      s.label.style.setProperty("--dy", `${dy}px`);
    }
    return measured;
  }

  function frameLoop() {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    // exponential easing: smooth even when the scroll position jumps
    const k = reducedMotion || first ? 1 : 1 - Math.exp(-dt * 5);
    first = false;
    u += (want - u) * k;
    look.target.lerp(goal.target, k);
    look.distance += (goal.distance - look.distance) * k;
    look.polar += (goal.polar - look.polar) * k;

    // keep the subject in the free rectangle: shift the projection, never turn the camera
    const { top, right, bottom, left } = goal.insets;
    offset.x += ((right - left) / 2 - offset.x) * k;
    offset.y += ((bottom - top) / 2 - offset.y) * k;
    camera.setViewOffset(size.w, size.h, offset.x, offset.y, size.w, size.h);
    camera.position.copy(look.target).add(new THREE.Vector3().setFromSphericalCoords(look.distance, look.polar, 0));
    camera.lookAt(look.target);
    camera.updateMatrixWorld();

    // the route is drawn up to the pin; stops light up once reached
    route.travelled.geometry.setDrawRange(0, Math.max(1, Math.round(u * SAMPLES) + 1));
    dots.forEach((dot, i) => dot.material.color.setHex(i <= u + 0.02 ? FG : DIM));
    pin.position.copy(routeAt(u));
    renderer.render(scene, camera);

    // names follow their dots; the nearest stop is the current one
    const near = Math.round(u);
    const spots = labels.map((label, i) => {
      point.copy(at[i]).project(camera);
      const x = (point.x * 0.5 + 0.5) * size.w;
      const y = (-point.y * 0.5 + 0.5) * size.h;
      // names below the free band would sit under the stop's header and cards: leave them out
      const floor = size.h - (goal.insets?.bottom ?? 0) - 10; // a name is ~16px tall around its dot
      label.hidden = point.z > 1 || x < -40 || x > size.w + 40 || y < -20 || y > Math.min(size.h + 20, floor);
      label.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      if (near !== current) label.classList.toggle("current", i === near);
      return { label, x, y, i };
    });
    current = near;
    const remeasured = placeNames(spots.filter((s) => !s.label.hidden), near);

    const settled = !remeasured && Math.abs(want - u) < 0.0005 && look.target.distanceTo(goal.target) < 0.001 &&
      Math.abs(look.distance - goal.distance) < 0.001 && Math.abs(look.polar - goal.polar) < 0.0005 &&
      Math.abs(offset.x - (right - left) / 2) < 0.5 && Math.abs(offset.y - (bottom - top) / 2) < 0.5;
    if (settled) {
      running = false;
      renderer.setAnimationLoop(null);
    }
  }

  function wake() {
    if (running || document.hidden) return;
    running = true;
    last = performance.now();
    renderer.setAnimationLoop(frameLoop);
  }

  function resize() {
    size = { w: frame.clientWidth || 1, h: frame.clientHeight || 1 };
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    aim();
    wake();
  }

  new ResizeObserver(resize).observe(frame);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
  resize();

  return {
    // the journey position: 0 = first stop, stops.length - 1 = last
    setProgress(p) {
      if (p === want) return;
      want = p;
      aim();
      wake();
    },
    // mode: "route" or "follow"; zoom: 0 (whole route) to 1 (leaning in); depth: 0 (flat,
    // whole country) to 1 (the journey); insets and flatInsets in px
    setView({ mode = view.mode, zoom = view.zoom, depth = view.depth, insets = view.insets, flatInsets = view.flatInsets }) {
      const sides = ["top", "right", "bottom", "left"];
      const same = mode === view.mode && zoom === view.zoom && depth === view.depth &&
        sides.every((k) => insets[k] === view.insets[k] && flatInsets[k] === view.flatInsets[k]);
      if (same) return;
      Object.assign(view, { mode, zoom, depth, insets, flatInsets });
      aim();
      wake();
    },
  };
}
