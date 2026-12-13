export type Fields=Record<string,string|number>
export type Send=(event:string,fields?:Fields)=>void
export type Piece='Salt Meridian'|'The Light Upstairs'|'Other replay'|'Comparison'

// All durations use the same monotonic clock. Close each interval with the
// previous state, including when the tab disappears between animation frames.
export class Meter{
 private last:number
 private activeUntil:number
 private visibleMs=0
 private activeMs=0
 private playMs=0
 private listenMs=0
 private inspectMs=0
 private notes=0
 private first=false
 private playing=false
 private inspecting=false
 private listening=false
 private piece?:Piece
 private epoch=-1
 private times=new Map<Piece,number>()
 constructor(private send:Send,private shown:boolean,now:number){
   this.last=now
   this.activeUntil=now+30000
 }
 private advance(now:number){
   if(this.shown){
     const dt=now-this.last
     const active=this.playing||this.listening?dt:Math.max(0,Math.min(now,this.activeUntil)-this.last)
     this.visibleMs+=dt
     this.activeMs+=active
     if(this.inspecting)this.inspectMs+=active
     if(this.playing)this.playMs+=dt
     if(this.listening&&this.piece){
        this.listenMs+=dt
        this.times.set(this.piece,(this.times.get(this.piece)??0)+dt)
     }
   }
   this.last=now
 }
 attend(now:number){
   if(now+29000<this.activeUntil)return
   this.advance(now)
   this.activeUntil=now+30000
 }
 sample(now:number,playing:boolean,inspecting:boolean,piece?:Piece,epoch=-1,audible=false){
   this.advance(now)
   if(this.shown&&playing&&!this.playing){
     this.notes++
     if(!this.first){
       this.first=true
       this.send('Vayu first note',{after_s:Math.round(this.visibleMs/1000)+this.previousSeconds})
     }
   }
   this.playing=playing
   this.inspecting=inspecting
   if(epoch!==this.epoch||piece!==this.piece){
      this.epoch=epoch
      this.piece=piece
      this.started=false
   }
   this.listening=!!piece&&audible
   if(this.shown&&this.listening&&piece&&!this.started){
      this.started=true
      this.send('Vayu track start',{piece})
   }
 }
 private started=false
 private previousSeconds=0
 end(now:number){
   this.advance(now)
   if(this.started&&this.piece)this.send('Vayu track end',{piece:this.piece})
   this.piece=undefined
   this.listening=this.started=false
 }
 visibility(now:number,shown:boolean){
   if(this.shown===shown)return
   this.flush(now)
   this.shown=shown
   if(shown)this.activeUntil=now+30000
   this.playing=this.listening=false
 }
 flush(now:number){
   this.advance(now)
   const seconds=(ms:number)=>Math.round(ms/1000)
   if(this.visibleMs>=500||this.notes){
      this.send('Vayu time',{visible_s:seconds(this.visibleMs),active_s:seconds(this.activeMs),
        playing_s:seconds(this.playMs),listening_s:seconds(this.listenMs),inspect_s:seconds(this.inspectMs),notes:this.notes})
      this.previousSeconds+=seconds(this.visibleMs)
      this.visibleMs=this.activeMs=this.playMs=this.listenMs=this.inspectMs=this.notes=0
      for(const [piece,ms] of this.times)if(seconds(ms))this.send('Vayu track time',{piece,seconds:seconds(ms)})
      this.times.clear()
   }
 }
}
