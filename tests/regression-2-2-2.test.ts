import { describe, expect, it } from 'vitest';

import { generate, REFERENCE_DATE, REFERENCE_YEAR } from '../src/index.js';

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
