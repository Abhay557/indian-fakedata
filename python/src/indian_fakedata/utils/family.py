"""
Relational / Family Generation

Given a seed (numeric or string, e.g. "011"), generates the head
profile plus its relational household:

    head -> spouse   (if married/widowed, matching surname & age)
         -> parents  (father + mother, older, same community)
         -> children (age-appropriate, matching surname)
         -> siblings (0-2, overlapping ages, same community)

All relatives are derived deterministically from the SAME seed, so
generate_family(seed="011") always reproduces the same family.
"""

import copy
import math
import re

from indian_fakedata.utils.generator import generate
from indian_fakedata.core.sampler import create_rng, normalize_seed
from indian_fakedata.utils.transliterate import transliterate, script_for_language


def _role_seed(base, role, index=0):
    """Deterministic sub-seed for a family role derived from the base seed.
    FNV-1a of the role string — distinct roles never share a stream."""
    h = 0x811C9DC5
    for ch in str(role):
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    mix = (h ^ ((index + 1) * 0x9E3779B9) ^ base) & 0xFFFFFFFF
    return mix


def _clamp(v, lo, hi):
    return max(lo, min(hi, v))


def _full_name(p):
    return f"{p['firstName']} {p['lastName']}"


def _refresh_native(member):
    script = script_for_language(member["motherTongue"])
    member["nativeScript"] = {
        "script": script,
        "language": member["motherTongue"],
        "firstName": transliterate(member["firstName"], script),
        "lastName": transliterate(member["lastName"], script),
        "district": transliterate(member["district"], script),
        "addressLine": transliterate(member["addressLine"], script),
    }


def _set_member_name(member, first, last):
    """Naam badalne ke baad email/PAN/UPI/native script bhi sahi karo."""
    old_first = member.get("firstName") or ""
    member["firstName"] = first
    member["lastName"] = last
    if member.get("email"):
        domain = member["email"].split("@", 1)[-1] if "@" in member["email"] else "gmail.com"
        clean = lambda s: re.sub(r"[^a-z]", "", s.lower()) or "user"
        member["email"] = f"{clean(first)}.{clean(last)}@{domain}"
    pan = member.get("panNumber") or ""
    if len(pan) == 10:
        member["panNumber"] = pan[:4] + (last[:1].upper() or "A") + pan[5:]
    upi = member.get("upiId") or ""
    if upi and old_first and upi.lower().startswith(old_first.lower()):
        member["upiId"] = first.lower() + upi[len(old_first):]
    _refresh_native(member)


def _align_to_head(member, head):
    """Member ko head ke ghar/district me lao (same household)."""
    for field in ("state", "stateCode", "district", "areaType", "addressLine",
                  "locality", "pinCode", "householdSize", "rationCardType",
                  "motherTongue", "isMigrant", "migrationOriginState"):
        member[field] = head.get(field)
    member["geo"] = dict(head.get("geo") or {})
    member["householdAssets"] = copy.deepcopy(head.get("householdAssets") or {})
    if (member.get("secondLanguage") or "").lower() == (head.get("motherTongue") or "").lower():
        member["secondLanguage"] = None
    if member.get("employmentTimeline"):
        member["employmentTimeline"] = [
            {**s, "location": head["district"]} for s in member["employmentTimeline"]
        ]
    if member.get("lifeEvents"):
        born_detail = (
            f"Born in {head.get('migrationOriginState')}."
            if head.get("isMigrant") and head.get("migrationOriginState")
            else f"Born in {head['district']}."
        )
        events = []
        for e in member["lifeEvents"]:
            e = dict(e)
            if e.get("event") == "born":
                e["detail"] = born_detail
            elif e.get("event") == "migrated" and head.get("migrationOriginState"):
                e["detail"] = f"Migrated from {head['migrationOriginState']} to {head['state']}."
            events.append(e)
        member["lifeEvents"] = events
    _refresh_native(member)


def generate_family(seed=None, constraints=None, max_siblings=2,
                    include_probability_metrics=True, data_dir=None):
    """
    Generate a full relational household from a single seed.

    Returns a dict with keys: head, spouse, parents, children, siblings.
    """
    base = normalize_seed(seed)
    base_constraints = dict(constraints) if constraints else {}

    head = generate(
        count=1, seed=base, constraints=base_constraints,
        include_probability_metrics=include_probability_metrics,
    )[0]

    head_surname = head["lastName"]
    community = {
        "religion": head["religion"],
        "state": head["state"],
        "caste": head["caste"],
        "surname": head_surname,
    }

    family = {"head": head, "spouse": None, "parents": {}, "children": [], "siblings": []}

    # ── Spouse ────────────────────────────────────────────────
    if head.get("maritalStatus") in ("married", "widowed"):
        spouse_gender = "female" if head["gender"] == "male" else "male"
        spouse_min_age = max(21 if spouse_gender == "male" else 18, head["age"] - 5)
        spouse = generate(
            count=1, seed=_role_seed(base, "spouse"),
            constraints={
                **community,
                "gender": spouse_gender,
                "ageRange": {
                    "min": spouse_min_age,
                    "max": max(spouse_min_age, _clamp(head["age"] + 5, 18, 100)),
                },
                "maritalStatus": "married",
            },
            include_probability_metrics=include_probability_metrics,
        )[0]
        spouse_tokens = (head.get("spouseName") or "").split()
        if spouse_tokens:
            _set_member_name(spouse, spouse_tokens[0], " ".join(spouse_tokens[1:]) or head_surname)
        spouse["spouseName"] = _full_name(head)
        if spouse.get("lifeEvents"):
            spouse["lifeEvents"] = [
                {**e, "detail": f"Married {_full_name(head)}."} if e.get("event") == "married" else e
                for e in spouse["lifeEvents"]
            ]
        _align_to_head(spouse, head)
        family["spouse"] = spouse

    # ── Parents ───────────────────────────────────────────────
    parent_rng = create_rng(_role_seed(base, "parents"))
    father_age = _clamp(head["age"] + 23 + int(round(parent_rng.next() * 22)), 41, 100)
    mother_age = _clamp(head["age"] + 20 + int(round(parent_rng.next() * 20)), 38, 100)

    father_tokens = (head.get("fatherName") or "").split()
    mother_tokens = (head.get("motherName") or "").split()

    father = generate(
        count=1, seed=_role_seed(base, "father"),
        constraints={
            **community, "gender": "male",
            "ageRange": {"min": max(0, father_age - 2), "max": min(100, father_age + 2)},
            "maritalStatus": "married",
        },
        include_probability_metrics=include_probability_metrics,
    )[0]
    if father_tokens:
        _set_member_name(father, father_tokens[0], " ".join(father_tokens[1:]) or head_surname)
    _align_to_head(father, head)
    family["parents"]["father"] = father

    mother = generate(
        count=1, seed=_role_seed(base, "mother"),
        constraints={
            **community, "gender": "female",
            "ageRange": {"min": max(0, mother_age - 2), "max": min(100, mother_age + 2)},
            "maritalStatus": "married",
        },
        include_probability_metrics=include_probability_metrics,
    )[0]
    if mother_tokens:
        _set_member_name(mother, mother_tokens[0], " ".join(mother_tokens[1:]) or head_surname)
    _align_to_head(mother, head)
    family["parents"]["mother"] = mother

    if head.get("fatherName"):
        mother["spouseName"] = head["fatherName"]
    if head.get("motherName"):
        father["spouseName"] = head["motherName"]

    # ── Children ──────────────────────────────────────────────
    min_parent_age = 21 if head["gender"] == "male" else 18
    child_count = (
        0
        if head.get("maritalStatus") == "never_married" or head["age"] < min_parent_age
        else head.get("numberOfChildren", 0)
    )
    max_child_age = _clamp(head["age"] - min_parent_age, 0, 100)
    for i in range(child_count):
        child_rng = create_rng(_role_seed(base, "child", i))
        child_age = _clamp(
            max(0, max_child_age - int(round(child_rng.next() * 8))), 0, max_child_age
        )
        child_gender = "male" if child_rng.next() < 0.5 else "female"
        child = generate(
            count=1, seed=_role_seed(base, "child", i),
            constraints={
                **community, "gender": child_gender,
                "ageRange": {
                    "min": max(0, child_age - 2),
                    "max": min(100, child_age + 2, head["age"] - min_parent_age),
                },
                "maritalStatus": "never_married",
            },
            include_probability_metrics=include_probability_metrics,
        )[0]
        _set_member_name(child, child["firstName"], head_surname)
        if head["gender"] == "female":
            child["motherName"] = _full_name(head)
        else:
            child["fatherName"] = _full_name(head)
        spouse = family.get("spouse")
        if spouse:
            if spouse["gender"] == "female":
                child["motherName"] = _full_name(spouse)
            elif spouse["gender"] == "male":
                child["fatherName"] = _full_name(spouse)
        _align_to_head(child, head)
        family["children"].append(child)

    # ── Siblings ──────────────────────────────────────────────
    sibling_rng = create_rng(_role_seed(base, "siblings"))
    sibling_count = min(max_siblings, int(math.floor(sibling_rng.next() * 3)))
    for i in range(sibling_count):
        sibling_gender = "male" if sibling_rng.next() < 0.5 else "female"
        sibling_age = _clamp(head["age"] - 15 + int(round(sibling_rng.next() * 25)), 0, 100)
        sibling = generate(
            count=1, seed=_role_seed(base, "sibling", i),
            constraints={
                **community, "gender": sibling_gender,
                "ageRange": {"min": max(0, sibling_age - 2), "max": min(100, sibling_age + 2)},
            },
            include_probability_metrics=include_probability_metrics,
        )[0]
        _set_member_name(sibling, sibling["firstName"], head_surname)
        if head.get("fatherName"):
            sibling["fatherName"] = head["fatherName"]
        if head.get("motherName"):
            sibling["motherName"] = head["motherName"]
        _align_to_head(sibling, head)
        family["siblings"].append(sibling)

    return family