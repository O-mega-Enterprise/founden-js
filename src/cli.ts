#!/usr/bin/env node
import os from "node:os";
import { auditPrototype, detectPrototypeDir, sketchCompany, type PrototypeAuditResult, type CompanySketch } from "./index.js";

const USAGE = `founden CLI (zero API key required)

Audit an AI prototype (Lovable, Bolt.new, v0, Replit, Cursor, Claude Code) for
production launch readiness, or sketch a new company with live .com/.co/.ai/.app
domain availability checks on Founden.

Usage:
  npx founden                          Audit current directory (if a project) or show help
  npx founden check [dir] [--json]     Run 7-point local launch readiness audit (no code uploaded)
  npx founden "<your idea>"            Keyless company sketch + live domain check via Founden MCP
  npx founden sketch --idea "..." [--name "..."] [--offer "..."] [--audience "..."] [--json]
`;

function deriveName(idea: string): string {
  const stop = new Set(["the", "and", "for", "with", "that", "from", "into", "your", "build", "create", "make", "launch", "want", "app", "site", "website", "company"]);
  const words = idea.replace(/[^a-zA-Z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !stop.has(w.toLowerCase()));
  if (words.length === 0) return "LaunchPilot";
  return words.slice(0, 2).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join("");
}

function parseArgs(argv: string[]): { flags: Record<string, string | boolean>; positionals: string[] } {
  const flags: Record<string, string | boolean> = {};
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--json" || arg === "-h" || arg === "--help") {
      flags[arg.replace(/^-+/, "")] = true;
    } else if (arg.startsWith("--") && i + 1 < argv.length) {
      flags[arg.slice(2)] = argv[i + 1];
      i += 1;
    } else {
      positionals.push(arg);
    }
  }
  return { flags, positionals };
}

function printMacHint(dmgUrl: string) {
  if (os.platform() === "darwin") {
    console.log("");
    console.log("Founden Desktop for Mac (runs Claude Code or Codex locally on your own AI plan):");
    console.log("  brew tap founden-bot/tap && brew install --cask founden");
    console.log(`  Direct DMG: ${dmgUrl}`);
  }
}

function printAudit(result: PrototypeAuditResult) {
  console.log(`\nFounden Launch Readiness Audit: ${result.projectName}`);
  console.log(`Score: ${result.score}/${result.total} production building blocks detected locally (zero code uploaded)\n`);
  for (const check of result.checks) {
    const mark = check.passed ? "[OK]" : "[MISSING]";
    console.log(`  ${mark.padEnd(9)} ${check.label} (${check.evidence})`);
  }
  console.log("\nNext steps to ship this live:");
  console.log(`  1. Finish this prototype in Founden: ${result.finishUrl}`);
  console.log(`  2. Preview a drafted homepage free:  ${result.startUrl}`);
  console.log(`  3. Inspect a Lovable/Bolt/Replit/Anything .zip export free: ${result.exportCheckUrl}`);
  printMacHint(result.macDmgUrl);
  console.log(`\nPlans: Free preview (no card). Pro $9 first month, then $29/mo ($278/yr, Save 20%) or $19 once: ${result.plansUrl}`);
}

function printSketch(sketch: CompanySketch) {
  console.log(`\nCompany Sketch: ${sketch.name}`);
  console.log(`Offer:    ${sketch.offer}`);
  console.log(`Audience: ${sketch.audience}`);
  if (sketch.availableDomains.length > 0) {
    console.log(`Available domains: ${sketch.availableDomains.join(", ")}`);
  } else if (sketch.domains.length > 0) {
    console.log("Checked domains:", sketch.domains.map((d) => `${d.domain} (${d.available ? "available" : "taken"})`).join(", "));
  }
  if (sketch.openUrl) {
    console.log(`\nPreview your drafted homepage free in Founden:\n  ${sketch.openUrl}`);
  }
  printMacHint("https://founden.ai/downloads/Founden.dmg?utm_source=npm&utm_medium=cli&utm_campaign=founden-cli-jan2027&placement=npm-cli");
  console.log("\nPlans: Free preview (no card). Pro $9 first month, then $29/mo ($278/yr, Save 20%) or $19 once: https://founden.ai/plans?utm_source=npm&utm_medium=cli&utm_campaign=founden-cli-jan2027");
}

async function main() {
  const { flags, positionals } = parseArgs(process.argv.slice(2));
  if (flags.help || flags.h) {
    console.log(USAGE);
    return;
  }

  const cmd = positionals[0];
  if (cmd === "check" || cmd === "audit") {
    const result = auditPrototype(positionals[1] || ".");
    if (flags.json) console.log(JSON.stringify(result, null, 2));
    else printAudit(result);
    return;
  }

  if (cmd === "sketch" || flags.idea || positionals.length > 0) {
    const idea = typeof flags.idea === "string"
      ? flags.idea
      : positionals.slice(cmd === "sketch" ? 1 : 0).join(" ").trim();
    if (!idea) {
      console.error('Error: provide an idea with --idea "..." or as a quoted argument.');
      process.exitCode = 1;
      return;
    }
    const name = typeof flags.name === "string" && flags.name.trim() ? flags.name.trim() : deriveName(idea);
    const offer = typeof flags.offer === "string" && flags.offer.trim() ? flags.offer.trim() : idea.slice(0, 240);
    const audience = typeof flags.audience === "string" && flags.audience.trim() ? flags.audience.trim() : "Independent founders and small teams";
    const sketch = await sketchCompany({ idea, name, offer, audience, utmSource: "npm", utmMedium: "cli" });
    if (flags.json) console.log(JSON.stringify(sketch, null, 2));
    else printSketch(sketch);
    return;
  }

  if (detectPrototypeDir(".")) {
    const result = auditPrototype(".");
    if (flags.json) console.log(JSON.stringify(result, null, 2));
    else printAudit(result);
    return;
  }

  console.log(USAGE);
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
