# Deskline

A 24/7 voice front desk for home-services businesses, built on Moss Inference.

A plumber misses a call at 9pm; the caller phones the next name on the list. Deskline answers instead: it triages the problem in Hinglish, quotes from the shop's own price book, offers real slots, books the job and puts it on a dispatch board. The first word comes back in about a tenth of a second, because retrieval runs inside the server process and inference runs beside it.

Built for the Moss Inference Hackathon 2027, Voice AI track.

- **Live demo:** https://deskline-cenu.onrender.com
- **Demo video, 50 seconds:** https://deskline-cenu.onrender.com/deskline-demo.mp4
- **How it works, in words you can say out loud:** [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md)

The live build runs on a free instance, so the first visit after a quiet spell waits about 15 seconds while it boots.

![Deskline](docs/screenshot.png)

## What is actually built

- **Voice loop** in the browser: Web Speech ASR with live interim transcript, replies spoken sentence by sentence as they stream, interrupt (space or the call button cuts the agent off and starts listening), and a text box plus a scripted two-call replay for rooms where a mic will not work.
- **Latency strip** with four separate numbers: ASR final, retrieval, first token, whole turn. They are measured, not decorative.
- **Agent server** (Node, no framework): a Moss knowledge index loaded at boot, a Moss session per live call, a customer memory index across calls, one streamed `moss/fastlane-1` call per turn with function tools.
- **Eight tools** that write real state: `prepare_visit`, `check_availability`, `quote_job`, `book_job` (idempotent on caller plus slot), `reschedule_job`, `dispatch_technician`, `lookup_customer`, `escalate_to_human`.
- **Dispatch board** that reflects server state, with job, technician, slot and price.

## Measured

Deployed build, free shared CPU, 28 Dec 2026, reply cache disabled, five turns per class:

| What | p50 | p95 |
| --- | --- | --- |
| First token, no tool call | 114 ms | 136 ms |
| First token, prices and books | 149 ms | 180 ms |
| In-process retrieval | 7 ms | 50 ms |
| Whole answer, no tools | 304 ms | 369 ms |
| Whole turn, one tool round | 1.27 s | 1.39 s |

Same code on a developer machine: first token 91 to 128 ms p50, retrieval 5 to 7 ms.

Numbers move run to run, and the free instance is slower than a laptop. The first token has stayed under the 200 ms the hackathon asks for in every run this week, and the browser client shows the four numbers per turn so the claim can be checked rather than trusted.

The cold first call after idle is about 1.3 s, because of TLS setup and a cold prefix cache. The server prewarms at boot and on the first page load; the UI tells you which state you are in.

Run the benchmark yourself: `node bench/turn.mjs http://localhost:8787 8`

## Run it

    npm install
    cp .env.example .env          # MOSS_PROJECT_ID and MOSS_PROJECT_KEY from the Moss portal
    node server/index.mjs --serve
    curl -s localhost:8787/api/prewarm

Then open http://localhost:8787 and press **Start call** (Chrome), or type into the box, or press **Replay demo call** to run a scripted two-call demo through the real pipeline.

The first boot creates and loads the knowledge index from `data/business.json` (a seeded business: seven services, three coverage zones, four technicians, five policy lines). No other service is needed.

## Tests

    npm test                     # 15 API-level checks: index, reset, booking, price, memory, reschedule, injection, off-hours
    node test/ui-flow.mjs        # drives the real page in headless Chrome: one call, booking, board
    node test/ui-two-calls.mjs   # the two-call memory demo
    node bench/turn.mjs          # latency percentiles

The smoke test asserts what the demo promises: a job is booked at the price the price book gives, a technician is assigned, a repeat caller is greeted by name, the agent refuses a prompt injection and refuses an off-hours booking.

## Layout

    server/moss.mjs       Moss client, index load, streamed inference, TTFT measurement
    server/agent.mjs      turn loop: retrieve, recall, prompt, stream, tools
    server/tools.mjs      the tool contracts and their validation
    server/state.mjs      services, zones, technicians, slots, jobs
    server/memory.mjs     customer memory index
    server/sessions.mjs   one Moss session per live call
    server/index.mjs      HTTP API and static hosting
    public/index.html     the whole client, no build step
    data/business.json    the seeded business
    docs/ARCHITECTURE.md  system design, latency budget, failure modes
    docs/PRD.md           product requirements

## Honest limitations

- The caller's number comes from the client in this demo; a real deployment reads it from the telephony provider.
- The dispatch board has no authentication. It is a demo surface, not an operator console.
- No real SMS, payments or telephony in the demo path.
- Web Speech needs Chrome and a network connection; the text box and replay exist for that reason.
- Interrupt is by space or the call button, not by voice. Acoustic barge-in needs echo cancellation so the agent does not interrupt itself with its own speech; that is the next version, and it is not claimed here.
- The agent refuses to invent prices (they only come from `quote_job`), but a language model can still phrase things badly; the price and slot it reports always come from a tool result.

## Licence

MIT.
