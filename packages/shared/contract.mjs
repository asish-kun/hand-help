export const stages=['Searching','Assigned','At pickup','Collected','At drop','Delivered']
export const actions=['create','accept','arrive','collect','reach','deliver']
export const fields={pickup:40,pnote:80,drop:40,dnote:80,item:40,note:120}
export const sample={pickup:'Magunta Layout',pnote:'Gate 2, near the main entrance',drop:'Dargamitta',dnote:'Main Road, first floor',item:'Blue envelope',note:'Collect it from reception.'}
export function command(key,state,draft,digits){
 const task=state.task
 const stage=task?stages.indexOf(task.status)+1:0
 const action=key==='next'?actions[stage]:key==='verify'?'deliver':key==='reset'?'dismiss':key
 const input=action==='create'?{...draft}:action==='deliver'?{code:digits}:{}
 return {action,input,id:task?.id??null,version:state.version}
}
