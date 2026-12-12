vec3 jitter(vec3 x){
  vec3 p=fract(x*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
// A volume carried in the undeformed body. The narrow joins suggest
// stress in the glass and stay attached to the changing muscle contour.
vec2 threads(vec3 p){
  vec3 a=floor(p),b=fract(p);
  vec3 d=vec3(10.);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 j=vec3(float(x),float(y),float(z));
    vec3 r=j+.11+.78*jitter(a+j)-b;
    float q=dot(r,r);
    d=vec3(min(q,d.x),min(max(q,d.x),d.y),min(max(q,d.y),d.z));
  }
  vec3 f=sqrt(d);
  return f.yz-f.xx;
}
