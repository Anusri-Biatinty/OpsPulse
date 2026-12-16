const { test } = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const dns = require('node:dns').promises
const https = require('node:https')
const { Service } = require('./monitor')
const probe = require('./probe')
const handleError = require('./errors')
const { input } = require('./validation')

for (const [name,url,valid] of [
  ['API','demo',true], ['API','https://example.com/health',true],
  [' ','demo',false], ['A'.repeat(61),'demo',false], ['API',undefined,false],
  ['API','http://example.com',false], ['API','https://127.0.0.1',false],
  ['API','https://user@example.com',false], ['API','https://example.com:8443',false],
  ['API','https://example.com/?q=a',false], ['API','https://example.com/#a',false]
]) {
  test('API and model agree on '+name+' '+url, async () => {
    assert.equal(input.safeParse({name,url}).success,valid)
    const validation = new Service({name,url}).validate()
    if (valid) await validation
    else await assert.rejects(validation, {name:'ValidationError'})
  })
}

for (const [code,expected] of [
  ['AbortError','timeout'], ['ETIMEDOUT','timeout'], ['EAI_AGAIN','dns'],
  ['ENOTFOUND','dns'], ['ECONNREFUSED','refused'], ['ERR_SSL_PROTOCOL_ERROR','tls'],
  ['ERR_TLS_CERT_ALTNAME_INVALID','tls'], ['CERT_HAS_EXPIRED','tls'],
  ['UNKNOWN','other'], ['200',undefined]
]) {
  test('probe handles '+code, async t => {
    const error = Object.assign(new Error('private marker'), {code, name:code})
    t.mock.method(dns,'lookup',async () => {
      if (expected === 'dns') throw error
      return [{address:'93.184.216.34',family:4}]
    })
    t.mock.method(https,'get',(target,options,callback) => {
      const request = new EventEmitter()
      process.nextTick(() => {
        if (code === '200') callback({statusCode:200,destroy(){}})
        else request.emit('error',error)
      })
      return request
    })
    const result = await probe('https://example.com')
    assert.equal(result.ok,code === '200')
    assert.equal(result.err_type,expected)
    assert.doesNotMatch(JSON.stringify(result),/private marker/)
    if (result.ok) assert.equal(result.detail,'HTTP 200')
  })
}

for (const [error,status] of [
  [input.safeParse({}).error,400], [{code:11000},409], [{name:'VersionError'},409],
  [{status:413},413], [new Error('private marker'),500]
]) {
  test('actual middleware logs and returns '+status, t => {
    const spy = t.mock.method(console,'error',()=>{})
    const res = {status(value){this.code=value;return this},json(body){this.body=body}}
    handleError(error,{},res,()=>assert.fail())
    const args = spy.mock.calls[0].arguments
    assert.equal(args[1].status,status)
    assert.deepEqual(Object.keys(args[1]).sort(),['category','status'])
    assert.equal(res.code,status)
    assert.ok(res.body.error)
    assert.doesNotMatch(JSON.stringify([args,res.body]),/private marker|stack/)
  })
}
