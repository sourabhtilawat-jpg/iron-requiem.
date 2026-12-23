import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS,EXTTextureWebP} from '@gltf-transform/extensions';import {dedup,prune,weld,mergeDocuments,meshopt,textureCompress,unpartition,resample} from '@gltf-transform/functions';import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';import sharp from 'sharp';import fs from 'fs';
await MeshoptDecoder.ready;await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const [,,mode,neu,orig,out,max]=process.argv;let d;
if(mode==='skin'){
  d=await io.read(orig);const s=await io.read(neu);const R=d.getRoot();const oldMeshNodes=R.listNodes().filter(n=>n.getMesh());const joints=new Map(R.listNodes().map(n=>[n.getName(),n]));const par=oldMeshNodes[0].getParentNode?.()||null;const scene=R.listScenes()[0];
  const before=new Set([...R.listNodes(),...R.listScenes(),...R.listAnimations(),...R.listSkins()]);mergeDocuments(d,s);
  const nn=R.listNodes().filter(n=>!before.has(n));const ms=nn.filter(n=>n.getMesh());
  for(const n of ms){const sk=n.getSkin();if(!sk)throw 'noskin';const js=sk.listJoints();js.forEach(j=>sk.removeJoint(j));js.forEach(j=>{const o=joints.get(j.getName());if(!o)throw 'joint '+j.getName();sk.addJoint(o);});sk.setSkeleton(null);}
  oldMeshNodes.forEach(n=>n.dispose());
  for(const x of R.listScenes())if(!before.has(x))x.dispose();for(const x of R.listAnimations())if(!before.has(x))x.dispose();
  for(const n of ms){n.getParentNode()?.removeChild(n);(par?par.addChild(n):scene.addChild(n));}
  for(const n of nn)if(!ms.includes(n))n.dispose();
}else d=await io.read(neu);
d.createExtension(EXTTextureWebP).setRequired(true);
const M=+max||1024;
await d.transform(dedup(),prune({keepLeaves:true}),weld(),
  textureCompress({encoder:sharp,targetFormat:'webp',quality:84,effort:5,resize:[M,M],slots:/^(?!normal)/}),textureCompress({encoder:sharp,targetFormat:'webp',quality:88,effort:5,resize:[M,M],slots:/^normal/}),
  unpartition(),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:14,quantizeNormal:10,quantizeTexcoord:14}));
await io.write(out,d);const r=d.getRoot();console.log(out,(fs.statSync(out).size/1e6).toFixed(2)+'MB','anims',r.listAnimations().length,'mats',r.listMaterials().map(m=>m.getName()).join(),'nodes',r.listNodes().length,'tex',r.listTextures().map(t=>t.getSize()?.[0]).join());
