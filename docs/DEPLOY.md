# Deploy

The app is one Node process with one external dependency (Moss). It needs a host that keeps the process alive, because the dispatch board is server state and the knowledge index is loaded into memory at boot. Serverless platforms that scale to zero per request will lose the board between calls.

## What it needs

- Node 20 or newer.
- Two environment variables: `MOSS_PROJECT_ID`, `MOSS_PROJECT_KEY` (from the Moss portal, Configure → Connect).
- A writable path for `data/state.json` (jobs and customers). Any ephemeral disk works; the file is a demo convenience, not a database.
- About 512 MB RAM: the knowledge index and the embedding model are small.

## Render (free web service)

1. Create the service from a public Git repository; `render.yaml` in this repo describes it (runtime node, `npm start`, health check `/api/meta`).
2. Add the two environment variables in the dashboard. Do not commit them.
3. Deploy. First boot builds the knowledge index (a few seconds) and loads it.
4. Free instances sleep after inactivity. Before a demo, hit `/api/prewarm` to wake the service and warm the connection, so the first caller does not pay the cold start.

## Docker

    docker build -t deskline .
    docker run -p 8787:8787 -e MOSS_PROJECT_ID=... -e MOSS_PROJECT_KEY=... deskline

## Health checks

- `GET /api/meta` — business data and whether the index is loaded.
- `GET /api/board` — current jobs.
- `POST /api/prewarm` — rebuild/load the index and warm the query path.
- `POST /api/reset` — clear jobs and caller memory, for a clean demo.

## Before a live demo

1. `POST /api/prewarm`, wait for `indexReady: true`.
2. `POST /api/reset` so the board starts empty.
3. Send one throwaway turn so the model connection is warm.
4. Then press Start call.
