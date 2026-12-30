export function customer({state,task,n,name,box,t,tap,icon,addr,line,item,button,link,map,badge,sheet,heading,D,M,P,B,W,L,F,dot,who}){
 if(n===0){
 link('Back','home',22,48,70);dot(344,69,21,L);t(state.user.name[0],344,76,19,P,1,'middle');tap(316,41,56,57,'account','Account')
 t('Pickup & drop',22,147,33,D,1);t('Where should we take your parcel?',23,178,16,M)
 addr(216,true);line(407);t('Parcel details',22,452,20,D,1);item(478,true)
 box(20,568,350,100,20,F);icon('lock',38,591,P,.96)
 t('A code for a safe handover',76,605,16,D,1);t('Give it to the runner only when',76,629,15,M);t('you receive your parcel.',76,650,15,M)
 button('Request pickup','next')
 }else if(n===6){
 dot(195,145,55,L);dot(195,145,36,P);icon('check',175,125,W,1.7)
 t('Parcel delivered',195,239,29,D,1,'middle');t('Handover confirmed  ·  #1001',195,269,15,M,0,'middle')
 line(311);addr(342);line(528);item(558);line(635);who(660);button('Send another parcel','reset')
 }else{
 map(427,n===1?0:n-1);badge('#1001',18,50,90)
 if(n===1){
 sheet(373)
 const waiting=!task.offer
 heading(waiting?'Finding a runner':task.reviewed?'Runner reviewing':'Request sent',waiting?'No one is available yet. We’ll keep looking.':task.reviewed?'A runner has opened the request.':'Waiting for a runner to review your pickup.',433)
 if(waiting)t('You can cancel and try again later.',22,714,14,M)
 for(let i=0;i<3;i++)box(22+i*117,487,109,5,2,i<(!task.offer?1:task.reviewed?3:2)?P:B)
 addr(527);line(716);t('Cancel request',195,789,17,'#b43b2a',1,'middle');tap(20,748,350,65,'cancel','Cancel request')
 }else{
 sheet(390)
 heading(['','',name+' is on the way',name+' is at pickup','Out for delivery',name+' has arrived'][n],['','','Heading to the pickup point','Waiting to collect your parcel',name+' has collected your parcel','Collect your parcel before sharing the code'][n],450)
 ;['Accepted','At pickup','Collected','At drop'].forEach((a,i)=>{box(22+i*88,505,81,5,2,i<=n-2?P:B);t(a,22+i*88,532,13,i<=n-2?P:M,i<=n-2)})
 who(562);line(635)
 if(n<4){box(184,46,186,45,17,W);link('Cancel pickup','cancel',184,45,186,'#aa3725')}
 box(20,660,350,141,22,n===5?D:L)
 t('Handover code',40,695,16,n===5?W:P,1);icon('lock',325,676,n===5?W:P,.85)
 t(task.code.split('').join('  '),39,747,36,n===5?W:D,1);t('Share only after receiving your parcel.',40,779,14,n===5?W:M)
 }
 }
}

export function home({state,brand,link,t,box,group,scooter,icon,button,D,M,P,L}){
 brand(22,53);link('Account','account',271,43,99)
 t('Hi, '+state.user.name,22,150,32,D,1)
 t('What do you need today?',22,185,17,M)
 box(20,225,350,277,26,L)
 group(196,341,3.4,()=>scooter(0,0,1))
 t('Pickup & drop',43,433,25,D,1)
 t('Send a parcel from one stop to another.',43,467,15,M)
 const last=state.last
 if(last){
  t('Last request',22,566,15,M,1)
  t('#'+last.id+'   ·   '+(last.kind==='cancel'?'Cancelled':'Delivered'),22,608,21,D,1)
 }else{
  icon('lock',24,559,P);t('Confirm with a handover code',61,577,17,D,1)
  t('Share it only after the parcel arrives.',61,608,15,M)
 }
 button('Book pickup','book')
}
