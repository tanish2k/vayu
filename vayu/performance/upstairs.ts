import {pitch,type Line,type Work} from './player'

// Absolute breaths in seconds. Within a breath the numbers are relative
// lengths. The punctuation is a soft attack (o), tongue (.), accent (>),
// scoop (~) or late swell (*). Unmarked pairs stay under the same air.
function sing(start:number,release:number,dynamic:number,part:string):Line{
 const notes=part.split(' ').map(word=>{
   const m=/^([o.>~*]?)([A-G][b#]?[345]):([0-9.]+)$/.exec(word)
   if(!m||!(+m[3]>0))throw Error(word)
   return {mark:m[1],key:pitch(m[2]),weight:+m[3]}
 })
 return [start,release,dynamic,notes]
}

export const upstairs:Work={
 title:'The Light Upstairs',artist:'Chet Baker',seconds:282,seed:534823,
 subtitle:'Solo trumpet · E♭',space:'near',
 chapters:[[0,'A window'],[40,'The answer'],[81,'After midnight'],[126,'Two voices'],[176,'The far side'],[215,'A window, again'],[255,'Last light']],
 lines:[
   // The first two attacks are a pickup. Keep the ninth suspended.
   sing(1.33,6.54,.23,'~Bb3:1 D4:.54 G4:2.14 F4:1.82'),
   sing(9.47,14.71,.13,'oD4:.38 Eb4:1.86 C4:.72 Bb3:1.47'),
   sing(17.26,20.88,.21,'G3:.72 Bb3:.46 D4:1.42 .D4:.38 C4:1.19'),
   sing(22.12,27.74,.36,'F4:1.23 A4:.44 Ab4:.77 *G4:2.2 Eb4:.64 D4:1.37'),
   sing(30.47,33.59,.16,'~F4:1.35 Eb4:.52 D4:.27 Db4:.63 C4:1.28'),
   sing(34.58,36.92,.09,'oBb3:.58 G3:1.67 F3:1.25'),

   // Answer in the same contour with a change of bass under the long tone.
   sing(40.72,46.67,.25,'Bb3:.87 D4:.62 G4:1.39 .G4:.41 Bb4:1.24 A4:.51 Ab4:1.42'),
   sing(48.86,53.09,.28,'~G4:1.26 Eb4:.8 C4:.68 D4:.27 Eb4:1.27'),
   sing(54.31,59.46,.14,'oB3:.55 C4:.42 G3:1.73 .C4:.45 F4:1.52'),
   sing(61.64,65.71,.33,'Ab4:1.42 G4:.52 F4:.21 E4:.38 Eb4:.26 C4:1.12'),
   sing(67.08,73.28,.4,'D4:.56 F4:.43 A4:.63 C5:1.03 *Bb4:1.51 G4:.39 F4:1.33'),
   sing(75.15,78.05,.13,'D4:.43 Eb4:2.4'),

   // Minor side. A G below the line keeps asking for a reply.
   sing(81.16,86.51,.2,'~G3:1.39 D4:.43 Eb4:1.25 .D4:.49 C4:1.55'),
   sing(88.74,92.56,.25,'G3:.8 B3:.31 D4:.67 Ab4:.61 G4:1.34'),
   sing(94.08,99.22,.37,'Eb4:.62 F4:.38 G4:1.2 Bb4:.47 B4:.28 *C5:1.89'),
   sing(101.37,105.95,.16,'oG4:1.51 Gb4:.32 F4:.71 D4:1.76'),
   sing(108.8,114.83,.28,'D4:.52 Eb4:.39 A3:.87 C4:.31 Eb4:.61 F4:.38 G4:.57 .G4:.36 Ab4:1.47'),
   sing(116.19,120.12,.34,'>Bb4:.79 A4:.23 Ab4:.41 F4:.66 D4:.3 Db4:.28 C4:1.11'),
   sing(121.74,124.19,.13,'F3:.45 Bb3:1.63'),

   // Two implied parts trade places. Eighth-note pairs lengthen on the way down.
   sing(126.11,131.69,.33,'Eb4:.55 G4:.32 Bb3:.66 D4:.38 F4:.54 A3:.42 C4:.67 Eb4:.31 G3:1.56'),
   sing(133.22,137.97,.41,'Bb3:.57 B3:.21 C4:.4 Eb4:.3 F4:.48 G4:.3 Ab4:.58 C5:.44 Bb4:1.38'),
   sing(139.1,143.42,.29,'oF4:.47 G4:.36 Bb4:.58 D5:1.02 C5:.44 Bb4:.32 G4:.95'),
   sing(146.61,150.38,.21,'.Eb4:.62 G4:.4 .Eb4:.52 F4:.37 D4:1.61'),
   sing(151.24,154.83,.47,'>F4:.43 A4:.3 C5:.51 Bb4:.31 A4:.38 Ab4:.26 G4:.39 Eb4:.35 C4:.52 Bb3:1.34'),
   sing(157.26,162.37,.32,'G3:.71 D4:.39 F4:.51 Bb3:.43 G4:.55 F4:.31 .F4:.46 Ab4:.29 C5:1.45'),
   sing(163.9,168.86,.54,'~Bb4:.65 D5:.46 *Eb5:1.45 D5:.39 C5:.62 G4:1.41'),
   sing(170.11,172.73,.17,'oF4:.42 D4:.38 Eb4:1.7'),

   // A bridge by descending thirds. The longest pause follows the high reply.
   sing(178.84,183.32,.19,'~B3:.64 D4:.43 G4:2.03 Gb4:.37 F4:1.52'),
   sing(186.02,191.42,.31,'Bb3:.68 Db4:.34 F4:1.22 Ab4:.6 G4:.39 *Gb4:1.8'),
   sing(193.01,198.85,.23,'A3:.57 C4:.46 E4:1.66 G4:.39 Bb4:.76 A4:1.82'),
   sing(200.98,206.33,.37,'Ab4:.77 G4:.33 F4:.55 .F4:.41 D4:.74 C4:.38 B3:.31 Bb3:1.68'),
   sing(208.73,211.63,.095,'oF3:1.46 A3:.41 Ab3:1.18'),

   // Reprise, displaced by one late intake. Withhold the opening ninth.
   sing(215.27,220.82,.22,'~Bb3:1.08 D4:.56 *G4:2.27 Eb4:.53 D4:1.21'),
   sing(222.95,227.21,.15,'F4:1.9 Eb4:.57 C4:.46 Bb3:1.32'),
   sing(229.71,234.1,.21,'G3:.73 Bb3:.47 D4:1.22 .D4:.38 C4:.37 Eb4:.52 G4:1.02'),
   sing(235.42,241.31,.34,'~F4:1.04 Ab4:.32 A4:.58 C5:.97 *Bb4:1.51 G4:.38 F4:1.12'),
   sing(243.2,247.51,.25,'oD4:.58 Eb4:.37 F4:1.23 D4:.29 Db4:.66 C4:1.58'),
   sing(249.72,252.61,.1,'Bb3:.5 G3:1.66 F3:.98'),

   // Tag. Only now does the low answer complete the cadence.
   sing(255.69,260.73,.16,'oBb3:1.07 D4:.59 G4:1.73 F4:1.77'),
   sing(263.36,266.49,.11,'Eb4:1.69 C4:.52 Bb3:1.42'),
   sing(269.89,272.01,.075,'~G3:1.03 Bb3:1.1'),
   sing(274.91,279.35,.105,'oD4:.61 Eb4:3.94')
 ]
}
