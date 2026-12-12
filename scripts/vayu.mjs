import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import {build} from 'esbuild'
process.chdir(join(dirname(fileURLToPath(import.meta.url)),'..'))
const text=path=>read(path,'utf8')
const b64=path=>read(path).toString('base64')
mkdirSync('app/generated',{recursive:true})
mkdirSync('build/vayu',{recursive:true})
const parameters=Array.from(text('lib/Controls.def').matchAll(/PARAM\((\w+), ([^,]+), ([^,]+), ([^,]+), ([^)]+)\)/g),([,name,v,lo,hi,ms])=>({name,init:+v,min:+lo,max:+hi,ms:+ms}))
write('app/generated/controls.json',JSON.stringify(parameters))
const bundle=async(entry,define={})=>(await build({
  entryPoints:[entry],bundle:true,define,write:false,minify:true,charset:'utf8',format:'iife',platform:'browser',
  target:['chrome113','safari17'],loader:{'.gz':'base64','.wasm':'base64','.glsl':'text','.webp':'dataurl','.jpg':'dataurl'},legalComments:'none'
})).outputFiles[0].text
const worklet=await bundle('app/worklet.ts')
const solver=await bundle('app/calculate.ts',{FIELD64:JSON.stringify(b64('data/exterior.wasm'))})
const meter=await bundle('app/meter.ts')
write('app/generated/assets.ts','export const module64="'+b64('data/voice.wasm')+'"\nexport const worklet='+JSON.stringify(worklet)+'\nexport const solver='+JSON.stringify(solver)+'\nexport const meter='+JSON.stringify(meter)+'\n')
const fonts='@font-face{font-family:Manrope;src:url(data:font/woff2;base64,'+b64('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')+') format("woff2");font-weight:200 800;font-display:swap}'
const extent='@font-face{font-family:Manrope;src:url(data:font/woff2;base64,'+b64('node_modules/@fontsource-variable/manrope/files/manrope-latin-ext-wght-normal.woff2')+') format("woff2");font-weight:200 800;font-display:swap;unicode-range:U+0100-02BA,U+1E00-1EFF}'
const mono='@font-face{font-family:Plex;src:url(data:font/woff2;base64,'+b64('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2')+') format("woff2");font-weight:400;font-display:swap}'
const audio=await bundle('vayu/performance/audio-thread.ts')
const idle=await bundle('vayu/performance/quiet.ts')
const js=await bundle('vayu/main.ts',{VAYU_WORKLET:JSON.stringify(audio),VAYU_STANDBY:JSON.stringify(idle)})
const html=text('vayu/index.html').replace('/*STYLES*/',()=>fonts+extent+mono+text('vayu/style.css')).replace('/*APP*/',()=>js.replaceAll('</script','<\\/script'))
write('Vayu.html',html)
console.log('Built Vayu.html',Math.round(Buffer.byteLength(html)/1024),'KiB')
