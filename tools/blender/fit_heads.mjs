// fit soldiers' heads and helmets: fuller face, helmet and straps sized to the head, helmet parts split out so other headgear can replace them
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {dequantize,meshopt,prune,unpartition} from '@gltf-transform/functions';import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';import fs from 'fs';
await MeshoptDecoder.ready;await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const mul=(a,b)=>{const o=new Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;};
const ap=(m,p,w=1)=>[0,1,2].map(r=>m[r]*p[0]+m[4+r]*p[1]+m[8+r]*p[2]+m[12+r]*w);
const inv3=m=>{const a=m[0],b=m[4],c=m[8],d=m[1],e=m[5],f=m[9],g=m[2],h=m[6],i=m[10];const D=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);const q=[(e*i-f*h)/D,(c*h-b*i)/D,(b*f-c*e)/D,(f*g-d*i)/D,(a*i-c*g)/D,(c*d-a*f)/D,(d*h-e*g)/D,(b*g-a*h)/D,(a*e-b*d)/D];return p=>{const x=p[0]-m[12],y=p[1]-m[13],z=p[2]-m[14];return[q[0]*x+q[1]*y+q[2]*z,q[3]*x+q[4]*y+q[5]*z,q[6]*x+q[7]*y+q[8]*z];};};
const ss=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
const [,,src,dst,plain]=process.argv;const d=await io.read(src);await d.transform(dequantize());const R=d.getRoot();const mat=(n,b)=>{let m=R.listMaterials().find(x=>x.getName()===n);if(!m){m=b.clone().setName(n);}return m;};
for(const n of R.listNodes()){const sk=n.getSkin(),me=n.getMesh();if(!sk||!me)continue;const js=sk.listJoints(),hi=js.findIndex(j=>/^(mixamorig:?)?Head$/i.test(j.getName()));const ib=sk.getInverseBindMatrices().getElement(hi,[]);const B=mul(js[hi].getWorldMatrix(),ib),I=inv3(B);
  for(const p of [...me.listPrimitives()]){const M=p.getMaterial(),nm=M.getName(),P=p.getAttribute('POSITION').clone();p.setAttribute('POSITION',P);const N=P.getCount(),W=[];for(let i=0;i<N;i++)W.push(ap(B,P.getElement(i,[])));
    const skin=/^skin/i.test(nm),helmN=/helmet|snow|insignia/i.test(nm),body=/jacket|trouser|tunic|coat|boots|glove|scarf|cigar|ash/i.test(nm);
    // parts that belong to the helmet inside shared materials
    const jt=p.getAttribute('JOINTS_0'),wt=p.getAttribute('WEIGHTS_0');const onHead=i=>{const a=jt.getElement(i,[]),b=wt.getElement(i,[]);let s=0;for(let k=0;k<4;k++)if(a[k]===hi)s+=b[k];return s>.6;};
    let moved=0;const hv=new Uint8Array(N);
    for(let i=0;i<N;i++){const w=W[i],hd=onHead(i);if(skin&&w[1]>1.5){const a=Math.abs(w[0]),k=ss(1.53,1.60,w[1]);const f=a*(1+.17*k*(1-ss(.055,.098,a)));const cz=ss(.015,.05,w[2])*ss(1.622,1.648,w[1])*(1-ss(1.70,1.73,w[1]));const g=f>.066?f-(f-.066)*.68*cz:f;w[0]=Math.sign(w[0])*g;moved++;}
      else if(hd&&w[1]>1.5&&!body&&!skin){hv[i]=1;const t=ss(1.68,1.56,w[1])||0,low=1-ss(1.56,1.68,w[1]);w[0]*=.875-.13*low;w[2]=w[2]*.94;moved++;}}
    for(let i=0;i<N;i++)P.setElement(i,I(W[i]));
    // split helmet triangles
    if(!skin&&!body&&!/helmet/i.test(nm)&&hv.some(x=>x)){const ix=p.getIndices(),A=ix.getArray(),a=[],b=[];for(let t=0;t<A.length;t+=3)(hv[A[t]]||hv[A[t+1]]||hv[A[t+2]]?a:b).push(A[t],A[t+1],A[t+2]);
      if(a.length){const hm=mat('Helmet_'+nm,M);if(!b.length)p.setMaterial(hm);else{const q=p.clone();q.setIndices(ix.clone().setArray(new A.constructor(a)));q.setMaterial(hm);p.setIndices(ix.clone().setArray(new A.constructor(b)));me.addPrimitive(q);}}
      console.log(nm,'head tris',a.length/3,'rest',b.length/3);}
    else if(moved)console.log(nm,'moved',moved);}}
if(!plain)await d.transform(prune({keepLeaves:true}),unpartition(),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:14,quantizeNormal:10,quantizeTexcoord:14}));else{await d.transform(prune({keepLeaves:true}),unpartition());for(const e of R.listExtensionsUsed())if(/meshopt|quant/i.test(e.extensionName))e.dispose();}
await io.write(dst,d);console.log(dst,fs.statSync(src).size,'->',fs.statSync(dst).size);
