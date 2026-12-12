// Closed captions name audible events. A separate scene guide describes
// the visuals, since a slow-motion image can span many notes.
import {start,end} from './vertical.mjs'
import {fps} from './edit.mjs'
import assert from 'node:assert/strict'
const cues=[
   [.06,.92,'Soft intake of breath'],
   [.94,3.08,'A single trumpet note swells'],
   [3.14,5.28,'Two lower notes trail away'],
   [5.49,6.77,'A faint valve click, then quiet'],
   [8.67,9.68,'The player breathes in'],
   [9.73,12.48,'Three notes rise into a held tone'],
   [12.58,15.39,'The phrase steps down and softens'],
   [15.48,16.28,'Short breath'],
   [16.32,19.00,'A low note dips and returns'],
   [19.05,22.56,'The sustained note slowly fades'],
   [22.89,23.80,'Valve click and breath'],
   [23.85,25.76,'Two separate attacks, then a slur'],
   [25.87,28.03,'A clear tone grows louder'],
   [28.07,30.31,'A quick descent'],
   [30.42,31.28,'The player takes a breath'],
   [31.33,34.46,'Several connected notes climb'],
   [34.5,37.71,'The tongue breaks the note.\nTwo softer notes follow.'],
   [37.94,38.81,'Click and breath'],
   [38.86,42.05,'A higher phrase builds in volume'],
   [42.12,45.72,'The pitch steps down and bends'],
   [46.14,47.02,'A slow breath'],
   [47.07,50.47,'One steady note grows brighter'],
   [50.58,54.22,'The sound recedes into the room'],
   [54.27,54.99,'Quick breath'],
   [55.04,57.81,'The trumpet leaps upward'],
   [57.88,60.79,'A high note trembles, then falls'],
   [60.95,63.61,'Two short, low notes with valve clicks'],
   [64.26,65.11,'Audible breath'],
   [65.18,69.45,'A softer phrase in the low register'],
   [69.58,70.24,'Brief breath'],
   [70.28,72.55,'The opening melody returns'],
   [72.59,75.46,'Three descending notes fade'],
   [75.51,77.02,'A click. The player inhales.'],
   [77.11,80.65,'A low B-flat blooms into a long tone'],
   [80.74,84.47,'The pitch sags as the sound dies away'],
   [85.94,87.29,'One last quiet breath']
]
export const chapters=[
  [0,'The first note','A translucent player holds a brass trumpet. A cyan line runs from the chest to the mouthpiece. The title reads VĀYU.'],
  [5.34,'The room','The player sits with the horn across the lap, then lifts it. The film identifies the browser model and its sample-free sound.'],
  [10.56,'Playing','J, K and L light up as the fingers lower the valves. A gauge follows the remaining breath.'],
  [15.42,'Inside the player','Amber airways divide inside five lung lobes. The camera follows the blue trachea to the mouth.'],
  [22.89,'Tongue and lips','A section shows the tongue moving and the lips parting against the mouthpiece. A reading gives the lip opening in square millimetres.'],
  [29.76,'Eight paths','Pressure and flow appear along the tubing. Silver pistons slide past circular ports. The first valve separates into its components.'],
  [42.10,'The bell','The camera moves towards the gold bell. A section reveals the air inside. Arrows change direction. A probe plots six milliseconds of motion.'],
  [54.17,'The hands','The fingers depress the valve buttons. The trackpad controls breath and lip tension.'],
  [63.83,'The notebook','The notebook shows the original brief and the starting text by Fletcher and Rossing.'],
  [69.86,'Replay','The player performs the last phrases of Three feet away. The transport advances through the take.'],
  [75.24,'Return','The camera draws back. The musician lowers the horn. The closing card gives playtime.sh/vayu, the creator and the lung credits.']
]
export function captions(tall=false,vtt=false,depth=false){
   const first=depth?464/fps:tall?start/fps:0,last=depth?686/fps:tall?end/fps:88
   const selected=cues.filter(([a])=>a>=first&&a<last-.1)
   function stamp(n){
      const t=Math.round((n-first)*1000)
      return new Date(t).toISOString().slice(11,23).replace('.',vtt?'.':',')
   }
   let prev=first
   const parts=selected.map(([a,b,text],i)=>{
      b=Math.min(b,last)
      assert.ok(a>=prev&&a<b)
      assert.ok(text.split('\n').every(l=>l.length<=42))
      prev=b
      return `${i+1}\n${stamp(a)} --> ${stamp(b)}\n[${text}]`
   })
   return (vtt?'WEBVTT\n\n':'')+parts.join('\n\n')+'\n'
}
