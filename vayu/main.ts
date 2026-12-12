import * as T from 'three'
import {maps} from './stage/pattern'
import {Room} from './stage/room'
import {salon} from './stage/salon'
import {Throat} from './stage/throat'
import {Lungs} from './stage/lung'
import {AirField} from './stage/airfield'
import {glass} from './stage/glass'
import {Lens} from './stage/optics'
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
 
const state=initial()
const lens=new Lens(renderer)
async function start(){
 const player=await figure(glass(lens))
 const stock=await maps()
 const bench=salon(stock)
 const room=new Room(stock);scene.add(bench);lens.room.add(room.root)
 const horn=new Trumpet(await steel())
 lens.glass.add(player.skin)
 const air=new AirField()
 const lungs=new Lungs(air)
 const throat=new Throat(air)
 scene.add(horn.root,lungs.root,throat.root)
 const test=(lift=1,angles=[0,0],eye=[245,694,50],h=525,press=[0,0,0],cut=0,shown=true,fov=15)=>{
    view.fov=fov
    state.lift=lift;state.press=press;player.update(state);player.trunk.place(lungs.root);lungs.root.visible=shown;throat.update(state,player);throat.root.visible=shown;air.update(state,.02);player.horn.place(horn.root);horn.update(state,cut);player.skin.visible=shown
    const r=h*.5/Math.tan(view.fov*deg/2)
    lens.focalDistance=r
    const a=angles[0]*deg,b=angles[1]*deg
    view.aspect=innerWidth/innerHeight
    view.position.setFromSphericalCoords(r,Math.PI*.5-b,a).add(V(...eye))
    view.lookAt(V(...eye));view.updateProjectionMatrix()
    lens.resize(innerWidth,innerHeight)
    lens.render(scene,view,state.time)
    return [player.horn.v,...player.shoulders,...player.elbows,...player.wrists].map(v=>v.toArray().map(Math.round))
 }
 const info=test()
 Object.assign(window,{vayu:{test,lens,room,bench,player,horn,air,lungs,throat,view,renderer,scene,state,info}})
}
void start()
