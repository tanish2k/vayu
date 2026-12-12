import type {Pose} from './sound'
import {cupSurface,cupDepth,curvature,pipeSurface,dx,lined,type Point} from './geometry'
export type Focus='bore'|'lead'|'bell'|'cup'|'response'
type Handle={k:string,x:number,y:number,label:string,value:number,at:number,id:string,side:boolean}
type Grab=Handle&{fromX:number,fromY:number,span:number,scale:number,depth:number}
const label:Record<string,string>={venturi:'Venturi',b0:'Backbore inlet',b1:'Backbore',b2:'Shank outlet',
 leadQuarter:'Leadpipe',b3:'Leadpipe',leadTip:'Leadpipe',radius:'Bore',receiver:'Receiver gap',cup:'Cup volume',
 throat:'Throat radius',neck:'Throat length',rimRadius:'Rim radius',curvature:'Cup contour'}
const red='#ff794e',yellow='#ffd081',grey='#acb0a9'
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v))
const step=(v:number)=>v<5?.5:v<16?1:v<40?2:5
const fmt=(x:number)=>String(+x.toFixed(2))
export class Profile {
 mode:Focus='bore'
 private nodes:Handle[]=[]
 private down?:Grab
 private hover=''
 private scale=1
 private span=1
 private depth=1
 private xMin=0
 private xMax=1
 private yMax=1
 private hint=''
 get dragging(){return !!this.down}
 available(p:Pose):[Focus,string][]{
   const items:[Focus,string][]=[['bore',p.holes?'Holes':'Bore']]
   if(p.horn)items.push(['lead','Leadpipe'],['bell','Bell'])
   if(p.profileCup>.5)items.push(['cup','Cup'])
   items.push(['response','Resonance'])
   return items
 }
 select(mode:Focus){this.mode=mode;this.down=undefined;this.hover=''}
 private closest(x:number,y:number){
   let best:Handle|undefined
   let dist=Infinity
   for(const n of this.nodes){
      const d=Math.hypot(n.x-x,n.y-y)
      if(d<dist){best=n;dist=d}
   }
   return dist<31?best:undefined
 }
 press(x:number,y:number){
   const h=this.closest(x,y)
   this.down=h?{...h,fromX:x,fromY:y,span:this.span,scale:this.scale,depth:this.depth}:undefined
   return !!h
 }
 release(){this.down=undefined;this.hover=''}
 move(x:number,y:number,p:Pose,control:(k:string,v:number)=>void,slow=false){
   const h=this.down
   if(!h){
     const before=this.hover
     this.hover=this.closest(x,y)?.id||''
     return before!==this.hover
   }
   const fine=slow?.22:1
   const delta=(y-h.fromY)/h.scale*fine
   const mm=(x-h.fromX)*h.span*fine
   let v=h.value-delta
   if(h.k==='curvature')v=curvature(p,h.at-delta)
   if(h.k==='cup')v=h.value*(1+mm/h.depth)
   if(h.k==='neck')v=h.value+mm
   if(h.k==='receiver')v=h.value+mm
   control(h.k,v)
   return false
 }
 draw(p:Pose,c:CanvasRenderingContext2D,w:number,h:number,status:string){
    const cup=this.mode==='cup',lead=this.mode==='lead',bell=this.mode==='bell'
    let path:Point[]=cup?cupSurface(p):pipeSurface(p)
    if(lead)path=path.filter(v=>v.x<=(lined(p)?80:60)*dx+.1)
    if(bell)path=[{x:p.length-160*dx,r:p.radius,key:'radius'},...path.filter(v=>v.x>p.length-160*dx)]
    const compact=w<590
    const base=h-30,left=compact?34:48,right=w-15
    const top=h<146?12:22
    const last=path.at(-1)!
    if(!this.down){
       this.xMin=path[0].x
       this.xMax=last.x*(cup?1.12:1.)
       const r=Math.max(...path.map(v=>v.r))*1.22
       this.yMax=Math.ceil(r/step(r))*step(r)
    }
    this.depth=cup?cupDepth(p):0.
    this.span=(this.xMax-this.xMin)/(right-left)
    this.scale=(base-top)/this.yMax
    const X=(x:number)=>left+(x-this.xMin)/this.span
    const Y=(r:number)=>base-r*this.scale
    c.font=(compact?'9px':'10px')+' Plex, monospace';c.textAlign='right'
    const intervals=h<130?2:4
    for(let i=0;i<=intervals;i++){
       const r=i*this.yMax/intervals,y=Y(r)
       c.fillStyle=grey;c.fillText(fmt(r),left-11,y+3)
       c.strokeStyle='#ffffff20';c.lineWidth=1;c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke()
    }
    c.textAlign='left';c.fillStyle=grey;c.fillText('r · mm',left+1,top-4)
    const ticks=compact?3:5
    for(let i=0;i<=ticks;i++){
       const mm=this.xMin+(this.xMax-this.xMin)*i/ticks
       c.textAlign=i===0?'left':i===ticks?'right':'center'
       c.fillText((cup?mm.toFixed(1):String(Math.round(mm)))+(i===ticks?' mm':''),X(mm),base+17)
    }
    this.nodes=[]
    function line(x:number,y:number,u:number,v:number){
       c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
    }
    const node=(k:string,pt:Point,side=false,off=0,shift=0)=>{
       const x=X(pt.x)+shift,y=Y(pt.r)+off,id=k+this.nodes.length
       this.nodes.push({id,k,x,y,value:p[k],label:label[k]||'Radius',at:pt.r,side})
       if(off||shift){
         c.strokeStyle='#ffd081af';c.lineWidth=1;line(x,y,X(pt.x),Y(pt.r))
       }
    }
    c.save();c.beginPath();c.rect(left-1.,0,right-left+2,base+1);c.clip()
    c.beginPath()
    for(const pt of path)c.lineTo(X(pt.x),Y(pt.r))
    c.strokeStyle=yellow;c.lineJoin='round';c.lineWidth=1.5;c.stroke()
    c.lineTo(X(last.x),base);c.lineTo(left,base)
    const fill=c.createLinearGradient(0,0,0,base)
    fill.addColorStop(0,'#ffbd4f45');fill.addColorStop(1,'#ffbf4f18')
    c.fillStyle=fill;c.fill();c.restore()
    if(cup){
      node('rimRadius',path[2])
      node('curvature',path[6])
      node('throat',path[12])
      node('cup',path[12],true,-Math.min(56,(base-top)*.47))
      node('neck',last,true)
    }else{
      for(const pt of path){
        if(!pt.key)continue
        if(pt.key==='venturi'&&!lead)continue
        const inlet=pt.key==='venturi'
        node(pt.key,pt,false,inlet?-16:0,inlet?15:0)
      }
      if(lead&&lined(p)){
        // Keep the end of the shank tied to the drag handle.
        const x=19*dx+p.receiver
        c.strokeStyle='#ffaf6d77';c.lineWidth=1
        c.setLineDash([2,3]);line(X(x),Y(p.venturi)+3,X(x),base-8);c.setLineDash([])
        node('receiver',{x,r:0},true,-9)
      }
    }
    const chosen=this.nodes.find(n=>n.id===(this.down?.id??this.hover))
    for(const n of this.nodes){
       const active=n===chosen,r=active?6:compact?3.8:4.4
       c.fillStyle=active?red:n.side?'#f09b64':yellow
       c.strokeStyle='#252925';c.lineWidth=1.5
       if(n.side){
          c.beginPath()
          c.moveTo(n.x-r-3,n.y);c.lineTo(n.x,n.y-r);c.lineTo(n.x+r+3,n.y);c.lineTo(n.x,n.y+r);c.closePath()
       }else {c.beginPath();c.arc(n.x,n.y,r,0,Math.PI*2)}
       c.fill();c.stroke()
    }
    if(chosen){
       const n=chosen
       const unit=n.k==='curvature'?'':n.k==='cup'?' cm³':' mm'
       const info=n.label+'  '+fmt(n.value)+unit
       const size=c.measureText(info).width+22
       const x=clamp(n.x-size/2,left,right-size)
       const y=n.y<31?n.y+13:n.y-31
       c.fillStyle='#141816ee';c.beginPath();c.roundRect(x,y,size,21,5);c.fill()
       c.textAlign='center';c.fillStyle='#fff4d9';c.fillText(info,x+size*.5,y+14)
       this.hint=n.side?'Drag sideways':'Drag vertically'
       if(!compact)this.hint+='   ·   Alt for fine control'
    }else if(cup)this.hint='Depth '+this.depth.toFixed(2)+' mm'+(compact?'':'   ·   Drag a diamond sideways to move the throat')
    else if(lead&&lined(p))this.hint='Gap '+p.receiver.toFixed(2)+' mm'+(compact?'':'    ·   Drag the diamond to set the gap')
    else this.hint=p.horn?(status||'Drag a radius to shape the bore'):'Drag to change the tube radius'
    return {message:this.hint,cursor:chosen?(chosen.side?'ew-resize':'ns-resize'):'crosshair'}
 }
}
