import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join} from 'node:path'
const exec=promisify(execFile)
// Each stream ends on its own timeline. Preserve sparse terminal frames before
// converting to a fixed rate. hstack repeats the shorter stream's last frame.
export async function combine(ffmpeg,dir,output){
 const inputs=['customer','runner'].map(role=>join(dir,role+'.mp4'))
 const graph=inputs.map((_,i)=>'['+i+':v:0]setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=2,fps=30:round=near[v'+i+']').join(';')+';[v0][v1]hstack=inputs=2:shortest=0'
 await exec(ffmpeg,['-nostdin','-v','error',...inputs.flatMap(f=>['-i',f]),'-filter_complex',graph,'-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',output],{timeout:120000})
 // Compare each half of the decoded output against the last frame of its source.
 async function last(path,filter){
  const {stdout}=await exec(ffmpeg,['-v','error','-sseof','-12','-i',path,'-map','0:v:0','-vf',filter+'scale=90:200,format=gray','-fps_mode','passthrough','-f','rawvideo','-'],{encoding:'buffer',maxBuffer:24000000})
  if(stdout.length<18000)throw Error('Missing video frame: '+path)
  return stdout.subarray(-18000)
 }
 for(const [i,path] of inputs.entries()){
  const a=await last(path,'')
  const b=await last(output,'crop=iw/2:ih:'+i+'*iw/2:0,')
  const delta=a.reduce((sum,v,j)=>sum+Math.abs(v-b[j]),0)/a.length
  if(delta>4)throw Error('Combined ending differs from '+path+' by '+delta.toFixed(2))
 }
}
