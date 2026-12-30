import {randomBytes,createHash,randomInt} from 'node:crypto'

const origin='http://127.0.0.1:4173'
const token=()=>randomBytes(32).toString('base64url')
function check(ok,message,status=400){
 if(!ok)throw Object.assign(Error(message),{status})
}
export function authentication(service,env=process.env,request=fetch){
 const url=env.HH_AUTH_URL,key=env.HH_AUTH_KEY
 const demo=!url&&!key
 if(!demo&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key))throw Error('Set both HH_AUTH_URL and HH_AUTH_KEY')
 const runners=JSON.parse(env.HH_APPROVED_RUNNERS||'{}')
 const sessions=new Map(),pending=new Map(),cooldown=new Map()
 const get=(req,name)=>req.headers.cookie?.split('; ').find(x=>x.startsWith(name+'='))?.slice(name.length+1)
 const cookie=(res,name,value,seconds)=>res.setHeader('Set-Cookie',name+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+seconds)
 function resolve(req,slot){
  const id=get(req,'hh_'+slot)
  const entry=sessions.get(id)
  return entry&&entry.until>Date.now()&&entry.slot===slot?entry:null
 }
 async function provider(path,body){
  const r=await request(url+'/auth/v1/'+path,{method:'POST',headers:{apikey:key,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
  check(r.ok,'Verification failed. Check the code or try again.',422)
  return r.json()
 }
 function session(res,slot,actor){
  const id=token()
  sessions.set(id,{actor,slot,until:Date.now()+3600000})
  cookie(res,'hh_'+slot,id,3600)
  return {signedIn:true}
 }
 async function action(req,res,slot,op,body){
  const role=slot==='customer'?'customer':'runner'
  const existing=resolve(req,slot)
  const now=Date.now()
  for(const map of [sessions,pending])for(const [id,item] of map)if(item.until<=now)map.delete(id)
  for(const [id,end] of cooldown)if(end<=now)cooldown.delete(id)
  if(op==='status')return {signedIn:!!existing,demo}
  if(op==='logout'){
   if(existing){
    const state=service.snapshot(existing.actor)
    check(!state.online,'Finish your task and go offline first.',409)
    sessions.delete(get(req,'hh_'+slot))
   }
   cookie(res,'hh_'+slot,'',0)
   return {signedIn:false}
  }
  if(op==='demo'){
   check(demo,'Test profiles are disabled.',403)
   return session(res,slot,slot)
  }
  if(op==='begin'){
   const {method,phone,signup,name}=body
   check(method==='mobile'||role==='customer'&&['google','apple'].includes(method),'Mobile login only for runners.',403)
   check(!signup||typeof name==='string'&&name.trim().length>0&&name.length<=32,'Enter your name.')
   const id=token(),f={slot,role,method,signup:signup===true,name,until:now+300000,tries:0}
   const result={demo}
   if(method==='mobile'){
    check(typeof phone==='string'&&/^\+91[6-9]\d{9}$/.test(phone),'Enter a valid Indian mobile number.')
    check(!cooldown.has(phone),'Wait 30 seconds before resending.',429)
    cooldown.set(phone,now+30000)
    f.phone=phone
    if(demo)result.testCode=f.code=String(randomInt(100000,1000000))
    else await provider('otp',{phone,channel:'sms',create_user:f.signup})
   }else if(!demo){
    f.verifier=token()
    f.state=token()
    const args=new URLSearchParams({provider:method,redirect_to:origin+'/auth/callback/'+f.state,code_challenge:createHash('sha256').update(f.verifier).digest('base64url'),code_challenge_method:'s256'})
    result.url=url+'/auth/v1/authorize?'+args
   }
   cookie(res,'flow_'+slot,id,300)
   pending.set(id,f)
   return result
  }
  check(op==='finish','Unknown auth action')
  const id=get(req,'flow_'+slot),f=pending.get(id)
  check(f&&f.slot===slot&&f.until>now,'Session expired. Start again.',401)
  if(f.method!=='mobile'&&!demo&&!f.identity&&!f.failed)return {waiting:true}
  check(!f.busy&&f.tries++<5,'Start a new verification.',429)
  f.busy=true
  try{
   let identity
   if(f.method==='mobile'){
    check(/^\d{6}$/.test(body.code),'Enter all six digits.')
    if(demo){
     check(body.code===f.code,'Incorrect code. Try again.',422)
     identity='test-'+createHash('sha256').update(f.phone).digest('hex')
    }else{
     const result=await provider('verify',{phone:f.phone,token:body.code,type:'sms'})
     check(result.user?.id&&result.user.phone_confirmed_at&&result.user.phone.replace(/^\+/, '')===f.phone.slice(1),'Mobile verification failed.',403)
     identity=result.user.id
    }
   }else if(demo)identity='test-'+f.method
   else {check(f.identity,'Sign-in cancelled. Try again.',403);identity=f.identity}
   const actor=role+'-'+identity
   if(!demo&&role==='runner')check(runners[f.phone],'Runner approval required.',403)
   const vehicle=demo?'Test '+identity.slice(-8):runners[f.phone]
   service.profile(actor,role,f.name,f.signup,vehicle)
   pending.delete(id)
   return session(res,slot,actor)
  }finally{f.busy=false}
 }
 async function callback(path){
  const u=new URL(path,origin)
  const f=[...pending.values()].find(v=>v.state&&v.state===u.pathname.split('/').at(-1))
  check(f&&f.until>Date.now()&&!f.used,'Expired request.')
  f.used=true
  try{
   const code=u.searchParams.get('code')
   check(code,'Cancelled')
   const result=await provider('token?grant_type=pkce',{auth_code:code,code_verifier:f.verifier})
   check(result.user?.id,'No identity')
   f.identity=result.user.id
  }catch{f.failed=true}
  return f.failed?'Sign-in cancelled. Return to Hand Help.':'Verified. Return to Hand Help to continue.'
 }
 return {action,resolve,callback}
}
