// Project type and physical readings at display resolution after the
// scene has passed through the lens. Opacity follows the edit clock.
export function titles(){
 const style=document.createElement('style')
 style.textContent=`
 *,*::before,*::after{transition:none!important;animation:none!important;cursor:none!important}
 #film{
   position:fixed;inset:0;z-index:2000;overflow:hidden;pointer-events:none;
   color:#fff3dc;font-family:Manrope,sans-serif;font-weight:380;
   line-height:1.17;letter-spacing:-.024em;
   text-shadow:0 2px 9px #190703be,0 1px 30px #15070266;
   --brass:#ffc681;--signal:#82edf0
 }
 #film .over{position:absolute;inset:0}
 #film .shade{position:absolute;inset:0}
 #film .legend{position:absolute;white-space:nowrap}
 #film .mark{font-size:116px;font-weight:265;letter-spacing:.35em;padding-left:.35em;line-height:1.28}
 #film .sub{font-size:37px;line-height:1.3;font-weight:370;letter-spacing:.024em}
 #film .indexline{color:var(--brass);font:400 22px/1.42 Plex,monospace;text-transform:uppercase;letter-spacing:.122em;margin-bottom:20px;display:flex;align-items:center;gap:20px}
 #film .indexline:before{content:"";display:inline-block;width:55px;height:1px;background:currentColor}
 #film .label{font-size:51px;letter-spacing:-.025em}
 #film .strong{font-size:73px;line-height:1.14;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
 #film .num{font:350 63px/1.15 Plex,monospace;letter-spacing:-.058em}
 #film .unit{padding-left:13px;font:340 40px/1 Manrope,sans-serif;color:var(--signal);letter-spacing:-.015em}
 #film .detail{font-size:31px;letter-spacing:0;line-height:1.44;color:#ead8c0;margin-top:13px}
 #film .key{display:inline-block;font:435 31px/51px Manrope,sans-serif;width:52px;border:1.5px solid #93eff1cc;
    color:#fff2de;text-align:center;border-radius:9px;margin-right:10px;letter-spacing:0;background:#0c090675;vertical-align:4px}
 #film .credit{font-size:32px;font-weight:390;line-height:1.56;color:#ffe9cb;letter-spacing:0}
 #film .license{position:absolute;bottom:65px;left:100px;right:100px;text-align:center;font:415 25px/1.53 Manrope,sans-serif;color:#d8c5ac;letter-spacing:.022em}
 #film .link{font-size:60px;line-height:1.36;letter-spacing:.008em;font-weight:370}
 #film .link span{color:var(--signal)}
 #film .rule{display:block;height:1px;margin:32px auto;width:192px;background:linear-gradient(to right,transparent,#efa664,transparent)}
 #film i{font-family:Georgia,serif}
 #book[open]{width:1504px;height:910px;--fs:25px;--gutter:88px;box-shadow:0 36px 184px 80px #0703028c}
 #book .preface{padding:65px 81px}
 #book .preface h2{font-size:67px}
 #book .preface p{font-size:23px}
 #book .frontispiece{grid-template-columns:41fr 59fr}
 #book blockquote{font-size:39px;line-height:1.27}
 #book .leaf{width:100%;padding:65px 126px}
 #book .sourcebook h3{font-size:59px}
 #book h2{font-size:68px}
 #book .folio{font-size:21px}
 #leaf{scrollbar-width:none}
 `
 document.head.appendChild(style)
 const place=(x,y,content,align='left')=>`<div class="legend" style="left:${x}%;top:${y}%;text-align:${align};transform:translate(${align==='center'?'-50%':align==='right'?'-100%':'0'},-50%)">${content}</div>`
 const shade=(a='top',portion=46,strength=.83)=>`<div class="shade" style="background:linear-gradient(to ${a},rgba(8,4,2,${strength}) 0%,transparent ${portion}%)"></div>`
 const mark='<div class="mark">VĀYU</div>'
 const small=t=>`<div class="indexline">${t}</div>`
 const label=t=>`<div class="label">${t}</div>`
 const note=t=>`<div class="detail">${t}</div>`
 const value=(n,u)=>`<div class="num">${n}<span class="unit"> ${u}</span></div>`
 const key=(k,q)=>`<span class="key" style="background:rgba(64,237,241,${q});color:${q>.5?'#100a04':'#fff2de'}">${k}</span>`
 const legend='TotalSegmentator v3 · Jakob Wasserthal, University Hospital Basel · Lung shapes adapted under CC BY 4.0'
 window.caption=({name,t,u,p,elapsed,remain,root,byId,mix,ease,use,s,clean,bare,phase,w,ui,d,switched})=>{
   if((name==='book'||name==='archive')&&ui.book.open){
     // Move inside the actual notebook. Keep the title and byline
     // readable at the size of the small distribution copy.
     const book=byId('book')
     const first=name==='book'
     book.style.transformOrigin=first?'56% 39%':'50% 36%'
     const zoom=first?mix(1,1.13,ease(u,-.16,1.29)):mix(1.08,1.157,ease(u,-.17,1.2))
     book.style.transform=`scale(${zoom})`
     byId('leaf').scrollTop=first?0:mix(0,39,ease(u,.075,1.086))
   }
   if(clean||bare){root.replaceChildren();return}
   let opacity=ease(elapsed,0,.5)*ease(remain,0,.377)
   let text='',bg='',distance=13
   switch(name){
      case 'invitation':
        text=place(77.8,65.8,mark+'<div class="sub">A playable B<span style="margin:0 -.11em 0 -.145em;font-size:.96em">♭</span> trumpet</div>','center')
        opacity=ease(elapsed,.225,1.33)*ease(remain,.12,1.01)
        distance=20
        break
      case 'enter':
        text=place(66.55,28.4,small('In the browser')+label('Every sound is modelled.')+note('No instrument samples.'))
        opacity=ease(elapsed,.27,.97)*ease(remain,1.985,2.75)
        break
      case 'performance':
        text=place(77.33,87.4,`<div class="sub" style="font-size:35px">${key('J',s.press[0])}${key('K',s.press[1])}${key('L',s.press[2])} &nbsp; Press the valves</div>`,'center')
        opacity=ease(elapsed,.54,1.16)*ease(remain,.28,.88)
        break
      case 'respiration':
        bg=shade('left',52,.9)
        text=place(76.2,53,small('01 &nbsp; Breath')+value(s.thorax.toFixed(2),'L')+note('Air in the lungs'))
        break
      case 'tongue':
        bg=shade('top',34,.72)
        text=place(57,85,small('02 &nbsp; Articulation')+label('The tongue releases air.'))
        break
      case 'membrane':
        bg=shade('top',36,.84)
        text=place(64,84.6,small('03 &nbsp; Lip opening · Slow motion')+value(Math.max(0,s.open).toFixed(2),'mm²'))
        break
      case 'paths':
        bg=shade('top',43,.87)
        text=place(6.1,85.5,small('04 &nbsp; Valve combinations')+label('Three valves. Eight paths.'))
        break
      case 'shine':
        break
      case 'wave':
        bg=shade('bottom',39,.79)
        text=place(6.1,15.7,small('05 &nbsp; Slow motion')+label('Pressure waves travel both ways.'))
        break
      case 'player':
        text=place(77.76,87.4,`<div class="sub" style="font-size:34px">Trackpad &nbsp; <span style="color:var(--signal)">↕</span> Breath &nbsp; · &nbsp; <span style="color:var(--signal)">↔</span> Tension</div>`,'center')
        break
      case 'return':
        text=place(78.7,82.5,`<div class="sub"><i style="font-size:58px">Three feet away</i></div>${note('One uninterrupted performance')}`,'center')
        opacity=ease(t,78.79,79.79)*ease(t,84.34,83.39)
        distance=16
        break
      case 'close':
        text=place(68,44,mark+'<div class="link">playtime.sh<span>/vayu</span></div><span class="rule"></span><div class="credit">By Saurabh Arora<br>Built with OpenAI Codex</div>','center')
        text+=`<div class="license">${legend}<br>playtime.sh/vayu#credits</div>`
        opacity=ease(elapsed,.019,.58)
        distance=8
        break
   }
   root.innerHTML=text?`<div class="over" style="opacity:${opacity}">${bg}<div class="over" style="transform:translateY(${(1.-opacity)*distance}px)">${text}</div></div>`:''
 }
}
