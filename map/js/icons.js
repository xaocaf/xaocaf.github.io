// icons: one hairline drawing per place, from what each is known for. drawn on a 48-unit
// grid with the map's own line (no fills, round ends), so they read as part of the same
// drawing. a place without its own icon gets a plain marker.

const ICONS = {
  // les aiguilles: sandstone needles standing in the sea west of the harbour
  tabarka: `
    <path d="M4 40q4-2.4 8 0t8 0t8 0t8 0t8 0"/>
    <path d="M11 39 14.5 17 17.5 39"/>
    <path d="M19.5 39 24.5 7 28.5 39"/>
    <path d="M30.5 39 34 22 37 39"/>`,

  // the studded arched doors of the village
  "sidi-bou-said": `
    <path d="M6 43h36"/>
    <path d="M13 43V21a11 11 0 0 1 22 0v22"/>
    <path d="M24 10v33"/>
    <circle cx="18.5" cy="25" r=".9"/><circle cx="29.5" cy="25" r=".9"/>
    <circle cx="18.5" cy="31" r=".9"/><circle cx="29.5" cy="31" r=".9"/>
    <circle cx="18.5" cy="37" r=".9"/><circle cx="29.5" cy="37" r=".9"/>`,

  // the clock tower on avenue habib bourguiba
  tunis: `
    <path d="M14 44h20"/>
    <path d="M19 44V15h10v29"/>
    <path d="M17.5 15 24 6l6.5 9"/>
    <circle cx="24" cy="21.5" r="3.2"/>
    <path d="M24 19.6v1.9l1.3.9"/>`,

  // the roman aqueduct that carried zaghouan's spring to carthage
  zaghouan: `
    <path d="M3 15h42"/>
    <path d="M3 19h42"/>
    <path d="M4 43V30a5 5 0 0 1 10 0v13"/>
    <path d="M14 43V30a5 5 0 0 1 10 0v13"/>
    <path d="M24 43V30a5 5 0 0 1 10 0v13"/>
    <path d="M34 43V30a5 5 0 0 1 10 0v13"/>`,

  // the kasbah, on the highest point of the town
  "el-kef": `
    <path d="M3 43c8-6 34-6 42 0"/>
    <path d="M11 38V24h26v14"/>
    <path d="M11 24v-3h3.25v3h3.25v-3h3.25v3h3.25v-3h3.25v3h3.25v-3h3.25v3h3.25v-3"/>
    <path d="M22 38v-5a2 2 0 0 1 4 0v5"/>`,

  // rush weaving: baskets and fish traps, still made by hand
  hergla: `
    <path d="M16 19c0-10 16-10 16 0"/>
    <path d="M10 19h28l-4 23H14z"/>
    <path d="M11.2 26h25.6M12.4 33h23.2M13.4 38h21.2"/>
    <path d="M18 19l1 23M24 19v23M30 19l-1 23"/>`,

  // the ribat: a long, low fortress wall with its round watchtower rising at one corner
  sousse: `
    <path d="M3 44h42"/>
    <path d="M5 44V30h25"/>
    <path d="M5 30v-3h3v3h3v-3h3v3h3v-3h3v3h3v-3h3v3"/>
    <path d="M30 44V10M40 44V10"/>
    <path d="M30 10a5 1.8 0 0 0 10 0a5 1.8 0 0 0-10 0"/>
    <path d="M34 20v3"/>
    <path d="M12 44v-6a3 3 0 0 1 6 0v6"/>`,

  // the great mosque's minaret, three square tiers
  kairouan: `
    <path d="M8 44h32"/>
    <path d="M14 44V23h20v21"/>
    <path d="M17 23v-9h14v9"/>
    <path d="M20 14V8h8v6"/>
    <path d="M21 8a3 3 0 0 1 6 0"/>
    <path d="M22 35v-4a2 2 0 0 1 4 0v4z"/>`,

  // skifa el kahla, the vaulted gate of the old fatimid city
  mahdia: `
    <path d="M5 43h38"/>
    <path d="M8 43V13h32v30"/>
    <path d="M14 13v30M34 13v30"/>
    <path d="M18 43V28a6 6 0 0 1 12 0v15"/>`,

  // the amphitheatre: an oval bowl over rows of arches
  "el-jem": `
    <path d="M4 21c6-7 34-7 40 0c-6 6-34 6-40 0z"/>
    <path d="M4 21v13c6 6 34 6 40 0V21"/>
    <path d="M9 36.5v-3a2 2 0 0 1 4 0v4.2M16 38v-4a2 2 0 0 1 4 0v4.6M23 38.6v-4a2 2 0 0 1 4 0v4M30 38.3v-4a2 2 0 0 1 4 0v3.8M37 37v-3a2 2 0 0 1 4 0v1.5"/>`,

  // the coast near chebba: sun, horizon, the sea coming in
  douira: `
    <circle cx="31" cy="16" r="4.5"/>
    <path d="M4 26h40"/>
    <path d="M6 32q4-2.4 8 0t8 0t8 0t8 0"/>
    <path d="M10 38q4-2.4 8 0t8 0t8 0"/>`,

  // borj khadija, the old tower and light at ras kaboudia
  chebba: `
    <path d="M3 43c6-4 12-3 17 0M28 43c5-3 11-4 17 0"/>
    <path d="M19.5 43l2.5-26h4l2.5 26"/>
    <path d="M21 17v-5h6v5"/>
    <path d="M21 12l3-3.5 3 3.5"/>
    <path d="M31 11l7-3M31 14h8M17 11l-7-3M17 14H9"/>`,

  // nabeul's pottery: a jar with a narrow neck and two loop handles
  nabeul: `
    <path d="M10 44h28"/>
    <path d="M20 8h8"/>
    <path d="M21 8v5c-6.5 3-9.5 8.5-9.5 15 0 6.5 3.5 11.5 6.5 16h12c3-4.5 6.5-9.5 6.5-16 0-6.5-3-12-9.5-15V8"/>
    <path d="M21 15c-3.6-.4-6 1.6-6 5.4M27 15c3.6-.4 6 1.6 6 5.4"/>
    <path d="M14.2 30h19.6"/>`,

  // tozeur: the oasis at the edge of the sahara, dunes, a palm and a low sun
  tozeur: `
    <circle cx="35.5" cy="13" r="4"/>
    <path d="M3 41c6-4.5 13-5.5 19-3 5 2 10 1.8 23-3.5"/>
    <path d="M14 44c5-2.6 11-3 16-1.4"/>
    <path d="M17 39.5c0-8 .6-15.5 2.6-22"/>
    <path d="M19.6 17.5c-3.2-3.2-7.5-3.4-11-1.2M19.6 17.5c-1.8-4.4-.8-8 2.4-10.2M19.6 17.5c3.4-3 7.8-3 11-.6M19.6 17.5c3.8.4 6.8 3.2 7.6 7M19.6 17.5c-3.6.6-6.4 3.4-7 7"/>`,

  // a domed menzel and a palm
  djerba: `
    <path d="M4 43h40"/>
    <path d="M7 43V31h17v12"/>
    <path d="M9.5 31a6 6 0 0 1 12 0"/>
    <path d="M13.5 43v-5a2 2 0 0 1 4 0v5"/>
    <path d="M35 43c0-8-1-16-4-22"/>
    <path d="M31 21c-4-3-8-2-11 2M31 21c-2-5 0-8 3-9M31 21c4-4 8-4 11-1M31 21c3 1 6 4 7 8"/>`,
};

// any place without its own drawing
const MARKER = `
  <path d="M24 42c-8-9-11-15-11-21a11 11 0 0 1 22 0c0 6-3 12-11 21z"/>
  <circle cx="24" cy="21" r="3"/>`;

export function placeIcon(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("class", "tc-icon");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = ICONS[id] ?? MARKER;
  return svg;
}
