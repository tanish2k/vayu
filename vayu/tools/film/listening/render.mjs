// Run with Node 22 in the folder of the VĀYU repository. This companion
// uses the original demos, the film performance and the square camera view.
// No DSP effects. The only changes are fixed gains and gaps between tracks.
import {readFileSync as read,writeFileSync as write,copyFileSync as copy,mkdirSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const studio=process.cwd(),here=fileURLToPath(new URL('.',import.meta.url))
const source=resolve(process.argv[2]||'.'),film=join(studio,'build/film')
const doc=f=>join(here,f),support=f=>doc('support/'+f)
mkdirSync(support(''),{recursive:true})
const notes=[
  [7,'Threshold','Straight tube',0,1450,'Listen for a pitch inside the breath. The lips touch, part, then touch again. As the note fades, the air continues.'],
  [1,'First light','Straight tube',-3.3,675,'The player starts gently. The upper harmonics thin out between two swells. Keep the volume fixed for the next study.'],
  [2,'Held air','Wide bore',-3.3,1225,'The effort follows the same curve. A wider, slightly longer tube and a different pair of lips change the response.'],
  [3,'Blue hour','B♭ trumpet',2.5,1100,'The first trumpet study brings the player close. Listen for the short sounds at the edges of the notes.'],
  [4,'Half turn','B♭ trumpet',-1.1,1240,'Follow the path between pitches. The player changes register without a new tongue stroke on every note.'],
  [5,'Night window','B♭ trumpet',2.8,1580,'The air moves in longer phrases. Listen to the end of each note, then to the small sound the room returns.'],
  [6,'Understory','Willow · single reed',1.35,1870,'A single reed takes the place of the vibrating lips. This study moves between two registers on a pipe with 19 holes.'],
  [8,'Three feet away','B♭ trumpet',0,0,'The full performance from the film. Open Replay in VĀYU and choose Three feet away to follow the same gestures.']
]
const album='VĀYU · Eight studies in air',artist='Saurabh Arora',title='Eight studies in air'
const mark='Vayu-Studies',wav=mark+'.wav',m4a=mark+'.m4a',rate=48000
const home='https://playtime.sh/vayu'
const rights='Cover from VĀYU. Fitted and simplified lung surfaces from TotalSegmentator v3 by Jakob Wasserthal, University Hospital Basel. CC BY 4.0. https://doi.org/10.5281/zenodo.22688904'
const license='https://creativecommons.org/licenses/by/4.0/'
const hash=b=>createHash('sha256').update(b).digest('hex')
const bin=(app,args)=>execFileSync(app,args,{maxBuffer:96*1024*1024})
const ff=args=>bin('ffmpeg',['-nostdin','-v','error','-xerror','-threads','2',...args])
const files=readdirSync(join(source,'demos'))
const chunks=[],index=[],meta=[';FFMETADATA1','title='+title,'album='+album,'artist='+artist,'album_artist='+artist,'date=2026','genre=Instrumental','comment='+home+' · '+rights+' · '+license]
let cursor=0,seed=0x14c94efd,peak=0
const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
for(const [n,name,instrument,db,rest,note] of notes){
 const path=n===8?join(film,'Three-feet-away.wav'):join(source,'demos',files.find(f=>f.endsWith(' '+name+'.wav')))
 const data=read(path),pcm=data.subarray(44)
 assert.equal(data.subarray(0,4).toString(),'RIFF')
 assert.equal(data.subarray(36,40).toString(),'data')
 assert.equal(data.readUInt32LE(40),pcm.length)
 assert.equal(data.readUInt16LE(20),1);assert.equal(data.readUInt16LE(22),2)
 assert.equal(data.readUInt32LE(24),rate);assert.equal(data.readUInt16LE(34),24)
 const samples=pcm.length/6,ms=samples/48,linear=10**(db/20)
 assert.ok(Number.isInteger(ms))
 const number=index.length+1,original=hash(pcm)
 for(let j=0;j<pcm.length;j+=3){
    const q=pcm.readIntLE(j,3)
    const v=db===0?q:Math.round(q*linear+rand()-rand())
    assert.ok(Math.abs(v)<8388607)
    peak=Math.max(peak,Math.abs(v))
    if(db!==0)pcm.writeIntLE(v,j,3)
 }
 if(db===0)assert.equal(hash(pcm),original)
 const start=cursor,end=start+ms
 cursor=end+rest
 chunks.push(pcm,Buffer.alloc(rest*48*6))
 index.push({number,name,instrument,note,db,rest,start,end,sourceHash:original,sampleHash:hash(pcm)})
 meta.push('','[CHAPTER]','TIMEBASE=1/1000','START='+start,'END='+cursor,'title='+name)
}
const body=Buffer.concat(chunks)
assert.equal(body.length,cursor*48*6)
const head=Buffer.from(read(join(film,'Three-feet-away.wav')).subarray(0,44))
head.writeUInt32LE(body.length+36,4);head.writeUInt32LE(body.length,40)
write(doc(wav),Buffer.concat([head,body]))
const cover=join(film,'glass/after.png'),metaFile=support('music.ffmeta')
copy(cover,support('cover.png'))
write(metaFile,meta.join('\n')+'\n')
ff(['-y','-i',doc(wav),'-i',support('cover.png'),'-f','ffmetadata','-i',metaFile,'-map','0:a:0','-map','1:v:0','-map_metadata','2','-map_chapters','2','-c:a','alac','-sample_fmt','s32p','-threads','2','-c:v','copy','-disposition:v:0','attached_pic','-movflags','+faststart',doc(m4a)])
const details=JSON.parse(bin('ffprobe',['-v','error','-show_chapters','-show_streams','-show_format','-of','json',doc(m4a)]))
const track=details.streams.find(s=>s.codec_type==='audio')
assert.equal(track.codec_name,'alac')
assert.equal(+track.sample_rate,rate);assert.equal(track.channels,2)
assert.equal(+track.bits_per_raw_sample,24)
assert.equal(details.chapters.length,index.length)
assert.ok(details.streams.some(s=>s.disposition.attached_pic===1&&s.width===2400&&s.height===2400))
assert.equal(details.format.tags.album,album)
for(const [i,v] of details.chapters.entries()){
   assert.equal(v.tags.title,index[i].name)
   assert.ok(Math.abs(+v.start_time-index[i].start*.001)<.00003)
}
const decoded=ff(['-i',doc(m4a),'-map','0:a:0','-c:a','pcm_s24le','-f','s24le','-'])
assert.ok(decoded.equals(body))
const art=ff(['-i',doc(m4a),'-map','0:v:0','-c:v','copy','-f','image2pipe','-'])
assert.equal(hash(art),hash(read(cover)))
// Bin real left and right peaks for the offline time control.
const waves=index.map(t=>{
  const data=[],bins=882,begin=t.start*48,n=(t.end-t.start)*48
  for(let j=0;j<bins;j++){
    let peak=0
    const last=(begin+Math.floor(n*(j+1)/bins))*6
    for(let a=(begin+Math.floor(n*j/bins))*6;a<last;a+=3)peak=Math.max(peak,Math.abs(body.readIntLE(a,3)))
    data.push(Math.round(255*Math.pow(peak/8388608,.46)))
  }
  return data
})
const result={album,artist,rate,total:cursor,samplePairs:body.length/6,peakDB:20*Math.log10(peak/8388608),pcmHash:hash(body),coverHash:hash(art),tracks:index}
write(support('tracks.json'),JSON.stringify(result,null,2)+'\n')
write(support('tracks.js'),'window.takeData='+JSON.stringify({...result,waves})+';\n')
const two=n=>String(n).padStart(2,'0')
const stamp=ms=>two(Math.floor(ms/60000))+':'+two(Math.floor(ms%60000/1000))+'.'+String(ms%1000).padStart(3,'0')
const titles=index.map(v=>two(v.number)+'   '+stamp(v.start)+'   '+v.name+'  /  '+v.instrument+'\n'+v.note).join('\n\n')
const fonts=join(source,'node_modules','@fontsource-variable','manrope')
for(const s of ['latin','latin-ext'])copy(join(fonts,'files/manrope-'+s+'-wght-normal.woff2'),support(s+'.woff2'))
copy(join(fonts,'LICENSE'),support('Manrope.txt'))
copy(join(source,'vayu/public/mark.svg'),support('mark.svg'))
write(doc('Listening notes.txt'),`${album}
${artist}   /   2026   /   ${stamp(cursor)}

Open index.html to listen offline. Keep the WAV and the support folder beside it.
Vayu-Studies.m4a contains Apple Lossless audio, the artwork and eight chapters.
Vayu-Studies.wav contains the same audio as 24-bit PCM. Both files use 48 kHz stereo.
The two files contain ${result.samplePairs.toLocaleString('en-US')} identical stereo sample pairs.

${titles}

ABOUT THE RECORDING

I started with a breath and a straight tube. I wanted to hear the instant a note forms.
The first seven studies come from Sotto. The last one comes from VĀYU.
The instruments generate the music from movements of the player and pressure in the tube.
The model uses no recorded instrument samples.

VĀYU by Saurabh Arora. Built with OpenAI Codex.
Play the instrument at ${home}
Explore the research at ${home}#research
See full credits at ${home}#credits
The starting text was The Physics of Musical Instruments by Neville H. Fletcher and Thomas D. Rossing. Springer, 1991.
${rights}
${license}
The figure uses MPFB2. The material maps come from Poly Haven. Both use CC0.
Manrope uses the SIL Open Font License. See support/Manrope.txt.

MASTER

The first and last tracks retain the exact samples of their respective masters.
The other tracks use a constant gain with triangular dither. There is no dynamics compressor.
The two bore studies use the same gain. The spaces between pieces are digital silence.
See support/tracks.json for the timing, gains and checksums.

To rebuild, use Node.js 22 with ffmpeg and ffprobe. Run the film recording and the glass comparison first.
Run node build/Listening/render.mjs in the VĀYU source directory. See vayu/tools/film/README.md for the source commands.
`)
console.log('Decoded audio, cover and chapters match.',cursor,'ms,',result.samplePairs,'sample pairs. Peak',result.peakDB)
console.log('PCM hash',result.pcmHash)
