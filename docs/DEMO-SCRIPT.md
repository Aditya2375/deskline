# Demo script — 5 minutes, live, in front of judges

The rule for this demo: never let the audience watch a loading spinner. Everything is prewarmed before you start, and every claim is on screen as a number.

## Before you speak (30 seconds, while the room settles)

1. Open the live link. Let the header read **index: loaded**.
2. Press **Reset** so the board is empty.
3. Send one throwaway line ("test") and let it finish. That warms the model connection. Clear it with **Reset** again.
4. Check the mic: press **Start call**, say "testing", and confirm a transcript appears. If it does not, switch to the text box and do not apologise for it; the text box is a feature, not a failure.

## Minute 0:00 — the problem, in one breath

"An AC repair shop gets a call at 9pm. The owner is under a sink. Nobody picks up, and the customer calls the next number on the list. That is not a support problem, it is lost revenue."

Point at the dispatch board: "This is the shop's board. Right now it is empty."

## Minute 0:30 — the call

Press **Start call** and say, in Hinglish:

> "Hi, mera AC kal se cooling nahi kar raha. Indiranagar, pincode 560038. Kal shaam ko koi aa sakta hai?"

While it answers, point at the latency strip and say the numbers as they appear:

- "That number is retrieval: five to seven milliseconds, because the index is inside the server process."
- "That one is first token: about ninety milliseconds, because the model runs beside the index."
- "Nothing on this screen is a mock. The price is coming from the shop's own price book, and you can see which lines it used."

## Minute 1:30 — the action

The agent offers slots. Pick one:

> "Haan, kal shaam 6 baje theek hai. Naam Aditya, 12th Main."

Watch the board: "There it is. A real job, with the technician, the slot and the price. The model did not write that; a tool did, and the board is reading the same state."

## Minute 2:30 — the memory

Press **Replay demo call** or, better, call again from the same number:

> "Hi, mera fridge bhi kharab ho gaya hai."

"That is a different call and a different problem, and it knew who I was, which technician came last time, and where I live. That is a second Moss index, written at booking and read at the start of the next call."

## Minute 3:15 — the honesty section

This is the part that separates a demo from a pitch.

- "The cold first call is about 1.3 seconds. That is why the server prewarms at boot and I warmed it before I started talking. The 90 milliseconds is the warm number, and the UI tells you which one you are looking at."
- "Ask it for a free service, or a 3am slot." (Let a judge try. It refuses both, because price and slot only ever come from tools.)
- "The caller's number is supplied by the client in this build, and the board has no auth. Both are in the README, because a demo that hides its edges is not worth trusting."

## Minute 4:00 — why Moss

"Every voice agent pays the same three hops: speech to text, then a retrieval call to a vector database, then a model call to a different vendor. Moss removes two of them. Retrieval is a function call on an index that lives in my process, and inference runs on the same machines, so the only network hop per turn is the model call itself. That is the whole reason this can answer in ninety milliseconds instead of a second."

## Minute 4:30 — close

"This is one shop, one price book, one board. The same pattern is every home-services business in the country that cannot afford a receptionist, and the wedge is the missed-call log they already have."

## If something breaks

| What happened | What you do |
| Mic does not work | Type the same line into the box, say "the voice layer is Web Speech in this build, the agent is the same" |
| Model slow or erroring | Press **Replay demo call**; it drives the same pipeline from the script |
| Index not loaded | Press Reset, then reload the page; the header tells you when it is ready |
| No network | Do not demo the live link; walk the architecture slide and the recorded video |

## What not to say

- Do not quote the prize pool; the organiser states it differently in two places.
- Do not claim acoustic barge-in; interrupt is by space or the button.
- Do not claim authentication on the board.
