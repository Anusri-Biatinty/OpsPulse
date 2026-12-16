require('dotenv').config({quiet:true})
const express = require('express')
const mongoose = require('mongoose')
const { input } = require('./validation')
const { Service, check, log, tick } = require('./monitor')
const app = express()
app.use(require('helmet')({strictTransportSecurity:false}))
app.use(express.json({limit:'4kb'}))
app.use('/api', require('express-rate-limit').rateLimit({ windowMs:60000, limit:120 }))
app.use('/api', (req,res,next) => {
  if (!/^(localhost|127\.0\.0\.1)$/.test(req.hostname) ||
      (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host))
    return res.sendStatus(403)
  next()
})
app.get('/api/services', async (_,res)=>{
  const items = await Service.find().sort({_id:-1}).lean()
  res.json(items.map(s=>({...s, count:s.checks.length,
    uptime:s.checks.length ? 100*s.checks.filter(c=>c.ok).length/s.checks.length : null,
    checks:s.checks.slice(0,60),events:s.events.slice(0,30)})))
})
app.post('/api/services',async(req,res)=>{
  const service = new Service(input.parse(req.body))
  log(service,'Monitor created')
  await check(service)
  res.status(201).json({id:service.id})
})
app.param('id',async(req,res,next,id)=>{
  if (!mongoose.isObjectIdOrHexString(id)) return res.sendStatus(400)
  req.service = await Service.findById(id)
  if (!req.service) return res.sendStatus(404)
  next()
})
app.put('/api/services/:id',async(req,res)=>{
  const s = req.service
  const data = input.parse(req.body)
  if (data.url !== s.url) {
    s.checks = []
    s.incidents = []
    s.failing = false
  }
  Object.assign(s,data)
  log(s,'Monitor edited')
  await check(s)
  res.sendStatus(204)
})
app.post('/api/services/:id/:action',async(req,res)=>{
  const s = req.service
  const action = req.params.action
  if (action === 'identify' && s.incidents.length && !s.incidents[0].closed) {
    s.incidents[0].state = 'Identified'
    log(s,'Cause identified')
    await s.save()
  } else {
    if (action === 'toggle' && s.url === 'demo') s.failing = !s.failing
    else if (action !== 'check') return res.sendStatus(400)
    await check(s)
  }
  res.sendStatus(204)
})
app.delete('/api/services/:id',async(req,res)=>{
  await req.service.deleteOne()
  res.sendStatus(204)
})
app.use(express.static(require('path').join(__dirname,'../frontend/dist')))
app.use(require('./errors'))
if (require.main === module) {
  mongoose.connect(process.env.MONGODB_URI,{serverSelectionTimeoutMS:8000}).then(async()=>{
    await Service.init()
    app.listen(Number(process.env.PORT)||5050,'127.0.0.1',()=>console.log('OpsPulse ready'))
    require('node-cron').schedule('* * * * *',()=>tick().catch(()=>console.warn('Scheduler unavailable')),{noOverlap:true})
  }).catch(()=>{
    console.error('Database startup failed. Check connectivity and configuration.')
    process.exit(1)
  })
}
module.exports = app
