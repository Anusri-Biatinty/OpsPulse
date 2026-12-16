const dns = require('node:dns').promises
const https = require('node:https')
const ip = require('ipaddr.js')

const PROBE_TIMEOUT_MS = 5000

function failure(error) {
  const code = String(error.code || '')
  const result = (err_type, detail) => ({ok: false, detail, err_type})
  if (error.name === 'AbortError' || code === 'ETIMEDOUT') return result('timeout', 'Timeout')
  if (['ENOTFOUND','EAI_AGAIN','EAI_NONAME'].includes(code)) return result('dns', 'DNS lookup failed')
  if (code === 'ECONNREFUSED') return result('refused', 'Connection refused')
  if (/^(ERR_SSL_|ERR_TLS_|CERT_|DEPTH_ZERO_|UNABLE_TO_VERIFY_|UNABLE_TO_GET_ISSUER_|SELF_SIGNED_)/.test(code))
    return result('tls', 'TLS handshake failed')
  return result('other', 'Connection failed')
}

// Pin the validated address to this request. Never follow redirects.
async function probe(url) {
  const start = performance.now()
  try {
    const target = new URL(url)
    const addresses = await dns.lookup(target.hostname, { family: 4, all: true })
    if (!addresses.length || addresses.some(a => ip.parse(a.address).range() !== 'unicast'))
      return { ok: false, detail: 'Blocked non-public address', err_type: 'blocked_address' }
    const code = await new Promise((resolve, reject) => {
      const request = https.get(target, {
        agent: false, family: 4,
        lookup: (_, options, done) => done(null, addresses[0].address, 4),
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS)
      }, response => {
        resolve(response.statusCode)
        response.destroy()
      })
      request.on('error', reject)
    })
    return { ok: code >= 200 && code < 400, detail: 'HTTP ' + code,
      ms: Math.round(performance.now() - start) }
  } catch (error) {
    return failure(error)
  }
}
module.exports = probe
