// Compose for the shorter side of the screen. Use the same performance
// and shutter, with independent lens positions, blocking and typography.
export const start=912,end=1629
const storyboard=[
  // frame, stage view, shot, camera reference, [x, y, z, height, yaw, tilt, fov]
  [start,'performance','opening','room',[233,666,48,1730,15,3,22],[231,674,52,1625,10.8,5.4,21]],
  [977,'paths','grip','horn',[214,14,-13,399,34,16,23],[231,28,-7,310,13,5,20]],
  [1054,'tongue','articulation','horn',[-19,3,2,188,4,2,22],[-12,3,0,112,-10,3,20]],
  [1134,'respiration','air','chest',[14,520,44,710,56,4,20],[21,502,51,634,73,8,21]],
  [1263,'shine','brass','horn',[456,0,-37,429,55,-5,23],[485,3,-38,332,89,4,24]],
  [1375,'wave','field','horn',[487,-8,-40,487,26,5,20],[535,-11,-40,376,10,9,22]],
  [1505,'player','signature','room',[258,691,24,1110,63,2,21],[247,680,30,1525,59,8,23]]
]
export const sequence=storyboard.map(([begin,name,scene,ref,a,b],i)=>({begin,name,scene,ref,a,b,end:storyboard[i+1]?.[0]??end}))
export const shotAt=i=>sequence.findLast(v=>v.begin<=i)
export const count=end-start

export function framePortrait(){
 const {world:w,state:s,d}=window.vayu
 const sample=window.shutter,draw=window.renderFilm
 const main=document.getElementById('film')
 const style=document.createElement('style')
 // 1080×1920 logical canvas. Leave room for player controls at either end.
 style.textContent=`
 #film{letter-spacing:0;line-height:1.25}
 #film .box{position:absolute;left:50%;transform:translate(-50%,-50%);text-align:center;
  width:960px;font-size:50px;font-weight:370;letter-spacing:-.026em}
 #film .seal{font-weight:275;letter-spacing:.36em;padding-left:.36em;line-height:1.36;font-size:110px}
 #film .subtitle{font-size:42px;color:#ffebcf;font-weight:365;letter-spacing:.016em}
 #film .intro{color:#ffd599;font:400 28px/1.52 Plex,monospace;text-transform:uppercase;letter-spacing:.15em;margin-bottom:22px}
 #film .buttons{display:flex;gap:27px;justify-content:center;margin-bottom:32px}
 #film .buttons b{font-size:51px;font-weight:470;width:84px;line-height:86px;border-radius:18px;border:2px solid #95eeef}
 #film .fade{position:absolute;inset:0;pointer-events:none}
 #film .data{font:400 89px/1 Plex,monospace;letter-spacing:-.055em}
 #film .data span{font:365 57px/1 Manrope;color:#70eaf3;letter-spacing:.01em}
 #film .address{font-size:56px;font-weight:400;color:#ffeed7;letter-spacing:.002em}
 #film .address span{color:#87f3f7}
 #film .byline{font-size:31px;letter-spacing:.02em;line-height:1.45;color:#ffe8d1}
 #film .cite{font-size:28px;margin-top:20px;line-height:1.34;letter-spacing:.01em;color:#e8d6bf}
 `
 document.head.appendChild(style)
 let cut
 window.renderFilm=v=>{
   cut=v.cut
   const row=draw({...v,bare:true})
   return {...row,scene:cut.scene}
 }
 const clamp=x=>Math.max(0,Math.min(1,x))
 const ease=x=>{const k=clamp(x);return k*k*(3-2*k)}
 window.shutter=(index,n)=>{
    const u=clamp((s.time*30-cut.begin)/(cut.end-cut.begin))
    const p=.47*u+.53*ease(u)
    const [x,y,z,height,yaw,angle,fov]=cut.a.map((v,k)=>v+p*(cut.b[k]-v))
    const pos=d.view.target.clone().set(x,y,z)
    const target=cut.ref==='room'?pos:w.player[cut.ref==='horn'?'horn':'trunk'].at(pos)
    w.aim({target,height,yaw,angle,fov})
    sample(index,n)
 }
 const title='<div class="seal">VĀYU</div>'
 const above=t=>'<div class="intro">'+t+'</div>'
 const line=t=>'<div class="subtitle">'+t+'</div>'
 const over=(t,y)=>'<div class="box" style="top:'+y+'%">'+t+'</div>'
 const dim=to=>'<div class="fade" style="background:linear-gradient(to '+to+',#0c0503f5,transparent 35%)"></div>'
 window.caption=({name,elapsed,remain,root})=>{
    let copy='',k=ease(elapsed/.39)*ease(remain/.405)
    switch(cut.scene){
       case 'opening':
          k=ease(Math.min(.9,elapsed+.28)/.57)*ease(remain/.32)
          copy=dim('bottom')+over(title+line('A playable B<span style="margin:0 -.1em 0 -.15em">♭</span> trumpet'),18)
          break
       case 'grip':{
          const keys=s.press.map((f,j)=>`<b style="color:${f>.55?'#150d09':'#fff3db'};background:rgba(102,235,241,${f})">${'JKL'[j]}</b>`).join('')
          copy=dim('bottom')+over('<div class="buttons">'+keys+'</div>'+line('Three valves. Eight paths.'),18.6)
          break
       }
       case 'articulation':
          copy=dim('bottom')+over(above('Slow motion')+'The tongue releases air.',17.5)
          break
       case 'air':
          copy=dim('top')+over(above('Air in the lungs')+'<div class="data">'+s.thorax.toFixed(2)+'<span> L</span></div>',78.5)
          break
       case 'field':
          copy=dim('bottom')+over(above('Slow motion')+'Waves at the bell',18)
          break
       case 'signature':
          k=ease(elapsed/.79)
          copy=dim('top')+dim('bottom')+over(title+'<div class="address">playtime.sh<span>/vayu</span></div>',17.5)+
           over('<div class="byline">Saurabh Arora · Built with OpenAI Codex</div>'+
           '<div class="cite">Lungs adapted from TotalSegmentator v3<br>Jakob Wasserthal · University Hospital Basel<br>CC BY 4.0 · playtime.sh/vayu#credits</div>',80)
          break
    }
    main.innerHTML='<div class="over" style="opacity:'+k+'">'+copy+'</div>'
 }
}
