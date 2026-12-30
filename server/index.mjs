import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { ensureIndex, indexStatus, PROJECT_ID, search } from './moss.mjs'
import { runTurn } from './agent.mjs'
import { board, services, zones, policy, business, resetState } from './state.mjs'
import { resetMemory } from './memory.mjs'

const PORT = process.env.PORT || 8787
const hits = new Map()
function rateLimited (ip) {
  const now = Date.now()
  const windowStart = now - 60_000
  if (hits.size > 5000) hits.clear()
  const list = (hits.get(ip) || []).filter(t => t > windowStart)
  list.push(now)
  hits.set(ip, list)
  return list.length > 20
}
const ROOT = new URL('../public/', import.meta.url).pathname

function seedDocs () {
  const docs = []
  for (const s of services) docs.push({ id: `svc-${s.id}`, text: `${s.name}. Service id ${s.id}. Base price Rs ${s.base_price}. Typical duration ${s.duration_min} minutes. Skill required: ${s.skill}.`, metadata: { kind: 'service', id: s.id } })
  policy.forEach((p, i) => docs.push({ id: `policy-${i}`, text: p, metadata: { kind: 'policy' } }))
  for (const z of zones) docs.push({ id: `zone-${z.id}`, text: `Coverage area ${z.name}, pincodes ${z.pincodes.join(', ')}.`, metadata: { kind: 'zone', id: z.id } })
  docs.push({ id: 'biz', text: `${business.name}, ${business.city}. Open ${business.hours}. Phone ${business.phone}.`, metadata: { kind: 'business' } })
  return docs
}

export async function resetDemo () {
  const cleared = resetState()
  await resetMemory()
  return { reset: true, jobsCleared: cleared }
}

export async function prewarm () {
  const ms = await ensureIndex(seedDocs())
  // Warm the embedding path too, so the first real caller does not pay for it.
  await search('warmup query', 1).catch(() => {})
  return { indexReady: indexStatus(), ms }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`)
  if (url.pathname === '/api/prewarm') {
    try { const r = await prewarm(); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(r)) }
    catch (e) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: e.message })) }
    return
  }
  if (url.pathname === '/api/reset' && req.method === 'POST') {
    // Destructive: require the token when one is configured, and never accept a cross-site POST.
    const token = process.env.RESET_TOKEN
    if (token && req.headers['x-reset-token'] !== token) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'forbidden' })); return }
    const origin = req.headers.origin
    if (origin) {
      const host = req.headers.host
      let originHost = ''
      try { originHost = new URL(origin).host } catch {}
      if (originHost !== host) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'cross_origin_blocked' })); return }
    }
    try { const r = await resetDemo(); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(r)) }
    catch (e) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: e.message })) }
    return
  }
  if (url.pathname === '/api/board') {
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(board())); return
  }
  if (url.pathname === '/api/meta') {
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ business, services, zones, indexReady: indexStatus() })); return
  }
  if (url.pathname === '/api/turn' && req.method === 'POST') {
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown'
    if (rateLimited(ip)) { res.writeHead(429, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'rate_limited' })); return }
    let body = ''
    for await (const c of req) body += c
    let payload; try { payload = JSON.parse(body) } catch { payload = {} }
    const text = (payload.text || '').toString().slice(0, 1000)
    const history = Array.isArray(payload.history) ? payload.history.slice(-8) : []
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
    const send = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`)
    const input = [...history.map(h => ({ role: h.role, content: h.content })), { role: 'user', content: text }]
    const caller = (payload.caller || '').toString().slice(0, 20)
    // A hosted instance can be woken by a request before its boot-time load finished. Never answer
    // a call with an unloaded index: retrieval would silently come back empty.
    if (!indexStatus()) { try { await prewarm() } catch (e) {} }
    try {
      const out = await runTurn({ input, onEvent: send, caller, cache: payload.cache === 'off' ? 'off' : 'on' })
      send({ type: 'final', text: out.text, ttft: out.ttft })
    } catch (e) { send({ type: 'error', message: e.message }) }
    res.end(); return
  }
  const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, ''))
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return }
    const ext = path.extname(file)
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4', '.webm': 'video/webm', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8' }
  const type = types[ext] || 'application/octet-stream'
    res.writeHead(200, { 'Content-Type': type }); res.end(data)
  })
})

if (process.argv.includes('--serve')) {
  server.listen(PORT, () => {
    console.log(`deskline on :${PORT} project ${PROJECT_ID.slice(0, 8)}`)
    // Load the index into this process at boot; the first caller should never pay for it.
    prewarm().catch(() => {})
  })
}
