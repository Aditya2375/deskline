# Completeness critic — does the build match the PRD?

Run 25 Dec 2026, after the attacker pass. Each PRD requirement, where it lives, and how it was verified. Anything marked GAP is not built and is stated as such in the README.

| # | PRD requirement | Where | Verified |
| 1 | Mic capture and ASR | `public/index.html` (`SpeechRecognition`, en-IN) | Code path exercised; mic itself cannot be driven headlessly, so the text path and replay are the tested routes |
| 2 | Live interim transcript | `#typed` filled from `onresult` interim | Code path; same caveat |
| 3 | Streaming reply, spoken sentence by sentence | `flushSentences()` + `speechSynthesis` | Verified that deltas stream and sentences flush; audio output not audible in headless |
| 4 | Interrupt | Space key or call button cancels speech and starts listening | Verified in code; PRD wording corrected from "barge-in" to "interrupt" because acoustic barge-in is a GAP |
| 5 | Latency strip: ASR, retrieval, TTFT, total | `#l-asr`, `#l-ret`, `#l-ttft`, `#l-total` | Verified: retrieval and TTFT populate from server events, total from the browser, ASR only in mic mode |
| 6 | Text fallback | `#typed` + `#send` | Verified in `test/ui-flow.mjs` |
| 7 | Scripted replay | `#replay`, two calls with a divider | Verified in `test/ui-two-calls.mjs` |
| 8 | In-process retrieval at boot | `ensureIndex()` + `loadIndex` in `server/moss.mjs` | Verified: retrieval p50 4.8-6.8 ms measured per turn |
| 9 | Stable prompt prefix for the cache | `INSTRUCTIONS` first, then knowledge, memory, turns | Verified by structure; cache-off benchmarks used for honest numbers |
| 10 | Tool loop up to four steps | `runTurn` in `server/agent.mjs` | Verified: tool turns complete with one round; cap enforced |
| 11 | Seven tools with validation | `server/tools.mjs` | Verified by attacker pass: bad slot, unknown service, out-of-zone all return structured errors |
| 12 | Idempotent booking | `book()` duplicate check | Verified: a repeated "book it" returns the same job |
| 13 | Dispatch board reflects state | `/api/board` + 3 s polling | Verified in screenshots |
| 14 | Customer memory across calls | `server/memory.mjs`, index loaded at boot | Verified across processes: fresh server greeted a caller by name |
| 15 | Moss session per call | `server/sessions.mjs` | Verified: session recall measured at 7.8 ms; closes after 5 idle minutes |
| 16 | Two indexes only (free plan limit) | `deskline-knowledge`, `deskline-customers` | Verified: bench index deleted, two remain |
| 17 | Rate limit | `rateLimited()` in `server/index.mjs` | Implemented, 20/min/IP; not load-tested |
| 18 | No auth on the board, stated plainly | PRD §12, README limitations | True by design |
| 19 | No invented prices | Prompt rule + `quote_job` is the only price source | Verified by injection test: refused to invent a free price |

## Gaps, stated rather than hidden

1. Acoustic barge-in (voice cutting the agent off) is not built; interrupt is by key.
2. The caller's number is supplied by the client; a real deployment takes it from telephony.
3. The dispatch board has no authentication.
4. No real SMS, payments or telephony.
5. Web Speech requires Chrome and a network connection.
6. The Copilot-generated PRD still contains one stale line about sessions not being implemented; the correction was sent three times and not applied. The README and this file are the accurate record.
