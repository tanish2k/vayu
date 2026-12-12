// A turned acoustic boundary. Millimetres, relative to the end of the bell.
// The last 61 propagation intervals can have a continuously varying radius.
export type Meridian=Array<[number,number]>
export const inlet=-61*346.2/96
export function verify(line:Meridian){
  if(!Array.isArray(line)||line.length<2||line.length>8192)throw RangeError('Choose 2 to 8192 points on the bell wall')
  let prev=-Infinity
  for(const [x,r] of line){
    if(!Number.isFinite(x)||x<=prev||!(r>=3&&r<=145))throw RangeError('Use increasing positions and a 3–145 mm radius for the bell')
    prev=x
  }
  if(Math.abs(line[0][0]-inlet)>1e-6||prev!==0)throw RangeError('The wall must start at '+inlet+' mm and end at the rim')
  return line
}
export function ordinate(line:Meridian,x:number){
  let lo=0,hi=line.length-1
  if(x>=line[hi][0])return line[hi][1]
  if(x<=line[lo][0])return line[lo][1]
  while(hi-lo>1){
     let m=(lo+hi)>>1
     if(x>=line[m][0])lo=m
     else hi=m
  }
  const [a,u]=line[lo],[b,v]=line[hi]
  return u+(x-a)/(b-a)*(v-u)
}
// Equal arc-length sampling avoids short time steps near tangencies or a
// sphere intersection. The angular grid stays independent of this wall.
export function along(line:Meridian,pitch:number,x=line[0][0]):Meridian{
  const p:Meridian=[[x,ordinate(line,x)],...line.filter(v=>v[0]>x+1.e-8)]
  const d=[0]
  for(let i=1;i<p.length;i++)d.push(d[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]))
  const n=Math.ceil(d[d.length-1]/pitch)
  let j=0
  return Array.from({length:n+1},(_,i)=>{
    if(i===n)return p[p.length-1]
    const s=i*(d[d.length-1]/n)
    while(j<p.length-2&&d[j+1]<s)j++
    const u=(s-d[j])/(d[j+1]-d[j])
    return [p[j][0]+(p[j+1][0]-p[j][0])*u,p[j][1]+(p[j+1][1]-p[j][1])*u] as [number,number]
  })
}
export function spun(line:Meridian,thickness=.54){
  const result:Meridian=[]
  for(let i=0;i<line.length;i++){
    const [x,r]=line[i]
    const left=line[i-1]??line[i],right=line[i+1]??line[i]
    const a=Math.atan2(right[1]-left[1],right[0]-left[0])
    const p=x-thickness*Math.sin(a)
    if(i>0&&p<=result[i-1][0]||p>0)throw RangeError('The mandrel folds back at the outer wall')
    result.push([p,r+thickness*Math.cos(a)])
  }
  // The folded rim joins the front edge of the wall.
  const r=line.at(-1)![1]+thickness
  if(result.at(-1)![0]<-1.e-8)result.push([0,r])
  else result[result.length-1]=[0,r]
  return result
}
