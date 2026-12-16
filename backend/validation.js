const { z } = require('zod')

const name = z.string().trim().min(1).max(60)
const url = z.string().trim().max(500).transform((value, ctx) => {
  if (value === 'demo') return value
  try {
    const u = new URL(value)
    if (u.protocol === 'https:' && !u.username && !u.password && !u.port &&
        !u.href.includes('?') && !u.href.includes('#') && u.href.length <= 500 &&
        /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return u.href
  } catch {
    // All malformed or disallowed URLs get the same safe error.
  }
  ctx.addIssue({code: 'custom', message: 'Use a public HTTPS URL.'})
  return z.NEVER
})
module.exports = { input: z.object({name, url}).strict(), url }
