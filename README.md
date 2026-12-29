# founden (TypeScript SDK)

Build and run autonomous software companies from TypeScript, Node.js, or your AI agent with one API key. [Founden](https://founden.ai?utm_source=npm&utm_medium=readme) builds and hosts the complete product in one codebase (marketing site, customer app with sign-in, PostgreSQL database, Stripe checkout, custom-domain email, and operator back office) and returns a live URL.

## Install

```bash
npm install founden
```

Want to try Founden right now with **zero API key**?

- **Prototype launch auditor & instant sketcher CLI (`npx founden`, zero API key):**
  ```bash
  npx founden check .
  npx founden "Online booking and Stripe deposit portal for my consulting practice"
  ```
- **Keyless TypeScript & CLI sketch (live `.com`/`.co`/`.ai`/`.app` registrar check):**
  ```ts
  import { sketchCompany } from "founden";

  const sketch = await sketchCompany({
    idea: "Online booking and Stripe deposit portal for my consulting practice",
    name: "Northstar Advisory",
    offer: "Client intake, calendar booking, and Stripe retainer checkout in one site.",
    audience: "Independent consultants and small advisory firms",
  });
  console.log("Available domains:", sketch.availableDomains);
  console.log("Launch in Founden:", sketch.openUrl);
  ```
  Or from your terminal:
  ```bash
  npx founden-sketch \
    --idea "Online booking and Stripe deposits for a local service business" \
    --name "ClearBook" \
    --offer "Self-serve booking page with intake questions and Stripe deposits." \
    --audience "Salons, clinics, and independent service businesses"
  ```
- **Keyless Remote MCP Server (Claude, Cursor, Windsurf, Codex):** `https://founden.ai/v1/founden/mcp` (docs: https://founden.ai/mcp)
- **Founden Desktop for Mac (Apple Silicon, runs Claude Code or Codex on your own AI plan):**
  ```bash
  brew tap founden-bot/tap && brew install --cask founden
  ```
- **Finish a Lovable, Bolt.new, Replit, v0, Rocket.new, or Anything Prototype:** https://founden.ai/finish-your-app
- **Zero-Login Tools:** [Blueprint & Cost Estimator](https://founden.ai/blueprint), [Export Inspector](https://founden.ai/export-check), [Client Booking Studio](https://founden.ai/client-booking), [Spreadsheet to App](https://founden.ai/spreadsheet-to-app)

## Usage (API builds)

```ts
import { Founden } from "founden";

const client = new Founden("omk_your_key_here");

// Start a build
const build = await client.build("Build a booking site for my dental clinic with online payments");
const id = build.data!.execution_id as string;

// Stream live progress (events: build_step, build_complete, build_done, orphaned_build, build_error)
for await (const ev of client.stream(id)) {
  console.log(ev.event, ev.data);
}

// Check status / preview URL
const status = await client.status(id);
console.log(status.data?.preview_url);

// Send a follow-up instruction
await client.message(id, "Add a contact form on the homepage");

// Stop a running build
await client.stop(id);
```

## Methods

| Method | Endpoint | Description |
|--------|----------|-------------|
| `sketchCompany(input)` | `POST /v1/founden/mcp` | Keyless company sketch with live `.com`/`.co`/`.ai`/`.app` availability and pre-filled launch link. |
| `build(prompt, opts?)` | `POST /v1/builds` | Start a build (`opts.company_id` to target an existing company). Metered: charged for the compute the build uses. |
| `status(executionId, opts?)` | `GET /v1/builds/{id}` | Status + live preview URL. |
| `message(executionId, prompt, opts?)` | `POST /v1/builds/{id}/message` | Follow-up instruction. Metered, like the build. |
| `stop(executionId, opts?)` | `POST /v1/builds/{id}/stop` | Stop a running build. |
| `stream(executionId)` | `GET /v1/builds/{id}/stream` | Async generator of SSE build events. |

Every API call returns a `FoundenResult` (`success`, `data`, `error`, `metadata`, `credits_used`). One `omk_` key works across O-mega products (Founden and Suprsonic). Get yours at https://founden.ai/app/build.

## Pricing

- **Free account & preview:** Create your account, preview your drafted homepage, and check live domain availability free (no card required to preview).
- **Pro:** **$9 first month** (1,000 cloud credits), then **$29/mo** (2,000 cloud / 20,000 desktop credits per month) or **$278/yr (Save 20%)**. Includes API builds, custom domains, model selection, and badge removal. Cancel anytime.
- **One-Time Pack:** **$19 once** for 1,000 cloud credits (valid for 12 months, no monthly subscription).
- **Max:** **$99/mo** ($950/yr, Save 20%): 8,000 cloud / 80,000 desktop credits per month.
- **Team:** **$249/mo** ($2,390/yr, Save 20%): 24,000 cloud / 240,000 desktop credits per month, up to 4 teammates, and pay by invoice.

Full live plan details: https://founden.ai/plans

## License

MIT
