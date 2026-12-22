/* ==== B15 GFX START: living battlefield — GPU smoke columns, embers, blast rings, debris, horizon artillery, flak, aircraft flyovers ==== */
// One instanced draw for all smoke (normal blend) and one for all glow (additive). Positions are animated in the
// vertex shader from a per-puff seed, so hundreds of puffs cost almost nothing on the CPU. Phone-friendly.
const GX={t:0,key:null,cols:[],debris:[],art:0,fly:0,flight:null,flakT:0};
const GX_PUFF=(()=>{const N=128,d=new Float32Array(N*N);let s=7;const r=()=>((s=Math.imul(s^s>>>15,2246822507)+0x9e3779b9|0)>>>0)/4294967296;
  const bl=[];for(let i=0;i<16;i++){const a=r()*6.283,q=Math.sqrt(r())*.28;bl.push([.5+Math.cos(a)*q,.5+Math.sin(a)*q*.9,.13+r()*.16]);}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N,v=y/N;let a=0;for(const b of bl){const dx=u-b[0],dy=v-b[1];a+=Math.exp(-(dx*dx+dy*dy)/(b[2]*b[2]*.5));}
    const e=Math.hypot(u-.5,v-.5)*2;d[y*N+x]=Math.min(1,a*.42)*Math.max(0,1-e*e);}
  const px=new Uint8Array(N*N*4);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,a=d[i];const g=(d[Math.max(0,y-3)*N+Math.max(0,x-2)]-d[Math.min(N-1,y+3)*N+Math.min(N-1,x+2)]);
    px[i*4]=Math.max(0,Math.min(255,(.55+g*1.6+(a-.5)*.25)*255));px[i*4+1]=px[i*4];px[i*4+2]=px[i*4];px[i*4+3]=Math.max(0,Math.min(255,Math.pow(a,1.15)*255));}
  const t=new THREE.DataTexture(px,N,N,THREE.RGBAFormat);t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t;})();
function gxMesh(N,add){const pg=new THREE.PlaneGeometry(1,1);const g=new THREE.InstancedBufferGeometry();g.index=pg.index;g.setAttribute('position',pg.attributes.position);g.setAttribute('uv',pg.attributes.uv);
  const A=[0,1,2].map(()=>new THREE.InstancedBufferAttribute(new Float32Array(N*4),4).setUsage(THREE.DynamicDrawUsage));g.setAttribute('a0',A[0]);g.setAttribute('a1',A[1]);g.setAttribute('a2',A[2]);g.instanceCount=N;
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending,toneMapped:true,
    defines:add?{ADD:''}:{},
    uniforms:{uTime:{value:0},uWind:{value:new THREE.Vector2(.5,.15)},uPuff:{value:GX_PUFF},uSun:{value:new THREE.Color(1,1,1)},uAmb:{value:new THREE.Color(.4,.4,.4)},uFogC:{value:new THREE.Color()},uFogD:{value:.005},uFire:{value:new THREE.Color(1,.42,.12)}},
    vertexShader:`attribute vec4 a0;attribute vec4 a1;attribute vec4 a2;uniform float uTime;uniform vec2 uWind;
      varying vec2 vUv;varying float vA;varying float vK;varying float vDark;varying float vFog;
      void main(){float age;float alive=1.;
        if(a1.z>0.){age=fract(uTime*a1.z+a0.w);}else{age=(uTime-a1.w)/max(.001,a2.x);alive=step(0.,age)*step(age,1.);}
        age=clamp(age,0.,1.);vec3 c=a0.xyz;float H=a1.x,W=a1.y,k=a2.y,ph=a0.w*43.7;
        if(k<1.5){c.y+=H*(1.-pow(1.-age,1.7));c.xz+=uWind*H*.55*age*age+vec2(sin(ph+uTime*.21),cos(ph*1.3+uTime*.17))*W*.22*age;}
        else if(k<2.5){c.y+=H*age;c.xz+=uWind*H*.35*age+vec2(sin(ph+uTime*2.1),cos(ph*1.7+uTime*1.7))*.7*age;}
        float size=W*mix(a2.w,1.,sqrt(age))*alive;
        vec4 mvPosition;
        if(k>3.5){vec3 wp=c+vec3(position.x,0.,-position.y)*size;mvPosition=modelViewMatrix*vec4(wp,1.);}
        else{mvPosition=modelViewMatrix*vec4(c,1.);float ang=a0.w*6.283+uTime*.05*(fract(ph)-.5);vec2 p=position.xy;p=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*p;mvPosition.xy+=p*size;}
        gl_Position=projectionMatrix*mvPosition;vUv=uv;vA=age;vK=k;vDark=a2.z;vFog=-mvPosition.z;}`,
    fragmentShader:`uniform sampler2D uPuff;uniform vec3 uSun;uniform vec3 uAmb;uniform vec3 uFogC;uniform float uFogD;uniform vec3 uFire;
      varying vec2 vUv;varying float vA;varying float vK;varying float vDark;varying float vFog;
      void main(){vec4 t=texture2D(uPuff,vUv);float a;vec3 col;float ff=1.-exp(-uFogD*uFogD*vFog*vFog);
        #ifdef ADD
          if(vK<2.5){float tw=.55+.45*sin(vA*70.+vDark*40.);float r=length(vUv-.5)*2.;a=smoothstep(1.,.0,r)*(1.-vA)*tw;col=vec3(1.,.5,.16)*2.6;}
          else{a=pow(t.a,.7)*(1.-vA)*(1.-vA);col=mix(vec3(1.,.86,.6),vec3(1.,.45,.12),vA)*3.2;}
          a*=1.-ff*.85;gl_FragColor=vec4(col,a);
        #else
          if(vK<1.5){float fade=smoothstep(0.,.08,vA)*(1.-smoothstep(.5,1.,vA));a=t.a*fade*.9;
            float lit=mix(1.-vDark,1.,smoothstep(.25,1.,vA)*.55);vec3 base=mix(vec3(.05,.045,.04),vec3(.66,.64,.6),lit);
            col=base*(uAmb+uSun*(.25+.75*t.r));
            if(vK>.5)col+=uFire*smoothstep(.2,0.,vA)*3.*(.7+.3*sin(vA*90.+vDark*20.));}
          else{float r=length(vUv-.5)*2.;float ring=smoothstep(.55,.92,r)*(1.-smoothstep(.92,1.,r));a=ring*(1.-vA)*(1.-vA)*.75;col=vec3(.5,.46,.4)*(uAmb+uSun*.6);}
          col=mix(col,uFogC,ff);gl_FragColor=vec4(col,a);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const me=new THREE.Mesh(g,m);me.frustumCulled=false;me.renderOrder=add?3:2;me.userData={A,N,ring:0,res:0};scene.add(me);return me;}
const GX_SM=gxMesh(480,false),GX_AM=gxMesh(360,true);
// kinds: 0 smoke, 1 smoke with fire glow at base, 2 ember (additive), 3 flash (additive), 4 ground shock ring
function gxSet(M,i,x,y,z,ph,H,W,rate,start,dur,k,dark,grow){const [a0,a1,a2]=M.userData.A;a0.setXYZW(i,x,y,z,ph);a1.setXYZW(i,H,W,rate,start);a2.setXYZW(i,dur,k,dark,grow);M.userData.dirty=true;}
function gxBurst(M,x,y,z,H,W,dur,k,dark,grow,delay=0){const u=M.userData;const span=u.N-u.res;if(span<=0)return;const i=u.res+(u.ring++%span);gxSet(M,i,x,y,z,Math.random(),H,W,0,GX.t+delay,dur,k,dark,grow);}
function gxClear(){for(const M of[GX_SM,GX_AM]){const u=M.userData;for(let i=0;i<u.N;i++)gxSet(M,i,0,-999,0,0,0,0,0,-99,1,0,0,0);u.res=0;u.ring=0;}}
function gxColumn(x,z,{H=55,W=11,n=26,period=18,dark=.75,fire=false}={}){const M=GX_SM,u=M.userData;const y=(typeof groundAt==='function'?groundAt(x,z):H(x,z));
  for(let j=0;j<n&&u.res<u.N-60;j++){gxSet(M,u.res++,x+rnd(-1.5,1.5),y+.5,z+rnd(-1.5,1.5),j/n+rnd(0,.02),H*rnd(.85,1.1),W*rnd(.8,1.15),1/period,0,1,fire?1:0,dark,.22);}
  if(fire){const A=GX_AM,v=A.userData;for(let j=0;j<10&&v.res<v.N-80;j++)gxSet(A,v.res++,x+rnd(-1.2,1.2),y+.6,z+rnd(-1.2,1.2),j/10+rnd(0,.05),rnd(5,10),rnd(.18,.32),1/rnd(1.6,2.6),0,1,2,Math.random(),.6);
    for(let j=0;j<6&&v.res<v.N-80;j++)gxSet(A,v.res++,x+rnd(-.8,.8),y+.4,z+rnd(-.8,.8),j/6,rnd(.4,1.2),rnd(2.2,3.6),1/rnd(.5,.8),0,1,3,0,.5);}}
// ---- debris chunks (CPU, instanced, 1 draw) ----
const GX_DEB=(()=>{const m=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.16,0),new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),72);m.count=0;m.frustumCulled=false;m.castShadow=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(m);return m;})();
const _gxO=new THREE.Object3D(),_gxC=new THREE.Color();
function gxDebris(p,n,col){for(let i=0;i<n;i++){if(GX.debris.length>=72)GX.debris.shift();const a=rnd(0,6.283),s=rnd(3,9);GX.debris.push({p:p.clone().add(new V3(rnd(-.6,.6),.4,rnd(-.6,.6))),v:new V3(Math.cos(a)*s,rnd(6,14),Math.sin(a)*s),r:new V3(rnd(0,6),rnd(0,6),rnd(0,6)),w:new V3(rnd(-12,12),rnd(-12,12),rnd(-12,12)),life:rnd(2.5,4.5),sc:rnd(.5,1.6),col});}}
function gxUpdDebris(dt){const D=GX.debris;let n=0;for(let i=D.length-1;i>=0;i--){const d=D[i];d.life-=dt;if(d.life<=0){D.splice(i,1);continue;}
    d.v.y-=18*dt;d.p.addScaledVector(d.v,dt);d.r.addScaledVector(d.w,dt);const g=groundAt(d.p.x,d.p.z)+.08;if(d.p.y<g){d.p.y=g;d.v.y*=-.28;d.v.x*=.55;d.v.z*=.55;d.w.multiplyScalar(.6);}}
  for(const d of D){_gxO.position.copy(d.p);_gxO.rotation.set(d.r.x,d.r.y,d.r.z);_gxO.scale.setScalar(d.sc*Math.min(1,d.life*1.5));_gxO.updateMatrix();GX_DEB.setMatrixAt(n,_gxO.matrix);GX_DEB.setColorAt(n,_gxC.setHex(d.col));n++;}
  GX_DEB.count=n;GX_DEB.instanceMatrix.needsUpdate=true;if(GX_DEB.instanceColor)GX_DEB.instanceColor.needsUpdate=true;}
// ---- bigger, more cinematic explosions on top of the existing ones ----
function gxBlast(p,big){const lv=LV&&LV.def;const g=groundAt(p.x,p.z);const onG=p.y-g<2;const dustC=lv&&lv.snow?.15:/desert|101/.test(String(lv&&lv.env)+CUR)?.35:.55;
  gxBurst(GX_AM,p.x,p.y+1.2,p.z,0,big?15:9,.28,3,0,.35);
  if(onG){gxBurst(GX_SM,p.x,g+.15,p.z,0,big?16:10,.7,4,0,.15);
    for(let i=0;i<(big?9:6);i++)gxBurst(GX_SM,p.x+rnd(-1.6,1.6),g+.3,p.z+rnd(-1.6,1.6),rnd(3,big?9:6),rnd(3.5,big?7.5:5),rnd(4,big?8:6),0,dustC,.3,rnd(0,.25));
    gxDebris(new V3(p.x,g,p.z),big?16:9,lv&&lv.snow?0xd8dde2:/101/.test(String(CUR))?0x9a8460:0x4a3f33);}
  if(big)for(let i=0;i<6;i++)gxBurst(GX_SM,p.x+rnd(-1,1),p.y+.8,p.z+rnd(-1,1),rnd(12,18),rnd(5,8),rnd(8,12),1,.9,.25,.15+i*.35);
  for(let i=0;i<(big?16:9);i++)gxBurst(GX_AM,p.x+rnd(-.8,.8),p.y+.5,p.z+rnd(-.8,.8),rnd(4,11),rnd(.15,.3),rnd(.9,2.2),2,Math.random(),.6);}
{const _ex0=explode;explode=function(p,big,owner){_ex0(p,big,owner);try{gxBlast(p,big);}catch(e){}};}
// ---- distant engine drone for flyovers (Web Audio, doppler + distance) ----
function gxEngine(){try{if(!A.ctx)return null;const c=A.ctx;const g=c.createGain();g.gain.value=.0001;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=420;f.connect(g);g.connect(A.sfx);
  const os=[];for(const fr of[58,59.4,88,117.5]){const o=c.createOscillator();o.type='sawtooth';o.frequency.value=fr;o.connect(f);o.start();os.push(o);}return{g,f,os,base:[58,59.4,88,117.5]};}catch(e){return null;}}
function gxEngineStop(e){if(!e)return;try{e.g.gain.setTargetAtTime(.0001,A.ctx.currentTime,.4);setTimeout(()=>e.os.forEach(o=>{try{o.stop();}catch(_){}}),1500);}catch(_){}}
function gxFlight(){const kind=Math.random()<.6?'bomb':'fight';const cam=camera.position;const hd=rnd(0,6.283),dir=new V3(Math.cos(hd),0,Math.sin(hd)),side=new V3(-dir.z,0,dir.x);
  const off=rnd(-140,140),L=kind==='bomb'?1500:1000,alt=kind==='bomb'?rnd(230,320):rnd(45,85),sp=kind==='bomb'?rnd(70,82):rnd(125,145);
  const start=new V3(cam.x,0,cam.z).addScaledVector(side,off).addScaledVector(dir,-L/2);start.y=alt;const n=kind==='bomb'?(2+Math.random()*5|0):(2+Math.random()*2|0);const planes=[];
  for(let i=0;i<n;i++){const g=kind==='bomb'?mkBomber():mkFighter();g.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
    const row=Math.ceil(i/2),sgn=i%2?1:-1,o=new V3().addScaledVector(dir,-row*(kind==='bomb'?38:22)).addScaledVector(side,i?sgn*row*(kind==='bomb'?32:18):0);o.y=i?rnd(-8,8):0;
    g.position.copy(start).add(o);scene.add(g);planes.push({g,o});}
  GX.flight={kind,dir,sp,planes,t:0,dur:L/sp+6,eng:gxEngine(),bank:kind==='fight'?rnd(-.35,.35):0};}
function gxUpdFlight(dt){const F=GX.flight;if(!F)return;F.t+=dt;const step=F.dir.clone().multiplyScalar(F.sp*dt);let near=null,nd=1e9;
  for(const P of F.planes){P.g.position.add(step);P.g.lookAt(P.g.position.clone().add(F.dir));P.g.rotateY(Math.PI);P.g.rotateZ(F.bank);
    const u=P.g.userData;if(u.prop)u.prop.rotation.z+=dt*29;if(u.props)u.props.forEach(p=>p.rotation.z+=dt*31);const d=P.g.position.distanceTo(camera.position);if(d<nd){nd=d;near=P.g;}}
  if(F.eng&&near){const c=A.ctx,rel=near.position.clone().sub(camera.position),vr=F.dir.dot(rel.normalize())*F.sp;const dop=340/(340+vr);
    F.eng.g.gain.setTargetAtTime(Math.min(.22,(F.kind==='bomb'?95:55)/Math.max(40,nd))*(F.kind==='bomb'?F.planes.length*.35:1),c.currentTime,.25);F.eng.os.forEach((o,i)=>o.frequency.setTargetAtTime(F.eng.base[i]*(F.kind==='fight'?1.7:1)*dop,c.currentTime,.1));}
  // flak bursts bracket the bomber stream
  if(F.kind==='bomb'&&near&&!(LV&&LV.def&&LV.def.front==='ind'&&CUR===103)){GX.flakT-=dt;if(GX.flakT<=0){GX.flakT=rnd(.35,1.1);const q=near.position.clone().add(new V3(rnd(-70,70),rnd(-25,30),rnd(-70,70)));
    gxBurst(GX_SM,q.x,q.y,q.z,rnd(2,4),rnd(6,10),rnd(6,9),0,1,.25);gxBurst(GX_AM,q.x,q.y,q.z,0,rnd(7,11),.18,3,0,.3);if(A.ctx&&Math.random()<.5)at(q,()=>SND.boom(q.distanceTo(camera.position)*1.4));}}
  if(F.t>F.dur){for(const P of F.planes)scene.remove(P.g);gxEngineStop(F.eng);GX.flight=null;}}
// ---- per-level setup: replace the old dark dot "smoke" with real columns ----
function gxLevelSetup(){gxClear();if(GX.flight){for(const P of GX.flight.planes)scene.remove(P.g);gxEngineStop(GX.flight.eng);GX.flight=null;}GX.debris.length=0;
  const e=ENV[ENV_CUR];GX.outdoor=!!e&&!e.inside;GX.art=rnd(3,7);GX.fly=rnd(7,15);if(!GX.outdoor)return;
  const lowQ=S.quality==='low',nC=lowQ?3:CUR===11?2:6;const c=camera.position;
  for(let i=0;i<nC;i++){const a=i/nC*6.283+rnd(-.35,.35),r=rnd(115,210);const fire=i%2===0;gxColumn(c.x+Math.cos(a)*r,c.z+Math.sin(a)*r,{H:rnd(45,75),W:rnd(9,14),n:lowQ?16:26,period:rnd(16,24),dark:fire?rnd(.8,.95):rnd(.45,.7),fire});}}
function gxUpdate(dt){if(state==='air'||state==='menu'&&!LV){GX_SM.visible=GX_AM.visible=false;return;}GX_SM.visible=GX_AM.visible=true;
  const key=(typeof CUR==='number'?CUR:0)+':'+(LV?LV.def&&LV.def.title:'-')+':'+ENV_CUR;if(key!==GX.key){GX.key=key;gxLevelSetup();}
  const live=state==='play'||state==='cine';if(live)GX.t+=dt;
  for(const M of[GX_SM,GX_AM]){const u=M.material.uniforms;u.uTime.value=GX.t;if(M.userData.dirty){M.userData.A.forEach(a=>a.needsUpdate=true);M.userData.dirty=false;}
    if(scene.fog){u.uFogC.value.copy(scene.fog.color);u.uFogD.value=scene.fog.density;}u.uSun.value.copy(sun.color).multiplyScalar(Math.min(1.6,sun.intensity*.32));u.uAmb.value.copy(hemi.color).multiplyScalar(hemi.intensity*.28);}
  if(!live)return;gxUpdDebris(dt);gxUpdFlight(dt);if(!GX.outdoor)return;
  // horizon artillery: flash, rolling dust cloud, delayed rumble
  GX.art-=dt;if(GX.art<=0){GX.art=rnd(4,11);const a=rnd(0,6.283),r=rnd(170,320),c=camera.position;const x=c.x+Math.cos(a)*r,z=c.z+Math.sin(a)*r,y=groundAt(x,z);
    gxBurst(GX_AM,x,y+4,z,0,rnd(26,40),.4,3,0,.3);for(let i=0;i<5;i++)gxBurst(GX_SM,x+rnd(-5,5),y+1,z+rnd(-5,5),rnd(16,30),rnd(12,20),rnd(8,13),0,.6,.25,i*.12);
    const d=Math.hypot(x-c.x,z-c.z);at(new V3(x,y,z),()=>SND.boom(d*1.3));}
  if(!GX.flight){GX.fly-=dt;if(GX.fly<=0){GX.fly=rnd(35,70);try{gxFlight();}catch(e){GX.flight=null;}}}}
{const _ug0=updGfx;updGfx=function(dt){_ug0(dt);try{gxUpdate(dt);}catch(e){}};}
/* ==== B15 GFX END */
