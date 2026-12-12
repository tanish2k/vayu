import {range,mix} from './math'

// Rima glottidis in its transverse plane, in mm. Anterior is positive y.
// The anterior commissure is the apex. The arytenoids bound a broader
// posterior opening. Infer one plausible, symmetric contour from area.
// There is no periodic phonation imposed on this respiratory valve.
export class GlottalOpening {
 readonly lateral:Float64Array
 readonly anterior:Float64Array
 private shape:Float64Array
 private tail:Float64Array
 private axis:Float64Array
 area=0
 length=0
 width=0
 constructor(readonly sides=64){
    if(sides<12||sides%4!==0)throw RangeError('The glottal contour needs complete quadrants')
    this.lateral=new Float64Array(sides);this.anterior=new Float64Array(sides)
    this.shape=new Float64Array(sides);this.tail=new Float64Array(sides);this.axis=new Float64Array(sides)
    for(let j=0;j<sides;j++){
       const a=2*Math.PI*j/sides,y=this.axis[j]=Math.sin(a)
       const x=Math.cos(a)
       const t=.5*(1-y)
       const width=x*(.047+t**.684)*(1.065-t)**(-.187)
       this.shape[j]=width*(1-.09*range(t,.60,.703))
       this.tail[j]=width*(1-.29*range(t,.60,.976))+.28*x
    }
 }
 fit(area:number){
    if(!(Number.isFinite(area)&&area>=0))throw RangeError('Invalid glottal area')
    // Let the posterior aperture expand during the intake. The length
    // includes the space between the arytenoids. The measured effective
    // area fixes the transverse scale, including polygon discretization.
    const s=range(area,25,230)
    this.area=area
    this.length=mix(18.46,22.24,s)
    const a=this.lateral,b=this.anterior,n=this.sides
    let sum=0,largest=0
    for(let j=0;j<n;j++){
       a[j]=mix(this.shape[j],this.tail[j],s)
       b[j]=this.axis[j]*this.length*.5
       if(j>0)sum+=a[j-1]*b[j]-a[j]*b[j-1]
       largest=Math.max(largest,a[j])
    }
    sum+=a[n-1]*b[0]-a[0]*b[n-1]
    const k=2*area/sum
    for(let i=0;i<n;i++)a[i]*=k
    this.width=2*k*largest
    return this
 }
}
