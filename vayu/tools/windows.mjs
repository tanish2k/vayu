import {visit} from './look.mjs'
import assert from 'node:assert/strict'

const sizes=[[320,568],[375,672],[390,844],[420,760],[480,880],[565,712],[620,1060],[744,1133],[768,976],[820,654],[844,390],[685,360],[568,320],[728,488],[812,560],[920,589],[1024,768],[1280,820],[1512,944],[1920,1080],[2300,998]]
const saved=process.argv.includes('--capture')?[2,5,8,10,12,13,15,18]:[]
const problems=[]
await visit(async(p,shot)=>{
 await p.emulateMedia({reducedMotion:'reduce'})
 await p.evaluate(()=>{
   vayu.d.reduced=true
   vayu.pause()
   vayu.skip()
   document.getElementById('hud').style.transition='none'
 })
 await p.waitForTimeout(110)
 for(let i=0;i<sizes.length;i++){
   const [width,height]=sizes[i]
   await p.setViewportSize({width,height})
   await p.waitForFunction(([w,h])=>vayu.world.width===w&&vayu.world.height===h,[width,height])
   for(const mode of ['play','rack','replay','inspect','detail','trace','passage','lip']){
      const q=await p.evaluate(mode=>{
         const {ui,d,render}=vayu
         const probing=['trace','passage','lip'].includes(mode)
         ui.mode(mode==='rack'?'play':mode==='detail'||probing?'inspect':mode)
         d.flow=probing
         if(mode==='lip')d.focus('lip')
         if(mode==='passage')d.focus('nose')
         if(mode==='detail')d.focus('lip')
         if(mode==='rack')ui.key('KeyC')
         const prior=performance.now()
         render(10,.05)
         ui.view();ui.paint()
         const targets=document.querySelectorAll('#hud button,#hud input[type=range],#hud select')
         const issues=[]
         const label=b=>b.id||b.name||b.className
         const problems=[...targets].filter(b=>b.checkVisibility({visibilityProperty:true})&&!b.disabled)
         for(const b of problems){
            const {x,y,width:w,height:h}=b.getBoundingClientRect()
            if(x< -2||y< -2||x+w>innerWidth+2||y+h>innerHeight+2){
               issues.push('clip '+label(b));continue
            }
            const top=document.elementFromPoint(x+w*.5,y+h*.5)
            if(!b.contains(top))issues.push(label(b)+' under '+(top?label(top):'edge'))
         }
         const collision=(a,b)=>{
            const [p,q]=[a,b].map(name=>document.getElementById(name))
            if(p.checkVisibility({visibilityProperty:true})&&q.checkVisibility({visibilityProperty:true})){
              const u=p.getBoundingClientRect(),v=q.getBoundingClientRect()
              if(Math.min(u.right,v.right)-Math.max(u.left,v.left)>2&&Math.min(u.bottom,v.bottom)-Math.max(u.top,v.top)>2)issues.push(a+' ∩ '+b)
            }
         }
         collision('title','elapsed');collision('controls','studySelect')
         collision('title','capture');collision('pitch','tensionText')
         collision('pitch','tension')
         collision('probe','studySelect');collision('probe','controls')
         collision('probe','home');collision('probe','speed');collision('probe','more')
         collision('probe','title');collision('probe','inspect');collision('probe','replay')
         if(probing){
            const probe=document.getElementById('probe')
            const vv=probe.getBoundingClientRect()
            if(vv.left< -1||vv.right>innerWidth+1||vv.bottom>innerHeight+1)issues.push('probe outside')
            if(probe.scrollWidth>probe.clientWidth+2)issues.push('probe overflow '+(probe.scrollWidth-probe.clientWidth))
            const bead=document.querySelector('#traceLink circle')
            if(bead.checkVisibility({visibilityProperty:true})){
              const p=bead.getBoundingClientRect()
              if(p.left>=vv.left&&p.right<=vv.right&&p.top>=vv.top&&p.bottom<=vv.bottom)issues.push('marker covered')
            }
         }
         collision('more','speed');collision('more','home')
         return issues
      },mode)
      if(q.length)problems.push([width,mode,q.join(' / ')])
      if(saved.includes(i))await shot('window-'+width+'-'+mode)
   }
 }
 console.log(problems)
 assert.equal(problems.length,0)
},{width:960,height:648,query:'test&skip'})
