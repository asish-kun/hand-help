import {openStore} from './store.mjs'
import {randomInt,randomUUID} from 'node:crypto'
import {stages,actions,fields} from '../../packages/shared/contract.mjs'

function requireThat(ok,message='That task changed. Please check again.',status=409){
 if(!ok)throw Object.assign(new Error(message),{status})
}
export function backend(file=':memory:',generate=()=>String(randomInt(1000,10000)),now=Date.now){
 const {one,write,transaction,close}=openStore(file)
 const version=()=>one('SELECT coalesce(max(seq),0) AS v FROM events').v
 function snapshot(actor){
  const user=one('SELECT id,name,role FROM users WHERE id=?',actor)
  requireThat(user,'Unknown demo user',403)
  const customer=user.role==='customer'
  const active=customer?one('SELECT id FROM tasks WHERE customer=? AND closed IS NULL',actor)
    :one('SELECT id FROM tasks WHERE runner=? AND closed IS NULL',actor)
     ||one("SELECT task id FROM offers WHERE runner=? AND status='pending'",actor)
  const current=active||one('SELECT task id FROM receipts WHERE actor=?',actor)
  const state={version:version(),user}
  state.last=one(`SELECT e.kind,t.id FROM events e JOIN tasks t ON t.id=e.task
    WHERE t.customer=? OR e.actor=? OR EXISTS(SELECT 1 FROM offers o WHERE o.task=t.id AND o.runner=? AND o.answered=e.at)
    ORDER BY e.seq DESC LIMIT 1`,actor,actor,actor)
  if(!customer)state.vehicle=one('SELECT vehicle FROM runners WHERE id=?',actor).vehicle
  if(!customer)state.online=!!one('SELECT online FROM runners WHERE id=?',actor).online
  if(current){
   const t=one(`SELECT t.id,t.pickup,t.pnote,t.destination AS "drop",t.dnote,t.item,t.note,t.status,t.runner,
    u.name AS name,r.vehicle FROM tasks t LEFT JOIN users u ON t.runner=u.id LEFT JOIN runners r ON t.runner=r.id WHERE t.id=?`,current.id)
   if(customer && t.runner && !t.status.startsWith('Delivered'))t.code=one('SELECT code FROM tasks WHERE id=?',t.id).code
   if(t.status==='Searching'){
    const offer=one("SELECT id,created FROM offers WHERE task=? AND status='pending'",t.id)
    if(offer){
     t.offer=offer.id
     t.remaining=Math.max(0,offer.created+45000-now())
     t.reviewed=!!one("SELECT 1 FROM reviews WHERE offer=?",offer.id)
    }
   }
   state.task=t
  }
  return state
 }
 // One pending offer per task. The demo rotates among online, pre-approved runners.
 function dispatch(time){
  for(;;){
  const task=one(`SELECT id FROM tasks WHERE status='Searching' AND NOT EXISTS
   (SELECT 1 FROM offers WHERE task=tasks.id AND status='pending') ORDER BY id LIMIT 1`)
  if(!task)return
  const available=one(`SELECT id FROM runners WHERE online=1
    AND NOT EXISTS(SELECT 1 FROM tasks WHERE runner=runners.id AND closed IS NULL)
    AND NOT EXISTS(SELECT 1 FROM offers WHERE runner=runners.id AND status='pending')
    ORDER BY id LIMIT 1`)
  if(!available)return
  write("INSERT INTO offers(task,runner,status,created) VALUES(?,?,'pending',?)",task.id,available.id,time)
 }
 }
 function expire(){
  const time=now()
  if(!one("SELECT id FROM offers WHERE status='pending' AND created<=?",time-45000))return false
  return transaction(()=>{
   let offer
   while((offer=one("SELECT * FROM offers WHERE status='pending' AND created<=?",time-45000))){
    write("UPDATE offers SET status='withdrawn',answered=? WHERE id=?",time,offer.id)
    write('UPDATE runners SET online=0 WHERE id=?',offer.runner)
    write("INSERT INTO events(task,actor,kind,at,request_id) VALUES(?,?,'expired',?,?)",offer.task,offer.runner,time,randomUUID())
   }
   dispatch(time)
   return true
  })
 }
 function profile(id,role,name,signup,vehicle){
  return transaction(()=>{
   const row=one('SELECT * FROM users WHERE id=?',id)
   if(row){requireThat(row.role===role,'Wrong account type',403);return row}
   requireThat(signup,'Create an account first.',403)
   requireThat(typeof name==='string'&&name.trim()&&name.length<=32,'Enter your name.',422)
   if(role==='runner')requireThat(vehicle&&!one('SELECT 1 FROM runners WHERE vehicle=?',vehicle),'Runner approval required.',403)
   write('INSERT INTO users VALUES(?,?,?)',id,name.trim(),role)
   if(role==='runner')write('INSERT INTO runners(id,vehicle) VALUES(?,?)',id,vehicle)
   return {id,name:name.trim(),role}
  })
 }
 function execute(actor,cmd){
  expire()
  return transaction(()=>{
   const s=snapshot(actor)
   const {action,id,input={},requestId}=cmd
   requireThat(typeof requestId==='string'&&/^[a-zA-Z0-9_-]{8,80}$/.test(requestId),'Missing request ID',400)
   const prior=one('SELECT kind FROM events WHERE actor=? AND request_id=?',actor,requestId)
   if(prior){requireThat(prior.kind===action||prior.kind==='wrong-code'&&action==='deliver');return {changed:false,state:s,error:prior.kind==='wrong-code'?'Incorrect code':undefined}}
   requireThat(cmd.version===s.version && id===(s.task?.id??null))
   requireThat(input&&typeof input==='object'&&!Array.isArray(input),'Invalid fields',400)
   const time=now(),customer=s.user.role==='customer',t=s.task
   let eventId=id,kind=action,error
   if(action==='create'){
    requireThat(customer&&!t)
    const values=Object.entries(fields).map(([key,max])=>{
     const v=input[key]
     requireThat(typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x1f]/.test(v),'Check '+key,422)
     return v.trim()
    })
    requireThat(values[0].toLowerCase()!==values[2].toLowerCase(),'Choose different stops',422)
    eventId=one('SELECT coalesce(max(id),1000)+1 id FROM tasks').id
    write(`INSERT INTO tasks(id,customer,pickup,pnote,destination,dnote,item,note,status,code,created)
     VALUES(?,?,?,?,?,?,?,?,'Searching',?,?)`,eventId,actor,...values,generate(),time)
   }else if(action==='online'||action==='offline'){
    requireThat(!customer&&!t&&s.online!==(action==='online'))
    write('UPDATE runners SET online=? WHERE id=?',Number(action==='online'),actor)
   }else{
    requireThat(t)
    if(action==='dismiss'){
     requireThat(t.status==='Delivered')
     write('DELETE FROM receipts WHERE actor=?',actor)
    }else if(action==='cancel'){
     requireThat(customer&&['Searching','Assigned','At pickup'].includes(t.status),'The parcel can no longer be cancelled.')
     if(t.runner)write("UPDATE offers SET answered=? WHERE task=? AND status='accepted'",time,id)
     write("UPDATE offers SET status='withdrawn',answered=? WHERE task=? AND status='pending'",time,id)
     write("UPDATE tasks SET status='Cancelled',runner=NULL,closed=?,code=NULL WHERE id=?",time,id)
    }else if(action==='review'){
     requireThat(!customer&&s.online&&t.offer&&!t.reviewed)
     write('INSERT INTO reviews VALUES(?,?)',t.offer,time)
    }else if(action==='release'){
     requireThat(!customer&&t.runner===actor&&['Assigned','At pickup'].includes(t.status))
     write("UPDATE tasks SET status='Searching',runner=NULL,code=? WHERE id=?",generate(),id)
     write('UPDATE runners SET online=0 WHERE id=?',actor)
    }else if(action==='skip'||action==='accept'){
     requireThat(!customer&&s.online&&t.status==='Searching')
     if(action==='accept')requireThat(t.reviewed,'Open the offer before accepting it.')
     requireThat(write("UPDATE offers SET status=?,answered=? WHERE task=? AND runner=? AND status='pending'",action==='skip'?'skipped':'accepted',time,id,actor).changes===1)
     if(action==='skip')write('UPDATE runners SET online=0 WHERE id=?',actor)
     else{
      write("UPDATE tasks SET runner=?,status='Assigned' WHERE id=?",actor,id)
      write('DELETE FROM receipts WHERE actor=?',actor)
     }
    }else{
     const i=stages.indexOf(t.status)+1
     requireThat(!customer&&t.runner===actor&&i>=2&&i<stages.length&&actions[i]===action)
     if(action==='deliver'){
      const secret=one('SELECT code,failures,retry_after FROM tasks WHERE id=?',id)
      requireThat(time>=secret.retry_after,'Too many attempts. Wait 30 seconds.',429)
      if(input.code!==secret.code){
       const failures=secret.failures+1
       write('UPDATE tasks SET failures=?,retry_after=? WHERE id=?',failures,failures%5===0?time+30000:0,id)
       error='Incorrect code. Check with the customer.'
       kind='wrong-code'
      }else{
       write("UPDATE tasks SET status='Delivered',code=NULL,closed=? WHERE id=?",time,id)
       for(const who of [one('SELECT customer FROM tasks WHERE id=?',id).customer,actor])write('INSERT OR REPLACE INTO receipts VALUES(?,?)',who,id)
      }
     }else write('UPDATE tasks SET status=? WHERE id=?',stages[i],id)
    }
   }
   dispatch(time)
   write('INSERT INTO events(task,actor,kind,at,request_id) VALUES(?,?,?,?,?)',eventId,actor,kind,time,requestId)
   return {changed:true,state:snapshot(actor),error}
  })
 }
 return {snapshot,execute,expire,profile,close}
}
