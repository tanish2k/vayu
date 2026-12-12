import {CustomBlending,OneFactor,ZeroFactor} from 'three'

// Reserve the colour buffer's otherwise unused alpha for focus distance.
// The shader stores positive millimetres for a transparent duct and
// negative millimetres for a pleural crossing. These are additive lights.
// Store the new depth even when the previous pixel held another surface.
export const lightWithDepth={
  transparent:true,depthWrite:false,blending:CustomBlending,
  blendSrc:OneFactor,blendDst:OneFactor,blendSrcAlpha:OneFactor,blendDstAlpha:ZeroFactor
} as const
