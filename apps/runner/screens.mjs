export function runner({state,digits,task,n,name,box,t,tap,icon,addr,line,item,button,link,map,badge,sheet,heading,D,M,P,B,W,L,F,online,data,avatar,marker}){
 if(n===6){
 avatar(195,164,1.65);t('Delivery complete',195,259,29,D,1,'middle')
 t('Handover code verified.',195,292,16,M,0,'middle')
 line(344);addr(381);line(574);item(607);button('Back to home','reset');return
 }
 if(n===5){
 t('Confirm delivery',22,111,29,D,1);t('Hand over the parcel, then ask for the',22,146,16,M);t('four-digit code on their screen.',22,170,16,M)
 ;[0,1,2,3].forEach(j=>{box(22+j*89,216,78,81,17,j===digits.length?P:B);box(24+j*89,218,74,77,15,W);t('–',61+j*89,268,32,M,1,'middle','digit'+j)})
 t('Request #1001   ·   Handover',195,336,15,M,0,'middle')
 button('Confirm delivery','verify',386)
 ;['1','2','3','4','5','6','7','8','9','','0','del'].forEach((v,j)=>{const x=18+j%3*120,y=487+Math.floor(j/3)*81
 if(!v)return
 box(x,y,114,73,18,F);if(v==='del')icon('del',63+x,y+24);else t(v,x+57,y+46,26,D,1,'middle')
 tap(x,y,114,73,v,v)
 });return
 }
 map(n===0?555:448,n===0?-1:n-1)
 if(n===0){
 box(282,50,90,44,16,W);link('Account','account',282,48,90)
 avatar(42,72,.86);badge(name+'  ·  Runner',77,54,142);sheet(518)
 heading('You’re offline','Go online to receive nearby pickups.',584)
 line(640);icon('clock',22,669,M);t(({cancel:'Customer cancelled the pickup',skip:'Skipped · Go online to resume',expired:'Offer expired · You’re offline',release:'Pickup released'})[state.last?.kind]||'No active request',59,687,15,D,1);button(online?'Go offline':'Go online',online?'offline':'online');return
 }
 badge('Request #1001',18,50,141)
 if(n===1){
 sheet(344)
 heading(task.reviewed?'Review pickup':'New pickup request',task.reviewed?'Check both stops before accepting.':'A customer needs a parcel collected.',398)
 link('Skip','skip',300,366,78)
 if(task.reviewed){
  addr(451);line(623);item(640);button('Accept pickup','next')
 }else{
  box(20,456,350,158,20,L);marker(47,504,false);box(46,519,2,28,0,P);marker(47,562,true)
  t(data.pickup,72,510,19,D,1,'start','pickup');t(data.drop,72,568,19,D,1,'start','drop')
  item(643);button('Review request','review')
 }
 t('Offer expires in '+Math.ceil(task.remaining/1000)+' s',195,732,14,M,1,'middle')
 }else{
 sheet(419)
 if(n<4)link('Release','release',270,442,105,'#aa3725')
 t(n===4?'DROP-OFF   /   2 OF 2':'PICKUP   /   1 OF 2',22,473,13,P,1)
 t(n===4?'Dargamitta':'Magunta Layout',22,516,28,D,1,'start',n===4?'drop':'pickup')
 t(n===4?'Main Road, first floor':'Gate 2, near the main entrance',23,547,16,M,0,'start',n===4?'dnote':'pnote')
 line(579);item(610)
 icon('info',22,697,P,.8);t(n===4?'Handover code required at delivery.':n===3?'Check the parcel before leaving.':'Check the pickup instructions.',51,712,15,M)
 button(['','','Reached pickup','Parcel collected','Reached drop-off'][n],'next')
 }
}
