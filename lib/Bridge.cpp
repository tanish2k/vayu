#include "Scope.h"
using namespace sotto;
// C ABI used in the worklet and in Node. No allocation in the render path.
// Each WASM instance owns one physical player, studio and instrument.
namespace {
Voice player;
alignas(16) float banks[2][Bell::size];
int slot=0;
constexpr int quantum=256;
float audio[quantum*2];
double command[count];
#ifdef SOTTO_OBSERVER
float meter[1024+SOTTO_OBSERVER::size];
#else
float meter[1024];
#endif
static_assert(222+count+Scope::airValues<=1024);
int resets=0;
double cupPeak{},level{},averageFlow{},pitchHP{};
Scope scope;
inline void observe(){
    auto &s=player.s;
    double p=s.cup.pc;
    pitchHP+=.008*(p-pitchHP);
    p-=pitchHP;
    cupPeak=fmax(cupPeak*.9995,fabs(p));
    averageFlow+=.0016*(1000*s.lips.jet-averageFlow);
    level=fmax(level*.99975,fabs(player.raw));
    scope.observe(p,player);
}
void zero(uint32_t seed){
    player=Voice{};
    player.human.rng.seed=seed|1u;
    cupPeak=level=averageFlow=pitchHP=0;
    scope.reset();
}
}
#define EXPORT(name) extern "C" __attribute__((visibility("default"),export_name(#name)))
EXPORT(init) void init(uint32_t seed) {
    zero(seed);resets=0;
    for(int i=0;i<count;i++)command[i]=player.target.v[i];
}
EXPORT(bank) float *bank(){return banks[slot];}
EXPORT(bankSize) int bankSize(){return Bell::size;}
EXPORT(loadBell) void loadBell(int custom){
    auto &b=player.s.pipe.horn.bell;
    const float *h=custom?banks[slot]:b.preset;
    if(custom)slot^=1;
    b.install(h);
    if(player.fresh)b.portion=1.;
}
EXPORT(samples) float *samples(){return audio;}
EXPORT(sliders) double *sliders(){return command;}
EXPORT(sizeOfPanel) int sizeOfPanel(){return count;}
EXPORT(commit) void commit(){
    for(int i=0;i<count;i++)player.target.set(i,command[i]);
}
EXPORT(place) void place(){
    player.place(cupPeak);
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
        l.speed,(l.sweep-l.storage)*1000.,p.flux()*1000.,cupPeak,v.studio.peak,
        scope.pitch(cupPeak),
        v.human.emb.hz,v.s.tract.distributed?fmax(0.,v.human.inspiration)/1.16:v.human.fill,v.s.tract.rearP,p.horn.valves[0].pos,p.horn.valves[1].pos,p.horn.valves[2].pos,
        double(resets),l.jet*1000.,level,v.raw,v.breathP,l.slit*1e6,
        v.s.cup.ut*1000.,v.s.tract.inlet*1000.,v.s.tract.pastTongue*1000.,v.current.v[seal]
    };for(double d:data)meter[i++]=float(d);
    scope.display(meter,v);
    i=160;
    for(auto d:v.current.v)meter[i++]=float(d);
    return meter;
}
EXPORT(inspect) void inspect(int show){scope.showColumn=show==1;scope.showPlayer=show==2;}
EXPORT(touch) void touch(int n){player.touch(n);}

// A second instance in a dedicated worker can perform a quiet experiment
// on the unloaded instrument. Never called in the audio worklet. A unit
// in the resulting Fourier transform is 10^6 Pa s / m^3.
EXPORT(probe) int probe(int start){
    auto &s=player.s;
    int j=0;
    if(start){
        player.target.set(warp,0.);
        player.control();
        // Give piston ports and key pads time to reach the requested state.
        j=-5000;
    }
    for(;j<2*quantum;j++){
        s.cup.prepare(s.pipe.input());
        s.pipe.send(s.cup.tick(start&&j==0?1.e-10:0.));
        if(j>=0)audio[j]=float(s.cup.pc*1.e4);
    }
    return 2*quantum;
}
