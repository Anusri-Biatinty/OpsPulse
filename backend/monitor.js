const mongoose = require('mongoose')
const probe = require('./probe')
const { url } = require('./validation')
const MAX_CHECKS = 1440
const MAX_EVENTS = 100
const MAX_INCIDENTS = 100

const Service = mongoose.model('Service', new mongoose.Schema({
  name: { type: String, trim: true, required: true, maxlength: 60 },
  url: { type: String, trim: true, required: true, unique: true,
    validate: value => url.safeParse(value).success },
  failing: Boolean,
  checks: [{ at: Date, ok: Boolean, ms: Number, detail: String, err_type: String }],
  incidents: [{ opened: Date, state: String, closed: Date, reason: String }],
  events: [{ at: Date, message: String }]
}, { optimisticConcurrency: true }))

function log(service, message) {
  service.events.unshift({ at: new Date(), message })
  service.events.splice(MAX_EVENTS)
}

async function check(service) {
  const at = new Date()
  const result = service.url === 'demo'
    ? { ok: !service.failing, detail: service.failing ? 'Simulated outage' : 'Simulated success', ms: service.failing ? 450 : 60 }
    : await probe(service.url)
  service.checks.unshift({ ...result, at })
  service.checks.splice(MAX_CHECKS)
  const current = service.incidents[0]
  const open = current && !current.closed
  if (!result.ok && !open) {
    service.incidents.unshift({ opened: at, state: 'Investigating', reason: result.detail })
    service.incidents.splice(MAX_INCIDENTS)
    log(service, 'Incident opened · ' + result.detail)
  } else if (result.ok && open) {
    current.closed = at
    current.state = 'Resolved'
    log(service, 'Recovered · incident resolved')
  }
  log(service, result.detail)
  return service.save()
}

async function tick() {
  for await (const service of Service.find().cursor()) {
    try { await check(service) }
    catch { console.warn('Check skipped after conflicting edit or database error') }
  }
}
module.exports = { Service, check, log, tick }
