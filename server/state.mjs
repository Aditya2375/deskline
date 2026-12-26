import fs from 'node:fs'
const data = JSON.parse(fs.readFileSync(new URL('../data/business.json', import.meta.url), 'utf8'))

export const business = data.business
export const zones = data.zones
export const technicians = data.technicians
export const services = data.services
export const policy = data.policy

const jobs = new Map()      // jobId -> job
const customers = new Map() // phone -> {name, address, zone, units, prefs}
let seq = 1

// Durable local state so the board survives a restart and never disagrees with the memory index.
const STATE_FILE = new URL('../data/state.json', import.meta.url).pathname
function loadState () {
  try {
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
    const loaded = (raw.jobs || []).filter(j => j && typeof j.id === 'string').slice(-500)
    for (const j of loaded) jobs.set(j.id, j)
    for (const [k, v] of Object.entries(raw.customers || {})) customers.set(k, v)
    seq = raw.seq || (jobs.size + 1)
  } catch {}
}
let saveTimer = null
function saveState () {
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    try {
      fs.writeFileSync(STATE_FILE, JSON.stringify({ seq, jobs: [...jobs.values()], customers: Object.fromEntries(customers) }, null, 1))
    } catch {}
  }, 200)
}
loadState()

export function zoneFor (pincode) {
  return zones.find(z => z.pincodes.includes(String(pincode))) || null
}

export function slotsFor ({ serviceId, zoneId, day, window: win }) {
  const svc = services.find(s => s.id === serviceId)
  const zone = zones.find(z => z.id === zoneId)
  if (!svc || !zone) return []
  const techs = technicians.filter(t => zone.techs.includes(t.id) && t.skills.includes(svc.skill))
  const first = day === 'today' ? 15 : 9
  const ranges = { morning: [9, 12], afternoon: [12, 16], evening: [16, 20], any: [first, 20] }
  const [from, to] = ranges[win] || ranges.any
  const out = []
  for (let h = Math.max(from, first); h < to; h++) {
    for (const t of techs) {
      const start = `${String(h).padStart(2, '0')}:00`
      const taken = [...jobs.values()].some(j => j.techId === t.id && j.day === day && j.start === start)
      if (!taken) out.push({ day, start, techId: t.id, techName: t.name })
    }
  }
  return out.slice(0, 8)
}

export function quote ({ serviceId, zoneId, urgency }) {
  const svc = services.find(s => s.id === serviceId)
  if (!svc) return null
  let total = svc.base_price
  const lines = [`${svc.name}: Rs ${svc.base_price} (${svc.duration_min} min)`]
  if (urgency === 'same_day') { total += 300; lines.push('Same-day surcharge: Rs 300') }
  lines.push('Inspection fee Rs 199, waived if repair approved the same day')
  return { total, lines, currency: 'INR' }
}

export function book ({ phone, name, address, serviceId, zoneId, day, start, techId }) {
  const svc = services.find(s => s.id === serviceId || s.id === String(serviceId || '').toLowerCase())
  const tech = technicians.find(t => t.id === techId)
  if (!svc || !tech) return { error: 'unknown service or technician' }
  const hour = Number(String(start || '').slice(0, 2))
  const firstHour = day === 'today' ? 15 : 9
  const qualified = technicians.some(t => t.id === techId && t.skills.includes(svc.skill))
  const inZone = zones.find(z => z.id === zoneId)?.techs.includes(techId)
  const inHours = Number.isFinite(hour) && hour >= firstHour && hour < 20
  if (!qualified || !inZone || !inHours) {
    return { error: 'slot_not_offered', message: 'That time or technician is not available. Offer one from the availability list.', alternatives: slotsFor({ serviceId, zoneId, day, window: 'any' }) }
  }
  const clash = [...jobs.values()].find(j => j.techId === techId && j.day === day && j.start === start)
  if (clash) return { error: 'slot taken', alternatives: slotsFor({ serviceId, zoneId, day }) }
  const dup = [...jobs.values()].find(j => j.phone && phone && j.phone === phone && j.day === day && j.start === start)
  if (dup) return { ...dup, already_booked: true }
  const id = `J${String(seq++).padStart(4, '0')}`
  const job = { id, phone, name, address, serviceId, serviceName: svc.name, zoneId, day, start, techId, techName: tech.name, status: 'booked', price: svc.base_price, createdAt: new Date().toISOString() }
  jobs.set(id, job)
  customers.set(phone, { ...(customers.get(phone) || {}), name, address, zoneId, lastJob: id })
  saveState()
  return job
}

// Models name jobs loosely ("J1", "the booking", or nothing). Resolve by id, then by caller's latest job.
function findJob ({ jobId, phone }) {
  const wanted = String(jobId || '').trim().toUpperCase()
  if (wanted) {
    const byId = jobs.get(wanted) || [...jobs.values()].find(j => j.id.toUpperCase() === wanted)
    if (byId) return byId
  }
  if (phone) {
    const mine = [...jobs.values()].filter(j => j.phone === phone).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    if (mine.length) return mine[0]
  }
  if (jobs.size === 1) return [...jobs.values()][0]
  return null
}

export function reschedule ({ jobId, phone, day, start }) {
  const job = findJob({ jobId, phone })
  if (!job) return { error: 'no such job', hint: 'pass job_id from book_job, or the caller phone' }
  const clash = [...jobs.values()].find(j => j.id !== job.id && j.techId === job.techId && j.day === day && j.start === start)
  if (clash) {
    // Move the job to another qualified technician who is free at the new time instead of failing the caller.
    const zone = zones.find(z => z.id === job.zoneId) || { techs: [] }
    const svc = services.find(sv => sv.id === job.serviceId)
    const free = technicians.find(t => zone.techs.includes(t.id) && (!svc || t.skills.includes(svc.skill)) &&
      ![...jobs.values()].some(j => j.id !== job.id && j.techId === t.id && j.day === day && j.start === start))
    if (free) job.techId = free.id
    else return { error: 'slot taken', alternatives: slotsFor({ serviceId: job.serviceId, zoneId: job.zoneId, day, window: 'any' }) }
  }
  job.day = day; job.start = start; job.status = 'rescheduled'
  job.techName = (technicians.find(t => t.id === job.techId) || {}).name || job.techName
  saveState()
  return { ...job, moved_to: `${day} ${start}` }
}

export function dispatch ({ jobId, phone }) {
  const job = findJob({ jobId, phone })
  if (!job) return { error: 'no such job' }
  job.status = 'dispatched'
  saveState()
  return job
}

export function board () {
  return { jobs: [...jobs.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) }
}

export function customer (phone) { return customers.get(phone) || null }

export function resetState () {
  const n = jobs.size
  jobs.clear(); customers.clear(); seq = 1
  saveState()
  return n
}
