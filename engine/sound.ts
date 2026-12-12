// Shared worklet / offline renderer. All units match Controls.def.
// Only the C++ model generates samples. The score is a sparse set of motor controls.
export type Pose=Record<string,number>
export type Track=[number,number][] // milliseconds and target value
export type Piece={id:string, title:string, subtitle:string, patch:string, duration:number, seed:number, base:Pose, tracks:Record<string,Track>,touches?:[number,number][]}
export type Event =
  | {type:'reset', values:Pose, seed:number, touch?:number}
  | {type:'pose', values:Pose, initial?:boolean, touch?:number}
  | {type:'take', piece:Piece}
  | {type:'leave'}
  | {type:'volume', value:number}
  | {type:'record', value:boolean}
  | {type:'silence'}
  | {type:'inspect',value:boolean|number}
  | {type:'field',kernel:Float32Array|null}
export type WasmVoice={
  memory:WebAssembly.Memory
  _initialize():void
  init(seed:number):void
  sliders():number
  bank():number
  bankSize():number
  loadBell(custom:number):void
  sizeOfPanel():number
  samples():number
  render(n:number):void
  place():void
  commit():void
  snapshot():number
  inspect(show:number):void
  touch(note:number):void
}
export type Motor={k:number,i:number,track:Track}
export class Performer {
  e:WasmVoice
  p:Float64Array
  y:Float32Array
  meters:Float32Array
  ids:Record<string,number>
  motors:Motor[]=[]
  touches:[number,number][]=[]
  eventIndex=0
  on=false
  modelTime=0
  length=0
  scheduled=false
  end=false
  target=1
  level=1
  capture=false
  stopped=false
  gainTarget=1
  fade=1
  currentSeed=0
  holding:Event|null=null
  active=false
  constructor(mod:WebAssembly.Module,keys:string[]){
    const e=this.e=new WebAssembly.Instance(mod).exports as unknown as WasmVoice
    e._initialize()
    if(e.sizeOfPanel()!==keys.length)throw new Error('Mismatch between control panel and solver')
    this.p=new Float64Array(e.memory.buffer,e.sliders(),keys.length)
    this.y=new Float32Array(e.memory.buffer,e.samples(),512)
    this.meters=new Float32Array(e.memory.buffer,e.snapshot(),222+keys.length+24+3*83)
    this.ids=Object.fromEntries(keys.map((k,i)=>[k,i]))
  }
  private set(values:Pose){
    for(const key in values)if(Object.hasOwn(this.ids,key)) this.p[this.ids[key]]=values[key]
    this.e.commit()
  }
  private kernel:Float32Array|null=null
  private response(){
    const e=this.e
    if(this.kernel){
      if(this.kernel.length!==e.bankSize())throw Error('Mismatched bell field')
      new Float32Array(e.memory.buffer,e.bank(),this.kernel.length).set(this.kernel)
    }
    e.loadBell(this.kernel?1:0)
  }
  private reset(seed:number,v:Pose){
    this.e.init(seed)
    if(this.kernel)this.response()
    this.currentSeed=seed
    this.modelTime=0; this.length=0; this.end=false
    this.scheduled=false
    this.motors.length=0
    this.eventIndex=0;this.touches=[];this.on=false
    this.set(v)
  }
  private start(m:Event){
    this.holding=null
    if(m.type==='take'){
      const b=m.piece
      this.reset(b.seed,b.base)
      this.length=b.duration*48
      this.touches=b.touches??[]
      for(const [k,t] of Object.entries(b.tracks))this.motors.push({k:this.ids[k],i:0,track:t})
      this.scheduled=true
    } else if(m.type==='reset'){
      this.reset(m.seed,m.values)
      if(m.touch!==undefined)this.e.touch(m.touch)
    } else if(m.type==='silence'){
      this.reset(this.currentSeed,{})
      this.stopped=true
      return
    }
    this.stopped=false
    this.active=true
  }
  event(m:Event){
    switch(m.type){
      case 'field': this.kernel=m.kernel;this.response();break
      case 'inspect': this.e.inspect(+m.value);break
      case 'record': this.capture=m.value;break
      case 'volume': this.target=m.value;break
      case 'reset':case 'take':case 'silence':
        if(!this.active||this.stopped||this.fade<.001)this.start(m)
        else this.holding=m
        break
      case 'leave':
        this.scheduled=false
        if(this.holding?.type==='take')this.holding=null
        break
      case 'pose':
        if(this.holding?.type==='reset'){
          Object.assign(this.holding.values,m.values)
          if(m.touch!==undefined)this.holding.touch=m.touch
        }
        else {
          if(this.holding?.type==='silence'||this.holding?.type==='take')this.holding=null
          this.stopped=false
          this.set(m.values)
          if(m.initial)this.e.place()
          if(m.touch!==undefined)this.e.touch(m.touch)
        }
        break
    }
  }
  private conduct(){
    const ms=this.modelTime/48
    for(let k=0;k<this.motors.length;k++){
      const m=this.motors[k], t=m.track
      while(m.i<t.length-1&&ms>=t[m.i+1][0])m.i++
      const a=t[m.i],b=t[m.i+1]
      this.p[m.k]=b?a[1]+(b[1]-a[1])*(ms-a[0])/(b[0]-a[0]):a[1]
    }
    this.e.commit()
    while(this.eventIndex<this.touches.length&&this.touches[this.eventIndex][0]<=ms){
       const note=this.touches[this.eventIndex++][1]
       if(!this.on&&note>0)this.e.place()
       this.e.touch(note)
       this.on=note>0
    }
  }
  // Let an outer transport divide its quantum at a fade boundary.
  // This keeps a frame-zero action at frame zero after a restart.
  nextBoundary(){
    if(this.holding&&this.fade<1e-12){this.fade=0;this.start(this.holding)}
    return this.holding?Math.max(1,Math.ceil(this.fade*480-1e-10)):0
  }
  run(left:Float32Array,right:Float32Array,n=left.length,insert?:{process(samples:Float32Array,n:number):void}){
    let j=0
    while(j<n){
      if(this.holding&&this.fade<=0)this.start(this.holding)
      if(this.stopped){left.fill(0,j,n);right.fill(0,j,n);break}
      if(this.scheduled&&this.modelTime%48===0)this.conduct()
      const size=Math.min(n-j,256,this.scheduled?48-this.modelTime%48:256)
      this.e.render(size)
      insert?.process(this.y,size)
      for(let k=0;k<size;k++,j++){
        this.level+=(this.target-this.level)*.0025
        if(this.holding)this.fade=Math.max(0,this.fade-1/480)
        else if(this.fade<1)this.fade=Math.min(1,this.fade+1/240)
        const g=this.level*this.fade
        left[j]=g*this.y[k*2];right[j]=g*this.y[k*2+1]
      }
      this.modelTime+=size
      if(this.scheduled&&this.modelTime>=this.length){
        this.scheduled=false
        this.end=true
      }
    }
  }
  read(){
    this.e.snapshot()
    return this.meters
  }
}
