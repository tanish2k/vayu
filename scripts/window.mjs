import {sample,transform,resolve,defaultBell} from '../app/kernel.ts'
import {field} from '../app/field.ts'
import {readFileSync,writeFileSync} from 'node:fs'
const {exports:e}=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('build/exterior.wasm')))
let size=+(process.env.SIZE||2),n=+(process.env.COUNT||588)
const q=field(e,defaultBell.slice(1),size,n)
const v=sample(q)
writeFileSync('build/ref.bin',v[0])
resolve(q,defaultBell,(s)=>{
 writeFileSync('build/sg.bin',s[0])
 writeFileSync('build/sh.bin',s[1])
})
