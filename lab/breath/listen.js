// The portable room embeds its audio. The site fetches one group at a
// time. Only playing a published demo requests audio from another origin.
const byId=id=>document.getElementById(id)
const room=byId('room')
const names={iowa:'Iowa · B♭ trumpet',sol:'TinySOL · C trumpet',straight:'VSCO · Straight',harmon:'VSCO · Harmon',demo:'SWAM · Public demo',study:'Iowa · Reconstruction'}
const pitch=n=>['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1)
const route=data.clips?'/vayu/breath':location.protocol==='file:'?'../Vayu.html':'/vayu'
const downloads=data.clips?'/vayu':location.protocol==='file:'?'..':''
byId('stage').href=route+'#breath'
byId('portable').hidden=!data.clips
const doc=byId('credits')
byId('sources').onclick=()=>{stop();doc.showModal()}
for(const link of doc.querySelectorAll('a:not([download])')){link.target='_blank';link.rel='noreferrer'}
const notice=message=>{byId('notice').textContent=message}
const icon=shape=>`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20">${shape}</svg>`
const playIcon=icon('<path fill="currentColor" d="M5 2L18 10L5 18Z"/>')
const stopIcon=icon('<rect x="4" y="4" width="12" height="12" rx="1" fill="currentColor"/>')
const arrow=icon('<path d="M3 10H17M11 4L17 10L11 16" stroke="currentColor" stroke-width="1.6" fill="none"/>')
const volumeIcon=icon('<path d="M2 8H5L10 4V16L5 12H2ZM13 7Q16 10 13 13M15.5 4.5Q20 10 15.5 15.5" stroke="currentColor" stroke-width="1.4" fill="none"/>')
const letters=['A','B']

function save(text,name){
 const url=URL.createObjectURL(new Blob([text],{type:'application/json'}))
 const a=document.createElement('a')
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}

let ac,output,level=.68,online
let generation=0,source,edge,frame,playing=-1,subsequent
let windowStart=0,windowEnd=0,repeating=false
let buttons=[],audio=[],listened=[],finished=()=>{},comparison=false
const buffers=new WeakMap()
const groups=new Map()
async function readGroup({url,integrity}){
 const response=await fetch(url,{integrity,mode:'same-origin',credentials:'omit',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)})
 if(!response.ok)throw Error('Missing comparison')
 return response.arrayBuffer()
}
async function local(take){
 let raw
 if(data.clips){
    const clip=data.clips[take.index]
    if(!groups.has(clip.url)){
       groups.set(clip.url,readGroup(clip).catch(err=>{groups.delete(clip.url);throw err}))
    }
    raw=new DataView(await groups.get(clip.url),clip.offset,take.samples*2)
 }else{
    const encoded=atob(byId('pcm'+take.index).textContent)
    raw=new DataView(Uint8Array.from(encoded,c=>c.charCodeAt(0)).buffer)
 }
 const buf=ac.createBuffer(1,take.samples,data.rate)
 const y=buf.getChannelData(0)
 for(let i=0;i<y.length;i++)y[i]=raw.getInt16(2*i,true)/32768
 return buf
}
async function excerpts(){
 const stream=await fetch(data.stream,{credentials:'omit',referrerPolicy:'no-referrer',
   cache:'no-store',signal:AbortSignal.timeout(45000)})
 if(!stream.ok)throw Error('Stream unavailable')
 const decoder=new OfflineAudioContext(1,1,data.rate)
 const full=await decoder.decodeAudioData(await stream.arrayBuffer())
 if(Math.abs(full.duration-223.608)>.04||full.numberOfChannels!==2)throw Error('Demo changed')
 const l=full.getChannelData(0),r=full.getChannelData(1)
 for(const {takes:[take]} of data.examples.filter(item=>item.source==='demo')){
    const buf=ac.createBuffer(1,take.samples,data.rate)
    const offset=Math.round(take.start*data.rate),y=buf.getChannelData(0)
    const ramp=(t,n)=>t>=n?1:.5-.5*Math.cos(Math.PI*t/(n-1))
    for(let i=0;i<y.length;i++){
       y[i]=take.gain*.5*(l[offset+i]+r[offset+i])*ramp(i,384)*ramp(y.length-1-i,960)
       if(!Number.isFinite(y[i])||Math.abs(y[i])>.92)throw Error('Unexpected recording level')
    }
    buffers.set(take,buf)
 }
}
function stop(){
 window.vayuUsage?.comparison(false)
 generation++
 room.removeAttribute('aria-busy')
 cancelAnimationFrame(frame)
 clearTimeout(subsequent)
 if(source){source.onended=null;source.stop();source.disconnect();source=null}
 if(edge){edge.disconnect();edge=null}
 playing=-1
 for(const el of buttons){
   const b=el.querySelector('button')
   b.innerHTML=playIcon;b.classList.remove('active')
   b.setAttribute('aria-label','Play '+b.dataset.label)
   el.querySelector('.bar i').style.transform='scaleX(0)'
 }
 if(byId('streamError'))byId('streamError').textContent=''
 if(byId('cursor'))byId('cursor').setAttribute('opacity','0')
 if(byId('both'))byId('both').innerHTML=playIcon+' Play both'
}
async function start(i,both=false){
 const same=playing===i
 stop()
 notice('')
 if(same&&!both)return
 const ticket=generation
 playing=i
 if(byId('streamError'))byId('streamError').textContent=''
 const item=audio[i],el=buttons[i],b=el.querySelector('button')
 b.innerHTML=stopIcon;b.classList.add('active')
 b.setAttribute('aria-label','Stop '+b.dataset.label)
 byId('both').innerHTML=stopIcon+' Stop'
 try{
   if(!ac){
     ac=new AudioContext()
     output=ac.createGain();output.gain.value=level
     output.connect(ac.destination)
   }
   await ac.resume()
   if(generation!==ticket)return
   if(!buffers.has(item)){
      if(item.index!==undefined){
        if(data.clips)room.setAttribute('aria-busy','true')
        buffers.set(item,await local(item))
        if(generation!==ticket)return
        room.removeAttribute('aria-busy')
      }
      else{
        byId('streamError').textContent='Loading Audio Modeling’s public stream from Audius…'
        online??=excerpts().catch(err=>{online=undefined;throw err})
        await online
        if(generation!==ticket)return
        byId('streamError').textContent=''
      }
   }
   const buf=buffers.get(item)
   const player=source=ac.createBufferSource()
   player.buffer=buf
   const begin=ac.currentTime
   const from=windowStart,until=windowEnd||buf.duration
   if(from||windowEnd){
      // An interior cut can split a high-pressure cycle. Use the same
      // 9 ms ramps on both takes. Never adjust their relative levels.
      edge=ac.createGain()
      player.connect(edge);edge.connect(output)
      const end=begin+until-from
      edge.gain.setValueAtTime(0,begin)
      edge.gain.linearRampToValueAtTime(1,begin+.009)
      edge.gain.setValueAtTime(1,end-.009)
      edge.gain.linearRampToValueAtTime(0,end)
   }else player.connect(output)
   const bar=el.querySelector('.bar i')
   function draw(){
     const u=Math.min(until,from+ac.currentTime-begin)/buf.duration
     bar.style.transform='scaleX('+u+')'
     const cursor=byId('cursor')
     if(cursor){
        cursor.setAttribute('opacity','1')
        cursor.setAttribute('transform','translate('+(38+292*u)+',0)')
     }
     frame=requestAnimationFrame(draw)
   }
   player.onended=()=>{
     if(generation!==ticket)return
     player.disconnect();source=null
     window.vayuUsage?.comparison(false,true)
     listened[i]++
     stop();finished(i)
     if((both&&i===0)||repeating){
       playing=2
       byId('both').innerHTML=stopIcon+' Stop'
       subsequent=setTimeout(()=>start(both?1-i:i,both),both&&i===0?400:610)
     }
   }
   if(edge)player.start(begin,from,until-from)
   else player.start()
   window.vayuUsage?.comparison(level>0)
   draw()
 }catch(err){
   if(ticket!==generation)return
   stop()
   window.vayuUsage?.error('Playback')
   const message=item.index===undefined?
     'The public demo could not load. Retry or open the linked recording at the time shown. You can still play VĀYU.':
     data.clips&&!buffers.has(item)?'The recording could not load. Check your connection and try again.':
     'Audio could not start. Check your playback device and try again.'
   if(byId('streamError'))byId('streamError').textContent=message
   else notice(message)
 }
}
function players(takes,labels,detail){
 const seconds=(takes[0].samples/data.rate).toFixed(2)+' s'
 return `<div class="players">${labels.map((name,i)=>`<div class="listen">
      <button class="play" aria-label="Play ${name}" data-label="${name}">${playIcon}</button>
      <div class="readout"><strong>${name}</strong>
        <div class="meta">${detail?.[i]??seconds}</div>
        <div class="bar" aria-hidden="true"><i></i></div></div></div>`).join('')}</div>`
}
const volume=()=>`<label id="volume">${volumeIcon}<input id="gain" aria-label="Listening volume" type="range" min="0" max="100" value="${Math.round(level*100)}"></label>`
function bindAudio(takes,onEnd=()=>{}){
 audio=takes;listened=[0,0];finished=onEnd
 buttons=[...room.querySelectorAll('.listen')]
 buttons.forEach((b,i)=>{b.onclick=()=>start(i)})
 byId('both').onclick=()=>{if(playing===-1)start(0,true);else{stop();notice('')}}
 byId('gain').oninput=e=>{
   level=Number(e.target.value)/100
   if(source)window.vayuUsage?.comparison(level>0)
   if(output)output.gain.setTargetAtTime(level,ac.currentTime,.015)
 }
}
function view(type,html){
 stop();notice('')
 windowStart=windowEnd=0
 repeating=false
 byId('blindLink').textContent=trials.length&&answers.length===trials.length?'Answer key':'Blind test'
 room.className=type;room.innerHTML=html
 buttons=[];audio=[]
 room.focus({preventScroll:true})
 scrollTo(0,0)
 for(const [id,yes] of [['compareLink',type==='compare'],['blindLink',type!=='compare']]){
    if(yes)byId(id).setAttribute('aria-current','page')
    else byId(id).removeAttribute('aria-current')
 }
}
// Labelled comparisons only. Cuts share exact times, so the position
// cursor continues to refer to the full performance on either side.
function focusControls(item){
 const duration=item.takes[0].samples/data.rate
 const sections=item.times?[['All notes',0,0],...item.times.slice(0,-1).map((t,i)=>
     [pitch(53+i*5),t-.02,item.times[i+1]-.01])]:
   item.source==='study'||item.source==='iowa'?
     [['Full note',0,0],['Attack',0,.72],['Sustain',duration*.5-.67,duration*.5+.67],['Release',duration-1.25,duration]]:[]
 const bar=document.createElement('div')
 bar.className='focus-tools'
 if(sections.length){
    const options=document.createElement('div')
    options.className='focus-list'
    options.setAttribute('role','group')
    options.setAttribute('aria-label','Part to compare')
    sections.forEach(([label,a,b],i)=>{
       const section=document.createElement('button')
       section.type='button'
       section.dataset.part=String(i)
       section.setAttribute('aria-pressed',String(!i))
       section.textContent=label
       section.onclick=()=>{
          stop();notice('')
          windowStart=a;windowEnd=b
          for(const other of options.children)other.setAttribute('aria-pressed',String(other===section))
       }
       options.append(section)
    })
    bar.append(options)
 }
 const repeat=document.createElement('button')
 repeat.id='loop'
 repeat.setAttribute('aria-pressed','false')
 repeat.title='Repeat a take or alternate the pair until stopped'
 repeat.innerHTML=icon('<path d="M3 9V8a3 3 0 0 1 3-3h10m-3-3 3 3-3 3m4 3v1a3 3 0 0 1-3 3H4m3 3-3-3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>')+'Repeat'
 repeat.onclick=()=>{
    repeating=!repeating
    repeat.setAttribute('aria-pressed',String(repeating))
    if(playing===2&&!repeating)stop()
 }
 bar.append(repeat)
 room.querySelector('.controls').before(bar)
}
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||!buttons.length||doc.open)return
 if(e.target.closest('input,select,textarea'))return
 const letter=letters.indexOf(e.key.toUpperCase())
 if(letter!==-1){e.preventDefault();start(letter)}
 if(e.key==='Escape'){stop();notice('')}
})
window.addEventListener('pagehide',stop)
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();notice('')}})

// Randomize without replacement. Split each open corpus equally between
// the two players, then counterbalance human position within each arm.
function shuffle(list){
 const a=list.slice()
 const value=new Uint32Array(1)
 for(let k=a.length;k>1;k--){
   const range=2**32-(2**32%k)
   do{crypto.getRandomValues(value)}while(value[0]>=range)
   const j=value[0]%k
   ;[a[j],a[k-1]]=[a[k-1],a[j]]
 }
 return a
}
function schedule(muted){
 const trials=[]
 for(const source of muted?['straight','harmon']:['iowa','sol']){
    const set=shuffle(data.pairs.filter(p=>p.source===source))
    for(let i=0;i<set.length;i+=4){
       const positions=shuffle([0,0,1,1])
       set.slice(i,i+4).forEach((p,j)=>{
          trials.push({pair:p,human:positions[j],arm:i===0?1:2})
       })
    }
 }
 return shuffle(trials)
}
let muted=false,trials=[],answers=[],seen=false,prior=false

function bell(){
 const paths=[]
 for(let i=-12;i<=12;i++){
   const f=i/12
   paths.push(`<path stroke="${Math.abs(i)===12?'#ffca8a':Math.abs(i)%3===0?'#80dcd4':'#efa764'}" opacity="${Math.abs(i)===12?1:.31+Math.abs(f)*.36}" d="M0 ${114+19*f} C120 ${114+18*f} 211 ${114+14*f} 253 ${114+42*f} S299 ${114+91*f} 324 ${114+101*f}"/>`)
 }
 return `<svg aria-hidden="true" class="etching" viewBox="0 0 380 228" fill="none" stroke-width=".81">
  ${paths.join('')}<ellipse cx="324" cy="114" rx="23" ry="101" stroke="#f7c888"/>
  <ellipse cx="324" cy="114" rx="26" ry="104" stroke="#f7c888" opacity=".45"/>
  <path d="M118 114H378" stroke="#95eee3" stroke-dasharray="3 6"/></svg>`
}
function home(){
 view('welcome',`<section class="welcome"><div class="tag">One breath &nbsp; / &nbsp; Listening study</div>
    <h1>Which take is human?</h1>
    <p>One trumpeter, one simulation, the same note. Listen to both takes and pick the one played by a person. We’ll reveal the sources at the end.</p>
    ${bell()}</section>
    <div class="options" role="group" aria-label="Choose a test">
      <button class="option" data-set="open"><span class="mono">16 pairs &nbsp; · &nbsp; ≈ 4 min</span><i class="dot"></i>
        <b>Open bell</b><span class="desc">Hear eight whole notes and eight sustained tones. Listen for how the sound settles and fades.</span></button>
      <button class="option" data-set="muted"><span class="mono">8 pairs &nbsp; · &nbsp; ≈ 2 min</span><i class="dot"></i>
        <b>With mutes</b><span class="desc">Four straight and four Harmon pairs. Focus on the colour and movement inside each sound.</span></button>
    </div>
    <div class="controls"><button class="primary" id="begin">Begin blind test ${arrow}</button>
      <span class="hint">Use headphones at a comfortable volume. Your choices stay here.</span></div>
    ${seen?'<p class="hint">You’ve seen the comparisons or a previous answer key. This run is useful for practice.</p>':''}`)
 const options=[...room.querySelectorAll('.option')]
 const update=()=>options.forEach((b,i)=>b.setAttribute('aria-pressed',String(!!i===muted)))
 options.forEach((b,i)=>{b.onclick=()=>{muted=!!i;update()}})
 update()
 byId('begin').onclick=()=>{
    answers=[];trials=schedule(muted);prior=seen
    trial()
 }
}
function trial(){
 const n=answers.length
 const {pair,human,arm}=trials[n]
 const takes=human===0?[pair.takes[0],pair.takes[arm]]:[pair.takes[arm],pair.takes[0]]
 const step=trials.map((_,i)=>`<i class="${i<n?'done':i===n?'now':''}"></i>`).join('')
 const description=pair.source==='iowa'?'Full note':muted?(pair.source==='harmon'?'Harmon mute':'Straight mute'):'Sustained note'
 view('blind',`<div class="row"><span class="tag">Pair ${n+1} of ${trials.length}</span>
      <button id="exit" class="link">End test</button></div>
    <div class="progress" aria-hidden="true">${step}</div>
    <h2>Which take is the real player?</h2>
    <p class="meta">${description} &nbsp; · &nbsp; Concert ${pitch(pair.note)}</p>
    ${players(takes,['Take A','Take B'])}
    <div class="row"><button id="both" class="outline">${playIcon} Play both</button>${volume()}</div>
    <div class="confidence" role="group" aria-label="Confidence">
      <span class="tiny">Confidence, optional</span>
      ${['Guess','Fairly sure','Certain'].map((v,i)=>`<label><input name="confidence" type="radio" value="${i+1}">${v}</label>`).join('')}
    </div>
    <div class="choice"><button class="primary" id="pick0" disabled>A is human</button>
      <button class="primary" id="pick1" disabled>B is human</button></div>
    <p class="hint" id="guide" aria-live="polite">Play both takes through to the end to unlock your choice.</p>`)
 function status(){
    for(let i=0;i<2;i++){
       buttons[i].querySelector('.meta').textContent=listened[i]?'Heard · '+listened[i]+'×':(takes[i].samples/data.rate).toFixed(2)+' s'
       byId('pick'+i).disabled=!listened.every(Boolean)
    }
    byId('guide').textContent=listened.every(Boolean)?'Choose the human take, or listen again.':
       'Listen to the end of take '+letters[listened[0]?1:0]+' to choose.'
 }
 bindAudio(takes,status)
 byId('exit').onclick=()=>{trials=[];answers=[];home()}
 letters.forEach((letter,i)=>{byId('pick'+i).onclick=()=>{
    if(!listened.every(Boolean)||n!==answers.length)return
    const confidence=room.querySelector('[name=confidence]:checked')
    answers.push({trial:n+1,source:pair.source,note:pair.note,file:pair.file,
       player:arm===1?'experimental':'release',human:letters[human],chosen:letter,correct:i===human,
       confidence:confidence?Number(confidence.value):null,completePlays:listened.slice()})
    if(answers.length===trials.length)results()
    else trial()
 }})
}
function results(){
 seen=true
 const hits=a=>a.filter(v=>v.correct).length
 const score=a=>`<b>${hits(a)} / ${a.length}</b>`
 const groups=muted?[['Straight','straight'],['Harmon','harmon']]:[['Release','release'],['New player','experimental']]
 const chance=placements(answers)
 const contrast=muted?undefined:versions(answers)
 const gap=!contrast?'':contrast.difference===0?
   '<p>You picked the human equally often against both versions. This run gives no evidence of a difference between the players.</p>':
   `<p>You picked the human more often against the ${contrast.difference>0?'release':'new player'}. We kept the pitches and the human side fixed and swapped player versions within each collection. If the version made no difference to your choices, ${contrast.asExtreme} of ${contrast.total} balanced assignments would give a gap of ${Math.abs(contrast.difference)} or more in either direction.</p>`
 const basis=chance.histogram[hits(answers)]===chance.total?
   'Your pattern of choices gives the same score under every balanced arrangement. This score cannot distinguish listening from a fixed choice.':
   `With your choices held fixed, ${chance.equalOrHigher} out of ${chance.total} balanced arrangements would score at least this high. This only describes identification in this run.`
 const rows=answers.map(a=>`<tr><td><a href="#compare/${a.source}/${a.note}${a.player==='release'?'/release':''}">${a.trial} · ${pitch(a.note)}</a></td><td>${muted?a.source:a.player==='experimental'?'new':'release'}</td>
   <td>${a.human}</td><td class="${a.correct?'teal':''}">${a.chosen} ${a.correct?'✓':'–'}</td></tr>`).join('')
 view('summary',`<div class="tag">${muted?'Muted trumpet':'Open bell'} &nbsp; / &nbsp; Answer key</div>
   <h1>What you heard</h1>
   <div class="score">${score(answers)} <span>pairs correct</span></div>
   <div class="pair">${groups.map(([label,val])=>`<div class="score">${label} ${score(answers.filter(a=>(muted?a.source:a.player)===val))}</div>`).join('')}</div>
   <p>Random guesses average ${answers.length/2} correct. A lower count means you identified the human less often in this set. A single session is too short to establish how listeners in general would respond.</p>
   <p class="hint">${prior?'You previously viewed comparisons or a key in this tab. ':''}${muted?'Both mutes were played by the new model.':'Each player faced four Iowa and four TinySOL notes, assigned at random. The two players faced different pitches.'}</p>
   <details id="chance"><summary>How much can chance explain?</summary>
     <p>We put the recording on each side twice per group of four. We checked every way to do this, keeping your choices and the notes the same.</p>
     <p>${basis} A score near half does not establish that the sounds are indistinguishable.</p>${gap}
   </details>
   <details id="decisions"><summary>Review each decision</summary>
     <p class="hint">Select a pitch to hear the same pair with labels. Choose Play both to hear the human first.</p>
     <table><thead><tr><th>Pair</th><th>Model</th><th>Human</th><th>Your pick</th></tr></thead><tbody>${rows}</tbody></table></details>
   <div class="controls"><button id="export" class="primary">Save results</button>
      <button id="again" class="outline">Try another set</button><a href="#compare">Compare recordings</a></div>`)
 byId('export').onclick=()=>save(JSON.stringify({protocol:'vayu-one-breath-1',mode:muted?'mutes':'open',
     priorExposureInTab:prior,stimuli:data.stimuli,targetLUFS:data.target,correct:hits(answers),total:answers.length,
     chance,contrast,confidenceScale:['Guess','Fairly sure','Certain'],answers},null,2),'vayu-'+(muted?'mutes':'open')+'-results.json')
 byId('again').onclick=()=>{muted=!muted;trials=[];answers=[];home()}
}

const comparisons=[...data.examples,...data.pairs]
const key=p=>p.source+'/'+(p.mute??p.note)
function harmonics(takes){
 const chart=['<svg class="harmonics" role="img" aria-label="First six harmonics in decibels relative to the fundamental" viewBox="0 0 336 151">']
 const y=db=>9+(20-Math.max(-46,Math.min(20,db)))*1.7
 for(const db of [20,0,-20,-40]){
    chart.push(`<text x="28" y="${y(db)+4}" text-anchor="end">${db}</text><path d="M36 ${y(db)}H334" stroke="#fff2db" opacity=".16"/>`)
 }
 for(let j=0;j<6;j++){
    const x=62+49*j
    takes.forEach((take,i)=>{
       const db=j===0?0:take.partials[j-1],h=y(db)
       chart.push(`<rect x="${x+(i?1:-12)}" y="${h}" width="10" height="${y(-46)-h+.8}" rx="2" fill="${i?'#76eee7':'#ffbd73'}"><title>${i?'VĀYU':'Recording'} · H${j+1} · ${db.toFixed(1)} dB</title></rect>`)
    })
    chart.push(`<text x="${x}" y="142" text-anchor="middle">H${j+1}</text>`)
 }
 return chart.join('')+'</svg>'
}
let chart='harmonics'
function traces(takes,mode){
 const pitch=mode==='pitch'
 const at=pitch?1:2
 const length=takes[0].samples/data.rate
 const range=Math.max(20,...takes.flatMap(t=>t.contour.map(p=>Math.abs(p[1]??0))))
 const high=pitch?Math.min(80,Math.ceil(range/10)*10):8
 const low=pitch?-high:-32
 const y=v=>10+108*(high-Math.max(low,Math.min(high,v)))/(high-low)
 const x=ms=>38+292*ms/(length*1000)
 const lines=[`<svg class="harmonics" role="img" aria-label="${pitch?'Pitch in cents':'Relative level in dB'} over time" viewBox="0 0 336 151">`]
 for(const v of pitch?[high,0,-high]:[8,0,-16,-32]){
   lines.push(`<text x="30" y="${y(v)+4}" text-anchor="end">${v}</text><path d="M38 ${y(v)}H330" stroke="#fff2db" opacity="${v===0?.25:.11}"/>`)
 }
 takes.forEach((take,i)=>{
   let path='',connected=false
   for(const point of take.contour){
     const v=point[at]
     if(v==null){connected=false;continue}
     path+=(connected?'L':'M')+x(point[0]).toFixed(1)+','+y(v).toFixed(1)
     connected=true
   }
   lines.push(`<path d="${path}" fill="none" stroke="${i?'#76eee7':'#ffbd73'}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`)
 })
 const label=v=>v.toFixed(2)+' s'
 lines.push(`<text x="38" y="141">0</text><text x="184" y="141" text-anchor="middle">${label(length/2)}</text><text x="330" y="141" text-anchor="end">${label(length)}</text>
    <rect id="cursor" x="-.625" y="8" width="1.25" height="112" fill="#fff3d9" opacity="0"/></svg>`)
 return lines.join('')
}
function paintChart(takes){
 const labels={harmonics:'dB relative to the fundamental',pitch:'Cents from concert pitch · gaps mark weak tone',level:'Harmonic level in dB relative to each note’s centre'}
 byId('plot').innerHTML=(chart==='harmonics'?harmonics(takes):traces(takes,chart))+'<figcaption class="tiny">'+labels[chart]+'</figcaption>'
 for(const tab of room.querySelectorAll('[data-chart]')){
    tab.setAttribute('aria-pressed',String(chart===tab.dataset.chart))
    tab.onclick=()=>{chart=tab.dataset.chart;paintChart(takes)}
 }
}
const signed=k=>(k>0?'+':'')+k.toFixed(2)
function timingTable({used,total,step,cents,dB}){
 const row=(label,diff,unit)=>`<tr><th scope="row">${label}</th>
    <td>${diff.median.toFixed(2)} ${unit}</td><td>${diff.p90.toFixed(2)} ${unit}</td></tr>`
 return `<h3>At the same moment</h3>
   <p>The two takes can agree on average and still bend in different directions. We checked the curves every ${step} ms. Both takes had a clear pitch at ${used} of ${total} points. The table shows the size of the gap at those points, with each level relative to the middle of its own note.</p>
   <table id="tracking"><thead><tr><th scope="col">Gap</th><th scope="col">Median</th><th scope="col">90th percentile</th></tr></thead>
    <tbody>${row('Pitch',cents,'¢')}${row('Level',dB,'dB')}</tbody></table>
   <p class="tiny">At least 90% of the gaps are at or below the last number in each row.</p>`
}
function metrics(takes){
 const rows=[['Pitch',t=>signed(t.cents)+' ¢'],['Pitch movement',t=>t.spread.toFixed(2)+' ¢'],['Harmonic centre',t=>Math.round(t.centroid)+' Hz'],['Level movement',t=>t.levelSD.toFixed(2)+' dB']]
 const whole=takes.every(t=>Number.isFinite(t.attack)&&Number.isFinite(t.release))
 if(whole)rows.push(['Attack',t=>t.attack+' ms'],['Release',t=>t.release+' ms'])
 const row=([title,val])=>`<tr><th scope="row">${title}</th>${takes.map(t=>`<td>${val(t)}</td>`).join('')}</tr>`
 return `<section class="metrics"><div><h3>Inside the note</h3>
    <table><thead><tr><th></th><th>Source</th><th>VĀYU</th></tr></thead>
    <tbody>${rows.map(row).join('')}</tbody></table></div>
    <div><div class="chart-tabs" role="group" aria-label="Compare acoustic measurements">
      <button data-chart="harmonics">Harmonics</button>
      <button data-chart="pitch">Pitch</button>
      <button data-chart="level">Level</button>
    </div><figure id="plot"></figure></div>
   </section>
   <details id="measurements"><summary>Read the measurements</summary>
    ${timingTable(takes[1].tracking)}
    <h3>Across the note</h3>
    ${whole?'<p>Attack measures the rise from 24 dB below the body of the note to 3 dB below it. Release measures the final fall between the same two levels.</p>':''}
    <p>Pitch is the median offset from equal temperament at A4 = 440 Hz. A cent is one hundredth of a semitone. Movement is the standard deviation over time. The harmonic centre is the power-weighted average frequency of the harmonic bands. A higher number generally sounds brighter.</p>
    <table><thead><tr><th></th><th class="gold">Source</th><th class="teal">VĀYU</th></tr></thead><tbody>
    ${Array.from({length:5},(_,i)=>row(['Harmonic '+(i+2),t=>t.partials[i].toFixed(2)+' dB'])).join('')}</tbody></table>
   </details>`
}
function findings(){
 const {paired,median,muted}=data.results
 const iowa=paired.iowa,sol=paired.sol
 const row=(label,field,source,unit='ms')=>`<tr><th scope="row">${label}</th>${['before','after'].map(k=>`<td>${Number(source[k][field].toFixed(1))} ${unit}</td>`).join('')}</tr>`
 return `<details class="findings">
   <summary>How did the new player compare across notes?</summary>
   <p>We held each pitch with three different patterns of natural movement. Each number below is the median absolute difference from a recorded player at the same pitch. Smaller values mean a closer match on that measure.</p>
   <table><thead><tr><th>Difference</th><th>Release</th><th>New player</th></tr></thead><tbody>
     ${row('Iowa attack','attack',iowa)}${row('Iowa release','release',iowa)}
     ${row('Iowa brightness','centroid',iowa,'Hz')}
     ${row('TinySOL attack','attack',sol)}${row('TinySOL release','release',sol)}
     ${row('TinySOL brightness','centroid',sol,'Hz')}
   </tbody></table>
   <p>The ${iowa.notes} Iowa notes have intact entrances. Several of the ${sol.notes} TinySOL examples already contain sound at the first sample. We use their sustained tones for blind listening. The new player releases closer to both collections. Its tone remains darker than Iowa’s.</p>
   <p>Slow changes in level grew from ${median.before.slowLevel.toFixed(2)} to ${median.after.slowLevel.toFixed(2)} dB across the simulations. The corresponding medians were ${median['real-iowa'].slowLevel.toFixed(2)} dB for Iowa and ${median['real-sol'].slowLevel.toFixed(2)} dB for TinySOL.</p>
   <p>Across eight pitches per mute, the median difference in harmonic centre was ${Math.round(muted.straight.centroid)} Hz for the straight and ${Math.round(muted.harmon.centroid)} Hz for the Harmon. The insert shapes and recording conditions differ. These measurements use the regular gestures, excluding the fitted examples.</p>
 </details>
 <p class="meta"><a id="sampler" href="${downloads}/Four-comparisons.wav" download>Save four pairs as WAV ↓</a> &nbsp; 40 s · Open F4 and three muted climbs, real trumpet first.</p>`
}
const muteNames={straight:'Straight',cup:'Cup',harmon:'Stemless Harmon'}
const pairName=p=>p.mute?muteNames[p.mute]+' · Rising fourths':names[p.source]+' · '+pitch(p.note)
let measure='centroid'
function intervalChart({takes,times}){
 const pitchView=measure==='cents'
 const unit=pitchView?' ¢':' Hz'
 const value=(t,k)=>t.notes[k][measure]
 const fmt=v=>pitchView?(v>0?'+':'')+v.toFixed(1):Math.round(v)
 const values=takes.flatMap(t=>t.notes.map(n=>n[measure]))
 const high=pitchView?Math.ceil(Math.max(...values,20)/10)*10:Math.ceil(Math.max(...values)/1000)*1000
 const low=pitchView?Math.min(-10,Math.floor(Math.min(...values)/10)*10):0
 const x=i=>38+292*(times[i]+.195)*data.rate/takes[0].samples
 const y=v=>10+108*(high-v)/(high-low)
 const heading=pitchView?'Pitch offset':'Harmonic centre'
 const lines=[`<svg class="harmonics" role="img" aria-label="${heading} over seven rising notes" viewBox="0 0 336 151">`]
 for(const v of [high,(high+low)/2,low]){
    lines.push(`<text x="30" y="${y(v)+4}" text-anchor="end">${v}</text><path d="M38 ${y(v)}H330" stroke="#fff2db" opacity=".16"/>`)
 }
 if(pitchView)lines.push(`<path d="M38 ${y(0)}H330" stroke="#fff2db" opacity=".32"/>`)
 const rows=[]
 for(let i=0;i<7;i++){
    const note=pitch(53+i*5)
    rows.push(`<tr><th scope="row">${note}</th>${takes.map(t=>`<td>${fmt(value(t,i))}${unit}</td>`).join('')}</tr>`)
    lines.push(`<text x="${x(i)}" y="142" text-anchor="middle">${note}</text>`)
    takes.forEach((t,k)=>{
       const top=y(value(t,i))
       lines.push(`<rect x="${x(i)+(k?1:-10)}" y="${Math.min(top,y(0))}" width="9" height="${Math.max(.9,Math.abs(y(0)-top))}" rx="1.4" fill="${k?'#76eee7':'#ffbd73'}"><title>${note} · ${k?'VĀYU':'Recording'} · ${fmt(value(t,i))}${unit}</title></rect>`)
    })
 }
 lines.push('<rect id="cursor" x="-.625" y="8" width="1.25" height="112" fill="#fff3d9" opacity="0"/></svg>')
 byId('intervalHeading').textContent=heading
 byId('intervalRows').innerHTML=rows.join('')
 byId('plot').innerHTML=lines.join('')+`<figcaption class="tiny">${pitchView?'Cents from concert pitch at A4 = 440 Hz':'Harmonic centre in Hz. Higher bars indicate a brighter tone.'}</figcaption>`
 for(const tab of room.querySelectorAll('[data-measure]')){
    tab.setAttribute('aria-pressed',String(tab.dataset.measure===measure))
    tab.onclick=()=>{measure=tab.dataset.measure;intervalChart({takes,times})}
 }
}
function intervals(item,options){
 const {mute,takes,file,score}=item
 const original='https://commons.wikimedia.org/wiki/File:'+file
 const label=muteNames[mute]
 const name=label+(mute==='harmon'?'':' mute')
 const others=Object.keys(muteNames).map(m=>`<a href="#compare/fourths/${m}" ${m===mute?'aria-current="true"':''}>${muteNames[m]}</a>`)
 view('compare',`<div class="compare-head">
     <div><div class="tag">Rising fourths &nbsp; / &nbsp; B♭ trumpet</div><h1>${name}</h1></div>
     <label class="select"><span class="index">Choose a pair</span><select id="example">${options}</select></label>
   </div>
   <p class="hint">Ovinus Real played the same seven notes through three mutes. VĀYU follows each performance from F3 to B5 in one breath. Listen for the change of colour as the player climbs.</p>
   <div class="interval-links">${others.join('')}</div>
   ${players(takes,['Real player','VĀYU'],['Ovinus Real','Reconstruction'])}
   <div class="controls"><button class="outline" id="both">${playIcon} Play both</button><a id="onStage" href="${route}#${score}" class="primary">Play live in VĀYU ${arrow}</a>${volume()}</div>
   <section class="metrics"><div><h3 id="intervalHeading"></h3>
     <table><thead><tr><th>Note</th><th>Source</th><th>VĀYU</th></tr></thead>
     <tbody id="intervalRows"></tbody></table></div>
     <div><div class="chart-tabs" role="group" aria-label="Compare notes">
       <button data-measure="centroid">Brightness</button>
       <button data-measure="cents">Pitch</button>
     </div><figure id="plot"></figure></div>
   </section>
   <p class="hint">Each column tracks the middle of a note. The instrument, room and microphone affect the result. The player learned this exercise from the recording, so we keep it outside the blind test.</p>
   <button class="link" id="gestures">Save VĀYU gestures (.json) ↓</button>
   <p class="meta"><a href="${original}" target="_blank" rel="noreferrer">${name} demonstration</a> by Ovinus Real, 2020. The excerpt is trimmed, filtered at 45 Hz, resampled, faded and level matched. The adapted recording is available under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>.</p>
   ${findings()}`)
 bindAudio(takes)
 focusControls(item)
 intervalChart(item)
 byId('example').onchange=e=>location.hash='compare/'+e.target.value
 byId('gestures').onclick=()=>save(item.gestures,'Vayu-'+score+'.sotto.json')
}
function compare(item,arm=1){
 seen=true
 const {source,note}=item
 const demo=source==='demo',matched=source==='study'
 const takes=[item.takes[0],item.takes[arm]]
 const [first]=takes
 const options=comparisons.map(q=>`<option value="${key(q)}" ${item===q?'selected':''}>${pairName(q)}</option>`).join('')
 if(source==='fourths')return intervals(item,options)
 const category=demo?'Public demo':matched?'Human reference':source==='iowa'?'Full note':source==='sol'?'Sustained note':source==='harmon'?'Harmon mute':'Straight mute'
 const time=t=>Math.floor(t/60)+'∶'+(t%60).toFixed(3).padStart(6,'0')
 const original='https://audius.co/audiomodeling/swam-trumpets-ostinato-largo-2025-demo-by-s-lucato'
 const about=matched?'<p class="hint">Aren Van Houzen’s open F4 at the University of Iowa. VĀYU adjusts the main slide, lip opening and release for this recording. This version is outside the blind test.</p>':demo?`<p class="hint"><a href="${original}" target="_blank" rel="noreferrer">Ostinato Largo</a> by S. Lucato, ${time(first.start)} – ${time(first.end)}. The SWAM example comes from a published mix. Playing it loads Audio Modeling’s stream from Audius.</p>
   <span id="streamError" role="status"></span>`:
   `<p class="hint">${source==='iowa'?'Aren Van Houzen, University of Iowa. Listen for the breath before the attack and for how the vibration stops.':source==='sol'?'A C trumpet and VĀYU’s B♭ trumpet at the same concert pitch. Both clips are 2.8 seconds from the sustained note.':'Versilian Studios Chamber Orchestra 2. Compare the middle of a real muted note with VĀYU’s simulated insert.'}</p>`
 const detail=matched?['Iowa','Reconstruction']:demo?['Online · '+((first.end-first.start).toFixed(2))+' s','Reconstruction']:
   [names[source].split(' · ')[0],arm===2?'Release':'New player']
 const action=item.score?`<a id="onStage" href="${route}#${item.score}" class="primary">Play live in VĀYU ${arrow}</a>`:
   item.takes.length===3?`<button id="version" class="outline">Hear the ${arm===1?'release':'new player'}</button>`:
   `<a href="${route}#breath" class="outline">Try the mutes ${arrow}</a>`
 view('compare',`<div class="compare-head">
     <div><div class="tag">${category}</div><h1>Concert ${pitch(note)}</h1></div>
     <label class="select"><span class="index">Choose a pair</span><select id="example">${options}</select></label>
   </div>${about}
   ${players(takes,[demo?'SWAM demo':'Real player','VĀYU'],detail)}
   <div class="controls"><button class="outline" id="both">${playIcon} Play both</button>${action}${volume()}</div>
   ${metrics(takes)}${findings()}
   ${item.score?`<p class="hint">${matched?'Listen for the pitch rising into the note and for the fourth harmonic as the tone settles. Compare this with the <a href="#compare/iowa/65">unadjusted F4</a>.':note===71?'The player opens quietly and introduces a quickening vibrato. The reference pitch moves a little further.':'A tighter opening and more air project the note. The virtual listener is off to one side. Listen for a stronger third harmonic in the recording.'} The live version includes the release in stereo.</p>
   <button class="link" id="gestures">Save VĀYU gestures (.json) ↓</button>`:
   `<p class="meta">Source file &nbsp; ${item.file} &nbsp; · &nbsp; Mono, ${(first.samples/data.rate).toFixed(2)} s, ${data.target} LUFS</p>`}`)
 bindAudio(takes)
 focusControls(item)
 paintChart(takes)
 byId('example').onchange=e=>location.hash='compare/'+e.target.value
 if(byId('version'))byId('version').onclick=()=>{
    history.replaceState(null,'','#compare/'+key(item)+(arm===1?'/release':''))
    compare(item,arm===1?2:1)
 }
 if(item.score)byId('gestures').onclick=()=>save(item.gestures,'Vayu-'+pitch(note)+'.sotto.json')
}
function navigate(){
 const hash=location.hash.slice(1)
 comparison=hash==='compare'||hash.startsWith('compare/')
 if(comparison){
   if(trials.length&&answers.length<trials.length){
     history.replaceState(null,'',location.pathname+location.search+'#blind')
     notice('Finish or end this test before opening the labelled recordings.')
     return
   }
   const match=comparisons.find(p=>hash==='compare/'+key(p)||
      (p.takes.length===3&&hash==='compare/'+key(p)+'/release'))
   compare(match??comparisons[0],match&&hash.endsWith('/release')?2:1)
 }else if(trials.length){
    if(answers.length===trials.length)results()
    else if(room.className!=='blind')trial()
 }else home()
}
window.addEventListener('hashchange',navigate)
navigate()
