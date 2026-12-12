// Draw both publication plates from the actual browser scene. The offline
// Vayu.html keeps full texture quality and has no live background clock.
import {visit} from './look.mjs'
import {mkdirSync} from 'node:fs'
mkdirSync('vayu/public',{recursive:true})
export async function card(pose='lift',width=2400,file='vayu/public/share.jpg'){
  const height=Math.round(width*21/40)
  await visit(async p=>{
    await p.evaluate(async pose=>{
      document.querySelector('#skip').hidden=true
      const lift=pose==='lift'
      const v=window.vayu
      const plate=document.createElement('div')
      plate.innerHTML=`<div style="letter-spacing:.405em;padding-left:.405em;font-size:6.04vw;line-height:1.20;font-weight:295">VĀYU</div>
       <div style="font:400 1.58vw/1.4 Manrope,sans-serif;letter-spacing:.14em;padding-top:.78vw">B♭ Trumpet</div>`
      plate.style.cssText='position:fixed;text-align:center;left:76%;top:'+(lift?29:75)+'%;transform:translate(-50%,-50%);color:#fff0db;text-shadow:0 .22vw 1.75vw #170707;'
      document.body.appendChild(plate)
      v.state.time=3.2
      if(lift)v.test(.795,[17,4],[334,631,50],630)
      else v.test(1,[13,6],[355,644,29],639)
      await document.fonts.ready
    },pose)
    await p.screenshot({path:file,type:'jpeg',quality:96})
  },{width,height})
}
if(process.argv.includes('--proof')){
   for(const id of ['lift','play'])await card(id,720,'build/vayu/'+id+'Proof.png.jpg')
}else{
   await card(process.argv.includes('--play')?'play':'lift')
   await visit(async p=>{
      await p.evaluate(()=>{document.querySelector('#skip').hidden=true;window.vayu.test(.73,[46,3],[149,595,80],759)})
      await p.screenshot({path:'vayu/book/portrait.jpg',type:'jpeg',quality:92})
   },{width:858,height:1152})
}
