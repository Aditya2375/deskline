# Product Requirements Document (PRD): Deskline Voice AI

## 1. Executive Summary
Deskline is a high-performance, 24/7 voice-based front desk solution designed specifically for home-service businesses in India (e.g., AC repair, plumbing, electrical). By leveraging the Moss Inference engine and a specialized Hinglish-capable LLM, Deskline automates the entire customer intake funnel—from initial triage and quoting to real-time scheduling and technician dispatching. The system is optimized for extreme low latency to ensure natural, human-like conversations.

## 2. Problem Statement
Home-service businesses in India often struggle with missed calls after hours, high overhead for human receptionists, and the complexity of managing bookings across various service zones. Existing automated solutions (IVRs) are often rigid and fail to handle the nuances of "Hinglish" (Hindi-English code-switching), leading to poor customer experiences and lost revenue.

## 3. Goals & Objectives
*   **Natural Interaction:** Provide a seamless voice interface that supports Hinglish and lets the caller cut the agent off at any moment, by pressing space or the call button.
*   **Extreme Low Latency:** Achieve a sub-200ms Time to First Token (TTFT) to maintain conversational flow.
*   **End-to-End Automation:** Automate quoting, booking, and dispatching using real-time business data.
*   **Operational Efficiency:** Reduce the need for human intervention while providing a clear escalation path when necessary.

## 4. Target Users / Stakeholders
*   **Callers:** Customers in India seeking home services.
*   **Business Owners:** Service providers (AC, Plumbing, etc.) looking to automate their front desk.
*   **Dispatchers:** Staff monitoring the live dispatch board to oversee technician movements.

## 5. Functional Requirements

### 5.1 Voice Interface (Browser Client)
*   **Mic Capture & ASR:** Real-time audio capture using Web Speech API for transcription.
*   **Streaming Playback:** Audio responses must be played back sentence-by-sentence to minimize perceived latency.
*   **Interrupt Support:** Pressing space or the call button stops playback immediately and starts listening, so the caller is never talked over. Interrupt is a key or a tap, not voice activity detection: the microphone stays closed while the agent speaks, which keeps the demo reliable in a noisy room.
*   **Latency Strip:** A UI component displaying real-time metrics: ASR latency, Retrieval time, First Token (TTFT), and Total Turn time.
*   **Fallbacks:** 
    *   Manual text input for silent environments.
    *   Scripted replay of recorded calls to drive the pipeline for testing/demo purposes.

### 5.2 Agent Logic (Node.js Server)
*   **In-Process Retrieval:** Load the knowledge index into the server process at boot to eliminate external database round-trips.
*   **Prompt Assembly:** Construct prompts with a stable prefix to maximize Moss prompt cache efficiency.
*   **Tool Execution:** Orchestrate multi-step tool calls (up to four steps per turn) to resolve complex queries.
*   **State Management:** Maintain a live in-memory state of technicians, slots, and jobs.

### 5.3 Dispatch Board
*   **Live Updates:** Real-time visualization of technician status and job bookings.
*   **No Authentication:** For the purpose of this demo, the dispatch board is publicly accessible without a login.

## 6. Non-Functional Requirements

### 6.1 Performance & Latency
The system must adhere to the following measured latency targets:
| Metric | p50 (Median) | p95 |
| :--- | :--- | :--- |
| **In-Process Retrieval** | 5.1 - 7.2 ms | 7.9 ms |
| **First Token (TTFT)** | 91 - 92 ms | 95 - 177 ms |
| **Whole Answer (No Tools)** | 191 ms | - |
| **Whole Turn (1 Tool Round)** | 806 ms | - |
| **Cold Start (First Call)** | ~1.3 s | (Mitigated via prewarming) |

*   **Warm Connection:** Sub-200ms TTFT target.
*   **Semantic Search:** Sub-10ms target.

### 6.2 Reliability
*   **Idempotency:** The `book_job` tool must be idempotent based on the caller's phone number and the selected time slot.
*   **Prewarming:** The server must execute a prewarming routine at boot to eliminate cold-start latency.

## 7. System Architecture Overview
The architecture follows a streamlined path to minimize network hops:
1.  **Browser Client:** Handles ASR and UI.
2.  **Agent Server (Node.js):** Acts as the orchestrator. It holds the Moss indexes in-process.
3.  **Moss Inference API:** Used for reasoning and tool selection via the `fastlane-1` model.
4.  **In-Memory State:** Stores the current business state (slots, jobs) seeded from JSON.

## 8. Tech Stack
*   **Frontend:** React, Tailwind CSS, Web Speech API, Web Audio API.
*   **Backend:** Node.js.
*   **AI/Inference:** Moss Inference (`fastlane-1` model), Moss SDK.
*   **Data/Index:** Moss Index (In-process).
*   **Communication:** WebSockets (for live board updates and audio streaming).

## 9. Why Moss?
Moss is specifically chosen because it allows for **in-process retrieval** on a loaded index with the inference engine running beside it. This architectural choice eliminates:
1.  **The Second Network Hop:** No need to call an external vector database.
2.  **Separate Vector DB Management:** Retrieval and inference are unified, reducing complexity and latency.

## 10. Data Requirements
*   **`deskline-knowledge` Index:** Contains the price book, service list, coverage zones (pincodes), and business policies. Loaded at boot.
*   **`deskline-customers` Index:** Persistent memory storing one document per phone number (caller history).
*   **In-Memory State:** Seeded from a JSON file containing initial technician data and available slots.

## 11. API Specifications (Tool Signatures)
The agent utilizes the following local tools:
*   `prepare_visit(service_id, pincode, day, window)`: Returns price and up to 8 open slots.
*   `check_availability(service_id, pincode, day, window)`: Checks if a specific slot is free.
*   `quote_job(service_id, pincode, urgency)`: Provides a price estimate.
*   `book_job(phone, name, address, service_id, pincode, day, start, tech_id)`: Idempotent on phone + slot; rejects unoffered slots.
*   `reschedule_job(job_id, day, start)`: Updates an existing booking.
*   `dispatch_technician(job_id)`: Marks a job as dispatched on the board.
*   `lookup_customer(phone)`: Retrieves customer history from the memory index.
*   `escalate_to_human(reason, summary)`: Hands over the call when the AI is out of depth.

## 12. Security Requirements
*   **Authentication:** There is **no authentication** on the dispatch board for this demo.
*   **Data Protection:** Customer phone numbers and addresses are stored in the `deskline-customers` index for memory purposes.
*   **Session Management:** Concurrent Moss sessions are **not** implemented in this version.

## 13. Success Metrics
*   **TTFT:** p50 < 100ms.
*   **Retrieval Speed:** p50 < 8ms.
*   **Booking Accuracy:** 100% adherence to the price book and slot availability.
*   **User Experience:** Successful handling of Hinglish phrases without fallback to English-only prompts.

## 14. Timeline & Milestones
*   **Phase 1:** Core Voice Pipeline (ASR -> Moss -> TTS) with Hinglish support.
*   **Phase 2:** In-process index integration and tool implementation (`prepare_visit`, `book_job`).
*   **Phase 3:** Live Dispatch Board and Latency Strip UI.
*   **Phase 4:** Prewarming optimization and final latency benchmarking.

## 15. Open Questions & Risks
*   **ASR Accuracy:** Performance of Web Speech API in noisy Indian environments or with heavy accents.
*   **Hinglish Nuance:** Ensuring the LLM correctly interprets specific local service terminology.
*   **Credit Exhaustion:** Handling graceful degradation if Moss Inference credits are depleted.