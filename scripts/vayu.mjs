import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import {build} from 'esbuild'
process.chdir(join(dirname(fileURLToPath(import.meta.url)),'..'))
const text=path=>read(path,'utf8')
const b64=path=>read(path).toString('base64')
mkdirSync('app/generated',{recursive:true})
mkdirSync('build/vayu',{recursive:true})
import {bundle,processors,params,breath} from './engine.mjs'
write('app/generated/controls.json',params())
const worklet=await bundle('app/worklet.ts')
const solver=await bundle('app/calculate.ts',{FIELD64:JSON.stringify(b64('data/exterior.wasm'))})
const meter=await bundle('app/meter.ts')
write('app/generated/assets.ts','export const module64="'+b64('data/voice.wasm')+'"\nexport const worklet='+JSON.stringify(worklet)+'\nexport const solver='+JSON.stringify(solver)+'\nexport const meter='+JSON.stringify(meter)+'\n')
const fonts='@font-face{font-family:Manrope;src:url(data:font/woff2;base64,'+b64('node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')+') format("woff2");font-weight:200 800;font-display:swap}'
const extent='@font-face{font-family:Manrope;src:url(data:font/woff2;base64,'+b64('node_modules/@fontsource-variable/manrope/files/manrope-latin-ext-wght-normal.woff2')+') format("woff2");font-weight:200 800;font-display:swap;unicode-range:U+0100-02BA,U+1E00-1EFF}'
const mono='@font-face{font-family:Plex;src:url(data:font/woff2;base64,'+b64('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2')+') format("woff2");font-weight:400;font-display:swap}'
import {journal} from './journal.mjs'
import {entrance,frame,hosted,portal} from './edition.mjs'
if(portal&&!process.argv.includes('--hosted'))throw Error('The two-stage site requires --hosted.')
const [mark,paramsUI]=await Promise.all([entrance(),processors()])
paramsUI.VAYU_BOOK=JSON.stringify(journal())
paramsUI.VAYU_BREATH=String(breath)
paramsUI.VAYU_LISTEN=String(breath&&existsSync('build/breath/listen/index.html'))
paramsUI.VAYU_PORTAL=String(portal)
if(portal&&breath&&paramsUI.VAYU_LISTEN!=='true')throw Error('Build the listening room first with npm run breath:listen.')
if(breath)mkdirSync('build/breath',{recursive:true})
const styles=fonts+extent+mono+text('vayu/style.css')+text('vayu/book/book.css')+(breath?text('vayu/breath.css'):'')+(portal?text('vayu/portal.css'):'')
if(!process.argv.includes('--hosted')){
  const fields=breath?Object.fromEntries(['straight','cup','harmon'].map(kind=>[kind,b64('engine/bell/mutes/'+kind+'.gz')])):{}
  const js=await bundle('vayu/main.ts',{...paramsUI,VAYU_FIELDS:JSON.stringify(fields)})
  const html=await frame(mark,styles,js)
  const path=breath?'build/breath/Vayu.html':'Vayu.html'
  write(path,html)
  console.log('Built',path,Math.round(Buffer.byteLength(html)/1024),'KiB')
}
if(process.argv.includes('--hosted')||process.argv.includes('--all'))await hosted(mark,styles,paramsUI)
