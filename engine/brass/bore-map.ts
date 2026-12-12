import contours from './contours.json'
import spec from './ports.json'
import {center,type Point} from './layout'
import {clamp,range} from '../math'

export const sleeveOffset=1.235

// Coordinates in the *air* of a drilled piston, in mm. At fixed u the
// surfaces are ruled from one edge of the cylindrical spool to the other.
// This avoids the jump in area and folded rings made by planes normal to
// a short inclined chord. The two limiting surfaces are the actual ports.
// u is the 1-D acoustic station fraction, not a streamline arc length.
const r0=5.825
const bores=spec.points.map(p=>[[p[0],p[1]],[p[0],p[2]],[p[3],p[1]]].map(([f,g],index)=>{
  const base=f[1]+(index?spec.stroke:0)
  const b=g[1]-f[1],x=g[0]-f[0],z=g[2]-f[2]
  const lengthSquared=x*x+b*b+z*z,R=spec.radius
  return (px:number,py:number,pz:number,amount:number)=>{
    const u=px-f[0],y=py-base,w=pz-f[2]
    const t=clamp((u*x+y*b+w*z)/lengthSquared)
    const inner=Math.sqrt((u-x*t)**2+(y-b*t)**2+(w-z*t)**2)
    if(!amount)return inner
    const a=R*Math.atan2(px*f[2]-pz*f[0],px*f[0]+pz*f[2])
    const c=R*Math.atan2(px*g[2]-pz*g[0],px*g[0]+pz*g[2])
    const outer=Math.sqrt(Math.min(a*a+y*y,c*c+(y-b)**2))
    return inner+amount*(outer-inner)
  }
}))

export class BoreMap{
  readonly x:number
  readonly z:number
  readonly a:number
  readonly h:number
  readonly w:number
  readonly center:Point
  readonly rise:number
  readonly base:number
  constructor(readonly index:number,start:Point,end:Point,readonly passage=0,readonly radius=spec.radius){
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
    const u=((x+h)*2*h+b*y)/(4*h*h+b*b)
    const t=clamp(u)
    const inner=Math.sqrt((x+h-2*h*t)**2+(w-this.w)**2+(y-t*b)**2)
    const rho=Math.sqrt(x*x+w*w)
    const amount=range(rho,r-3.7,r-.48)
    let base=inner
    if(amount>0){
       const a=r*Math.atan2(x*this.w+w*h,-x*h+w*this.w)
       const c=r*Math.atan2(x*this.w-w*h,x*h+w*this.w)
       const outer=Math.sqrt(Math.min(a*a+y*y,c*c+(y-b)**2))
       base+=amount*(outer-inner)
    }
    // Extra width below the rim makes room for the turn. Bound the
    // expansion by the other two passages. Shared with drill.shape.
    const j=this.passage
    const m=contours.profile[this.index][j]
    const f=clamp((r-rho-.375)/m[1])
    if(!f)return base
    const d=clamp(u,-.125,1.125),s=2*d-1
    const middle=(w-this.w)/r0*(Math.abs(this.w)<1.e-8?0:Math.sign(this.w))
    const slope=(y-b*d)*s/r0*Math.sign(b)
    const width=m[0]+m[2]*(s*s-.3333)+m[3]*middle+m[4]*slope+m[5]*(1-f)
    const delta=.5*(width+Math.sqrt(width*width+.01))*f*f*(3-2*f)
    const px=this.x*x+this.z*w,pz=this.z*x-this.x*w
    const py=this.base+y+(j?spec.stroke:0)
    const bench=bores[this.index]
    const other=Math.min(bench[(j+1)%3](px,py,pz,amount),bench[(j+2)%3](px,py,pz,amount))
    const guard=.5*(base-other+.81)+r0
    const wall=base-delta
    return Math.max(wall,guard)+.25/.43*Math.max(0,.43-Math.abs(wall-guard))**2
  }
  // Find the boundary of the connected component by a radial search.
  // Used only at mesh construction. Never called on the audio thread.
  reach(xi:number,a:number,y:number,c:number,s:number,bore:number){
    let lo=0,hi=Math.min(bore*3.25,(Math.PI*.5*this.radius-Math.sign(c)*a)/Math.max(1.e-9,Math.abs(c)))
    for(let n=0;n<15;n++){
      const d=(hi+lo)*.5
      if(this.wall(xi,a+c*d,y+s*d)>bore)hi=d
      else lo=d
    }
    return lo
  }
}
