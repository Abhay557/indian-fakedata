/**
 * Relational / Family Generation
 *
 * Given a seed (numeric or string, e.g. "011"), generates the head
 * profile plus its relational household:
 *
 *   head ─┬─ spouse   (if married/widowed, matching surname & age)
 *         ├─ parents  (father + mother, older, same community)
 *         ├─ children (age-appropriate, matching surname)
 *         └─ siblings (0–2, overlapping ages, same community)
 *
 * All relatives are derived deterministically from the SAME seed, so
 * `generateFamily({ seed: "011" })` always reproduces the same family.
 * Names, religion, state, caste, and surname stay consistent across
 * members — e.g. `father.firstName` matches `head.fatherName`.
 */

import { generate } from './generator.js';
import { createRNG, normalizeSeed } from '../core/sampler.js';
import { transliterate, scriptForLanguage } from './transliterate.js';
import type {
  DemographicProfile,
  GenerationConstraints,
  Gender
} from '../types.js';

export interface FamilyOptions {
  /** Reproducibility seed — numeric or string ("011") */
  seed?: number | string;
  /** Constraints applied to the head of the family (religion, state, ...) */
  constraints?: GenerationConstraints;
  /** Max siblings to generate (default: 2) */
  maxSiblings?: number;
  /** Include probability metrics (default: true) */
  includeProbabilityMetrics?: boolean;
  /** Path to a custom data directory */
  dataDir?: string;
}

/** One complete relational unit rooted at a single seed */
export interface FamilyUnit {
  /** The person generated directly from the seed */
  head: DemographicProfile;
  /** Spouse (present when head is married/widowed) */
  spouse?: DemographicProfile;
  /** Parents — father/mother present when head is not an orphan model */
  parents: {
    father?: DemographicProfile;
    mother?: DemographicProfile;
  };
  /** Age-appropriate children (count follows head.numberOfChildren) */
  children: DemographicProfile[];
  /** Siblings with overlapping age ranges */
  siblings: DemographicProfile[];
}

/**
 * Deterministic sub-seed for a family role derived from the base seed.
 * Roles never collide across members while staying fully reproducible.
 */
function roleSeed(base: number, role: string, index = 0): number {
  // FNV-1a of the role string — distinct roles never share a stream
  let h = 0x811c9dc5;
  for (let i = 0; i < role.length; i++) {
    h ^= role.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const mix = (h >>> 0) ^ Math.imul(index + 1, 0x9e3779b9) ^ base;
  return mix >>> 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function fullName(p: DemographicProfile): string {
  return `${p.firstName} ${p.lastName}`;
}

/**
 * Naam badalne ke baad usse jude hue saare fields bhi sahi karo —
 * email, PAN ka surname letter, native script aur UPI. Pehle sirf
 * firstName/lastName badalte the, baaki purane naam pe hi rehte the.
 */
function setMemberName(member: DemographicProfile, first: string, last: string): void {
  const oldFirst = member.firstName;
  member.firstName = first;
  member.lastName = last;
  if (member.email) {
    const domain = member.email.split('@')[1] || 'gmail.com';
    const clean = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '') || 'user';
    member.email = `${clean(first)}.${clean(last)}@${domain}`;
  }
  if (member.panNumber && member.panNumber.length === 10) {
    member.panNumber = member.panNumber.slice(0, 4) + (last.charAt(0) || 'A').toUpperCase() + member.panNumber.slice(5);
  }
  if (member.upiId && oldFirst && member.upiId.toLowerCase().startsWith(oldFirst.toLowerCase())) {
    member.upiId = first.toLowerCase() + member.upiId.slice(oldFirst.length);
  }
  refreshNativeScript(member);
}

function refreshNativeScript(member: DemographicProfile): void {
  const script = scriptForLanguage(member.motherTongue);
  member.nativeScript = {
    script,
    language: member.motherTongue,
    firstName: transliterate(member.firstName, script),
    lastName: transliterate(member.lastName, script),
    district: transliterate(member.district, script),
    addressLine: transliterate(member.addressLine, script),
  };
}

/**
 * Family member ko head ke saath ek hi ghar me lao: same district,
 * address, PIN, geo, household size/assets, mother tongue aur
 * migration history. Pehle har relative apne alag district me rehta
 * tha, isliye aadhe se zyada families split dikhti thi.
 */
function alignToHead(member: DemographicProfile, head: DemographicProfile): void {
  member.state = head.state;
  member.stateCode = head.stateCode;
  member.district = head.district;
  member.areaType = head.areaType;
  member.addressLine = head.addressLine;
  member.locality = head.locality;
  member.pinCode = head.pinCode;
  member.geo = { ...head.geo };
  member.householdSize = head.householdSize;
  member.householdAssets = JSON.parse(JSON.stringify(head.householdAssets));
  member.rationCardType = head.rationCardType;
  member.motherTongue = head.motherTongue;
  if (member.secondLanguage?.toLowerCase() === head.motherTongue.toLowerCase()) {
    member.secondLanguage = undefined;
  }
  member.isMigrant = head.isMigrant;
  member.migrationOriginState = head.migrationOriginState;
  if (member.employmentTimeline) {
    member.employmentTimeline = member.employmentTimeline.map(s => ({ ...s, location: head.district }));
  }
  if (member.lifeEvents) {
    const bornDetail = head.isMigrant && head.migrationOriginState
      ? `Born in ${head.migrationOriginState}.`
      : `Born in ${head.district}.`;
    member.lifeEvents = member.lifeEvents.map(e => {
      if (e.event === 'born') return { ...e, detail: bornDetail };
      if (e.event === 'migrated' && head.migrationOriginState) {
        return { ...e, detail: `Migrated from ${head.migrationOriginState} to ${head.state}.` };
      }
      return e;
    });
  }
  refreshNativeScript(member);
}

/**
 * Generates a full relational household from a single seed.
 *
 * @example
 * ```ts
 * const family = generateFamily({ seed: '011' });
 * family.head.firstName;          // stable for seed '011'
 * family.spouse?.lastName;        // same surname as head
 * family.children.map(c => c.age); // younger than head
 * ```
 */
export function generateFamily(options: FamilyOptions = {}): FamilyUnit {
  const base = normalizeSeed(options.seed);
  const baseConstraints = { ...options.constraints };

  const head = generate({
    seed: base,
    constraints: baseConstraints,
    includeProbabilityMetrics: options.includeProbabilityMetrics,
    dataDir: options.dataDir
  })[0];

  const headSurname = head.lastName;
  const familySeed = `${options.seed ?? base}`;

  // Shared community constraints for every relative
  const community: GenerationConstraints = {
    religion: head.religion,
    state: head.state,
    caste: head.caste,
    surname: headSurname
  };

  const family: FamilyUnit = { head, parents: {}, children: [], siblings: [] };

  // ── Spouse ────────────────────────────────────────────────
  if (head.maritalStatus === 'married' || head.maritalStatus === 'widowed') {
    const spouseGender: Gender = head.gender === 'male' ? 'female' : 'male';
    const spouseMinAge = Math.max(spouseGender === 'male' ? 21 : 18, head.age - 5);
    const spouse = generate({
      seed: roleSeed(base, 'spouse'),
      constraints: {
        ...community,
        gender: spouseGender,
        ageRange: {
          min: spouseMinAge,
          max: Math.max(spouseMinAge, clamp(head.age + 5, 18, 100))
        },
        maritalStatus: 'married'
      },
      includeProbabilityMetrics: options.includeProbabilityMetrics,
      dataDir: options.dataDir
    })[0];

    // Reconcile names so spouse matches head.spouseName exactly, aur
    // spouse ka apna spouseName head pe wapas point kare — pehle spouse
    // kisi aur "Vikash" se married dikhta tha.
    const spouseTokens = head.spouseName?.split(' ') ?? [];
    if (spouseTokens.length > 0) {
      setMemberName(spouse, spouseTokens[0], spouseTokens.slice(1).join(' ') || headSurname);
    }
    spouse.spouseName = fullName(head);
    if (spouse.lifeEvents) {
      spouse.lifeEvents = spouse.lifeEvents.map(e =>
        e.event === 'married' ? { ...e, detail: `Married ${fullName(head)}.` } : e);
    }
    alignToHead(spouse, head);
    family.spouse = spouse;
  }

  // ── Parents ───────────────────────────────────────────────
  // Father: head.age + 21..45; Mother: head.age + 18..40. The +2 slack
  // keeps the sampled ±2 window on the legal side of each gap.
  const parentRng = createRNG(roleSeed(base, 'parents'));
  const fatherAge = clamp(head.age + 23 + Math.round(parentRng.next() * 22), 41, 100);
  const motherAge = clamp(head.age + 20 + Math.round(parentRng.next() * 20), 38, 100);

  const fatherTokens = head.fatherName?.split(' ') ?? [];
  const motherTokens = head.motherName?.split(' ') ?? [];

  const father = generate({
    seed: roleSeed(base, 'father'),
    constraints: {
      ...community,
      gender: 'male',
      ageRange: { min: Math.max(0, fatherAge - 2), max: Math.min(100, fatherAge + 2) },
      maritalStatus: 'married'
    },
    includeProbabilityMetrics: options.includeProbabilityMetrics,
    dataDir: options.dataDir
  })[0];
  if (fatherTokens.length > 0) {
    setMemberName(father, fatherTokens[0], fatherTokens.slice(1).join(' ') || headSurname);
  }
  alignToHead(father, head);
  family.parents.father = father;

  const mother = generate({
    seed: roleSeed(base, 'mother'),
    constraints: {
      ...community,
      gender: 'female',
      ageRange: { min: Math.max(0, motherAge - 2), max: Math.min(100, motherAge + 2) },
      maritalStatus: 'married'
    },
    includeProbabilityMetrics: options.includeProbabilityMetrics,
    dataDir: options.dataDir
  })[0];
  if (motherTokens.length > 0) {
    // head.motherName uses the mother's (maiden) surname — keep it
    setMemberName(mother, motherTokens[0], motherTokens.slice(1).join(' ') || headSurname);
  }
  alignToHead(mother, head);
  family.parents.mother = mother;

  // Cross-link parents' spouse names
  if (head.fatherName) mother.spouseName = head.fatherName;
  if (head.motherName) father.spouseName = head.motherName;

  // ── Children ──────────────────────────────────────────────
  const minParentAge = head.gender === 'male' ? 21 : 18;
  const childCount = head.maritalStatus === 'never_married' || head.age < minParentAge
    ? 0
    : head.numberOfChildren;
  const maxChildAge = clamp(head.age - minParentAge, 0, 100);
  for (let i = 0; i < childCount; i++) {
    const childRng = createRNG(roleSeed(base, 'child', i));
    const childAge = clamp(Math.max(0, maxChildAge - Math.round(childRng.next() * 8)), 0, maxChildAge);
    const childGender: Gender = childRng.next() < 0.5 ? 'male' : 'female';
    const child = generate({
      seed: roleSeed(base, 'child', i),
      constraints: {
        ...community,
        gender: childGender,
        ageRange: {
          min: Math.max(0, childAge - 2),
          max: Math.min(100, childAge + 2, head.age - minParentAge)
        },
        maritalStatus: 'never_married'
      },
      includeProbabilityMetrics: options.includeProbabilityMetrics,
      dataDir: options.dataDir
    })[0];
    setMemberName(child, child.firstName, headSurname);
    if (head.gender === 'female') child.motherName = fullName(head);
    if (head.gender === 'male') child.fatherName = fullName(head);
    if (family.spouse) {
      if (family.spouse.gender === 'female') child.motherName = fullName(family.spouse);
      if (family.spouse.gender === 'male') child.fatherName = fullName(family.spouse);
    }
    alignToHead(child, head);
    family.children.push(child);
  }

  // ── Siblings ──────────────────────────────────────────────
  const siblingRng = createRNG(roleSeed(base, 'siblings'));
  const siblingCount = Math.min(options.maxSiblings ?? 2, Math.floor(siblingRng.next() * 3));
  for (let i = 0; i < siblingCount; i++) {
    const siblingGender: Gender = siblingRng.next() < 0.5 ? 'male' : 'female';
    const siblingAge = clamp(head.age - 15 + Math.round(siblingRng.next() * 25), 0, 100);
    const sibling = generate({
      seed: roleSeed(base, 'sibling', i),
      constraints: {
        ...community,
        gender: siblingGender,
        ageRange: { min: Math.max(0, siblingAge - 2), max: Math.min(100, siblingAge + 2) }
      },
      includeProbabilityMetrics: options.includeProbabilityMetrics,
      dataDir: options.dataDir
    })[0];
    setMemberName(sibling, sibling.firstName, headSurname);
    if (head.fatherName) sibling.fatherName = head.fatherName;
    if (head.motherName) sibling.motherName = head.motherName;
    alignToHead(sibling, head);
    family.siblings.push(sibling);
  }

  return family;
}