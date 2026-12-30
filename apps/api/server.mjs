import {authentication} from './auth.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {backend} from './tasks.mjs'

const origin='http://127.0.0.1:4173'
// Explicit public module list. Never serve the repository root.
const assets=new Map()
for(const file of ['index.html','app.mjs','client.mjs','ui.mjs']){
 assets.set('/'+file,readFileSync(new URL('../../packages/mobile/'+file,import.meta.url)))
}
for(const file of ['shared/contract.mjs','apps/customer/screens.mjs','apps/runner/screens.mjs']){
 const path=file.startsWith('shared/')?'packages/'+file:file
 assets.set('/'+file,readFileSync(new URL('../../'+path,import.meta.url)))
}
const pages=['/','/customer','/runner','/runner2']
export function handler(service,auth=authentication(service)){
 const clients=new Map()
 let clock
 function publish(){
  for(const [stream,entry] of clients){
   if(entry.until<=Date.now()||!entry.actor){stream.end();continue}
   push(stream,entry.actor)
  }
 }
 function tick(){if(service.expire())publish()}
 function push(res,actor){
  res.write('data: '+JSON.stringify(service.snapshot(actor))+'\n\n')
 }
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'")
  const json=(status,obj)=>{
   res.statusCode=status
   res.setHeader('Content-Type','application/json')
   res.end(JSON.stringify(obj))
  }
  try{
   if(req.headers.host!=='127.0.0.1:4173'||(req.headers.origin&&req.headers.origin!==origin))return json(403,{error:'Local requests only'})
   const path=pages.includes(req.url)?'/index.html':req.url
   if(req.method==='GET'&&assets.has(path)){
    res.setHeader('Content-Type',path.endsWith('.mjs')?'text/javascript':'text/html; charset=utf-8')
    return res.end(assets.get(path))
   }
   if(req.method==='GET'&&req.url.startsWith('/auth/callback/')){
    res.setHeader('Content-Type','text/plain; charset=utf-8')
    res.setHeader('Referrer-Policy','no-referrer')
    return res.end(await auth.callback(req.url))
   }
   const login=/^\/auth\/(customer|runner|runner2)\/(status|logout|begin|finish|demo)$/.exec(req.url)
   if(login){
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return json(403,{error:'Local JSON only'})
    let raw=''
    for await(const part of req){raw+=part;if(raw.length>2048)return json(413,{error:'Too large'})}
    let body
    try{body=JSON.parse(raw)}catch{return json(400,{error:'Invalid input'})}
    const previous=auth.resolve(req,login[1])
    const answer=await auth.action(req,res,login[1],login[2],body)
    if(previous&&login[2]==='logout')for(const [stream,e] of clients)if(e===previous)stream.end()
    return json(200,answer)
   }
   const match=/^\/v1\/(customer|runner|runner2)\/(events|state|commands)$/.exec(req.url)
   if(!match)return json(404,{error:'Unknown endpoint'})
   const [,slot,route]=match
   const entry=auth.resolve(req,slot)
   if(!entry)return json(401,{error:'Sign in again.'})
   const actor=entry.actor
   tick()
   if(req.method==='GET'&&route==='events'){
    res.setHeader('Content-Type','text/event-stream')
    clients.set(res,entry)
    if(!clock){clock=setInterval(tick,1000);clock.unref()}
    const heart=setInterval(()=>entry.until<=Date.now()?res.end():res.write(': heartbeat\n\n'),20000)
    res.on('close',()=>{clearInterval(heart);clients.delete(res);if(!clients.size){clearInterval(clock);clock=null}})
    push(res,actor)
    return
   }
   if(req.method==='GET'&&route==='state')return json(200,service.snapshot(actor))
   if(req.method!=='POST'||route!=='commands')return json(405,{error:'Method not allowed'})
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return json(403,{error:'Expected same-origin JSON'})
   let body=''
   req.setEncoding('utf8')
   for await(const part of req){body+=part;if(body.length>4096)return json(413,{error:'Request too large'})}
   let cmd
   try{cmd=JSON.parse(body)}catch{}
   if(!cmd||typeof cmd!=='object')return json(400,{error:'Expected JSON object'})
   const {changed,error,state}=service.execute(actor,cmd)
   json(error?422:200,{state,error})
   if(changed)publish()
  }catch(e){
   if(!res.headersSent)json(e.status||500,{error:e.status?e.message:'Could not save the change.'})
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const service=backend(fileURLToPath(new URL(process.env.HH_AUTH_URL?'accounts.sqlite':'pickup.sqlite',import.meta.url)))
 createServer(handler(service)).listen(4173,'127.0.0.1',()=>console.log('Open '+origin))
}
