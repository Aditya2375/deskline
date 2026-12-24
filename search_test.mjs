import { MossClient } from '@moss-js/moss'
import fs from 'node:fs'
const env = Object.fromEntries(fs.readFileSync('/workspace/moss/.env','utf8').trim().split('\n').map(l=>l.split('=')))
const client = new MossClient(env.MOSS_PROJECT_ID, env.MOSS_PROJECT_KEY)
const docs = Array.from({length:60}, (_,i)=>({
  id:`doc-${i}`,
  text:`Policy ${i}: refunds for order type ${i} are handled within ${i%7+2} business days. Escalate to tier ${i%3+1} if the customer is on plan ${['basic','pro','enterprise'][i%3]}.`,
  metadata:{kind:'policy', idx:String(i)}
}))
const t0=Date.now()
const created = await client.createIndex('bench-policies', docs, { modelId:'moss-minilm' })
console.log('create', JSON.stringify(created).slice(0,200), Date.now()-t0, 'ms')
const t1=Date.now()
const loaded = await client.loadIndex('bench-policies')
console.log('load', JSON.stringify(loaded).slice(0,160), Date.now()-t1,'ms')
for (const q of ['refund for enterprise customer','how long do refunds take','escalation tier for pro plan']) {
  const t=performance.now()
  const r = await client.query('bench-policies', q, { topK:3 })
  console.log('query', q, '->', (performance.now()-t).toFixed(2),'ms', 'docs', r.docs.length, 'timeTakenInMs', r.timeTakenInMs)
}
