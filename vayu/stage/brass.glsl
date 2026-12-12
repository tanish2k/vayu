// Querry (1985) 70Cu / 30Zn, sampled at 650, 550 and 460 nm.
// Facet reflectance for unpolarized light, neglecting magnetic response.
vec3 metalF(float c){
    const vec3 n=vec3(.444,.527,.994);
    const vec3 k=vec3(3.695,2.765,1.883);
    float s=1.-c*c;
    vec3 a=n*n-k*k-s;
    vec3 t=sqrt(a*a+4.*n*n*k*k);
    vec3 u=sqrt(.5*(t+a));
    vec3 l=2.*u*c;
    vec3 rs=(t+c*c-l)/(t+c*c+l);
    vec3 p=t*c*c+s*s;
    vec3 rp=rs*(p-l*s)/(p+l*s);
    return .5*(rs+rp);
}
// Warm diffuse walls and slim continuous luminaires. Track the footprint
// of the reflected beam so a thin softbox can still read on a moving tube.
vec3 reflectionRoom(vec3 p,vec3 r,float f){
    vec3 pos=(p-vec3(101.,577.,0.))*.00033;
    float panel=.5+.5*sin(8.*atan(r.z+.03*pos.x,r.x-.05*pos.z));
    vec3 col=1.65*hallAt(p,r,f)+vec3(.008,.0031,.0012)+vec3(.009,.005,.003)*sat(.7+.69*r.y);
    col+=candle*bellCurve(r.y+.25+.062*r.x,.078+f)*(.086+.21*panel);
    col+=vec3(.16,.092,.034)*bellCurve(r.y-.33,.126+f)*(.53+.42*r.z);
    col+=vec3(.068,.035,.011)*bellCurve(r.y+.69,.28+f);
    vec3 amber=vec3(1.,.474,.141);
    vec3 white=vec3(1.,.591,.317);
    float b=f+.006;
    // Skylight and silk above the key.
    col+=white*4.81*boxLight(r,vec3(-.08,1.,.39)-pos,vec2(1.48,.042),.035,b+.024);
    col+=amber*9.21*boxLight(r,vec3(.72,.96,-.41)-pos,vec2(1.63,.019),-.076,b);
    col+=white*1.56*boxLight(r,vec3(-.67,.68,-.77)-pos,vec2(.96,.026),.288,b);
    col+=white*.437*boxLight(r,vec3(.19,.55,.91)-pos,vec2(.98,.19),-.056,b+.036);
    col+=amber*1.98*boxLight(r,vec3(.03,-.56,.92)-pos,vec2(1.08,.059),.012,b);
    col+=white*9.67*boxLight(r,vec3(-.43,.25,.95)-pos,vec2(1.02,.013),.026,b);
    // Practical lamp reflected opposite the larger cutters.
    vec3 lamp=vec3(-954.,720.,-1805.)-p;
    float soft=clamp(f,.016,.17);
    float tube=boxLight(r,lamp,vec2(.0092,.071),0.,soft)*min(1.,.0092/soft);
    float shade=boxLight(r,lamp,vec2(.0198,.093),0.,.085+soft)*.13;
    col+=vec3(1.,.355,.041)*(shade*1.6+tube*17.);
    col+=vec3(.23,.086,.02)*boxLight(r,vec3(.95,.43,.27)-pos,vec2(.32,1.32),.18,.084+b);
    col+=white*1.68*boxLight(r,vec3(1.,.33,-.46)-pos,vec2(.03,.55),.18,b+.026);
    col+=amber*.84*boxLight(r,vec3(-.11,-.49,-.94)-pos,vec2(1.22,.017),-.035,b);
    // A small glint and a long strip of grazing light on the back edge.
    float lobe=.0011+f*f*.18;
    col+=white*glare(r,vec3(.74,1.,-.026)-pos,lobe)*(.043/lobe);
    col+=amber*glare(r,vec3(-.31,.54,.87)-pos,lobe)*(.019/lobe);
    col+=white*6.82*boxLight(r,vec3(-.085,.46,-1.)-pos,vec2(.86,.019),.078,b);
    return col;
}
#ifdef FLARED
uniform float section;
uniform mat4 modelMatrix;
uniform vec3 shoulder;
uniform vec3 rail[33]; // Axial position, radius and tangent
vec2 lathe(vec3 a,vec3 b,float x){
    float len=b.x-a.x;
    float t=clamp((x-a.x)/len,0.,1.);
    float u=(b.y-a.y)/len;
    float v=3.*u-2.*a.z-b.z;
    float w=a.z+b.z-2.*u;
    return vec2(a.y+len*t*(a.z+t*(v+w*t)),a.z+t*(2.*v+3.*w*t));
}
// The air volume is bounded by a surface of revolution. Bracket the next
// exit in order along the ray and refine on a cubic section. The deep
// straight portion accepts light and is a dark optical termination.
bool nextSurface(inout vec3 p,vec3 d,out vec3 n){
    float signX=d.x>=0.?1.:-1.;
    float rcp=signX/max(.000001,abs(d.x));
    float last=0.;
    
    for(int j=0;j<32;j++){
        int index=d.x>=0.?j:31-j;
        vec3 a=rail[index],b=rail[index+1];
        vec3 edge=d.x>=0.?b:a;
        float t=(edge.x-p.x)*rcp;
        if(t<=.00003)continue;
        t=min(t,275.01);
        vec3 q=p+d*t;
        if(dot(q.yz,q.yz)>sq(edge.y)){
            // Keep a safe bracket for directions close to parallel.
            float h=last,k=t;
            vec2 surface;
            for(int j2=0;j2<9;j2++){
                float s=.5*(h+k);
                vec3 ray=p+d*s;
                surface=lathe(a,b,ray.x);
                float gap=length(ray.yz)-surface.x;
                if(gap>0.)k=s;
                else h=s;
            }
            t=.5*(h+k);
            q=p+d*t;
            surface=lathe(a,b,q.x);
            vec2 dir=q.yz/max(.0001,length(q.yz));
            float rate=dot(dir,d.yz)-surface.y*d.x;
            t=clamp(t-(length(q.yz)-surface.x)/max(.0001,rate),h,k);
            q=p+d*t;
            surface=lathe(a,b,q.x);
            n=normalize(vec3(surface.y,-normalize(q.yz)));
            p=vec3(q.x,normalize(q.yz)*(surface.x-.021));
            return true;
        }
        last=t;
    }
    return false;
}
vec3 interior(vec3 local,vec3 r,float footprint){
    mat3 frame=mat3(modelMatrix);
    vec3 p=local-shoulder;
    vec3 d=r*frame;
    vec3 col=vec3(0.);
    vec3 throughput=vec3(1.);
    float blur=footprint;
    p.yz*=.9993;
    for(int bounce=0;bounce<4;bounce++){
        vec3 n;
        if(!nextSurface(p,d,n)){
           if(d.x>.0){
              vec3 x=p+d*min(250.,max(0.,-p.x)/max(.001,d.x));
              vec3 position=(modelMatrix*vec4(shoulder+x,1.)).xyz;
              col+=throughput*reflectionRoom(position,frame*d,blur);
           }
           return col;
        }
        if(p.z>max(0.,64.*(1.-section))){
           vec3 position=(modelMatrix*vec4(shoulder+p,1.)).xyz;
           return col+throughput*reflectionRoom(position,frame*d,blur);
        }
        float incidence=sat(-dot(d,n));
        blur=min(.23,blur*1.318+.014);
        throughput*=.947*metalF(incidence)*vec3(1.,.895,.75);
        col+=throughput*vec3(.016,.007,.001);
        d=reflect(d,n);
    }
    return col+throughput*vec3(.075,.03,.008);
}
#endif
