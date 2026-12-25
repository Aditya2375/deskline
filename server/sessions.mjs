import { client } from './moss.mjs'

// One Moss session per live call: transcript turns indexed in-process as they arrive,
// so a long call can recall an earlier detail without replaying the whole transcript.
const sessions = new Map() // caller -> { session, lastUsed, turns }

const IDLE_MS = 5 * 60 * 1000

export async function sessionFor (caller) {
  const key = caller || 'anon'
  const now = Date.now()
  let entry = sessions.get(key)
  if (entry && now - entry.lastUsed > IDLE_MS) { await closeSession(key); entry = null }
  if (!entry) {
    const session = await client.session(`call-${String(key).replace(/[^a-zA-Z0-9]/g, '')}`)
    entry = { session, lastUsed: now, turns: 0 }
    sessions.set(key, entry)
  }
  entry.lastUsed = now
  return entry
}

export async function addTurn (caller, who, text) {
  try {
    const entry = await sessionFor(caller)
    entry.turns += 1
    await entry.session.addDocs([{ id: `t${entry.turns}`, text: `${who}: ${text}`.slice(0, 600) }])
  } catch {}
}

export async function recallFromCall (caller, query, topK = 2) {
  try {
    const entry = sessions.get(caller || 'anon')
    if (!entry || entry.turns < 2) return { docs: [], ms: 0 }
    const t0 = performance.now()
    const r = await entry.session.query(query, { topK })
    return { docs: (r.docs || []).map(d => d.text), ms: +(performance.now() - t0).toFixed(2) }
  } catch { return { docs: [], ms: 0 } }
}

export async function closeSession (caller) {
  const key = caller || 'anon'
  const entry = sessions.get(key)
  if (!entry) return false
  try { await entry.session.close() } catch {}
  sessions.delete(key)
  return true
}

export function openSessions () { return [...sessions.keys()] }
