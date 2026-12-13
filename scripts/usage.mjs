// Read aggregate results with the signed-in owner's Vercel CLI. No public endpoint.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const run=promisify(execFile)
const days=Number(process.argv[2]||7)
if(!Number.isInteger(days)||days<1||days>30)throw Error('Choose 1 to 30 days.')
const until=Date.now(),since=until-days*86400000
const scope=process.env.VERCEL_SCOPE||'saroras-projects'
const project='website'
const pages=new Map([['/vayu','Trumpet'],['/vayu/breath','One breath'],['/vayu/listen','Listening room'],['/blog/vayu','Article']])
const paths='('+[...pages.keys()].map(path=>"requestPath eq '"+path+"'").join(' or ')+')'
const data=k=>'eventData/'+k
const queue=[]
let running=0
function next(){
 while(running<3&&queue.length){
   running++
   queue.shift()().finally(()=>{running--;next()})
 }
}
function query(type,by,filter=''){
 const params=new URLSearchParams({projectId:project,since:String(since),until:String(until),limit:'100',filter:paths+(filter?' and '+filter:'')})
 for(const dim of by)params.append('by',dim)
 const url='/v1/query/web-analytics/'+type+'/aggregate?'+params.toString().replaceAll('+','%20')
 return new Promise((ok,fail)=>{
   queue.push(async()=>{
      try{
        const {stdout}=await run('vercel',['api',url,'--scope',scope,'--raw'],{timeout:60000})
        const result=JSON.parse(stdout)
        if(!Array.isArray(result.data))throw Error('Expected Vercel aggregate results')
        ok(result.data)
      }catch(e){fail(e)}
   })
   next()
 })
}
const events=(name,...by)=>query('events',by,"eventName eq 'Vayu "+name+"'")
const count=r=>Number(r.count??r.pageviews??r.pageViews??r.views)
const sum=(rows,f=count)=>rows.reduce((n,r)=>n+f(r),0)
const fields=['visible_s','active_s','playing_s','listening_s','inspect_s','notes']
// Vercel returns frequencies, not sums. Split a large distribution by page
// if the API groups its tail. Never silently turn a truncated total into zero.
async function distribution(name,field,dimension,keys){
 const rows=await events(name,dimension,data(field))
 const limited=list=>list.length>=100||list.some(r=>!keys.includes(r[dimension])||!Number.isFinite(Number(r[data(field)])))
 if(!limited(rows))return rows
 const parts=await Promise.all(keys.map(async key=>{
   const values=await query('events',[data(field)],"eventName eq 'Vayu "+name+"' and "+dimension+" eq '"+key+"'")
   return values.map(r=>({...r,[dimension]:key}))
 }))
 const result=parts.flat()
 if(parts.some(limited))throw Error('Vercel grouped some '+field+' values. Choose a shorter interval.')
 return result
}
const pieces=['The Light Upstairs','Salt Meridian','Other replay','Comparison']
const [views,actions,modes,returns,tracks,seconds,totals]=await Promise.all([
 query('visits',['requestPath']),
 query('events',['eventName','requestPath'],"eventName ne 'Vayu check'"),
 query('events',['eventName',data('kind')],"(eventName eq 'Vayu feature' or eventName eq 'Vayu error' or eventName eq 'Vayu action')"),
 events('visit',data('history')),
 query('events',['eventName',data('piece')],"(eventName eq 'Vayu track start' or eventName eq 'Vayu track end')"),
 distribution('track time','seconds',data('piece'),pieces),
 Promise.all(fields.map(k=>distribution('time',k,'requestPath',[...pages.keys()])))
])
const value=(rows,key)=>sum(rows,r=>Number(r[data(key)])*count(r))
const time=n=>n>=3600?Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m':n>=60?Math.floor(n/60)+'m '+n%60+'s':n+'s'
const eventCount=(name,path)=>sum(actions.filter(r=>r.eventName==='Vayu '+name&&(!path||r.requestPath===path)))
const rows=[...pages].map(([path,page])=>{
 const row=views.find(r=>r.requestPath===path)
 const [visible,active,playing,listening,inspect,notes]=fields.map((key,i)=>value(totals[i].filter(r=>r.requestPath===path),key))
 const viewsHere=row?count(row):0
 if(!Number.isFinite(viewsHere))throw Error('Unknown view count format')
 return {page,visitors:row?.visitors??0,views:viewsHere,visible:time(visible),active:time(active),
    'active/view':viewsHere?time(Math.round(active/viewsHere)):'—',playing:time(playing),listening:time(listening),inspect:time(inspect),notes}
})
const listening=pieces.map(piece=>{
 const plays=name=>sum(tracks.filter(r=>r[data('piece')]===piece&&r.eventName==='Vayu track '+name))
 return {piece,starts:plays('start'),finishes:plays('end'),listening:time(value(seconds.filter(r=>r[data('piece')]===piece),'seconds'))}
})
const uses=modes.map(r=>({event:r.eventName.slice(5),detail:r[data('kind')],count:count(r)}))
const history=returns.map(r=>({history:r[data('history')],views:count(r)}))
const funnel=rows.slice(0,2).map(({page,views},i)=>{
 const path=[...pages.keys()][i],ready=eventCount('ready',path),notes=eventCount('first note',path)
 return {page,views,ready,'first note':notes,'first note / ready':ready?Math.round(100*notes/ready)+'%':'—'}
})
const stats=[['Page views',sum(rows,r=>r.views)],['Active time',time(value(totals[1],'active_s'))],['Playing',time(value(totals[2],'playing_s'))],['Listening',time(value(totals[3],'listening_s'))],['Article → app',eventCount('article to app')]]
const tables=[['Time by page',rows],['From load to first note',funnel],['In-app playback',listening],['Features, actions and errors',uses],['Return visits to the app',history]]
console.log('VĀYU · '+days+(days===1?' day':' days'),Object.fromEntries(stats))
for(const [title,items] of tables){console.log(title);console.table(items)}
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function table([name,items]){
 const head='<h2>'+esc(name)+'</h2>'
 if(!items.length)return head+'<p>No events in this interval.</p>'
 const cells=(values,tag)=>'<tr>'+values.map(v=>'<'+tag+'>'+esc(v)+'</'+tag+'>').join('')+'</tr>'
 return head+'<div><table><thead>'+cells(Object.keys(items[0]),'th')+'</thead><tbody>'+
   items.map(row=>cells(Object.values(row),'td')).join('')+'</tbody></table></div>'
}
const destination=resolve('build/Vayu-Analytics.html')
const report=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>VĀYU · Usage</title>
<style>
*{box-sizing:border-box}body{background:radial-gradient(ellipse at top left,#342016,transparent 38rem),#130f0d;margin:0 auto;max-width:1240px;padding:4vw;color:#fff2dc;font:15px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums}
header,section{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:1em}
h1{font-size:1.5em;letter-spacing:.36em;font-weight:400}h2{font-weight:480;margin:2em 0 .6em;font-size:1.22em}
section{margin:2em 0 1em;padding:1.4em 0;border-block:1px solid #ffdeb332}
b{display:block;color:#72eee6;font-size:1.9em;font-weight:420}
a{color:#90ebe9}p,span,th{color:#d7c4ac;font-weight:400}
div{overflow:auto}table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:right}td,th{padding:.64em .55em;border-bottom:1px solid #ffdeb31f}th{font-size:.85em}th::first-letter{text-transform:uppercase}
td:first-child,th:first-child{text-align:left;padding-left:0}tr:hover{background:#ffdeb309}
footer{margin:3em 0 0;max-width:82ch;font-size:14px}
</style><header><h1>VĀYU</h1><a href="https://vercel.com/${encodeURIComponent(scope)}/website/analytics">Vercel Web Analytics ↗</a></header>
<p>Private usage report · ${days===1?'Last 24 hours':'Last '+days+' days'} · Updated ${esc(new Date(until).toLocaleString())}</p>
<section>${stats.map(([label,value])=>'<span>'+label+'<b>'+value+'</b></span>').join('')}</section>
${tables.map(table).join('')}
<footer><p>Active time includes the first 30 seconds after a page becomes visible or receives input. Playing and playback also count as active. Background tabs do not count. Inspection can overlap with playing or listening.</p>
<p>Each note count marks the start of a continuous detected tone. Playing time requires live input and an unmuted instrument. The app reports whole seconds once a minute and on exit. Some visits may end before delivery.</p>
<p>Visitor counts apply to each page separately. A return means this browser previously opened the app within 30 days. Article media plays count toward listening time on that page.</p>
<p>Run <code>npm run usage -- ${days}</code> in the VĀYU repository to refresh this report.</p></footer></html>`
mkdirSync('build',{recursive:true})
writeFileSync(destination,report)
console.log(destination)
