// Keep the music-only copy separate from files for X. Copy only
// the named outputs. The transfer never includes the working tree.
import {copyFileSync,existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {join} from 'node:path'

const folder='Listening',root=join('build',folder)
mkdirSync(root,{recursive:true})
const local=['index.html','render.mjs']
for(const item of local){
   copyFileSync(new URL('listening/'+item,import.meta.url),join(root,item))
}
execFileSync(process.execPath,[join(root,'render.mjs')],{stdio:'inherit'})
const support=['cover.png','latin.woff2','latin-ext.woff2','Manrope.txt','mark.svg',
               'music.ffmeta','tracks.js','tracks.json']
const files=[...local,'Listening notes.txt','Vayu-Studies.m4a','Vayu-Studies.wav',
             ...support.map(x=>'support/'+x)].sort()
const sums=files.map(name=>{
   const data=readFileSync(join(root,name))
   assert.ok(data.length>10)
   return createHash('sha256').update(data).digest('hex')+'  '+name+'\n'
}).join('')
writeFileSync(join(root,'Checksums.sha256'),sums)
const temporary='Vayu-listening.new.zip'
const archive='build/Vayu-listening.zip'
assert.ok(!existsSync(join('build',temporary)))
execFileSync('zip',['-0','-X','-q',temporary,...[...files,'Checksums.sha256'].map(f=>folder+'/'+f)],{cwd:'build'})
execFileSync('unzip',['-tq',join('build',temporary)],{stdio:'inherit'})
renameSync(join('build',temporary),archive)
console.log('Open build/Listening/index.html to listen. Transfer',archive)
