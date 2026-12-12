import {ShaderMaterial,Vector3,Matrix4} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {contents} from '../stage/forms'
import {Simulation,respiration,expansion,sinuses,profileAt,oralSection} from '../../engine/library'
import {figure,oralFrame} from '../stage/player'
import {Throat} from '../stage/throat'
import {AirField} from '../stage/airfield'
import {V,Z} from '../stage/space'

const sim=await Simulation.create({automatic:false})
const player=await figure(new ShaderMaterial())
const f=new AirField(),t=new Throat(f)
const check=(test:boolean,what:string)=>{if(!test)throw Error(what)}
let peak=0,skew=0,volume=0,areas=0,ducts=0,noseError=0,branches=0,neck=0,cubic=0
const scenarios=[
 {inhale:1},{inhale:0,effort:.49},{seal:1},{seal:0,tension:.417},{effort:.7,tension:.75},{effort:0}
]
for(const h of scenarios){
  sim.motor(h)
  sim.render('seal' in h?8240:19200)
  for(let frame=0;frame<11;frame++){
    const s=sim.render(376).state
    s.lift=1
    player.update(s)
    f.update(s,.016)
    t.update(s,player,.016,1,1,1)
    for(const c of t.sinuses){
       const h=sinuses[c.index]
       check(c.root.visible,'Empty sinus')
       const i=c.index<2?1:2
       const at=h.site-(i===1?59:71)
       const k=at*(t.nasal[i].steps/11)
       const centre=t.nasal[i].points[k]
       const base=player.head.at(c.inlet)
       neck=Math.max(neck,Math.abs(c.inlet.distanceTo(c.outlet)-h.length))
       check(base.distanceTo(centre)<15,'Ostium outside duct')
       cubic=Math.max(cubic,Math.abs(contents(c.sac.geometry)*.001-h.volume))
       check(neck<.0001&&cubic<.00001,'Wrong shunt volume or neck')
       branches++
       if(frame===0&&areas===0){
          const geo=c.sac.geometry.clone().translate(...c.sac.position.toArray())
          geo.computeBoundingBox()
          const box=geo.boundingBox!
          const bvh=new MeshBVH(geo)
          check(i===1?box.min.x>0:box.max.x<0,'Septum crossing '+c.index)
          const airway=new MeshBVH(t.nasal[i].geometry.clone())
          c.root.updateMatrixWorld(true)
          check(airway.intersectsGeometry(c.tube.geometry,c.root.matrixWorld),'Detached neck '+c.index)
          for(const o of t.sinuses.slice(c.index+1)){
             check(!bvh.intersectsGeometry(o.sac.geometry,new Matrix4().makeTranslation(o.sac.position)),
                'Collision between cavities '+c.index+' and '+o.index)
          }
          check(bvh.intersectsGeometry(c.tube.geometry,new Matrix4()),'Detached sac '+c.index)
       }
    }
    const lateral=Z.clone().applyQuaternion(oralFrame(player,s).q)
    for(const d of t.all){
      const attr=d.geometry.getAttribute('position')
      check(attr.array.every(Number.isFinite),'Nonfinite airway')
      for(let j=0;j<=d.steps;j++){
         const n=d.sides
         const p=d.points[j]
         const at=(k:number)=>V().fromBufferAttribute(attr,j*n+k%n).sub(p)
         const a=V()
         for(let k=0;k<n;k++)a.add(at(k).cross(at(k+1)))
         const area=a.length()*.5,corr=n*Math.sin(Math.PI*2/n)/(Math.PI*2)
         const radius=d.width[j]*d.depth[j]*Math.PI
         if(d.name==='nose'){
            const target=d===t.nasal[0]&&j>=30?s.areas[58]+(s.palate-s.areas[58])*((j-30)/5)**2*(3-2*((j-30)/5))
                        :profileAt(s,d.indexOf[j]).area
            const err=Math.abs(radius-target)
            noseError=Math.max(noseError,err)
            check(err<.0002,'Nasal discrepancy at '+d.indexOf[j]+' '+err)
            check(Math.abs(area/corr-target)<.02,'Bad nasal mesh near '+d.indexOf[j])
            ducts++
         }
         if(d!==t.duct||j%4||j<40||j>148)continue
         const site=j/4+14
         const target=site===24?s.throat:s.areas[site]
         check(Math.abs(radius-target)<.0002,'Area mismatch at '+site)
         const relative=Math.abs(area/(site===24?1:corr)-target)/target
         peak=Math.max(relative,peak);areas++
         check(relative<.002,'Surface area mismatch at '+site)
         if(site>=31){
            const v=at(0).normalize().distanceTo(lateral)
            skew=Math.max(skew,v)
            check(v<.0002,'Lateral axis mismatch at '+site)
         }
      }
    }
    const [common,left,right]=t.nasal
    check(common.indexOf[0]===52&&common.indexOf[common.steps]===58,'Nose fork')
    check(left.indexOf[0]===59&&left.indexOf[left.steps]===70,'Left nostril')
    check(right.indexOf[0]===71&&right.indexOf[right.steps]===82,'Right nostril')
    const b=respiration(s)
    volume=Math.max(volume,Math.abs(b.mouth-s.jaw))
    check(Math.abs(s.muscle+s.recoil-s.alveolar)<.003,'Chest equilibrium')
    if(h.inhale===1)check(b.cornerOut<0&&b.noseIn>0&&s.lungFlow<0,'Inspiration direction')
    if(h.seal===1)check(s.areas[49]<1,'Tip closure')
  }
}
console.log({areas,peak,skew,volume,ducts,noseError,branches,cubic,neck})
check(volume<.00002,'Oral volume')
