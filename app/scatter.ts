import {solver} from './generated/assets'
import type {Pose} from './sound'
import {defaultBell} from './kernel.ts'

// Only dimensions beyond the central cylinder that enter the exterior
// experiment are handled here. Piston motion never waits for this worker.
export class Scatter {
 private worker?:Worker
 private request?:{key:string,profile:number[],fine:boolean}
 private last=''
 private token=0
 private busy=false
 private timer=0
 changed=()=>{}
 private message=''
 get status(){return this.message}
 private set status(s:string){this.message=s;this.changed()}
 constructor(private deliver:(bank:Float32Array|null)=>void,private alert:(message:string)=>void){}
 private dispose(){
   if(this.worker){this.worker.terminate();this.worker=undefined}
   this.busy=false
   this.token++
   this.request=undefined
   clearTimeout(this.timer)
 }
 clear(){
   this.dispose()
   this.last=''
   this.status=''
 }
 private pump(){
   if(this.busy||!this.request)return
   const pending=this.request
   this.request=undefined
   if(!this.worker){
     const path=URL.createObjectURL(new Blob([solver],{type:'text/javascript'}))
     try{this.worker=new Worker(path,{name:'Sotto · Bell field'})}
     catch{this.failed();return}
     finally{URL.revokeObjectURL(path)}
     this.worker.onmessage=({data:m})=>{
       if(m.epoch!==this.token)return
       this.busy=false
       if(m.error){
         if(!this.request)this.failed()
       }else if(m.key===this.last||!m.fine){
         // While the hand moves, offer the last completed geometry.
         // The final, more detailed pass is specific to the settled shape.
         this.deliver(m.out)
         this.status=m.fine?'Bell · '+m.points.toLocaleString('en')+' nodes':'Refining bell…'
       }
       this.pump()
     }
     this.worker.onerror=()=>this.failed()
   }
   this.busy=true
   this.worker.postMessage({...pending,epoch:this.token})
 }
 private failed(){
   this.dispose()
   this.status='Last solved bell'
   this.alert('Could not solve this bell. The previous response is still active.')
 }
 follow(v:Pose){
   const active=v?.horn>.5&&v.fieldModel>.5
   const profile=active?defaultBell.map((x,i)=>v['b'+(5+i)]??x):defaultBell
   const key=profile.every((r,i)=>Math.abs(r-defaultBell[i])<1e-6||(i===0&&Math.abs(r-7.5)<1e-6))?'':profile.join(',')
   if(this.last===key)return
   this.last=key
   clearTimeout(this.timer)
   if(!key){
     this.dispose()
     this.deliver(null)
     this.status=''
     return
   }
   this.status='Solving bell…'
   this.request={key,profile,fine:false}
   this.pump()
   this.timer=window.setTimeout(()=>{
     this.request={key,profile,fine:true}
     this.pump()
   },320)
 }
}
