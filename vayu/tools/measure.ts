import {lead,tail,exit,setup,mouth,trunkLine,length,slides,profile} from '../stage/bore'
import {valveCenter,holes} from '../stage/pistons'
import {braid} from '../stage/forms'
export function measure(){
 const direct=length(trunkLine)
 console.log('Total',direct.toFixed(4),'mm, nominal beyond cup',setup.length, 'cup ends',mouth.at(-1))
 console.log('Lead, from first piston to bell, first turn',...[length(lead),length(exit),length(tail)].map(x=>x.toFixed(4)))
 console.log('Inlet',lead.at(-1),'exit',exit[0])
 let line=length(lead)
 for(let i=2;i>=0;i--){
  const h=holes[i]
  const k=length([h[0],h[1]]),e=length(braid(h[0],slides[i],h[1]))
  console.log(i+1, 'at',line.toFixed(2),'short',k.toFixed(4),'long',e.toFixed(4),'extra',(e-k).toFixed(4),'specified',setup['loop'+(i+1)])
  line+=k+(i?length([h[1],holes[i-1][0]]):0)
 }
 console.log('front model',80*346.2/96,'rear model',160*346.2/96,'valve block model',21*346.2/96)
 console.log('First hole model',setup.length-181*346.2/96-(setup.length-261*346.2/96-40)*(1-setup.station))
}
measure()
