// Stage a static subdirectory. Never send the repository, sources,
// comparison recordings, PDF, capture frames or local test cache.
import {readFileSync,writeFileSync,existsSync,mkdirSync,copyFileSync,readdirSync,renameSync,lstatSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
process.chdir(join(dirname(fileURLToPath(import.meta.url)),'..'))
const root='build/publish'
mkdirSync(root,{recursive:true})
const permitted=['.vercel','.vercelignore','.gitignore','.env.local','vayu','vercel.json']
for(const name of readdirSync(root)){
  assert.ok(permitted.includes(name)&&!lstatSync(root+'/'+name).isSymbolicLink(),'Unexpected path in the stage '+name)
}
const fresh='build/web'
const manifest=JSON.parse(readFileSync(fresh+'-manifest.json','utf8'))
const from=f=>join(fresh,'vayu',f)
const html=readFileSync(from('index.html'),'utf8')
assert(!/\/Users\/|\/Volumes\/|localhost:\d+|VAYU_BOOK/.test(html))
const files=['index.html','mark.svg','share.jpg']
for(const name of manifest){
  assert(/^[A-Za-z0-9_]+-[0-9a-f]{16}\.(bin|js)$/.test(name))
  const f='a/'+name,data=readFileSync(from(f))
  const sig=createHash('sha256').update(data)
  assert(name.includes(sig.copy().digest('hex').slice(0,16)))
  assert(html.includes('/vayu/'+f))
  assert(html.includes('sha256-'+sig.digest('base64')))
  files.push(f)
}
const totals=files.reduce((n,f)=>n+readFileSync(from(f)).length,0)
if(existsSync(root+'/vayu')){
  const backup='build/vayu/web-backup-'+Date.now()
  renameSync(root+'/vayu',backup)
}
mkdirSync(root+'/vayu/a',{recursive:true})
for(const f of files)copyFileSync(from(f),join(root,'vayu',f))
copyFileSync(fresh+'/vercel.json',root+'/vercel.json')
writeFileSync(root+'/.vercelignore','.env*\n.gitignore\nnode_modules\n')
console.log(files.length,'public files,',totals,'bytes. Stage:',root)
