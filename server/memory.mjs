import { client, PROJECT_ID } from './moss.mjs'

export const CUSTOMERS_INDEX = 'deskline-customers'
let ready = false

export async function ensureMemory () {
  if (ready) return true
  const list = await client.listIndexes().catch(() => [])
  const exists = (list || []).some(i => (i.name || i.indexName) === CUSTOMERS_INDEX)
  if (!exists) {
    await client.createIndex(CUSTOMERS_INDEX, [{ id: 'seed', text: 'Deskline customer memory index.', metadata: { kind: 'seed' } }], { modelId: 'moss-minilm' })
    for (let i = 0; i < 40; i++) {
      const st = await client.getJobStatus && null
      await new Promise(r => setTimeout(r, 400))
      const l2 = await client.listIndexes().catch(() => [])
      if ((l2 || []).some(x => (x.name || x.indexName) === CUSTOMERS_INDEX)) break
    }
  }
  try { await client.loadIndex(CUSTOMERS_INDEX) } catch (e) {}
  ready = true
  return true
}

const local = new Map() // fast path for the process that wrote the record

export async function remember (phone, doc) {
  local.set(phone, doc.text)
  try {
    await ensureMemory()
    await client.addDocs(CUSTOMERS_INDEX, [{ id: `cust-${phone}`, text: doc.text, metadata: { phone, ...(doc.metadata || {}) } }])
    return true
  } catch (e) { return false }
}

export async function recall (query, opts = {}) {
  if (opts.phone && local.has(opts.phone)) return [{ id: `cust-${opts.phone}`, text: local.get(opts.phone) }]
  try {
    await ensureMemory()
    const options = { topK: 3 }
    if (opts.phone) options.filter = { phone: { $eq: opts.phone } }
    const r = await client.query(CUSTOMERS_INDEX, query, options)
    return (r.docs || []).filter(d => d.id !== 'seed')
  } catch (e) {
    try {
      const r2 = await client.query(CUSTOMERS_INDEX, query, { topK: 3 })
      return (r2.docs || []).filter(d => d.id !== 'seed')
    } catch { return [] }
  }
}

export async function resetMemory () {
  try {
    const docs = await client.getDocs(CUSTOMERS_INDEX, { limit: 100 })
    const ids = (docs || []).map(d => d.id).filter(id => id !== 'seed')
    if (ids.length) await client.deleteDocs(CUSTOMERS_INDEX, ids)
    local.clear()
    return ids.length
  } catch { local.clear(); return 0 }
}
