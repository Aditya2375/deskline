# Deskline

A 24/7 voice front desk for home-services businesses, built on Moss Inference.

A plumber misses a call at 9pm; the caller phones the next name on the list. Deskline answers instead: it triages the problem in Hinglish, quotes from the shop's own price book, offers real slots, books the job and puts it on a dispatch board. The first word comes back in about 90 ms, because retrieval runs inside the server process and inference runs beside it.

Built for the Moss Inference Hackathon 2027, Voice AI track.

![Deskline](docs/screenshot.png)

## What is actually built

- **Voice loop** in the browser: Web Speech ASR with live interim transcript, replies spoken sentence by sentence as they stream, interrupt (space or the call button cuts the agent off and starts listening), and a text box plus a scripted two-call replay for rooms where a mic will not work.
- **Latency strip** with four separate numbers: ASR final, retrieval, first token, whole turn. They are measured, not decorative.
- **Agent server** (Node, no framework): a Moss knowledge index loaded at boot, a Moss session per live call, a customer memory index across calls, one streamed `moss/fastlane-1` call per turn with function tools.
- **Seven tools** that write real state: `prepare_visit`, `check_availability`, `quote_job`, `book_job` (idempotent on caller plus slot), `reschedule_job`, `dispatch_technician`, `lookup_customer`, `escalate_to_human`.
- **Dispatch board** that reflects server state, with job, technician, slot and price.

## Measured

From this machine, 26 Dec 2026, reply cache disabled, warm connection, 10 turns per class:

| What | p50 | p95 |
| --- | --- | --- |
| In-process retrieval | 4.7-6.4 ms | 5.1-8.2 ms |
| Time to first token | 102-106 ms | 140-161 ms |
| Whole answer, no tools | 184 ms | 301 ms |
| Whole turn, one tool round | 869 ms | 988 ms |

Numbers move a few milliseconds run to run; the first token has landed between 91 and 106 ms p50 across runs this week, always under the 200 ms the hackathon asks for.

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
