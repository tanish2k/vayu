import {readFileSync as read,readdirSync} from 'node:fs'
import MarkdownIt from 'markdown-it'

const studies=[
  ['Research','What to listen for','A cylinder, a cup and a pair of lips. The textbook, the first recordings and the path to the trumpet.','mouthpiece'],
  ['Player','A single breath','Respiratory effort, a moving tract and the first contact between two lips.','lip'],
  ['DigiMouth','Before the note','Rim force, hand movement and measured pressures in 31 players.','mouthpiece'],
  ['Mouthpiece','A shaped mouthpiece','What changes when the throat and backbore change shape?','mouthpiece'],
  ['Bore','How far does a valve move a resonance?','Impedance, fingering and the effect of changing the leadpipe.','leadpipe'],
  ['Exterior','What the bell sends back','The returning wave and the sound a listener hears off axis.','bell'],
  ['Phrasing','How a note moves','57 solos, two collections of isolated notes and the motion within a phrase.','lip'],
  ['Glass','The player in glass','A litre of air, a branching airway and a hand fitted to the instrument.','lungs'],
  ['Passages','Which way through a trumpet?','Nine drilled passages, eight fingerings and 56 changes between them.','valve2'],
  ['VayuBell','Six milliseconds at the bell','A section through the pressure field, from the centre to the wall.','bell'],
  ['Recital','Two ways to sing through brass','Listening notes for The Light Upstairs and Salt Meridian. How phrasing, touch and live harmonies shape each piece.','lip'],
]
const licenses=[
 ['three','Three.js'],['delaunator','Delaunator'],['robust-predicates','Robust Predicates'],
 ['@fontsource-variable/manrope','Manrope'],['@fontsource/ibm-plex-mono','IBM Plex Mono'],
 ['markdown-it','Markdown It'],['three-mesh-bvh','Three Mesh BVH']
]
const text=f=>read(f,'utf8').trim()
const json=f=>JSON.parse(text(f))
export function journal(){
 const sources=new Set()
 const results=Object.fromEntries(readdirSync('docs/results').filter(f=>f.endsWith('.json')).sort().map(f=>[f.slice(0,-5),JSON.stringify(json('docs/results/'+f))]))
 const md=new MarkdownIt({html:false,linkify:false,typographer:false})
 const link=(tokens,i,options,env,self)=>{
    const t=tokens[i],href=t.attrGet('href')
    if(/^https?:\/\//.test(href)){
       t.attrSet('target','_blank');t.attrSet('rel','noopener noreferrer')
       sources.add(href)
    }else if(href.startsWith('../')){
       t.tag='span';t.attrs=[['class','filename']]
       tokens[tokens.findIndex((q,k)=>k>i&&q.type==='link_close')].tag='span'
    }else{
       const match=studies.find(r=>r[0]+'.md'===href)
       const file=href.replace(/^results\//,'').replace(/\.json$/,'')
       if(match)t.attrSet('href','#study/'+match[0].toLowerCase())
       else if(Object.hasOwn(results,file))t.attrSet('href','#data/'+file)
       else throw Error('Missing notebook link '+href)
    }
    return self.renderToken(tokens,i,options)
 }
 md.renderer.rules.link_open=link
 md.renderer.rules.table_open=()=>'<div class="table-wrap"><table>'
 md.renderer.rules.table_close=()=>'</table></div>'
 const papers=studies.map(([name,title,desc,part],index)=>{
    const raw=text('docs/'+name+'.md'),body=md.render(raw.replace(/^# .+\n/,''))
    if(/\/Users\/|\/Volumes\/|[\w.]+@[\w.-]+\.com\b/i.test(body))throw Error('Review personal path or email in '+name)
    return {id:name.toLowerCase(),title,desc,part,phase:index<7?1:2,body}
 })
 const notices=licenses.map(([pkg,name])=>({name,version:json('node_modules/'+pkg+'/package.json').version,body:text('node_modules/'+pkg+'/LICENSE')}))
 const portrait='data:image/jpeg;base64,'+read('vayu/book/portrait.jpg').toString('base64')
 const events=json('vayu/book/events.json')
 if(events.length!==88||events[45][0]!=='2b8e2ed'||events.at(-1)[0]!=='0125f6c')throw Error('Unexpected journal interval')
 const briefs=json('vayu/book/briefs.json')
 console.log('Notebook',papers.length,'studies,',sources.size,'source links,',Object.keys(results).length,'measurements')
 return {papers,sourceCount:sources.size,results,notices,portrait,events,briefs}
}
