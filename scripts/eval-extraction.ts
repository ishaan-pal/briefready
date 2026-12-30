/**
 * Live evaluation: runs three requests through the real model (two Groq calls
 * each) and reports extraction gaps (stated items with no decision) and wrong
 * labels (timeline/budget/asset items mis-filed as deliverables or features).
 *
 * Requires GROQ_API_KEY in .env. Run: npx tsx scripts/eval-extraction.ts
 * Reports only — makes no assertions and adds no special cases.
 */
import "dotenv/config";
import { groqChat, buildUnderstandingMessages, buildComparisonMessages } from "../server/groq";
import { understandingJsonSchema, comparisonJsonSchema } from "../server/jsonSchemas";
import { understandingSchema, comparisonSchema, type Comparison } from "../src/shared/schemas";
import { processAnalysis } from "../src/shared/outputs";

interface Sample {
  name: string;
  text: string;
  /** Words a correct analysis must find (checked against label + quote). */
  expectedItems: string[];
  /** Items whose category must NOT be deliverable/feature (checked via label keywords). */
  notDeliverable: string[];
}

const SAMPLES: Sample[] = [
  {
    name: "Cafe website",
    text: `Need a website for my cafe asap. Something modern, like what those fancy places have. 5 pages maybe - home, menu, about, contact, gallery. We have a logo. Need it live within 2 weeks. Can you also set up the domain? Not sure how that works. We want it to look premium. Budget flexible if the work is good.`,
    expectedItems: ["home", "menu", "about", "contact", "gallery", "logo", "2 weeks", "domain", "budget", "asap", "premium"],
    notDeliverable: ["live within 2 weeks", "asap", "budget"],
  },
  {
    name: "Podcast launch",
    text: `We want to start a podcast for our bookshop. About 8 episodes to begin, each roughly 40 minutes. We'll record on our phones - you handle cutting out the pauses and adding our intro tune. Intro music already exists. Episodes go out on Thursday mornings, first one by March 3rd. Intro should feel warm, not corporate. Cover art needs designing. Money side not discussed yet.`,
    expectedItems: ["8 episodes", "40 minutes", "cutting out the pauses", "intro tune", "cover art", "March 3rd", "Thursday"],
    notDeliverable: ["March 3rd", "Thursday mornings"],
  },
  {
    name: "Bakery menu translation",
    text: `Hi! We're a bakery with a menu in English that our French clients struggle with. Could you translate our summer menu - about 30 items, plus a short intro paragraph - into French? We'd send the menu as a PDF by Friday. Please keep the item names in English but translate the descriptions. Our cousin studied French and can look over the draft before it's final. Aimed at tourists.`,
    expectedItems: ["30 items", "intro paragraph", "French", "PDF", "Friday", "item names in English", "cousin"],
    notDeliverable: ["Friday"],
  },
];

function normalise(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

interface Finding {
  sample: string;
  kind: "missed-item" | "wrong-label" | "unverified-quote";
  detail: string;
}

function evaluate(sample: Sample, comparison: Comparison): Finding[] {
  const processed = processAnalysis(sample.text, comparison);
  const findings: Finding[] = [];

  const haystack = processed.items
    .map((i) => `${i.label} ${i.quote ?? ""} ${i.suggestedDefault ?? ""}`)
    .map(normalise)
    .join(" | ");

  for (const expected of sample.expectedItems) {
    if (!haystack.includes(normalise(expected))) {
      findings.push({ sample: sample.name, kind: "missed-item", detail: `No decision covers "${expected}"` });
    }
  }

  for (const item of processed.items) {
    const searchable = normalise(`${item.label} ${item.quote ?? ""}`);
    for (const nd of sample.notDeliverable) {
      if (searchable.includes(normalise(nd))) {
        if (item.category === "deliverable" || item.category === "feature") {
          findings.push({
            sample: sample.name,
            kind: "wrong-label",
            detail: `"${nd}" landed in category "${item.category}" (${item.label})`,
          });
        }
      }
    }
    if (item.status === "unverified") {
      findings.push({ sample: sample.name, kind: "unverified-quote", detail: `${item.label}: quote failed verification` });
    }
  }
  return findings;
}

async function main(): Promise<void> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    console.error("GROQ_API_KEY is not set. Copy .env.example to .env and add a real key.");
    process.exit(1);
  }
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

  const allFindings: Finding[] = [];
  for (const sample of SAMPLES) {
    process.stdout.write(`\n=== ${sample.name} ===\n`);
    try {
      const understanding = await call(apiKey, model, buildUnderstandingMessages(sample.text), understandingSchema, understandingJsonSchema, "understand");
      const comparison = await call(apiKey, model, buildComparisonMessages(sample.text, understanding), comparisonSchema, comparisonJsonSchema, "compare");

      for (const item of comparison.items) {
        console.log(`  [${item.category}] ${item.label} (${item.status}) — "${item.quote ?? "-"}"`);
      }
      const findings = evaluate(sample, comparison);
      findings.forEach((f) => console.log(`  !! ${f.kind}: ${f.detail}`));
      if (findings.length === 0) console.log("  no gaps found");
      allFindings.push(...findings);
    } catch (err) {
      console.error(`  FAILED: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
    }
  }

  console.log(`\n=== SUMMARY ===`);
  const missed = allFindings.filter((f) => f.kind === "missed-item").length;
  const wrong = allFindings.filter((f) => f.kind === "wrong-label").length;
  const unverified = allFindings.filter((f) => f.kind === "unverified-quote").length;
  console.log(`Samples run: ${SAMPLES.length}`);
  console.log(`Missed items: ${missed}`);
  console.log(`Wrong labels: ${wrong}`);
  console.log(`Unverified quotes: ${unverified}`);
}

async function call<T>(
  apiKey: string,
  model: string,
  messages: { role: string; content: string }[],
  schema: { safeParse: (d: unknown) => { success: boolean; data?: T; error?: unknown } },
  jsonSchema: unknown,
  label: string
): Promise<T> {
  const raw = await groqChat(apiKey, model, messages, jsonSchema);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new Error(`${label}: model output failed validation`);
  return parsed.data as T;
}

void main();
