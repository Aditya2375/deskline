# Deskline — Architecture

Voice front desk for home-services businesses, built on Moss Inference.
Track: Voice AI. Moss Inference Hackathon 2027 (Bengaluru).

The claim this architecture has to defend: a caller speaks, and the answer starts in under 200 ms, grounded in the business's own price book, with a real job written to a real dispatch board. Every number below was measured on this build, not estimated.

## 1. Shape of the system

```
 Browser (caller)                     Agent server (Node)                     Moss
 ────────────────                     ───────────────────                     ────
 mic ──► ASR (Web Speech) ──text──►   /api/turn (SSE)
                                       │
                                       ├─ 1. retrieve: query knowledge index ──► loaded index (in-process)
                                       │      measured 3.6-17 ms
                                       ├─ 2. recall: query customer memory ────► deskline-customers index
                                       │
                                       ├─ 3. build prompt: stable system block
                                       │      + retrieved passages + memory + turns
                                       │
                                       ├─ 4. stream moss/fastlane-1 ───────────► inference.moss.dev
                                       │      first token measured 108-125 ms
                                       │      (warm connection, prefix-cached)
                                       │
                                       ├─ 5. tool calls run locally (sub-ms):
                                       │      availability, quote, book,
                                       │      reschedule, dispatch, escalate
                                       │
                                       └─ 6. remember: write the caller ───────► deskline-customers
 audio ◄── TTS per sentence ◄─ deltas ─┘
 board ◄── /api/board ◄── state
```

Two processes, one external dependency: Moss. No vector database, no separate retrieval service, no message queue, no telephony provider in the demo path.

## 2. Why Moss, in architectural terms

The usual voice-agent stack pays the same latency three times: the ASR round trip, a retrieval call to a vector database over the network, then the model call to a different provider in a different region. Even a fast model cannot save a stack whose retrieval hop alone costs 40-120 ms.

Moss removes two of the three hops from the critical path:

1. **Retrieval is a function call, not a service.** The knowledge index is loaded into the server process once at boot. A query embeds the text locally and searches in memory. Measured 3.6-17 ms per turn, against a budget of 10 ms.
2. **Inference runs beside the index.** `moss/fastlane-1` runs on the same machines as the index search, so the model call does not wait on a second network hop to a second vendor. Measured first token 108-125 ms on a warm connection, against a 200 ms budget.
3. **Memory is the same primitive.** A second index holds what we know about each caller. The agent reads it at the start of a call and writes it at booking. The "it remembers me" moment is one more in-process query, not a new subsystem.

That is the whole architectural bet: keep every per-turn step either in-process or on one connection that is already open.

## 3. Components

### 3.1 Web client (`public/index.html`)
- Mic capture with live interim transcript (Web Speech API), plus a text box that drives the same path. The text box is not a fallback for the demo; it is how the demo survives a hall with bad audio.
- Renders the call as a transcript, the tool calls as chips, and a latency strip with four separate numbers: ASR final, retrieval, first token, total. The split is deliberate: the judge should see which part is Moss and which part is the browser.
- Speaks the reply sentence by sentence as it streams, and cancels speech when the caller starts talking (barge-in).
- Polls `/api/board` so the dispatch board reflects real server state.

### 3.2 Agent server (`server/`)
- `moss.mjs` — Moss client, index ensure/load at boot, streamed Responses call, TTFT measurement, in-process search.
- `agent.mjs` — the turn loop: retrieve, recall, build prompt, stream, run tools, feed results back, up to four steps.
- `tools.mjs` — seven function tools with argument validation and structured errors.
- `state.mjs` — services, zones, technicians, slots, jobs, customers. Seeded from `data/business.json`.
- `memory.mjs` — the customer memory index: ensure, write at booking, recall at call start.
- `index.mjs` — HTTP API (`/api/turn` SSE, `/api/board`, `/api/meta`, `/api/prewarm`) and static hosting.

### 3.3 Data
- `data/business.json` — the seeded business: seven services with prices and durations, three coverage zones with pincodes, four technicians with skills and shifts, five policy lines.
- Knowledge index documents: one per service, one per policy line, one per zone, one for the business. Small, stable, re-seeded at boot if the index is missing.

## 4. One turn, step by step

1. **Speech to text.** The browser's ASR emits a final transcript. Time from end of speech to final transcript is measured in the browser and shown separately, because it is the browser's cost, not Moss's.
2. **Retrieval.** The server queries the knowledge index with the caller's text, top 4, and measures the call. Passages are injected into the prompt as a labelled block. This is what makes the agent quote the real price book instead of inventing a price.
3. **Memory.** If the caller's number is known, the server queries the customer index and injects what it finds: name, address, last job, unit details.
4. **Prompt assembly.** Stable block first (persona, rules, business facts, tool definitions), then retrieved knowledge, then memory, then recent turns. The stable block is deliberately first so the prefix cache hits on every turn.
5. **Streamed inference.** One `moss/fastlane-1` call, streaming. The first token time is measured from request to first delta.
6. **Tool loop.** If the model asks for a tool, the server runs it against local state in under a millisecond and sends the result back on the same connection. Tools that change state emit an event to the browser immediately, so the board updates while the agent is still speaking.
7. **Speech out.** The browser speaks each completed sentence as it arrives, not the whole reply at the end.

## 5. Latency budget and what it actually costs

| Stage | Budget | Measured (24-25 Dec) | Where it comes from |
| Knowledge retrieval | <10 ms | p50 4.7-7.2 ms, p95 5.1-8.2 ms | in-process query on a loaded index |
| Customer memory recall | <10 ms | ~5-10 ms | second in-process query, only when the caller is known |
| First token | <200 ms | p50 91-106 ms, p95 95-177 ms (reply cache disabled) | streamed `moss/fastlane-1`, warm connection |
| Tool round (when needed) | <5 ms | <1 ms | local state, no network |
| Full turn, no tools | <300 ms | p50 191-199 ms | model generation to last token |
| Full turn, with one tool round | <1 s | p50 806 ms | one model round plus one tool round |

Two honest notes:
- The **cold** first call after idle is ~1.3 s to first token, because of TLS setup and a cold prefix cache. The server prewarms at boot and on the first page load, and keeps one HTTP connection open for the life of the process. The 200 ms number only holds on a warm connection, and the UI shows which one you are looking at.
- Turns that call tools cost more, because each tool round is another model round. Merging availability and quote into one `prepare_visit` tool cut the common path from three model rounds to two and the tool-turn p50 from 1219 ms to 806 ms.

## 6. Retrieval design

- **Index**: `deskline-knowledge`, built with `moss-minilm`, ~16 documents, loaded at boot.
- **Query**: the caller's latest turn, top 4, default hybrid alpha. Metadata (`kind`: service, policy, zone, business) is carried so filtering can be added without a rebuild.
- **Injection**: passages are labelled as business knowledge in the prompt, with an instruction to use them and not contradict them. Prices are always re-derived through `quote_job`, so a stale passage can never become a stale price.
- **Why not put the whole price book in the prompt?** Because the demo has to show retrieval, and because a real business has hundreds of services, dozens of policies and per-area rules. Retrieval keeps the prompt small and the prefix cache warm.

## 7. Memory design

- **Index**: `deskline-customers`, one document per phone number, written at booking: who they are, where, what was fixed, when, by whom, at what price.
- **Read**: at the start of every turn, if a caller number is present, the server queries the index with that number and injects the top matches. That is why a repeat caller is greeted by name and not asked for their address again.
- **Write**: only on a completed booking, so memory never fills with abandoned calls.
- **Privacy**: the memory is the business's own customer record, keyed by phone number, deletable, and never used for anything except answering that caller. No third-party analytics, no ad tech.

## 8. Tool contracts

| Tool | Purpose | Failure behaviour |
| `check_availability` | Slots for a service in a zone, filtered by morning/afternoon/evening | Out of zone returns `out_of_zone` plus the covered pincodes, so the agent can say so honestly |
| `quote_job` | Price from the price book, with the exact lines used | Unknown service returns the service list instead of guessing |
| `book_job` | Writes a job; idempotent on phone + slot; rejects a taken slot with alternatives | Returns `slot_taken` with alternatives; never silently double-books |
| `reschedule_job` | Moves a job | Rejects clashes |
| `dispatch_technician` | Marks the job dispatched | Unknown job returns an error the model can recover from |
| `lookup_customer` | Recalls the caller from memory and state | Returns `known:false` cleanly |
| `escalate_to_human` | Hand-off with a summary | Always succeeds; the human gets the summary |

Every tool returns JSON the model can read, and every error is a value, not an exception, so a failed tool becomes a sentence the caller hears instead of a dead call.

## 9. Failure modes

| Failure | What the system does |
| ASR unavailable or noisy | The text box drives the same agent; the replay button runs a recorded three-turn call through the real pipeline |
| Model error or timeout | The turn returns an error event; the UI shows it and keeps the call alive; retry is one press |
| Index cold or missing | `/api/prewarm` rebuilds and loads it; the header shows index state honestly |
| Out-of-zone caller | The tool says so; the agent offers the nearest covered area instead of pretending |
| Angry caller or a request outside scope | `escalate_to_human` with a summary |
| Credits exhausted | Moss returns 429; the UI says the agent is unavailable rather than failing silently |

## 10. Measurement methodology

- **First token**: measured in the server from the moment the request is written to the moment the first `response.output_text.delta` arrives. Not from page load, not including ASR.
- **Retrieval**: measured around the in-process query only.
- **ASR**: measured in the browser from the start of listening to the final transcript.
- **Total**: measured in the browser from send to the final event.
- Reporting: median and worst case per turn class (no tools, with tools), because a single lucky number is not evidence.

## 11. Security

- The Moss project key lives only in server environment variables. The browser never sees it.
- No caller data leaves the server except back to the caller; no analytics scripts on the page.
- Tool inputs are validated against a schema; ids are resolved server-side; a caller cannot make the agent write an arbitrary job.
- The demo business is seeded and synthetic. No real customer data is used.

## 12. What is deliberately out of scope

Real telephony, real SMS, real payments, multi-tenant auth, and a mobile app. Each is a month of work and none of them is what the judges are scoring: speed, action layer, usefulness, execution.

## 13. Build plan

| Window | Work |
| 25-27 Dec | Merge availability and quote into one tool; cut the common path to two model rounds; barge-in polish |
| 28 Dec-2 Jan | PRD through Architecture Copilot; submit round 1; deploy to a public URL |
| 3-10 Jan | Critics: attacker (prompt injection, wrong-price, double-booking, out-of-zone abuse) and completeness (every claim in the PRD is actually built) |
| 11-18 Jan | Second and third critic rounds; benchmark harness with percentiles; README a stranger can run; demo video |
| 19-22 Jan | Submission pack, shown to Aditya before anything is sent |
