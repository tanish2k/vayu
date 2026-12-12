// Build the exact production rig for geometry checks, without a GPU or clock.
import {build} from 'esbuild'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
const entry=process.argv[2]||'fit'
mkdirSync('build/vayu',{recursive:true})
const outfile=resolve('build/vayu',entry+'.mjs')
await build({entryPoints:['vayu/tools/'+entry+'.ts'],bundle:true,external:['three','three-mesh-bvh'],loader:{'.gz':'base64','.wasm':'base64','.glsl':'text','.jpg':'empty'},platform:'node',target:'node22',format:'esm',outfile})
await import(pathToFileURL(outfile).toString())
