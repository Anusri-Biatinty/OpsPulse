const { ZodError } = require('zod')
const messages = {
  400: 'Check the name and public HTTPS URL.',
  409: 'Duplicate endpoint or concurrent change. Refresh and retry.',
  413: 'Request body too large.',
  500: 'Database operation failed.'
}

module.exports = function handleError(error, req, res, next) {
  if (res.headersSent) return next(error)
  let status = 500
  if (error instanceof ZodError || error.status === 400 || error.name === 'ValidationError') status = 400
  else if (error.code === 11000 || error.name === 'VersionError') status = 409
  else if (error.status === 413) status = 413
  const category = {400:'validation',409:'conflict',413:'size',500:'internal'}[status]
  console.error('[API ERROR]', { status, category })
  res.status(status).json({ error: messages[status] })
}
