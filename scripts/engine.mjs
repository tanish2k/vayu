import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
const path=fileURLToPath(import.meta.url)
const root=join(dirname(path),'..')
// Only the listening experiment binds the longer, mute-capable solver.
// The standard web build and original reference scores keep their module.
export const breath=process.argv.includes('--breath')
export const instruments=breath?[{name:'insert-player',setup(api){
   api.onResolve({filter:/\/native\/recital\.wasm$/},()=>({path:join(root,'build/inserts/performer.wasm')}))
}}]:[]
export function params(){
 const parameters=Array.from(read(join(root,'lib/Controls.def'),'utf8').matchAll(/PARAM\((\w+), ([^,]+), ([^,]+), ([^,]+), ([^)]+)\)/g),([,name,v,lo,hi,ms])=>({name,init:+v,min:+lo,max:+hi,ms:+ms}))
 const json=JSON.stringify(parameters)
 write(join(root,'engine/controls.json'),json+'\n')
 return json
}
export const bundle=async(entry,define={},format='iife')=>(await build({
   plugins:instruments,
   absWorkingDir:root,entryPoints:[entry],bundle:true,define,write:false,minify:true,charset:'utf8',format,platform:'browser',
   target:['chrome113','safari17'],loader:{'.gz':'base64','.wasm':'base64','.glsl':'text','.webp':'dataurl','.jpg':'dataurl'},legalComments:'none'
})).outputFiles[0].text
export async function processors(){
 const [audio,idle,print]=await Promise.all([bundle('engine/audio-thread.ts'),bundle('engine/quiet.ts'),bundle('engine/print.ts')])
 return {WIND_WORKLET:JSON.stringify(audio),WIND_STANDBY:JSON.stringify(idle),WIND_PRINT:JSON.stringify(print)}
}
export async function library(){
 params()
 const code=await bundle('engine/library.ts',await processors(),'esm')
 mkdirSync(join(root,'build'),{recursive:true})
 write(join(root,'build/wind.mjs'),code)
 console.log('Built build/wind.mjs',Math.round(code.length/1024),'KiB')
}
if(process.argv[1]===path)await library()
