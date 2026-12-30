import {ready} from './ready.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
const fixture=()=>{
 const calls=[]
 let checks=0
 return {calls,log(){},sleep:async()=>{},waitFor:async(_,check)=>{for(let i=0;i<10;i++)if(await check())return;throw Error('timeout')},
 on:async(_,cmd)=>cmd==='get-state'?(++checks===2?'offline':'device'):'HH_runner\nOK',
 shell:async(_,cmd,arg)=>{
 calls.push([cmd,arg])
 if(cmd==='getprop')return '1'
 if(cmd==='pm')return 'package:framework-res.apk'
 if(cmd==='wm')throw Error('dismiss-keyguard failed')
 }}
}
test('brief disconnect plus failed keyguard dismissal recover',async()=>{
 const f=fixture(),d={name:'HH_runner'}
 await ready(d,f)
 assert(d.owned)
 assert.equal(f.calls.filter(([cmd])=>cmd==='pm').length,4)
 assert.equal(f.calls.filter(([cmd])=>cmd==='input').length,2)
})
test('do not interact with a different AVD',async()=>{
 const f=fixture()
 await assert.rejects(ready({name:'HH_customer'},f),/Unexpected AVD/)
 assert(!f.calls.some(([cmd])=>cmd==='wm'))
})
