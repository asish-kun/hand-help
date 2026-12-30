import {screen} from './ui.mjs'
import {connect} from './client.mjs'
import {sample,fields,command} from '../shared/contract.mjs'

const actor=location.pathname.slice(1)
if(!actor||actor==='index.html'){
 document.body.innerHTML='<div id="desk"><article><h2>Customer</h2><iframe title="Customer" src="/customer"></iframe></article><article><h2>Runner</h2><iframe title="Runner" src="/runner"></iframe></article></div>'
}else{
 document.title='Hand Help · '+actor
 const doc=document,q=s=>doc.querySelector(s),modal=q('dialog'),ctx=q('canvas').getContext('2d')
 ctx.scale(2,2)
 let draft={...sample},state={user:{name:'',role:actor==='customer'?'customer':'runner'},version:0},digits='',timer
 let page='login',demo=false,submit,expires=0
 const customer=actor==='customer'
 async function auth(op,data={}){
  const r=await fetch('/auth/'+actor+'/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const body=await r.json()
  if(!r.ok)throw Error(body.error)
  return body
 }
 function failed(e){notice(e.message||'Please try again.')}
 function start(){
  if(submit)return
  page=customer?'home':'task'
  submit=connect(actor,update,notice)
 }
 function login(method){
  const signup=page==='signup'
  const entries=signup?[['name','Your name']]:[]
  if(method==='mobile')entries.push(['phone','Indian mobile number (+91)'])
  const title=method==='mobile'?'Mobile number':method==='google'?'Google':'Apple'
  dialog((signup?'Join with ':'Log in with ')+title,demo?'Test mode. Use fictitious details. No SMS or provider login will occur.':'Complete verification to continue.',entries,async v=>{
   const phone='+91'+(v.phone||'').replace(/[^0-9]/g,'').replace(/^91(?=\d{10}$)/,'')
   const result=await auth('begin',{method,signup,phone,name:v.name})
   if(method==='mobile'){
    function verify(message){
     dialog('Check your code',message,[['code','Six-digit code']],async input=>{
      try{await auth('finish',input);start()}
      catch(e){if(e.message.includes('expired')||e.message.includes('account')||e.message.includes('approval')||e.message.includes('new verification'))throw e;verify(e.message+' '+hint)}
     },'Verify')
    }
    const hint=result.demo?'Test code '+result.testCode:'Enter the code sent by SMS.'
    verify(hint)
   }else if(result.demo){await auth('finish');start()}
   else{
    const link=doc.createElement('a')
    link.href=result.url
    link.textContent='Open '+title+' sign-in'
    link.target=/; wv\)/.test(navigator.userAgent)?'_self':'_blank'
    link.rel='noopener noreferrer'
    dialog('Continue in your browser','Return here after sign-in.')
    q('#fields').append(link)
    for(let i=0;i<120&&modal.open;i++){
     await new Promise(resolve=>setTimeout(resolve,2000))
     if(!modal.open)return
     const status=await auth('finish')
     if(status.signedIn){modal.close();start();return}
    }
    if(modal.open){modal.close();notice('Sign-in timed out. Try again.')}
   }
  },method==='mobile'?(demo?'Get test code':'Send code'):'Continue')
 }
 function notice(msg){
  clearTimeout(timer)
  q('#message').textContent=msg
  if(msg&&!msg.startsWith('Disconnected'))timer=setTimeout(()=>notice(''),4000)
 }
 function dialog(title,text,items=[],submit,label='Save'){
  q('h3').textContent=title
  q('p').textContent=text
  q('#fields').replaceChildren()
  for(const [key,name] of items){
   const l=document.createElement('label'),input=document.createElement('input')
   l.textContent=name;input.name=key;input.maxLength=fields[key]||({name:32,phone:15,code:6})[key]
   input.required=true;input.value=draft[key]||'';if(key==='phone'||key==='code')input.inputMode='numeric'
   l.append(input);q('#fields').append(l)
  }
  q('#save').hidden=!submit;q('#save').textContent=label
  q('#close').onclick=()=>modal.close()
  q('form').onsubmit=e=>{
   e.preventDefault()
   const values=Object.fromEntries(new FormData(e.target))
   if(Object.values(values).some(v=>!v.trim())){q('p').textContent='Please complete all fields.';return}
   modal.close();Promise.resolve(submit?.(values)).catch(failed)
  }
  modal.showModal()
 }
 const edits={pickup:[['pickup','Pickup'],['pnote','Landmark']],drop:[['drop','Drop-off'],['dnote','Landmark']],item:[['item','Parcel'],['note','Instructions']]}
 function act(key){
  if(key==='login'||key==='signup'||key==='home'){page=key;paint();return}
  if(key==='demo')return auth('demo').then(start).catch(failed)
  if(['google','apple','mobile'].includes(key))return login(key)
  if(key==='book'||key==='keep'){page='task';paint();return}
  if(key==='cancel'||key==='release'){page=key;paint();return}
  if(key==='doCancel')key='cancel'
  if(key==='doRelease')key='release'
  if(Object.hasOwn(edits,key))return dialog('Edit '+edits[key][0][1],'The demo route stays fixed.',edits[key],v=>{Object.assign(draft,v);paint()})
  const t=state.task
  if(key==='account')return dialog(state.user.name,state.online?'Go offline before logging out.':'Hand Help · '+state.user.role,[],state.online?null:async()=>{await auth('logout');location.reload()},'Log out')
  if(key==='details')return dialog('Request #'+t.id,[t.pickup,t.pnote,'',t.drop,t.dnote,'',t.item,t.note].join('\n'))
  if(key==='del'||/^\d$/.test(key)){
   digits=key==='del'?digits.slice(0,-1):(digits+key).slice(0,4)
   paint()
   return
  }
  if(key==='verify'&&digits.length!==4)return notice('Enter all four digits.')
  const cmd=command(key,state,draft,digits)

  if(key==='verify'){digits='';paint()}
  submit(cmd)
 }
 function paint(){
  if(state.task?.offer)state.task.remaining=Math.max(0,expires-Date.now())
  const buttons=screen(ctx,state,draft,digits,page,demo)
  q('canvas').setAttribute('aria-label',[state.task?.status,state.task?.pickup,state.task?.drop,state.task?.item,state.task?.code].filter(Boolean).join(' · ')||actor)
  q('section').replaceChildren(...buttons.map(({x,y,w,h,key,label})=>{
   const b=doc.createElement('button')
   b.setAttribute('aria-label',label)
   Object.assign(b.style,{left:x/3.9+'%',top:y/8.44+'%',width:w/3.9+'%',height:h/8.44+'%'})
   b.onclick=()=>act(key)
   return b
  }))
 }
 function update(next){
  const previous=state.task
  if(next.task?.offer)expires=Date.now()+next.task.remaining
  if(next.task&&(!previous||previous.status!==next.task.status))page='task'
  if(previous&&!next.task){
   page=customer?'home':'task'
   if(next.last?.kind==='cancel')notice('Pickup cancelled')
   if(next.last?.kind==='expired')notice('Offer expired. Go online to resume.')
  }
  if(state?.task?.id!==next.task?.id||state?.task?.status!==next.task?.status){
   digits=''
   if(modal.open)modal.close()
  }
  state=next;paint()
 }
 setInterval(()=>{if(state.task?.offer&&!modal.open&&page==='task'){state.task.remaining=Math.max(0,expires-Date.now());screen(ctx,state,draft,digits,page,demo)}},1000)
 auth('status').then(info=>{demo=info.demo;if(info.signedIn)start();else paint()}).catch(failed)
 document.addEventListener('keydown',e=>{
  if(actor==='customer'||state?.task?.status!=='At drop'||modal.open)return
  if(/^\d$/.test(e.key))act(e.key)
  if(e.key==='Backspace')act('del')
  if(e.key==='Enter'&&e.target.tagName!=='BUTTON')act('verify')
 })
}
