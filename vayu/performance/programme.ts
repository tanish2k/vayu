import {upstairs} from './upstairs'
import {meridian} from './meridian'
import {perform} from './player'
import type {Reprise} from '../../engine/session'
export const programme=[upstairs,meridian]
const scores:Reprise[]=[]
export function performanceScore(index:number){
 return scores[index]??=perform(programme[index])
}
