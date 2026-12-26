# Product Requirements Document (PRD): Deskline

## 1. Executive Summary
Deskline is a high-performance, 24/7 voice-based front desk solution designed for home-service businesses in India (e.g., AC repair, plumbing, electrical). The system leverages the Moss Inference engine to provide low-latency, real-time conversations in Hinglish. It automates the entire customer journey—from initial triage and quoting to real-time scheduling and technician dispatch—while providing a seamless handover to human operators when necessary.

## 2. Problem Statement
Home-service providers in India often struggle with missed calls, high overhead for manual booking, and the complexity of managing schedules across various service zones. Existing automated solutions often suffer from high latency, poor handling of Hinglish (Hindi-English mix), and disconnected data silos between the voice interface and the dispatching logic.

## 3. Goals & Objectives
*   **Low Latency:** Achieve a "warm" Time to First Token (TTFT) of sub-200ms to ensure natural conversation flow.
*   **Hinglish Proficiency:** Provide accurate understanding and response in the native dialect of the target market.
*   **End-to-End Automation:** Automate triage, quoting from a price book, and job booking without human intervention.
*   **Operational Efficiency:** Provide a live dispatch board for real-time visibility into jobs and technician status.
*   **User Control:** Implement a manual interruption mechanism where the caller can stop agent playback immediately by pressing a button or the space bar.

## 4. Target Users / Stakeholders
*   **End Customers:** Homeowners in India seeking immediate repair or maintenance services.
*   **Business Owners:** Service providers looking to capture 100% of lead volume without 24/7 staffing.
*   **Technicians:** Field workers receiving automated dispatches and job details.
*   **Human Agents:** Support staff who receive escalated calls when the AI reaches its depth limit.

## 5. Functional Requirements

### 5.1 Voice Interface (Browser Client)
*   **Speech Handling:** Real-time microphone capture using the Web Speech API for ASR.
*   **Playback:** Sentence-by-sentence streaming reply using `speechSynthesis`.
*   **Manual Interruption:** The caller interrupts by pressing the space bar or a dedicated call button. This stops playback immediately and starts listening. (Note: No Voice Activity Detection is used; the microphone remains closed while the agent speaks).
*   **Latency Strip:** A UI component displaying real-time metrics for ASR, retrieval, first token, and total turn time.
*   **Fallbacks:** Support for text-based input and a scripted replay of recorded calls to drive the pipeline for testing/demo purposes.

### 5.2 Agent Server (Node.js)
*   **In-Process Retrieval:** Load the knowledge index into the process at boot for sub-10ms semantic search.
*   **Session Management:** Open a Moss session per live call to maintain context.
*   **Prompt Assembly:** Build prompts with a stable prefix to optimize prompt caching.
*   **Tool Execution:** Orchestrate function calls against local state and feed results back into the same turn (up to four steps).

### 5.3 Dispatch Board
*   **Real-Time View:** Display services, zones, technicians, slots, and active jobs.
*   **Data Sync:** Poll the server JSON endpoint every 3 seconds to update the board.

## 6. Non-Functional Requirements
*   **Performance:** Sub-10ms semantic search; sub-200ms TTFT on warm connections.
*   **Reliability:** Handle ASR unavailability, model errors, and out-of-zone callers gracefully.
*   **Scalability:** Support concurrent calls via Moss session management.
*   **Simplicity:** Zero build-step frontend; single external dependency (Moss).

## 7. System Architecture Overview
The system consists of a **Single static HTML page with plain JavaScript** frontend that communicates with a **Node.js Agent Server**. The server utilizes the **Moss SDK** for both in-process retrieval and LLM inference. 

**Why Moss?**
Moss is selected specifically because it allows the Knowledge Index to be loaded directly into the server process. This enables semantic retrieval and inference to happen within the same ecosystem, eliminating the "second network hop" typically required by external vector databases and reducing total turn latency.

## 8. Tech Stack
*   **Frontend:** One static HTML file, plain JavaScript, Web Speech API, `speechSynthesis`, Server-Sent Events (SSE) for streamed turns, and 3-second polling for the dispatch board.
*   **Backend:** Node.js.
*   **AI/Inference:** Moss Inference (Fastlane-1 model), Moss SDK.
*   **Data/State:** In-memory state with JSON seed, Moss Indexes (`deskline-knowledge`, `deskline-customers`).

## 9. Data Requirements
*   **Deskline Knowledge Index:** Contains price books, service catalogs, coverage zones, and business policies. Loaded at boot.
*   **Deskline Customer Index:** Persistent memory across calls; stores one document per phone number.
*   **In-Memory State:** Tracks live technicians, available slots, and active jobs.

## 10. API Specifications (Tool Signatures)
*   `prepare_visit(service_id, pincode, day, window)`: Returns price and up to 8 open slots.
*   `check_availability(service_id, pincode, day, window)`: Checks specific slot availability.
*   `quote_job(service_id, pincode, urgency)`: Generates a price quote.
*   `book_job(phone, name, address, service_id, pincode, day, start, tech_id)`: Idempotent on phone + slot; rejects unavailable slots.
*   `reschedule_job(job_id, day, start)`: Updates existing job timing.
*   `dispatch_technician(job_id)`: Assigns a technician to a job.
*   `lookup_customer(phone)`: Retrieves customer history from the Moss index.
*   `escalate_to_human(reason, summary)`: Hands over the call to a human operator.

## 11. Security Requirements
*   **Authentication:** There is **no authentication** on the dispatch board for this demo version.
*   **Idempotency:** The `book_job` tool ensures no duplicate bookings for the same caller and slot.

## 12. Deployment & Infrastructure
*   **Prewarming:** The server executes a prewarming routine at boot to eliminate the ~1.3s cold-start delay.
*   **Session Lifecycle:** Each live call opens a Moss session; transcript turns are added as they arrive, the session is queried for earlier-in-context recall (measured 7.8 ms), and the session closes after five idle minutes.

## 13. Success Metrics (Measured Latency)

| Metric | p50 (ms) | p95 (ms) |
| :--- | :--- | :--- |
| In-process Retrieval | 5.1 - 7.2 | 7.9 |
| Context Recall (Moss Session) | 7.8 | - |
| Time to First Token (TTFT) | 91 - 128 | 95 - 177 |
| Whole Answer (No Tools) | 191 | - |
| Whole Turn (One Tool Round) | 806 | - |
| Cold First Call | ~1,300 | - |

## 14. Timeline & Milestones
*   **Phase 1:** Knowledge Index preparation and Node.js server setup with Moss SDK.
*   **Phase 2:** Development of the single-page HTML frontend and Web Speech integration.
*   **Phase 3:** Implementation of tool logic and in-memory state management.
*   **Phase 4:** Integration of Moss sessions and latency optimization.
*   **Phase 5:** Final demo testing with scripted replays and live Hinglish testing.

## 15. Open Questions & Risks
*   **ASR Accuracy:** Performance of Web Speech API in noisy environments or with heavy regional accents.
*   **Credit Exhaustion:** Handling service interruptions if Moss Inference credits are depleted.
*   **Concurrency:** Testing the limits of in-process retrieval under high concurrent call volumes.
