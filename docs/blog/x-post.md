# X (Twitter) posts — Voice Profile Onboarding

dev.to post: published 2026-12-02.
Attach image: `docs/screenshots/voice-speaking-16x10.png` (guide speaking, violet sphere).

## Option A — single post (267 / 280)

I replaced a signup form with a 2-minute voice chat 🎙️

ElevenLabs + Claude build the user profile, then suggest 25 nearby providers.

Surprise: 84% of the cost was per-minute, not tokens. Shorter calls cut cost per user 70% ($0.53 → $0.16).

https://dev.to/gusanchedev/voice-profile-onboarding-replace-a-signup-form-with-a-two-minute-voice-chat-and-cut-its-cost-by-30h1

## Option B — thread (5 posts)

**Post 1 (247 / 280)** — attach `voice-speaking-16x10.png`

I replaced a signup form with a 2-minute voice chat 🎙️

New users talk, Claude builds their profile, and the app suggests up to 25 providers near home: landlord, utilities, healthcare, groceries, restaurants.

Here's what I learned building it 🧵

**Post 2 (264 / 280)**

1/ Not everything needs an agent.

Only the voice chat is agentic (ElevenLabs). Profile extraction is one Claude call with structured outputs. Suggestions are a fixed workflow: Claude plans → Google Places searches → Claude ranks.

Cheaper, faster, easier to test.

**Post 3 (242 / 280)**

2/ Measure the bill before you optimize.

I expected tokens to be the problem. They weren't: 84% of each call was a per-minute charge.

So I cut minutes: voice only for open questions, auto hang-up, 5 topics instead of 7, and a smaller model.

**Post 4 (239 / 280)** — optionally attach `suggestions.png`

3/ Results:

📉 Cost per user: $0.53 → $0.16 (−70%)
⏱️ Call length: 5.5 → 2.0 min
✅ Profiles still complete

Real testing also found bugs no type check would: a GPS race that moved me to another city, and "UDR" heard as "You do you are".

**Post 5 (173 / 280)**

4/ Full tutorial with code (Next.js 16, ElevenLabs, Claude, Neon):
https://dev.to/gusanchedev/voice-profile-onboarding-replace-a-signup-form-with-a-two-minute-voice-chat-and-cut-its-cost-by-30h1

Open source: https://github.com/gusanchefullstack/voice-profile-onboarding

What's your cost per voice conversation? 👇
