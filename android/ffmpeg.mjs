import {existsSync} from 'node:fs'
import {resolve,delimiter} from 'node:path'
const local=resolve('../video/node_modules/ffmpeg-static/ffmpeg')
export const ffmpeg=process.env.FFMPEG || (existsSync(local)?local:
 (process.env.PATH||'').split(delimiter).filter(Boolean).map(p=>resolve(p,'ffmpeg')).find(p=>existsSync(p))||local)
