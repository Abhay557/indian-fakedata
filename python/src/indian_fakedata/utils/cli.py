"""
Indian Synthetic Population Simulator — CLI Entry Point

Generates culturally accurate, statistically consistent Indian demographic profiles
backed by Census 2011 data using attention-like context masking.
"""

import sys
import argparse
import json

from indian_fakedata._version import __version__
from indian_fakedata.utils.generator import generate, generate_enriched, generate_stream, generate_enriched_stream
from indian_fakedata.utils.exporter import _flatten_enriched, _escape_csv_value, _flatten_object
from indian_fakedata.utils.eval import evaluate_dataset
from indian_fakedata.utils.version_check import check_latest_version

C = {
    "reset": "\033[0m",
    "bold": "\033[1m",
    "cyan": "\033[36m",
    "green": "\033[32m",
    "yellow": "\033[33m",
    "red": "\033[31m",
    "dim": "\033[2m",
    "magenta": "\033[35m",
}

def print_help():
    help_text = f"""
  {C["bold"]}{C["cyan"]}Indian Synthetic Population Simulator CLI{C["reset"]}
  Generates culturally accurate, statistically consistent Indian demographic profiles
  backed by Census 2011 data using attention-like context masking.

  {C["bold"]}USAGE:{C["reset"]}
    indian-fakedata [options]

  {C["bold"]}CORE OPTIONS:{C["reset"]}
    -c, --count <n>        Number of profiles to generate {C["dim"]}(default: 100){C["reset"]}
    -o, --output <path>    File path to save output {C["dim"]}(default: stdout){C["reset"]}
    -f, --format <fmt>     Output format: json, jsonl, csv {C["dim"]}(default: json){C["reset"]}
    -s, --seed <value>    Reproducibility seed (number or string, e.g. "011")
    --no-metrics           Exclude probability metrics from output
    --family               Generate a full family (head + spouse + parents +
                           children + siblings) from a single seed
    --fields <a,b,c>       Output only these fields (dot paths allowed,
                           e.g. firstName,state,appearance.skinTone).
                           Repeatable: --fields a,b --fields c
    --stats                Print a distribution summary
                           (religion/state/gender/area/education/occupation)
                           to stderr after generation
    --strip-pii            Empty direct identifiers (Aadhaar/PAN/voter/phone/
                           email/bank-account/UPI/PIN/geo/address) in output.
                           Also redacts identifier patterns in narrative and
                           persona text
    --mask-names           With --strip-pii, reduce names to initials
    --validate             Validate every full profile with validate_profile;
                           first invalid record prints errors to stderr and
                           exits 1. Runs before --strip-pii/--fields shaping
    --eval <path>          Score a .json/.jsonl file with the eval harness
                           (quality score, drift, validity); generates nothing
    -v, --version          Show the installed version
    --check-latest         Check PyPI for a newer release
    -h, --help             Show this help screen

  {C["bold"]}DEMOGRAPHIC CONSTRAINTS:{C["reset"]}
    --religion <string>        Fix religion {C["dim"]}(Hindu, Muslim, Christian, Sikh, Buddhist, Jain){C["reset"]}
    --state <string>           Fix state {C["dim"]}(e.g., Maharashtra, Tamil Nadu, Punjab){C["reset"]}
    --motherTongue <lang>      Fix mother tongue {C["dim"]}(e.g., Tamil, Bengali){C["reset"]}
    --gender <gender>          Fix gender: male, female, other
    --caste <string>           Fix caste/community {C["dim"]}(e.g., Brahmin, Maratha, Jat){C["reset"]}
    --socialCategory <cat>     Fix social category: SC, ST, OBC, General
    --areaType <type>          Fix area type: urban, rural
    --minAge <number>          Minimum age constraint {C["dim"]}(0-100){C["reset"]}
    --maxAge <number>          Maximum age constraint {C["dim"]}(0-100){C["reset"]}
    --education <level>        Fix education {C["dim"]}(illiterate, primary, secondary, graduate...){C["reset"]}
    --occupation <sector>      Fix occupation {C["dim"]}(cultivator, other_worker, non_worker...){C["reset"]}
    --maritalStatus <status>   Fix marital status {C["dim"]}(never_married, married, widowed...){C["reset"]}

  {C["bold"]}{C["magenta"]}ENRICHMENT LAYERS:{C["reset"]}
    --enrich               Enable ALL enrichment layers (outcomes + narrative:all + persona)
    --outcomes             {C["dim"]}[Layer 2]{C["reset"]} Add credit score, health risk, employment outcome,
                           education attainment. Outputs in {C["cyan"]}enriched.outcomes{C["reset"]} field.
    --bias <0-1>           Bias dial for outcome simulation.
                           {C["dim"]}0.0 = pure meritocracy, 1.0 = max historical discrimination{C["reset"]}
                           {C["dim"]}Default: 0.3 (calibrated to CMIE/CIBIL observed gaps){C["reset"]}
    --narrative <type>     {C["dim"]}[Layer 3]{C["reset"]} Generate realistic Indian text document.
                           Types: {C["dim"]}loan_application, medical_consultation, school_enrollment,
                                  ration_card_application, hinglish_conversation, resume,
                                  customer_support_chat, all{C["reset"]}
                            Can be repeated for multiple types.
    --persona              {C["dim"]}[Layer 4]{C["reset"]} Generate LLM-ready agent persona (system prompt,
                           beliefs, memory seeds, behavioral rules).
    --persona-lang <lang>  Persona prompt language: english, hindi, hinglish
                           (default: english).

  {C["bold"]}EXAMPLES:{C["reset"]}
    {C["dim"]}# Basic generation{C["reset"]}
    indian-fakedata -c 1000 -o profiles.csv -f csv

    {C["dim"]}# 50K profiles, Hindu, Maharashtra, JSONL{C["reset"]}
    indian-fakedata -c 50000 -f jsonl -o bigdata.jsonl --state Maharashtra --religion Hindu

    {C["dim"]}# All enrichment layers, moderate bias{C["reset"]}
    indian-fakedata -c 100 --enrich --bias 0.3 -f jsonl -o enriched.jsonl
    """
    print(help_text)

def run_eval(eval_path):
    """Eval mode: read profiles from a .json/.jsonl file and print the report."""
    import os
    if not os.path.exists(eval_path):
        print(f"Error: file not found: {eval_path}", file=sys.stderr)
        sys.exit(1)
    with open(eval_path, encoding="utf-8") as f:
        raw = f.read().strip()
    try:
        if eval_path.endswith(".jsonl"):
            records = [json.loads(line) for line in raw.split("\n") if line.strip()] if raw else []
        else:
            parsed = json.loads(raw)
            records = parsed if isinstance(parsed, list) else [parsed]
    except (json.JSONDecodeError, ValueError):
        print(f"Error: could not parse {eval_path} as JSON/JSONL.", file=sys.stderr)
        sys.exit(1)
    profiles = [r.get("profile", r) for r in records]
    print(json.dumps(evaluate_dataset(profiles), indent=2, ensure_ascii=False))


def main():
    if len(sys.argv) < 2:
        print_help()
        sys.exit(0)

    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("-h", "--help", action="store_true")
    parser.add_argument("-v", "--version", action="store_true")
    parser.add_argument("--check-latest", action="store_true")
    parser.add_argument("-c", "--count", type=int, default=100)
    parser.add_argument("-o", "--output", type=str, default=None)
    parser.add_argument("-f", "--format", type=str, default="json", choices=["json", "jsonl", "csv"])
    parser.add_argument("-s", "--seed", type=str, default=None)
    parser.add_argument("--no-metrics", action="store_true")
    parser.add_argument("--family", action="store_true")

    # Constraints
    parser.add_argument("--religion", type=str, default=None)
    parser.add_argument("--state", type=str, default=None)
    parser.add_argument("--motherTongue", type=str, default=None)
    parser.add_argument("--gender", type=str, default=None)
    parser.add_argument("--caste", type=str, default=None)
    parser.add_argument("--socialCategory", type=str, default=None)
    parser.add_argument("--areaType", type=str, default=None)
    parser.add_argument("--minAge", type=int, default=None)
    parser.add_argument("--maxAge", type=int, default=None)
    parser.add_argument("--education", type=str, default=None)
    parser.add_argument("--occupation", type=str, default=None)
    parser.add_argument("--maritalStatus", type=str, default=None)

    # Enrichment
    parser.add_argument("--enrich", action="store_true")
    parser.add_argument("--outcomes", action="store_true")
    parser.add_argument("--bias", type=float, default=0.3)
    parser.add_argument("--narrative", action="append", default=None)
    parser.add_argument("--persona", action="store_true")
    parser.add_argument("--persona-lang", type=str, default="english",
                        choices=["english", "hindi", "hinglish"])
    parser.add_argument("--fields", action="append", default=None)
    parser.add_argument("--stats", action="store_true")
    parser.add_argument("--strip-pii", action="store_true")
    parser.add_argument("--mask-names", action="store_true")
    parser.add_argument("--validate", action="store_true")
    parser.add_argument("--eval", type=str, default=None)

    # Parse only known args
    args, unknown = parser.parse_known_args()

    if args.help:
        print_help()
        sys.exit(0)

    if args.version:
        print(f"indian-fakedata {__version__}")
        sys.exit(0)

    if args.check_latest:
        result = check_latest_version()
        if result.get("error"):
            print(f"Error: Could not check latest version: {result['error']}", file=sys.stderr)
            sys.exit(1)
        if result["updateAvailable"]:
            print(f"Update available: {result['current']} -> {result['latest']}")
        else:
            print(f"indian-fakedata {result['current']} is up to date.")
        sys.exit(0)

    if args.count <= 0:
        print("Error: --count must be a positive integer.", file=sys.stderr)
        sys.exit(1)
    if args.minAge is not None and not 0 <= args.minAge <= 100:
        print("Error: --minAge must be an integer between 0 and 100.", file=sys.stderr)
        sys.exit(1)
    if args.maxAge is not None and not 0 <= args.maxAge <= 100:
        print("Error: --maxAge must be an integer between 0 and 100.", file=sys.stderr)
        sys.exit(1)
    if (args.minAge is not None and args.maxAge is not None
            and args.minAge > args.maxAge):
        print("Error: --minAge cannot be greater than --maxAge.", file=sys.stderr)
        sys.exit(1)

    # Compile constraints
    constraints = {}
    if args.religion: constraints["religion"] = args.religion
    if args.state: constraints["state"] = args.state
    if args.motherTongue: constraints["motherTongue"] = args.motherTongue
    if args.gender: constraints["gender"] = args.gender
    if args.caste: constraints["caste"] = args.caste
    if args.socialCategory: constraints["socialCategory"] = args.socialCategory
    if args.areaType: constraints["areaType"] = args.areaType
    if args.education: constraints["education"] = args.education
    if args.occupation: constraints["occupation"] = args.occupation
    if args.maritalStatus: constraints["maritalStatus"] = args.maritalStatus
    if args.minAge is not None or args.maxAge is not None:
        constraints["ageRange"] = {
            "min": args.minAge if args.minAge is not None else 0,
            "max": args.maxAge if args.maxAge is not None else 100,
        }

    include_probability_metrics = not args.no_metrics

    # Field selection + stats (v2.0.9)
    selected_fields = []
    if args.fields:
        for chunk in args.fields:
            selected_fields.extend(
                [s.strip() for s in chunk.split(",") if s.strip()])
    show_stats = args.stats
    from indian_fakedata.utils.exporter import (
        pick_record_fields, create_stats_counters,
        update_stats_counters, format_stats_counters,
    )
    from indian_fakedata.utils.privacy import strip_pii, redact_pii
    from indian_fakedata.utils.schema import validate_profile
    stats = create_stats_counters()

    def shape(record):
        return pick_record_fields(record, selected_fields) if selected_fields else record

    def redact_record(value, profile):
        if isinstance(value, str):
            return redact_pii(value, profile, mask_names=args.mask_names)
        if isinstance(value, list):
            return [redact_record(item, profile) for item in value]
        if isinstance(value, dict):
            return {key: redact_record(item, profile) for key, item in value.items()}
        return value

    def sanitize(record):
        # Strip identifiers for output only; stats always count the full
        # record. Also redacts generated text so narratives/personas do not
        # leak IDs.
        if not args.strip_pii:
            return record
        if isinstance(record, dict) and isinstance(record.get("profile"), dict):
            out = dict(record)
            out["profile"] = strip_pii(record["profile"], mask_names=args.mask_names)
            return redact_record(out, record["profile"])
        if isinstance(record, dict) and "firstName" in record:
            return redact_record(
                strip_pii(record, mask_names=args.mask_names), record
            )
        return record

    def check_valid(record, label):
        # Strict validation of the full record (pre-strip: stripped output
        # intentionally fails validation, so validate first).
        if not args.validate:
            return
        base = record.get("profile") if isinstance(record, dict) and isinstance(
            record.get("profile"), dict) else record
        result = validate_profile(base)
        if not result["valid"]:
            print(f"[Validation] Invalid {label}:", file=sys.stderr)
            for e in result["errors"]:
                print(f"  - {e}", file=sys.stderr)
            sys.exit(1)

    # Eval mode: score an existing file, generate nothing
    if args.eval:
        run_eval(args.eval)
        return

    # Enrichment options
    include_outcomes = args.outcomes or args.enrich
    include_agent_persona = args.persona or args.enrich
    bias_level = args.bias

    narrative_types = []
    if args.enrich:
        narrative_types = ["all"]
    elif args.narrative:
        narrative_types = args.narrative

    is_enriched = include_outcomes or len(narrative_types) > 0 or include_agent_persona

    # --fields validation (v2.2.2): galat field name pehle khaali {}
    # print kar deta tha bina error ke. Probe record se pehle check karo.
    if selected_fields:
        from indian_fakedata.utils.exporter import find_unknown_fields
        try:
            probe_seed = args.seed if args.seed is not None else 7
            if args.family:
                from indian_fakedata.utils.family import generate_family
                _fam = generate_family(
                    seed=probe_seed, constraints=constraints,
                    include_probability_metrics=include_probability_metrics)
                probe = {"head": _fam.get("head"), "spouse": _fam.get("spouse"),
                         "parents": _fam.get("parents"), "children": _fam.get("children"),
                         "siblings": _fam.get("siblings")}
            elif is_enriched:
                probe = generate_enriched(
                    count=1, seed=probe_seed, constraints=constraints,
                    include_probability_metrics=include_probability_metrics,
                    include_outcomes=include_outcomes, bias_level=bias_level,
                    narrative_types=narrative_types or None,
                    include_agent_persona=include_agent_persona,
                    agent_persona_language=args.persona_lang)[0]
            else:
                probe = generate(
                    count=1, seed=probe_seed, constraints=constraints,
                    include_probability_metrics=include_probability_metrics)[0]
            unknown_fields = find_unknown_fields(probe, selected_fields)
            if unknown_fields:
                print(f"Error: --fields has unknown field(s): {', '.join(unknown_fields)}",
                      file=sys.stderr)
                print("Use -h for usage. Valid fields look like: firstName, state, appearance.skinTone",
                      file=sys.stderr)
                sys.exit(1)
        except SystemExit:
            raise
        except Exception as exc:
            print(f"Error: --fields check failed: {exc}", file=sys.stderr)
            sys.exit(1)

    # Setup output stream
    if args.output:
        out_file = open(args.output, "w", encoding="utf-8")
    else:
        # Wrap stdout in UTF-8 to avoid UnicodeEncodeError on Windows (cp1252)
        import io
        out_file = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

    # ── Family mode (relational household from one seed) ───────────
    if args.family:
        if args.format == "csv":
            print("Error: --family only supports json/jsonl output.", file=sys.stderr)
            sys.exit(1)
        from indian_fakedata.utils.family import generate_family
        family = generate_family(
            seed=args.seed,
            constraints=constraints,
            include_probability_metrics=include_probability_metrics
        )
        # Validate and count the full members before any stripping
        _parents = family.get("parents", {})
        _members = ([family.get("head")] +
                    ([family.get("spouse")] if family.get("spouse") else []) +
                    ([_parents.get("father")] if _parents.get("father") else []) +
                    ([_parents.get("mother")] if _parents.get("mother") else []) +
                    family.get("children", []) + family.get("siblings", []))
        _members = [m for m in _members if m]
        if args.validate:
            for idx, m in enumerate(_members):
                check_valid(m, f"family member #{idx + 1}")
        if args.strip_pii:
            by_id = {}
            for m in ([family.get("head")] + ([family.get("spouse")] if family.get("spouse") else []) +
                      ([family.get("parents", {}).get("father")] if family.get("parents", {}).get("father") else []) +
                      ([family.get("parents", {}).get("mother")] if family.get("parents", {}).get("mother") else []) +
                      family.get("children", []) + family.get("siblings", [])):
                if m:
                    by_id[m["id"]] = strip_pii(m, mask_names=args.mask_names)
            parents = family.get("parents", {})
            family = {
                "head": by_id.get(family.get("head", {}).get("id")),
                "spouse": by_id.get(family.get("spouse", {}).get("id")) if family.get("spouse") else None,
                "parents": {
                    "father": by_id.get(parents.get("father", {}).get("id", "")),
                    "mother": by_id.get(parents.get("mother", {}).get("id", "")),
                },
                "children": [by_id.get(c.get("id")) for c in family.get("children", [])],
                "siblings": [by_id.get(s.get("id")) for s in family.get("siblings", [])],
            }
        if args.format == "json":
            out_file.write(json.dumps(shape(sanitize(family)), indent=2, ensure_ascii=False))
        else:
            out_file.write(json.dumps(shape(sanitize(family)), ensure_ascii=False) + "\n")
        if show_stats:
            for m in _members:
                update_stats_counters(stats, m)
            for line in format_stats_counters(stats):
                print(line, file=sys.stderr)
        if args.output:
            out_file.close()
        return

    # Choose correct generator stream
    if is_enriched:
        stream = generate_enriched_stream(
            count=args.count,
            seed=args.seed,
            constraints=constraints,
            include_probability_metrics=include_probability_metrics,
            include_outcomes=include_outcomes,
            bias_level=bias_level,
            narrative_types=narrative_types,
            include_agent_persona=include_agent_persona,
            agent_persona_language=args.persona_lang
        )
    else:
        stream = generate_stream(
            count=args.count,
            seed=args.seed,
            constraints=constraints,
            include_probability_metrics=include_probability_metrics
        )

    try:
        if args.format == "json":
            out_file.write("[\n")
            is_first = True
            for i, p in enumerate(stream):
                if not is_first:
                    out_file.write(",\n")
                update_stats_counters(stats, p)
                check_valid(p, f"profile #{i + 1}")
                if args.count <= 100:
                    out_file.write(json.dumps(shape(sanitize(p)), indent=2, ensure_ascii=False))
                else:
                    out_file.write(json.dumps(shape(sanitize(p)), ensure_ascii=False))
                is_first = False
            out_file.write("\n]\n")

        elif args.format == "jsonl":
            for i, p in enumerate(stream):
                update_stats_counters(stats, p)
                check_valid(p, f"profile #{i + 1}")
                out_file.write(json.dumps(shape(sanitize(p)), ensure_ascii=False) + "\n")

        elif args.format == "csv":
            is_first = True
            headers = []
            for i, record in enumerate(stream):
                update_stats_counters(stats, record)
                check_valid(record, f"profile #{i + 1}")
                src = shape(sanitize(record))
                # Legacy enriched summaries only when output is untouched;
                # selected/stripped output flattens the raw record instead.
                flat = _flatten_object(src) if (selected_fields or args.strip_pii) else (
                    _flatten_enriched(record) if is_enriched else _flatten_object(record))
                if is_first:
                    headers = list(flat.keys())
                    out_file.write(",".join(_escape_csv_value(h) for h in headers) + "\n")
                    is_first = False
                out_file.write(",".join(_escape_csv_value(flat.get(h)) for h in headers) + "\n")

        if show_stats:
            for line in format_stats_counters(stats):
                print(line, file=sys.stderr)

    finally:
        if args.output:
            out_file.close()

if __name__ == "__main__":
    main()
