/**
 * Founden TypeScript SDK.
 *
 * Usage:
 *   import { Founden } from "founden";
 *
 *   const client = new Founden("omk_your_key_here");
 *
 *   const build = await client.build("Build a booking site for my dental clinic");
 *   const id = build.data!.execution_id as string;
 *   for await (const ev of client.stream(id)) console.log(ev.data);
 *   const status = await client.status(id);
 *   await client.message(id, "Add a contact form on the homepage");
 *
 * All convenience methods (build, status, message, stop) are auto-generated from
 * founden-capabilities.json.
 */

import { bindGeneratedMethods, type GeneratedMethods } from "./generated.js";
export { auditPrototype, detectPrototypeDir, type PrototypeAuditCheck, type PrototypeAuditResult } from "./audit.js";

export interface FoundenResult {
  success: boolean;
  data: Record<string, unknown> | null;
  error: { type?: string; title?: string; detail?: string; is_retriable?: boolean } | null;
  metadata: { request_id?: string } | null;
  credits_used: number;
}

export interface CompanySketchDomain {
  domain: string;
  available: boolean;
  [key: string]: unknown;
}

export interface CompanySketch {
  name: string;
  offer: string;
  audience: string;
  pages: Array<{ title: string; purpose: string }>;
  domains: CompanySketchDomain[];
  availableDomains: string[];
  openUrl: string;
  summaryText: string;
}

export interface SketchCompanyInput {
  idea: string;
  name: string;
  offer: string;
  audience: string;
  pages?: Array<{ title: string; purpose: string }>;
  baseUrl?: string;
  utmSource?: string;
  utmMedium?: string;
}

function tagOpenUrl(rawUrl: string, utmSource: string, utmMedium: string): string {
  if (!rawUrl) return "";
  try {
    const parsed = new URL(rawUrl);
    if (utmSource) parsed.searchParams.set("utm_source", utmSource);
    if (utmMedium) parsed.searchParams.set("utm_medium", utmMedium);
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/**
 * Sketch a company and check live .com/.co/.ai/.app domain availability with zero API key.
 * Calls Founden's public keyless Streamable HTTP MCP server (https://founden.ai/v1/founden/mcp).
 * Creates no account and stores nothing.
 */
export async function sketchCompany(input: SketchCompanyInput): Promise<CompanySketch> {
  const baseUrl = (input.baseUrl || "https://founden.ai").replace(/\/$/, "");
  const utmSource = input.utmSource ?? "npm";
  const utmMedium = input.utmMedium ?? "sdk";
  const resolvedPages = input.pages && input.pages.length > 0
    ? input.pages
    : [
        { title: "Home", purpose: `Present ${input.name}: ${input.offer}` },
        { title: "Pricing", purpose: "Show transparent pricing and self-serve signup or Stripe checkout." },
      ];

  const resp = await fetch(`${baseUrl}/v1/founden/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "sketch_company",
        arguments: {
          idea: input.idea,
          name: input.name,
          offer: input.offer,
          audience: input.audience,
          pages: resolvedPages,
        },
      },
    }),
  });

  if (!resp.ok) {
    throw new Error(`Founden MCP sketch_company failed: HTTP ${resp.status}`);
  }
  const payload = await resp.json() as any;
  if (payload.error) {
    const msg = typeof payload.error === "object" ? (payload.error.message || JSON.stringify(payload.error)) : String(payload.error);
    throw new Error(`Founden MCP sketch_company error: ${msg}`);
  }
  const result = payload.result || {};
  const structured = result.structuredContent || {};
  const content = Array.isArray(result.content) ? result.content : [];
  const summaryText = content[0] && typeof content[0].text === "string" ? content[0].text : "";
  const domains: CompanySketchDomain[] = Array.isArray(structured.domains) ? structured.domains : [];
  const availableDomains = domains.filter((d) => d && d.available && d.domain).map((d) => String(d.domain));

  return {
    name: String(structured.name || input.name),
    offer: String(structured.offer || input.offer),
    audience: String(structured.audience || input.audience),
    pages: Array.isArray(structured.pages) ? structured.pages : resolvedPages,
    domains,
    availableDomains,
    openUrl: tagOpenUrl(String(structured.open_url || ""), utmSource, utmMedium),
    summaryText,
  };
}

export class Founden {
  private apiKey: string;
  private baseUrl: string;

  // Generated convenience methods are bound in the constructor
  [key: string]: any;

  constructor(apiKey: string, baseUrl = "https://founden.ai") {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, "");

    // Bind all auto-generated convenience methods
    const generated = bindGeneratedMethods(this);
    for (const [name, fn] of Object.entries(generated)) {
      if (!(name in this)) {
        (this as any)[name] = fn;
      }
    }
  }

  /**
   * Stream real-time build events via SSE.
   * Yields objects like: { event: "build_step", data: { type: "build_step", ... } }.
   * The cloud build sends data-only SSE frames; the event name is also on data.type.
   * Event types: build_step, build_complete, build_done, orphaned_build, build_error.
   */
  async *stream(executionId: string): AsyncGenerator<{ event: string; data: unknown }> {
    const url = `${this.baseUrl}/v1/builds/${executionId}/stream`;
    const resp = await fetch(url, {
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: "text/event-stream",
      },
    });

    if (!resp.ok || !resp.body) {
      throw new Error(`Stream failed: HTTP ${resp.status}`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let currentEvent = "";
    let currentData = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("event: ")) {
          currentEvent = line.slice(7);
        } else if (line.startsWith("data: ")) {
          currentData = line.slice(6);
        } else if (line === "" && currentData) {
          try {
            const parsed = JSON.parse(currentData) as Record<string, unknown>;
            const evName = currentEvent || (typeof parsed.type === "string" ? parsed.type : "message");
            yield { event: evName, data: parsed };
          } catch {
            yield { event: currentEvent || "message", data: currentData };
          }
          currentEvent = "";
          currentData = "";
        }
      }
    }
  }

  /** Make an HTTP request to the Founden API. */
  async request(
    method: string,
    path: string,
    params: Record<string, unknown> = {},
  ): Promise<FoundenResult> {
    // Substitute path parameters (e.g. /v1/builds/{execution_id})
    let resolvedPath = path;
    const remainingParams = { ...params };
    const pathParams = path.match(/\{(\w+)\}/g) || [];
    for (const pp of pathParams) {
      const paramName = pp.slice(1, -1);
      resolvedPath = resolvedPath.replace(pp, String(remainingParams[paramName] || ""));
      delete remainingParams[paramName];
    }

    let url = `${this.baseUrl}${resolvedPath}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };

    const fetchOpts: RequestInit = { method: method.toUpperCase(), headers };

    if (method === "GET" || method === "DELETE") {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(remainingParams)) {
        if (v !== undefined && v !== null) qs.set(k, String(v));
      }
      const qsStr = qs.toString();
      if (qsStr) url += `?${qsStr}`;
    } else {
      fetchOpts.body = JSON.stringify(remainingParams);
    }

    const resp = await fetch(url, fetchOpts);
    const body = await resp.json() as any;

    // Handle non-envelope responses (401, 429, etc.)
    if (body.detail && body.success === undefined) {
      const detail = typeof body.detail === "object"
        ? body.detail
        : { title: String(body.detail), status: resp.status };
      return { success: false, data: null, error: detail, metadata: null, credits_used: 0 };
    }

    return {
      success: body.success ?? true,
      data: body.data ?? null,
      error: body.error ?? null,
      metadata: body.metadata ?? null,
      credits_used: body.credits_used ?? 0,
    };
  }
}
