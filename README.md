# Deskline

A 24/7 voice front desk for home-services businesses, built on Moss Inference for the Moss Inference Hackathon 2027 (Voice AI track).

It answers the call a plumber misses at 9pm: triages the problem, quotes from the shop's own price book, offers real slots, books the job and dispatches a technician - in Hinglish or English, with the latency measured and shown.

## Status

Early build. Working today: knowledge index seeded and loaded at boot (in-process retrieval), streamed `moss/fastlane-1` turns, function tools (availability, quote, book, reschedule, dispatch, customer memory, escalation), a local dispatch board, and a text-mode HTTP API.

Not built yet: the browser voice loop, the UI, per-customer memory pushed to a cloud index, deploy, tests, critics.

## Run it

    npm install
    cp .env.example .env   # MOSS_PROJECT_ID and MOSS_PROJECT_KEY
    node server/index.mjs --serve
    curl -s localhost:8787/api/prewarm
    curl -N -X POST localhost:8787/api/turn -H 'Content-Type: application/json' \
      -d '{"text":"AC service chahiye kal shaam 6 baje, pincode 560038"}'

## Measured (24 Dec 2026, from Bengaluru-side sandbox)

- Time to first token, warm, six unique prompts: median 111 ms (min 109, max 117).
- In-process semantic search after the index is loaded: 3.6-9.1 ms.
- Cold first call: 1268 ms - engineered away by prewarming at boot.

## Design

- `server/moss.mjs` - Moss client, index ensure/load, streamed Responses call with TTFT measurement.
- `server/state.mjs` - business data: services, zones, technicians, slots, jobs, customers.
- `server/tools.mjs` - the seven function tools and their argument contracts.
- `server/agent.mjs` - the turn loop: stream, run tools, feed results back.
- `server/index.mjs` - HTTP API and static hosting.
- `data/business.json` - the seeded business (price book, zones, technicians, policy).
- `docs/PRD-draft.md` - the product and architecture document.

MIT licensed.
