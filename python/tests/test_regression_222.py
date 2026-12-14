"""Regression tests for the 2.2.2 audit fixes (mirrors the Node suite)."""

import copy

from indian_fakedata import REFERENCE_DATE, REFERENCE_YEAR, generate, generate_enriched, generate_family, strip_pii, validate_profile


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


def test_strip_pii_masked_names_do_not_leak_anywhere():
    orig = next(p for p in generate(count=200, seed=42) if p.get("spouseName"))
    clean = strip_pii(orig, mask_names=True)
    import json as _json
    blob = _json.dumps(clean, ensure_ascii=False)
    for name in (orig["spouseName"], orig["fatherName"], orig["motherName"],
                 f"{orig['firstName']} {orig['lastName']}"):
        assert name not in blob
    for event in clean.get("lifeEvents") or []:
        assert orig["spouseName"] not in event["detail"]


def test_strip_pii_clears_dob_locality_and_seed():
    orig = generate(seed=42)[0]
    clean = strip_pii(orig)
    assert clean["dateOfBirth"] == ""
    assert clean["locality"] == ""
    assert clean["seed"] == 0
    assert clean["seed"] != orig["seed"]
    rebuilt = generate(seed=clean["seed"])[0]
    assert rebuilt["firstName"] != orig["firstName"]


def test_strip_pii_scrubs_nested_text_and_does_not_mutate():
    orig = generate(seed=42)[0]
    orig = {**orig, "lifeEvents": [{"year": 2020, "event": "married",
                                     "detail": f"Aadhaar {orig['aadhaarNumber']}"}]}
    clean = strip_pii(orig, mask_names=True)
    assert orig["aadhaarNumber"] not in str(clean)
    assert orig["aadhaarNumber"] in orig["lifeEvents"][0]["detail"]
    clean["lifeEvents"][0]["detail"] = "changed"
    assert orig["lifeEvents"][0]["detail"] != "changed"


def test_no_contradictions_inside_profile():
    rows = generate(count=2000, seed=12345)
    for p in rows:
        if p.get("isMigrant"):
            born = (p.get("lifeEvents") or [{}])[0].get("detail", "")
            assert p["district"] not in born
            assert p["migrationOriginState"] in born
        if p.get("bankAccountNumber"):
            assert p["householdAssets"]["bankingService"] is True
        if p.get("maritalStatus") == "married":
            assert p["householdSize"] >= 2
        if p.get("vehicleType") == "two_wheeler":
            assert p["householdAssets"]["hasScooter"] is True
        if p.get("vehicleType") == "four_wheeler":
            assert p["householdAssets"]["hasCar"] is True
        if p.get("hasSmartphone"):
            assert p["householdAssets"]["hasPhone"] is True
        if p.get("occupation") == "non_worker":
            assert not any(s.get("status") == "current"
                           for s in p.get("employmentTimeline") or [])
        if p["age"] < 18:
            assert p.get("vehicleType") in (None, "none")
            assert p.get("vehicleRegistration") is None


def test_children_have_no_phone_email_or_smartphone():
    rows = generate(count=150, seed=31, constraints={"ageRange": {"min": 3, "max": 5}})
    for p in rows:
        assert p["phoneNumber"] == ""
        assert p["email"] == ""
        assert p["hasSmartphone"] is False
        assert p["usesSocialMedia"] is False


def test_minors_have_no_credit_score_or_loans():
    rows = generate(count=80, seed=32, constraints={"ageRange": {"min": 10, "max": 17}})
    for p in rows:
        assert p["householdEconomy"]["creditHistory"]["score"] == 0
        assert p["householdEconomy"]["loans"] == []


def test_child_enriched_has_no_loan_application():
    enr = generate_enriched(count=1, seed=31, constraints={"ageRange": {"min": 3, "max": 5}},
                             include_outcomes=True, narrative_types=["loan_application"])[0]
    assert enr["outcomes"]["credit"]["creditScore"] == 0
    assert enr["outcomes"]["credit"]["loanApprovalProbability"] == 0
    assert not enr["outcomes"]["credit"].get("approvedLoanAmountINR")
    doc = enr["narratives"][0]
    assert "minor" in doc["content"]
    assert "APPLICATION FORM" not in doc["content"]


def test_married_child_constraint_throws():
    import pytest
    with pytest.raises(ValueError, match="maritalStatus"):
        generate(count=5, seed=99,
                 constraints={"ageRange": {"min": 0, "max": 8}, "maritalStatus": "married"})


def test_child_graduate_constraint_throws():
    import pytest
    with pytest.raises(ValueError, match="education"):
        generate(count=5, seed=99,
                 constraints={"ageRange": {"min": 8, "max": 8}, "education": "graduate"})


def test_child_cultivator_constraint_throws():
    import pytest
    with pytest.raises(ValueError, match="occupation"):
        generate(count=5, seed=99,
                 constraints={"ageRange": {"min": 10, "max": 12}, "occupation": "cultivator"})


def test_married_without_age_range_is_adult():
    rows = generate(count=30, seed=7,
                    constraints={"maritalStatus": "married", "gender": "male"})
    assert all(r["age"] >= 21 for r in rows)
    grads = generate(count=15, seed=7, constraints={"education": "graduate"})
    assert all(r["education"] == "graduate" and r["age"] >= 18 for r in grads)


def _base_profile():
    return copy.deepcopy(generate(seed=7)[0])


def test_validate_rejects_fake_aadhaar_and_zero_pin():
    p = _base_profile()
    p["aadhaarNumber"] = "111111111111"
    result = validate_profile(p)
    assert result["valid"] is False
    assert "aadhaarNumber" in "|".join(result["errors"])

    p = _base_profile()
    p["pinCode"] = "000000"
    result = validate_profile(p)
    assert result["valid"] is False
    assert "pinCode" in "|".join(result["errors"])


def test_validate_rejects_married_5_year_old_living_alone():
    p = _base_profile()
    p["age"] = 5
    p["gender"] = "female"
    p["maritalStatus"] = "married"
    p["householdSize"] = 1
    result = validate_profile(p)
    assert result["valid"] is False
    joined = "|".join(result["errors"])
    assert "maritalStatus" in joined
    assert "householdSize" in joined


def test_generated_profiles_validate_clean_all_ages():
    rows = (generate(count=300, seed=2024)
            + generate(count=80, seed=2025, constraints={"ageRange": {"min": 13, "max": 17}})
            + generate(count=80, seed=2026, constraints={"ageRange": {"min": 0, "max": 12}}))
    for p in rows:
        result = validate_profile(p)
        assert result["errors"] == []
        assert result["valid"] is True


def test_no_female_rahul_and_no_honorific_first_names():
    honorifics = {"mis", "mrs", "mr", "ms", "smt", "shri", "shrimati", "sushri"}
    rows = generate(count=4000, seed=777)
    assert not [p for p in rows if p["firstName"] == "Rahul" and p["gender"] == "female"]
    for p in rows:
        assert p["firstName"].lower() not in honorifics
        assert p["fatherName"].split()[0].lower() not in honorifics
        assert p["motherName"].split()[0].lower() not in honorifics
        if p.get("spouseName"):
            assert p["spouseName"].split()[0].lower() not in honorifics


def test_database_is_loaded_once_not_every_call():
    from indian_fakedata import load_database
    assert load_database() is load_database()


def test_native_script_single_syllable_long_a():
    from indian_fakedata import transliterate
    assert transliterate("Das", "Devanagari") == "दास"
    assert transliterate("Ram", "Devanagari") == "राम"
    assert transliterate("Lal", "Devanagari") == "लाल"
    assert transliterate("Nath", "Devanagari") == "नाथ"
    assert transliterate("Pant", "Devanagari") == "पंत"


def test_find_unknown_fields_flags_nope():
    from indian_fakedata.utils.exporter import find_unknown_fields
    probe = generate(seed=7)[0]
    assert find_unknown_fields(probe, ["firstName", "appearance.skinTone"]) == []
    assert find_unknown_fields(probe, ["nope"]) == ["nope"]
    assert find_unknown_fields(probe, ["appearance.nope"]) == ["appearance.nope"]
    assert find_unknown_fields(probe, ["spouseName"]) == []


def test_cli_fields_nope_exits_with_error():
    import subprocess
    import sys
    res = subprocess.run(
        [sys.executable, "-m", "indian_fakedata", "-c", "2", "--seed", "7",
         "--fields", "nope"],
        capture_output=True, text=True, timeout=120)
    assert res.returncode == 1
    assert "unknown field" in res.stderr
    assert "nope" in res.stderr
