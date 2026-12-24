import { streamTurn } from './moss.mjs'
import { toolDefs, runTool } from './tools.mjs'
import { business, services, policy } from './state.mjs'

const INSTRUCTIONS = `You are the phone receptionist for ${business.name}, a home-services business in ${business.city} (AC, refrigeration, washing machine, plumbing, electrical). You answer in the caller's language: Hinglish if they speak Hinglish, English if English.

Rules:
- Keep replies short enough to speak: one or two sentences, then a question if you need one.
- Never invent a price, a slot or a coverage claim. Use quote_job and check_availability.
- Collect: what is broken, which area (pincode), when they want it. Do not ask for anything you already know from lookup_customer.
- Book only after the caller agrees to a specific slot you offered.
- If the caller is angry, asks for a person, or the job is out of scope, call escalate_to_human.
- Never say you are an AI unless asked; if asked, say you are the assistant for ${business.name}.
- Today is ${new Date().toISOString().slice(0, 10)}.

Services: ${services.map(s => `${s.id} (${s.name}, from Rs ${s.base_price})`).join('; ')}.
Policy: ${policy.join(' ')}`

export async function runTurn ({ input, onEvent }) {
  const box = { ttft: null }
  let steps = 0
  let items = [...input]
  let spoken = ''
  while (steps++ < 4) {
    const toolItems = []
    for await (const ev of streamTurn({ instructions: INSTRUCTIONS, input: items, tools: toolDefs, ttftBox: box })) {
      if (ev.type === 'delta') { spoken += ev.text; onEvent({ type: 'delta', text: ev.text }) }
      else if (ev.type === 'tool') toolItems.push(ev.item)
    }
    if (!toolItems.length) break
    items = [...items, ...toolItems]
    for (const call of toolItems) {
      let args = {}
      try { args = JSON.parse(call.arguments || '{}') } catch {}
      const result = runTool(call.name, args)
      onEvent({ type: 'tool', name: call.name, args, result })
      items.push({ type: 'function_call_output', call_id: call.call_id, output: JSON.stringify(result) })
    }
  }
  onEvent({ type: 'latency', ttft: box.ttft })
  return { text: spoken, ttft: box.ttft }
}
