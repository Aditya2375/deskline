import fs from 'node:fs'
import { MossClient } from '@moss-js/moss'

// Local runs read .env; hosted runs get the same two values as environment variables.
function readEnv () {
  const out = {}
  try {
    const text = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
    for (const line of text.split('\n')) {
      const i = line.indexOf('=')
      if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
  } catch {}
  for (const key of ['MOSS_PROJECT_ID', 'MOSS_PROJECT_KEY']) {
    if (!out[key] && process.env[key]) out[key] = process.env[key]
  }
  return out
}
const env = readEnv()
export const PROJECT_ID = env.MOSS_PROJECT_ID
export const PROJECT_KEY = env.MOSS_PROJECT_KEY
export const TOKEN = `${PROJECT_ID}:${PROJECT_KEY}`
export const INDEX = 'deskline-knowledge'
const API = 'https://inference.moss.dev/v1'

export const client = new MossClient(PROJECT_ID, PROJECT_KEY)

let indexReady = false
export function indexStatus () { return indexReady }

async function waitJob (jobId) {
  for (let i = 0; i < 120; i++) {
    const st = await client.getJobStatus(jobId)
    const phase = (st?.status || st?.phase || '').toString().toLowerCase()
    if (['completed', 'done', 'succeeded', 'ready'].includes(phase)) return st
    if (['failed', 'error', 'cancelled'].includes(phase)) throw new Error(`index job ${phase}: ${JSON.stringify(st).slice(0,200)}`)
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error('index job timed out')
}

export async function ensureIndex (docs) {
  const t0 = performance.now()
  const list = await client.listIndexes()
  const exists = (list || []).some(i => (i.name || i.indexName) === INDEX)
  if (!exists) {
    const job = await client.createIndex(INDEX, docs, { modelId: 'moss-minilm' })
    if (job?.jobId) await waitJob(job.jobId)
  }
  await client.loadIndex(INDEX)
  indexReady = true
  return Math.round(performance.now() - t0)
}

export async function search (query, topK = 4) {
  const t0 = performance.now()
  const res = await client.query(INDEX, query, { topK })
  return { docs: res.docs || [], ms: +(performance.now() - t0).toFixed(2) }
}

export async function openSession (name) {
  return await client.session(name)
}

// Streamed Responses call. Yields {type:'delta'|'tool'|'done', ...}
export async function * streamTurn ({ instructions, input, tools, ttftBox, cache = 'on' }) {
  const t0 = performance.now()
  const res = await fetch(`${API}/responses`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', ...(cache === 'off' ? { 'X-Moss-Cache': 'off' } : {}) },
    body: JSON.stringify({ model: 'moss/fastlane-1', stream: true, instructions, input, tools })
  })
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '')
    throw new Error(`moss ${res.status}: ${text.slice(0, 300)}`)
  }
  const decoder = new TextDecoder()
  let buf = ''
  let firstTokenAt = null
  const items = []
  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true })
    let idx
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1)
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') continue
      let ev; try { ev = JSON.parse(data) } catch { continue }
      if (ev.type === 'response.output_text.delta') {
        if (firstTokenAt === null) { firstTokenAt = performance.now(); if (ttftBox) ttftBox.ttft = +(firstTokenAt - t0).toFixed(1) }
        yield { type: 'delta', text: ev.delta }
      } else if (ev.type === 'response.output_item.done' && ev.item?.type === 'function_call') {
        items.push(ev.item)
      } else if (ev.type === 'response.completed') {
        if (ttftBox && ttftBox.ttft == null) ttftBox.ttft = +(performance.now() - t0).toFixed(1)
      }
    }
  }
  for (const item of items) yield { type: 'tool', item }
  yield { type: 'done', ms: +(performance.now() - t0).toFixed(1) }
}
