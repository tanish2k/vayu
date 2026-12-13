import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {Chamber,RadiationMap,Telemetry} from '../../build/vayu/fields.mjs'
import {Session,phrase,fourths,mutes,readScore,storeScore,rate} from '../../build/vayu/sound.mjs'

const module=new WebAssembly.Module(readFileSync('build/inserts/performer.wasm'))
for(const [index,mute] of mutes.entries()){
 test('muted bell inspection matches the audio solver and follows the same clock · '+mute,async()=>{
    const bytes=Uint8Array.from(gunzipSync(readFileSync('engine/bell/mutes/'+mute+'.gz'))).buffer
    const chamber=new Chamber(bytes,mute)
    const field=await RadiationMap.insert(bytes,index+5,chamber)
    assert.equal(field.id,index+5)
    const player=new Session(module)
    const telemetry=new Telemetry()
    const reference=[0,0],difference=[0,0],probe=[0,0,0],error=[0,0,0]
    let count=0,project=0
    for(const score of [fourths(mute),phrase({note:65,hold:1.39,dry:true,mute}),phrase({note:74,hold:1.25,dry:true,mute})]){
       const l=new Float32Array(480),r=l.slice()
       player.send({type:'play',score:readScore(storeScore(score))})
       player.send({type:'view',value:true})
       for(let i=0;i<score.duration;i+=l.length){
          player.render(l,r)
          if(i% (l.length*4) || player.time<rate*.05)continue
          const sensors=player.read()
          assert.equal(sensors[22],0)
          const ptr=player.e.ringing()
          assert.ok(ptr)
          const ringing=new Float32Array(player.e.memory.buffer,ptr,96).slice()
          telemetry.accept({sensors,ringing,frames:player.time,replay:true})
          telemetry.settle(.04)
          const s=telemetry.state
          assert.equal(s.radiator,index+5)
          const begin=performance.now()
          assert.ok(field.update(s))
          project+=performance.now()-begin
          const disk=field.disk()
          for(const [k,key] of ['pressure','flow'].entries()){
             const target=k?s.flux:s.bellPressure
             reference[k]+=target**2
             difference[k]+=(disk[key]-target)**2
          }
          if(count++%10)continue
          const z=3,radius=13
          assert.equal(field.at(0,mute==='harmon'?36:24),null)
          assert.equal(field.history(s,0,mute==='harmon'?36:24),null)
          const line=field.history(s,z,radius)
          assert.equal(line.pressure.length,577)
          for(const offset of [0,47,279,576]){
             assert.ok(field.update(s,offset))
             const point=field.at(z,radius)
             for(const [k,key] of ['pressure','axial','radial'].entries()){
                probe[k]+=point[key]**2
                error[k]+=(point[key]-line[key][576-offset])**2
             }
          }
       }
    }
    const relative=difference.map((e,k)=>Math.sqrt(e/reference[k]))
    const local=error.map((e,k)=>Math.sqrt(e/probe[k]))
    console.log(mute,count,'snapshots',relative,local,'per projection',project/count,'ms')
    assert.ok(relative.every(v=>v<.015))
    assert.ok(local.every(v=>v<.0005))
    assert.equal(field.update({...telemetry.state,radiator:1}),false)
    assert.equal(field.at(0,0),null)
    assert.equal(field.disk(),null)
 })
}
