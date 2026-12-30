import {authentication} from '../apps/api/auth.mjs'
import {combine} from './combine.mjs'
import {ready,stopped,launchFailure} from './ready.mjs'
// Local integration run. The test observer reads rendered button positions.
// Only Android input events drive the UI. No API writes from the harness.
import { createServer } from 'node:http'
import {createInterface} from 'node:readline/promises'
import { once } from 'node:events'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { homedir, tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import fs from 'node:fs'
import { handler } from '../apps/api/server.mjs'
import { backend } from '../apps/api/tasks.mjs'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const home=homedir(), sdk=process.env.ANDROID_HOME||join(home,'Library/Android/sdk')
const adb=join(sdk,'platform-tools/adb'), emulator=join(sdk,'emulator/emulator')
import {ffmpeg} from './ffmpeg.mjs'
const stamp=new Date().toISOString().replace(/[:.]/g,'-')
const root=resolve('runs',stamp)
let out=root
fs.mkdirSync(out,{recursive:true})
const log=(...args)=>{
 console.log(...args)
 fs.appendFileSync(join(root,'run.log'),new Date().toISOString()+' '+args.join(' ')+'\n')
}
const run=async(bin,args,timeout=30000)=>(await promisify(execFile)(bin,args,{timeout,maxBuffer:4e6})).stdout.trim()
const devices=['customer','runner'].map((role,i)=>({role,port:5580+2*i,serial:'emulator-'+(5580+2*i),name:'HH_'+role}))
const [C,R]=devices
const on=(d,...args)=>run(adb,['-s',d.serial,...args])
const shell=(d,...args)=>on(d,'shell',...args)
let service=backend(join(out,'test.sqlite')),app=handler(service,authentication(service,{}))
const origin='http://127.0.0.1:4173'
const avdHome=fs.mkdtempSync(join(tmpdir(),'hh-avd-'))
const source=fs.readFileSync('packages/mobile/app.mjs','utf8')
// The observer runs only in this isolated server and submits no input or code.
const probe=`
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const buttons=[...document.querySelectorAll('section button')].map(b=>{
    const r=b.getBoundingClientRect()
    return {label:b.getAttribute('aria-label'),x:(r.x+r.width/2)*devicePixelRatio,y:(r.y+r.height/2)*devicePixelRatio}
   })
   fetch('/test-view/'+actor,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({buttons,actorId:state.user.id,version:state.version,stage:state.task?.status||'Ready',count:digits.length})}).catch(()=>{})
  }))
`
const diagnostics=`
// Local signup automation observes focused controls, lengths and the displayed demo code only.
let previousForm=''
setInterval(()=>{
 const dialog=document.querySelector('dialog')
 const form=dialog.open?{
  focus:document.activeElement.name||document.activeElement.id,
  fields:Object.fromEntries([...dialog.querySelectorAll('input')].map(i=>[i.name,i.value.length])),
  otp:dialog.querySelector('p').textContent.match(/Test code ([0-9]{6})/)?.[1]
 }:null
 const json=JSON.stringify(form)
 if(json===previousForm)return
 previousForm=json
 fetch('/test-form/'+actor,{method:'POST',headers:{'Content-Type':'application/json'},body:json}).catch(()=>{previousForm=''})
},120)
const trace=event=>fetch('/trace/'+actor,{method:'POST',body:event}).catch(()=>{})
document.addEventListener('click',e=>trace('click '+(e.target.tagName||'?')),true)
window.addEventListener('error',e=>trace('error '+e.message))
window.addEventListener('unhandledrejection',e=>trace('exception '+String(e.reason)))
`
const instrumented=source.replace('\n }\n function update(next)',probe+'\n }\n function update(next)')
if(instrumented===source)throw Error('Cannot locate app paint hook')
const server=createServer(async(req,res)=>{
 if(req.headers.host==='127.0.0.1:4173'){
  if(req.method==='GET'&&req.url==='/live'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob:; frame-ancestors 'none'"})
   return res.end(fs.readFileSync('android/live.html'))
  }
  const display=devices.find(x=>req.url==='/live/'+x.role)
  if(display&&req.method==='GET'&&req.headers['x-hand-help']==='display'){
   try{
    if(!display.owned||display.proc.exitCode!==null||display.proc.signalCode)throw Error()
    display.capture??=promisify(execFile)(adb,['-s',display.serial,'exec-out','screencap','-p'],{encoding:'buffer',timeout:4000,maxBuffer:6000000}).finally(()=>{display.capture=null})
    const {stdout}=await display.capture
    if(stdout.readUInt32BE(0)!==0x89504e47)throw Error()
    res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'})
    return res.end(stdout)
   }catch{res.writeHead(503);return res.end()}
  }
  if(req.url==='/app.mjs'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'})
   return res.end(instrumented+diagnostics)
  }
  if(req.method==='POST'&&req.url.startsWith('/trace/')&&req.headers.origin===origin){
   let msg=''
   for await(const b of req)msg+=b.toString().slice(0,180)
   log(req.url,msg.slice(0,180))
   return res.end('ok')
  }
  if(req.url.endsWith('/commands'))res.on('finish',()=>log(req.url,res.statusCode))
  const formDevice=devices.find(d=>req.url==='/test-form/'+d.role)
  if(formDevice&&req.method==='POST'&&req.headers.origin===origin){
   let raw=''
   for await(const part of req){raw+=part;if(raw.length>512){res.writeHead(413);return res.end()}}
   try{formDevice.form=JSON.parse(raw)}catch{}
   return res.end('ok')
  }
  const d=devices.find(d=>req.url==='/test-view/'+d.role)
  if(d&&req.method==='POST'&&req.headers.origin===origin){
   let body=''
   for await(const b of req){body+=b;if(body.length>8192){res.writeHead(413);return res.end()}}
   try{d.view=JSON.parse(body)}catch{}
   return res.end('ok')
  }
 }
 return app(req,res)
})
async function waitFor(label,check,limit=20000){
 const end=Date.now()+limit
 while(Date.now()<end){
  for(const d of devices)if(stopped(d.proc)){
   throw Error(launchFailure(d,fs.readFileSync(join(root,d.role+'.log'),'utf8')))
  }
  if(await check())return
  await sleep(250)
 }
 throw Error('Timed out waiting for '+label)
}
function launch(d){
 const folder=join(avdHome,d.name+'.avd')
 fs.mkdirSync(folder)
 const template=fs.readFileSync(join(home,'.android/avd/Pixel_10.avd/config.ini'),'utf8')
 const cfg=Object.fromEntries(template.split('\n').filter(v=>v.includes('=')).map(v=>v.split('=').map(x=>x.trim())))
 Object.assign(cfg,{'AvdId':d.name,'avd.ini.displayname':d.name,'hw.lcd.width':720,'hw.lcd.height':1600,'hw.lcd.density':300,'hw.ramSize':3072,'hw.cpu.ncore':2,'hw.camera.back':'none','hw.camera.front':'none','hw.sdCard':'no','showDeviceFrame':'no','skin.name':'720x1600','skin.path':'720x1600','disk.dataPartition.path':'<temp>'})
 for(const k of Object.keys(cfg))if(String(cfg[k]).startsWith('/'))delete cfg[k]
 fs.writeFileSync(join(folder,'config.ini'),Object.entries(cfg).map(([k,v])=>k+'='+v).join('\n')+'\n')
 fs.writeFileSync(join(avdHome,d.name+'.ini'),'avd.ini.encoding=UTF-8\npath='+folder+'\ntarget=android-37.0\n')
 fs.writeFileSync(join(folder,'emulator-user.ini'),'window.x = '+(d===C?35:580)+'\nwindow.y = 55\nwindow.scale = 0.45\n')
 const fd=fs.openSync(join(out,d.role+'.log'),'w')
 d.proc=spawn(emulator,['-avd',d.name,'-port',String(d.port),'-no-snapshot','-no-audio','-no-boot-anim','-no-metrics','-gpu','swiftshader','-feature','-Vulkan'],{env:{...process.env,ANDROID_AVD_HOME:avdHome,ANDROID_HOME:sdk},stdio:['ignore',fd,fd]})
 fs.closeSync(fd)
}
async function setup(d){
 await ready(d,{on,shell,waitFor,sleep,log})
 await shell(d,'settings','put','system','show_touches','1').catch(()=>log(d.role,'touch indicator unavailable'))
 await on(d,'reverse','tcp:4173','tcp:4173')
 if(!d.installed){
  const installed=await on(d,'install','-r',d.role+'.apk')
  if(!installed.includes('Success'))throw Error(installed)
  d.installed=true
 }
 d.view=null
 await shell(d,'am','start','-W','-n','local.handhelp.'+d.role+'/local.handhelp.Main')
 await waitFor(d.role+' WebView',()=>d.view?.buttons?.length,45000)
 log(d.role,'ready')
}
async function record(d){
 d.path='/sdcard/handhelp.mp4'
 d.rec=spawn(adb,['-s',d.serial,'shell','screenrecord','--size','720x1600','--bit-rate','5000000','--time-limit','180',d.path],{stdio:['ignore','ignore','pipe']})
 d.rec.stderr.on('data',b=>log(d.role,b.toString()))
 d.done=once(d.rec,'exit')
}
async function stop(d){
 if(!d.rec)return
 if(!stopped(d.rec))await shell(d,'pkill','-2','screenrecord').catch(()=>{})
 await Promise.race([d.done,sleep(7000,undefined,{ref:false})])
 await on(d,'pull',d.path,join(out,d.role+'.mp4'))
}
async function tap(d,label){
 const button=d.view.buttons.find(b=>b.label===label)
 if(!button)throw Error('Missing '+label+' on '+d.role)
 if(!/^\d$/.test(label))log('Tap',d.role,label,Math.round(button.x),Math.round(button.y+d.inset))
 await shell(d,'input','tap',String(Math.round(button.x)),String(Math.round(button.y+d.inset)))
}
const state=async d=>service.snapshot(d.view.actorId)
async function show(d,label,next){
 await tap(d,label)
 await waitFor(next,()=>d.view.buttons.some(b=>b.label===next))
 log('PASS',d.role,label)
 await sleep(2300)
}
async function step(d,label,stage){
 const before=(await state(C)).version
 await tap(d,label)
 await waitFor(label,()=>devices.every(x=>x.view.version>before&&x.view.stage===stage))
 const [customer,runner]=await Promise.all(devices.map(state))
 if([customer,runner].some(s=>(s.task?.status||'Ready')!==stage)||runner.task?.code||customer.task?.id!==runner.task?.id)throw Error('Role mismatch')
 if(label==='Review request'&&(!customer.task?.reviewed||!runner.task?.reviewed))throw Error('Missing offer review')
 if(label==='Confirm cancellation'&&customer.last?.kind!=='cancel')throw Error('Missing cancellation')
 if(stage==='Delivered'&&customer.task?.code)throw Error('Handover code still present')
 log('PASS',label,'->',stage,'request',customer.task?.id??customer.last?.id??'-')
 await sleep(3500)
}
// Calibrate against the dark test action in a real screenshot, including
// letterboxing, system bars and the actual WebView origin on this device.
async function calibrate(d){
 const png=join(out,d.role+'-start.png')
 await shell(d,'screencap','-p','/sdcard/start.png')
 await on(d,'pull','/sdcard/start.png',png)
 const {stdout:rgb}=await promisify(execFile)(ffmpeg,['-v','error','-i',png,'-f','rawvideo','-pix_fmt','rgb24','-'],{encoding:'buffer',maxBuffer:6000000})
 if(rgb.length!==720*1600*3)throw Error('Unexpected emulator size')
 let rows=[]
 for(let y=1320;y<1600;y++){
  let n=0
  for(let x=0;x<720;x+=4){
   const i=(720*y+x)*3
   if(rgb[i]<70&&rgb[i+1]<65&&rgb[i+2]<90)n++
  }
  if(n>90){if(rows.length&&y>rows.at(-1)+2)break;rows.push(y)}
 }
 if(rows.length<40)throw Error('No visible action button on '+d.role)
 const middle=(rows[0]+rows.at(-1))/2
 const target=d.view.buttons.find(b=>b.label==='Use test profile')
 d.inset=middle-target.y
 log('Calibrated',d.role,'button centre',middle,'offset',d.inset)
}
async function execute(){
 log('Output:',out)
 for(const file of [adb,emulator,ffmpeg])fs.accessSync(file,fs.constants.X_OK)
 if(['customer.apk','runner.apk','SHA256SUMS'].some(file=>!fs.existsSync(file))){
  log('Building missing Android test packages')
  await run('/bin/bash',['build.sh'],120000)
 }
 await run('/usr/bin/shasum',['-a','256','-c','SHA256SUMS'])
 server.listen(4173,'127.0.0.1')
 await once(server,'listening')
 await run(adb,['start-server'])
 const existing=await run(adb,['devices'])
 if(devices.some(d=>existing.includes(d.serial)))throw Error('Emulator ports 5580/5582 already in use')
 log('Starting two temporary Android devices')
 launch(C)
 await waitFor('customer display startup',async()=>{
  try{return await shell(C,'getprop','sys.boot_completed')==='1'}catch{return false}
 },240000)
 launch(R)
 await replayLoop()
}
async function signup(d,name,number,next){
 d.form=null
 await show(d,'New here? Create account','Already registered? Log in')
 await tap(d,'Continue with mobile')
 async function enter(field,value){
  await waitFor(d.role+' focus '+field,()=>d.form?.focus===field)
  await sleep(750)
  await shell(d,'input','text',value)
  await waitFor(d.role+' entry '+field,()=>d.form?.fields[field]===value.length)
  await sleep(850)
  await shell(d,'input','keyevent','KEYCODE_TAB')
 }
 async function submitForm(){
  await waitFor(d.role+' submit focus',()=>d.form?.focus==='save')
  await sleep(600)
  await shell(d,'input','keyevent','KEYCODE_ENTER')
 }
 await enter('name',name)
 await enter('phone',number)
 await submitForm()
 await waitFor(d.role+' local verification',()=>d.form?.otp&&d.form.focus==='code')
 await enter('code',d.form.otp)
 await submitForm()
 await waitFor(d.role+' signed up',()=>d.view?.actorId?.startsWith(d.role+'-test-')&&d.view.buttons.some(b=>b.label===next))
 if((await state(d)).user.name!==name)throw Error('Wrong signup profile')
 log('PASS',d.role,'mobile signup and local OTP')
 await sleep(2000)
}
async function runFlow(){
 await sleep(900)
 await Promise.all(devices.map(calibrate))
 for(const d of devices){
  const lines=fs.readFileSync(join(root,d.role+'.log'),'utf8')
  if(/Failed to create (window surface for )?DisplaySurfaceGl|Failed to make display surface context current/.test(lines))log('WARNING',d.role,'host surface error. Inspect live Android mirror.')
 }
 log('Live displays:',origin+'/live')
 await run('/usr/bin/open',[origin+'/live']).catch(()=>log('Open the live URL manually'))
 await sleep(2300)
 await Promise.all(devices.map(record))
 await sleep(2000)
 if(devices.some(d=>stopped(d.rec)))throw Error('Android screenrecord exited early')
 await signup(C,'Ravi','9000000001','Book pickup')
 await signup(R,'Kiran','9000000002','Go online')
 await show(C,'Book pickup','Request pickup')
 await step(R,'Go online','Ready')
 await step(C,'Request pickup','Searching')
 await step(R,'Review request','Searching')
 const cancelledId=(await state(C)).task.id
 await show(C,'Cancel request','Confirm cancellation')
 await step(C,'Confirm cancellation','Ready')
 await show(C,'Book pickup','Request pickup')
 await step(C,'Request pickup','Searching')
 await step(R,'Review request','Searching')
 if((await state(C)).task.id===cancelledId)throw Error('Rebooking reused the cancelled request')
 await step(R,'Accept pickup','Assigned')
 await step(R,'Reached pickup','At pickup')
 await step(R,'Parcel collected','Collected')
 await step(R,'Reached drop-off','At drop')
 const code=(await state(C)).task.code
 for(let i=0;i<4;i++){
  await tap(R,code[i])
  await waitFor('keypad digit '+(i+1),()=>R.view.count===i+1)
  await sleep(450)
 }
 await step(R,'Confirm delivery','Delivered')
 await sleep(2600)
 await Promise.all(devices.map(async d=>{
  await shell(d,'screencap','-p','/sdcard/end.png')
  await on(d,'pull','/sdcard/end.png',join(out,d.role+'-end.png'))
 }))
 await Promise.all(devices.map(stop))
 const output=join(out,'Hand-Help-Android.mp4')
 await combine(ffmpeg,out,output)
 log('PASS both recorded endings match the original screens')
 log('PASS Android recording:',output)
 await run('/usr/bin/open',[output]).catch(()=>log('Video saved',output))
}
async function replayLoop(){
 let attempt=1
 for(;;){
  try{
   if(attempt>1){
    out=join(root,'retry-'+attempt)
    fs.mkdirSync(out,{recursive:true})
    log('Retry output:',out)
    await Promise.all(devices.filter(d=>d.owned).map(d=>shell(d,'am','force-stop','local.handhelp.'+d.role).catch(()=>{})))
    server.closeAllConnections()
    await sleep(100)
    service.close()
    service=backend(join(out,'test.sqlite'))
    app=handler(service,authentication(service,{}))
    for(const d of devices){d.rec=null;d.view=null; if(d.owned)await shell(d,'pm','clear','local.handhelp.'+d.role)}
   }
   const results=await Promise.allSettled(devices.map(async d=>{
    for(let retry=0;;retry++){
     try{await setup(d);return}
     catch(e){
      if(retry>=2||!d.owned||stopped(d.proc))throw e
      log(d.role,'Retrying setup',e.message)
      await shell(d,'am','force-stop','local.handhelp.'+d.role).catch(()=>{})
      await sleep(2000)
     }
    }
   }))
   for(const r of results)if(r.status==='rejected')throw r.reason
   await runFlow()
   process.exitCode=0
  }catch(e){
   log('FAILED',e.message)
   await evidence()
   process.exitCode=1
  }
  if(!process.stdin.isTTY||devices.some(d=>stopped(d.proc)))return
  log('PAUSED: both emulators and the backend will stay open. Press Enter to repeat or type q to close.')
  const rl=createInterface({input:process.stdin,output:process.stdout})
  let reply
  try{reply=await rl.question('Hand Help > ')}finally{rl.close()}
  if(reply.trim().toLowerCase()==='q')return
  attempt++
 }
}
async function evidence(){
 for(const d of devices)if(d.owned){
  await shell(d,'screencap','-p','/sdcard/fail.png').then(()=>on(d,'pull','/sdcard/fail.png',join(out,d.role+'-fail.png'))).catch(()=>{})
  if(d.rec)await stop(d).catch(()=>{})
 }
}
let cleaning=false
async function cleanup(){
 if(cleaning)return
 cleaning=true
 for(const d of devices){
  if(d.owned)await on(d,'emu','kill').catch(()=>{})
  if(d.proc&&!stopped(d.proc))d.proc.kill('SIGTERM')
 }
 server.close();server.closeAllConnections()
 service.close()
 if(devices.every(d=>!d.proc||stopped(d.proc)))fs.rmSync(avdHome,{recursive:true,force:true})
}
process.on('SIGINT',async()=>{await cleanup();process.exit(130)})
try{await execute()}catch(e){
 log('FAILED',e.message)
 await evidence()
 process.exitCode=1
}finally{await cleanup()}
