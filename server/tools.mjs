import { services, policy, zoneFor, slotsFor, quote, book, reschedule, dispatch, board, customer, technicians as techniciansRef } from './state.mjs'
import { remember, recall } from './memory.mjs'

export const toolDefs = [
  { type: 'function', name: 'prepare_visit', description: 'One call for the common case: price AND open slots for a service in an area. Use this first instead of separate quote and availability calls.', parameters: { type: 'object', properties: { service_id: { type: 'string' }, pincode: { type: 'string' }, day: { type: 'string', enum: ['today', 'tomorrow'] }, window: { type: 'string', enum: ['morning', 'afternoon', 'evening', 'any'] } }, required: ['service_id', 'pincode'] } },
  { type: 'function', name: 'check_availability', description: 'List bookable slots for a service in a zone on a day.', parameters: { type: 'object', properties: { service_id: { type: 'string' }, pincode: { type: 'string' }, day: { type: 'string', enum: ['today', 'tomorrow'] }, window: { type: 'string', enum: ['morning', 'afternoon', 'evening', 'any'] } }, required: ['service_id', 'pincode', 'day'] } },
  { type: 'function', name: 'quote_job', description: 'Price a job from the price book. Always use this instead of inventing a price.', parameters: { type: 'object', properties: { service_id: { type: 'string' }, pincode: { type: 'string' }, urgency: { type: 'string', enum: ['same_day', 'scheduled'] } }, required: ['service_id', 'pincode'] } },
  { type: 'function', name: 'book_job', description: 'Book a job for a caller. Requires a slot the caller agreed to.', parameters: { type: 'object', properties: { phone: { type: 'string' }, name: { type: 'string' }, address: { type: 'string' }, service_id: { type: 'string' }, pincode: { type: 'string' }, day: { type: 'string' }, start: { type: 'string' }, tech_id: { type: 'string' } }, required: ['phone', 'service_id', 'pincode', 'day', 'start', 'tech_id'] } },
  { type: 'function', name: 'reschedule_job', description: 'Move an existing job to another slot. Pass the caller phone if you do not have the job id.', parameters: { type: 'object', properties: { job_id: { type: 'string' }, phone: { type: 'string' }, day: { type: 'string' }, start: { type: 'string' } }, required: ['day', 'start'] } },
  { type: 'function', name: 'dispatch_technician', description: 'Mark a booked job as dispatched to its technician.', parameters: { type: 'object', properties: { job_id: { type: 'string' }, phone: { type: 'string' } }, required: [] } },
  { type: 'function', name: 'lookup_customer', description: 'Recall what we know about a caller from earlier calls.', parameters: { type: 'object', properties: { phone: { type: 'string' } }, required: ['phone'] } },
  { type: 'function', name: 'escalate_to_human', description: 'Hand the caller to a person with a short summary.', parameters: { type: 'object', properties: { reason: { type: 'string' }, summary: { type: 'string' } }, required: ['reason', 'summary'] } }
]

export async function runTool (name, args) {
  switch (name) {
    case 'prepare_visit': {
      const zone = zoneFor(args.pincode)
      if (!zone) return { error: 'out_of_zone', covered: ['560038', '560066', '560041'] }
      const q = quote({ serviceId: args.service_id, zoneId: zone.id, urgency: (args.day === 'today') ? 'same_day' : 'scheduled' })
      if (!q) return { error: 'unknown_service', services: services.map(s => ({ id: s.id, name: s.name })) }
      return { zone: zone.name, price: q.total, price_lines: q.lines, slots: slotsFor({ serviceId: args.service_id, zoneId: zone.id, day: args.day || 'tomorrow', window: args.window || 'any' }) }
    }
    case 'check_availability': {
      const zone = zoneFor(args.pincode)
      if (!zone) return { error: 'out_of_zone', message: 'That pincode is not in a covered zone.', covered: ['560038', '560066', '560041'] }
      return { zone: zone.name, window: args.window || 'any', slots: slotsFor({ serviceId: args.service_id, zoneId: zone.id, day: args.day || 'tomorrow', window: args.window || 'any' }) }
    }
    case 'quote_job': {
      const zone = zoneFor(args.pincode)
      if (!zone) return { error: 'out_of_zone' }
      const q = quote({ serviceId: args.service_id, zoneId: zone.id, urgency: args.urgency || 'scheduled' })
      return q ? { ...q, policy } : { error: 'unknown_service', services: services.map(s => ({ id: s.id, name: s.name })) }
    }
    case 'book_job': {
      const zone = zoneFor(args.pincode)
      if (!zone) return { error: 'out_of_zone' }
      // Tolerate a model that names a service or technician loosely.
      let svcId = args.service_id || args.serviceId
      if (!services.some(sv => sv.id === svcId)) {
        const q = String(svcId || '').toLowerCase()
        const hit = services.find(sv => q && (sv.name.toLowerCase().includes(q) || sv.id.includes(q) || q.includes(sv.id)))
        if (hit) svcId = hit.id
      }
      let techId = args.tech_id || args.techId
      const zoneTechs = zone.techs
      if (!zoneTechs.includes(techId)) {
        const svc = services.find(sv => sv.id === svcId)
        const candidates = zoneTechs.filter(tid => svc && techniciansRef.some(t => t.id === tid && t.skills.includes(svc.skill)))
        if (candidates.length) techId = candidates[0]
      }
      const job = book({
        phone: args.phone || args.caller || '',
        name: args.name || 'Caller',
        address: args.address || '',
        serviceId: svcId,
        techId,
        day: args.day, start: args.start, zoneId: zone.id
      })
      if (job && job.id && !job.error) {
        await remember(job.phone || args.phone || 'unknown', {
          text: `Customer ${job.name} at ${job.address || 'address not given'}, ${zone.name} ${args.pincode}. Booked ${job.serviceName} for ${job.day} ${job.start} with ${job.techName} at Rs ${job.price}.`
        })
      }
      return job
    }
    case 'reschedule_job': return reschedule({ jobId: args.job_id || args.jobId, phone: args.phone || args.caller, day: args.day, start: args.start })
    case 'dispatch_technician': return dispatch({ jobId: args.job_id || args.jobId, phone: args.phone || args.caller })
    case 'lookup_customer': {
      const c = customer(args.phone)
      const mem = await recall(args.phone || 'customer')
      if (c || mem.length) return { known: true, ...(c || {}), memory: mem.map(d => d.text).slice(0, 3) }
      return { known: false }
    }
    case 'escalate_to_human': return { escalated: true, reason: args.reason, summary: args.summary, queue: 'owner' }
    default: return { error: 'unknown_tool', name }
  }
}

export { board }
