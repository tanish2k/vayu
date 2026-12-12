uniform samplerCube house;
uniform vec3 centre;
vec3 hallAt(vec3 p,vec3 dir,float rough){
    // Finite box projection onto the actual floor, ceiling and walls.
    // The four-degree rotation belongs to the rehearsal room.
    const float c=.99756405,s=.06975647;
    const mat3 R=mat3(c,0.,s,0.,1.,0.,-s,0.,c);
    vec3 origin=R*p,ray=R*dir;
    vec3 reach=mix(vec3(-2517.,-416.,-4140.),vec3(5300.,1990.,6100.),step(vec3(0.),ray));
    vec3 t=abs(reach-origin)/max(abs(ray),vec3(.00001));
    vec3 sampleDir=p-centre+dir*min(t.x,min(t.y,t.z));
    return textureLod(house,sampleDir,clamp(log2(max(1.,201.*rough)),0.,8.)).rgb;
}
