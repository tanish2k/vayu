import {icon} from '../ui/icons'
import {type Part,names} from '../stage/pick'

export const tabs={notes:'Story',research:'Research',timeline:'Timeline',prompts:'Prompts',credits:'Credits'}
type Article={title:string,desc:string,body:string,id:string,phase:number,part:Part}
type Event=[string,string,string]
type Brief={part:number,label:string,text:string}
declare const VAYU_BOOK:{
 portrait:string,papers:Article[],results:Record<string,string>,sourceCount:number,
 events:Event[],briefs:Brief[],notices:{name:string,version:string,body:string}[]
}
const {portrait,papers,sourceCount,results,events,briefs,notices}=VAYU_BOOK
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ext=(href:string,title:string)=>`<a target="_blank" rel="noopener noreferrer" href="${href}">${title}</a>`
const step=(s:string,title:string)=>`<a class="turn" href="#${s}">${title} ${icon('right')}</a>`
const back=(s:string,title:string)=>`<a class="turn up" href="#${s}">${icon('left')} ${title}</a>`
const place=(p:Part)=>`<button type="button" data-visit="${p}" class="visit">${icon('drag')} Inspect ${names[p].toLowerCase()}</button>`
const two=(n:number)=>('0'+n).slice(-2)
const opening=(s:string,title:string,desc='')=>`<div class="folio">${s}</div><h2>${title}</h2>${desc?'<p class="standfirst">'+desc+'</p>':''}`
const textbook=ext('https://doi.org/10.1007/978-1-4612-2980-3','The Physics of Musical Instruments')
const phase=(i:number)=>i===1?'I &nbsp; Sotto':'II &nbsp; VĀYU'
function story(){
 return `<div class="frontispiece">
   <figure><img src="${portrait}" width="858" height="1152" alt="The glass musician raises the trumpet. Light traces the bronchi inside the chest."><figcaption>VĀYU &nbsp; / &nbsp; B♭ TRUMPET</figcaption></figure>
   <div class="preface">
   ${opening('Notes on an instrument','Before the first note')}
   <blockquote>“I want to hear the breath, the first vibration of the lips, the gradual emergence of resonance…”</blockquote>
   <a href="#prompts" class="attribution">From the original brief</a>
   <p>The first instrument was a straight brass tube. A breath parted the lips and sent a pressure wave down the tube. The returning wave helped the lips vibrate.</p>
   <p>Now the tube curves into a B♭ trumpet. You can play it, look inside it and slow down a single vibration. The browser makes every sound from the model.</p>
   <div class="leaflinks">${step('research','Read the research')}${step('timeline','See the two builds')}</div>
   <button class="return" data-play type="button">${icon('play')} Play the trumpet</button>
   </div>
 </div>`
}
const chapters=[
 [8,'Pipes and Horns','172–204'],[13,'Sound Generation by Reed and Lip Vibrations','347–364'],
 [14,'Lip-Driven Brass Instruments','365–393'],[15,'Woodwind Reed Instruments','394–425'],
 [16,'Flutes and Flue Organ Pipes','426–466'],[17,'Pipe Organs','467–493']
]
const items=(n:number)=>papers.map((p,i)=>p.phase===n?`<a class="paperlink" href="#study/${p.id}"><small>${two(i+1)}</small><div><b>${p.title}</b><span>${p.desc}</span></div>${icon('right')}</a>`:'').join('')
function research(){
 return `<div class="leaf">
   ${opening(''+papers.length+' studies &nbsp; / &nbsp; '+sourceCount+' source links','Research')}
   <div class="sourcebook">
    <div class="spine" aria-hidden="true"><i></i><i></i><i></i></div>
    <div>
     <div class="folio">Our starting point</div>
     <h3>${textbook}</h3>
     <p>Neville H. Fletcher &amp; Thomas D. Rossing<br>Springer, 1991 &nbsp; · &nbsp; First edition</p>
     <details><summary>Six chapters we worked from</summary>
     ${chapters.map(([n,t,p])=>`<div class="chapter"><small>${two(+n)}</small><span>${t}</span><small>pp. ${p}</small></div>`).join('')}
     ${step('study/research','How the chapters shaped the model')}</details>
    </div>
   </div>
   <div class="leaflinks">${step('measurements',Object.keys(results).length+' sets of measurements')}</div>
   <h3 class="division">${phase(1)} <i>Sound</i></h3>
   <p>These notes follow the original browser studio. They include straight pipes, a trumpet and a single reed. The instrument you can play here is the B♭ trumpet.</p>
   ${items(1)}
   <h3 class="division">${phase(2)} <i>Sound and motion</i></h3>
   <p>These studies follow the model through the player, the moving valves, the open bell and two live performances.</p>
   ${items(2)}
   <div class="leaflinks">${step('timeline','Follow the build')}${step('credits','Read the credits')}</div>
 </div>`
}
function study(p:Article){
 const i=papers.indexOf(p)
 const next=papers[i+1]
 return `<article class="leaf article">
    <div class="bookrow">${back('research','All research')}${p.id==='recital'?`<button type="button" data-playlist class="visit">${icon('playlist')} Open playlist</button>`:place(p.part)}</div>
    ${opening(phase(p.phase)+' &nbsp; / &nbsp; Study '+two(i+1),p.title)}
    ${p.body}
    <div class="bookrow last">${back('research','All research')}${next?step('study/'+next.id,next.title):step('credits','Credits')}</div>
 </article>`
}
const measurements:Record<string,string>={
 attacks:'Tuning of 1,116 attacks',passages:'Piston and window checks',meridian:'Compression of the bell field',
 threshold:'One breath',boundary:'Airway boundary layers',pipe:'Cylindrical pipe',bore:'Trumpet response',trumpet:'Gesture calibration',
 digimouth:'Lip forces and pressure',mouthpiece:'Mouthpiece load',motion:'Movement within a note',
 exterior:'Bell radiation',coupled:'Coupled exterior',exhausted:'Respiratory limit',performances:'Rendered performances',
 room:'The listening position',weimar:'Pitch in a phrase',willow:'Single reed',recital:'Two live trumpet performances'
}
function data(slug?:string){
 const list=Object.entries(measurements)
 if(!slug||!Object.hasOwn(results,slug))return `<div class="leaf">
    ${back('research','Research')}
    ${opening('Numerical appendix','Measurements','Open a result to inspect its values. The files contain computed results and summary measurements.')}
    ${list.map(([id,name],i)=>`<a class="paperlink" href="#data/${id}"><small>${two(i+1)}</small><div><b>${name}</b><span>${id}.json</span></div>${icon('right')}</a>`).join('')}
 </div>`
 const paper=papers.find(p=>p.body.includes('#data/'+slug+'"'))
 return `<div class="leaf">
   <div class="bookrow">${back('measurements','Measurements')}${paper?step('study/'+paper.id,'Read the study'):''}</div>
   ${opening('Result &nbsp; / &nbsp; '+slug+'.json',measurements[slug])}
   <pre class="data">${escape(JSON.stringify(JSON.parse(results[slug]),null,2))}</pre></div>`
}

const moments=[
 [
 ['de75665','A straight tube','Fit the losses along the wall. Put two moving lips at one end.'],
 ['1243528','The first note','Compare the pipe with a recording and keep two performances.'],
 ['d81da3d','A B♭ trumpet','Find playable gestures for 31 pitches at three efforts.'],
 ['0a58f2b','The browser studio','Play with pressure, a keyboard or MIDI. Capture a performance as a WAV file.'],
 ['f7a65c9','A second family','Test a single reed and 19 tone holes with the same player.'],
 ['29e0ffb','Through the bell','Feed the returning wave back into the instrument. Move the listening position.'],
 ['85c594d','A route through the nose','Couple the soft palate to two passages and four sinuses.'],
 ['655a9f2','The weight of the instrument','Use pressure and force measurements to model the mouthpiece against the lips.'],
 ['894366d','From a note to a phrase','Compare pitch movement with 57 solos and two sets of single notes.'],
 ['2b8e2ed','A pause','Try a delayed mechanical correction for a register change. Preserve the experiment.']
 ],
 [
 ['687689b','A second brief','Save the original studio and begin the glass musician.'],
 ['6e49b7a','Breath under glass','Pose the player. Fit the hand and place the airway inside the chest.'],
 ['aaf9191','The rehearsal room','Light the room and its suspended dust. Add the chair, lamp and parquet.'],
 ['1897b70','One engine, many views','Separate sound and biology from the controls and camera.'],
 ['9753e85','Slower than a blink','Read the motion of a piston and a tongue at one eighth speed.'],
 ['60b998f','Another take','Replay the gestures at exact sample boundaries and print 24-bit stereo sound.'],
 ['11a8f5c','How much air?','Make the size of the lungs follow the compressed gas volume.'],
 ['786c8ff','Inside the valves','Reshape all nine passages and test their acoustic responses.'],
 ['a487dfd','From lap to lips','Check both hands through the lift. Measure contact at every valve button.'],
 ['13752b2','Inside the wave','Recover axial and radial velocity from the same incident wave as the sound.'],
 ['0125f6c','The slow-motion section','Save the player, the chamber field and the working bell section.']
 ]
]
function build(i:number){
 const one=i===1,list=one?events.slice(0,46):events.slice(46)
 const rows=moments[i-1].map(([hash,label,note])=>{
    const [,at]=list.find(e=>e[0]===hash)!
    return `<li><time datetime="${at}">${at.slice(11,16)}</time><div><b>${label}</b><p>${note}</p></div></li>`
 }).join('')
 return `<section class="build">
  <div class="folio">Phase ${one?'I':'II'} &nbsp; / &nbsp; ${list.length} commits</div>
  <h3>${one?'Sotto':'VĀYU'}</h3>
  <p class="timecode">${one?'04:33:39 – 11:38:37 &nbsp; · &nbsp; 7 h 04 m 58 s':'15:30:28 – 22:37:08 &nbsp; · &nbsp; 7 h 06 m 40 s'}</p>
  <ol class="moments">${rows}</ol>
  <details class="commits"><summary>All ${list.length} commits</summary>
   ${list.map(([id,at,title])=>`<div><time datetime="${at}">${at.slice(11,19)}</time><small>${id}</small><span>${escape(title)}</span></div>`).join('')}
  </details>
 </section>`
}
function timeline(){
 return `<div class="leaf chronology">
  ${opening('12 December 2026 &nbsp; · &nbsp; India &nbsp; / &nbsp; UTC +05:30','Two builds in one day')}
  <p class="standfirst">The sound took shape first. After a pause, the same player took a seat in the room.</p>
  <div class="timesheet" role="img" aria-label="Two work periods adding up to 14 hours, 11 minutes and 38 seconds. A pause of 3 hours, 51 minutes and 51 seconds separates them.">
    <div><span>Sotto</span><span>Pause</span><span>VĀYU</span></div>
    <svg viewBox="0 0 1000 42" preserveAspectRatio="none" aria-hidden="true">
       <path stroke="currentColor" opacity=".23" d="M0 21H1000"/>
       ${events.map(([,at],i)=>`<path stroke="${i<46?'#ffb761':'#38dfdf'}" d="M${((+new Date(at)- +new Date('2026-12-12T04:33:39+05:30'))/65009).toFixed(2)} 3v36"/>`).join('')}
    </svg>
    <div><span>04:33</span><span>11:38</span><span>15:30</span><span>22:37</span></div>
  </div>
  <p>The two intervals add up to <strong>14 h 11 m 38 s</strong>. Each stroke marks a commit. The first interval starts when the workspace was created. The second starts at the saved studio checkpoint.</p>
  <p>These are elapsed times. They exclude the pause, earlier reading and the later work to publish the app.</p>
  ${build(1)}
  <div class="rest"><span>Pause &nbsp; · &nbsp; 3 h 51 m 51 s</span></div>
  ${build(2)}
  <div class="leaflinks">${step('prompts','Read the original prompts')}</div>
 </div>`
}
function prompts(){
 return `<div class="leaf">
  ${opening('In the original words','The prompts','These are the five messages behind the two builds. The local file path and the attached images are omitted.')}
  ${[1,2].map(i=>`<h3 class="division">${phase(i)}</h3>${briefs.map((b,index)=>b.part===i?`<details class="brief" ${index===0?'open':''}><summary><small>${two(index+1)}</small> ${escape(b.label)}</summary><div class="words">${escape(b.text)}</div></details>`:'').join('')}`).join('')}
  <div class="leaflinks">${step('credits','Read the credits')}</div>
 </div>`
}
const material=(slug:string,name:string)=>ext('https://polyhaven.com/a/'+slug,name)
function credits(){
 return `<div class="leaf article">
   ${opening('VĀYU &nbsp; / &nbsp; B♭ trumpet','Credits')}
   <dl class="makers">
    <dt>Concept, direction and prompts</dt><dd>${ext('https://playtime.sh','Saurabh Arora')}</dd>
    <dt>Research and development</dt><dd>Built with OpenAI Codex</dd>
    <dt>Sound and motion</dt><dd>Sotto Wind · VĀYU</dd>
   </dl>
   <p>The five visual studies in the brief shaped the glass, the light and the view through the player. Each scene here is rendered in the browser.</p>
   <p>The brief named Chet Baker, Jon Hassell, Arve Henriksen and Miles Davis as listening references. All the music in this instrument comes from simulated gestures.</p>
   <h3>The starting point</h3>
   <p>Neville H. Fletcher and Thomas D. Rossing, <em>${textbook}</em>. Springer, 1991. Chapters 8 and 13–17 set the first questions about pipes, lips and radiation.</p>
   <p>Thanks to the musicians and research groups who shared acoustic measurements, medical images, high-speed video and performances for study. Each study links its sources. The book and reference recordings stay outside the app.</p>
   ${step('research','Read the ten studies')}
   <h3>Figure and room</h3>
   <p>The glass player uses a reshaped and posed upper body from the ${ext('https://github.com/makehumancommunity/mpfb2/blob/3dd4b202ab5c2f1ac47e391d89302e0258ca3803/LICENSE.md','MakeHuman community’s MPFB2 asset library')} (CC0). The organ surfaces and moving ducts follow the model.</p>
   <p>The five lung lobes adapt Jakob Wasserthal’s ${ext('https://doi.org/10.5281/zenodo.22688904','TotalSegmentator v3.0.0')}, University Hospital Basel, 2026, under ${ext('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')}. We smoothed, simplified and fitted the labelled surfaces, traced the fissures and grew a new airway tree. See the ${ext('https://doi.org/10.1148/ryai.230024','research paper')}.</p>
   <p>Material maps come from ${ext('https://polyhaven.com/license','Poly Haven')} (CC0).</p>
   <ul>
    <li>Rob Tuytel · ${material('brown_leather','Brown Leather')} and ${material('grey_plaster_02','Grey Plaster 02')}</li>
    <li>Jenelle van Heerden · ${material('smoked_walnut_veneer','Smoked Walnut Veneer')}</li>
    <li>Sergej Majboroda and Jenelle van Heerden · ${material('herringbone_parquet','Herringbone Parquet')}</li>
    <li>colormass and Rico Cilliers · ${material('poly_wool_herringbone','Poly Wool Herringbone')}</li>
   </ul>
   <p>The brass shader samples red, green and blue wavelengths from M. R. Querry’s 1985 ${ext('https://refractiveindex.info/?shelf=3d&amp;book=metals&amp;page=brass','optical constants for brass')} (70% copper, 30% zinc).</p>
   <h3>Playback and privacy</h3>
   <p>VĀYU runs on your device. The instrument needs no microphone. Recorded gestures stay in this browser. Export a take before clearing site data.</p>
${VAYU_PORTAL?'   <p>On playtime.sh, Vercel Web Analytics counts visits, time spent playing and listening, and use of features. This browser remembers the last visit day to measure returns. We send no audio, gestures or key values. Enable Do Not Track or Global Privacy Control to opt out.</p>':''}
   <h3>Software, type and licences</h3>
   <p>Three.js draws the scene. WebAssembly and Web Audio run the instrument. Manrope and IBM Plex Mono set the text. The notices include tools we used to build and test the app.</p>
   ${notices.map(n=>`<details class="licence"><summary>${escape(n.name)} <small>${escape(n.version)}</small></summary><pre class="data">${escape(n.body)}</pre></details>`).join('')}
   <div class="leaflinks">${step('notes','Back to the story')}</div>
 </div>`
}
export function pageFor(hash:string){
 const [page,id]=hash.split('/')
 const paper=page==='study'&&papers.find(p=>p.id===id)
 if(paper)return {tab:'research',body:()=>study(paper)}
 if(page==='data'||page==='measurements')return {tab:'research',body:()=>data(id)}
 const views={notes:story,research,timeline,prompts,credits}
 if(Object.hasOwn(views,page))return {tab:page,body:views[page as keyof typeof views]}
 return undefined
}
