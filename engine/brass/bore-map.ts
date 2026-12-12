import spec from './ports.json'
import {center,type Point} from './layout'
import {clamp,range} from '../math'

export const sleeveOffset=1.235

// Coordinates in the *air* of a drilled piston, in mm. At fixed u the
// surfaces are ruled from one edge of the cylindrical spool to the other.
// This avoids the jump in area and folded rings made by planes normal to
// a short inclined chord. The two limiting surfaces are the actual ports.
// u is the 1-D acoustic station fraction, not a streamline arc length.
export class BoreMap{
  readonly x:number
  readonly z:number
  readonly a:number
  readonly h:number
  readonly w:number
  readonly center:Point
  readonly rise:number
  readonly base:number
  constructor(index:number,start:Point,end:Point,readonly radius=spec.radius){
    this.center=center(index)
    const f=start[0]-this.center[0],g=start[2]-this.center[2]
    const p=end[0]-this.center[0],q=end[2]-this.center[2]
    const k=radius/Math.hypot(f,g),t=radius/Math.hypot(p,q)
    const x=p*t-f*k,z=q*t-g*k,L=Math.hypot(x,z)
    this.x=x/L;this.z=z/L
    this.h=L*.5
    this.w=k*(f*this.z-g*this.x)
    this.a=radius*Math.atan2(this.w,this.h)
    this.rise=end[1]-start[1]
    this.base=start[1]
  }
  // Coordinates on a cross-section. The medial curve turns in from
  // both port faces. It stays in the connected core of the aperture.
  ring(u:number){
    const xi=u*2-1
    const d=(1-Math.abs(xi))*this.radius
    return {xi,a:this.a*(1-.29*(1-xi*xi)),y:this.rise*(u+.49*u*(1-u)*xi),
            contact:clamp(1-d/3.95)**2}
  }
  point(u:number,delta:number,bore:number):Point{
    const {a,y,xi,contact}=this.ring(clamp(u))
    const r=this.radius
    const w=r*Math.sin(a/r),x=xi*r*Math.cos(a/r)
    return [this.center[0]+this.x*x+this.z*w,
      this.base+y+delta-clamp(delta*.5,-bore,bore)*contact,
      this.center[2]+this.z*x-this.x*w]
  }
  // Drill field before the 0.28 mm edge fillet in vayu/tools/drill.py.
  // Distance to the axis of a straight segment in the interior. Ease
  // to distance from the radial axes in unwrapped port coordinates.
  wall(xi:number,a:number,y:number){
    const h=this.h,b=this.rise,r=this.radius
    const w=r*Math.sin(a/r),x=xi*r*Math.cos(a/r)
    const t=clamp(((x+h)*2*h+b*y)/(4*h*h+b*b))
    const inner=Math.sqrt((x+h-2*h*t)**2+(w-this.w)**2+(y-t*b)**2)
    const amount=range(Math.sqrt(x*x+w*w),r-3.7,r-.48)
    if(!amount)return inner
    const arc=(f:number)=>r*Math.atan2(x*this.w-w*f,x*f+w*this.w)
    const outer=Math.sqrt(Math.min(arc(-h)**2+y*y,arc(h)**2+(y-b)**2))
    return inner+amount*(outer-inner)
  }
  // Find the boundary of the connected component by a radial search.
  // Used only at mesh construction. Never called on the audio thread.
  reach(xi:number,a:number,y:number,c:number,s:number,bore:number){
    let lo=0,hi=Math.min(bore*2,(Math.PI*.5*this.radius-Math.sign(c)*a)/Math.max(1.e-9,Math.abs(c)))
    for(let n=0;n<15;n++){
      const d=(hi+lo)*.5
      if(this.wall(xi,a+c*d,y+s*d)>bore)hi=d
      else lo=d
    }
    return lo
  }
}
