// Encode each edition from the original frames. Keep the X copy free
// of the compression, chroma loss and audio delay of the UHD copy.
import {spawnSync} from 'node:child_process'
import {mkdirSync,readFileSync,statSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {fps,total,nameOf} from './edit.mjs'
import assert from 'node:assert/strict'

const film='build/film',editions={
   uhd:{out:'Vayu-4K',width:3840,height:2160,rate:'320k'},
   depth:{out:'Vayu-Glass',width:1920,height:1080,rate:'256k'},
   x:{out:'Vayu-X',width:1920,height:1080,rate:'256k'},
   portrait:{out:'Vayu-Portrait',width:1062,height:1888,rate:'256k'},
   phone:{out:'Vayu-Portrait-HD',width:1080,height:1920,rate:'256k'}
}
const kind=process.argv[2]||'x'
const spec=editions[kind]
if(!spec)throw Error('Choose uhd, x, portrait, phone or depth')
const depth=kind==='depth',tall=kind==='portrait'||kind==='phone'
const wide=!depth&&!tall,uhd=kind==='uhd'
const dir=join(film,wide?'master':tall?'portrait':'depth')
const proof=process.argv.includes('--proof')
const destination=proof?'build/film/trials':'build/Launch'
mkdirSync(destination,{recursive:true})
const output=join(destination,spec.out)
const input=join(dir,'%05d.png')
const take=JSON.parse(readFileSync(join(dir,'take.json'),'utf8'))
const first=0,n=proof?120:wide?total:take.frames
assert.equal(take.fps,fps)
assert.equal(take.width*spec.height,take.height*spec.width)
assert.ok(take.width>=spec.width&&take.height>=spec.height)
for(let i=first;i<first+n;i++)assert.ok(statSync(join(dir,nameOf(i)+'.png')).size>5000)
const duration=(n/fps).toFixed(6),threads=String(process.env.VIDEO_THREADS||6)
const pcm=join(film,wide?'Three-feet-away.wav':depth?'Depth.wav':'Portrait.wav')
const tmp=output+'.temp.mp4'
const title=wide?'VĀYU · Three feet away':depth?'VĀYU · Through glass':'VĀYU · The eight paths'
const byteLimit=512000000
const scale='scale='+spec.width+':'+spec.height+':out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd,format=yuv420p,setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709'
// Allow for the initial encoder buffer on short clips. The phone master
// retains the complete 1080 × 1920 frame outside the transfer for X.
const webClip=depth||kind==='portrait'
const codec=uhd?['-crf','15','-level:v','5.1','-maxrate','85M','-bufsize','125M','-refs','4']:
   ['-crf','14','-level:v','4.1','-maxrate',depth?'7.2M':webClip?'7.5M':'8M','-bufsize',webClip?'9M':'12M','-refs','4']
const args=['-nostdin','-y','-hide_banner','-loglevel','warning','-xerror',
  '-filter_threads','3','-threads','3','-framerate',String(fps),'-start_number',String(first),'-i',input,
  '-i',pcm,'-map','0:v:0','-map','1:a:0','-t',duration,'-map_metadata','-1',
  '-c:v','libx264','-threads',threads,'-preset','slow','-profile:v','high',...codec,
  '-g','60','-keyint_min','15','-bf','3','-x264-params','aq-mode=3:aq-strength=0.95:deblock=-1,-1',
  '-vf',scale,'-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
  '-movflags','+faststart','-video_track_timescale','30000','-c:a','aac','-profile:a','aac_low',
  '-ar','48000','-ac','2','-b:a',spec.rate,
  '-metadata','title='+title,'-metadata','artist=Saurabh Arora',
  '-metadata','comment=Play the instrument at https://playtime.sh/vayu · Lung shapes adapted from TotalSegmentator v3 by Jakob Wasserthal, University Hospital Basel, CC BY 4.0 · https://doi.org/10.5281/zenodo.22688904',
  '-stats_period','15','-progress',output+'.log',tmp]
console.log('Encoding',spec.out,n,'frames',spec.width,'×',spec.height)
const start=Date.now()
const transcode=spawnSync('ffmpeg',args,{stdio:'inherit'})
assert.equal(transcode.status,0,transcode.error?.message)
const bytes=statSync(tmp).size
if(!uhd)assert.ok(bytes<byteLimit)
renameSync(tmp,output+'.mp4')
renameSync(output+'.log',join(film,spec.out+(proof?'-test':'')+'.log'))
console.log('Wrote',output+'.mp4',bytes,'bytes in',((Date.now()-start)/1000).toFixed(1),'s')
