import * as T from 'three'
import {figure} from './stage/player'
import {Trumpet} from './stage/trumpet'
import {steel} from './stage/pistons'
import {initial} from './stage/state'
import {V,deg} from './stage/space'
const canvas=document.querySelector<HTMLCanvasElement>('#stage')!
const opts=new URLSearchParams(location.search)
const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:opts.has('test')})
const view=new T.PerspectiveCamera(15,1,5,16000)
const scene=new T.Scene()
const light=new T.DirectionalLight(0xffdfc6,2.63)
light.position.set(370,920,540)
const edge=new T.DirectionalLight(0xff9b5e,4.6)
edge.position.set(-740,850,-970)
scene.add(light,edge,new T.HemisphereLight(0xfff0ec,0x643632,.75))
scene.background=new T.Color(0x211815)
const state=initial()
async function start(){
 const player=await figure(new T.MeshStandardMaterial({color:0xac8881,roughness:.33}))
 const horn=new Trumpet(await steel())
 scene.add(player.skin,horn.root)
 const test=(lift=1,angles=[0,0],eye=[245,694,50],h=525,press=[0,0,0],cut=0,shown=true)=>{
    state.lift=lift;state.press=press;player.update(state);player.horn.place(horn.root);horn.update(state,cut);player.skin.visible=shown
    const r=h*.5/Math.tan(view.fov*deg/2)
    const a=angles[0]*deg,b=angles[1]*deg
    view.aspect=innerWidth/innerHeight
    view.position.setFromSphericalCoords(r,Math.PI*.5-b,a).add(V(...eye))
    view.lookAt(V(...eye));view.updateProjectionMatrix()
    renderer.setSize(innerWidth,innerHeight)
    renderer.render(scene,view)
    return [player.horn.v,...player.shoulders,...player.elbows,...player.wrists].map(v=>v.toArray().map(Math.round))
 }
 const info=test()
 Object.assign(window,{vayu:{test,player,horn,view,renderer,scene,state,info}})
}
void start()
