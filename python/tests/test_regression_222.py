"""Regression tests for the 2.2.2 audit fixes (mirrors the Node suite)."""

from indian_fakedata import REFERENCE_DATE, REFERENCE_YEAR, generate


def _age_at_reference(dob):
    y, m, d = (int(x) for x in dob.split("-"))
    ry, rm, rd = (int(x) for x in REFERENCE_DATE.split("-"))
    age = ry - y
    if rm < m or (rm == m and rd < d):
        age -= 1
    return age


def test_reference_date_is_fixed():
    assert REFERENCE_DATE == "2026-01-01"
    assert REFERENCE_YEAR == 2026


def test_age_matches_dob_at_reference_date():
    for row in generate(count=200, seed=2026):
        assert _age_at_reference(row["dateOfBirth"]) == row["age"]


def test_same_seed_same_profile():
    assert generate(seed=7)[0] == generate(seed=7)[0]


def test_timeline_years_never_pass_reference_year():
    for row in generate(count=150, seed=99):
        for stage in row["educationTimeline"]:
            assert stage["endYear"] <= REFERENCE_YEAR
        for stage in row.get("employmentTimeline") or []:
            assert stage["startYear"] <= REFERENCE_YEAR
        for event in row.get("lifeEvents") or []:
            assert event["year"] <= REFERENCE_YEAR
