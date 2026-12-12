// Live returns for the second work. Seconds, lower pair, upper fifth, echo.
// The source is the stereo trumpet after propagation through the room.
// The delay lines begin empty. No score notes enter this processor.
export type Sends=[number,number,number,number][]

const mask=65535
function read(w:Float32Array,pos:number){
 const i=Math.floor(pos)
 return w[i&mask]+(pos-i)*(w[(i+1)&mask]-w[i&mask])
}
class Interval {
 private phase=0
 private step:number
 constructor(private delay:number,private span:number,ratio:number){
   // Output phase advances at 1 - d(delay)/dt. Two reading heads trade
   // over a smooth window so that the returning head resets at zero gain.
   this.step=(1-ratio)/span
 }
 tick(buffer:Float32Array,head:number){
    let u=this.phase+this.step
    if(u>=1)u--
    else if(u<0)u++
    this.phase=u
    const h=u<.5?u+.5:u-.5
    const a=1-Math.abs(u*2-1)
    const w=a*a*(3-2*a)
    const t=head-this.delay
    return read(buffer,t-this.span*u)*w+read(buffer,t-this.span*h)*(1-w)
 }
}
function limit(x:number){
 const a=Math.abs(x)
 return a<=.8?x:Math.sign(x)*(.8+.16*(a-.8)/(a-.64))
}

export class Prism{
 // Monitor only. Keep the heads moving and echoes circulating while the
 // listener isolates the player, so the same harmony can come back in.
 private solo=false
 private dry=0
 isolate(active:boolean){this.solo=active}
 private source=new Float32Array(mask+1)
 private west=new Float32Array(mask+1)
 private east=new Float32Array(mask+1)
 private fifth=new Interval(1224,6176,2/3)
 private octave=new Interval(3948,8448,.5007)
 private above=new Interval(1968,7860,1.4987)
 private head=0
 private time=0
 private index=0
 private low=0
 private high=0
 private left=0
 private right=0
 constructor(private send:Sends){}
 process(samples:Float32Array,count:number){
    for(let i=0;i<2*count;i+=2){
       const t=this.time++/48000
       while(this.index+1<this.send.length&&this.send[this.index+1][0]<=t)this.index++
       const a=this.send[this.index],b=this.send[this.index+1]??a
       const x=b===a?0:(t-a[0])/(b[0]-a[0])
       const u=x*x*(3-2*x)
       const body=a[1]+(b[1]-a[1])*u
       const sky=a[2]+(b[2]-a[2])*u
       const wet=a[3]+(b[3]-a[3])*u
       const h=this.head,l=samples[i],r=samples[i+1]
       // Confine the transformed sound to the middle band. Leave the
       // close consonants, mechanical noise and intake at the player's face.
       this.low+=.287*(.5*(l+r)-this.low)
       this.high+=.016*(this.low-this.high)
       this.source[h]=this.low-this.high
       const down=this.fifth.tick(this.source,h)*body
       const shadow=this.octave.tick(this.source,h)*body
       const up=this.above.tick(this.source,h)*sky
       const lobe=down+.34*shadow+.32*up
       const far=.39*down+.65*shadow+up
       // Each reply crosses the room once before it feeds the other
       // side. The return matrix has infinity norm below one.
       this.left+=.182*(this.west[(h-25427)&mask]-this.left)
       this.right+=.145*(this.east[(h-37409)&mask]-this.right)
       this.west[h]=.65*l+.5*lobe+.49*this.right+.195*this.left
       this.east[h]=.65*r+.5*far+.51*this.left-.188*this.right
       this.head=(h+1)&mask
       const wl=limit(l+lobe+wet*(this.left+.24*this.right))
       const wr=limit(r+far+wet*(this.right+.21*this.left))
       // One 1,024-sample fade in each direction, including quick reversals.
       if(this.solo)this.dry=Math.min(1,this.dry+1/1024)
       else if(this.dry)this.dry-=1/1024
       const d=this.dry*this.dry*(3-2*this.dry)
       samples[i]=wl*(1-d)+l*d
       samples[i+1]=wr*(1-d)+r*d
    }
 }
}
