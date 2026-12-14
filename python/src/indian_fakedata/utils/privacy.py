"""
PII Stripping Helper (v2.0.9)

Mirrors the TypeScript implementation (src/utils/privacy.ts).

``strip_pii`` returns a share-safe copy of a profile dict with direct
identifiers emptied: Aadhaar, PAN, voter ID, phone, email, bank account
number, UPI ID, PIN code, geo coordinates and both the Roman and native-script
street address lines. Date of birth, locality and the seed are cleared too
(the seed alone would rebuild the original), and every nested string is
scrubbed so masked names cannot leak through life events or free text.
Names are kept by default unless ``mask_names`` is set.

Emptied fields stay present as "" so CSV/JSON shapes and column order are
unchanged downstream. A ``piiStripped: True`` marker records that the copy
was sanitised. The synthetic/generator provenance markers are retained.

Note: stripped copies intentionally fail strict ``validate_profile`` (the
identifiers it requires are gone) — validate BEFORE stripping.

Pure function: no RNG, no I/O, input is never mutated.
"""

import copy as _copy
import re
from datetime import datetime

#: Direct-identifier fields emptied by strip_pii
PII_FIELDS = [
    "aadhaarNumber",
    "panNumber",
    "voterIdNumber",
    "phoneNumber",
    "email",
    "bankAccountNumber",
    "upiId",
    "addressLine",
    "pinCode",
]

_NAME_FIELDS = [
    "firstName",
    "lastName",
    "fatherName",
    "motherName",
    "spouseName",
]


_REDACTED = "[REDACTED]"

_PII_TEXT_PATTERNS = [
    re.compile(r"\b\d{4}\s?\d{4}\s?\d{4}\b"),
    re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b"),
    re.compile(r"\b[A-Z]{3}\d{7}\b"),
    re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}\b"),
    re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\b"),
]


def _to_initials(name):
    if name is None:
        return None
    return " ".join(w[0] + "." for w in str(name).split() if w)


def _replace_token(text, value, replacement):
    if not value:
        return text
    pattern = re.compile(r"(?<![\w])" + re.escape(value) + r"(?![\w])", re.UNICODE)
    return pattern.sub(replacement, text)


def _profile_text_pii(profile, mask_names):
    items = []
    for field in PII_FIELDS:
        value = profile.get(field)
        if isinstance(value, str) and value:
            items.append((value, _REDACTED))
    native = profile.get("nativeScript") or {}
    if native.get("addressLine"):
        items.append((native["addressLine"], _REDACTED))
    if mask_names:
        names = [profile.get(field) for field in _NAME_FIELDS]
        names.extend([native.get("firstName"), native.get("lastName")])
        for name in names:
            if isinstance(name, str) and name:
                items.append((name, _to_initials(name)))
    return sorted(items, key=lambda item: len(item[0]), reverse=True)


def redact_pii(text, profile=None, mask_names=False):
    """Redact direct identifiers from generated text.

    Pass the profile the text came from so exact values such as the address
    and bank account can be removed; common identifier patterns are always
    caught. Pure function: no RNG, no I/O.
    """
    out = text
    if profile:
        for value, replacement in _profile_text_pii(profile, mask_names):
            out = _replace_token(out, value, replacement)
    for pattern in _PII_TEXT_PATTERNS:
        out = pattern.sub(_REDACTED, out)
    return out


def _dob_variants(iso):
    out = []
    try:
        d = datetime.strptime(str(iso), "%Y-%m-%d")
    except (ValueError, TypeError):
        return out
    out.append(d.strftime("%d %B %Y"))
    out.append(d.strftime("%d/%m/%Y"))
    return out


def _scrub_strings(value, items):
    if isinstance(value, str):
        out = value
        for item_value, replacement in items:
            out = _replace_token(out, item_value, replacement)
        for pattern in _PII_TEXT_PATTERNS:
            out = pattern.sub(_REDACTED, out)
        return out
    if isinstance(value, list):
        return [_scrub_strings(v, items) for v in value]
    if isinstance(value, dict):
        return {k: _scrub_strings(v, items) for k, v in value.items()}
    return value


def strip_pii(profile, mask_names=False):
    """
    Return a sanitised copy of the profile dict safe for sharing/demos.
    The input dict is never modified (deep copy).
    """
    result = _copy.deepcopy(profile)

    for f in PII_FIELDS:
        result[f] = ""

    result["geo"] = {"latitude": 0, "longitude": 0}
    native = dict(result.get("nativeScript") or {})
    native["addressLine"] = ""
    # DOB, locality aur seed hatao — seed akela original rebuild kar deta tha.
    result["dateOfBirth"] = ""
    result["locality"] = ""
    result["seed"] = 0

    if mask_names:
        for f in _NAME_FIELDS:
            if isinstance(result.get(f), str):
                result[f] = _to_initials(result[f])
        native["firstName"] = _to_initials(native.get("firstName", ""))
        native["lastName"] = _to_initials(native.get("lastName", ""))

    result["nativeScript"] = native
    result["piiStripped"] = True

    # Nested strings (life events etc.) bhi scrub karo taaki masked naam
    # free text me leak na ho.
    seen = set()
    items = list(_profile_text_pii(profile, mask_names))
    extra = [profile.get("dateOfBirth") or "", profile.get("locality") or ""]
    extra.extend(_dob_variants(profile.get("dateOfBirth") or ""))
    for value in extra:
        if value:
            items.append((value, _REDACTED))
    deduped = []
    for value, replacement in sorted(items, key=lambda i: len(i[0]), reverse=True):
        if value and value not in seen:
            seen.add(value)
            deduped.append((value, replacement))
    scrubbed = _scrub_strings(result, deduped)
    # Provenance marker email pattern se match hota hai, use wapas lao.
    scrubbed["generator"] = profile.get("generator")
    return scrubbed


def strip_family_pii(family, mask_names=False):
    """Return a sanitised copy of every member in a family dict."""
    clean = {}
    for key, value in family.items():
        if key == "parents" and isinstance(value, dict):
            clean[key] = {
                role: strip_pii(member, mask_names=mask_names)
                if isinstance(member, dict) else member
                for role, member in value.items()
            }
        elif isinstance(value, list):
            clean[key] = [
                strip_pii(member, mask_names=mask_names)
                if isinstance(member, dict) else member
                for member in value
            ]
        elif isinstance(value, dict) and "firstName" in value:
            clean[key] = strip_pii(value, mask_names=mask_names)
        else:
            clean[key] = value
    return clean
