// Measures what the UI claims: retrieval per turn, first token, full turn.
// Usage: node bench/turn.mjs [baseUrl] [iterations]
const BASE = process.argv[2] || 'http://localhost:8787'
const N = Number(process.argv[3] || 6)

const CLASSES = {
  'no-tool': 'What is your warranty policy for gas refills?',
  'tool': 'AC service chahiye kal shaam, pincode 560038, kitna charge hai?'
}

async function oneTurn (text) {
  const t0 = performance.now()
  const res = await fetch(`${BASE}/api/turn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, caller: '+918010187326', cache: 'off' })
  })
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  const m = { retrieval: null, ttft: null, total: null, tools: 0 }
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const raw = buf.slice(0, i).trim(); buf = buf.slice(i + 2)
      if (!raw.startsWith('data:')) continue
      let ev; try { ev = JSON.parse(raw.slice(5).trim()) } catch { continue }
      if (ev.type === 'retrieval') m.retrieval = ev.ms
      if (ev.type === 'tool') m.tools++
      if (ev.type === 'latency') m.ttft = ev.ttft
      if (ev.type === 'final') m.total = +(performance.now() - t0).toFixed(1)
    }
  }
  return m
}

const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]
}

await fetch(`${BASE}/api/prewarm`).catch(() => {})
await oneTurn('warmup turn, ignore')

for (const [name, text] of Object.entries(CLASSES)) {
  const rows = []
  for (let i = 0; i < N; i++) rows.push(await oneTurn(text))
  const pick = (k) => rows.map(r => r[k]).filter(v => typeof v === 'number')
  const ttft = pick('ttft'); const ret = pick('retrieval'); const tot = pick('total')
  console.log(JSON.stringify({
    class: name,
    n: rows.length,
    retrieval_p50: pct(ret, 50), retrieval_p95: pct(ret, 95),
    ttft_p50: pct(ttft, 50), ttft_p95: pct(ttft, 95),
    total_p50: pct(tot, 50), total_p95: pct(tot, 95),
    tool_rounds_avg: +(rows.reduce((a, r) => a + r.tools, 0) / rows.length).toFixed(1)
  }))
}
