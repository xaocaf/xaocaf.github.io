// map-geometry: tunisia as a line drawing in 3d, and the route through the stops.
// the projection and the route's curves match scripts/make-teaser.mjs, so the teaser on
// the home page and this map draw the same country and the same path.

import * as THREE from "three";

export const SLAB = 0.12; // thickness of the country, in scene units
const CENTER = { lon: 9.6, lat: 33.9 };
const KX = Math.cos((CENTER.lat * Math.PI) / 180); // equirectangular, true to scale at the center latitude
const BOW = 0.07; // how far each leg of the route curves away from a straight line
export const SAMPLES = 48; // points per leg of the route

const FG = 0xece7dc;
const DIM = 0x86816f;

// lon/lat to world: x east, y up, z south (north is -z), 1 unit per degree of latitude
export const toWorld = (lon, lat, height = 0) => new THREE.Vector3((lon - CENTER.lon) * KX, height, -(lat - CENTER.lat));

const ringsOf = (geometry) => (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates);
const ink = (opacity, color = FG) =>
  new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

// every ring of the outline as one LineSegments at a given height
function edges(country, height, material) {
  const positions = [];
  for (const polygon of ringsOf(country.features[0].geometry)) {
    for (const ring of polygon) {
      for (let i = 0; i < ring.length - 1; i++) {
        const a = toWorld(...ring[i], height);
        const b = toWorld(...ring[i + 1], height);
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.LineSegments(geometry, material);
}

// a black slab under the lines: it hides the far edges, which is what gives the drawing depth
function slab(country) {
  const shapes = [];
  for (const polygon of ringsOf(country.features[0].geometry)) {
    // shape space is (x, y) = (east, north); GeoJSON rings repeat their first point at the end
    const [outer, ...holes] = polygon.map((ring) =>
      ring.slice(0, -1).map(([lon, lat]) => new THREE.Vector2((lon - CENTER.lon) * KX, lat - CENTER.lat)));
    const shape = new THREE.Shape(outer);
    shape.holes = holes.map((h) => new THREE.Path(h));
    shapes.push(shape);
  }
  const geometry = new THREE.ExtrudeGeometry(shapes, { depth: SLAB, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2); // extrude upward; shape y (north) becomes -z
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: 0x000000 }));
}

export function buildCountry(country) {
  const group = new THREE.Group();
  group.add(slab(country));
  group.add(edges(country, SLAB + 0.002, ink(0.75))); // the coastline and borders, on top
  group.add(edges(country, 0, ink(0.14))); // the bottom edge, seen through the gaps: depth
  return group;
}

// the route: one quadratic curve per leg, bowing to alternate sides like a walked path.
// returns SAMPLES points per leg, so point index = progress * SAMPLES
export function routePoints(stops) {
  const at = stops.map((s) => toWorld(s.lon, s.lat, SLAB + 0.01));
  const points = [at[0]];
  for (let i = 1; i < at.length; i++) {
    const a = at[i - 1];
    const b = at[i];
    const bow = BOW * (i % 2 ? -1 : 1);
    // same control point as the teaser, which works in (east, south) svg space
    const control = new THREE.Vector3((a.x + b.x) / 2 - (b.z - a.z) * bow, a.y, (a.z + b.z) / 2 + (b.x - a.x) * bow);
    const curve = new THREE.QuadraticBezierCurve3(a, control, b);
    points.push(...curve.getPoints(SAMPLES).slice(1));
  }
  return points;
}

// the route twice: dotted and dim for the way ahead, bright for the way travelled
export function buildRoute(points) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const ahead = new THREE.Line(geometry, new THREE.LineDashedMaterial({
    color: DIM, dashSize: 0.03, gapSize: 0.07, transparent: true, opacity: 0.9, depthWrite: false,
  }));
  ahead.computeLineDistances();
  const travelled = new THREE.Line(geometry.clone(), ink(1));
  travelled.geometry.setDrawRange(0, 1);
  return { ahead, travelled };
}

export { FG, DIM };
