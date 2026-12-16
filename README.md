# Indian Fake Data Generator

![Indian Fake Data Generator](https://raw.githubusercontent.com/Abhay557/indian-fakedata/main/hero.png)

[![CI](https://github.com/Abhay557/indian-fakedata/actions/workflows/ci.yml/badge.svg)](https://github.com/Abhay557/indian-fakedata/actions/workflows/ci.yml)
[![NPM Version](https://img.shields.io/npm/v/@abhay557/indian-fakedata?logo=npm&color=brightgreen)](https://www.npmjs.com/package/@abhay557/indian-fakedata)
[![PyPI Version](https://img.shields.io/pypi/v/indian-fakedata?logo=pypi&color=blue)](https://pypi.org/project/indian-fakedata/)
[![Python](https://img.shields.io/badge/Python-3.8+-blue.svg)](https://www.python.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/Abhay557/indian-fakedata/blob/main/LICENSE)
[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/drive/1VWYsjM0f6CxEi7pZ6uOa1i9Hfh7tsH8s?usp=sharing)

A library that generates realistic fake Indian profiles, built to match **Census 2011** and other public survey numbers.

Many fake-data tools mix details that don't fit together (like a *Sikh* named *Mohammed Sharma* from *Mizoram*). This library links the fields to each other, so the details of each profile fit together the way they do in real life.

This repository provides **two native implementations**:

1. A **Node.js / TypeScript** package: [`@abhay557/indian-fakedata`](https://www.npmjs.com/package/@abhay557/indian-fakedata)
2. A **Python** package: [`indian-fakedata`](https://pypi.org/project/indian-fakedata/)

> **All data is synthetic.** Names, IDs, and numbers are randomly generated and do not correspond to any real individuals. See [Acceptable Use](#acceptable-use).

**Links:** [Docs](https://abhay557.github.io/indian-fakedata/) · [Tutorial](https://github.com/Abhay557/indian-fakedata/blob/main/TUTORIAL.md) · [Changelog](https://github.com/Abhay557/indian-fakedata/blob/main/CHANGELOG.md) · [Colab demo](https://colab.research.google.com/drive/1VWYsjM0f6CxEi7pZ6uOa1i9Hfh7tsH8s?usp=sharing)

---

## What's new in 2.2.2

An audit-fix release for both packages:

- **Stable seeds:** dates use a fixed reference date (2026-01-01), so the same seed gives the same profile on any day.
- **District-accurate PINs and maps:** PIN codes follow the district (Pune: `411…`, Andhra Pradesh never gets Telangana `500–509` PINs), and geo points sit near the district, not the state capital.
- **Linked families:** every `generateFamily` member shares the head's district, address, PIN and household, with names cross-linked both ways.
- **No self-contradictions:** migrants, banking, vehicles, smartphones, marriage and jobs now agree with their household fields.
- **Children and constraints:** under-18s get no credit score or loans, under-13s get no personal phone/email, and impossible constraints (married child, 8-year-old graduate) throw an error.
- **Stricter validation and safer sharing:** `validateProfile` checks checksums, formats and cross-field consistency; `stripPII` clears date of birth, locality and seed so copies cannot leak or rebuild the original.
- **Faster Python:** the database is loaded once per process instead of on every call. The docs site also got a full redesign (dark mode, search, playground).

Details: [CHANGELOG](https://github.com/Abhay557/indian-fakedata/blob/main/CHANGELOG.md#222) · [GitHub release notes](https://github.com/Abhay557/indian-fakedata/releases/tag/v2.2.2)

---

## Table of Contents

- [What's new in 2.2.2](#whats-new-in-222)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Output Sample](#output-sample)
- [The 4 Data Layers](#the-4-data-layers)
- [CLI Usage](#cli-usage-both-languages)
- [Programmatic API](#programmatic-api)
- [Data Sources & Real-World Accuracy](#data-sources--real-world-accuracy)
- [Contributing](#contributing)
- [For AI Agents](#for-ai-agents)
- [Acceptable Use](#acceptable-use)
- [License](#license)

---

## Installation

Current release: **2.2.2** on npm and PyPI.

### Node.js / TypeScript

```bash
npm install @abhay557/indian-fakedata
```

Requires **Node.js >= 18**. The package is ESM-only: use `import`, not
`require()`.

### Python

```bash
pip install indian-fakedata
```

Requires **Python 3.8+**.

---

## Quick Start

**Node.js / TypeScript**

```ts
import { generateUser } from '@abhay557/indian-fakedata';

const user = generateUser({ seed: 7 });
```

**Python**

```python
from indian_fakedata import generate_user

user = generate_user(seed=7)
```

**CLI**

```bash
indian-fakedata -c 1000 -f csv -o profiles.csv
```

> **Seeds:** the same seed always gives the same profile, as long as you use the same version and the same language (Node or Python). The two languages use random numbers differently, so one seed gives different results in each. A new release can also change what a seed gives. In a batch, each profile uses the base seed plus its index, so a profile's `seed` field reproduces that profile on its own. Dates are calculated from a fixed reference date (**2026-01-01**, exported as `REFERENCE_DATE` / `REFERENCE_YEAR`), so a seed gives the same date of birth on any day; `age` is the age on that reference date. See the [Changelog](https://github.com/Abhay557/indian-fakedata/blob/main/CHANGELOG.md).

---

## Output Sample

One profile, `seed = 7`, generated by the **Python implementation**.

<details>
<summary>Click to expand the full JSON profile</summary>

```json
{
  "id": "d6e2a61e-e297-4eb4-9866-5fb355fbc2ea",
  "synthetic": true,
  "generator": "indian-fakedata@2.2.2",
  "firstName": "Sarwan",
  "lastName": "Das",
  "fatherName": "Shetan Das",
  "motherName": "Girijarani Kumari",
  "spouseName": "Kishan Das",
  "gender": "female",
  "age": 40,
  "dateOfBirth": "1985-04-13",
  "bloodGroup": "B+",
  "heightCm": 144.0,
  "weightKg": 44.1,
  "bmi": 21.3,
  "appearance": {
    "heightCm": 144.0,
    "build": "average",
    "faceShape": "round",
    "skinTone": "deep_brown",
    "noseType": "button",
    "eyeColor": "dark_brown",
    "eyeShape": "almond",
    "hairColor": "black",
    "hairTexture": "wavy",
    "hairLength": "medium",
    "facialHair": null
  },
  "aadhaarNumber": "839128189565",
  "panNumber": "FMMPD7406C",
  "voterIdNumber": "YSR0818288",
  "phoneNumber": "9444448053",
  "email": "sarwan.das645@gmail.com",
  "nativeScript": {
    "script": "Telugu",
    "language": "Telugu",
    "firstName": "సర్వన",
    "lastName": "దాస",
    "district": "గుంతుర",
    "addressLine": "492/గ, జయనగర, గుంతుర"
  },
  "state": "Andhra Pradesh",
  "stateCode": "AP",
  "district": "Guntur",
  "areaType": "urban",
  "addressLine": "492/G, Jayanagar, Guntur",
  "locality": "Jayanagar",
  "pinCode": "522022",
  "geo": {
    "latitude": 16.2198,
    "longitude": 80.4067
  },
  "religion": "Hindu",
  "caste": "Madiga",
  "socialCategory": "SC",
  "motherTongue": "Telugu",
  "secondLanguage": "Hindi",
  "education": "graduate",
  "occupation": "other_worker",
  "employmentTimeline": [
    {
      "jobTitle": "Receptionist",
      "sector": "private",
      "occupation": "other_worker",
      "employerType": "private",
      "startYear": 2007,
      "status": "completed",
      "monthlyWageINR": 48000,
      "location": "Guntur",
      "endYear": 2009
    },
    {
      "jobTitle": "Sales Executive",
      "sector": "private",
      "occupation": "other_worker",
      "employerType": "private",
      "startYear": 2009,
      "status": "completed",
      "monthlyWageINR": 74200,
      "location": "Guntur",
      "endYear": 2022
    },
    {
      "jobTitle": "IT Support Executive",
      "sector": "private",
      "occupation": "other_worker",
      "employerType": "private",
      "startYear": 2022,
      "status": "current",
      "monthlyWageINR": 102900,
      "location": "Guntur"
    }
  ],
  "employmentSector": "private",
  "maritalStatus": "married",
  "annualIncomeINR": 1235000,
  "monthlyExpenditureINR": 89100,
  "numberOfChildren": 1,
  "dietaryPreference": "non_vegetarian",
  "disability": "none",
  "isMigrant": true,
  "migrationOriginState": "Karnataka",
  "bankIFSC": "KKBK0682206",
  "bankName": "Kotak Mahindra Bank",
  "bankAccountNumber": "50991831492",
  "rationCardType": "APL",
  "healthInsurance": "none",
  "landOwnershipAcres": 0,
  "vehicleRegistration": "AP 28 SF 4832",
  "vehicleType": "two_wheeler",
  "hasInternetAccess": true,
  "hasSmartphone": true,
  "usesSocialMedia": false,
  "upiId": "9444448053@apl",
  "personality": {
    "openness": 59,
    "conscientiousness": 36,
    "extraversion": 64,
    "agreeableness": 49,
    "neuroticism": 57
  },
  "personalityTraits": {
    "summary": "An outgoing, people-oriented person who is open-minded, easy-going and assertive. They feel things deeply and care about those around them.",
    "strengths": [
      "creative and curious",
      "adapts to change quickly",
      "stands their ground"
    ],
    "weaknesses": [
      "worries about small things",
      "needs company to feel energised",
      "procrastinates under pressure"
    ],
    "traitLabels": [
      "open-minded",
      "easy-going",
      "outgoing",
      "assertive",
      "sensitive"
    ],
    "communicationStyle": "expressive",
    "decisionStyle": "intuitive",
    "socialBehavior": "outgoing"
  },
  "politicalLeaning": "regionalist",
  "religiosity": "somewhat_religious",
  "cognitiveProfile": {
    "aptitudeScore": 75,
    "numeracyScore": 58,
    "literacyScore": 88,
    "digitalLiteracyScore": 84,
    "financialLiteracyScore": 75
  },
  "interests": {
    "primarySport": "hockey",
    "petPreference": "cats",
    "entertainment": [
      "Bollywood",
      "TV Serials",
      "Cricket Matches",
      "Religious Programs"
    ],
    "readingHabit": "rare",
    "musicPreference": "Bollywood",
    "preferredSocialMedia": "Facebook"
  },
  "habits": {
    "tobaccoUse": "none",
    "alcoholUse": "none",
    "exerciseFrequency": "daily",
    "avgSleepHours": 6.7,
    "cooksAtHome": true,
    "chronotype": "moderate"
  },
  "educationDetails": {
    "fieldOfStudy": "Computer Science/IT",
    "institutionType": "government",
    "mediumOfInstruction": "English",
    "qualificationYear": 2008,
    "competitiveExamPercentile": null
  },
  "educationTimeline": [
    {
      "level": "primary",
      "stageName": "Primary School",
      "institutionName": "Government Primary School, Guntur",
      "institutionType": "government",
      "boardOrUniversity": "AP State Board",
      "startYear": 1991,
      "endYear": 1997,
      "status": "completed",
      "score": "52.8%"
    },
    {
      "level": "middle",
      "stageName": "Middle School",
      "institutionName": "Government Middle School, Guntur",
      "institutionType": "government",
      "boardOrUniversity": "AP State Board",
      "startYear": 1997,
      "endYear": 2000,
      "status": "completed",
      "score": "56.7%"
    },
    {
      "level": "secondary",
      "stageName": "Secondary School",
      "institutionName": "Government High School, Guntur",
      "institutionType": "government",
      "boardOrUniversity": "AP State Board",
      "startYear": 2000,
      "endYear": 2002,
      "status": "completed",
      "score": "61.0%"
    },
    {
      "level": "higher_secondary",
      "stageName": "Higher Secondary School",
      "institutionName": "Government Higher Secondary School, Guntur",
      "institutionType": "government",
      "boardOrUniversity": "AP State Board",
      "startYear": 2002,
      "endYear": 2004,
      "status": "completed",
      "stream": "PCM",
      "score": "52.8%"
    },
    {
      "level": "graduate",
      "stageName": "Bachelor's Degree",
      "institutionName": "Government Post Graduate College, Guntur",
      "institutionType": "government",
      "boardOrUniversity": "University of Andhra Pradesh",
      "startYear": 2004,
      "endYear": 2008,
      "status": "completed",
      "fieldOfStudy": "Computer Science/IT",
      "score": "56.5%"
    }
  ],
  "moviePreferences": {
    "genres": [
      "Drama",
      "Sports drama/Biopic",
      "Family drama"
    ],
    "favoriteLanguages": [
      "Telugu",
      "Hindi"
    ],
    "anime": false,
    "animePreferences": null,
    "favoriteAnimeTitles": null,
    "primaryPlatform": "television",
    "watchFrequency": "occasional"
  },
  "culturalProfile": {
    "entrepreneurialScore": 37,
    "academicOrientation": 32,
    "artisticInclination": 40,
    "militaryTradition": 8,
    "agriculturalRootedness": 15,
    "artisanTradition": 22,
    "bureaucraticOrientation": 5,
    "socialActivism": 86,
    "communityBonding": 63,
    "migrationTendency": 38,
    "careerPreference": "teaching",
    "familyStructure": "extended_family",
    "savingsOrientation": 21,
    "riskAppetite": 15
  },
  "householdSize": 2,
  "householdAssets": {
    "hasRadioTransistor": false,
    "hasTelevision": true,
    "hasComputer": true,
    "hasPhone": true,
    "hasBicycle": false,
    "hasScooter": true,
    "hasCar": false,
    "bankingService": true,
    "treatedWaterSource": true,
    "latrineFacility": true,
    "numberOfRooms": 5,
    "roofMaterial": "metal_sheet",
    "wallMaterial": "burnt_brick",
    "cookingFuel": "lpg",
    "lightingSource": "electricity",
    "drinkingWaterSource": "handpump"
  },
  "probabilityMetrics": {
    "nationalReligionFreq": 0.803301791826052,
    "stateGivenReligionProb": 0.04704225981630054,
    "casteGivenContextProb": 0.09917355371900827,
    "lastNameGivenCasteProb": 0.2857142857142857,
    "socialCategoryProb": 0.19834710743801653,
    "educationProb": 0.14598540145985403,
    "occupationProb": 0.4087193460490463,
    "jointProbability": 6.388948194089085e-05
  },
  "seed": 7,
  "skills": {
    "technical": [
      "Commercial Cooking"
    ],
    "soft": [
      "Teamwork",
      "Time Management"
    ],
    "certifications": [],
    "languages": [
      {
        "language": "Telugu",
        "speaking": "native",
        "reading": "fluent",
        "writing": "fluent"
      },
      {
        "language": "Hindi",
        "speaking": "intermediate",
        "reading": "intermediate",
        "writing": "intermediate"
      },
      {
        "language": "English",
        "speaking": "intermediate",
        "reading": "intermediate",
        "writing": "intermediate"
      }
    ]
  },
  "lifeEvents": [
    {
      "year": 1985,
      "event": "born",
      "detail": "Born in Karnataka."
    },
    {
      "year": 2003,
      "event": "migrated",
      "detail": "Migrated from Karnataka to Andhra Pradesh."
    },
    {
      "year": 2007,
      "event": "job_started",
      "detail": "Started working as Receptionist."
    },
    {
      "year": 2008,
      "event": "married",
      "detail": "Married Kishan Das."
    },
    {
      "year": 2009,
      "event": "job_changed",
      "detail": "Changed job to Sales Executive."
    },
    {
      "year": 2009,
      "event": "child_born",
      "detail": "Birth of child 1."
    },
    {
      "year": 2022,
      "event": "job_changed",
      "detail": "Changed job to IT Support Executive."
    }
  ],
  "householdEconomy": {
    "monthlyBudget": {
      "food": 46716,
      "housing": 18833,
      "transport": 8611,
      "education": 6313,
      "health": 8626,
      "other": 1
    },
    "loans": [],
    "creditHistory": {
      "score": 782,
      "activeLoans": 0,
      "missedPayments12m": 0,
      "oldestAccountYears": 0
    }
  }
}
```

</details>

---

## The 4 Data Layers

| Layer | Name | Description |
| ----- | ---- | ----------- |
| 1 | **Core Demographics** | State, gender, religion, caste, names, languages, biological markers, address |
| 2 | **Socio-Economic Outcomes** | CIBIL credit score, health risk, literacy, employment vulnerability (configurable bias; under-18s have no credit history) |
| 3 | **Narrative Documents** | Loan applications, OPD records, Hinglish WhatsApp chats, school admissions |
| 4 | **Agent Persona Prompts** | LLM-ready system prompts + full roleplay prompts (education timeline, personality traits, movie/anime preferences), worldview beliefs, stress responses, memory seeds |

---

## CLI Usage (Both Languages)

Both packages ship with the `indian-fakedata` CLI binary. The arguments are identical across both versions.

```bash
# Node.js
npx @abhay557/indian-fakedata [options]

# Python (or globally installed Node package)
indian-fakedata [options]
```

Run with no arguments to display the full help menu.

### Core Options

| Flag | Alias | Description | Default |
| ---- | ----- | ----------- | ------- |
| `--count <n>` | `-c` | Number of profiles to generate | `100` |
| `--output <path>` | `-o` | File path to save output | stdout |
| `--format <fmt>` | `-f` | Output format: `json`, `jsonl`, `csv` | `json` |
| `--seed <value>` | `-s` | Reproducibility seed (number or string, e.g. `011`) | random |
| `--no-metrics` | | Exclude probability metrics from output | included |
| `--family` | | Generate a full family (head + spouse + parents + children + siblings) from one seed | off |
| `--fields <a,b,c>` | | Output only these fields (dot paths allowed, repeatable; unknown names exit 1) | all fields |
| `--stats` | | Print a distribution summary to stderr | off |
| `--strip-pii` | | Empty direct identifiers in output | off |
| `--mask-names` | | With `--strip-pii`, reduce names to initials | off |
| `--validate` | | Validate every profile; exit 1 on the first invalid record | off |
| `--eval <path>` | | Score a `.json`/`.jsonl` file with the eval harness; generates nothing | |
| `--version` | `-v` | Show the installed version | |
| `--check-latest` | | Check npm/PyPI for a newer release | |
| `--help` | `-h` | Show help screen | |

### Demographic Constraints

Filter generated profiles to specific demographic slices:

| Flag | Values |
| ---- | ------ |
| `--religion <string>` | `Hindu`, `Muslim`, `Christian`, `Sikh`, `Buddhist`, `Jain` |
| `--state <string>` | e.g. `Maharashtra`, `Tamil Nadu`, `Punjab` |
| `--motherTongue <lang>` | e.g. `Tamil`, `Bengali`, `Hindi` |
| `--gender <gender>` | `male`, `female`, `other` |
| `--caste <string>` | e.g. `Brahmin`, `Maratha`, `Jat` |
| `--socialCategory <cat>` | `SC`, `ST`, `OBC`, `General` |
| `--areaType <type>` | `urban`, `rural` |
| `--minAge <n>` | Minimum age (0–100) |
| `--maxAge <n>` | Maximum age (0–100) |
| `--education <level>` | `illiterate`, `primary`, `secondary`, `graduate`, etc. |
| `--occupation <sector>` | `cultivator`, `other_worker`, `non_worker`, etc. |
| `--maritalStatus <status>` | `never_married`, `married`, `widowed`, etc. |

`--motherTongue` must be a language present in the database. Unknown values
fail with an error instead of silently falling back to Hindi. Impossible
constraint combinations (for example a married child or an 8-year-old
graduate) also fail with an error, and `--fields` with an unknown field
name exits with an error instead of printing an empty object.

### Enrichment Layers (Progressive Depth)

| Flag | Description |
| ---- | ----------- |
| `--enrich` | Enable **all** enrichment layers (outcomes + `narrative all` + persona) |
| `--outcomes` | **[Layer 2]** Add credit score, health risk, employment outcome, education attainment |
| `--bias <0-1>` | Bias dial for outcome simulation. `0.0` = pure meritocracy, `1.0` = max historical discrimination. Default: `0.3` |
| `--narrative <type>` | **[Layer 3]** Generate realistic Indian text documents. Repeat for multiple types: `loan_application`, `medical_consultation`, `school_enrollment`, `ration_card_application`, `hinglish_conversation`, `resume`, `customer_support_chat`, `all` |
| `--persona` | **[Layer 4]** Generate LLM-ready agent persona (system prompt + full roleplay prompt, beliefs, memory seeds) |

### Quick Examples

```bash
# 1000 profiles as CSV
indian-fakedata -c 1000 -f csv -o profiles.csv

# 50K Tamil Nadu Hindus as JSONL
indian-fakedata -c 50000 -f jsonl -o tn_data.jsonl --state "Tamil Nadu" --religion Hindu

# All enrichment layers with moderate bias
indian-fakedata -c 100 --enrich --bias 0.3 -f jsonl -o enriched.jsonl

# SC community fairness audit
indian-fakedata -c 5000 --outcomes --bias 0.5 --socialCategory SC -f jsonl -o sc_bias.jsonl
```

---

## Programmatic API

### User / Family / Persona (faker-style)

Both runtimes expose ergonomic entry points built on top of `generate`.

**Node.js / TypeScript**

```ts
import { generateUser, generateUsers, generateFamily, generatePersona } from '@abhay557/indian-fakedata';

// One user, same shape as the "Output Sample" above. Seed may be a
// number (7) or string ('011'); string seeds are hashed deterministically.
const user = generateUser({ seed: 7 });

// Many users driven by a single seed
const users = generateUsers({ count: 5, seed: '011' });

// A highly educated female IT professional from Karnataka
const dev = generateUser({ highlyEducated: true, gender: 'female', constraints: { state: 'Karnataka' } });

// Full relational household from one seed: spouse, parents, children and
// siblings all share the head's state/religion/caste/surname and district
// (same address, PIN and household), cross-link each other's names, and
// keep age-consistent relationships. Fully reproducible for the same seed.
const family = generateFamily({ seed: '011' });
family.spouse?.lastName;         // === family.head.lastName
family.children.map(c => c.age); // younger than head

// User + LLM-ready agent persona (system prompt, beliefs, memory seeds)
const { user: u, persona } = generatePersona({ seed: '011' });
persona.systemPrompt; // ready to inject into any LLM system role
persona.fullPrompt;   // complete self-contained roleplay prompt: identity,
                      // education timeline, personality traits, movie/anime
                      // preferences, habits, beliefs, behaviour rules
```

**Python**

```python
from indian_fakedata import generate_user, generate_users, generate_family, generate_persona

user = generate_user(seed=7)
users = generate_users(count=5, seed="011")
dev = generate_user(highly_educated=True, gender="female", constraints={"state": "Karnataka"})
family = generate_family(seed="011")
out = generate_persona(seed="011")   # {"user": ..., "persona": ...}
out["persona"]["fullPrompt"]         # complete roleplay prompt (see above)
```

### Core API

**Node.js / TypeScript**

```ts
import { generate, generateEnriched } from '@abhay557/indian-fakedata';

const profiles = generate({ count: 10 });
const enriched = generateEnriched({ count: 5, includeOutcomes: true });
```

**Python**

```python
from indian_fakedata import generate, generate_enriched

profiles = generate(count=10)
enriched = generate_enriched(count=5, include_outcomes=True)
```

See **[TUTORIAL.md](https://github.com/Abhay557/indian-fakedata/blob/main/TUTORIAL.md)** for comprehensive, side-by-side code snippets including data exporting, streams, and narratives.

---

## Data Sources & Real-World Accuracy

The generator is tuned to match public survey data. The numbers inside the package are **close estimates based on published reports**, not the raw census tables. The original spreadsheets are in [`data/`](https://github.com/Abhay557/indian-fakedata/tree/main/data) for reference, but they are not included in the package when it is built.

| Source | Used for | Confidence |
| ------ | -------- | ---------- |
| Census of India 2011, D-Series and C-Series tables | Religion shares, state populations, mother-tongue frequencies | Medium: hand-adjusted aggregates with a 2011 baseline |
| National Family Health Survey (NFHS-5) | Dietary preferences, BMI, blood groups, height and weight by age | Medium: published aggregates, synthetic individual variation |
| MSME Census | Occupation sectors, vocational rates, industry divisions | Low to medium: coarse calibration |
| Public identifier formats (UIDAI, RTO, and others) | Aadhaar, Voter ID, PAN, IFSC, and RTO syntax | High for format only; values are synthetic |
| CSDS and Lokniti election studies | Political leaning and religiosity biases | Low: broad directional signal only |

Aadhaar numbers use a true Verhoeff checksum. PAN's 10th character is
self-consistent but **not** the official check digit.

> **Note:** All data is synthetic mock data. Names, IDs, and numbers are
> randomly generated and do not correspond to any real individuals. The
> distributions are approximations, not a statistical model validated against
> every subgroup.

---

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](https://github.com/Abhay557/indian-fakedata/blob/main/CONTRIBUTING.md) and the [Code of Conduct](https://github.com/Abhay557/indian-fakedata/blob/main/CODE_OF_CONDUCT.md) first. To report a vulnerability, see [SECURITY.md](https://github.com/Abhay557/indian-fakedata/blob/main/SECURITY.md).

### Scripts

| Command | Description |
| ------- | ----------- |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run build:docs` | Rebuild the browser bundle in `docs/assets/lib.js` |
| `npm run dev` | Run `src/index.ts` via tsx |
| `npm run cli` | Run `src/cli.ts` via tsx |
| `npm test` | Run vitest test suite |
| `npm run benchmark -- 10000` | Measure TypeScript stream throughput |
| `python python/scripts/benchmark.py 10000` | Measure Python stream throughput |
| `npm run demo` | Run demo script |
| `npm run lint` | Type-check without emitting |

### Benchmarks

Sample stream throughput for 5,000 profiles with seed 42, measured in
December 2026 on a Windows laptop. Run the scripts above on your own machine
for realistic numbers. (Python loads its database once per process since
2.2.2, so repeated single `generate_user` calls are fast too.)

| Runtime | Profiles per second |
| ------- | -------------------: |
| TypeScript | about 1,550 |
| Python | about 290 |

For large datasets, use streaming output and write each profile as it arrives
instead of keeping the whole batch in memory.

---

## For AI Agents

[`SKILL.md`](https://github.com/Abhay557/indian-fakedata/blob/main/SKILL.md) teaches AI coding agents how to correctly use this library: install commands, the full API matrix (TS/Python), CLI reference, seed semantics, output shape, verification assertions, and common mistakes.

---

## Acceptable Use

This library generates **synthetic** mock data intended for software testing, development, ML/AI research, education, and simulation. By using it you agree **not** to use it, or data derived from it, for:

- Creating fake identity documents, or bypassing KYC / identity / age verification systems
- Operating fake accounts, bots, or personas that interact with real people, including social-media manipulation, astroturfing, and fake reviews
- Disinformation, impersonation, harassment, spam, or scam content of any kind
- Presenting generated profiles or statistics as real data about real individuals, or publishing datasets derived from this library without clearly labeling them synthetic
- Any purpose that is illegal under applicable law

All identifiers (Aadhaar, PAN, voter ID, phone, email) are fabricated and exist in no government or commercial database. Every profile is fictional; any resemblance to a real person is coincidental. **You are responsible for how you deploy the output of this library.** If you are unsure whether your use case is acceptable, it probably isn't.

Every generated profile carries self-labeling fields (`"synthetic": true` and `"generator": "indian-fakedata@..."`) so the data stays identifiable as fake wherever it travels.

---

## License

MIT © Abhay Mourya ([abhay557](https://github.com/Abhay557))
