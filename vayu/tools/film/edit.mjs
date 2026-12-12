export const fps=30
export const cuts=[
   [0,     'invitation'],
   [5.34,  'enter'],
   [10.56, 'performance'],
   [15.42, 'respiration'],
   [19.38, 'airway'],
   [22.89, 'tongue',true],
   [25.72, 'membrane',true],
   [29.76, 'tube'],
   [31.26, 'paths',true],
   [34.52, 'mechanism',true],
   [37.80, 'valve'],
   [42.10, 'shine'],
   [45.82, 'wave',true],
   [49.52, 'bell',true],
   [54.17, 'fingers'],
   [57.04, 'player'],
   [61.29, 'aside'],
   [63.83, 'book'],
   [66.95, 'archive'],
   [69.86, 'phrase'],
   [75.24, 'return'],
   [84.57, 'close']
].map(([at,name,phase=false])=>({begin:Math.round(at*fps),name,phase}))
export const total=88*fps
for(const [i,c] of cuts.entries()){
   c.index=i
   c.end=cuts[i+1]?.begin??total
   if(c.end<=c.begin)throw Error('Cut order at '+c.name)
}
export const cutOf=frame=>cuts.findLast(c=>c.begin<=frame)
// A small preroll for the cycle detector. Both clocks read the same
// engine. Only the visual sample changes when the observer changes mode.
export const phaseAt=i=>cuts.some(c=>c.phase&&i>=c.begin-Math.round(fps*.23)&&i<c.end)
export const nameOf=i=>String(i).padStart(5,'0')
