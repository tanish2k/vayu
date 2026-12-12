import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(join(dirname(fileURLToPath(import.meta.url)),'..'))
const text=p=>readFileSync(p,'utf8')
const save=(p,v)=>writeFileSync(p,v)
mkdirSync('app/generated',{recursive:true})
mkdirSync('build',{recursive:true})
const parameters=Array.from(text('lib/Controls.def').matchAll(/PARAM\((\w+), ([^,]+), ([^,]+), ([^,]+), ([^)]+)\)/g),([,name,v,lo,hi,ms])=>({name,init:+v,min:+lo,max:+hi,ms:+ms}))
save('app/generated/controls.json',JSON.stringify(parameters))
const compile=async (entry,define={})=> (await build({
 entryPoints:[entry],define,bundle:true,write:false,minify:true,target:['chrome113','safari17'],format:'iife',platform:'browser',legalComments:'none',charset:'utf8'
})).outputFiles[0].text
if(!process.argv.includes('--ui')||!existsSync('build/voice.wasm')||!existsSync('build/exterior.wasm')){
 if(existsSync('.venv/bin/python')||process.env.SOTTO_COMPILE){
   for(const task of ['wasm','field'])execFileSync('sh',['scripts/'+task+'.sh'],{stdio:'inherit'})
 }else for(const binary of ['voice','exterior'])copyFileSync('data/'+binary+'.wasm','build/'+binary+'.wasm')
}
const wasm=readFileSync('build/voice.wasm')
if(process.env.SOTTO_FREEZE)for(const binary of ['voice','exterior'])copyFileSync('build/'+binary+'.wasm','data/'+binary+'.wasm')
const mod=new WebAssembly.Module(wasm)
const instance=new WebAssembly.Instance(mod)
if(instance.exports.sizeOfPanel()!==parameters.length)throw Error('Control table mismatch')
const b64=p=>readFileSync(p).toString('base64')
const worklet=await compile('app/worklet.ts')
const meter=await compile('app/meter.ts')
const solver=await compile('app/calculate.ts',{FIELD64:JSON.stringify(b64('build/exterior.wasm'))})
save('app/generated/assets.ts','export const module64="'+wasm.toString('base64')+'"\nexport const worklet='+JSON.stringify(worklet)+'\nexport const solver='+JSON.stringify(solver)+'\nexport const meter='+JSON.stringify(meter)+'\n')
save('build/worklet.js',worklet)
const font=(family,path,weight)=>'@font-face{font-family:'+family+';font-weight:'+weight+';font-display:swap;src:url(data:font/woff2;base64,'+b64(path)+') format("woff2")}'
const fonts=font('Manrope','node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2','200 800')+font('Plex','node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2','500')
const js=await compile('app/main.ts')
const html=text('app/index.html').replace('/*STYLES*/',()=>fonts+text('app/style.css')).replace('/*APP*/',()=>js.replaceAll('</script','<\\/script'))
save('Sotto.html',html)
console.log('Built Sotto.html',Math.round(Buffer.byteLength(html)/1024),'KiB')
