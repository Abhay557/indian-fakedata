/**
 * PII Stripping Helper (v2.0.9)
 *
 * `stripPII` returns a share-safe copy of a profile with direct identifiers
 * emptied: Aadhaar, PAN, voter ID, phone, email, bank account number, UPI ID,
 * PIN code, geo coordinates and both the Roman and native-script street
 * address lines. Date of birth, locality and the seed are cleared too —
 * the seed alone would rebuild the original profile — and every nested
 * string (life events etc.) is scrubbed of the original values, so masked
 * names cannot leak through free text. Names are kept by default (personas
 * and narratives join on them) unless `maskNames` is set.
 *
 * Emptied fields stay present as "" so CSV/JSON shapes and column order are
 * unchanged downstream. A `piiStripped: true` marker records that the copy
 * was sanitised. The synthetic/generator provenance markers are retained.
 *
 * Note: stripped copies intentionally fail strict `validateProfile` (the
 * identifiers it requires are gone) — validate BEFORE stripping.
 *
 * Pure function: no RNG, no I/O, input is never mutated.
 */

import type { DemographicProfile } from '../types.js';
import type { FamilyUnit } from './relations.js';

export interface StripPIIOptions {
  /** Replace names with initials (default false — names are kept for joins) */
  maskNames?: boolean;
}

/** Direct-identifier fields emptied by stripPII */
export const PII_FIELDS = [
  'aadhaarNumber',
  'panNumber',
  'voterIdNumber',
  'phoneNumber',
  'email',
  'bankAccountNumber',
  'upiId',
  'addressLine',
  'pinCode',
] as const;

const NAME_FIELDS = [
  'firstName',
  'lastName',
  'fatherName',
  'motherName',
  'spouseName',
] as const;

function toInitials(name: string | undefined): string | undefined {
  if (name === undefined) return undefined;
  return name
    .split(' ')
    .filter(Boolean)
    .map(w => `${w[0]}.`)
    .join(' ');
}

const REDACTED = '[REDACTED]';

const PII_TEXT_PATTERNS: RegExp[] = [
  /\b\d{4}\s?\d{4}\s?\d{4}\b/g,
  /\b[A-Z]{5}\d{4}[A-Z]\b/g,
  /\b[A-Z]{3}\d{7}\b/g,
  /(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}\b/g,
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\b/g,
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceToken(text: string, value: string, replacement: string): string {
  if (!value) return text;
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(value)}(?![\\p{L}\\p{N}])`,
    'gu'
  );
  return text.replace(pattern, replacement);
}

function profileTextPII(
  profile: DemographicProfile,
  maskNames: boolean
): Array<{ value: string; replacement: string }> {
  const items: Array<{ value: string; replacement: string }> = [];
  for (const f of PII_FIELDS) {
    const value = (profile as unknown as Record<string, unknown>)[f];
    if (typeof value === 'string' && value) {
      items.push({ value, replacement: REDACTED });
    }
  }
  if (profile.nativeScript?.addressLine) {
    items.push({ value: profile.nativeScript.addressLine, replacement: REDACTED });
  }
  if (maskNames) {
    const names = [
      ...NAME_FIELDS.map(f => (profile as unknown as Record<string, unknown>)[f]),
      profile.nativeScript?.firstName,
      profile.nativeScript?.lastName,
    ];
    for (const name of names) {
      if (typeof name === 'string' && name) {
        items.push({ value: name, replacement: toInitials(name) ?? REDACTED });
      }
    }
  }
  return items.sort((a, b) => b.value.length - a.value.length);
}

/**
 * Redact direct identifiers from generated text (narratives, personas, etc.).
 * Pass the profile the text was generated from so exact values such as the
 * address and bank account can be removed; common patterns are always caught.
 */
export function redactPII(
  text: string,
  profile?: DemographicProfile,
  options: StripPIIOptions = {}
): string {
  let out = text;
  if (profile) {
    for (const item of profileTextPII(profile, options.maskNames ?? false)) {
      out = replaceToken(out, item.value, item.replacement);
    }
  }
  for (const pattern of PII_TEXT_PATTERNS) {
    out = out.replace(pattern, REDACTED);
  }
  return out;
}

function deepClone<T>(value: T): T {
  const sc = (globalThis as { structuredClone?: <U>(v: U) => U }).structuredClone;
  return sc ? sc(value) : JSON.parse(JSON.stringify(value)) as T;
}

/** Formatted variants of the DOB ("17 February 1986", "17/02/1986") — free
 *  text usually carries one of these instead of the raw ISO string. */
function dobVariants(iso: string): string[] {
  const out: string[] = [];
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return out;
  out.push(d.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }));
  out.push(d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }));
  return out;
}

/** Recursively scrub every string in a value with the given replacements
 *  plus the generic identifier patterns. Numbers/booleans pass through. */
function scrubStrings(value: unknown, items: Array<{ value: string; replacement: string }>): unknown {
  if (typeof value === 'string') {
    let out = value;
    for (const item of items) out = replaceToken(out, item.value, item.replacement);
    for (const pattern of PII_TEXT_PATTERNS) out = out.replace(pattern, REDACTED);
    return out;
  }
  if (Array.isArray(value)) return value.map(v => scrubStrings(v, items));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = scrubStrings(v, items);
    return out;
  }
  return value;
}

/**
 * Return a sanitised copy of the profile safe for sharing/demos.
 * The input object is never modified (deep copy).
 */
export function stripPII(
  profile: DemographicProfile,
  options: StripPIIOptions = {}
): DemographicProfile {
  const maskNames = options.maskNames ?? false;
  const copy: DemographicProfile = deepClone(profile);

  for (const f of PII_FIELDS) {
    (copy as unknown as Record<string, unknown>)[f] = '';
  }

  copy.geo = { latitude: 0, longitude: 0 };
  copy.nativeScript = { ...copy.nativeScript, addressLine: '' };
  // DOB, locality aur seed hatao — seed akela original profile dubara
  // bana deta tha, isliye stripped copy se koi rebuild nahi hoga.
  copy.dateOfBirth = '';
  copy.locality = '';
  copy.seed = 0;

  if (maskNames) {
    for (const f of NAME_FIELDS) {
      const v = (copy as unknown as Record<string, unknown>)[f];
      if (typeof v === 'string') {
        (copy as unknown as Record<string, unknown>)[f] = toInitials(v);
      }
    }
    copy.nativeScript = {
      ...copy.nativeScript,
      firstName: toInitials(copy.nativeScript.firstName) ?? '',
      lastName: toInitials(copy.nativeScript.lastName) ?? '',
    };
  }

  copy.piiStripped = true;

  // Nested strings (life events, traits, skills...) me bhi original
  // values scrub karo — pehle lifeEvents me "Married <full name>" waise
  // ka waisa reh jata tha jab maskNames on ho.
  const seen = new Set<string>();
  const items = [
    ...profileTextPII(profile, maskNames),
    { value: profile.dateOfBirth, replacement: REDACTED },
    ...dobVariants(profile.dateOfBirth).map(v => ({ value: v, replacement: REDACTED })),
    { value: profile.locality, replacement: REDACTED },
  ].filter(item => item.value && !seen.has(item.value) && seen.add(item.value))
    .sort((a, b) => b.value.length - a.value.length);
  const scrubbed = scrubStrings(copy, items) as DemographicProfile;
  // Provenance marker email-pattern se match ho jata hai ("...@2.2.2"),
  // use wapas lao — ye identifier nahi hai, proof hai ki data fake hai.
  scrubbed.generator = profile.generator;
  return scrubbed;
}

/** Return a sanitised copy of every member in a family unit. */
export function stripFamilyPII(
  family: FamilyUnit,
  options: StripPIIOptions = {}
): FamilyUnit {
  const clean = (profile?: DemographicProfile) =>
    profile ? stripPII(profile, options) : undefined;

  return {
    head: clean(family.head)!,
    spouse: clean(family.spouse),
    parents: {
      father: clean(family.parents.father),
      mother: clean(family.parents.mother),
    },
    children: family.children.map(child => clean(child)!),
    siblings: family.siblings.map(sibling => clean(sibling)!),
  };
}
