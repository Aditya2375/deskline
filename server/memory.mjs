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
  ready = true
  return true
}

export async function remember (phone, doc) {
  try {
    await ensureMemory()
    await client.addDocs(CUSTOMERS_INDEX, [{ id: `cust-${phone}`, text: doc.text, metadata: { phone, ...(doc.metadata || {}) } }])
    return true
  } catch (e) { return false }
}

export async function recall (query) {
  try {
    await ensureMemory()
    const r = await client.query(CUSTOMERS_INDEX, query, { topK: 3 })
    return (r.docs || []).filter(d => d.id !== 'seed')
  } catch (e) { return [] }
}
