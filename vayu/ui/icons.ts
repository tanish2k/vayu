const lines={
 playlist:'M3 5h18M3 12h11M3 19h7M17 11l5 4-5 4z',
 repeat:'M3 11V8a3 3 0 0 1 3-3h14m-3-3 3 3-3 3m4 5v3a3 3 0 0 1-3 3H4m3 3-3-3 3-3',
 more:'M4 11a1 1 0 1 1 0 2 1 1 0 0 1 0-2m8 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2m8 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2',
 chevron:'M6 15l6-6 6 6',
 right:'M9 5l7 7-7 7',
 left:'M15 5l-7 7 7 7',
 close:'M6 6l12 12M6 18 18 6',
 fullscreen:'M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5M3 15v5a1 1 0 0 0 1 1h5m6 0h5a1 1 0 0 0 1-1v-5',
 leave:'M3 9h6V3m6 0v6h6m-18 6h6v6m6 0v-6h6',
 volume:'M3 9h4l5-4v14l-5-4H3z M16 8a5.5 5.5 0 0 1 0 8 M19 5a10 10 0 0 1 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 10l5 5m-5 0 5-5',
 keys:'M3 5h18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M5 9h.4m4 0h.4m4 0h.4m4 0h.4 M5 12h.4m4 0h.4m4 0h.4m4 0h.4 M8 15h8',
 adjust:'M4 3v9m0 5v4M12 3v3m0 5v10M20 3v9m0 5v4M1.5 14.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0M9.5 8.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0M17.5 14.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0',
 record:'M12 2.5a9.5 9.5 0 1 1-.001 19A9.5 9.5 0 0 1 12 2.5M12 7a5 5 0 1 1-.001 10A5 5 0 0 1 12 7',
 play:'M6.2 3.7Q6 2.2 7.7 3.3l13 8q1.15.65 0 1.4l-13 8q-1.7 1-1.5-.3Z',
 stop:'M5 5h14v14H5z',
 pause:'M7 4h3v16H7zM14 4h3v16h-3z',
 reset:'M3 11a9 9 0 1 1 2.2 7 M3 5v6h6',
 drag:'M12 2v20M2 12h20M8.5 5.5 12 2l3.5 3.5M8.5 18.5 12 22l3.5-3.5M18.5 8.5 22 12l-3.5 3.5M5.5 8.5 2 12l3.5 3.5',
 save:'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
 skip:'M6 5l11 7-11 7zM19 5v14',
 hide:'M1.5 12Q6 5.5 12 5.5t10.5 6.5Q18 18.5 12 18.5T1.5 12M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 section:'M12 3a9 9 0 1 0 0 18V3zm4 2l2 2m0 4l3 3m-5 1l3 3',
 pressure:'M3 13h3l2-8 4 14 3-12 2 6h4'
}
export type Icon=keyof typeof lines
export const icon=(id:Icon)=>'<svg class="icon '+id+'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+lines[id]+'"/></svg>'
export const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
export const svg=(id:string)=>document.getElementById(id)! as unknown as SVGElement
export const txt=(label:HTMLElement,value:string)=>{if(label.textContent!==value)label.textContent=value}
export const active=(b:HTMLElement,v:boolean)=>{
 if((b.getAttribute('aria-pressed')==='true')!==v||!b.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',String(v))
}
export function img(id:string,n:Icon){
 const b=el(id)
 if(b.dataset.show!==n){b.innerHTML=icon(n);b.dataset.show=n}
}
export function action(id:string,iconId:Icon|undefined,title:string,hidden=false){
 return '<button type="button" class="tool" id="'+id+'" aria-label="'+title+'" title="'+title+'" '+(hidden?'hidden':'')+'>'+(iconId?icon(iconId):'')+'</button>'
}
export function bind(id:string,press:()=>void){
 el(id).addEventListener('click',ev=>{
   if(ev.detail>0)el(id).blur()
   press()
 })
}
export function hold(button:HTMLElement,fn:(isOn:boolean,who:string)=>void){
 const pressed=new Set<number>()
 button.addEventListener('pointerdown',e=>{
   if(e.button!==0)return
   e.preventDefault();button.setPointerCapture(e.pointerId)
   pressed.add(e.pointerId);fn(true,'ptr'+e.pointerId)
 })
 const end=(e:PointerEvent)=>{
   if(pressed.delete(e.pointerId))fn(false,'ptr'+e.pointerId)
 }
 button.addEventListener('lostpointercapture',end)
 button.addEventListener('pointerup',end)
 button.addEventListener('pointercancel',end)
 button.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&!e.repeat){e.preventDefault();fn(true,'button')}
 })
 button.addEventListener('keyup',e=>{if(e.key==='Enter')fn(false,'button')})
 button.addEventListener('blur',()=>fn(false,'button'))
}
