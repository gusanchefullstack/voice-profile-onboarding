# Architecture

The diagrams below are written in [Mermaid](https://mermaid.js.org/), which GitHub draws as graphics.

## System overview

The browser talks to our Next.js server for everything except the live voice call, which streams audio directly between the browser and ElevenLabs. The browser can only start a call with a short-lived signed URL from our server.

```mermaid
flowchart LR
  subgraph Browser["Browser (Next.js client)"]
    UI["Sign up / sign in"]
    FORM["Profile form<br/>+ Google map"]
    VOICE["Voice guide<br/>+ audio sphere"]
    PICK["Provider picker<br/>with logos"]
  end

  subgraph Server["Next.js 16 server (route handlers)"]
    AUTH["/api/auth<br/>Better Auth"]
    GEO["/api/geocode"]
    STT["/api/transcribe"]
    SIGN["/api/elevenlabs/signed-url"]
    PROF["/api/profile<br/>Claude extraction"]
    SUGG["/api/providers/suggest<br/>Claude workflow"]
    CONF["/api/providers/confirm"]
    LOGO["/api/logo"]
  end

  subgraph External["External services"]
    NEON[("Neon Postgres")]
    RESEND["Resend<br/>(email)"]
    CLAUDE["Claude API<br/>claude-opus-5-5"]
    GMAPS["Google Maps Platform<br/>Places · Geocoding · Maps JS"]
    EL["ElevenLabs<br/>Agents · Scribe STT"]
  end

  UI --> AUTH --> NEON
  AUTH --> RESEND
  FORM --> GEO --> GMAPS
  FORM -. map tiles .-> GMAPS
  FORM --> STT --> EL
  VOICE --> SIGN --> EL
  VOICE <-->|"live audio + tool calls"| EL
  FORM --> PROF --> CLAUDE
  PROF --> NEON
  PICK --> SUGG --> CLAUDE
  SUGG --> GMAPS
  SUGG --> NEON
  PICK --> CONF --> NEON
  PICK --> LOGO
```

## User flow and A/B variants

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant App as Next.js app
  participant DB as Neon
  participant EL as ElevenLabs
  participant C as Claude

  U->>App: Sign up (username, email, password)
  App->>DB: Create user (unverified)
  App-->>U: Verification email (Resend)
  U->>App: Open link → signed in
  App->>App: Assign variant (50/50 by user id, or ?variant=)
  U->>App: Type name, phone, birthday, addresses (map / "Here")

  alt variant = form
    U->>App: Record "Tell me about you" (one take)
    App->>EL: Speech-to-text (Scribe)
    EL-->>App: Transcript (user can edit)
  else variant = voice
    App->>EL: Start call (signed URL, first name)
    App->>EL: Contextual update: what's typed on screen
    loop 5 topics, about 2 minutes
      EL-->>U: One short question
      U-->>EL: Answer
    end
    EL->>App: finish_onboarding (client tool)
    App->>EL: Hang up after the goodbye
  end

  U->>App: Save and continue
  App->>C: Extract structured profile (transcript + details)
  C-->>App: Household, housing, transport, routines, subscriptions…
  App->>DB: Save profile + transcript + conversation id
  App->>App: Suggestion workflow (next diagram)
  App-->>U: Up to 25 suggestions, grouped by priority
  U->>App: Confirm selection
  App->>DB: Save providers + user_provider links
```

## Agents vs. workflow: where the AI runs

Only the voice conversation is an agent. Everything else is a single LLM call or a fixed workflow whose steps our code controls, which keeps cost, latency and failures predictable.

```mermaid
flowchart TB
  subgraph Agentic["Agentic: ElevenLabs voice agent (claude-haiku-5-5)"]
    A1["Decides follow-ups, turn-taking,<br/>when to finish"]
    A2["1 client tool: finish_onboarding<br/>+ built-in end_call"]
  end
  subgraph Single["Single LLM call: profile extraction (claude-opus-5-5)"]
    S1["Transcript → structured JSON<br/>(Zod schema, structured output)"]
  end
  subgraph Workflow["Fixed workflow: provider suggestions"]
    W1["A1. Claude: household services<br/>landlord · utilities · healthcare"]
    W2["A2. Claude: search plan<br/>≤14 local searches, ≤6 online services"]
    W3["B. Code: Google Places text search<br/>within 5 miles, drop parks"]
    W4["C. Claude: rank remaining slots"]
    W5["D. Code: merge, cap at 25,<br/>sort by priority"]
    W1 --> W5
    W2 --> W3 --> W4 --> W5
  end
  Agentic --> Single --> Workflow
```

## Suggestion priority

```mermaid
flowchart LR
  P0["0 · Your home<br/>landlord (if named)"] --> P1["1 · Utilities<br/>water · energy · gas · internet · mobile"]
  P1 --> P2["2 · Healthcare<br/>care network · insurer · public program · public health · nearby clinics"]
  P2 --> P3["3 · Supermarkets & groceries"] --> P4["4 · Restaurants"] --> P5["5 · Entertainment"] --> P6["6 · More for you"]
```

Groups 0–2 are always included and come from the home address. Groups 3–6 compete for the remaining slots, up to 25 in total.

## Data model

```mermaid
erDiagram
  user ||--o| profile : has
  user ||--o{ session : has
  user ||--o{ account : has
  user ||--o{ user_provider : confirms
  provider ||--o{ user_provider : "chosen by"
  user ||--o{ suggestion_run : receives
  user ||--o{ onboarding_event : logs

  user {
    text id PK
    text username UK
    text email UK
    bool email_verified
  }
  profile {
    text user_id PK
    enum variant "form | voice"
    text first_name
    text phone
    text birthday
    text home_address
    float home_lat
    text work_address
    text transcript
    jsonb extracted "Claude profile"
    text voice_conversation_id
    int voice_cost_credits
    float voice_cost_usd
  }
  provider {
    uuid id PK
    text name
    text tax_id "not available from APIs"
    text phone
    text address
    enum category
    text service_type "water, energy, care_network…"
    text website
    text google_place_id UK
    text source "google_places | llm_inferred"
    bool verified
  }
  user_provider {
    text user_id PK
    uuid provider_id PK
    text reason
    text anchor "home | work"
    int distance_meters
  }
  suggestion_run {
    uuid id PK
    jsonb plan
    jsonb suggestions
    int accepted_count
    int latency_ms
  }
  onboarding_event {
    uuid id PK
    enum variant
    text type
    jsonb payload
  }
```

## Security and privacy notes

- **Secrets stay on the server.** The browser never sees the Anthropic, ElevenLabs or Google server keys. Voice calls start from a short-lived signed URL, and the agent has authentication turned on, so the agent id alone can't start calls or spend credits.
- **Passwords and emails are never collected by voice.**
- **Provider data on confirm comes from the stored suggestion run**, not from the browser, so a user can't save arbitrary providers.
- **`/api/logo` only accepts plain hostnames** (no IPs, no localhost) and only returns images.
- **ElevenLabs keeps call audio and transcripts** under the account's retention settings. Zero-retention mode requires an Enterprise plan; set the shortest retention your plan allows.
