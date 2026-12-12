import {AudioBus,download,type Packet} from './audio'
import {icon,mark} from './icons'
import {port,flatPlayer} from './airway'
import {Resonance} from './response'
import {Profile,type Focus} from './profile'
import {extraLead,hornMin,lined,pipeSurface} from './geometry'
import {Sculpture,type View} from './scene'
import panel from './generated/controls.json'
import {patches,pieces,idx,defaults,feel,clamp,shapeKeys,keyName,fromMap,bound,reedPose,holes,portKeys,portBounds,fitBoard,boardLength,maxHole,type Patch} from './instruments'
import type {Pose,Piece,Event as AudioEvent} from './sound'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as T
const button=(id:string)=>el<HTMLButtonElement>(id)
const $=(s:string)=>Array.from(document.querySelectorAll<HTMLElement>(s))
const show=(id:string,v=true)=>el(id).hidden=!v
const text=(id:string,v:string)=>{if(el(id).textContent!==v)el(id).textContent=v}
const click=(id:string,f:()=>void)=>el(id).addEventListener('click',f)
const dialog=el<HTMLDialogElement>('dialog')
$('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon!))
let toastTime=0
function notice(msg:string){
 text('toast',msg);show('toast');clearTimeout(toastTime)
 toastTime=window.setTimeout(()=>show('toast',false),3600)
}
let patch=patches[0], v:Pose={...defaults,...patch.body}
const intensity=el<HTMLInputElement>('intensity')
let expressionPedal:number|undefined
let playedLevel=1
let mode:View='body',tab='body',style=1,note=58,octave=0
let latch=false,held=false,inspired=false,playing=false,frozen=false
let take=pieces.find(e=>e.id===patch.phrase)??pieces[0],started=false
let padX=0,padY=0,bend=0,midiAir=1,midiVib=0
let seed=4677
let animateUntil=0,lastMeter=0,lastRedraw=0,lastPeak=0,dirty=true
let overrides:Pose={},offsets:Pose={},baseline:Pose={}
let handMode=false,followValves=true,chosenPort=0
const openPitches=[58,65,70,74,77,82]
const register=el<HTMLSelectElement>('register')
register.innerHTML=openPitches.map(n=>'<option value="'+n+'">'+keyName(n)+'</option>').join('')
const scaling=['pressure','hz','weight','width','quality','pivot','contact','stretch']
const perKey=[...scaling,'glottis','tonguePlace','axialMass','roll','rimForce','tongue','gap','lean','thick','depth','asym','arch','mouth','jaw','freeSpan']
const valveDepth=new Map<number,number>()
const velocities=new Map<number,number|undefined>()
const heldNotes:number[]=[]
const heldValves=new Set<number>()
const bus=new AudioBus(updateMeters,notice,()=>{recordingUI(false);notice('Recording saved as a 24-bit WAV.')},()=>{
 started=playing=false
 clearHands();showTake();recordingUI(false);refresh();state('Paused')
 send({type:'volume',value:+vol.value/100})
 send({type:'reset',seed:++seed,values:applied()})
})
let scene:Sculpture|undefined
try{scene=new Sculpture(el<HTMLCanvasElement>('model'))}catch(error){
 console.warn('Using a flat acoustic section. WebGL 2 was unavailable.',error)
 show('model',false);show('fallback');notice('WebGL unavailable. Showing a flat bore section.')
}
bus.scatter.changed=()=>{if(mode==='profile')sceneDirty()}
function unlock(){started=true;void bus.enable()}
function send(x:AudioEvent){bus.send(x)}
function state(x:string,active=false){text('status',x);el('status').parentElement!.classList.toggle('on',active)}
function finger(a:Pose){
 for(const [i,p] of valveDepth)a['valve'+i]=p
 for(const i of heldValves)a['valve'+i]=1
 if(!handMode||!followValves||patch.id!=='bb')return note
 // Move the player's lips with the finger combination. Never change the
 // acoustic length except by routing the actual ports and the third slide.
 const weight=(x:number)=>clamp((x-.24)/.49)
 const amount=2*weight(a.valve1)+weight(a.valve2)+3*weight(a.valve3)
 const target=clamp(note-amount,52,82)
 if(target===note)return note
 const left=Math.floor(target),right=Math.ceil(target),p=target-left
 const x=fromMap(left,playedLevel,1),y=fromMap(right,playedLevel,1),base=fromMap(note,playedLevel,1)
 for(const k of Object.keys(x)){
    if(k.startsWith('valve'))continue
    const val=x[k]*(1.-p)+y[k]*p
    a[k]=bound(k,scaling.includes(k)&&base[k]?a[k]*val/base[k]:a[k]+val-base[k])
 }
 return Math.round(target)
}
const applied=()=>{
 const a={...v}
 // Manual commands and deliberate bends take priority over the learned
 // correction. Returning to centre is a new choice on the next key.
 if(handMode||Math.abs(bend)>.004)a.reflex=0
 finger(a)
 if(a.source===1){
   a.freeSpan=bound('freeSpan',a.freeSpan*(1.-.087*bend))
 }else a.hz=bound('hz',a.hz*(1+padX*.175+bend*.09))
 a.pressure=held&&!inspired?bound('pressure',a.pressure*(1+padY*.78)*midiAir):0
 a.inhale=inspired?.98:0
 a.vibrato=clamp(a.vibrato+midiVib)
 return a
}
function sync(initial=false,touch?:number){
 if(playing)return
 if(measuring())sceneDirty()
 animateUntil=performance.now()+450
 send({type:'pose',values:applied(),initial,touch})
}
function clearHands(){
  expressionPedal=undefined
  heldNotes.length=0;heldValves.clear();valveDepth.clear();velocities.clear();held=inspired=false;padX=padY=bend=midiVib=0;midiAir=1
  button('blow').classList.remove('active');button('inhale').classList.remove('active')
  $('.key.active,.touch.active,#preview.active').forEach(x=>x.classList.remove('active'))
  markPad()
}
function gate(on:boolean,key=-1){
 if(on){unlock();if(playing)stopTake()}
 const fresh=on&&!held
 held=on
 button('blow').classList.toggle('active',on)
 sync(fresh,on?(handMode&&followValves?finger({...v}):key):0)
}
function blow(on:boolean){
 if(latch&&!on)return
 gate(latch?!held:on)
}
function inhale(on:boolean){
 if(on){unlock();if(playing)stopTake()}
 inspired=on
 button('inhale').classList.toggle('active',on)
 sync(false,on?-2:held?-1:undefined)
}
function panic(){
 if(playing)stopTake()
 clearHands()
 if(started)send({type:'reset',values:applied(),seed:++seed})
 state('Ready')
}
function bindPad(id:string,cb:(d:boolean,e:PointerEvent)=>void){
 const t=el(id)
 let p=-1
 t.onpointerdown=e=>{
   if(p!==-1||e.button>0)return
   e.preventDefault();t.setPointerCapture(p=e.pointerId);cb(true,e)
 }
 const end=(e:PointerEvent)=>{if(p===e.pointerId){p=-1;cb(false,e)}}
 t.onlostpointercapture=end;t.onpointerup=end;t.onpointercancel=end
 t.oncontextmenu=e=>e.preventDefault()
 t.onkeydown=e=>{if(e.code==='Enter'&&!e.repeat){e.preventDefault();cb(true,e as unknown as PointerEvent)}}
 t.onkeyup=e=>{if(e.code==='Enter'){e.preventDefault();cb(false,e as unknown as PointerEvent)}}
}
bindPad('blow',blow);bindPad('inhale',inhale)
bindPad('preview',on=>{el('preview').classList.toggle('active',on);gate(on)})
click('latch',()=>{latch=!latch;el('latch').classList.toggle('on',latch);button('latch').setAttribute('aria-pressed',String(latch));if(!latch)gate(false)})
function showTake(){
 text('pieceTitle',take.title)
 text('trackNo',String(pieces.indexOf(take)+1).padStart(2,'0'))
 button('listen').innerHTML=icon(playing?'stop':'play')
 button('listen').setAttribute('aria-label',playing?'Stop étude':'Play étude')
 button('listen').title=playing?'Stop':('Play '+take.title)
 if(!playing)el('progress').style.width='0'
}
function playTake(next=take){
 unlock()
 if(playing)stopTake()
 if(next.patch!==patch.id)selectPatch(patches.find(p=>p.id===next.patch)!)
 clearHands()
 take=next;playing=true
 profileControls()
 sceneDirty()
 showTake()
 state('Performing',true)
 send({type:'take',piece:take})
}
function stopTake(){
 if(!playing)return
 playing=false
 send({type:'leave'})
 send({type:'reset',values:applied(),seed:++seed})
 profileControls();showTake();refresh();sceneDirty()
}
click('listen',()=>playing?stopTake():playTake())
click('next',()=>playTake(pieces[(pieces.indexOf(take)+1)%pieces.length]))
function selectPatch(p:Patch,values?:Pose){
 if(playing)stopTake()
 state('Ready')
 patch=p
 v={...defaults,...patch.body,...values}
 overrides=values?{...values}:{}
 handMode=false;followValves=true;offsets={};baseline={...defaults,...patch.body}
 note=58;style=playedLevel=1;octave=0;chosenPort=0
 if(v.holes)fitBoard(v)
 profileControls('bore')
 configureControls()
 clearHands()
 take=pieces.find(d=>d.id===p.phrase)??pieces[0]
 if(mode==='profile'&&!p.body.horn&&!p.body.holes)view('body')
 send({type:'reset',values:applied(),seed:++seed})
 text('instrumentNo','Instrument '+String(patches.indexOf(patch)+1).padStart(2,'0'))
 el('engrave').innerHTML=mark(p.id)
 text('presetName',patch.name)
 showTake();renderPlay();buildEditor();refresh();sceneDirty(true)
}
function open(title:string,html:string){
 text('dialogTitle',title);el('content').innerHTML=html
 if(!dialog.open)dialog.showModal()
}
function list(title:string,items:{label:string,caption:string,active:boolean,graphic?:string}[],pick:(i:number)=>void){
 open(title,items.map((x,i)=>'<button class="list '+(x.active?'on':'')+'"><span class="minor">'+(x.graphic??String(i+1).padStart(2,'0'))+'</span><span class="major"><strong>'+x.label+'</strong><span class="minor">'+x.caption+'</span></span>'+icon(x.active?'check':'play',17)+'</button>').join(''))
 $('#content .list').forEach((b,i)=>b.onclick=()=>{dialog.close();pick(i)})
}
click('choose',()=>list('Instrument',patches.map(p=>({label:p.name,caption:p.type,active:p.id===patch.id,graphic:mark(p.id)})),i=>selectPatch(patches[i])))
click('bank',()=>list('Études',pieces.map(d=>({label:d.title,caption:d.subtitle+'  ·  '+(d.duration*.001).toFixed(1)+' s',active:take===d})),i=>playTake(pieces[i])))
click('close',()=>dialog.close())
dialog.onclick=e=>{if(e.target===dialog){
 const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()
}}
click('reset',()=>selectPatch(patch))
click('help',()=>open('Playing Sotto',`
<p>Choose an étude and press the orange play button. Each performance runs the physical model live. Use headphones at a low volume.</p>
<h3>Play by hand</h3>
<p>Hold <strong>Space</strong> to blow. Hold <strong>Shift</strong> to inhale. Use <strong>Latch</strong> to keep blowing while you adjust a control. Press <strong>Esc</strong> to stop.</p>
<p>Drag any knob vertically. Double-click to restore its default. On a pipe, move across the pad to change lip tension. Move up to add air. Some settings give only breath.</p>
<p>On a straight tube, choose <strong>Air</strong> for an extended breath, <strong>Bloom</strong> for a softer attack or <strong>Direct</strong> for short taps. Hold the key long enough to let the lips speak. These choices adjust the movement of the player. You can fine tune the gesture in Build → Player.</p>
<h3>Willow</h3>
<p>Play D3 to B♭5 at concert pitch. Choose <strong>Pads</strong> for direct fingering. Tap to lift a pad, drag to uncover part of a hole and hold Space to blow. The first pad is the small register vent. Use Build → Instrument to move a hole, change its size or vary the height of its chimney. In the Holes view, drag a point sideways to move it along the bore or up to widen it.</p>
<p>Jaw pressure closes the reed. A longer free span softens it. The Reed view slows the motion of a measured cycle. Contact shows the reed settling against the curved mouthpiece. Some breath and finger combinations squeak or remain silent.</p>
<h3>Play a B♭ trumpet</h3>
<p>Choose B♭ trumpet. Play the keys with <strong>A W S E D F T G Y H U J K</strong>. Use Z and X to shift the keyboard. The keys show concert pitch. Use <strong>1, 2, 3</strong> to press valves. Drag a held note vertically to change the dynamic. The slider beside Soft, Open and Bright moves the chest, lips, jaw and tongue together. The Breath knob sets pressure directly. Press another key for a slur.</p>
<p>Each note selects a tested lip posture and valve combination. Adjustments to breath, mouth and lips follow you from one note to the next. Double-click a knob to remove the adjustment. Choose Valves to play the brass directly with the pad. Select the open pitch beside Follow. Press a piston or drag it up for a half valve. With Follow, the player adjusts the lips and breath as the fingers move. Turn it off to hold the same posture. The pitch may change or the lips may stop vibrating.</p>
<p>Use Build → Player for attack and release times. Breath lead lets air through the lips before a note. First motion sets how far the player moves toward a separate starting posture. Tonguing shapes the initial consonant. Lip support helps keep pitch steady as the air fades. Slur effort changes how far the lips move to leave a resonance.</p>
<h3>See inside</h3>
<p>Drag the model to orbit. Use + or − to zoom. Double-click to restore the view. Pause freezes the display alone. In Section, warmer colors indicate compression. Blue indicates rarefaction. Profile edits the bore.</p>
<p>Choose Profile → Resonance to measure the instrument with a tiny pulse. The orange dot marks a nearby peak of input impedance. The thin orange line follows the measured pitch. Click the plot to keep a reference in blue while you change the bore. Click again to release it.</p>
<p>Airway shows the path to the mouthpiece. Hover over a passage to read its pressure, flow and area. Blue air is below room pressure. To explore the nasal passages, choose Distributed under Build → Player and raise Nasal intake. Hold Shift.</p>
<p>Choose Coupled for an independently moving upper and lower lip. Increase Rim coupling to hear the effect of Hand force. Try changing the contact width and inner radius in Build → Instrument.</p>
<p>Lengths and radii use different display scales. The lips are a schematic. When the pitch is steady, Section and Lips track one cycle in slow motion. Between tones they show the latest sample.</p>
<h3>Position the player</h3>
<p>Open Build → Room. Drag the orange dot to place the instrument, then turn the bell with Aim. The mouth and aperture have separate paths to each ear. Room controls the amount of reflected sound.</p>
<h3>Record and connect</h3>
<p>Record captures stereo output. Press again to save a WAV. Save setup stores the current physical settings. MIDI uses concert notes, pitch bend, breath (CC2) and vibrato (CC1). On the trumpet, velocity sets the dynamic. CC11 moves between dynamics continuously. Touch the on-screen dynamic slider or choose a preset to return to velocity control. MIDI needs a compatible browser.</p>
<p>The studies use their own settings. Stop playback before editing. This is a reduced physical model of the player, air column and room.</p>`))
function recordingUI(on:boolean){
 const rec=button('rec')
 rec.classList.toggle('on',on);rec.querySelector('span')!.textContent=on?'Stop':'Record'
 rec.setAttribute('aria-label',on?'Stop recording':'Record a WAV')
}
click('rec',()=>{unlock();bus.record(!bus.active);recordingUI(bus.active)})
const vol=el<HTMLInputElement>('volume')
vol.oninput=()=>{vol.style.setProperty('--amount',vol.value+'%');send({type:'volume',value:+vol.value/100})}
function save(){
 const data={version:1,instrument:patch.id,properties:v,overrides:Object.keys(overrides),style,note,offsets,baseline,handMode,followValves}
 download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'Sotto - '+patch.name+'.json')
}
click('save',save);click('store',save)
const file=el<HTMLInputElement>('file')
click('load',()=>file.click())
file.onchange=async()=>{
 try{
  if(!file.files?.[0])return
  const a=JSON.parse(await file.files[0].text())
  const patch=patches.find(p=>p.id===a.instrument)
  if(!patch||a.version!==1||!a.properties)throw Error()
  const pose:Pose={}
  for(const k of Object.keys(defaults)){
    const f=Object.hasOwn(a.properties,k)?a.properties[k]:defaults[k]
    if(typeof f!=='number'||!Number.isFinite(f))throw Error()
    pose[k]=bound(k,f)
  }
  pose.horn=patch.body.horn??0
  pose.source=patch.body.source??0;pose.holes=patch.body.holes??0;pose.flexion=1
  if(pose.horn)pose.length=Math.max(hornMin(pose),pose.length)
  selectPatch(patch,pose)
  if(Array.isArray(a.overrides))overrides=Object.fromEntries(a.overrides.filter((k:unknown)=>typeof k==='string'&&Object.hasOwn(pose,k)).map((k:string)=>[k,pose[k]]))
  if(Number.isFinite(a.style))style=playedLevel=clamp(patch.id==='bb'?a.style:Math.round(a.style),0,2)
  if(Number.isInteger(a.note))note=clamp(a.note,...(patch.keyboard??[52,82] as [number,number]))
  for(const k of Object.keys(defaults)){
    if(Number.isFinite(a.baseline?.[k]))baseline[k]=bound(k,a.baseline[k])
    if(perKey.includes(k)&&Number.isFinite(a.offsets?.[k]))offsets[k]=clamp(a.offsets[k],-200,200)
  }
  handMode=!!(patch.keyboard&&a.handMode)
  followValves=a.followValves!==false
  renderPlay();notice('Setup loaded')
 }catch{notice('Choose a Sotto setup file.')}
 finally{file.value=''}
}

// Physical controls
const labels:Record<string,string>={
 curvature:'Cup contour',separation:'Throat loss',receiver:'Receiver gap',venturi:'Venturi radius',leadQuarter:'First quarter',leadTip:'Third quarter',
 grip:'Rim coupling',rimRadius:'Inner radius',rimWidth:'Contact width',padDepth:'Lip pad depth',rimForce:'Hand force',coordinate:'Coordination',
 tractLength:'Path length',tonguePlace:'Tongue position',wallMass:'Wall mass',corner:'Lip corner leak',intake:'Mouth intake',drawArea:'Inlet glottis',
 nasal:'Nasal intake',palate:'Palate leak',shear:'Jet noise',eddy:'Edge noise',bodySound:'Wall sound',
 axialMass:'Forward mass',roll:'Lip rotation',wet:'Film damping',recruit:'Strain stiffening',channelArea:'Channel volume',contraction:'Jet contraction',
 station:'Valve location',portSpan:'Stroke / bore',actionTime:'Travel time',hardware:'Mechanism',azimuth:'Position',aim:'Aim',sway:'Sway',space:'Width',decay:'Decay',
 leadIn:'Breath lead',letGo:'Relax lips',voiceOn:'First motion',attack:'Attack',release:'Release',tonguing:'Tonguing',shaping:'Phrasing',slurring:'Slur effort',reflex:'Register feel',support:'Lip support',taper:'Breath taper',
 pressure:'Breath',hz:'Lip tension',gap:'Opening',tongue:'Tongue',air:'Air noise',motion:'Motion',vibrato:'Vibrato',room:'Room',
 lean:'Lip offset',thick:'Lip thickness',quality:'Lip Q',weight:'Moving mass',asym:'Asymmetry',depth:'Lip depth',width:'Lip width',
 glottis:'Glottal area',balance:'Compensation',recoil:'Chest elasticity',seal:'Tongue seal',capacity:'Lung capacity',mouth:'Oral volume',pulse:'Vibrato rate',length:'Length',radius:'Bore radius',cup:'Cup volume',
 throat:'Throat radius',neck:'Throat length',loss:'Wall losses',distance:'Distance',gain:'Mic gain',warp:'Wave steepening',arch:'Lip curvature',
 stretch:'Vertical stiffness',pivot:'Swept volume',contact:'Contact stiffness',loop1:'Loop 1',loop2:'Loop 2',loop3:'Loop 3',valve1:'Valve 1',valve2:'Valve 2',valve3:'Valve 3'
}
let front:string[]=[]
function configureControls(){
 const reed=v.source===1
 front=['pressure',reed?'jaw':'hz','gap','tongue','air','motion','vibrato','room']
 Object.assign(labels,{jaw:'Jaw pressure',freeSpan:'Free span',tip:'Tongue tip',caneK:'Stiffness',caneHz:'First mode',caneArea:'Moving area',facing:'Facing height',
    adhesion:'Adhesion',vena:'Jet contraction',shedding:'Edge losses',width:reed?'Reed width':'Lip width',
    thick:reed?'Tip channel':'Lip thickness',quality:reed?'Reed Q':'Lip Q',cup:reed?'Chamber':'Cup volume'})
 for(const i of holes){
    labels['at'+i]='Position';labels['vent'+i]='Hole radius';labels['wall'+i]='Chimney';labels['lift'+i]='Open area'
 }
 $('#views [data-view=lips]')[0].textContent=reed?'Reed':'Lips'
 $('#views [data-view=profile]')[0].textContent=v.holes?'Holes':'Profile'
 text('byHand',v.holes?'Pads':'Valves')
 el('graph').setAttribute('aria-label',v.holes?'Hole positions and radii. Drag a point right to move it down the tube or up to widen it.':'Bore radius at each section. Drag a point up to widen the bore.')
 makeDials()
}
const shapeSet=new Set([...extraLead,'curvature','receiver',...portKeys,'facing','rimRadius','rimWidth',...shapeKeys,'length','cup','throat','neck','horn','station','loop1','loop2','loop3'])
const percent=['reflex','grip','tonguePlace','shear','eddy','bodySound','contraction','nasal',...holes.map(i=>'lift'+i),'tip','jaw','adhesion','vena','actionTime','hardware','station','letGo','voiceOn','balance','sway','tonguing','slurring','shaping','support','taper','tongue','seal','motion','air','vibrato','room','valve1','valve2','valve3']
const mm=[...extraLead,'receiver','rimRadius','rimWidth','padDepth','tractLength',...portKeys,'freeSpan','facing','gap','lean','thick','depth','width','arch','length','radius','throat','neck','loop1','loop2','loop3',...shapeKeys]
const units=(k:string)=>k==='rimForce'?'N':k==='caneHz'?'Hz':k==='caneK'?'kPa/mm':['caneArea','glottis','drawArea','corner','intake','palate'].includes(k)?'mm²':k==='aim'||k==='azimuth'?'°':k==='decay'?'s':k==='space'?'m':k==='attack'||k==='release'||k==='leadIn'?'ms':k==='pressure'?'kPa':k==='hz'||k==='pulse'?'Hz':k==='mouth'||k==='cup'?'cm³':k==='capacity'?'L':k==='distance'?'m':percent.includes(k)?'%':mm.includes(k)?'mm':''
const factor=(k:string)=>/^at\d+$/.test(k)?v.length*.01:k==='pressure'?.001:percent.includes(k)?100:1
const decimals=(k:string)=>['aim','azimuth'].includes(k)||percent.includes(k)||['length','mouth','leadIn','attack','release','loop1','loop2','loop3'].includes(k)?0:k==='gap'?3:k==='hz'?1:2
const fmt=(k:string,x:number)=> (Math.abs(x*factor(k))<.5*10**(-decimals(k))?0:x*factor(k)).toFixed(decimals(k))+(units(k)?(units(k)==='%'?'':' ')+units(k):'')
function limits(k:string){
 let {min:lo,max:hi}=panel[idx[k]]
 if(k==='length'&&v.horn)lo=hornMin(v)
 if(v.holes){
    if(k==='length')lo=boardLength(v)
    if(/^at\d+$/.test(k))return portBounds(v,+k.slice(2))
    if(/^vent\d+$/.test(k))hi=maxHole(v,+k.slice(4))
 }
 return [lo,hi]
}
function range(k:string,x:number,editor=false){
 const [lo,hi]=limits(k)
 if(!editor&&k==='hz')return clamp(Math.log(x/lo)/Math.log(hi/lo))
 return hi-lo>1e-6?clamp((x-lo)/(hi-lo)):0
}
function unrange(k:string,x:number,editor=false){
 const [lo,hi]=limits(k)
 return !editor&&k==='hz'?lo*(hi/lo)**clamp(x):lo+(hi-lo)*clamp(x)
}
function restore(k:string){
 control(k,baseline[k]??defaults[k])
 delete overrides[k];delete offsets[k]
}
function control(k:string,x:number){
 if(playing)stopTake()
 const [lo,hi]=limits(k)
 v[k]=clamp(x,lo,hi)
 overrides[k]=v[k]
 if(v.holes&&(k==='length'||k==='radius')){
    fitBoard(v)
    for(const key of [...portKeys,'length','radius'])editorValue(key)
 }
 if(/^at\d+$/.test(k))editorValue('vent'+k.slice(2))
 if(/^vent\d+$/.test(k)){editorValue('at'+k.slice(4));editorValue('length')}
 if(k.startsWith('lift')){illuminate();if(!started||mode==='profile')sceneDirty()}
 if(patch.keyboard&&perKey.includes(k)){
    offsets[k]=scaling.includes(k)&&baseline[k]?v[k]/baseline[k]:v[k]-baseline[k]
 }
 if(shapeSet.has(k)||k==='tongue'&&mode==='lips'||!started&&mode==='player')sceneDirty()
 sync();refreshKnob(k);editorValue(k);footer();if(tab==='space')drawListener();if(tab==='player')drawChest(bus.info?.meters)
}
const dialTicks=Array.from({length:31},(_,j)=>{
 const b=j%5===0
 return '<path transform="rotate('+(-140+280*j/30)+' 50 50)" d="M50 3v'+(b?8:4)+'" stroke="'+(b?'#696b62':'#aeaea6')+'" stroke-width="'+(b?1.6:1.2)+'"/>'
}).join('')
function makeDials(){
 el('knobs').innerHTML=front.map((k,i)=>'<div class="knob '+(i===0?'accent':i===1||i===7?'dim':'')+'"><label>'+labels[k]+'</label><div class="dial" id="dial-'+k+'" role="slider" tabindex="0" aria-label="'+labels[k]+'" title="Drag vertically. Double-click to reset."><svg viewBox="0 0 100 100">'+dialTicks+'</svg><div class="cap"><div class="pointer"></div></div></div><output id="out-'+k+'"></output></div>').join('')
 for(const k of front){
   const d=el('dial-'+k)
   let prev=0,pos=0
   const [lo,hi]=limits(k)
   d.setAttribute('aria-valuemin',''+lo);d.setAttribute('aria-valuemax',''+hi)
   d.onpointerdown=e=>{if(e.button>0)return;d.setPointerCapture(e.pointerId);prev=e.clientY;pos=range(k,v[k]);e.preventDefault()}
   d.onpointermove=e=>{
     if(!d.hasPointerCapture(e.pointerId))return
     pos=clamp(pos+(prev-e.clientY)/(e.altKey?1190:k==='pressure'||k==='hz'?430:202));prev=e.clientY
     control(k,unrange(k,pos))
   }
   d.ondblclick=()=>restore(k)
   d.onkeydown=e=>{
     if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.code))return
     e.preventDefault();control(k,unrange(k,e.code==='Home'?0:e.code==='End'?1:range(k,v[k])+(e.code==='ArrowUp'||e.code==='ArrowRight'?1:-1)*(e.altKey?.001:.009)))
   }
   d.onwheel=e=>{if(!e.altKey)return;e.preventDefault();control(k,unrange(k,range(k,v[k])-e.deltaY*.0003))}
 }
}
function refreshKnob(k:string,a=v[k]){
 if(!front.includes(k))return
 const d=el('dial-'+k)
 d.style.setProperty('--angle',(range(k,a)*280-140)+'deg')
 d.setAttribute('aria-valuenow',String(a));d.setAttribute('aria-valuetext',fmt(k,a))
 text('out-'+k,fmt(k,a))
}
function refresh(){for(const k of front)refreshKnob(k);for(const k in v)editorValue(k);footer()}
function footer(){
 text('readout',Math.round(v.length)+' mm   ·   Ø '+(v.radius*2).toFixed(2)+' mm   ·   '+v.cup.toFixed(2)+(v.holes?' cm³ chamber':' cm³ cup'))
}
function editorValue(k:string){
 const slider=el<HTMLInputElement>('r-'+k)
 if(!slider)return
 const f=range(k,v[k],true)
 slider.value=''+f;slider.style.setProperty('--amount',f*100+'%')
 const entry=el<HTMLInputElement>('in-'+k)
 if(document.activeElement!==entry)entry.value=fmt(k,v[k])
}
function buildEditor(){
 const area=el('controls')
 const group=(name:string,ks:string[])=>'<h3>'+name+'</h3>'+ks.map(k=>'<div class="row"><label for="r-'+k+'">'+(labels[k]||('Radius '+k.substring(1)))+'</label><input id="r-'+k+'" type="range" min="0" max="1" step="any"><input type="text" inputmode="decimal" class="value" aria-label="'+(labels[k]||k)+' value" id="in-'+k+'"></div>').join('')
 const selector=(id:string,label:string,a:string,b:string)=>'<label class="pickModel"><span>'+label+'</span><select id="'+id+'"><option value="0">'+a+'</option><option value="1" '+(v[id]>.5?'selected':'')+'>'+b+'</option></select></label>'
 const tract='<canvas id="breathing" aria-label="Lung volume, pressure from passive chest recoil, active effort and total pressure"></canvas>'+
   selector('airway','Airway','Two chambers','Distributed')+
   group('Breathing',['pressure','capacity','recoil','balance','glottis'])+
   '<p>Lower compensation to feel the pressure fall as the lungs empty. Hold Shift to take a breath.</p>'+
   (v.airway>.5?group('Inhale',['intake','drawArea','nasal'])+
   '<p>Inlet glottis sets the opening for a full breath. Raise Nasal intake to close the corners of the mouth and draw air through the nose.</p>'+
   group('Mouth',['mouth','tractLength','tongue','tonguePlace','seal','palate','corner','wallMass'])+
   group('Air sound',['air','bodySound','shear','eddy']):group('Mouth',['mouth','tongue','seal','air']))+
   (v.source===1?group('Lower lip and tongue',['jaw','gap','freeSpan','tip','adhesion'])+
    '<p>Jaw pressure closes the reed. Free span sets how much of the reed can bend. Move Tongue tip toward the reed to touch it, then draw it back to feel adhesion.</p>'+
    group('Live phrasing',['leadIn','attack','release','tonguing','shaping','slurring','support','taper']):
    selector('tissue','Lip motion','Hinged','Coupled')+group('Embouchure',['hz','gap','width','thick','lean','depth','weight','quality','asym','arch','stretch','contact','pivot'])+
    (v.tissue>.5?group('Grip',['rimForce','padDepth','grip'])+
    '<p>Hand force presses the rim into the lips. Rim coupling sets how much compression changes tension, opening and leakage.</p>'+
    (!v.horn?selector('coordinate','Gesture','Classic','Breath arc'):'')+
    group('Tissue and jet',['axialMass','roll','wet','recruit','channelArea','contraction']):'')+
    group('Live phrasing',['leadIn','attack','release','voiceOn','tonguing','shaping','slurring','support','letGo','taper'])+
    (v.horn&&v.lining&&v.tissue&&v.airway?
      group('Touch',['reflex'])+'<p>In Keys, the player feels the lip cycle and can try to recover a missed register. Set this to zero for free exploration. Blowing by hand bypasses it.</p>':''))+group('Expression',['motion','vibrato','pulse'])
 const ports=v.holes?'<section class="holes"><div class="portSelect"><label for="holeNumber">Tone hole</label><select id="holeNumber">'+
   holes.map(i=>'<option value="'+i+'" '+(i===chosenPort?'selected':'')+'>'+(i===0?'Register vent':'Hole '+i)+'</option>').join('')+'</select></div>'+
   group('Dimensions',['at','vent','wall','lift'].map(k=>k+chosenPort))+
   '<p>Distances start at the end of the mouthpiece. The holes scale with the body length. To keep a custom fingering, choose Pads before you play.</p></section>'+group('Keywork',['actionTime','hardware','shedding']):''
 const sourcePanel=v.source===1?group('Reed',['caneK','caneHz','quality','caneArea','width','thick','facing','contact','vena'])+
    '<p>First mode and stiffness refer to a 25 mm free span. Facing height is the opening before the lower lip loads the reed.</p>':''
 area.innerHTML=tab==='player'?tract:tab==='body'?
 group('Tube',['length','radius','loss','warp'])+ports+group('Mouthpiece',['cup','throat','neck'])+sourcePanel+
 (v.source===0?selector('profileCup','Cup model','Chamber','Contour'):'')+
 (v.profileCup>.5?group('Contour',['curvature','separation'])+'<p>Move from a deep funnel to a shallow bowl. The depth changes to preserve cup volume. Open Profile → Cup to edit the section.</p>':'')+
 (lined(v)?group('Leadpipe',['receiver','venturi','leadQuarter','leadTip'])+'<p>The receiver gap is the space between the end of the shank and the leadpipe. Open Profile → Leadpipe to see the join.</p>':'')+
 (v.source===0&&v.tissue>.5?group('Rim',['rimRadius','rimWidth'])+'<p>Inner radius and contact width set the surface pressing against the lips. Set the hand force under Player.</p>':'')+
 (v.horn?group('Valves',['valve1','valve2','valve3','loop1','loop2','loop3','station','portSpan','actionTime','hardware'])+
 '<p>Location moves the three valves along the straight section. Stroke is measured in bore diameters. Travel time controls piston speed. Mechanism sets the level of the moving parts.</p>'+group('Bore profile',shapeKeys.filter(k=>k!=='radius')):v.holes?'':'<p>Choose a flared instrument to edit the full bore and valve loops.</p>'):
 '<canvas id="listener" aria-label="Overhead listening position. Drag the orange dot to move the sound source."></canvas><p>Drag the orange dot to place the instrument. The two white marks are your ears. Aim turns the bell away from you.</p>'+
 group('Placement',['distance','azimuth','aim','sway'])+group('Acoustics',['space','decay','room','gain'])+
 '<p>Distance is measured from the opening. Width sets the room size. Decay is the low-frequency reverberation time. Gain affects the microphone alone.</p>'
 for(const key of ['airway','tissue','coordinate','profileCup']){
    const select=el<HTMLSelectElement>(key)
    if(select)select.onchange=()=>{
      const offset=area.scrollTop
      if(playing)stopTake()
      clearHands()
      overrides[key]=v[key]=+select.value
      if(key==='profileCup')profileControls()
      send({type:'reset',values:applied(),seed:++seed})
      animateUntil=performance.now()+460
      sceneDirty();buildEditor();area.scrollTop=offset
      document.getElementById(key)?.focus({preventScroll:true})
      if(patch.keyboard)notice('Changing the model can change the tuning. Reset restores the original fit.')
    }
 }
 const which=el<HTMLSelectElement>('holeNumber')
 if(which)which.onchange=()=>{
    const offset=area.scrollTop
    chosenPort=+which.value;buildEditor();area.scrollTop=offset
    if(mode==='profile')sceneDirty()
 }
 if(tab==='space'&&!el('editor').hidden)startListener()
 if(tab==='player'&&!el('editor').hidden)drawChest(bus.info?.meters)
 for(const n of $('.pages button'))n.classList.toggle('on',n.dataset.tab===tab)
 for(const input of area.querySelectorAll<HTMLInputElement>('input[type=range]')){
  const k=input.id.slice(2)
  const entry=el<HTMLInputElement>('in-'+k)
  input.oninput=()=>control(k,unrange(k,+input.value,true))
  input.ondblclick=()=>restore(k)
  entry.onfocus=()=>{entry.value=String(+((v[k]*factor(k)).toFixed(5)));entry.select()}
  entry.onblur=()=>{const val=parseFloat(entry.value);if(Number.isFinite(val))control(k,val/factor(k));editorValue(k)}
  entry.onkeydown=e=>{if(e.key==='Enter')entry.blur()}
  editorValue(k)
 }
}
$('.pages button').forEach(b=>b.onclick=()=>{tab=b.dataset.tab!;buildEditor();el('controls').scrollTop=0})
click('settings',()=>{show('editor',!!el('editor').hidden);buildEditor()})
click('hide',()=>show('editor',false))

// Performance controls
const codeKeys=['KeyA','KeyW','KeyS','KeyE','KeyD','KeyF','KeyT','KeyG','KeyY','KeyH','KeyU','KeyJ','KeyK','KeyO','KeyL','KeyP','Semicolon']
const byCode=new Map<string,number>()
const firstNote=()=>60+octave*12
function markPad(){
 const dot=document.querySelector<HTMLElement>('.touch i')
 if(dot){dot.style.left=(50+padX*48)+'%';dot.style.top=(50-padY*46)+'%'}
}
function chooseHands(use:boolean){
 if(handMode===use)return
 if(playing)stopTake()
 clearHands();handMode=use
 if(v.holes){
   if(!use)playRecipe(note)
 }else if(use){
   note=openPitches.reduce((a,b)=>Math.abs(note-a)<=Math.abs(note-b)?a:b)
   playRecipe(note)
   for(const i of [1,2,3])v['valve'+i]=overrides['valve'+i]??0
 }else playRecipe(note)
 sync(false,-2);renderPlay();refresh()
}
click('byKey',()=>chooseHands(false));click('byHand',()=>chooseHands(true))
function followMark(){
   el('follow').classList.toggle('on',followValves)
   button('follow').setAttribute('aria-pressed',String(followValves))
}
click('follow',()=>{followValves=!followValves;followMark();sync()})
register.onchange=()=>{
 playRecipe(+register.value)
 if(held)sync(false,finger({...v}))
}
function illuminate(m?:Float32Array){
 if(!handMode)return
 if(v.holes){
   for(const i of holes){
     const node=el('hole-'+i)
     if(!node)continue
     const h=m?m[184+panel.length+i]:v['lift'+i]
     node.style.setProperty('--open',String(h))
     node.setAttribute('aria-valuenow',String(Math.round(h*100)))
     node.title=(i?'Hole '+i:'Register vent')+' · '+Math.round(h*100)+'% open'
   }
   return
 }
 for(const i of [1,2,3]){
   const op=el('piston-'+i)
   if(!op)continue
   const a=m?m[18+i]:(heldValves.has(i)?1:valveDepth.get(i)??v['valve'+i])
   op.classList.toggle('down',a>.4)
   op.style.setProperty('--pushed',String(a))
   op.setAttribute('aria-pressed',String(a>.5))
 }
}
function renderPlay(){
 const trumpet=patch.id==='bb',playable=!!patch.keyboard
 show('intensity',trumpet);intensity.value=String(style);markIntensity(style)
 text('zoneTitle','Expression');show('zoneTitle',!playable);show('inputMode',playable)
 el('byHand').classList.toggle('on',handMode);el('byKey').classList.toggle('on',!handMode)
 button('byHand').setAttribute('aria-pressed',String(handMode));button('byKey').setAttribute('aria-pressed',String(!handMode))
 show('how',!handMode||!!v.holes);show('handTools',handMode&&trumpet);followMark();register.value=String(note)
 text('how',handMode&&v.holes?'Tap a pad · drag up to open':playable?'Concert pitch · Z / X octave':'Drag up for more air · right for more tension')
 const names=playable?['Soft','Open','Bright']:['Air','Bloom','Direct']
 el('modeRow').innerHTML=names.map((s,i)=>'<button aria-pressed="'+(style===i)+'" class="'+(style===i?'on':'')+'">'+s+'</button>').join('')
 $('#modeRow button').forEach((b,i)=>b.onclick=()=>{
   expressionPedal=undefined
   style=i
   if(playable){renderPlay();playRecipe(note,1.);return}
   const arc=['attack','release','leadIn','voiceOn','shaping','tonguing','letGo','taper']
   const opt:Pose=i===0?{leadIn:288,attack:465,release:1220,shaping:.978,tonguing:.114,voiceOn:.92,letGo:.62,taper:.67}:
     i===2?{leadIn:0,attack:32,release:143,shaping:.376,tonguing:.72,voiceOn:.27,letGo:.41,taper:.32}:{}
   if(playing)stopTake()
   for(const k of arc){
      v[k]=baseline[k]=opt[k]??patch.body[k]??defaults[k];delete overrides[k]
   }
   refresh();sync()
   $('#modeRow button').forEach((n,j)=>{n.classList.toggle('on',i===j);n.setAttribute('aria-pressed',String(i===j))})
 })
 const area=el('playing')
 if(v.holes&&handMode)return drawPads(area)
 if(playable&&!handMode){
   const [low,high]=patch.keyboard!
   let html='',white=0
   const black=(n:number)=>[1,3,6,8,10].includes(n%12)
   const total=Array.from({length:high-low+1},(_,i)=>i+low).filter(n=>!black(n)).length
   for(let n=low;n<=high;n++){
     const label=codeKeys[n-firstNote()]?.replace('Key','').replace('Semicolon',';')||''
     html+='<button data-n="'+n+'" class="key '+(black(n)?'black':'')+'" style="'+(black(n)?'left:'+Math.min(white,total-.31)*100/total+'%;width:'+62/total+'%':'')+'" title="'+keyName(n)+'" aria-label="'+keyName(n)+'">'+label+'</button>'
     if(!black(n))white++
   }
   area.innerHTML='<div class="keyboard">'+html+'</div>'
   const kb=area.firstElementChild as HTMLElement
   const pointers=new Map<number,{n:number,y:number}>()
   kb.onpointerdown=e=>{
     const k=(e.target as HTMLElement).closest<HTMLElement>('.key')
     if(!k||e.button>0)return
     kb.setPointerCapture(e.pointerId);e.preventDefault()
     const n=+k.dataset.n!;pointers.set(e.pointerId,{n,y:e.clientY})
     keyDown(n)
   }
   kb.onpointermove=e=>{
     const p=pointers.get(e.pointerId);if(!p)return
     const n=Number(document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('.key')?.dataset.n)
     if(n&&p.n!==n){keyDown(n);keyUp(p.n);p.n=n}
     if(trumpet){
       if(note===p.n)playRecipe(note,1.,clamp(style+(p.y-e.clientY)/116,0,2))
     }else {padY=clamp((p.y-e.clientY)/172,-.45,.52);sync()}
   }
   kb.onlostpointercapture=e=>{
     const p=pointers.get(e.pointerId)
     if(p){pointers.delete(e.pointerId);padY=0;keyUp(p.n)}
   }
   $('.key').forEach(b=>{b.onkeydown=e=>{if(e.code==='Enter'&&!e.repeat)keyDown(+b.dataset.n!)};b.onkeyup=e=>{if(e.code==='Enter')keyUp(+b.dataset.n!)}})
 }else{
   area.innerHTML='<div class="touch" role="button" aria-label="Pressure and lip tension pad" tabindex="0" id="pad"><label>↑ Pressure</label><i></i><label>Tension →</label></div>'
   if(trumpet){
     const pistons=document.createElement('div')
     pistons.className='pistons'
     area.prepend(pistons)
     for(const i of [1,2,3]){
        const p=document.createElement('button');p.className='piston';p.id='piston-'+i
        p.innerHTML='<span>'+i+'</span>'
        p.title='Press valve '+i+'. Drag upward for a partial stroke.'
        p.setAttribute('aria-label','Valve '+i)
        pistons.append(p)
        let down=0
        bindPad(p.id,(on,e)=>{
           if(on){
             unlock();if(playing)stopTake()
             down=e.clientY;valveDepth.set(i,1)
           }else valveDepth.delete(i)
           sync();illuminate()
        })
        p.onpointermove=e=>{
           if(!p.hasPointerCapture(e.pointerId))return
           valveDepth.set(i,clamp(1.+(e.clientY-down)/108))
           sync();illuminate()
        }
     }
     illuminate()
   }
   const pad=el('pad')
   const move=(e:PointerEvent)=>{
     if(!Number.isFinite(e.clientX))return
     const a=pad.getBoundingClientRect()
     padX=clamp((e.clientX-a.left)/a.width)*2-1;padY=1-2*clamp((e.clientY-a.top)/a.height)
     markPad();sync()
   }
   bindPad('pad',(down,e)=>{
     pad.classList.toggle('active',down)
     if(down){move(e);gate(true)}
     else{padX=padY=0;markPad();if(!latch)gate(false);else sync()}
   })
   pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))move(e)}
 }
}
function markIntensity(level:number){
 const u=clamp(level,0,2)
 intensity.value=String(u)
 intensity.style.setProperty('--amount',(u*50)+'%')
 intensity.setAttribute('aria-valuetext',u===0?'Soft':u===1?'Open':u===2?'Bright':Math.round(u*50)+'%')
 $('#modeRow button').forEach((b,i)=>{
    b.classList.toggle('on',Math.abs(u-i)<.37)
    b.setAttribute('aria-pressed',String(Math.abs(u-i)<.001))
 })
}
intensity.oninput=()=>{
  if(patch.id!=='bb')return
  expressionPedal=undefined
  style=+intensity.value
  playRecipe(note)
}
function playRecipe(n:number,expression=1.,force?:number){
 if(playing)stopTake()
 note=n
 if(handMode)register.value=String(n)
 if(patch.keyboard){
    const reed=v.source===1
    playedLevel=force??style
    const d:Pose=reed?reedPose(n,playedLevel,expression):fromMap(n,playedLevel,expression)
    if(reed)Object.assign(d,feel[playedLevel])
    else markIntensity(playedLevel)
    Object.assign(baseline,d)
    for(const k of Object.keys(d)){
       if(k in offsets)d[k]=bound(k,scaling.includes(k)?d[k]*offsets[k]:d[k]+offsets[k])
       if(k in overrides&&(k in feel[0]||['taper','voiceOn','motion','air','vibrato','shear','eddy'].includes(k)))d[k]=overrides[k]
       if((k.startsWith('valve')||k.startsWith('lift'))&&handMode)d[k]=v[k]
    }
    Object.assign(v,d)
    if(v.holes&&mode==='profile')sceneDirty()
 }else v.hz=bound('hz',(patch.body.hz||232)*2**((n-60)/12))
 refresh();sync()
}
function aimKey(n:number,velocity?:number){
 if(patch.id==='bb'){
   const dynamic=expressionPedal??(velocity===undefined?style:velocity<.57?velocity/.57:1+(velocity-.57)/.43)
   playRecipe(n,1,dynamic)
 }else{
   const dynamic=velocity===undefined?style:velocity<.39?0:velocity<.82?1:2
   playRecipe(n,velocity===undefined?1:.92+.15*velocity,dynamic)
 }
}
function keyDown(n:number,velocity?:number){
 const [low,high]=patch.keyboard??[52,82]
 if(n<low||n>high)return
 unlock();if(playing)stopTake()
 const i=heldNotes.indexOf(n);if(i>=0)heldNotes.splice(i,1)
 heldNotes.push(n);velocities.set(n,velocity)
 aimKey(n,velocity)
 $('.key[data-n="'+n+'"]').forEach(k=>k.classList.add('active'))
 gate(true,n)
}
function keyUp(n:number){
 const i=heldNotes.indexOf(n);if(i<0)return
 heldNotes.splice(i,1);velocities.delete(n)
 $('.key[data-n="'+n+'"]').forEach(k=>k.classList.remove('active'))
 if(heldNotes.length&&note===n){
   const to=heldNotes.at(-1)!,vel=velocities.get(to)
   aimKey(to,vel)
   sync(false,note)
 }
 else if(!heldNotes.length&&!latch)gate(false)
}
window.addEventListener('keydown',e=>{
 if(e.code==='Escape'){if(dialog.open)return;if(!el('editor').hidden)show('editor',false);panic();return}
 if(dialog.open||e.altKey||e.metaKey||e.ctrlKey||(e.target instanceof HTMLInputElement&&e.target.type==='text'))return
 const i=codeKeys.indexOf(e.code)
 if(e.code==='Space'||i!==-1)e.preventDefault()
 if(e.repeat)return
 if(e.code==='Space')blow(true)
 else if(e.key==='Shift')inhale(true)
 else if(e.code==='KeyZ'||e.code==='KeyX'){octave=clamp(octave+(e.code==='KeyZ'?-1:1),-1,1);renderPlay()}
 else if(i!==-1){const n=firstNote()+i;byCode.set(e.code,n);keyDown(n)}
 else if(/^Digit[123]$/.test(e.code)){heldValves.add(+e.code.slice(-1));sync()}
})
window.addEventListener('keyup',e=>{
 if(e.code==='Space'){e.preventDefault();if(held)blow(false)}
 else if(e.key==='Shift'&&inspired)inhale(false)
 else if(byCode.has(e.code)){keyUp(byCode.get(e.code)!);byCode.delete(e.code)}
 else if(/^Digit[123]$/.test(e.code)){heldValves.delete(+e.code.slice(-1));sync()}
})
window.addEventListener('blur',()=>{
 if(playing)return
 byCode.clear();clearHands();sync(false,-2)
})
let midi:MIDIAccess|undefined
click('midi',async()=>{
 if(!navigator.requestMIDIAccess)return notice('MIDI needs Chrome or another Web MIDI browser.')
 if(midi){
  for(const input of midi.inputs.values())input.onmidimessage=null
  midi.onstatechange=null;midi=undefined;el('midi').classList.remove('on')
  clearHands();sync(false,-2);notice('MIDI disconnected');return
 }
 unlock()
 try{
  midi=await navigator.requestMIDIAccess()
  const connect=()=>{
   if(!midi)return
   for(const x of midi.inputs.values())x.onmidimessage=(ev)=>{
    const [st,n,vel]=ev.data!,msg=st&240
    if(msg===144&&vel)keyDown(n,vel/127)
    else if(msg===128||msg===144)keyUp(n)
    else if(msg===224){bend=((vel<<7)+n-8192)/8192;sync()}
    else if(msg===176&&n===11&&patch.id==='bb'){expressionPedal=2*vel/127;playRecipe(note,1.,expressionPedal)}
    else if(msg===176&&(n===2||n===11)){midiAir=vel/105;sync()}
    else if(msg===176&&n===1){midiVib=vel/145;sync()}
    else if(msg===176&&(n===123||n===120))panic()
   }
   el('midi').classList.toggle('on',!!midi.inputs.size)
   notice(midi.inputs.size?'MIDI connected. Play in concert pitch.':'Waiting for a MIDI input.')
  }
  midi.onstatechange=connect;connect()
 }catch{notice('MIDI access was unavailable. The on-screen keys still work.')}
})

// Displays use a low-rate copy. The graphics thread never reads audio memory.
const scope=el<HTMLCanvasElement>('scope')
const graph=el<HTMLCanvasElement>('graph')
const contour=new Profile()
const resonance=new Resonance(()=>{if(mode==='profile')sceneDirty()})
function measuring(){return mode==='profile'&&contour.mode==='response'}
const rangeSelect=el<HTMLSelectElement>('rangeSelect')
function profileControls(focus:Focus=contour.mode){
 const available=contour.available(playing?take.base:v)
 if(!available.some(([id])=>id===focus))focus='bore'
 if(focus!==contour.mode||mode!=='profile')resonance.reset()
 contour.select(focus)
 for(const id of ['home','minus','plus'])show(id,measuring()||mode!=='profile'&&!!scene)
 graph.setAttribute('aria-label',measuring()?'Input impedance by frequency. Click to hold or release a reference measurement.':v.holes?'Hole positions and radii. Drag to move.':'Drag a handle to change the instrument.')
 show('ranges',mode==='profile'&&available.length>1)
 const options=available.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')
 rangeSelect.innerHTML=options;rangeSelect.value=focus
 rangeSelect.onchange=()=>{profileControls(rangeSelect.value as Focus);sceneDirty()}
 const bar=$('#ranges .tabs')[0]
 bar.innerHTML=available.map(([id,name])=>'<button data-detail="'+id+'" aria-pressed="'+(focus===id)+'">'+name+'</button>').join('')
 $('#ranges button').forEach(b=>b.onclick=()=>{profileControls(b.dataset.detail as Focus);sceneDirty()})
}
const ctx=scope.getContext('2d')!
function waveform(p?:Packet){
 const w=scope.width,h=scope.height
 ctx.clearRect(0,0,w,h)
 ctx.beginPath()
 let peak=.0001
 if(p)for(const x of p.trace)peak=Math.max(peak,Math.abs(x))
 lastPeak=Math.max(.038,peak,lastPeak*.95)
 for(let j=0;j<512;j++){
   const x=p?p.trace[(j+p.frames)&511]:0
   ctx.lineTo(j*w/511,h*(.5-.44*x/lastPeak))
 }
 ctx.strokeStyle=peak>.002?'#ff875e':'#777d76'
 ctx.lineWidth=2.2;ctx.stroke()
}
function paper(canvas:HTMLCanvasElement){
 const w=canvas.clientWidth,h=canvas.clientHeight
 const d=Math.min(devicePixelRatio||1,2)
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
   canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
 }
 const c=canvas.getContext('2d')!
 c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h)
 return {w,h,c}
}
let grab=-1,graphScale=1,graphMax=1
let handles:{x:number,y:number,k:string,mm:number}[]=[]
let moveStart={x:0,y:0,at:0,radius:0,span:1}
function drawGraph(m?:Float32Array){
 const {w,h,c}=paper(graph)
 if(w<=0||h<24)return
 const a=playing?take.base:v
 if(measuring()){
   const p={...a}
   if(playing&&m){
      for(const k of ['valve1','valve2','valve3','loop3',...holes.map(j=>'lift'+j)])p[k]=Math.round(m[160+idx[k]]*100)/100
   }else if(!playing)finger(p)
   resonance.follow(p,bus.bell)
   const msg=resonance.draw(c,w,h,m&&m[13]>60?m[15]:0,bus.scatter.status)
   text('graphInfo',msg)
   graph.style.cursor='crosshair'
   return
 }
 if(!a.holes){
   const out=contour.draw(a,c,w,h,bus.scatter.status)
   text('graphInfo',out.message)
   graph.style.cursor=out.cursor
   return
 }
 graph.style.cursor='crosshair'
 const profile=holes.map(i=>'vent'+i)
 const mm=holes.map(i=>a.length*a['at'+i]*.01)
 const left=w<600?38:52,right=w-14,base=h-30
 if(grab===-1)graphMax=Math.ceil(Math.min(a.radius*.94,10))
 graphScale=(base-12)/graphMax
 handles=mm.map((x,i)=>({x:left+x*(right-left)/a.length,y:base-a[profile[i]]*graphScale,k:profile[i],mm:x}))
 c.font='10px Plex, monospace';c.textAlign='right'
 const levels=h<125?2:4
 for(let i=0;i<=levels;i++){
   const val=i*graphMax/levels, y=base-val*graphScale
   c.fillStyle='#acb0a9'
   c.fillText(String(+val.toFixed(1)),left-12,y+3)
   c.strokeStyle='#ffffff20';c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke()
 }
 for(let i=0;i<=4;i++){
   const x=left+i*(right-left)/4
   c.textAlign=i===0?'left':i===4?'right':'center'
   c.fillText(String(Math.round(a.length*i/4))+(i===4?' mm':''),x,base+17)
 }
 if(a.holes){
   const compact=w<615
   c.textAlign='left'
   c.fillStyle='#acb0a9'
   c.fillText('r · mm',left+5,24)
   const chosen=handles[chosenPort]
   handles.forEach(({x,y},i)=>{
     const active=chosenPort===i
     const lift=m&&m[160+idx.holes]>.5?m[184+panel.length+i]:a['lift'+i]
     const color=active?'#ff7342':'#ffd089'
     const wide=compact?3.15:5.75
     const r=wide+(active?1.55:0)
     c.beginPath();c.moveTo(x,base);c.lineTo(x,y)
     c.strokeStyle=active?color:'#ddc59a7f';c.lineWidth=active?2:1;c.stroke()
     if(!compact||active||!(i%3)){
       c.fillStyle=active?color:'#cacdc4';c.textAlign='center'
       c.fillText(String(i||'R'),x,y<21?y+20:y-r-6)
     }
     c.lineWidth=active?2:1.45
     c.beginPath();c.arc(x,y,r,0,2*Math.PI)
     c.fillStyle='#232522';c.fill();c.strokeStyle=color;c.stroke()
     if(lift>0.005){
       c.beginPath();c.arc(x,y,r*Math.sqrt(clamp(lift)),0,Math.PI*2);c.fillStyle=color;c.fill()
     }
   })
   text('graphInfo',(chosenPort?'Hole '+chosenPort:'Vent')+'   ·   '+chosen.mm.toFixed(1)+' mm   ·   r '+fmt(chosen.k,a[chosen.k])+
     (compact?'':'      ·      Drag to move or widen      ·      Filled = open'))
   return
 }
}
graph.onpointerdown=e=>{
 if(e.button>0)return
 if(measuring()){
   e.preventDefault()
   resonance.pin();resonance.hover(e.offsetX)
   return
 }
 if(playing)stopTake()
 if(!v.holes){
   if(contour.press(e.offsetX,e.offsetY)){
     graph.setPointerCapture(e.pointerId);e.preventDefault()
     sceneDirty()
   }
   return
 }
 if(!handles.length)return
 const rect=graph.getBoundingClientRect()
 const cost=(t:typeof handles[number])=>Math.hypot(t.x+rect.left-e.clientX,t.y+rect.top-e.clientY)
 grab=handles.reduce((i,t,j)=>cost(t)<cost(handles[i])?j:i,0)
 if(v.holes){
   chosenPort=grab
   moveStart={x:e.clientX,y:e.clientY,at:v['at'+grab],radius:v['vent'+grab],span:rect.width-14-(rect.width<600?38:52)}
   if(tab==='body'){
     const offset=el('controls').scrollTop
     buildEditor();el('controls').scrollTop=offset
   }
 }
 graph.setPointerCapture(e.pointerId);e.preventDefault();drawGraph(bus.info?.meters)
}
graph.onpointermove=e=>{
 if(measuring())return resonance.hover(e.offsetX)
 if(!v.holes){
    if((!contour.dragging||graph.hasPointerCapture(e.pointerId))&&contour.move(e.offsetX,e.offsetY,v,control,e.altKey))sceneDirty()
    return
 }
 if(grab<0||!graph.hasPointerCapture(e.pointerId))return
 if(v.holes){
   const t=moveStart
   const pos=t.at+100*(e.clientX-t.x)/t.span
   const radius=t.radius+(t.y-e.clientY)/graphScale
   if(radius<v['vent'+grab])control('vent'+grab,radius)
   control('at'+grab,pos)
   control('vent'+grab,radius)
   editorValue('at'+grab);editorValue('length')
 }
}
graph.onpointerleave=()=>{if(measuring())return resonance.leave()
 if(!v.holes&&!contour.dragging){contour.release();sceneDirty()}}
graph.onlostpointercapture=()=>{grab=-1;contour.release();drawGraph(bus.info?.meters)}
function flat(a:Pose,r?:Float32Array){
 const {w,h,c}=paper(el<HTMLCanvasElement>('fallback'))
 if(!w||!h)return
 if(mode==='player')return flatPlayer(c,w,h,a,r)
 const x0=w*.085,y0=h*.488,l=w*.83
 c.lineJoin='round'
 for(const dir of [-1,1]){
   c.beginPath()
   if(mode==='lips'&&a.source===1){
     const y=y0+dir*.086*h
     if(dir<0){
       c.moveTo(x0,y0+.02*h);c.quadraticCurveTo(x0+.32*l,y0-.178*h,x0+.52*l,y)
       c.lineTo(x0+l,y)
       c.lineWidth=12;c.strokeStyle='#b9b5aa';c.stroke()
     }else{
       for(let i=10;i>=0;i--){
          const t=i/10
          const gap=r?r[169+panel.length+i]:Math.max(0,a.gap*t*t)
          c.lineTo(x0+.578*l*(1-t),y-.055*h*t*t+.115*h*(i?Math.max(0,gap):0))
       }
       c.lineTo(x0+l,y);c.lineWidth=6;c.strokeStyle='#e2bd7d';c.stroke()
     }
     continue
   }else if(mode==='lips'){
     const sep=dir*(4+Math.max(0,r?.[5]??a.gap)*h*.023)
     c.moveTo(x0,y0+dir*.16*h);c.bezierCurveTo(w*.41,y0+dir*.28*h,w*.41,y0+sep,w*.5,y0+sep)
     c.bezierCurveTo(w*.52,y0+sep,w*.57,y0+dir*.22*h,w*.69,y0+dir*.22*h)
     c.lineWidth=12;c.strokeStyle='#db836a';c.stroke()
     c.beginPath();c.moveTo(w*.58,y0+dir*.19*h);c.quadraticCurveTo(w*.69,y0+dir*.19*h,w*.73,y0+dir*.032*h)
     c.lineTo(x0+l,y0+dir*.032*h)
   }else{
     c.moveTo(x0,y0+dir*.156*h)
     c.bezierCurveTo(x0+.06*l,y0+dir*.156*h,x0+.037*l,y0+dir*.05*h,x0+.13*l,y0+dir*.048*h)
     pipeSurface(a).forEach(({x:mm,r:rad})=>{
       c.lineTo(x0+l*(.13+.87*mm/a.length),y0+dir*h*(.032+rad*.00235))
     })
   }
   c.strokeStyle='#d6ab67';c.lineWidth=4;c.stroke()
 }
 if(a.holes&&mode!=='lips'){
   for(const i of holes){
      const d=x0+l*(.13+.0087*a['at'+i])
      const y=y0-h*(.032+a.radius*.00235)
      const height=h*.05+a['wall'+i]*.33
      const size=Math.max(1.,l*a['vent'+i]/a.length)
      const up=r?r[184+panel.length+i]:a['lift'+i]
      c.strokeStyle='#d6ab67';c.lineWidth=1.5
      c.beginPath()
      for(const dir of [-1,1]){c.moveTo(d+dir*size,y);c.lineTo(d+dir*size,y-height)}
      c.stroke()
      c.fillStyle='#d3d4cd'
      c.fillRect(d-size-2,y-height-4-up*9,2*size+4,4)
   }
 }
 c.beginPath()
 for(let j=0;j<128;j++){
   const pressure=r?clamp(r[32+j]/Math.max(300,r[13]),-1,1):0
   c.lineTo(x0+l*(.13+.87*j/127),y0+h*pressure*.042)
 }
 c.strokeStyle='#ff8458';c.lineWidth=1.7;c.stroke()
}
let redraw=0,resetView=false,lastDisplayed:Packet|undefined
let probe:[number,number]|undefined
function airwayReadout(p:Pose,m?:Float32Array){
 const canvas=el('model')
 const read=probe&&scene?.airProbe?.(...probe,canvas.clientWidth,canvas.clientHeight,m)
 if(read)return text('legend',read)
 const active=m?m[port]>.5:p.airway>.5
 if(!active)return text('legend','Two chambers  ·  change in Build › Player')
 const glottis=m?.[port+1]??p.glottis
 const mouth=m?.[port+2]??p.mouth
 const nose=m?.[port+6]??0
 text('legend','Glottis '+Math.round(glottis)+' mm²   ·   Mouth '+mouth.toFixed(1)+' cm³   ·   Nose '+Math.round(nose*1000)+' mL/s')
}
el('model').addEventListener('pointermove',e=>{
 if(mode!=='player')return
 probe=e.buttons?undefined:[e.offsetX,e.offsetY]
 airwayReadout(playing?take.base:v,lastDisplayed?.meters)
})
el('model').addEventListener('pointerleave',()=>{
 probe=undefined
 if(mode==='player')airwayReadout(playing?take.base:v,lastDisplayed?.meters)
})
function paint(){
 redraw=0
 if(document.hidden)return
 const p=playing?take.base:v
 const wasDirty=dirty
 if(!frozen)lastDisplayed=bus.info
 const data=lastDisplayed?.meters
 if(mode==='profile'){
    if(dirty||(p.holes||measuring())&&!frozen)drawGraph(data)
 }else if(scene){
    if(dirty)scene.set(p,mode,resetView,patch.id==='copper')
    if(dirty||!frozen&&(mode!=='body'||p.horn>.5||p.holes>.5))scene.update(data)
 }else flat(p,data)
 dirty=false;resetView=false
 if(wasDirty||!frozen)waveform(lastDisplayed)
 if(mode==='player')airwayReadout(p,data)
 if(mode==='lips'){
   const reed=p.source===1
   const opening=Math.max(0,data?.[5]??p.gap)
   const contact=(data?.[181+panel.length]??0)
   const force=data?.[170+panel.length]??p.rimForce
   const grip= !reed&&p.tissue>.5&&p.grip>0?'Rim '+force.toFixed(1)+' N  ·  ':''
   const sensing=184+panel.length
   const react=data&&!reed&&p.horn&&data[sensing+1]&&data[sensing+3]>=0&&data[sensing+3]<287
   const tag=react?(data![sensing+2]>0?'tightening':'relaxing'):data?.[161+panel.length]?'slow phase':data&&data[13]>5?'live':'at rest'
   text('legend', (reed?'Tip ':'Opening ')+opening.toFixed(2)+' mm  ·  '+(reed?'Contact '+contact.toFixed(2)+' N  ·  ':grip)+tag)
 }
}
function sceneDirty(home=false){
 dirty=true
 resetView||=home
 if(!redraw)redraw=requestAnimationFrame(paint)
}
function view(next:View){
 mode=next
 probe=undefined
 send({type:'inspect',value:mode==='player'?2:mode==='section'})
 for(const btn of $('#views button'))btn.setAttribute('aria-pressed',String(btn.dataset.view===next))
 show('plot',next==='profile')
 profileControls()
 show('viewport',next!=='profile')
 text('legend',next==='section'?'Pressure  ·  blue −   amber +':'')
 sceneDirty(true)
}
$('#views button').forEach(b=>b.onclick=()=>view(b.dataset.view as View))
click('freeze',()=>{
 frozen=!frozen
 button('freeze').innerHTML=icon(frozen?'play':'pause')
 button('freeze').classList.toggle('on',frozen)
 button('freeze').setAttribute('aria-pressed',String(frozen))
 button('freeze').setAttribute('aria-label',frozen?'Resume display':'Freeze display')
 if(!frozen)paint()
})
click('home',()=>measuring()?resonance.zoom(0):scene?.home())
click('minus',()=>measuring()?resonance.zoom(-1):scene?.magnify(1/1.18))
click('plus',()=>measuring()?resonance.zoom(1):scene?.magnify(1.18))
new ResizeObserver(()=>{if(mode==='profile'||!scene)sceneDirty()}).observe(el('window'))
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sceneDirty()})
function meter(id:string,value:string){
 const node=el(id).firstChild!
 if(node.nodeValue!==value)node.nodeValue=value
}
function updateMeters(p:Packet){
 if(playing&&p.ending){stopTake();state('Ready');return}
 const now=performance.now()
 if(document.hidden)return
 if(playing)el('progress').style.width=100*clamp(p.ms/take.duration)+'%'
 const m=p.meters
 if(now-lastMeter>84){
   lastMeter=now
   const sounding=m[13]>60&&m[15]>0
   if(!playing)state(inspired?'Inhaling':held?(m[3]<.08?'Inhale':sounding?'Sounding':'Blowing'):sounding?'Release':'Ready',held||inspired||sounding)
   if(!frozen){
     meter('pitch',sounding&&m[15]<1700?m[15].toFixed(1):'—')
     meter('mouthP',(Math.round(m[1]*.1)*.01).toFixed(2))
     meter('flow',String(Math.round((m[17]>.01&&m[port]? -m[port+8]:m[4])*1000)))
     meter('lungs',Math.max(0,m[3]).toFixed(2))
     if(tab==='player')drawChest(m)
     illuminate(m)
   }
   if(playing)for(const k of front)refreshKnob(k,m[160+idx[k]])
 }
 if(!frozen&&!redraw&&now-lastRedraw>22&&(now<animateUntil||playing||held||inspired||m[24]>1e-5||m[13]>1||lastPeak>.039)){
   lastRedraw=now;redraw=requestAnimationFrame(paint)
 }
}
view('body')
selectPatch(patches[0])
send({type:'volume',value:+vol.value/100})

function drawListener(){
 const canvas=el<HTMLCanvasElement>('listener')
 if(!canvas||el('editor').hidden)return
 const {w,h,c}=paper(canvas)
 if(!w||!h)return
 const cx=w/2,cy=h-23,scale=Math.min((h-25)/3.47,w/5.84)
 const az=v.azimuth*Math.PI/180,phi=v.aim*Math.PI/180-az
 const center=[cx+scale*v.distance*Math.sin(az),cy-scale*v.distance*Math.cos(az)]
 const ray=(x:number,y:number,l:number,a:number)=>[x+Math.sin(a)*l,y+Math.cos(a)*l]
 const [x,y]=center
 const mast=v.horn?.48+.00008*(v.length-1355):.064+v.length*.001
 const [sx,sy]=ray(x,y,-scale*mast,phi)
 function line(x:number,y:number,x1:number,y1:number,ink:string,lineWidth=1){
   c.beginPath();c.strokeStyle=ink;c.lineWidth=lineWidth;c.moveTo(x,y);c.lineTo(x1,y1);c.stroke()
 }
 function dot(x:number,y:number,r:number,ink:string){
    c.fillStyle=ink;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
 }
 for(let j=1;j<=6;j++){
   c.beginPath();c.arc(cx,cy,j*.5*scale,-2.72,-.42);c.strokeStyle=j%2?'#ffffff14':'#ffffff32';c.lineWidth=.9;c.stroke()
 }
 line(cx,cy,cx,10,'#ffffff23')
 c.font='10px Plex';c.fillStyle='#c5c9bc';c.textAlign='left'
 c.fillText(v.distance.toFixed(2)+' m',12,19)
 c.textAlign='right';c.fillText(Math.round(v.azimuth)+'°',w-12,19)
 c.setLineDash([3,4]);line(x,y,cx,cy,'#fc814f88');c.setLineDash([])
 const b=v.horn?.24:.61
 const l=scale*1.52
 const [l0,l1]=ray(x,y,l,phi-b),[r0,r1]=ray(x,y,l,phi+b)
 c.fillStyle='#f75c3022';c.beginPath();c.moveTo(x,y);c.lineTo(l0,l1);c.quadraticCurveTo(...ray(x,y,1.24*l,phi) as [number,number],r0,r1);c.closePath();c.fill()
 line(x,y,sx,sy,'#eacf9c',3)
 dot(sx,sy,3,'#f4deaa')
 dot(x,y,7.3,'#f8f5ed');dot(x,y,5.7,'#fb5727')
 c.beginPath();c.strokeStyle='#8a9087';c.lineWidth=1;c.arc(cx,cy,7.5,0,2*Math.PI);c.stroke()
 for(const s of [-1,1])line(cx+8.3*s,cy-3,cx+8.3*s,cy+3,'#fffdf2',3.25)
}
function startListener(){
 const canvas=el<HTMLCanvasElement>('listener')
 const move=(e:PointerEvent)=>{
    const b=canvas.getBoundingClientRect()
    const x=e.clientX-b.left-b.width/2,z=b.bottom-23-e.clientY
    const scale=Math.min((b.height-25)/3.47,b.width/5.84)
    control('distance',Math.hypot(x,z)/scale)
    control('azimuth',Math.atan2(x,z)*180/Math.PI)
 }
 canvas.onpointerdown=e=>{if(e.button>0)return;canvas.setPointerCapture(e.pointerId);move(e)}
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e)}
 drawListener()
}
window.addEventListener('resize',drawListener)

function drawChest(m?:Float32Array){
 const tile=el<HTMLCanvasElement>('breathing')
 if(!tile||el('editor').hidden)return
 const {w,h,c}=paper(tile)
 if(!w||!h)return
 const b=160+panel.length,cap=m?.[160+idx.capacity]??v.capacity
 const lit=clamp(m?.[3]??3.25,0,cap), fraction=lit/cap
 const alveolar=m?.[b+6]??0,elastic=m?.[b+4]??0
 const active=m?.[b+5]??0
 const ink='#f9f7ef',dim='#b3baae'
 c.font='11px Plex'
 const width=w-32,step=width/49
 for(let i=0;i<49;i++){
   c.fillStyle=(i+.5)/49<=fraction?(i<6?'#fa7036':ink):'#ffffff30'
   c.fillRect(16+i*step,33,Math.max(1,step-2),i%4===0?14:10)
 }
 function label(x:number,y:number,t:string,ink:string,right=false){
    c.fillStyle=ink;c.textAlign=right?'right':'left';c.fillText(t,x,y)
 }
 label(16,21,'AIR SUPPLY',dim)
 const q=m?.[b+7]??0
 label(w-16,21,q>.01?'↑ '+q.toFixed(2)+' L/s':lit.toFixed(2)+' / '+cap.toFixed(2)+' L',ink,true)
 const scale=Math.max(2500,Math.ceil(Math.max(Math.abs(elastic),Math.abs(active),Math.abs(alveolar))/1000)*1000)
 const l=89,r=w-86,o=(l+r)/2
 c.fillStyle='#ffffff5c';c.fillRect(o,59,1,67)
 function bar(y:number,t:string,x:number,color:string){
    label(16,y,t,dim)
    c.fillStyle='#ffffff16';c.fillRect(l,y-6,r-l,4)
    c.fillStyle=color;c.fillRect(o,y-7,(r-o)*x/scale,6)
    label(w-16,y,(.001*(Math.abs(x)<5?0:x)).toFixed(2)+' kPa',color,true)
 }
 bar(72,'Recoil',elastic,'#ffca81')
 bar(96,'Muscles',active,ink)
 bar(120,'Pressure',alveolar,'#ff8558')
}
window.addEventListener('resize',()=>drawChest(bus.info?.meters))

function drawPads(area:HTMLElement){
  area.innerHTML='<div class="padBank">'+holes.map(i=>'<button class="woodKey" id="hole-'+i+'" role="slider" aria-label="'+(i?'Hole '+i:'Register vent')+' opening" aria-valuemin="0" aria-valuemax="100"><i></i><span>'+(i||'R')+'</span><b></b></button>').join('')+'</div>'
  holes.forEach(i=>{
    const key=el('hole-'+i),param='lift'+i
    let down=0,was=0,dragged=false
    const apply=(amount:number)=>{
        control(param,amount)
        if(!el('editor').hidden&&tab==='body'&&chosenPort!==i){
            const y=el('controls').scrollTop
            chosenPort=i;buildEditor();el('controls').scrollTop=y
        }
    }
    const toggle=()=>apply(v[param]<.5?1:0)
    key.onpointerdown=e=>{
        if(e.button>0)return
        e.preventDefault()
        unlock()
        if(playing)stopTake()
        down=e.clientY;was=v[param];dragged=false
        key.setPointerCapture(e.pointerId)
    }
    key.onpointermove=e=>{
        if(!key.hasPointerCapture(e.pointerId))return
        dragged||=Math.abs(down-e.clientY)>3
        if(dragged)apply(was+(down-e.clientY)/94)
    }
    key.onpointerup=e=>{if(key.hasPointerCapture(e.pointerId)&&!dragged)toggle()}
    key.onkeydown=e=>{
        if(!['ArrowUp','ArrowRight','ArrowDown','ArrowLeft','Enter','Home','End'].includes(e.code))return
        e.preventDefault();unlock()
        if(e.code==='Enter')toggle()
        else apply(e.code==='Home'?0:e.code==='End'?1:v[param]+(e.code==='ArrowUp'||e.code==='ArrowRight'?.05:-.05))
    }
  })
  illuminate()
}
