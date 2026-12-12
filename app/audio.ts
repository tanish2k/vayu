import {module64,worklet} from './generated/assets'
import {Scatter} from './scatter'
import controls from './generated/controls.json'
import type {Event} from './sound'
export type Packet={meters:Float32Array,trace:Float32Array,frames:number,ms:number,ending:boolean,gaps:number}
export function download(blob:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function wav(pieces:Float32Array[],rate:number){
  const len=pieces.reduce((s,b)=>s+b.length,0)*3
  const data=new DataView(new ArrayBuffer(44+len))
  const put=(offset:number,s:string)=>{for(let i=0;i<s.length;i++)data.setUint8(offset+i,s.charCodeAt(i))}
  put(0,'RIFF');data.setUint32(4,36+len,true);put(8,'WAVEfmt ')
  data.setUint32(16,16,true);data.setUint16(20,1,true);data.setUint16(22,2,true)
  data.setUint32(24,rate,true);data.setUint32(28,rate*6,true);data.setUint16(32,6,true);data.setUint16(34,24,true)
  put(36,'data');data.setUint32(40,len,true)
  let j=44
  for(const chunk of pieces){
    for(let i=0;i<chunk.length;i++){
      const v=Math.round(Math.max(-1,Math.min(1,chunk[i]))*8388607)
      data.setUint8(j++,v);data.setUint8(j++,v>>8);data.setUint8(j++,v>>16)
    }
  }
  return new Blob([data.buffer],{type:'audio/wav'})
}
export class AudioBus{
  ctx?:AudioContext
  private unit?:AudioWorkletNode
  private promise?:Promise<void>
  private queue:Event[]=[]
  private recording:Float32Array[]=[]
  private limit=0
  info?:Packet
  lastFile?:Blob
  active=false
  bell?:Float32Array|null
  readonly scatter=new Scatter(kernel=>{
    this.bell=kernel
    this.send({type:'field',kernel})
  },message=>this.notify(message))
  constructor(readonly onData:(packet:Packet)=>void,readonly notify:(message:string)=>void,readonly finished:()=>void,readonly interrupted:()=>void){}
  private async boot(){
    let ctx:AudioContext
    try{ctx=new AudioContext({sampleRate:48000,latencyHint:'interactive'})}
    catch{ctx=new AudioContext({latencyHint:'interactive'})}
    this.ctx=ctx
    if(!ctx.audioWorklet)throw new Error('Open Sotto in Chrome on localhost to enable the audio worklet.')
    const local=location.protocol==='file:'
    const url=local?'data:text/javascript;charset=utf-8,'+encodeURIComponent(worklet)
                   :URL.createObjectURL(new Blob([worklet],{type:'text/javascript'}))
    const raw=Uint8Array.from(atob(module64),ch=>ch.charCodeAt(0))
    let mod:WebAssembly.Module
    try{[mod]=await Promise.all([WebAssembly.compile(raw),ctx.audioWorklet.addModule(url),ctx.resume()])}
    finally{if(!local)URL.revokeObjectURL(url)}
    const node=this.unit=new AudioWorkletNode(ctx,'sotto-column',{
      numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],
      processorOptions:{mod,keys:controls.map(c=>c.name)}
    })
    node.onprocessorerror=()=>{
      this.notify('Audio engine interrupted. Press Play to reconnect.')
      this.clear()
    }
    node.port.onmessage=({data})=>{
      if(data.meters){this.info=data;this.onData(data)}
      else if(data.pcm){
        this.recording.push(data.pcm)
        this.limit+=data.pcm.length
        if(this.limit>=ctx.sampleRate*2*300&&this.active){
          this.record(false)
          this.notify('Saved five minutes of audio.')
        }
      } else if(data.done){
        this.lastFile=wav(this.recording,ctx.sampleRate)
        download(this.lastFile,'Sotto '+new Date().toISOString().slice(0,19).replaceAll(':','-')+'.wav')
        this.recording=[];this.limit=0
        this.finished()
      }
    }
    node.connect(ctx.destination)
    for(const e of this.queue)node.port.postMessage(e)
    this.queue=[]
  }
  private clear(){
    this.scatter.clear()
    this.bell=null
    this.unit?.disconnect()
    this.ctx?.close().catch(()=>{})
    this.unit=undefined;this.ctx=undefined;this.promise=undefined;this.queue=[]
    this.info=undefined;this.active=false;this.interrupted()
  }
  enable(){
    if(!this.promise)this.promise=this.boot().catch(e=>{
      this.clear();this.notify(e.message||'Audio could not start. Try Chrome on localhost.')
      console.error(e)
    })
    else if(this.ctx?.state!=='running')void this.ctx?.resume()
    return this.promise
  }
  send(m:Event){
    if(m.type==='take')this.scatter.follow(m.piece.base)
    if(m.type==='reset'||m.type==='pose')this.scatter.follow(m.values)
    if(this.unit)this.unit.port.postMessage(m)
    else{
      if(m.type==='pose'&&this.queue.at(-1)?.type==='pose'){
        const prev=this.queue.at(-1) as Extract<Event,{type:'pose'}>
        Object.assign(prev.values,m.values)
        prev.initial ||= m.initial
        if(m.touch!==undefined)prev.touch=m.touch
      }else this.queue.push(m)
    }
  }
  record(start:boolean){
    if(start){this.enable();this.limit=0;this.recording=[]}
    this.active=start
    this.send({type:'record',value:start})
  }
}
