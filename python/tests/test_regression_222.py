"""Regression tests for the 2.2.2 audit fixes (mirrors the Node suite)."""

from indian_fakedata import REFERENCE_DATE, REFERENCE_YEAR, generate, generate_family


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


def test_pune_pins_are_411_and_never_goa_403():
    rows = generate(count=1500, seed=6, constraints={"state": "Maharashtra"})
    pune = [r for r in rows if r["district"] == "Pune"]
    assert len(pune) > 10
    assert all(r["pinCode"].startswith("411") for r in pune)
    assert all(not r["pinCode"].startswith("403") for r in rows)


def test_andhra_pins_never_telangana_range():
    rows = generate(count=1500, seed=6, constraints={"state": "Andhra Pradesh"})
    assert all(515000 <= int(r["pinCode"]) < 539000 for r in rows)


def test_one_district_one_pin_prefix():
    by_district = {}
    for row in generate(count=2000, seed=12):
        key = (row["state"], row["district"])
        by_district.setdefault(key, set()).add(row["pinCode"][:3])
    assert all(len(v) == 1 for v in by_district.values())


def test_geo_clusters_near_own_district():
    rows = generate(count=1500, seed=6, constraints={"state": "Maharashtra"})
    pune = [r for r in rows if r["district"] == "Pune"]
    assert len(pune) > 10
    assert all(abs(r["geo"]["latitude"] - 18.52) < 1.2 for r in pune)
    assert all(abs(r["geo"]["longitude"] - 73.856) < 1.2 for r in pune)


def _full(p):
    return f"{p['firstName']} {p['lastName']}"


def test_family_members_share_head_district_and_address():
    for seed in range(150):
        fam = generate_family(seed=seed)
        head = fam["head"]
        members = [fam.get("spouse"), fam["parents"].get("father"),
                   fam["parents"].get("mother"), *fam["children"], *fam["siblings"]]
        for m in [x for x in members if x]:
            assert m["district"] == head["district"]
            assert m["pinCode"] == head["pinCode"]
            assert m["addressLine"] == head["addressLine"]
            assert m["geo"] == head["geo"]


def test_family_spouses_point_at_each_other():
    couples = 0
    for seed in range(150):
        fam = generate_family(seed=seed)
        if not fam.get("spouse"):
            continue
        couples += 1
        assert fam["spouse"]["spouseName"] == _full(fam["head"])
        assert fam["head"]["spouseName"] == _full(fam["spouse"])
    assert couples > 40


def test_family_parents_and_children_names_match():
    for seed in range(150):
        fam = generate_family(seed=seed)
        head = fam["head"]
        father = fam["parents"].get("father")
        mother = fam["parents"].get("mother")
        if father:
            assert _full(father) == head["fatherName"]
            assert father.get("spouseName") == head["motherName"]
        if mother:
            assert _full(mother) == head["motherName"]
            assert mother.get("spouseName") == head["fatherName"]
        for child in fam["children"]:
            if head["gender"] == "male":
                assert child["fatherName"] == _full(head)
            if head["gender"] == "female":
                assert child["motherName"] == _full(head)
        for sibling in fam["siblings"]:
            assert sibling["fatherName"] == head["fatherName"]
            assert sibling["motherName"] == head["motherName"]
