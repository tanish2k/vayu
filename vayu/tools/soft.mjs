// Hold the original instrument and room fixed. Change only the physical
// instructions over the body of the note. The analysis is in lab/recital.py.
import {mkdirSync,writeFileSync} from 'node:fs'
import {Session,gesture,standard,inflect,rate} from '../../build/vayu/sound.mjs'
import {wasm} from './bench.mjs'

const folder='build/vayu/soft'
mkdirSync(folder,{recursive:true})
const left=new Float32Array(rate/40),right=left.slice()
for(const mode of ['fixed','inflected']){
 for(let note=52;note<=82;note++){
    const seed=32748+note*51
    const voice=new Session(wasm)
    const pose={...standard,...gesture(note,0)}
    voice.send({type:'play',score:{title:'Soft',seed,base:{...pose,pressure:0},
      duration:rate*3,moves:[],automatic:false}})
    const mono=new Float32Array(rate*3)
    for(let j=0;j<120;j++){
       if(j>=4){
          const p={...pose}
          if(mode==='inflected'){
             p.shaping=j<12?pose.shaping:Math.max(.04,pose.shaping*(1-(j-12)/5))
             p.vibrato=.017
             inflect(p,seed,(j-4)/40,note,Math.min(1,(j-4)/9))
          }
          voice.send({type:'pose',values:p,initial:j===4,touch:j===4?note:undefined})
       }
       voice.render(left,right)
       for(let k=0;k<left.length;k++)mono[j*left.length+k]=.5*(left[k]+right[k])
    }
    if(voice.read()[22])throw Error('Pressure limit at '+note)
    writeFileSync(folder+'/'+mode+'-'+note+'.raw',mono)
 }
 console.log('31 soft notes',mode)
}
