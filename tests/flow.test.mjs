import test from 'node:test'
import assert from 'node:assert/strict'
import {backend} from '../apps/api/tasks.mjs'
import {handler} from '../apps/api/server.mjs'
import {EventEmitter} from 'node:events'
import {command,sample} from '../packages/shared/contract.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {connect} from '../packages/mobile/client.mjs'
const C='customer',R='runner',A='runner2'
function fixture(file,clock){
 const service=backend(file,()=> '4190',clock)
 const read=service.snapshot
 const make=(actor,key,input=sample,pin='4190')=>({...command(key,read(actor),input,pin),requestId:randomUUID()})
 const send=(actor,key,input,pin)=>service.execute(actor,make(actor,key,input,pin))
 function start(){send(R,'online');send(C,'next')}
 function toDrop(){start();send(R,'review');for(let i=0;i<4;i++)send(R,'next')}
 return {service,read,send,make,start,toDrop}
}
test('full handover, code isolation and independent receipts',()=>{
 const {read,send,toDrop}=fixture()
 toDrop()
 assert.equal(read(C).task.status,'At drop')
 assert.equal(read(C).task.code,'4190')
 assert(!('code' in read(R).task))
 assert(!read(A).task)
 assert(send(R,'verify',sample,'0000').error)
 send(R,'verify')
 assert.equal(read(C).task.status,'Delivered')
 assert(!read(C).task.code)
 send(R,'reset');assert.equal(read(C).task.status,'Delivered')
 send(C,'reset');send(C,'next');assert.equal(read(R).task.id,1002)
})
test('pending task survives a restart and SQLite retains history',()=>{
 const folder=mkdtempSync(tmpdir()+'/hh-'),file=folder+'/db'
 let f=fixture(file);f.start();f.send(R,'review');f.send(R,'next');f.service.close()
 f=fixture(file);assert.equal(f.read(C).task.status,'Assigned');f.service.close()
 const db=new DatabaseSync(file)
 assert.equal(db.prepare('select count(*) n from events').get().n,4)
 assert.equal(db.prepare('pragma foreign_key_check').all().length,0)
 db.close();rmSync(folder,{recursive:true})
})
test('one runner receives an offer, skip reroutes, stale accept rejected',()=>{
 const {read,service,start,make,send}=fixture()
 start();send(A,'online')
 assert(!read(A).task)
 const stale=make(R,'next')
 send(R,'skip');assert(!read(R).online);assert.equal(read(A).task.id,1001)
 assert.throws(()=>service.execute(R,stale))
 send(A,'review');send(A,'next');assert.equal(read(C).task.name,'Anil')
})
test('offline creation, cancellation wins over stale acceptance',()=>{
 const {service,read,make,send}=fixture()
 send(C,'next');assert(!read(R).task)
 send(R,'online');const pending=make(R,'next')
 send(C,'cancel');assert(!read(R).task)
 assert.throws(()=>service.execute(R,pending))
})
test('collection locks cancellation and rejects out-of-order commands',()=>{
 const {service,start,make,send}=fixture()
 start();assert.throws(()=>send(C,'next'));send(R,'review');send(R,'next');send(R,'next');send(R,'next')
 assert.throws(()=>send(C,'cancel'))
 assert.throws(()=>service.execute(R,{...make(R,'next'),action:'collect'}))
 assert.throws(()=>send(R,'offline'))
})
test('duplicate request IDs never create a second task',()=>{
 const {service,make,read}=fixture()
 const cmd=make(C,'next')
 service.execute(C,cmd);assert.equal(service.execute(C,cmd).changed,false)
 assert.equal(read(C).version,1)
})
test('empty, excessive and identical addresses fail without mutations',()=>{
 const {send,read}=fixture()
 for(const patch of [{pickup:''},{item:'a'.repeat(41)},{drop:sample.pickup}])assert.throws(()=>send(C,'next',{...sample,...patch}))
 assert.equal(read(C).version,0)
})
test('five failed attempts impose a temporary hold',()=>{
 let now=1000
 const {send,toDrop}=fixture(undefined,()=>now)
 toDrop()
 for(let i=0;i<5;i++)assert(send(R,'verify',sample,'0000').error)
 assert.throws(()=>send(R,'verify'),{status:429})
 now+=30001;send(R,'verify')
})
test('HTTP routes, same-origin guard, stream update and write errors',async()=>{
 const {service,make}=fixture(),api=handler(service)
 let cookie
 async function call(url,body,origin='http://127.0.0.1:4173'){
  const res=Object.assign(new EventEmitter(),{setHeader(k,v){if(k==='Set-Cookie')cookie=v.split(';')[0]},write(v){this.data=v},end(v){this.data=v}})
  await api({url,method:body?'POST':'GET',headers:{cookie,host:'127.0.0.1:4173',origin,'content-type':'application/json'},setEncoding(){},async *[Symbol.asyncIterator](){yield body}},res)
  return res
 }
 assert.equal((await call('/v1/runner/state')).statusCode,401)
 await call('/auth/runner/demo','{}')
 assert.equal((await call('/v1/customer/state')).statusCode,401)
 const stream=await call('/v1/runner/events')
 try{
  for(const path of ['/','/customer','/runner','/runner2','/ui.mjs','/client.mjs','/app.mjs','/shared/contract.mjs','/apps/customer/screens.mjs','/apps/runner/screens.mjs'])assert((await call(path)).data.length>30)
  const post=JSON.stringify(make(R,'online')),url='/v1/runner/commands'
  assert.equal((await call(url,post,'https://example.org')).statusCode,403)
  assert.equal((await call(url,'{')).statusCode,400)
  assert.equal((await call(url,' '.repeat(4097))).statusCode,413)
  assert.equal((await call('/schema.sql')).statusCode,404)
  assert.equal((await call(url,post)).statusCode,200)
  assert(JSON.parse(stream.data.slice(6)).online)
 }finally{stream.emit('close')}
})
test('client ignores duplicate snapshots and stale revisions',()=>{
 let stream
 globalThis.EventSource=class{constructor(){stream=this}}
 const seen=[]
 connect('customer',s=>seen.push(s.version),()=>{})
 for(const version of [1,1,0,4,3])stream.onmessage({data:JSON.stringify({version})})
 assert.deepEqual(seen,[1,4])
 delete globalThis.EventSource
})
test('a reconnected app replaces stale data when the demo database starts fresh',()=>{
 let stream
 globalThis.EventSource=class{constructor(){stream=this}}
 try{
  const seen=[]
  connect('customer',s=>seen.push(s.version),()=>{})
  stream.onopen()
  stream.onmessage({data:'{"version":8}'})
  stream.onerror()
  stream.onopen()
  stream.onmessage({data:'{"version":0}'})
  assert.deepEqual(seen,[8,0])
 }finally{delete globalThis.EventSource}
})
test('customer sees sent, reviewed and accepted in order',()=>{
 const {start,send,read}=fixture()
 start()
 assert(read(C).task.offer)
 assert.equal(read(C).task.reviewed,false)
 assert.throws(()=>send(R,'next'))
 send(R,'review');assert(read(C).task.reviewed)
 send(R,'next');assert.equal(read(C).task.status,'Assigned')
})
for(const stage of ['Assigned','At pickup'])test('customer cancellation at '+stage+' clears both screens',()=>{
 const {start,send,read,make,service}=fixture()
 start();send(R,'review');send(R,'next')
 if(stage==='At pickup')send(R,'next')
 const delayed=make(R,'next')
 send(C,'cancel');assert(!read(C).task);assert(!read(R).task)
 assert.equal(read(R).last.kind,'cancel')
 assert.throws(()=>service.execute(R,delayed))
 send(C,'next');assert.equal(read(R).task.id,1002)
})
test('expired offer moves to another runner and cannot be accepted late',()=>{
 let now=10000
 const {start,send,read,make,service}=fixture(undefined,()=>now)
 start();send(A,'online');send(R,'review')
 const stale=make(R,'next');now+=45001
 assert.throws(()=>service.execute(R,stale))
 assert(!read(R).online);assert(read(A).task.offer)
 assert.equal(read(C).task.reviewed,false)
})
test('runner releases before pickup and another runner can accept',()=>{
 const {start,send,read}=fixture()
 start();send(R,'review');send(R,'next')
 send(R,'release');assert(!read(C).task.code);assert(!read(R).task)
 send(A,'online');send(A,'review');send(A,'next')
 assert.equal(read(C).task.name,'Anil')
})
import {authentication} from '../apps/api/auth.mjs'
function authFixture(env={},http){
 const f=fixture(),auth=authentication(f.service,env,http)
 const req={headers:{}},res={setHeader(_,v){req.headers.cookie=v.split(';')[0]}}
 return {auth,req,api:(slot,op,input={})=>auth.action(req,res,slot,op,input)}
}
for(const method of ['google','apple'])test(method+' demo signup, logout and login restricted to customers',async()=>{
 const {api,req,auth}=authFixture()
 await assert.rejects(api(R,'begin',{method}))
 await api(C,'begin',{method,signup:true,name:'Ravi'})
 await api(C,'finish')
 assert(auth.resolve(req,C));assert(!auth.resolve(req,R))
 await api(C,'logout');assert(!auth.resolve(req,C))
 await api(C,'begin',{method});await api(C,'finish');assert(auth.resolve(req,C))
})
test('runner mobile signup with single use demo verification',async()=>{
 const {api,req,auth}=authFixture()
 const result=await api(R,'begin',{method:'mobile',signup:true,phone:'+919000000000',name:'Ram'})
 await assert.rejects(api(R,'finish',{code:'wrong'}))
 await api(R,'finish',{code:result.testCode});assert(auth.resolve(req,R))
 await assert.rejects(api(R,'finish',{code:result.testCode}))
})
test('configured mode never uses demo and requires approved runner',async()=>{
 const env={HH_AUTH_URL:'https://sample.supabase.co',HH_AUTH_KEY:'example'}
 const {api}=authFixture(env,async()=>({ok:true,json:async()=>({user:{phone:'919000000000',phone_confirmed_at:'yes',id:'abc'}})}))
 await assert.rejects(api(R,'demo'))
 const result=await api(R,'begin',{method:'mobile',signup:true,phone:'+919000000000',name:'Ram'})
 assert(!result.testCode)
 await assert.rejects(api(R,'finish',{code:'123456'}),/approval/)
})
for(const method of ['google','apple'])test(method+' configured sign-in with simulated provider binds the browser callback once',async()=>{
 const env={HH_AUTH_URL:'https://example.supabase.co',HH_AUTH_KEY:'example'}
 const {api,auth,req}=authFixture(env,async(url,opt)=>{
  assert(url.endsWith('/token?grant_type=pkce'))
  const body=JSON.parse(opt.body)
  assert.equal(body.auth_code,'sample')
  assert(body.code_verifier.length>=43)
  return {ok:true,json:async()=>({user:{id:'user-id'}})}
 })
 const {url}=await api(C,'begin',{method,signup:true,name:'Ravi'})
 const dest=new URL(url)
 assert.equal(dest.searchParams.get('provider'),method)
 assert((await api(C,'finish')).waiting)
 const callback=new URL(dest.searchParams.get('redirect_to')).pathname+'?code=sample'
 await auth.callback(callback)
 await assert.rejects(auth.callback(callback))
 await api(C,'finish')
 assert.equal(auth.resolve(req,C).actor,'customer-user-id')
})
test('cancel while a runner is reviewing invalidates acceptance and preserves the receipt number',()=>{
 const {start,send,make,read,service}=fixture()
 start();send(R,'review')
 const accept=make(R,'next')
 send(C,'cancel')
 assert.equal(read(C).last.id,1001)
 assert.throws(()=>service.execute(R,accept))
 assert(!read(R).task)
})
test('two fresh mobile signups can review, cancel, rebook and complete a handover',async()=>{
 const {service,send,read}=fixture()
 const auth=authentication(service,{})
 async function signup(slot,name,phone){
  const req={headers:{}},res={setHeader(_,v){req.headers.cookie=v.split(';')[0]}}
  const challenge=await auth.action(req,res,slot,'begin',{method:'mobile',signup:true,name,phone})
  await auth.action(req,res,slot,'finish',{code:challenge.testCode})
  const id=auth.resolve(req,slot).actor
  assert(id.startsWith(slot+'-test-'))
  assert.equal(read(id).user.name,name)
  return id
 }
 const customer=await signup(C,'Ravi','+919000000001')
 const runner=await signup(R,'Kiran','+919000000002')
 send(runner,'online')
 send(customer,'next');send(runner,'review')
 assert(read(customer).task.reviewed)
 send(customer,'cancel')
 assert(!read(runner).task)
 send(customer,'next');send(runner,'review')
 for(let i=0;i<4;i++)send(runner,'next')
 send(runner,'verify',sample,read(customer).task.code)
 for(const id of [customer,runner]){
  assert.equal(read(id).task.status,'Delivered')
  assert.equal(read(id).task.id,1002)
 }
 assert(!read(C).task&&!read(R).task)
 service.close()
})
