export const clamp=(n:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n))
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export function range(n:number,a:number,b:number){
 const t=clamp((n-a)/(b-a))
 return t*t*(3-2*t)
}
