import {test} from 'node:test'
import {combine} from './combine.mjs'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {existsSync} from 'node:fs'
import {ffmpeg as ff} from './ffmpeg.mjs'
for(const long of ['customer','runner']){
 test('preserve late confirmation on '+long+' side',{skip:!existsSync(ff)},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'hh-video-'))
  try{
   for(const role of ['customer','runner']){
    const d=role===long?3:1
    await promisify(execFile)(ff,['-v','error','-f','lavfi','-i','color=c=black:s=180x400:r=10:d='+d,'-vf',"drawbox=color=white:t=fill:enable='gte(t,"+(d-0.2)+")'",'-c:v','libx264',join(dir,role+'.mp4')])
   }
   await combine(ff,dir,join(dir,'combined.mp4'))
  }finally{await rm(dir,{recursive:true,force:true})}
 })
}
