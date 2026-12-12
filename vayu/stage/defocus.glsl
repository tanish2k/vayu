uniform sampler2D src,halfRes,quarterRes,eighthRes,sixteenth,thirtysecond,depths;
uniform vec2 limits;
uniform float focus,spread,strength,scope;
varying vec2 uvp;

// Circle of confusion on a thin lens. spread is the diameter in
// pixels for a point at infinity. Sample the five diffuse levels in
// linear light. Depth follows the visible surface, including glass.
vec3 level(vec2 uv,float x,vec3 a){
   if(x<=0.)return a;
   if(x<1.)return mix(a,texture2D(halfRes,uv).rgb,x);
   if(x<2.)return mix(texture2D(halfRes,uv).rgb,texture2D(quarterRes,uv).rgb,x-1.);
   if(x<3.)return mix(texture2D(quarterRes,uv).rgb,texture2D(eighthRes,uv).rgb,x-2.);
   if(x<4.)return mix(texture2D(eighthRes,uv).rgb,texture2D(sixteenth,uv).rgb,x-3.);
   return mix(texture2D(sixteenth,uv).rgb,texture2D(thirtysecond,uv).rgb,min(1.,x-4.));
}
void main(){
   vec4 a=texture2D(src,uvp);
   float z=texture2D(depths,uvp).x;
   float d=limits.x*limits.y/(limits.y-z*(limits.y-limits.x));
   // On a mixed MSAA pixel the coverage scales an unblended tag.
   // Prefer a coplanar opaque wall over a partial-distance edge.
   if(a.w>1.&&abs(a.w-focus)<abs(d-focus))d=a.w;
   float r=focus/max(.5,d);
   float size=min(90.,spread*abs(1.-r));
   float aperture=log2(1.+.61*max(0.,size-1.17));
   vec3 v=level(uvp,aperture,a.rgb);
   // In an endoscopic section, attenuate light from beyond the
   // surrounding cartilages. Leave the wall and opening in focus.
   float wall=1.-smoothstep(.13,.485,abs(1.-r));
   v*=mix(1.,mix(.051,1.,wall),scope);
   gl_FragColor=vec4(mix(a.rgb,v,strength),1.);
}
