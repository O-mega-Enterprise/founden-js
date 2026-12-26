import fs from "node:fs";
import path from "node:path";

const IGNORE_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  ".vercel",
  ".turbo",
  "coverage",
  "__pycache__",
  ".venv",
  "venv",
]);

export interface PrototypeAuditCheck {
  id: string;
  label: string;
  passed: boolean;
  evidence: string;
}

export interface PrototypeAuditResult {
  directory: string;
  projectName: string;
  hasPackageJson: boolean;
  score: number;
  total: number;
  checks: PrototypeAuditCheck[];
  missing: string[];
  finishUrl: string;
  exportCheckUrl: string;
  startUrl: string;
  plansUrl: string;
  macDmgUrl: string;
}

function walkRelativePaths(rootDir: string, maxDepth = 4, maxFiles = 1500): string[] {
  const found: string[] = [];
  function visit(currentDir: string, relPrefix: string, depth: number) {
    if (depth > maxDepth || found.length >= maxFiles) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (found.length >= maxFiles) break;
      if (entry.isDirectory()) {
        if (IGNORE_DIRS.has(entry.name)) continue;
        const nextRel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        found.push(`${nextRel}/`);
        visit(path.join(currentDir, entry.name), nextRel, depth + 1);
      } else {
        const nextRel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        found.push(nextRel);
      }
    }
  }
  visit(rootDir, "", 0);
  return found;
}

function readPackageDeps(rootDir: string): { hasPackageJson: boolean; name: string; deps: Set<string> } {
  const pkgPath = path.join(rootDir, "package.json");
  if (!fs.existsSync(pkgPath)) return { hasPackageJson: false, name: "", deps: new Set() };
  try {
    const raw = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
      name?: unknown;
      dependencies?: Record<string, unknown>;
      devDependencies?: Record<string, unknown>;
    };
    const deps = new Set<string>([
      ...Object.keys(raw.dependencies || {}),
      ...Object.keys(raw.devDependencies || {}),
    ]);
    return { hasPackageJson: true, name: typeof raw.name === "string" ? raw.name : "", deps };
  } catch {
    return { hasPackageJson: true, name: "", deps: new Set() };
  }
}

function readPythonDeps(rootDir: string): Set<string> {
  const deps = new Set<string>();
  for (const file of ["requirements.txt", "pyproject.toml"]) {
    const full = path.join(rootDir, file);
    if (!fs.existsSync(full)) continue;
    try {
      const text = fs.readFileSync(full, "utf8").toLowerCase();
      for (const token of ["stripe", "psycopg", "asyncpg", "sqlalchemy", "resend", "postmark", "sendgrid", "authlib", "fastapi", "django", "flask"]) {
        if (text.includes(token)) deps.add(token);
      }
    } catch {
      // ignore unreadable files
    }
  }
  return deps;
}

function hasAnyDep(deps: Set<string>, candidates: string[]): string | null {
  for (const dep of deps) {
    const lower = dep.toLowerCase();
    for (const candidate of candidates) {
      if (lower === candidate || lower.startsWith(`${candidate}/`) || lower.includes(candidate)) {
        return dep;
      }
    }
  }
  return null;
}

function hasAnyPath(paths: string[], regex: RegExp): string | null {
  return paths.find((p) => regex.test(p)) || null;
}

export function detectPrototypeDir(targetDir: string): boolean {
  const resolved = path.resolve(targetDir);
  return ["package.json", "pyproject.toml", "requirements.txt", "index.html", "vite.config.ts", "next.config.ts", "next.config.mjs", "next.config.js"].some(
    (f) => fs.existsSync(path.join(resolved, f)),
  );
}

/**
 * Run a 100% local, zero-upload 7-point production launch readiness audit on a prototype folder.
 * Reads only filenames and dependency names from package.json / pyproject.toml / requirements.txt.
 */
export function auditPrototype(targetDir = "."): PrototypeAuditResult {
  const resolved = path.resolve(targetDir);
  const { hasPackageJson, name, deps } = readPackageDeps(resolved);
  const pyDeps = readPythonDeps(resolved);
  const allDeps = new Set<string>([...deps, ...pyDeps]);
  const relPaths = walkRelativePaths(resolved);

  const authDep = hasAnyDep(allDeps, ["better-auth", "next-auth", "@auth/", "@clerk/", "@auth0/", "@supabase/ssr", "@supabase/auth", "lucia", "authlib"]);
  const authPath = hasAnyPath(relPaths, /(^|\/)(auth|login|signin|sign-in|signup|sign-up)(\/|\.)/i);

  const dbDep = hasAnyDep(allDeps, ["pg", "postgres", "@neondatabase/", "prisma", "@prisma/", "drizzle-orm", "@supabase/supabase-js", "mongoose", "mongodb", "psycopg", "asyncpg", "sqlalchemy"]);
  const dbPath = hasAnyPath(relPaths, /(^|\/)(migrations|prisma\/schema\.prisma|drizzle|schema\.sql)/i);

  const stripeDep = hasAnyDep(allDeps, ["stripe", "@stripe/"]);
  const webhookPath = hasAnyPath(relPaths, /webhook/i);

  const emailDep = hasAnyDep(allDeps, ["resend", "postmark", "@sendgrid/", "nodemailer", "@aws-sdk/client-ses"]);
  const legalPrivacy = hasAnyPath(relPaths, /(^|\/)privacy/i);
  const legalTerms = hasAnyPath(relPaths, /(^|\/)terms/i);
  const seoPath = hasAnyPath(relPaths, /(^|\/)(sitemap|robots|llms\.txt)/i);
  const adminPath = hasAnyPath(relPaths, /(^|\/)(admin|back-office|backoffice|dashboard|company-office|operator)(\/|\.)/i);

  const checks: PrototypeAuditCheck[] = [
    {
      id: "auth",
      label: "User sign-in & session auth",
      passed: Boolean(authDep || authPath),
      evidence: authDep ? `dependency: ${authDep}` : authPath ? `path: ${authPath}` : "No auth library or login route detected",
    },
    {
      id: "database",
      label: "Persistent database & schema",
      passed: Boolean(dbDep || dbPath),
      evidence: dbDep ? `dependency: ${dbDep}` : dbPath ? `path: ${dbPath}` : "No PostgreSQL/DB client or migrations detected",
    },
    {
      id: "payments",
      label: "Stripe checkout & verified webhook",
      passed: Boolean(stripeDep && webhookPath),
      evidence: stripeDep && webhookPath
        ? `${stripeDep} + ${webhookPath}`
        : stripeDep
          ? `${stripeDep} installed, but no webhook route found`
          : "No Stripe SDK or billing webhook detected",
    },
    {
      id: "email",
      label: "Custom-domain transactional email",
      passed: Boolean(emailDep),
      evidence: emailDep ? `dependency: ${emailDep}` : "No transactional email sender (Resend, Postmark, SES) detected",
    },
    {
      id: "legal",
      label: "Privacy policy & terms of service",
      passed: Boolean(legalPrivacy && legalTerms),
      evidence: legalPrivacy && legalTerms
        ? `${legalPrivacy}, ${legalTerms}`
        : legalPrivacy || legalTerms
          ? `Only ${legalPrivacy || legalTerms} found (need both privacy and terms)`
          : "No /privacy or /terms routes detected",
    },
    {
      id: "discovery",
      label: "Search & AI discovery (sitemap, robots, llms.txt)",
      passed: Boolean(seoPath),
      evidence: seoPath ? `path: ${seoPath}` : "No sitemap, robots.txt, or llms.txt detected",
    },
    {
      id: "back_office",
      label: "Operator back office & analytics",
      passed: Boolean(adminPath),
      evidence: adminPath ? `path: ${adminPath}` : "No admin or operator back-office route detected",
    },
  ];

  const passed = checks.filter((c) => c.passed).length;
  const missing = checks.filter((c) => !c.passed).map((c) => c.label);
  const projectLabel = name || path.basename(resolved);
  const utm = "utm_source=npm&utm_medium=cli&utm_campaign=founden-cli-jan2027";
  const launchIdea = missing.length > 0
    ? `Finish and launch ${projectLabel} as a production company on Founden with ${missing.slice(0, 4).join(", ")}.`
    : `Run and grow ${projectLabel} as an autonomous company on Founden with hosting, custom domain, and back office.`;

  return {
    directory: resolved,
    projectName: projectLabel,
    hasPackageJson,
    score: passed,
    total: checks.length,
    checks,
    missing,
    finishUrl: `https://founden.ai/finish-your-app?${utm}`,
    exportCheckUrl: `https://founden.ai/export-check?${utm}`,
    startUrl: `https://founden.ai/founden/start?vibe=${encodeURIComponent(launchIdea)}&${utm}`,
    plansUrl: `https://founden.ai/plans?${utm}`,
    macDmgUrl: `https://founden.ai/downloads/Founden.dmg?${utm}&placement=npm-cli`,
  };
}
