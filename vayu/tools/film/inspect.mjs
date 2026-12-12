// Measure the final files independently of the encoder. Compare each
// decoded image to the exact corresponding frame, with no time search.
import {readFileSync,writeFileSync,statSync,openSync,readSync,closeSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {fps,total,nameOf} from './edit.mjs'
const kind=process.argv[2]||'x'
const proof=process.argv.includes('--proof')
const src=({uhd:'Vayu-4K',x:'Vayu-X',depth:'Vayu-Glass',phone:'Vayu-Portrait-HD',portrait:'Vayu-Portrait'})[kind]
assert.ok(src,'Choose uhd, x, portrait, phone or depth')
const phone=kind==='phone',tall=kind==='portrait'||phone,depth=kind==='depth'
const assets=proof?'build/film/trials/':'build/Launch/'
const film='build/film/'
const frames=tall?'portrait':depth?'depth':'master'
const root=film+src+(proof?'-test':'')
const movie=assets+src+'.mp4'
const input=film+(tall?'Portrait':depth?'Depth':'Three-feet-away')+'.wav'
const ff=(args,pipe=true)=>execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-threads','3',...args],
    {stdio:['ignore',pipe?'pipe':'inherit','inherit'],maxBuffer:96*1024*1024})
const data=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',movie]))
const count=proof?120:tall||depth?JSON.parse(readFileSync(join(film,frames,'take.json'))).frames:total
const size=statSync(movie).size
const [v,a]=data.streams
assert.equal(data.streams.length,2)
assert.equal(v.codec_name,'h264');assert.equal(v.profile,'High')
assert.equal(v.width,phone?1080:tall?1062:kind==='x'||depth?1920:3840)
assert.equal(v.height,phone?1920:tall?1888:kind==='x'||depth?1080:2160)
assert.equal(v.pix_fmt,'yuv420p')
assert.equal(v.color_range,'tv')
assert.equal(v.color_space,'bt709')
assert.equal(v.color_primaries,'bt709')
assert.equal(v.color_transfer,'bt709')
assert.equal(v.r_frame_rate,fps+'/1')
assert.equal(v.avg_frame_rate,fps+'/1')
assert.equal(+v.nb_frames,count)
assert.equal(a.codec_name,'aac');assert.equal(a.profile,'LC')
assert.equal(a.channels,2);assert.equal(+a.sample_rate,48000)
for(const s of [v,a]){
   assert.equal(+s.start_time,0)
   assert.ok(Math.abs(+s.duration-count/fps)<.001)
}
if(kind!=='uhd'&&!phone){
   assert.ok(size<512000000&&count/fps<140)
   assert.ok(v.width<=(tall?1200:1920)&&v.height<=(tall?1900:1200))
   assert.ok(fps<=40&&+v.bit_rate<=8000000)
}
const early=Buffer.alloc(1024*1024)
const fd=openSync(movie,'r')
readSync(fd,early)
closeSync(fd)
assert.ok(early.indexOf('moov')>0&&early.indexOf('moov')<early.indexOf('mdat'),'MP4 header order')
const samples=count*48000/fps
const decode=f=>{
   const bytes=ff(['-i',f,'-t',String(count/fps),'-vn','-c:a','pcm_f32le','-f','f32le','-'])
   assert(bytes.length>=samples*8&&bytes.length<(samples+1024)*8)
   return new Float32Array(bytes.buffer,bytes.byteOffset,samples*2)
}
const ref=decode(input),mix=decode(movie)
function compare(i){
   let sum=0,signal=0,cross=0,peak=0,d=0
   for(let j=i;j<mix.length;j+=2){
      const x=mix[j],y=ref[j]
      sum+=x*x;signal+=y*y;cross+=x*y;d+=(x-y)**2
      if(Math.abs(x)>peak)peak=Math.abs(x)
   }
   return {correlation:cross/Math.sqrt(sum*signal),snr:10*Math.log10(signal/d),
           peak:20*Math.log10(peak),level:10*Math.log10(sum/signal)}
}
const sound=[compare(0),compare(1)]
console.log(movie,size,'bytes,',count,'frames,',samples,'samples per channel',sound)
for(const s of sound)assert.ok(s.correlation>.995&&s.peak<-.4&&Math.abs(s.level)<.2)
const md=createHash('sha256')
for(let i=0;i<size;){
    const q=Buffer.allocUnsafe(Math.min(4194304,size-i))
    const f=openSync(movie,'r')
    assert.equal(readSync(f,q,0,q.length,i),q.length);closeSync(f)
    md.update(q);i+=q.length
}
const summary={file:src+'.mp4',size,sha256:md.digest('hex'),width:v.width,height:v.height,fps,count,
   duration:count/fps,kbps:Math.round(v.bit_rate/1000),sound}
if(!process.argv.includes('--audio')){
    // Decode the entire stream. Sample the reference twice a second,
    // including points in every one of the short cuts. Explicit durations
    // avoid a demuxer fallback when the source images have no timestamps.
    const step=proof?10:15
    const refs=[]
    for(let i=0;i<count;i+=step)refs.push('file '+frames+'/'+nameOf(i)+'.png\nduration 0.04')
    writeFileSync(root+'.ffconcat',refs.join('\n')+'\n')
    const filter=`[0:v]select='not(mod(n,${step}))',settb=1/30,setpts=N[d];`+
      `[1:v]scale=${v.width}:${v.height}:out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd,`+
      `format=yuv420p,settb=1/30,setpts=N[r];`+
      `[d][r]libvmaf=n_threads=3:feature=name=psnr:log_fmt=json:log_path=${root}-vmaf.json:shortest=1[q]`
    ff(['-i',movie,'-f','concat','-safe','1','-threads','2','-i',root+'.ffconcat',
       '-filter_complex_threads','3','-filter_complex',filter,'-map','[q]','-fps_mode','passthrough','-f','null','-'],false)
    const scores=JSON.parse(readFileSync(root+'-vmaf.json'))
    assert.equal(scores.frames.length,refs.length)
    const worst=scores.frames.reduce((a,f)=>f.metrics.vmaf<a.metrics.vmaf?f:a)
    const quality={compared:refs.length,step,mean:scores.pooled_metrics.vmaf.mean,
        min:worst.metrics.vmaf,at:worst.frameNum*step,psnr:scores.pooled_metrics.psnr_y.mean}
    console.log('VMAF against same-size original',quality)
    assert.ok(quality.mean>=94&&quality.min>=82&&quality.psnr>=38)
    summary.quality=quality
}
writeFileSync(root+'-quality.json',JSON.stringify(summary,null,2)+'\n')
