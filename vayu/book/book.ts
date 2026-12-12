import {icon,action,bind,el} from '../ui/icons'
import {pageFor,tabs} from './pages'
import {names,type Part} from '../stage/pick'

// Keep each paper link shareable. Native dialog semantics isolate keyboard,
// pointer, selection and scrolling from a playing surface underneath.
export class Book {
  private dialog:HTMLDialogElement
  private page:HTMLElement
  private current=''
  private positions=new Map<string,number>()
  private trail=0
  get open(){return this.dialog.open}
  constructor(private before:()=>void,private visit:(p?:Part)=>void,playlist:()=>void){
    document.body.insertAdjacentHTML('beforeend',`<dialog id="book" aria-label="About VĀYU">
      <div class="booktop"><span aria-hidden="true">VĀYU</span>
        <div class="index" role="navigation" aria-label="Notebook">
          ${Object.entries(tabs).map(([id,value])=>`<a href="#${id}">${value}</a>`).join('')}
        </div>
        ${action('closeNotes','close','Close notes')}
      </div>
      <div id="leaf" tabindex="0" role="region" aria-label="Notebook page"></div>
    </dialog>`)
    this.dialog=el('book')
    this.page=el('leaf')
    for(const id of ['about','readNotes'])bind(id,()=>this.show())
    bind('closeNotes',()=>this.close())
    this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close()})
    this.dialog.addEventListener('keydown',e=>{
       if(this.open&&e.code==='KeyN'&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&!e.repeat){e.preventDefault();e.stopPropagation();this.close()}
    })
    this.dialog.addEventListener('click',e=>{
       if(e.target===this.dialog){
          const b=this.dialog.getBoundingClientRect()
          if(e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom)this.close()
          return
       }
       if(!(e.target instanceof Element))return
       const target=e.target.closest<HTMLElement>('[data-visit],[data-play],[data-playlist],a[href^="#"]')
       if(!target||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
       if(target.hasAttribute('data-playlist')){
          this.close()
          playlist()
       }else if(target.matches('a')){
          e.preventDefault()
          this.show(target.getAttribute('href')!.slice(1))
       }else{
          const part=target.dataset.visit as Part|undefined
          if(part&&!Object.hasOwn(names,part))return
          this.close()
          this.visit(part)
       }
    })
    window.addEventListener('popstate',()=>this.follow())
    window.addEventListener('hashchange',()=>this.follow())
  }
  init(){
    const id=location.hash.slice(1)
    if(!pageFor(id))return
    if(history.state?.notebook){this.follow();return}
    try{history.replaceState(history.state,'',location.href.split('#')[0])}catch{}
    this.show(id)
  }
  follow(){
    const id=location.hash.slice(1)
    if(pageFor(id)){
      this.trail=Number(history.state?.notebook)||0
      if(this.current!==id||!this.open)this.display(id,true)
    }else if(this.open)this.dismiss()
  }
  show(id='notes'){
    if(!pageFor(id))return
    if(this.open&&this.current===id){this.page.scrollTop=0;return}
    try{
       history.pushState({notebook:this.trail+1},'','#'+id)
       this.trail++
    }catch{/* An opaque file origin can still navigate inside the dialog. */}
    this.display(id,false)
  }
  private display(id:string,restore:boolean){
    const page=pageFor(id)
    if(!page)return
    if(!this.open){
       this.before()
       this.dialog.showModal()
    }else this.positions.set(this.current,this.page.scrollTop)
    this.current=id
    for(const link of this.dialog.querySelectorAll('.index a')){
       if(link.getAttribute('href')==='#'+page.tab)link.setAttribute('aria-current','page')
       else link.removeAttribute('aria-current')
    }
    this.page.innerHTML=page.body()
    this.page.dataset.page=id
    this.page.setAttribute('aria-label',this.page.querySelector('h2')?.textContent||'Notebook page')
    this.page.focus({preventScroll:true})
    this.page.scrollTop=restore?this.positions.get(id)||0:0
  }
  private dismiss(){
    this.dialog.close()
    this.page.replaceChildren()
    this.current=''
    this.trail=0
  }
  close(){
    if(!this.open)return
    const n=this.trail
    this.dismiss()
    if(n>0){
       history.go(-n)
    }else if(pageFor(location.hash.slice(1))){
       try{history.replaceState(history.state,'',location.href.split('#')[0])}catch{}
    }
  }
}
