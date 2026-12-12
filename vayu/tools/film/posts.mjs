// Only a draft. Nothing here authenticates to X or posts to a service.
export const base='https://playtime.sh/vayu'
export const pictures=[
 ['01-Player',69,'Three feet away','A glass trumpet player in a dark rehearsal room. Amber lungs shine through the arm. A blue line follows the breath into a brass B-flat trumpet. The title reads VĀYU.'],
 ['02-Room',167,'A quiet room','The seated player rests the trumpet across the lap. A shaft of light crosses the floor of the wood-panelled room.'],
 ['03-Hands',395,'Two hands','The J and K keys light up. The player holds two valves down. The display reads written E4 and concert D4.'],
 ['04-Lungs',524,'Breath','A cyan trachea divides between five amber lung lobes. Fine branching airways glow beneath their surfaces. The readout shows the changing volume of air.'],
 ['05-Lips',801,'The lip opening','A section through the lips and metal mouthpiece. A narrow blue jet passes through the vibrating lips. The live reading shows the opening in square millimetres.'],
 ['06-Valves',983,'Eight paths','The valve cases open to show the pistons. Blue paths follow the pressure and flow through the folded instrument.'],
 ['07-Piston',1207,'One piston','A cutaway of the trumpet with the first piston, spring, caps and button laid out in assembly order below the bell.'],
 ['08-Bell',1558,'Waves at the bell','Arrows show the direction of motion inside and outside a section of the trumpet bell. A trace records six milliseconds at a point near the rim.'],
 ['09-Notebook',2054,'The starting text','The research notebook opens to The Physics of Musical Instruments by Neville H. Fletcher and Thomas D. Rossing. It links to ten studies and eighteen sets of measurements.'],
 ['10-Glass',2407,'The last phrase','The camera draws back as the glass musician plays. The words “Three feet away” appear beside the phrase “One uninterrupted performance”.'],
 ['11-Earlier',500,'Earlier glass','The earlier view shows the two amber lungs at full brightness. The upper arm disappears across them, so the lungs appear to float in front of the player.','before'],
 ['12-Depth',500,'Revised glass','At the same instant, the shoulder and elbow stay visible. An amber reflection follows the foreground arm and the lung branches dim behind the thicker glass.','after']
].map(([name,frame,title,alt,match])=>({name,frame,title,alt,match,file:name+'.jpg'}))

export const short=`i wanted to hear the moment air turns into a note.

so i built VĀYU, a B♭ trumpet you can play in your browser.

left hand on the trackpad for breath and lips. right hand on J, K, L for the valves.

headphones on. https://playtime.sh/vayu`
export const thread=[
 [`what happens between a breath and the first note?

i built VĀYU with Codex to explore that question. it’s a B♭ trumpet you can play in your browser.

every sound in this film comes from the model. no recorded trumpet samples.

🎧 https://playtime.sh/vayu`,[]],
 [`this was the first brief.

“One human, one pair of lips, one mouthpiece and one straight brass tube.”

i started with a textbook, The Physics of Musical Instruments by Neville H. Fletcher and Thomas D. Rossing.

https://playtime.sh/vayu#prompts`,[9,2]],
 [`the interesting part is what comes back.

air pushes the lips open. a pressure wave travels down the tube. some of it returns and changes how the lips move on the next cycle.

change the tube and the lips respond differently.`,[5,8]],
 [`try it with two hands.

slide up and down on the trackpad for breath. left and right for lip tension. pinch to change the opening.

J, K and L play the valves. tap Space to articulate. lift your fingers and listen to the note fade.`,[3]],
 [`i made the arm almost invisible so you could see the lungs. they looked like they were floating.

now the glass catches the light. hover to see through it. double-click to watch the five lobes move.

https://playtime.sh/vayu#credits`,[11,12]],
 [`press T and look inside a valve.

you can see the piston cross the ports and the spring push it back. follow the wave out through the bell.

the picture slows down. the music keeps playing at its original speed.`,[6,7]],
 [`the first build was an acoustic workbench called Sotto. the second put a glass musician in a room.

i left the prompts, the timeline, the measurements and the things the model still gets wrong inside the instrument.

press N or visit https://playtime.sh/vayu#notes`,[10]],
 [`one more thing to try.

open Replay and choose “Three feet away”. it’s the performance from the film. the file stores the gestures, so you can watch it again from inside the trumpet.

https://playtime.sh/vayu`,[]]
].map(([text,ids])=>({text,images:ids.map(n=>pictures[n-1])}))
export const credit='Lung surfaces adapted from TotalSegmentator v3 by Jakob Wasserthal, University Hospital Basel (CC BY 4.0). We fitted and simplified the surfaces and added synthetic airways.'
export const attribution='https://doi.org/10.5281/zenodo.22688904'
export const license='https://creativecommons.org/licenses/by/4.0/'
export const tags='https://playtime.sh/vayu#credits'
export const lengthOf=post=>[...post.normalize('NFC').replaceAll(/https?:\/\/[^\s]+/g,'x'.repeat(23))].reduce((n,ch)=>{
   const v=ch.codePointAt(0)
   return n+((v<=4351||v>=8192&&v<=8205||v>=8208&&v<=8223||v>=8242&&v<=8247)?1:2)
},0)
