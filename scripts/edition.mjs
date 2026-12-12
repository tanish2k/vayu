import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs'
import {join,basename} from 'node:path'
import {bundle} from './engine.mjs'

const text=path=>readFileSync(path,'utf8')
const fill=(source,name,data)=>source.replace('<!--'+name+'-->',()=>data)
const safe=x=>x.replaceAll('</script','<\\/script')
const base='/vayu'
const digest=(data)=>createHash('sha256').update(data)
const id=data=>digest(data).digest('hex').slice(0,16)
const hash=data=>'sha256-'+digest(data).digest('base64')
const dir='build/web'+base
const file='a'
const path=name=>join(dir,file,name)
const url=name=>base+'/'+file+'/'+name
export async function entrance(){
   const code=await bundle('vayu/entry/engraving.ts',{},'esm')
   const {engraving}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
   return fill(text('vayu/entry/threshold.html'),'HORN',engraving)
}
export async function frame(mark,styles,script='',plan=null){
   const front=await bundle('vayu/entry/door.ts',{PLAN:JSON.stringify(plan)})
   const boot='<script>'+safe(front)+'</script>'
   const extra=plan?' <link rel="preload" href="'+plan.code+'" as="script" integrity="'+plan.integrity+'" crossorigin="anonymous">':''
   let page=text('vayu/index.html').replace('/*STYLES*/',()=>styles+text('vayu/entry/threshold.css'))
   page=fill(page,'META',extra)
   page=fill(page,'BOOT',mark+boot)
   return fill(page,'APP',script?'<script>'+safe(script)+'</script>':'')
}
export async function hosted(mark,styles,define){
   mkdirSync(join(dir,file),{recursive:true})
   const assets=[]
   const plugin={
      name:'vayu-parts',
      setup(api){
         api.onLoad({filter:/\.(gz|wasm|jpg|webp)$/},args=>{
            const data=readFileSync(args.path)
            const mime=/\.jpg$/.test(args.path)?'image/jpeg':/\.webp$/.test(args.path)?'image/webp':''
            const key=id(data)
            const name=basename(args.path).split('.')[0]+'-'+key+'.bin'
            writeFileSync(path(name),data)
            assets.push({id:key,url:url(name),size:data.length,mime,hash:hash(data)})
            return {contents:'export default window.intake.bytes["'+key+'"]',loader:'js'}
         })
      }
   }
   const mod=(await build({entryPoints:['vayu/main.ts'],plugins:[plugin],bundle:true,define,
      write:false,minify:true,charset:'utf8',format:'iife',platform:'browser',target:['chrome113','safari17'],
      loader:{'.glsl':'text'},legalComments:'none'})).outputFiles[0].contents
   const name='play-'+id(mod)+'.js'
   writeFileSync(path(name),mod)
   assets.sort((p,q)=>q.size-p.size)
   const plan={assets,code:url(name),integrity:hash(mod)}
   const html=await frame(mark,styles,'',plan)
   const live=[name,...assets.map(a=>basename(a.url))]
   writeFileSync(join(dir,'index.html'),html)
   writeFileSync('build/web-manifest.json',JSON.stringify(live,null,2))
   for(const k of ['share.jpg','mark.svg','poster.jpg']){
      if(existsSync('vayu/public/'+k))cpSync('vayu/public/'+k,join(dir,k))
   }
   cpSync('vayu/vercel.json','build/web/vercel.json')
   console.log('Web edition',Math.round(Buffer.byteLength(html)/1024),'KiB entry,',Math.round(mod.length/1024),'KiB script,',assets.length,'parts')
}
