import { describe, expect, it } from 'vitest';

import { execSync } from 'child_process';
import { generate, generateEnriched, generateFamily, stripPII, transliterate, validateProfile, REFERENCE_DATE, REFERENCE_YEAR } from '../src/index.js';
import {
  findUnknownFields, flattenObject, escapeCSVValue, getPathValue,
  pickRecordFields, createStatsCounters, updateStatsCounters, formatStatsCounters,
} from '../src/utils/cli-stream.js';

// New suite for the 2.2.2 audit fixes. Old slow/flaky suites are removed
// at the end; this file carries the regression tests for every fix.

function ageAtReference(dob: string): number {
  const [y, m, d] = dob.split('-').map(Number);
  const [ry, rm, rd] = REFERENCE_DATE.split('-').map(Number);
  let age = ry - y;
  if (rm < m || (rm === m && rd < d)) age--;
  return age;
}

describe('fixed reference date (same seed, same profile every day)', () => {
  it('exports a fixed reference date in 2026', () => {
    expect(REFERENCE_DATE).toBe('2026-01-01');
    expect(REFERENCE_YEAR).toBe(2026);
  });

  it('age matches dateOfBirth at the reference date, for many profiles', () => {
    const rows = generate({ count: 300, seed: 2026 });
    for (const r of rows) expect(ageAtReference(r.dateOfBirth)).toBe(r.age);
  });

  it('same seed twice gives the same dateOfBirth and timelines', () => {
    const a = generate({ seed: 7 })[0];
    const b = generate({ seed: 7 })[0];
    expect(b.dateOfBirth).toBe(a.dateOfBirth);
    expect(b).toEqual(a);
  });

  it('timeline years never go past the reference year', () => {
    const rows = generate({ count: 200, seed: 99 });
    for (const r of rows) {
      for (const e of r.educationTimeline) expect(e.endYear).toBeLessThanOrEqual(REFERENCE_YEAR);
      for (const s of r.employmentTimeline ?? []) expect(s.startYear).toBeLessThanOrEqual(REFERENCE_YEAR);
      for (const e of r.lifeEvents ?? []) expect(e.year).toBeLessThanOrEqual(REFERENCE_YEAR);
    }
  });
});

describe('PIN and geo follow the district', () => {
  it('Pune profiles get 411 PINs, never Goa 403 PINs', () => {
    const rows = generate({ count: 2000, seed: 6, constraints: { state: 'Maharashtra' } });
    const pune = rows.filter(p => p.district === 'Pune');
    expect(pune.length).toBeGreaterThan(10);
    for (const p of pune) expect(p.pinCode.startsWith('411')).toBe(true);
    for (const p of rows) expect(p.pinCode.startsWith('403')).toBe(false);
  });

  it('Andhra Pradesh profiles never get Telangana (500-509) PINs', () => {
    const rows = generate({ count: 2000, seed: 6, constraints: { state: 'Andhra Pradesh' } });
    for (const p of rows) {
      const pin = Number(p.pinCode);
      expect(pin).toBeGreaterThanOrEqual(515000);
      expect(pin).toBeLessThan(539000);
    }
  });

  it('one district always keeps one PIN prefix', () => {
    const rows = generate({ count: 3000, seed: 12 });
    const byDistrict = new Map<string, Set<string>>();
    for (const p of rows) {
      const set = byDistrict.get(`${p.state}|${p.district}`) ?? new Set<string>();
      set.add(p.pinCode.slice(0, 3));
      byDistrict.set(`${p.state}|${p.district}`, set);
    }
    let checked = 0;
    for (const set of byDistrict.values()) if (set.size > 1) checked++;
    expect(checked).toBe(0);
  });

  it('geo points cluster near their own district, not the capital', () => {
    const rows = generate({ count: 2000, seed: 6, constraints: { state: 'Maharashtra' } });
    const pune = rows.filter(p => p.district === 'Pune');
    expect(pune.length).toBeGreaterThan(10);
    for (const p of pune) {
      expect(Math.abs(p.geo.latitude - 18.52)).toBeLessThan(1.2);
      expect(Math.abs(p.geo.longitude - 73.856)).toBeLessThan(1.2);
    }
    const ap = generate({ count: 3000, seed: 8, constraints: { state: 'Andhra Pradesh' } });
    const vizag = ap.filter(p => p.district === 'Visakhapatnam');
    expect(vizag.length).toBeGreaterThan(5);
    for (const p of vizag) {
      expect(Math.abs(p.geo.latitude - 17.69)).toBeLessThan(1.2);
      expect(Math.abs(p.geo.longitude - 83.22)).toBeLessThan(1.2);
    }
  });
});

describe('families link up with each other', () => {
  const full = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

  it('every member lives in the head district with head address and PIN', () => {
    for (let seed = 0; seed < 200; seed++) {
      const f = generateFamily({ seed });
      const members = [f.spouse, f.parents.father, f.parents.mother, ...f.children, ...f.siblings]
        .filter(Boolean) as any[];
      for (const m of members) {
        expect(m.district).toBe(f.head.district);
        expect(m.pinCode).toBe(f.head.pinCode);
        expect(m.addressLine).toBe(f.head.addressLine);
        expect(m.geo).toEqual(f.head.geo);
      }
    }
  });

  it('spouses point at each other by full name', () => {
    let couples = 0;
    for (let seed = 0; seed < 200; seed++) {
      const f = generateFamily({ seed });
      if (!f.spouse) continue;
      couples++;
      expect(f.spouse.spouseName).toBe(full(f.head));
      expect(f.head.spouseName).toBe(full(f.spouse));
    }
    expect(couples).toBeGreaterThan(50);
  });

  it('seed 1 spouse is not married to a stranger in another district', () => {
    const f = generateFamily({ seed: 1 });
    if (f.spouse) {
      expect(f.spouse.spouseName).toBe(full(f.head));
      expect(f.spouse.district).toBe(f.head.district);
    }
  });

  it('parents cross-link and children/siblings name the right parents', () => {
    for (let seed = 0; seed < 200; seed++) {
      const f = generateFamily({ seed });
      if (f.parents.father) expect(full(f.parents.father)).toBe(f.head.fatherName);
      if (f.parents.mother) expect(full(f.parents.mother)).toBe(f.head.motherName);
      if (f.parents.father) expect(f.parents.father.spouseName).toBe(f.head.motherName);
      if (f.parents.mother) expect(f.parents.mother.spouseName).toBe(f.head.fatherName);
      for (const c of f.children) {
        if (f.head.gender === 'male') expect(c.fatherName).toBe(full(f.head));
        if (f.head.gender === 'female') expect(c.motherName).toBe(full(f.head));
        if (f.spouse?.gender === 'female') expect(c.motherName).toBe(full(f.spouse));
        if (f.spouse?.gender === 'male') expect(c.fatherName).toBe(full(f.spouse));
      }
      for (const s of f.siblings) {
        expect(s.fatherName).toBe(f.head.fatherName);
        expect(s.motherName).toBe(f.head.motherName);
      }
    }
  });
});

describe('stripPII does not leak', () => {
  it('masked names do not appear anywhere, life events included', () => {
    const orig = generate({ count: 200, seed: 42 }).find(p => p.spouseName)!;
    const clean = stripPII(orig, { maskNames: true });
    const json = JSON.stringify(clean);
    for (const name of [orig.spouseName, orig.fatherName, orig.motherName,
      `${orig.firstName} ${orig.lastName}`]) {
      expect(json).not.toContain(name!);
    }
    for (const e of clean.lifeEvents ?? []) expect(e.detail).not.toContain(orig.spouseName!);
  });

  it('clears dateOfBirth, locality and seed so the original cannot be rebuilt', () => {
    const orig = generate({ seed: 42 })[0];
    const clean = stripPII(orig);
    expect(clean.dateOfBirth).toBe('');
    expect(clean.locality).toBe('');
    expect(clean.seed).toBe(0);
    expect(clean.seed).not.toBe(orig.seed);
    const rebuilt = generate({ seed: clean.seed })[0];
    expect(rebuilt.firstName).not.toBe(orig.firstName);
  });

  it('scrubs identifier patterns inside nested text and never mutates input', () => {
    const orig: any = generate({ seed: 42 })[0];
    orig.lifeEvents = [{ year: 2020, event: 'married', detail: `Aadhaar ${orig.aadhaarNumber} phone ${orig.phoneNumber}` }];
    const clean = stripPII(orig, { maskNames: true });
    const json = JSON.stringify(clean);
    expect(json).not.toContain(orig.aadhaarNumber);
    expect(json).not.toContain(orig.phoneNumber);
    expect(orig.dateOfBirth.length).toBeGreaterThan(0);
    expect(orig.lifeEvents[0].detail).toContain(orig.aadhaarNumber);
    clean.lifeEvents![0].detail = 'changed';
    expect(orig.lifeEvents[0].detail).not.toBe('changed');
  });
});

describe('no contradictions inside one profile', () => {
  const rows = generate({ count: 3000, seed: 12345 });

  it('migrant is not "born in" the current district', () => {
    for (const p of rows) {
      if (!p.isMigrant) continue;
      expect(p.lifeEvents?.[0]?.detail).not.toContain(p.district);
      expect(p.lifeEvents?.[0]?.detail).toContain(p.migrationOriginState!);
    }
  });

  it('bank account implies household banking', () => {
    for (const p of rows) {
      if (p.bankAccountNumber) expect(p.householdAssets.bankingService).toBe(true);
    }
  });

  it('married never lives alone (household size at least 2)', () => {
    for (const p of rows) {
      if (p.maritalStatus === 'married') expect(p.householdSize).toBeGreaterThanOrEqual(2);
    }
  });

  it('vehicle type matches household scooter/car', () => {
    for (const p of rows) {
      if (p.vehicleType === 'two_wheeler') expect(p.householdAssets.hasScooter).toBe(true);
      if (p.vehicleType === 'four_wheeler') expect(p.householdAssets.hasCar).toBe(true);
    }
  });

  it('smartphone implies household has a phone', () => {
    for (const p of rows) {
      if (p.hasSmartphone) expect(p.householdAssets.hasPhone).toBe(true);
    }
  });

  it('non-worker has no current job in the timeline', () => {
    for (const p of rows) {
      if (p.occupation !== 'non_worker') continue;
      expect((p.employmentTimeline ?? []).some(s => s.status === 'current')).toBe(false);
    }
  });

  it('under 18 never owns a vehicle', () => {
    for (const p of rows) {
      if (p.age >= 18) continue;
      expect(p.vehicleType ?? 'none').toBe('none');
      expect(p.vehicleRegistration).toBeUndefined();
    }
  });
});

describe('children do not get grown-up documents', () => {
  it('under-13 profiles have no personal phone, email or smartphone', () => {
    const rows = generate({ count: 200, seed: 31, constraints: { ageRange: { min: 3, max: 5 } } });
    for (const p of rows) {
      expect(p.phoneNumber).toBe('');
      expect(p.email).toBe('');
      expect(p.hasSmartphone).toBe(false);
      expect(p.usesSocialMedia).toBe(false);
    }
  });

  it('under-18 profiles have no credit score and no loans', () => {
    const rows = generate({ count: 100, seed: 32, constraints: { ageRange: { min: 10, max: 17 } } });
    for (const p of rows) {
      expect(p.householdEconomy!.creditHistory.score).toBe(0);
      expect(p.householdEconomy!.loans).toEqual([]);
    }
  });

  it('child enriched output has no credit score and no loan application form', () => {
    const [enr] = generateEnriched({
      count: 1, seed: 31, constraints: { ageRange: { min: 3, max: 5 } },
      includeOutcomes: true, narrativeTypes: ['loan_application'],
    });
    expect(enr.outcomes!.credit.creditScore).toBe(0);
    expect(enr.outcomes!.credit.loanApprovalProbability).toBe(0);
    expect(enr.outcomes!.credit.approvedLoanAmountINR).toBeUndefined();
    const doc = enr.narratives![0];
    expect(doc.content).toContain('minor');
    expect(doc.content).not.toContain('PERSONAL LOAN APPLICATION FORM');
  });
});

describe('impossible constraints throw instead of returning nonsense', () => {
  it('married child constraint throws', () => {
    expect(() => generate({
      count: 5, seed: 99,
      constraints: { ageRange: { min: 0, max: 8 }, maritalStatus: 'married' },
    })).toThrow(/maritalStatus/);
  });

  it('8-year-old graduate constraint throws', () => {
    expect(() => generate({
      count: 5, seed: 99,
      constraints: { ageRange: { min: 8, max: 8 }, education: 'graduate' },
    })).toThrow(/education/);
  });

  it('child cultivator constraint throws', () => {
    expect(() => generate({
      count: 5, seed: 99,
      constraints: { ageRange: { min: 10, max: 12 }, occupation: 'cultivator' },
    })).toThrow(/occupation/);
  });

  it('possible constraints still work: married without ageRange is an adult', () => {
    const rows = generate({ count: 50, seed: 7, constraints: { maritalStatus: 'married', gender: 'male' } });
    for (const p of rows) {
      expect(p.maritalStatus).toBe('married');
      expect(p.age).toBeGreaterThanOrEqual(21);
    }
    const grads = generate({ count: 20, seed: 7, constraints: { education: 'graduate' } });
    for (const p of grads) {
      expect(p.education).toBe('graduate');
      expect(p.age).toBeGreaterThanOrEqual(18);
    }
  });
});

describe('validateProfile actually checks formats and contradictions', () => {
  const base = () => JSON.parse(JSON.stringify(generate({ seed: 7 })[0]));

  it('rejects the fake Aadhaar 111111111111 and bad checksums', () => {
    const p = base();
    p.aadhaarNumber = '111111111111';
    const r = validateProfile(p);
    expect(r.valid).toBe(false);
    expect(r.errors.join('|')).toContain('aadhaarNumber');
    const q = base();
    // Flip the last digit of a valid number — Verhoeff always catches this.
    const last = Number(q.aadhaarNumber.slice(-1));
    q.aadhaarNumber = q.aadhaarNumber.slice(0, -1) + String((last + 1) % 10);
    expect(validateProfile(q).valid).toBe(false);
  });

  it('rejects PIN 000000 and accepts real PINs', () => {
    const p = base();
    p.pinCode = '000000';
    expect(validateProfile(p).valid).toBe(false);
    expect(validateProfile(p).errors.join('|')).toContain('pinCode');
    expect(validateProfile(base()).valid).toBe(true);
  });

  it('rejects a married 5-year-old living alone', () => {
    const p = base();
    p.age = 5;
    p.gender = 'female';
    p.maritalStatus = 'married';
    p.householdSize = 1;
    const r = validateProfile(p);
    expect(r.valid).toBe(false);
    expect(r.errors.join('|')).toContain('maritalStatus');
    expect(r.errors.join('|')).toContain('householdSize');
  });

  it('rejects age that does not match dateOfBirth', () => {
    const p = base();
    p.age = p.age + 3;
    expect(validateProfile(p).valid).toBe(false);
    expect(validateProfile(p).errors.join('|')).toContain('dateOfBirth');
  });

  it('generated profiles (adults, teens, small kids) all validate clean', () => {
    const rows = [
      ...generate({ count: 400, seed: 2024 }),
      ...generate({ count: 100, seed: 2025, constraints: { ageRange: { min: 13, max: 17 } } }),
      ...generate({ count: 100, seed: 2026, constraints: { ageRange: { min: 0, max: 12 } } }),
    ];
    for (const p of rows) {
      const r = validateProfile(p);
      expect(r.errors).toEqual([]);
      expect(r.valid).toBe(true);
    }
  });
});

describe('names are not titles and Rahul is not a girl name', () => {
  const rows = generate({ count: 6000, seed: 777 });
  const honorifics = new Set(['mis', 'mrs', 'mr', 'ms', 'smt', 'shri', 'shrimati', 'sushri']);

  it('no female profile is named Rahul', () => {
    const femaleRahul = rows.filter(p => p.firstName === 'Rahul' && p.gender === 'female');
    expect(femaleRahul.length).toBe(0);
  });

  it('honorifics never appear as first names (self or parents/spouse)', () => {
    for (const p of rows) {
      expect(honorifics.has(p.firstName.toLowerCase())).toBe(false);
      expect(honorifics.has(p.fatherName.split(' ')[0].toLowerCase())).toBe(false);
      expect(honorifics.has(p.motherName.split(' ')[0].toLowerCase())).toBe(false);
      if (p.spouseName) expect(honorifics.has(p.spouseName.split(' ')[0].toLowerCase())).toBe(false);
    }
  });
});

describe('native script single-syllable names spell right', () => {
  it('Das is दास not दस, Ram is राम, Lal is लाल', () => {
    expect(transliterate('Das', 'Devanagari')).toBe('दास');
    expect(transliterate('Ram', 'Devanagari')).toBe('राम');
    expect(transliterate('Lal', 'Devanagari')).toBe('लाल');
    expect(transliterate('Nath', 'Devanagari')).toBe('नाथ');
  });

  it('short-a names with clusters stay short (Pant पंत)', () => {
    expect(transliterate('Pant', 'Devanagari')).toBe('पंत');
    expect(transliterate('Kumar', 'Devanagari')).toBe('कुमर');
  });
});

describe('CLI --fields validates field names', () => {
  it('findUnknownFields flags nope and bad nested paths, allows optional fields', () => {
    const probe = generate({ seed: 7 })[0];
    expect(findUnknownFields(probe, ['firstName', 'state', 'appearance.skinTone'])).toEqual([]);
    expect(findUnknownFields(probe, ['nope'])).toEqual(['nope']);
    expect(findUnknownFields(probe, ['appearance.nope'])).toEqual(['appearance.nope']);
    expect(findUnknownFields(probe, ['spouseName', 'vehicleRegistration'])).toEqual([]);
  });

  it('CLI exits 1 with an error for --fields nope (no empty object)', () => {
    let stderr = '';
    try {
      execSync('npx tsx src/cli.ts -c 2 --seed 7 --fields nope', { stdio: 'pipe' });
    } catch (e: any) {
      stderr = String(e.stderr ?? '');
    }
    expect(stderr).toContain('unknown field');
    expect(stderr).toContain('nope');
  }, 60000);
});

// Unit tests moved here from the deleted slow cli.test.ts (20 process
// spawns, ~100s). These cover the same helpers without spawning anything.
describe('cli streaming helpers', () => {
  it('flattens nested objects and escapes CSV values', () => {
    const flat = flattenObject({
      id: '123', name: { first: 'Abhay', last: 'Mourya' },
      stats: { iq: 120, personality: { openness: 80 } },
      interests: ['music', 'sports'],
    });
    expect(flat.id).toBe('123');
    expect(flat.name_first).toBe('Abhay');
    expect(flat.stats_personality_openness).toBe(80);
    expect(flat.interests).toBe('music; sports');
    expect(escapeCSVValue('a,b')).toBe('"a,b"');
    expect(escapeCSVValue('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCSVValue(null)).toBe('');
    expect(escapeCSVValue(42)).toBe('42');
  });

  it('picks fields by dot path and skips missing ones', () => {
    const record = {
      firstName: 'Abhay', state: 'Punjab',
      appearance: { skinTone: 'wheatish', build: 'average' },
    };
    expect(pickRecordFields(record, ['firstName', 'appearance.skinTone', 'nope'])).toEqual({
      firstName: 'Abhay',
      'appearance.skinTone': 'wheatish',
    });
    expect(getPathValue(record, 'appearance.build')).toBe('average');
    expect(getPathValue(record, 'appearance.missing')).toBeUndefined();
  });

  it('counts stats categories and formats a readable summary', () => {
    const stats = createStatsCounters();
    updateStatsCounters(stats, { religion: 'Hindu', state: 'Punjab', gender: 'male', areaType: 'rural', education: 'primary', occupation: 'cultivator' });
    updateStatsCounters(stats, { profile: { religion: 'Muslim', state: 'Punjab', gender: 'female', areaType: 'urban', education: 'graduate', occupation: 'other_worker' } });
    updateStatsCounters(stats, null);
    const lines = formatStatsCounters(stats);
    expect(lines[0]).toBe('[Stats] 2 profiles');
    expect(lines.join('\n')).toContain('religion: Hindu 1 (50.0%), Muslim 1 (50.0%)');
    expect(lines.join('\n')).toContain('state: Punjab 2 (100.0%)');
  });
});
