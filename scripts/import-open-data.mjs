// Pulls real public date spots from data.gov.sg (Singapore Open Data Licence) and writes
// data/open-data-spots.json: hawker centres (NEA) and date-friendly historic sites (NHB),
// each with coordinates for the map. Re-run any time: npm run import:open-data
//
// We hand-pick which places to include (ALLOW below): the brief only recommends what the team
// has looked at, and NHB's list also has wartime sites that don't suit a date.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data/open-data-spots.json");

const DATASETS = {
  hawker: { id: "d_4a086da0a5553be1d89383cd90d07ecd", source: "NEA Hawker Centres, data.gov.sg" },
  historic: { id: "d_31e16b12809e66673e90d8b04fdee1b2", source: "NHB Historic Sites, data.gov.sg" },
};

/** Dataset NAME → how we show it. Tags are matched against both people's interests and date style. */
const HAWKERS = {
  "Maxwell Food Centre (Kim Hua Market)": { name: "Maxwell Food Centre", area: "Tanjong Pagar", tags: ["hawker food", "food", "local", "heritage"] },
  "Amoy Street Food Centre (Telok Ayer Food Centre)": { name: "Amoy Street Food Centre", area: "Telok Ayer", tags: ["hawker food", "food", "local"] },
  "Tiong Bahru Market": { name: "Tiong Bahru Market", area: "Tiong Bahru", tags: ["hawker food", "food", "local", "heritage", "old Singapore buildings", "photography"] },
  "Smith Street Blk 335 (Chinatown Complex Market)": { name: "Chinatown Complex Food Centre", area: "Chinatown", tags: ["hawker food", "food", "local", "heritage"] },
  "Old Airport Road Blk 51 (51 Old Airport Road Food Centre and Shopping Mall)": { name: "Old Airport Road Food Centre", area: "Dakota", tags: ["hawker food", "food", "local"] },
  "Buffalo Road Blk 665 (Tekka Centre/Zhu Jiao Market)": { name: "Tekka Centre", area: "Little India", tags: ["hawker food", "food", "local", "heritage", "indian food"] },
  "Geylang Serai Market": { name: "Geylang Serai Market", area: "Geylang Serai", tags: ["hawker food", "food", "local", "heritage", "malay food"] },
  "Newton Food Centre": { name: "Newton Food Centre", area: "Newton", tags: ["hawker food", "food", "local", "night"] },
  "East Coast Lagoon Food Village": { name: "East Coast Lagoon Food Village", area: "East Coast Park", tags: ["hawker food", "food", "local", "beach", "outdoors", "walk"] },
  "Tampines Street 11 Blk 137 (Tampines Round Market and Food Centre)": { name: "Tampines Round Market & Food Centre", area: "Tampines", tags: ["hawker food", "food", "local"] },
};

const HISTORIC = {
  "Queen Elizabeth Walk": { category: "heritage walk", area: "Esplanade Park", tags: ["walk", "waterfront", "heritage", "outdoors", "quiet"] },
  "Clifford Pier": { category: "heritage walk", area: "Marina Bay", tags: ["heritage", "architecture", "old Singapore buildings", "waterfront", "photography"] },
  "Victoria Memorial Hall": { category: "heritage walk", area: "Civic District", tags: ["heritage", "architecture", "old Singapore buildings", "arts", "theatre"] },
  "Custom House, Maxwell Road": { category: "heritage walk", area: "Tanjong Pagar", tags: ["heritage", "architecture", "old Singapore buildings"] },
  "Kallang Airport": { category: "heritage walk", area: "Kallang", tags: ["heritage", "architecture", "old Singapore buildings", "photography"] },
  "Fuk Tak Chi": { category: "heritage walk", area: "Telok Ayer", tags: ["heritage", "history", "museum", "old Singapore buildings"] },
  "Geylang Serai": { category: "heritage walk", area: "Geylang Serai", tags: ["heritage", "history", "culture", "food"] },
  "Katong Park": { category: "park walk", area: "Katong", tags: ["park", "outdoors", "walk", "heritage", "quiet"] },
  "MacRitchie Reservoir": { category: "nature walk", area: "MacRitchie", tags: ["nature", "outdoors", "walk", "hiking", "active"] },
  "Lower Peirce Reservoir": { category: "nature walk", area: "Upper Thomson", tags: ["nature", "outdoors", "walk", "hiking", "quiet"] },
};

async function download(id) {
  const meta = await fetch(`https://api-open.data.gov.sg/v1/public/api/datasets/${id}/poll-download`).then((r) => r.json());
  if (!meta?.data?.url) throw new Error(`data.gov.sg: no download URL for ${id}: ${JSON.stringify(meta).slice(0, 200)}`);
  return fetch(meta.data.url).then((r) => r.json());
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const firstSentence = (s = "") => (s.match(/^.*?[.!?](\s|$)/)?.[0] ?? s).trim().slice(0, 200);
const datasetPage = (id) => `https://data.gov.sg/datasets/${id}/view`;

const spots = [];
const missing = [];

const hawker = await download(DATASETS.hawker.id);
for (const [datasetName, pick] of Object.entries(HAWKERS)) {
  const f = hawker.features.find((x) => x.properties.NAME === datasetName);
  if (!f || !String(f.properties.STATUS).startsWith("Existing")) {
    missing.push(datasetName);
    continue;
  }
  const [lng, lat] = f.geometry.coordinates;
  const stalls = f.properties.NUMBER_OF_COOKED_FOOD_STALLS;
  spots.push({
    id: `hawker-${slug(pick.name)}`,
    name: pick.name,
    kind: "public",
    category: "hawker centre",
    area: pick.area,
    tags: pick.tags,
    dietary: ["mixed-stalls"],
    food: true,
    price: "$",
    url: datasetPage(DATASETS.hawker.id),
    verified: true,
    note: `${stalls ? `${stalls} cooked-food stalls. ` : ""}${f.properties.ADDRESS_MYENV ?? ""}`.trim(),
    lat,
    lng,
    source: DATASETS.hawker.source,
  });
}

const historic = await download(DATASETS.historic.id);
for (const [datasetName, pick] of Object.entries(HISTORIC)) {
  const f = historic.features.find((x) => x.properties.NAME === datasetName);
  if (!f) {
    missing.push(datasetName);
    continue;
  }
  const [lng, lat] = f.geometry.coordinates;
  spots.push({
    id: `heritage-${slug(datasetName)}`,
    name: datasetName,
    kind: "public",
    category: pick.category,
    area: pick.area,
    tags: pick.tags,
    dietary: [],
    food: false,
    price: "$",
    url: f.properties.HYPERLINK || datasetPage(DATASETS.historic.id),
    verified: true,
    note: firstSentence(f.properties.DESCRIPTION),
    lat,
    lng,
    source: DATASETS.historic.source,
  });
}

writeFileSync(OUT, `${JSON.stringify(spots, null, 2)}\n`);
console.log(`Wrote ${spots.length} spots to data/open-data-spots.json`);
if (missing.length) console.warn(`Not found or not open (check the names): ${missing.join("; ")}`);
