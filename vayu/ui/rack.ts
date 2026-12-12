import {clamp} from '../stage/space'
import type {Engine} from '../performance/audio'
import {hands,type Hands,command} from '../performance/hands'
import type {Gestures} from './gestures'
import {icon,el,txt,active,hold,bind} from './icons'
import {reading} from '../performance/sensors'
type Prop={ [K in keyof Hands]: Hands[K] extends number ? K : never }[keyof Hands]
type Control=Prop|'volume'|'valve1'|'valve2'|'valve3'
const valve=(p:Control):p is 'valve1'|'valve2'|'valve3'=>p.startsWith('valve')
type Dial=[Control,string,number,number,string,number]
const percent=(k:Control,name:string,high=1,low=0):Dial=>[k,name,low,high,'%',100]
const time=(k:Control,name:string):Dial=>[k,name,.34,2.7,'×',1]
const banks:{name:string,dials:Dial[]}[]=[
 {name:'Player',dials:[
   percent('effort','Pressure'),percent('tension','Lip tension'),percent('aperture','Aperture'),
   ['tongue','Tongue',-.4,.4,'%',100],percent('grip','Rim force',1.75,.36),percent('vibrato','Vibrato')]},
 {name:'Breath',dials:[
   ['capacity','Capacity',1.5,7,' L',1],percent('support','Support'),
   percent('air','Air noise',1.48),percent('leak','Corner leak',3),
   time('attack','Attack'),time('release','Release')]},
 {name:'Trumpet',dials:[
   ['slide','Tuning slide',-4,14,' mm',1],['intonation','Lip bend',-175,175,' ¢',1],
   percent('valve1','Valve 1'),percent('valve2','Valve 2'),percent('valve3','Valve 3'),
   percent('grain','Jet noise',1.54)]},
 {name:'Room',dials:[
   ['distance','Distance',.35,3,' m',1],percent('room','Room mix'),percent('motion','Variation',1.75),percent('volume','Level',1)]}
]
const fraction=(v:number,d:Dial)=>clamp((v-d[2])/(d[3]-d[2]))
const label=(v:number,d:Dial)=>{
 const f=d[4]==='%'||d[4]===' ¢'?0:d[4]===' mm'?1:2
 return (v*d[5]).toFixed(f)+d[4]
}
type Face={key:Control,spec:Dial,el:HTMLInputElement,value:HTMLElement}
export class Rack{
  container=el('rack')
  knobs:Face[]=[]
  bank=0
  default=hands()
  constructor(public a:Engine,public pad:Gestures){
    this.container.innerHTML=`
      <div id="summary" aria-label="Live measurements"></div>
      <div class="console lens">
        <div class="barline"><div class="bank">${banks.map((b,i)=>`<button type="button" id="bank${i}">${b.name}</button>`).join('')}</div>
          <button id="defaults" title="Reset this group" type="button">${icon('reset')}</button>
          <button id="collapse" title="Collapse controls" type="button">${icon('close')}</button>
        </div>
        <div id="knobs"></div>
        <div class="subcontrols">
           <span class="group"><button id="intake">Inhale <kbd>Shift</kbd></button><button id="attack">Tongue <kbd>Space</kbd></button></span>
           <span class="group"><button id="ventilate" title="Breathe automatically between phrases">Auto breath</button>
           <button id="direct" title="Match the embouchure to the fingering">Lip assist</button></span>
        </div>
      </div>`
    for(const [j] of banks.entries())bind('bank'+j,()=>this.open(j))
    hold(el('intake'),(on,id)=>pad.switch(3,on,id))
    hold(el('attack'),(on,id)=>pad.switch(4,on,id))
    bind('ventilate',()=>a.breathe(!a.automatic))
    bind('direct',()=>{
       a.start();a.hands.direct=!a.hands.direct;pad.update()
       pad.ui.show(a.hands.direct?'Free lips · no register assistance':'Lip assist follows the fingering')
    })
    bind('defaults',()=>{
      for(const f of this.knobs)this.apply(f.key,this.neutral(f.key))
    })
    bind('collapse',()=>pad.ui.key('KeyC'))
    this.open(0)
  }
  private neutral(k:Control){
    if(valve(k))return 0
    if(k==='volume')return .86
    return this.default[k]
  }
  private get(k:Control){
    if(valve(k))return this.a.hands.valves[+k.slice(-1)-1]
    if(k==='volume')return this.a.volume
    return this.a.hands[k]
  }
  private apply(k:Control,v:number){
    const a=this.a
    void a.unlock()
    if(k==='volume'){a.level(v);a.onUpdate();return}
    a.live()
    if(valve(k))a.hands.valves[+k.slice(-1)-1]=v
    else a.hands[k]=v
    this.pad.update()
  }
  open(j:number){
    this.bank=j
    for(let i=0;i<banks.length;i++)active(el('bank'+i),i===j)
    const controls=banks[j].dials
    el('knobs').innerHTML=controls.map(([k,name,min,max],i)=>`
      <div class="parameter">
         <label for="knob${i}">${name}</label>
         <div class="dial"><div class="grain"></div><div class="pot"></div>
          <input id="knob${i}" type="range" aria-label="${name}" min="${min}" max="${max}" step="${(max-min)/1000}" title="Drag up or down · Double-click to reset">
         </div><output id="value${i}" for="knob${i}"></output>
      </div>`).join('')
    this.knobs=controls.map((spec,i)=>{
      const [key,,low,high]=spec,input=el<HTMLInputElement>('knob'+i)
      let y=0,x=0,start=0,id=-1
      input.addEventListener('pointerdown',e=>{
         if(e.button!==0)return
         e.preventDefault()
         id=e.pointerId
         input.setPointerCapture(id)
         y=e.clientY;x=e.clientX;start=this.get(key)
         if(key==='effort'&&!start){
            start=.435;this.apply(key,start)
         }
      })
      input.addEventListener('pointermove',e=>{
         if(e.pointerId!==id)return
         const u=clamp(fraction(start,spec)+(y-e.clientY+(e.clientX-x)*.56)/185)
         this.apply(key,low+u*(high-low))
      })
      input.addEventListener('lostpointercapture',()=>{
         if(key==='effort'&&id>=0)this.apply(key,this.pad.active(5)?this.pad.keyPressure:0)
         id=-1
      })
      input.addEventListener('dblclick',()=>this.apply(key,this.neutral(key)))
      input.addEventListener('input',()=>this.apply(key,input.valueAsNumber))
      if(key==='effort')input.addEventListener('blur',()=>{if(!this.pad.active(5))this.apply(key,0)})
      return {key,spec,el:input,value:el('value'+i)}
    })
    this.paint()
  }
  paint(){
    const {a}=this,s=a.state
    const pitch=reading(s.frequency)
    txt(el('summary'),[Math.round(100*s.fill)+'% breath',(Math.max(0,s.pressure)*.001).toFixed(2)+' kPa',Math.round(s.tension)+' Hz lips',
          pitch.key>=0?pitch.note+'  '+(pitch.cents>.5?'+':'')+Math.round(pitch.cents)+' ¢':'—'].join('　 ·　 '))
    active(el('intake'),a.hands.inhale>0)
    active(el('attack'),a.hands.seal>0)
    active(el('ventilate'),a.automatic)
    active(el('direct'),!a.hands.direct)
    for(const f of this.knobs){
       const v=this.get(f.key),u=fraction(v,f.spec)
       f.el.value=String(v)
       const face=f.el.parentElement!
       face.style.setProperty('--turn',(u*270-135).toFixed(3)+'deg')
       const val=label(v,f.spec)
       f.el.setAttribute('aria-valuetext',val)
       txt(f.value,val)
    }
  }
}
