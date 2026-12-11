#include "Voice.h"
using namespace sotto;
// C ABI used in the worklet and in Node. No allocation in the render path.
// Each WASM instance owns one physical player, studio and instrument.
namespace {
Voice player;
constexpr int quantum=256;
float audio[quantum*2];
double command[count];
float meter[1024];
int resets=0;
double cupPeak{},level{},averageFlow{},quiet{},crossing{},period{},periodSum{};
int sampleClock=0;
bool armed=false;
double lastIn=0, pitchHP=0;
inline void observe(){
    auto &s=player.s;
    double p=s.cup.pc;
    pitchHP+=.008*(p-pitchHP);
    p-=pitchHP;
    cupPeak=fmax(cupPeak*.9995,fabs(p));
    averageFlow+=.0016*(1000*s.lips.jet-averageFlow);
    level=fmax(level*.99975,fabs(player.raw));
    if(p<-cupPeak*.36)armed=true;
    if(armed&&p>0&&lastIn<=0&&cupPeak>50){
        double now=sampleClock-p/(p-lastIn);
        double lapse=now-crossing;
        if(lapse>=29&&lapse<1000){
            if(period>lapse*.85&&period<lapse*1.15)period+=.19*(lapse-period);
            else period=lapse;
        }
        crossing=now;
        armed=false;
    }
    sampleClock=(sampleClock+1)%48000000;
    if(!sampleClock)crossing-=48000000;
    lastIn=p;
}
void zero(uint32_t seed){
    player=Voice{};
    player.human.rng.seed=seed|1u;
    sampleClock=0;cupPeak=level=averageFlow=quiet=crossing=period=pitchHP=lastIn=0;
    armed=false;
}
}
#define EXPORT(name) extern "C" __attribute__((visibility("default"),export_name(#name)))
EXPORT(init) void init(uint32_t seed) {
    zero(seed);resets=0;
    for(int i=0;i<count;i++)command[i]=player.target.v[i];
}
EXPORT(samples) float *samples(){return audio;}
EXPORT(sliders) double *sliders(){return command;}
EXPORT(sizeOfPanel) int sizeOfPanel(){return count;}
EXPORT(commit) void commit(){
    for(int i=0;i<count;i++)player.target.set(i,command[i]);
}
EXPORT(place) void place(){
    // Set the initial pose of an idle player without abruptly moving the lips.
    // Only called when a new gesture starts after an extended rest.
    if(!player.fresh&&cupPeak<5&&player.human.drive<12){
        player.fresh=true;
        player.clock=0;
        player.s.lips=Generator{};
    }
}
EXPORT(render) void render(int n){
    if(n<0||n>quantum)return;
    for(int j=0;j<n;j++){
        player.tick(audio+2*j);
        if(!(fabs(player.s.cup.pc)<175000&&fabs(player.raw)<5000&&
             fabs(audio[j*2])<1.01&&fabs(audio[j*2+1])<1.01)){
            ++resets;zero(5173u);
            audio[2*j]=audio[2*j+1]=0;
        }
        observe();
    }
}
EXPORT(snapshot) float *snapshot(){
    auto &v=player;
    auto &p=v.s.pipe;
    auto &l=v.s.lips;
    // Physical readings, then an axial pressure field. Units are part of the JS contract.
    int i=0;
    double data[]={
        v.human.drive,v.s.tract.mouth,v.s.cup.pc,v.human.volume,
        averageFlow,l.gap*1000.,l.top.x*1000.,l.top.y*1000.,l.bottom.x*1000.,l.bottom.y*1000.,
        l.speed,l.sweep*1000.,p.outFlow*1000.,cupPeak,v.studio.peak,
        cupPeak>60&&period>0&&sampleClock-crossing<1300?48000./period:0.,
        v.human.emb.hz,v.human.fill,v.s.tract.rearP,p.horn.valves[0].pos,p.horn.valves[1].pos,p.horn.valves[2].pos,
        double(resets),l.jet*1000.,level,v.raw,v.breathP,l.slit*1e6,
        v.s.cup.ut*1000.,v.s.tract.inlet*1000.,v.s.tract.pastTongue*1000.,v.current.v[seal]
    };for(double d:data)meter[i++]=float(d);
    // For the mesh use the section states. Else sample both delay lines at
    // the same location. Inside the long section the view is pre-loss.
    auto &h=p.horn;
    for(int j=0;j<128;j++){
        double u=(j+.5)/128.;
        double val;
        if(p.flared&&j<20)val=h.lead.pressureAt(j);
        else if(p.flared&&j>=80)val=h.flare.pressureAt((j-80)*80/48);
        else if(p.flared&&j>=71){
            auto &a=h.valves[(j-71)/3];
            val=a.toLeft+a.toRight;
        }else{
            if(p.flared)u=(j-19.5)/51.;
            val=p.forward.read(fmax(2,p.delay*u))+p.back.read(fmax(2,p.delay*(1-u)));
        }
        meter[i++]=float(val);
    }
    for(auto d:v.current.v)meter[i++]=float(d);
    return meter;
}
