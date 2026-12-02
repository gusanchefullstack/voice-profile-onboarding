# Experiment report: voice-first profile onboarding

## Purpose

New users of household or finance apps rarely fill in long profile forms, and the providers that matter to them (landlord, utilities, health coverage, nearby shops) usually have to be added by hand. This experiment tests whether a **short spoken conversation** right after signup can:

1. Build a richer user profile than a form: household, housing, transport, routines, subscriptions.
2. Turn that profile into **useful, location-aware provider suggestions** the user only has to confirm.
3. Do it at a **cost per user** that would make sense in production.

## What kind of app is this?

An **AI-powered app with one agentic component**, not an agentic app overall.

| Part | Type | Why |
|---|---|---|
| Voice "Tell me about you" | **Agent** (ElevenLabs Conversational AI) | Turn-taking, follow-ups and deciding when to finish are genuinely open-ended. |
| Profile extraction | **Single LLM call** with structured output | Nothing to look up. One call is cheaper, faster, testable and predictable. |
| Provider suggestions | **Fixed workflow** (LLM → code → LLM) | The steps are known in advance. Our code controls the order, so cost and latency are capped, and every run is logged. |

## Experiment design

- **A/B test after email verification.** Users are split 50/50 by user id (`?variant=` forces one).
  - `form`: typed details, plus **one voice recording** for "Tell me about you", transcribed by ElevenLabs Scribe and editable.
  - `voice`: typed details, plus a **guided conversation** with a voice agent.
- **Metrics captured** (in `onboarding_event`, `profile` and `suggestion_run`):
  - time to complete and drop-off
  - profile completeness (`missingTopics`)
  - transcript length
  - voice call length and cost per profile
  - suggestion latency and acceptance rate

## Findings

1. **Per-minute pricing dominates voice cost.** About 84% of each ElevenLabs call was the flat charge of about 219 credits per connected minute. The LLM was 16% at first, and about 1% after the changes. Every saving that mattered came from **shorter calls**, not fewer tokens.
2. **Collecting form fields by voice is slow and error-prone.** Names, phone numbers, birthdays and addresses needed read-backs and corrections, and drove calls to 5–8 minutes. Typing them and keeping voice only for open-ended "about you" questions halved the call time with no loss of profile completeness.
3. **A smaller model is enough for the voice guide.** Switching the agent's LLM from `claude-sonnet-5-5` to `claude-haiku-5-5` cut the LLM charge by about 96–98% per call (146–294 credits down to 6). The conversation stayed on topic and still called its finish tool.
4. **Short brand names break speech recognition.** "UDR" (a landlord) was heard as "You do you are". The fix: a keyword list for the recognizer, plus a rule to ask once for spelling, then move on.
5. **Browser geolocation can race the user.** A late GPS result overwrote an address the user had typed (Florida instead of San Francisco), so the suggestions were for the wrong city. The fix: whatever the user did last wins.
6. **An agent needs to know what's already on screen.** Without it, the guide re-asked for details the user had typed. The fix: a contextual update when the call starts, and on every edit during the call.
7. **Places search needs a business filter.** Parks and neighborhoods came back as "merchants" and are now filtered out by place type.
8. **LLM-inferred providers are useful but unverifiable.** Utilities, telecom, and health plans/programs can't come from a radius search. Claude names them correctly for the city (SFPUC, PG&E and Medi-Cal for San Francisco; ComEd, Peoples Gas and Cook County Health for Chicago), and they're stored as `unverified`.

## Metrics improved

### Voice call (ElevenLabs), measured with `pnpm agent:usage`

| Metric | Baseline (voice-filled form, Sonnet) | After changes | Change |
|---|---|---|---|
| Call length | 5.5 min avg (4 calls) | **2.0 min** | **−64%** |
| Credits per call | 1,452 avg | **438** | **−70%** |
| Cost per call | $0.53 avg | **$0.16** | **−70%** |
| LLM charge per call | 146–294 credits | **6 credits** | **−96 to −98%** |
| LLM share of cost | ~16% | ~1.4% | |
| User turns | 10–33 | **8** | |
| Agent system prompt | 631 tokens | 439 tokens* | −30% |
| Tools sent to the LLM every turn | 4 | **1** | −75% |
| Topics missing from profile | – | **0** | completeness kept |

\* 523 tokens after the spelling rule was added later.

### Provider suggestions

| Metric | First version | Final |
|---|---|---|
| Max suggestions | 15 | **25** |
| Search radius | 2 miles | **5 miles** |
| Always-included groups | none | **landlord, 5 utilities, 2–4 health options** |
| End-to-end latency (plan + search + rank) | 25.6 s | 18–28 s (more categories, same range) |
| Profile extraction latency | – | ~9 s |
| Acceptance in user tests | – | 10/24 (42%), 15/25 (60%) |

These numbers come from a handful of internal test runs, not a statistically significant study. Treat them as a direction, not a result.

## Decisions and tradeoffs

| Decision | Chosen | Alternative | Tradeoff |
|---|---|---|---|
| Where the agent runs | ElevenLabs Agents (hosted voice + turn-taking) | Own STT → LLM → TTS pipeline | Built in hours with natural turn-taking and interruptions, at the cost of per-minute pricing and vendor lock-in |
| What is collected by voice | Only "Tell me about you" | Everything by voice | About 50% cheaper and more accurate, but less "fully voice" |
| Voice agent LLM | `claude-haiku-5-5` | `claude-sonnet-5-5` | About 97% lower LLM cost; a little less nuance in follow-ups |
| Extraction and ranking LLM | `claude-opus-5-5`, structured outputs, refusal fallbacks | Smaller model | Highest quality and schema-valid JSON, at ~9 s extraction and ~20 s suggestions |
| Suggestions | Fixed workflow | Autonomous agent with search tools | Predictable cost, latency and logs; less able to explore |
| Utilities and health | LLM names them from the home address | Utility/insurer APIs | Works everywhere today; results are unverified and flagged |
| Places data | Google Places API (New) | OpenStreetMap | Better coverage and phone numbers; needs a billed key |
| Logos | Site icon via our `/api/logo` proxy | Paid logo API | Free and private; quality varies, initials as fallback |
| Auth and DB | Better Auth + Drizzle + Neon | Supabase | Plain Postgres, no lock-in; more pieces to wire |
| Call security | Signed URLs + agent auth | Public agent id | Credits can't be spent by anyone with the id |
| Data retention | Account default | Zero-retention mode | Zero retention needs an ElevenLabs Enterprise plan |

## Learnings

- **Measure before optimizing.** The intuition was "cut tokens"; the bill said "cut minutes". A 40-line usage script (`pnpm agent:usage`) changed every later decision.
- **Use voice where it beats typing.** Open questions are faster to answer by voice, while structured fields (phone, birthday) are faster and more accurate to type.
- **Keep the agent's world small.** One tool, five topics, a hard 6-minute cap, hang-up on silence, and automatic hang-up after the goodbye.
- **Keep per-user data out of the system prompt.** A static system prompt can be reused from the prompt cache across conversations; send per-user facts as a contextual update instead.
- **Workflows beat agents when the steps are known.** Parallel Claude calls, deterministic search in code, then ranking: easy to log, test and cap.
- **Async UI needs a "last action wins" rule.** Geolocation, geocoding and voice tools all finish late; drop stale results.
- **Mark what the model inferred.** Utilities and health plans named by the LLM are stored as `llm_inferred` and `unverified`, so the UI can be honest about them.
- **Vendor key settings bite.** Per-key permissions, per-key credit limits ("per credit refresh period") and enterprise-only flags each produced a confusing error. A health-check script (`pnpm check:elevenlabs`) turns them into one clear line each.

## Next steps

- Run the A/B test with real users and compare completion time, drop-off, profile completeness and suggestion acceptance between `form` and `voice`.
- Verify LLM-inferred utilities against official service-area data where it exists.
- Let users edit or add providers after onboarding, and capture tax ID from invoices.
- Track cost per completed profile for both variants (Scribe transcription vs agent minutes).
