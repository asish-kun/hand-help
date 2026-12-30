import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer,request} from 'node:http'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {backend} from '../apps/api/tasks.mjs'
import {handler} from '../apps/api/server.mjs'
import {authentication} from '../apps/api/auth.mjs'
import {sample} from '../packages/shared/contract.mjs'
import {screen} from '../packages/mobile/ui.mjs'

// The drawing spy exercises both screen modules and their accessible controls.
// It does not substitute for checking device pixels or Android input.
const pen=new Proxy({measureText:s=>({width:s.length*7})},{get:(a,k)=>a[k]??(()=>{})})
function see(state,label,page='task'){
 const controls=screen(pen,state,sample,'',page)
 assert(controls.some(c=>c.label===label),label+' missing from '+JSON.stringify(controls))
}
test('HTTP, session isolation and both role screens from signup to delivery',async t=>{
 globalThis.Path2D=class{}
 const service=backend()
 const server=createServer(handler(service,authentication(service,{})))
 t.after(()=>{server.closeAllConnections();server.close();service.close();delete globalThis.Path2D})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const port=server.address().port
 function client(role){
  const cookies=new Map()
  function call(path,body){
   return new Promise((resolve,reject)=>{
    const headers={host:'127.0.0.1:4173',origin:'http://127.0.0.1:4173','content-type':'application/json',cookie:[...cookies.values()].join('; ')}
    const req=request({hostname:'127.0.0.1',port,path,headers,method:body?'POST':'GET'},res=>{
     for(const v of res.headers['set-cookie']||[])cookies.set(v.split('=')[0],v.split(';')[0])
     let text=''
     res.setEncoding('utf8')
     res.on('data',part=>text+=part)
     res.on('end',()=>res.statusCode===200?resolve(text):reject(Error(path+' '+res.statusCode+' '+text)))
    })
    req.on('error',reject)
    req.end(body?JSON.stringify(body):undefined)
   })
  }
  const get=async()=>JSON.parse(await call('/v1/'+role+'/state'))
  async function signup(name,phone){
   const auth='/auth/'+role+'/'
   const {testCode}=JSON.parse(await call(auth+'begin',{method:'mobile',signup:true,name,phone}))
   assert.match(testCode,/^[0-9]{6}$/)
   await call(auth+'finish',{code:testCode})
   assert.equal((await get()).user.name,name)
  }
  async function send(action,input={}){
   const {version,task}=await get()
   await call('/v1/'+role+'/commands',{version,id:task?.id??null,action,input,requestId:randomUUID()})
  }
  return {get,signup,send,call}
 }
 const c=client('customer'),r=client('runner')
 const seen=new Set()
 async function visit(path){
  if(seen.has(path))return
  seen.add(path)
  const js=await c.call(path)
  assert.match(js,/import |export /)
  for(const [,source] of js.matchAll(/from ['"]([^'"]+)['"]/g))await visit(new URL(source,'http://localhost'+path).pathname)
 }
 await visit('/app.mjs')
 for(const role of ['customer','runner']){
  assert(seen.has('/apps/'+role+'/screens.mjs'))
  assert.match(await c.call('/'+role),/app.mjs/)
  see({user:{role}},'Continue with mobile','signup')
 }
 await assert.rejects(c.call('/apps/api/auth.mjs'),/404/)
 await c.signup('Ravi','+919000000001')
 await r.signup('Kiran','+919000000002')
 await assert.rejects(r.call('/v1/customer/state'),/401/)
 see(await c.get(),'Book pickup','home')
 see(await r.get(),'Go online')
 await r.send('online')
 for(const cancel of [true,false]){
  see(await c.get(),'Request pickup')
  await c.send('create',sample)
  see(await r.get(),'Review request')
  await r.send('review')
  assert((await c.get()).task.reviewed)
  see(await r.get(),'Accept pickup')
  if(cancel){
   see(await c.get(),'Confirm cancellation','cancel')
   await c.send('cancel')
   assert(!(await r.get()).task)
   see(await c.get(),'Book pickup','home')
  }
 }
 for(const [action,label] of [['accept','Reached pickup'],['arrive','Parcel collected'],['collect','Reached drop-off'],['reach','Confirm delivery']]){
  await r.send(action)
  see(await r.get(),label)
  const customer=await c.get()
  assert.equal(customer.task.id,1002)
  screen(pen,customer)
 }
 assert(!(await r.get()).task.code)
 await r.send('deliver',{code:(await c.get()).task.code})
 see(await c.get(),'Send another parcel')
 see(await r.get(),'Back to home')
})

test('handover focus follows the next empty digit and clears on completion',t=>{
 globalThis.Path2D=class{}
 t.after(()=>{delete globalThis.Path2D})
 const state={user:{role:'runner',name:'Kiran'},task:{id:1002,status:'At drop'}}
 for(const digits of ['','2','20','206','2064']){
  const borders=[]
  let digit=-1
  const ctx=new Proxy(pen,{get(target,key){
   if(key==='roundRect')return (x,y,w,h)=>{digit=y===216&&w===78?(x-22)/89:-1}
   if(key==='fill')return ()=>{if(digit>=0&&target.fillStyle==='#553acc')borders.push(digit)}
   return target[key]
  }})
  screen(ctx,state,sample,digits)
  assert.deepEqual(borders,digits.length<4?[digits.length]:[])
 }
})
