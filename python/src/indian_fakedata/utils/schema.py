"""
Profile JSON Schema + Validator (v2.0.9)

Mirrors the TypeScript implementation (src/utils/schema.ts): a
zero-dependency, hand-written validator for profile dicts. Use it to check
library output (or foreign data claiming the same shape) before feeding it
into training pipelines, exports or agent frameworks::

    from indian_fakedata import generate, validate_profile
    p = generate(count=1, seed=7)[0]
    result = validate_profile(p)  # {"valid": True, "errors": []}

``get_profile_schema()`` returns the machine-readable schema (JSON Schema
draft-07 style) so other tools can validate without this library.
"""

import re

from indian_fakedata.utils.identifiers import REFERENCE_YEAR

GENERATOR_RE = re.compile(r"^indian-fakedata@\d+\.\d+\.\d+$")

# Verhoeff tables (same as identifiers.py) for the Aadhaar checksum check.
_VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
_VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]


def _verhoeff_valid(digits):
    c = 0
    for i, ch in enumerate(reversed(digits)):
        c = _VERHOEFF_D[c][_VERHOEFF_P[i % 8][int(ch)]]
    return c == 0


def _min_age_for_education(education):
    return {
        "primary": 6, "middle": 11, "secondary": 14, "higher_secondary": 16,
        "graduate": 18, "postgraduate": 18, "technical_diploma": 18,
        "professional_degree": 18,
    }.get(education, 0)

ENUMS = {
    "gender": ["male", "female", "other"],
    "socialCategory": ["SC", "ST", "OBC", "General"],
    "areaType": ["urban", "rural"],
    "education": [
        "illiterate", "literate_below_primary", "primary", "middle", "secondary",
        "higher_secondary", "graduate", "postgraduate", "technical_diploma",
        "professional_degree",
    ],
    "occupation": [
        "cultivator", "agricultural_labourer", "household_industry",
        "other_worker", "non_worker",
    ],
    "maritalStatus": ["never_married", "married", "widowed", "divorced_separated"],
    "dietaryPreference": ["vegetarian", "non_vegetarian", "eggetarian", "vegan"],
    "disability": [
        "none", "visual", "hearing", "speech", "locomotor", "mental_illness",
        "mental_retardation", "multiple",
    ],
    "rationCardType": ["APL", "BPL", "AAY", "AY", "none"],
    "healthInsurance": ["pmjay", "esis", "cghs", "private", "none"],
    "politicalLeaning": [
        "nationalist_right", "centre_right", "centrist", "centre_left",
        "leftist", "regionalist", "apolitical",
    ],
    "religiosity": [
        "very_religious", "somewhat_religious", "not_very_religious",
        "not_at_all_religious",
    ],
    "bloodGroup": ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"],
}

REQUIRED_STRINGS = [
    "id", "firstName", "lastName", "fatherName", "motherName", "dateOfBirth",
    "aadhaarNumber", "phoneNumber", "email",
    "state", "stateCode", "district", "addressLine", "locality", "pinCode",
    "religion", "caste", "motherTongue", "bankIFSC", "bankName",
    "bankAccountNumber",
]

# Required keys that may be empty strings (minors have no PAN/voter ID)
REQUIRED_STRINGS_EMPTY_OK = ["panNumber", "voterIdNumber"]

# Minors may not have their own bank account yet
STRINGS_EMPTY_OK_FOR_MINORS = ("bankIFSC", "bankName", "bankAccountNumber")

REQUIRED_NUMBERS = [
    "age", "heightCm", "weightKg", "bmi", "annualIncomeINR",
    "monthlyExpenditureINR", "numberOfChildren", "landOwnershipAcres",
    "householdSize", "seed",
]

REQUIRED_BOOLEANS = [
    "synthetic", "isMigrant", "hasInternetAccess", "hasSmartphone",
    "usesSocialMedia",
]

REQUIRED_OBJECTS = [
    "appearance", "personality", "cognitiveProfile", "interests", "habits",
    "educationDetails", "personalityTraits", "moviePreferences",
    "culturalProfile", "householdAssets", "probabilityMetrics",
]

REQUIRED_ARRAYS = ["educationTimeline"]

APPEARANCE_KEYS = [
    "heightCm", "build", "faceShape", "skinTone", "noseType", "eyeColor",
    "eyeShape", "hairColor", "hairTexture", "hairLength",
]


def get_profile_schema():
    """
    Machine-readable JSON Schema (draft-07 style) for a profile dict.
    Versioned with a $id so consumers can pin the shape they validate against.
    """
    props = {}
    for k in REQUIRED_STRINGS + REQUIRED_STRINGS_EMPTY_OK:
        props[k] = {"type": "string"}
    for k in REQUIRED_NUMBERS:
        props[k] = {"type": "number"}
    for k in REQUIRED_BOOLEANS:
        props[k] = {"type": "boolean"}
    for k in REQUIRED_OBJECTS:
        props[k] = {"type": "object"}
    for k in REQUIRED_ARRAYS:
        props[k] = {"type": "array"}
    for k, values in ENUMS.items():
        props[k] = {"type": "string", "enum": values}
    props["synthetic"] = {"const": True}
    props["generator"] = {"type": "string", "pattern": GENERATOR_RE.pattern}

    return {
        "$schema": "http://json-schema.org/draft-07/schema#",
        "$id": "https://github.com/abhay557/indian-fakedata/schema/profile-2.0.9.json",
        "title": "DemographicProfile",
        "type": "object",
        "required": (REQUIRED_STRINGS + REQUIRED_STRINGS_EMPTY_OK + REQUIRED_NUMBERS +
                     REQUIRED_BOOLEANS + REQUIRED_OBJECTS + REQUIRED_ARRAYS +
                     list(ENUMS.keys()) + ["generator"]),
        "properties": props,
    }


def validate_profile(profile):
    """
    Validate a profile dict. Returns {"valid": bool, "errors": [...]}
    with every problem found (empty list = valid). Pure function —
    no RNG, no I/O, works on plain JSON-decoded dicts too.
    """
    errors = []
    if not isinstance(profile, dict):
        return {"valid": False, "errors": ["profile must be a dict"]}
    p = profile

    age = p.get("age")
    is_minor = isinstance(age, (int, float)) and not isinstance(age, bool) and age < 18
    age_num = age if isinstance(age, (int, float)) and not isinstance(age, bool) else None
    for k in REQUIRED_STRINGS:
        minor_bank_field = (is_minor and k in STRINGS_EMPTY_OK_FOR_MINORS
                            and isinstance(p.get(k), str))
        # Under-13s have no personal phone/email yet (v2.2.2).
        young_child_field = (age_num is not None and age_num < 13
                             and k in ("phoneNumber", "email")
                             and isinstance(p.get(k), str))
        if not minor_bank_field and not young_child_field and (
                not isinstance(p.get(k), str) or not p.get(k)):
            errors.append(f"missing or empty string field: {k}")
    for k in REQUIRED_STRINGS_EMPTY_OK:
        if not isinstance(p.get(k), str):
            errors.append(f"missing string field: {k}")
    for k in REQUIRED_NUMBERS:
        v = p.get(k)
        if not isinstance(v, (int, float)) or isinstance(v, bool):
            errors.append(f"missing or invalid number field: {k}")
    for k in REQUIRED_BOOLEANS:
        if not isinstance(p.get(k), bool):
            errors.append(f"missing or invalid boolean field: {k}")
    for k in REQUIRED_OBJECTS:
        if not isinstance(p.get(k), dict):
            errors.append(f"missing or invalid object field: {k}")
    for k in REQUIRED_ARRAYS:
        if not isinstance(p.get(k), list):
            errors.append(f"missing or invalid array field: {k}")
    for k, values in ENUMS.items():
        if p.get(k) not in values:
            errors.append(f"field {k} must be one of: {', '.join(values)}")

    # Provenance markers must be present and well-formed
    if p.get("synthetic") is not True:
        errors.append('provenance marker "synthetic" must be true')
    if not isinstance(p.get("generator"), str) or not GENERATOR_RE.match(p.get("generator")):
        errors.append('provenance marker "generator" must look like "indian-fakedata@x.y.z"')

    # Appearance block (required since v2.0.8)
    a = p.get("appearance")
    if isinstance(a, dict):
        for k in APPEARANCE_KEYS:
            if a.get(k) in (None, ""):
                errors.append(f"appearance is missing: {k}")

    # Optional v2.0.9 blocks: validated lightly when present
    if "employmentTimeline" in p:
        tl = p["employmentTimeline"]
        if not isinstance(tl, list):
            errors.append("employmentTimeline must be an array when present")
        else:
            for i, s in enumerate(tl):
                if (not isinstance(s, dict) or not isinstance(s.get("jobTitle"), str)
                        or not isinstance(s.get("startYear"), (int, float))):
                    errors.append(f"employmentTimeline[{i}] needs jobTitle (string) "
                                  f"and startYear (number)")
    if "skills" in p:
        s = p["skills"]
        if (not isinstance(s, dict) or not isinstance(s.get("technical"), list)
                or not isinstance(s.get("languages"), list)):
            errors.append("skills must have technical[] and languages[] when present")

    # ── Format checks (v2.2.2) ──────────────────────────────
    def _str(k):
        v = p.get(k)
        return v if isinstance(v, str) else ""

    aadhaar_digits = re.sub(r"[\s-]", "", _str("aadhaarNumber"))
    if aadhaar_digits:
        if not re.match(r"^[2-9]\d{11}$", aadhaar_digits):
            errors.append("aadhaarNumber must be 12 digits starting with 2-9")
        elif re.match(r"^(\d)\1{11}$", aadhaar_digits):
            errors.append("aadhaarNumber must not be all the same digit")
        elif not _verhoeff_valid(aadhaar_digits):
            errors.append("aadhaarNumber Verhoeff checksum is invalid")
    if _str("panNumber") and not re.match(r"^[A-Z]{5}\d{4}[A-Z]$", _str("panNumber")):
        errors.append("panNumber must look like ABCDE1234F")
    if _str("voterIdNumber") and not re.match(r"^[A-Z]{3}\d{7}$", _str("voterIdNumber")):
        errors.append("voterIdNumber must look like ABC1234567")
    phone_digits = re.sub(r"[\s-]", "", re.sub(r"^\+91[\s-]?", "", _str("phoneNumber")))
    if phone_digits and not re.match(r"^[6-9]\d{9}$", phone_digits):
        errors.append("phoneNumber must be a 10-digit Indian mobile number")
    if _str("email") and not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", _str("email")):
        errors.append("email must be a valid email address")
    if _str("pinCode") and not re.match(r"^[1-9]\d{5}$", _str("pinCode")):
        errors.append("pinCode must be 6 digits and must not start with 0")
    if _str("bankIFSC") and not re.match(r"^[A-Z]{4}0[A-Z0-9]{6}$", _str("bankIFSC")):
        errors.append("bankIFSC must look like SBIN0123456")

    # DOB format + age match at the fixed reference date.
    dob_match = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", _str("dateOfBirth"))
    if _str("dateOfBirth") and not dob_match:
        errors.append("dateOfBirth must be YYYY-MM-DD")
    elif dob_match and age_num is not None:
        y, m, d = (int(dob_match.group(i)) for i in (1, 2, 3))
        expected_age = REFERENCE_YEAR - y - (1 if (m > 1 or (m == 1 and d > 1)) else 0)
        if expected_age != age_num:
            errors.append(
                f"age {age_num} does not match dateOfBirth at reference date {REFERENCE_YEAR}-01-01")

    # ── Cross-field checks ──────────────────────────────────
    legal_marriage_age = 21 if p.get("gender") == "male" else 18
    marital = _str("maritalStatus")
    if (age_num is not None and age_num < legal_marriage_age
            and marital in ("married", "widowed", "divorced_separated")):
        errors.append(f'maritalStatus "{marital}" below legal marriage age '
                      f"{legal_marriage_age} at age {age_num}")
    if marital == "married" and isinstance(p.get("householdSize"), (int, float)) \
            and not isinstance(p.get("householdSize"), bool) and p["householdSize"] < 2:
        errors.append("married but householdSize is 1")
    if age_num is not None:
        if age_num < _min_age_for_education(p.get("education")):
            errors.append(f'education "{p.get("education")}" is impossible at age {age_num}')
        occ = _str("occupation")
        if age_num < 15 and occ != "non_worker":
            errors.append(f'occupation "{occ}" is impossible below age 15')
        elif age_num < 18 and occ in ("cultivator", "agricultural_labourer", "household_industry"):
            errors.append(f'occupation "{occ}" is impossible below age 18')
        if age_num < 18:
            if _str("vehicleType") and _str("vehicleType") != "none":
                errors.append("under-18 profile cannot own a vehicle")
            if _str("vehicleRegistration"):
                errors.append("under-18 profile cannot have a vehicle registration")
            if _str("panNumber"):
                errors.append("under-18 profile cannot have a PAN number")
            if _str("voterIdNumber"):
                errors.append("under-18 profile cannot have a voter ID")
            if _str("bankAccountNumber"):
                errors.append("under-18 profile cannot have a bank account number")
            if isinstance(p.get("numberOfChildren"), (int, float)) \
                    and not isinstance(p.get("numberOfChildren"), bool) \
                    and p["numberOfChildren"] > 0:
                errors.append("under-18 profile cannot have children")
        if age_num < 13:
            if _str("phoneNumber"):
                errors.append("under-13 profile cannot have a personal phone number")
            if p.get("hasSmartphone") is True:
                errors.append("under-13 profile cannot have a smartphone")
    assets = p.get("householdAssets")
    if isinstance(assets, dict):
        if _str("bankAccountNumber") and assets.get("bankingService") is False:
            errors.append("has a bank account but householdAssets.bankingService is false")
        if p.get("hasSmartphone") is True and assets.get("hasPhone") is False:
            errors.append("has a smartphone but householdAssets.hasPhone is false")
        if _str("vehicleType") == "two_wheeler" and assets.get("hasScooter") is False:
            errors.append("owns a two-wheeler but householdAssets.hasScooter is false")
        if _str("vehicleType") == "four_wheeler" and assets.get("hasCar") is False:
            errors.append("owns a four-wheeler but householdAssets.hasCar is false")
    if _str("occupation") == "non_worker" and isinstance(p.get("employmentTimeline"), list) \
            and any(isinstance(s, dict) and s.get("status") == "current"
                    for s in p["employmentTimeline"]):
        errors.append("non-worker cannot have a current job in employmentTimeline")

    return {"valid": len(errors) == 0, "errors": errors}
