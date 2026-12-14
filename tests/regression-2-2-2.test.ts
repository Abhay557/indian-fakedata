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
