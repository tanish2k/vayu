import {module64,meter} from './generated/assets'
import panel from './generated/controls.json'
import type {Response} from './impulse'
import {clamp,keyName} from './instruments'
import type {Pose} from './sound'
const acoustic=/^(length|radius|cup|throat|neck|loss|horn|b\d+|loop\d|valve\d|station|portSpan|holes|(?:at|vent|wall|lift)\d+|shedding|fieldModel|profileCup|rimRadius|curvature|separation|lining|receiver|venturi|leadQuarter|leadTip)$/
const indices=panel.flatMap(({name},i)=>acoustic.test(name)?[i]:[])
type Request={options:Float64Array,kernel:Float32Array|null,epoch:number}
export class Resonance {
 private pending?:Request
 private selected=''
 private worker?:Worker
 private lastKernel?:Float32Array|null
 private busy=false
 private job=0
 private state?:Response
 private saved?:Response
 private frequency=0
 private extent=1600
 private x=0
 private k=1
 private error=false
 constructor(private update:()=>void){}
 reset(){
    this.pending=undefined;this.selected='';this.lastKernel=undefined
    this.job++;this.error=false;this.busy=false
    this.state=undefined;this.saved=undefined;this.frequency=0
    this.worker?.terminate()
    this.worker=undefined
 }
 get pinned(){return !!this.saved}
 pin(){this.saved=this.saved?undefined:this.state;this.update()}
 hover(x:number){this.frequency=clamp((x-this.x)/this.k,0,this.extent);this.update()}
 leave(){this.frequency=0;this.update()}
 zoom(step:number){
   this.extent=step===0?1600:clamp(step>0?this.extent/2:this.extent*2,400,3200)
   this.frequency=0;this.update()
 }
 private fail(){
   this.reset()
   this.error=true;this.update()
 }
 private run(){
   if(this.busy||!this.pending||this.error)return
   const message=this.pending
   this.pending=undefined
   const first=!this.worker
   if(!this.worker){
      const src=URL.createObjectURL(new Blob([meter],{type:'text/javascript'}))
      try{this.worker=new Worker(src,{name:'Sotto · Impedance'})}
      catch{this.fail();return}
      finally{URL.revokeObjectURL(src)}
      this.worker.onmessage=({data})=>{
         this.busy=false
         if(data.error)return this.fail()
         // Show a recently completed measurement during continuous edits.
         this.state=data.out
         this.run()
         this.update()
      }
      this.worker.onerror=()=>this.fail()
   }
   this.busy=true
   this.worker.postMessage({...message,code:first?module64:undefined})
 }
 follow(p:Pose,kernel?:Float32Array|null){
    if(this.error)return
    const key=indices.map(i=>p[panel[i].name]??panel[i].init).join(',')
    if(this.selected===key&&this.lastKernel===kernel)return
    this.selected=key;this.lastKernel=kernel
    const options=Float64Array.from(panel,a=>p[a.name]??a.init)
    this.pending={options,kernel:kernel??null,epoch:++this.job}
    this.run()
 }
 draw(c:CanvasRenderingContext2D,w:number,h:number,pitch:number,status:string){
   const compact=w<610,left=compact?28:43,right=w-13
   const base=h-30,top=17
   const extent=this.extent
   this.x=left;this.k=(right-left)/extent
   const X=(hz:number)=>this.x+this.k*hz
   const Y=(z:number)=>base-(base-top)*clamp(Math.log10(Math.max(z,.0001))*.25+.345)
   const draw=(x:number,y:number,a:number,b:number)=>{
     c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
   }
   c.lineWidth=1;c.font=(compact?'9':'10')+'px Plex,monospace'
   c.fillStyle='#b8bcb2'
   c.textAlign='left'
   c.fillText((compact?'|Z|':'Input impedance  |Z|')+'   MΩ',left,10)
   c.strokeStyle='#ffffff20';c.textAlign='right'
   for(const z of [.1,1,10,100]){
     const y=Y(z)
     draw(left,y,right,y);c.fillText(String(z),left-8,y+3)
   }
   for(let i=0;i<=8;i++){
     const f=extent*i/8,x=X(f)
     draw(x,top,x,base)
     if(compact&&i%2)continue
     c.textAlign=i===0?'left':i===8?'right':'center'
     c.fillText(String(f)+(i===8?' Hz':''),x,base+16)
   }
   const out=this.state
   if(this.error)return 'Could not measure this instrument'
   if(!out)return 'Measuring the bore…'
   const trace=(q:Response,color:string)=>{
      c.strokeStyle=color;c.lineWidth=1.45;c.lineJoin='round'
      c.beginPath()
      for(let j=0;j*q.spacing<=extent;j++)c.lineTo(X(j*q.spacing),Y(q.magnitude[j]))
      c.stroke()
   }
   if(this.saved)trace(this.saved,'#86d6e38f')
   trace(out,'#ffd081')
   const compare=this.frequency||pitch||233
   const nodes=out.peaks.filter(s=>s.hz<extent)
   const near=nodes.reduce<(typeof nodes)[number]|null>((a,v)=>!a||Math.abs(v.hz-compare)<Math.abs(a.hz-compare)?v:a,null)
   for(const peak of nodes){
     const x=X(peak.hz),y=Y(peak.z)
     c.fillStyle=peak===near?'#ff7138':'#ffd081'
     c.beginPath();c.arc(x,y,peak===near?4:2.25,0,2*Math.PI);c.fill()
   }
   if(pitch>18&&pitch<extent){
      c.strokeStyle='#ff794eaa'
      draw(X(pitch),top,X(pitch),base)
   }
   const j=Math.round(compare/out.spacing)
   if(this.frequency&&j<out.magnitude.length){
      const x=X(compare),y=Y(out.magnitude[j])
      c.strokeStyle='#fff8';draw(x,top,x,base)
      c.fillStyle='#fcfbf8'
      c.beginPath();c.arc(x,y,3,0,2*Math.PI);c.fill()
      const info=(j*out.spacing).toFixed(1)+' Hz    '+out.magnitude[j].toFixed(2)+' MΩ    '+Math.round(out.phase[j]*180/Math.PI)+'°'
      c.textAlign='right';c.fillText(info,right,10)
   }else{
      c.fillStyle=this.saved?'#89dfe7':'#b8bcb2'
      c.textAlign='right'
      c.fillText(this.saved?'Reference held':this.busy?'Measuring…':compact?'':'Click to hold a reference',right,10)
   }
   if(!near)return 'No peak in view'
   const v=Math.round(69+12*Math.log2(near.hz/440))
   const cents=Math.round(1200*Math.log2(near.hz/440)-100*(v-69))
   const delta=(cents>0?'+':'')+cents+'¢'
   const note=v>=0?keyName(v)+'  '+delta:''
   const f=near.hz.toFixed(1)+' Hz'
   const label='Peak '+(nodes.indexOf(near)+1)+'  ·  '+f+'  ·  '+note
   const detail=near.z.toFixed(2)+' MΩ'
   return compact?label:label+'  ·  '+detail+(status?'   ·   '+status:'')
 }
}
