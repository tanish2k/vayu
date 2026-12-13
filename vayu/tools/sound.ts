export {Performer} from '../../app/sound'
export {gesture,body} from '../../engine/concert'
import keys from '../../engine/controls.json'
export {keys}
export const names=keys.map(p=>p.name)
export const defaults=Object.fromEntries(keys.map(p=>[p.name,p.init]))
export * from '../../engine/session'
export {PlayerControls,hands,command,registerPosition,standard} from '../../engine/hands'
export {studies} from '../etudes'
export {programme,performanceScore} from '../performance/programme'
export {inflect} from '../../engine/inflection'
export {phrase,pitch} from '../performance/breath'
export {Score} from '../../engine/score'
export {brass} from '../../engine/brass/trumpet'
export {threeFeet} from '../room-score'
export {readScore,storeScore} from '../../engine/recording'
export {wave} from '../../engine/wave'
export {echo,echoes} from '../performance/echo'
export {fourths} from '../performance/fourths'
