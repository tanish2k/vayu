// This function runs inside the normal browser renderer. All targets
// are in millimetres, either in the room, chest or mouthpiece frame.
export function install({scale,rate,fps}){
 const v=window.vayu,{world:w,engine:a,state:s,d,ui}=v
 const clock=a.telemetry
 const root=document.createElement('div')
 root.id='film'
 document.body.appendChild(root)
 document.documentElement.style.cursor='none'
 d.reduced=true
 ui.pad.played=true
 w.size(innerWidth,innerHeight,scale)
 if(w.renderer.domElement.width!==Math.round(innerWidth*scale))throw Error('Frame width mismatch')
 const byId=id=>document.getElementById(id)
 const use=(x,lo=0,hi=1)=>Math.max(0,Math.min(1,(x-lo)/(hi-lo)))
 const ease=(x,lo=0,hi=1)=>{const a=use(x,lo,hi);return a*a*(3-2*a)}
 const mix=(a,b,t)=>a+(b-a)*t
 const make=(x,y,z)=>d.view.target.clone().set(x,y,z)
 const arr=b64=>{
   const r=atob(b64),a=new Uint8Array(r.length)
   for(let i=0;i<r.length;i++)a[i]=r.charCodeAt(i)
   return new Float32Array(a.buffer)
 }
 let previous='',before=-1
 const inspect={
    respiration:'lungs',airway:'throat',tongue:'tongue',membrane:'lip',tube:'mouthpiece',
    paths:'valve2',mechanism:'valve2',valve:'',shine:'bell',wave:'bell',bell:'bell',fingers:'fingers'
 }
 function switchTo(cut){
    if(ui.book.open)ui.book.dismiss()
    const name=cut.name
    d.switch('play')
    d.hud=['performance','valve','bell','player','phrase'].includes(name)
    d.flow=['tongue','membrane','tube','paths','wave','bell'].includes(name)
    d.section=!['airway','tube'].includes(name)
    d.hover=undefined
    d.selector=name==='valve'?0:1
    if(name in inspect){
       if(inspect[name])d.focus(inspect[name])
       else d.switch('inspect')
    }
    a.replay=undefined
    if(name==='phrase'){
       d.switch('replay')
       ui.replay.current=-3
       a.replay=ui.replay.take().score
       ui.replay.list()
    }
    ui.view()
    if(name==='book'||name==='archive')ui.book.show(name==='book'?'notes':'research')
    previous=name
 }
 window.renderFilm=v=>{
    if(!v.ticks)return sample(v)
    let result
    for(const [j,tick] of v.ticks.entries()){
       const value=sample({...v,tick,packet:v.packets[j],j,n:v.ticks.length})
       if(tick===8)result=value
    }
    if(!result)throw Error('No centre sample')
    return {...result,samples:v.ticks.length}
 }
 function sample({i,cut,packet,count,phase,clean=false,bare=false,tick=16,j=0,n=0}){
    const {name,begin,end}=cut
    const center=!n||tick===8
    const u=use((i+(n?tick/16-.5:0)-begin)/Math.max(1,end-begin-1))
    const p=.68*u+.32*ease(u)
    const t=(i+tick/16)/fps
    const continuous=before>=0&&t>before&&t-before<1.15/fps
    const dt=continuous?t-before:1/fps
    const elapsed=(i-begin+.5)/fps,remain=(end-i-.5)/fps
    const switched=previous!==name
    before=t
    if(switched)switchTo(cut)
    if(bare)d.hud=false
    const data=arr(packet)
    const changed=a.motion!==phase
    a.motion=s.slow=phase
    if(changed)ui.view()
    a.hands.tension=(t<15.058?1:t<22.885?0:t<37.948?1:t<45.813?2:t<54.14?1:t<56.901?2:t<59.298?3:t<61.003?2:t<63.512?1:t<69.534?0:t<75.49?1:0)/6+1/12
    if(!continuous)clock.settled=false
    const frames=(i+tick/16)*rate/fps
    clock.accept({frames,sensors:data.subarray(0,count),meters:data.subarray(count),replay:!!a.replay,end:false,held:false,drops:0})
    clock.settle(dt)
    // Between takes the player returns to rest. The animated lift uses
    // the same hand placement, inverse kinematics and collision clearance.
    const time=name==='enter'?mix(.47,6.9,use(t,5.13,10.09)):
      name==='return'||name==='close'?6.9-5.54*ease(t,83.772,87.46):t+8
    d.advance(time,continuous?dt:.2)
    s.time=t
    w.air.uniforms.at.value=t
    const object=(point,type)=>type==='horn'?w.player.horn.at(point):type==='chest'?w.player.trunk.at(point):point
    function track(type,a,b=a,r=p){
       const [x,y,z,height,yaw,angle,fov=20,squeeze=1]=a.map((x,i)=>mix(x,b[i]??x,r))
       d.view={target:object(make(x,y,z),type),height,yaw,angle,fov,squeeze}
       w.aim(d.view)
    }
    const orbit=(a,b,r=p)=>{
       const [yaw,angle,height,dx,dy,dz]=a.map((v,i)=>mix(v,b[i],r))
       const eye=d.view
       eye.target.add(make(dx,dy,dz))
       w.aim(d.view={...eye,yaw,angle,height})
    }
    switch(name){
       case 'invitation':
         track('room',[244,659,50,573,15.82,3.33,21,1.058],[246,666,50,525,12.24,5.1,19,1.058])
         break
       case 'respiration':
         track('chest',[139,496,35,393,47,2,21],[113,497,52,335,62,8,24])
         break
       case 'airway':
         track('chest',[37,604,35,365,13,2,20],[64,686,39,263,6,6,19])
         break
       case 'tongue':
         orbit([-2,3,132,9,-3,0],[-7,3,89,14,1,0])
         break
       case 'membrane':
         orbit([-8,4,44,3,0,0],[-14.8,1,24,2,0,0])
         break
       case 'tube':
         track('horn',[17,-4,0,71,-10,9,20],[108,-6,0,101,9,10,22])
         break
       case 'paths':
         track('horn',[227,-27,-6,279,26,8,21],[225,-35,-12,218,11,3,22])
         break
       case 'mechanism':
         track('horn',[221,-36,-17,149,24,7,20],[232,-21,-18,154,6,2,22])
         break
       case 'valve':
         w.cutaway.selected=d.selector
         w.cutaway.targetSpin=-27+122*p
         break
       case 'shine':
         track('horn',[479,8,-40,219,29,-12,21],[503,5,-40,199,68,4,25])
         break
       case 'wave':
         track('horn',[470,5,-40,221,32,11,20],[540,-1,-40,245,9,4,20])
         break
       case 'fingers':
         track('horn',[215,28,0,182,15,33,21],[204,18,1,241,-10,24,20])
         break
       case 'aside':
         track('room',[186,702,96,310,-6,1,21],[121,698,86,337,3,3,22])
         break
       case 'return':
         track('room',[209,659,70,469,9,4,20],[431,535,68,1047,27,4,19],.44*u+.56*ease(u,.13,1.03))
         break
       case 'close':
         track('room',[856,403,53,2262,6,4,19],[877,401,52,2430,5,3,19])
         break
    }
    w.lens.finish.uniforms.grain.value=.008
    w.lens.finish.uniforms.fade.value=name==='close'?.51*(1.-ease(u,.53,.99)):name==='return'?1.-.19*ease(u,.87,1):1
    if(center){
       ui.gauge.stamp=-Infinity
       ui.paint(continuous?1/fps:.2)
    }else w.cutaway.place(d,d.separated&&d.hud&&!ui.rack,dt)
    if(n)window.shutter(j,n)
    w.draw()
    if(!center)return
    if(window.caption)window.caption({name,t,u,p,elapsed,remain,root,byId,mix,ease,use,s,clean,bare,phase,w,ui,d,switched})
    return {frame:i,time:t,gas:s.thorax,pressure:s.pressure,gap:s.gap,speed:s.speedLip,opening:s.open,hz:s.frequency,part:d.part,press:[...s.press],amp:s.amplitude,lift:s.lift,trace:s.locked,lag:s.lag}
 }
}
