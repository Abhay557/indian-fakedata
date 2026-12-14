/**
 * Identity Document & Contact Generator
 * 
 * Generates realistic Indian identity documents, phone numbers,
 * email addresses, and financial identifiers. All formats follow
 * real-world structural patterns (Aadhaar uses a valid Verhoeff checksum;
 * others mimic official layouts).
 */

import type { SeededRNG, BloodGroup, Gender } from '../types.js';
import { weightedSample, bernoulliSample, gaussianSample, uniformSample } from '../core/sampler.js';
import { getRegion, REGION_HEIGHT_OFFSET_CM } from './appearance.js';

// ─────────────────────────────────────────────────────────────
// Aadhaar Number (12-digit with Verhoeff checksum)
// ─────────────────────────────────────────────────────────────

// Verhoeff tables for checksum validation
const verhoeffD: number[][] = [
  [0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],
  [3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],
  [6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],
  [9,8,7,6,5,4,3,2,1,0]
];
const verhoeffP: number[][] = [
  [0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],
  [8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],
  [2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]
];
const verhoeffInv = [0,4,3,2,1,5,6,7,8,9];

function verhoeffChecksum(num: string): number {
  let c = 0;
  const digits = num.split('').reverse().map(Number);
  for (let i = 0; i < digits.length; i++) {
    c = verhoeffD[c][verhoeffP[(i + 1) % 8][digits[i]]];
  }
  return verhoeffInv[c];
}

/**
 * Generate a valid 12-digit Aadhaar number with Verhoeff checksum.
 * First digit is 2-9 (never 0 or 1).
 */
export function generateAadhaar(rng: SeededRNG): string {
  // Generate first 11 digits (first digit: 2-9)
  let digits = String(Math.floor(rng.next() * 8) + 2); // 2-9
  for (let i = 1; i < 11; i++) {
    digits += String(Math.floor(rng.next() * 10));
  }
  // Compute Verhoeff checksum for 12th digit
  const check = verhoeffChecksum(digits);
  return digits + check;
}

/**
 * Format Aadhaar with spaces: XXXX XXXX XXXX
 */
export function formatAadhaar(aadhaar: string): string {
  return `${aadhaar.slice(0, 4)} ${aadhaar.slice(4, 8)} ${aadhaar.slice(8, 12)}`;
}

// ─────────────────────────────────────────────────────────────
// PAN Number (ABCDE1234F format)
// ─────────────────────────────────────────────────────────────

/**
 * Generate a PAN number with the correct layout: AAAAA9999A.
 * - Chars 1-3: Random letters
 * - Char 4: Entity type (P = person)
 * - Char 5: First letter of the last name
 * - Chars 6-9: Random sequence number
 * - Char 10: Alphabetic character (chosen deterministically from the first
 *   9 characters so the number is self-consistent, but this is NOT the
 *   official Income Tax check-digit algorithm, which is not published)
 */
export function generatePAN(lastName: string, rng: SeededRNG): string {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const c1 = alpha[Math.floor(rng.next() * 26)];
  const c2 = alpha[Math.floor(rng.next() * 26)];
  const c3 = alpha[Math.floor(rng.next() * 26)];
  const entityType = 'P'; // Person
  const lastNameChar = (lastName.charAt(0) || 'A').toUpperCase();
  const num = String(Math.floor(rng.next() * 9999) + 1).padStart(4, '0');

  // Self-consistent (but unofficial) check character derived from the first 9 chars.
  const seed = `${c1}${c2}${c3}${entityType}${lastNameChar}${num}`;
  let sum = 0;
  for (let i = 0; i < seed.length; i++) {
    sum = (sum * 31 + seed.charCodeAt(i)) % 9973;
  }
  const checkChar = alpha[sum % 26];

  return `${c1}${c2}${c3}${entityType}${lastNameChar}${num}${checkChar}`;
}

// ─────────────────────────────────────────────────────────────
// Voter ID (EPIC Number)
// ─────────────────────────────────────────────────────────────

/**
 * Generate a Voter ID (EPIC-style) number.
 * Format: ABC1234567 (3 letters + 7 digits).
 * The 3-letter prefix is an informal per-state tag — not an official
 * Election Commission code, so generated numbers won't pass official checks.
 */
const stateVoterPrefixes: Record<string, string[]> = {
  andhra_pradesh: ['YAT', 'YSR', 'YAP'], arunachal_pradesh: ['SLA', 'SLI'],
  assam: ['BTX', 'JCH', 'KMJ'], bihar: ['BJI', 'BHP', 'BGP'],
  chhattisgarh: ['CGH', 'RGH'], delhi: ['DLI', 'NDL', 'SWD'],
  goa: ['GOA', 'NGO'], gujarat: ['GJN', 'GDN', 'SRT'],
  haryana: ['HRY', 'FBD', 'GGN'], himachal_pradesh: ['HMP', 'SML'],
  jammu_kashmir: ['JKD', 'JKS'], jharkhand: ['JHK', 'RNC'],
  karnataka: ['KRN', 'BLR', 'MYS'], kerala: ['KRL', 'TVM', 'KCH'],
  madhya_pradesh: ['MPH', 'BPL', 'IND'], maharashtra: ['MHR', 'MUM', 'PUN'],
  manipur: ['MNP'], meghalaya: ['MLY'], mizoram: ['MZR'],
  nagaland: ['NGL'], odisha: ['ODI', 'BBS'], punjab: ['PJB', 'LDH'],
  rajasthan: ['RJN', 'JPR', 'JDH'], sikkim: ['SKM'],
  tamil_nadu: ['TNJ', 'CHE', 'MDU'], telangana: ['TLG', 'HYD'],
  tripura: ['TRP'], uttar_pradesh: ['UPR', 'LKO', 'AGR'],
  uttarakhand: ['UTK', 'DDN'], west_bengal: ['WBN', 'KOL'],
  chandigarh: ['CHD'], puducherry: ['PDY'],
  andaman_nicobar: ['ANI'], dadra_nagar_haveli: ['DNH'],
  daman_diu: ['DMD'], lakshadweep: ['LKS']
};

export function generateVoterID(stateId: string, rng: SeededRNG): string {
  const prefixes = stateVoterPrefixes[stateId] ?? ['IND'];
  const prefix = uniformSample(prefixes, rng);
  let digits = '';
  for (let i = 0; i < 7; i++) {
    digits += String(Math.floor(rng.next() * 10));
  }
  return `${prefix}${digits}`;
}

// ─────────────────────────────────────────────────────────────
// Phone Number (10-digit with state-based operator prefix)
// ─────────────────────────────────────────────────────────────

// Mobile number prefixes by telecom circle (state).
// Only valid mobile series (first digit 6–9) are used; landline STD codes
// (e.g. 033, 194, 172) are excluded because they can never start a mobile number.
const stateMobilePrefixes: Record<string, string[]> = {
  andhra_pradesh: ['900', '901', '940', '944', '984', '903'],
  assam: ['700', '701', '860', '913'],
  bihar: ['702', '703', '862', '931', '959'],
  chhattisgarh: ['704', '770', '827'],
  delhi: ['880', '881', '882', '991', '995', '999', '706', '707'],
  goa: ['708', '832'],
  gujarat: ['709', '799', '942', '982', '630'],
  haryana: ['896', '897', '812', '813'],
  himachal_pradesh: ['941', '816', '817'],
  jammu_kashmir: ['622', '797'],
  jharkhand: ['771', '862', '863'],
  karnataka: ['720', '721', '944', '984', '630'],
  kerala: ['730', '731', '944', '984', '949'],
  madhya_pradesh: ['740', '741', '770', '827'],
  maharashtra: ['750', '751', '820', '821', '902', '903'],
  manipur: ['870'],
  meghalaya: ['871'],
  mizoram: ['872'],
  nagaland: ['873'],
  odisha: ['760', '761', '943'],
  punjab: ['780', '781', '988', '628'],
  rajasthan: ['790', '791', '941', '982'],
  sikkim: ['759'],
  tamil_nadu: ['800', '801', '944', '984', '630'],
  telangana: ['900', '910', '990', '630'],
  tripura: ['874'],
  uttar_pradesh: ['810', '811', '839', '905', '906', '941'],
  uttarakhand: ['830', '831'],
  west_bengal: ['840', '841', '903'],
  chandigarh: ['781'],
  puducherry: ['944'],
  andaman_nicobar: ['914'],
  dadra_nagar_haveli: ['912'],
  daman_diu: ['912'],
  lakshadweep: ['912']
};

export function generatePhoneNumber(stateId: string, rng: SeededRNG): string {
  const prefixes = stateMobilePrefixes[stateId] ?? ['900', '800', '700'];
  const prefix = uniformSample(prefixes, rng);
  let remaining = '';
  for (let i = 0; i < 10 - prefix.length; i++) {
    remaining += String(Math.floor(rng.next() * 10));
  }
  return prefix + remaining;
}

/**
 * Format phone number: +91 XXXXX XXXXX
 */
export function formatPhoneNumber(phone: string): string {
  return `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;
}

// ─────────────────────────────────────────────────────────────
// Email Address
// ─────────────────────────────────────────────────────────────

const emailDomains = [
  'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com',
  'rediffmail.com', 'ymail.com', 'protonmail.com', 'icloud.com'
];

const emailDomainWeights = [
  { domain: 'gmail.com', weight: 50 },
  { domain: 'yahoo.com', weight: 15 },
  { domain: 'outlook.com', weight: 10 },
  { domain: 'hotmail.com', weight: 8 },
  { domain: 'rediffmail.com', weight: 8 },
  { domain: 'ymail.com', weight: 3 },
  { domain: 'protonmail.com', weight: 3 },
  { domain: 'icloud.com', weight: 3 }
];

export function generateEmail(firstName: string, lastName: string, rng: SeededRNG): string {
  const { item: domainObj } = weightedSample(emailDomainWeights, rng);
  const domain = domainObj.domain;
  
  const style = Math.floor(rng.next() * 5);
  const fn = firstName.toLowerCase().replace(/[^a-z]/g, '');
  const ln = lastName.toLowerCase().replace(/[^a-z]/g, '');
  const num = Math.floor(rng.next() * 999) + 1;
  
  switch (style) {
    case 0: return `${fn}.${ln}@${domain}`;
    case 1: return `${fn}${ln}${num}@${domain}`;
    case 2: return `${fn}_${ln}@${domain}`;
    case 3: return `${fn}${num}@${domain}`;
    default: return `${fn}.${ln}${num}@${domain}`;
  }
}

// ─────────────────────────────────────────────────────────────
// Date of Birth
// ─────────────────────────────────────────────────────────────

/**
 * Fixed reference date for all age/date maths (v2.2.2).
 * Pehle DOB "aaj" se banta tha, isliye same seed kal alag DOB deta tha.
 * Ab har profile isi date pe based hai, to same seed hamesha same profile
 * dega, chahe kabhi bhi generate karo. `age` ka matlab hai: is date pe umar.
 */
export const REFERENCE_DATE = '2026-01-01';
export const REFERENCE_YEAR = 2026;

export function generateDOB(age: number, rng: SeededRNG): string {
  // base date = fixed reference date minus `age` saal, minus 0-364 din
  // jitter => reference date pe exact age match, hamesha same output.
  const base = Date.UTC(REFERENCE_YEAR - Math.floor(age), 0, 1);
  const jitterDays = Math.floor(rng.next() * 365);
  const birth = new Date(base - jitterDays * 86400000);
  const y = birth.getUTCFullYear();
  const m = String(birth.getUTCMonth() + 1).padStart(2, '0');
  const d = String(birth.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ─────────────────────────────────────────────────────────────
// Blood Group
// ─────────────────────────────────────────────────────────────

/**
 * Indian blood group distribution (approximate):
 * B+: 32.26%, O+: 30.13%, A+: 22.88%, AB+: 7.74%,
 * B-: 2.52%, O-: 2.49%, A-: 1.36%, AB-: 0.62%
 */
export function generateBloodGroup(rng: SeededRNG): BloodGroup {
  const groups: Array<{ group: BloodGroup; weight: number }> = [
    { group: 'B+', weight: 32.26 },
    { group: 'O+', weight: 30.13 },
    { group: 'A+', weight: 22.88 },
    { group: 'AB+', weight: 7.74 },
    { group: 'B-', weight: 2.52 },
    { group: 'O-', weight: 2.49 },
    { group: 'A-', weight: 1.36 },
    { group: 'AB-', weight: 0.62 }
  ];
  const { item } = weightedSample(groups, rng);
  return item.group;
}

// ─────────────────────────────────────────────────────────────
// Biometrics (Height, Weight, BMI)
// ─────────────────────────────────────────────────────────────

/**
 * Generate height in cm based on gender, age, and region.
 * Indian average: Male ~165cm, Female ~152cm (NFHS-5 2019-21).
 * A small regional mean offset is applied (North/West on average taller,
 * South & North-East shorter) — see appearance.REGION_HEIGHT_OFFSET_CM.
 */
export function generateHeight(gender: Gender, age: number, stateId: string, rng: SeededRNG): number {
  let mean: number;
  let stddev: number;
  
  if (age < 5) {
    mean = gender === 'female' ? 85 : 87;
    stddev = 8;
  } else if (age < 12) {
    mean = gender === 'female' ? 120 + (age - 5) * 5 : 122 + (age - 5) * 5;
    stddev = 6;
  } else if (age < 18) {
    mean = gender === 'female' ? 150 + (age - 12) * 1.5 : 148 + (age - 12) * 3;
    stddev = 5;
  } else {
    mean = gender === 'female' ? 152 : 165;
    stddev = gender === 'female' ? 5.5 : 6.5;
    // Elderly shrink slightly
    if (age > 60) {
      mean -= (age - 60) * 0.3;
    }
  }
  
  // Adult regional offset (ignored for children, height still developing)
  if (age >= 18) {
    mean += REGION_HEIGHT_OFFSET_CM[getRegion(stateId)];
  }
  
  return Math.round(gaussianSample(mean, stddev, rng) * 10) / 10;
}

/**
 * Generate weight in kg correlated with height, gender, age, and area.
 * Uses BMI-based approach.
 */
export function generateWeight(
  gender: Gender,
  age: number,
  heightCm: number,
  areaType: 'urban' | 'rural',
  rng: SeededRNG
): number {
  // Target BMI distribution (Indian average: ~22-23)
  let bmiMean = areaType === 'urban' ? 23.5 : 21.5;
  const bmiStddev = 3.5;
  
  // Children have lower BMI
  if (age < 18) {
    bmiMean = 16 + age * 0.3;
  }
  // Elderly have slightly lower BMI
  if (age > 65) {
    bmiMean -= 1;
  }
  
  const bmi = Math.max(14, Math.min(40, gaussianSample(bmiMean, bmiStddev, rng)));
  const heightM = heightCm / 100;
  const weight = bmi * heightM * heightM;
  
  return Math.round(weight * 10) / 10;
}

// ─────────────────────────────────────────────────────────────
// Bank Details
// ─────────────────────────────────────────────────────────────

const banks: Array<{ name: string; ifscPrefix: string; weight: number }> = [
  { name: 'State Bank of India', ifscPrefix: 'SBIN0', weight: 25 },
  { name: 'Bank of Baroda', ifscPrefix: 'BARB0', weight: 8 },
  { name: 'Punjab National Bank', ifscPrefix: 'PUNB0', weight: 8 },
  { name: 'HDFC Bank', ifscPrefix: 'HDFC0', weight: 12 },
  { name: 'ICICI Bank', ifscPrefix: 'ICIC0', weight: 10 },
  { name: 'Axis Bank', ifscPrefix: 'UTIB0', weight: 7 },
  { name: 'Kotak Mahindra Bank', ifscPrefix: 'KKBK0', weight: 5 },
  { name: 'Union Bank of India', ifscPrefix: 'UBIN0', weight: 5 },
  { name: 'Canara Bank', ifscPrefix: 'CNRB0', weight: 5 },
  { name: 'Indian Bank', ifscPrefix: 'IDIB0', weight: 4 },
  { name: 'Bank of India', ifscPrefix: 'BKID0', weight: 4 },
  { name: 'Central Bank of India', ifscPrefix: 'CBIN0', weight: 3 },
  { name: 'Indian Overseas Bank', ifscPrefix: 'IOBA0', weight: 2 },
  { name: 'UCO Bank', ifscPrefix: 'UCBA0', weight: 2 }
];

export function generateBankDetails(rng: SeededRNG): {
  bankName: string;
  bankIFSC: string;
  bankAccountNumber: string;
} {
  const { item: bank } = weightedSample(banks, rng);
  
  // Generate branch code (6 digits after prefix)
  let branchCode = '';
  for (let i = 0; i < 6; i++) {
    branchCode += String(Math.floor(rng.next() * 10));
  }
  
  // Generate 11-digit account number
  let accountNumber = '';
  for (let i = 0; i < 11; i++) {
    accountNumber += String(Math.floor(rng.next() * 10));
  }
  
  return {
    bankName: bank.name,
    bankIFSC: bank.ifscPrefix + branchCode,
    bankAccountNumber: accountNumber
  };
}

// ─────────────────────────────────────────────────────────────
// Vehicle Registration
// ─────────────────────────────────────────────────────────────

const stateRTOCodes: Record<string, string[]> = {
  andhra_pradesh: ['AP 01', 'AP 02', 'AP 03', 'AP 05', 'AP 07', 'AP 09', 'AP 10', 'AP 16', 'AP 21', 'AP 28', 'AP 31', 'AP 36', 'AP 39'],
  arunachal_pradesh: ['AR 01', 'AR 02'], assam: ['AS 01', 'AS 02', 'AS 03', 'AS 04', 'AS 06'],
  bihar: ['BR 01', 'BR 02', 'BR 03', 'BR 04', 'BR 06', 'BR 19', 'BR 21', 'BR 22'],
  chhattisgarh: ['CG 04', 'CG 07', 'CG 10'], delhi: ['DL 01', 'DL 02', 'DL 03', 'DL 04', 'DL 05', 'DL 06', 'DL 07', 'DL 08', 'DL 09', 'DL 10', 'DL 12', 'DL 13'],
  goa: ['GA 01', 'GA 02', 'GA 03', 'GA 04'], gujarat: ['GJ 01', 'GJ 02', 'GJ 03', 'GJ 05', 'GJ 06', 'GJ 15', 'GJ 18', 'GJ 27'],
  haryana: ['HR 01', 'HR 02', 'HR 03', 'HR 05', 'HR 06', 'HR 10', 'HR 20', 'HR 26', 'HR 51', 'HR 55'],
  himachal_pradesh: ['HP 01', 'HP 03', 'HP 04'], jammu_kashmir: ['JK 01', 'JK 02', 'JK 03', 'JK 05'],
  jharkhand: ['JH 01', 'JH 02', 'JH 03', 'JH 04', 'JH 05', 'JH 10'],
  karnataka: ['KA 01', 'KA 02', 'KA 03', 'KA 04', 'KA 05', 'KA 09', 'KA 19', 'KA 50', 'KA 51', 'KA 53'],
  kerala: ['KL 01', 'KL 02', 'KL 03', 'KL 04', 'KL 05', 'KL 07', 'KL 08', 'KL 10', 'KL 14'],
  madhya_pradesh: ['MP 01', 'MP 02', 'MP 04', 'MP 07', 'MP 09', 'MP 20'],
  maharashtra: ['MH 01', 'MH 02', 'MH 03', 'MH 04', 'MH 05', 'MH 06', 'MH 12', 'MH 14', 'MH 20', 'MH 31', 'MH 43', 'MH 46', 'MH 47'],
  manipur: ['MN 01', 'MN 02'], meghalaya: ['ML 01', 'ML 02', 'ML 05'],
  mizoram: ['MZ 01', 'MZ 02'], nagaland: ['NL 01', 'NL 02', 'NL 07'],
  odisha: ['OD 01', 'OD 02', 'OD 03', 'OD 05', 'OD 06'],
  punjab: ['PB 01', 'PB 02', 'PB 03', 'PB 04', 'PB 05', 'PB 06', 'PB 08', 'PB 10', 'PB 65'],
  rajasthan: ['RJ 01', 'RJ 02', 'RJ 06', 'RJ 07', 'RJ 09', 'RJ 14', 'RJ 19', 'RJ 20', 'RJ 27'],
  sikkim: ['SK 01', 'SK 02'], tamil_nadu: ['TN 01', 'TN 02', 'TN 03', 'TN 04', 'TN 05', 'TN 07', 'TN 09', 'TN 10', 'TN 14', 'TN 18', 'TN 20', 'TN 22', 'TN 38'],
  telangana: ['TS 01', 'TS 02', 'TS 07', 'TS 08', 'TS 09', 'TS 10', 'TS 12', 'TS 13'],
  tripura: ['TR 01', 'TR 02'], uttar_pradesh: ['UP 01', 'UP 02', 'UP 11', 'UP 12', 'UP 13', 'UP 14', 'UP 15', 'UP 16', 'UP 20', 'UP 25', 'UP 32', 'UP 50', 'UP 65', 'UP 70', 'UP 78', 'UP 80', 'UP 81'],
  uttarakhand: ['UK 01', 'UK 02', 'UK 04', 'UK 07'],
  west_bengal: ['WB 01', 'WB 02', 'WB 06', 'WB 10', 'WB 19', 'WB 24', 'WB 26', 'WB 74'],
  chandigarh: ['CH 01', 'CH 02', 'CH 03', 'CH 04'], puducherry: ['PY 01', 'PY 02', 'PY 03', 'PY 05'],
  andaman_nicobar: ['AN 01'], dadra_nagar_haveli: ['DN 09'], daman_diu: ['DD 01', 'DD 02'], lakshadweep: ['LD 01']
};

export function generateVehicleRegistration(stateId: string, rng: SeededRNG): string {
  const codes = stateRTOCodes[stateId] ?? ['DL 01'];
  const rtoCode = uniformSample(codes, rng);
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const c1 = alpha[Math.floor(rng.next() * 26)];
  const c2 = alpha[Math.floor(rng.next() * 26)];
  const num = String(Math.floor(rng.next() * 9999) + 1).padStart(4, '0');
  return `${rtoCode} ${c1}${c2} ${num}`;
}

// ─────────────────────────────────────────────────────────────
// PIN Code (State-mapped)
// ─────────────────────────────────────────────────────────────

const statePinRanges: Record<string, [number, number]> = {
  delhi: [110001, 110097], chandigarh: [160001, 160101],
  haryana: [121001, 136156], himachal_pradesh: [171001, 177601],
  jammu_kashmir: [180001, 194404], punjab: [140001, 160104],
  rajasthan: [301001, 345034], uttarakhand: [244001, 263680],
  uttar_pradesh: [200001, 285223], bihar: [800001, 855126],
  jharkhand: [813101, 835325], odisha: [750001, 770076],
  west_bengal: [700001, 743711], chhattisgarh: [490001, 497778],
  madhya_pradesh: [450001, 488448], gujarat: [360001, 396590],
  maharashtra: [400001, 445402], goa: [403001, 403806],
  // Andhra Pradesh PINs are 515xxx-538xxx. 500xxx-509xxx is Telangana
  // (Hyderabad circle) — pehle AP range 500001 se start hoti thi, isliye
  // ~27% AP profiles ko Telangana PIN mil jate the.
  andhra_pradesh: [515001, 538999], karnataka: [560001, 591346],
  kerala: [670001, 695615], tamil_nadu: [600001, 643253],
  telangana: [500001, 509412], assam: [781001, 788931],
  meghalaya: [793001, 794115], tripura: [799001, 799290],
  mizoram: [796001, 796901], manipur: [795001, 795159],
  nagaland: [797001, 798627], arunachal_pradesh: [790001, 792131],
  sikkim: [737101, 737139], andaman_nicobar: [744101, 744304],
  lakshadweep: [682551, 682559], puducherry: [605001, 609607],
  dadra_nagar_haveli: [396191, 396240], daman_diu: [396210, 396220]
};

/** 3-digit sorting prefixes that actually belong to each state (v2.2.2).
 *  Pehle PIN pure state range se uniform draw hota tha — Pune ko 403xxx
 *  (Goa) mil sakta tha kyunki Maharashtra range 400001-445402 ke beech me
 *  Goa ka 403 padta hai. Ab prefix state ki apni list se hi aayega. */
function pinPrefixRange(lo: number, hi: number, exclude: number[] = []): string[] {
  const out: string[] = [];
  for (let p = lo; p <= hi; p++) if (!exclude.includes(p)) out.push(String(p));
  return out;
}

const STATE_PIN_PREFIXES: Record<string, string[]> = {
  delhi: ['110'], chandigarh: ['160'],
  haryana: [...pinPrefixRange(121, 127), ...pinPrefixRange(130, 136)],
  himachal_pradesh: pinPrefixRange(171, 177),
  jammu_kashmir: ['180', '182', '184', '185', ...pinPrefixRange(190, 194)],
  punjab: [...pinPrefixRange(140, 152), '159', '160'],
  rajasthan: pinPrefixRange(301, 345),
  uttarakhand: ['246', '247', '248', '249', '261', '262', '263'],
  uttar_pradesh: pinPrefixRange(200, 285),
  bihar: pinPrefixRange(800, 855),
  jharkhand: pinPrefixRange(813, 835),
  odisha: pinPrefixRange(751, 770),
  west_bengal: [...pinPrefixRange(700, 716), ...pinPrefixRange(732, 736), ...pinPrefixRange(738, 743)],
  chhattisgarh: pinPrefixRange(490, 497),
  madhya_pradesh: pinPrefixRange(450, 488),
  gujarat: [...pinPrefixRange(360, 365), ...pinPrefixRange(370, 396)],
  // 403 Goa ka hai, Maharashtra ka nahi — 403 ko list se bahar rakha hai.
  maharashtra: pinPrefixRange(400, 445, [403]),
  goa: ['403'],
  andhra_pradesh: pinPrefixRange(515, 538),
  karnataka: pinPrefixRange(560, 591),
  kerala: pinPrefixRange(670, 695),
  tamil_nadu: pinPrefixRange(600, 643),
  telangana: pinPrefixRange(500, 509),
  assam: pinPrefixRange(781, 788),
  meghalaya: pinPrefixRange(793, 794),
  tripura: ['799'], mizoram: ['796'], manipur: ['795'],
  nagaland: ['797', '798'], arunachal_pradesh: pinPrefixRange(790, 792),
  sikkim: pinPrefixRange(737, 737),
  andaman_nicobar: ['744'], lakshadweep: ['682'],
  puducherry: pinPrefixRange(605, 609),
  dadra_nagar_haveli: ['396'], daman_diu: ['396'],
};

/** District (sorting office) 3-digit PIN prefix overrides (v2.2.2).
 *  Key: stateId -> lowercased district name -> prefix. Kisi district ke
 *  liye override na ho to usi state ki prefixes list se deterministic
 *  pick hoga, taaki ek district ke PINs hamesha ek hi prefix rakhein. */
const DISTRICT_PIN_PREFIXES: Record<string, Record<string, string>> = {
  maharashtra: {
    'mumbai city': '400', 'mumbai suburban': '400', thane: '401', palghar: '401',
    raigad: '402', ratnagiri: '415', sindhudurg: '416', pune: '411', satara: '415',
    sangli: '416', solapur: '413', kolhapur: '416', nashik: '422', dhule: '424',
    nandurbar: '425', jalgaon: '425', ahmednagar: '414', beed: '431', latur: '413',
    dharashiv: '413', nanded: '431', parbhani: '431', hingoli: '431',
    'chhatrapati sambhajinagar': '431', jalna: '431', buldana: '443', akola: '444',
    washim: '444', amravati: '444', yavatmal: '445', wardha: '442', nagpur: '440',
    bhandara: '441', gondia: '441', gadchiroli: '442', chandrapur: '442',
  },
  andhra_pradesh: {
    visakhapatnam: '530', anakapalli: '531', srikakulam: '532', vizianagaram: '535',
    'parvathipuram manyam': '535', 'alluri sitharama raju': '531',
    'east godavari': '533', kakinada: '533', 'dr. b.r. ambedkar konaseema': '533',
    'west godavari': '534', eluru: '534', krishna: '520', ntr: '520', guntur: '522',
    bapatla: '522', palnadu: '522', prakasam: '523',
    'sri potti sriramulu nellore': '524', tirupati: '517', chittoor: '517',
    annamayya: '516', 'ysr kadapa': '516', ananthapuramu: '515',
    'sri sathya sai': '515', kurnool: '518', nandyal: '518',
  },
  telangana: {
    hyderabad: '500', 'medchal-malkajgiri': '501', rangareddy: '501',
    sangareddy: '502', medak: '502', nizamabad: '503', kamareddy: '503',
    adilabad: '504', 'kumuram bheem asifabad': '504', nirmal: '504',
    mancherial: '504', karimnagar: '505', 'rajanna sircilla': '505',
    peddapalli: '505', jagtial: '505', warangal: '506', hanumakonda: '506',
    jangaon: '506', khammam: '507', 'bhadradri kothagudem': '507',
    mahabubabad: '506', 'jayashankar bhupalpally': '506', mulugu: '506',
    nalgonda: '508', suryapet: '508', 'yadadri bhuvanagiri': '508',
    mahabubnagar: '509', nagarkurnool: '509', wanaparthy: '509',
    narayanpet: '509', 'jogulamba gadwal': '509', vikarabad: '501', siddipet: '502',
  },
  karnataka: {
    'bengaluru urban': '560', 'bengaluru rural': '562', mysuru: '570',
    'dakshina kannada': '575', udupi: '576', dharwad: '580', belagavi: '590',
    kalaburagi: '585', ballari: '583', chikkamagaluru: '577', hassan: '573',
    kodagu: '571', mandya: '571', tumakuru: '572', shivamogga: '577',
    davangere: '577', raichur: '584', bidar: '585', yadgir: '585', kolar: '563',
    chikkaballapur: '562', ramanagara: '562', chitradurga: '577', bagalkot: '587',
    vijayapura: '586', gadag: '582', haveri: '581', koppal: '583',
    chamarajanagar: '571', 'uttara kannada': '581', vijayanagara: '583',
  },
  tamil_nadu: {
    chennai: '600', coimbatore: '641', madurai: '625', tiruchirappalli: '620',
    salem: '636', tirunelveli: '627', thoothukudi: '628', erode: '638',
    tiruppur: '641', vellore: '632', tiruvallur: '602', kancheepuram: '603',
    chengalpattu: '603', cuddalore: '607', thanjavur: '613', nagapattinam: '611',
    kanyakumari: '629',
  },
  kerala: {
    thiruvananthapuram: '695', ernakulam: '682', kozhikode: '673', thrissur: '680',
    kollam: '691', alappuzha: '688', kannur: '670', kasaragod: '671',
    palakkad: '678', kottayam: '686', pathanamthitta: '689', malappuram: '676',
    wayanad: '673', idukki: '685',
  },
  west_bengal: {
    kolkata: '700', howrah: '711', 'north 24 parganas': '700',
    'south 24 parganas': '743', hooghly: '712', darjeeling: '734',
    jalpaiguri: '735', 'cooch behar': '736', malda: '732', murshidabad: '742',
    nadia: '741', birbhum: '731', bankura: '722', purulia: '723',
    'paschim bardhaman': '713', 'purba bardhaman': '713',
    'paschim medinipur': '721', 'purba medinipur': '721', jhargram: '721',
    alipurduar: '736', kalimpong: '734', 'dakshin dinajpur': '733',
    'uttar dinajpur': '733',
  },
  gujarat: {
    ahmedabad: '380', surat: '395', vadodara: '390', rajkot: '360',
    gandhinagar: '382', jamnagar: '361', bhavnagar: '364', junagadh: '362',
    anand: '388', bharuch: '392', navsari: '396', valsad: '396',
    mahisagar: '389', panchmahal: '389', dahod: '389', kheda: '387',
    mehsana: '384', patan: '384', sabarkantha: '383', aravalli: '383',
    banaskantha: '385', kutch: '370', morbi: '363', porbandar: '360',
    'gir somnath': '362',
  },
  rajasthan: {
    jaipur: '302', jodhpur: '342', udaipur: '313', kota: '324', ajmer: '305',
    bikaner: '334', alwar: '301', bharatpur: '321', sikar: '332',
    'sri ganganagar': '335', hanumangarh: '335', jhunjhunu: '333', pali: '306',
    barmer: '344', jaisalmer: '345', churu: '331', tonk: '304',
    'sawai madhopur': '322', dausa: '303', dungarpur: '314', banswara: '327',
    pratapgarh: '312', chittorgarh: '312',
  },
  punjab: {
    ludhiana: '141', amritsar: '143', jalandhar: '144', patiala: '147',
    bathinda: '151', 'sahibzada ajit singh nagar': '160', rupnagar: '140',
    hoshiarpur: '146', gurdaspur: '143', ferozepur: '152', fazilka: '152',
    'tarn taran': '143', sangrur: '148', barnala: '148', mansa: '151',
    moga: '142', faridkot: '151', 'sri muktsar sahib': '152', pathankot: '145',
    kapurthala: '144', 'fatehgarh sahib': '140', malerkotla: '148',
    'shahid bhagat singh nagar': '144',
  },
  haryana: {
    gurugram: '122', faridabad: '121', ambala: '133', hisar: '125', karnal: '132',
    panipat: '132', sonipat: '131', rohtak: '124', bhiwani: '127', sirsa: '125',
    yamunanagar: '135', panchkula: '134', kurukshetra: '136', rewari: '123',
    mahendragarh: '123', jind: '126', kaithal: '136', fatehabad: '125',
    palwal: '121', nuh: '122', jhajjar: '124', 'charkhi dadri': '127',
  },
  uttar_pradesh: {
    lucknow: '226', 'kanpur nagar': '208', agra: '282', varanasi: '221',
    prayagraj: '211', meerut: '250', ghaziabad: '201', 'gautam buddha nagar': '201',
    gorakhpur: '273', bareilly: '243', aligarh: '202', moradabad: '244',
    saharanpur: '247', jhansi: '284', mathura: '281', ayodhya: '224',
    firozabad: '283', etawah: '206', mainpuri: '205', ghazipur: '233',
    jaunpur: '222', pratapgarh: '230', raebareli: '229', sultanpur: '228',
    'ambedkar nagar': '224', azamgarh: '276', ballia: '277', deoria: '274',
    kushinagar: '274', mau: '275', basti: '272', gonda: '271', balrampur: '271',
    bahraich: '271', shravasti: '271', siddharthnagar: '272',
    maharajganj: '273', 'sant kabir nagar': '272', chandauli: '232',
    mirzapur: '231', bhadohi: '221', sonbhadra: '231',
  },
  madhya_pradesh: {
    bhopal: '462', indore: '452', gwalior: '474', jabalpur: '482', ujjain: '456',
    ratlam: '457', rewa: '486', satna: '485', sagar: '470', chhindwara: '480',
    khandwa: '450', burhanpur: '450', betul: '460', harda: '461', sehore: '466',
    vidisha: '464', raisen: '464', guna: '473', shivpuri: '473',
    ashoknagar: '473', morena: '476', bhind: '477', datia: '475', damoh: '480',
    panna: '488', chhatarpur: '471', tikamgarh: '472', niwari: '472',
    mandla: '481', balaghat: '481', seoni: '480', narsinghpur: '487',
    katni: '483', umaria: '484', shahdol: '484', anuppur: '484', sidhi: '486',
    singrauli: '486', maihar: '485', jhabua: '457', alirajpur: '457',
    khargone: '451', barwani: '451', dindori: '481', shajapur: '455',
    'agar malwa': '465', rajgarh: '465', neemuch: '458', mandsaur: '458',
    sheopur: '476',
  },
  bihar: {
    patna: '800', gaya: '823', muzaffarpur: '842', bhagalpur: '812',
    darbhanga: '846', purnia: '854', araria: '854', katihar: '854',
    kishanganj: '855', saharsa: '852', madhubani: '847', sitamarhi: '843',
    vaishali: '844', samastipur: '848', begusarai: '851', munger: '811',
    jamui: '811', lakhisarai: '811', nalanda: '803', jehanabad: '804',
    arwal: '804', aurangabad: '824', rohtas: '821', kaimur: '821', bhojpur: '802',
    buxar: '802', saran: '841', siwan: '841', gopalganj: '841', banka: '813',
    nawada: '805', sheikhpura: '811', khagaria: '851', madhepura: '852',
    supaul: '852', sheohar: '843', 'east champaran': '845',
    'west champaran': '845',
  },
  jharkhand: {
    ranchi: '834', 'east singhbhum': '831', dhanbad: '826', bokaro: '827',
    hazaribagh: '825', giridih: '815', deoghar: '814', dumka: '814', pakur: '816',
    godda: '816', sahibganj: '816', palamu: '822', latehar: '829',
    garhwa: '822', chatra: '825', koderma: '825', ramgarh: '829', khunti: '835',
    gumla: '835', simdega: '835', lohardaga: '835', 'west singhbhum': '833',
    'seraikela-kharsawan': '832', jamtara: '815',
  },
  chhattisgarh: {
    raipur: '492', bilaspur: '495', durg: '491', rajnandgaon: '491', korba: '495',
    raigarh: '496', 'janjgir-champa': '495', bastar: '494', kanker: '494',
    dantewada: '494', bijapur: '494', narayanpur: '494', kondagaon: '494',
    sukma: '494', dhamtari: '493', balod: '491', bemetara: '490',
    kabirdham: '491', mungeli: '495', 'baloda bazar': '493', gariaband: '493',
    jashpur: '496', surguja: '497', 'balrampur-ramanujganj': '497', korea: '497',
    mahasamund: '493', surajpur: '497', 'khairagarh-chhuikhadan-gandai': '491',
    'mohla-manpur-ambagarh chowki': '491', sakti: '495',
    'sarangarh-bilaigarh': '496',
  },
  odisha: {
    khordha: '751', cuttack: '753', puri: '752', balasore: '756', bhadrak: '756',
    kendrapara: '754', jagatsinghpur: '754', jajpur: '755', dhenkanal: '759',
    angul: '759', sambalpur: '768', subarnapur: '767', bargarh: '768',
    jharsuguda: '768', sundargarh: '770', kendujhar: '758', mayurbhanj: '757',
    ganjam: '760', koraput: '764', rayagada: '765', kalahandi: '766',
    nuapada: '766', balangir: '767', nayagarh: '752', deogarh: '768',
    gajapati: '761', kandhamal: '762', malkangiri: '764',
  },
  assam: {
    'kamrup metropolitan': '781', 'kamrup rural': '781', dibrugarh: '786',
    tinsukia: '786', sivasagar: '785', jorhat: '785', golaghat: '785',
    lakhimpur: '787', dhemaji: '787', sonitpur: '784', biswanath: '784',
    nagaon: '782', morigaon: '782', hojai: '782', karimganj: '788',
    hailakandi: '788', cachar: '788', barpeta: '781', nalbari: '781',
    baksa: '781', bongaigaon: '783', dhubri: '783', goalpara: '783',
    kokrajhar: '783', chirang: '783', udalguri: '784', darrang: '784',
    tamulpur: '781', bajali: '781', 'south salmara-mankachar': '783',
    'west karbi anglong': '782', 'karbi anglong': '782', 'dima hasao': '788',
    charaideo: '785', majuli: '785',
  },
  uttarakhand: {
    dehradun: '248', haridwar: '249', nainital: '263', 'udham singh nagar': '262',
    almora: '263', bageshwar: '263', chamoli: '246', champawat: '262',
    'pauri garhwal': '246', pithoragarh: '262', rudraprayag: '246',
    'tehri garhwal': '249', uttarkashi: '249',
  },
  himachal_pradesh: {
    shimla: '171', solan: '173', hamirpur: '177', kangra: '176', una: '174',
    bilaspur: '174', mandi: '175', kullu: '175', chamba: '176', sirmaur: '173',
    kinnaur: '172', 'lahaul and spiti': '175',
  },
  jammu_kashmir: {
    srinagar: '190', budgam: '191', ganderbal: '191', bandipora: '193',
    baramulla: '193', kupwara: '193', anantnag: '192', pulwama: '192',
    shopian: '192', kulgam: '192', jammu: '180', samba: '184', kathua: '184',
    udhampur: '182', reasi: '182', rajouri: '185', poonch: '185', doda: '182',
    kishtwar: '182', ramban: '182',
  },
  goa: { 'north goa': '403', 'south goa': '403' },
};

/** FNV-1a hash — ek district ke liye hamesha ek hi prefix pick karne ke liye. */
function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function generatePinCode(stateId: string, rng: SeededRNG, district?: string): string {
  // PIN ab district-aware hai (v2.2.2): pehle prefix district ke override
  // se, warna state ki apni prefix list se deterministic pick hoga.
  // Aakhri 3 digits rng se. State range ke bahar kabhi nahi jayega —
  // aakhri prefix ka suffix range ke max se clamp hota hai.
  const range = statePinRanges[stateId] ?? [100001, 999999];
  const prefixes = STATE_PIN_PREFIXES[stateId];
  if (!prefixes || prefixes.length === 0) {
    const pin = Math.floor(rng.next() * (range[1] - range[0])) + range[0];
    return String(pin).padStart(6, '0');
  }
  let prefix: string;
  const override = district ? DISTRICT_PIN_PREFIXES[stateId]?.[district.toLowerCase()] : undefined;
  if (override && /^[1-9]\d{2}$/.test(override)) {
    prefix = override;
  } else if (district) {
    prefix = prefixes[hashString(`${stateId}:${district.toLowerCase()}`) % prefixes.length];
  } else {
    prefix = uniformSample(prefixes, rng);
  }
  const prefixNum = Number(prefix);
  const maxSuffix = Math.min(999, range[1] - prefixNum * 1000);
  const minSuffix = prefixNum * 1000 < range[0] ? range[0] - prefixNum * 1000 : 1;
  if (maxSuffix < minSuffix) {
    const pin = Math.floor(rng.next() * (range[1] - range[0])) + range[0];
    return String(pin).padStart(6, '0');
  }
  const suffix = minSuffix + Math.floor(rng.next() * (maxSuffix - minSuffix + 1));
  return `${prefix}${String(suffix).padStart(3, '0')}`;
}

// ─────────────────────────────────────────────────────────────
// Address Generation
// ─────────────────────────────────────────────────────────────

const urbanLocalities = [
  // Pan-India colony patterns
  'Indira Nagar', 'Gandhi Nagar', 'Nehru Colony', 'Rajiv Gandhi Nagar', 'Shastri Nagar',
  'Ambedkar Colony', 'Laxmi Nagar', 'Ram Nagar', 'Shivaji Nagar', 'Patel Nagar',
  'Vikas Nagar', 'Adarsh Colony', 'Jawahar Nagar', 'Subhash Nagar', 'Model Town',
  'Civil Lines', 'Sadar Bazar', 'Station Road', 'MG Road', 'Ring Road',
  'Sector 1', 'Sector 5', 'Sector 10', 'Sector 15', 'Sector 22',
  'Phase 1', 'Phase 2', 'Block A', 'Block B', 'Block C',
  'Kirti Nagar', 'Rajouri Garden', 'Pitampura', 'Janakpuri', 'Lajpat Nagar',
  'Karol Bagh', 'Green Park', 'Hauz Khas', 'Munirka', 'Mayur Vihar',
  'Gandhi Chowk', 'Clock Tower', 'Court Road', 'Collectorate Road',
  'Bus Stand Road', 'Hospital Road', 'College Road', 'Temple Street',
  'Mosque Lane', 'Church Road', 'Market Yard', 'Anaj Mandi',
  'Sabzi Mandi', 'Industrial Area', 'Focal Point', 'Transport Nagar',
  'Electricity Board Colony', 'Bank Colony', 'Police Line', 'Tehsil Road',
  'Community Center Road', 'Ram Leela Ground Road', 'Old City', 'Qila Road',
  'Fort Road', 'Bypass Road', 'Mill Area', 'Krishi Mandi Road',
  // South India
  'Vasant Kunj', 'Rohini', 'Dwarka', 'Malviya Nagar', 'Saket',
  'Koramangala', 'Indiranagar', 'JP Nagar', 'HSR Layout', 'Whitefield',
  'Jayanagar', 'Rajajinagar', 'Basavanagudi', 'Marathahalli', 'BTM Layout',
  'Electronic City', 'Anna Nagar', 'T. Nagar', 'Adyar', 'Velachery',
  'Mylapore', 'Kodambakkam', 'Gopalapuram', 'Alwarpet', 'Besant Nagar',
  // West India
  'Bandra West', 'Andheri East', 'Powai', 'Goregaon', 'Thane West',
  'Airoli', 'Vashi', 'Chembur', 'Ghatkopar', 'Khar West',
  'Sion', 'Dadar East', 'Matunga', 'Navrangpura', 'Maninagar',
  'Ellisbridge', 'Satellite', 'Bapunagar', 'Paldi', 'Law Garden',
  // East India
  'Salt Lake City', 'New Town', 'Behala', 'Ballygunge', 'Howrah Maidan',
  'Garia', 'Alipore', 'Patuli', 'Baguiati', 'Dumdum'
];

const ruralLocalities = [
  'Village Main Road', 'Gram Panchayat', 'Near Primary School', 'Near Temple',
  'Near Mosque', 'Near Church', 'Near Gurudwara', 'Post Office Road',
  'Kisan Colony', 'Harijan Basti', 'New Colony', 'Old Village',
  'Near Bus Stand', 'Near Railway Station', 'Mill Road', 'Tank Road',
  'Near PHC', 'Near Govt School', 'Panchayat Bhawan', 'Near Market',
  'Near Anganwadi', 'Near Block Office', 'Main Bazar Road', 'Haat Road',
  'Weekly Market Road', 'Near High School', 'Near Inter College',
  'Cooperative Society Road', 'Sugar Mill Road', 'Brick Kiln Road',
  'Gaushala Road', 'Talab Road', 'Banyan Tree Chowk', 'Peepal Tree Road',
  'Hanuman Mandir Road', 'Shiv Mandir Gali', 'Masjid Gali', 'Basti Road',
  'Mazdoor Colony', 'Farm House Road', 'Tube Well Road', 'Canal Road',
  'Check Dam Road', 'Irrigation Colony', 'Seed Farm Road', 'Dairy Farm Road',
  'Poultry Farm Road', 'Weavers Colony', 'Kumhar Colony', 'Dhobi Ghat Road',
  'Blacksmith Lane', 'Near Health Sub-Center', 'Near Veterinary Hospital',
  'Panchayat Ghar', 'Aangan Colony', 'Naya Mohalla', 'Purana Mohalla',
  'Near Fair Price Shop', 'Near Mid-Day Meal School', 'Kheda Road',
  'Faliya Para'
];

const streetTypes = [
  'Street', 'Road', 'Lane', 'Gali', 'Marg', 'Path', 'Cross', 'Main Road'
];

export function generateAddress(
  district: string,
  areaType: 'urban' | 'rural',
  rng: SeededRNG
): { addressLine: string; locality: string } {
  const localities = areaType === 'urban' ? urbanLocalities : ruralLocalities;
  const locality = uniformSample(localities, rng);
  
  const houseNum = areaType === 'urban'
    ? `${Math.floor(rng.next() * 999) + 1}/${String.fromCharCode(65 + Math.floor(rng.next() * 8))}`
    : String(Math.floor(rng.next() * 500) + 1);
  
  const street = uniformSample(streetTypes, rng);
  
  const addressLine = `${houseNum}, ${locality}, ${district}`;
  
  return { addressLine, locality };
}

// ─────────────────────────────────────────────────────────────
// UPI ID
// ─────────────────────────────────────────────────────────────

const upiSuffixes = ['@ybl', '@paytm', '@oksbi', '@okicici', '@okaxis', '@upi', '@apl', '@ibl'];

export function generateUPI(phoneNumber: string, firstName: string, rng: SeededRNG): string {
  const style = Math.floor(rng.next() * 3);
  const suffix = uniformSample(upiSuffixes, rng);
  
  switch (style) {
    case 0: return `${phoneNumber}${suffix}`;
    case 1: return `${firstName.toLowerCase()}${suffix}`;
    default: return `${phoneNumber}${suffix}`;
  }
}
