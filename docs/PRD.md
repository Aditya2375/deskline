# Deskline — PRD

Voice AI track · Moss Inference Hackathon 2027 · Aditya Kulkarni (solo, Bengaluru)

## 1. The one line

Deskline is a 24/7 voice front desk for home-services businesses: it answers the call a plumber misses at 9pm, triages the problem, quotes from the shop's own price book, books the slot and dispatches the technician, in Hinglish, with the first word out in under 200 ms.

## 2. Problem

A two-van AC, plumbing or electrical business in Bengaluru lives on inbound calls. The owner is on a ladder, under a sink, or driving. Every missed call is a job that goes to the next number on the customer's list. A receptionist costs more than the margin on several jobs a month, and nobody works at 9pm on a Sunday.

The options available to this business are all wrong. An IVR tree ("press 1 for service") loses the caller before they finish describing the problem. A generic chatbot cannot quote, cannot see the calendar, and cannot dispatch, so the caller hangs up and calls someone who can. A call centre is priced for enterprises.

What the business needs is a receptionist that picks up on the first ring, sounds human enough to keep the caller talking, knows the price book and the coverage area, puts a real job on the board with an address and a time window, and hands over to a human the moment it is out of its depth.

## 3. Who pays, and why now

The operator: Rs 3,000-6,000 per month per line, sold as "never miss a job". The value is provable from the phone bill the business already has: one recovered job a month pays for the subscription. The wedge is the missed-call log, not a new behaviour to learn.

Why now: sub-200 ms inference plus in-process retrieval is the first point where a voice agent stops sounding like a machine reading a form. The pause before an answer is what makes people give up on voice agents, and the pause is an infrastructure problem.

## 4. The demo, in ninety seconds

1. The page opens. The header shows the knowledge index loaded and the model connection warm.
2. The judge presses call and speaks: "Hi, mera AC kal se cooling nahi kar raha, kal shaam ko koi aa sakta hai?"
3. The answer starts while the sentence lands. The latency strip fills in: ASR final, retrieval, first token, total, each measured separately.
4. The agent quotes from the price book with the source lines visible, offers real evening slots from the calendar, and asks for the address.
5. The judge picks a slot. The dispatch board gains a job card: service, address, slot, technician, price.
6. The judge calls again from the same number. The agent greets them by name, remembers the unit and the address, and does not ask again.
7. The judge says "let me talk to a person". The agent hands over with a written summary.

If the hall's audio fails: a text box drives the same agent, and a replay button runs a recorded three-turn call through the same pipeline.

## 5. Scope

In: browser voice loop with interrupt (space cuts the agent off and starts listening), Hinglish and English; knowledge index over the business's price book, services, coverage zones and policy; caller memory across calls; seven tools that write real state; a live dispatch board; latency instrumentation shown in the UI and logged.

Out: real telephony, real SMS, real payments, multi-tenant auth, mobile app. Each is a month of work and none is what the rubric scores.

## 6. Architecture

Full document: `docs/ARCHITECTURE.md`.

- **Browser**: mic capture, Web Speech ASR, streaming transcript, sentence-level speech output, interrupt via space or the call button, latency strip, dispatch board, text and replay fallbacks.
- **Agent server (Node)**: one Moss client. At boot it loads `deskline-knowledge` into the process, so a retrieval is an in-process query, not a network call. Each turn: retrieve (top 4), recall the caller from `deskline-customers`, assemble a prompt with a stable prefix for the prompt cache, then one streamed `moss/fastlane-1` call with function tools; tool results feed back into the same turn.
- **Two Moss indexes**: `deskline-knowledge` (price book, services, zones, policy) and `deskline-customers` (one document per phone number, written at booking, read at call start). Two indexes, not one per call, because the free plan allows three and sessions stay local.
- **Tools**: `prepare_visit` (price and slots in one call, the common path), `check_availability`, `quote_job`, `book_job` (idempotent on caller plus slot), `reschedule_job`, `dispatch_technician`, `lookup_customer`, `escalate_to_human`.
- **State**: services, zones, technicians, slots and jobs seeded from JSON, held in the server, served to the board.

## 7. Latency budget, measured

| Stage | Target | Measured |
| In-process retrieval | <10 ms | p50 5.1-7.2 ms, p95 7.9 ms |
| Caller memory recall | <10 ms | 5-10 ms, only for known callers |
| Time to first token, warm | <200 ms | p50 91-92 ms, p95 95-177 ms |
| Tool round | <5 ms | under 1 ms, local state |
| Whole answer, no tools | <300 ms | p50 191 ms |
| Whole turn, one tool round | <1 s | p50 806 ms |

Method: reply cache disabled, warm connection, measured from request write to first delta. The cold first call after idle is ~1.3 s, which is why the server prewarms at boot and on page load, and why the UI says whether the connection is warm.

## 8. What the rubric should see

- **Speed**: measured live, per turn, with the cold-start problem engineered away rather than hidden.
- **Action Layer**: seven tools that change real state; the board is the proof, and a failed tool returns a sentence the caller hears rather than a dead call.
- **Usefulness**: a missed call is lost revenue for a business that cannot staff a receptionist; one recovered job pays for the month.
- **Execution**: works on a laptop mic, degrades to text, replays a scripted call, and shows its own numbers.

## 9. Risks and how they are handled

| Risk | Handling |
| Model invents a price | Prices only come from `quote_job`; the prompt forbids inventing one and the UI shows the source lines |
| Double booking | `book_job` is idempotent on caller plus slot and rejects a taken slot with alternatives |
| Hall audio fails | Text mode and scripted replay drive the same pipeline |
| Cold start on the live link | Prewarm at boot and on page load; a keep-alive ping during the demo window |
| Free-plan limits (3 indexes) | Exactly two indexes; sessions stay local |
| Credits run out mid-demo | The server reports it plainly; the demo has a recorded fallback |

## 10. Plan to submission

- 25-27 Dec: PRD through Architecture Copilot, submit round 1.
- 28 Dec-2 Jan: deploy to a public URL, verify in a real browser, first critic round.
- 3-10 Jan: attacker critic (prompt injection, wrong price, double booking, out-of-zone abuse) and completeness critic (every claim here is actually built).
- 11-18 Jan: second and third rounds, percentile benchmark, README a stranger can run, demo video.
- 19-22 Jan: submission pack, shown to Aditya before anything is sent.
