// Inner product for the read-only pressure and velocity projections.
// One isolated linear memory per open map. No stack arrays, heap or libc.
#include <wasm_simd128.h>
#include <stdint.h>
extern unsigned char __heap_base;
#define EXPORT(x) __attribute__((visibility("default"),export_name(#x)))
EXPORT(base) uintptr_t base(void){return (uintptr_t)&__heap_base;}
static inline v128_t row(const float *a){
    return wasm_v128_load(a);
}
static inline v128_t real(v128_t a){
    return wasm_f32x4_convert_i32x4(a);
}
static inline v128_t add(v128_t a,v128_t b){
    return wasm_f32x4_add(a,b);
}
static inline v128_t mul(v128_t a,v128_t b){
    return wasm_f32x4_mul(a,b);
}
static inline float reduce(v128_t a,v128_t b,v128_t c,v128_t d){
    v128_t v=add(add(a,c),add(b,d));
    return (wasm_f32x4_extract_lane(v,0)+wasm_f32x4_extract_lane(v,2))+
           (wasm_f32x4_extract_lane(v,1)+wasm_f32x4_extract_lane(v,3));
}
EXPORT(project) void project(int n,int k,int cells,float inv,const float *input,float *weight,
    const float *recent,const int16_t *spatial,const float *factor,float *local){
    for(int j=0;j<k;j++){
        v128_t a={},b={},c={},d={};
        for(int i=0;i<n;i+=16){
            a=add(a,mul(row(recent+i),row(input+i)));
            b=add(b,mul(row(recent+i+4),row(input+i+4)));
            c=add(c,mul(row(recent+i+8),row(input+i+8)));
            d=add(d,mul(row(recent+i+12),row(input+i+12)));
        }
        weight[j]=reduce(a,b,c,d);
        recent+=n;
    }
    for(int j=0;j<3*cells;j++){
        v128_t a={},b={},c={},d={};
        for(int i=0;i<k;i+=16){
            v128_t x=wasm_v128_load(spatial+i),y=wasm_v128_load(spatial+i+8);
            a=add(a,mul(row(weight+i),real(wasm_i32x4_extend_low_i16x8(x))));
            b=add(b,mul(row(weight+i+4),real(wasm_i32x4_extend_high_i16x8(x))));
            c=add(c,mul(row(weight+i+8),real(wasm_i32x4_extend_low_i16x8(y))));
            d=add(d,mul(row(weight+i+12),real(wasm_i32x4_extend_high_i16x8(y))));
        }
        local[j]=reduce(a,b,c,d)*factor[j]*(j<cells?1.f:inv);
        spatial+=k;
    }
}
