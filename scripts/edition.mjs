import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs'
import {join,basename} from 'node:path'
import {bundle,breath,instruments} from './engine.mjs'

const text=path=>readFileSync(path,'utf8')
const fill=(source,name,data)=>source.replace('<!--'+name+'-->',()=>data)
const safe=x=>x.replaceAll('</script','<\\/script')
const base='/vayu'
const digest=(data)=>createHash('sha256').update(data)
const id=data=>digest(data).digest('hex').slice(0,16)
const hash=data=>'sha256-'+digest(data).digest('base64')
// The combined site must not replace the local experiment or the plain stage.
export const portal=process.argv.includes('--portal')
const edition=breath?'breath':'web'
const root=(portal?'build/site/':'build/')+edition
const dir=root+base
const file='a'
const path=name=>join(dir,file,name)
const url=name=>base+'/'+file+'/'+name
export async function entrance(){
   const code=await bundle('vayu/entry/engraving.ts',{},'esm')
   const {engraving}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
   return fill(text('vayu/entry/threshold.html'),'HORN',engraving)
}
export async function usageTag(){
   const code=await bundle('vayu/usage/client.ts')
   const license=text('node_modules/@vercel/analytics/LICENSE')
   return '<script>/*! @vercel/analytics\n'+license+'*/\n'+safe(code)+'</script>'
}
export async function frame(mark,styles,script='',plan=null){
   const front=await bundle('vayu/entry/door.ts',{PLAN:JSON.stringify(plan)})
   const boot=(plan?await usageTag():'')+'<script>'+safe(front)+'</script>'
   const extra=plan?' <link rel="preload" href="'+plan.code+'" as="script" integrity="'+plan.integrity+'" crossorigin="anonymous">':''
   let page=text('vayu/index.html').replace('/*STYLES*/',()=>styles+text('vayu/entry/threshold.css'))
   const badge=plan?base+'/mark.svg':'data:image/svg+xml;base64,'+readFileSync('vayu/public/mark.svg').toString('base64')
   page=fill(page,'MARK','<link rel="icon" type="image/svg+xml" href="'+badge+'">')
   const route=portal&&breath?base+'/breath':base
   if(portal&&breath){
      const title='One breath · VĀYU'
      const description='Shape a single note on a live B♭ trumpet. Try three mutes and compare the sound with real players.'
      page=page.replace(/<title>.*?<\/title>/,'<title>'+title+'</title>')
         .replace(/((?:og|twitter):title" content=")[^"]*/g,'$1'+title)
         .replace(/(description" content=")[^"]*/g,'$1'+description)
         .replace('property="og:url" content="https://playtime.sh/vayu"','property="og:url" content="https://www.playtime.sh'+route+'"')
   }
   page=fill(page,'META',(plan?'<link rel="canonical" href="https://www.playtime.sh'+route+'">':'')+extra)
   page=fill(page,'BOOT',mark+boot)
   return fill(page,'APP',script?'<script>'+safe(script)+'</script>':'')
}
export async function hosted(mark,styles,define){
   mkdirSync(join(dir,file),{recursive:true})
   const assets=[]
   // The optional observations have no role at startup or in making sound.
   // A hosted performance only requests the field for a fitted mute.
   const fields={},optional=[]
   if(breath)for(const kind of ['straight','cup','harmon']){
      const data=readFileSync('engine/bell/mutes/'+kind+'.gz')
      const name='field-'+kind+'-'+id(data)+'.bin'
      writeFileSync(path(name),data)
      optional.push(name)
      fields[kind]={url:url(name),integrity:hash(data)}
   }
   // Preserve the original textures for local renders. Keep the web
   // resolution, and retain 4:4:4 sampling on both tangent-space normals.
   const {default:sharp}=await import('sharp')
   const plugin={
      name:'vayu-parts',
      setup(api){
         api.onLoad({filter:/\.(gz|wasm|jpg|webp)$/},async args=>{
            let data=readFileSync(args.path)
            let mime=/\.webp$/.test(args.path)?'image/webp':''
            const compressed=args.path.endsWith('.wasm')&&data.length>4096
            if(args.path.endsWith('.jpg')){
               const normal=args.path.includes('_nor_')
               const buf=sharp(data)
               data=await (normal?
                  buf.jpeg({quality:93,chromaSubsampling:'4:4:4',mozjpeg:true}):
                  buf.webp({quality:89,effort:5,smartSubsample:true})).toBuffer()
               mime=normal?'image/jpeg':'image/webp'
            }else if(compressed)data=gzipSync(data,{level:9})
            const key=id(data)
            const name=basename(args.path).split('.')[0]+'-'+key+'.bin'
            writeFileSync(path(name),data)
            assets.push({id:key,url:url(name),size:data.length,mime,compressed,hash:hash(data)})
            return {contents:'export default window.intake.bytes["'+key+'"]',loader:'js'}
         })
      }
   }
   const mod=(await build({entryPoints:['vayu/main.ts'],plugins:[...instruments,plugin],bundle:true,
      define:{...define,VAYU_FIELDS:JSON.stringify(fields)},
      write:false,minify:true,charset:'utf8',format:'iife',platform:'browser',target:['chrome113','safari17'],
      loader:{'.glsl':'text'},legalComments:'none'})).outputFiles[0].contents
   const name='play-'+id(mod)+'.js'
   writeFileSync(path(name),mod)
   assets.sort((p,q)=>q.size-p.size||p.id.localeCompare(q.id))
   const plan={assets,code:url(name),integrity:hash(mod)}
   const html=await frame(mark,styles,'',plan)
   const live=[name,...assets.map(a=>basename(a.url)),...optional]
   writeFileSync(join(dir,'index.html'),html)
   writeFileSync(portal||breath?root+'/manifest.json':'build/web-manifest.json',JSON.stringify(live,null,2))
   for(const k of ['share.jpg','mark.svg','poster.jpg']){
      if(existsSync('vayu/public/'+k))cpSync('vayu/public/'+k,join(dir,k))
   }
   if(!breath)cpSync('vayu/vercel.json',root+'/vercel.json')
   console.log('Web edition',Math.round(Buffer.byteLength(html)/1024),'KiB entry,',Math.round(mod.length/1024),'KiB script,',assets.length,'parts,',Math.round(assets.reduce((n,a)=>n+a.size,0)/1024),'KiB assets')
}
