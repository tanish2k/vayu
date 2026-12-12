varying vec4 layer;
varying vec3 P,N,V;
uniform vec3 bulb,vault;
uniform float floorY;
uniform sampler2D walnut,plaster;

float falloff(vec2 q){return exp(-dot(q,q));}
void main(){
  vec3 view=normalize(V-P);
  vec3 n=normalize(N);
  float nv=dot(n,view);
  if(nv<0.)n=-n;
  nv=abs(nv);
  vec3 r=reflect(-view,n);
  vec3 a=bulb-P;
  float h=P.y-floorY;
  float id=layer.x;
  float floorLine=smoothstep(0.,94.,h);
  vec3 weights=abs(n);
  vec2 uv=vec2(weights.z*P.x-weights.x*P.z,P.y+weights.y*P.z);
  vec3 chalk=texture(plaster,uv*.00061).rgb;
  chalk=mix(chalk,vec3(.235,.205,.19),.6);
  vec3 wood=texture(walnut,uv.yx*vec2(.00039,.0012)).rgb;
  wood=mix(wood,vec3(.37,.24,.153),.37);
  float t=length(a);
  float flux=1./(1.+sq(t/1177.));
  vec3 lm=a/max(1.,t);
  float wallSide=sat(dot(n,lm));
  float heat=.5+.5*sat(n.y);
  vec3 frontLight=normalize(vec3(340.,1330.,600.)-P);
  float spill=sat(dot(n,frontLight));
  float reflectivity=.09+.91*pow(1.-nv,4.);
  vec3 w=vec3(.84,.413,.2);
  vec3 color=vec3(.003,.002,.002);
  float dist=length(V-P);
  float da=atan(r.z,r.x);
  float hard=exp(-sq((h-930.)/1009.));
  float edge=smoothstep(-1830.,-944.,P.x)*(1.-smoothstep(3170.,4348.,P.x));
  if(id<.5){
     color=wood*vec3(.011,.009,.008);
     color+=candle*(.028*flux*wallSide)*hard;
  }else if(id<1.5||id>7.5&&id<8.5||id>9.5&&id<10.5){
     vec2 u=P.xy-vault.xy;
     float arc=length(vec2(u.x,max(u.y,0.)));
     float depth=step(id,1.5);
     float delta=abs(arc-1375.);
     float edgeLight=exp(-sq(delta/65.));
     float spotY=1300.-P.y;
     float spotD=sqrt(sq(u.x)+sq(spotY)*.81);
     float spot=1./(1.+sq(spotD/220.));
     float halo=exp(-sq((arc-1420.)/223.))*smoothstep(102.,1480.,u.y);
     float gradient=exp(-sq((u.x+115.)/1331.)-sq((u.y-94.)/968.));
     float ambient=(.029+.011*gradient+.004*edge)*(1.-.47*edgeLight);
     float topGlow=.065*halo*depth;
     float lampLight=1.13*flux*wallSide*(1.-depth*.14);
     if(id>9.5){ambient*=.42;topGlow*=.42;spot*=.29;}
     color=chalk*vec3(.8,.76,.78)*(vec3(.78,.62,.57)*ambient+candle*.23*lampLight);
     color+=w*chalk*(spot*(1.23-.92*depth)+topGlow*.7+(.062*gradient+.0064)*spill);
     color+=warm*.003;
     if(h<241.)color*=vec3(.94,.88,.9)*.57;
     color*=.55+.45*smoothstep(0.,97.,abs(h-225.));
     color*=.71-.36*edgeLight;
     if(id>9.5)color*=.17;
     if(id>7.5&&id<8.5)color*=.58+.4*spot;
  }else if(id<3.5||id>15.5){
    vec3 zen=normalize(vec3(180.,2098.,-2183.)-P);
    float glint=glare(r,lm,.012);
    float spec=glare(r,zen,.008);
    float lower=.27+.73*exp(-sq((P.y-545.)/1168.));
    float corners=smoothstep(0.,.055,min(layer.y,1.-layer.y));
    float side=mix(.28,1.,.16+.84*max(-n.x,n.z));
    float slats=1.-step(2.5,id);
    float localGlow=exp(-sq((P.x+1188.)/532.)-sq((P.y-671.)/778.));
    float direct=flux*flux*2.57*(.06+1.24*wallSide)*(.36+.64*side)*(.047+1.72*localGlow);
    color=wood*(vec3(.012,.011,.011)+w*.012*spill+vec3(.81,.28,.082)*direct);
    color+=.15*spec*warm+.46*candle*glint*flux;
    color*=mix(1.,.36+.64*corners,slats)*side;
    color*=lower*(.54+.46*hard)*.88;
    if(id>15.5){
       float sheen=glare(r,frontLight,.052);
       color=wood*vec3(.046,.028,.018)*(.67+spill)+warm*sheen*.096;
       color+=warm*.022*sat(dot(n,vec3(0.,1.,0.)))*hard;
       color*=.66+.3*edge;
    }
  }else if(id<7.5||id>10.5&&id<11.5){
    float trim=1.-step(4.5,id);
    float stand=step(4.5,id)*(1.-step(5.5,id));
    float polished=step(5.5,id)*(1.-step(6.5,id));
    float frame=step(10.5,id);
    float bright=trim+.42*stand+.21*polished+.083;
    vec3 metal=vec3(.62,.435,.26)*(trim+stand*.91+polished*.6+.16);
    if(P.z>4322.)bright*=.51;
    float band=exp(-sq(r.y/.113));
    float bulbLine=exp(-sq((r.y-.13)/.39))*bellCurve(r.x+.26,.1);
    float flash=glare(r,normalize(vec3(.57,.11,.11)),.00085);
    float narrow=glare(r,normalize(vec3(.845,.25,.633)),.0047);
    vec3 strips=studio(P*.25,r,.149);
    float light=1.2*sat(dot(n,normalize(a)))+sat(n.y)*.84;
    color=(strips*.41+warm*(.153*light+.31*band+.7*bulbLine)+sun*(4.2*flash+1.1*narrow))*metal*bright;
    color*=.6+.4*smoothstep(-90.,120.,h);
    color+=w*(.009+.034*flux*light);
    if(trim>.5){
      float line=falloff((P.xz-vec2(vault.x,-4113.))/vec2(147.,524.));
      color*=.37;
      color+=w*(.052+.54*line+.41*exp(-sq((P.x-1758.)/122.)));
    }
    if(frame>.5){
      color=.11*color+wood*(.027*warm+.02*spill);
      color+=warm*.009*sat(n.y);
    }
  }else if(id<9.5){
    color=chalk*vec3(.034,.029,.026)+vec3(.0018,.0012,.001);
    color+=warm*.022*exp(-sq((P.x-818.)/1210.)-sq((P.z+1485.)/1766.));
  }else if(id<14.5){
     float y=P.y-bulb.y;
     float radial=length(cross(view,bulb-P)*vec3(1.,0.,1.));
     float rho=abs(dot(normalize(vec2(view.z,-view.x)),P.xz-bulb.xz));
     float fade=1.-smoothstep(142.,169.,abs(y));
     float bar=1.-smoothstep(9.,19.,rho);
     float hot=exp(-sq(rho/27.));
     color=vec3(.048,.022,.009)+candle*.52*hot;
     color+=vec3(7.5,1.82,.24)*fade*bar;
     color+=vec3(5.8,2.73,.692)*exp(-sq(rho/12.))*fade;
     color+=candle*.76*bellCurve(abs(rho)-41.,1.1);
  }else{
     color=vec3(.18,.084,.04)*(.68+.32*sat(nv));
  }
  float haze=smoothstep(1720.,6722.,dist);
  color*=.67+.33*floorLine;
  color+=vec3(.0024,.00164,.0012)*haze;
  gl_FragColor=vec4(max(color,vec3(.001)),1.);
}
