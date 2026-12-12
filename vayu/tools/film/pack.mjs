import sharp from 'sharp'
import {createHash} from 'node:crypto'
import {readFileSync,statSync,existsSync,writeFileSync,copyFileSync,mkdirSync,readdirSync,openSync,readSync,closeSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {captions,chapters} from './captions.mjs'
import {pictures,thread,short,lengthOf,credit,license,attribution,base,tags} from './posts.mjs'
import {nameOf} from './edit.mjs'

sharp.concurrency(2)
sharp.cache(false)
const proof=process.argv.includes('--proof')
const social=process.argv.includes('--social')
const moment=proof?'workprint':social?'Social':'Launch'
const root=proof?'build/film/workprint':'build/'+moment
const film='build/film/'
const path=f=>join(root,f)
const write=(f,x)=>writeFileSync(path(f),x)
const read=f=>readFileSync(f,'utf8')
const copy=(src,f)=>copyFileSync(src,path(f))
const fmt=f=>(statSync(path(f)).size/1e6).toFixed(1)+' MB'
const pad=i=>String(i).padStart(2,'0')
const files=['Vayu-X.mp4','Vayu-Portrait.mp4',...(!social&&!proof?['Vayu-4K.mp4','Vayu-Portrait-HD.mp4']:[]),...(!proof?['Vayu-Glass.mp4']:[])]
for(const child of ['support','stills'])mkdirSync(path(child),{recursive:true})
for(const f of files){
   if(social)copy('build/Launch/'+f,f)
   assert.ok(existsSync(path(f)),f+' is missing')
}
function digest(file){
    const hash=createHash('sha256'),fd=openSync(file,'r'),buf=Buffer.allocUnsafe(2048*1024)
    for(;;){
       const n=readSync(fd,buf,0,buf.length,null)
       if(!n)break
       hash.update(buf.subarray(0,n))
    }
    closeSync(fd)
    return hash.digest('hex')
}
if(!proof)for(const item of files){
   const report=JSON.parse(read(film+item.replace('.mp4','-quality.json')))
   assert.ok(report.quality&&report.quality.mean>94)
   assert.equal(digest(path(item)),report.sha256)
}
const editions=[
 {file:files[0],title:'Three feet away',poster:'stills/01-Player.jpg',captions:'Vayu.en.srt',vtt:captions(false,true),
  lead:'A breath turns into a note. Follow it through a player and a B♭ trumpet in one continuous performance, synthesised in the browser.',
  details:proof?'Editing proof · 896 × 504':'1920 × 1080 · '+fmt(files[0])+(social?'':'   /   4K · '+fmt(files[2]))},
 {file:files[1],title:'The eight paths',poster:'support/portrait.jpg',captions:'Vayu-Portrait.en.srt',vtt:captions(true,true),
  lead:'Watch the fingers change the route through the horn. Seven camera angles follow a single passage, framed for a phone.',
  details:proof?'Editing proof · 432 × 768':'1062 × 1888 · '+fmt(files[1])+(social?' · 23.9 seconds':'   /   HD · '+fmt(files[3]))}
]
const mark='vayu/public/mark.svg'
const m='node_modules/@fontsource-variable/manrope/',p='node_modules/@fontsource/ibm-plex-mono/'
copy(mark,'support/mark.svg')
copy(m+'files/manrope-latin-wght-normal.woff2','support/Manrope.woff2')
copy(m+'files/manrope-latin-ext-wght-normal.woff2','support/Manrope-ext.woff2')
copy(p+'files/ibm-plex-mono-latin-400-normal.woff2','support/Plex.woff2')
write('support/Fonts.txt',read(m+'LICENSE')+'\n\n'+read(p+'LICENSE'))
for(const f of ['Three-feet-away.wav','Three-feet-away.sotto.json'])copy(film+f,f)
write(editions[0].captions,captions())
write(editions[1].captions,captions(true))
if(!proof)write('Vayu-Glass.en.srt',captions(false,false,true))

const camera=proof?'rolling':'master'
const exif={Artist:'Saurabh Arora',Copyright:'VAYU - https://playtime.sh/vayu#credits. Adapted lung shapes CC BY 4.0 - J. Wasserthal, University Hospital Basel, https://doi.org/10.5281/zenodo.22688904'}
const safe=val=>val.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
for(const item of pictures){
    const source=item.match?film+'glass/'+item.match+'.png':film+camera+'/'+nameOf(item.frame)+'.png'
    const {file,alt}=item
    const meta=await sharp(source).metadata()
    assert.equal(meta.width,item.match?2400:proof?896:3840)
    const date=`Frame ${item.frame} at 30 fps`
    const xmp=`<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
     <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
       <dc:creator><rdf:Seq><rdf:li>Saurabh Arora</rdf:li></rdf:Seq></dc:creator>
       <dc:title><rdf:Alt><rdf:li xml:lang="x-default">VĀYU · ${safe(item.title)}</rdf:li></rdf:Alt></dc:title>
       <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${safe(alt)} ${date}. ${base}</rdf:li></rdf:Alt></dc:description>
       <dc:rights><rdf:Alt><rdf:li xml:lang="x-default">${credit} ${attribution} ${license} ${tags}</rdf:li></rdf:Alt></dc:rights>
     </rdf:Description></rdf:RDF></x:xmpmeta>`
    if(social)copy('build/Launch/stills/'+file,'stills/'+file)
    else{
       const full=sharp(source).removeAlpha().withExif({IFD0:{...exif,ImageDescription:alt.replace(/[^ -~]/g,'')}}).withXmp(xmp)
       let data
       for(const quality of [96,94,92,89]){
           data=await full.clone().jpeg({quality,chromaSubsampling:'4:4:4',progressive:true}).toBuffer()
           if(data.length<4700000)break
       }
       assert.ok(data.length<4800000)
       write('stills/'+file,data)
    }
    const saved=await sharp(path('stills/'+file)).metadata()
    assert.equal(saved.width,meta.width)
    assert.ok(saved.xmp.toString().includes(attribution))
    await sharp(source).resize({width:880,withoutEnlargement:true}).jpeg({quality:88}).toFile(path('support/'+file))
    console.log(file,fmt('stills/'+file))
}
await sharp(join(film,proof?'rehearsal':'portrait','00033.png')).resize({width:1080,withoutEnlargement:true}).jpeg({quality:93}).toFile(path('support/portrait.jpg'))

const single={text:short,images:[],length:lengthOf(short)}
const series=thread.map(p=>({...p,length:lengthOf(p.text)}))
for(const post of [single,...series])assert.ok(post.length<=280&&post.images.length<5)
const choices=q=>q.images.map(p=>'stills/'+p.file).join(', ')
const drafts=series.map((q,i)=>[
  'POST '+(i+1)+' OF '+series.length+'   ·   '+q.length+'/280',
  (i===0?'Attach Vayu-X.mp4':i===series.length-1?'Link only. Optional video — Vayu-Portrait.mp4':'Attach '+choices(q)+(i===4&&!proof?' or Vayu-Glass.mp4':'')),
  '',q.text].join('\n')).join('\n\n\n')
write('X-drafts.txt',`VĀYU   /   DRAFTS FOR X

Use the single post or the thread. Copy only the post text.
Use Alt-text.txt for each still. The captions are optional.
Nothing has been posted.


SINGLE POST   ·   ${single.length}/280
Attach Vayu-X.mp4 or the shorter Vayu-Portrait.mp4.

${short}


THREAD

${drafts}


CREDITS

VĀYU by Saurabh Arora. Built with OpenAI Codex.
${credit}
${attribution}
${license}
${tags}
`)
write('Alt-text.txt',pictures.map(p=>p.file+'\n'+p.alt).join('\n\n')+'\n')
write('Readme.txt',`VĀYU   /   THREE FEET AWAY
A B-flat trumpet for the browser

Play at ${base}
Open index.html to watch the films and copy draft text.
This folder works offline. Keep support/ and stills/ beside index.html.

FILMS
${files.map((f,i)=>f+'   ·   '+fmt(f)+'   ·   '+(f==='Vayu-Glass.mp4'?'00:07.4   ·   1920 × 1080 comparison':['01:28   ·   1920 × 1080 for X','00:23.9   ·   1062 × 1888 portrait for X','01:28   ·   3840 × 2160 UHD','00:23.9   ·   1080 × 1920 phone master'][i])).join('\n')}

All versions use H.264 video at 30 fps and stereo AAC audio at 48 kHz.
The portrait film covers seconds 30.4 to 54.3 of the same performance.
The full film uses 22 camera shots. The portrait edit uses seven.
The English SRT files describe the audible events.
See the scene guide inside index.html for visual descriptions.

DRAFTS
Use X-drafts.txt for the single post or the eight-post thread.
Use Alt-text.txt for the ten frames and two comparison views.
The last pair uses the same lens and the same performance data in two versions of the app.
The earlier image uses dc43f8b. The revised image uses 4731343.
${proof?'':'Vayu-Glass.mp4 shows the same breath in motion. Its captions are in Vayu-Glass.en.srt.\nIn the comparison, use the arrow keys to pause and step one frame at a time.'}
Attach Vayu-X.mp4 to the opening post. Add the optional Vayu.en.srt in Media Studio.
For X, choose Vayu-Portrait.mp4 for the portrait post. Use Vayu-Portrait.en.srt for captions.
Check the media preview before publishing.
Keep the credits link with the stills. This folder has no connection to an X account.

AUDIO AND GESTURES
Three-feet-away.wav   ·   48 kHz   ·   24-bit stereo PCM
Three-feet-away.sotto.json   ·   Control movements for the instrument

For the film, we added 9.6 dB of fixed gain and short fades at the two ends.
The model produces every sound. No recorded instrument samples enter the score.
To hear the original take, visit ${base}. Click once to enable sound.
Select Replay. Choose Three feet away. Press Play.
To import the separate gesture file, choose Replay, then the three-dot menu, then Open gestures.
The export button writes the model output before the film gain and fades.

CREDITS
VĀYU by Saurabh Arora. Built with OpenAI Codex.
The project began with The Physics of Musical Instruments by Neville H. Fletcher and Thomas D. Rossing, Springer, 1991.
${credit}
${attribution}
${license}
MPFB2 and Poly Haven provided CC0 geometry and material sources.
Manrope and IBM Plex Mono use the SIL Open Font License. See support/Fonts.txt.
Read the notebook at ${base}#notes
Read the full credits at ${tags}

UPLOADING
https://help.x.com/en/using-x/x-videos
https://help.x.com/en/using-x/media-studio-faqs
https://help.x.com/en/using-x/posting-gifs-and-pictures
`)
const glass=JSON.parse(read(film+'glass/compare.json')).state
const kit={short:single,thread:series,pictures,editions,chapters,glass,depth:proof?null:captions(false,true,true),uhd:files.includes('Vayu-4K.mp4')}
const template=read(fileURLToPath(new URL('press.html',import.meta.url)))
const page=template.replace('/*release*/',()=>JSON.stringify(kit).replaceAll('<','\\u003c'))
assert.ok(!page.includes('/*release*/'))
new Function(page.split('<script>')[1].split('</script>')[0])
write('index.html',page)
console.log(moment,'ready. Post lengths:',[single,...series].map(q=>q.length))
if(!proof){
   const list=readdirSync(root,{recursive:true}).filter(n=>n!=='Checksums.sha256'&&statSync(path(n)).isFile()&&!n.endsWith('.DS_Store')).sort()
   assert.ok(list.every(f=>/^(support\/|stills\/)?[A-Za-z0-9._-]+$/.test(f)))
   assert.ok(list.every(f=>!f.endsWith('.log')&&!f.startsWith('.')))
   write('Checksums.sha256',list.map(f=>digest(path(f))+'  '+f).join('\n')+'\n')
   if(social){
      const zip='Vayu-for-X.zip'
      const target=zip+'.new.zip'
      assert.ok(!existsSync(join('build',target)))
      execFileSync('zip',['-0','-X','-q',target,...[...list,'Checksums.sha256'].map(f=>join(moment,f))],{cwd:'build'})
      const {renameSync}=await import('node:fs')
      renameSync(join('build',target),join('build',zip))
      execFileSync('unzip',['-tq',join('build',zip)],{stdio:'inherit'})
   }
}
