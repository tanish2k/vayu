uniform sampler2D src,depths,reduced,scattered;
uniform float targetZ,pupil;
uniform vec2 limits,px;
varying vec2 uvp;
void main(){
   vec2 uv=uvp;
   float d=texture(depths,uv).r;
   float z=limits.x*limits.y/(limits.y-d*(limits.y-limits.x));
   vec3 base=texture(src,uv).rgb;
   // The image circle derives from a disk of diameter 'pupil' measured
   // in pixels on the plane of focus. Keep moving foreground edges sharp.
   float r=min(.038/px.y,.5*pupil*abs(1.-targetZ/max(.1,z)));
   if(r>.36){
     float size=mix(.59,1.,smoothstep(.66,2.,r));
     vec2 stepPx=px*r*size;
     vec2 rot=vec2(.3,.953939);
     float stepAngle=2.39996323;
     mat2 turn=mat2(cos(stepAngle),sin(stepAngle),-sin(stepAngle),cos(stepAngle));
     vec3 col=vec3(0.);
     float mip=smoothstep(2.,4.,r);
     for(int j=0;j<13;j++){
       float l=sqrt((float(j)+.4)/13.);
       vec2 tap=uv+stepPx*rot*l;
       if(mip<.5)col+=texture2D(src,tap).rgb;
       else col+=texture2D(reduced,tap).rgb;
       rot=turn*rot;
     }
     base=mix(base,col/13.,smoothstep(.36,1.42,r));
   }
   vec3 mist=texture2D(scattered,uv).rgb*.44;
   vec2 t=px*1.77;
   mist+=.14*(texture2D(scattered,uv+t).rgb+texture2D(scattered,uv-t).rgb+texture2D(scattered,uv+vec2(t.x,-t.y)).rgb+texture2D(scattered,uv+vec2(-t.x,t.y)).rgb);
   gl_FragColor=vec4(base+mist,1.);
   gl_FragDepth=d;
}
