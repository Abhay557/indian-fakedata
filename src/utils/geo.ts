/**
 * Geospatial Point Generator (v2.1.0, item 2)
 *
 * Every profile gets a `geo` block with an approximate latitude/longitude.
 * Points are drawn around the state capital anchor with an urban/rural
 * spread, clamped inside a generous state bounding box, so a point always
 * lands in its own state (district-level polygons are not bundled, and the
 * docs say so plainly).
 *
 * Runs on an isolated per-profile stream: zero impact on seeded output.
 */

import { gaussianSample } from '../core/sampler.js';
import type { GeoPoint, SeededRNG } from '../types.js';

interface StateGeo {
  /** [lat, lon] of the state capital (well-known anchor) */
  anchor: [number, number];
  /** Generous [minLat, maxLat, minLon, maxLon]; absent for tiny scattered UTs */
  bbox?: [number, number, number, number];
  /** Fixed spread override (km) for tiny UTs without a bbox */
  spreadKm?: { urban: number; rural: number };
}

// Anchors are state/UT capitals; bboxes are deliberately generous.
const STATE_GEO: Record<string, StateGeo> = {
  andhra_pradesh: { anchor: [16.51, 80.52], bbox: [12.6, 19.3, 76.7, 84.8] },
  arunachal_pradesh: { anchor: [27.08, 93.61], bbox: [26.6, 29.5, 91.5, 97.4] },
  assam: { anchor: [26.14, 91.74], bbox: [24.0, 28.1, 89.7, 96.1] },
  bihar: { anchor: [25.59, 85.14], bbox: [24.3, 27.6, 83.3, 88.3] },
  chhattisgarh: { anchor: [21.25, 81.63], bbox: [17.8, 24.1, 80.2, 84.4] },
  goa: { anchor: [15.49, 73.83], bbox: [14.8, 15.9, 73.7, 74.4] },
  gujarat: { anchor: [23.22, 72.65], bbox: [20.1, 24.8, 68.1, 74.6] },
  haryana: { anchor: [30.73, 76.78], bbox: [27.3, 31.0, 74.4, 77.4] },
  himachal_pradesh: { anchor: [31.1, 77.17], bbox: [30.2, 33.3, 75.4, 79.1] },
  jammu_kashmir: { anchor: [34.08, 74.8], bbox: [32.2, 37.1, 73.8, 80.4] },
  jharkhand: { anchor: [23.34, 85.31], bbox: [21.9, 25.4, 83.3, 87.9] },
  karnataka: { anchor: [12.97, 77.59], bbox: [11.6, 18.5, 74.0, 78.7] },
  kerala: { anchor: [8.52, 76.94], bbox: [8.1, 12.9, 74.5, 77.5] },
  madhya_pradesh: { anchor: [23.26, 77.41], bbox: [21.0, 27.0, 74.0, 83.0] },
  maharashtra: { anchor: [19.08, 72.88], bbox: [15.6, 22.2, 72.6, 81.0] },
  manipur: { anchor: [24.81, 93.94], bbox: [23.8, 25.7, 92.9, 94.8] },
  meghalaya: { anchor: [25.58, 91.89], bbox: [25.0, 26.2, 89.8, 92.8] },
  mizoram: { anchor: [23.73, 92.72], bbox: [21.9, 24.6, 92.2, 93.7] },
  nagaland: { anchor: [25.67, 94.11], bbox: [25.1, 27.0, 93.3, 95.2] },
  odisha: { anchor: [20.3, 85.83], bbox: [17.8, 22.6, 81.3, 87.6] },
  punjab: { anchor: [30.73, 76.78], bbox: [29.5, 32.6, 73.8, 77.0] },
  rajasthan: { anchor: [26.91, 75.79], bbox: [23.0, 30.3, 69.4, 78.3] },
  sikkim: { anchor: [27.34, 88.61], bbox: [27.0, 28.2, 88.0, 88.9] },
  tamil_nadu: { anchor: [13.08, 80.27], bbox: [8.0, 13.6, 76.1, 80.4] },
  telangana: { anchor: [17.39, 78.49], bbox: [15.8, 20.0, 77.1, 81.4] },
  tripura: { anchor: [23.83, 91.29], bbox: [22.9, 24.6, 90.8, 92.0] },
  uttar_pradesh: { anchor: [26.85, 80.95], bbox: [23.8, 31.0, 77.0, 84.8] },
  uttarakhand: { anchor: [30.32, 78.03], bbox: [28.7, 31.5, 77.5, 81.1] },
  west_bengal: { anchor: [22.57, 88.36], bbox: [21.5, 27.2, 85.8, 90.0] },
  delhi: { anchor: [28.61, 77.21], bbox: [28.4, 28.9, 76.8, 77.4] },
  chandigarh: { anchor: [30.73, 76.78], spreadKm: { urban: 2, rural: 4 } },
  puducherry: { anchor: [11.94, 79.83], spreadKm: { urban: 6, rural: 12 } },
  andaman_nicobar: { anchor: [11.62, 92.73], bbox: [6.7, 13.7, 92.2, 94.0] },
  dadra_nagar_haveli: { anchor: [20.27, 73.02], spreadKm: { urban: 4, rural: 8 } },
  daman_diu: { anchor: [20.42, 72.83], spreadKm: { urban: 5, rural: 10 } },
  lakshadweep: { anchor: [10.57, 72.64], spreadKm: { urban: 20, rural: 60 } },
};

/** India-wide fallback when the state id is unknown */
const FALLBACK: StateGeo = { anchor: [21.0, 78.0], bbox: [6.5, 37.5, 68.0, 97.5] };

/** Bounding box for a state id (null for tiny scattered UTs). Exported for tests. */
export function stateGeoBounds(stateId: string): [number, number, number, number] | null {
  return STATE_GEO[stateId]?.bbox ?? null;
}

/** Anchor point for a state id (capital). Exported for tests. */
export function stateGeoAnchor(stateId: string): [number, number] {
  return (STATE_GEO[stateId] ?? FALLBACK).anchor;
}

const round4 = (v: number) => Math.round(v * 10000) / 10000;

/** District HQ anchors [lat, lon] — pehle geo sirf state capital ke
 *  aas-paas banta tha, isliye Pune wala banda Mumbai ke paas dikhta tha.
 *  Key: stateId -> lowercased district name. Jahan anchor na ho, wahan
 *  district name se deterministic point state bbox ke andar banta hai,
 *  taaki ek district ke saare log ek hi ilaake me rahein. */
const DISTRICT_GEO: Record<string, Record<string, [number, number]>> = {
  maharashtra: {
    'mumbai city': [19.076, 72.877], 'mumbai suburban': [19.214, 72.952],
    thane: [19.218, 72.978], palghar: [19.695, 72.765], raigad: [18.64, 72.87],
    ratnagiri: [16.99, 73.3], sindhudurg: [16.21, 73.62], pune: [18.52, 73.856],
    satara: [17.68, 73.99], sangli: [16.85, 74.58], solapur: [17.66, 75.9],
    kolhapur: [16.7, 74.23], nashik: [19.99, 73.79], dhule: [20.9, 74.78],
    nandurbar: [21.37, 74.24], jalgaon: [21.0, 75.56], ahmednagar: [19.09, 74.74],
    beed: [18.98, 75.76], latur: [18.4, 76.56], dharashiv: [18.18, 75.24],
    nanded: [19.15, 77.31], parbhani: [19.26, 76.78], hingoli: [19.72, 77.15],
    'chhatrapati sambhajinagar': [19.876, 75.34], jalna: [19.83, 75.88],
    buldana: [20.53, 76.18], akola: [20.7, 77.0], washim: [20.11, 77.14],
    amravati: [20.93, 77.75], yavatmal: [20.39, 78.13], wardha: [20.74, 78.6],
    nagpur: [21.145, 79.088], bhandara: [21.16, 79.66], gondia: [21.46, 80.22],
    gadchiroli: [20.18, 80.0], chandrapur: [19.95, 79.3],
  },
  andhra_pradesh: {
    visakhapatnam: [17.69, 83.22], anakapalli: [17.69, 83.0],
    srikakulam: [18.3, 83.9], vizianagaram: [18.11, 83.4],
    'parvathipuram manyam': [18.76, 83.43], 'alluri sitharama raju': [18.03, 82.5],
    'east godavari': [17.0, 81.78], kakinada: [16.96, 82.24],
    'dr. b.r. ambedkar konaseema': [16.71, 82.08], 'west godavari': [16.54, 81.52],
    eluru: [16.71, 81.1], krishna: [16.18, 81.13], ntr: [16.51, 80.52],
    guntur: [16.3, 80.44], bapatla: [15.9, 80.47], palnadu: [16.12, 80.13],
    prakasam: [15.5, 80.05], 'sri potti sriramulu nellore': [14.44, 79.99],
    tirupati: [13.63, 79.42], chittoor: [13.22, 79.1], annamayya: [13.72, 78.75],
    'ysr kadapa': [14.47, 78.82], ananthapuramu: [14.68, 77.6],
    'sri sathya sai': [14.17, 77.81], kurnool: [15.83, 78.04], nandyal: [15.48, 78.48],
  },
  telangana: {
    hyderabad: [17.385, 78.486], 'medchal-malkajgiri': [17.55, 78.5],
    rangareddy: [17.4, 78.3], sangareddy: [17.61, 78.08], medak: [18.05, 78.26],
    nizamabad: [18.67, 78.09], kamareddy: [18.32, 78.34], adilabad: [19.67, 78.53],
    'kumuram bheem asifabad': [19.36, 79.35], nirmal: [19.1, 78.35],
    mancherial: [18.87, 79.44], karimnagar: [18.44, 79.13],
    'rajanna sircilla': [18.38, 78.98], peddapalli: [18.61, 79.47],
    jagtial: [18.8, 78.94], warangal: [17.97, 79.59], hanumakonda: [18.0, 79.58],
    jangaon: [17.72, 79.18], khammam: [17.25, 80.15],
    'bhadradri kothagudem': [17.55, 80.62], mahabubabad: [17.61, 79.85],
    'jayashankar bhupalpally': [18.2, 80.1], mulugu: [18.17, 79.93],
    nalgonda: [17.05, 79.27], suryapet: [17.14, 79.62],
    'yadadri bhuvanagiri': [17.57, 78.97], mahabubnagar: [16.74, 77.99],
    nagarkurnool: [16.52, 78.02], wanaparthy: [16.36, 78.06],
    narayanpet: [16.74, 77.5], 'jogulamba gadwal': [15.9, 77.8],
    vikarabad: [17.33, 77.9], siddipet: [18.1, 78.85],
  },
  karnataka: {
    'bengaluru urban': [12.97, 77.59], 'bengaluru rural': [13.34, 77.6],
    mysuru: [12.3, 76.62], 'dakshina kannada': [12.87, 74.85], udupi: [13.34, 74.75],
    dharwad: [15.46, 75.01], belagavi: [15.85, 74.5], kalaburagi: [17.33, 76.83],
    ballari: [15.14, 76.92],
  },
  tamil_nadu: {
    chennai: [13.08, 80.27], coimbatore: [11.02, 76.96], madurai: [9.93, 78.12],
    tiruchirappalli: [10.79, 78.7], salem: [11.66, 78.14],
    tirunelveli: [8.71, 77.76],
  },
  kerala: {
    thiruvananthapuram: [8.52, 76.94], ernakulam: [9.97, 76.29],
    kozhikode: [11.25, 75.78], thrissur: [10.53, 76.22],
  },
  west_bengal: {
    kolkata: [22.57, 88.36], howrah: [22.59, 88.31], darjeeling: [27.04, 88.26],
    jalpaiguri: [26.52, 88.73],
  },
  gujarat: {
    ahmedabad: [23.03, 72.58], surat: [21.17, 72.83], vadodara: [22.31, 73.18],
    rajkot: [22.3, 70.8], gandhinagar: [23.22, 72.65], jamnagar: [22.47, 70.07],
    bhavnagar: [21.77, 72.15],
  },
  rajasthan: {
    jaipur: [26.91, 75.79], jodhpur: [26.24, 73.0], udaipur: [24.59, 73.69],
    kota: [25.18, 75.84], ajmer: [26.45, 74.64], bikaner: [28.02, 73.31],
    alwar: [27.57, 76.6],
  },
  uttar_pradesh: {
    lucknow: [26.85, 80.95], 'kanpur nagar': [26.47, 80.33], agra: [27.18, 78.01],
    varanasi: [25.32, 82.99], prayagraj: [25.43, 81.85], meerut: [28.98, 77.7],
    ghaziabad: [28.67, 77.45], 'gautam buddha nagar': [28.57, 77.33],
    gorakhpur: [26.76, 83.37], bareilly: [28.36, 79.33], aligarh: [27.88, 78.08],
    moradabad: [28.98, 78.78], saharanpur: [29.97, 77.55], jhansi: [25.45, 78.57],
    mathura: [27.49, 77.7], ayodhya: [26.8, 82.2],
  },
  madhya_pradesh: {
    bhopal: [23.26, 77.41], indore: [22.72, 75.86], gwalior: [26.22, 78.18],
    jabalpur: [23.18, 79.99], ujjain: [23.18, 75.78],
  },
  bihar: {
    patna: [25.59, 85.14], gaya: [24.79, 85.0], muzaffarpur: [26.12, 85.39],
    bhagalpur: [25.24, 87.01],
  },
  jharkhand: {
    ranchi: [23.34, 85.31], 'east singhbhum': [22.8, 86.18], dhanbad: [23.8, 86.43],
    bokaro: [23.67, 86.15],
  },
  chhattisgarh: {
    raipur: [21.25, 81.63], bilaspur: [22.08, 82.15], durg: [21.19, 81.28],
  },
  goa: { 'north goa': [15.49, 73.83], 'south goa': [15.28, 73.96] },
  punjab: {
    ludhiana: [30.9, 75.85], amritsar: [31.63, 74.87], jalandhar: [31.33, 75.58],
    patiala: [30.34, 76.39], bathinda: [30.21, 74.95],
  },
  haryana: {
    gurugram: [28.46, 77.03], faridabad: [28.41, 77.31], ambala: [30.38, 76.78],
    hisar: [29.15, 75.72], karnal: [29.69, 76.99],
  },
  himachal_pradesh: { shimla: [31.1, 77.17] },
  jammu_kashmir: { srinagar: [34.08, 74.8], jammu: [32.73, 74.87] },
  odisha: {
    khordha: [20.3, 85.82], cuttack: [20.46, 85.88], puri: [19.81, 85.83],
  },
  assam: {
    'kamrup metropolitan': [26.14, 91.74], dibrugarh: [27.47, 94.91],
    cachar: [24.83, 92.78],
  },
  meghalaya: { 'east khasi hills': [25.578, 91.893] },
  mizoram: { aizawl: [23.73, 92.72] },
  nagaland: { kohima: [25.67, 94.11], dimapur: [25.91, 93.73] },
  manipur: { 'imphal west': [24.82, 93.94], 'imphal east': [24.82, 93.94] },
  tripura: { 'west tripura': [23.83, 91.29] },
  sikkim: { gangtok: [27.34, 88.61] },
  uttarakhand: {
    dehradun: [30.32, 78.03], haridwar: [29.95, 78.16], nainital: [29.39, 79.46],
  },
  delhi: { 'new delhi': [28.61, 77.21] },
};

/** District name se deterministic point (hash fractions inside the bbox). */
function districtFallbackAnchor(stateId: string, district: string, g: StateGeo): [number, number] {
  let h = 0x811c9dc5;
  const key = `${stateId}:${district.toLowerCase()}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const h2 = Math.imul(h ^ 0x9e3779b9, 0x01000193);
  const fracLat = ((h >>> 0) % 10000) / 10000;
  const fracLon = ((h2 >>> 0) % 10000) / 10000;
  if (g.bbox) {
    const [minLat, maxLat, minLon, maxLon] = g.bbox;
    const mLat = (maxLat - minLat) * 0.08;
    const mLon = (maxLon - minLon) * 0.08;
    return [
      minLat + mLat + fracLat * (maxLat - minLat - 2 * mLat),
      minLon + mLon + fracLon * (maxLon - minLon - 2 * mLon),
    ];
  }
  return g.anchor;
}

/**
 * Approximate point for a profile. With a district, the point clusters
 * around that district; without one it keeps the old capital-anchor
 * behaviour. Always clamped inside the state bounding box.
 */
export function generateGeo(
  stateId: string,
  areaType: 'urban' | 'rural',
  rng: SeededRNG,
  district?: string
): GeoPoint {
  const g = STATE_GEO[stateId] ?? FALLBACK;
  const districtAnchor = district
    ? DISTRICT_GEO[stateId]?.[district.toLowerCase()] ?? districtFallbackAnchor(stateId, district, g)
    : undefined;
  const [lat0, lon0] = districtAnchor ?? g.anchor;

  let sigmaKm: number;
  if (districtAnchor) {
    // District ke andar hi ghumao — state bhar ka spread nahi.
    sigmaKm = areaType === 'urban' ? 6 : 18;
  } else if (g.spreadKm) {
    sigmaKm = areaType === 'urban' ? g.spreadKm.urban : g.spreadKm.rural;
  } else if (g.bbox) {
    const [minLat, maxLat, minLon, maxLon] = g.bbox;
    const diagKm = Math.hypot((maxLat - minLat) * 111, (maxLon - minLon) * 111 * Math.cos((lat0 * Math.PI) / 180));
    sigmaKm = Math.max(2, diagKm / (areaType === 'urban' ? 20 : 6));
  } else {
    sigmaKm = areaType === 'urban' ? 4 : 15;
  }

  const lat = lat0 + gaussianSample(0, sigmaKm / 111, rng);
  const lon = lon0 + gaussianSample(0, sigmaKm / (111 * Math.cos((lat0 * Math.PI) / 180)), rng);

  if (g.bbox) {
    const [minLat, maxLat, minLon, maxLon] = g.bbox;
    return {
      latitude: round4(Math.min(maxLat, Math.max(minLat, lat))),
      longitude: round4(Math.min(maxLon, Math.max(minLon, lon))),
    };
  }
  return { latitude: round4(lat), longitude: round4(lon) };
}
