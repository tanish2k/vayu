export {Performer} from '../../app/sound'
export {gesture,body} from '../../app/concert'
import keys from '../../app/generated/controls.json'
export {keys}
export const names=keys.map(p=>p.name)
export const defaults=Object.fromEntries(keys.map(p=>[p.name,p.init]))
export * from '../performance/session'
export {PlayerControls,hands,command,registerPosition} from '../performance/hands'
