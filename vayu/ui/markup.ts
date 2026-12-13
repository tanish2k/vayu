import {icon,action} from './icons'
import {keys} from '../stage/pick'

const directions=[
 ['Lift','Let the note fall away'],['Shift','Inhale'],['Space','Touch the tongue to the lips'],
 ['J K L','Press the three valves'],['1 – 6','Choose a lip register'],['A','Sustain with the keyboard'],
 ['↑ ↓','Change pressure'],['← →','Change tension'],
 ['T','Slow the motion'],['C','Open controls'],['H','Hide the display'],['F','Go fullscreen'],
 ['N','Open the notebook'],['M','Mute or unmute'],['R','Reset the camera'],['Esc','Leave inspection or stop']
]
export function install(){
 const room=document.getElementById('room')!
 room.insertAdjacentHTML('beforeend',`
 <button id="skip" type="button">Skip intro ${icon('skip')}</button>
 <div id="hud" class="hidden">
   <header>
     <div class="logo"><h1><button id="about" type="button" aria-label="About VĀYU, research and credits" aria-haspopup="dialog" title="About VĀYU · N">VĀYU<i aria-hidden="true">i</i></button></h1><span>B♭ Trumpet</span></div>
     <nav aria-label="View">
       <button id="play" type="button" aria-pressed="true">Play</button>
       <button id="inspect" type="button">Inspect</button>
       <button id="replay" type="button">Replay</button>
       <button id="playlist" type="button" aria-haspopup="dialog" aria-controls="programme" aria-expanded="false">${icon('playlist')}Playlist</button>
     </nav>
   </header>
   <div id="chapter" hidden><span id="songTitle"></span><span id="songPart"></span></div>
   <section id="marks" aria-label="Piston valves">
      <svg id="stems" aria-hidden="true">${keys.map((_,i)=>`<path id="stem${i}"/><circle id="point${i}" r="2"/>`).join('')}</svg>
      ${keys.map((s,i)=>`<button class="cap" type="button" id="cap${i}" title="Valve ${i+1} · ${s}" aria-label="Valve ${i+1}" aria-keyshortcuts="${s}"><span>${s}</span></button>`).join('')}
   </section>
   <section id="gauge" aria-label="Breath">
      <svg id="arc" aria-hidden="true" viewBox="-210 -170 250 300">
        <g id="ticks"></g>
        <path id="trail"/><path id="level"/><circle id="pearl" r="4.3"/>
      </svg>
      <button type="button" id="volume" title="Hold to inhale · Shift">
         <span>Breath</span><strong id="remaining">—</strong><span id="driving">0.0 kPa</span>
      </button>
   </section>
   <section id="tuning" aria-label="Lip tension and pitch">
     <div id="ribbon" title="Estimated lip response. Drag to change tension.">
       <label for="tension">Lip tension <output id="tensionText"></output></label>
       <svg viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden="true">
         <defs>
            <linearGradient id="teal"><stop stop-color="#07faff" stop-opacity="0"/><stop offset=".12" stop-color="#07faff"/><stop offset=".88" stop-color="#07faff"/><stop offset="1" stop-color="#07faff" stop-opacity="0"/></linearGradient>
         </defs>
         <path id="guides"/>
         <path id="curve"/>
       </svg>
       <div id="bead"></div>
       <input id="tension" type="range" min="0" max="1" step=".001" value=".25">
     </div>
     <button id="pitch" type="button" title="Written and concert pitch · Tuning in cents">
        <strong id="written">—</strong><span id="concert">Concert —</span><span id="cents">— ¢</span>
     </button>
   </section>
   <div id="inspectUI" hidden>
     <div id="study"></div><div id="pistonDetail"></div>
   </div>
   <div id="popover" hidden>
     <svg id="pointerLine" aria-hidden="true"><path id="leader"/></svg>
     <div id="pivot"><i></i><span></span><b></b></div>
     <div class="lens" id="bubble"></div>
   </div>
   <div id="tooltip" hidden></div>
   <div id="rack" hidden></div>
   <div id="takes" hidden></div>
   <aside id="firstNotes" hidden aria-label="First notes">
     <div class="gestureDemo" aria-hidden="true">
       <svg viewBox="0 0 42 42" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
         <g class="press"><circle cx="21" cy="21" r="10"/><circle cx="21" cy="21" r="16" opacity=".32"/></g>
         <path class="axis" d="M5 21h32M11 15l-6 6 6 6m20 0 6-6-6-6"/>
         <circle class="pulse" cx="21" cy="21" r="4" fill="currentColor"/>
         <path class="complete" d="M9 21l8 8 16-17" stroke-width="2"/>
       </svg>
       <kbd>Shift</kbd>
     </div>
     <div class="instruction" role="status" aria-atomic="true">
       <strong id="firstTitle"></strong><span id="firstDetail"></span>
     </div>
     <span class="steps" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
     ${action('dismissNotes','close','Dismiss first notes')}
   </aside>
   <footer>
     <div class="set left">
       <button type="button" id="controls" title="Controls · C" aria-expanded="false">${icon('adjust')}<span>Controls</span>${icon('chevron')}</button>
       <button type="button" id="capture" title="Record a performance" aria-label="Record a performance"><i></i><span id="recordClock"></span></button>
     </div>
     <button id="hint" type="button" title="Playing guide · ?">${icon('drag')}<span>Hold and drag to play</span></button>
     <div class="set right">
       ${action('home','reset','Reset camera · R',true)}
       <button type="button" id="speed" title="Slow motion · T" aria-label="Slow motion">1×</button>
       ${action('audio','volume','Mute sound · M')}
       ${action('help','keys','Playing guide · ?')}
       ${action('fullscreen','fullscreen','Fullscreen · F')}
     </div>
   </footer>
   <span id="slowLabel" hidden>Slow motion</span>
 </div>
 <p id="notice" role="status" hidden></p>
 <dialog id="manual" class="lens">
    ${action('closeHelp','close','Close guide')}
    <h2>Playing VĀYU</h2>
    <button id="restartNotes" type="button">${icon('drag')} Show first notes</button>
    <p>Open Playlist to hear a live performance. Choose either piece or play both. Use Replay to pause, restart, repeat or save the take. You can inspect the player while the music continues.</p>
    <p>Click once for sound. Slide two fingers up or down to change breath pressure, and left or right to change lip tension. Pinch to adjust the lip aperture.</p>
    <p>You can also hold and drag with one finger or a mouse. Hover over the mouth or lungs for fine control. Double-click a part to move closer.</p>
    <div class="directions">${directions.map(([a,b])=>`<div><kbd>${a}</kbd><span>${b}</span></div>`).join('')}</div>
    <p id="inspectHint">In Inspect, drag to orbit, right-drag to pan and scroll to zoom. Hold A to play while you explore. The large note is written for B♭ trumpet. The smaller note is the sounding pitch.</p>
    <p>The dot sets lip tension. The curve estimates how the unloaded lips respond to the current pitch at nearby tunings.</p>
    <button type="button" id="readNotes">Research, prompts and credits ${icon('right')}</button>
 </dialog>`)
}
