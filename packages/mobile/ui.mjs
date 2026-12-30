import {customer,home} from '../../apps/customer/screens.mjs'
import {runner} from '../../apps/runner/screens.mjs'
const D='#211f2c',M='#686775',P='#553acc',L='#efebff',W='#ffffff',O='#ff8053',G='#11775b',B='#e9e8ee',F='#f6f5f9'
import {stages,sample} from '../shared/contract.mjs'
export function screen(c,state,draft=sample,digits='',page='task',demo=true){
 const hit=[],task=state.task,role=state.user.role
 const n=task?stages.indexOf(task.status)+1:0
 const data=task||draft
 const name=task?.name||state.user.name
 const online=state.online

function box(x,y,w,h,r,f){c.fillStyle=f;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
function dot(x,y,r,f){box(x-r,y-r,r*2,r*2,r,f)}
function t(v,x,y,z=15,f=D,b=0,a='start',id=''){
 if(id){
  v=id.startsWith('digit')?digits[id.slice(-1)]||'–':id==='mapPickup'?data.pickup:id==='mapDrop'?data.drop:data[id]
 }else{
  if(task)v=v.replace('#1001','#'+task.id)
  if(online&&n===0&&v==='You’re offline')v='You’re online'
  if(online&&n===0&&v==='Go online to receive nearby pickups.')v='Waiting for a pickup request.'
 }
 const limit=id==='mapDrop'?89:id==='mapPickup'?122:id==='note'?237:id?264:354
 c.font=(b?'bold ':'')+z+'px "Helvetica Neue",Arial';c.fillStyle=f;c.textAlign=a=='middle'?'center':a=='end'?'right':'left';const full=v
 let len=v.length
 while(len>1&&c.measureText(v).width>limit)v=full.slice(0,--len)+'…'
 c.fillText(v,x,y)

}
function p(d,f=D,w=1.8){const a=new Path2D(d);c.lineJoin=c.lineCap='round';c.strokeStyle=c.fillStyle=f;c.lineWidth=w;if(w)c.stroke(a);else c.fill(a);}
function group(x,y,k,fn,rot=0){c.save();c.translate(x,y);c.rotate(rot*Math.PI/180);c.scale(k,k);fn();c.restore()}
const icons={back:'M15 5L8 12L15 19',right:'M9 5L16 12L9 19',arrow:'M3 12H21M14 5L21 12L14 19',edit:'M4 20L9 19L21 7L17 3L5 15ZM14 6L18 10',check:'M4 12L10 18L21 6',nav:'M3 10L21 3L14 21L11 13Z',clock:'M12 6V12L16 14M2 12A10 10 0 1 0 22 12A10 10 0 1 0 2 12',parcel:'M2 6L12 1L22 6V18L12 23L2 18ZM2 6L12 11L22 6M12 11V23M7 4L17 9V14',pin:'M12 22Q-5 4 12 2Q29 4 12 22M9 10A3 3 0 1 0 15 10A3 3 0 1 0 9 10',lock:'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17',info:'M2 12A10 10 0 1 0 22 12A10 10 0 1 0 2 12M12 11V17M12 7V7.5',cross:'M5 5L19 19M19 5L5 19',del:'M9 4H22V20H9L2 12ZM12 9L18 15M12 15L18 9',swap:'M7 20V4L3 8M17 4V20L21 16',chat:'M3 4H21V17H10L4 21V17H3ZM8 9H16M8 13H13'}
function icon(i,x,y,f=D,k=1){group(x,y,k,()=>p(icons[i],f,2))}
function tap(x,y,w,h,key,label){hit.push({x,y,w,h,key,label})}

function brand(x,y){group(x,y,1,()=>{p('M4 4V23L13 14L22 5V24',P,6);dot(22,24,3,O);t('Hand Help',36,21,20,D,1)})}
function button(label,key,y=754,color=P){box(20,y,350,58,19,color);t(label,195,y+36,17,W,1,'middle');tap(20,y,350,58,key,label)}
function line(y,x=22,end=368){box(x,y,end-x,1,0,B)}
function marker(x,y,end){if(end){box(x-8,y-8,16,16,5,O);box(x-3,y-3,6,6,1,W)}else{dot(x,y,8,P);dot(x,y,3,W)}}
function avatar(x,y,k=1){
 group(x,y,k,()=>{dot(0,0,25,'#ffdbbc');p('M-19 16Q0 1 19 16Q1 34 -19 16',P,0);box(-5,3,10,12,4,'#a55b3d');box(-11,-14,22,24,10,'#ba704b');p('M-11 -2Q-19 -19 -6 -18Q3 -25 13 -14L11 -4L7 -12Q-6 -8 -9 -10L-10 -2Z',D,0);p('M-10 0Q0 10 10 0Q9 12 0 12Q-9 12 -10 0',D,0);dot(-4,-4,1,D);dot(4,-4,1,D);p('M-2 3Q0 5 3 3',W,1)})}
function scooter(x,y,k=1){group(x,y,k,()=>{
 for(let a of [-14,14]){dot(a,9,6,D);dot(a,9,2.5,W)}
 p('M-19 6Q-18 -3 -7 -3L-4 6H5L11 -7L17 2H10L6 10H-6L-9 6Z',O,0)
 box(-17,-6,13,4,2,D);p('M12 -5L9 -13H4',D,2.5);box(8,-14,7,5,2,O)
 box(-22,-16,12,10,2,P);box(-17,-16,2,5,0,L)
 p('M-6 -5L-1 -1L-3 6H1',D,4);p('M-7 -7L-4 -15L2 -10L7 -11',P,5);dot(-3,-19,4,'#b96241');p('M-8 -19Q-8 -28 3 -21L4 -19Z',D,0)
})}
function map(h,stage){
 c.save();c.beginPath();c.rect(0,0,390,h);c.clip();
 box(0,0,390,h,0,'#f0eee8')
 group(0,0,1,()=>{
 for(let i=-3;i<10;i++)for(let j=-2;j<17;j++){
 const x=i*62,y=j*38
 box(x+3,y+4,55,30,4,'#e9e6df')
 for(let k=0;k<3;k++)box(x+7+k*16,y+8,10+(j&1),10+(i*k+j+8)%11,2,'#e1ded6')
 }
 for(let i=-2;i<10;i++)p('M'+i*62+' -40v800',W,5)
 for(let j=0;j<17;j++)p('M-150 '+j*38+'h900',W,4)
 box(66,82,115,65,10,'#c5e1c8');box(252,272,118,66,12,'#c3e2c5')
 for(let i=0;i<8;i++){dot(80+i*12,93+i%3*13,6,'#acd6b6');dot(270+i*12,289+i%3*14,6,'#a9d4b0')}
 p('M62 120L115 114L130 80M115 114L180 139',W,3)
 },-14)
 p('M-40 32Q105 69 188 17T470 34', '#b2dcf4',26)
 p('M-45 315L76 284L157 261L138 184L301 143L423 111M29 0L76 184L105 276L154 472M254 0L301 143L356 369M-30 223L138 184M-20 390L245 326L404 275','#dbd8cf',17)
 p('M-45 315L76 284L157 261L138 184L301 143L423 111M29 0L76 184L105 276L154 472M254 0L301 143L356 369M-30 223L138 184M-20 390L245 326L404 275',W,13)
 group(172,343,1,()=>t('Grand Trunk Road',0,0,11,'#77776f',1),-14)
 group(326,182,1,()=>t('Main Road',0,0,11,'#77776f',1),76)
 t('Balaji Nagar',23,241,12,'#757675',1);t('Park',126,95,11,'#487956',1)
 t('NELLORE',193,67,12,'#878685',1)
 box(260,8,120,24,10,W);t('Illustrative route',320,25,12,M,1,'middle')
 if(stage>=0){
 const route='M76 284L157 261L138 184L301 143'
 p(route,W,10);p(route,P,6)
 if(stage>=3)p('M76 284L157 261L138 184L211 166','#a598eb',6)
 for(const [x,y,a,v] of [[76,284,0,'Magunta Layout'],[301,143,1,'Dargamitta']]){
 dot(x,y,12,W);marker(x,y,a);let w=a?100:134
 box(x-w/2,y-50,w,31,11,D);p('M'+(x-6)+' '+(y-21)+'l6 7 6 -7Z',D,0)
 t(v,x,y-29,13,W,1,'middle',a?'mapDrop':'mapPickup')
 }
 if(stage>0){let [x,y]=[[0,0],[35,295],[145,214],[211,166],[257,155]][stage];dot(x,y,29,'#d8d1ff');dot(x,y,25,W);scooter(x,y+4,.85)}
 }else{dot(198,213,43,'#d6cdf9');dot(198,213,14,W);dot(198,213,10,P)}
 ;c.restore()
}
function sheet(y){
 box(0,y-3,390,844-y,32,'#e3e2e1');box(0,y,390,844-y,31,W);box(0,y+50,390,794-y,0,W)
 box(173,y+11,44,4,2,'#dbd9e0')
}
function badge(v,x,y,w){box(x,y,w,36,18,W);dot(x+17,y+18,4,P);t(v,x+30,y+23,13,D,1)}
function addr(y,edit=false){
 for(let j=0;j<2;j++){
 let a=y+j*84
 if(!j){for(let i=0;i<11;i++)dot(36,a+43+i*6,1.15,'#bbb7c9')}
 marker(36,a+27,j)
 t(j?'Drop-off':'Pickup',62,a+16,13,M,1)
 t(j?'Dargamitta':'Magunta Layout',62,a+41,19,D,1,'start',j?'drop':'pickup')
 t(j?'Main Road, first floor':'Gate 2, near the main entrance',62,a+63,14,M,0,'start',j?'dnote':'pnote')
 if(edit){icon('right',341,a+21,M,.9);tap(15,a,357,78,j?'drop':'pickup',j?'Edit drop-off':'Edit pickup')}
 }
}
function item(y,edit=false){
 box(22,y,46,46,14,'#fff0e7');icon('parcel',33,y+11,'#b84b1e')
 t('Blue envelope',81,y+17,17,D,1,'start','item');t('Collect it from reception.',81,y+40,14,M,0,'start','note')
 if(edit){icon('edit',342,y+11,P,.88);tap(20,y-10,350,71,'item','Edit parcel')}
}
function heading(title,sub,y){t(title,22,y,26,D,1);t(sub,22,y+27,15,M)}
function who(y){
 avatar(47,y+24);t(name,85,y+19,18,D,1);t('Scooter  ·  '+task.vehicle,85,y+42,14,M)
 box(314,y+3,54,42,16,L);icon('info',330,y+13,P,.9);tap(304,y-2,69,56,'details','Request details')
}
function link(label,key,x,y,w,color=P){
 t(label,x+w/2,y+30,15,color,1,'middle')
 tap(x,y,w,48,key,label)
}
function sign(){
 brand(23,49)
 const customer=role==='customer',newUser=page==='signup'
 t(customer?'Customer':'Runner',362,69,14,P,1,'end')
 box(20,112,350,192,26,L)
 group(187,216,2.55,()=>scooter(0,0,1))
 dot(65,252,8,P);dot(326,168,8,O)
 p('M65 241V184Q65 166 85 166H121M270 255H301Q326 255 326 233V188','#b3a6fb',3)
 t(newUser?'Create your account':'Welcome back',22,357,28,D,1)
 t(newUser?'Choose how to join Hand Help.':'Log in to continue.',22,388,16,M)
 let y=418
 if(customer){
  for(const method of ['Google','Apple']){
   box(20,y,350,55,17,B);box(21,y+1,348,53,16,W)
   const label='Continue with '+method
   t(label,195,y+34,16,D,1,'middle');tap(20,y,350,55,method.toLowerCase(),label);y+=65
  }
 }
 button('Continue with mobile','mobile',y)
 link(newUser?'Already registered? Log in':'New here? Create account',newUser?'login':'signup',20,y+69,350)
 if(demo){
  t('Local demo · No external sign-in or SMS',195,737,14,M,0,'middle')
  button('Use test profile','demo',754,D)
 }
}
function confirm(){
 const release=page==='release'
 brand(22,50)
 icon('parcel',24,150,P,1.8)

 t(release?'Release this pickup?':'Cancel this pickup?',22,247,26,D,1)
 t(release?'We’ll look for another runner.':'The runner will be notified immediately.',22,282,16,M)
 addr(337);item(551)
 link('Keep pickup','keep',20,680,350)
 button(release?'Confirm release':'Confirm cancellation',release?'doRelease':'doCancel',754,'#ae3927')
}
 const view={state,digits,task,n,name,box,t,tap,icon,addr,line,item,button,link,map,badge,sheet,heading,D,M,P,B,W,L,F,dot,who,online,data,avatar,marker,brand,group,scooter}
 box(0,0,390,844,0,W)
 if(page==='login'||page==='signup'){sign();return hit}
 if(page==='home'){home(view);return hit}
 if(page==='cancel'||page==='release'){confirm();return hit}
 if(role==='customer')customer(view)
 else{
  runner(view)
  if(n>=1&&n<6){
   const y=n===5?49:50
   box(293,y,77,36,16,W);t('Details',331,y+24,14,P,1,'middle')
   tap(290,y-4,85,45,'details','Full task details')
  }
 }
 return hit
}
