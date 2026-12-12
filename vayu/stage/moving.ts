import {BufferAttribute,BufferGeometry,Box3,Sphere,DynamicDrawUsage} from 'three'

// The raycaster and the transparent object sorter both need a bound.
// Read each moving packed array once. A conservative box sphere avoids
// an additional scan of this frame's positions before every render.
export function enclose(g:BufferGeometry){
   const a=g.attributes.position.array
   let x=Infinity,y=Infinity,z=Infinity,u=-Infinity,v=-Infinity,w=-Infinity
   for(let j=0;j<a.length;j+=3){
      const i=a[j],k=a[j+1],l=a[j+2]
      if(i<x)x=i
      if(i>u)u=i
      if(k<y)y=k
      if(k>v)v=k
      if(l<z)z=l
      if(l>w)w=l
   }
   const b=g.boundingBox??=new Box3()
   b.min.set(x,y,z)
   b.max.set(u,v,w)
   b.getBoundingSphere(g.boundingSphere??=new Sphere())
}

// Sum triangle area vectors directly in the interleaved xyz arrays.
// All meshes that call this helper use a single dynamic index set.
export function normals(g:BufferGeometry){
   const idx=g.index!.array,xyz=g.attributes.position
   const p=xyz.array
   if(!g.attributes.normal||g.attributes.normal.count!==xyz.count){
      g.setAttribute('normal',new BufferAttribute(new Float32Array(p.length),3).setUsage(DynamicDrawUsage))
   }
   const h=g.attributes.normal
   const n=h.array
   n.fill(0)
   const end=Math.min(idx.length,g.drawRange.count)
   for(let i=0;i<end;i+=3){
      let a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
      const s=y*w-v*z,t=z*u-w*x,r=x*v-y*u
      n[a++]+=s;n[b++]+=s;n[c++]+=s
      n[a++]+=t;n[b++]+=t;n[c++]+=t
      n[a]+=r;n[b]+=r;n[c]+=r
   }
   for(let i=0;i<n.length;i+=3){
      const x=n[i],y=n[i+1],z=n[i+2]
      const k=1/Math.sqrt(x*x+y*y+z*z||1)
      n[i]=x*k;n[i+1]=y*k;n[i+2]=z*k
   }
   h.needsUpdate=true
   enclose(g)
}
