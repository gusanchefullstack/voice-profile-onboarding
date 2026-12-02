# Voice profile onboarding

An experiment in **voice-first onboarding**. A new user signs up, types a few details, then *talks* for about two minutes. The app builds a structured profile from the conversation and suggests up to **25 providers** that fit their life and location: landlord, utilities, health coverage, supermarkets, restaurants and entertainment.

**Type of app:** an AI-powered app with one agentic component. The voice conversation is an agent (ElevenLabs Conversational AI). Profile extraction and provider suggestions are plain Claude calls in a fixed workflow, which keeps cost and latency predictable.

**Results so far:**
- Voice cost per user went from **$0.53 to $0.16** (−70%).
- Call length went from **5.5 to 2.0 minutes**, with no topics missing from the profile.

**More documentation:**
- [Tutorial on DEV](https://dev.to/gusanchedev/voice-profile-onboarding-replace-a-signup-form-with-a-two-minute-voice-chat-and-cut-its-cost-by-30h1): how it was built, step by step, with code and the cost findings
- [docs/EXPERIMENT.md](docs/EXPERIMENT.md): purpose, findings, decisions, tradeoffs, learnings and metrics
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): diagrams of the system, user flow, AI workflow and data model

## Screenshots

| Voice guide speaking | Suggested providers |
|---|---|
| ![The voice guide speaking: a violet audio sphere and the guide's first question](docs/screenshots/voice-speaking-16x10.png) | ![Suggested providers grouped by priority, with logos and reasons](docs/screenshots/suggestions.png) |
| **Details typed, with maps** | **Healthcare and nearby places** |
| ![Typed details with the home and work addresses pinned on Google Maps](docs/screenshots/voice-details.png) | ![Health options and nearby clinics with distances](docs/screenshots/suggestions-healthcare.png) |

## How it works

```mermaid
flowchart LR
  A["Sign up<br/>+ verify email"] --> B["Type details<br/>+ map"]
  B --> C{"A/B variant"}
  C -->|form| D["One voice recording<br/>(ElevenLabs Scribe)"]
  C -->|voice| E["2-min chat with a<br/>voice agent (ElevenLabs)"]
  D --> F["Claude: structured profile"]
  E --> F
  F --> G["Claude + Google Places:<br/>up to 25 suggestions within 5 mi"]
  G --> H["User confirms →<br/>saved in Postgres"]
```

## Features

- **Sign up and sign in:** email and password with a username, and required email verification (Better Auth + Resend).
- **Addresses:** typed (and looked up on Google Maps), from current location, or picked on a map.
- **"Tell me about you":** a voice recording (`form` variant) or a guided conversation (`voice` variant). Topics are household, own or rent (and landlord), transport, routines and hobbies, and subscriptions.
- **Voice sphere:** an animated sphere that ripples with whoever is talking (violet for the guide, green for the user).
- **Structured profile:** extracted by Claude (`claude-opus-5-5`, structured outputs) and stored as JSON.
- **Provider suggestions**, grouped in priority order, each with its logo and a one-line reason:
  1. Landlord (if named)
  2. Utilities: water, energy, natural gas, internet, mobile
  3. Healthcare: care network, insurer, public program, public health, nearby clinics
  4. Supermarkets and groceries
  5. Restaurants
  6. Entertainment
  7. Everything else
- **Experiment metrics:** events, timings, completeness, suggestion acceptance, and voice cost per profile.

## Tech stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, Cache Components), React 19, Tailwind CSS 4, TypeScript |
| Auth | Better Auth (email/password, username plugin, email verification), Resend for email |
| Database | Neon Postgres + Drizzle ORM |
| LLM | Claude API (`@anthropic-ai/sdk`): structured outputs, refusal fallbacks |
| Voice | ElevenLabs Agents (`@elevenlabs/react`), Scribe speech-to-text |
| Maps and places | Google Maps Platform: Places API (New), Geocoding API, Maps JavaScript API |

---

## Installation (step by step)

### 1. Prerequisites

- **Node.js 22.18 or newer.** The setup scripts are TypeScript files that Node runs directly.
- **pnpm 10.** Enable it with `corepack enable`.
- Accounts for: **Neon**, **Anthropic**, **ElevenLabs**, **Google Cloud**, and optionally **Resend**.

### 2. Get the keys

| Service | What to create | Notes |
|---|---|---|
| **Neon** | A project, then copy its connection string | Free tier is enough. |
| **Anthropic** | An API key | Used for profile extraction and suggestions. |
| **ElevenLabs** | An API key with **ElevenLabs Agents → Write** and **Speech to Text → Access** | Set a **credit limit per credit refresh period** (e.g. 5,000). A limit of 0 or 1 blocks transcription. |
| **Google Cloud** | An API key with **Places API (New)**, **Geocoding API** and **Maps JavaScript API** enabled | Billing must be on; the free monthly credit covers testing. |
| **Resend** (optional) | An API key | With the default `onboarding@resend.dev` sender, emails reach only your own Resend account's address. Without a key, verification links are printed in the terminal. |

### 3. Clone and install

```bash
git clone https://github.com/gusanchefullstack/voice-profile-onboarding.git
```

```bash
cd voice-profile-onboarding && pnpm install
```

### 4. Configure

```bash
cp .env.example .env.local
```

Fill in `.env.local`. To generate `BETTER_AUTH_SECRET`:

```bash
openssl rand -base64 32
```

> Variables exported in your shell win over `.env.local`. If your shell profile exports an old `ANTHROPIC_API_KEY`, remove it there or run `unset ANTHROPIC_API_KEY` first.

### 5. Create the database tables

```bash
pnpm db:push
```

### 6. Create the voice agent

```bash
pnpm setup:agent
```

Copy the printed `ELEVENLABS_AGENT_ID=...` line into `.env.local`. This creates the agent in your ElevenLabs account with:
- `claude-haiku-5-5` as its LLM
- a 6-minute cap, and hang-up after 25 s of silence
- a keyword list for speech recognition
- authentication required, so only signed URLs from your server can start calls

### 7. Check the setup

```bash
pnpm check:elevenlabs
```

All three lines should say `OK`: the agent exists, a signed URL is issued, and speech-to-text works.

```bash
pnpm smoke:claude
```

This runs profile extraction and provider suggestions on a sample Chicago family, without the browser or database. Add `-- --sf` for a San Francisco version.

### 8. Run

```bash
pnpm dev
```

Open http://localhost:3000.

---

## Testing guide

### Voice variant

1. Open http://localhost:3000 → **Create account** (username, email, password).
2. Open the verification link in your email (or in the terminal running `pnpm dev`).
3. Go to http://localhost:3000/onboarding?variant=voice.
4. Fill in your name, phone, birthday and home address. Try **📍 Here** or clicking the map, and optionally a work address.
5. Press **🎙 Start** and answer the guide's 5 questions. The sphere turns violet when the guide speaks and green when you do.
6. The call ends by itself after the goodbye. Press **Save and continue**.
7. Review the suggestions: check the groups (Your home → Utilities → Healthcare → …), logos and distances. Tick some and confirm.
8. The last page shows your saved providers and the profile Claude extracted.

### Form variant

Same steps, but open `/onboarding?variant=form`. Press **🎙 Record**, talk through the topics listed, stop, edit the transcript if needed, and save.

### Things worth trying

- **Landlord names:** say a short one like "UDR". The guide should ask you to spell it if it's unclear.
- **Typing during the call:** change a field while talking. The guide is told about it and won't ask for it.
- **Address race:** press **📍 Here**, then type an address before the location arrives. Your typed address should stay.
- **Other cities:** use a home address in another state. Utilities and health programs should use local names (e.g. Medi-Cal in California).

### Inspect results

```bash
pnpm agent:usage --sync
```

Shows each voice call's length, credits and dollar cost, and copies them onto the matching profile.

```bash
pnpm db:studio
```

Opens Drizzle Studio to browse the tables. The experiment SQL queries are below.

### Reset between runs

```bash
pnpm reset:data --yes
```

Deletes all users, profiles, providers, suggestion runs and events. Past ElevenLabs calls stay in your ElevenLabs account.

---

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` / `build` / `start` | Next.js dev server, production build, production server |
| `pnpm lint` / `typecheck` | ESLint, TypeScript |
| `pnpm db:push` / `db:studio` | Create or update tables; browse data |
| `pnpm setup:agent` | Create the ElevenLabs voice agent (once) |
| `pnpm update:agent` | Apply prompt and config changes to the existing agent (same id) |
| `pnpm check:elevenlabs` | Health check: agent, signed URL, speech-to-text |
| `pnpm agent:usage [--sync] [--raw]` | Voice call usage and cost; `--sync` writes them onto profiles |
| `pnpm smoke:claude [-- --sf]` | Run the Claude extraction and suggestion pipeline on a sample profile |
| `pnpm reset:data --yes` | Delete all test data |

## Experiment queries

```sql
-- Completion time, completeness and voice cost by variant
select variant, count(*) as users,
       percentile_cont(0.5) within group (order by extract(epoch from onboarding_completed_at - onboarding_started_at)) as median_seconds,
       avg(jsonb_array_length(extracted->'missingTopics')) as avg_missing_topics,
       avg(voice_cost_usd) as avg_voice_cost_usd
from profile group by variant;

-- Started vs completed (drop-off)
select e.variant, count(distinct e.user_id) as started, count(distinct p.user_id) as completed
from onboarding_event e left join profile p on p.user_id = e.user_id
where e.type = 'onboarding_started' group by e.variant;

-- Suggestion acceptance and latency
select avg(accepted_count::float / nullif(jsonb_array_length(suggestions), 0)) as acceptance_rate,
       percentile_cont(0.5) within group (order by latency_ms) as median_latency_ms
from suggestion_run where accepted_count is not null;
```

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `invalid x-api-key` from Claude | An old `ANTHROPIC_API_KEY` in your shell overrides `.env.local`. Run `unset ANTHROPIC_API_KEY`, or remove it from `~/.zshrc`. |
| "Transcription isn't available… lacks Speech to Text access" | Give the ElevenLabs key **Speech to Text → Access**. |
| "…has used up its credit limit" | Raise the key's credit limit (per credit refresh period). |
| `Only users from the enterprise or trial tier can use ZRM mode` | Zero-retention mode needs ElevenLabs Enterprise. The app doesn't request it. |
| No voice guide on `/onboarding` | Your account got the `form` variant. Add `?variant=voice`. |
| Suggestions for the wrong city | Check the home address on the form, and that the map pin is where you expect. |
| No verification email | Without Resend, the link is printed in the `pnpm dev` terminal. With the default sender, it only reaches your Resend account's email. |

## Project map

```
src/
  app/
    page.tsx                  sign in / create account
    check-email/              "verify your email"
    onboarding/               variant switch (form | voice)
    providers/                suggestions, grouped with logos
    done/                     saved providers + stored profile
    api/
      auth/[...all]           Better Auth
      geocode/                address <-> coordinates (Google)
      transcribe/             speech-to-text (ElevenLabs Scribe)
      elevenlabs/signed-url/  start a voice call
      profile/                save + Claude extraction
      providers/suggest/      suggestion workflow
      providers/confirm/      save chosen providers
      logo/                   provider logos (site icons)
      events/                 experiment events
  components/                 forms, map, voice session, voice sphere, picker, logos
  lib/                        Claude, Google, provider workflow, schemas, auth
  db/schema.ts                Drizzle schema
scripts/                      agent setup/update, usage report, health check, smoke test, reset
docs/                         experiment report + architecture diagrams
```

## Privacy

Voice calls and recordings are processed by ElevenLabs and kept under your ElevenLabs account's data retention settings. Set the shortest period your plan allows. Passwords and emails are never collected by voice, and API keys never reach the browser.
