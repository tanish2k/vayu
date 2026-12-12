import {threeFeet} from './room-score'
import {Score} from '../engine/score'
import {registerPosition as r} from '../engine/hands'
import type {Reprise} from '../engine/session'

// A few phrases for the player. Each time is in seconds.
// The valve names refer to the fingers of the right hand.
const open=[0,0,0],J=[1,0,0],K=[0,1,0],L=[0,0,1]
const JK=[1,1,0],KL=[0,1,1],JL=[1,0,1],all=[1,1,1]

function still(){
   return new Score('First breath',57039,{
      tension:r(1),air:1.1,room:.412,motion:1.06,attack:1.39,release:1.27
    })
    .at(.21,{inhale:.77}).to(.404,{inhale:1}).to(.698,{inhale:0})
    .at(.875,{effort:.147})
    .to(1.32,{effort:.215})
    .to(2.21,{effort:.288,aperture:.512,vibrato:.035})
    .to(2.62,{effort:.262,aperture:.508,grip:.984})
    .to(3.68,{effort:.421,aperture:.5,grip:1.023})
    .to(4.42,{effort:.379,grip:1.01,vibrato:.118})
    .to(5.23,{effort:.295,grip:1,aperture:.506,vibrato:.097})
    .to(5.97,{effort:.191,vibrato:.033})
    .at(6.074,{effort:0})
    .finish(7.64)
}
function evening(){
   return new Score('After hours',948243,{tension:r(1),motion:1.14,room:.53,attack:1.12})
    .at(.135,{inhale:.866}).to(.469,{inhale:.24})
    .at(.552,{inhale:0,valves:JK}).at(.764,{effort:.344})
    .to(1.372,{effort:.446}).at(1.408,{valves:J})
    .to(1.886,{effort:.336})
    .at(1.962,{valves:open})
    .to(2.271,{effort:.503}).to(2.715,{effort:.383})
    .at(2.741,{valves:J})
    .at(2.893,{valves:JK})
    .to(3.481,{effort:.291,vibrato:.147})
    .at(3.503,{effort:0})
    .at(4.146,{valves:open,vibrato:.011})
    .at(4.445,{effort:.327})
    .to(4.683,{effort:.468})
    .at(4.786,{valves:K})
    .at(4.971,{valves:J})
    .to(5.578,{effort:.338})
    .at(5.739,{valves:JL})
    .to(6.192,{effort:.421,vibrato:.085}).to(6.975,{effort:.286})
    .at(7.044,{effort:0,release:1.08})
    .at(7.926,{valves:open,tension:r(0)})
    .at(8.111,{inhale:.77})
    .to(8.455,{inhale:0})
    .at(8.586,{effort:.355})
    .to(9.221,{effort:.409,vibrato:.036})
    .at(9.237,{valves:K}).to(9.966,{effort:.298})
    .at(10.034,{valves:open})
    .to(10.995,{effort:.424,vibrato:.26}).to(12.204,{effort:.235,vibrato:.083})
    .at(12.338,{effort:0})
    .finish(13.72)
}

function valves(){
   const b=new Score('Eight paths',524169,{tension:r(1),room:.29})
    .at(.121,{inhale:.738})
    .to(.433,{inhale:0})
    .at(.551,{effort:.395})
   b.to(1.21,{effort:.552})
   .at(1.294,{valves:K})
   .at(1.826,{valves:J})
   .at(2.31,{valves:JK})
   .at(2.768,{valves:L})
   .at(3.427,{valves:KL})
   .at(4.103,{valves:JL})
   .at(4.674,{valves:all})
   .to(5.16,{effort:.379})
   .at(5.287,{effort:0})
   .at(5.927,{valves:JL})
   .at(6.069,{effort:.429})
   .at(6.559,{valves:KL}).at(6.788,{valves:L})
   .at(6.997,{valves:J})
   .at(7.251,{valves:K})
   .at(7.664,{valves:open})
   .to(8.141,{effort:.496})
   .to(8.892,{effort:.224})
   .at(8.915,{effort:0})
   return b.finish(10.345)
}
export const studies:(()=>Reprise)[]=[still,evening,valves,threeFeet]
