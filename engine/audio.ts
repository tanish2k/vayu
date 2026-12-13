import {bytesOf} from './bytes'
import {PlayerControls,trumpet,type Strategy} from './hands'
import type {Message,Reprise,Mute} from './session'
import type {Note} from './audio-thread'
import {Telemetry,type FrameData} from './sensors'
import image from './native/recital.wasm'

declare const WIND_WORKLET:string
declare const WIND_STANDBY:string
declare const WIND_PRINT:string
const script=(src:string)=>URL.createObjectURL(new Blob([src],{type:'text/javascript'}))
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]|1
export class Engine{
  controls:PlayerControls
  telemetry=new Telemetry()
  context?:AudioContext
  node?:AudioWorkletNode
  private loading?:Promise<void>
  private silent?:Worker
  private queue:(Message|Note)[]=[]
  private wasm:Promise<WebAssembly.Module>
  private source=seed()
  private epoch=0
  private building=false
  private onHold=false
  ready=false
  failed=false
  trying=false
  recording=false
  volume=.86
  replay?:Reprise
  solo=false
  last?:Reprise
  automatic=true
  motion=false
  measuring=false
  onUpdate=()=>{}
  onStop=()=>{}
  onError=(reason:string)=>{}
  onSave=(score:Reprise)=>{}
  timing:{underrun:number,at:number,expected:number,frame:number}[]=[]
  onSamples?:(data:Float32Array)=>void
  private handBell?:Mute
  constructor(strategy:Strategy=trumpet,private readonly inserts=false){
    this.telemetry.referenceLength=strategy.base.length
    this.controls=new PlayerControls(e=>this.send(e as Message),strategy)
    const bytes=bytesOf(image)
    this.wasm=WebAssembly.compile(bytes)
  }
  get hands(){return this.controls.h}
  get bell(){return this.replay?this.replay.mute:this.handBell}
  get takeEpoch(){return this.epoch}
  get paused(){return this.onHold}
  get state(){return this.telemetry.state}
  get elapsed(){
    // Until the new player has crossed the fade, the last packet still
    // describes the previous take. Keep its time out of the new score.
    const data=this.telemetry.data
    return data&&(!this.replay||data.epoch===this.epoch)?data.frames:0
  }
  private stopWorker(){
    this.silent?.terminate()
    this.silent=undefined
  }
  async standby(){
    if(this.silent||this.trying||this.node||document.hidden)return
    const module=await this.wasm
    if(this.silent||this.trying||this.node||document.hidden)return
    const path=script(WIND_STANDBY)
    try{
      const worker=this.silent=new Worker(path,{name:'Sotto · Ventilation'})
      worker.onmessage=({data})=>{
        if(!this.node)this.telemetry.accept(data)
      }
      worker.postMessage({module,seed:this.source,values:this.controls.base()})
    }finally{URL.revokeObjectURL(path)}
  }
  async visibility(){
    if(document.hidden){
       this.stopWorker()
       if(this.onHold||(!this.replay&&!this.recording))await this.context?.suspend()
    }else if(!this.context)await this.standby()
    else if(this.ready)await this.context.resume().catch(()=>{})
  }
  private error(reason:string){
    this.node?.disconnect()
    this.context?.close().catch(()=>{})
    this.node=undefined;this.context=undefined
    this.epoch=0
    this.failed=true;this.ready=false;this.trying=false;this.loading=undefined
    this.recording=false;this.replay=undefined;this.solo=false;this.onHold=false;this.queue=[]
    this.onError(reason)
    void this.standby()
  }
  private async open(){
    this.building=true
    let c:AudioContext
    try{c=new AudioContext({sampleRate:48000,latencyHint:.008})}
    catch{c=new AudioContext({latencyHint:.008})}
    this.context=c
    if(!c.audioWorklet)throw Error('Web Audio needs a secure page. Open VĀYU on localhost in Chrome.')
    const file=location.protocol==='file:'
    const path=file?'data:text/javascript;charset=utf-8,'+encodeURIComponent(WIND_WORKLET):script(WIND_WORKLET)
    try{
       const [module]=await Promise.all([this.wasm,c.audioWorklet.addModule(path),c.suspend()])
       if(c!==this.context)return
       this.stopWorker()
       const node=this.node=new AudioWorkletNode(c,'sotto-wind',{
          numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],
          processorOptions:{module,seed:this.source,values:this.controls.base()}
       })
       let signal:()=>void
       const initialized=new Promise<void>(resolve=>signal=resolve)
       node.onprocessorerror=()=>this.error('Audio stopped. Press the instrument to reconnect.')
       node.port.onmessage=({data})=>{
         if(node!==this.node)return
         if(data.ready)signal()
         else if(data.sensors)this.observe(data)
         else if(data.score){
           this.recording=false;this.last=data.score;this.onSave(data.score)
         }
         else if(data.pcm)this.onSamples?.(data.pcm)
         else if(data.underrun&&this.timing.length<32)this.timing.push(data)
       }
       node.port.postMessage({type:'volume',value:this.volume})
       node.port.postMessage({type:'breathe',value:this.automatic})
       node.port.postMessage({type:'view',value:this.motion})
       node.port.postMessage({type:'monitor',value:this.measuring})
       for(const e of this.queue)node.port.postMessage(e)
       this.queue=[]
       node.connect(c.destination)
       // Creating the WASM instance copies its constants and clears its
       // delay lines. Do that before the first audio deadline. Some
       // browsers construct the node only after the context is resumed.
       await Promise.race([initialized,new Promise(resolve=>setTimeout(resolve,48))])
       if(c!==this.context)return
       this.building=false
       await c.resume()
       if(c!==this.context)return
       this.ready=true;this.trying=false
       this.onUpdate()
    }finally{if(!file)URL.revokeObjectURL(path)}
  }
  private observe(packet:FrameData){
    if(packet.epoch!==this.epoch)return
    this.telemetry.accept(packet,this.replay)
    if(packet.sensors[22]>0){
       this.error('The pressure safety limit stopped the instrument. Press to start again.')
       return
    }
    if(packet.end&&this.replay){
       this.live()
       this.onStop()
    }
  }
  unlock(){
    if(!this.loading){
      this.trying=true;this.failed=false
      this.loading=this.open().catch(e=>this.error(e.message))
    }else if(!this.building&&this.context?.state!=='running')void this.context?.resume().catch(()=>{})
    return this.loading
  }
  send(m:Message|Note){
    if(this.handBell&&(m.type==='reset'||m.type==='arm'))m={...m,mute:this.handBell}
    const transport=m.type==='reset'||m.type==='play'||m.type==='arm'
    const data=transport?{...m,epoch:++this.epoch}:m
    if(this.node){this.node.port.postMessage(data);return}
    // Collect motor moves only during startup. Never retain a wheel
    // gesture indefinitely if autoplay is blocked.
    if(this.queue.length>480)this.queue=this.queue.slice(-60)
    this.queue.push(structuredClone(data))
  }
  monitor(value:boolean){
    if(this.measuring===value)return
    this.measuring=value
    if(this.node)this.send({type:'monitor',value})
  }
  slow(value:boolean){
    this.state.slow=this.motion=value
    if(this.node)this.send({type:'view',value})
    this.onUpdate()
  }
  level(value:number){
    this.volume=value
    if(this.node)this.send({type:'volume',value})
  }
  breathe(value:boolean){
    this.automatic=value
    if(this.node)this.send({type:'breathe',value})
  }
  record(){
    void this.unlock()
    if(this.recording){
       this.controls.clear()
       this.send({type:'done'})
    }else{
       this.live()
       this.controls.clear()
       this.send({type:'arm',seed:seed(),values:this.controls.base()})
       this.recording=true
    }
    this.onUpdate()
  }
  play(score:Reprise){
    if(score.mute&&!this.inserts)throw Error('This take needs a compatible bell insert')
    void this.unlock()
    if(this.recording)this.record()
    this.replay=score
    this.solo=false
    this.onHold=false
    this.send({type:'play',score})
    this.onUpdate()
  }
  pause(){
    if(!this.replay)return
    void this.unlock()
    this.onHold=!this.onHold
    this.send({type:'pause',value:this.onHold})
    this.onUpdate()
  }
  isolate(){
    if(!this.replay?.prism)return
    this.solo=!this.solo
    this.send({type:'solo',value:this.solo})
    this.onUpdate()
  }
  live(){
    if(!this.replay)return
    this.replay=undefined
    this.solo=false
    this.onHold=false
    this.controls.reset(seed())
    this.onUpdate()
  }
  // Fit between takes. A recording has one physical geometry throughout.
  // The regular transport reset drains the old wave before seating it.
  fit(mute?:Mute){
    if(!this.inserts||this.recording)return false
    void this.unlock()
    this.handBell=mute
    if(this.replay)this.live()
    else{
       this.controls.reset(seed())
       this.controls.update()
       this.onUpdate()
    }
    return true
  }
  start(){
    void this.unlock()
    this.live()
  }
  stop(){
    this.live()
    if(this.recording)this.record()
    if(this.ready||this.trying)this.controls.clear()
  }
  async print(score:Reprise,progress?:(percent:number)=>void,signal?:AbortSignal){
    const module=await this.wasm
    signal?.throwIfAborted()
    const path=script(WIND_PRINT)
    let worker:Worker|undefined
    let abort:()=>void
    try{
      worker=new Worker(path,{name:'Sotto · Render'})
      return await new Promise<Blob>((resolve,reject)=>{
        abort=()=>reject(signal?.reason)
        signal?.addEventListener('abort',abort)
        worker!.onmessage=({data})=>{
           if(data.wav)resolve(new Blob([data.wav],{type:'audio/wav'}))
           else if(data.error)reject(Error(data.error))
           else progress?.(data.percent)
        }
        worker!.onerror=e=>reject(Error(e.message||'Cannot open the render worker'))
        worker!.postMessage({module,score})
      })
    }finally{
      signal?.removeEventListener('abort',abort!)
      worker?.terminate()
      URL.revokeObjectURL(path)
    }
  }
  dispose(){
    this.stopWorker()
    this.node?.disconnect();void this.context?.close().catch(()=>{})
  }
}
