// Publish only named, validated artifacts. The plain stage has no listening
// clips. Neither stage includes source caches, trial results or the SWAM mix.
import {readFileSync,writeFileSync,existsSync,mkdirSync,copyFileSync,readdirSync,renameSync,lstatSync,statSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
import {createHash} from 'node:crypto'
import {usageTag} from './edition.mjs'
import assert from 'node:assert/strict'
process.chdir(join(dirname(fileURLToPath(import.meta.url)),'..'))
const root='build/publish'
mkdirSync(root,{recursive:true})
const permitted=['.vercel','.vercelignore','.gitignore','.env.local','vayu','vercel.json']
for(const name of readdirSync(root)){
  assert.ok(permitted.includes(name)&&!lstatSync(root+'/'+name).isSymbolicLink(),'Unexpected path in the stage '+name)
}
const portal=process.argv.includes('--portal')
const fresh=portal?'build/site/web':'build/web'
const json=path=>JSON.parse(readFileSync(path,'utf8'))
const config=json(fresh+'/vercel.json')
const files=new Map()
function include(dest,source){
  assert(lstatSync(source).isFile(),source)
  if(files.has(dest))assert(readFileSync(files.get(dest)).equals(readFileSync(source)),dest)
  files.set(dest,source)
}
function page(dir,dest,manifest){
  const html=readFileSync(dir+'/index.html','utf8')
  assert(!/\/Users\/|\/Volumes\/|localhost:\d+|VAYU_BOOK|id="pcm\d+"/.test(html))
  include(dest,dir+'/index.html')
  const names=json(manifest)
  const listening=dest==='listen.html',study=dest==='breath.html'
  const scripts=names.filter(n=>/^play-[0-9a-f]{16}\.js$/.test(n))
  assert.equal(scripts.length,listening?0:1)
  const code=listening?'':readFileSync(dir+'/a/'+scripts[0],'utf8')
  if(listening){
    assert.equal(new Set(names).size,29) // 24 trials and 6 studies share one F4.
    assert(html.includes('/vayu/Vayu-One-Breath.zip'))
  }else if(study){
    assert(code.includes('/vayu/listen')&&code.includes('vayu-one-breath'))
    assert.equal(names.filter(n=>n.startsWith('field-')&&n.split('-').length===3).length,3)
  }else{
    assert.equal(code.includes('/vayu/breath'),portal)
    assert(code.includes('vayu-replay')&&!code.includes('vayu-one-breath'))
  }
  for(const name of names){
    const field=study&&/^field-(straight|cup|harmon)-[0-9a-f]{16}\.bin$/.test(name)
    assert(field||(listening?/^pair-[0-9a-f]{16}\.bin$/:/^[A-Za-z0-9_]+-[0-9a-f]{16}\.(bin|js)$/).test(name),name)
    const f='a/'+name,data=readFileSync(dir+'/'+f)
    const sig=createHash('sha256').update(data)
    assert(name.endsWith('-'+sig.copy().digest('hex').slice(0,16)+'.'+name.split('.').at(-1)),name)
    const references=field?code:html
    assert(references.includes('/vayu/'+f),name)
    assert(references.includes('sha256-'+sig.digest('base64')),name)
    include(f,dir+'/'+f)
  }
}
page(fresh+'/vayu','index.html',portal?fresh+'/manifest.json':fresh+'-manifest.json')
for(const f of ['mark.svg','share.jpg'])include(f,fresh+'/vayu/'+f)
if(portal){
  page('build/site/breath/vayu','breath.html','build/site/breath/manifest.json')
  page('build/site/listen','listen.html','build/site/listen/manifest.json')
  for(const f of ['Four-comparisons.wav','Vayu-One-Breath.zip'])include(f,'build/breath/'+f)
  const main=config.headers.find(r=>r.source==='/vayu')
  for(const source of ['/vayu/breath','/vayu/listen']){
    config.headers.push({...main,source})
    config.rewrites.unshift({source,destination:source+'.html'})
  }
  config.headers.push({source:'/vayu/Vayu-One-Breath.zip',headers:[
    {key:'Content-Disposition',value:'attachment; filename="Vayu-One-Breath.zip"'}]})
}
const totals=[...files.values()].reduce((n,f)=>n+statSync(f).size,0)
if(existsSync(root+'/vayu')){
  const backup='build/vayu/web-backup-'+Date.now()
  renameSync(root+'/vayu',backup)
}
mkdirSync(root+'/vayu/a',{recursive:true})
for(const [f,source] of files)copyFileSync(source,join(root,'vayu',f))
if(portal){
  const listening=join(root,'vayu/listen.html')
  const tag=await usageTag()
  writeFileSync(listening,readFileSync(listening,'utf8').replace('</head>',()=>tag+'</head>'))
}
writeFileSync(root+'/vercel.json',JSON.stringify(config,null,2)+'\n')
writeFileSync(root+'/.vercelignore','.env*\n.gitignore\nnode_modules\n')
console.log(files.size,'public files,',totals,'bytes. Stage:',root)
