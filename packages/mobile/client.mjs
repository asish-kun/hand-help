// Apply each revision once even when the stream arrives before the POST response.
export function connect(actor,render,notice){
 const base='/v1/'+actor
 let version=-1,busy=false,connection=0
 const stream=new EventSource(base+'/events')
 function apply(data){
  if(data.version<=version)return
  version=data.version
  render(data)
 }
 stream.onmessage=e=>apply(JSON.parse(e.data))
 stream.onerror=async()=>{
  notice('Disconnected · reconnecting…')
  if(typeof location==='undefined')return
  try{
   const r=await fetch(base+'/state')
   if(r.status===401){stream.close();location.reload()}
  }catch{ /* EventSource retries network failures. */ }
 }
 stream.onopen=()=>{
  // The initial snapshot on each connection is authoritative, even after a DB reset.
  connection++
  version=-1
  notice('')
 }
 return async cmd=>{
  if(busy)return
  if(stream.readyState!==1)return notice('Disconnected · reconnecting…')
  const sentOn=connection
  busy=true
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),7000)
  try{
   const r=await fetch(base+'/commands',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...cmd,requestId:crypto.randomUUID()}),signal:controller.signal})
   const data=await r.json()
   if(sentOn!==connection)return
   if(r.status===401){stream.close();location.reload();return}
   if(data.state)apply(data.state)
   if(r.status===409){
    const latest=await (await fetch(base+'/state',{signal:controller.signal})).json()
    if(sentOn!==connection)return
    apply(latest)
   }
   notice(data.error||'')
  }catch{notice('Check task status before retrying.')}
  finally{clearTimeout(timer);busy=false}
 }
}
