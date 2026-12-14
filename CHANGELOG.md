# Changelog — indian-fakedata

Both runtimes (`@abhay557/indian-fakedata` on npm, `indian-fakedata` on
PyPI) are versioned and released in lockstep. Reproducibility is guaranteed
within one version; across versions it is not.

## 2.2.2

Audit fix release. A lot of generated profiles used to contradict
themselves or change from day to day; both runtimes now produce
consistent data. Seeded output changes from 2.2.1, as always across
versions.

- **Fixed: same seed, same profile, every day.** Date of birth and all
  timeline years are now calculated from a fixed reference date
  (2026-01-01, exported as `REFERENCE_DATE` / `REFERENCE_YEAR`) instead
  of today. `age` means age on that date.
- **Fixed: PIN codes and geo points follow the district.** PINs use
  district sorting prefixes (Pune is 411, never Goa's 403; Andhra
  Pradesh never gets Telangana's 500-509 PINs) and geo points cluster
  around the profile's district instead of the state capital.
- **Fixed: families link up.** In `generateFamily`, the spouse now
  points back at the head by name, parents cross-link, children and
  siblings name the right parents, and every member shares the head's
  district, address, PIN and household.
- **Fixed: `stripPII` leaks.** Masked names no longer leak through
  life events or other free text; date of birth, locality and the seed
  (which alone could rebuild the original profile) are cleared, and
  the copy is deep-cloned.
- **Fixed: contradictions inside a profile.** Migrants are no longer
  "born in" their current district, a bank account implies household
  banking, married profiles never live alone (household size 1),
  vehicle owners imply household scooter/car, smartphone owners imply
  household phone, non-workers have no current job, and under-18s
  never own vehicles.
- **Fixed: children and impossible constraints.** Under-13s get no
  personal phone/email/smartphone; under-18s get no credit score, no
  loans and no loan-application narrative. Impossible constraint
  combinations (a married child, an 8-year-old graduate) now throw an
  error instead of returning nonsense profiles.
- **Fixed: `validateProfile` actually validates.** Aadhaar format and
  Verhoeff checksum, PIN/phone/email/IFSC formats, age-vs-DOB at the
  reference date, and cross-field contradictions (married 5-year-old
  living alone, bank account without banking, etc.) are now rejected.
- **Fixed: names.** "Rahul" is no longer generated as a female name
  and honorifics like "Mis"/"Smt" no longer appear as first names.
  One-syllable names transliterate with a long 'a' (Das = दास,
  not दस; Pant stays पंत).
- **Fixed: Python speed.** The Python database is loaded once per
  process instead of on every `generate()` call.
- **Fixed: CLI `--fields`.** Unknown field names (e.g. `--fields nope`)
  now exit with an error instead of printing an empty object.
- **Tests:** a new regression suite (`tests/regression-2-2-2.test.ts`,
  `python/tests/test_regression_222.py`) covers every fix above. Old
  dead suites were removed: the flaky timing perf test, the ~100s
  process-spawning CLI suite (its unit tests moved into the new
  suite), the superseded v2.0.7 suites, the docs-contract meta suites
  and the brittle sample-snapshot suites.

## 2.2.1

- **Fixed: npm and PyPI README mismatch.** Both package pages are now generated
  from the same root README, and a test fails if `README.md` and
  `python/README.md` drift apart. There are no runtime changes; seeded output is
  unchanged.

## 2.2.0

- **Changed: batch profiles now get unique seeds.** Every profile in a batch
  uses `baseSeed + index` and reports its own `seed`, so any single profile can
  be regenerated on its own. The first profile is unchanged; later profiles in
  a `count > 1` batch differ from earlier releases. This applies to both batch
  and stream generation.
- **Added: mother-tongue constraint.** `constraints.motherTongue` and the CLI
  flag `--motherTongue <lang>` pin the language and its native script. Unknown
  language names now fail with an error instead of falling back silently.
- **Added: CLI version checks.** `-v` / `--version` prints the installed
  version and `--check-latest` checks npm or PyPI for a newer release.
- **Added: stronger PII stripping.** Location fields (`pinCode`, `geo`,
  native-script address), native-script names, narrative text and whole
  families can now be stripped or redacted. `stripFamilyPII` /
  `strip_family_pii` cover every member of a generated family.
- **Added: trust and packaging.** CI runs both runtimes on supported Node and
  Python versions, Ruff and mypy check the Python package, a shared contract
  keeps the TS and Python APIs aligned, a test keeps the four version sources
  in sync, and Python ships a `py.typed` marker.
- **Added: docs and benchmarks.** The browser bundle is rebuilt from current
  source and checked by tests against generator output. Benchmark scripts
  measure stream throughput in both runtimes.
- **Fixed: Python 3.8 syntax.** The medical narrative used an f-string
  expression that Python 3.8–3.11 reject; the text is now assembled before
  formatting so the advertised Python 3.8 support is real.
- **Fixed: stable probabilities across Python versions.** Weighted sampling
  uses `math.fsum` so normalized probabilities and documentation samples match
  on Python 3.8–3.13 instead of drifting on 3.12's changed float summation.

## 2.1.1

- **Fix: `saveProfilesToFile` / `save_profiles` create parent directories.**
  Saving to a nested path crashed with `ENOENT` / `FileNotFoundError`
  despite the docs promising automatic directory creation. Both runtimes
  now create the parent directory before writing.
- **Test coverage.** New suites for identifier formats and checksums
  (including Aadhaar Verhoeff), the outcome bias dial, exporter roundtrips,
  family name conventions, database integrity and merging, psychology /
  lifestyle / cultural ranges, agent personas, and stream-vs-batch parity.
  TypeScript: 362 tests across 47 files. Python: 137 tests across 26 files.
- Seed behavior is unchanged except on the fixed paths; as always, a new
  release may change what a given seed produces.

## 2.1.0

- **Occupation now follows education (breaking).** Occupation used to be
  sampled independently of schooling, so graduates routinely rolled farm
  jobs. The occupation weights are now conditioned on education:
  graduates skew strongly white-collar, the unschooled toward farm work.
  Same draw count, so the stream layout is intact, but occupation-driven
  fields (sector, income, timelines, personas) resolve differently than
  2.0.9 for the same seed. Explicit `occupation` constraints still win.
- **Employment timeline keyed by occupation.** Timeline stages used the
  employment sector for titles and occupation labels, which produced
  mismatches (cultivators titled "Kirana Shop Owner", informal
  `other_worker` profiles relabelled `agricultural_labourer`). Stages now
  derive titles and occupation from the profile's own occupation; only
  `non_worker` histories sample a past sector. `sector` still mirrors
  `employmentSector`, so the two always agree. The key moved from the end
  of the profile to right below `occupation`; values are unchanged.
- **Jobs match the degree.** The current timeline spell draws from the
  profile's field of study, and every sector title pool grew. Doctor-grade
  titles additionally require a professional degree.
- **Native script output.** Every profile carries `nativeScript` with names,
  district and address transliterated into the mother-tongue script
  (Devanagari, Bengali, Gujarati, Gurmukhi, Kannada, Malayalam, Tamil,
  Telugu, Odia; Latin passthrough otherwise). Pure string mapping, no RNG
  draws, so seeded output is untouched. `transliterate()` /
  `transliterate()` and `scriptForLanguage()` / `script_for_language()`
  are exported for prompts and free text.
- **Life events timeline.** Every profile carries `lifeEvents` with dated
  birth, marriage, children, migration, job-switch and retirement events,
  cross-checked against age, marital status, child count, migration flag
  and both existing timelines.
- **Household economy kit.** Every profile carries `householdEconomy` with
  a monthly budget split summing exactly to expenditure, 0-2 affordable
  loans with real EMI math (total EMI capped at 60% of income), and a
  credit history whose score bands track missed payments.
- **Festival calendar.** Personas, chats and QA derive dated observances
  on demand from religion and state instead of storing them on the
  profile: pan-Indian festivals from the family's religion plus regional
  ones that stay in their states (Pongal, Bihu, Onam, Durga Puja, Chhath,
  Teej, Baisakhi, Ganesh Chaturthi). Everyone shares one stream per
  profile, so memories and chats always agree. Lunisolar dates are
  typical, not exact.
- **SFT pair builder.** `buildSFTPairs()` / `build_sft_pairs()` turn a
  profile (plus optional narratives) into grounded instruction/response
  pairs with `sftPairsToJsonl()` / `sft_pairs_to_jsonl()` JSONL export.
- **Grounded QA pairs.** `buildQAPairs()` / `build_qa_pairs()` turn a
  profile into question/answer pairs for retrieval and comprehension
  evaluation. Every answer is templated from profile fields and carries
  `citations`, the exact field paths it was built from.
- **Eval harness.** `evaluateDataset()` / `evaluate_dataset()` score any
  batch with one quality number built from census drift, schema validity
  and internal consistency, plus a `--eval` command in both CLIs.
- **Geospatial points.** Every profile carries `geo` with an approximate
  latitude/longitude drawn around the state capital, tighter for urban
  profiles, clamped inside a generous state bounding box. District-level
  polygons are not bundled, so points are district-approximate, not
  rooftop-accurate.

## 2.0.9

- **Employment timeline.** New `employmentTimeline` on every profile:
  chronological job spells (`jobTitle`, `sector`, `occupation`,
  `employerType`, `startYear`, `endYear`, `status`, `monthlyWageINR`,
  `location`). Wages climb towards the current income. Empty for students,
  the unemployed and children; completed-only for retirees.
- **Skills block.** New `skills` on every profile: `technical` and `soft`
  lists, `certifications`, and per-language speaking/reading/writing levels
  (`basic` / `intermediate` / `fluent` / `native`).
- **New narratives.** Layer 3 gains `resume` (CV from education timeline,
  work history and skills) and `customer_support_chat` (Hinglish helpline
  dialogue, masked phone). Appended at the end of `generateAllNarratives`.
- **Persona languages.** Layer 4 accepts `english` / `hindi` / `hinglish`
  (`generateAgentPersona`, `generateEnriched`, `generatePersona`, CLI
  `--persona-lang`). Hindi renders Devanagari + Hindi headers; default
  english output is unchanged.
- **CLI output shaping.** `--fields` (comma-separated, repeatable, dot
  paths, all formats) and `--stats` (stderr distribution summary).
- **Schema + validation.** `getProfileSchema()` / `get_profile_schema()`
  export a versioned JSON Schema (canonical file:
  `schema/profile-2.0.9.json`); `validateProfile()` / `validate_profile()`
  check required fields, enums and provenance markers.
- **PII stripping.** `stripPII()` / `strip_pii()` return a share-safe copy
  with identifiers emptied, shape and provenance kept, `piiStripped: true`
  marker, optional name masking.
- Stability: F1/F2 run on isolated per-profile RNG streams, so `id` and
  every <= 2.0.8 field for a given seed are byte-identical (verified over
  200 seeded profiles in both runtimes).

## 2.0.8

- New nested `appearance` object (face, skin tone, eyes, hair, build).
- Adult `heightCm` shifted by broad geographic region; skin tone uses named
  buckets (`fair`, `wheatish`, `brown`, `deep_brown`, `dark`).
- Agent personas describe appearance in the system prompt.

## 2.0.7

- Correctness release: fixed the Python mulberry32 RNG bias (signed shifts
  skewed every weighted choice) and the DOB/age off-by-one drift.

## 2.0.6

- Provenance markers on every profile: `"synthetic": true` and
  `"generator": "indian-fakedata@<version>"`.

## 2.0.5

- Fixed `generate_enriched` crashing on string seeds such as `"011"`.

## 2.0.4

- Data-pool expansion: 760 districts, 471 surnames, Jain/Buddhist/Muslim/
  Christian first names, 130+ anime titles, more address localities.
  Seeds may resolve to different people than <= 2.0.3.

## 2.0.3

- Added `educationTimeline`, `personalityTraits` and `moviePreferences` to
  every profile.
