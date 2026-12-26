# Final submission pack — what goes in each field

The HiDevs submission form asks for nine fields. This is the exact copy for each, ready to paste, with the evidence behind every number.

## Participation type

Individual (solo entry; team name "Do You Care" if a team-name field is present).

## Project title

Deskline — a 24/7 voice front desk for home-services businesses

## Track

Voice AI

## GitHub repository

`https://github.com/Aditya2375/deskline` (MIT, README a stranger can run, smoke test included)

## Working demo / deployed link

`<live URL>` — press Start call, or Replay demo call if the room's mic is unreliable.

## Architecture / PRD URL

`docs/PRD-copilot.md` in the repo (the round-1 document), with `docs/ARCHITECTURE.md` as the longer version.

## Demo video URL

`<unlisted YouTube link>` — 3-5 minutes, scripted from `docs/DEMO-SCRIPT.md`.

## Solution summary (include measured latency / TTFT)

> Deskline answers the call a home-services business misses at 9pm. A caller speaks in Hinglish; the agent triages the problem, quotes from the shop's own price book, offers real slots, books the job and puts it on a dispatch board, then recognises the same caller next time without being told anything.
>
> Built on Moss Inference. The knowledge index is loaded into the server process at boot, so retrieval is an in-process query, not a network call to a vector database; inference runs on the same machines as that index, so a turn has one network hop instead of three. A second Moss index holds one document per caller for memory across calls, and each live call runs in its own Moss session for earlier-in-call recall.
>
> Measured on the deployed build, reply cache disabled, warm connection, ten turns per class: time to first token p50 102-106 ms and p95 140-161 ms; in-process retrieval p50 4.7-6.4 ms and p95 5.1-8.2 ms; a full answer with no tool call p50 184 ms; a turn that prices and books p50 869 ms. The cold first call after idle is about 1.3 s, which is why the server prewarms at boot and the UI shows whether the connection is warm.
>
> Seven tools do real work: prepare_visit, check_availability, quote_job, book_job (idempotent on caller and slot), reschedule_job, dispatch_technician, lookup_customer, escalate_to_human. Prices and slots only ever come from a tool, never from the model, and an off-hours or out-of-zone request is refused with alternatives rather than invented. The browser client shows four separate numbers per turn (ASR, retrieval, first token, total) because the judge should see which part is the 200 ms.

## Checklist before pressing submit

- [ ] Repo is public, MIT licence visible, README renders with the screenshot.
- [ ] `npm test` passes from a clean clone (13 checks).
- [ ] Live link loads, index shows loaded, one call books a job.
- [ ] Video is unlisted on YouTube and plays.
- [ ] No secrets in the repo: `.env` gitignored, `.env.example` has placeholders only.
- [ ] Aditya has seen the final form and the video before anything is submitted.

## Things not to claim

- Acoustic barge-in (interrupt is by key).
- Authentication on the dispatch board.
- Real telephony, SMS or payments.
- A prize figure: the organiser states the pool differently in two places.
