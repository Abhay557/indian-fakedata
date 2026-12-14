/**
 * Profile JSON Schema + Validator (v2.0.9)
 *
 * Zero-dependency, hand-written validator for DemographicProfile objects.
 * Use it to check library output (or foreign data claiming the same shape)
 * before feeding it into training pipelines, exports or agent frameworks:
 *
 * ```ts
 * import { generate, validateProfile } from '@abhay557/indian-fakedata';
 * const [p] = generate({ count: 1, seed: 7 });
 * const { valid, errors } = validateProfile(p);
 * ```
 *
 * `getProfileSchema()` returns the machine-readable schema (JSON Schema
 * draft-07 style) so other tools can validate without this library.
 */

import { REFERENCE_YEAR } from './identifiers.js';

export interface ProfileValidation {
  valid: boolean;
  errors: string[];
}

// Verhoeff tables (same as identifiers.ts) — Aadhaar checksum check ke liye.
const VERHOEFF_D: number[][] = [
  [0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],
  [3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],
  [6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],
  [9,8,7,6,5,4,3,2,1,0],
];
const VERHOEFF_P: number[][] = [
  [0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],
  [8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],
  [2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8],
];

function verhoeffValid(digits: string): boolean {
  let c = 0;
  const rev = digits.split('').reverse().map(Number);
  for (let i = 0; i < rev.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][rev[i]]];
  }
  return c === 0;
}

/** Minimum plausible age for an education level (mirrors engine masks). */
function minAgeForEducation(education: unknown): number {
  switch (education) {
    case 'primary': return 6;
    case 'middle': return 11;
    case 'secondary': return 14;
    case 'higher_secondary': return 16;
    case 'graduate': case 'postgraduate':
    case 'technical_diploma': case 'professional_degree': return 18;
    default: return 0;
  }
}

const GENERATOR_RE = /^indian-fakedata@\d+\.\d+\.\d+$/;

const ENUMS: Record<string, string[]> = {
  gender: ['male', 'female', 'other'],
  socialCategory: ['SC', 'ST', 'OBC', 'General'],
  areaType: ['urban', 'rural'],
  education: [
    'illiterate', 'literate_below_primary', 'primary', 'middle', 'secondary',
    'higher_secondary', 'graduate', 'postgraduate', 'technical_diploma',
    'professional_degree',
  ],
  occupation: [
    'cultivator', 'agricultural_labourer', 'household_industry',
    'other_worker', 'non_worker',
  ],
  maritalStatus: ['never_married', 'married', 'widowed', 'divorced_separated'],
  dietaryPreference: ['vegetarian', 'non_vegetarian', 'eggetarian', 'vegan'],
  disability: [
    'none', 'visual', 'hearing', 'speech', 'locomotor', 'mental_illness',
    'mental_retardation', 'multiple',
  ],
  rationCardType: ['APL', 'BPL', 'AAY', 'AY', 'none'],
  healthInsurance: ['pmjay', 'esis', 'cghs', 'private', 'none'],
  politicalLeaning: [
    'nationalist_right', 'centre_right', 'centrist', 'centre_left',
    'leftist', 'regionalist', 'apolitical',
  ],
  religiosity: [
    'very_religious', 'somewhat_religious', 'not_very_religious',
    'not_at_all_religious',
  ],
  bloodGroup: ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'],
};

const REQUIRED_STRINGS = [
  'id', 'firstName', 'lastName', 'fatherName', 'motherName', 'dateOfBirth',
  'aadhaarNumber', 'phoneNumber', 'email',
  'state', 'stateCode', 'district', 'addressLine', 'locality', 'pinCode',
  'religion', 'caste', 'motherTongue', 'bankIFSC', 'bankName',
  'bankAccountNumber',
];

/** Required keys that may be empty strings (minors have no PAN/voter ID) */
const REQUIRED_STRINGS_EMPTY_OK = ['panNumber', 'voterIdNumber'];

/** Minors may not have their own bank account yet */
const STRINGS_EMPTY_OK_FOR_MINORS = [
  'bankIFSC', 'bankName', 'bankAccountNumber',
];

const REQUIRED_NUMBERS = [
  'age', 'heightCm', 'weightKg', 'bmi', 'annualIncomeINR',
  'monthlyExpenditureINR', 'numberOfChildren', 'landOwnershipAcres',
  'householdSize', 'seed',
];

const REQUIRED_BOOLEANS = [
  'synthetic', 'isMigrant', 'hasInternetAccess', 'hasSmartphone',
  'usesSocialMedia',
];

const REQUIRED_OBJECTS = [
  'appearance', 'personality', 'cognitiveProfile', 'interests', 'habits',
  'educationDetails', 'personalityTraits', 'moviePreferences',
  'culturalProfile', 'householdAssets', 'probabilityMetrics',
];

const REQUIRED_ARRAYS = ['educationTimeline'];

const APPEARANCE_KEYS = [
  'heightCm', 'build', 'faceShape', 'skinTone', 'noseType', 'eyeColor',
  'eyeShape', 'hairColor', 'hairTexture', 'hairLength',
];

/**
 * Machine-readable JSON Schema (draft-07 style) for a DemographicProfile.
 * Versioned with a $id so consumers can pin the shape they validate against.
 */
export function getProfileSchema(): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const k of REQUIRED_STRINGS) props[k] = { type: 'string' };
  for (const k of REQUIRED_STRINGS_EMPTY_OK) props[k] = { type: 'string' };
  for (const k of REQUIRED_NUMBERS) props[k] = { type: 'number' };
  for (const k of REQUIRED_BOOLEANS) props[k] = { type: 'boolean' };
  for (const k of REQUIRED_OBJECTS) props[k] = { type: 'object' };
  for (const k of REQUIRED_ARRAYS) props[k] = { type: 'array' };
  for (const [k, values] of Object.entries(ENUMS)) props[k] = { type: 'string', enum: values };
  props['synthetic'] = { const: true };
  props['generator'] = { type: 'string', pattern: GENERATOR_RE.source };

  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    $id: 'https://github.com/abhay557/indian-fakedata/schema/profile-2.0.9.json',
    title: 'DemographicProfile',
    type: 'object',
    required: [
      ...REQUIRED_STRINGS,
      ...REQUIRED_STRINGS_EMPTY_OK,
      ...REQUIRED_NUMBERS,
      ...REQUIRED_BOOLEANS,
      ...REQUIRED_OBJECTS,
      ...REQUIRED_ARRAYS,
      ...Object.keys(ENUMS),
      'generator',
    ],
    properties: props,
  };
}

/**
 * Validate a profile object. Returns every problem found (empty = valid).
 * Pure function — no RNG, no I/O, works on plain JSON too.
 */
export function validateProfile(profile: unknown): ProfileValidation {
  const errors: string[] = [];
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    return { valid: false, errors: ['profile must be a plain object'] };
  }
  const p = profile as Record<string, unknown>;

  const isMinor = typeof p['age'] === 'number' && (p['age'] as number) < 18;
  const ageNum = typeof p['age'] === 'number' ? (p['age'] as number) : undefined;
  for (const k of REQUIRED_STRINGS) {
    const minorBankField = isMinor &&
      STRINGS_EMPTY_OK_FOR_MINORS.includes(k) &&
      typeof p[k] === 'string';
    // Under-13s have no personal phone/email yet (v2.2.2).
    const youngChildField = ageNum !== undefined && ageNum < 13 &&
      (k === 'phoneNumber' || k === 'email') &&
      typeof p[k] === 'string';
    if (!minorBankField && !youngChildField && (typeof p[k] !== 'string' || (p[k] as string).length === 0)) {
      errors.push(`missing or empty string field: ${k}`);
    }
  }
  for (const k of REQUIRED_STRINGS_EMPTY_OK) {
    if (typeof p[k] !== 'string') errors.push(`missing string field: ${k}`);
  }
  for (const k of REQUIRED_NUMBERS) {
    if (typeof p[k] !== 'number' || Number.isNaN(p[k] as number)) {
      errors.push(`missing or invalid number field: ${k}`);
    }
  }
  for (const k of REQUIRED_BOOLEANS) {
    if (typeof p[k] !== 'boolean') errors.push(`missing or invalid boolean field: ${k}`);
  }
  for (const k of REQUIRED_OBJECTS) {
    if (!p[k] || typeof p[k] !== 'object' || Array.isArray(p[k])) {
      errors.push(`missing or invalid object field: ${k}`);
    }
  }
  for (const k of REQUIRED_ARRAYS) {
    if (!Array.isArray(p[k])) errors.push(`missing or invalid array field: ${k}`);
  }
  for (const [k, values] of Object.entries(ENUMS)) {
    if (typeof p[k] !== 'string' || !values.includes(p[k] as string)) {
      errors.push(`field ${k} must be one of: ${values.join(', ')}`);
    }
  }

  // Provenance markers must be present and well-formed
  if (p['synthetic'] !== true) errors.push('provenance marker "synthetic" must be true');
  if (typeof p['generator'] !== 'string' || !GENERATOR_RE.test(p['generator'] as string)) {
    errors.push('provenance marker "generator" must look like "indian-fakedata@x.y.z"');
  }

  // Appearance block (required since v2.0.8)
  const a = p['appearance'] as Record<string, unknown> | undefined;
  if (a && typeof a === 'object') {
    for (const k of APPEARANCE_KEYS) {
      if (a[k] === undefined || a[k] === null || a[k] === '') {
        errors.push(`appearance is missing: ${k}`);
      }
    }
  }

  // Optional v2.0.9 blocks: validated lightly when present
  if (p['employmentTimeline'] !== undefined) {
    if (!Array.isArray(p['employmentTimeline'])) {
      errors.push('employmentTimeline must be an array when present');
    } else {
      (p['employmentTimeline'] as unknown[]).forEach((s, i) => {
        const st = s as Record<string, unknown>;
        if (!st || typeof st.jobTitle !== 'string' || typeof st.startYear !== 'number') {
          errors.push(`employmentTimeline[${i}] needs jobTitle (string) and startYear (number)`);
        }
      });
    }
  }
  if (p['skills'] !== undefined) {
    const s = p['skills'] as Record<string, unknown>;
    if (!s || typeof s !== 'object' ||
      !Array.isArray(s['technical']) || !Array.isArray(s['languages'])) {
      errors.push('skills must have technical[] and languages[] when present');
    }
  }

  // ── Format checks (v2.2.2): pehle "111111111111" Aadhaar aur "000000"
  // PIN bhi valid pass ho jate the, ab asal formats check hote hain.
  const str = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '');
  const aadhaarDigits = str('aadhaarNumber').replace(/[\s-]/g, '');
  if (aadhaarDigits) {
    if (!/^[2-9]\d{11}$/.test(aadhaarDigits)) {
      errors.push('aadhaarNumber must be 12 digits starting with 2-9');
    } else if (/^(\d)\1{11}$/.test(aadhaarDigits)) {
      errors.push('aadhaarNumber must not be all the same digit');
    } else if (!verhoeffValid(aadhaarDigits)) {
      errors.push('aadhaarNumber Verhoeff checksum is invalid');
    }
  }
  if (str('panNumber') && !/^[A-Z]{5}\d{4}[A-Z]$/.test(str('panNumber'))) {
    errors.push('panNumber must look like ABCDE1234F');
  }
  if (str('voterIdNumber') && !/^[A-Z]{3}\d{7}$/.test(str('voterIdNumber'))) {
    errors.push('voterIdNumber must look like ABC1234567');
  }
  const phoneDigits = str('phoneNumber').replace(/^\+91[\s-]?/, '').replace(/[\s-]/g, '');
  if (phoneDigits && !/^[6-9]\d{9}$/.test(phoneDigits)) {
    errors.push('phoneNumber must be a 10-digit Indian mobile number');
  }
  if (str('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str('email'))) {
    errors.push('email must be a valid email address');
  }
  if (str('pinCode') && !/^[1-9]\d{5}$/.test(str('pinCode'))) {
    errors.push('pinCode must be 6 digits and must not start with 0');
  }
  if (str('bankIFSC') && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(str('bankIFSC'))) {
    errors.push('bankIFSC must look like SBIN0123456');
  }

  // DOB format + age match at the fixed reference date (2026-01-01).
  const dobMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str('dateOfBirth'));
  if (str('dateOfBirth') && !dobMatch) {
    errors.push('dateOfBirth must be YYYY-MM-DD');
  } else if (dobMatch && ageNum !== undefined) {
    const [y, m, d] = [Number(dobMatch[1]), Number(dobMatch[2]), Number(dobMatch[3])];
    let expectedAge = REFERENCE_YEAR - y;
    if (m > 1 || (m === 1 && d > 1)) expectedAge--;
    if (expectedAge !== ageNum) {
      errors.push(`age ${ageNum} does not match dateOfBirth at reference date ${REFERENCE_YEAR}-01-01`);
    }
  }

  // ── Cross-field checks: profile khud se contradict nahi karna chahiye.
  const legalMarriageAge = p['gender'] === 'male' ? 21 : 18;
  const marital = str('maritalStatus');
  if (ageNum !== undefined && ageNum < legalMarriageAge &&
    (marital === 'married' || marital === 'widowed' || marital === 'divorced_separated')) {
    errors.push(`maritalStatus "${marital}" below legal marriage age ${legalMarriageAge} at age ${ageNum}`);
  }
  if (marital === 'married' && typeof p['householdSize'] === 'number' &&
    (p['householdSize'] as number) < 2) {
    errors.push('married but householdSize is 1');
  }
  if (ageNum !== undefined) {
    if (ageNum < minAgeForEducation(p['education'])) {
      errors.push(`education "${String(p['education'])}" is impossible at age ${ageNum}`);
    }
    const occ = str('occupation');
    if (ageNum < 15 && occ !== 'non_worker') {
      errors.push(`occupation "${occ}" is impossible below age 15`);
    } else if (ageNum < 18 &&
      (occ === 'cultivator' || occ === 'agricultural_labourer' || occ === 'household_industry')) {
      errors.push(`occupation "${occ}" is impossible below age 18`);
    }
    if (ageNum < 18) {
      if (str('vehicleType') && str('vehicleType') !== 'none') {
        errors.push('under-18 profile cannot own a vehicle');
      }
      if (str('vehicleRegistration')) {
        errors.push('under-18 profile cannot have a vehicle registration');
      }
      if (str('panNumber')) errors.push('under-18 profile cannot have a PAN number');
      if (str('voterIdNumber')) errors.push('under-18 profile cannot have a voter ID');
      if (str('bankAccountNumber')) errors.push('under-18 profile cannot have a bank account number');
      if (typeof p['numberOfChildren'] === 'number' && (p['numberOfChildren'] as number) > 0) {
        errors.push('under-18 profile cannot have children');
      }
    }
    if (ageNum < 13) {
      if (str('phoneNumber')) errors.push('under-13 profile cannot have a personal phone number');
      if (p['hasSmartphone'] === true) errors.push('under-13 profile cannot have a smartphone');
    }
  }
  const assets = p['householdAssets'] as Record<string, unknown> | undefined;
  if (assets && typeof assets === 'object') {
    if (str('bankAccountNumber') && assets['bankingService'] === false) {
      errors.push('has a bank account but householdAssets.bankingService is false');
    }
    if (p['hasSmartphone'] === true && assets['hasPhone'] === false) {
      errors.push('has a smartphone but householdAssets.hasPhone is false');
    }
    if (str('vehicleType') === 'two_wheeler' && assets['hasScooter'] === false) {
      errors.push('owns a two-wheeler but householdAssets.hasScooter is false');
    }
    if (str('vehicleType') === 'four_wheeler' && assets['hasCar'] === false) {
      errors.push('owns a four-wheeler but householdAssets.hasCar is false');
    }
  }
  if (str('occupation') === 'non_worker' && Array.isArray(p['employmentTimeline']) &&
    (p['employmentTimeline'] as Array<Record<string, unknown>>)
      .some(s => s && s['status'] === 'current')) {
    errors.push('non-worker cannot have a current job in employmentTimeline');
  }

  return { valid: errors.length === 0, errors };
}
