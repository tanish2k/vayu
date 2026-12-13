// Capture the score that the browser also plays, including its release.
import {mkdirSync,writeFileSync} from 'node:fs'
import {echo,echoes,fourths,mutes,storeScore} from '../../build/vayu/sound.mjs'
import {render,root} from './render.mjs'
mkdirSync(root,{recursive:true})
function save(id,score){
  const audio=render(score)
  const path=root+'/'+id
  writeFileSync(path+'.f32',Buffer.from(audio.buffer))
  writeFileSync(path+'.json',storeScore(score))
}
for(const note of echoes)save('echo-'+note,echo(note))
for(const mute of mutes)save('fourths-'+mute,fourths(mute))
