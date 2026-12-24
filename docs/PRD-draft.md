# Deskline - PRD (draft v0.1, 24 Dec 2026)

Track: Voice AI (Moss Inference Hackathon 2027, Bengaluru).
Working name: Deskline. Owner: Aditya Kulkarni (solo).

## 1. One line

A 24/7 voice front desk for home-services businesses: it answers the call a plumber misses at 9pm, triages the problem, quotes from the shop's own price book, books the slot and dispatches the technician - answering in under 200ms, in Hinglish.

## 2. Problem

A two-van AC/plumbing/electrical business in Bengaluru lives on inbound calls. The owner is on a ladder, under a sink, or driving. Every missed call is a job that goes to the next number on the list. Hiring a receptionist costs more than the margin on several jobs a month, and no receptionist works at 9pm on a Sunday.

Existing options are wrong for this buyer: IVR trees ("press 1 for service") lose the caller; generic chatbots cannot quote, cannot see the calendar, and cannot dispatch; call centres are priced for enterprises.

What the business actually needs is a receptionist that (a) picks up on the first ring, (b) sounds human enough to keep the caller on the line, (c) knows the price book and the coverage area, (d) puts a real job on the board with an address and a time window, and (e) hands over to a human when it is out of its depth.

## 3. Who pays

The home-services operator: Rs 3,000-6,000/month per line, sold as "never miss a job". Value is trivially provable: one recovered job a month pays for it. The wedge is the missed-call log the business already has on its phone bill.

## 4. The 90-second demo (what a judge sees)

1. Page opens. A prewarm indicator shows the knowledge index loaded and the model connection warm.
2. Judge presses the big call button and speaks: "Hi, mera AC kal se cooling nahi kar raha, kal shaam ko koi aa sakta hai?" (or in English).
3. The agent starts answering while the sentence lands. On screen, a latency strip fills in live: ASR final 240ms, retrieval 4ms, first token 112ms, first audio 190ms.
4. The agent asks one clarifying question (which unit, which area), quotes from the price book with the source line visible, offers two slots from the calendar.
5. Judge picks a slot. The agent books it; the dispatch board on the right gains a job card with address, slot, technician, price; a confirmation goes out.
6. Judge tries an edge case: "Actually make it tomorrow morning, and I'm in Whitefield" - the agent checks coverage, moves the job, and if the area is out of zone it says so and offers the nearest covered slot.
7. Judge says "let me talk to a person" - the agent escalates cleanly, with a handoff summary.
8. Second call from the same number: the agent greets by name, remembers the unit and the gate code, and does not ask again.

Fallbacks for a noisy hall: a text mode with the same agent, and a one-click scripted replay of a recorded call that drives the same UI.

## 5. Scope

In scope for the hackathon build:
- Browser voice loop (mic in, speech out) with barge-in and a text fallback.
- Knowledge index: price book, service catalogue, coverage zones, warranty and payment policy, FAQ.
- Tools: check_availability, quote_job, book_job, reschedule_job, dispatch_technician, escalate_to_human, send_confirmation.
- Live dispatch board (server state, real writes, visible on screen).
- Per-customer memory across calls (name, address, units, preferences), stored in a persistent Moss index.
- Latency instrumentation end to end, shown in the UI and logged.
- Public repo, live demo, README a stranger can run.

Out of scope: real telephony (no Twilio number), real SMS/WhatsApp send (confirmation is shown in-app and drafted for a human to send), real payments, multi-tenant auth, mobile app.

## 6. Architecture

Components:
1. **Web client** (static, hosted free): mic capture, streaming ASR (Web Speech API in Chrome, with a text input fallback), the call UI, the latency strip, the dispatch board, an audio queue for TTS (speechSynthesis) with barge-in cancellation.
2. **Agent server** (Node, single small instance, hosted free): owns the Moss client and the business state.
   - At boot: `loadIndex("deskline-knowledge")` once, so retrieval runs in-process. Also prewarms the inference connection with a tiny throwaway call.
   - Per call: `session(call-<id>)` for the live transcript; `add_docs` per turn; `query` the knowledge index and the session each turn.
   - Per customer: a persistent index entry keyed by phone number, pushed to the cloud at call end.
   - One streamed `moss/fastlane-1` call per turn with function tools; the server runs the tool loop and streams tokens back to the browser over SSE.
3. **State store**: in-process JSON + SQLite file for jobs, slots, technicians, price book source (seeded). No external DB, no card.

Turn flow (numbers are the measured ones, not aspirations):
- Browser sends the final transcript over SSE/POST.
- Server queries the knowledge index in-process (~4ms measured) and the call session (~2ms).
- Server builds the prompt: system prompt (stable, cached prefix) + retrieved passages + recent turns + tool definitions.
- Server calls Moss Inference streaming; first token measured at ~110ms warm, p50.
- Server streams deltas to the browser; the browser speaks the first sentence as soon as it has it, and keeps streaming.
- If the model asks for a tool, the server runs it (sub-millisecond, local state), appends the result, and continues the same turn; the UI shows the tool call as it happens.

Latency budget (target vs measured):
| Stage | Target | Measured |
| Retrieval, in-process | <10ms | 3.6-9.1ms |
| Time to first token, warm | <200ms | 111ms median (6 unique prompts) |
| Cold first call | <500ms | 1268ms -> must be prewarmed away |
| ASR final | not a Moss number | 200-400ms (Web Speech), shown separately |

## 7. Moss usage map (why each piece)

- **Inference** (`moss/fastlane-1`, streamed): every turn. Chosen because it is the only model that runs on the same machines as the index, which is what makes the sub-200ms claim real rather than marketing.
- **Knowledge index** (cloud index, loaded at boot): price book, catalogue, zones, policies. Loaded once, queried in-process, so the per-turn cost is a function call, not a network round trip.
- **Session** (per call): transcript turns indexed live so a long call can recall a detail from three minutes ago without replaying the whole transcript into the prompt.
- **Persistent customer index** (per phone number, pushed at call end): the memory that makes a repeat caller feel known.
- **Prompt prefix cache**: stable system prompt and tool definitions first, conversation appended, so repeated turns bill and run on the cached prefix.
- Optional later: **Tasks** (browser) for actions outside our own state, e.g. checking a supplier's stock page. Not in the demo path.

## 8. Action layer contracts

- `check_availability(service, zone, window)` -> slots with technician ids.
- `quote_job(service, unit_type, zone, urgency)` -> price range + the exact price-book lines used.
- `book_job(customer, service, slot, price)` -> job id; writes the board; idempotent on (customer, slot).
- `reschedule_job(job_id, new_slot)` -> updated job.
- `dispatch_technician(job_id, tech_id)` -> assignment, respects shift and zone.
- `escalate_to_human(reason, summary)` -> handoff card with everything the human needs.
- `send_confirmation(job_id, channel)` -> drafted message shown in-app; no real send.
Every tool validates arguments, refuses out-of-zone and double-booked slots, and returns structured errors the model can recover from.

## 9. Safety and honesty

- No invented prices: the quote tool returns the price-book lines; the UI shows them.
- Out-of-zone, out-of-scope or angry caller -> escalate rather than improvise.
- The agent says it is an assistant when asked; it never claims to be a human.
- Keys live server-side only; the browser never sees the Moss key.
- Caller data: stored per phone number for memory, deletable from the UI; no third-party analytics.

## 10. How it will be judged against the rubric

- **Speed**: measured live, on screen, with the cold-start problem solved by prewarming. The number shown is the real one from the current turn.
- **Action Layer**: seven tools that change real state; the dispatch board is the proof.
- **Usefulness**: a missed call is lost revenue for a business that cannot staff a receptionist; the value is one recovered job a month.
- **Execution**: works on a laptop mic, degrades to text, and has a scripted replay so a bad hall cannot break the demo.

## 11. Plan

- 24-26 Dec: PRD and architecture, run through Architecture Copilot, submit round 1.
- 27 Dec-2 Jan: agent server, tools, state, knowledge index seeded with a realistic price book; text mode working end to end.
- 3-7 Jan: voice loop, barge-in, latency instrumentation, UI.
- 8-12 Jan: memory across calls, escalation, edge cases; benchmark harness; critics (attacker + completeness).
- 13-18 Jan: polish, README, video, live deploy; second and third critic rounds.
- 19-22 Jan: submission pack, shown to Aditya before anything is sent.
