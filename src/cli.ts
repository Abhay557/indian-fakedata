#!/usr/bin/env node

/**
 * Indian Fake Data Generator — CLI Entry Point
 *
 * @author Abhay Mourya <https://github.com/abhay557>
 * @license MIT
 *
 * Command-line tool to generate mock Indian population data
 * in JSON, JSONL, and CSV formats based on Census 2011 statistics.
 */

import fs from 'fs';
import path from 'path';
import { generate, generateEnriched, generateStream, generateEnrichedStream } from './utils/generator.js';
import { generateFamily } from './utils/relations.js';
import { stripPII, redactPII } from './utils/privacy.js';
import { validateProfile } from './utils/schema.js';
import { evaluateDataset } from './utils/eval.js';
import { LIB_VERSION } from './version.js';
import { checkLatestVersion } from './utils/version-check.js';
import {
  flattenObject,
  escapeCSVValue,
  pickRecordFields,
  findUnknownFields,
  createStatsCounters,
  updateStatsCounters,
  formatStatsCounters,
} from './utils/cli-stream.js';

// ── Validation constants ───────────────────────────────────────────
const validGenders = ['male', 'female', 'other'];
const validSocialCategories = ['SC', 'ST', 'OBC', 'General'];
const validAreaTypes = ['urban', 'rural'];
const validNarrativeTypes = [
  'loan_application',
  'medical_consultation',
  'school_enrollment',
  'ration_card_application',
  'hinglish_conversation',
  'resume',
  'customer_support_chat',
  'all',
];

// ── Colors ────────────────────────────────────────────────────────
const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  dim: '\x1b[2m',
  magenta: '\x1b[35m',
};

function printHelp() {
  console.log(`
  ${C.bold}${C.cyan}Indian Synthetic Fake Data Generator CLI${C.reset}
  Generates culturally accurate, statistically consistent Indian demographic profiles
  backed by Census 2011 data using attention-like context masking.

  ${C.bold}USAGE:${C.reset}
    indian-fakedata [options]

  ${C.bold}CORE OPTIONS:${C.reset}
    -c, --count <n>        Number of profiles to generate ${C.dim}(default: 100)${C.reset}
    -o, --output <path>    File path to save output ${C.dim}(default: stdout)${C.reset}
    -f, --format <fmt>     Output format: json, jsonl, csv ${C.dim}(default: json)${C.reset}
    -s, --seed <value>     Reproducibility seed (number or string, e.g. "011")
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
    --validate             Validate every full profile with validateProfile;
                           first invalid record prints errors to stderr and
                           exits 1. Runs before --strip-pii/--fields shaping
    --eval <path>          Score a .json/.jsonl file with the eval harness
                           (quality score, drift, validity); generates nothing
    -v, --version          Show the installed version
    --check-latest         Check npm for a newer release
    -h, --help             Show this help screen

  ${C.bold}DEMOGRAPHIC CONSTRAINTS:${C.reset}
    --religion <string>        Fix religion ${C.dim}(Hindu, Muslim, Christian, Sikh, Buddhist, Jain)${C.reset}
    --state <string>           Fix state ${C.dim}(e.g., Maharashtra, Tamil Nadu, Punjab)${C.reset}
    --motherTongue <lang>      Fix mother tongue ${C.dim}(e.g., Tamil, Bengali)${C.reset}
    --gender <gender>          Fix gender: male, female, other
    --caste <string>           Fix caste/community ${C.dim}(e.g., Brahmin, Maratha, Jat)${C.reset}
    --socialCategory <cat>     Fix social category: SC, ST, OBC, General
    --areaType <type>          Fix area type: urban, rural
    --minAge <number>          Minimum age constraint ${C.dim}(0-100)${C.reset}
    --maxAge <number>          Maximum age constraint ${C.dim}(0-100)${C.reset}
    --education <level>        Fix education ${C.dim}(illiterate, primary, secondary, graduate...)${C.reset}
    --occupation <sector>      Fix occupation ${C.dim}(cultivator, other_worker, non_worker...)${C.reset}
    --maritalStatus <status>   Fix marital status ${C.dim}(never_married, married, widowed...)${C.reset}

  ${C.bold}${C.magenta}ENRICHMENT LAYERS:${C.reset}
    --enrich               Enable ALL enrichment layers (outcomes + narrative:all + persona)
    --outcomes             ${C.dim}[Layer 2]${C.reset} Add credit score, health risk, employment outcome,
                           education attainment. Outputs in ${C.cyan}enriched.outcomes${C.reset} field.
    --bias <0-1>           Bias dial for outcome simulation.
                           ${C.dim}0.0 = pure meritocracy, 1.0 = max historical discrimination${C.reset}
                           ${C.dim}Default: 0.3 (calibrated to CMIE/CIBIL observed gaps)${C.reset}
    --narrative <type>     ${C.dim}[Layer 3]${C.reset} Generate realistic Indian text document.
                           Types: ${C.dim}loan_application, medical_consultation, school_enrollment,
                                  ration_card_application, hinglish_conversation, resume,
                                  customer_support_chat, all${C.reset}
                           Can be repeated for multiple types: ${C.dim}--narrative loan_application --narrative hinglish_conversation${C.reset}
    --persona              ${C.dim}[Layer 4]${C.reset} Generate LLM-ready agent persona (system prompt,
                           beliefs, memory seeds, behavioral rules).
    --persona-lang <lang>  Persona prompt language: english, hindi, hinglish
                           ${C.dim}(default: english)${C.reset}

  ${C.bold}EXAMPLES:${C.reset}
    ${C.dim}# Basic generation${C.reset}
    indian-fakedata -c 1000 -o profiles.csv -f csv

    ${C.dim}# 50K profiles, Hindu, Maharashtra, JSONL${C.reset}
    indian-fakedata -c 50000 -f jsonl -o bigdata.jsonl --state Maharashtra --religion Hindu

    ${C.dim}# All enrichment layers, moderate bias${C.reset}
    indian-fakedata -c 100 --enrich --bias 0.3 -f jsonl -o enriched.jsonl

    ${C.dim}# Fairness audit — SC profiles with known bias${C.reset}
    indian-fakedata -c 5000 --outcomes --bias 0.5 --socialCategory SC -f jsonl -o sc_bias.jsonl

    ${C.dim}# LLM training corpus — Hinglish conversations + loan apps${C.reset}
    indian-fakedata -c 10000 --narrative hinglish_conversation --narrative loan_application -f jsonl -o corpus.jsonl

    ${C.dim}# Agent personas for simulation${C.reset}
    indian-fakedata -c 500 --persona -f jsonl -o agents.jsonl

    ${C.dim}# One complete profile, pretty-printed${C.reset}
    indian-fakedata -c 1 --enrich --bias 0.0 --seed 42

    ${C.dim}# Slim output — only names, state and skin tone${C.reset}
    indian-fakedata -c 100 --fields firstName,lastName,state,appearance.skinTone -f jsonl

    ${C.dim}# Distribution summary on stderr${C.reset}
    indian-fakedata -c 10000 --stats --state Maharashtra

    ${C.dim}# A full family from a string seed${C.reset}
    indian-fakedata --family --seed 011
  `);
}

function getArgValue(i: number): string {
  if (i + 1 >= process.argv.length) {
    console.error(`${C.red}Error:${C.reset} Missing value for option ${process.argv[i]}`);
    process.exit(1);
  }
  return process.argv[i + 1];
}

// ── Output helpers ────────────────────────────────────────────────

/**
 * Eval mode: read profiles from a .json/.jsonl file and print the
 * evaluation report (quality score, drift, validity, consistency).
 */
function runEval(evalPath: string): void {
  if (!fs.existsSync(evalPath)) {
    console.error(`${C.red}Error:${C.reset} File not found: ${evalPath}`);
    process.exit(1);
  }
  const raw = fs.readFileSync(evalPath, 'utf8').trim();
  let records: any[];
  try {
    if (evalPath.endsWith('.jsonl')) {
      records = raw.length > 0 ? raw.split('\n').map(line => JSON.parse(line)) : [];
    } else {
      const parsed = JSON.parse(raw);
      records = Array.isArray(parsed) ? parsed : [parsed];
    }
  } catch {
    console.error(`${C.red}Error:${C.reset} Could not parse ${evalPath} as JSON/JSONL.`);
    process.exit(1);
  }
  const profiles = records.map(r => r.profile ?? r);
  console.log(JSON.stringify(evaluateDataset(profiles), null, 2));
}

/**
 * Flatten an EnrichedProfile for CSV output.
 * Puts profile fields first, then outcome fields, then persona identity line.
 * Narrative content is excluded from CSV (too large for tabular format).
 */
function flattenEnriched(enriched: any): Record<string, any> {
  const base = flattenObject(enriched.profile ?? enriched);

  if (enriched.outcomes) {
    const o = enriched.outcomes;
    base['outcomes.credit.creditScore'] = o.credit?.creditScore;
    base['outcomes.credit.loanApprovalProbability'] = o.credit?.loanApprovalProbability;
    base['outcomes.credit.approvedLoanAmountINR'] = o.credit?.approvedLoanAmountINR ?? '';
    base['outcomes.credit.reasonCodes'] = (o.credit?.reasonCodes ?? []).join('|');
    base['outcomes.health.healthRiskScore'] = o.health?.healthRiskScore;
    base['outcomes.health.bmiCategory'] = o.health?.bmiCategory;
    base['outcomes.health.healthcareAccessProbability'] = o.health?.healthcareAccessProbability;
    base['outcomes.health.likelyConditions'] = (o.health?.likelyConditions ?? []).join('|');
    base['outcomes.education.functionalLiteracy'] = o.education?.functionalLiteracy;
    base['outcomes.education.dropoutRisk'] = o.education?.dropoutRisk;
    base['outcomes.education.educationalMobility'] = o.education?.educationalMobility;
    base['outcomes.employment.employmentQuality'] = o.employment?.employmentQuality;
    base['outcomes.employment.expectedMonthlyWageINR'] = o.employment?.expectedMonthlyWageINR;
    base['outcomes.employment.wageGapRatio'] = o.employment?.wageGapRatio;
    base['outcomes.employment.vulnerabilityIndex'] = o.employment?.vulnerabilityIndex;
  }

  if (enriched.agentPersona) {
    base['persona.identityLine'] = enriched.agentPersona.identityLine;
    base['persona.worldview'] = enriched.agentPersona.beliefs?.worldview;
    base['persona.economicBehavior'] = enriched.agentPersona.economicBehavior;
    base['persona.stressResponse'] = enriched.agentPersona.stressResponse;
    base['persona.nationalPrevalence'] = enriched.agentPersona.nationalPrevalence;
  }

  if (enriched.narratives) {
    for (const doc of enriched.narratives) {
      base[`narrative.${doc.type}.wordCount`] = doc.metadata?.wordCount;
      base[`narrative.${doc.type}.language`] = doc.language;
      // Content is intentionally excluded from CSV — use JSONL for full content
    }
  }

  return base;
}

// ── Main ─────────────────────────────────────────────────────────

async function main() {
  const constraints: any = {};
  let count = 100;
  let format = 'json';
  let outputPath: string | null = null;
  let seed: number | string | undefined = undefined;
  let includeProbabilityMetrics = true;
  let minAge: number | undefined = undefined;
  let maxAge: number | undefined = undefined;
  let familyMode = false;

  // enrichment flags
  let includeOutcomes = false;
  let biasLevel = 0.3;
  let narrativeTypes: string[] = [];
  let includeAgentPersona = false;
  let personaLang = 'english';
  let selectedFields: string[] = [];
  let showStats = false;
  let stripPIIFlag = false;
  let maskNames = false;
  let validateFlag = false;
  let evalPath: string | null = null;


  if (process.argv.length < 3) {
    printHelp();
    process.exit(0);
  }

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];

    if (arg === '-h' || arg === '--help') {
      printHelp();
      process.exit(0);

    } else if (arg === '-v' || arg === '--version') {
      console.log(`indian-fakedata ${LIB_VERSION}`);
      process.exit(0);

    } else if (arg === '--check-latest') {
      const result = await checkLatestVersion();
      if (result.error) {
        console.error(`${C.red}Error:${C.reset} Could not check latest version: ${result.error}`);
        process.exit(1);
      }
      if (result.updateAvailable) {
        console.log(`Update available: ${result.current} -> ${result.latest}`);
      } else {
        console.log(`indian-fakedata ${result.current} is up to date.`);
      }
      process.exit(0);

    } else if (arg === '-c' || arg === '--count') {
      count = Number(getArgValue(i));
      if (!Number.isInteger(count) || count <= 0) {
        console.error(`${C.red}Error:${C.reset} --count must be a positive integer.`);
        process.exit(1);
      }
      i++;

    } else if (arg === '-f' || arg === '--format') {
      format = getArgValue(i).toLowerCase();
      if (!['json', 'jsonl', 'csv'].includes(format)) {
        console.error(`${C.red}Error:${C.reset} --format must be one of: json, jsonl, csv.`);
        process.exit(1);
      }
      i++;

    } else if (arg === '-o' || arg === '--output') {
      outputPath = getArgValue(i);
      i++;

    } else if (arg === '-s' || arg === '--seed') {
      const val = getArgValue(i);
      const parsed = parseInt(val, 10);
      seed = (Number.isInteger(parsed) && String(parsed) === val) ? parsed : val;
      i++;

    } else if (arg === '--family') {
      familyMode = true;

    } else if (arg === '--no-metrics') {
      includeProbabilityMetrics = false;

      // ── Constraint flags ──────────────────────────────────────────
    } else if (arg === '--religion') {
      constraints.religion = getArgValue(i); i++;
    } else if (arg === '--state') {
      constraints.state = getArgValue(i); i++;
    } else if (arg === '--motherTongue') {
      constraints.motherTongue = getArgValue(i); i++;
    } else if (arg === '--gender') {
      const val = getArgValue(i).toLowerCase();
      if (!validGenders.includes(val)) {
        console.error(`${C.red}Error:${C.reset} --gender must be one of: ${validGenders.join(', ')}.`);
        process.exit(1);
      }
      constraints.gender = val as any; i++;
    } else if (arg === '--caste') {
      constraints.caste = getArgValue(i); i++;
    } else if (arg === '--socialCategory') {
      const val = getArgValue(i);
      const matched = validSocialCategories.find(c => c.toLowerCase() === val.toLowerCase());
      if (!matched) {
        console.error(`${C.red}Error:${C.reset} --socialCategory must be one of: ${validSocialCategories.join(', ')}.`);
        process.exit(1);
      }
      constraints.socialCategory = matched as any; i++;
    } else if (arg === '--areaType') {
      const val = getArgValue(i).toLowerCase();
      if (!validAreaTypes.includes(val)) {
        console.error(`${C.red}Error:${C.reset} --areaType must be one of: ${validAreaTypes.join(', ')}.`);
        process.exit(1);
      }
      constraints.areaType = val as any; i++;
    } else if (arg === '--minAge') {
      minAge = Number(getArgValue(i));
      if (!Number.isInteger(minAge) || minAge < 0 || minAge > 100) {
        console.error(`${C.red}Error:${C.reset} --minAge must be an integer between 0 and 100.`);
        process.exit(1);
      }
      i++;
    } else if (arg === '--maxAge') {
      maxAge = Number(getArgValue(i));
      if (!Number.isInteger(maxAge) || maxAge < 0 || maxAge > 100) {
        console.error(`${C.red}Error:${C.reset} --maxAge must be an integer between 0 and 100.`);
        process.exit(1);
      }
      i++;
    } else if (arg === '--education') {
      constraints.education = getArgValue(i) as any; i++;
    } else if (arg === '--occupation') {
      constraints.occupation = getArgValue(i) as any; i++;
    } else if (arg === '--maritalStatus') {
      constraints.maritalStatus = getArgValue(i) as any; i++;
      // ── Enrichment flags ───────────────────────────────────────

    } else if (arg === '--enrich') {
      // Enable all layers
      includeOutcomes = true;
      includeAgentPersona = true;
      if (!narrativeTypes.includes('all')) narrativeTypes = ['all'];

    } else if (arg === '--outcomes') {
      includeOutcomes = true;

    } else if (arg === '--bias') {
      biasLevel = parseFloat(getArgValue(i));
      if (isNaN(biasLevel) || biasLevel < 0 || biasLevel > 1) {
        console.error(`${C.red}Error:${C.reset} --bias must be a number between 0.0 and 1.0.`);
        process.exit(1);
      }
      i++;

    } else if (arg === '--narrative') {
      const val = getArgValue(i).toLowerCase();
      if (!validNarrativeTypes.includes(val)) {
        console.error(`${C.red}Error:${C.reset} --narrative must be one of: ${validNarrativeTypes.join(', ')}.`);
        process.exit(1);
      }
      if (!narrativeTypes.includes(val)) narrativeTypes.push(val);
      i++;

    } else if (arg === '--persona') {
      includeAgentPersona = true;

    } else if (arg === '--persona-lang') {
      const val = getArgValue(i).toLowerCase();
      if (!['english', 'hindi', 'hinglish'].includes(val)) {
        console.error(`${C.red}Error:${C.reset} --persona-lang must be one of: english, hindi, hinglish.`);
        process.exit(1);
      }
      personaLang = val;
      i++;

    } else if (arg === '--fields') {
      const vals = getArgValue(i).split(',').map(s => s.trim()).filter(Boolean);
      if (vals.length === 0) {
        console.error(`${C.red}Error:${C.reset} --fields needs at least one field name.`);
        process.exit(1);
      }
      selectedFields.push(...vals);
      i++;

    } else if (arg === '--stats') {
      showStats = true;

    } else if (arg === '--strip-pii') {
      stripPIIFlag = true;

    } else if (arg === '--mask-names') {
      maskNames = true;

    } else if (arg === '--validate') {
      validateFlag = true;

    } else if (arg === '--eval') {
      evalPath = getArgValue(i);
      i++;

    } else {
      console.error(`${C.red}Error:${C.reset} Unknown option '${arg}'. Use -h or --help for usage.`);
      process.exit(1);
    }
  }

  // Resolve ageRange
  if (minAge !== undefined && maxAge !== undefined && minAge > maxAge) {
    console.error(`${C.red}Error:${C.reset} --minAge cannot be greater than --maxAge.`);
    process.exit(1);
  }
  if (minAge !== undefined || maxAge !== undefined) {
    constraints.ageRange = { min: minAge ?? 0, max: maxAge ?? 100 };
  }

  // ── Eval mode: score an existing file, generate nothing ──
  if (evalPath) {
    runEval(evalPath);
    return;
  }

  // Determine enrichment mode
  const isEnriched = includeOutcomes || narrativeTypes.length > 0 || includeAgentPersona;

  // --fields validation (v2.2.2): galat field name pe pehle khaali {}
  // print hota tha bina error ke. Ab ek probe record bana ke pehle check
  // karo, output file banne se pehle hi ruk jao.
  if (selectedFields.length > 0) {
    try {
      let probe: any;
      if (familyMode) {
        const fam = generateFamily({ seed: seed ?? 7, constraints, includeProbabilityMetrics });
        probe = {
          head: fam.head, spouse: fam.spouse, parents: fam.parents,
          children: fam.children, siblings: fam.siblings,
        };
      } else if (isEnriched) {
        probe = generateEnriched({
          count: 1, seed: seed ?? 7, constraints, includeProbabilityMetrics,
          includeOutcomes, biasLevel,
          narrativeTypes: narrativeTypes as any,
          includeAgentPersona, agentPersonaLanguage: personaLang as any,
        })[0];
      } else {
        probe = generate({ count: 1, seed: seed ?? 7, constraints, includeProbabilityMetrics })[0];
      }
      const unknownFields = findUnknownFields(probe, selectedFields);
      if (unknownFields.length > 0) {
        console.error(`${C.red}Error:${C.reset} --fields has unknown field(s): ${unknownFields.join(', ')}`);
        console.error(`Use -h for usage. Valid top-level fields look like: firstName, lastName, state, district, age, appearance.skinTone`);
        process.exit(1);
      }
    } catch (err: any) {
      console.error(`${C.red}Error:${C.reset} --fields check failed: ${err.message}`);
      process.exit(1);
    }
  }

  // ── Output stream setup ──────────────────────────────────────────
  let writeStream: NodeJS.WritableStream;
  if (outputPath) {
    const dir = path.dirname(outputPath);
    if (dir && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    writeStream = fs.createWriteStream(outputPath, { encoding: 'utf8' });
    writeStream.on('error', (err) => {
      console.error(`\n${C.red}[Error] Failed to write to file:${C.reset}`, err.message);
      process.exit(1);
    });
  } else {
    writeStream = process.stdout;
  }

  // ── Progress info ─────────────────────────────────────────────────
  if (outputPath) {
    process.stderr.write(`${C.cyan}[Info]${C.reset} Output: ${outputPath}\n`);
    process.stderr.write(`${C.cyan}[Info]${C.reset} Format: ${format}\n`);
    process.stderr.write(`${C.cyan}[Info]${C.reset} Count:  ${count}\n`);
    if (isEnriched) {
      process.stderr.write(`${C.magenta}[Enriched]${C.reset}  Enrichment: ${[
        includeOutcomes ? `outcomes(bias=${biasLevel})` : '',
        narrativeTypes.length ? `narrative(${narrativeTypes.join(',')})` : '',
        includeAgentPersona ? 'persona' : '',
      ].filter(Boolean).join(' + ')}\n`);
    }
    process.stderr.write(`${C.cyan}[Info]${C.reset} Generating...\n`);
  }

  const startTime = Date.now();
  const logInterval = Math.max(1, Math.min(10000, Math.floor(count / 10)));

  const baseOptions = {
    count,
    seed,
    constraints,
    includeProbabilityMetrics,
  };

  const enrichedOptions = {
    ...baseOptions,
    includeOutcomes,
    biasLevel,
    narrativeTypes: narrativeTypes as any,
    includeAgentPersona,
    agentPersonaLanguage: personaLang as any,
  };

  const stats = createStatsCounters();
  const shape = (record: any) =>
    selectedFields.length > 0 ? pickRecordFields(record, selectedFields) : record;
  // Strip identifiers for output only; stats always count the full record.
  // Also redacts generated text so narratives/personas do not leak IDs.
  const redactRecord = (value: any, profile: any): any => {
    if (typeof value === 'string') return redactPII(value, profile, { maskNames });
    if (Array.isArray(value)) return value.map(v => redactRecord(v, profile));
    if (value && typeof value === 'object') {
      const out: any = {};
      for (const [key, v] of Object.entries(value)) out[key] = redactRecord(v, profile);
      return out;
    }
    return value;
  };
  const sanitize = (record: any) => {
    if (!stripPIIFlag) return record;
    if (record && typeof record === 'object' && record.profile) {
      const profile = stripPII(record.profile, { maskNames });
      return redactRecord({ ...record, profile }, record.profile);
    }
    if (record && typeof record === 'object' && 'firstName' in record) {
      return redactRecord(stripPII(record, { maskNames }), record);
    }
    return record;
  };
  // Strict validation of the full record (pre-strip: stripped output
  // intentionally fails validation, so validate first).
  const checkValid = (record: any, label: string) => {
    if (!validateFlag) return;
    const base = record && typeof record === 'object' && record.profile
      ? record.profile
      : record;
    const { valid, errors } = validateProfile(base);
    if (!valid) {
      console.error(`${C.red}[Validation] Invalid ${label}:${C.reset}`);
      for (const e of errors) console.error(`  - ${e}`);
      process.exit(1);
    }
  };

  try {
    let i = 0;

    // ── Family mode (relational household from one seed) ─────────
    if (familyMode) {
      if (format === 'csv') {
        console.error(`${C.red}Error:${C.reset} --family only supports json/jsonl output.`);
        process.exit(1);
      }
      const family = generateFamily({
        seed,
        constraints,
        includeProbabilityMetrics
      });
      const members: any[] = [family.head];
      if (family.spouse) members.push(family.spouse);
      if (family.parents.father) members.push(family.parents.father);
      if (family.parents.mother) members.push(family.parents.mother);
      members.push(...family.children, ...family.siblings);
      if (validateFlag) members.forEach((m, idx) => checkValid(m, `family member #${idx + 1}`));
      const cleanMembers = stripPIIFlag
        ? members.map(m => stripPII(m, { maskNames }))
        : members;
      const byId = new Map(cleanMembers.map(m => [m.id, m]));      const output = {
        head: byId.get(family.head.id),
        spouse: family.spouse ? byId.get(family.spouse.id) : family.spouse,
        parents: {
          father: family.parents.father ? byId.get(family.parents.father.id) : undefined,
          mother: family.parents.mother ? byId.get(family.parents.mother.id) : undefined,
        },
        children: family.children.map((c: any) => byId.get(c.id)),
        siblings: family.siblings.map((s: any) => byId.get(s.id)),
      };
      if (showStats) for (const m of members) updateStatsCounters(stats, m);
      writeStream.write(format === 'json' ? JSON.stringify(shape(output), null, 2) : JSON.stringify(shape(output)) + '\n');
      if (showStats) {
        for (const line of formatStatsCounters(stats)) process.stderr.write(line + '\n');
      }
      if (outputPath) (writeStream as fs.WriteStream).end();
      process.stderr.write(`\n${C.green}[Done]${C.reset} Family of ${members.length} members (head: ${family.head.firstName} ${family.head.lastName}, ${family.head.state}).\n`);
      return;
    }

    // ── JSON array output ──────────────────────────────────────────
    if (format === 'json') {
      writeStream.write('[\n');
      let isFirst = true;

      const stream = isEnriched
        ? generateEnrichedStream(enrichedOptions)
        : (function* () { for (const p of generateStream(baseOptions)) yield p; })();

      for (const record of stream) {
        if (!isFirst) writeStream.write(',\n');
        updateStatsCounters(stats, record);
        checkValid(record, `profile #${i + 1}`);
        const out = shape(sanitize(record));
        writeStream.write(count <= 100 ? JSON.stringify(out, null, 2) : JSON.stringify(out));
        isFirst = false;
        i++;
        if (outputPath && i % logInterval === 0) {
          const rate = Math.round(i / ((Date.now() - startTime) / 1000));
          process.stderr.write(`\r${C.cyan}[Progress]${C.reset} ${i}/${count} (${rate}/sec)...`);
        }
      }
      writeStream.write('\n]\n');

      // ── JSONL output ───────────────────────────────────────────────
    } else if (format === 'jsonl') {
      const stream = isEnriched
        ? generateEnrichedStream(enrichedOptions)
        : (function* () { for (const p of generateStream(baseOptions)) yield p; })();

      for (const record of stream) {
        updateStatsCounters(stats, record);
        checkValid(record, `profile #${i + 1}`);
        writeStream.write(JSON.stringify(shape(sanitize(record))) + '\n');
        i++;
        if (outputPath && i % logInterval === 0) {
          const rate = Math.round(i / ((Date.now() - startTime) / 1000));
          process.stderr.write(`\r${C.cyan}[Progress]${C.reset} ${i}/${count} (${rate}/sec)...`);
        }
      }

      // ── CSV output ─────────────────────────────────────────────────
    } else if (format === 'csv') {
      let headers: string[] = [];
      let isFirst = true;

      const stream = isEnriched
        ? generateEnrichedStream(enrichedOptions)
        : (function* () { for (const p of generateStream(baseOptions)) yield p; })();

      for (const record of stream) {
        updateStatsCounters(stats, record);
        checkValid(record, `profile #${i + 1}`);
        const src = shape(sanitize(record));
        // Legacy enriched summaries only when output is untouched;
        // selected/stripped output flattens the raw record instead.
        const flat = (selectedFields.length > 0 || stripPIIFlag)
          ? flattenObject(src)
          : (isEnriched ? flattenEnriched(record) : flattenObject(record));
        if (isFirst) {
          headers = Object.keys(flat);
          writeStream.write(headers.map(escapeCSVValue).join(',') + '\n');
          isFirst = false;
        }
        writeStream.write(headers.map(h => escapeCSVValue(flat[h])).join(',') + '\n');
        i++;
        if (outputPath && i % logInterval === 0) {
          const rate = Math.round(i / ((Date.now() - startTime) / 1000));
          process.stderr.write(`\r${C.cyan}[Progress]${C.reset} ${i}/${count} (${rate}/sec)...`);
        }
      }
    }

    // ── Final summary ──────────────────────────────────────────────
    if (showStats) {
      for (const line of formatStatsCounters(stats)) process.stderr.write(line + '\n');
    }
    if (outputPath) {
      (writeStream as fs.WriteStream).end();
      const totalTime = (Date.now() - startTime) / 1000;
      const overallRate = Math.round(count / totalTime);
      process.stderr.write(`\n${C.green}[Done]${C.reset} ${count} profiles in ${totalTime.toFixed(2)}s (${overallRate} profiles/sec).\n`);
      if (isEnriched) {
        process.stderr.write(`${C.green}[Done]${C.reset} Output → ${outputPath}\n`);
      }
    }


  } catch (err: any) {
    console.error(`\n${C.red}[Error] Generation failed:${C.reset}`, err.message, err.stack ?? '');
    process.exit(1);
  }
}

main();
