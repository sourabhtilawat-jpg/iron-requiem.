import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
const MEXT=import.meta.env.VITE_MEXT||'.glb';
const mkLoader=()=>{const l=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);if(MEXT!=='.glb'){const o=l.loadAsync.bind(l);l.loadAsync=(u,...r)=>o(String(u).replace(/\.glb$/,MEXT),...r);}{const o2=l.loadAsync.bind(l);l.loadAsync=(u,...q)=>o2(u,...q).then(g=>{try{weatherize(g.scene,u);}catch(err){console.warn('wea',err);}return g;});}return l;};
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import {Sky} from 'three/addons/objects/Sky.js';
import {Water} from 'three/addons/objects/Water.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {initAds,adsMissionBreak} from './ads.js';
import {buildGunModel,hasGunModel} from './gunmodels.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {Lensflare,LensflareElement} from 'three/addons/objects/Lensflare.js';
import '@fontsource/oswald/300.css';import '@fontsource/oswald/400.css';import '@fontsource/oswald/600.css';import '@fontsource/oswald/700.css';import '@fontsource/special-elite/400.css';
const BASE=import.meta.env.BASE_URL;
import * as AS from './assets.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {makeDetailTexture,makeGroundMaterial,setGroundSet} from './ground.js';
import {Haptics} from '@capacitor/haptics';
import {App as CapApp} from '@capacitor/app';
import {WEAPONS,ATT,ATT_SLOTS,CLASS_NAMES,attAllowed,defaultAtt,effStats,statBars,buildGunVM} from './weapons.js';
const $=id=>document.getElementById(id);
const V3=THREE.Vector3;
const isTouch=('ontouchstart' in window)||navigator.maxTouchPoints>0;
if(isTouch) document.body.classList.add('touch');
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, rnd=(a,b)=>a+Math.random()*(b-a);
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;

/* ================= SETTINGS ================= */
const DEF={quality:isTouch?'medium':'high',fov:78,brightness:1,grade:true,grain:true,vignette:true,shake:true,fps:false,
 sens:1,adsSens:.65,touchSens:1,invertY:false,adsToggle:false,crouchToggle:true,aimAssist:true,
 master:.8,music:.5,sfx:.9,subs:true,difficulty:'regular',camMode:'first-person',slowmo:true,crosshair:true,hitmarkers:true,xpPopups:true,surround:'headphones',sky:'painted',shadows:true,res:'auto',bass:true,vibrate:true,vibStrength:1,gyro:'off',gyroSens:1,gyroAdsSens:1,autoFire:false,fpsCap:'60',weather:true,autoQ:true};
let S=Object.assign({},DEF);
try{const s=JSON.parse(localStorage.getItem('ir_settings')||'null');if(s)Object.assign(S,s);}catch(e){}
function saveS(){try{localStorage.setItem('ir_settings',JSON.stringify(S))}catch(e){}}
const DIFF={recruit:{acc:.5,dmg:.55,hp:.8},regular:{acc:1,dmg:1,hp:1},hardened:{acc:1.4,dmg:1.4,hp:1.15},veteran:{acc:2,dmg:2.2,hp:1.3}};
const QUAL={low:{pr:.6,sh:0,parts:120,fog:.0105,ocean:0,post:0,bloom:0,grass:1224},medium:{pr:.85,sh:1536,parts:300,fog:.009,ocean:1,post:1,bloom:1,grass:4080},high:{pr:1,sh:2048,parts:450,fog:.008,ocean:1,post:1,bloom:1,grass:8160},ultra:{pr:Math.min(devicePixelRatio||1,2),sh:4096,parts:700,fog:.0072,ocean:1,post:1,bloom:1,grass:17000}};

/* ================= AUDIO ================= */
const A={ctx:null};let musicDuck=1;
function audioInit(){
  if(A.ctx){if(A.ctx.state==='suspended')A.ctx.resume();return;}
  try{A.ctx=new(window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
  const c=A.ctx;
  A.master=c.createGain();
  // cinematic mastering chain: muffle (shell-shock) -> sub/air EQ -> glue compressor -> brickwall limiter
  A.muffle=c.createBiquadFilter();A.muffle.type='lowpass';A.muffle.frequency.value=20000;A.muffle.Q.value=.5;
  A.sub=c.createBiquadFilter();A.sub.type='lowshelf';A.sub.frequency.value=95;A.air=c.createBiquadFilter();A.air.type='highshelf';A.air.frequency.value=7000;A.air.gain.value=2.5;
  A.comp=c.createDynamicsCompressor();A.comp.threshold.value=-20;A.comp.knee.value=14;A.comp.ratio.value=3.2;A.comp.attack.value=.004;A.comp.release.value=.28;
  A.lim=c.createDynamicsCompressor();A.lim.threshold.value=-2;A.lim.knee.value=0;A.lim.ratio.value=20;A.lim.attack.value=.001;A.lim.release.value=.08;
  A.master.connect(A.muffle);A.muffle.connect(A.sub);A.sub.connect(A.air);A.air.connect(A.comp);A.comp.connect(A.lim);A.lim.connect(c.destination);
  // room/space reverb send (impulse rebuilt per environment)
  A.rev=c.createConvolver();A.revIn=c.createGain();A.revIn.gain.value=.22;A.revOut=c.createGain();A.revOut.gain.value=.9;A.revIn.connect(A.rev);A.rev.connect(A.revOut);A.revOut.connect(A.master);setReverb(!!(typeof ENV_CUR!=='undefined'&&ENV[ENV_CUR]&&ENV[ENV_CUR].inside));
  A.sfx=c.createGain();A.sfx.connect(A.master);A.sfx.connect(A.revIn);
  A.mus=c.createGain();A.mus.connect(A.master);
  A.amb=c.createGain();A.amb.connect(A.master);
  const len=c.sampleRate*2;A.noise=c.createBuffer(1,len,c.sampleRate);const d=A.noise.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
  A.brown=c.createBuffer(1,len*2,c.sampleRate);const b=A.brown.getChannelData(0);let last=0;for(let i=0;i<b.length;i++){last=(last+.02*(Math.random()*2-1))/1.02;b[i]=last*3.5;}
  applyVolumes();
  // waves
  const w=c.createBufferSource();w.buffer=A.brown;w.loop=true;const wf=c.createBiquadFilter();wf.type='lowpass';wf.frequency.value=500;const wg=c.createGain();wg.gain.value=.5;
  const lfo=c.createOscillator();lfo.frequency.value=.12;const lg=c.createGain();lg.gain.value=.35;lfo.connect(lg);lg.connect(wg.gain);lfo.start();
  w.connect(wf);wf.connect(wg);wg.connect(A.amb);w.start();
  startMusic();
}
function applyVolumes(){if(!A.ctx)return;A.master.gain.value=S.master;if(A.sub)A.sub.gain.value=S.bass?6:0;A.sfx.gain.value=S.sfx;A.mus.gain.setTargetAtTime(S.music*musicDuck*.8,A.ctx.currentTime,.5);A.amb.gain.value=S.sfx*.5;}
function sfxN(o){
  if(!A.ctx)return;const c=A.ctx;const dist=o.dist||0;const t=c.currentTime+(o.delay||0)+dist/1200;
  const att=1/(1+dist*.035);const v=(o.vol||1)*att;if(v<.01)return;const d=o.d||.3;
  const s=c.createBufferSource();s.buffer=A.noise;const f=c.createBiquadFilter();f.type=o.type||'lowpass';f.Q.value=o.q||.7;
  const f0=Math.max(150,(o.f0||3000)/(1+dist*.015));f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(Math.max(40,o.f1||300),t+d);
  const g=c.createGain();g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);
  const out=spatial(o,dist,t,d);s.connect(f);f.connect(g);g.connect(out);s.start(t,Math.random()*1.5);s.stop(t+d+.05);
  if(o.thump){const os=c.createOscillator();os.frequency.setValueAtTime(o.tf||110,t);os.frequency.exponentialRampToValueAtTime(30,t+d*.8);const og=c.createGain();og.gain.setValueAtTime(o.thump*att,t);og.gain.exponentialRampToValueAtTime(.0008,t+d);os.connect(og);og.connect(A.sfx);os.start(t);os.stop(t+d+.05);}
}

// ---- 3D surround: HRTF/equal-power panning per sound, distance-wet reverb, LFE thumps stay centred ----
A.at=null;
function spatial(o,dist,t,d){const c=A.ctx;if(S.surround==='off')return A.sfx;let p=o.pos||A.at;
  if(!p){if(dist<6)return A.sfx;const a=Math.random()*Math.PI*2;p=new V3(camera.position.x+Math.cos(a)*dist,camera.position.y+rnd(0,6),camera.position.z+Math.sin(a)*dist);}
  const pn=c.createPanner();pn.panningModel=S.surround==='headphones'?'HRTF':'equalpower';pn.distanceModel='inverse';pn.refDistance=1;pn.rolloffFactor=0;
  if(pn.positionX){pn.positionX.setValueAtTime(p.x,t);pn.positionY.setValueAtTime(p.y,t);pn.positionZ.setValueAtTime(p.z,t);}else pn.setPosition(p.x,p.y,p.z);
  pn.connect(A.sfx);if(dist>25){const w=c.createGain();w.gain.value=clamp((dist-25)/150,0,.6);pn.connect(w);w.connect(A.revIn);}
  setTimeout(()=>{try{pn.disconnect();}catch(e){}},(t-c.currentTime+d+.4)*1000);return pn;}
function at(p,fn){A.at=p;try{fn();}finally{A.at=null;}}
function setReverb(inside){const c=A.ctx;if(!c||!A.rev)return;const len=c.sampleRate*(inside?1.6:2.6)|0,ir=c.createBuffer(2,len,c.sampleRate);
  for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++){const tt=i/c.sampleRate;let v=(Math.random()*2-1)*Math.pow(1-i/len,inside?2.2:3.4);
      if(!inside&&tt>.09&&tt<.35&&Math.random()<.004)v*=6;if(inside&&tt<.08&&Math.random()<.01)v*=4;d[i]=v*(tt<.012?tt/.012:1);}}
  A.rev.buffer=ir;A.revIn.gain.value=inside?.34:.2;A.revOut.gain.value=inside?1:.85;}
const _lf=new V3(),_lu=new V3();
function updListener(){if(!A.ctx||S.surround==='off')return;const L=A.ctx.listener,c=camera,t=A.ctx.currentTime;c.getWorldDirection(_lf);_lu.set(0,1,0).applyQuaternion(c.quaternion);
  if(L.positionX){L.positionX.setTargetAtTime(c.position.x,t,.02);L.positionY.setTargetAtTime(c.position.y,t,.02);L.positionZ.setTargetAtTime(c.position.z,t,.02);
    L.forwardX.setTargetAtTime(_lf.x,t,.02);L.forwardY.setTargetAtTime(_lf.y,t,.02);L.forwardZ.setTargetAtTime(_lf.z,t,.02);L.upX.setTargetAtTime(_lu.x,t,.02);L.upY.setTargetAtTime(_lu.y,t,.02);L.upZ.setTargetAtTime(_lu.z,t,.02);}
  else{L.setPosition(c.position.x,c.position.y,c.position.z);L.setOrientation(_lf.x,_lf.y,_lf.z,_lu.x,_lu.y,_lu.z);}}
// shell-shock: muffled world + ear ringing after a close blast or heavy hit
function earShock(k){if(!A.ctx||k<.15)return;const c=A.ctx,t=c.currentTime;const f=A.muffle.frequency;f.cancelScheduledValues(t);f.setValueAtTime(Math.max(380,2400*(1-k)),t);f.exponentialRampToValueAtTime(20000,t+1.2+k*2.4);
  if(k>.45){const o=c.createOscillator();o.frequency.value=3700+rnd(-200,200);const g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.045*k*S.sfx,t+.08);g.gain.exponentialRampToValueAtTime(.0001,t+2.2+k*2);o.connect(g);g.connect(A.lim);o.start(t);o.stop(t+4.6);}}
// ---- haptics: phone vibration (Capacitor/Android, web) + gamepad rumble (PC) ----
let lastRumble=0;
function rumble(ms,str=.6){if(!S.vibrate)return;const now=performance.now();if(now-lastRumble<70)return;lastRumble=now;const k=clamp(str*S.vibStrength,0,1);ms=Math.round(ms*(.5+.5*S.vibStrength));
  try{if(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())Haptics.vibrate({duration:ms});else if(navigator.vibrate)navigator.vibrate(k>.75?[ms,40,Math.round(ms*.5)]:ms);}catch(e){}
  try{for(const gp of (navigator.getGamepads?navigator.getGamepads():[])){if(gp&&gp.vibrationActuator&&gp.vibrationActuator.playEffect)gp.vibrationActuator.playEffect('dual-rumble',{duration:ms,strongMagnitude:k,weakMagnitude:Math.min(1,k*.7+.2)});}}catch(e){}}
const SND={
  garand:()=>sfxN({f0:5500,f1:180,d:.5,vol:.9,thump:.9,tf:150}),
  thompson:()=>sfxN({f0:3800,f1:300,d:.2,vol:.75,thump:.55,tf:120}),
  carbine:()=>sfxN({f0:5200,f1:300,d:.3,vol:.7,thump:.5,tf:160}),
  bolt:()=>sfxN({f0:6000,f1:150,d:.65,vol:1,thump:1.1,tf:130}),
  smg:()=>sfxN({f0:3600,f1:320,d:.16,vol:.65,thump:.45,tf:130}),
  ar:()=>sfxN({f0:4200,f1:280,d:.22,vol:.75,thump:.6,tf:125}),
  lmg:()=>sfxN({f0:3900,f1:240,d:.26,vol:.8,thump:.7,tf:115}),
  mg42:()=>sfxN({f0:3000,f1:260,d:.12,vol:.7,thump:.5,tf:110}),
  shotgun:()=>sfxN({f0:3000,f1:120,d:.6,vol:1.1,thump:1.3,tf:90}),
  cycle:()=>{sfxN({f0:5000,f1:2000,d:.06,vol:.35,type:'highpass'});sfxN({f0:4500,f1:1800,d:.06,vol:.35,type:'highpass',delay:.18});},
  pistol:()=>sfxN({f0:4800,f1:400,d:.22,vol:.6,thump:.4,tf:170}),
  ping:()=>{if(!A.ctx)return;const c=A.ctx,t=c.currentTime+.05;const o=c.createOscillator();o.type='triangle';o.frequency.setValueAtTime(2600,t);o.frequency.exponentialRampToValueAtTime(2200,t+.4);const g=c.createGain();g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.5);o.connect(g);g.connect(A.sfx);o.start(t);o.stop(t+.55);},
  eRifle:d=>sfxN({f0:4200,f1:200,d:.45,vol:.8,thump:.5,dist:d}),
  mg:d=>sfxN({f0:3200,f1:260,d:.12,vol:.65,thump:.35,dist:d}),
  boom:d=>sfxN({f0:2000,f1:40,d:1.8,vol:1.5,thump:1.8,tf:70,dist:d}),
  click:()=>sfxN({f0:7000,f1:3000,d:.04,vol:.3,type:'highpass'}),
  reload:()=>{sfxN({f0:6000,f1:2000,d:.05,vol:.35,type:'highpass',delay:.15});sfxN({f0:5000,f1:1500,d:.06,vol:.35,type:'highpass',delay:.9});sfxN({f0:6500,f1:2500,d:.05,vol:.4,type:'highpass',delay:1.4});},
  hit:()=>sfxN({f0:9000,f1:5000,d:.05,vol:.3,type:'highpass'}),
  hurt:()=>sfxN({f0:600,f1:80,d:.25,vol:.7,thump:.8,tf:90}),
  whiz:()=>sfxN({f0:2000,f1:7000,d:.14,vol:.3,type:'bandpass',q:5}),
  splash:d=>sfxN({f0:1500,f1:300,d:.45,vol:.35,type:'bandpass',dist:d}),
  knife:()=>sfxN({f0:8000,f1:1200,d:.15,vol:.4,type:'bandpass',q:2}),
  clink:()=>{if(!A.ctx)return;const c=A.ctx,t=c.currentTime;const o=c.createOscillator();o.type='triangle';o.frequency.setValueAtTime(rnd(3800,5200),t);const g=c.createGain();g.gain.setValueAtTime(.06,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(g);g.connect(A.sfx);o.start(t);o.stop(t+.13);},
  step:(water)=>water?sfxN({f0:1200,f1:300,d:.22,vol:.22,type:'bandpass',q:1}):sfxN({f0:2400,f1:700,d:.09,vol:.14,type:'bandpass',q:1.4}),
  whistle:(d)=>{if(!A.ctx)return;const c=A.ctx,t=c.currentTime;const o=c.createOscillator();o.type='sine';o.frequency.setValueAtTime(1500,t);o.frequency.exponentialRampToValueAtTime(380,t+1.1);const g=c.createGain();const v=.12/(1+d*.02);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(v,t+.5);g.gain.exponentialRampToValueAtTime(.001,t+1.15);o.connect(g);g.connect(A.sfx);o.start(t);o.stop(t+1.2);},
  heart:()=>{if(!A.ctx)return;const c=A.ctx,t=c.currentTime;for(const [dl,v] of [[0,.5],[.16,.35]]){const o=c.createOscillator();o.frequency.setValueAtTime(60,t+dl);o.frequency.exponentialRampToValueAtTime(35,t+dl+.12);const g=c.createGain();g.gain.setValueAtTime(v,t+dl);g.gain.exponentialRampToValueAtTime(.001,t+dl+.16);o.connect(g);g.connect(A.sfx);o.start(t+dl);o.stop(t+dl+.18);}},
  ui:()=>sfxN({f0:3000,f1:1500,d:.06,vol:.25,type:'bandpass',q:3}),
  beep:()=>{if(!A.ctx)return;const c=A.ctx,t=c.currentTime;const o=c.createOscillator();o.frequency.value=1200;const g=c.createGain();g.gain.setValueAtTime(.15,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(g);g.connect(A.sfx);o.start(t);o.stop(t+.13);}
};
function startMusic(){
  const c=A.ctx;const chords=[[146.83,174.61,220],[116.54,146.83,174.61],[98,116.54,146.83],[110,138.59,164.81]];
  const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=800;lp.connect(A.mus);MUSIC_LP=lp;
  const vs=[];for(let i=0;i<3;i++)for(let k=0;k<2;k++){const o=c.createOscillator();o.type='sawtooth';o.detune.value=k?8:-8;const g=c.createGain();g.gain.value=.03;o.connect(g);g.connect(lp);o.start();vs.push({o,i});}
  const bo=c.createOscillator();bo.type='triangle';const bg=c.createGain();bg.gain.value=.13;bo.connect(bg);bg.connect(A.mus);bo.start();
  let idx=0;const step=()=>{const t=c.currentTime,ch=chords[idx%4];MUSIC_CH=ch;vs.forEach(v=>v.o.frequency.setTargetAtTime(ch[v.i]*(idx%8>=4&&v.i===2?2:1),t,.5));bo.frequency.setTargetAtTime(ch[0]/2,t,.2);
    const d=c.createOscillator();d.frequency.setValueAtTime(90,t);d.frequency.exponentialRampToValueAtTime(40,t+.6);const dg=c.createGain();dg.gain.setValueAtTime(.35,t);dg.gain.exponentialRampToValueAtTime(.001,t+.8);d.connect(dg);dg.connect(A.mus);d.start(t);d.stop(t+.85);idx++;};
  step();setInterval(step,4000);
}

/* ================= RENDERER ================= */
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',precision:'highp'});
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.autoClear=false;renderer.setClearColor(0x7a7672);
const scene=new THREE.Scene();
scene.fog=new THREE.FogExp2(0x8c8174,.008);
const camera=new THREE.PerspectiveCamera(78,innerWidth/innerHeight,.12,1500);camera.rotation.order='YXZ';scene.add(camera);
function resize(){renderer.setSize(innerWidth,innerHeight,false);try{if(composer)composer.setSize(innerWidth,innerHeight);}catch(e){}camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();try{vmCam.aspect=camera.aspect;vmCam.updateProjectionMatrix();}catch(e){}}
addEventListener('resize',resize);

/* ---- procedural textures ---- */
function ctex(w,h,draw,rep){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');draw(x,w,h);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep[0],rep[1]);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=16;return t;}
function speck(x,w,h,n,cols,sz){for(let i=0;i<n;i++){x.fillStyle=cols[i%cols.length];x.globalAlpha=Math.random()*.5+.2;const s=Math.random()*sz+1;x.fillRect(Math.random()*w,Math.random()*h,s,s);}x.globalAlpha=1;}
let EXPO_BASE=1,EXPO_ENV=1;
const TX={
  sand:ctex(256,256,(x,w,h)=>{x.fillStyle='#bdb3a0';x.fillRect(0,0,w,h);speck(x,w,h,7000,['#9f9582','#d6cdbb','#867c6a','#b0a690'],2);for(let i=0;i<30;i++){x.strokeStyle='rgba(120,110,90,.15)';x.lineWidth=2;x.beginPath();const y=Math.random()*h;x.moveTo(0,y);x.bezierCurveTo(w*.3,y+rnd(-10,10),w*.6,y+rnd(-10,10),w,y);x.stroke();}},[60,45]),
  concrete:ctex(256,256,(x,w,h)=>{x.fillStyle='#8d8a82';x.fillRect(0,0,w,h);speck(x,w,h,5000,['#77746c','#a19e95','#66635c'],3);for(let i=0;i<12;i++){x.fillStyle='rgba(40,35,30,.12)';x.beginPath();x.ellipse(Math.random()*w,Math.random()*h,rnd(10,40),rnd(20,70),0,0,7);x.fill();}x.strokeStyle='rgba(50,50,45,.35)';for(let y=0;y<h;y+=64){x.beginPath();x.moveTo(0,y);x.lineTo(w,y);x.stroke();}},[2,1]),
  bags:ctex(256,128,(x,w,h)=>{x.fillStyle='#4a4232';x.fillRect(0,0,w,h);for(let r=0;r<4;r++)for(let c=-1;c<5;c++){const ox=c*64+(r%2)*32,oy=r*32;const g=x.createRadialGradient(ox+32,oy+14,4,ox+32,oy+16,34);g.addColorStop(0,'#a8987a');g.addColorStop(1,'#5f5440');x.fillStyle=g;x.beginPath();x.ellipse(ox+32,oy+16,30,14,0,0,7);x.fill();}speck(x,w,h,1500,['#3a3426','#c0b090'],1);},[4,1]),
  wood:ctex(128,128,(x,w,h)=>{x.fillStyle='#5a3e26';x.fillRect(0,0,w,h);for(let i=0;i<40;i++){x.strokeStyle=`rgba(${rnd(30,90)|0},${rnd(20,50)|0},10,.4)`;x.beginPath();const y=Math.random()*h;x.moveTo(0,y);x.lineTo(w,y+rnd(-4,4));x.stroke();}}),
  metal:ctex(128,128,(x,w,h)=>{x.fillStyle='#55534d';x.fillRect(0,0,w,h);speck(x,w,h,2000,['#3d3b36','#6d6a62','#5a3a26'],2);})
};
const MAT={
  sand:new THREE.MeshStandardMaterial({map:TX.sand,vertexColors:true,roughness:.95}),
  concrete:new THREE.MeshStandardMaterial({map:TX.concrete,color:0xa8a39a,roughness:.9}),
  bags:new THREE.MeshStandardMaterial({map:TX.bags,roughness:1}),
  steel:new THREE.MeshStandardMaterial({map:TX.metal,color:0x6a6660,roughness:.6,metalness:.5}),
  rust:new THREE.MeshStandardMaterial({map:TX.metal,color:0x6b4a35,roughness:.8,metalness:.3}),
  navy:new THREE.MeshStandardMaterial({map:TX.metal,color:0x7d8a90,roughness:.7,metalness:.3}),
  char:new THREE.MeshStandardMaterial({map:TX.metal,color:0x2f2d29,roughness:.9,metalness:.2}),
  wood:new THREE.MeshStandardMaterial({map:TX.wood,roughness:.8}),
  gunMetal:new THREE.MeshStandardMaterial({color:0x55565a,roughness:.4,metalness:.6}),
  olive:new THREE.MeshStandardMaterial({color:0x6b6744,roughness:.95}),
  feld:new THREE.MeshStandardMaterial({color:0x58604f,roughness:.95}),
  helmUS:new THREE.MeshStandardMaterial({color:0x4f5534,roughness:.6,metalness:.25}),
  helmAx:new THREE.MeshStandardMaterial({color:0x40463c,roughness:.55,metalness:.3}),
  skin:new THREE.MeshStandardMaterial({color:0xc29276,roughness:.8}),
  boot:new THREE.MeshStandardMaterial({color:0x2b2118,roughness:.9}),
  leather:new THREE.MeshStandardMaterial({color:0x4a3522,roughness:.85}),
  tree:new THREE.MeshStandardMaterial({color:0x26301c,roughness:1,flatShading:true}),
  trunk:new THREE.MeshStandardMaterial({color:0x3b2e22,roughness:1})
};
function box(w,h,d,m){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.castShadow=true;o.receiveShadow=true;return o;}

/* ================= TERRAIN ================= */
const MDIFF=[1,1.1,1.2,1.3,1.42,1.55,1.7,1.85,2,2.15,2.4];function MD(){return MDIFF[typeof CUR==='number'?CUR:1]||1;}
let HF=null;function H(x,z){return HF?HF(x,z):beachH(x,z);}
function groundAt(x,z,ry){let g=H(x,z);for(const c of colliders){if(!c.rock&&(!c.deck||(ry!==undefined&&ry>c.maxy-1.1))&&x>c.minx&&x<c.maxx&&z>c.minz&&z<c.maxz&&c.maxy-c.miny<1.05&&c.maxy>g&&c.maxy-g<9)g=c.maxy;}if(LV&&LV.colMeshes&&LV.colMeshes.length){const from=(ry??g)+1.1;const m=meshGround(x,z,from,ry==null?1.8:3.2);if(m>g-.05&&m<from)g=m;}return g;}
function beachH(x,z){
  let h;
  if(z>40)h=-(z-40)*.12;else h=(40-z)*.025;
  if(z<-20){const t=Math.min(1,(-20-z)/22);const s=t*t*(3-2*t);h=1.5+s*8;}
  const ridge=clamp((-12-z)/10,0,1);
  h+=(Math.sin(x*.13)*.5+Math.sin(x*.31+z*.2)*.25)*ridge;
  h+=Math.sin(x*.7+z*.5)*.05+Math.sin(x*.21-z*.37)*.12*clamp((30-z)/20,0,1);
  return h;
}
const GDETAIL=makeDetailTexture(512),GROUND=makeGroundMaterial(GDETAIL,{anisotropy:16}),GROUND_SNOW=makeGroundMaterial(GDETAIL,{snow:true,anisotropy:16,roughness:.8});
const terrain=(()=>{
  const g=new THREE.PlaneGeometry(340,260,170,130);g.rotateX(-Math.PI/2);g.translate(0,0,20);
  const p=g.attributes.position,col=new Float32Array(p.count*3);const c=new THREE.Color();
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),y=H(x,z);p.setY(i,y);
    if(y<.25)c.setHex(0x6c6050);else if(z>-16)c.setHex(0xa8946e);else if(y<8.6)c.lerpColors(new THREE.Color(0x8f7d5a),new THREE.Color(0x5d5f3a),clamp((y-2)/7,0,1));else c.setHex(0x4e5a30);
    const n=.9+Math.random()*.15;col[i*3]=c.r*n;col[i*3+1]=c.g*n;col[i*3+2]=c.b*n;}
  g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeVertexNormals();
  const m=new THREE.Mesh(g,GROUND);m.receiveShadow=true;scene.add(m);return m;
})();

/* ================= WORLD ================= */
const statics=[],colliders=[];
function addStatic(m,col=true){scene.add(m);m.updateMatrixWorld(true);statics.push(m);if(col){const b=new THREE.Box3().setFromObject(m);colliders.push({minx:b.min.x,maxx:b.max.x,minz:b.min.z,maxz:b.max.z,miny:b.min.y,maxy:b.max.y});}return m;}
// physical sky
// mobile-safe sky: keep it just inside the far plane (z=w gets clipped on many phone GPUs), draw it first, never depth-test it
function safeSky(sk){sk.material.vertexShader=sk.material.vertexShader.replace('gl_Position.z = gl_Position.w;','gl_Position.z = gl_Position.w * 0.9995;');sk.material.depthTest=false;sk.material.depthWrite=false;sk.renderOrder=-1e6;sk.frustumCulled=false;sk.material.needsUpdate=true;return sk;}
const sky=safeSky(new Sky());sky.scale.setScalar(1000);scene.add(sky);
const SUN_DIR=new V3();{const su=sky.material.uniforms;su.turbidity.value=9;su.rayleigh.value=2.2;su.mieCoefficient.value=.0045;su.mieDirectionalG.value=.8;
 SUN_DIR.setFromSphericalCoords(1,THREE.MathUtils.degToRad(84),THREE.MathUtils.degToRad(-35));su.sunPosition.value.copy(SUN_DIR);}
let FLARE=null;{const ft=(r,stops)=>{const t=ctex(r,r,(x)=>{const g=x.createRadialGradient(r/2,r/2,0,r/2,r/2,r/2);stops.forEach(s=>g.addColorStop(s[0],s[1]));x.fillStyle=g;x.fillRect(0,0,r,r);});t.colorSpace=THREE.SRGBColorSpace;return t;};
 const t0=ft(256,[[0,'rgba(255,250,235,1)'],[.12,'rgba(255,225,170,.8)'],[.4,'rgba(255,170,90,.15)'],[1,'rgba(0,0,0,0)']]),t1=ft(64,[[0,'rgba(255,210,150,.5)'],[.7,'rgba(255,170,90,.15)'],[1,'rgba(0,0,0,0)']]),t2=ft(64,[[.6,'rgba(0,0,0,0)'],[.85,'rgba(150,200,255,.25)'],[1,'rgba(0,0,0,0)']]);
 const lf=new Lensflare();lf.addElement(new LensflareElement(t0,170,0,new THREE.Color(.55,.48,.38)));lf.addElement(new LensflareElement(t1,40,.4,new THREE.Color(.5,.45,.4)));lf.addElement(new LensflareElement(t2,80,.6,new THREE.Color(.45,.5,.6)));lf.addElement(new LensflareElement(t1,50,.8,new THREE.Color(.4,.38,.34)));lf.addElement(new LensflareElement(t2,120,1,new THREE.Color(.35,.4,.5)));
 FLARE=new THREE.Object3D();FLARE.add(lf);scene.add(FLARE);}
const flareScene=new THREE.Scene();

function softDecal(m,hard=.35){m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <alphatest_fragment>',`
  {float r=length(vMapUv-.5)*2.;diffuseColor.a*=1.-smoothstep(${hard.toFixed(2)},1.,r);if(diffuseColor.a<.004)discard;}
  #include <alphatest_fragment>`);};m.customProgramCacheKey=()=>'softdecal'+hard;return m;}
// ---- soft sprites: compute the round, noisy soft edge in the shader (some phone drivers drop texture alpha -> solid rectangles) ----
function softSprite(m,{noise=.35,hard=.15}={}){m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <alphatest_fragment>',`
  {vec2 q=vMapUv-.5;float r=length(q)*2.;float n=fract(sin(dot(floor(vMapUv*7.),vec2(12.9898,78.233)))*43758.5453);
   float edge=1.-smoothstep(${hard.toFixed(2)},1.,r+(n-.5)*${noise.toFixed(2)}*r);diffuseColor.a*=edge;if(diffuseColor.a<.004)discard;}
  #include <alphatest_fragment>`);};m.customProgramCacheKey=()=>'softsprite'+noise+hard;return m;}
const CLOUDS=new THREE.Group();scene.add(CLOUDS);{const ct=ctex(128,128,(x)=>{for(let i=0;i<14;i++){const cx=rnd(30,98),cy=rnd(45,85),r=rnd(14,30);const g=x.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);}});
 for(let i=0;i<40;i++){const m=softSprite(new THREE.SpriteMaterial({map:ct,color:new THREE.Color().setHSL(.07,.12,rnd(.45,.75)),transparent:true,depthWrite:false,fog:false,opacity:rnd(.45,.8)}),{noise:.5,hard:.05});const sp=new THREE.Sprite(m);const a=rnd(0,Math.PI*2),r=rnd(300,600);sp.position.set(Math.cos(a)*r,rnd(80,200),Math.sin(a)*r);sp.scale.set(rnd(180,340),rnd(60,120),1);CLOUDS.add(sp);}}
const hemi=new THREE.HemisphereLight(0x9aa6b4,0x4a3e30,1.6);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffbe80,4.2);sun.position.copy(SUN_DIR).multiplyScalar(150);scene.add(sun);scene.add(sun.target);
sun.shadow.camera.left=-45;sun.shadow.camera.right=45;sun.shadow.camera.top=45;sun.shadow.camera.bottom=-45;sun.shadow.camera.far=300;sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;
const flashLight=new THREE.PointLight(0xffaa55,0,40,2);scene.add(flashLight);
const muzzleLight=new THREE.PointLight(0xffb060,0,15,2);scene.add(muzzleLight);
// water
const water=(()=>{const g=new THREE.PlaneGeometry(500,220,70,30);g.rotateX(-Math.PI/2);g.translate(0,-.05,150);
  const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x40585e,roughness:.25,metalness:.55,transparent:true,opacity:.93}));m.receiveShadow=true;scene.add(m);
  m.userData.base=Float32Array.from(g.attributes.position.array);return m;})();
const foam=new THREE.Mesh(new THREE.PlaneGeometry(500,2.2),new THREE.MeshBasicMaterial({color:0xdde4e0,transparent:true,opacity:.35,depthWrite:false}));foam.rotation.x=-Math.PI/2;foam.position.set(0,.03,40.6);scene.add(foam);

// ---- painted sky: CPU-drawn equirect panorama (no sky shader -> no mobile GPU precision artifacts); also feeds PBR reflections ----
const SKYZ={dawn:0x6a86a6,day:0x4f86c6,overcast:0x868d95,dusk:0x34405e,rain:0x5f676f,snow:0x98a2ac,night:0x070b12,snowNight:0x0e131c};
let PSKY=null,PENV=null,PMG=null;
function paintSky(name){const e=ENV[name];if(PSKY){PSKY.dispose();PSKY=null;}if(!e||e.inside)return null;const W=1024,Hh=512;
  const lift=e.night?1:1.32,z=new THREE.Color(SKYZ[name]??0x5a7aa0).multiplyScalar(lift),h=new THREE.Color(e.fog).multiplyScalar(e.night?1:1.18),sd=SUN_DIR;const su=Math.atan2(sd.z,sd.x)/(2*Math.PI)+.5,sv=Math.asin(clamp(sd.y,-1,1))/Math.PI+.5;
  const t=ctex(W,Hh,(x)=>{const c=new THREE.Color();for(let yy=0;yy<Hh;yy++){const el=(.5-yy/Hh)*Math.PI;if(el<=0)c.copy(h);else c.copy(h).lerp(z,Math.pow(Math.sin(el),.5));x.fillStyle='#'+c.getHexString();x.fillRect(0,yy,W,1);}
    // horizon haze band
    const hz=x.createLinearGradient(0,Hh*.42,0,Hh*.5);hz.addColorStop(0,'rgba(255,255,255,0)');hz.addColorStop(1,'#'+h.getHexString());x.fillStyle=hz;x.fillRect(0,Hh*.42,W,Hh*.08+1);
    if(e.night){for(let i=0;i<700;i++){const a=Math.random();x.fillStyle=`rgba(255,255,255,${a*a*.9})`;const r=Math.random()<.04?1.6:.8;x.fillRect(Math.random()*W,Math.random()*Hh*.46,r,r);}
      const mx=(su*W+W*.35)%W,my=Hh*.2;const mg=x.createRadialGradient(mx,my,0,mx,my,60);mg.addColorStop(0,'rgba(220,230,255,.9)');mg.addColorStop(.08,'rgba(200,215,255,.35)');mg.addColorStop(1,'rgba(120,140,200,0)');x.fillStyle=mg;x.fillRect(mx-60,my-60,120,120);}
    else{const sc=new THREE.Color(e.sun);const sx=su*W,sy=(1-sv)*Hh;for(const ox of[-W,0,W]){const g=x.createRadialGradient(sx+ox,sy,0,sx+ox,sy,Hh*.42);g.addColorStop(0,`rgba(${sc.r*255|0},${sc.g*255|0},${sc.b*255|0},.55)`);g.addColorStop(.06,`rgba(${sc.r*255|0},${sc.g*255|0},${sc.b*255|0},.28)`);g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(sx+ox-Hh*.42,sy-Hh*.42,Hh*.84,Hh*.84);
        const d=x.createRadialGradient(sx+ox,sy,0,sx+ox,sy,7);d.addColorStop(0,'rgba(255,250,235,1)');d.addColorStop(1,'rgba(255,240,210,0)');x.fillStyle=d;x.fillRect(sx+ox-8,sy-8,16,16);}
      const cloudy=/overcast|rain|snow/.test(name);const n=cloudy?140:70;for(let i=0;i<n;i++){const cx=Math.random()*W,cy=Hh*(.12+Math.random()*.34),rw=rnd(30,cloudy?160:110),rh=rw*rnd(.18,.35);
        const g=x.createRadialGradient(cx,cy,0,cx,cy,rw);const k=cloudy?rnd(.55,.8):rnd(.8,1);g.addColorStop(0,`rgba(${255*k|0},${250*k|0},${245*k|0},${cloudy?.22:.16})`);g.addColorStop(1,'rgba(255,255,255,0)');for(const ox of[-W,0,W]){x.save();x.translate(cx+ox,cy);x.scale(1,rh/rw);x.translate(-cx,-cy);x.fillStyle=g;x.fillRect(cx-rw,cy-rw,rw*2,rw*2);x.restore();}}}});
  t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;PSKY=t;return t;}
function applySkyMode(name){const e=ENV[name];if(S.sky==='painted'){sky.visible=false;CLOUDS.visible=false;const t=paintSky(name);scene.background=t;
    if(t){PMG=PMG||new THREE.PMREMGenerator(renderer);if(PENV)PENV.dispose();PENV=PMG.fromEquirectangular(t);scene.environment=PENV.texture;}}
  else{scene.background=null;sky.visible=!e.inside;CLOUDS.visible=!e.night;}}
// ---- resolution: density-aware pixel ratio + dynamic resolution to hold frame rate ----
const DRS={k:1,slow:0,fast:0,ema:16};
function basePR(){const d=window.devicePixelRatio||1;const r=S.res;if(r==='sharp')return Math.min(d,2.5);if(r==='balanced')return Math.min(d,1.5);if(r==='performance')return Math.min(d,1)*.8;
  return Math.min(d,({low:1.15,medium:1.5,high:2,ultra:2.5})[S.quality]||1.5);}
function updDRS(dt){if(S.res!=='auto'||state!=='play')return;DRS.ema=DRS.ema*.95+dt*1000*.05;if(DRS.ema>24){DRS.slow+=dt;DRS.fast=0;}else if(DRS.ema<17.5){DRS.fast+=dt;DRS.slow=0;}else{DRS.slow=DRS.fast=0;}
  if(DRS.slow>1.5&&DRS.k>.55){DRS.k=Math.max(.55,DRS.k-.1);DRS.slow=0;renderer.setPixelRatio(basePR()*DRS.k);resize();}
  else if(DRS.fast>5&&DRS.k<1){DRS.k=Math.min(1,DRS.k+.1);DRS.fast=0;renderer.setPixelRatio(basePR()*DRS.k);resize();}}
// ---- realistic ocean (medium+) ----
let water2=null;
function buildWater2(){if(water2)return;const tex=new THREE.TextureLoader().load(BASE+'textures/waternormals.jpg',t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;});
  water2=new Water(new THREE.PlaneGeometry(600,260),{textureWidth:512,textureHeight:512,waterNormals:tex,sunDirection:SUN_DIR.clone(),sunColor:0xffd2a0,waterColor:0x1f3a40,distortionScale:2.6,fog:true,alpha:.97});
  water2.rotation.x=-Math.PI/2;water2.position.set(0,-.02,170);scene.add(water2);}
// ---- environment lighting from the sky (PBR reflections) ----
{const pm=new THREE.PMREMGenerator(renderer);const es=new THREE.Scene();const s2=safeSky(new Sky());s2.scale.setScalar(1000);Object.keys(sky.material.uniforms).forEach(k=>s2.material.uniforms[k].value=sky.material.uniforms[k].value);es.add(s2);
  scene.environment=pm.fromScene(es,0,.1,2000).texture;Object.values(MAT).forEach(m=>m.envMapIntensity=.45);}
// ---- grass on the bluff ----
let grass=null;
// ---- grass: tufts of tapered blades in a patch that follows the camera; root-to-tip shading, wind sway, distance fade ----
const GRASS={c:new V3(1e9,0,1e9),R:30,n:0,t:{value:0}};
function tuftGeo(){if(!window.__oldTrees){const P=[],N=[],U=[],Hh=[];for(let i=0;i<3;i++){const a=i/3*Math.PI+.3,c=Math.cos(a)*.56,z=Math.sin(a)*.56,o=(i-1)*.07;for(const [s,v] of[[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]){P.push(c*s-z*o,v*.44,z*s+c*o);N.push(0,1,0);U.push(s<0?.01:.99,v*.985+.005);Hh.push(v);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setAttribute('hgt',new THREE.Float32BufferAttribute(Hh,1));return g;}
  const blades=7,segs=3,pos=[],hg=[],nor=[],idx=[];let v=0;
  for(let b=0;b<blades;b++){const a=b/blades*Math.PI*2+Math.random()*.6,lean=rnd(.1,.28),h=rnd(.26,.48),w=rnd(.018,.03),ox=Math.cos(a)*.06,oz=Math.sin(a)*.06,cx=Math.cos(a),cz=Math.sin(a),px=-cz,pz=cx;
    for(let k=0;k<=segs;k++){const t=k/segs,ww=w*(1-t*.85),y=h*t,off=lean*t*t;for(const sd of[-1,1]){pos.push(ox+cx*off+px*ww*sd,y,oz+cz*off+pz*ww*sd);hg.push(t);nor.push(cx*.35,1,cz*.35);}}
    for(let k=0;k<segs;k++){const a0=v+k*2;idx.push(a0,a0+1,a0+2,a0+1,a0+3,a0+2);}v+=(segs+1)*2;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('hgt',new THREE.Float32BufferAttribute(hg,1));g.setIndex(idx);g.normalizeNormals();return g;}
function grassOK(x,z){if(LV){if(LV.def.snow)return false;if(LV.noGrass&&LV.noGrass.some(r=>x>r[0]&&x<r[1]&&z>r[2]&&z<r[3]))return false;for(const c of LV.colliders)if(x>c.minx&&x<c.maxx&&z>c.minz&&z<c.maxz&&c.maxy-c.miny>.6)return false;
    const y=H(x,z);if(LV.water&&y<LV.water.position.y+.15)return false;const hx=LV.def.col(x,z,y);const r=hx>>16&255,g=hx>>8&255,b=hx&255;return g>r*1.02&&g>b*1.15;}
  return H(x,z)>=2.6||(z<-16&&z>-90&&Math.random()<.2);}
function buildGrass(n){if(grass){scene.remove(grass);grass.geometry.dispose();grass=null;}if(!n)return;
  const m=new THREE.MeshStandardMaterial({color:0xffffff,side:THREE.DoubleSide,roughness:.92});if(!window.__oldTrees){m.map=new THREE.TextureLoader().load(BASE+'textures/fol_grass.webp');m.map.colorSpace=THREE.SRGBColorSpace;m.map.anisotropy=4;m.alphaTest=.38;m.color.setRGB(1.12,1.16,1.12);}
  m.onBeforeCompile=sh=>{sh.uniforms.uT=GRASS.t;sh.uniforms.uR={value:GRASS.R};
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float hgt;varying float vH;uniform float uT;uniform float uR;')
     .replace('#include <begin_vertex>',`#include <begin_vertex>
  vH=hgt;vec3 ip=vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);
  float fd=1.-smoothstep(uR*.72,uR,distance(ip.xz,cameraPosition.xz));transformed*=fd;
  float ph=uT*1.6+ip.x*.31+ip.z*.23;float sw=(sin(ph)*.6+sin(ph*2.3+1.7)*.25)*hgt*hgt;transformed.x+=sw*.09;transformed.z+=sw*.05;`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vH;')
     .replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.rgb*=mix(.25,1.0,vH);').replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <alphatest_fragment>',m.map?'diffuseColor.a*=1.+min(.8,max(0.,length(fwidth(vMapUv*512.))-1.)*.15);\n#include <alphatest_fragment>':'#include <alphatest_fragment>');};
  grass=new THREE.InstancedMesh(tuftGeo(),m,n);grass.instanceMatrix.setUsage(THREE.DynamicDrawUsage);grass.frustumCulled=false;grass.receiveShadow=true;
  GRASS.R=({medium:26,high:38,ultra:52})[S.quality]||28;GRASS.n=n;GRASS.c.set(1e9,0,1e9);scene.add(grass);placeGrass();}
const _gd=new THREE.Object3D(),_gc=new THREE.Color();
function placeGrass(){if(!grass)return;const c=camera.position,R=GRASS.R;GRASS.c.set(c.x,0,c.z);let k=0,t=0;const n=GRASS.n;
  while(k<n&&t<n*3){t++;const x=c.x+rnd(-R,R),z=c.z+rnd(-R,R);if(!grassOK(x,z))continue;_gd.position.set(x,H(x,z)-.03,z);_gd.rotation.set(rnd(-.12,.12),rnd(0,6.3),rnd(-.12,.12));const sc=rnd(.65,1.15);_gd.scale.set(sc,sc*rnd(.8,1.3),sc);_gd.updateMatrix();grass.setMatrixAt(k,_gd.matrix);
    {const dry=clamp((Math.sin(x*.043+z*.021)+Math.sin(x*.017-z*.039)*.8+Math.sin(x*.09+z*.071)*.35)*.45+.15,0,1);_gc.setHSL(lerp(rnd(.18,.25),rnd(.12,.15),dry*.8),lerp(rnd(.34,.5),rnd(.3,.42),dry),rnd(.11,.19)+dry*.025);}grass.setColorAt(k,_gc);k++;}
  grass.count=k;grass.instanceMatrix.needsUpdate=true;if(grass.instanceColor)grass.instanceColor.needsUpdate=true;}
function updGrass(dt){GRASS.t.value+=dt;if(!grass||!grass.visible)return;const c=camera.position;if(Math.hypot(c.x-GRASS.c.x,c.z-GRASS.c.z)>GRASS.R*.3)placeGrass();}
// ---- sand normal map (ripples) ----
{const N=256;const hc=new Float32Array(N*N);for(let y=0;y<N;y++)for(let x=0;x<N;x++){hc[y*N+x]=Math.sin((x+Math.sin(y*.09)*9)*.35)*.5+Math.sin((x*.7+y*.3)*.11)*.3+Math.random()*.35;}
 const cv=document.createElement('canvas');cv.width=cv.height=N;const cx=cv.getContext('2d');const im=cx.createImageData(N,N);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const l=hc[y*N+(x-1+N)%N],r=hc[y*N+(x+1)%N],u=hc[((y-1+N)%N)*N+x],d=hc[((y+1)%N)*N+x];let nx=(l-r)*1.4,ny=(u-d)*1.4,nz=1;const L=Math.hypot(nx,ny,nz);const i=(y*N+x)*4;im.data[i]=(nx/L*.5+.5)*255;im.data[i+1]=(ny/L*.5+.5)*255;im.data[i+2]=(nz/L*.5+.5)*255;im.data[i+3]=255;}
 cx.putImageData(im,0,0);const nt=new THREE.CanvasTexture(cv);nt.wrapS=nt.wrapT=THREE.RepeatWrapping;nt.repeat.set(140,110);MAT.sand.normalMap=nt;MAT.sand.normalScale.set(.35,.35);MAT.sand.needsUpdate=true;}
// ---- post processing ----
let composer=null,bloom=null;
function buildComposer(on,bloomOn){if(composer){composer.dispose();composer=null;}SHAFT=null;GRADE=null;if(FLARE){(on?flareScene:scene).add(FLARE);}if(!on)return;
  const rt=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:isTouch?2:4});composer=new EffectComposer(renderer,rt);
  composer.addPass(new RenderPass(scene,camera));if(S.quality==='ultra'){try{const ao=new GTAOPass(scene,camera,innerWidth,innerHeight);ao.blendIntensity=.85;composer.addPass(ao);}catch(e){}}if(bloomOn){bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth/2,innerHeight/2),isTouch?.2:.35,.55,isTouch?.95:.9);composer.addPass(bloom);}{const sh=SHAFTS&&(S.quality==='ultra'?36:S.quality==='medium'?12:24);SHAFT=makeShaftPass(sh);composer.addPass(SHAFT);}BOKEH=null;if(window.__noBokeh!==1)try{BOKEH=new BokehPass(scene,camera,{focus:9,aperture:.0009,maxblur:.006});BOKEH.enabled=false;composer.addPass(BOKEH);}catch(e){BOKEH=null;}composer.addPass(new OutputPass());GRADE=makeGradePass();composer.addPass(GRADE);
  composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(innerWidth,innerHeight);}

// hedgehogs
let lensDirt=0;const HEDGES=[],SBAGS=[];
function hedgehog(x,z){const g=new THREE.Group();HEDGES.push(g);for(let i=0;i<3;i++){const b=box(.22,.22,2.4,MAT.rust);b.rotation.set(i===0?.6:i===1?-.6:0,i===2?Math.PI/2:0,i===2?.6:0);g.add(b);}g.position.set(x,H(x,z)+.75,z);g.rotation.y=Math.random()*3;g.children.forEach(c=>{c.castShadow=true;});scene.add(g);g.updateMatrixWorld(true);g.children.forEach(c=>statics.push(c));
  colliders.push({minx:x-.8,maxx:x+.8,minz:z-.8,maxz:z+.8,miny:0,maxy:H(x,z)+1.5});}
const HH=[[-6,30],[5,26],[-14,22],[12,18],[-3,16],[20,12],[-22,10],[2,8],[-10,4],[14,2],[26,24],[-26,26],[34,16],[-34,14],[8,34],[-18,34],[30,4],[-30,0],[-1,-2],[18,-5],[-16,-6],[40,8],[-42,20],[44,28]];
HH.forEach(([x,z])=>hedgehog(x,z));
// seawall
for(let x=-66;x<66;x+=13){const w=box(10,1.4,1,MAT.concrete);w.position.set(x+5,H(x+5,-13)+.6,-13);addStatic(w);}
// burnt tank
(()=>{const g=new THREE.Group();const hull=box(3.2,1.3,6,MAT.char);hull.position.y=.75;g.add(hull);const tur=box(2.1,.9,2.6,MAT.char);tur.position.set(0,1.85,-.3);g.add(tur);const bar=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,3,8),MAT.char);bar.rotation.x=Math.PI/2;bar.position.set(0,1.9,-2.8);g.add(bar);
  for(const s of[-1,1]){const tr=box(.6,1,6.2,MAT.char);tr.position.set(s*1.7,.5,0);g.add(tr);}
  g.name='procTank';g.position.set(-19,H(-19,12),12);g.rotation.y=.4;g.rotation.z=.08;scene.add(g);g.updateMatrixWorld(true);g.children.forEach(c=>statics.push(c));colliders.push({minx:-22,maxx:-16,minz:8.5,maxz:15.5,miny:0,maxy:H(-19,12)+2.3});})();
// trench sandbags
const TRENCH_Z=-45;
for(let x=-38;x<44;x+=9){if(Math.abs(x-4)<3)continue;const b=box(7,1,1.1,MAT.bags);b.position.set(x,H(x,TRENCH_Z)+.45,TRENCH_Z);addStatic(b);SBAGS.push({m:b,len:7,h:1});}
for(const [x,z] of [[-8,-33.5],[15,-31.5],[-26,-30]]){const b=box(3.4,.9,.9,MAT.bags);b.position.set(x,H(x,z)+.4,z);addStatic(b);SBAGS.push({m:b,len:3.4,h:.9});}
// bunker
const BK={x:6,z:-54};
(()=>{const y=H(BK.x,BK.z)-.2,m=MAT.concrete,bx=BK.x,bz=BK.z;
  const parts=[[9,1.4,1,0,.7,3],[9,.6,1,0,2.9,3],[1,3.2,7,-4,1.6,0],[1,3.2,7,4,1.6,0],[3.4,3.2,1,-2.8,1.6,-3],[3.4,3.2,1,2.8,1.6,-3],[9.6,.8,7.8,0,3.6,0]];
  for(const[w,h,d,ox,oy,oz]of parts){const b=box(w,h,d,m);b.position.set(bx+ox,y+oy,bz+oz);addStatic(b);}
  const dark=box(7.6,.01,5.6,new THREE.MeshStandardMaterial({color:0x1a1814}));dark.position.set(bx,y+.05,bz);scene.add(dark);
})();
// trees on bluff
for(let i=0;i<40;i++){const x=rnd(-120,120),z=rnd(-110,-62);if(Math.abs(x-BK.x)<12&&z>-66)continue;const g=new THREE.Group();const t=new THREE.Mesh(new THREE.CylinderGeometry(.2,.3,3,6),MAT.trunk);t.position.y=1.5;g.add(t);const s=rnd(1.8,3.2);for(let k=0;k<3;k++){const f=new THREE.Mesh(new THREE.IcosahedronGeometry(s*(1-k*.2),1),MAT.tree);f.position.set(rnd(-.6,.6),3+k*1.3,rnd(-.6,.6));f.castShadow=true;g.add(f);}g.position.set(x,H(x,z),z);scene.add(g);}
// craters
{const ct=ctex(128,128,(x)=>{const g=x.createRadialGradient(64,64,10,64,64,64);g.addColorStop(0,'rgba(25,20,15,.9)');g.addColorStop(.55,'rgba(45,38,28,.6)');g.addColorStop(.75,'rgba(110,95,70,.35)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);});
 const cm=softDecal(new THREE.MeshStandardMaterial({map:ct,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,roughness:1}),.4);
 for(let i=0;i<34;i++){const x=rnd(-60,60),z=rnd(-40,38);const r=rnd(1.5,4);const m=new THREE.Mesh(new THREE.CircleGeometry(r,16),cm);m.rotation.x=-Math.PI/2;m.position.set(x,H(x,z)+.04,z);m.receiveShadow=true;scene.add(m);}}
// boats
function makeBoat(){const g=new THREE.Group(),m=MAT.navy;const fl=box(3.4,.2,8,m);fl.position.y=.1;g.add(fl);for(const s of[-1,1]){const w=box(.15,1.9,8,m);w.position.set(s*1.72,1,0);g.add(w);}const bk=box(3.6,2.3,.2,m);bk.position.set(0,1.15,4);g.add(bk);
  const piv=new THREE.Group();piv.position.set(0,.2,-4);const r=box(3.4,1.9,.18,m);r.position.y=.95;piv.add(r);g.add(piv);g.userData.ramp=piv;return g;}
const boats=[];
for(const [x,z,down] of [[0,44.5,0],[-20,52,1],[22,50,1],[-42,60,0],[40,64,0]]){const b=makeBoat();b.position.set(x,0,z);if(down)b.userData.ramp.rotation.x=-1.35;scene.add(b);boats.push(b);}
const myBoat=boats[0];

/* ================= SOLDIERS ================= */
const GEO={helmAx:new THREE.CylinderGeometry(.15,.21,.16,12),helmUS:new THREE.SphereGeometry(.185,12,8,0,Math.PI*2,0,Math.PI/2)};
// ---- realistic character models (GLB). Drop files in public/models/: us_soldier.glb, axis_soldier.glb ----
const CHAR={};const HITMAT=new THREE.MeshBasicMaterial({visible:false});
async function loadCharacters(onProg){const L=mkLoader();
  const list=[['us','models/us_soldier.glb'],['axis','models/axis_soldier.glb'],['axis','models/mg_gunner_a.glb'],['axis','models/mg_gunner_b.glb']];let n=0;
  await Promise.all(list.map(async([k,f])=>{try{const g=await L.loadAsync(BASE+f);await capTex(g.scene,texCap(1024,640,384));const b=new THREE.Box3().setFromObject(g.scene);const h=b.max.y-b.min.y;const sc=1.78/(h||1.78);
      g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;if(o.material)o.material.envMapIntensity=1.25;}});
      (CHAR[k]=CHAR[k]||[]).push({scene:g.scene,anims:g.animations,scale:sc,minY:b.min.y,file:f});}catch(e){if(!/404|Not Found|fetch/i.test(String(e)))console.warn('model',f,e);}
    onProg&&onProg(++n/list.length);}));
  for(const k in CHAR)CHAR[k].sort((a,b)=>a.file<b.file?-1:1);}
// ---- prop models (GLB) ----
async function loadProps(){const L=mkLoader();await Promise.all([(async()=>{try{const g=await L.loadAsync(BASE+'models/landing_craft.glb');g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material)o.material.envMapIntensity=1;}});upgradeBoats(g.scene);}catch(e){console.warn('landing craft model missing',e);}})(),(async()=>{try{const g=await L.loadAsync(BASE+'models/sherman_destroyed.glb');g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material)o.material.envMapIntensity=.9;}});PROPS.sherman=g.scene;upgradeTank(g.scene);}catch(e){}})(),
  ...[...new Set(['garand','thompson','kar98k','mp40','stg44','g43','mg42',LOADOUT.primary,LOADOUT.secondary])].map(id=>loadWeapon(id)),
  (async()=>{try{const g=await L.loadAsync(BASE+'models/fp_arms_us.glb');setupArms(g.scene);}catch(e){console.warn('arms',e);}})(),
  (async()=>{try{const g=await L.loadAsync(BASE+'models/czech_hedgehog.glb');shadowAll(g.scene);PROPS.hedgehog=g.scene;for(const h of HEDGES){h.children.forEach(c=>c.visible=false);const m=g.scene.clone(true);m.position.y=-.75;h.add(m);}}catch(e){}})(),
  (async()=>{try{const g=await L.loadAsync(BASE+'models/sandbag_wall.glb');shadowAll(g.scene);PROPS.sandbag=g.scene;for(const sb of SBAGS){sb.m.visible=false;const n=Math.max(1,Math.round(sb.len/3.5));const sx=sb.len/(n*3.51);for(let i=0;i<n;i++){const m=g.scene.clone(true);m.scale.set(sx,sb.h/.83,1.6);m.position.set(sb.m.position.x-sb.len/2+(i+.5)*sb.len/n,sb.m.position.y-sb.h/2,sb.m.position.z);m.rotation.y=sb.m.rotation.y;scene.add(m);}}}catch(e){}})(),
  (async()=>{try{const g=await L.loadAsync(BASE+'models/concrete_bunker.glb');shadowAll(g.scene);PROPS.bunker=g.scene;let cm=null;g.scene.traverse(o=>{if(!cm&&o.isMesh&&o.material&&o.material.map)cm=o.material;});
     if(cm){for(const k of ['map','normalMap','roughnessMap']){if(cm[k]){const t=cm[k].clone();t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2.5,1);t.needsUpdate=true;MAT.concrete[k]=t;}}MAT.concrete.color.setHex(0xffffff);MAT.concrete.needsUpdate=true;}
     for(const [x,z,ry] of [[-40,-57,.3],[46,-58,-.4],[-75,-60,0]]){const m=g.scene.clone(true);m.position.set(x,H(x,z)-.1,z);m.rotation.y=ry;scene.add(m);m.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(m);colliders.push({minx:b.min.x,maxx:b.max.x,minz:b.min.z,maxz:b.max.z,miny:b.min.y,maxy:b.max.y});m.traverse(o=>{if(o.isMesh)statics.push(o);});}rebuildHit();}catch(e){}})(),
  (async()=>{try{const g=await L.loadAsync(BASE+'models/barbed_wire.glb');shadowAll(g.scene);PROPS.wire=g.scene;const spots=[[-30,-6,.1],[-12,-4,-.05],[10,-5,.08],[28,-7,0],[-40,4,.2],[36,6,-.15],[-24,-41,0],[-6,-41,0],[18,-40.5,.05],[34,-41,0]];
     const n=QUAL[S.quality].grass?spots.length:4;for(let i=0;i<n;i++){const [x,z,ry]=spots[i];const m=g.scene.clone(true);m.position.set(x,H(x,z),z);m.rotation.y=ry;scene.add(m);}}catch(e){}})()
  ]);}
const WMODELS={},WLOAD={};
// Blender-baked assets ship at desktop size; shrink their textures on phones to keep GPU memory in check
async function capTex(root,max){const done=new Map(),jobs=[];root.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material])for(const k of['map','normalMap','roughnessMap','metalnessMap','aoMap']){const t=m[k];if(!t||!t.image||!(t.image.width>max)||done.has(t.source))continue;const img=t.image;done.set(t.source,1);const h=Math.round(img.height*max/img.width);
  jobs.push(createImageBitmap(img,{resizeWidth:max,resizeHeight:h,resizeQuality:'high',premultiplyAlpha:'none',colorSpaceConversion:'none'}).then(b=>{t.source.data=b;t.source.needsUpdate=true;t.needsUpdate=true;if(img.close)img.close();}).catch(()=>{}));}});await Promise.all(jobs);}
const texCap=(hi,ph,lo)=>S.quality==='low'?lo:isTouch?ph:hi;
function tempGun(id){try{return hasGunModel(id)?buildGunModel(id):null;}catch(e){return null;}}
function codedGun(id){try{if(hasGunModel(id))WMODELS[id]=buildGunModel(id);}catch(e){console.warn('gun model',id,e);}}
function loadWeapon(id){if(WLOAD[id])return WLOAD[id];return WLOAD[id]=mkLoader().loadAsync(BASE+'models/weapons/'+id+'.glb').then(async g=>{await capTex(g.scene,texCap(1536,1024,512));g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;if(o.material)o.material.envMapIntensity=1;}});WMODELS[id]=g.scene;}).catch(()=>codedGun(id));}
function shadowAll(o){o.traverse(c=>{if(c.isMesh){c.castShadow=true;c.receiveShadow=true;if(c.material)c.material.envMapIntensity=1;}});}
const PROPS={};
// normalise a gun model: muzzle toward -z, centred, length in metres kept
function orientGun(src){const wrap=new THREE.Group();const m=src;wrap.add(m);const bb=new THREE.Box3().setFromObject(m);const c=bb.getCenter(new V3());m.position.sub(c);
  let stockZ=0,found=false;m.traverse(o=>{if(o.isMesh&&o.material&&/walnut|wood|stock/i.test(o.material.name||'')){const b2=new THREE.Box3().setFromObject(o);stockZ=b2.getCenter(new V3()).z-c.z;found=true;}});
  if(found&&stockZ<0)wrap.rotation.y=Math.PI;const o=new THREE.Group();o.add(wrap);o.userData.len=bb.max.z-bb.min.z;return o;}
function placeBunkerMG(){const g=PROPS.mg42.clone(true);g.position.set(BK.x,H(BK.x,BK.z)-.2+1.55,BK.z+2.6);g.rotation.y=Math.PI;scene.add(g);}
function upgradeTank(src){const old=scene.getObjectByName('procTank');if(old){old.visible=false;}const g=new THREE.Group();g.add(src);g.position.set(-19,H(-19,12)-.05,12);g.rotation.y=.4;scene.add(g);}
function upgradeBoats(src){for(const b of boats){const keepRot=b.userData.ramp.rotation.x;
  for(const c of [...b.children])if(!(b.userData.dummies||[]).includes(c))b.remove(c);
  const m=src.clone(true);const wrap=new THREE.Group();m.position.set(0,0,-5.33);wrap.add(m);wrap.rotation.y=Math.PI;b.add(wrap);
  const ramp=m.getObjectByName('Ramp'),hinge=m.getObjectByName('RampHinges');const base=ramp.rotation.x;let v=0;
  const set=x=>{v=x;ramp.rotation.x=base-x;if(hinge)hinge.rotation.x=base-x;};
  b.userData.ramp={rotation:{get x(){return v;},set x(x){set(x);}}};set(keepRot);}}
function clipBy(anims,re){return anims.find(a=>re.test(a.name));}
const _q1=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_q3=new THREE.Quaternion(),_v1=new V3(),_v2=new V3(),_v3=new V3();
function aimBone(bone,child,dirW){bone.getWorldPosition(_v1);child.getWorldPosition(_v2);_v2.sub(_v1).normalize();_q1.setFromUnitVectors(_v2,dirW);
  bone.parent.getWorldQuaternion(_q2);_q3.copy(_q2).multiply(bone.quaternion);_q3.premultiply(_q1);bone.quaternion.copy(_q2.invert().multiply(_q3));bone.updateMatrixWorld(true);}
const RIGB=['Hips','Spine','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot','Head'];
function findBone(root,name){let r=null;root.traverse(o=>{if(!r&&o.isBone&&(o.name===name||o.name.endsWith(':'+name)||o.name.endsWith('_'+name)))r=o;});return r;}
function makeSoldierGLB(team,variant){const list=CHAR[team];const C=list[variant!=null?variant%list.length:Math.floor(Math.random()*list.length)];
  const g=new THREE.Group(),rig=new THREE.Group();g.add(rig);
  const m=SkeletonUtils.clone(C.scene);m.scale.setScalar(C.scale);m.position.y=-C.minY*C.scale;rig.add(m);
  const hit=[];const hb=(w,h,d,y,part)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),HITMAT);o.position.y=y;o.userData.part=part;rig.add(o);hit.push(o);};
  // hitboxes ride the skeleton so they follow crouch / cover / prone / death animations
  {const bones={};m.traverse(o=>{if(o.isBone){const n=o.name.replace(/^mixamorig:?/i,'').replace(/^.*[:|]/,'');bones[n.toLowerCase()]=o;}});m.updateMatrixWorld(true);
   const bb=(names,w,h,d,along,part)=>{const bone=names.map(n=>bones[n]).find(Boolean);if(!bone)return false;const ws=bone.getWorldScale(new V3()).x||1;const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),HITMAT);o.scale.setScalar(1/ws);o.position.set(0,along/ws,0);o.userData.part=part;bone.add(o);hit.push(o);return true;};
   const ok=bb(['head'],.3,.32,.32,.09,'head')&&bb(['spine2','spine1','spine'],.52,.5,.36,.06,'body')&&bb(['hips'],.44,.36,.32,0,'body');
   if(ok){for(const l of ['leftupleg','rightupleg','leftleg','rightleg'])bb([l],.2,.48,.2,.22,'body');bb(['spine'],.48,.36,.32,.04,'body');}
   else{hb(.5,.75,.35,1.15,'body');hb(.42,.8,.3,.42,'body');hb(.26,.3,.28,1.64,'head');}}
  const s={g,rig,legs:null,arms:null,hit,glb:true,acts:{},t:Math.random()*10,run:0,crouchK:0};
  if(C.anims.length){const mixer=new THREE.AnimationMixer(m);s.mixer=mixer;setupClips(s,C.anims);mixer.update(Math.random()*2);mixers.push(mixer);}
  else{s.bones={};for(const n of RIGB)s.bones[n]=findBone(m,n);s.rest={};for(const n in s.bones)if(s.bones[n])s.rest[n]=s.bones[n].quaternion.clone();s.proc=!!(s.bones.RightArm&&s.bones.LeftArm&&s.bones.RightUpLeg);}
  // weapon in hands
  const gun=new THREE.Group();rig.add(gun);s.gun=gun;s.handBone=findBone(m,'RightHandWeapon');s.spine=findBone(m,'Spine1')||findBone(m,'Spine');
  const muz=new THREE.Object3D();muz.position.set(-.08,1.3,.95);rig.add(muz);s.muz=muz;
  return s;}

// ---- clip-driven soldier animation: locomotion/stance layer + one-shot actions + death ----
const CLIPRX={idle:/^idle$/i,walk:/^walk$/i,run:/^run$/i,sprint:/^sprint$/i,fire:/^fire$/i,aimWalk:/^aimwalk$/i,cIdle:/^crouchidle$/i,cFire:/^crouchfire$/i,cWalk:/^crouchwalk$/i,prone:/^prone$/i,cover:/^cover$/i,
  pIdle:/^pistolidle$/i,pFire:/^pistolfire$/i,kneel:/^kneel$/i,radio:/^radio$/i,
  reload:/^reload$/i,throw:/^throw$/i,melee:/^melee$/i,hit:/^hitreact$/i,wave:/^wave$/i,stagger:/^stagger$/i,dF:/^deathforward$/i,dB:/^deathback$/i,dH:/^deathhead$/i};
const ONESHOT=new Set(['reload','throw','melee','hit','wave','stagger','dF','dB','dH']);
function setupClips(s,anims){const A={};for(const k in CLIPRX){const c=anims.find(a=>CLIPRX[k].test(a.name.replace(/^.*\|/,'')));if(c)A[k]=s.mixer.clipAction(c);}
  if(!A.idle){const c=clipBy(anims,/idle|stand|aim/i)||anims[0];A.idle=s.mixer.clipAction(c);}if(!A.run){const c=clipBy(anims,/run|sprint/i);if(c)A.run=s.mixer.clipAction(c);}if(!A.walk){const c=clipBy(anims,/walk/i);if(c)A.walk=s.mixer.clipAction(c);}
  if(!A.fire){const c=clipBy(anims,/fire|shoot/i);if(c)A.fire=s.mixer.clipAction(c);}
  s.acts=A;s.full=!!(A.cIdle&&A.dF);s.base='idle';s.W={};
  for(const k in A){const a=A[k];if(ONESHOT.has(k)){a.setLoop(THREE.LoopOnce,1);a.clampWhenFinished=k[0]==='d'&&k.length===2;a.enabled=false;}else{a.play();const w=k==='idle'?1:0;a.setEffectiveWeight(w);a.enabled=w>0;s.W[k]=w;}}}
// pick the locomotion/stance clip from speed, crouch and firing state
function baseKey(s,spd,crouch,firing){const A=s.acts;if(s.pose&&A[s.pose])return s.pose;const pis=s.pistol&&A.pIdle;
  if(spd>.3){if(crouch>.5&&A.cWalk)return 'cWalk';if(spd<2.7)return firing&&A.aimWalk?'aimWalk':(A.walk?'walk':'run');if(spd>5.2&&A.sprint)return 'sprint';return A.run?'run':'walk';}
  if(crouch>.5&&A.cIdle)return firing&&A.cFire?'cFire':'cIdle';if(firing)return pis&&A.pFire?'pFire':'fire';return pis?'pIdle':'idle';}
function animSet(s,dt,spd,crouch,firing){if(!s.acts||s.dead)return;const A=s.acts;let key=baseKey(s,spd,crouch,firing);if(!A[key])key='idle';s.base=key;if(key!=='cWalk'&&key!=='aimWalk')s._mix=0;
  if(A[key].timeScale!==undefined&&(key==='walk'||key==='run'||key==='cWalk'||key==='aimWalk')){const nat={walk:1.89,run:4.58,cWalk:.66,aimWalk:.97}[key];s._mix=0;if(key==='cWalk'&&spd>1.3&&A.run){s._mix=clamp((spd-1.3)/1.1,0,1)*.26;const stride=(1-s._mix)*.79+s._mix*3.02,cyc=stride/spd;A.cWalk.timeScale=1.2/cyc;A.run.timeScale=0;A.run.time=(A.cWalk.time/1.2%1)*A.run.getClip().duration;}else if(key==='aimWalk'&&spd>1.5&&A.walk){s._mix=.5;const cyc=(.5*1.07+.5*2.08)/spd;A.aimWalk.timeScale=1.1/cyc;A.walk.timeScale=0;A.walk.time=A.aimWalk.time;}else A[key].timeScale=clamp(spd/nat,.6,1.75);if(s._rev){A[key].timeScale*=-1;}}
  else if(key==='sprint'&&A.sprint)A.sprint.timeScale=clamp(spd/7.48,.7,1.25)*(s._rev?-1:1);
  let osw=0;if(s.os){s.os.t+=dt;const o=s.os;osw=Math.min(1,o.t/.12,(o.dur-o.t)/.18)*o.max;if(o.t>=o.dur){o.a.enabled=false;o.a.stop();s.os=null;osw=0;}else o.a.setEffectiveWeight(Math.max(0,osw));}
  const k=Math.min(1,dt*9);let tot=0;for(const n in s.W){const mk=key==='cWalk'?'run':'walk';const tgt=n===key?1-(s._mix||0):(s._mix&&n===mk?s._mix:0);s.W[n]=s.W[n]+(tgt-s.W[n])*k;if(s.W[n]<.002&&tgt===0)s.W[n]=0;tot+=s.W[n];}
  for(const n in s.W){const a=A[n],w=tot>0?s.W[n]/tot:(n==='idle'?1:0);const on=w>0;if(on&&!a.enabled){a.enabled=true;}else if(!on&&a.enabled)a.enabled=false;if(on)a.setEffectiveWeight(w*(1-osw));}}
function animOnce(s,key,max=1){if(!s.acts||s.dead)return false;const a=s.acts[key];if(!a)return false;if(s.os&&s.os.a!==a&&s.os.t<s.os.dur*.5&&key==='hit')return false;if(s.os&&s.os.a!==a){s.os.a.enabled=false;s.os.a.stop();}
  a.reset();a.enabled=true;a.setEffectiveWeight(0);a.play();s.os={a,t:0,dur:a.getClip().duration/Math.max(.01,a.timeScale),max};return true;}
function animDie(s,kind){if(!s.acts||!s.full){return false;}const A=s.acts;const a=A[kind]||A.dF;if(s.os){s.os.a.enabled=false;s.os=null;}
  for(const n in s.W){A[n].enabled=false;A[n].setEffectiveWeight(0);}a.reset();a.enabled=true;a.setEffectiveWeight(1);a.play();s.dead=true;s.rig.position.y=0;s.rig.rotation.set(0,0,0);return true;}
function animRevive(s){if(!s.acts)return;s.dead=false;for(const k of ['dF','dB','dH'])if(s.acts[k]){s.acts[k].stop();s.acts[k].enabled=false;}}
function setSoldierGun(s,wid){if(!s.gun)return;s.gun.clear();if(s.handGun){s.handGun.parent&&s.handGun.parent.remove(s.handGun);s.handGun=null;}const w=WEAPONS[wid];if(!w)return;let mdl;
  if(s.handBone){if(!WMODELS[wid]){loadWeapon(wid).then(()=>{if(WMODELS[wid])setSoldierGun(s,wid);});}else{mdl=WMODELS[wid].clone(true);s.handBone.add(mdl);s.handGun=mdl;s.heavy=w.cls==='lmg';const mz=mdl.getObjectByName('Muzzle');if(mz)s.muz=mz;return;}}
  if(WMODELS[wid]){mdl=WMODELS[wid].clone(true);s.gun.add(mdl);s.heavy=false;s.gun.position.set(-.14,1.16,.2);s.gun.rotation.set(-.06,0,0);const mz=mdl.getObjectByName('Muzzle');s.muz.position.set(-.14,1.18+(mz?mz.position.y:0),.2+(mz?mz.position.z:.8));return;}
  if(wid==='mg42'&&PROPS.mg42){mdl=PROPS.mg42.clone(true);}else{const vm=buildGunVM(effStats(wid,{}),{wood:MAT.wood,met:MAT.gunMetal,skin:MAT.skin,sleeve:MAT.olive,blued:MAT.gunMetal});vm.traverse(o=>{if(o.isMesh){if(o.material===MAT.skin||o.material===MAT.olive)o.visible=false;o.renderOrder=0;o.castShadow=true;}});mdl=new THREE.Group();mdl.add(vm);vm.rotation.y=Math.PI;vm.scale.setScalar(1.15);}
  s.gun.add(mdl);s.heavy=w.cls==='lmg';s.gun.position.set(-.1,s.heavy?1.08:1.3,s.heavy?.35:.3);if(!(wid==='mg42'&&PROPS.mg42))s.gun.rotation.y=0;
  s.muz.position.set(-.1,s.heavy?1.1:1.33,s.heavy?1:1);}
// procedural pose for rigs without animation clips (character faces +z, its right side is -x)
const D=(x,y,z)=>new V3(x,y,z).normalize();
function poseProc(s,dt,run,crouch,aim){const B=s.bones;for(const n in s.rest)B[n].quaternion.copy(s.rest[n]);s.g.updateMatrixWorld(true);
  s.t+=dt*(run?9:1.4);const q=new THREE.Quaternion();s.rig.getWorldQuaternion(q);const W=v=>v.clone().applyQuaternion(q);
  const sw=Math.sin(s.t)*run, br=Math.sin(s.t*.5)*.015;
  if(B.Spine&&B.Head)aimBone(B.Spine,B.Head,W(D(0,1,.08+run*.15+crouch*.2)));
  // legs
  const leg=(up,lo,ft,ph)=>{if(!up||!lo||!ft)return;const a=ph*.7*run+crouch*1.2;aimBone(up,lo,W(D(0,-Math.cos(a),Math.sin(a))));const k=a-(run?Math.max(0,-ph)*1.1+.25:0)-crouch*2.3;aimBone(lo,ft,W(D(0,-Math.cos(k),Math.sin(k))));};
  leg(B.LeftUpLeg,B.LeftLeg,B.LeftFoot,sw);leg(B.RightUpLeg,B.RightLeg,B.RightFoot,-sw);
  // arms hold weapon
  const h=s.heavy;if(B.RightArm&&B.RightForeArm&&B.RightHand){aimBone(B.RightArm,B.RightForeArm,W(D(-.35,-.8,h?.25:.35+br)));aimBone(B.RightForeArm,B.RightHand,W(D(.25,h?-.15:.05,1)));}
  if(B.LeftArm&&B.LeftForeArm&&B.LeftHand){aimBone(B.LeftArm,B.LeftForeArm,W(D(.3,-.6,.75)));aimBone(B.LeftForeArm,B.LeftHand,W(D(-.25,h?-.1:.18,1)));}}
const mixers=[];
function makeSoldier(team,variant){const tk=teamKey(team);if(CHAR[tk]&&CHAR[tk].length)return makeSoldierGLB(tk,variant);team=(team==='us'||CHAR_FILES[team]&&/us|ranger|nightjar/.test(team))?'us':'axis';
  const ax=team==='axis',g=new THREE.Group(),rig=new THREE.Group();g.add(rig);const mU=ax?MAT.feld:MAT.olive;const hit=[];
  const torso=box(.5,.62,.3,mU);torso.position.y=1.17;rig.add(torso);torso.userData.part='body';hit.push(torso);
  const belt=box(.52,.08,.32,MAT.leather);belt.position.y=.87;rig.add(belt);
  const pack=box(.38,.4,.18,ax?MAT.leather:MAT.olive);pack.position.set(0,1.2,-.23);rig.add(pack);
  const head=box(.22,.25,.24,MAT.skin);head.position.y=1.62;rig.add(head);head.userData.part='head';hit.push(head);
  const helm=new THREE.Mesh(ax?GEO.helmAx:GEO.helmUS,ax?MAT.helmAx:MAT.helmUS);helm.position.y=ax?1.75:1.7;helm.castShadow=true;rig.add(helm);helm.userData.part='head';hit.push(helm);
  const legs=[];for(const sx of[-.13,.13]){const p=new THREE.Group();p.position.set(sx,.88,0);const l=box(.19,.82,.22,mU);l.position.y=-.41;p.add(l);const bt=box(.2,.14,.3,MAT.boot);bt.position.set(0,-.8,.04);p.add(bt);rig.add(p);legs.push(p);l.userData.part='body';hit.push(l);}
  const arms=[];for(const sx of[-.31,.31]){const p=new THREE.Group();p.position.set(sx,1.42,0);const a=box(.14,.58,.15,mU);a.position.y=-.29;p.add(a);const hd=box(.1,.1,.1,MAT.skin);hd.position.y=-.6;p.add(hd);p.rotation.x=sx<0?-1.25:-.9;p.rotation.z=sx<0?.35:-.15;rig.add(p);arms.push(p);}
  const rifle=box(.07,.09,1.1,MAT.wood);rifle.position.set(.02,1.25,.45);rig.add(rifle);
  const muz=new THREE.Object3D();muz.position.set(.02,1.27,1.02);rig.add(muz);
  return{g,rig,legs,arms,hit,muz};
}

/* ================= PARTICLES ================= */
function radTex(stops,n){return ctex(64,64,(x,w,h)=>{const g=x.createRadialGradient(32,32,0,32,32,32);stops.forEach(s=>g.addColorStop(s[0],s[1]));x.fillStyle=g;x.fillRect(0,0,w,h);if(n){x.globalCompositeOperation='destination-out';for(let i=0;i<n;i++){x.fillStyle=`rgba(0,0,0,${Math.random()*.25})`;x.beginPath();x.arc(Math.random()*64,Math.random()*64,rnd(2,8),0,7);x.fill();}}});}
const PT={smoke:radTex([[0,'rgba(255,255,255,.85)'],[.45,'rgba(255,255,255,.4)'],[1,'rgba(255,255,255,0)']],40),
  fire:radTex([[0,'rgba(255,255,230,1)'],[.25,'rgba(255,200,90,.9)'],[.6,'rgba(255,90,20,.4)'],[1,'rgba(255,40,0,0)']]),
  flash:ctex(64,64,(x)=>{x.translate(32,32);for(let i=0;i<6;i++){x.rotate(Math.PI/3);const g=x.createLinearGradient(0,0,30,0);g.addColorStop(0,'rgba(255,240,200,1)');g.addColorStop(1,'rgba(255,150,40,0)');x.fillStyle=g;x.beginPath();x.moveTo(0,-5);x.lineTo(32,0);x.lineTo(0,5);x.fill();}const g=x.createRadialGradient(0,0,0,0,0,14);g.addColorStop(0,'#fff');g.addColorStop(1,'rgba(255,200,100,0)');x.fillStyle=g;x.fillRect(-16,-16,32,32);})};
const PART={pool:[],act:[]};
for(let i=0;i<700;i++){const s=new THREE.Sprite(softSprite(new THREE.SpriteMaterial({map:PT.smoke,transparent:true,depthWrite:false}),{noise:.4,hard:.1}));s.visible=false;scene.add(s);PART.pool.push(s);}
const PTYPE={
  smoke:{tex:'smoke',col:0x6e675d,add:0,s0:2,s1:8,life:[4,7],op:.5,grav:-.1,vel:[1,1.4,1],drag:.4},
  bsmoke:{tex:'smoke',col:0x2c2925,add:0,s0:2.5,s1:9,life:[4,7],op:.6,grav:-.2,vel:[.6,1.8,.6],drag:.3},
  fire:{tex:'fire',col:0xffffff,add:1,s0:1.6,s1:.3,life:[.4,.9],op:1,grav:-2,vel:[1.5,3,1.5],drag:1},
  dirt:{tex:'smoke',col:0x564835,add:0,s0:.8,s1:3.4,life:[1,1.6],op:.9,grav:9,vel:[5,11,5],drag:.6},
  spark:{tex:'fire',col:0xffcc66,add:1,s0:.25,s1:.05,life:[.25,.5],op:1,grav:9,vel:[9,9,9],drag:.2},
  dust:{tex:'smoke',col:0x9a8a70,add:0,s0:.15,s1:1,life:[.5,.8],op:.7,grav:-.3,vel:[.8,1.2,.8],drag:2},
  blood:{tex:'smoke',col:0x5a0808,add:0,s0:.12,s1:.55,life:[.3,.5],op:.9,grav:3,vel:[1.2,1.5,1.2],drag:2},
  splash:{tex:'smoke',col:0xcfdce0,add:0,s0:.3,s1:1.8,life:[.7,1.1],op:.8,grav:12,vel:[1.5,6,1.5],drag:.5},
  bigsplash:{tex:'smoke',col:0xd8e2e4,add:0,s0:1.2,s1:5,life:[1.4,2],op:.85,grav:9,vel:[3,16,3],drag:.3},
  msmoke:{tex:'smoke',col:0xb8b4ac,add:0,s0:.06,s1:.55,life:[.5,.9],op:.35,grav:-.6,vel:[.15,.25,.15],drag:2},
  flash:{tex:'flash',col:0xffffff,add:1,s0:3.5,s1:5,life:[.08,.12],op:1,grav:0,vel:[0,0,0],drag:0},
  mflash:{tex:'flash',col:0xffffff,add:1,s0:.6,s1:.9,life:[.05,.06],op:1,grav:0,vel:[0,0,0],drag:0}
};
let partLimit=450;
function emit(type,pos,n=1,dir){const T=PTYPE[type];for(let i=0;i<n;i++){if(PART.act.length>=partLimit||!PART.pool.length)return;const s=PART.pool.pop();const m=s.material;m.map=PT[T.tex];m.color.setHex(T.col);m.blending=T.add?THREE.AdditiveBlending:THREE.NormalBlending;m.rotation=Math.random()*6.28;m.opacity=T.op;
  s.position.copy(pos);const v=new V3(rnd(-T.vel[0],T.vel[0]),T.vel[1]*(type==='dirt'||type==='splash'||type==='bigsplash'?rnd(.5,1):rnd(.2,1)),rnd(-T.vel[2],T.vel[2]));if(dir)v.addScaledVector(dir,rnd(.5,1));const l=rnd(T.life[0],T.life[1]);
  s.userData={T,v,life:l,max:l};s.scale.setScalar(T.s0);s.visible=true;PART.act.push(s);}}
function updParts(dt){for(let i=PART.act.length-1;i>=0;i--){const s=PART.act[i],u=s.userData;u.life-=dt;if(u.life<=0){s.visible=false;PART.act.splice(i,1);PART.pool.push(s);continue;}
  const k=1-u.life/u.max;u.v.y-=u.T.grav*dt;u.v.multiplyScalar(1-u.T.drag*dt);s.position.addScaledVector(u.v,dt);s.scale.setScalar(lerp(u.T.s0,u.T.s1,Math.sqrt(k)));s.material.opacity=u.T.op*(k<.1?k*10:1)*(1-k);}}
// tracers
const TRC={pool:[],act:[]};const trGeo=new THREE.BoxGeometry(.035,.035,1);
for(let i=0;i<60;i++){const m=new THREE.Mesh(trGeo,new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));m.visible=false;scene.add(m);TRC.pool.push(m);}
function tracer(a,b,col=0xffd27a){const m=TRC.pool.pop();if(!m)return;const d=b.clone().sub(a);const L=d.length();if(L<1){TRC.pool.push(m);return;}m.material.color.setHex(col);m.userData={a:a.clone(),dir:d.normalize(),L,t:0,len:Math.min(5,L*.4)};m.scale.set(1,1,m.userData.len);m.visible=true;TRC.act.push(m);}
function updTracers(dt){for(let i=TRC.act.length-1;i>=0;i--){const m=TRC.act[i],u=m.userData;u.t+=dt*320;if(u.t>u.L+u.len){m.visible=false;TRC.act.splice(i,1);TRC.pool.push(m);continue;}const c=Math.min(u.t,u.L)-u.len/2;m.position.copy(u.a).addScaledVector(u.dir,Math.max(u.len/2,c));m.lookAt(m.position.clone().add(u.dir));}}
// emitters
const emitters=[];function addEmitter(pos,type,rate,ttl=1e9){emitters.push({pos:pos.clone(),type,rate,t:0,ttl});}
addEmitter(new V3(-19,H(-19,12)+2,12),'bsmoke',.35);addEmitter(new V3(-19,H(-19,12)+1.8,12),'fire',.08);
addEmitter(new V3(-40,0,30),'smoke',.6);addEmitter(new V3(35,0,-2),'smoke',.7);addEmitter(new V3(-60,8,-50),'bsmoke',.5);addEmitter(new V3(55,9,-58),'bsmoke',.6);addEmitter(new V3(42,0,64),'bsmoke',.4);for(const [x,z] of [[-50,18],[-28,-6],[48,22],[24,-9],[-8,28],[60,-30],[-45,-35]])addEmitter(new V3(x,H(x,z)+.5,z),'smoke',rnd(.5,.9));addEmitter(new V3(42,1.2,64),'fire',.1);
function updEmitters(dt){for(let i=emitters.length-1;i>=0;i--){const e=emitters[i];e.ttl-=dt;if(e.ttl<=0){emitters.splice(i,1);continue;}e.t-=dt;if(e.t<=0){e.t=e.rate*(.6+Math.random()*.8);emit(e.type,e.pos.clone().add(new V3(rnd(-.8,.8),0,rnd(-.8,.8))));}}}

/* ================= GAME STATE ================= */
let state='menu',time=0,shake=0;
const pl={pos:new V3(0,0,35.2),vel:new V3(),yaw:0,pitch:0,onG:true,stance:0,eye:1.65,hp:100,lastHurt:-99,ads:0,adsOn:false,sprint:false,cur:0,ws:[],wdef:[],vm:[],reload:0,switchT:0,fireCool:0,nades:4,bob:0,kick:0,melee:0,plant:0,trig:false,lastShot:-9,deaths:0};
const stats={shots:0,hits:0,kills:0,heads:0,start:0,score:0};
const keys={};let mouseL=false,mouseR=false;
const enemies=[],allies=[],nades=[];let hitList=[];
function rebuildHit(){hitList=statics.slice();for(const e of enemies)if(e.alive)hitList.push(...e.s.hit);}

/* ---- viewmodel ---- */
const vmScene=new THREE.Scene();vmScene.environment=scene.environment;const vmCam=new THREE.PerspectiveCamera(52,innerWidth/innerHeight,.01,10);vmScene.add(vmCam);
vmScene.add(new THREE.HemisphereLight(0xb4bcc4,0x4a3e30,1.8));{const dl=new THREE.DirectionalLight(0xffcc99,3.2);dl.position.set(-1,2,1.5);vmScene.add(dl);}
const VM=new THREE.Group();vmCam.add(VM);const vms=[];
function vmMat(m){const c=m.clone();c.fog=false;return c;}
const VMMATS={wood:vmMat(MAT.wood),met:vmMat(MAT.gunMetal),skin:vmMat(MAT.skin),sleeve:vmMat(MAT.olive),blued:vmMat(MAT.gunMetal)};VMMATS.sleeve.color.setHex(0x4a4832);VMMATS.blued.color.setHex(0x2e3034);
let LOADOUT={primary:'garand',secondary:'m1911',att:{}};
try{const l=JSON.parse(localStorage.getItem('ir_loadout')||'null');if(l&&WEAPONS[l.primary]&&WEAPONS[l.secondary])LOADOUT=Object.assign(LOADOUT,l);}catch(e){}
function saveLO(){try{localStorage.setItem('ir_loadout',JSON.stringify(LOADOUT))}catch(e){}}
// ---- first-person arms (IK onto the weapon's Grip / SupportHand nodes) ----
let ARMS=null;
function setupArms(src){const wrap=new THREE.Group();wrap.add(src);wrap.scale.set(1.12,1.12,-1.12);wrap.position.set(0,.02,-.12);
  src.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.fog=false;o.castShadow=false;o.receiveShadow=false;o.renderOrder=10;o.frustumCulled=false;
    if(/skin/i.test(o.material.name||'')){o.material.envMapIntensity=.7;}else if(/sleeve|wool/i.test(o.material.name||'')){o.material.roughness=1;}}});
  const B={};for(const n of ['RightUpperArm','RightForeArm','RightHand','RightMiddle1','LeftUpperArm','LeftForeArm','LeftHand','LeftMiddle1'])B[n]=src.getObjectByName(n);
  if(!B.RightHand||!B.LeftHand)return;const rest=[];src.traverse(o=>{if(o.isBone)rest.push([o,o.quaternion.clone()]);});
  vmCam.add(wrap);wrap.visible=false;ARMS={wrap,B,rest,root:src};
  // re-equip so guns drop their box hands
  if(pl.wdef[0])for(let s=0;s<2;s++){const w=pl.wdef[s];if(w){const ws=pl.ws[s];equip(s,w.id,w.att,true);pl.ws[s]=ws;}}}
const _fz=v=>v.set(v.x,v.y,-v.z);
const HC0={hipX:0,hipY:.015,hipZ:0,rOff:[0,-.012,.01],lOff:[0,-.018,0],rPole:[.9,-1,.35],lPole:[-.7,-1,.15],rDir:[-.35,-.5,0,.6],lDir:[.7,0,0,.6],rCurl:null,lCurl:[.9,1.1,.8,.5]};window.HC0=HC0;
function gunPoints(m,w){m.updateMatrixWorld(true);const bb=new THREE.Box3().setFromObject(m);const L=bb.max.z-bb.min.z,rear=bb.max.z,cx=(bb.min.x+bb.max.x)/2;const rc=new THREE.Raycaster();const meshes=[];m.traverse(o=>{if(o.isMesh)meshes.push(o);});
  const bottom=z=>{rc.set(new V3(cx,bb.min.y-.2,z),new V3(0,1,0));const h=rc.intersectObjects(meshes,false)[0];return h?h.point.y:null;};
  const cls=w.cls;const fg=cls==='pistol'?.22:cls==='smg'?.36:.31;let fs=cls==='pistol'?.22:cls==='smg'?.6:cls==='lmg'?.58:.56;let zs=rear-L*fs;zs=Math.max(zs,-.58);
  const zg=rear-L*fg;let yg=bottom(zg),ys=null;{let best=null;for(let k=-3;k<=3;k++){const z=zs+k*.03;const y=bottom(z);if(y===null)continue;if(best===null||y>best.y)best={y,z};}if(best){ys=best.y;zs=best.z;}}const capY=bb.max.y-.09;if(ys!==null&&ys<capY-.06)ys=capY-.06;if(yg!==null&&yg<capY-.12)yg=capY-.12;
  return{grip:new V3(cx,(yg??bb.min.y+.05)+.03,zg),sup:new V3(cx,(ys??bb.min.y+.06)+.02,zs)};}
function ik2(up,fo,ha,T,pole){const S=up.getWorldPosition(new V3()),E0=fo.getWorldPosition(new V3()),H0=ha.getWorldPosition(new V3());
  const a=S.distanceTo(E0),b=E0.distanceTo(H0);let d=S.distanceTo(T);d=clamp(d,Math.abs(a-b)+1e-3,a+b-1e-3);
  const u=T.clone().sub(S).normalize();const cA=clamp((a*a+d*d-b*b)/(2*a*d),-1,1),sA=Math.sqrt(1-cA*cA);
  const n=pole.clone().sub(u.clone().multiplyScalar(pole.dot(u))).normalize();const E=S.clone().addScaledVector(u,a*cA).addScaledVector(n,a*sA);
  aimBone(up,fo,E.clone().sub(S).normalize());aimBone(fo,ha,S.clone().addScaledVector(u,d).sub(E).normalize());}
const CURL={r:[-.9,-1.0,-.7,-.45],l:[-.8,-.9,-.6,-.4]};window.CURL=CURL;
function rollHand(h,m1,ang){if(!h||!m1||!ang)return;const ax=m1.getWorldPosition(new V3()).sub(h.getWorldPosition(new V3())).normalize();_q1.setFromAxisAngle(ax,ang);h.parent.getWorldQuaternion(_q2);_q3.copy(_q2).multiply(h.quaternion);_q3.premultiply(_q1);h.quaternion.copy(_q2.invert().multiply(_q3));h.updateMatrixWorld(true);}
function curlHand(root,side,c){const i1=root.getObjectByName(side+'Index1'),p1=root.getObjectByName(side+'Pinky1');if(!i1||!p1)return;
  const ax=p1.getWorldPosition(new V3()).sub(i1.getWorldPosition(new V3())).normalize();const sg=c[3]>=0?1:-1;
  for(const f of ['Index','Middle','Ring','Pinky'])for(let j=1;j<=3;j++){const b=root.getObjectByName(side+f+j);if(!b)continue;const ang=(j===1?c[0]:j===2?c[1]:c[2]);
    _q1.setFromAxisAngle(ax,ang*sg);b.parent.getWorldQuaternion(_q2);_q3.copy(_q2).multiply(b.quaternion);_q3.premultiply(_q1);b.quaternion.copy(_q2.invert().multiply(_q3));b.updateMatrixWorld(true);}
  for(let j=1;j<=3;j++){const b=root.getObjectByName(side+'Thumb'+j);if(!b)continue;_q1.setFromAxisAngle(ax,Math.abs(c[3])*sg*.6);b.parent.getWorldQuaternion(_q2);_q3.copy(_q2).multiply(b.quaternion);_q3.premultiply(_q1);b.quaternion.copy(_q2.invert().multiply(_q3));b.updateMatrixWorld(true);}}
function solveArms(){if(!ARMS)return;const g=pl.vm[pl.cur];const ok=state==='play'&&VM.visible&&g&&g.visible&&g.userData.grip;ARMS.wrap.visible=!!ok;if(!ok)return;
  vmCam.updateMatrixWorld(true);const gp=g.userData.grip,sp=g.userData.sup;
  const HC=window.HC||HC0;const tR=g.localToWorld(gp.clone().add(new V3(...HC.rOff))).add(VMA.rh),tL=VMA.kn?VMA.kn.clone():g.localToWorld(sp.clone().add(new V3(...HC.lOff))).add(VMA.lh);
  const fwd=new V3(0,-.08,-1).applyQuaternion(VM.quaternion).normalize();
  for(const [o,q] of ARMS.rest)o.quaternion.copy(q);ARMS.wrap.scale.z=1.12;ARMS.wrap.position.z=.12;ARMS.wrap.updateMatrixWorld(true);
  const B=ARMS.B;const tR0=tR.clone();ik2(B.RightUpperArm,B.RightForeArm,B.RightHand,_fz(tR),_fz(new V3(...HC.rPole)));
  if(g.userData.pistol){ik2(B.LeftUpperArm,B.LeftForeArm,B.LeftHand,_fz(tR0.clone().add(new V3(-.03,-.035,.015))),_fz(new V3(-.8,-1,.3)));}
  else ik2(B.LeftUpperArm,B.LeftForeArm,B.LeftHand,_fz(tL),_fz(new V3(...HC.lPole)));
  const fz=_fz(fwd.clone());if(B.RightMiddle1)aimBone(B.RightHand,B.RightMiddle1,_fz(fwd.clone().multiplyScalar(HC.rDir[3]).add(new V3(HC.rDir[0],HC.rDir[1],HC.rDir[2]))).normalize());if(B.LeftMiddle1)aimBone(B.LeftHand,B.LeftMiddle1,_fz(fwd.clone().multiplyScalar(HC.lDir[3]).add(new V3(HC.lDir[0],HC.lDir[1],HC.lDir[2]))).normalize());
  rollHand(B.RightHand,B.RightMiddle1,HC.rRoll||0);rollHand(B.LeftHand,B.LeftMiddle1,HC.lRoll||0);curlHand(ARMS.root,'Right',HC.rCurl||CURL.r);curlHand(ARMS.root,'Left',g.userData.pistol?[1.35,1.45,1.1,.7]:(HC.lCurl||CURL.l));
  ARMS.wrap.scale.z=-1.12;ARMS.wrap.position.z=-.12;}
function vmFromModel(w,src){const g=new THREE.Group();const m=src.clone(true);m.rotation.y=Math.PI;const P=new V3(.012,-.04,-.04);m.position.copy(P);
  m.traverse(o=>{if(o.isMesh){o.material=gunMat(o.material.clone());o.material.fog=false;o.castShadow=false;o.receiveShadow=false;o.renderOrder=10;}});g.add(m);g.updateMatrixWorld(true);
  const node=n=>{const o=m.getObjectByName(n);return o?o.getWorldPosition(new V3()):null;};const sup=node('SupportHand')||new V3(0,-.02,-.4),muzP=node('Muzzle')||new V3(0,.03,-.8),sr=node('SightRear'),sf=node('SightFront');
  const pistol=w.cls==='pistol';g.userData.pistol=pistol;{const gp=gunPoints(m,w);g.userData.grip=node('Grip')||gp.grip;g.userData.sup=node('SupportHand')||gp.sup;}const add=(o,x,y,z)=>{o.position.set(x,y,z);if(ARMS&&o.isMesh&&(o.material===VMMATS.skin||o.material===VMMATS.sleeve))return o;g.add(o);return o;};const S1=VMMATS.skin,S2=VMMATS.sleeve;const bx=(a,b,c,mt)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(a,b,c),mt);o.renderOrder=10;return o;};
  add(bx(.045,.055,.065,S1),P.x,P.y-.01,P.z);const rs=add(bx(.068,.068,.3,S2),P.x+.035,P.y-.06,P.z+.16);rs.rotation.set(.3,.15,0);
  if(pistol){add(bx(.04,.05,.07,S1),P.x-.03,P.y-.02,P.z+.005);const ls=add(bx(.06,.06,.3,S2),P.x-.06,P.y-.07,P.z+.16);ls.rotation.set(.3,-.3,0);}
  else{add(bx(.045,.04,.075,S1),sup.x,sup.y-.035,sup.z);const ls=add(bx(.062,.062,.32,S2),sup.x-.05,sup.y-.085,sup.z+.15);ls.rotation.set(.22,-.35,0);}
  if(w.scoped&&sr&&sf){const len=w.att.optic==='scope4'?.3:.2;const c=new THREE.Mesh(new THREE.CylinderGeometry(.019,.019,len,12),VMMATS.blued);c.rotation.x=Math.PI/2;c.renderOrder=10;add(c,0,Math.max(sr.y,sf.y)+.035,(sr.z+sf.z)/2+.08);}
  const mz=new THREE.Object3D();mz.position.copy(muzP);g.add(mz);g.userData.muz=mz;
  const sy=sr&&sf?(sr.y+(w.scoped?.035:0)*0+(sf.y-sr.y)*.5):.05;w.aim=[sr&&sf&&!w.scoped?-(sr.x+sf.x)/2:0,-(w.scoped?(sr&&sf?Math.max(sr.y,sf.y):(sr||sf)?(sr||sf).y:.05)+.035:sy),pistol?-.32:-.3];return g;}
function equip(slot,wid,att,full=true){const w=effStats(wid,att);pl.wdef[slot]=w;if(pl.vm[slot])VM.remove(pl.vm[slot]);const tmpG=WMODELS[wid]||tempGun(wid);const g=tmpG?vmFromModel(w,tmpG):buildGunVM(w,VMMATS);
  if(!WMODELS[wid])loadWeapon(wid).then(()=>{if(WMODELS[wid]&&pl.wdef[slot]&&pl.wdef[slot].id===wid){const ws=pl.ws[slot];equip(slot,wid,att,true);pl.ws[slot]=ws;}});
  if(wid==='mg42'&&PROPS.mg42&&!WMODELS[wid]){g.children.forEach(c=>{if(c.isMesh&&c.material!==VMMATS.skin&&c.material!==VMMATS.sleeve)c.visible=false;});const mm=PROPS.mg42.clone(true);mm.scale.setScalar(.72);mm.position.set(0,-.005,-.56);mm.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.fog=false;o.castShadow=false;o.renderOrder=10;}});g.add(mm);g.userData.muz.position.set(0,.02,-.56-(PROPS.mg42.userData.len||1.2)*.36);}gunExtras(g,w);g.visible=slot===pl.cur;VM.add(g);pl.vm[slot]=g;pl.ws[slot]={mag:w.mag,res:full?w.res:w.mag*3};}
const mflash=new THREE.Sprite(softSprite(new THREE.SpriteMaterial({map:PT.flash,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,fog:false}),{noise:.2,hard:.2}));mflash.visible=false;mflash.scale.setScalar(.35);

/* ================= HUD helpers ================= */
let subQ=[],subT=0,curSub=null;
function say(who,text,dur=3.5,id){subQ.push({who,text,dur,id:id||vkey(text)});}
function vkey(t){let h=0x811c9dc5;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return 'v'+h.toString(16).padStart(8,'0');}
function updSubs(dt){if(subT>0){subT-=dt;if(subT<=0)$('subs').innerHTML='';}if(subT<=0&&subQ.length){const s=subQ.shift();subT=s.dur;playVoice(s.id,d=>{if(curSub===s)subT=Math.max(subT,d+.35-(s.dur-subT));});curSub=s;if(S.subs)$('subs').innerHTML=(s.who?`<b>${s.who}:</b> `:'')+s.text;SND.ui();}}
function feed(html){if(!$('feed'))return;const d=document.createElement('div');d.innerHTML=html;$('feed').prepend(d);setTimeout(()=>d.remove(),4000);while($('feed').children.length>5)$('feed').lastChild.remove();}
function xp(t){if(!S.xpPopups)return;const d=document.createElement('div');d.textContent=t;$('xp').appendChild(d);setTimeout(()=>d.remove(),1400);}
let hitmT=0;function hitmark(kill){if(!S.hitmarkers)return;const h=$('hitm');h.className=kill?'kill':'';h.style.opacity=1;hitmT=.25;SND.hit();}
function dmgDir(src){const dx=src.x-pl.pos.x,dz=src.z-pl.pos.z;const ang=Math.atan2(dx,-dz)*180/Math.PI;const bear=-pl.yaw*180/Math.PI;const rel=ang-bear;const d=document.createElement('div');d.className='dd';d.style.transform=`rotate(${rel}deg)`;$('dmgdir').appendChild(d);d.animate([{opacity:1},{opacity:0}],{duration:1400});setTimeout(()=>d.remove(),1400);}
function setObj(txt){$('obj').innerHTML=`<div class="h">OBJECTIVE</div>${txt}`;$('obj').classList.remove('flash');void $('obj').offsetWidth;$('obj').classList.add('flash');$('pobj').textContent='Objective: '+txt.replace(/<[^>]+>/g,'');}

/* ================= COMBAT ================= */
const ray=new THREE.Raycaster();
function terrainHit(o,d,maxD){let prev=0;for(let t=.5;t<maxD;t+=.6){const y=o.y+d.y*t;if(y<H(o.x+d.x*t,o.z+d.z*t)){let a=prev,b=t;for(let k=0;k<6;k++){const m=(a+b)/2;if(o.y+d.y*m<H(o.x+d.x*m,o.z+d.z*m))b=m;else a=m;}return b;}prev=t;}return Infinity;}
function castShot(o,d,maxD,list){ray.set(o,d);ray.far=maxD;const hs=ray.intersectObjects(list,false);const th=terrainHit(o,d,maxD);let h=hs[0];if(h&&h.distance<th)return{dist:h.distance,obj:h.object,point:h.point,n:h.face?h.face.normal.clone().transformDirection(h.object.matrixWorld):null};if(th<Infinity){const pt=o.clone().addScaledVector(d,th);const e=.2;return{dist:th,obj:null,point:pt,terrain:true,n:new V3(H(pt.x-e,pt.z)-H(pt.x+e,pt.z),2*e,H(pt.x,pt.z-e)-H(pt.x,pt.z+e)).normalize()};}return null;}
function blocked(a,b){const d=b.clone().sub(a);const L=d.length();d.normalize();const r=castShot(a,d,L-.3,statics);return !!r;}
function eyePos(){const v=new V3(pl.pos.x,pl.pos.y+pl.eye,pl.pos.z);if(pl.lean)v.add(leanOffset());return v;}
function camFwd(){const v=new V3();camera.getWorldDirection(v);return v;}
// ---- bullet hole decals ----
const HOLES=[];let holeI=0;const holeTex=ctex(64,64,(x)=>{const g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(10,8,6,.95)');g.addColorStop(.25,'rgba(25,20,15,.85)');g.addColorStop(.5,'rgba(60,50,40,.35)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,64,64);});
const holeMat=softDecal(new THREE.MeshBasicMaterial({map:holeTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),.3);
for(let i=0;i<70;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),holeMat);m.visible=false;scene.add(m);HOLES.push(m);}
function bulletHole(p,n,terr){const m=HOLES[holeI++%HOLES.length];m.visible=true;m.position.copy(p).addScaledVector(n,.012);m.lookAt(p.clone().add(n));m.rotateZ(Math.random()*6.28);m.scale.setScalar(terr?rnd(.18,.3):rnd(.07,.11));}
// ---- shell casings ----
const SHELLS=[];const shellMat=new THREE.MeshStandardMaterial({color:0xb8862f,metalness:.9,roughness:.3});const shellGeo=new THREE.CylinderGeometry(.0055,.0055,.03,6);
for(let i=0;i<36;i++){const m=new THREE.Mesh(shellGeo,shellMat);m.visible=false;scene.add(m);SHELLS.push({m,v:new V3(),life:0,b:0,spin:new V3()});}let shellI=0;
function ejectShell(w){if(w.id==='webley')return;const s=SHELLS[shellI++%SHELLS.length];const right=new V3(Math.cos(pl.yaw),0,-Math.sin(pl.yaw)),f=camFwd();
  const base=TP&&pModel?pModel.muz.getWorldPosition(new V3()).addScaledVector(f,-.45):camera.position.clone().addScaledVector(right,.13).addScaledVector(f,.32).add(new V3(0,-.1,0));
  s.m.position.copy(base);s.v.copy(right).multiplyScalar(rnd(1.6,2.6)).add(new V3(0,rnd(1.8,2.8),0)).addScaledVector(f,rnd(-.4,.2)).add(pl.vel);s.life=4;s.b=0;s.spin.set(rnd(-20,20),rnd(-20,20),rnd(-20,20));s.m.visible=true;
  if(w.cls==='shotgun'){s.m.scale.set(2.2,1.6,2.2);shellMat.color.setHex(0xb8862f);}else s.m.scale.set(1,w.cls==='pistol'||w.cls==='smg'?.7:1,1);}
function updShells(dt){for(const s of SHELLS){if(!s.m.visible)continue;s.life-=dt;if(s.life<=0){s.m.visible=false;continue;}s.v.y-=9.8*dt;s.m.position.addScaledVector(s.v,dt);s.m.rotation.x+=s.spin.x*dt;s.m.rotation.y+=s.spin.y*dt;s.m.rotation.z+=s.spin.z*dt;
  const g=H(s.m.position.x,s.m.position.z)+.01;if(s.m.position.y<g){s.m.position.y=g;if(s.v.y<-1&&s.b<2){s.b++;if(s.m.position.distanceTo(camera.position)<6)SND.clink();}s.v.y*=-.3;s.v.x*=.5;s.v.z*=.5;s.spin.multiplyScalar(.4);}}}

function fire(){
  const w=pl.wdef[pl.cur],ws=pl.ws[pl.cur];
  if(pl.reload>0||pl.switchT>0||pl.fireCool>0||pl.melee>0||BCAM.on||pl.para)return;
  if(ws.mag<=0){SND.click();pl.fireCool=.3;if(ws.res>0)startReload();return;}
  pl.sprint=false;ws.mag--;pl.fireCool=w.rate;stats.shots++;pl.lastShot=time;gunShot(w);
  const mw=new V3();if(TP&&pModel){pModel.muz.getWorldPosition(mw);if(!w.sup)emit('mflash',mw,1);pModel.fireT=.3;}else{const mz=pl.vm[pl.cur].userData.muz;if(!w.sup){mz.add(mflash);mflash.visible=true;mflash.material.rotation=Math.random()*6;mflash.scale.setScalar(rnd(.25,.45)*(w.flashH?.45:1));setTimeout(()=>mflash.visible=false,45);}
  mz.getWorldPosition(mw);mw.applyMatrix4(camera.matrixWorld);}emit('msmoke',mw,w.sup?2:1);ejectShell(w);muzzleLight.position.copy(mw);playerShotFx(w,mw);
  const moving=Math.hypot(pl.vel.x,pl.vel.z)>1;const sp=lerp(w.spread*(moving?1.6:1)*(pl.stance===2?.45:pl.stance?0.7:1),w.ads,pl.ads);
  const o=eyePos();let kills=0;U.hit=false;const AIMD=magnetDir(o);
  for(let pi=0;pi<(w.pellets||1);pi++){
    let d=AIMD.clone();d.x+=rnd(-sp,sp);d.y+=rnd(-sp,sp);d.z+=rnd(-sp,sp);d.normalize();
    if(TP){const c0=camera.position.clone();const r0=castShot(c0,d,400,hitList);const tg=r0?r0.point:c0.addScaledVector(d,400);d=tg.sub(o).normalize();}
    kills+=shootRay(o,d,w,mw,pi===0);}
  if(U.hit)stats.hits++;if(U.hit&&!kills)hitmark(false);if(kills>=2&&!w.pellets)medal('collat',200);
  if(w.cls==='bolt'||w.cls==='shotgun')setTimeout(()=>SND.cycle&&SND.cycle(),Math.min(450,w.rate*500));
  recoilKick(w);rumble(w.cls==='bolt'||w.cls==='shotgun'?45:20,w.cls==='bolt'||w.cls==='shotgun'?.35:.12);
  if(ws.mag===0&&ws.res>0)setTimeout(()=>{if(state==='play'&&pl.ws[pl.cur]===ws&&ws.mag===0)startReload();},250);
}
function startReload(){const w=pl.wdef[pl.cur],ws=pl.ws[pl.cur];if(pl.reload>0||ws.mag>=w.mag||ws.res<=0||pl.switchT>0)return;pl.reload=w.rl;SND.reload();if(enemies.some(e=>e.alive&&e.aware&&e.pos.distanceTo(pl.pos)<70)&&callout('reload',10,CL.reload,true,.7))reply('cover',CL.cover,.9,.7);}
function finishReload(){const w=pl.wdef[pl.cur],ws=pl.ws[pl.cur];const need=w.mag-ws.mag,take=Math.min(need,ws.res);ws.mag+=take;ws.res-=take;if(pl.cur===0&&take>0){}}
function switchW(i){if(i===pl.cur||i<0||i>1||pl.switchT>0)return;pl.reload=0;pl.switchT=.45;pl.next=i;}
function meleeAtk(){if(pl.melee>0)return;pl.melee=.45;SND.knife();const f=camFwd();f.y=0;f.normalize();for(const e of enemies){if(!e.alive)continue;const d=e.pos.clone().sub(pl.pos);d.y=0;if(d.length()<(pl.wdef[pl.cur]&&pl.wdef[pl.cur].bayonet?3.4:2.4)&&d.normalize().dot(f)>.5){killEnemy(e,false,true);emit('blood',e.pos.clone().add(new V3(0,1.3,0)),10);break;}}}
function throwNade(fromEnemy,e){
  const m=new THREE.Mesh(new THREE.SphereGeometry(.07,8,6),MAT.helmUS);m.castShadow=true;scene.add(m);let p,v;
  if(fromEnemy){p=e.pos.clone().add(new V3(0,1.6,0));const tgt=pl.pos.clone().add(new V3(rnd(-2.5,2.5),0,rnd(-2.5,2.5)));const d=tgt.sub(p);const fl=Math.hypot(d.x,d.z);const T=clamp(fl/13,.8,2.2);v=new V3(d.x/T,(d.y+9*T*T)/T,d.z/T);}
  else{if(pl.nades<=0)return;pl.nades--;callout('frag',5,CL.frag,true,.8);p=eyePos().addScaledVector(camFwd(),.5);v=camFwd().multiplyScalar(17);v.y+=4;}
  m.position.copy(p);nades.push({m,v,fuse:fromEnemy?3.2:3,enemy:fromEnemy});}
function explode(p,big,owner){LAST_BLAST=p.clone();try{blastDestroy(p,big,owner);addScorch(p,big);}catch(_){}if(owner==='player')PLOUD=time;if(state==='play'){const dd=p.distanceTo(pl.pos);if(dd<(big?16:11))lensDirt=Math.max(lensDirt,clamp(1.3-dd/(big?16:11),0,1));}
  const dist=p.distanceTo(pl.pos);
  if(p.z>40.3&&p.y<.5){emit('bigsplash',p,big?24:14);emit('flash',p.clone().add(new V3(0,1,0)),1);}
  else{emit('flash',p.clone().add(new V3(0,.6,0)),1);if(p.y-groundAt(p.x,p.z)<1.2){const m=HOLES[holeI++%HOLES.length];m.visible=true;m.position.set(p.x,groundAt(p.x,p.z)+.04,p.z);m.lookAt(p.x,p.y+5,p.z);m.rotateZ(Math.random()*6.28);m.scale.setScalar(big?rnd(3.2,4.2):rnd(2,2.8));}emit('fire',p.clone().add(new V3(0,.6,0)),big?16:9);emit('dirt',p,big?22:12);emit('smoke',p.clone().add(new V3(0,1,0)),big?9:5);emit('spark',p,10);}
  flashLight.position.copy(p).add(new V3(0,2,0));flashLight.intensity=big?2500:1200;at(p,()=>SND.boom(dist));if(state==='play'&&dist<(big?40:28)){const k=clamp(1-dist/(big?40:28),0,1);rumble(120+k*380,.3+k*.7);earShock(k*(big?1:.8));suppress(k*.9);}
  if(S.shake)shake=Math.max(shake,clamp(1.2-dist/(big?60:35),0,1));
  if(owner){const R=big?9:7;
    if(dist<R&&state==='play'&&!blocked(p.clone().add(new V3(0,.5,0)),eyePos()))hurt((owner==='enemy'?140*DIFF[S.difficulty].dmg:120)*(1-dist/R),p,true);
    if(owner!=='enemy')damageTanks(p,big,owner);
    if(owner!=='enemy')for(const e of enemies){if(!e.alive)continue;const d=e.pos.distanceTo(p);if(d<R){e.hp-=220*(1-d/R);if(e.hp<=0)killEnemy(e,false,false,true,owner==='ally'?'ally':undefined);else{wake(e);if(owner==='player')hitmark(false);}}}}
}
function hurt(dmg,src,raw){if(window.__god)return;if(state!=='play'||!pl.alive)return;let _d=raw?dmg:dmg*DIFF[S.difficulty].dmg;if(pl.arm)_d=brArmor(_d);pl.hp-=_d;rumble(clamp(60+_d*5,70,420),clamp(.35+_d/60,.35,1));if(_d>=30)earShock(clamp(_d/90,0,.8));pl.lastHurt=time;dmgDir(src);SND.hurt();if(S.shake)shake=Math.max(shake,.25);if(pl.hp<=0)die();}
function killEnemy(e,head,melee,nade,by){
  if(!e.alive)return;e.alive=false;e.deathT=0;e.diedT=time;e.fallDir=Math.random()<.5?1:-1;if(animDie(e.s,head?'dH':nade?'dB':(Math.random()<.55?'dF':'dB')))e.deathT=1;rebuildHit();deathFx(e,head,nade);
  const nm=e.boss?(e.name||'Officer'):e.type==='mg'?(isInd()?'Machine Gunner':'MG42 Gunner'):'Rifleman';
  if(by==='br'){rebuildHit();return;}
  if(by==='squad'||by==='ally'||by==='netp'){feed(`<b>${by==='netp'?NET.kn:by==='ally'?'Sherman':'Squad'}</b> ▸ ${nm}`);squadEnemyDown(e);if(MODE)modeKill('us');return;}
  stats.kills++;if(head)stats.heads++;hitmark(true);
  let pts=100;let tag='';if(head){pts+=50;tag=' <em>(headshot)</em>';}
  if(!melee&&!nade&&U.ks&&S.slowmo!==false){const ks=U.ks;U.ks=null;let last=false;if(CUR===1&&mission.phase==='trench')last=enemies.filter(x=>x.m1&&x.alive).length===0;else if(LV&&LV.def&&!MODE){const ob=LV.def.objectives[LV.oi];if(ob&&ob.type==='clear'&&ob.st)last=enemies.filter(x=>x.alive&&x.group===ob.spawn[0].g).length===0;}
    const wc=pl.wdef[pl.cur].cls;if(last||(head&&ks.dist>5)||(wc==='bolt'&&ks.dist>25)||ks.dist>50||(ks.dist>20&&Math.random()<.35)||Math.random()<.1)bulletCam(ks.from,ks.to,e,head);}if(melee){pts+=50;tag=' <em>(knife)</em>';}if(nade)tag=' <em>(grenade)</em>';stats.score+=pts;
  const w=pl.wdef[pl.cur];xp(`+${pts}${head?' HEADSHOT':melee?' MELEE':''}`);feed(`<b>${HERO()}</b> <span class="fw">${melee?(isInd()?'🗡 KUKRI':'🔪 KNIFE'):nade?'💥 EXPLOSIVE':'︻ '+w.name}${head?' <em class="hs">⊕</em>':''}</span> ▸ ${nm}${tag}`);
  
  if(CUR===1&&e.type==='mg'&&!mission.bunkerDown)setTimeout(()=>{if(!mission.bunkerDown&&state!=='menu')spawnEnemy(BK.x,BK.z+1.6,'mg');},12000);
  squadEnemyDown(e);giveXP(pts);onKillHook(e,head,melee,nade);chGain(head?5:3);try{achEv('kstreak',MATCH.streak||0);}catch(_){}if(MODE)modeKill('us');saveProf();
}
function die(){if(U.lastShooter)U.lastShooter.killedKane=true;if(MODE&&!MODE.over){if(MODE.kind==='tdm'){modePlayerDown();return;}pl.alive=false;pl.deaths++;endMode();return;}MATCH.streak=0;updStreakBtn();saveProf();rumble(650,1);$('dead').querySelector('h1').textContent='K.I.A.';if(pModel&&TP){let t=0;const f=()=>{t+=.06;pModel.rig.rotation.x=-Math.PI/2*ease(Math.min(1,t));pModel.rig.position.y=0;if(t<1)setTimeout(f,16);};f();}pl.alive=false;pl.deaths++;state='dead';exitLock();document.body.classList.remove('play');
  const q=["The beach doesn't care how brave you are. Keep your head down.","Cover is life. Hedgehogs, the tank, the seawall — use them.","Crouched and prone soldiers are much harder to hit.","Grenades clear trenches faster than rifles ever will.","Heads down, keep moving. Standing still in the open gets you killed."];
  $('deadq').textContent=q[Math.floor(Math.random()*q.length)];setTimeout(()=>show('dead'),900);}

/* ================= ENEMIES / ALLIES ================= */
function spawnEnemy(x,z,type='rifle',o={}){
  const s=makeSoldier(o.model||(type!=='mg'&&!o.boss&&CUR>=3&&!(LEVELS[CUR]&&LEVELS[CUR].noOfficer)&&CHAR.officer&&Math.random()<.07?'officer':'axis'),type==='mg'?0:undefined);if(o.model==='kessler')s.pistol=true;s.g.position.set(x,groundAt(x,z),z);scene.add(s.g);
  const e={s,g:s.g,pos:s.g.position,type,group:o.group,boss:o.boss,name:o.name,hp:(o.hp||(type==='mg'?110:100))*DIFF[S.difficulty].hp*(o.boss?1+(MD()-1)*.4:1+(MD()-1)*.3),alive:true,cool:rnd(1.5,4),stand:0,crouch:o.trench?1:0,trench:!!o.trench,counts:o.counts!==false,target:o.target||null,wid:o.wid||type==='mg'?(o.wid||'mg42'):enemyGun(),lastFire:-9,gren:rnd(8,18),burst:0,burstOn:true,deathT:0,looted:false,run:0,aware:(o.target||o.boss||o.aware)?true:false};
  if(type==='mg'){e.s.rifle=null;}
  if(s.glb)setSoldierGun(s,e.wid);s.hit.forEach(m=>m.userData.enemy=e);enemies.push(e);rebuildHit();return e;}
function spawnAlly(x,z,tx,tz,delay=0,doomed=false,o={}){const s=makeSoldier(o.model||(CUR!==1&&(CUR===5||CUR===9)&&CHAR.ranger&&Math.random()<.5?'ranger':'us'),o.variant??indVariant(allies.length));if(s.glb)setSoldierGun(s,o.wid||allyGun());if(o.wid==='m1911')s.pistol=true;s.g.position.set(x,Math.max(H(x,z),-.3),z);scene.add(s.g);const a={s,g:s.g,pos:s.g.position,target:new V3(tx,0,tz),delay,doomed,alive:true,deathT:0,cool:rnd(1,3),run:0,crouch:0};a.name=SQ_NAMES[allies.length%SQ_NAMES.length];a.hp=100;allies.push(a);return a;}
const _v=new V3();
function animRun(s,run,dt,spd,crouch){if(s.glb&&s.proc){s._run=run;return;}if(s.glb){if(!s.acts||!s.acts.idle)return;s.fireT=Math.max(0,(s.fireT||0)-dt);animSet(s,dt,run>0?(spd||4):0,crouch??s._crouch??0,s.fireT>0);return;}s.run=(s.run||0)+dt*spd*2.2;const a=Math.sin(s.run)*.75*run;s.legs[0].rotation.x=a;s.legs[1].rotation.x=-a;s.rig.rotation.x=.12*run;}
let nearDrop=null,nearDropD=9;
function tryPickup(){if(BRL&&BRL.near){brTake();return;}const e=nearDrop;if(!e||state!=='play')return;const nw=WEAPONS[e.wid];let slot=nw.cls==='pistol'?1:pl.cur;if(nw.cls!=='pistol'&&pl.wdef[1].cls==='pistol'&&slot===1)slot=0;
  const old=pl.wdef[slot].id;equip(slot,e.wid,{},false);e.wid=old;if(slot!==pl.cur)switchW(slot);SND.reload();xp('PICKED UP '+nw.name);}
function updProcRigs(dt){const cp=camera.position;for(const e of enemies){const s=e.s;if(!s.proc||!e.alive)continue;if(s.g.position.distanceToSquared(cp)>140*140)continue;poseProc(s,dt,s._run||0,s.proc?(e.crouch||0):0);}
  for(const a of allies){const s=a.s;if(!s.proc||!a.alive)continue;if(s.g.position.distanceToSquared(cp)>140*140)continue;poseProc(s,dt,s._run||0,a.crouch||0);}}
function pointFree(x,z){for(const c of colliders){if(x>c.minx-.4&&x<c.maxx+.4&&z>c.minz-.4&&z<c.maxz+.4&&c.maxy-groundAt(x,z)>.5)return false;}return true;}
function tacticalSpot(e,dist,dx,dz){const ux=dx/(dist||1),uz=dz/(dist||1),px=-uz,pz=ux;const flank=Math.random()<.25+.06*MD();
  for(let k=0;k<4;k++){let fwd,side;if(dist>38){fwd=rnd(6,11);side=rnd(-7,7);}else if(dist<10){fwd=-rnd(4,8);side=rnd(-6,6);}else if(flank){fwd=rnd(2,6);side=(Math.random()<.5?-1:1)*rnd(7,12);}else{fwd=rnd(-2,4);side=(Math.random()<.5?-1:1)*rnd(3,7);}
    const x=e.pos.x+ux*fwd+px*side,z=e.pos.z+uz*fwd+pz*side;if(!pointFree(x,z))continue;const a=e.pos.clone().add(new V3(0,.6,0)),b=new V3(x,groundAt(x,z)+.6,z);if(blocked(a,b))continue;
    if(CUR===1&&(z>-8||z<-80))continue;return new V3(x,0,z);}return null;}
function updEnemies(dt){nearDrop=null;nearDropD=9;
  for(const e of enemies){
    if(!e.alive){if(e.deathT<1&&!e.s.dead){e.deathT+=dt*2.2;e.s.rig.rotation.x=e.fallDir*-Math.PI/2*ease(Math.min(1,e.deathT));e.s.rig.position.y=-.1*Math.min(1,e.deathT);}
      if(state==='play'&&e.wid&&!pl.wdef.some(w=>w.id===e.wid)){const dd=e.pos.distanceTo(pl.pos);if(dd<2.4&&dd<nearDropD){nearDrop=e;nearDropD=dd;}}
      if(!e.looted&&state==='play'&&e.pos.distanceTo(pl.pos)<1.8){e.looted=true;const w=pl.wdef[pl.cur];pl.ws[pl.cur].res=Math.min(pl.ws[pl.cur].res+w.mag*2,w.res*1.5|0);xp('+AMMO');SND.click();}continue;}
    if(e.net){netPuppet(e,dt);continue;}
    if(e.vt){aiVault(e,dt);continue;}
    const _tp=NET.host?netAimPos(e):pl.pos;const dx=_tp.x-e.pos.x,dz=_tp.z-e.pos.z,dist=Math.hypot(dx,dz);
    if(e.target){_v.set(e.target.x-e.pos.x,0,e.target.z-e.pos.z);const L=_v.length();if(L<.6){e.target=null;e.crouch=1;e.trench=true;}else{const es=e.aware===false&&e.patrol?1.25:aiSpeed(e,3.6);_v.normalize();const nx=e.pos.x+_v.x*es*dt,nz=e.pos.z+_v.z*es*dt,ng=groundAt(nx,nz);if(!e.perch&&ng-e.pos.y>.3&&aiClimb(e,_v.x,_v.z))continue;if(!e.perch&&(ng-e.pos.y>.55||(ng-e.pos.y)/Math.max(es*dt,1e-3)>1.4)){e.target=null;e.tac=Math.min(e.tac??1,.3);e.crouch=e.trench?1:0;continue;}e.pos.x=nx;e.pos.z=nz;e.pos.y=e.perch?e.pos.y:ng;e.g.rotation.y=Math.atan2(_v.x,_v.z);animRun(e.s,1,dt,es,0);continue;}}
    animRun(e.s,0,dt,0,e.crouch);if(e.flinch>0&&!e.s.full){e.flinch=Math.max(0,e.flinch-dt*5);e.s.rig.rotation.x=-Math.sin(e.flinch*Math.PI)*.22;e.s.rig.rotation.z=Math.sin(e.flinch*Math.PI)*.08;}
    if(e.aware!==false){const fy=Math.atan2(dx,dz);e.g.rotation.y+=((fy-e.g.rotation.y+Math.PI*3)%(Math.PI*2)-Math.PI)*Math.min(1,dt*4);}
    if(state==='play'&&e.type!=='mg'&&!e.perch&&pl.alive&&e.aware!==false){e.tac=(e.tac??rnd(2,6))-dt*(1+.25*(MD()-1));if(e.flinch>.8&&Math.random()<.02*MD())e.tac=0;
      if(e.tac<=0){e.tac=rnd(3.5,7)/Math.sqrt(MD());const t=tacticalSpot(e,dist,dx,dz);if(t){e.target=t;e.trench=false;e.crouch=0;e.s.rig.position.y=0;continue;}}}
    const range=e.type==='mg'?150:88;e.cool-=dt;
    if(e.trench){const want=(e.cool<.9||e.stand>0)?0:1;e.stand-=dt;e.crouch=lerp(e.crouch,want,Math.min(1,dt*6));e.s.rig.position.y=e.s.full?0:-e.crouch*(e.s.proc?.38:.72);}
    if(e.type==='mg'){e.burst-=dt;if(e.burst<=0){e.burstOn=!e.burstOn;e.burst=e.burstOn?rnd(1.2,2):rnd(.8,1.6);}if(!e.burstOn)continue;}
    if(e.cool<=0&&(state==='play'||state==='cine')){
      {const c=WEAPONS[e.wid].cls;e.cool=(1/(1+.3*(MD()-1)))*e.type==='mg'?.095:(c==='bolt'?rnd(2.2,3.4):c==='smg'?rnd(.35,.6)*(Math.random()<.25?4:1):c==='ar'?rnd(.5,.9)*(Math.random()<.3?3:1):rnd(1.4,2.4))/Math.pow(DIFF[S.difficulty].acc,.3);}e.stand=.6;
      const from=new V3();e.s.muz.getWorldPosition(from);e.s.fireT=e.type==='mg'?.25:.4;if(e.type==='mg'&&!e.s.handBone)from.set(e.pos.x+Math.sin(e.g.rotation.y)*1,e.pos.y+1.45,e.pos.z+Math.cos(e.g.rotation.y)*1);
      const AT=state==='play'?(MODE?allyTargetFor(e,dist):NET.host?netTargetFor(e):null):null;if(AT){enemyShootAlly(e,AT,from);continue;}const real=state==='play'&&dist<range&&pl.alive&&!pl.down&&e.aware!==false;let tgt;
      if(real)tgt=eyePos().add(new V3(0,-.35,0));else tgt=new V3(rnd(-30,30),0,rnd(0,40));if(!real)tgt.y=H(tgt.x,tgt.z);
      if(!real&&state==='play'&&e.aware===false)continue;if(!real&&e.type!=='mg'&&Math.random()<.6)continue;
      emit('mflash',from,1);e.lastFire=time;e.fs=(e.fs||0)+1;if(e.type!=='mg'&&e.s.full&&(e.shots=(e.shots||0)+1)>=({bolt:5,rifle:8,smg:4,ar:4})[WEAPONS[e.wid].cls]&&Math.random()<.7){e.shots=0;if(animOnce(e.s,'reload'))e.cool+=2.4;}
      const los=real&&!blocked(from,tgt);
      const p=(e.type==='mg'?.065:.24)*DIFF[S.difficulty].acc*(.85+.3*(MD()-1))*clamp(1.25-dist/70,.07,1)*(pl.stance===1?.6:pl.stance===2?.4:1)*(pl.sprint?.7:1);
      const hit=los&&Math.random()<p;let end=tgt.clone();
      if(!hit){end.add(new V3(rnd(-2,2),rnd(-1.2,1.5),rnd(-2,2)));const d=end.clone().sub(from).normalize();const r=castShot(from,d,dist+30,statics);end=r?r.point:from.clone().addScaledVector(d,dist+30);if(r)impact(r.point,r.terrain);
        if(real&&los&&Math.random()<.35){SND.whiz();suppress(.3);}}
      tracer(from,end,e.type==='mg'?0xffb060:0xffd27a);
      at(from,()=>{if(e.type==='mg')SND.mg(dist);else SND.eRifle(dist);});
      if(hit)U.lastShooter=e,hurt((e.type==='mg'?10:({bolt:34,rifle:20,smg:9,ar:12})[WEAPONS[e.wid].cls]||18)*(.9+.35*(MD()-1))*(e.boss?1.4:1),e.pos);
    }
    if(e.type!=='mg'&&state==='play'&&dist<30&&dist>9&&pl.alive){e.gren-=dt*(1+.35*(MD()-1));if(e.gren<=0){e.gren=rnd(14,24);if(e.s.full)animOnce(e.s,'throw');setTimeout(()=>{if(e.alive)throwNade(true,e);},e.s.full?600:0);}}
  }
}
function updAllies(dt){for(const a of allies){
  if(!a.alive){if(!a.s.dead&&a.s.full)animDie(a.s,Math.random()<.5?'dF':'dB');if(a.deathT<1&&!a.s.dead){a.deathT+=dt*2;a.s.rig.rotation.x=-Math.PI/2*ease(Math.min(1,a.deathT));}continue;}
  if(a.net){netPuppet(a,dt);continue;}if(a.vt){aiVault(a,dt);continue;}if(a.delay>0){a.delay-=dt;continue;}
  if(a.hero&&state==='play'){const d=a.pos.distanceTo(pl.pos);if(d>45){a.pos.set(pl.pos.x+2,groundAt(pl.pos.x+2,pl.pos.z+2),pl.pos.z+2);a.target=null;}else if(d>8&&!a.target){a.target=new V3(pl.pos.x+rnd(-3,3),0,pl.pos.z+rnd(-3,3));a.crouch=0;}}
  if(a.target){_v.set(a.target.x-a.pos.x,0,a.target.z-a.pos.z);const L=_v.length();if(L<.6){a.target=null;a.crouch=1;}else{_v.normalize();const sp=CUR===1&&a.pos.z>39?3:4.6;const nx=a.pos.x+_v.x*sp*dt,nz=a.pos.z+_v.z*sp*dt,ng=CUR===1?Math.max(groundAt(nx,nz),-.35):groundAt(nx,nz);if(ng-a.pos.y>.3&&CUR!==1&&aiClimb(a,_v.x,_v.z))continue;if((ng-a.pos.y>.55||(ng-a.pos.y)/Math.max(sp*dt,1e-3)>1.4)&&(CUR!==1||a.pos.y>-.3)){const side=new V3(-_v.z,0,_v.x).multiplyScalar(Math.random()<.5?2.5:-2.5);a.target=new V3(a.pos.x+side.x,0,a.pos.z+side.z);}else{a.pos.x=nx;a.pos.z=nz;a.pos.y=ng;}a.g.rotation.y=Math.atan2(_v.x,_v.z);animRun(a.s,1,dt,sp,0);a.s.rig.position.y=0;
    if(a.doomed&&a.pos.z<a.doomed){a.alive=false;explode(a.pos.clone(),false,null);}continue;}}
  animRun(a.s,0,dt,0,a.crouch);a.s.rig.position.y=a.s.full?0:lerp(a.s.rig.position.y,-a.crouch*(a.s.proc?.38:.65),dt*5);
  a.cool-=dt;const tg=allyPick(a);
  if(tg){a.g.rotation.y=Math.atan2(tg.pos.x-a.pos.x,tg.pos.z-a.pos.z);if(a.cool<=0){a.cool=rnd(1.5,3.5)*(SQ.coverT>time?.45:1);if(!a.s.full)a.s.rig.position.y=0;a.s.fireT=.4;const f=new V3();a.s.muz.getWorldPosition(f);const t=tg.pos.clone().add(new V3(rnd(-1.5,1.5),rnd(.5,2.5),rnd(-1.5,1.5)));a.fs=(a.fs||0)+1;tracer(f,t);emit('mflash',f,1);if(tg.aware===false&&tg.pos.distanceTo(a.pos)<60)wake(tg,.5);at(f,()=>SND.eRifle(a.pos.distanceTo(pl.pos)));
    if(Math.random()<allyKillP(a,tg)&&!(CUR===1&&mission.phase==='trench'&&tg.m1&&enemies.filter(x=>x.m1&&x.alive).length<=2)){killEnemy(tg,false,false,false,'squad');}}}
}}
function updNades(dt){for(let i=nades.length-1;i>=0;i--){const n=nades[i];n.fuse-=dt;n.v.y-=18*dt;n.m.position.addScaledVector(n.v,dt);const p=n.m.position;const g=H(p.x,p.z)+.07;
  if(p.y<g){p.y=g;n.v.y*=-.3;n.v.x*=.55;n.v.z*=.55;}
  for(const c of colliders){if(p.x>c.minx&&p.x<c.maxx&&p.z>c.minz&&p.z<c.maxz&&p.y<c.maxy&&p.y>c.miny){n.v.x*=-.4;n.v.z*=-.4;p.addScaledVector(n.v,dt*2);break;}}
  if(n.fuse<=0){explode(p.clone(),false,n.enemy?'enemy':'player');scene.remove(n.m);nades.splice(i,1);
    if(!n.enemy&&!mission.bunkerDown&&Math.hypot(p.x-BK.x,p.z-BK.z)<4.5)for(const e of enemies)if(e.alive&&e.type==='mg')killEnemy(e,false,false,true);}}}

/* ================= MISSION ================= */
const artQ=[];const mission={phase:'none',kills:0,need:0,cp:null,bunkerDown:false,timer:0,art:3};
function clearDynamic(){mixers.length=0;if(pModel&&pModel.mixer)mixers.push(pModel.mixer);for(const e of enemies)scene.remove(e.g);enemies.length=0;for(const a of allies)scene.remove(a.g);allies.length=0;for(const n of nades)scene.remove(n.m);nades.length=0;rebuildHit();}
function resetPlayer(pos,yaw){pl.pos.copy(pos);pl.pos.y=H(pos.x,pos.z);pl.vel.set(0,0,0);pl.yaw=yaw;pl.pitch=0;pl.hp=100;pl.alive=true;pl.stance=0;pl.eye=1.65;pl.ads=0;pl.adsOn=false;pl.reload=0;pl.switchT=0;pl.plant=0;
  pl.cur=0;if(isInd()&&LV&&!MODE){const g=ROLE_GUN[IND.role]||ROLE_GUN.rifle;equip(0,g[0],{});equip(1,g[1],{});}else{equip(0,LOADOUT.primary,LOADOUT.att[LOADOUT.primary]);equip(1,LOADOUT.secondary,LOADOUT.att[LOADOUT.secondary]);}pl.nades=4;}
function setupMission(){clearDynamic();matchReset();chReset();SQ.orders='auto';SQ.mark=null;
  mission.phase='intro';mission.kills=0;mission.bunkerDown=false;mission.timer=0;mission.cp={pos:new V3(0,0,35.2),yaw:0,phase:"beach"};
  const T=[[-30,-47],[-21,-47.5],[-12,-47],[-3,-47.2],[12,-47.3],[21,-47],[30,-47.5],[38,-47],[-8,-35],[15,-33]];
  T.forEach(([x,z],i)=>spawnEnemy(x,z,'rifle',{trench:true}));enemies.forEach(e=>e.m1=true);mission.need=T.length;
  spawnEnemy(BK.x,BK.z+1.6,'mg',{counts:false});
  // boat dummies
  myBoat.userData.dummies=[];for(let i=0;i<6;i++){const s=makeSoldier('us');s.g.position.set(i%2?.8:-.8,.2,-2.6+Math.floor(i/2)*1.5);myBoat.add(s.g);myBoat.userData.dummies.push(s.g);if(s.glb){setSoldierGun(s,'garand');s.g.rotation.y=Math.PI;if(s.proc){s.rig.position.y=-.3;myBoat.updateMatrixWorld(true);poseProc(s,0,0,.55);}}else s.rig.position.y=-.45;}
  myBoat.userData.ramp.rotation.x=0;
  stats.shots=stats.hits=stats.kills=stats.heads=stats.score=0;pl.deaths=0;
}
function startGameplay(){
  if(myBoat.userData.dummies){myBoat.userData.dummies.forEach(d=>myBoat.remove(d));myBoat.userData.dummies=null;}
  myBoat.position.z=44.5;myBoat.userData.ramp.rotation.x=-1.35;
  resetPlayer(new V3(0,0,35.2),0);
  const tg=[[-9,-11.8],[-4,-11.8],[4,-11.8],[9,-11.8],[14,-11.8],[-14,-11.8]];
  tg.forEach(([x,z],i)=>spawnAlly((i%2?1:-1)*rnd(1.6,2.8),40.5+i*.6,x,z,i*.35,i===2?24:i===4?8:0));
  for(let i=0;i<5;i++)spawnAlly(-20+rnd(-1,1),46+i,-24+i*3,-11.8,i*.5+1,i===1?16:0);
  for(let i=0;i<5;i++)spawnAlly(22+rnd(-1,1),45+i,20+i*3,-11.8,i*.5+1.5,i===3?20:0);
  mission.phase='beach';setObj('Get off the beach — reach the <b>seawall</b>');stats.start=time;
  say('LT. HAYES (radio)','Kane! Get your men across the sand — the seawall, now!',3.5);say('SGT. MILLER','Use the hedgehogs for cover! Move, move!',3);
  enterPlay();
}
function objTarget(){if(CUR!==1)return lvTarget();if(mission.phase==='beach')return new V3(0,H(0,-12.5)+1,-12.5);if(mission.phase==='trench'){const e=enemies.find(e=>e.alive&&e.m1);return e?e.pos.clone().add(new V3(0,2,0)):new V3(0,10,-46);}if(mission.phase==='bunker')return new V3(BK.x,H(BK.x,BK.z-4.2)+1.2,BK.z-4.2);if(mission.phase==='clear')return null;return null;}
function updMission(dt){if(CUR!==1){if(LV)updLevel(dt);return;}
  // artillery
  mission.art-=dt;if(mission.art<=0&&mission.phase!=='end'){mission.art=mission.phase==='beach'||mission.phase==='intro'?rnd(1.8,4):rnd(5,9);let p;for(let k=0;k<8;k++){p=new V3(rnd(-55,55),0,rnd(-8,70));if(p.distanceTo(pl.pos)>11)break;}p.y=Math.max(H(p.x,p.z),0);artQ.push({p,t:1.1,big:Math.random()<.4});SND.whistle(p.distanceTo(pl.pos));}
  for(let i=artQ.length-1;i>=0;i--){const a=artQ[i];a.t-=dt;if(a.t<=0){explode(a.p,a.big,null);artQ.splice(i,1);}}
  mission.amb=(mission.amb||0)-dt;if(mission.amb<=0){mission.amb=rnd(.6,2.6);const d=rnd(140,320);if(Math.random()<.55){const n=(rnd(4,11))|0;for(let k=0;k<n;k++)setTimeout(()=>SND.mg(d),k*rnd(70,95));}else SND.eRifle(d);}
  if(state!=='play')return;
  if(mission.phase==='beach'&&pl.pos.z<-11.5){mission.phase='trench';mission.cp={pos:pl.pos.clone(),yaw:pl.yaw,phase:'trench'};setObj(`Clear the trench line on the bluff <b>(${mission.kills}/${mission.need})</b>`);
    say('LT. HAYES (radio)','Good work! Now get up that draw and clear those trenches!',3.5);say('KANE','Ruiz, Miller — on me! We go up together!',3);xp('CHECKPOINT');
    allies.forEach((a,i)=>{if(a.alive&&i<6){a.target=new V3(rnd(-18,18),0,rnd(-30,-24));a.delay=rnd(2,6);a.crouch=0;}});}
  if(mission.phase==='trench'){mission.kills=mission.need-enemies.filter(e=>e.m1&&e.alive).length;$('obj').lastChild&&($('obj').innerHTML=`<div class="h">OBJECTIVE</div>Clear the trench line on the bluff <b>(${Math.min(mission.kills,mission.need)}/${mission.need})</b><div class="hint">Follow the red markers · ${mission.need-Math.min(mission.kills,mission.need)} enemies left</div>`);
    if(mission.kills>=mission.need&&!BCAM.on){mission.phase='bunker';mission.cp={pos:pl.pos.clone(),yaw:pl.yaw,phase:'bunker'};playCine(midCine(),()=>{setObj('Plant a charge on the <b>MG42 bunker</b>');enterPlay();});
      for(let i=0;i<5;i++)spawnEnemy(rnd(-14,26),-78-rnd(0,6),'rifle',{target:new V3(BK.x+rnd(-14,14),0,BK.z-rnd(4,12)),counts:false});}}
  if(mission.phase==='bunker'){const dp=new V3(BK.x,0,BK.z-4.2);const d=Math.hypot(pl.pos.x-dp.x,pl.pos.z-dp.z);const near=d<3.2;
    $('prompt').style.display=near?'block':'none';$('tAct').style.display=near&&isTouch?'flex':'none';$('ptxt').innerHTML=isTouch?'Hold <kbd>HOLD</kbd> to plant explosive charge':'Hold <kbd>E</kbd> to plant explosive charge';
    const holding=keys['KeyE']||tState.act;if(near&&holding){pl.plant+=dt;if(Math.floor(pl.plant*4)!==Math.floor((pl.plant-dt)*4))SND.beep();}else pl.plant=Math.max(0,pl.plant-dt*2);
    $('pbar').firstChild.style.width=(pl.plant/2.5*100)+'%';
    if(pl.plant>=2.5){mission.phase='clear';mission.timer=6;$('prompt').style.display='none';$('tAct').style.display='none';setObj('Charge set — <b>get clear!</b>');say('KANE','Charge is set! Fire in the hole!',2.5);}}
  if(mission.phase==='clear'){mission.timer-=dt;$('timer').style.display='block';$('timer').textContent=mission.timer.toFixed(1);if(Math.floor(mission.timer*2)!==Math.floor((mission.timer+dt)*2))SND.beep();
    if(mission.timer<=0){$('timer').style.display='none';mission.phase='end';mission.bunkerDown=true;const bp=new V3(BK.x,H(BK.x,BK.z)+1.5,BK.z);
      for(const e of enemies)if(e.alive&&e.pos.distanceTo(bp)<10)killEnemy(e,false,false,true);
      const dd=pl.pos.distanceTo(bp);explode(bp,true,null);if(dd<9)hurt(160*(1-dd/9),bp,true);
      if(pl.alive){stats.score+=500;xp('+500 BUNKER DESTROYED');addEmitter(bp.clone().add(new V3(0,2,0)),'bsmoke',.2);addEmitter(bp.clone().add(new V3(0,1,0)),'fire',.06);
        setTimeout(()=>{if(state==='play')playCine(endCineShots(),missionComplete);},1800);}}}
}
function missionComplete(){PROGRESS.done[CUR]=1;saveProgress();adsMissionBreak();chalEv('campaign',[1,2,3,4,5,6,7,8,9,10].filter(n=>PROGRESS.done[n]).length);{const b=1200+({recruit:0,regular:300,hardened:700,veteran:1200})[S.difficulty];giveXP(b);PROF.missions=(PROF.missions||0)+1;chalEv('mission');saveProf();setTimeout(()=>{const x=$('xpsum');if(x)x.innerHTML=xpSummary();},0);}renderMissions();const nx=LEVELS[CUR+1];$('nextTxt').innerHTML=nx?(nx.front==='ind'?`NEXT: Chapter ${nx.ch} — ${nx.title}`:`NEXT: Mission ${CUR+1} — ${nx.title}`):'Campaign complete';$('nextBtn').style.display=nx?'':'none';state='complete';document.body.classList.remove('play','cine');exitLock();
  const t=Math.round((stats.endT||time)-stats.start);const acc=stats.shots?Math.round(stats.hits/stats.shots*100):0;const sc=stats.score+acc*10;
  $('stats').innerHTML=`<span>Time</span><span>${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}</span><span>Enemies killed</span><span>${stats.kills}</span><span>Headshots</span><span>${stats.heads}</span><span>Accuracy</span><span>${acc}%</span><span>Deaths</span><span>${pl.deaths}</span><span>Difficulty</span><span>${S.difficulty.toUpperCase()}</span><span><b>SCORE</b></span><span><b>${sc}</b></span>`;show('complete');}
function restartCP(){if(MODE){MODE.over=true;MODE=null;hideAll();beginMode(modeSel.kind,modeSel.map);return;}$('dead').querySelector('h1').textContent='K.I.A.';if(CUR!==1){levelRestart();return;}hideAll();const cp=mission.cp;resetPlayer(cp.pos,cp.yaw);pl.alive=true;
  if(cp.phase==='bunker'){mission.phase='bunker';setObj('Plant a charge on the <b>MG42 bunker</b>');}else if(cp.phase==='trench'){mission.phase='trench';}else{mission.phase='beach';setObj('Get off the beach — reach the <b>seawall</b>');}
  for(const n of nades)scene.remove(n.m);nades.length=0;enterPlay();}

/* ================= CINEMATICS ================= */
let cine=null;
function playCine(shots,done){if(pModel)pModel.g.visible=false;cine={shots,i:0,t:0,done,fired:{}};state='cine';exitLock();document.body.classList.add('cine');document.body.classList.remove('play');musicDuck=1;applyVolumes();VM.visible=false;subQ=[];subT=0;$('subs').innerHTML='';if(shots[0].start)shots[0].start();}
function endCine(skip){if(!cine)return;const d=cine.done;const sh=cine.shots;if(skip){for(let i=cine.i;i<sh.length;i++){if(i>cine.i&&sh[i].start)sh[i].start();if(sh[i].end)sh[i].end();}}cine=null;document.body.classList.remove('cine');$('title').style.opacity=0;subQ=[];subT=0;$('subs').innerHTML='';VM.visible=true;d&&d();}
function updCine(dt){const sh=cine.shots[cine.i];cine.t+=dt;const k=clamp(cine.t/sh.dur,0,1);
  if(sh.cam){const r=sh.cam(k,cine.t);camera.position.copy(r.p);camera.lookAt(r.l);}
  if(sh.subs)sh.subs.forEach((s,j)=>{const key=cine.i+'_'+j;if(!cine.fired[key]&&cine.t>=s[0]){cine.fired[key]=1;say(s[1],s[2],s[3]||3,s[4]);}});
  if(sh.upd)sh.upd(dt,k,cine.t);
  if(cine.t>=sh.dur){if(sh.end)sh.end();cine.i++;cine.t=0;if(cine.i>=cine.shots.length){endCine(false);}else if(cine.shots[cine.i].start)cine.shots[cine.i].start();}}
const lp=(a,b,k)=>new V3().lerpVectors(a,b,k);
function boatZ(T){return 44.5+(1-ease(clamp(T/16,0,1)))*62;}
let introT=0;
function introCine(){introT=0;const bob=()=>{myBoat.position.z=boatZ(introT);myBoat.rotation.x=Math.sin(introT*1.3)*.04;myBoat.rotation.z=Math.sin(introT*.9)*.03;myBoat.position.y=Math.sin(introT*1.1)*.12;};
  return[
  {dur:5,start:()=>{camera.fov=50;camera.updateProjectionMatrix();titleCard();},cam:k=>({p:lp(new V3(48,14,125),new V3(30,9,108),ease(k)),l:new V3(0,4,-20)}),upd:dt=>{introT+=dt;bob();},end:()=>{$('title').style.opacity=0;}},
  {dur:6,cam:k=>{const b=myBoat.position;return{p:new V3(b.x+4-k*2,b.y+2.6,b.z+11-k*2),l:new V3(b.x,1.5,b.z-30)}},upd:dt=>{introT+=dt;bob();},
   subs:[[.4,'SGT. MILLER','Thirty seconds! Keep your heads down!',2.8],[3.2,'PVT. RUIZ','Holy Mary, mother of God...',2.6]]},
  {dur:5.5,cam:(k,t)=>{const b=myBoat.position;return{p:new V3(b.x+Math.sin(t*9)*.02,b.y+1.55+Math.sin(t*2)*.05,b.z+3),l:new V3(b.x,1.3,b.z-20)}},
   upd:(dt,k,t)=>{introT+=dt;bob();if(t>2.6){myBoat.userData.ramp.rotation.x=-1.35*ease(clamp((t-2.6)/.7,0,1));}if(t>2.9&&t<5&&Math.random()<.5){const p=new V3(rnd(-2,2),.1,myBoat.position.z-rnd(5,12));tracer(new V3(BK.x,12,BK.z+3),p,0xffb060);emit('splash',p,2);}},
   subs:[[.3,'KANE','Stay close to me. Don\'t stop for anything.',2.4],[2.6,'SGT. MILLER','Ramp\'s going down! GO, GO, GO!',2.5]]}
  ];}
function titleCard(){const L=['<div class="l">OPERATION OVERLORD</div>','<div class="l big">DAWN AT OMAHA</div>','<div class="l">Sgt. Elias Kane — 2nd Ranger Battalion</div>','<div class="l">June 6, 1944 — 06:31</div>','<div class="l">Omaha Beach, Normandy, France</div>'];
  const t=$('title');t.innerHTML=L.join('');t.style.opacity=1;const ls=[...t.children];const txt=ls.map(l=>l.textContent);ls.forEach(l=>l.textContent='');let li=0,ci=0;
  const tick=()=>{if(!cine||li>=ls.length)return;ls[li].textContent=txt[li].slice(0,++ci);if(ci%2)SND.click();if(ci>=txt[li].length){li++;ci=0;}setTimeout(tick,li===1&&ci===0?250:38);};setTimeout(tick,500);}
function midCine(){const s=eyePos(),bp=new V3(BK.x,H(BK.x,BK.z)+2,BK.z);
  return[{dur:4,start:()=>{camera.fov=55;camera.updateProjectionMatrix();},cam:k=>({p:lp(s,s.clone().add(new V3(-6,4,4)),ease(k)),l:lp(s.clone().add(camFwdFlat().multiplyScalar(10)),bp,ease(k))}),subs:[[.2,'LT. HAYES (radio)','Trenches are clear — but that MG42 is chewing up the second wave!',3.6]]},
    {dur:4.5,cam:k=>({p:lp(new V3(BK.x+14,H(BK.x,BK.z)+5,BK.z+16),new V3(BK.x+9,H(BK.x,BK.z)+3.5,BK.z+12),ease(k)),l:bp}),subs:[[.2,'LT. HAYES (radio)','Kane, get a charge on that bunker. Rear entrance. Now!',3],[3.2,'KANE','On it.',1.5]]}];}
function camFwdFlat(){return new V3(-Math.sin(pl.yaw),0,-Math.cos(pl.yaw));}
const endCineShots=()=>{const bp=new V3(BK.x,H(BK.x,BK.z)+1.5,BK.z);stats.endT=time;return[
  {dur:5,start:()=>{camera.fov=50;camera.updateProjectionMatrix();for(let i=0;i<4;i++)setTimeout(()=>explode(bp.clone().add(new V3(rnd(-3,3),rnd(0,2),rnd(-3,3))),i===0,null),i*500);},cam:k=>{const a=.6+k*.9;return{p:new V3(bp.x+Math.sin(a)*18,bp.y+5+k*2,bp.z+Math.cos(a)*18),l:bp}},
   subs:[[.8,'LT. HAYES (radio)','Bunker\'s down! All units, move up — move up!',3]]},
  {dur:7,start:()=>{allies.forEach(a=>{if(a.alive){a.target=new V3(rnd(-20,20),0,rnd(-50,-44));a.delay=rnd(0,1.5);a.crouch=0;}});for(let i=0;i<8;i++)spawnAlly(rnd(-25,25),rnd(-10,0),rnd(-25,25),rnd(-48,-40),rnd(0,1.5));},
   cam:k=>({p:lp(new V3(-8,3,-4),new V3(-4,4.5,-14),ease(k)),l:new V3(4,8,-40)}),
   subs:[[.5,'PVT. RUIZ','We made it, Sarge... we actually made it.',2.8],[3.5,'KANE','Not all of us. Keep moving — this war\'s just getting started.',3.4]]}];};

/* ================= INPUT ================= */
let locked=false,lockWanted=false;
function reqLock(){if(isTouch)return;try{const p=canvas.requestPointerLock();if(p&&p.catch)p.catch(()=>{});}catch(e){}}
function exitLock(){lockWanted=false;try{if(document.pointerLockElement)document.exitPointerLock();}catch(e){}}
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===canvas;if(!locked&&state==='play'&&lockWanted)pauseGame();if(locked)lockWanted=true;});
canvas.addEventListener('mousedown',e=>{if(state!=='play')return;if(!locked&&!isTouch){reqLock();}if(e.button===0){mouseL=true;pl.trig=true;}if(e.button===2){if(S.adsToggle)pl.adsOn=!pl.adsOn;else mouseR=true;}});
addEventListener('mouseup',e=>{if(e.button===0)mouseL=false;if(e.button===2)mouseR=false;});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousemove',e=>{if(state!=='play'||isTouch)return;if(!locked&&!(e.buttons))return;const s=.0022*S.sens*(pl.ads>.5?S.adsSens:1);pl.yaw-=e.movementX*s;pl.pitch-=e.movementY*s*(S.invertY?-1:1);});
addEventListener('wheel',e=>{if(state==='play')switchW((pl.cur+1)%2);});
addEventListener('keydown',e=>{keys[e.code]=true;
  if(state==='cine'&&(e.code==='Enter'||e.code==='Escape'||e.code==='Space')){endCine(true);return;}
  if(e.code==='Escape'||e.code==='KeyP'){if(state==='play')pauseGame();else if(state==='pause')resume();return;}
  if(state!=='play')return;
  if(e.code==='KeyR')startReload();if(e.code==='Digit1')switchW(0);if(e.code==='Digit2')switchW(1);if(e.code==='KeyF')tryPickup();if(e.code==='KeyB')toggleCam();
  if(e.code==='KeyG')throwNade(false);if(e.code==='KeyV')meleeAtk();
  if(e.code==='Space'&&pl.onG&&!tryVault()){if(pl.stance)setStance(pl.stance===2?1:0);else{pl.vel.y=5.2;pl.onG=false;}}
  if(e.code==='KeyC'||e.code==='ControlLeft'){setStance(pl.stance===1?0:1);}
  if(e.code==='KeyZ'){setStance(pl.stance===2?0:2);}
  if(e.code==='KeyQ'){switchW((pl.cur+1)%2);}
});
addEventListener('keyup',e=>{keys[e.code]=false;if(!S.crouchToggle&&(e.code==='KeyC'||e.code==='ControlLeft'))pl.stance=0;});
// touch
const tState={jid:null,jx:0,jy:0,ox:0,oy:0,lid:null,lx:0,ly:0,fid:null,fx:0,fy:0,fire:false,act:false,sprint:false};
const tl=$('tlayer');
tl.addEventListener('touchstart',e=>{e.preventDefault();for(const t of e.changedTouches){if(t.clientX<innerWidth*.42&&tState.jid===null){tState.jid=t.identifier;tState.ox=t.clientX;tState.oy=t.clientY;tState.jx=tState.jy=0;const b=$('joyB');b.style.display='block';b.style.left=t.clientX+'px';b.style.top=t.clientY+'px';}else if(tState.lid===null){tState.lid=t.identifier;tState.lx=t.clientX;tState.ly=t.clientY;}}},{passive:false});
function tmove(e){for(const t of e.changedTouches){if(t.identifier===tState.jid){let dx=t.clientX-tState.ox,dy=t.clientY-tState.oy;const L=Math.hypot(dx,dy),M=55;if(L>M){dx*=M/L;dy*=M/L;}tState.jx=dx/M;tState.jy=dy/M;$('joyK').style.transform=`translate(${dx}px,${dy}px)`;}
  const look=(px,py,id)=>{const s=.0055*S.touchSens*(pl.ads>.5?S.adsSens:1)*(SPOT.AIMK||1);pl.yaw-=(t.clientX-px)*s;pl.pitch-=(t.clientY-py)*s*(S.invertY?-1:1);};
  if(t.identifier===tState.lid){look(tState.lx,tState.ly);tState.lx=t.clientX;tState.ly=t.clientY;}
  if(t.identifier===tState.fid){look(tState.fx,tState.fy);tState.fx=t.clientX;tState.fy=t.clientY;}}}
function tend(e){for(const t of e.changedTouches){if(t.identifier===tState.jid){tState.jid=null;tState.jx=tState.jy=0;$('joyB').style.display='none';$('joyK').style.transform='';}if(t.identifier===tState.lid)tState.lid=null;if(t.identifier===tState.fid){tState.fid=null;tState.fire=false;$('tFire').classList.remove('act');}}}
addEventListener('touchmove',e=>{if(state==='play'){e.preventDefault();tmove(e);}},{passive:false});
addEventListener('touchend',tend);addEventListener('touchcancel',tend);
function tbtn(id,down,up){const el=$(id);el.addEventListener('touchstart',e=>{e.preventDefault();e.stopPropagation();el.classList.add('act');down&&down(e);},{passive:false});el.addEventListener('touchend',e=>{e.preventDefault();if(id!=='tAds'&&id!=='tSprint')el.classList.remove('act');up&&up(e);},{passive:false});}
tbtn('tFire',e=>{const t=e.changedTouches[0];tState.fid=t.identifier;tState.fx=t.clientX;tState.fy=t.clientY;tState.fire=true;pl.trig=true;});
tbtn('tAds',()=>{pl.adsOn=!pl.adsOn;$('tAds').classList.toggle('act',pl.adsOn);if(pl.adsOn&&S.aimAssist)aimAssist();});
tbtn('tJump',()=>{if(tryVault())return;if(pl.onG){if(pl.stance)setStance(pl.stance===2?1:0);else{pl.vel.y=5.2;pl.onG=false;}}});
let crouchHold=null;
setInterval(()=>{const c=$('tCrouch'),p=$('tProne');if(c)c.classList.toggle('on',pl.stance===1);if(p)p.classList.toggle('on',pl.stance===2);},200);
function setStance(n){if(n===pl.stance)return;if(n===2){if(!pl.onG)return;pl.sprint=false;tState.sprint=false;$('tSprint').classList.remove('act');if(pl.leanT){pl.leanT=0;setLean(0);}}
  const was=pl.stance;pl.stance=n;try{(n===2?SND.proneDown:SND.proneUp)();}catch(e){}if(n===2&&was!==2)emit('dust',pl.pos.clone().add(new V3(0,.1,0)),2);
  ['tCrouch','tProne'].forEach(id=>$(id).classList.toggle('on',(id==='tCrouch'&&n===1)||(id==='tProne'&&n===2)));}
tbtn('tCrouch',()=>{if(trySlide())return;clearTimeout(crouchHold);crouchHold=setTimeout(()=>{crouchHold='p';setStance(2);},450);},()=>{if(crouchHold==='p'){crouchHold=null;return;}clearTimeout(crouchHold);crouchHold=null;setStance(pl.stance===1?0:1);});
tbtn('tProne',()=>{if(pl.slideT>0)return;setStance(pl.stance===2?0:2);});
tbtn('tReload',()=>startReload());tbtn('tNade',()=>throwNade(false));tbtn('tMelee',()=>meleeAtk());tbtn('tSwap',()=>switchW((pl.cur+1)%2));tbtn('tPick',()=>tryPickup());tbtn('tCam',()=>toggleCam());
tbtn('tAct',()=>{tState.act=true;},()=>{tState.act=false;});
tbtn('tPause',()=>pauseGame());
tbtn('tSprint',()=>{tState.sprint=!tState.sprint;$('tSprint').classList.toggle('act',tState.sprint);});
function chestPos(e){const h=e.s&&e.s.hit&&e.s.hit.find(h=>h.userData.part==='body');if(h){h.updateWorldMatrix(true,false);return h.getWorldPosition(new V3());}return e.pos.clone().add(new V3(0,1.25-(e.crouch||0)*.5,0));}
// gentle aim tracking on touch while aiming down sights (strongest near the reticle, never through walls)
let aaScan=0,aaTgt=null;
function aimTrack(dt){if(!isTouch||!S.aimAssist||(pl.ads<.6&&time-(pl.lastShot||-9)>.3)||state!=='play'||BCAM.on){aaTgt=null;return;}aaScan-=dt;const o=eyePos(),f=camFwd();
  if(aaScan<=0){aaScan=.12;aaTgt=null;let ba=.11;for(const e of enemies){if(!e.alive)continue;const tp=chestPos(e);const d=tp.clone().sub(o);const L=d.length();if(L>90)continue;d.normalize();const a=Math.acos(clamp(d.dot(f),-1,1));if(a<ba&&!blocked(o,tp)){ba=a;aaTgt=e;}}}
  if(aaTgt&&aaTgt.alive){const d=chestPos(aaTgt).sub(o).normalize();const ty=Math.atan2(-d.x,-d.z),tpch=Math.asin(clamp(d.y,-1,1));let dy=((ty-pl.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;const k=Math.min(1,dt*(pl.ads>.6?3.4:1.6))*.5;pl.yaw+=dy*k;pl.pitch+=(tpch-pl.pitch)*k;}}
function aimAssist(){let best=null,ba=.16;const o=eyePos(),f=camFwd();for(const e of enemies){if(!e.alive)continue;const tp=chestPos(e);const d=tp.clone().sub(o);const L=d.length();if(L>70)continue;d.normalize();const a=Math.acos(clamp(d.dot(f),-1,1));if(a<ba&&!blocked(o,tp)){ba=a;best=d;}}
  if(best){pl.aaT={yaw:Math.atan2(-best.x,-best.z),pitch:Math.asin(best.y),t:.15};}}

/* ================= THIRD-PERSON (CINEMATIC) CAMERA ================= */
let TP=false,pModel=null;const tpCam={pos:new V3(),init:false};
function ensurePlayerModel(){if(pModel)return pModel;if(!CHAR.us||!CHAR.us.length)return null;pModel=makeSoldier('us',0);scene.add(pModel.g);pModel.g.visible=false;return pModel;}
function updPlayerModel(dt,hs){const s=pModel;s.g.position.copy(pl.pos);s.g.rotation.y=pl.yaw+Math.PI;
  const wid=pl.wdef[pl.cur].id;if(s.wid!==wid){setSoldierGun(s,wid);s.wid=wid;}
  s.pose=pl.stance===2&&s.full?'prone':null;s.pistol=WEAPONS[wid].cls==='pistol';
  if(s.full){if(pl.reload>0&&!(s._rl>0))animOnce(s,'reload');if(pl.melee>0&&!(s._ml>0))animOnce(s,'melee');if(pl.nades<(s._nd??pl.nades))animOnce(s,'throw');}s._rl=pl.reload;s._ml=pl.melee;s._nd=pl.nades;
  animRun(s,hs>.3?1:0,dt,hs,pl.stance===1?1:0);
  if(pl.stance===2&&s.full){s._crawl=(s._crawl||0)+dt*hs*3.2;const k=hs>.3?1:0;s.g.rotation.y+=Math.sin(s._crawl)*.09*k;s.g.position.x+=Math.cos(pl.yaw)*Math.sin(s._crawl)*.05*k;s.g.position.z-=Math.sin(pl.yaw)*Math.sin(s._crawl)*.05*k;if(k&&Math.floor(s._crawl/Math.PI)!==Math.floor((s._crawl-dt*hs*3.2)/Math.PI))emit('dust',pl.pos.clone().add(new V3(0,.05,0)),1);}
  const ty=s.full?0:pl.stance===2?.16:pl.stance===1?-.12:0,tr=s.full?0:pl.stance===2?1.42:pl.stance===1?.22:0;s.rig.position.y=lerp(s.rig.position.y,ty,Math.min(1,dt*8));s.rig.rotation.x=lerp(s.rig.rotation.x,tr,Math.min(1,dt*8));
  if(s.spine){s.g.updateMatrixWorld(true);const ax=new V3(Math.cos(pl.yaw),0,-Math.sin(pl.yaw));_q1.setFromAxisAngle(ax,clamp(pl.pitch,-1,1)*.75*(pl.stance===2?.3:1));s.spine.parent.getWorldQuaternion(_q2);_q3.copy(_q2).multiply(s.spine.quaternion);_q3.premultiply(_q1);s.spine.quaternion.copy(_q2.invert().multiply(_q3));}}
function tpCamera(dt,sk,hs){const a=pl.ads;const back=lerp(pl.stance===2?2.3:3.0,1.45,a),side=lerp(.6,.48,a),up=lerp(pl.stance===2?.15:.3,.16,a);
  const eye=new V3(pl.pos.x,pl.pos.y+pl.eye+.04,pl.pos.z);const cp=Math.cos(pl.pitch);
  const fwd=new V3(-Math.sin(pl.yaw)*cp,Math.sin(pl.pitch),-Math.cos(pl.yaw)*cp),right=new V3(Math.cos(pl.yaw),0,-Math.sin(pl.yaw));
  let want=eye.clone().addScaledVector(right,side).add(new V3(0,up,0)).addScaledVector(fwd,-back);
  const dir=want.clone().sub(eye);const L=dir.length();dir.normalize();const hit=castShot(eye,dir,L+.3,statics);
  if(hit)want=eye.clone().addScaledVector(dir,Math.max(.25,hit.dist-.3));const gh=H(want.x,want.z)+.2;if(want.y<gh)want.y=gh;
  if(!tpCam.init){tpCam.pos.copy(want);tpCam.init=true;}
  if(hit)tpCam.pos.copy(want);else tpCam.pos.lerp(want,1-Math.exp(-dt*(a>.5?24:11)));
  camera.position.copy(tpCam.pos).add(new V3(rnd(-sk,sk),rnd(-sk,sk)*.6,0));
  const strafe=right.dot(pl.vel)/7;pl.tpRoll=lerp(pl.tpRoll||0,-strafe*.03,Math.min(1,dt*4));
  camera.rotation.set(pl.pitch+pl.kick*.014,pl.yaw,pl.tpRoll+Math.sin(pl.bob)*.003*Math.min(1,hs/4));}
function toggleCam(){S.camMode=S.camMode==='cinematic'?'first-person':'cinematic';saveS();xp(S.camMode==='cinematic'?'CINEMATIC CAMERA':'FIRST-PERSON');}

/* ================= PLAYER UPDATE ================= */
function updPlayer(dt){
  if(!pl.alive)return;leanUpdate(dt);
  let f=(keys.KeyW?1:0)-(keys.KeyS?1:0)-tState.jy,r=(keys.KeyD?1:0)-(keys.KeyA?1:0)+tState.jx;
  const L=Math.hypot(f,r);if(L>1){f/=L;r/=L;}
  const sprintIn=keys.ShiftLeft||keys.ShiftRight||tState.sprint||tState.jy<-.92;
  if(sprintIn&&f>.5&&pl.stance!==2&&pl.reload<=0&&!(pl.slideT>0)){if(pl.stance===1)pl.stance=0;pl.sprint=true;}else pl.sprint=false;
  const adsWant=(S.adsToggle||isTouch)?pl.adsOn:mouseR;
  if(adsWant&&pl.sprint)pl.sprint=false;
  const firing=(mouseL||tState.fire||autoFireCheck(dt,pl.wdef[pl.cur]));if(afOn&&!pl.wdef[pl.cur].auto&&pl.fireCool<=0)pl.trig=true;
  if(firing&&pl.sprint)pl.sprint=false;
  const cw=pl.wdef[pl.cur];pl.ads=lerp(pl.ads,(adsWant&&!pl.sprint&&pl.switchT<=0&&pl.reload<=0)?1:0,Math.min(1,dt*12/((cw.adsTime||1)*(cw.cls==='lmg'?1.4:cw.cls==='bolt'?1.2:1))));
  if(pl.aaT){pl.aaT.t-=dt;const k=Math.min(1,dt*14);pl.yaw+=((pl.aaT.yaw-pl.yaw+Math.PI*3)%(Math.PI*2)-Math.PI)*k;pl.pitch=lerp(pl.pitch,pl.aaT.pitch,k);if(pl.aaT.t<=0)pl.aaT=null;}
  let sp=pl.sprint?7:pl.stance===1?2.4:pl.stance===2?1.1:4.4;sp*=lerp(1,.55,pl.ads)*cw.mob;if(CUR===1&&pl.pos.z>39)sp*=.65;sp*=mvSpeedK(f,r);if(pl.para)sp=pl.para.open?6.5:13;
  const sy=Math.sin(pl.yaw),cy=Math.cos(pl.yaw);const wx=-sy*f+cy*r,wz=-cy*f-sy*r;
  const ac=pl.onG?1-Math.exp(-12*dt):1-Math.exp(-(pl.para?4:2)*dt);pl.vel.x=lerp(pl.vel.x,wx*sp,ac);pl.vel.z=lerp(pl.vel.z,wz*sp,ac);if(pl.slideT>0){pl.slideT-=dt;const k=Math.max(0,pl.slideT/.75);pl.vel.x=pl.slideV.x*(.3+.7*k);pl.vel.z=pl.slideV.z*(.3+.7*k);}
  if(pl.para){pl.vel.y=pl.para.open?-5.5:-26;}else pl.vel.y-=18*dt;pl.pos.addScaledVector(pl.vel,dt);
  // collisions
  const R=.38,hgt=pl.eye+.15;let ground=H(pl.pos.x,pl.pos.z);
  for(const c of colliders){if(c.rock||(c.deck&&pl.lad))continue;if(pl.pos.x+R>c.minx&&pl.pos.x-R<c.maxx&&pl.pos.z+R>c.minz&&pl.pos.z-R<c.maxz){
    if(pl.pos.y>=c.maxy-.45){if(pl.pos.x>c.minx&&pl.pos.x<c.maxx&&pl.pos.z>c.minz&&pl.pos.z<c.maxz)ground=Math.max(ground,c.maxy);continue;}
    if(pl.pos.y+hgt<c.miny)continue;
    const o1=pl.pos.x+R-c.minx,o2=c.maxx-(pl.pos.x-R),o3=pl.pos.z+R-c.minz,o4=c.maxz-(pl.pos.z-R);const m=Math.min(o1,o2,o3,o4);
    if(m===o1)pl.pos.x-=o1;else if(m===o2)pl.pos.x+=o2;else if(m===o3)pl.pos.z-=o3;else pl.pos.z+=o4;}}
  if(LV&&LV.colMeshes&&LV.colMeshes.length)ground=meshCollidePlayer(R,hgt,ground,dt);
  ground=mvWater(ground);
  for(const e of enemies){if(!e.alive)continue;const dx=pl.pos.x-e.pos.x,dz=pl.pos.z-e.pos.z,d=Math.hypot(dx,dz);if(d<.7&&d>0){pl.pos.x+=dx/d*(.7-d);pl.pos.z+=dz/d*(.7-d);}}
  if(pl.pos.y<=ground){if(!pl.onG&&pl.vel.y<-4){pl.land=1;SND.step(false);SND.step(false);}pl.pos.y=ground;pl.vel.y=0;pl.onG=true;}else if(pl.pos.y-ground>.3)pl.onG=false;else if(pl.vel.y<=0){pl.pos.y=ground;pl.vel.y=0;pl.onG=true;}
  if(CUR===1){pl.pos.x=clamp(pl.pos.x,-75,75);pl.pos.z=clamp(pl.pos.z,-82,42);}else{pl.pos.x=clamp(pl.pos.x,-135,135);pl.pos.z=clamp(pl.pos.z,-135,135);}
  const hs=Math.hypot(pl.vel.x,pl.vel.z);if(CUR===1&&pl.pos.z>39.5&&hs>1&&Math.random()<dt*8)emit('splash',pl.pos.clone().add(new V3(0,.1,0)),1);
  pl.eye=lerp(pl.eye,mvEye(),Math.min(1,dt*mvEyeRate()));
  pl.pitch=clamp(pl.pitch,-1.45,1.45);
  // weapons
  pl.fireCool-=dt;pl.kick=Math.max(0,pl.kick-dt*9);if(pl.melee>0)pl.melee-=dt;
  if(pl.reload>0){pl.reload-=dt;if(pl.reload<=0)finishReload();}
  if(pl.switchT>0){const prev=pl.switchT;pl.switchT-=dt;if(prev>.22&&pl.switchT<=.22){pl.cur=pl.next;pl.vm.forEach((v,i)=>v.visible=i===pl.cur);}}
  const w=pl.wdef[pl.cur];if((firing&&w.auto)||pl.trig){if(pl.fireCool<=0||!pl.trig)fire();if(pl.fireCool>0&&pl.trig&&!firing){pl.trigQ=.25;}}if(pl.trigQ>0){pl.trigQ-=dt;if(pl.fireCool<=0){fire();pl.trigQ=0;}}pl.trig=false;
  if(!BRL&&time-pl.lastHurt>4+(MD()-1)*1.4&&pl.hp<100)pl.hp=Math.min(100,pl.hp+28/MD()*dt);
  muzzleLight.intensity*=Math.exp(-dt*35);
  {const sc=cw.scoped&&pl.ads>.85;TP=S.camMode==='cinematic'&&!(cw.scoped&&pl.ads>.5)&&!!ensurePlayerModel();if(pModel){pModel.g.visible=TP;if(TP)updPlayerModel(dt,Math.hypot(pl.vel.x,pl.vel.z));}$('scope').style.display=sc?'block':'none';VM.visible=!sc&&!TP;}
  // camera
  if(pl.onG&&hs>.5){const ob=pl.bob;pl.bob+=dt*hs*1.7;if(Math.floor(ob/Math.PI)!==Math.floor(pl.bob/Math.PI)&&pl.stance!==2)SND.step(CUR===1&&pl.pos.z>39.3);}
  const bobA=(pl.sprint?.07:.04)*(1-pl.ads*.85)*Math.min(1,hs/4);
  shake=Math.max(0,shake-dt*1.4);const sk=shake*shake*.25;
  pl.land=Math.max(0,(pl.land||0)-dt*4);
  if(!TP){tpCam.init=false;camera.position.set(pl.pos.x+rnd(-sk,sk),pl.pos.y+pl.eye+Math.sin(pl.bob*2)*bobA+rnd(-sk,sk)-Math.sin(pl.land*Math.PI)*.07,pl.pos.z);if(pl.lean)camera.position.add(leanOffset());
  camera.rotation.set(pl.pitch+pl.kick*.012+rnd(-sk,sk)*.1,pl.yaw,Math.sin(pl.bob)*bobA*.15-(pl.lean||0)*.13+(pl.slideT>0?.06:0));mvCam(dt,hs);}else tpCamera(dt,sk,hs);
  let fov=S.fov/lerp(1,TP?1+(w.zoom-1)*.5:w.zoom,pl.ads);if(TP&&pl.sprint)fov+=7;fov=TP?lerp(camera.fov,fov,Math.min(1,dt*8)):fov;if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix();}
  // viewmodel
  const hp=w.hip,ap=w.aim,a=pl.ads;let vx=lerp(hp[0],ap[0],a),vy=lerp(hp[1],ap[1],a),vz=lerp(hp[2],ap[2],a);
  {const HCx=window.HC||HC0;const k=1-a;vx+=(HCx.hipX||0)*k;vy+=(HCx.hipY||0)*k;vz+=(HCx.hipZ||0)*k;}vx+=Math.cos(pl.bob)*bobA*.3;vy+=Math.abs(Math.sin(pl.bob))*bobA*.25;
  let rx=0,ry=0,rz=0;if(pl.sprint){rx=-.5;ry=.7;vx+=.05;vy-=.05;}
  {const VA=vmAnim(dt,w);vx+=VA.x;vy+=VA.y;vz+=VA.z;rx+=VA.rx;ry+=VA.ry;rz+=VA.rz;}
  const dyw=((pl.yaw-(pl.lyaw??pl.yaw)+Math.PI*3)%(Math.PI*2))-Math.PI,dpt=pl.pitch-(pl.lpit??pl.pitch);pl.lyaw=pl.yaw;pl.lpit=pl.pitch;const swK=(1-pl.ads*.75);
  pl.swx=lerp(pl.swx||0,clamp(dyw*1.6,-.05,.05)*swK,Math.min(1,dt*9));pl.swy=lerp(pl.swy||0,clamp(-dpt*1.6,-.04,.04)*swK,Math.min(1,dt*9));vx+=pl.swx;vy+=pl.swy;ry+=pl.swx*4;rx+=pl.swy*3;
  VM.position.lerp(new V3(vx,vy,vz),Math.min(1,dt*18));VM.rotation.set(lerp(VM.rotation.x,rx,dt*14),lerp(VM.rotation.y,ry,dt*12),lerp(VM.rotation.z,rz,dt*12));
}

/* ================= HUD UPDATE ================= */
const cctx=$('compass').getContext('2d'),mctx=$('mini').getContext('2d');
function updHUD(dt){
  const w=pl.wdef[pl.cur],ws=pl.ws[pl.cur];
  $('wname').textContent=w.name;$('mag').innerHTML=`${ws.mag}<small> / ${ws.res}</small>`;$('nades').textContent='● '.repeat(pl.nades).trim()||'—';
  $('ammo').classList.toggle('low',ws.mag<=Math.ceil(w.mag*.25));
  $('reloadTxt').style.display=pl.reload>0?'block':(ws.mag===0&&ws.res===0?'block':'none');if(ws.mag===0&&ws.res===0&&pl.reload<=0)$('reloadTxt').textContent='NO AMMO — SWAP WEAPON';else $('reloadTxt').textContent='RELOADING';
  const moving=Math.hypot(pl.vel.x,pl.vel.z);const spr=(4+w.spread*260+moving*2.2+pl.kick*14)*(pl.stance?0.75:1);const xh=$('xh');xh.style.opacity=(S.crosshair&&(TP||pl.ads<.4)&&!pl.sprint)?1:0;
  xh.children[0].style.top=(-spr-9)+'px';xh.children[1].style.top=spr+'px';xh.children[2].style.left=(-spr-9)+'px';xh.children[3].style.left=spr+'px';
  if(hitmT>0){hitmT-=dt;$('hitm').style.opacity=clamp(hitmT*5,0,1);}
  $('blood').style.opacity=Math.pow(1-pl.hp/100,1.4)*1.1;lensDirt=Math.max(0,lensDirt-dt*.35);$('dirt').style.opacity=lensDirt;
  if(pl.hp<35&&pl.alive){pl.hb=(pl.hb||0)-dt;if(pl.hb<=0){pl.hb=.55+pl.hp/60;SND.heart();}}
  {const pk=$('pick');if(BRL&&BRL.near){pk.style.display='block';pk.innerHTML=(isTouch?'Tap <kbd>PICK UP</kbd>':'Press <kbd>F</kbd>')+' — <b>'+brItemName(BRL.near.it)+'</b>';$('tPick').style.display=isTouch?'flex':'none';}else if(nearDrop){pk.style.display='block';pk.innerHTML=(isTouch?'Tap <kbd>PICK UP</kbd>':'Press <kbd>F</kbd>')+' to swap for <b>'+WEAPONS[nearDrop.wid].name+'</b>';}else pk.style.display='none';$('tPick').style.display=nearDrop&&isTouch?'flex':'none';}
  // marker
  const ot=objTarget();const mk=$('marker');if(ot){const p=ot.clone().project(camera);let x=(p.x*.5+.5)*innerWidth,y=(-p.y*.5+.5)*innerHeight;if(p.z>1){x=innerWidth-x;y=innerHeight-40;}x=clamp(x,30,innerWidth-30);y=clamp(y,60,innerHeight-60);mk.style.display='block';mk.style.left=x+'px';mk.style.top=y+'px';mk.lastChild.textContent=Math.round(ot.distanceTo(pl.pos))+'m';}else mk.style.display='none';
  // compass
  const W=380,cw=cctx;cw.clearRect(0,0,W,34);const bear=((-pl.yaw*180/Math.PI)%360+360)%360;cw.fillStyle='rgba(0,0,0,.35)';cw.fillRect(0,6,W,22);cw.textAlign='center';cw.font='600 13px Oswald';
  for(let d=-100;d<=100;d+=5){const ab=Math.round((bear+d)/5)*5;const off=(ab-bear)*W/200;const x=W/2+off;if(x<0||x>W)continue;const n=((ab%360)+360)%360;const lab={0:'N',45:'NE',90:'E',135:'SE',180:'S',225:'SW',270:'W',315:'NW'}[n];cw.fillStyle=lab?'#fff':'rgba(255,255,255,.5)';if(lab)cw.fillText(lab,x,22);else if(n%15===0)cw.fillRect(x-.5,14,1,8);else cw.fillRect(x-.5,18,1,4);}
  if(ot){const ob=((Math.atan2(ot.x-pl.pos.x,-(ot.z-pl.pos.z))*180/Math.PI)+360)%360;let dd=((ob-bear+540)%360)-180;dd=clamp(dd,-98,98);cw.fillStyle='#f2cc5a';const x=W/2+dd*W/200;cw.beginPath();cw.moveTo(x,28);cw.lineTo(x-5,34);cw.lineTo(x+5,34);cw.fill();}
  cw.fillStyle='#c0503a';cw.fillRect(W/2-1,4,2,6);
  for(const e of enemies){if(!e.alive||time-(e.lastFire||-9)>2)continue;const dd0=e.pos.distanceTo(pl.pos);if(dd0>220)continue;const eb=((Math.atan2(e.pos.x-pl.pos.x,-(e.pos.z-pl.pos.z))*180/Math.PI)+360)%360;let de=((eb-bear+540)%360)-180;if(Math.abs(de)>98)continue;const x=W/2+de*W/200;cw.globalAlpha=clamp(1-(time-e.lastFire)/2,0,1);cw.fillStyle='#ff3b2f';cw.fillRect(x-1.5,2,3,14);cw.globalAlpha=1;}
  // minimap
  const m=mctx,R=75,sc=1.4;m.clearRect(0,0,150,150);m.save();m.beginPath();m.arc(R,R,R-1,0,7);m.clip();m.fillStyle='rgba(38,40,30,.6)';m.fillRect(0,0,150,150);m.translate(R,R);m.rotate(pl.yaw);
  const P=(x,z)=>[(x-pl.pos.x)*sc,(z-pl.pos.z)*sc];
  let [ax,az]=P(-200,40.5);if(CUR===1){m.fillStyle='rgba(60,90,110,.6)';m.fillRect(ax,az,400*sc,200*sc);}m.fillStyle='rgba(150,150,140,.7)';for(const c of colliders){const[a1,b1]=P(c.minx,c.minz);m.fillRect(a1,b1,Math.max(1.5,(c.maxx-c.minx)*sc),Math.max(1.5,(c.maxz-c.minz)*sc));}
  m.strokeStyle='rgba(200,190,150,.25)';m.beginPath();[ax,az]=P(-200,-42);m.moveTo(ax,az);m.lineTo(ax+400*sc,az);m.stroke();
  brMinimap(m,P,sc);for(const a of allies){if(!a.alive)continue;const[x,z]=P(a.pos.x,a.pos.z);m.fillStyle='#7fd36a';m.beginPath();m.arc(x,z,2.5,0,7);m.fill();}
  if(LV&&LV.tanks)for(const T of LV.tanks){if(!T.alive)continue;const[x,z]=P(T.g.position.x,T.g.position.z);m.fillStyle=T.ally?'#7fd36a':'#ff4a3a';m.fillRect(x-4,z-4,8,8);}for(const e of enemies){if(!e.alive||(time-e.lastFire>3&&!(e.spotT>time)))continue;const[x,z]=P(e.pos.x,e.pos.z);m.fillStyle='#ff4a3a';m.beginPath();m.arc(x,z,3.2,0,7);m.fill();}
  if(ot){const[x,z]=P(ot.x,ot.z);const L=Math.hypot(x,z),k=L>R-8?(R-8)/L:1;m.fillStyle='#f2cc5a';m.save();m.translate(x*k,z*k);m.rotate(Math.PI/4);m.fillRect(-4,-4,8,8);m.restore();}
  m.restore();m.fillStyle='#fff';m.beginPath();m.moveTo(R,R-7);m.lineTo(R-5,R+5);m.lineTo(R,R+2);m.lineTo(R+5,R+5);m.fill();
  // nade indicator
  let nn=null;for(const n of nades){if(!n.enemy)continue;const d=n.m.position.distanceTo(pl.pos);if(d<9){nn=n;break;}}
  const ni=$('nadeInd');if(nn){ni.style.display='block';const ang=Math.atan2(nn.m.position.x-pl.pos.x,-(nn.m.position.z-pl.pos.z))*180/Math.PI;ni.firstChild.style.transform=`rotate(${ang-bear}deg)`;}else ni.style.display='none';
}

/* ================= MENUS ================= */
const screens=['side','indhq','indend','modes','career','mresult','choice','credits','loadout','menu','missions','briefing','settings','controls','pause','dead','complete','loading'];
let settingsFrom='menu';
function show(id){screens.forEach(s=>$(s).classList.toggle('on',s===id));}
function hideAll(){screens.forEach(s=>$(s).classList.remove('on'));}
let SELECTED=1;
function renderMissions(){$('mislist').innerHTML=Object.keys(LEVELS).map(Number).filter(n=>n<100).sort((a,b)=>a-b).map(n=>{const L=LEVELS[n];return `<div class="mis" data-m="${n}"><div class="n">${n}</div><div class="d"><b>${L.title}</b><small>${L.place} · ${L.date}</small></div><div>${PROGRESS.done[n]?'✓':'▸'}</div></div>`;}).join('')+`<div class="mis" data-m="12"><div class="n">12</div><div class="d"><b>${AIRDEF.title}</b><small>${AIRDEF.place} · ${AIRDEF.date}</small></div><div>${PROGRESS.done[12]?'✓':'▸'}</div></div>`;}
$('mislist').addEventListener('click',e=>{const d=e.target.closest('.mis');if(!d)return;SND.ui();SELECTED=+d.dataset.m;briefing();});
const BRIEF1=['Allied forces are landing across five beaches along the Normandy coast. Your company of the 2nd Rangers has been assigned Sector Dog Green, Omaha.','The naval bombardment has failed to destroy the German positions on the bluffs. An MG42 bunker is covering the draw — the only way off the beach.','Your orders: get off the sand, clear the trench line, and silence that gun. If it keeps firing, the second wave dies in the surf.'];
let briefTok=0;
function briefing(){show('briefing');const L=SELECTED===12?AIRDEF:LEVELS[SELECTED];const BRIEF=SELECTED===1?BRIEF1:L.brief;$('briefing').querySelector('h3').textContent=L.front==='ind'?`CHAPTER ${L.ch} — ${L.title}`:`MISSION ${SELECTED} — ${L.title}`;$('briefing').querySelector('p').textContent=`${L.date.toUpperCase()} · ${L.place.toUpperCase()}`;
  $('bobj').innerHTML=SELECTED===1?'<li>Get off the beach — reach the seawall</li><li>Clear the German trench line on the bluff</li><li>Destroy the MG42 bunker covering the draw</li>':L.objectives.filter(o=>o.text&&o.type!=='choice').map(o=>`<li>${o.text}</li>`).join('');
  const tok=++briefTok;const el=$('btext');el.innerHTML=BRIEF.map(()=>'<p></p>').join('');$('bobj').style.display='none';let pi=0,ci=0;const ps=[...el.children];
  const tick=()=>{if(tok!==briefTok)return;if(pi>=ps.length){$('bobj').style.display='block';return;}ps[pi].textContent=BRIEF[pi].slice(0,ci+=2);if(ci%6===0)SND.click();if(ci>=BRIEF[pi].length){pi++;ci=0;setTimeout(tick,300);}else setTimeout(tick,14);};tick();}
function deploy(){briefTok++;show('loading');$('lbar').style.width='0';setTimeout(()=>$('lbar').style.width='60%',50);setTimeout(()=>{$('lbar').style.width='100%';},500);
  if(SELECTED===12){setTimeout(()=>{startAir();},700);return;}
  if(SELECTED!==1){const tok=briefTok;ensureLevelAssets(SELECTED,f=>{$('lbar').style.width=(20+f*78)+'%';}).then(()=>setTimeout(()=>{if(tok!==briefTok)return;hideAll();startLevel(SELECTED);},250));return;}
  setTimeout(()=>{hideAll();switchWorld(1);setupMission();playCine(introCine(),startGameplay);},1000);}
function enterPlay(){hideAll();state='play';document.body.classList.add('play');document.body.classList.remove('cine');musicDuck=.3;applyVolumes();VM.visible=true;camera.fov=S.fov;camera.updateProjectionMatrix();if(!isTouch)reqLock();}
function pauseGame(){if(state!=='play')return;state='pause';exitLock();document.body.classList.remove('play');show('pause');mouseL=mouseR=false;tState.fire=false;}
function resume(){hideAll();state='play';document.body.classList.add('play');if(!isTouch)reqLock();}
function toMenu(){if(BRL)endBR();if(MODE){MODE.over=true;MODE=null;}$('modeHud').style.display='none';$('modeMsg').style.display='none';for(const T of [...TSND])stopTankAudio(T);$('qchat').classList.remove('on');saveProf();setTimeout(menuRank,0);switchWorld(1);$('bossbar').style.display='none';$('dead').querySelector('h1').textContent='K.I.A.';if(pModel)pModel.g.visible=false;exitLock();state='menu';cine=null;document.body.classList.remove('play','cine');clearDynamic();musicDuck=1;applyVolumes();$('timer').style.display='none';$('prompt').style.display='none';$('subs').innerHTML='';subQ=[];show('menu');VM.visible=false;camera.fov=55;camera.updateProjectionMatrix();
  myBoat.position.set(0,0,62);myBoat.rotation.set(0,0,0);myBoat.userData.ramp.rotation.x=0;if(myBoat.userData.dummies){myBoat.userData.dummies.forEach(d=>myBoat.remove(d));myBoat.userData.dummies=null;}}
document.addEventListener('click',e=>{const mb=e.target.closest('[data-lbm]');if(mb){LBM=mb.dataset.lbm;try{localStorage.setItem('ir_lbm',LBM);}catch(_){}lbRender();SND.ui&&SND.ui();return;}});
document.addEventListener('click',e=>{audioInit();const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;SND.ui();
  if(a==='lbstart'){lbStart();return;}if(a==='daily'){lbDaily();return;}
  if(a==='campaign')show('missions');else if(a==='skirmish')openModes('tdm');else if(a==='survival')openModes('surv');else if(a==='laststand')openModes('br');else if(a==='career')openCareer();else if(a==='mgo')launchMode();else if(a==='mback'){show('menu');menuRank();lbRender();}else if(a==='settings'){settingsFrom='menu';openSettings();}else if(a==='controls')show('controls');
  else if(a==='back'||a==='cback')show('menu');else if(a==='back2'){briefTok++;show('missions');}else if(a==='deploy'){saveLO();deploy();}else if(a==='loadout'){openLoadout(false);}else if(a==='toLoadout'){briefTok++;openLoadout(true);}else if(a==='loBack'){saveLO();show(loFromBrief?'briefing':'menu');}
  else if(a==='sback'){saveS();show(settingsFrom);}else if(a==='sreset'){S=Object.assign({},DEF);applySettings();renderSettings();saveS();}
  else if(a==='resume')resume();else if(a==='psettings'){settingsFrom='pause';openSettings();}else if(a==='restartcp')restartCP();else if(a==='quit')toMenu();else if(a==='exit')exitGame();else if(a==='hudedit')openHudEditor();
  else if(a==='replay'){hideAll();deploy();}else if(a==='next'){SELECTED=CUR+1;briefing();}else if(a==='credBack'){toMenu();}});

/* ================= EXIT + FULL SCREEN + CUSTOM BUTTON LAYOUT ================= */
const NATIVE=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform());const ELECTRON=/electron/i.test(navigator.userAgent);
function exitGame(){try{saveS();}catch(e){}if(NATIVE){CapApp.exitApp();return;}if(ELECTRON){window.close();return;}try{if(document.fullscreenElement)document.exitFullscreen();}catch(e){}toMenu();window.close();}
if(!NATIVE&&!ELECTRON){const eb=document.getElementById('exitBtn');if(eb)eb.style.display='none';document.querySelectorAll('#pause [data-a=exit]').forEach(b=>b.style.display='none');}
if(NATIVE){try{CapApp.addListener('backButton',()=>{if(state==='play')pauseGame();else if(state==='pause')resume();else if(state==='menu')exitGame();else toMenu();});}catch(e){}}
// browser / PWA: go full screen + landscape on the first tap
function goFull(){if(NATIVE||ELECTRON)return;const d=document.documentElement;try{if(!document.fullscreenElement&&d.requestFullscreen)d.requestFullscreen({navigationUI:'hide'}).then(()=>{try{screen.orientation.lock('landscape').catch(()=>{});}catch(e){}}).catch(()=>{});}catch(e){}}
if(isTouch)addEventListener('pointerdown',goFull,{capture:true});
// ---- PUBG-style layout editor: drag any control, set its size and opacity, save / reset ----
const HUD_IDS=['tProne','tLeanL','tLeanR','tChat','tStreak','tFire','tAds','tReload','tNade','tMelee','tSwap','tCrouch','tJump','tSprint','tCam','tPause','tPick','tAct'];
const HUD_NAMES={tFire:'FIRE',tAds:'AIM',tReload:'RELOAD',tNade:'GRENADE',tMelee:'KNIFE',tSwap:'SWAP',tCrouch:'CROUCH',tProne:'PRONE',tJump:'JUMP',tSprint:'SPRINT',tCam:'CAMERA',tPause:'PAUSE',tPick:'PICK UP',tAct:'HOLD ACTION'};
let HUDL={};try{HUDL=JSON.parse(localStorage.getItem('ir_hud')||'{}')||{};}catch(e){HUDL={};}
function applyHud(){for(const id of HUD_IDS){const el=$(id);if(!el)continue;const L=HUDL[id];
  if(L){el.style.left=(L.x*100)+'%';el.style.top=(L.y*100)+'%';el.style.right='auto';el.style.bottom='auto';el.style.margin='0';el.style.transform=`translate(-50%,-50%) scale(${L.s})`;el.style.opacity=L.o;}
  else{el.style.left=el.style.top=el.style.right=el.style.bottom=el.style.margin=el.style.transform=el.style.opacity='';}}}
applyHud();
function defaultRects(){const T=$('touch'),prev={d:T.style.display,v:T.style.visibility};T.style.display='block';T.style.visibility='hidden';const tb=T.getBoundingClientRect();const out={};
  const saved=HUDL;HUDL={};applyHud();
  for(const id of HUD_IDS){const el=$(id);const pd=el.style.display;el.style.display='flex';const r=el.getBoundingClientRect();out[id]={x:(r.left+r.width/2-tb.left)/tb.width,y:(r.top+r.height/2-tb.top)/tb.height,w:r.width,h:r.height};el.style.display=pd;}
  HUDL=saved;applyHud();T.style.display=prev.d;T.style.visibility=prev.v;return {out,tb};}
let HE=null;
function openHudEditor(){const {out,tb}=defaultRects();const layer=$('heLayer');layer.innerHTML='';layer.style.cssText=`position:absolute;left:${tb.left}px;top:${tb.top}px;width:${tb.width}px;height:${tb.height}px`;
  HE={work:{},sel:null,tb,from:state};
  for(const id of HUD_IDS){const d=out[id];const L=HUDL[id]||{x:d.x,y:d.y,s:1,o:1};HE.work[id]={...L};const g=document.createElement('div');g.className='tb';g.dataset.id=id;g.textContent=$(id).textContent||HUD_NAMES[id];
    const src=getComputedStyle($(id));g.style.cssText=`width:${d.w}px;height:${d.h}px;border-radius:${src.borderRadius};border-color:${src.borderColor};font-size:${src.fontSize}`;layer.appendChild(g);}
  const jg=document.createElement('div');jg.id='joyGhost';jg.textContent='MOVE STICK';jg.style.left='9%';jg.style.top='62%';layer.appendChild(jg);
  heRender();$('hudEdit').classList.add('on');document.body.classList.add('hedit');}
function heRender(){for(const g of $('heLayer').querySelectorAll('.tb')){const L=HE.work[g.dataset.id];g.style.left=(L.x*100)+'%';g.style.top=(L.y*100)+'%';g.style.transform=`translate(-50%,-50%) scale(${L.s})`;g.style.opacity=L.o;g.classList.toggle('sel',HE.sel===g.dataset.id);}
  const L=HE.sel&&HE.work[HE.sel];$('heName').textContent=HE.sel?HUD_NAMES[HE.sel]:'TAP A BUTTON';if(L){$('heSize').value=L.s;$('heOp').value=L.o;}}
(()=>{let drag=null;const layer=$('heLayer');
  layer.addEventListener('pointerdown',e=>{const g=e.target.closest('.tb');if(!g)return;e.preventDefault();HE.sel=g.dataset.id;const r=layer.getBoundingClientRect();const L=HE.work[HE.sel];drag={id:HE.sel,dx:e.clientX-(r.left+L.x*r.width),dy:e.clientY-(r.top+L.y*r.height)};layer.setPointerCapture(e.pointerId);heRender();});
  layer.addEventListener('pointermove',e=>{if(!drag)return;const r=layer.getBoundingClientRect();const L=HE.work[drag.id];L.x=clamp((e.clientX-drag.dx-r.left)/r.width,.03,.97);L.y=clamp((e.clientY-drag.dy-r.top)/r.height,.04,.96);heRender();});
  const up=()=>{drag=null;};layer.addEventListener('pointerup',up);layer.addEventListener('pointercancel',up);
  $('heSize').addEventListener('input',e=>{if(HE&&HE.sel){HE.work[HE.sel].s=+e.target.value;heRender();}});
  $('heOp').addEventListener('input',e=>{if(HE&&HE.sel){HE.work[HE.sel].o=+e.target.value;heRender();}});
  $('heReset').addEventListener('click',()=>{HUDL={};const {out}=defaultRects();for(const id of HUD_IDS)HE.work[id]={x:out[id].x,y:out[id].y,s:1,o:1};heRender();});
  $('heCancel').addEventListener('click',()=>{$('hudEdit').classList.remove('on');document.body.classList.remove('hedit');applyHud();HE=null;});
  $('heSave').addEventListener('click',()=>{document.body.classList.remove('hedit');HUDL=HE.work;try{localStorage.setItem('ir_hud',JSON.stringify(HUDL));}catch(e){}applyHud();$('hudEdit').classList.remove('on');HE=null;SND.click&&SND.click();});})();
$('skip').addEventListener('click',e=>{e.stopPropagation();endCine(true);});
$('skip').addEventListener('touchend',e=>{e.preventDefault();e.stopPropagation();endCine(true);});
// settings UI
const SUI={GRAPHICS:[['quality','Graphics Quality','sel',[['low','Smooth'],['medium','Balanced'],['high','HD'],['ultra','Ultra HD']]],['fpsCap','Frame Rate','sel',[['30','30 FPS'],['60','60 FPS'],['90','90 FPS'],['max','Unlimited']]],['weather','Weather Effects (rain, snow, lightning)','tg'],['res','Resolution','sel',['auto','sharp','balanced','performance']],['sky','Sky Renderer','sel',['painted','physical']],['shadows','Shadows','tg'],['fov','Field of View','rng',60,110,1],['brightness','Brightness','rng',.6,1.6,.05],['grade','Cinematic Color Grade','tg'],['grain','Film Grain','tg'],['vignette','Vignette','tg'],['shake','Camera Shake','tg'],['fps','FPS Counter','tg']],
  CONTROLS:[['sens','Mouse Sensitivity','rng',.2,3,.05],['adsSens','ADS Sensitivity Multiplier','rng',.2,1.5,.05],['touchSens','Touch Look Sensitivity','rng',.3,3,.05],['invertY','Invert Look (Y-Axis)','tg'],['adsToggle','Toggle ADS (off = hold)','tg'],['crouchToggle','Toggle Crouch','tg'],['aimAssist','Aim Assist (touch)','tg'],['gyro','Gyroscope Aiming','sel',[['off','Off'],['scope only','Scope / ADS only'],['always','Always on']]],['gyroSens','Gyroscope Sensitivity','rng',.2,3,.05],['gyroAdsSens','Gyroscope Scope Sensitivity','rng',.2,3,.05],['autoFire','Auto-Fire when on target','tg']],
  AUDIO:[['master','Master Volume','rng',0,1,.05],['music','Music Volume','rng',0,1,.05],['sfx','Effects Volume','rng',0,1,.05],['surround','3D Surround Sound','sel',['headphones','speakers','off']],['bass','Cinematic Bass Boost','tg'],['vibrate','Vibration / Rumble','tg'],['vibStrength','Vibration Strength','rng',.2,1,.1],['subs','Subtitles','tg']],
  GAMEPLAY:[['camMode','Camera Mode','sel',['first-person','cinematic']],['slowmo','Cinematic Slow-Motion Kills','tg'],['difficulty','Difficulty','sel',['recruit','regular','hardened','veteran']],['crosshair','Crosshair','tg'],['hitmarkers','Hit Markers','tg'],['xpPopups','Score Popups','tg']]};
let sTab='GRAPHICS';
function openSettings(){show('settings');renderSettings();}
function renderSettings(){$('stabs').innerHTML=Object.keys(SUI).map(t=>`<button class="${t===sTab?'on':''}" data-t="${t}">${t}</button>`).join('');
  $('srows').innerHTML=SUI[sTab].map(([k,l,t,a,b,st])=>{if(t==='tg')return`<div class="row"><label>${l}</label><button class="tg ${S[k]?'on':''}" data-k="${k}"></button></div>`;
    if(t==='sel')return`<div class="row"><label>${l}</label><select data-k="${k}">${a.map(o=>{const [v,l]=Array.isArray(o)?o:[o,o];return `<option value="${v}" ${S[k]===v?'selected':''}>${l}</option>`;}).join('')}</select></div>`;
    return`<div class="row"><label>${l}</label><span style="display:flex;align-items:center;gap:8px"><input type="range" min="${a}" max="${b}" step="${st}" value="${S[k]}" data-k="${k}"><span class="val">${(+S[k]).toFixed(st<1?2:0)}</span></span></div>`;}).join('')+(sTab==='GRAPHICS'&&S.difficulty&&S.difficulty?'':'');}
$('stabs').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(b){sTab=b.dataset.t;renderSettings();}});
$('srows').addEventListener('click',e=>{const b=e.target.closest('.tg');if(b){S[b.dataset.k]=!S[b.dataset.k];b.classList.toggle('on');applySettings();}});
$('srows').addEventListener('input',e=>{const el=e.target;if(!el.dataset.k)return;if(el.dataset.k==='gyro')gyroPerm();if(el.dataset.k==='quality')S.autoQ=false;S[el.dataset.k]=el.type==='range'?+el.value:el.value;if(el.type==='range')el.nextElementSibling.textContent=(+el.value).toFixed(+el.step<1?2:0);applySettings();});
let curShadow=-1;
let curQ=null,curSky=null;function applySettings(){try{if(curSky!==S.sky&&ENV_CUR){curSky=S.sky;applyEnv(ENV_CUR);}}catch(e){}const q=QUAL[S.quality];renderer.setPixelRatio(basePR());DRS.k=1;
  if(curQ!==S.quality){curQ=S.quality;if(q.ocean)buildWater2();if(water2)water2.visible=!!q.ocean;water.visible=!q.ocean;buildGrass(q.grass);buildComposer(q.post,q.bloom);}
  resize();scene.fog.density=q.fog*(typeof ENV_FOGK==='number'?ENV_FOGK:1);partLimit=q.parts;EXPO_BASE=S.brightness*EXPO_ENV;renderer.toneMappingExposure=EXPO_BASE;
  const qsh=S.shadows?q.sh:0;
  if(curShadow!==qsh){curShadow=qsh;renderer.shadowMap.enabled=qsh>0;sun.castShadow=qsh>0;if(qsh){sun.shadow.mapSize.set(qsh,qsh);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}scene.traverse(o=>{if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.needsUpdate=true);}});}
  canvas.classList.toggle('grade',S.grade);$('grain').style.display=S.grain?'block':'none';$('vig').style.display=S.vignette?'block':'none';$('fps').style.display=S.fps?'block':'none';
  if(state==='play'){camera.fov=S.fov;camera.updateProjectionMatrix();}applyVolumes();if(LV&&LV.def&&typeof setWeather==='function'){const wk=S.weather!==false?(LV.def.weather||null):null;if((WX?WX.kind:null)!==wk)setWeather(wk);}}

/* ================= LOADOUT / GUNSMITH ================= */
let loSlot='primary',loFromBrief=false,loR=null,loScene,loCam,loGun=null,loSpin=0;
function openLoadout(fromBrief){loFromBrief=fromBrief;$('loDeploy').style.display=fromBrief?'':'none';show('loadout');
  if(!loR){loR=new THREE.WebGLRenderer({canvas:$('loPrev'),antialias:true,alpha:true});loR.outputColorSpace=THREE.SRGBColorSpace;loR.toneMapping=THREE.ACESFilmicToneMapping;loR.setPixelRatio(Math.min(2,devicePixelRatio||1));
    loScene=new THREE.Scene();loScene.add(new THREE.HemisphereLight(0xdfe6ee,0x3a3226,1.6));const d=new THREE.DirectionalLight(0xffd8a8,3.5);d.position.set(2,3,2);loScene.add(d);const d2=new THREE.DirectionalLight(0x88aaff,1.2);d2.position.set(-3,1,-2);loScene.add(d2);
    loScene.environment=scene.environment;loCam=new THREE.PerspectiveCamera(30,2,.01,20);loCam.position.set(0,.1,1.25);loCam.lookAt(0,0,0);}
  renderLoadout();}
const isPri=c=>c!=='pistol';
function renderLoadout(){
  $('loTabs').innerHTML=['primary','secondary'].map(s=>`<button data-s="${s}" class="${s===loSlot?'on':''}">${s.toUpperCase()}: ${WEAPONS[LOADOUT[s]].name}</button>`).join('');
  const wid=LOADOUT[loSlot];const att=LOADOUT.att[wid]=Object.assign(defaultAtt(),LOADOUT.att[wid]||{});const w=effStats(wid,att);const base=effStats(wid,{});
  $('loInfo').innerHTML=`<small>${CLASS_NAMES[w.cls].toUpperCase()} · ${({US:'UNITED STATES',DE:'GERMANY',UK:'BRITAIN',SU:'SOVIET UNION'})[w.nation]}</small><b>${w.name}</b><span style="font-size:12px;color:#9c957d">${w.mag} rounds · ${w.pellets?w.pellets+' pellets · ':''}${w.auto?'Full-auto':w.cls==='bolt'?'Bolt-action':w.cls==='shotgun'?'Pump-action':'Semi-auto'}</span>`;
  const sb=statBars(w),bb=statBars(base);
  $('loBars').innerHTML=Object.keys(sb).map(k=>{const v=sb[k],b=bb[k];const lo=Math.min(v,b),d=v-b;return`<div class="bar"><span>${k}</span><div class="t"><i style="width:${Math.max(0,lo*100)}%"></i>${Math.abs(d)>.005?`<em class="${d<0?'neg':''}" style="left:${lo*100}%;width:${Math.abs(d)*100}%"></em>`:''}</div><span>${Math.round(Math.max(0,v)*100)}</span></div>`;}).join('');
  const groups={};for(const id in WEAPONS){const c=WEAPONS[id].cls;if((loSlot==='primary')!==isPri(c)&&!(loSlot==='secondary'&&c==='shotgun'))continue;(groups[c]=groups[c]||[]).push(id);}
  $('loList').innerHTML=Object.keys(groups).map(c=>`<div class="wcls">${CLASS_NAMES[c].toUpperCase()}</div>`+groups[c].map(id=>`<div class="witem ${id===wid?'on':''}" data-w="${id}"><span>${WEAPONS[id].name}</span><small>${WEAPONS[id].nation}</small></div>`).join('')).join('');
  $('loSmith').innerHTML='<div class="wcls" style="margin-top:0">GUNSMITH</div>'+ATT_SLOTS.map(s=>`<div class="att"><div class="l">${ATT[s].label}</div><div class="opts">${Object.keys(ATT[s].opts).map(o=>`<button data-as="${s}" data-ao="${o}" class="${att[s]===o?'on':''}" ${attAllowed(wid,s,o)?'':'disabled'}>${ATT[s].opts[o].name}</button>`).join('')}</div></div>`).join('')+camoRow(wid);
  if(!WMODELS[wid])loadWeapon(wid).then(()=>{if(WMODELS[wid]&&$('loadout').classList.contains('on')&&LOADOUT[loSlot]===wid)renderLoadout();});
  if(loGun)loScene.remove(loGun);const vm=WMODELS[wid]?(()=>{const m=WMODELS[wid].clone(true);m.rotation.y=Math.PI;const gg=new THREE.Group();gg.add(m);if(w.scoped){const c=new THREE.Mesh(new THREE.CylinderGeometry(.019,.019,.28,12),MAT.gunMetal);c.rotation.x=Math.PI/2;c.position.set(0,.17,-.35);gg.add(c);}return gg;})():buildGunVM(w,VMMATS);vm.traverse(o=>{if(o.isMesh&&(o.material===VMMATS.skin||o.material===VMMATS.sleeve))o.visible=false;});
  if(w.att.muzzle&&w.att.muzzle!=='none'){vm.updateMatrixWorld(true);const mo=vm.getObjectByName('Muzzle');{const bb=new THREE.Box3().setFromObject(vm);const p=mo?mo.getWorldPosition(new V3()):new V3(0,bb.max.y-(bb.max.y-bb.min.y)*.25,bb.min.z);const len=w.att.muzzle==='supp'?.19:.07,r=w.att.muzzle==='supp'?.021:.015;const c=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,14),MAT.gunMetal);c.rotation.x=Math.PI/2;c.position.copy(p).add(new V3(0,0,-len/2));vm.add(c);}}applyCamo(vm,(PROF.camo||{})[wid]||'factory');
  loGun=new THREE.Group();const bx=new THREE.Box3().setFromObject(vm);const c=bx.getCenter(new V3());vm.position.sub(c);loGun.add(vm);const sz=bx.getSize(new V3());loGun.scale.setScalar(1/Math.max(sz.z,.35));loScene.add(loGun);}
$('loTabs').addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(b){loSlot=b.dataset.s;SND.ui();renderLoadout();}});
$('loList').addEventListener('click',e=>{const b=e.target.closest('[data-w]');if(b){LOADOUT[loSlot]=b.dataset.w;SND.ui();renderLoadout();saveLO();}});
$('loSmith').addEventListener('click',e=>{const cb=e.target.closest('[data-camo]');if(cb&&!cb.disabled){const wid=LOADOUT[loSlot];PROF.camo[wid]=cb.dataset.camo;saveProf();SND.click();renderLoadout();return;}const b=e.target.closest('[data-as]');if(b&&!b.disabled){const wid=LOADOUT[loSlot];LOADOUT.att[wid][b.dataset.as]=b.dataset.ao;SND.click();renderLoadout();saveLO();}});
function updLoadoutPreview(dt){if(!loR||!$('loadout').classList.contains('on')||!loGun)return;loSpin+=dt*.5;loGun.rotation.y=Math.PI/2+Math.sin(loSpin)*.6;loGun.rotation.x=.12;
  const cv=$('loPrev');const w=cv.clientWidth|0,h=cv.clientHeight|0;if(w&&h&&(cv.width!==w*loR.getPixelRatio()|0)){loR.setSize(w,h,false);loCam.aspect=w/h;loCam.updateProjectionMatrix();}loR.render(loScene,loCam);}

/* ================= CAMPAIGN ENGINE (missions 2-10) ================= */
let CUR=1,LV=null,M1W=null;
let PROGRESS={done:{}};try{const p=JSON.parse(localStorage.getItem('ir_progress')||'null');if(p)PROGRESS=p;}catch(e){}
function saveProgress(){try{localStorage.setItem('ir_progress',JSON.stringify(PROGRESS))}catch(e){}}

// ---------- materials ----------
const CMAT={};
function cmat(){if(CMAT.ok)return CMAT;CMAT.ok=1;
  const plain=(base,cols,n,sz,rep)=>ctex(256,256,(x,w,h)=>{x.fillStyle=base;x.fillRect(0,0,w,h);speck(x,w,h,n,cols,sz);},rep);
  CMAT.plaster=new THREE.MeshStandardMaterial({map:plain('#b9ab8f',['#9c8f74','#cfc2a6','#8a7e66'],3000,3),roughness:.95});
  CMAT.plasterDark=new THREE.MeshStandardMaterial({map:plain('#8d8475',['#6f685c','#a29a8a'],3000,3),roughness:.95});
  CMAT.brick=new THREE.MeshStandardMaterial({map:ctex(256,256,(x,w,h)=>{x.fillStyle='#6b3b2a';x.fillRect(0,0,w,h);for(let r=0;r<16;r++)for(let c=0;c<9;c++){x.fillStyle=`hsl(${12+rnd(-4,4)},${35+rnd(-8,8)}%,${26+rnd(-5,6)}%)`;x.fillRect(c*32+(r%2)*16-16,r*16+1,30,14);}}),roughness:.9});
  CMAT.roof=new THREE.MeshStandardMaterial({map:ctex(256,256,(x,w,h)=>{x.fillStyle='#5a3226';x.fillRect(0,0,w,h);for(let r=0;r<16;r++)for(let c=0;c<16;c++){x.fillStyle=`hsl(${10+rnd(-4,4)},40%,${22+rnd(-5,5)}%)`;x.fillRect(c*16+(r%2)*8,r*16,15,15);}}),roughness:.85});
  CMAT.slate=new THREE.MeshStandardMaterial({color:0x3d4148,roughness:.7});
  CMAT.stone=new THREE.MeshStandardMaterial({map:plain('#7d7a72',['#5f5c55','#9a968c'],4000,4),roughness:.95});
  CMAT.cobble=new THREE.MeshStandardMaterial({map:ctex(256,256,(x,w,h)=>{x.fillStyle='#3e3d3a';x.fillRect(0,0,w,h);for(let i=0;i<500;i++){x.fillStyle=`hsl(30,5%,${22+rnd(-6,8)}%)`;x.beginPath();x.ellipse(rnd(0,w),rnd(0,h),rnd(5,9),rnd(4,7),rnd(0,3),0,7);x.fill();}},[40,40]),roughness:.85});
  CMAT.wood=MAT.wood;CMAT.metal=MAT.gunMetal;CMAT.rust=MAT.rust;CMAT.concrete=MAT.concrete;
  CMAT.hedge=new THREE.MeshStandardMaterial({color:0x2f4a1f,roughness:1,flatShading:true});
  CMAT.pine=new THREE.MeshStandardMaterial({color:0x1f3322,roughness:1,flatShading:true});
  CMAT.snow=new THREE.MeshStandardMaterial({color:0xe9eef2,roughness:.9});
  CMAT.snowPine=new THREE.MeshStandardMaterial({color:0x8fa39a,roughness:1,flatShading:true});
  CMAT.rock=new THREE.MeshStandardMaterial({map:plain('#6e6a63',['#4f4c47','#8a857c'],4000,5,[3,3]),roughness:1,flatShading:true});
  CMAT.dark=new THREE.MeshStandardMaterial({color:0x1a1916,roughness:1});
  CMAT.train=new THREE.MeshStandardMaterial({color:0x22252a,roughness:.6,metalness:.4});
  CMAT.glow=new THREE.MeshBasicMaterial({color:0xffd9a0});
  CMAT.crate=new THREE.MeshStandardMaterial({map:ctex(128,128,(x,w,h)=>{x.fillStyle='#6b5434';x.fillRect(0,0,w,h);x.strokeStyle='#3e2f1c';x.lineWidth=6;x.strokeRect(3,3,w-6,h-6);x.beginPath();x.moveTo(0,0);x.lineTo(w,h);x.stroke();speck(x,w,h,400,['#5a4529','#7d6440'],2);}),roughness:.9});
  for(const [k,s] of [['plaster',1.2],['plasterDark',1.2],['brick',2.4],['roof',2],['stone',1.6],['cobble',2.6],['rock',2],['crate',1.4]]){const m=CMAT[k];if(m&&m.map){m.normalMap=texNormal(m.map,s);m.normalScale.set(.8,.8);m.needsUpdate=true;}}
  CMAT.frame=new THREE.MeshStandardMaterial({color:0x4a3a28,roughness:.8});CMAT.shutters=[0x3f5a45,0x46586a,0x6a4632,0x5c5a50].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.85}));
  CMAT.scorch=softDecal(new THREE.MeshBasicMaterial({map:ctex(128,128,(x)=>{const g=x.createRadialGradient(64,64,4,64,64,64);g.addColorStop(0,'rgba(8,6,4,.85)');g.addColorStop(.6,'rgba(20,16,12,.4)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}),.35);
  CMAT.puddle=new THREE.MeshStandardMaterial({color:0x1c2226,roughness:.05,metalness:.9,transparent:true,opacity:.85,polygonOffset:true,polygonOffsetFactor:-2});
  CMAT.water=new THREE.MeshStandardMaterial({color:0x2f4148,roughness:.2,metalness:.6,transparent:true,opacity:.92});
  return CMAT;}

function texNormal(tex,strength=1.5){const src=tex.image;const w=src.width,h=src.height;const cx=src.getContext?src.getContext('2d'):null;if(!cx)return null;const d=cx.getImageData(0,0,w,h).data;
  const L=(x,y)=>{x=(x+w)%w;y=(y+h)%h;const i=(y*w+x)*4;return (d[i]*.3+d[i+1]*.59+d[i+2]*.11)/255;};const c=document.createElement('canvas');c.width=w;c.height=h;const o=c.getContext('2d');const im=o.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const nx=(L(x-1,y)-L(x+1,y))*strength,ny=(L(x,y-1)-L(x,y+1))*strength,nz=1/Math.hypot(nx,ny,1);const i=(y*w+x)*4;im.data[i]=(nx*nz*.5+.5)*255;im.data[i+1]=(ny*nz*.5+.5)*255;im.data[i+2]=(nz*.5+.5)*255;im.data[i+3]=255;}
  o.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.copy(tex.repeat);return t;}
// ---------- environment presets ----------
const ENV={
  dawn:   {elev:84,az:-35,turb:9,ray:2.2,sun:0xffbe80,sunI:4.2,hemiS:0x9aa6b4,hemiG:0x4a3e30,hemiI:1.6,fog:0x8c8174,fogK:1,exp:1},
  day:    {elev:55,az:40,turb:6,ray:1.4,sun:0xfff2dc,sunI:4.6,hemiS:0xa9bccc,hemiG:0x4e4a3c,hemiI:1.8,fog:0x9aa4a6,fogK:.8,exp:.88},
  overcast:{elev:50,az:20,turb:18,ray:.6,sun:0xdfe4ea,sunI:2.6,hemiS:0xb8c0c8,hemiG:0x56544c,hemiI:2.2,fog:0x8e969a,fogK:1.5,exp:1},
  dusk:   {elev:86,az:120,turb:12,ray:3,sun:0xff9a55,sunI:3.6,hemiS:0x8a7f8c,hemiG:0x4a3a2e,hemiI:1.4,fog:0x8a6f5e,fogK:1.1,exp:1},
  rain:   {elev:45,az:0,turb:20,ray:.4,sun:0xc8d0d4,sunI:1.8,hemiS:0x8c9696,hemiG:0x3e4236,hemiI:1.9,fog:0x5e6660,fogK:2.6,exp:1.05},
  snow:   {elev:60,az:10,turb:20,ray:.5,sun:0xeef2ff,sunI:2.4,hemiS:0xd6dde6,hemiG:0x9aa0a8,hemiI:2.4,fog:0xc4ccd4,fogK:2,exp:.95},
  night:  {elev:100,az:30,turb:2,ray:.2,sun:0x9cb2e6,sunI:2.2,hemiS:0x8094c0,hemiG:0x3a3a44,hemiI:1.7,fog:0x223047,fogK:1.45,exp:1.55,night:1},
  snowNight:{elev:100,az:30,turb:2,ray:.2,sun:0xa6b8e6,sunI:1.5,hemiS:0x52617f,hemiG:0x2c3240,hemiI:1.0,fog:0x1c2534,fogK:1.7,exp:1.25,night:1},
  interior:{elev:100,az:0,turb:2,ray:.1,sun:0x000000,sunI:0,hemiS:0x6b6458,hemiG:0x2a2620,hemiI:.9,fog:0x14120f,fogK:2.6,exp:1.2,night:1,inside:1}
};
let ENV_CUR='dawn';
function applyEnv(name){ENV_CUR=name;const e=ENV[name];setReverb(!!(e&&e.inside));const su=sky.material.uniforms;
  su.turbidity.value=e.turb;su.rayleigh.value=e.ray;SUN_DIR.setFromSphericalCoords(1,THREE.MathUtils.degToRad(e.elev),THREE.MathUtils.degToRad(e.az));su.sunPosition.value.copy(SUN_DIR);
  applySkyMode(name);if(FLARE)FLARE.visible=!e.night&&!e.inside&&name!=='overcast'&&name!=='rain'&&name!=='snow';
  sun.color.setHex(e.sun);sun.intensity=e.sunI;if(e.night){SUN_DIR.set(.3,.8,.4).normalize();}
  hemi.color.setHex(e.hemiS);hemi.groundColor.setHex(e.hemiG);hemi.intensity=e.hemiI;
  scene.fog.color.setHex(e.fog);renderer.setClearColor(e.fog);ENV_FOGK=e.fogK;scene.fog.density=QUAL[S.quality].fog*e.fogK;
  EXPO_ENV=e.exp;EXPO_BASE=S.brightness*e.exp;renderer.toneMappingExposure=EXPO_BASE;Object.values(MAT).forEach(m=>m.envMapIntensity=e.night?.08:.45);}
let ENV_FOGK=1;

// ---------- weather ----------
let WX=null;
function setWeather(kind){if(WX){scene.remove(WX.pts);WX=null;}if(!kind)return;const n=kind==='rain'?(isTouch?1500:3500):(isTouch?1200:2600);
  const g=new THREE.BufferGeometry();const p=new Float32Array(n*3);for(let i=0;i<n;i++){p[i*3]=rnd(-30,30);p[i*3+1]=rnd(0,25);p[i*3+2]=rnd(-30,30);}g.setAttribute('position',new THREE.BufferAttribute(p,3));
  const m=new THREE.PointsMaterial({color:kind==='rain'?0xaab4c0:0xffffff,size:kind==='rain'?.05:.09,transparent:true,opacity:kind==='rain'?.55:.85,depthWrite:false});
  const pts=new THREE.Points(g,m);pts.frustumCulled=false;scene.add(pts);WX={pts,kind,n};}
function updWeather(dt){if(!WX)return;WX.pts.visible=!(CUR===10&&camera.position.z<-47&&Math.abs(camera.position.x)<52);const a=WX.pts.geometry.attributes.position.array;const c=camera.position;const sp=WX.kind==='rain'?22:1.6;
  for(let i=0;i<WX.n;i++){let x=a[i*3],y=a[i*3+1],z=a[i*3+2];y-=sp*dt;if(WX.kind==='snow'){x+=Math.sin(time*.8+i)*dt*.6;z+=Math.cos(time*.6+i*.3)*dt*.4;}
    if(y<-2){y=25;x=rnd(-30,30);z=rnd(-30,30);}a[i*3]=x;a[i*3+1]=y;a[i*3+2]=z;}
  WX.pts.position.set(c.x,c.y-8,c.z);WX.pts.geometry.attributes.position.needsUpdate=true;}

// ---------- level builder ----------
function makeBuilder(root,stat,coll){const C=cmat();
  const reg=(m,col=true)=>{root.add(m);m.updateMatrixWorld(true);m.traverse(o=>{if(o.isMesh)stat.push(o);});if(col){const b=new THREE.Box3().setFromObject(m);coll.push({minx:b.min.x,maxx:b.max.x,minz:b.min.z,maxz:b.max.z,miny:b.min.y,maxy:b.max.y});}return m;};
  const bx=(w,h,d,mat,x,y,z,ry=0,col=true)=>{const m=box(w,h,d,mat);m.position.set(x,y,z);m.rotation.y=ry;return reg(m,col);};
  const B={root,reg,bx,
    house(x,z,w,d,o={}){const h=o.h||(3.2*(o.floors||1)),y=H(x,z)-.1,mat=o.mat||C.plaster,t=.35,rot=o.rot||0;const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=rot;
      const wall=(ww,hh,dd,px,py,pz)=>{const m=box(ww,hh,dd,mat);m.position.set(px,py,pz);g.add(m);};
      const door=1.5,dh=2.3;wall((w-door)/2,h,t,-(w+door)/4,h/2,d/2);wall((w-door)/2,h,t,(w+door)/4,h/2,d/2);wall(door,h-dh,t,0,dh+(h-dh)/2,d/2);
      if(o.backDoor){wall((w-door)/2,h,t,-(w+door)/4,h/2,-d/2);wall((w-door)/2,h,t,(w+door)/4,h/2,-d/2);wall(door,h-dh,t,0,dh+(h-dh)/2,-d/2);}else wall(w,h,t,0,h/2,-d/2);
      wall(t,h,d,-w/2,h/2,0);wall(t,h,d,w/2,h/2,0);
      const shut=C.shutters[(Math.random()*C.shutters.length)|0];
      for(const sx of[-1,1])for(let f=0;f<(o.floors||1);f++)for(const sz of[1,-1]){const wx=sx*w*.3,wy=1.6+f*3.2,wz=sz*(d/2+.19);const win=box(.9,1.1,.05,C.dark);win.position.set(wx,wy,wz);g.add(win);
        for(const [fw,fh,fx,fy] of [[1.1,.1,0,.6],[1.1,.14,0,-.6],[.1,1.2,-.5,0],[.1,1.2,.5,0]]){const fr=box(fw,fh,.12,C.frame);fr.position.set(wx+fx,wy+fy,wz+sz*.03);g.add(fr);}
        if(!o.ruined&&Math.random()<.75)for(const s2 of[-1,1]){const sh=box(.48,1.15,.05,shut);sh.position.set(wx+s2*.78,wy,wz+sz*.12);sh.rotation.y=s2*sz*rnd(.1,.9);g.add(sh);}}
      {const df=box(1.7,.15,.14,C.frame);df.position.set(0,dh+.05,d/2+.12);g.add(df);for(const s2 of[-1,1]){const dp=box(.12,dh,.14,C.frame);dp.position.set(s2*.8,dh/2,d/2+.12);g.add(dp);}
        if(!o.ruined){const leaf=box(1.4,dh-.05,.07,C.frame);leaf.geometry.translate(.7,0,0);leaf.position.set(-.72,dh/2,d/2+.1);leaf.rotation.y=-rnd(.6,1.4);g.add(leaf);}}
      {const sk=(ww,dd,px,pz)=>{const b=box(ww,.55,dd,C.stone);b.position.set(px,.27,pz);g.add(b);};sk(t+.1,d+.12,-w/2,0);sk(t+.1,d+.12,w/2,0);sk((w-door)/2,t+.1,-(w+door)/4,d/2);sk((w-door)/2,t+.1,(w+door)/4,d/2);if(!o.backDoor)sk(w+.12,t+.1,0,-d/2);}
      if(o.ruined){for(let i=0;i<5;i++){const s=box(rnd(.6,1.6),rnd(.3,1.2),t+.05,mat);const side=i%2?1:-1;s.position.set(rnd(-w/2+.5,w/2-.5),h+rnd(.1,.5),side*d/2);g.add(s);}
        for(let i=0;i<3;i++){const bm=box(.18,.18,rnd(2,4),C.frame);bm.position.set(rnd(-w/3,w/3),h-.3,rnd(-d/4,d/4));bm.rotation.set(rnd(-.5,.5),rnd(0,3),rnd(-.4,.4));g.add(bm);}
        for(let i=0;i<2;i++){const sc=new THREE.Mesh(new THREE.PlaneGeometry(2.4,2.4),C.scorch);sc.position.set(rnd(-w/3,w/3),rnd(1.4,h-.5),d/2+.2);g.add(sc);}}
      if(o.ruined){for(let i=0;i<6;i++){const r=box(rnd(.4,1.4),rnd(.3,.8),rnd(.4,1.2),C.stone);r.position.set(rnd(-w/2,w/2),.3,rnd(-d/2,d/2)+d/2+1.2);r.rotation.set(rnd(0,1),rnd(0,3),0);g.add(r);}}
      else if(o.flat){const r=box(w+.4,.3,d+.4,C.stone);r.position.y=h+.15;g.add(r);}
      else{const rh=Math.min(w,d)*.38,rl=Math.hypot(d/2+.4,rh);{const ch=box(.7,rh+1.4,.7,C.brick);ch.position.set(w*.28,h+rh/2+.4,-d*.15);g.add(ch);}for(const s of[-1,1]){const r=box(w+.6,.2,rl,o.roofMat||C.roof);r.position.set(0,h+rh/2,s*(d/4+.1));r.rotation.x=s*Math.atan2(rh,d/2+.4);g.add(r);}}
      if(o.floor2!==false&&(o.floors||1)>1){const fl=box(w-.7,.2,d-.7,C.wood);fl.position.y=3.2;g.add(fl);}
      g.traverse(c=>{if(c.isMesh){c.castShadow=true;c.receiveShadow=true;}});root.add(g);g.updateMatrixWorld(true);
      g.traverse(c=>{if(c.isMesh&&c.material!==C.dark){stat.push(c);const b=new THREE.Box3().setFromObject(c);if(b.max.y-b.min.y>1.2||c.position.y>h-0.5&&false)coll.push({minx:b.min.x,maxx:b.max.x,minz:b.min.z,maxz:b.max.z,miny:b.min.y,maxy:b.max.y});}});return g;},
    block(x,z,w,d,h,mat){const y=H(x,z);const m=bx(w,h,d,mat||C.plasterDark,x,y+h/2-.1,z);for(let f=0;f<Math.floor(h/3.3);f++)for(let i=0;i<Math.floor(w/3);i++){const wi=box(.9,1.2,.05,C.dark);wi.position.set(x-w/2+1.5+i*3,y+1.8+f*3.3,z+d/2+.03);root.add(wi);const w2=wi.clone();w2.position.z=z-d/2-.03;root.add(w2);}const r=box(w+.3,.4,d+.3,C.slate);r.position.set(x,y+h+.1,z);root.add(r);return m;},
    hedge(x1,z1,x2,z2,gaps=[]){const L=Math.hypot(x2-x1,z2-z1),n=Math.ceil(L/1.5),ux=(x2-x1)/L,uz=(z2-z1)/L;const geo=new THREE.IcosahedronGeometry(1,1);let segStart=0;
      const inGap=t=>gaps.some(g=>Math.abs(t-g)<2.4);
      for(let i=0;i<=n;i++){const t=i/n*L;if(inGap(t))continue;const x=x1+ux*t,z=z1+uz*t;const HL=hedgeLump();const m=new THREE.Mesh(HL.g,HL.m);const s=rnd(1.25,1.75);m.scale.set(s,rnd(1.2,1.6),s);m.rotation.y=rnd(0,6.28);m.position.set(x+rnd(-.3,.3),H(x,z)+1,z+rnd(-.3,.3));m.castShadow=true;m.receiveShadow=true;root.add(m);stat.push(m);}
      let t0=0;const ts=[...gaps.map(g=>[g-2.4,g+2.4])].sort((a,b)=>a[0]-b[0]);const segs=[];for(const [a,b] of ts){if(a>t0)segs.push([t0,a]);t0=Math.max(t0,b);}if(t0<L)segs.push([t0,L]);
      for(const [a,b] of segs){const xa=x1+ux*a,za=z1+uz*a,xb=x1+ux*b,zb=z1+uz*b;coll.push({minx:Math.min(xa,xb)-1,maxx:Math.max(xa,xb)+1,minz:Math.min(za,zb)-1,maxz:Math.max(za,zb)+1,miny:-50,maxy:H((xa+xb)/2,(za+zb)/2)+2.4});}},
    tree(x,z,kind='oak',s=1){const g=new THREE.Group();const y=H(x,z);g.position.set(x,y,z);
      if(kind==='pine'||kind==='snowpine'){const t=new THREE.Mesh(new THREE.CylinderGeometry(.18*s,.3*s,3*s,6),MAT.trunk);t.position.y=1.5*s;g.add(t);for(let k=0;k<4;k++){const c=new THREE.Mesh(new THREE.ConeGeometry((2.4-k*.45)*s,2.6*s,7),kind==='snowpine'?C.snowPine:C.pine);c.position.y=(2.6+k*1.5)*s;g.add(c);if(kind==='snowpine'){const sc=new THREE.Mesh(new THREE.ConeGeometry((2.1-k*.45)*s,.7*s,7),C.snow);sc.position.y=(3.2+k*1.5)*s;g.add(sc);}}}
      else{const O=lodGeo('oak');const t=new THREE.Mesh(O.g,O.m);t.scale.setScalar(s*.72);t.rotation.y=rnd(0,6.28);g.add(t);}
      g.traverse(c=>{if(c.isMesh){c.castShadow=true;}});root.add(g);g.updateMatrixWorld(true);stat.push(g.children[0]);coll.push({minx:x-.35*s,maxx:x+.35*s,minz:z-.35*s,maxz:z+.35*s,miny:y-1,maxy:y+3*s});return g;},
    forest(n,x0,z0,x1,z1,kind,avoid){for(let i=0;i<n;i++){const x=rnd(x0,x1),z=rnd(z0,z1);if(avoid&&avoid(x,z))continue;B.tree(x,z,kind,rnd(.8,1.3));}},
    sandbags(x,z,len=3.5,ry=0){const y=H(x,z);if(PROPS.sandbag){const n=Math.max(1,Math.round(len/3.5));for(let i=0;i<n;i++){const m=PROPS.sandbag.clone(true);const off=(i-(n-1)/2)*3.5;m.position.set(x+Math.cos(ry)*off,y-.02,z-Math.sin(ry)*off);m.rotation.y=ry;m.scale.z=1.5;reg(m);}}else bx(len,1,1,MAT.bags,x,y+.45,z,ry);},
    foxhole(x,z){for(let i=0;i<4;i++){const a=i*Math.PI/2;B.sandbags(x+Math.sin(a)*2.2,z+Math.cos(a)*2.2,3.5,a);}},
    wire(x,z,ry=0){if(!PROPS.wire)return;const m=PROPS.wire.clone(true);m.position.set(x,H(x,z),z);m.rotation.y=ry;root.add(m);},
    hedgehog(x,z){if(PROPS.hedgehog){const m=PROPS.hedgehog.clone(true);m.position.set(x,H(x,z),z);m.rotation.y=rnd(0,3);reg(m);}},
    crates(x,z,n=3){for(let i=0;i<n;i++){const s=rnd(.8,1.1);bx(s,s,s,C.crate,x+(i%2)*1.1+rnd(-.1,.1),H(x,z)+s/2+(i>1?1:0),z+rnd(-.2,.2),rnd(0,.3));}},
    barrel(x,z,fire){const m=new THREE.Mesh(new THREE.CylinderGeometry(.35,.35,.95,10),C.rust);m.position.set(x,H(x,z)+.47,z);m.castShadow=true;reg(m);if(fire){LV.emit.push({pos:new V3(x,H(x,z)+1.1,z),type:'fire',rate:.09,t:0,ttl:1e9});const l=new THREE.PointLight(0xff8a3a,30,14,2);l.userData={fire:1,base:30};l.position.set(x,H(x,z)+1.6,z);root.add(l);LV.lights.push(l);}},
    tank(x,z,ry=0){if(PROPS.sherman){const m=PROPS.sherman.clone(true);m.position.set(x,H(x,z)-.05,z);m.rotation.y=ry;reg(m);LV.emit.push({pos:new V3(x,H(x,z)+2.4,z),type:'bsmoke',rate:.45,t:0,ttl:1e9});}},
    truck(x,z,ry=0){const g=new THREE.Group();const add=(w,h,d,m,px,py,pz)=>{const b=box(w,h,d,m);b.position.set(px,py,pz);g.add(b);};add(2.2,1.2,6,C.train,0,1,0);add(2.1,1.4,1.8,C.train,0,1.7,2.3);add(2.3,.15,3.8,MAT.olive,0,2.6,-.9);
      for(const [wx,wz] of [[-1.1,2],[1.1,2],[-1.1,-1.6],[1.1,-1.6]]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,.3,10),C.dark);w.rotation.z=Math.PI/2;w.position.set(wx,.45,wz);g.add(w);}g.position.set(x,H(x,z),z);g.rotation.y=ry;reg(g);},
    atgun(x,z,ry=0){const g=new THREE.Group();const add=(m,px,py,pz)=>{m.position.set(px,py,pz);g.add(m);return m;};add(box(2.2,1.3,.12,MAT.feld),0,1.1,0);const b=add(new THREE.Mesh(new THREE.CylinderGeometry(.08,.11,3.6,8),C.metal),0,1.15,1.7);b.rotation.x=Math.PI/2;
      add(box(.5,.5,1.4,MAT.feld),0,.9,.3);for(const sx of[-1,1]){const w=add(new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,.2,12),C.dark),sx*1,.5,-.1);w.rotation.z=Math.PI/2;const tr=add(box(.12,.12,2.4,MAT.feld),sx*.5,.35,-1.4);tr.rotation.y=sx*.25;}
      g.position.set(x,H(x,z),z);g.rotation.y=ry;g.traverse(c=>{if(c.isMesh)c.castShadow=true;});reg(g);return g;},
    bridge(x,z0,z1,w,y){const L=Math.abs(z1-z0),zc=(z0+z1)/2;bx(w,.6,L,C.concrete,x,y-.3,zc);for(const s of[-1,1]){bx(.3,1.1,L,C.rust,x+s*(w/2-.15),y+.55,zc);
        for(let k=0;k<=L/6;k++){const zz=Math.min(z0,z1)+k*6;const v=box(.25,4,.25,C.rust);v.position.set(x+s*(w/2-.1),y+2,zz);root.add(v);stat.push(v);}const top=box(.3,.3,L,C.rust);top.position.set(x+s*(w/2-.1),y+4,zc);root.add(top);}
      for(let k=1;k<4;k++){const zz=Math.min(z0,z1)+k*L/4;bx(3,Math.max(1,y+6),3,C.stone,x,(y-6)/2,zz,0,false);}
      for(const zz of[z0,z1]){for(const s of[-1,1])bx(2.2,9,2.2,C.stone,x+s*(w/2+1.3),y+4.5,zz);}},
    rails(x,z0,z1){const L=Math.abs(z1-z0),zc=(z0+z1)/2;for(const s of[-.72,.72]){const r=box(.08,.12,L,C.metal);r.position.set(x+s,H(x,zc)+.06,zc);root.add(r);}for(let k=0;k<L;k+=1.2){const t=box(2.4,.08,.25,C.wood);t.position.set(x,H(x,z0)+.03,Math.min(z0,z1)+k);root.add(t);}},
    traincar(x,z,len=12,loco=false){const g=new THREE.Group();const add=(m,px,py,pz)=>{m.position.set(px,py,pz);g.add(m);return m;};
      if(loco){const b=add(new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.25,len*.65,14),C.train),0,2.4,-len*.12);b.rotation.x=Math.PI/2;add(box(3,3.2,len*.3,C.train),0,2.5,len*.32);add(new THREE.Mesh(new THREE.CylinderGeometry(.35,.45,1.3,10),C.train),0,4,-len*.36);}
      else{add(box(2.9,2.8,len,C.train),0,2.3,0);add(box(3.1,.2,len+.2,C.slate),0,3.8,0);const st=add(box(2.95,.5,1.4,MAT.feld),0,2.6,0);}
      for(let k=-1;k<=1;k+=2)for(let j=0;j<3;j++){const w=add(new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,.2,12),C.dark),k*1.3,.5,(j-1)*len*.32);w.rotation.z=Math.PI/2;}
      g.position.set(x,H(x,z),z);g.traverse(c=>{if(c.isMesh)c.castShadow=true;});reg(g);return g;},
    lamp(x,z,light=true){bx(.12,4.2,.12,C.metal,x,H(x,z)+2.1,z,0,false);const b=new THREE.Mesh(new THREE.SphereGeometry(.2,8,6),C.glow);b.position.set(x,H(x,z)+4.2,z);root.add(b);if(light&&LV.lights.length<10){const l=new THREE.PointLight(0xffc88a,95,28,1.7);l.position.set(x,H(x,z)+4,z);root.add(l);LV.lights.push(l);}},
    church(x,z){B.house(x,z,10,16,{h:7,mat:C.stone,roofMat:C.slate});bx(4,16,4,C.stone,x,H(x,z)+8,z-9);const sp=new THREE.Mesh(new THREE.ConeGeometry(2.8,6,4),C.slate);sp.position.set(x,H(x,z)+19,z-9);sp.rotation.y=Math.PI/4;root.add(sp);},
    rock(x,z,s=4){const m=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),C.rock);m.position.set(x,H(x,z)+s*.3,z);m.rotation.set(rnd(0,3),rnd(0,3),0);m.scale.y=rnd(.6,1);m.castShadow=true;m.receiveShadow=true;return reg(m);},
    bunker(x,z,ry=0){if(PROPS.bunker){const m=PROPS.bunker.clone(true);m.position.set(x,H(x,z)-.1,z);m.rotation.y=ry;reg(m);}else bx(6,3.5,6,C.concrete,x,H(x,z)+1.7,z);},
    water(y,x0,z0,x1,z1){const m=new THREE.Mesh(new THREE.PlaneGeometry(x1-x0,z1-z0,30,30),C.water);m.rotation.x=-Math.PI/2;m.position.set((x0+x1)/2,y,(z0+z1)/2);m.receiveShadow=true;root.add(m);LV.water=m;},
    marker(x,z,col=0xe9c46a){const m=new THREE.Mesh(new THREE.TorusGeometry(.6,.05,6,24),new THREE.MeshBasicMaterial({color:col}));m.rotation.x=-Math.PI/2;m.position.set(x,H(x,z)+.05,z);root.add(m);return m;},
    item(x,z){const g=new THREE.Group();const c=box(.5,.12,.35,MAT.leather);c.position.y=.06;g.add(c);const p=box(.36,.02,.26,new THREE.MeshStandardMaterial({color:0xd8cfb0}));p.position.y=.13;g.add(p);g.position.set(x,H(x,z)+.9,z);root.add(g);return g;},
    gridRooms(map,ox,oz,cell=4,h=4,mat){const rows=map.trim().split('\n').map(r=>r.trim());const y=0;const C2=mat||C.concrete;
      rows.forEach((r,j)=>{let i=0;while(i<r.length){if(r[i]==='#'){let k=i;while(k<r.length&&r[k]==='#')k++;const w=(k-i)*cell;bx(w,h,cell,C2,ox+(i*cell)+w/2,y+h/2,oz+j*cell+cell/2);i=k;}else i++;}});
      const W=rows[0].length*cell,D=rows.length*cell;const ceil=box(W,.5,D,C2);ceil.position.set(ox+W/2,h+.25,oz+D/2);root.add(ceil);stat.push(ceil);
      const fl=box(W,.2,D,C.stone);fl.position.set(ox+W/2,-.05,oz+D/2);fl.receiveShadow=true;root.add(fl);
      rows.forEach((r,j)=>{for(let i=0;i<r.length;i++){if(r[i]==='L'&&LV.lights.length<10){const l=new THREE.PointLight(0xffd7a0,25,16,2);l.position.set(ox+i*cell+cell/2,h-.4,oz+j*cell+cell/2);root.add(l);LV.lights.push(l);const b=box(.8,.1,.3,C.glow);b.position.copy(l.position).add(new V3(0,.3,0));root.add(b);}}});}
  };return B;}

function terrainMesh(Hf,colFn,size=320,seg=150,cx=0,cz=0){const g=new THREE.PlaneGeometry(size,size,seg,seg);g.rotateX(-Math.PI/2);g.translate(cx,0,cz);const p=g.attributes.position,col=new Float32Array(p.count*3),c=new THREE.Color();
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),y=Hf(x,z);p.setY(i,y);c.setHex(colFn(x,z,y));const n=.9+Math.random()*.15;col[i*3]=c.r*n;col[i*3+1]=c.g*n;col[i*3+2]=c.b*n;}
  g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeVertexNormals();const m=new THREE.Mesh(g,GROUND);m.receiveShadow=true;return m;}
const nz=(x,z,a=1)=>(Math.sin(x*.05+z*.03)*1.2+Math.sin(x*.11-z*.07)*.6+Math.sin(x*.023+z*.051)*1.5)*a;

// ---------- level dressing: scatter, craters, puddles, smoke columns, mist ----------
function levelDressing(def,root){const C=cmat();const q=QUAL[S.quality];const k=q.grass?1:.4;const inside=(x,z)=>!pointFreeRaw(x,z);
  const inst=(geo,mat,n,place)=>{const m=new THREE.InstancedMesh(geo,mat,n);const o=new THREE.Object3D();let i=0,t=0;while(i<n&&t<n*4){t++;const r=place(o);if(!r)continue;o.updateMatrix();m.setMatrixAt(i++,o.matrix);}m.count=i;m.castShadow=true;m.receiveShadow=true;root.add(m);return m;};
  const R=()=>[rnd(-120,120),rnd(-120,120)];
  inst(stoneGeo21(),def.snow?C.snow:stoneMat21(def),(600*k)|0,o=>{const [x,z]=R();if(inside(x,z))return false;const s=rnd(.08,.35);o.position.set(x,H(x,z)+s*.06,z);o.rotation.set(rnd(-.25,.25),rnd(0,6.28),rnd(-.25,.25));o.scale.set(s,s*rnd(.45,.8),s*rnd(.7,1.2));return true;});
  if(!def.snow)inst(new THREE.BoxGeometry(1,1,1),C.frame,(140*k)|0,o=>{const [x,z]=R();if(inside(x,z))return false;o.position.set(x,H(x,z)+.03,z);o.rotation.set(0,rnd(0,3),rnd(-.1,.1));o.scale.set(rnd(.08,.16),.05,rnd(.6,1.8));return true;});
  if(def.ground!=='cobble'&&!def.objectives.some(()=>false)){const cm=new THREE.MeshStandardMaterial({map:ctex(128,128,(x)=>{const g=x.createRadialGradient(64,64,10,64,64,64);g.addColorStop(0,'rgba(25,20,15,.9)');g.addColorStop(.55,'rgba(45,38,28,.55)');g.addColorStop(.78,'rgba(110,95,70,.3)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,roughness:1,color:def.snow?0x8a8f94:0xffffff});
    for(let i=0;i<22;i++){const [x,z]=R();if(inside(x,z)||(CUR===10&&z<-47))continue;const m=new THREE.Mesh(new THREE.CircleGeometry(rnd(1.5,3.8),18),cm);m.rotation.x=-Math.PI/2;m.position.set(x,H(x,z)+.05,z);root.add(m);}}
  if(def.weather==='rain'){for(let i=0;i<40;i++){const [x,z]=R();if(inside(x,z))continue;const m=new THREE.Mesh(new THREE.CircleGeometry(rnd(.6,2.2),16),C.puddle);m.scale.y=rnd(.5,1);m.rotation.x=-Math.PI/2;m.position.set(x,H(x,z)+.04,z);root.add(m);(LV.puddles||(LV.puddles=[])).push([x,z,m.geometry.parameters.radius*Math.max(1,m.scale.y)]);}}
  /* distant smoke columns now drawn by B15 GFX */
  if(def.weather||ENV[def.env].night||def.env==='rain'){const mt=softSprite(new THREE.SpriteMaterial({map:PT.smoke,color:def.snow?0xdfe6ee:ENV[def.env].night?0x2a3240:0x8a9088,transparent:true,opacity:.14,depthWrite:false}),{noise:.5,hard:.05});LV.mist=[];
    for(let i=0;i<14;i++){const s=new THREE.Sprite(mt);s.scale.set(rnd(18,30),rnd(4,7),1);s.position.set(rnd(-60,60),1.5,rnd(-60,60));root.add(s);LV.mist.push(s);}}}
function pointFreeRaw(x,z){for(const c of LV.colliders){if(x>c.minx-.6&&x<c.maxx+.6&&z>c.minz-.6&&z<c.maxz+.6)return false;}if(LV.noGrass)for(const r of LV.noGrass)if(x>r[0]-.6&&x<r[1]+.6&&z>r[2]-.6&&z<r[3]+.6)return false;return true;}
function updDressing(dt){if(!LV)return;if(LV.lods&&LV.lods.length){LV.lodT=(LV.lodT||0)-dt;if(LV.lodT<=0){LV.lodT=.35;for(const L of LV.lods)updLOD(L);}}const c=camera.position;if(LV.mist)for(const s of LV.mist){s.position.x+=dt*.6;if(Math.abs(s.position.x-c.x)>60)s.position.x=c.x+(s.position.x>c.x?-58:58);if(Math.abs(s.position.z-c.z)>60)s.position.z=c.z+rnd(-55,55);s.position.y=H(s.position.x,s.position.z)+1.4;}
  for(const l of LV.lights)if(l.userData.fire)l.intensity=l.userData.base*(.75+Math.random()*.5);
  if(ENV[ENV_CUR].night&&!ENV[ENV_CUR].inside&&state==='play'){LV.flT=(LV.flT??rnd(3,8))-dt;if(LV.flT<=0){LV.flT=rnd(3,9);LV.flash=.22;SND.boom(rnd(500,900));}
    if(LV.flash>0){LV.flash-=dt;hemi.intensity=ENV[ENV_CUR].hemiI+Math.max(0,LV.flash)*4;hemi.color.setHex(0xffa860);}else{hemi.intensity=ENV[ENV_CUR].hemiI;hemi.color.setHex(ENV[ENV_CUR].hemiS);}}}
// ================= REAL MODELS: per-mission assets, builder skins, LOD scatter =================
const CHAR_FILES={axisW:'chars/german_winter',usW:'chars/us_winter',ranger:'chars/us_ranger',officer:'chars/german_officer',nightjar:'chars/nightjar',kessler:'chars/kessler'};
const CHLOAD={};
function loadCharKey(k){if(CHLOAD[k])return CHLOAD[k];return CHLOAD[k]=mkLoader().loadAsync(BASE+'models/'+CHAR_FILES[k]+'.glb').then(async g=>{await capTex(g.scene,texCap(1024,640,384));const b=new THREE.Box3().setFromObject(g.scene);const h=b.max.y-b.min.y;const tall=k==='kessler'?1.86:k==='nightjar'?1.7:1.78;const sc=tall/(h||tall);
  g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;if(o.material)o.material.envMapIntensity=1.25;}});CHAR[k]=[{scene:g.scene,anims:g.animations,scale:sc,minY:b.min.y,file:k}];}).catch(e=>console.warn('char',k,e&&e.message));}
const LV_ASSETS={
  2:{m:['farmhouse','barn','hedge','oak','mgNest','opel','crates','ammo','drum','rock','jeep','sherman','radio','panzer'],c:['nightjar']},
  3:{m:['paris','lamp','cafe','wreck','loco','freight','opel','kubel','crates','drum','rubble','ammo','sherman'],c:['nightjar','officer']},
  4:{m:['ruinA','ruinB','church','oak','dead','panzer','flak','opel','halftrack','crates','drum','rubble','ammo','sherman'],c:['officer']},
  5:{m:['bridge','bridgeTower','oak','farmhouse','ruinA','ruinB','opel','halftrack','sherman','jeep','crates','ammo','radio','panzer'],c:['ranger']},
  6:{m:['pine','dead','rock','barn','crates','ammo','docs','drum','radio','sherman'],c:['officer']},
  7:{m:['snowpine','rockSnow','tiger','opel','kubel','halftrack','crates','drum','ammo','sherman','panzer'],c:['axisW','usW','nightjar'],arms:1},
  8:{m:['belgian','ruinA','church','snowpine','chute','opel','jeep','sherman','panzer','lamp','crates','drum','ammo'],c:['axisW','usW'],arms:1},
  9:{m:['bridge','bridgeTower','ruinB','rock','oak','loco','freight','flak','opel','halftrack','sherman','crates','ammo','panzer'],c:['ranger','officer']},
  10:{m:['snowpine','rockSnow','cellDoor','mapTable','searchlight','opel','kubel','lamp','crates','ammo','radio','docs','drum','sherman'],c:['axisW','officer','kessler','nightjar'],arms:1}};
const LV_TEAM={7:{axis:'axisW',us:'usW'},8:{axis:'axisW',us:'usW'},10:{axis:'axisW'}};
function teamKey(team){if(team!=='us'&&team!=='axis')return CHAR[team]&&CHAR[team].length?team:(CHAR_FILES[team]?(team==='kessler'||team==='officer'||team==='axisW'?'axis':'us'):team);
  const m=CUR!==1&&LV_TEAM[CUR]&&LV_TEAM[CUR][team];return m&&CHAR[m]&&CHAR[m].length?m:team;}
async function ensureLevelAssets(n,onProg){const a=LV_ASSETS[n];if(!a)return;if(a.uni)for(const k of a.uni)try{buildUniform(k);}catch(e){console.warn('uni',k,e);}let done=0;const tot=a.m.length+a.c.length+(a.arms?1:0);const step=()=>{onProg&&onProg(++done/tot);};
  await Promise.all([...a.m.map(k=>AS.loadModel(mkLoader,BASE,k).then(async()=>{if(/^(sherman|panzer|tiger)$/.test(k)&&AS.MODELS[k]&&!AS.MODELS[k].capd){AS.MODELS[k].capd=1;try{await capTex(AS.MODELS[k].scene,texCap(2048,1024,512));}catch(_){}}step();})),...a.c.map(k=>loadCharKey(k).then(step)),a.arms?loadWinterArms().then(step):null]);}
// winter gloves/sleeves for the first-person arms (same rig, swap materials)
let ARMS_W=null,ARMS_MATS=null;
function loadWinterArms(){if(ARMS_W)return Promise.resolve();return mkLoader().loadAsync(BASE+'models/fp_arms_us_winter.glb').then(g=>{ARMS_W=[];g.scene.traverse(o=>{if(o.isMesh){const m=o.material.clone();m.fog=false;ARMS_W.push(m);}});}).catch(()=>{ARMS_W=[];});}
function setArmsSkin(winter){if(!ARMS||!ARMS.root)return;const ms=[];ARMS.root.traverse(o=>{if(o.isMesh)ms.push(o);});if(!ARMS_MATS)ARMS_MATS=ms.map(m=>m.material);
  ms.forEach((m,i)=>{m.material=winter&&ARMS_W&&ARMS_W[i]?ARMS_W[i]:ARMS_MATS[i];});}

const TRUNK_GEO=new THREE.CylinderGeometry(.32,.4,5,6);
const LODG={};
function lumpy(g,amt,seed){const p=g.attributes.position,v=new V3();let s=seed;const r=()=>((s=Math.imul(s^s>>>13,1274126177)+1013904223|0)>>>0)/4294967296;const cache=new Map();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const key=v.x.toFixed(3)+v.y.toFixed(3)+v.z.toFixed(3);let k=cache.get(key);if(k===undefined){k=1+(r()-.5)*amt;cache.set(key,k);}p.setXYZ(i,v.x*k,v.y*(1+(k-1)*.6),v.z*k);}g.computeVertexNormals();return g;}
function tint(g,fn){const p=g.attributes.position,c=new Float32Array(p.count*3),col=new THREE.Color(),v=new V3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);fn(v,col);c.set([col.r,col.g,col.b],i*3);}g.setAttribute('color',new THREE.BufferAttribute(c,3));return g;}
// foliage cards: trees grown and rendered in Blender, shown on crossed planes for distance and hedges
const FOLM={};
function foliageMat(k){if(FOLM[k])return FOLM[k];const t=new THREE.TextureLoader().load(BASE+'textures/fol_'+k+'.webp');t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  const m=new THREE.MeshStandardMaterial({map:t,alphaTest:.42,side:THREE.DoubleSide,roughness:1,metalness:0,color:/snow/.test(k)?0xffffff:0xe6ead8,envMapIntensity:1.1,emissive:/snow/.test(k)?0x0a0c10:0x10160a,emissiveIntensity:1});
  m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <alphatest_fragment>','diffuseColor.a*=1.+min(.5,max(0.,length(fwidth(vMapUv*512.))-1.)*.12);\n#include <alphatest_fragment>');
    if(/sprig|bough/.test(k)){sh.uniforms.uWT=GX_WT;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uWT;').replace('#include <begin_vertex>',`#include <begin_vertex>
      {vec3 wq=vec3(0.);
      #ifdef USE_INSTANCING
        wq=instanceMatrix[3].xyz;
      #endif
      float h=max(0.,position.y);float sw=sin(uWT*1.1+wq.x*.13+wq.z*.09)+.45*sin(uWT*2.6+wq.z*.21);float fl=sin(uWT*3.7+position.x*2.1+position.z*1.7+position.y)*.035;transformed.x+=sw*h*.012+fl;transformed.z+=sw*h*.007+fl*.6;}`);}};return FOLM[k]=m;}
// near trees and bushes: a branch skeleton dressed with many leafy sprig cards (seeded, built once)
const FOLN={};
function foliageNear(k){if(FOLN[k])return FOLN[k];let sd=k==='oak'?21:k==='hedge'?8:5;const R=()=>{sd=(sd*1664525+1013904223)>>>0;return sd/4294967296;},U=(a,b)=>a+(b-a)*R(),V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const lp=[],ln=[],lu=[],bp=[],bn=[];const card=(c,ax,ay,n)=>{const q=[[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,-1,0,0],[1,1,1,1],[-1,1,0,1]];for(const [i,j,u,v] of q){lp.push(c.x+ax.x*i+ay.x*j,c.y+ax.y*i+ay.y*j,c.z+ax.z*i+ay.z*j);ln.push(n.x,n.y,n.z);lu.push(u*.99+.005,v*.99+.005);}};
  const tube=(a,b,r0,r1,m=7)=>{const d=b.clone().sub(a).normalize(),u=Math.abs(d.y)>.9?V(1,0,0).cross(d).normalize():V(0,1,0).cross(d).normalize(),w=d.clone().cross(u);const P=(c,r,t)=>{const n=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w,Math.sin(t));return [c.clone().addScaledVector(n,r),n];};
    for(let i=0;i<m;i++){const t0=i/m*6.2832,t1=(i+1)/m*6.2832;const A=P(a,r0,t0),B=P(a,r0,t1),C=P(b,r1,t1),D=P(b,r1,t0);for(const [p,n] of[A,C,B,A,D,C]){bp.push(p.x,p.y,p.z);bn.push(n.x,n.y,n.z);}}};
  let leaf='sprig';
  if(k==='oak'){const tips=[];const grow=(p,d,L,r,lv)=>{const n=lv?3:5;for(let i=0;i<n;i++){d=d.clone().add(V(U(-.2,.2),U(-.05,.2),U(-.2,.2)).multiplyScalar(lv?1:.5)).normalize();const q=p.clone().addScaledVector(d,L/n);tube(p,q,r,r*.84,lv?5:9);p=q;r*=.84;
        if(lv<2&&i>=(lv?0:2))for(let j=0;j<(lv?2:3);j++){const a=U(0,6.283),e=V(Math.cos(a),U(.15,.75),Math.sin(a)).normalize().multiplyScalar(.8).addScaledVector(d,.45).normalize();grow(p,e,L*U(.5,.68),r*.6,lv+1);}
        if(lv>=1)tips.push(p.clone());}};tube(V(0,-.2,0),V(0,.5,0),.52,.36,9);grow(V(0,.45,0),V(0,1,0),5.2,.35,0);
    const c0=V(0,6,0);for(const t of tips){for(let j=0;j<2;j++){const o=t.clone().add(V(U(-.7,.7),U(-.4,.7),U(-.7,.7))),n=o.clone().sub(c0).normalize().add(V(0,.55,0)).normalize();const ax=V(U(-1,1),U(-.35,.35),U(-1,1)).normalize(),ay=V(U(-.35,.35),1,U(-.35,.35));ay.addScaledVector(ax,-ay.dot(ax)).normalize();const z=U(.75,1.15);card(o,ax.multiplyScalar(z),ay.multiplyScalar(z),n);}}}
  else if(k==='hedge'){for(let i=0;i<34;i++){const a=U(0,6.283),y=U(.25,2.0),e=Math.sqrt(Math.max(.1,1-Math.pow((y-.9)/1.5,2))),q=Math.sqrt(R());const o=V(Math.cos(a)*1.05*e*q,y,Math.sin(a)*.8*e*q),n=V(Math.cos(a)*.7,.45+y*.3,Math.sin(a)*.7).normalize();const ax=V(U(-1,1),U(-.25,.25),U(-1,1)).normalize(),ay=V(U(-.3,.3),1,U(-.3,.3));ay.addScaledVector(ax,-ay.dot(ax)).normalize();const z=U(.55,.8);card(o,ax.multiplyScalar(z),ay.multiplyScalar(z),n);}}
  else{const sn=k==='snowpine',H=sn?14.3:18.2,W=sn?4:4.7;leaf=sn?'snowbough':'bough';tube(V(0,-.2,0),V(0,H*.55,0),.26,.13,8);tube(V(0,H*.55,0),V(0,H,0),.13,.02,6);
    for(let y=1.9;y<H-.3;y+=U(.36,.52)*(1.15-y/H*.55)){const L=W*Math.pow(1-y/H,.82)*U(.85,1.1)+.25,m=6+(R()*3|0),a0=U(0,6.283);for(let i=0;i<m;i++){const a=a0+i/m*6.283+U(-.2,.2),dr=-.22-.25*(1-y/H)+U(-.08,.08);const d=V(Math.cos(a),dr,Math.sin(a)).normalize(),s=V(-Math.sin(a),U(-.45,.45),Math.cos(a)).normalize();card(V(0,y,0).addScaledVector(d,L*.5),d.clone().multiplyScalar(L*.52),s.multiplyScalar(L*.30+.12),V(Math.cos(a)*.55,.85,Math.sin(a)*.55).normalize());}}}
  const G=(p,n,u)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));if(u)g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));return g;};
  const out=[{g:G(lp,ln,lu),m:foliageMat(leaf)}];if(bp.length)out.push({g:G(bp,bn),m:new THREE.MeshStandardMaterial({color:0x5a4a3a,roughness:1})});return FOLN[k]=out;}
function foliageCards(w,y0,y1,n,split){const P=[],N=[],U=[];for(let i=0;i<n;i++){const a=i/n*Math.PI,cx=Math.cos(a)*w/2,cz=Math.sin(a)*w/2;const u0=split?(i%2)*.5:0,u1=split?u0+.5:1;const q=[[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]];
  for(const [sx,v] of q){P.push(cx*sx,v?y1:y0,cz*sx);const nx=cx*sx/w*1.1,ny=.75+v*.5,nz=cz*sx/w*1.1,l=Math.hypot(nx,ny,nz);N.push(nx/l,ny/l,nz/l);U.push(sx<0?u0+.003:u1-.003,v);}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));return g;}
function lodGeo(k){if(LODG[k])return LODG[k];if(!window.__oldTrees){const F={oak:['oak',12,-.1,10.8,3,1],pine:['pine',8.6,-.1,16.2,3,0],snowpine:['snowpine',7.4,-.1,13.6,3,0]}[k];if(F)return LODG[k]={g:foliageCards(...F.slice(1)),m:foliageMat(F[0])};if(k!=='dead')return LODG[k]={g:foliageCards(3.3,-.05,2.2,3,0),m:foliageMat('bush')};}const C=cmat();let g,m;
  const lm=()=>new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:false});
  const merge=(gs)=>{const out=mergeGeometries(gs.map(x=>x.index?x.toNonIndexed():x),false);out.computeVertexNormals();return out;};
  if(k==='pine'||k==='snowpine'){const snow=k==='snowpine';const parts=[];const H0=snow?12.5:15.5,R0=snow?3.6:4.2;
    for(let t=0;t<4;t++){const h=H0*(.42-t*.06),r=R0*(1-t*.2),y=3+t*H0*.2;const c=new THREE.ConeGeometry(r,h,9,2,true);c.translate(0,y+h/2,0);parts.push(lumpy(c,.22,7+t));}
    const tr=new THREE.CylinderGeometry(.2,.32,4,6);tr.translate(0,2,0);parts.push(tr);g=merge(parts);
    g=tint(g,(v,c)=>{if(v.y<3.2&&Math.hypot(v.x,v.z)<.4){c.setHex(0x3a2c20);return;}const n=Math.sin(v.x*3.1+v.y*1.7)*.5+.5;if(snow){c.setRGB(.10+n*.03,.15+n*.04,.13+n*.03);const up=(v.y%(H0*.2))/(H0*.2);if(up>.55)c.lerp(new THREE.Color(0xdfe6ee),.55);}else{const rr=Math.hypot(v.x,v.z),tip=clamp(rr/R0,0,1);c.setRGB(.075+n*.035+tip*.03,.14+n*.06+tip*.05,.075+n*.025+tip*.02);}});m=lm();}
  else if(k==='oak'){const parts=[];for(let i=0;i<10;i++){const a=i/10*6.283+rnd(-.3,.3),rr=i<3?rnd(0,.8):rnd(1.4,2.6);const sg=new THREE.IcosahedronGeometry(rnd(1.5,2.3),1);sg.translate(Math.cos(a)*rr,rnd(5.2,8.4)+(i<3?.8:0),Math.sin(a)*rr);parts.push(lumpy(sg,.4,31+i));}
    const tr=new THREE.CylinderGeometry(.28,.45,6,6);tr.translate(0,3,0);parts.push(tr);g=merge(parts);g=tint(g,(v,c)=>{if(v.y<4.6&&Math.hypot(v.x,v.z)<.6){c.setHex(0x3b3024);return;}const n=Math.sin(v.x*2.3+v.z*1.9+v.y)*.5+.5;const ao=clamp((v.y-4.8)/4,0,1);c.setRGB((.045+n*.04)*(.55+ao*.7),(.085+n*.06)*(.55+ao*.7),(.03+n*.02)*(.55+ao*.6));});m=lm();}
  else if(k==='dead'){g=new THREE.CylinderGeometry(.15,.35,6.5,5);g.translate(0,3.2,0);m=MAT.trunk;}
  else{const parts=[];for(let i=0;i<3;i++){const sg=new THREE.IcosahedronGeometry(rnd(.9,1.2),1);sg.translate(rnd(-.7,.7),rnd(.9,1.4),rnd(-.4,.4));parts.push(lumpy(sg,.4,51+i));}g=merge(parts);
    g=tint(g,(v,c)=>{const n=Math.sin(v.x*4.1+v.y*3.3+v.z*2.7)*.5+.5;c.setRGB(.05+n*.04,.09+n*.06,.035+n*.02);});m=lm();}
  return LODG[k]={g,m};}
function lodDist(){return ({low:38,medium:60,high:90,ultra:140})[S.quality]||60;}
function makeLOD(key,mats,root){if(!mats.length)return;const near=!window.__oldTrees&&/^(oak|hedge|pine|snowpine)$/.test(key);const hi=near?foliageNear(key).map(({g,m})=>{const I=new THREE.InstancedMesh(g,m,mats.length);mats.forEach((M,i)=>I.setMatrixAt(i,M));I.computeBoundingSphere();I.castShadow=true;I.receiveShadow=true;root.add(I);return I;}):AS.instance(key,mats,root);if(!hi.length)return;const {g,m}=lodGeo(key);const lo=new THREE.InstancedMesh(g,m,mats.length);mats.forEach((M,i)=>lo.setMatrixAt(i,M));lo.computeBoundingSphere();lo.castShadow=true;lo.receiveShadow=true;root.add(lo);
  const L={key,mats,hi,lo,parts:near?hi.map(()=>({mat4:new THREE.Matrix4()})):null,pos:mats.map(M=>new V3().setFromMatrixPosition(M))};LV.lods.push(L);updLOD(L,true);}
const _lm=new THREE.Matrix4();
function updLOD(L){const c=camera.position,d2=lodDist()**2;const parts=L.parts||AS.MODELS[L.key].parts;let h=0,l=0;
  for(let i=0;i<L.mats.length;i++){const dx=L.pos[i].x-c.x,dz=L.pos[i].z-c.z;if(dx*dx+dz*dz<d2){for(let p=0;p<parts.length;p++){_lm.multiplyMatrices(L.mats[i],parts[p].mat4);L.hi[p].setMatrixAt(h,_lm);}h++;}else L.lo.setMatrixAt(l++,L.mats[i]);}
  for(const im of L.hi){im.count=h;im.instanceMatrix.needsUpdate=true;}L.lo.count=l;L.lo.instanceMatrix.needsUpdate=true;}
function flushLODs(){for(const k in LV.inst)makeLOD(k,LV.inst[k],LV.root);LV.inst={};}

// mesh collision helpers (buildings with interiors, stairs, upper floors)
const _rc=new THREE.Raycaster();_rc.firstHitOnly=true;const _ro=new V3(),_rn=new V3();const DOWN=new V3(0,-1,0),UP=new V3(0,1,0);
const DIR8=[...Array(8)].map((_,i)=>new V3(Math.cos(i*Math.PI/4),0,Math.sin(i*Math.PI/4)));
function nearCols(x,y,z,r){const out=[];if(!LV||!LV.colMeshes)return out;for(const m of LV.colMeshes){const s=m.userData.sphere;const dx=s.center.x-x,dy=s.center.y-y,dz=s.center.z-z;if(dx*dx+dy*dy+dz*dz<(s.radius+r)**2)out.push(m);}return out;}
function hitN(h){return _rn.copy(h.face.normal).transformDirection(h.object.matrixWorld);}
function meshGround(x,z,fromY,far,L){L=L||nearCols(x,fromY,z,2);if(!L.length)return -Infinity;_rc.set(_ro.set(x,fromY,z),DOWN);_rc.far=far;const hs=_rc.intersectObjects(L,false);hs.sort((a,b)=>a.distance-b.distance);for(const h of hs){if(hitN(h).y>.5)return h.point.y;}return -Infinity;}
function meshCollidePlayer(R,hgt,ground,dt){const L=nearCols(pl.pos.x,pl.pos.y+1,pl.pos.z,3);if(!L.length)return ground;
  for(const hh of [.62,Math.max(.7,Math.min(1.45,hgt-.15))]){for(const d of DIR8){_rc.set(_ro.set(pl.pos.x,pl.pos.y+hh,pl.pos.z),d);_rc.far=R;const hs=_rc.intersectObjects(L,false);let best=null;for(const h of hs)if(!best||h.distance<best.distance)best=h;
      if(best){const n=hitN(best);if(Math.abs(n.y)<.65){const pen=R-best.distance;pl.pos.x-=d.x*pen;pl.pos.z-=d.z*pen;const vn=pl.vel.x*d.x+pl.vel.z*d.z;if(vn>0){pl.vel.x-=d.x*vn;pl.vel.z-=d.z*vn;}}}}}
  const g=meshGround(pl.pos.x,pl.pos.z,pl.pos.y+.62,.62+Math.max(.45,-pl.vel.y*dt*2),L);if(g>ground)ground=g;
  if(pl.vel.y>0){_rc.set(_ro.set(pl.pos.x,pl.pos.y+.5,pl.pos.z),UP);_rc.far=hgt;if(_rc.intersectObjects(L,false).length)pl.vel.y=0;}
  return ground;}

// skin the procedural builder: same gameplay layout, real models on top
function skinBuilder(B,root,stat,coll){const C=cmat();LV.colMeshes=[];LV.noGrass=[];LV.inst={};LV.lods=[];LV.tanks=[];LV.doors=[];
  const unstat=g=>{const set=new Set();g.traverse(o=>{if(o.isMesh)set.add(o);});for(let i=stat.length-1;i>=0;i--)if(set.has(stat[i]))stat.splice(i,1);};
  const hide=g=>g.traverse(o=>{if(o.isMesh){o.visible=false;o.castShadow=false;}});
  const newKids=(n0)=>root.children.slice(n0);
  const put=(key,x,y,z,ry=0,s=1,opt={})=>{const m=AS.clone(key);if(!m)return null;const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;g.add(m);
    if(typeof s==='number')m.scale.setScalar(s);else m.scale.set(s[0],s[1],s[2]);
    if(opt.center){const M=AS.MODELS[key];const c=M.box.getCenter(new V3());m.position.set(-c.x*m.scale.x,-M.box.min.y*m.scale.y,-c.z*m.scale.z);}
    m.traverse(o=>{if(/^Door/.test(o.name)&&opt.openDoors!==false){o.rotation.y+=(o.name==='Door_Right'?-1:1)*1.45;}});
    root.add(g);g.updateMatrixWorld(true);
    if(opt.mesh){const p=AS.colProxy(key,m.matrixWorld);if(p){stat.push(p);if(opt.walk!==false){LV.colMeshes.push(p);const b=new THREE.Box3().setFromObject(m);LV.noGrass.push([b.min.x,b.max.x,b.min.z,b.max.z]);}}}
    else if(opt.stat!==false)m.traverse(o=>{if(o.isMesh)stat.push(o);});
    if(opt.box){const b=new THREE.Box3().setFromObject(m);const sh=opt.box===true?0:opt.box;coll.push({minx:b.min.x+sh,maxx:b.max.x-sh,minz:b.min.z+sh,maxz:b.max.z-sh,miny:b.min.y,maxy:b.max.y});}
    return g;};
  B.put=put;
  const skin=(fn,after)=>(...a)=>{const n0=root.children.length,s0=stat.length,c0=coll.length;const r=fn(...a);const kids=newKids(n0);return after(r,kids,a,{s0,c0})??r;};
  // --- trees & hedges -> LOD instancing ---
  const tree0=B.tree;
  B.tree=(x,z,kind='oak',s=1)=>{let k=kind==='snowpine'?'snowpine':kind==='pine'?'pine':'oak';if(k==='oak'&&AS.has('dead')&&(CUR===4||CUR===6)&&Math.random()<.22)k='dead';if(k==='pine'&&AS.has('dead')&&CUR===6&&Math.random()<.12)k='dead';
    if(!AS.has(k))return tree0(x,z,kind,s);const y=H(x,z);const sc=s*rnd(.88,1.12)*(k==='oak'?.85:k==='pine'?.82:k==='dead'?1.1:.95);
    (LV.inst[k]=LV.inst[k]||[]).push(new THREE.Matrix4().compose(new V3(x,y-.2,z),new THREE.Quaternion().setFromAxisAngle(UP,rnd(0,6.28)),new V3(sc,sc*rnd(.92,1.1),sc)));
    const t=new THREE.Mesh(TRUNK_GEO,AS.COLMAT);t.position.set(x,y+2.5*sc,z);t.scale.set(sc,sc,sc);root.add(t);t.updateMatrixWorld(true);stat.push(t);
    coll.push({minx:x-.38*sc,maxx:x+.38*sc,minz:z-.38*sc,maxz:z+.38*sc,miny:y-1,maxy:y+4.5*sc});};
  const hedge0=B.hedge;
  B.hedge=(x1,z1,x2,z2,gaps=[])=>{if(!AS.has('hedge'))return hedge0(x1,z1,x2,z2,gaps);const n0=root.children.length;hedge0(x1,z1,x2,z2,gaps);for(const o of root.children.slice(n0)){o.visible=false;o.castShadow=false;}
    const L=Math.hypot(x2-x1,z2-z1),ux=(x2-x1)/L,uz=(z2-z1)/L,ry=Math.atan2(ux,uz)+Math.PI/2;const sp=2.55;
    for(let t=0;t<=L;t+=sp){if(gaps.some(g=>Math.abs(t-g)<2.6))continue;const x=x1+ux*t+rnd(-.25,.25),z=z1+uz*t+rnd(-.25,.25);const s=rnd(.95,1.2);
      (LV.inst.hedge=LV.inst.hedge||[]).push(new THREE.Matrix4().compose(new V3(x,H(x,z)-.1,z),new THREE.Quaternion().setFromAxisAngle(UP,ry+rnd(-.25,.25)+(Math.random()<.5?Math.PI:0)),new V3(s,s*rnd(.95,1.2),s)));}};
  // --- houses -> farmhouse / barn / ruins / Belgian townhouse with walkable interiors ---
  const house0=B.house;let hc=0;
  B.house=(x,z,w,d,o={})=>{const key=o.ruined?(hc++%2?'ruinB':'ruinA'):(CUR===7||CUR===8)?'belgian':o.flat?'barn':'farmhouse';if(!AS.has(key)||(LV.def&&LV.def.procHouses))return house0(x,z,w,d,o);
    const M=AS.MODELS[key];const c0=coll.length;const g=house0(x,z,w,d,o);hide(g);unstat(g);coll.length=c0;
    const s=clamp(Math.min(w/M.size.x,d/M.size.z)*1.06,.72,1.3);let gy=-1e9,ga=0;for(const [ax,az] of [[0,0],[-.45,-.45],[.45,-.45],[-.45,.45],[.45,.45]]){const h=H(x+ax*w,z+az*d);gy=Math.max(gy,h);ga+=h/5;}put(key,x,(gy+ga)/2-.02,z,o.rot||0,s,{center:true,mesh:true});
    if(o.ruined&&AS.has('rubble')&&Math.random()<.7)put('rubble',x+rnd(-w/2,w/2),H(x,z),z+rnd(-d/2,d/2),rnd(0,6),rnd(.9,1.4));return g;};
  // --- church: real nave + bell tower (sniper balcony) ---
  const church0=B.church;
  B.church=(x,z)=>{if(!AS.has('church'))return church0(x,z);const g=put('church',x,H(x,z)-.18,z-4,0,1,{center:true,mesh:true});LV.church=g;
    const t=AS.node(g,'BellTower');if(t){const b=new THREE.Box3().setFromObject(t);LV.tower=b;}return g;};
  // --- city blocks -> Parisian apartment facades ---
  const block0=B.block;
  B.block=(x,z,w,d,h,mat)=>{if(!AS.has('paris'))return block0(x,z,w,d,h,mat);const n0=root.children.length;const r=block0(x,z,w,d,h,mat);for(const o of root.children.slice(n0)){o.visible=false;o.castShadow=false;}
    const M=AS.MODELS.paris;const front=x>0?-1:1;const ry=front>0?Math.PI/2:-Math.PI/2;const along=d,deep=w;const n=Math.max(1,Math.round(along/M.size.x));const sx=along/(n*M.size.x),sz=deep/M.size.z,sy=clamp((sx+sz)/2*(h<11?.62:.82),.5,1.1);
    for(let i=0;i<n;i++){const zz=z-along/2+(i+.5)*along/n;put('paris',x,H(x,zz)-.1,zz,ry,[sx,sy,sz],{center:true,stat:false});}return r;};
  // --- vehicles ---
  const truck0=B.truck;let tc=0;
  B.truck=(x,z,ry=0)=>{const key=(CUR===5||CUR===9)&&tc%2===1&&AS.has('halftrack')?'halftrack':CUR===10&&tc%2===1&&AS.has('kubel')?'kubel':'opel';tc++;if(!AS.has(key))return truck0(x,z,ry);return put(key,x,H(x,z)-.03,z,ry,1,{box:.15});};
  const train0=B.traincar;
  B.traincar=(x,z,len=12,loco=false)=>{const key=loco?'loco':'freight';if(!AS.has(key))return train0(x,z,len,loco);const M=AS.MODELS[key];return put(key,x,H(x,z),z,0,loco?1:[1,1,len/M.size.z],{center:true,box:.1});};
  const atgun0=B.atgun;
  B.atgun=(x,z,ry=0)=>{const key=CUR===4&&AS.has('flak')?'flak':'pak';if(!AS.has(key))return atgun0(x,z,ry);return put(key,x,H(x,z)-.02,z,ry,1,{box:.4});};
  // --- props ---
  const lamp0=B.lamp;
  B.lamp=(x,z,light=true)=>{if(!AS.has('lamp'))return lamp0(x,z,light);const n0=root.children.length;lamp0(x,z,light);for(const o of root.children.slice(n0))if(o.isMesh){o.visible=false;o.castShadow=false;}put('lamp',x,H(x,z),z,rnd(0,6.28),.9,{box:.25});};
  const crates0=B.crates;
  B.crates=(x,z,n=3)=>{if(!AS.has('crates'))return crates0(x,z,n);put('crates',x,H(x,z),z,rnd(0,6.28),1.15,{box:true});if(n>3&&AS.has('ammo'))put('ammo',x+rnd(-2,2),H(x,z),z+rnd(1.2,2),rnd(0,6.28),1.2,{});};
  const barrel0=B.barrel;
  B.barrel=(x,z,fire)=>{if(!AS.has('drum'))return barrel0(x,z,fire);const n0=root.children.length;barrel0(x,z,fire);for(const o of root.children.slice(n0))if(o.isMesh){o.visible=false;o.castShadow=false;}put('drum',x,H(x,z),z,rnd(0,6.28),1.05,{stat:false});};
  {const mkD=(fn,kind,hp)=>(...a)=>{const r0=root.children.length,c0=coll.length,s0=stat.length;const ret=fn(...a);const d={kind,objs:root.children.slice(r0),cols:coll.slice(c0),stat:stat.slice(s0),x:a[0],z:a[1],hp,dead:false};if(d.objs.length){for(const o of d.objs)o.userData.destr=d;LV.destr.push(d);}return ret;};
    const put0=B.put;const PK={ammo:['crate',50],drum:['barrel',30],crates:['crate',70]};B.put=(key,x,y,z,...rest)=>{const k=PK[key];if(!k)return put0(key,x,y,z,...rest);return mkD((qx,qz,qy,...q)=>put0(key,qx,qy,qz,...q),k[0],k[1])(x,z,y,...rest);};B.sandbags=mkD(B.sandbags,'sandbag',140);B.crates=mkD(B.crates,'crate',60);B.barrel=mkD(B.barrel,'barrel',30);B.wire=mkD(B.wire,'wire',1);}
  const rock0=B.rock;
  B.rock=(x,z,s=4)=>{const key=(CUR===7||CUR===10)&&AS.has('rockSnow')?'rockSnow':'rock';if(!AS.has(key))return rock0(x,z,s);const m=rock0(x,z,s);m.visible=false;m.castShadow=false;
    const cm0=LV.colMeshes.length;const g=put(key,x,H(x,z)-s*.18,z,rnd(0,6.28),[s*1.05,s*rnd(.75,1.05),s*1.05],{stat:false,mesh:true});
    if(LV.colMeshes.length>cm0){LV.colMeshes[LV.colMeshes.length-1].userData.rock=1;coll[coll.length-1].rock=1;const i=stat.indexOf(m);if(i>=0)stat.splice(i,1);}return m;};
  const item0=B.item;
  B.item=(x,z)=>skinItem(item0(x,z));
  const bridge0=B.bridge;
  B.bridge=(x,z0,z1,w,y)=>{if(!AS.has('bridge'))return bridge0(x,z0,z1,w,y);const n0=root.children.length;bridge0(x,z0,z1,w,y);for(const o of root.children.slice(n0))if(o.isMesh){o.visible=false;o.castShadow=false;}
    const M=AS.MODELS.bridge;const L=Math.abs(z1-z0),n=Math.max(1,Math.round(L/M.size.z)),sz=L/(n*M.size.z),sx=(w+1.2)/M.size.x;
    for(let i=0;i<n;i++){const zz=Math.min(z0,z1)+(i+.5)*L/n;put('bridge',x,y-3*1,zz,0,[sx,1,sz],{mesh:true,walk:false});}
    if(AS.has('bridgeTower'))for(const zz of[z0,z1]){put('bridgeTower',x,y-3,zz+(zz>0?3:-3),zz>0?0:Math.PI,[(w+5)/12,1,1],{mesh:true,walk:false});}};
}
function skinItem(g){const key=CUR===8?'chute':CUR===6||CUR===10?'docs':'ammo';if(AS.has(key)){g.children.forEach(c=>c.visible=false);const m=AS.clone(key);m.scale.setScalar(key==='chute'?1:1.3);m.position.y=key==='chute'?-.9:-.45;g.add(m);}return g;}

// ---- eye adaptation: step inside a building and exposure slowly opens up; step out and bright daylight blooms back ----
const FILL=new THREE.AmbientLight(0xe0d6c4,0);scene.add(FILL);
const EYE={k:1,t:0,inside:0},_ed=new V3(),EYED=[[0,1,0],[.6,.8,0],[-.6,.8,0],[0,.8,.6],[0,.8,-.6],[1,.12,0],[-1,.12,0],[0,.12,1],[0,.12,-1]];
function updEye(dt){if(!LV||!LV.colMeshes||!LV.colMeshes.length||(ENV[ENV_CUR]&&ENV[ENV_CUR].inside)){if(EYE.k!==1){EYE.k=1;renderer.toneMappingExposure=EXPO_BASE;FILL.intensity=0;}return;}
  EYE.t-=dt;if(EYE.t<=0){EYE.t=.15;const c=camera.position;const L=nearCols(c.x,c.y,c.z,6);let b=0;if(L.length)for(const d of EYED){_rc.set(c,_ed.set(d[0],d[1],d[2]).normalize());_rc.far=16;if(_rc.intersectObjects(L,false).length)b++;}EYE.inside=b/EYED.length;}
  const tgt=1+Math.pow(EYE.inside,1.3)*1.2;EYE.k+=(tgt-EYE.k)*Math.min(1,dt*(tgt>EYE.k?.7:1.8));renderer.toneMappingExposure=EXPO_BASE*EYE.k;FILL.intensity=(EYE.k-1)*1.1*hemi.intensity;}
// ---- clutter: debris, crates and drums gathered along building walls ----
function clutter(B,n){if(!LV.noGrass||!LV.noGrass.length)return;const keys=[];if([3,4,5,9].includes(CUR))keys.push('rubble','rubble');keys.push('crates','drum','ammo');if(CUR>=3)keys.push('rubble');
  let placed=0,tries=0;while(placed<n&&tries<n*8){tries++;const r=LV.noGrass[(Math.random()*LV.noGrass.length)|0];const side=(Math.random()*4)|0;const off=rnd(.9,2.2);
    let x,z;if(side<2){x=rnd(r[0],r[1]);z=side?r[3]+off:r[2]-off;}else{z=rnd(r[2],r[3]);x=side===2?r[1]+off:r[0]-off;}
    if(!pointFreeRaw(x,z))continue;const k=keys[(Math.random()*keys.length)|0];if(!AS.has(k))continue;B.put(k,x,H(x,z),z,rnd(0,6.28),k==='rubble'?rnd(.8,1.5):k==='ammo'?1.2:1,{stat:k!=='rubble',box:k==='crates'?true:false});placed++;}}
// extra set dressing per mission (vehicles, props, nests, searchlights)
const TOWERS={2:[[-16,40,0]],5:[[14,44,2.2]],6:[[16,30,0]]};
const DECOR={
  2:B=>{B.put('jeep',7,H(7,80),78,.5,1,{box:.1});B.put('sherman',-9,H(-9,76),74,.15,1,{box:.2});B.put('radio',2,H(2,-70)+.05,-70.5,0,1,{});for(const x of[-20,26])B.put('mgNest',x,H(x,35.2)-.05,35.2,Math.PI,1,{mesh:true});B.put('ammo',-12,H(-12,36),35.6,.3,1.2,{});},
  3:B=>{for(const [x,z,r] of [[-6,58,.4],[5,38,-2.6],[-4,-2,1.2]])B.put('wreck',x,H(x,z),z,r,1,{box:.1});for(const [x,z] of [[-8,64],[8,22],[-9,-8]])B.put('cafe',x,H(x,z),z,rnd(0,6),1,{});for(const [x,z] of [[9,48],[-10,30],[2,-14],[-14,-36]])B.put('rubble',x,H(x,z),z,rnd(0,6),rnd(1,1.6),{});B.put('kubel',4,H(4,6),6,1.4,1,{box:.1});},
  4:B=>{B.put('halftrack',-12,H(-12,-6),-6,.9,1,{box:.15});for(let i=0;i<8;i++){const x=rnd(-40,40),z=rnd(-60,60);B.put('rubble',x,H(x,z),z,rnd(0,6),rnd(1,1.8),{});}},
  5:B=>{B.put('sherman',-4,H(-4,74),74,.1,1,{box:.2});B.put('jeep',8,H(8,78),78,-.4,1,{box:.1});B.put('ammo',-5,H(-5,41),41,0,1.2,{});B.put('radio',3,H(3,43),43,0,1,{});},
  6:B=>{B.put('radio',-2,H(-2,-90)+.05,-89,0,1,{});B.put('ammo',-8,H(-8,-81),-81,.3,1.2,{});B.put('drum',7,H(7,-84),-84,0,1,{});},
  7:B=>{B.put('kubel',-14,H(-14,30),30,2.4,1,{box:.1});B.put('halftrack',18,H(18,-30),-30,.4,1,{box:.15});for(const [x,z] of [[16,-48],[26,-50],[20,-58]])B.put('ammo',x+1,H(x+1,z),z+1.3,rnd(0,6),1.2,{});},
  8:B=>{B.put('jeep',-6,H(-6,22),22,.8,1,{box:.1});B.put('sherman',14,H(14,26),26,2.6,1,{box:.2});},
  9:B=>{B.put('flak',-18,H(-18,-48),-48,Math.PI,1,{box:.4});B.put('halftrack',4,H(4,-70),-70,.2,1,{box:.15});B.put('sherman',-4,H(-4,70),70,.2,1,{box:.2});B.put('loco',-30,H(-30,-75),-75,0,1,{center:true,box:.1});},
  10:B=>{for(const x of[-22,22])B.put('searchlight',x,H(x,-36),-36,x<0?.5:-.5,1.1,{box:.2});if(LV.cell)B.put('cellDoor',LV.cell[0],0,LV.cell[1]+2,0,1,{box:.05});B.put('mapTable',-46,0,-96,0,1,{box:.1});B.put('radio',-40,0,-98.6,0,1,{});B.put('docs',-46,1.42,-96,0,1,{});}};

// ================= ARMOUR: hostile tanks that track, fire and can be destroyed =================
// def.tanks=[{oi,key,at:[x,z],ry,hp}] spawn when that objective starts
function spawnTank(t){const key=AS.has(t.key)?t.key:AS.has('panzer')?'panzer':null;if(!key||!LV)return null;const [x,z]=t.at;const g=AS.clone(key);g.position.set(x,H(x,z)-.05,z);g.rotation.y=t.ry||0;LV.root.add(g);g.updateMatrixWorld(true);
  g.traverse(o=>{if(o.isMesh){o.material=o.material.clone();statics.push(o);}});const b=new THREE.Box3().setFromObject(g);const c={minx:b.min.x+.2,maxx:b.max.x-.2,minz:b.min.z+.2,maxz:b.max.z-.2,miny:b.min.y,maxy:b.max.y};colliders.push(c);
  const T={g,key,turret:AS.node(g,'Turret'),gun:AS.node(g,'Gun'),hp:(t.hp||(key==='tiger'?4:3))*(1+(MD()-1)*.35),alive:true,cool:rnd(5,8),aim:0,col:c,warned:false};T.maxhp=T.hp;LV.tanks.push(T);rebuildHit();
  feed('<b>⚠ ENEMY ARMOR</b> ▸ '+(key==='tiger'?'Tiger I':'Panzer IV'));return T;}
function tankMuzzle(T){const p=new V3(0,0,3.2);if(T.gun){T.gun.updateMatrixWorld(true);const gb=new THREE.Box3().setFromObject(T.gun);const gc=gb.getCenter(new V3());const yaw=T.g.rotation.y+(T.turret?T.turret.rotation.y:0);return gc.add(new V3(Math.sin(yaw)*2.4,.05,Math.cos(yaw)*2.4));}return T.g.localToWorld(p);}
// tanks added to missions (spawn with the objective index)
const TANKS={2:[{oi:0,key:'sherman',ally:true,at:[25,74],ry:Math.PI,path:[[25,47]]},{oi:4,key:'panzer',at:[-24,-125],ry:0,path:[[-16,-104],[-10,-95]],speed:1.8}],
  4:[{oi:0,key:'sherman',ally:true,at:[6,84],ry:Math.PI,path:[[6,52],[4,24]]},{oi:2,key:'panzer',at:[-8,-94],ry:0,path:[[-8,-72],[-6,-54]],speed:1.8},{oi:2,key:'panzer',at:[30,-92],ry:-.3}],
  5:[{oi:0,key:'sherman',ally:true,at:[10,84],ry:Math.PI,path:[[10,60]]},{oi:3,key:'panzer',at:[-50,-112],ry:0,path:[[-44,-90]],speed:1.6}],
  7:[{oi:0,key:'tiger',at:[-36,28],ry:1.9},{oi:3,key:'tiger',at:[46,-104],ry:-.4,path:[[38,-86],[32,-76]],speed:1.5}],
  8:[{oi:0,key:'sherman',ally:true,at:[9,10],ry:Math.PI},{oi:3,key:'panzer',at:[2,-84],ry:0,path:[[2,-56],[2,-34]],speed:1.7},{oi:3,key:'panzer',at:[-70,30],ry:1.6}],
  9:[{oi:0,key:'sherman',ally:true,at:[-8,84],ry:Math.PI,path:[[-8,58]]}],
  10:[{oi:0,key:'panzer',at:[22,-30],ry:-.9}]};
// heroes: Nightjar fights beside you (cannot die); Kessler gets his own model
function spawnNightjar(x,z){if(!CHAR.nightjar||!LV)return null;if(LV.nj&&LV.nj.alive)return LV.nj;const a=spawnAlly(x,z,x,z,0,false,{model:'nightjar',wid:'m1911'});a.hero=true;a.name='NIGHTJAR';LV.nj=a;return a;}

// ---------- the nine new missions ----------
const LEVELS={};
const riverH=(x,z)=>{const d=Math.abs(z);const bank=d<26?-4+(d/26)*2:d<32?-2+(d-26)/6*5:3+nz(x,z,.25);return bank;};
const riverCol=(x,z,y)=>y<-1?0x3b3a33:y<2.6?0x6b6250:0x5a6438;
LEVELS[2]={title:'HEDGEROW HELL',op:'OPERATION OVERLORD',place:'Bocage country, Normandy',date:'June 12, 1944 — 14:10',env:'day',grass:12240,artillery:false,
  brief:['Six days after D-Day, the advance has stalled in the bocage — a maze of ancient hedgerows, each one a natural fortress.','A Resistance radio operator, code-named Nightjar, has asked for an American unit at a farmhouse south of Saint-Lô. She says she has information worth dying for.','Break through the hedgerows, reach the farm, and keep her alive.'],
  H:(x,z)=>nz(x,z,.9),col:(x,z,y)=>y>1.5?0x55663a:0x4c5a32,start:[0,85,0],
  build(B){B.hedge(-110,40,110,40,[110-20,110+25]);B.hedge(-110,0,110,0,[110+5]);B.hedge(-110,-40,110,-40,[110-30,110+30]);B.hedge(-60,90,-60,-100);B.hedge(60,90,60,-100);
    B.house(0,-75,12,9,{floors:2,backDoor:true});B.house(-22,-80,8,6,{mat:cmat().stone});B.house(20,-72,7,10,{mat:cmat().stone,flat:true});B.truck(10,-60,.4);B.crates(-8,-62,4);B.sandbags(-20,36,7);B.sandbags(26,36,7);B.barrel(-5,-58,true);
    B.forest(26,-110,-130,110,-95,'oak');B.forest(12,-100,60,-65,100,'oak');B.forest(12,65,60,100,100,'oak');for(let i=0;i<5;i++)B.tree(rnd(-50,50),rnd(-30,-10),'oak');},
  objectives:[
    {type:'clear',text:'Break through the first hedgerow',spawn:[{g:'f1',type:'mg',wid:'mg42',at:[[-20,36.5],[26,36.5]]},{g:'f1',at:[[-35,37],[0,37],[12,38],[40,36]],trench:true}],
      lines:[['LT. HAYES (radio)','Kane, these hedgerows are death traps. Every field is a fortress.','h2_1'],['SGT. MILLER','Stay off the open ground! Hug the hedges!','m2_1']]},
    {type:'clear',text:'Push through the second field',checkpoint:true,spawn:[{g:'f2',at:[[-30,-3],[-10,-2],[5,-3],[22,-2],[38,-3],[0,-20],[-25,-25]],trench:true}],lines:[['PVT. RUIZ','Krauts behind the next hedge!','r2_1']]},
    {type:'reach',text:'Reach the farmhouse',pos:[0,-66],r:6,checkpoint:true,spawn:[{g:'f3',at:[[-20,-45],[20,-48],[0,-52]]}],lines:[['LT. HAYES (radio)','Your contact is at that farm. Code name Nightjar.','h2_2']]},
    {type:'talk',lines:[['NIGHTJAR (radio)','Sergeant Kane. They told me you would come.','n2_1',3.4],['KANE','Nightjar? Where are you?','k2_1',2.4],['NIGHTJAR (radio)','Watching you. The Germans are coming back for this house. Hold it, or we both die here.','n2_2',4.6]]},
    {type:'defend',text:'Hold the farmhouse',pos:[0,-70],checkpoint:true,waves:[{n:6,from:[[-50,-110],[0,-115],[50,-110]]},{n:7,from:[[-70,-60],[-70,-90]]},{n:8,from:[[70,-60],[70,-95],[0,-115]],smg:true}]}
  ],
  outro:[['NIGHTJAR (radio)','You fight well, Americans. Come to Paris. I will show you what they are hiding.','n2_3',4.4],['KANE','Hiding what?','k2_2',2],['NIGHTJAR (radio)','Not on the radio, Sergeant. Paris.','n2_4',3]]};

LEVELS[3]={title:'GHOSTS OF PARIS',op:'THE LIBERATION OF PARIS',place:'Rail yards, northern Paris',date:'August 19, 1944 — 23:40',env:'night',grass:0,artillery:false,
  brief:['Paris is rising. The Resistance is fighting in the streets, and the Germans are pulling out everything they can by rail.','Nightjar has located supply trains loaded with crates stamped with a single word: Götterdämmerung.','Move through the city with her network, reach the rail yard, and burn those trains.'],
  H:(x,z)=>0,col:()=>0x4a4742,ground:'cobble',start:[0,85,0],
  build(B){const C=cmat();for(const sx of[-1,1])for(let k=0;k<6;k++){const z=70-k*22;if(z<-20)continue;B.block(sx*16,z,12,16,rnd(10,16),k%2?C.plasterDark:C.plaster);if(k%2===0)B.lamp(sx*8,z+8);}
    B.block(-40,40,14,30,14,C.brick);B.block(40,30,14,30,12,C.plasterDark);B.truck(-5,50,.2);B.crates(6,30,4);B.barrel(-6,20,true);B.sandbags(0,12,7);
    for(const x of[-25,-10,10,25])B.rails(x,-20,-110);B.traincar(-25,-55,12,true);B.traincar(-25,-70,12);B.traincar(-25,-84,12);B.traincar(10,-70,12,true);B.traincar(10,-86,12);B.traincar(25,-50,12);
    B.block(-55,-60,16,40,9,C.brick);B.block(55,-70,16,30,9,C.brick);for(const z of[-40,-80])B.lamp(0,z);B.lamp(40,-12);B.crates(-5,-45,4);B.crates(18,-40,3);B.barrel(30,-30,true);},
  objectives:[
    {type:'reach',text:'Follow Nightjar\'s route to the rail yard',pos:[0,30],r:6,lines:[['NIGHTJAR (radio)','Stay in the shadows. Patrols pass every block.','n3_1',3.4]]},
    {type:'clear',text:'Eliminate the patrol at the barricade',spawn:[{g:'p1',at:[[-3,9],[3,9],[8,6],[-8,5],[0,-2]],trench:true}],lines:[['KANE','Barricade ahead. We go through it.','k3_1',2.6]]},
    {type:'reach',text:'Enter the rail yard',pos:[-2,-30],r:6,checkpoint:true},
    {type:'plant',text:'Plant charges on the supply trains',targets:[[-25,-46],[10,-61]],fuse:5,spawn:[{g:'y1',at:[[-15,-60],[0,-75],[20,-55],[-30,-90],[15,-95],[30,-80]]}],lines:[['NIGHTJAR (radio)','Those trains carry the crates. Burn them all.','n3_2',3.2]]},
    {type:'reach',text:'Escape to the rendezvous',pos:[40,-12],r:5,checkpoint:true,spawn:[{g:'y2',at:[[-20,-100],[0,-105],[25,-100],[45,-60],[-45,-40]],target:[0,-40]}],lines:[['KANE','Charges are hot! Go, go!','k3_2',2.2],['NIGHTJAR (radio)','The alley east of the yard. Run!','n3_3',2.8]]}
  ],
  outro:[['NIGHTJAR','Götterdämmerung. The twilight of the gods.','n3_4',3.4],['KANE','A weapon?','k3_3',1.6],['NIGHTJAR','A plan. I do not know yet. But one name is on every crate. Oberst Wolfram Kessler.','n3_5',5]]};

LEVELS[4]={title:'IRON CORRIDOR',op:'THE FALAISE POCKET',place:'Ruined village near Chambois',date:'August 20, 1944 — 19:05',env:'dusk',grass:6120,artillery:true,
  brief:['The German Seventh Army is trapped in the Falaise Pocket. Its last escape route runs through a ruined crossroads village.','Two 88mm anti-tank guns are stopping our armor from closing the gap.','Clear the village, destroy the guns, and hold the crossroads until the tanks arrive.'],
  H:(x,z)=>nz(x,z,.45),col:(x,z,y)=>Math.abs(x)<5||Math.abs(z)<5?0x6b5f4c:0x5b5f3a,start:[0,85,0],
  build(B){const C=cmat();const spots=[[-18,40],[18,45],[-20,18],[20,20],[-30,-8],[30,-6],[-18,-30],[16,-34],[-34,-48],[34,-50],[-12,62],[14,64]];
    spots.forEach(([x,z],i)=>B.house(x,z,rnd(7,10),rnd(7,9),{ruined:i%3!==0,floors:i%4===0?2:1,mat:i%2?C.stone:C.plaster,rot:x<0?Math.PI/2:-Math.PI/2}));
    B.church(-38,-80);B.tank(6,30,.8);B.tank(-6,-55,2.2);B.truck(8,-12,.3);B.crates(-6,6,4);B.sandbags(-8,-4,7);B.sandbags(10,4,7,Math.PI/2);B.barrel(4,-20,true);B.barrel(-25,35,true);
    LV.atguns=[B.atgun(-25,-20,Math.PI),B.atgun(26,-28,Math.PI)];B.forest(20,-110,-110,110,-95,'oak');B.forest(14,-110,-90,-70,90,'oak');B.forest(14,70,-90,110,90,'oak');},
  objectives:[
    {type:'clear',text:'Clear the village outskirts',spawn:[{g:'v1',at:[[-18,35],[18,40],[-20,14],[22,15],[0,25],[-5,48]]}],lines:[['LT. HAYES (radio)','The whole German Seventh Army is trying to squeeze through that village. Slam the door.','h4_1',4.4]]},
    {type:'plant',text:'Destroy the 88mm anti-tank guns',targets:[[-25,-17],[26,-25]],fuse:4,checkpoint:true,spawn:[{g:'v2',at:[[-28,-14],[-20,-25],[30,-24],[22,-33],[0,-30],[-30,-8],[30,-6]]}],lines:[['LT. HAYES (radio)','Our armor can\'t move until those 88s are gone.','h4_2',3.2]]},
    {type:'defend',text:'Hold the crossroads until the tanks arrive',pos:[0,0],checkpoint:true,waves:[{n:7,from:[[-60,-90],[0,-100],[60,-90]]},{n:8,from:[[-95,-20],[95,-25]],smg:true},{n:9,from:[[-50,-100],[50,-100],[0,-105]]}],lines:[['SGT. MILLER','Here they come! Every gun on that road!','m4_1',3]]}
  ],
  outro:[['LT. HAYES (radio)','Armor\'s through. The pocket is closing. Good work, Kane.','h4_3',3.6],['SGT. MILLER','Funny thing, Sarge. Kessler\'s outfit pulled out east before the trap shut.','m4_2',4],['KANE','Like they knew.','k4_1',1.8]]};

LEVELS[5]={title:'BRIDGE AT NIJMEGEN',op:'OPERATION MARKET GARDEN',place:'River Waal, Nijmegen',date:'September 20, 1944 — 15:30',env:'overcast',grass:4080,artillery:true,
  brief:['Market Garden depends on bridges. The great road bridge at Nijmegen must be taken intact.','German engineers have wired it with demolition charges.','Clear the southern approach, cut the charges, and hold the far end against the counterattack.'],
  H:riverH,col:riverCol,start:[0,85,0],
  build(B){const C=cmat();B.water(-.4,-160,-30,160,30);B.bridge(0,32,-32,8,3);for(const [x,z] of [[-20,50],[22,48],[-35,70],[35,72],[-20,-50],[24,-52],[-38,-70],[40,-72]])B.house(x,z,9,8,{floors:2,mat:x<0?C.brick:C.plaster,rot:x<0?Math.PI/2:-Math.PI/2,ruined:Math.random()<.4});
    B.sandbags(-6,40,7);B.sandbags(6,42,7);B.tank(-12,60,.4);B.truck(12,58,-.3);B.sandbags(0,-40,7);B.sandbags(-8,-42,3.5,Math.PI/2);B.crates(8,-44,3);B.wire(-12,38);B.wire(12,38);B.forest(16,-120,-110,120,-90,'oak');B.forest(12,-120,90,120,110,'oak');},
  objectives:[
    {type:'clear',text:'Clear the southern approach',spawn:[{g:'b1',at:[[-6,38],[6,40],[-20,44],[22,42],[0,34],[-30,60]],trench:true}],lines:[['LT. HAYES (radio)','That bridge is the whole operation, Kane. We need it in one piece.','h5_1',3.8]]},
    {type:'interact',text:'Cut the demolition charges',targets:[[2.5,18],[-2.5,0],[2.5,-18]],hold:2,timeLimit:150,checkpoint:true,label:'cut the demolition charge',spawn:[{g:'b2',at:[[-2,-28],[2,-30],[0,-45],[-8,-44]]}],lines:[['LT. HAYES (radio)','Engineers say the bridge is wired. Cut those charges before they blow it!','h5_2',4]]},
    {type:'clear',text:'Take the north end of the bridge',spawn:[{g:'b3',at:[[-20,-46],[24,-48],[0,-55],[-10,-60],[12,-62]]}]},
    {type:'defend',text:'Hold the bridge against the counterattack',pos:[0,-40],checkpoint:true,waves:[{n:7,from:[[-50,-100],[50,-100]]},{n:8,from:[[0,-110],[-70,-60],[70,-60]],smg:true},{n:9,from:[[-40,-105],[40,-105]]}],lines:[['PVT. RUIZ','Panzergrenadiers! Coming down the road!','r5_1',2.8]]}
  ],
  outro:[['LT. HAYES (radio)','The bridge is ours.','h5_3',2],['PVT. RUIZ','For now, right Sarge?','r5_2',2],['KANE','For now.','k5_1',1.4]]};

LEVELS[6]={title:'THE GREEN HELL',op:'BATTLE OF HÜRTGEN FOREST',place:'Hürtgen Forest, Germany',date:'November 16, 1944 — 08:15',env:'rain',weather:'rain',grass:3400,artillery:true,treeBursts:true,
  brief:['The Hürtgen is a dark, freezing pine forest where the trees themselves become weapons — artillery bursts in the canopy and rains splinters down.','A German courier carrying Kessler\'s orders was last seen at a forest command post.','Push through the bunker line and recover those documents.'],
  H:(x,z)=>nz(x,z,1.6),col:(x,z,y)=>Math.abs(x+Math.sin(z*.05)*8)<4?0x3e3628:0x2f3424,start:[0,85,0],
  build(B){const path=(x,z)=>Math.abs(x+Math.sin(z*.05)*8)<6;B.forest(260,-120,-120,120,120,'pine',(x,z)=>path(x,z)||Math.hypot(x+20,z+30)<10||Math.hypot(x-25,z+60)<10||Math.hypot(x,z+85)<14||Math.hypot(x,z-85)<8);
    B.bunker(-20,-30,0);B.bunker(25,-60,0);B.house(0,-90,8,6,{mat:cmat().wood,flat:true});B.sandbags(-6,-80,7);B.sandbags(6,-80,7);B.crates(4,-92,3);B.wire(-15,-20);B.wire(18,-48);for(let i=0;i<10;i++)B.rock(rnd(-60,60),rnd(-100,60),rnd(1,2.5));},
  objectives:[
    {type:'reach',text:'Advance through the forest',pos:[-6,20],r:7,spawn:[{g:'h1',at:[[-15,25],[12,15],[-25,5],[20,0]]}],lines:[['SGT. MILLER','Tree bursts! Don\'t lie flat — hug a trunk!','m6_1',3.2]]},
    {type:'plant',text:'Destroy the bunkers',targets:[[-20,-25],[25,-55]],fuse:4,checkpoint:true,spawn:[{g:'h2',type:'mg',wid:'mg42',at:[[-20,-27],[25,-57]]},{g:'h2',at:[[-28,-35],[-12,-36],[18,-66],[32,-64],[0,-45]]}]},
    {type:'clear',text:'Clear the command post',checkpoint:true,spawn:[{g:'h3',at:[[-6,-82],[6,-82],[0,-95],[-12,-90],[12,-92],[0,-75]],trench:true}]},
    {type:'pickup',text:'Recover the courier\'s documents',pos:[2,-91],label:'take the documents'}
  ],
  outro:[['KANE','Hayes. These are orders signed by Kessler. Operation Götterdämmerung.','k6_1',3.8],['LT. HAYES (radio)','Then it is real. Get those back to headquarters.','h6_1',3.2]]};

LEVELS[7]={title:'FROZEN FOREST',op:'THE BATTLE OF THE BULGE',place:'The Ardennes, Belgium',date:'December 17, 1944 — 06:50',env:'snow',weather:'snow',grass:0,artillery:true,
  brief:['Hitler has thrown everything he has left into a surprise offensive through the Ardennes.','Your company has been overrun. Survivors are scattered through the frozen forest.','Survive the ambush, regroup, and hold the foxhole line until dawn.'],
  H:(x,z)=>nz(x,z,1.1),col:()=>0xe6ebef,snow:true,start:[0,70,0],
  build(B){B.forest(200,-120,-120,120,120,'snowpine',(x,z)=>Math.hypot(x,z-60)<12||Math.hypot(x+30,z+10)<10||Math.hypot(x-20,z+50)<14||Math.abs(x)<4);
    B.foxhole(16,-48);B.foxhole(26,-50);B.foxhole(20,-58);B.truck(-4,50,.6);B.tank(8,62,2);B.crates(-30,-8,3);B.barrel(-28,-12,true);for(let i=0;i<8;i++)B.rock(rnd(-60,60),rnd(-90,60),rnd(1,2));},
  objectives:[
    {type:'survive',text:'Survive the ambush',time:50,pos:[0,60],from:[[-40,20],[40,25],[-50,60],[50,70]],every:5,max:8,lines:[['PVT. RUIZ','Tanks! Krauts everywhere!','r7_1',2.4],['SGT. MILLER','Find cover and hold on!','m7_1',2.2]]},
    {type:'reach',text:'Regroup with the stragglers',pos:[-30,-10],r:6,checkpoint:true,allies:[[-32,-8],[-28,-12],[-30,-14]]},
    {type:'reach',text:'Reach the foxhole line',pos:[20,-50],r:6,spawn:[{g:'s2',at:[[0,-25],[30,-30],[-10,-40]]}]},
    {type:'defend',text:'Hold the line until dawn',pos:[20,-52],checkpoint:true,waves:[{n:6,from:[[-40,-110],[40,-110]]},{n:7,from:[[-70,-60],[0,-115]]},{n:8,from:[[70,-70],[30,-115]],smg:true},{n:9,from:[[-50,-110],[50,-110],[0,-118]]}]},
    {type:'talk',lines:[['NIGHTJAR (radio)','Kane... they found us... Kessler is taking me to the—','n7_1',3.6],['KANE','Nightjar? Nightjar! Come in!','k7_1',2.4]]}
  ],
  outro:[['LT. HAYES (radio)','We have lost contact with her cell. I am sorry, Kane.','h7_1',3.4],['KANE','Then we go and get her.','k7_2',2]]};

LEVELS[8]={title:'SIEGE OF BASTOGNE',op:'THE BATTLE OF THE BULGE',place:'Bastogne, Belgium',date:'December 23, 1944 — 22:30',env:'snowNight',weather:'snow',grass:0,artillery:true,
  brief:['Bastogne is surrounded. Seven roads meet here — whoever holds the town holds the Ardennes.','You are low on ammunition, food and hope. A supply drop is coming in tonight.','Hold the square, recover the drop, and silence the sniper in the church tower.'],
  H:(x,z)=>0,col:()=>0xdfe4ea,snow:true,start:[0,30,0],
  build(B){const C=cmat();const ring=[[-22,22],[22,22],[-22,-22],[22,-22],[-40,0],[40,0],[0,40],[-45,35],[45,-38],[-45,-40]];ring.forEach(([x,z],i)=>B.house(x,z,10,9,{floors:2,mat:i%2?C.stone:C.plaster,rot:Math.abs(x)>Math.abs(z)?(x<0?Math.PI/2:-Math.PI/2):(z<0?0:Math.PI),ruined:i%4===1}));
    B.church(-30,-60);if(!AS.has('church'))B.bx(3,.3,1.6,cmat().stone,-30,12.4,-66.2);B.foxhole(0,0);B.sandbags(-8,8,7);B.sandbags(8,-8,7);B.truck(10,10,.8);B.crates(30,-32,4);B.barrel(-4,4,true);B.barrel(12,-4,true);B.tank(-12,-14,1.1);for(const [x,z] of [[-10,0],[10,0],[0,-12],[0,12]])B.lamp(x*1.6,z*1.6,false);B.forest(30,-120,-120,120,-80,'snowpine');},
  objectives:[
    {type:'defend',text:'Defend the town square',pos:[0,0],waves:[{n:6,from:[[0,-80],[-80,0]]},{n:7,from:[[80,0],[0,80]],smg:true}],lines:[['SGT. MILLER','They have us surrounded, the poor bastards.','m8_1',3]]},
    {type:'pickup',text:'Recover the supply drop',pos:[30,-30],label:'take the supplies',refill:true,checkpoint:true,lines:[['LT. HAYES (radio)','Supply drop is down near the east road. Get those crates!','h8_1',3.4]]},
    {type:'clear',text:'Take out the sniper in the church tower',spawn:[{g:'c1',at:[[-30,-51],[-35,-62],[-25,-62]]},{g:'c1',at:[[-30,-66.2]],y:12.7,hp:120,wid:'kar98k'}],checkpoint:true,lines:[['PVT. RUIZ','Sniper! The church tower!','r8_1',2.2]]},
    {type:'defend',text:'Hold Bastogne',pos:[0,0],checkpoint:true,waves:[{n:8,from:[[-80,-60],[80,-60]]},{n:9,from:[[0,-90],[-90,20],[90,20]],smg:true},{n:10,from:[[-60,80],[60,80],[0,-90]]}]}
  ],
  outro:[['SGT. MILLER','They asked the General to surrender. He sent back one word. Nuts.','m8_2',4],['KANE','Patton is coming. We hold a little longer.','k8_1',2.8]]};

LEVELS[9]={title:'BRIDGE AT REMAGEN',op:'CROSSING THE RHINE',place:'Ludendorff Bridge, Remagen',date:'March 7, 1945 — 15:50',env:'day',grass:6120,artillery:true,
  brief:['The Germans have blown every bridge over the Rhine — except one. The Ludendorff railway bridge at Remagen still stands.','It is wired for demolition and the detonators could fire at any moment.','Rush the bridge, cut the wires, and clear the tunnel on the east bank. Intelligence says Kessler crossed here.'],
  H:riverH,col:riverCol,start:[0,85,0],
  build(B){const C=cmat();B.water(-.4,-160,-30,160,30);B.bridge(0,32,-32,9,3);B.rails(0,30,-30);for(const [x,z] of [[-24,48],[24,50],[-36,66]])B.house(x,z,9,8,{mat:C.stone,rot:Math.PI/2,ruined:true});
    for(let i=0;i<12;i++)B.rock(rnd(-100,100)+(Math.random()<.5?0:0),-rnd(70,110),rnd(5,10));B.bx(14,8,4,C.stone,0,H(0,-58)+4,-60);B.bx(6,5,2,cmat().dark,0,H(0,-58)+2.5,-57.9,0,false);B.sandbags(-6,-42,7);B.sandbags(6,-44,7);B.tank(14,58,-.3);B.truck(-12,56,.4);B.forest(10,-120,90,120,110,'oak');},
  objectives:[
    {type:'clear',text:'Clear the west bank',spawn:[{g:'r1',at:[[-20,44],[22,46],[0,38],[-8,55],[30,60]]}],lines:[['LT. HAYES (radio)','It is still standing. Take it before they blow it!','h9_1',3]]},
    {type:'reach',text:'Rush the bridge',pos:[0,30],r:5},
    {type:'interact',text:'Cut the demolition wires',targets:[[-3,16],[3,0],[-3,-16]],hold:1.6,timeLimit:90,checkpoint:true,label:'cut the wire',spawn:[{g:'r2',at:[[-4,-36],[4,-38],[0,-48]]}],lines:[['KANE','Wires! Cut every wire you see!','k9_1',2.4]]},
    {type:'clear',text:'Clear the railway tunnel',checkpoint:true,spawn:[{g:'r3',at:[[-6,-46],[6,-48],[0,-54],[-3,-56],[3,-55]],trench:true}]}
  ],
  outro:[['LT. HAYES (radio)','We have a bridge across the Rhine. And Kane — Kessler\'s convoy went south. Into the Alps.','h9_2',4.6],['KANE','Nightjar is with him.','k9_2',2]]};

const BASE_MAP=`
##########################
#L....#......L......#...L#
#.....#.............#....#
#.....D......####...D....#
#.....#......#..#...#....#
###D###......#L.#...###D##
#L............D..........#
#........###.........L...#
#........#L#.............#
####D#####.#####D#########
#L.....................L.#
#........................#
###########..#############`;
LEVELS[10]={title:'GÖTTERDÄMMERUNG',op:'TWILIGHT OF THE GODS',place:'Alpine fortress, Bavaria',date:'April 29, 1945 — 04:20',env:'snowNight',weather:'snow',grass:0,artillery:false,final:true,
  brief:['The war is almost over. Kessler is not finished.','His Alpine fortress holds the last of the Götterdämmerung material — and Nightjar.','Breach the gate, find her, and end this.'],
  H:(x,z)=>{const r=z<-48?Math.min(40,(-48-z)*3):0;const s=Math.abs(x)>60?Math.min(30,(Math.abs(x)-60)*2):0;return Math.max(r*(Math.abs(x)<52?0:1),s)+(z>-48?nz(x,z,.4):0);},col:(x,z,y)=>y>2?0x8a8d92:0xdfe4ea,snow:true,start:[0,80,0],
  build(B){const C=cmat();B.forest(60,-120,10,120,120,'snowpine',(x,z)=>Math.abs(x)<10||Math.hypot(x,z-80)<10);for(let i=0;i<30;i++)B.rock(rnd(-120,120),-rnd(50,120),rnd(6,14));
    for(const s of[-1,1])B.bx(40,30,6,C.rock,s*32,15,-50);B.bx(24,26,6,C.rock,0,17,-50);
    B.sandbags(-8,-38,7);B.sandbags(8,-38,7);B.wire(-16,-32);B.wire(16,-32);B.truck(-14,-20,.2);B.truck(12,-14,-.4);B.lamp(-6,-44);B.lamp(6,-44);B.crates(18,-30,4);
    B.gridRooms(BASE_MAP,-52,-100,4,4,C.concrete);LV.cell=[-52+14*4+2,-100+3*4+2];},
  objectives:[
    {type:'clear',text:'Breach the fortress gate',spawn:[{g:'g1',at:[[-8,-40],[8,-40],[-14,-24],[12,-18],[0,-44],[-18,-34]],trench:true}],lines:[['LT. HAYES (radio)','This is it, Kane. End it.','h10_1',2.2]]},
    {type:'reach',text:'Infiltrate the fortress',pos:[-4,-50],r:4,checkpoint:true},
    {type:'clear',text:'Fight through the lower corridors',spawn:[{g:'g2',at:[[-40,-60],[-20,-60],[10,-58],[30,-60],[-30,-72],[20,-70]]}]},
    {type:'interact',text:'Free Nightjar',targets:[[6,-82]],hold:2.5,label:'break the cell lock',checkpoint:true,spawn:[{g:'g3',at:[[-30,-88],[-40,-80],[10,-92]]}]},
    {type:'talk',lines:[['NIGHTJAR','Kane! You came.','n10_1',2],['KANE','Told you I would. Can you walk?','k10_1',2.6],['NIGHTJAR','I can shoot. Give me a gun. Kessler is in the command room.','n10_2',3.6]]},
    {type:'boss',text:'Defeat Oberst Kessler',spawnAt:[-42,-96],hp:1600,guards:[[-36,-90],[-46,-90],[-30,-94]],lines:[['OBERST KESSLER','You are too late, Sergeant. The fire has already been lit.','x10_1',4]]},
    {type:'choice',text:'Kessler is escaping to his plane — but the prisoners below will die if the fortress is destroyed.',options:[['SAVE THE PRISONERS','save'],['CHASE KESSLER','chase']]}
  ],
  outro:[]};
LEVELS[10].endings={
  save:[['KANE','Get them out. All of them.','k10_2',2.4],['NIGHTJAR','You let him go, for strangers.','n10_3',3],['KANE','They are not strangers. They are why we came.','k10_3',3],['LT. HAYES (radio)','Kessler\'s plane is gone. But every prisoner is alive. The war is over, Kane. Come home.','h10_2',5]],
  chase:[['KANE','Nightjar, get the prisoners out! I am going after him!','k10_4',3],['OBERST KESSLER','You cannot stop the twilight, Sergeant!','x10_2',3],['KANE','Watch me.','k10_5',1.4],['LT. HAYES (radio)','Kessler is dead. The fortress is coming down. Kane... we lost some of the prisoners.','h10_3',5]]};
LEVELS[1]={title:'DAWN AT OMAHA',place:'Omaha Beach, Normandy',date:'June 6, 1944'};

// ---------- world switching ----------
function captureM1(){const glob=new Set([camera,sky,CLOUDS,hemi,sun,sun.target,flashLight,muzzleLight,FLARE,grass,...PART.pool,...TRC.pool,...HOLES.map(h=>h),...SHELLS.map(s=>s.m),...(typeof BLOBS!=='undefined'?[BLOBS]:[]),...(typeof MOTES!=='undefined'?[MOTES]:[])]);
  const dyn=new Set([...enemies.map(e=>e.g),...allies.map(a=>a.g),...nades.map(n=>n.m)]);if(pModel)dyn.add(pModel.g);
  M1W={objs:scene.children.filter(o=>!glob.has(o)&&!dyn.has(o)&&!(o.isPoints)),statics:statics.slice(),colliders:colliders.slice(),emitters:emitters.slice()};}
function disposeLevel(){if(!LV)return;scene.remove(LV.root);LV=null;}
function switchWorld(n){if(n===CUR&&(n===1?!LV:LV))return;
  if(n===1){disposeLevel();try{clearScorch();}catch(_){}setWeather(null);setArmsSkin(false);if(M1W){M1W.objs.forEach(o=>o.visible=o.userData._vis!==false);statics.length=0;statics.push(...M1W.statics);colliders.length=0;colliders.push(...M1W.colliders);emitters.length=0;emitters.push(...M1W.emitters);}
    HF=null;CUR=1;try{setArmsTone(null);applySideLines(false);}catch(_){}applyEnv('dawn');buildGrass(QUAL[S.quality].grass);setGroundSet(BASE,['grass','soil','sand','rock'],texCap(1024,512,512),isTouch?4:8);rebuildHit();return;}
  if(CUR===1&&!LV){if(!M1W)captureM1();M1W.objs.forEach(o=>{o.userData._vis=o.visible;o.visible=false;});}
  disposeLevel();const def=LEVELS[n];CUR=n;HF=def.H;setArmsSkin(!!(LV_ASSETS[n]&&LV_ASSETS[n].arms));try{setArmsTone(ARMS_OF[n]||null);applySideLines(def.front==='ind');}catch(_){}
  const root=new THREE.Group();scene.add(root);const st=[],co=[];LV={def,root,statics:st,colliders:co,emit:[],lights:[],oi:-1,destr:[]};clearScorch();
  const terr=terrainMesh(def.H,def.col);if(def.snow){terr.material=GROUND_SNOW;}
  if(GROUND.userData.r0===undefined)GROUND.userData.r0=GROUND.roughness;GROUND.roughness=def.weather==='rain'?.5:GROUND.userData.r0;root.add(terr);const B=makeBuilder(root,st,co);skinBuilder(B,root,st,co);def.build(B);if(DECOR[n])DECOR[n](B);if(TOWERS[n])for(const [x,z,r] of TOWERS[n])tower(B,x,z,r,4);clutter(B,({3:40,4:34,5:20,6:12,7:10,8:26,9:30,10:16})[n]||14);flushLODs();levelDressing(def,root);
  statics.length=0;statics.push(...st);colliders.length=0;colliders.push(...co);emitters.length=0;emitters.push(...LV.emit);
  setGroundSet(BASE,[def.jungle||CUR===5?'jungle':'grass',def.ground==='cobble'?'cobble':'soil',def.snow?'snow':'sand','rock'],texCap(1024,512,512),isTouch?4:8);applyEnv(def.env);setWeather(S.weather!==false?(def.weather||null):null);setTimeout(()=>addHorizonSmoke(def),0);buildGrass(def.grass?Math.min(def.grass,QUAL[S.quality].grass*1.5|0):0);if(grass&&def.snow)grass.visible=false;rebuildHit();}

// ---------- mission runtime ----------
function lvObj(){return LV&&LV.def.objectives[LV.oi];}
function spawnGroup(sp){if(NET.client)return;for(const s of sp||[]){const extra=s.y||s.type==='mg'?0:Math.round((MD()-1)*s.at.length*.45);const at=s.at.concat(Array.from({length:extra},(_,i)=>{const b=s.at[i%s.at.length];return [b[0]+rnd(-5,5),b[1]+rnd(-5,5)];}));for(let [x,z] of at){if(!s.y&&s.type!=='mg'&&(!pointFree(x,z)||colliders.some(c=>x>c.minx&&x<c.maxx&&z>c.minz&&z<c.maxz&&c.maxy-c.miny>1.05&&c.miny<H(x,z)+1&&c.maxy>H(x,z)+1.5))){const isBox=(px,pz)=>!pointFree(px,pz)||colliders.some(c=>px>c.minx-.5&&px<c.maxx+.5&&pz>c.minz-.5&&pz<c.maxz+.5&&c.maxy-c.miny>1.05&&c.miny<H(px,pz)+1&&c.maxy>H(px,pz)+1.5);let ok=null;for(const R of [6,12,18,26])for(let k=0;k<30&&!ok;k++){const px=x+rnd(-R,R),pz=z+rnd(-R,R);if(Math.abs(px)<125&&Math.abs(pz)<125&&!isBox(px,pz))ok=[px,pz];}if(ok)[x,z]=ok;}const e=spawnEnemy(x+(s.y?0:rnd(-.5,.5)),z+(s.y?0:rnd(-.5,.5)),s.type||'rifle',{group:s.g,trench:!!s.trench,wid:s.wid||(s.smg?(Math.random()<.6?'mp40':'stg44'):undefined),hp:s.hp,counts:false,target:s.target?new V3(s.target[0]+rnd(-6,6),0,s.target[1]+rnd(-6,6)):null});if(s.y){e.pos.y=s.y;e.perch=true;if(CUR===8&&LV.tower){const t=LV.tower;const tx=(t.min.x+t.max.x)/2,tz=t.max.z-.9;e.pos.set(tx,H(tx,tz)+12.65,tz);}}}}}
function sayLines(lines){for(const l of lines||[])sayV(l[0],l[1],l[3]||Math.max(2.2,l[1].length/14),l[2]);}
function startLevelObjective(i){LV.oi=i;const o=lvObj();if(!o){levelComplete();return;}o.st={t:0,done:false,wave:-1,planted:[],cut:[],timer:o.timeLimit||0,spawned:0,spT:0};
  if(o.checkpoint)LV.cp={pos:pl.pos.clone(),yaw:pl.yaw,oi:i};
  spawnGroup(o.spawn);if(o.onStart)o.onStart(o);sayLines(o.lines);for(const t of (TANKS[CUR]||[]))if(t.oi===i&&!(LV.tanksSpawned=LV.tanksSpawned||{})[TANKS[CUR].indexOf(t)]){LV.tanksSpawned[TANKS[CUR].indexOf(t)]=1;const T=spawnArmor(t);if(T&&T.ally)setTimeout(()=>callout('armor',30,CL.armor,false,1),2500);}
  {const nj=({2:{oi:3,at:[2,-71]},3:{oi:0,at:[3,80]},10:{oi:4,at:[6,-84]}})[CUR];if(nj&&i>=nj.oi)spawnNightjar(nj.at[0],nj.at[1]);}if(o.allies)o.allies.forEach(([x,z])=>{spawnAlly(x,z,x+rnd(-3,3),z+rnd(-3,3)).post=true;});
  if(o.type==='talk'){o.st.dur=(o.lines||[]).reduce((a,l)=>a+(l[3]||Math.max(2.2,l[1].length/14)),0)+.5;}
  if(o.type==='pickup'){o.st.item=LV.root.children.includes(o._item)?o._item:(o._item=skinItem(makeBuilder(LV.root,[],[]).item(o.pos[0],o.pos[1])));}
  if(o.type==='boss'){const b=spawnEnemy(o.spawnAt[0],o.spawnAt[1],'rifle',{group:'boss',hp:o.hp,wid:CHAR.kessler?'m1911':'mp40',boss:true,name:'OBERST KESSLER',counts:false,model:CHAR.kessler?'kessler':undefined});b.maxhp=b.hp;LV.boss=b;spawnGroup([{g:'boss',at:o.guards,smg:true}]);}
  if(o.type==='choice'){showChoice(o);}
  if(o.type==='defend'||o.type==='survive'){o.st.wave=-1;o.st.gap=2;}
  if(o.text)setObj(o.text+progressText(o));if(o.timeLimit){$('timer').style.display='block';}
  if(i>0&&o.checkpoint)xp('CHECKPOINT');}
function progressText(o){if(o.type==='clear'){const a=enemies.filter(e=>e.group===o.spawn[0].g);const alive=a.filter(e=>e.alive).length;return ` <b>(${a.length-alive}/${a.length})</b>`;}
  if(o.type==='plant')return ` <b>(${o.st?o.st.planted.length:0}/${o.targets.length})</b>`;if(o.type==='interact')return o.targets.length>1?` <b>(${o.st?o.st.cut.length:0}/${o.targets.length})</b>`:'';
  if(o.type==='defend')return o.st&&o.st.wave>=0?` <b>(wave ${Math.min(o.st.wave+1,o.waves.length)}/${o.waves.length})</b>`:'';return '';}
function lvTarget(){const o=lvObj();if(!o||!o.st)return null;const P=(x,z,dy=1.2)=>new V3(x,groundAt(x,z)+dy,z);
  switch(o.type){case 'reach':case 'pickup':case 'defend':case 'survive':return o.pos?P(o.pos[0],o.pos[1]):null;
    case 'clear':{const e=enemies.find(e=>e.alive&&e.group===o.spawn[0].g);return e?e.pos.clone().add(new V3(0,2,0)):null;}
    case 'plant':{const t=o.targets.find((t,i)=>!o.st.planted.includes(i));return t?P(t[0],t[1]):null;}
    case 'interact':{const t=o.targets.find((t,i)=>!o.st.cut.includes(i));return t?P(t[0],t[1],1.2+(t[2]||0)):null;}
    case 'drag':return pl.drag?P(o.to[0],o.to[1]):o.st.npc?P(o.st.npc.x,o.st.npc.z):P(o.at[0],o.at[1]);
    case 'boss':return LV.boss&&LV.boss.alive?LV.boss.pos.clone().add(new V3(0,2.2,0)):null;}return null;}
function holdPrompt(near,label,need,dt,key){const holding=keys['KeyE']||tState.act;$('prompt').style.display=near?'block':'none';$('tAct').style.display=near&&isTouch?'flex':'none';
  $('ptxt').innerHTML=(isTouch?'Hold <kbd>HOLD</kbd> to ':'Hold <kbd>E</kbd> to ')+label;if(near&&holding){pl.plant+=dt;if(Math.floor(pl.plant*4)!==Math.floor((pl.plant-dt)*4))SND.beep();}else pl.plant=Math.max(0,pl.plant-dt*2);
  $('pbar').firstChild.style.width=(pl.plant/need*100)+'%';if(pl.plant>=need){pl.plant=0;$('prompt').style.display='none';$('tAct').style.display='none';return true;}return false;}
function updLevel(dt){const def=LV.def;
  if(def.artillery&&!NET.client){mission.art-=dt;if(mission.art<=0){mission.art=rnd(4,9);let p;for(let k=0;k<8;k++){p=new V3(pl.pos.x+rnd(-45,45),0,pl.pos.z+rnd(-45,45));if(p.distanceTo(pl.pos)>14)break;}p.y=H(p.x,p.z);if(def.treeBursts&&Math.random()<.5)p.y+=rnd(8,12);artQ.push({p,t:1.1,big:Math.random()<.3});SND.whistle(p.distanceTo(pl.pos));}}
  for(let i=artQ.length-1;i>=0;i--){const a=artQ[i];a.t-=dt;if(a.t<=0){explode(a.p,a.big,null);if(a.p.y-H(a.p.x,a.p.z)>4&&a.p.distanceTo(pl.pos)<9)hurt(25,a.p,true);artQ.splice(i,1);}}
  mission.amb=(mission.amb||0)-dt;if(mission.amb<=0){mission.amb=rnd(1,3.5);const d=rnd(150,320);if(Math.random()<.5){const n=(rnd(4,10))|0;for(let k=0;k<n;k++)setTimeout(()=>SND.mg(d),k*rnd(70,95));}else SND.eRifle(d);}
  if(LV.water){const p=LV.water.geometry.attributes.position;}
  if(state!=='play'||BCAM.on)return;if(NET.client){netClientObj(dt);return;}const o=lvObj();if(!o||!o.st||o.st.done)return;o.st.t+=dt;const dist=(x,z)=>Math.hypot(pl.pos.x-x,pl.pos.z-z);
  if(o.timeLimit){o.st.timer-=dt;$('timer').style.display='block';$('timer').textContent=Math.max(0,o.st.timer).toFixed(0)+'s';if(o.st.timer<=0){$('timer').style.display='none';missionFailed('Time ran out.');return;}}
  let done=false;
  switch(o.type){
    case 'reach':done=dist(o.pos[0],o.pos[1])<(o.r||5)||(NET.host&&netAnyNear(o.pos,o.r||5));break;
    case 'talk':done=o.st.t>=o.st.dur;break;
    case 'clear':{const a=enemies.filter(e=>e.group===o.spawn[0].g);done=a.length>0&&a.every(e=>!e.alive);setObjQuiet(o);break;}
    case 'plant':{let near=-1;o.targets.forEach((t,i)=>{if(!o.st.planted.includes(i)&&dist(t[0],t[1])<3.2)near=i;});
      if(holdPrompt(near>=0,'plant explosive charge',2.5,dt)){o.st.planted.push(near);SND.beep();say(HEROU(),'Charge set!',1.6);const t=o.targets[near];setTimeout(()=>{const p=new V3(t[0],H(t[0],t[1])+1,t[1]);explode(p,true,'player');if(dist(t[0],t[1])<8)hurt(150*(1-dist(t[0],t[1])/8),p,true);LV.emit.push({pos:p.clone(),type:'bsmoke',rate:.25,t:0,ttl:1e9});emitters.push(LV.emit[LV.emit.length-1]);stats.score+=250;xp('+250 TARGET DESTROYED');},(o.fuse||4)*1000);setObjQuiet(o);}
      done=o.st.planted.length>=o.targets.length&&o.st.t>(o.st.lastT||0);if(o.st.planted.length>=o.targets.length&&!o.st.lastT)o.st.lastT=o.st.t+(o.fuse||4)+.5;break;}
    case 'interact':{let near=-1;o.targets.forEach((t,i)=>{if(!o.st.cut.includes(i)&&dist(t[0],t[1])<2.8&&(!t[2]||pl.pos.y>H(t[0],t[1])+t[2]-1))near=i;});
      if(holdPrompt(near>=0,o.label||'interact',o.hold||2,dt)){o.st.cut.push(near);SND.click();xp('+100');stats.score+=100;setObjQuiet(o);}done=o.st.cut.length>=o.targets.length;break;}
    case 'pickup':{if(o.st.netDone){if(o.st.item)o.st.item.visible=false;done=true;break;}const near=dist(o.pos[0],o.pos[1])<2.4;if(o.st.item)o.st.item.rotation.y+=dt;if(holdPrompt(near,o.label||'pick up',.8,dt)){if(o.st.item)o.st.item.visible=false;xp(o.refill?'AMMO RESUPPLIED':'DOCUMENTS RECOVERED');if(o.refill){pl.ws.forEach((ws,i)=>ws.res=pl.wdef[i].res);pl.nades=4;pl.hp=100;}done=true;}break;}
    case 'defend':case 'survive':{const alive=enemies.filter(e=>e.alive&&e.group==='w').length;
      if(o.type==='defend'){if(alive===0){o.st.gap-=dt;if(o.st.gap<=0){o.st.wave++;if(o.st.wave>=o.waves.length){done=true;break;}const w=o.waves[o.st.wave];const wn=Math.round(w.n*(1+(MD()-1)*.45));for(let k=0;k<wn;k++){const f=w.from[k%w.from.length];spawnEnemy(f[0]+rnd(-6,6),f[1]+rnd(-4,4),'rifle',{group:'w',counts:false,wid:w.smg&&Math.random()<.6?(Math.random()<.5?'mp40':'stg44'):undefined,target:new V3(o.pos[0]+rnd(-14,14),0,o.pos[1]+rnd(-14,14))});}
          if(o.st.wave>0)xp('WAVE '+(o.st.wave+1));o.st.gap=4;setObjQuiet(o);}}}
      else{o.st.spT-=dt;if(o.st.spT<=0&&alive<o.max){o.st.spT=o.every;const f=o.from[(Math.random()*o.from.length)|0];spawnEnemy(f[0]+rnd(-4,4),f[1]+rnd(-4,4),'rifle',{group:'w',counts:false,target:new V3(o.pos[0]+rnd(-12,12),0,o.pos[1]+rnd(-12,12))});}
        const left=Math.max(0,o.time-o.st.t);$('timer').style.display='block';$('timer').textContent=left.toFixed(0)+'s';if(left<=0){$('timer').style.display='none';done=true;}}break;}
    case 'boss':{const b=LV.boss;$('bossbar').style.display=b&&b.alive?'block':'none';if(b){$('bossbar').firstElementChild.lastChild.style.width=(Math.max(0,b.hp)/b.maxhp*100)+'%';if((!b.alive||b.hp<b.maxhp*.25)&&!o.st.fled){o.st.fled=true;b.alive=false;b.g.visible=false;rebuildHit();say('OBERST KESSLER','This is not over, Sergeant!',2.6);done=true;}}break;}
    case 'drag':done=dragObj(o,dt,dist);break;
    case 'choice':done=!!o.st.pick;break;}
  if(done){o.st.done=true;chGain(10);musSting();if(o.type==='clear'||o.type==='defend'||o.type==='survive')callout('clear',10,CL.clear,false,.9);$('prompt').style.display='none';$('tAct').style.display='none';if(o.type==='boss')$('bossbar').style.display='none';if(o.timeLimit)$('timer').style.display='none';
    if(o.type==='defend'||o.type==='survive'){$('timer').style.display='none';for(const e of enemies)if(e.alive&&e.group==='w'&&e.pos.distanceTo(pl.pos)>40){e.alive=false;e.g.visible=false;}rebuildHit();}
    setTimeout(()=>{if(LV&&LV.oi===LV.def.objectives.indexOf(o)&&(state==='play'))startLevelObjective(LV.oi+1);},o.type==='talk'?100:900);}}
function setObjQuiet(o){$('obj').innerHTML=`<div class="h">OBJECTIVE</div>${o.text}${progressText(o)}`;$('pobj').textContent='Objective: '+o.text;}
function showChoice(o){const el=$('choice');el.querySelector('p').textContent=o.text;el.querySelector('.btns').innerHTML=o.options.map(([t,v])=>`<button class="btn" data-choice="${v}">${t}</button>`).join('');exitLock();show('choice');state='pause';
  el.onclick=e=>{const b=e.target.closest('[data-choice]');if(!b)return;o.st.pick=b.dataset.choice;LV.ending=o.st.pick;hideAll();state='play';document.body.classList.add('play');if(!isTouch)reqLock();};}
function levelIntroCine(def){const s=new V3(def.start[0],0,def.start[1]);s.y=H(s.x,s.z);const a=s.clone().add(new V3(-30,18,30)),b=s.clone().add(new V3(10,6,12)),look=s.clone().add(new V3(0,1,-40));
  return[{dur:6,start:()=>{camera.fov=50;camera.updateProjectionMatrix();levelTitleCard(def);},cam:k=>({p:lp(a,b,ease(k)),l:lp(look.clone().add(new V3(0,10,0)),look,k)}),end:()=>{$('title').style.opacity=0;}},
    {dur:Math.max(3,(def.introLines||[]).length*3),cam:k=>({p:lp(b,s.clone().add(new V3(1.5,2.2,3)),ease(k)),l:look}),subs:(def.introLines||[]).map((l,i)=>[.3+i*3,l[0],l[1],2.9,l[2]])}];}
function levelTitleCard(def){const L=[def.op,def.title,def.hero||'Sgt. Elias Kane — 2nd Ranger Battalion',def.date,def.place];const t=$('title');t.innerHTML=L.map((s,i)=>`<div class="l${i===1?' big':''}"></div>`).join('');t.style.opacity=1;const ls=[...t.children];let li=0,ci=0;
  const tick=()=>{if(!cine||li>=ls.length)return;ls[li].textContent=L[li].slice(0,++ci);if(ci%2)SND.click();if(ci>=L[li].length){li++;ci=0;}setTimeout(tick,38);};setTimeout(tick,400);}
function levelOutroCine(def,lines){const c=pl.pos.clone();return[{dur:Math.max(5,lines.reduce((a,l)=>a+(l[3]||Math.max(2.2,l[1].length/14)),0)+1),start:()=>{camera.fov=50;camera.updateProjectionMatrix();stats.endT=time;},
  cam:k=>{const a=.3+k*.8;return{p:new V3(c.x+Math.sin(a)*9,c.y+3.5+k*2,c.z+Math.cos(a)*9),l:c.clone().add(new V3(0,1.4,0))};},subs:lines.reduce((acc,l)=>{const t=acc.t;acc.list.push([t,l[0],l[1],(l[3]||Math.max(2.2,l[1].length/14)),l[2]]);acc.t+=(l[3]||Math.max(2.2,l[1].length/14));return acc;},{t:.4,list:[]}).list}];}
function startLevel(n){matchReset();chReset();SQ.orders='auto';SQ.mark=null;hideAll();switchWorld(n);clearDynamic();const def=LEVELS[n];mission.phase='level';mission.art=4;
  stats.shots=stats.hits=stats.kills=stats.heads=stats.score=0;pl.deaths=0;LV.cp=null;
  playCine(levelIntroCine(def),()=>{resetPlayer(new V3(def.start[0],0,def.start[1]),def.start[2]||0);if(def.stealth)stealthStart();stats.start=time;LV.cp={pos:pl.pos.clone(),yaw:pl.yaw,oi:0};
    if(!def.stealth)for(let i=0;i<netAiCount();i++)spawnAlly(def.start[0]+rnd(-6,6),def.start[1]+rnd(2,6),def.start[0]+rnd(-10,10),def.start[1]-rnd(8,16),i*.4);
    startLevelObjective(0);enterPlay();});}
function levelComplete(){const def=LV.def;if(def.stealth){if(!LV.alarm){banner('GHOST','Completed without raising the alarm · +1000 XP','gold');chalEv('ghost');giveXP(1000);medal&&medal('ghost',0);}}let lines=def.outro;if(def.endings)lines=def.endings[LV.ending||'save'];
  playCine(levelOutroCine(def,lines),()=>{if(def.final&&def.front==='ind'){PROGRESS.done[CUR]=1;saveProgress();indEnding();}else if(def.final){PROGRESS.done[CUR]=1;saveProgress();chalEv('campaign',[1,2,3,4,5,6,7,8,9,10].filter(n=>PROGRESS.done[n]).length);showCredits();}else missionComplete();});}
function levelRestart(){hideAll();const cp=LV.cp||{pos:new V3(LV.def.start[0],0,LV.def.start[1]),yaw:0,oi:0};
  for(const e of enemies){if(e.alive){e.alive=false;e.g.visible=false;}scene.remove(e.g);}enemies.length=0;rebuildHit();for(const n of nades)scene.remove(n.m);nades.length=0;
  resetPlayer(cp.pos,cp.yaw);pl.alive=true;if(LV.def.stealth){LV.alarm=false;STL.det=0;try{equip(0,'thompson',{muzzle:'supp'});equip(1,'m1911',{muzzle:'supp'});pl.cur=0;}catch(_){}}$('timer').style.display='none';$('bossbar').style.display='none';startLevelObjective(cp.oi);enterPlay();}
function missionFailed(msg){pl.alive=false;state='dead';exitLock();document.body.classList.remove('play');$('dead').querySelector('h1').textContent='MISSION FAILED';$('deadq').textContent=msg;setTimeout(()=>show('dead'),600);}
function showCredits(){state='complete';document.body.classList.remove('play','cine');exitLock();PROGRESS.done[10]=1;saveProgress();show('credits');const r=$('credroll');r.style.animation='none';void r.offsetWidth;r.style.animation='';}
// voiced subtitles: plays audio/<id>.mp3 when present
const VOICE={};function sayV(who,text,dur,id){say(who,text,dur,id);}
let VMAN=null;fetch(BASE+'audio/index.json').then(r=>r.ok?r.json():[]).then(j=>{VMAN=new Set(j);}).catch(()=>{VMAN=new Set();});
function playVoice(id,onLen){if(!id||!A.ctx||!VMAN||!VMAN.has(id))return;const url=BASE+'audio/'+id+'.mp3';
  const play=buf=>{if(!buf)return;if(onLen)onLen(buf.duration);const s=A.ctx.createBufferSource();s.buffer=buf;const g=A.ctx.createGain();g.gain.value=1.4;s.connect(g);g.connect(A.sfx);s.start(A.ctx.currentTime+.05);};
  if(VOICE[id]!==undefined){VOICE[id].then(play);return;}VOICE[id]=fetch(url).then(r=>r.ok?r.arrayBuffer():null).then(b=>b?A.ctx.decodeAudioData(b):null).catch(()=>null);VOICE[id].then(play);}

/* ================= UPGRADE PACK (Build 0.7) =================
   gyro aim · peek/lean · slide · auto-fire · recoil patterns · penetration · bullet drop · muzzle devices
   surface impacts · layered gun audio · enemy awareness (stealth with suppressors) · squad chatter & quick chat
   armour (moving, friendly Shermans, engine audio, burning wrecks) · progression (XP, ranks, weapon levels, camos,
   medals, daily challenges, killstreaks) · Skirmish (bots) and Survival modes                                    */

// ---------- small helpers ----------
const U={capLast:0};
function capSkip(now){if(!S.fpsCap||S.fpsCap==='max')return false;const iv=1000/(+S.fpsCap||60);if(now-U.capLast<iv*.9)return true;U.capLast=now;return false;}
function nearestEnemyTo(p,maxD){let b=null,bd=maxD;for(const e of enemies){if(!e.alive)continue;const d=e.pos.distanceTo(p);if(d<bd){bd=d;b=e;}}return b;}
function freeSpot(x,z,tries=10,r=4){for(let k=0;k<tries;k++){const px=x+(k?rnd(-r,r):0),pz=z+(k?rnd(-r,r):0);if(Math.abs(px)<128&&Math.abs(pz)<128&&pointFree(px,pz))return [px,pz];}return [x,z];}
let PLOUD=-99,LAST_BLAST=null;

// ---------- profile / progression ----------
const RANKS=['Private','Private First Class','Corporal','Sergeant','Staff Sergeant','Technical Sergeant','Master Sergeant','First Sergeant','Sergeant Major','Second Lieutenant','First Lieutenant','Captain','Major','Lieutenant Colonel','Colonel','Brigadier General','Major General','Lieutenant General','General'];
const RANK_ABBR=['PVT','PFC','CPL','SGT','SSG','TSG','MSG','1SG','SGM','2LT','1LT','CPT','MAJ','LTC','COL','BG','MG','LTG','GEN'];
function rankXP(i){return i<=0?0:Math.round(1500*i+400*i*i);}
let PROF={xp:0,wxp:{},camo:{},kills:0,heads:0,medals:{},best:{surv:0,tdm:0},daily:null,missions:0,tanks:0};
try{const p=JSON.parse(localStorage.getItem('ir_profile')||'null');if(p)PROF=Object.assign(PROF,p);}catch(e){}
function saveProf(){try{localStorage.setItem('ir_profile',JSON.stringify(PROF));}catch(e){}}
function rankOf(x){let i=0;while(i<RANKS.length-1&&x>=rankXP(i+1))i++;return i;}
function wLevel(wid){return Math.min(10,Math.floor(Math.sqrt((PROF.wxp[wid]||0)/120)));}
const CAMOS={factory:{name:'Factory',lv:0},olive:{name:'Olive Drab',lv:1,tint:0x8f9b6a},winter:{name:'Winter White',lv:2,white:.55},desert:{name:'Desert Sand',lv:3,tint:0xd8b47c},autumn:{name:'Autumn Brown',lv:5,tint:0xc07a3a},night:{name:'Midnight',lv:7,tint:0x4c5468},gold:{name:'Gold',lv:10,gold:1}};
function applyCamo(g,id){const c=CAMOS[id];if(!c||id==='factory')return;g.traverse(o=>{if(!o.isMesh||!o.material||o.material===VMMATS.skin||o.material===VMMATS.sleeve)return;const m=o.material=o.material.clone();if(!m.color)return;
  if(c.gold){m.color.setHex(0xffcf6a);m.map=null;if('metalness' in m){m.metalness=.7;m.roughness=.3;}if(m.emissive)m.emissive.setHex(0x2a1c00);}else if(c.white)m.color.lerp(new THREE.Color(0xffffff),c.white);else m.color.multiply(new THREE.Color(c.tint)).multiplyScalar(1.45);});}
// muzzle devices + camo on the first-person gun
function gunExtras(g,w){const mz=g.userData.muz;const dev=w.att&&w.att.muzzle;
  if(mz&&dev&&dev!=='none'){const len=dev==='supp'?(w.cls==='pistol'?.13:.19):dev==='comp'?.06:.075,r=dev==='supp'?(w.cls==='pistol'?.016:.021):.015;
    const c=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,14),VMMATS.blued);c.rotation.x=Math.PI/2;c.renderOrder=10;c.position.copy(mz.position).add(new V3(0,0,-len/2+.004));g.add(c);
    if(dev==='comp'){const s=new THREE.Mesh(new THREE.BoxGeometry(r*2.6,.006,len*.7),VMMATS.blued);s.position.copy(c.position).add(new V3(0,r,0));s.renderOrder=10;g.add(s);}
    mz.position.z-=len;}
  applyCamo(g,(PROF.camo||{})[w.id]||'factory');}

// per-match tracking, medals, challenges
let MATCH={xp:0,medals:[],streak:0,kt:[],heads:0,ready:[],chal:[],ranked:-1};
function matchReset(){MATCH={xp:0,medals:[],streak:0,kt:[],heads:0,ready:[],chal:[],ranked:rankOf(PROF.xp)};updStreakBtn();}
function giveXP(n){const r0=rankOf(PROF.xp);PROF.xp+=n;MATCH.xp+=n;const r1=rankOf(PROF.xp);if(r1>r0){banner('PROMOTED',RANKS[r1],'gold');SND.medal&&SND.medal(true);}}
const MEDALS={double:'Double Kill',triple:'Triple Kill',multi:'Multi Kill',long:'Longshot',head3:'Headhunter',streak5:'Bloodthirsty',streak10:'Unstoppable',tank:'Tank Buster',collat:'Collateral',knife:'Silent Blade',ghost:'Ghost',payback:'Payback'};
function medal(id,v=150){MATCH.medals.push(id);PROF.medals[id]=(PROF.medals[id]||0)+1;giveXP(v);banner(MEDALS[id],'+'+v+' XP','medal');SND.medal&&SND.medal();}
const CHAL=[{id:'k',t:'Kill 25 enemies',n:25,ev:'kill'},{id:'h',t:'Get 8 headshots',n:8,ev:'head'},{id:'smg',t:'Kill 12 enemies with a submachine gun',n:12,ev:'k_smg'},{id:'bolt',t:'Kill 6 enemies with a bolt-action rifle',n:6,ev:'k_bolt'},
  {id:'nade',t:'Kill 4 enemies with grenades',n:4,ev:'nade'},{id:'knife',t:'Get 2 knife kills',n:2,ev:'knife'},{id:'tank',t:'Destroy a tank',n:1,ev:'tank'},{id:'mis',t:'Complete any campaign mission',n:1,ev:'mission'},
  {id:'long',t:'Get 3 kills from over 70 m',n:3,ev:'long'},{id:'wave',t:'Reach wave 6 in Survival',n:6,ev:'wave',max:1},{id:'tdm',t:'Win a Skirmish match',n:1,ev:'tdmwin'},{id:'streak',t:'Call in 2 killstreaks',n:2,ev:'streak'},{id:'supp',t:'Get 8 kills with a suppressed weapon',n:8,ev:'k_supp'},{id:'ar',t:'Kill 15 enemies with an assault rifle or LMG',n:15,ev:'k_ar'}];
function todayKey(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
function dailies(){const k=todayKey();if(!PROF.daily||PROF.daily.date!==k){let s=7;for(const ch of k)s=(s*31+ch.charCodeAt(0))>>>0;const pick=[];let g=0;while(pick.length<3&&g++<200){s=(Math.imul(s,1103515245)+12345)>>>0;const id=CHAL[(s>>>8)%CHAL.length].id;if(!pick.includes(id))pick.push(id);}
  PROF.daily={date:k,list:pick.map(id=>({id,p:0,done:false}))};saveProf();}return PROF.daily.list;}
function chalEv(ev,v=1){try{achEv(ev,v);}catch(_){}let ch=false;for(const d of dailies()){if(d.done)continue;const c=CHAL.find(c=>c.id===d.id);if(!c||c.ev!==ev)continue;d.p=c.max?Math.max(d.p,v):d.p+v;ch=true;if(d.p>=c.n){d.p=c.n;d.done=true;MATCH.chal.push(c.t);giveXP(500);banner('CHALLENGE COMPLETE',c.t+' · +500 XP','gold');}}if(ch)saveProf();}
// center-screen banners (queued)
const BQ=[];let bBusy=false;
function banner(t,sub,kind){BQ.push([t,sub,kind]);if(!bBusy)nextBanner();}
function nextBanner(){const it=BQ.shift();const el=$('banner');if(!it||!el){bBusy=false;return;}bBusy=true;el.className='on '+(it[2]||'');el.innerHTML=`<div class="bt">${it[0]}</div>${it[1]?`<div class="bs">${it[1]}</div>`:''}`;setTimeout(()=>{el.className=it[2]||'';setTimeout(nextBanner,260);},1700);}

// kill hook: medals, weapon xp, challenges, killstreaks, squad reactions
function onKillHook(e,head,melee,nade){const w=pl.wdef[pl.cur];const now=time;MATCH.streak++;
  MATCH.kt=MATCH.kt.filter(t=>now-t<3.2);MATCH.kt.push(now);const n=MATCH.kt.length;if(n===2)medal('double',100);else if(n===3)medal('triple',200);else if(n>=4)medal('multi',300);
  if(!melee&&!nade&&w){const d=e.pos.distanceTo(pl.pos);if(d>70){medal('long',150);chalEv('long');}const l0=wLevel(w.id);PROF.wxp[w.id]=(PROF.wxp[w.id]||0)+100+(head?50:0);const l1=wLevel(w.id);
    if(l1>l0){const un=Object.entries(CAMOS).find(([k,c])=>c.lv===l1);banner(w.name+' · LEVEL '+l1,un?'Camo unlocked: '+un[1].name:'Weapon level up','gold');}
    chalEv('k_'+(w.cls==='lmg'?'ar':w.cls));if(w.sup){chalEv('k_supp');if(!e.aware)medal('ghost',100);}}
  if(head){MATCH.heads++;if(MATCH.heads%3===0)medal('head3',150);chalEv('head');}else MATCH.heads=0;
  if(melee){medal('knife',100);chalEv('knife');}if(nade)chalEv('nade');
  chalEv('kill');PROF.kills++;if(head)PROF.heads++;
  if(e.killedKane)medal('payback',100);
  if(MATCH.streak===5)medal('streak5',250);if(MATCH.streak===10)medal('streak10',500);
  streakCheck();
  // squad reaction + nearby enemies notice the body
  if(head)callout('head',7,CL.head,false,.45);else callout('nice',8,CL.nice,false,.3);
  for(const o of enemies){if(o!==e&&o.alive&&o.aware===false&&o.pos.distanceTo(e.pos)<18&&!blocked(o.pos.clone().add(new V3(0,1.5,0)),e.pos.clone().add(new V3(0,.8,0))))wake(o,.9);}}

// ---------- killstreaks ----------
const STREAKS=[{k:4,id:'recon',name:'RECON PLANE'},{k:7,id:'arty',name:'ARTILLERY STRIKE'},{k:11,id:'armor',name:'SHERMAN SUPPORT'}];
function streakCheck(){for(const s of STREAKS)if(MATCH.streak===s.k){MATCH.ready.push(s.id);banner(s.name+' READY',isTouch?'Tap ★ to call it in':'Press X to call it in','gold');updStreakBtn();}}
function updStreakBtn(){const b=$('tStreak'),k=$('ks');const id=MATCH.ready[0];const s=id&&STREAKS.find(s=>s.id===id);
  if(b){b.style.display=s&&isTouch?'flex':'none';b.innerHTML='★<small>'+(s?s.name.split(' ')[0]:'')+'</small>';}
  if(k){const nx=STREAKS.find(s=>s.k>MATCH.streak);k.innerHTML=`<b>${MATCH.streak}</b> STREAK${s?` · <span class="rdy">${s.name} READY${isTouch?'':' [X]'}</span>`:nx?` · next: ${nx.name} (${nx.k})`:''}`;}}
function useStreak(){if(state!=='play'||!pl.alive)return;const id=MATCH.ready.shift();updStreakBtn();if(!id)return;chalEv('streak');
  if(id==='recon')callRecon();else if(id==='arty')callArty();else callArmor();}
const RECON={until:-1};
function callRecon(){RECON.until=time+22;chat('KANE','Recon plane overhead — I can see them all!','cb_recon_0');SND.plane&&SND.plane();xp('RECON PLANE');}
function callArty(){const o=eyePos(),d=camFwd();const r=castShot(o,d,260,statics);let p=r?r.point:o.clone().addScaledVector(d,120);p.y=groundAt(p.x,p.z);
  chat('KANE','Fire mission! Rounds on the way — keep your heads down!','cb_arty_0');xp('ARTILLERY STRIKE');addMarkPing(p);
  for(let i=0;i<9;i++)setTimeout(()=>{if(state!=='play'&&state!=='pause')return;const q=p.clone().add(new V3(rnd(-9,9),0,rnd(-9,9)));q.y=groundAt(q.x,q.z);SND.whistle(q.distanceTo(pl.pos));setTimeout(()=>{if(state==='play'||state==='pause')explode(q,Math.random()<.5,'player');},1050);},2200+i*520);}
function callArmor(){if(!LV||!AS.has('sherman')){callArty();return;}const b=camFwdFlat().multiplyScalar(-14);const [x,z]=freeSpot(pl.pos.x+b.x,pl.pos.z+b.z,14,8);
  const T=spawnArmor({key:'sherman',at:[x,z],ry:pl.yaw+Math.PI,ally:true,follow:true});if(T){chat('KANE','Armor support inbound!','cb_streakArmor_0');callout('armor',30,CL.armor,false,1);xp('SHERMAN SUPPORT');}}

// ---------- squad: names, chatter, quick chat ----------
const SQ={orders:'auto',holdPos:null,coverT:0,ammoT:-99,mark:null,markT:0,cd:{},lastContact:-99,lastCombat:-99,banterT:40,lowT:-99};
const SQ_NAMES=['PVT. RUIZ','CPL. DOYLE','PFC. COHEN','PVT. WEBB','PVT. HALE','PFC. NOVAK'];
const CL={reload:['Reloading!','Changing mags — cover me!','Reloading, keep their heads down!'],cover:['Covering!','Got you, Sarge!',"I've got you covered!"],
  frag:['Frag out!','Grenade out!','Fire in the hole!'],incoming:['Grenade! Move, move!','Potato masher — get clear!','Grenade! Hit the dirt!'],
  nice:['Nice shot, Sarge!','Got him!','Kraut down!',"That's one less!"],head:['Right between the eyes!','Hell of a shot!','Clean headshot!'],
  hurt:["I'm hit!","Agh — I'm hit!"],medic:["Medic! Kane's hit — get down, Sarge!",'Stay down, Sarge — we\'ll cover you!'],
  mandown:['Man down! Man down!','We lost one — keep fighting!'],clear:['Area clear!','Clear! Move up!',"That's the last of them."],
  tank:['Tank! Find cover!','Panzer! Stay away from that gun!'],armor:["Our armor's here! Stay behind the Sherman!",'Sherman coming up — follow the tank!'],
  banter:['Keep your eyes open.','Quiet. Too quiet.',"When this is over, I'm buying the first round.","My feet haven't been dry since Normandy.",'Anybody got a smoke?','I swear these hedges are following me.','Write home tonight, fellas. You never know.','I could eat a whole cow right now.'],
  follow:['On you, Sarge!','Right behind you!','Moving with you!'],hold:['Holding here!','Digging in!',"We'll hold, Sarge!"],attack:['Moving up!',"Let's give 'em hell!",'Advancing!'],
  spotted:['Eyes on him!','I see him!','Got him marked!'],nospot:["Where? I don't see 'em!",'No contact, Sarge.'],ammo:['Here — catch!','Take my spare mags!','Last of my ammo — make it count!'],
  noammo:["I'm running dry too, Sarge!",'Nothing left to give, sorry!'],covering:['Covering fire!','Suppressing!','Keep their heads down!'],
  how:["Fine, Sarge. Just thinking about Ma's apple pie.","Feet are killing me, but I'll live.","Ask me again when we're in Berlin.","Scared stiff, Sarge. Don't tell anyone.","Better now you're here.",'Got a letter from my girl. She says hi.']};
const CLN=new Map(Object.entries(CL).map(([k,v])=>[v,k]));
function squadMate(){const live=allies.filter(a=>a.alive&&!(a.delay>0)&&a.pos.distanceTo(pl.pos)<80);return live.length?live[(Math.random()*live.length)|0]:null;}
function chat(who,text,id){const el=$('chat');if(!el)return;const d=document.createElement('div');d.innerHTML=`<b>${who}:</b> ${text}`;el.appendChild(d);setTimeout(()=>{d.style.opacity=0;setTimeout(()=>d.remove(),450);},3400);while(el.children.length>4)el.firstChild.remove();if(id)playVoice(id);SND.radio&&SND.radio();}
function callout(key,cd,lines,fromKane,prob=1){if(state!=='play')return false;if((SQ.cd[key]||-99)>time)return false;if(Math.random()>prob)return false;const i=(Math.random()*lines.length)|0;const nm=CLN.get(lines);const id=nm&&!isInd()?'cb_'+nm+'_'+i:null;
  if(fromKane){SQ.cd[key]=time+cd;chat(HEROU(),lines[i],id);return true;}const m=squadMate();if(!m)return false;SQ.cd[key]=time+cd;chat(m.name||'PVT. RUIZ',lines[i],id);return true;}
function reply(key,lines,delay=.9,prob=1){setTimeout(()=>callout(key,3,lines,false,prob),delay*1000);}
function clockOf(p){const a=Math.atan2(-(p.x-pl.pos.x),-(p.z-pl.pos.z));let d=((a-pl.yaw)*-1)%(Math.PI*2);if(d<0)d+=Math.PI*2;let h=Math.round(d/(Math.PI/6))%12;return h===0?12:h;}
function contactCallout(e){const h=clockOf(e.pos);const m=squadMate();if(!m)return;SQ.cd.contact=time+10;if(isInd()){const iq=allies.find(a=>a.alive&&a.name==='NAIK IQBAL'&&a.pos.distanceTo(pl.pos)<80);if(iq)chat(iq.name,'Dushman saamne!','ic_contact');else chat(m.name,`Dushman! ${h} baje!`);}else chat(m.name,`Contact! Krauts, ${h} o'clock!`,'cb_contact_'+h);}
function quickChat(q){$('qchat').classList.remove('on');if(state!=='play')return;SND.ui();
  const say2=(t,id)=>chat(HEROU(),t,isInd()?null:id);if(q==='warcry'){warCry();return;}
  if(q==='follow'){say2('On me! Follow me!','cb_q_follow');SQ.orders='follow';allies.forEach(a=>{a.target=null;a.hold=null;});reply('r_follow',CL.follow);}
  else if(q==='hold'){say2('Hold this position!','cb_q_hold');SQ.orders='hold';SQ.holdPos=pl.pos.clone();allies.forEach(a=>{a.target=null;a.hold=null;});reply('r_hold',CL.hold);}
  else if(q==='attack'){say2('Move up! Push them!','cb_q_attack');SQ.orders='attack';allies.forEach(a=>{a.target=null;a.hold=null;});reply('r_attack',CL.attack);}
  else if(q==='spot'){say2('Enemy spotted!','cb_q_spot');const e=pickUnderCrosshair(.22,170);if(e){SQ.mark=e;SQ.markT=time+12;e.spotT=time+12;reply('r_spot',CL.spotted);}else reply('r_nospot',CL.nospot);}
  else if(q==='ammo'){say2('I need ammo!','cb_q_ammo');if(time-SQ.ammoT>45&&squadMate()){SQ.ammoT=time;setTimeout(()=>{pl.ws.forEach((ws,i)=>{const w=pl.wdef[i];ws.res=Math.min(Math.round(w.res*1.5),ws.res+w.mag*2);});pl.nades=Math.min(4,pl.nades+1);xp('+AMMO FROM SQUAD');SND.reload();},900);reply('r_ammo',CL.ammo);}else reply('r_noammo',CL.noammo);}
  else if(q==='cover'){say2('Cover me!','cb_q_cover');SQ.coverT=time+9;reply('r_cover',CL.covering);}
  else if(q==='how'){say2('How you holding up?','cb_q_how');reply('r_how',CL.how,1.1);}}
function pickUnderCrosshair(maxA,maxD){const o=eyePos(),f=camFwd();let best=null,ba=maxA;for(const e of enemies){if(!e.alive)continue;const d=e.pos.clone().add(new V3(0,1.2,0)).sub(o);const L=d.length();if(L>maxD)continue;const a=Math.acos(clamp(d.normalize().dot(f),-1,1));if(a<ba){ba=a;best=e;}}
  if(!best&&LV&&LV.tanks){for(const T of LV.tanks){if(!T.alive||T.ally)continue;const d=T.g.position.clone().sub(o);const a=Math.acos(clamp(d.normalize().dot(f),-1,1));if(a<maxA*1.5){SQ.markTank=T;SQ.markT=time+12;return {pos:T.g.position,tank:T,spotT:0};}}}return best;}
function allyPick(a){if(SQ.mark&&SQ.mark.alive&&SQ.markT>time&&SQ.mark.pos&&SQ.mark.pos.distanceTo(a.pos)<110)return SQ.mark;let b=null,bd=90;for(const e of enemies){if(!e.alive||e.aware===false&&!MODE)continue;const d=e.pos.distanceTo(a.pos);if(d<bd){bd=d;b=e;}}return b;}
function allyKillP(a,tg){let p=.035;if(SQ.coverT>time)p*=1.8;if(tg===SQ.mark)p*=2;if(MODE)p*=1.3;return p;}
function squadEnemyDown(e){if(e===SQ.mark)SQ.mark=null;}
function allyDown(a,by){if(!a.alive)return;a.alive=false;a.deathT=0;a.diedT=time;if(!a.doomed&&!a.hero&&!BRL&&!(MODE&&MODE.kind==='tdm')){a.downed=true;a.downUntil=time+(MODE?11:25);}if(a.s.full)animDie(a.s,Math.random()<.5?'dF':'dB');callout('mandown',6,CL.mandown,false,1);feed(`<b>${by||'Rifleman'}</b> ▸ ${a.name||'Ally'}`);if(MODE)modeKill('de',a);}
function updSquad(dt){if(state!=='play')return;
  for(const a of allies){if(!a.alive||a.delay>0||a.doomed||a.hero)continue;if(a.post&&SQ.orders==='auto')continue;const d=a.pos.distanceTo(pl.pos);
    if(SQ.orders==='hold'&&SQ.holdPos){if(!a.hold)a.hold=SQ.holdPos.clone().add(new V3(rnd(-5,5),0,rnd(-5,5)));if(!a.target&&a.pos.distanceTo(a.hold)>3)a.target=a.hold.clone();continue;}
    if(SQ.orders==='attack'||(MODE&&MODE.kind==='tdm'&&SQ.orders==='auto')){a.atkT=(a.atkT||rnd(0,2))-dt;if(!a.target&&a.atkT<=0){a.atkT=rnd(3,6);const tg=nearestEnemyTo(a.pos,140);if(tg){const dd=tg.pos.distanceTo(a.pos);if(dd>18){const k=rnd(.25,.55);const [x,z]=freeSpot(a.pos.x+(tg.pos.x-a.pos.x)*k,a.pos.z+(tg.pos.z-a.pos.z)*k,6,5);a.target=new V3(x,0,z);}}}if(SQ.orders==='attack'||d<60)continue;}
    if(!a.target&&d>(SQ.orders==='follow'?8:24)){const bk=camFwdFlat().multiplyScalar(-rnd(3,7));const [x,z]=freeSpot(pl.pos.x+bk.x+rnd(-4,4),pl.pos.z+bk.z+rnd(-4,4),6,3);a.target=new V3(x,0,z);}}
  // chatter
  if(pl.hp<35&&pl.alive&&time-SQ.lowT>25){SQ.lowT=time;callout('hurt',20,CL.hurt,true);reply('medic',CL.medic,1);}
  const busy=enemies.some(e=>e.alive&&e.aware&&e.pos.distanceTo(pl.pos)<80);if(busy)SQ.lastCombat=time;
  SQ.banterT-=dt;if(SQ.banterT<=0){SQ.banterT=isInd()?rnd(22,40):rnd(35,60);if(time-SQ.lastCombat>(isInd()?14:25))callout('banter',30,CL.banter,false,isInd()?1:.8);}
  // enemy grenade warning
  for(const n of nades){if(n.enemy&&!n.warned&&n.m.position.distanceTo(pl.pos)<9){n.warned=true;callout('incoming',4,CL.incoming,false,.9);}}}

// ---------- enemy awareness (lets suppressors matter) ----------
function wake(e,delay=0){if(e.aware!==false)return;e.aware=true;e.cool=Math.max(e.cool,delay+rnd(.35,1));if(state==='play'&&time-SQ.lastContact>14){SQ.lastContact=time;contactCallout(e);}}
function updAwareness(dt){if(state!=='play'||!pl.alive)return;const ey=eyePos();const mv=Math.hypot(pl.vel.x,pl.vel.z);
  const vis=(pl.stance===2?20:pl.stance===1?36:56)*(pl.sprint?1.25:mv<.5?.8:1);
  for(const e of enemies){if(!e.alive||e.aware!==false)continue;const d=e.pos.distanceTo(pl.pos);
    if(e.flinch>0||d<(stealthOn()?1.4:4)){wake(e);continue;}if(time-PLOUD<2.5&&d<115){wake(e,.25);continue;}
    e.lookT=(e.lookT??rnd(0,.4))-dt;if(e.lookT<=0){e.lookT=.35;const vr=vis*(e.type==='mg'?1.3:1)*stealthK(e);e.los=d<vr&&stealthFacing(e,d)&&!blocked(e.pos.clone().add(new V3(0,1.5,0)),ey);e.vr=vr;}
    if(e.los){e.spot=(e.spot||0)+dt*Math.max(.25,1.7-d/(e.vr||50)*1.3);if(e.spot>1)wake(e);}else e.spot=Math.max(0,(e.spot||0)-dt*.3);
    e.chainT=(e.chainT||rnd(0,.8))-dt;if(e.chainT<=0){e.chainT=.8;for(const o of enemies){if(o!==e&&o.alive&&o.aware&&time-o.lastFire<2&&o.pos.distanceTo(e.pos)<32){wake(e,.6);break;}}}}}

// ---------- modes: enemies & allies trade fire ----------
function allyTargetFor(e,dist){if(!MODE||!allies.length)return null;let b=null,bd=Math.min(dist*.85,75);for(const a of allies){if(!a.alive||a.delay>0)continue;const d=a.pos.distanceTo(e.pos);if(d<bd){bd=d;b=a;}}return b;}
function enemyShootAlly(e,a,from){e.lastFire=time;e.s.fireT=.4;emit('mflash',from,1);const t=a.pos.clone().add(new V3(rnd(-.6,.6),rnd(.8,1.6),rnd(-.6,.6)));tracer(from,t,0xffd27a);at(from,()=>SND.eRifle(e.pos.distanceTo(pl.pos)));
  if(Math.random()<.32){a.hp=(a.hp??100)-rnd(22,40);if(a.hp<=0)allyDown(a,'Rifleman');}const c=WEAPONS[e.wid].cls;e.cool=c==='bolt'?rnd(2.2,3.4):c==='smg'||c==='ar'?rnd(.5,1):rnd(1.4,2.4);}

// ---------- armour ----------
function spawnArmor(t){const key=AS.has(t.key)?t.key:null;if(!key||!LV)return null;const [x,z]=t.at;const g=AS.clone(key);g.position.set(x,H(x,z)-.05,z);g.rotation.y=t.ry||0;LV.root.add(g);g.updateMatrixWorld(true);
  g.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.castShadow=true;statics.push(o);}});const b=new THREE.Box3().setFromObject(g);const c={minx:b.min.x+.25,maxx:b.max.x-.25,minz:b.min.z+.25,maxz:b.max.z-.25,miny:b.min.y,maxy:b.max.y};colliders.push(c);
  const T={g,key,turret:AS.node(g,'Turret'),gun:AS.node(g,'Gun'),hp:t.hp||(t.ally?7:key==='tiger'?4:3),alive:true,cool:rnd(4,7),aim:0,col:c,warned:!!t.ally,ally:!!t.ally,path:t.path||null,pi:0,speed:t.speed||2.4,follow:!!t.follow,hunt:!!t.hunt,tgtT:0};
  T.hp*=t.ally?1:(1+(MD()-1)*.35);T.maxhp=T.hp;LV.tanks.push(T);rebuildHit();if(!t.ally)feed('<b>⚠ ENEMY ARMOR</b> ▸ '+(key==='tiger'?'Tiger I':'Panzer IV'));else feed('<b>★ FRIENDLY ARMOR</b> ▸ M4 Sherman');return T;}
const TSND=new Set();
function tankAudio(T){if(!A.ctx||T.snd)return;const c=A.ctx;const o=c.createOscillator();o.type='sawtooth';o.frequency.value=30;const n=c.createBufferSource();n.buffer=A.brown;n.loop=true;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=210;const g=c.createGain();g.gain.value=0;
  const og=c.createGain();og.gain.value=.35;o.connect(og);og.connect(f);n.connect(f);f.connect(g);let out=A.sfx;if(S.surround!=='off'){const pn=c.createPanner();pn.panningModel=S.surround==='headphones'?'HRTF':'equalpower';pn.distanceModel='inverse';pn.refDistance=1;pn.rolloffFactor=0;pn.connect(A.sfx);out=pn;T.pn=pn;}g.connect(out);o.start();n.start(0,Math.random()*2);T.snd={o,n,g};TSND.add(T);}
function stopTankAudio(T){if(!T.snd)return;try{T.snd.o.stop();T.snd.n.stop();T.snd.g.disconnect();if(T.pn)T.pn.disconnect();}catch(e){}T.snd=null;TSND.delete(T);}
function moveTank(T,dt){let goal=null;
  if((T.follow||T.hunt)&&state==='play'){const d=T.g.position.distanceTo(pl.pos);if(d>(T.hunt?30:22)){goal=pl.pos;}}
  else if(T.path&&T.pi<T.path.length){const p=T.path[T.pi];goal=new V3(p[0],0,p[1]);if(Math.hypot(goal.x-T.g.position.x,goal.z-T.g.position.z)<3){T.pi++;goal=null;}}
  T.moving=false;if(!goal)return;const g=T.g;const want=Math.atan2(goal.x-g.position.x,goal.z-g.position.z);let df=((want-g.rotation.y+Math.PI*3)%(Math.PI*2))-Math.PI;const tr=.45*dt;g.rotation.y+=clamp(df,-tr,tr);
  if(Math.abs(df)>.6)return;const sp=T.speed*(T.follow?1.3:1)*dt*(1-Math.abs(df)/.8);const nx=g.position.x+Math.sin(g.rotation.y)*sp,nz=g.position.z+Math.cos(g.rotation.y)*sp;
  // stop for the player and other tanks
  if(Math.hypot(nx-pl.pos.x,nz-pl.pos.z)<5.5)return;for(const O of LV.tanks){if(O!==T&&O.g.position.distanceTo(new V3(nx,O.g.position.y,nz))<7.5)return;}
  const dx=nx-g.position.x,dz=nz-g.position.z;g.position.x=nx;g.position.z=nz;g.position.y=lerp(g.position.y,H(nx,nz)-.05,Math.min(1,dt*4));T.col.minx+=dx;T.col.maxx+=dx;T.col.minz+=dz;T.col.maxz+=dz;T.moving=true;
  T.dustT=(T.dustT||0)-dt;if(T.dustT<=0){T.dustT=.18;const bk=new V3(-Math.sin(g.rotation.y)*2.6,.4,-Math.cos(g.rotation.y)*2.6);const side=new V3(Math.cos(g.rotation.y),0,-Math.sin(g.rotation.y));for(const s of[-1.3,1.3])emit(LV.def&&LV.def.snow?'snowp':'tdust',g.position.clone().add(bk).addScaledVector(side,s),1);}}
function tankTarget(T){const gp=T.g.position;
  if(T.ally){if(SQ.markTank&&SQ.markTank.alive&&SQ.markT>time)return{pos:SQ.markTank.g.position.clone().add(new V3(0,1.4,0)),tank:SQ.markTank};let best=null,bd=140;
    for(const E of LV.tanks){if(E.ally||!E.alive)continue;const d=E.g.position.distanceTo(gp);if(d<bd){bd=d;best={pos:E.g.position.clone().add(new V3(0,1.4,0)),tank:E};}}if(best)return best;bd=95;
    for(const e of enemies){if(!e.alive)continue;const d=e.pos.distanceTo(gp);if(d<bd&&e.pos.distanceTo(pl.pos)>10){bd=d;best={pos:e.pos.clone().add(new V3(0,1,0)),enemy:e};}}return best;}
  let best={pos:eyePos(),player:true},bd=gp.distanceTo(pl.pos);for(const F of LV.tanks){if(!F.ally||!F.alive)continue;const d=F.g.position.distanceTo(gp);if(d<bd*.85){bd=d;best={pos:F.g.position.clone().add(new V3(0,1.4,0)),tank:F};}}
  if(MODE)for(const a of allies){if(!a.alive)continue;const d=a.pos.distanceTo(gp);if(d<bd*.7&&d<70){bd=d;best={pos:a.pos.clone().add(new V3(0,1,0)),ally:a};}}return best;}
function updTanks(dt){if(!LV||!LV.tanks)return;for(const T of [...TSND])if(!LV.tanks.includes(T))stopTankAudio(T);
  for(const T of LV.tanks){const gp=T.g.position;const pd=Math.hypot(pl.pos.x-gp.x,pl.pos.z-gp.z);
    if(T.alive){if(!T.snd&&pd<160)tankAudio(T);if(T.snd){const t=A.ctx.currentTime;T.snd.g.gain.setTargetAtTime(clamp(1.6/(1+pd*.05),0,1)*(T.moving?1:.6),t,.25);T.snd.o.frequency.setTargetAtTime(T.moving?44:28,t,.5);if(T.pn){T.pn.positionX?(T.pn.positionX.setValueAtTime(gp.x,t),T.pn.positionY.setValueAtTime(gp.y+1,t),T.pn.positionZ.setValueAtTime(gp.z,t)):T.pn.setPosition(gp.x,gp.y+1,gp.z);}}
      T.exT=(T.exT||0)-dt;if(T.exT<=0){T.exT=T.moving?.22:.6;emit('exh',gp.clone().add(new V3(-Math.sin(T.g.rotation.y)*2.9,1.3,-Math.cos(T.g.rotation.y)*2.9)),1);}}
    else{stopTankAudio(T);continue;}
    if(T.netP){const k=Math.min(1,dt*6);gp.x+=(T.netP.x-gp.x)*k;gp.z+=(T.netP.z-gp.z)*k;gp.y=H(gp.x,gp.z)-.05;T.g.rotation.y=T.netP.ry;if(T.turret)T.turret.rotation.y=T.netP.tur;T.moving=true;continue;}
    if(state==='play'||state==='cine')moveTank(T,dt);
    T.tgtT-=dt;if(T.tgtT<=0||!T.tg||(T.tg.tank&&!T.tg.tank.alive)||(T.tg.enemy&&!T.tg.enemy.alive)||(T.tg.ally&&!T.tg.ally.alive)){T.tgtT=2;T.tg=tankTarget(T);}
    const tg=T.tg;if(!tg){continue;}if(tg.player)tg.pos=eyePos();else if(tg.enemy)tg.pos.copy(tg.enemy.pos).add(new V3(0,1,0));else if(tg.tank)tg.pos.copy(tg.tank.g.position).add(new V3(0,1.4,0));
    const dx=tg.pos.x-gp.x,dz=tg.pos.z-gp.z,dist=Math.hypot(dx,dz);
    const want=Math.atan2(dx,dz)-T.g.rotation.y;const cur=T.turret?T.turret.rotation.y:0;let df=((want-cur+Math.PI*3)%(Math.PI*2))-Math.PI;const rate=(T.key==='tiger'?.32:.45)*dt;df=clamp(df,-rate,rate);if(T.turret)T.turret.rotation.y=cur+df;
    if(T.gun)T.gun.rotation.x=lerp(T.gun.rotation.x,-clamp(Math.atan2(tg.pos.y-gp.y-2.2,dist),-.15,.25),dt*2);
    if(state!=='play'||!pl.alive)continue;
    if(!T.warned&&!T.ally&&pd<120){T.warned=true;if(!callout('tank',20,CL.tank,false,1))sayV('SGT. MILLER','Panzer! Rifles won\'t scratch it — hit it with grenades!',3.2,'m_tank');}
    T.cool-=dt;const aimErr=Math.abs(((want-(T.turret?T.turret.rotation.y:0)+Math.PI*3)%(Math.PI*2))-Math.PI);
    if(T.cool<=0&&dist<150&&aimErr<.12){const from=tankMuzzle(T);if(blocked(from,tg.pos)){T.cool=1.2;continue;}
      T.cool=(T.ally?rnd(5,8):rnd(6.5,9.5)/Math.sqrt(MD()));emit('mflash',from,1);emit('flash',from,1);try{tankFireFx(T,from);}catch(_){}emit('smoke',from,6);emit(LV.def&&LV.def.snow?'snowp':'dirt',T.g.position.clone(),6);at(from,()=>SND.boom(pd*.6));rumble(90,.25);if(S.shake)shake=Math.max(shake,clamp(1-pd/80,0,.6));
      if(tg.player){const spread=clamp(dist*.075,1.6,9)/Math.sqrt(MD())*(pl.stance===2?1.4:1)*(pl.sprint?1.5:1);const p=pl.pos.clone().add(new V3(rnd(-spread,spread),0,rnd(-spread,spread)));p.y=groundAt(p.x,p.z);tracer(from,p,0xffc070);setTimeout(()=>{if(state==='play'||state==='pause')explode(p,true,'enemy');},Math.min(900,dist*4));}
      else{const sp=tg.tank?1.2:2.2;const p=tg.pos.clone().add(new V3(rnd(-sp,sp),0,rnd(-sp,sp)));p.y=Math.max(groundAt(p.x,p.z),p.y-1.2);tracer(from,p,0xffc070);
        setTimeout(()=>{if(state!=='play'&&state!=='pause')return;if(tg.tank){explode(p,true,null);if(Math.random()<.6){tg.tank.hp-=1;if(tg.tank.hp<=0)destroyTank(tg.tank,T.ally?'ally':'enemy');}}
          else if(tg.ally){explode(p,true,null);if(Math.random()<.5)allyDown(tg.ally,T.key==='tiger'?'Tiger I':'Panzer IV');}
          else explode(p,true,'ally');},Math.min(900,dist*4));}}}}
function damageTanks(p,big,owner){if(!LV||!LV.tanks)return;for(const T of LV.tanks){if(!T.alive||T.ally)continue;const d=p.distanceTo(T.g.position);if(d>(big?7:5.5))continue;T.hp-=big?2:1.15*(1-d/7)+.35;if(owner==='player')hitmark(false);
    if(T.hp<=0)destroyTank(T,owner);}}
function destroyTank(T,by){if(!T.alive)return;T.alive=false;const c=T.g.position.clone().add(new V3(0,1.5,0));explode(c,true,null);setTimeout(()=>explode(c.clone().add(new V3(0,1,0)),true,null),350);setTimeout(()=>{emit('fire',c.clone().add(new V3(0,1.2,0)),14);emit('spark',c,16);at(c,()=>SND.boom(c.distanceTo(pl.pos)*.8));},1400);
  T.g.traverse(o=>{if(o.isMesh){o.material.color.multiplyScalar(.26);o.material.roughness=1;}});if(T.turret){T.turret.rotation.z=rnd(-.25,.25);T.turret.rotation.x=rnd(-.12,.12);T.turret.position.y+=.35;}
  LV.emit.push({pos:c.clone().add(new V3(0,1.2,0)),type:'bsmoke',rate:.3,t:0,ttl:1e9},{pos:c.clone(),type:'fire',rate:.07,t:0,ttl:60});emitters.length=0;emitters.push(...LV.emit);stopTankAudio(T);
  const nm=T.ally?'M4 Sherman':T.key==='tiger'?'Tiger I':'Panzer IV';
  if(T.ally){feed(`<b>${by==='enemy'?'Panzer':'?'}</b> ▸ ${nm} <em>(destroyed)</em>`);callout('mandown',5,['We lost the Sherman!','The tank\'s brewing up — get clear!'],false,1);return;}
  if(by==='player'){stats.score+=500;xp('+500 TANK DESTROYED');giveXP(500);medal('tank',300);chalEv('tank');PROF.tanks=(PROF.tanks||0)+1;feed('<b>Kane</b> ▸ '+nm+' <em>(destroyed)</em>');}
  else feed('<b>Sherman</b> ▸ '+nm+' <em>(destroyed)</em>');}
// satchel charge: hold the action button next to an enemy tank
function updSatchel(dt){if(state!=='play'||!LV||!LV.tanks||!pl.alive)return false;let near=null;for(const T of LV.tanks){if(!T.alive||T.ally)continue;if(T.g.position.distanceTo(pl.pos)<5.2){near=T;break;}}
  const o=lvObj&&LV?lvObj():null;const busy=o&&o.st&&!o.st.done&&(o.type==='plant'||o.type==='interact'||o.type==='pickup');if(busy)return false;
  if(!near){if(U.satch){U.satch=false;$('prompt').style.display='none';$('tAct').style.display='none';}return false;}U.satch=true;
  if(holdPrompt(true,'plant a satchel charge on the tank',1.6,dt)){const T=near;SND.beep();chat('KANE','Charge set — get clear!');setTimeout(()=>{if(T.alive){explode(T.g.position.clone().add(new V3(0,1.2,0)),true,'player');T.hp=0;destroyTank(T,'player');}},3000);}return true;}

// ---------- gunplay ----------
const RECOIL={smg:{v:[1,1.1,1.2,1.3,1.3,1.25,1.15,1.1],h:.5,f:.9,p:0},ar:{v:[1,1.15,1.3,1.45,1.45,1.35,1.25],h:.55,f:.7,p:1},lmg:{v:[1,1.2,1.35,1.55,1.6,1.5,1.4],h:.65,f:.5,p:2},rifle:{v:[1,1.05],h:.32,f:2,p:0},bolt:{v:[1],h:.25,f:1,p:0},shotgun:{v:[1],h:.4,f:1,p:0},pistol:{v:[1,1.1],h:.38,f:1.3,p:0}};
function recoilKick(w){const n=pl.burstN=(time-(pl.prevShot||-9)<w.rate*2.2+.08)?(pl.burstN||0)+1:0;pl.prevShot=time;const P=RECOIL[w.cls]||RECOIL.rifle;
  const m=(pl.ads>.5?.55:1)*(pl.stance===2?.5:pl.stance===1?.8:1)*(pl.lean?.9:1);const v=w.recoil*P.v[Math.min(n,P.v.length-1)]*rnd(.9,1.1)*m;const h=w.recoil*P.h*(Math.sin(n*P.f+P.p)*.8+rnd(-.35,.35))*m;
  pl.pitch+=v;pl.yaw+=h;pl.recAcc=(pl.recAcc||0)+v;pl.kick=1;vmShot(w);if(n>=6&&w.auto&&!w.sup){pl.hot=(pl.hot||0)+1;}}
function recoilRecover(dt,w){if(time-pl.lastShot<.11||!pl.recAcc)return;const r=Math.min(pl.recAcc,dt*Math.max(.02,w.recoil)*9);pl.pitch-=r*.65;pl.recAcc-=r;if(pl.recAcc<1e-4)pl.recAcc=0;
  if(pl.hot>0&&!TP&&pl.vm[pl.cur]){pl.hotT=(pl.hotT||0)-dt;if(pl.hotT<=0){pl.hotT=.09;const mw=new V3();pl.vm[pl.cur].userData.muz.getWorldPosition(mw);mw.applyMatrix4(camera.matrixWorld);emit('msmoke',mw,1);pl.hot-=.4;}}}
// one shot (with drop & penetration) — returns kills made
function shootRay(o,d,w,mw,showTracer){let kills=0,dmgK=1;let r=castShot(o,d,350,hitList);
  if(r&&(w.cls==='bolt'||w.scoped)&&r.dist>60){const drop=.5*9.8*Math.pow(r.dist/760,2);const tp=r.point.clone();tp.y-=drop;const d2=tp.sub(o).normalize();const r2=castShot(o,d2,350,hitList);if(r2)r=r2;d=d2;}
  for(let pass=0;pass<2;pass++){const end=r?r.point:o.clone().addScaledVector(d,300);
    if(pass===0&&showTracer&&!w.sup&&(w.cls==='smg'||w.cls==='lmg'||w.cls==='ar'?Math.random()<.45:true))tracer(mw,end,0xffe2a0);
    if(!r)break;const e=r.obj&&r.obj.userData.enemy;
    if(e&&e.alive){const head=r.obj.userData.part==='head';const fall=clamp(1.15-(r.dist/w.range)*.45,.35,1);e.hp-=w.dmg*(head?(w.cls==='bolt'?3:2.4):1)*fall*dmgK;U.hit=true;emit('blood',r.point,3);emit('bmist',r.point,3,d.clone().multiplyScalar(2));
      if(e.hp<=0){U.lastDir=d.clone();U.ks={from:mw.clone(),to:r.point.clone(),dist:r.dist,head};killEnemy(e,head,false);kills++;}else{e.alert=1;e.flinch=1;wake(e);if(e.s.full)animOnce(e.s,e.boss&&e.s.acts.stagger&&Math.random()<.4?'stagger':'hit',.8);}
      if(!(w.cls==='bolt'||w.cls==='rifle'||w.cls==='lmg')||pass)break;const o2=r.point.clone().addScaledVector(d,.5);const r3=castShot(o2,d,250,hitList);if(!r3)break;r=r3;r.dist+=0;dmgK=.6;continue;}
    impact(r.point,r.terrain,false,r.n,r.obj);if(!r.terrain)shotDestroy(r.obj,w.dmg*dmgK*.6);
    if(pass||r.terrain||!(w.cls==='bolt'||w.cls==='rifle'||w.cls==='lmg'||w.cls==='ar'))break;
    // thin cover? probe back from 0.55 m inside; if we exit, keep going at reduced damage
    const p2=r.point.clone().addScaledVector(d,.55);const back=castShot(p2,d.clone().negate(),.54,statics);if(!back||back.terrain)break;impact(back.point,false,false,back.n,back.obj);
    const r4=castShot(p2,d,250,hitList);if(!r4)break;r=r4;dmgK=.5;}
  return kills;}
function playerShotFx(w,mw){if(w.sup){muzzleLight.intensity=3;}else{PLOUD=time;muzzleLight.intensity=w.flashH?12:25;}}
// layered gun audio: supersonic crack + body/thump + action + environment tail
const GUNS={rifle:{c:.55,f:5200,d:.42,v:.9,th:1,tf:140,tail:.38},bolt:{c:.7,f:6000,d:.6,v:1,th:1.2,tf:120,tail:.55},smg:{c:.4,f:3800,d:.18,v:.72,th:.55,tf:130,tail:.2},ar:{c:.5,f:4300,d:.24,v:.8,th:.72,tf:120,tail:.25},lmg:{c:.55,f:4000,d:.28,v:.85,th:.82,tf:110,tail:.3},shotgun:{c:.6,f:3000,d:.55,v:1.1,th:1.4,tf:85,tail:.48},pistol:{c:.45,f:5000,d:.22,v:.62,th:.45,tf:170,tail:.16}};
function gunTail(v){const c=A.ctx;if(!c)return;const t=c.currentTime+.03;const s=c.createBufferSource();s.buffer=A.noise;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(1500,t);f.frequency.exponentialRampToValueAtTime(170,t+1.5);
  const g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v*.3,t+.07);g.gain.exponentialRampToValueAtTime(.0004,t+1.6);s.connect(f);f.connect(g);g.connect(A.sfx);if(A.revIn)g.connect(A.revIn);s.start(t,Math.random()*1.5);s.stop(t+1.7);}
function gunShot(w){if(!A.ctx)return;if(w.sup){SND.supp(w.cls);return;}const g=GUNS[w.cls]||GUNS.rifle;const j=rnd(.94,1.06);
  sfxN({type:'highpass',f0:9500,f1:3500,d:.04,vol:g.c});sfxN({f0:g.f*j,f1:160,d:g.d,vol:g.v,thump:g.th,tf:g.tf*j});gunTail(g.tail);
  if(w.cls!=='bolt'&&w.cls!=='shotgun')sfxN({type:'bandpass',f0:3200,f1:2400,d:.03,vol:.16,q:3,delay:.025});}
Object.assign(SND,{
  supp:(cls)=>{sfxN({type:'bandpass',f0:cls==='pistol'?2200:1700,f1:450,d:.1,vol:.5,q:1.1,thump:.22,tf:190});sfxN({type:'highpass',f0:6500,f1:2600,d:.03,vol:.2,delay:.012});sfxN({type:'bandpass',f0:3400,f1:2600,d:.03,vol:.14,q:3,delay:.03});},
  medal:(big)=>{if(!A.ctx)return;const c=A.ctx,t=c.currentTime+.02;(big?[523,659,784,1046]:[784,1046]).forEach((fq,i)=>{const o=c.createOscillator();o.type='triangle';o.frequency.value=fq;const g=c.createGain();g.gain.setValueAtTime(.0001,t+i*.09);g.gain.exponentialRampToValueAtTime(.09,t+i*.09+.02);g.gain.exponentialRampToValueAtTime(.0001,t+i*.09+.45);o.connect(g);g.connect(A.sfx);o.start(t+i*.09);o.stop(t+i*.09+.5);});},
  radio:()=>sfxN({type:'bandpass',f0:2600,f1:1800,d:.07,vol:.09,q:4}),
  slide:()=>sfxN({type:'lowpass',f0:900,f1:200,d:.6,vol:.35}),
  proneDown:()=>sfxN({type:'lowpass',f0:600,f1:120,d:.35,vol:.45}),
  proneUp:()=>sfxN({type:'lowpass',f0:500,f1:900,d:.22,vol:.2}),
  plane:()=>{sfxN({type:'lowpass',f0:500,f1:120,d:5,vol:.5,thump:.3,tf:70});sfxN({type:'bandpass',f0:300,f1:900,d:4,vol:.25,q:2,delay:.5});},
  thunder:(d)=>{sfxN({type:'lowpass',f0:400,f1:40,d:3.5,vol:1.1,thump:1.2,tf:45,delay:d});sfxN({type:'lowpass',f0:1500,f1:200,d:.6,vol:.4,delay:d});},
  imp:(s,dist)=>{if(dist>40)return;const v=clamp(1.2-dist/35,.08,1);
    if(s==='metal'){if(!A.ctx)return;const c=A.ctx,t=c.currentTime;const o=c.createOscillator();o.type='triangle';o.frequency.setValueAtTime(rnd(1700,3200),t);if(Math.random()<.35){o.frequency.exponentialRampToValueAtTime(rnd(700,1100),t+.32);}const g=c.createGain();g.gain.setValueAtTime(.12*v,t);g.gain.exponentialRampToValueAtTime(.0008,t+.35);o.connect(g);g.connect(A.sfx);o.start(t);o.stop(t+.36);sfxN({type:'highpass',f0:7000,f1:3000,d:.05,vol:.25*v});}
    else if(s==='wood')sfxN({type:'bandpass',f0:900,f1:350,d:.09,vol:.4*v,q:1.4});else if(s==='stone')sfxN({type:'bandpass',f0:3200,f1:1200,d:.06,vol:.32*v,q:1.2});
    else if(s==='leaf')sfxN({type:'highpass',f0:3500,f1:1500,d:.08,vol:.15*v});else sfxN({type:'lowpass',f0:700,f1:150,d:.12,vol:.38*v,thump:.12*v,tf:90});}
});
// richer surface impacts
Object.assign(PTYPE,{chip:{tex:'smoke',col:0x8d8a82,add:0,s0:.075,s1:.05,life:[.5,.8],op:1,grav:12,vel:[2.5,4,2.5],drag:.3},splinter:{tex:'smoke',col:0x6b4a2a,add:0,s0:.075,s1:.05,life:[.5,.8],op:1,grav:12,vel:[2.5,4,2.5],drag:.3},
  clod:{tex:'smoke',col:0x3b3226,add:0,s0:.1,s1:.06,life:[.5,.9],op:1,grav:14,vel:[1.5,4.5,1.5],drag:.2},pdust:{tex:'smoke',col:0xb0aca2,add:0,s0:.2,s1:1.15,life:[.6,1],op:.55,grav:-.2,vel:[.6,.8,.6],drag:2},
  snowp:{tex:'smoke',col:0xf2f6fa,add:0,s0:.22,s1:1.4,life:[.6,1],op:.8,grav:1,vel:[1,2.2,1],drag:1.5},leafp:{tex:'smoke',col:0x3d5a26,add:0,s0:.06,s1:.05,life:[.6,1.1],op:1,grav:4,vel:[1.5,2,1.5],drag:1},
  bmist:{tex:'smoke',col:0x6a0a0a,add:0,s0:.08,s1:.7,life:[.25,.4],op:.7,grav:0,vel:[1.4,1.1,1.4],drag:3},tdust:{tex:'smoke',col:0x7d7160,add:0,s0:1,s1:4.2,life:[1.5,2.5],op:.38,grav:-.15,vel:[.8,.6,.8],drag:.6},
  exh:{tex:'smoke',col:0x3a3632,add:0,s0:.3,s1:1.7,life:[1,1.6],op:.42,grav:-.6,vel:[.3,.5,.3],drag:.8}});
function surfOf(obj){if(!obj)return 'dirt';if(obj.userData._surf)return obj.userData._surf;let o=obj,k=null;while(o&&!k){k=o.userData&&o.userData.model;o=o.parent;}let s='stone';
  if(k){if(/sherman|panzer|tiger|halftrack|opel|kubel|jeep|flak|loco|freight|pak|hedgehog|drum|searchlight|cellDoor|lamp/.test(k))s='metal';else if(/hedge|oak|pine|dead/.test(k))s='leaf';else if(/crate|ammo|barn|chute|docs|mapTable|radio|cafe/.test(k))s='wood';}
  else{const m=Array.isArray(obj.material)?obj.material[0]:obj.material;if(m){if(m.metalness>.45)s='metal';else if(m.color){const c=m.color;if(c.r>c.g*1.12&&c.g>c.b*1.08&&c.r>.1)s='wood';else if(c.g>c.r*1.05&&c.g>c.b*1.15)s='leaf';}}}
  obj.userData._surf=s;return s;}
function impact(p,terr,water,n,obj){const dist=p.distanceTo(camera.position);if(water||p.z>40.3&&CUR===1){emit('splash',p,4);SND.splash(dist);return;}
  const snow=LV&&LV.def&&LV.def.snow;const s=terr?(snow?'snow':'dirt'):surfOf(obj);const up=n?n.clone():new V3(0,1,0);
  if(s==='snow'){emit('snowp',p,4,up);}else if(s==='dirt'){emit('dust',p,4);emit('clod',p,3,up);}else if(s==='metal'){emit('spark',p,6,up);emit('pdust',p,1);}
  else if(s==='wood'){emit('splinter',p,4,up);emit('dust',p,2);}else if(s==='leaf'){emit('leafp',p,4,up);}else{emit('chip',p,4,up);emit('pdust',p,2);}
  if(dist<40)SND.imp(s==='snow'?'dirt':s,dist);if(n&&s!=='leaf')bulletHole(p,n,terr);}

// ---------- death physics: blast flings, headshot helmet pops ----------
const HELMS=[];const helmGeo=new THREE.SphereGeometry(.15,12,8,0,Math.PI*2,0,Math.PI/2);const helmMat=new THREE.MeshStandardMaterial({color:0x4a4d44,roughness:.65,metalness:.35});
for(let i=0;i<6;i++){const m=new THREE.Mesh(helmGeo,helmMat);m.castShadow=true;m.visible=false;scene.add(m);HELMS.push({m,v:new V3(),sp:new V3(),life:0});}let helmI=0;
function deathFx(e,head,nade){if(nade&&LAST_BLAST){const d=e.pos.clone().sub(LAST_BLAST);d.y=0;const L=d.length()||1;e.fling=d.multiplyScalar(clamp(9/L,2,6)/L);e.fling.y=rnd(3.5,6);e.spin=rnd(-3,3);}
  else if(U.lastDir){e.push=U.lastDir.clone().setY(0).normalize().multiplyScalar(1.3);e.pushT=.3;}
  if(head&&!e.boss&&e.s&&!e.helmOff){e.helmOff=true;const h=HELMS[helmI++%HELMS.length];const hp=chestPos(e).add(new V3(0,.55,0));h.m.position.copy(hp);h.m.visible=true;h.life=25;const f=U.lastDir?U.lastDir.clone():camFwd();h.v.copy(f).multiplyScalar(rnd(2,3.5)).add(new V3(rnd(-.6,.6),rnd(2.5,3.6),rnd(-.6,.6)));h.sp.set(rnd(-9,9),rnd(-9,9),rnd(-9,9));
    if(e.s.g)e.s.g.traverse(o=>{if(o.isMesh&&/helm/i.test(o.name||''))o.visible=false;});}U.lastDir=null;}
function updDeathFx(dt){for(const e of enemies){if(e.alive)continue;if(e.fling){e.pos.addScaledVector(e.fling,dt);e.fling.y-=18*dt;e.g.rotation.y+=e.spin*dt;const g=Math.min(groundAt(e.pos.x,e.pos.z),H(e.pos.x,e.pos.z)+.9);if(e.pos.y<=g&&e.fling.y<0){e.pos.y=g;e.fling=null;}}
    else if(e.pushT>0){e.pushT-=dt;e.pos.addScaledVector(e.push,dt*e.pushT/.3*2);e.pos.y=Math.min(groundAt(e.pos.x,e.pos.z),H(e.pos.x,e.pos.z)+.9);}}
  for(const h of HELMS){if(!h.m.visible)continue;h.life-=dt;if(h.life<=0){h.m.visible=false;continue;}h.v.y-=12*dt;h.m.position.addScaledVector(h.v,dt);h.m.rotation.x+=h.sp.x*dt;h.m.rotation.y+=h.sp.y*dt;h.m.rotation.z+=h.sp.z*dt;
    const g=groundAt(h.m.position.x,h.m.position.z)+.05;if(h.m.position.y<g){h.m.position.y=g;if(h.v.y<-1.5&&h.m.position.distanceTo(camera.position)<20)SND.imp('metal',h.m.position.distanceTo(camera.position)+8);h.v.y*=-.35;h.v.x*=.5;h.v.z*=.5;h.sp.multiplyScalar(.5);if(Math.abs(h.v.y)<.4){h.v.set(0,0,0);h.sp.set(0,0,0);h.m.rotation.set(Math.PI,h.m.rotation.y,0);}}}}

// ---------- suppression, lightning, spotted markers ----------
let SUPP=0;function suppress(k){SUPP=Math.min(1,SUPP+k);}
const MARKS=[];function markEl(i){if(!MARKS[i]){const d=document.createElement('div');d.className='emark';$('marks').appendChild(d);MARKS[i]=d;}return MARKS[i];}
function addMarkPing(p){U.ping={p:p.clone().add(new V3(0,1,0)),t:time+6};}
function updUpgrades(dt){updDeathFx(dt);updMarks();
  SUPP=Math.max(0,SUPP-dt*.7);const sv=$('supp');if(sv)sv.style.opacity=state==='play'?SUPP*.85:0;
  if(WX&&WX.kind==='rain'&&S.weather!==false&&(state==='play'||state==='cine')){U.lt=(U.lt??rnd(8,16))-dt;if(U.lt<=0){U.lt=rnd(12,26);U.flash=.35;SND.thunder(rnd(.6,2.4));}}
  if(U.flash>0){U.flash-=dt;const k=U.flash>0?(Math.sin(U.flash*60)>0?1:.3):0;hemi.intensity=(U.hemiBase??(U.hemiBase=hemi.intensity))+k*2.2;if(U.flash<=0){hemi.intensity=U.hemiBase;U.hemiBase=undefined;}}
  if(state==='play'){updAwareness(dt);updSquad(dt);updSatchel(dt);if(MODE)updMode(dt);const w=pl.wdef[pl.cur];if(w)recoilRecover(dt,w);if(SQ.markT<time)SQ.markTank=null;}}

// ---------- gyroscope aiming ----------
const GY={last:0};
function gyroActive(){return isTouch&&state==='play'&&pl.alive&&(S.gyro==='always'||(S.gyro==='scope only'&&pl.ads>.5));}
addEventListener('devicemotion',e=>{const r=e.rotationRate;if(!r||!gyroActive()){GY.last=0;return;}const now=performance.now();const dt=GY.last?Math.min(.05,(now-GY.last)/1000):0;GY.last=now;if(!dt)return;
  const ang=((screen.orientation&&screen.orientation.angle)??window.orientation??0);const k=Math.PI/180*dt*(pl.ads>.5?S.gyroAdsSens*.6:S.gyroSens);const b=r.beta||0,g=r.gamma||0;let y,p;
  if(ang===90){y=b;p=-g;}else if(ang===270||ang===-90){y=-b;p=g;}else{y=g;p=b;}if(Math.abs(y)<.6)y=0;if(Math.abs(p)<.6)p=0;pl.yaw+=y*k;pl.pitch+=p*k*(S.invertY?-1:1);});
function gyroPerm(){try{if(window.DeviceMotionEvent&&DeviceMotionEvent.requestPermission)DeviceMotionEvent.requestPermission().catch(()=>{});}catch(e){}}

// ---------- peek / lean, slide, auto-fire ----------
function setLean(d){pl.leanT=pl.leanT===d?0:d;$('tLeanL')&&$('tLeanL').classList.toggle('act',pl.leanT===-1);$('tLeanR')&&$('tLeanR').classList.toggle('act',pl.leanT===1);}
function leanUpdate(dt){if(pl.sprint||pl.slideT>0||!pl.onG){if(pl.leanT){pl.leanT=0;setLean(0);}}const want=pl.leanT||0;
  if(want){const e=new V3(pl.pos.x,pl.pos.y+pl.eye,pl.pos.z),r=new V3(Math.cos(pl.yaw),0,-Math.sin(pl.yaw)).multiplyScalar(want*.55);if(blocked(e,e.clone().add(r)))pl.leanMax=Math.max(0,(pl.leanMax??1)-dt*6);else pl.leanMax=Math.min(1,(pl.leanMax??1)+dt*4);}
  pl.lean=lerp(pl.lean||0,want*(pl.leanMax??1),Math.min(1,dt*9));if(Math.abs(pl.lean)<.002)pl.lean=0;}
function leanOffset(){const l=pl.lean||0;return new V3(Math.cos(pl.yaw)*l*.42,-Math.abs(l)*.06,-Math.sin(pl.yaw)*l*.42);}
function trySlide(){if(pl.sprint&&pl.onG&&!(pl.slideT>0)){const v=new V3(pl.vel.x,0,pl.vel.z);if(v.length()<3)return false;pl.slideV=v.normalize().multiplyScalar(9.5);pl.slideT=.75;pl.stance=1;pl.sprint=false;tState.sprint=false;$('tSprint').classList.remove('act');SND.slide();emit('dust',pl.pos.clone().add(new V3(0,.1,0)),3);return true;}return false;}
let afT=0,afOn=false;
function autoFireCheck(dt,w){if(!S.autoFire||pl.reload>0||pl.switchT>0||pl.sprint){afOn=false;return false;}afT-=dt;if(afT<=0){afT=.08;afOn=false;const r=castShot(eyePos(),camFwd(),Math.min(300,w.range*1.8),hitList);if(r&&r.obj&&r.obj.userData.enemy&&r.obj.userData.enemy.alive)afOn=true;}return afOn;}

// ---------- quick-chat / streak / peek buttons ----------
function upgradeInput(){
  tbtn('tLeanL',()=>setLean(-1));tbtn('tLeanR',()=>setLean(1));tbtn('tChat',()=>{$('qchat').classList.toggle('on');});tbtn('tStreak',()=>useStreak());
  $('modes').addEventListener('click',e=>{const k=e.target.closest('[data-mk]');if(k){modeSel.kind=k.dataset.mk;renderModes();SND.ui();}const m=e.target.closest('[data-mm]');if(m){modeSel.map=+m.dataset.mm;renderModes();SND.ui();}});
  $('qchat').addEventListener('click',e=>{const b=e.target.closest('[data-q]');if(b)quickChat(b.dataset.q);});
  $('qchat').addEventListener('touchstart',e=>{const b=e.target.closest('[data-q]');if(b){e.preventDefault();e.stopPropagation();quickChat(b.dataset.q);}},{passive:false});
  addEventListener('keydown',e=>{if(state!=='play')return;if(e.code==='KeyX')useStreak();if(e.code==='KeyT')$('qchat').classList.toggle('on');
    if($('qchat').classList.contains('on')&&/^Digit[1-8]$/.test(e.code)){const q=['follow','hold','attack','spot','ammo','cover','how','warcry'][+e.code.slice(5)-1];quickChat(q);e.stopImmediatePropagation();}
    if(e.code==='KeyC'||e.code==='ControlLeft'){if(trySlide()){e.stopImmediatePropagation();}}},true);
  // desktop lean: hold-free toggles on , and .
  addEventListener('keydown',e=>{if(state!=='play')return;if(e.code==='Comma')setLean(-1);if(e.code==='Period')setLean(1);});}

// ================= MODES: Skirmish (bots TDM) and Survival =================
let MODE=null;const MODE_MAPS=[2,4,5,7,8,9];let modeSel={kind:'tdm',map:2};
function renderModes(){$('modeMaps').innerHTML=MODE_MAPS.map(n=>`<button class="mmap ${modeSel.map===n?'on':''}" data-mm="${n}"><b>${LEVELS[n].title}</b><span>${LEVELS[n].place}</span></button>`).join('');
  document.querySelectorAll('[data-mk]').forEach(b=>b.classList.toggle('on',b.dataset.mk===modeSel.kind));
  $('modeInfo').innerHTML=modeSel.kind==='br'?`<b>LAST STAND</b> — Parachute in with 29 other soldiers. Loot weapons, ammo, bandages, helmets and vests (Lv.1–3). The safe zone shrinks — stay inside. Be the last one alive. Best: ${PROF.best.br?'#'+PROF.best.br:'—'}.`:modeSel.kind==='tdm'?`<b>SKIRMISH</b> — You and 4 squadmates against 7 German soldiers. Everyone respawns. First team to <b>40 kills</b> or the most kills after 8 minutes wins. Best: ${PROF.best.tdm||0} kills.`:`<b>SURVIVAL</b> — Hold out with 3 squadmates against endless German waves. Tanks join from wave 4. Ammo and health refill between waves. Best: wave ${PROF.best.surv||0}.`;}
function openModes(kind){modeSel.kind=kind||modeSel.kind;show('modes');renderModes();}
function launchMode(){const {kind,map}=modeSel;briefTok++;const tok=briefTok;show('loading');$('lbar').style.width='10%';
  ensureLevelAssets(map,f=>{$('lbar').style.width=(20+f*78)+'%';}).then(()=>setTimeout(()=>{if(tok!==briefTok)return;hideAll();beginMode(kind,map);},200));}
function modeSpawns(map){const d=LEVELS[map];const us=[d.start[0],d.start[1]];const ang=Math.atan2(-us[0],-us[1]);let de=[clamp(us[0]+Math.sin(ang)*150,-115,115),clamp(us[1]+Math.cos(ang)*150,-115,115)];de=freeSpot(de[0],de[1],20,10);return {us,de,usYaw:d.start[2]||0};}
function beginMode(kind,map){switchWorld(map);clearDynamic();if(LV){LV.oi=-1;LV.cp=null;}MODE={kind,map,us:0,de:0,wave:0,gap:5,t:0,limit:kind==='tdm'?480:0,target:40,rq:[],over:false};if(kind==='br'){mission.phase='level';mission.art=1e9;stats.shots=stats.hits=stats.kills=stats.heads=stats.score=0;pl.deaths=0;matchReset();SQ.orders='auto';SQ.mark=null;stats.start=time;beginBR(map);return;}
  chReset();mission.phase='level';mission.art=kind==='surv'?25:1e9;stats.shots=stats.hits=stats.kills=stats.heads=stats.score=0;pl.deaths=0;matchReset();SQ.orders='auto';SQ.mark=null;
  const sp=modeSpawns(map);MODE.sp=sp;resetPlayer(new V3(sp.us[0],0,sp.us[1]),sp.usYaw);stats.start=time;
  for(let i=0;i<(kind==='tdm'?4:3);i++)modeSpawnAlly(true);if(kind==='tdm')for(let i=0;i<7;i++)modeSpawnEnemy();
  setObj(kind==='tdm'?'<b>SKIRMISH</b> — first team to 40 kills wins':'<b>SURVIVAL</b> — hold out as long as you can');$('modeHud').style.display='block';updModeHud();enterPlay();
  banner(kind==='tdm'?'SKIRMISH':'SURVIVAL',LEVELS[map].title,'gold');}
function modeSpawnAlly(first){const s=MODE.sp.us;const [x,z]=freeSpot(s[0]+rnd(-6,6),s[1]+rnd(-4,4),10,6);const a=spawnAlly(x,z,x+rnd(-6,6),z+rnd(-6,6),first?0:0);a.hp=100;return a;}
function modeSpawnEnemy(wave){let x,z;if(MODE.kind==='tdm'){const s=MODE.sp.de;[x,z]=freeSpot(s[0]+rnd(-10,10),s[1]+rnd(-10,10),12,8);}
  else{const a=Math.random()*Math.PI*2,r=rnd(65,90);[x,z]=freeSpot(clamp(pl.pos.x+Math.sin(a)*r,-120,120),clamp(pl.pos.z+Math.cos(a)*r,-120,120),12,8);}
  const smg=MODE.kind==='surv'&&MODE.wave>=3&&Math.random()<.45;const e=spawnEnemy(x,z,'rifle',{group:'w',counts:false,wid:smg?(Math.random()<.5?'mp40':'stg44'):undefined,target:new V3(pl.pos.x+rnd(-14,14),0,pl.pos.z+rnd(-14,14))});e.aware=true;e.mode=true;return e;}
function modeKill(team,ally){if(!MODE||MODE.over)return;if(team==='us'){MODE.us++;if(MODE.kind==='tdm')MODE.rq.push({t:time+rnd(4,7),team:'de'});}else{MODE.de++;if(MODE.kind==='tdm'&&ally)MODE.rq.push({t:time+6,team:'us'});}updModeHud();}
function modePlayerDown(){pl.alive=false;pl.deaths++;MATCH.streak=0;updStreakBtn();MODE.de++;updModeHud();exitLock();$('modeMsg').style.display='block';let n=4;const tick=()=>{if(!MODE||MODE.over)return;$('modeMsg').textContent='RESPAWNING IN '+n;if(n--<=0){$('modeMsg').style.display='none';const s=MODE.sp.us;const [x,z]=freeSpot(s[0]+rnd(-4,4),s[1]+rnd(-3,3),10,5);resetPlayer(new V3(x,0,z),MODE.sp.usYaw);pl.alive=true;if(!isTouch)reqLock();return;}setTimeout(tick,1000);};tick();rumble(500,1);}
function updModeHud(){if(!MODE)return;const el=$('modeHud');if(MODE.kind==='tdm'){const left=Math.max(0,MODE.limit-MODE.t);el.innerHTML=`<span class="us">US ${MODE.us}</span><span class="tm">${Math.floor(left/60)}:${String(Math.floor(left%60)).padStart(2,'0')}</span><span class="de">${MODE.de} DE</span>`;}
  else el.innerHTML=`<span class="us">WAVE ${Math.max(1,MODE.wave)}</span><span class="tm">${MODE.gapOn?'NEXT WAVE '+Math.ceil(MODE.gap):enemies.filter(e=>e.alive).length+' LEFT'}</span><span class="de">${stats.kills} KILLS</span>`;}
function updMode(dt){if(!MODE||MODE.over)return;MODE.t+=dt;MODE.hudT=(MODE.hudT||0)-dt;if(MODE.hudT<=0){MODE.hudT=.25;updModeHud();}
  for(let i=MODE.rq.length-1;i>=0;i--){const q=MODE.rq[i];if(time>=q.t){MODE.rq.splice(i,1);if(q.team==='de')modeSpawnEnemy();else modeSpawnAlly();}}
  // tidy corpses so the scene does not fill up
  MODE.tidy=(MODE.tidy||0)-dt;if(MODE.tidy<=0){MODE.tidy=2;let ch=false;for(let i=enemies.length-1;i>=0;i--){const e=enemies[i];if(!e.alive&&time-(e.diedT||time)>12&&e.pos.distanceTo(pl.pos)>12){scene.remove(e.g);enemies.splice(i,1);ch=true;}}
    for(let i=allies.length-1;i>=0;i--){const a=allies[i];if(!a.alive&&time-(a.diedT||time)>12){scene.remove(a.g);allies.splice(i,1);}}if(ch)rebuildHit();}
  if(MODE.kind==='br'){updBR(dt);return;}
  if(MODE.kind==='tdm'){if(MODE.us>=MODE.target||MODE.de>=MODE.target||MODE.t>=MODE.limit)endMode();return;}
  // survival waves
  const alive=enemies.filter(e=>e.alive).length;
  if(!MODE.gapOn&&alive>0&&alive<=2){MODE.lowT=(MODE.lowT||0)+dt;if(MODE.lowT>40){MODE.lowT=0;for(const e of enemies){if(!e.alive)continue;e.spotT=time+20;if(e.pos.distanceTo(pl.pos)>60){const a=Math.random()*Math.PI*2;const [x,z]=freeSpot(pl.pos.x+Math.sin(a)*40,pl.pos.z+Math.cos(a)*40,10,6);e.pos.set(x,groundAt(x,z),z);e.target=null;}}}}else MODE.lowT=0;
  if(!MODE.gapOn&&alive===0&&LV.tanks&&LV.tanks.some(T=>T.alive&&!T.ally)&&!MODE.tankHint){MODE.tankHint=true;banner('DESTROY THE TANK','Grenades, or hold the action button beside it to plant a satchel','');}
  if(alive===0&&!MODE.rq.length&&!MODE.gapOn&&(!LV.tanks||!LV.tanks.some(T=>T.alive&&!T.ally))){MODE.gapOn=true;MODE.gap=MODE.wave?10:4;if(MODE.wave){banner('WAVE '+MODE.wave+' SURVIVED','Ammo and health restored','gold');giveXP(150+MODE.wave*50);chalEv('wave',MODE.wave);callout('clear',8,CL.clear,false,1);
      pl.ws.forEach((ws,i)=>ws.res=Math.max(ws.res,pl.wdef[i].res));pl.nades=4;pl.hp=100;while(allies.filter(a=>a.alive).length<3)modeSpawnAlly();}}
  if(MODE.gapOn){MODE.gap-=dt;if(MODE.gap<=0){MODE.gapOn=false;MODE.wave++;MODE.tankHint=false;const n=Math.min(4+MODE.wave*2,20);for(let i=0;i<n;i++)MODE.rq.push({t:time+i*.35,team:'de'});
      banner('WAVE '+MODE.wave,MODE.wave%4===0?'Enemy armor incoming!':'Here they come!','');
      if(MODE.wave>=4&&MODE.wave%2===0){const k=MODE.wave>=8&&AS.has('tiger')?'tiger':AS.has('panzer')?'panzer':AS.has('tiger')?'tiger':null;if(k){const a=Math.random()*Math.PI*2;const [x,z]=freeSpot(clamp(pl.pos.x+Math.sin(a)*95,-115,115),clamp(pl.pos.z+Math.cos(a)*95,-115,115),14,10);spawnArmor({key:k,at:[x,z],ry:a+Math.PI,hunt:true,speed:2});}}}}}
function endMode(){if(!MODE||MODE.over)return;MODE.over=true;$('modeMsg').style.display='none';state='complete';document.body.classList.remove('play','cine');exitLock();$('qchat').classList.remove('on');
  let title,sub,bonus=0;if(MODE.kind==='br'){const place=MODE.win?1:brAlive()+1;const tot=MODE.total;title=place===1?'LAST MAN STANDING':`#${place} OF ${tot}`;sub=place===1?'You are the last soldier alive':`Eliminated — ${place-1} soldiers still standing`;bonus=(tot-place)*45+(place===1?1500:0);PROF.best.br=Math.min(PROF.best.br||99,place);if(place<=5)chalEv('br_top5');if(place===1)chalEv&&chalEv('brwin');endBR();}
  else if(MODE.kind==='tdm'){const win=MODE.us>MODE.de;title=win?'VICTORY':MODE.us===MODE.de?'DRAW':'DEFEAT';sub=`US ${MODE.us} — ${MODE.de} GERMANY`;bonus=win?1500:500;if(win)chalEv('tdmwin');PROF.best.tdm=Math.max(PROF.best.tdm||0,stats.kills);}
  else{const w=Math.max(0,MODE.wave-1);title='OVERRUN';sub=`You survived ${w} wave${w===1?'':'s'}`;bonus=w*250;PROF.best.surv=Math.max(PROF.best.surv||0,w);}
  giveXP(bonus);saveProf();const acc=stats.shots?Math.round(stats.hits/stats.shots*100):0;
  $('mrTitle').textContent=title;$('mrSub').textContent=sub;$('mrStats').innerHTML=`<span>Kills</span><span>${stats.kills}</span><span>Headshots</span><span>${stats.heads}</span><span>Deaths</span><span>${pl.deaths}</span><span>Accuracy</span><span>${acc}%</span><span>Match bonus</span><span>+${bonus} XP</span>`;
  $('mrXP').innerHTML=xpSummary();setTimeout(()=>show('mresult'),900);}
function xpSummary(){const r=rankOf(PROF.xp),a=rankXP(r),b=rankXP(r+1);const k=r>=RANKS.length-1?1:clamp((PROF.xp-a)/(b-a),0,1);
  const med=MATCH.medals.length?Object.entries(MATCH.medals.reduce((m,x)=>(m[x]=(m[x]||0)+1,m),{})).map(([id,n])=>`<span class="md">${MEDALS[id]}${n>1?' ×'+n:''}</span>`).join(''):'<i>No medals this time</i>';
  return `<div class="xprow"><b>+${MATCH.xp} XP</b>${MATCH.ranked>=0&&r>MATCH.ranked?' · <span class="up">PROMOTED!</span>':''}</div><div class="rk"><span class="ins">${RANK_ABBR[r]}</span>${RANKS[r]}</div><div class="xpbar"><i style="width:${k*100}%"></i></div><div class="meds">${med}</div>${MATCH.chal.length?'<div class="chd">Challenges: '+MATCH.chal.join(' · ')+'</div>':''}`;}

// ---------- career screen ----------
function openCareer(){const r=rankOf(PROF.xp),a=rankXP(r),b=rankXP(r+1);const k=r>=RANKS.length-1?1:clamp((PROF.xp-a)/(b-a),0,1);
  const ch=dailies().map(d=>{const c=CHAL.find(c=>c.id===d.id);return `<div class="ch ${d.done?'done':''}"><span>${c.t}</span><span>${d.done?'✔ DONE':d.p+' / '+c.n}</span><div class="cb"><i style="width:${d.p/c.n*100}%"></i></div></div>`;}).join('');
  const wl=Object.keys(WEAPONS).filter(id=>PROF.wxp[id]).sort((x,y)=>(PROF.wxp[y]||0)-(PROF.wxp[x]||0)).slice(0,8).map(id=>`<div class="wl"><span>${WEAPONS[id].name}</span><span>LV ${wLevel(id)}</span></div>`).join('')||'<i>Get kills to level up your weapons and unlock camos.</i>';
  const md=Object.keys(MEDALS).map(id=>`<span class="md ${PROF.medals[id]?'':'dim'}">${MEDALS[id]} ${PROF.medals[id]?'×'+PROF.medals[id]:''}</span>`).join('');
  $('career').querySelector('.cbody').innerHTML=`<div class="rk big"><span class="ins">${RANK_ABBR[r]}</span>${RANKS[r]}</div><div class="xpbar"><i style="width:${k*100}%"></i></div><div class="sm">${PROF.xp} XP${r<RANKS.length-1?' · next rank at '+b:''}</div>
    <h4>DAILY CHALLENGES <small>(+500 XP each)</small></h4>${ch}<h4>SERVICE RECORD</h4><div class="sr"><span>Kills</span><b>${PROF.kills}</b><span>Headshots</span><b>${PROF.heads}</b><span>Tanks destroyed</span><b>${PROF.tanks||0}</b><span>Missions completed</span><b>${PROF.missions||0}</b><span>Best Survival wave</span><b>${PROF.best.surv||0}</b><span>Best Skirmish kills</span><b>${PROF.best.tdm||0}</b></div>
    <h4>WEAPON LEVELS</h4>${wl}<h4>MEDALS</h4><div class="meds">${md}</div>${achHTML()}${backupHTML()}`;show('career');try{wireBackup();}catch(_){}}
function menuRank(){try{lbRender();}catch(_){}const el=$('menuRank');if(!el)return;const r=rankOf(PROF.xp),a=rankXP(r),b=rankXP(r+1);const k=r>=RANKS.length-1?1:clamp((PROF.xp-a)/(b-a),0,1);el.innerHTML=`<span class="ins">${RANK_ABBR[r]}</span><span>${RANKS[r]}</span><div class="xpbar"><i style="width:${k*100}%"></i></div>`;}
// camo row in the gunsmith
function camoRow(wid){const cur=(PROF.camo||{})[wid]||'factory';const lv=wLevel(wid);return `<div class="att"><div class="l">CAMO <small>· weapon level ${lv}</small></div><div class="opts">${Object.entries(CAMOS).map(([k,c])=>`<button data-camo="${k}" class="${cur===k?'on':''}" ${lv>=c.lv?'':'disabled'}>${c.name}${lv>=c.lv?'':' 🔒'+c.lv}</button>`).join('')}</div></div>`;}

/* ================= GRAPHICS PACK (Build 0.8): light shafts, cinematic grade + sharpening, contact shadows, ambience, auto quality ================= */
const GRADES={dawn:[1.08,1.06,[-.01,0,.02],[.03,.015,-.01]],day:[1.06,1.05,[-.012,0,.015],[.02,.012,-.012]],overcast:[.95,1.07,[0,.005,.012],[.005,.005,0]],dusk:[1.1,1.06,[-.01,-.005,.02],[.04,.015,-.015]],
  rain:[.88,1.08,[-.005,.005,.015],[0,0,.005]],snow:[.92,1.05,[-.01,0,.02],[0,.005,.015]],night:[.95,1.08,[-.01,0,.03],[0,.01,.02]],snowNight:[.95,1.08,[-.01,0,.03],[0,.01,.02]],interior:[1,1.06,[0,0,0],[.02,.01,0]]};
const SHAFTS={dawn:.8,day:.5,dusk:.9,overcast:.15,snow:.25};
let SHAFT=null,GRADE=null;
function makeShaftPass(n){return new ShaderPass({uniforms:{tDiffuse:{value:null},sunPos:{value:new THREE.Vector2(.5,.5)},amt:{value:0},thr:{value:.8},col:{value:new THREE.Color(1,.9,.7)}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`#define N ${n}
uniform sampler2D tDiffuse;uniform vec2 sunPos;uniform float amt,thr;uniform vec3 col;varying vec2 vUv;
void main(){vec3 base=texture2D(tDiffuse,vUv).rgb;if(amt<.001){gl_FragColor=vec4(base,1.);return;}
vec2 d=(vUv-sunPos)*(.9/float(N));vec2 uv=vUv;float acc=0.,w=1.;
for(int i=0;i<N;i++){uv-=d;vec3 c=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;float src=1.-smoothstep(.0,.22,length((uv-sunPos)*vec2(1.7,1.)));acc+=max(0.,dot(c,vec3(.299,.587,.114))-thr)*w*src;w*=.965;}
acc/=float(N);float fall=1.-smoothstep(0.,.9,length((vUv-sunPos)*vec2(1.6,1.)));gl_FragColor=vec4(base+col*min(acc*amt*(.5+fall)*3.,.45),1.);}`});}
function makeGradePass(){return new ShaderPass({uniforms:{tDiffuse:{value:null},px:{value:new THREE.Vector2(1/innerWidth,1/innerHeight)},sharp:{value:.4},sat:{value:1},con:{value:1},vig:{value:.3},ca:{value:0},sT:{value:new THREE.Vector3()},hT:{value:new THREE.Vector3()},hurt:{value:0},hca:{value:0}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 px;uniform float sharp,sat,con,vig,ca,hurt,hca;uniform vec3 sT,hT;varying vec2 vUv;
void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;
float cA=ca+hca*.02;if(cA>0.){vec2 o=(vUv-.5)*cA;c.r=texture2D(tDiffuse,vUv+o).r;c.b=texture2D(tDiffuse,vUv-o).b;}
if(hurt>.02){float e=smoothstep(.25,.75,length(vUv-.5)*1.4)*hurt;vec2 q=(vUv-.5)*.012*e;vec3 bl=(texture2D(tDiffuse,vUv+q).rgb+texture2D(tDiffuse,vUv-q).rgb+texture2D(tDiffuse,vUv+q*2.).rgb+texture2D(tDiffuse,vUv-q*2.).rgb)*.25;c=mix(c,bl,min(1.,e*1.4));}
vec3 n=texture2D(tDiffuse,vUv+vec2(0.,px.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,px.y)).rgb+texture2D(tDiffuse,vUv+vec2(px.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(px.x,0.)).rgb;
c=c+(c-n*.25)*sharp;
float L=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(L),c,sat*(1.-hurt*.7));c=(c-.5)*con+.5;
c+=sT*(1.-smoothstep(0.,.5,L))+hT*smoothstep(.45,1.,L);
float v=smoothstep(.95,.3,length((vUv-.5)*vec2(1.1,1.))*1.2);c*=mix(1.,v,vig);
gl_FragColor=vec4(clamp(c,0.,1.),1.);}`});}
const _sp=new V3(),_cf=new V3();
function updPost(dt){if(!composer)return;const e=ENV_CUR||'day';
  if(GRADE){const g=GRADES[e]||GRADES.day;const u=GRADE.uniforms;u.sat.value=g[0];u.con.value=g[1];u.sT.value.set(...g[2]);u.hT.value.set(...g[3]);u.px.value.set(1/(innerWidth*renderer.getPixelRatio()),1/(innerHeight*renderer.getPixelRatio()));u.sharp.value=S.quality==='ultra'?.55:.42;u.ca.value=S.quality==='ultra'?.0022:0;u.vig.value=state==='play'?.32:.2;}
  camera.getWorldDirection(_cf);const fac0=clamp((_cf.dot(SUN_DIR)-.55)/.4,0,1)*(SUN_DIR.y>.02?1:0);if(bloom){if(bloom._s0===undefined)bloom._s0=bloom.strength;bloom.strength=bloom._s0*(1-.7*fac0);}if(state==='play'||state==='cine'){renderer.toneMappingExposure=EXPO_BASE*(EYE.k||1)*(1-.28*fac0*(/day|dawn|dusk|snow|overcast/.test(e)?1:0));}
  if(SHAFT){const u=SHAFT.uniforms;let a=(SHAFTS[e]||0)*(S.weather===false||!(WX&&WX.kind==='rain')?1:.3);
    _sp.copy(camera.position).addScaledVector(SUN_DIR,1000).project(camera);camera.getWorldDirection(_cf);const facing=clamp(_cf.dot(SUN_DIR)*1.6,0,1);
    if(_sp.z>1||SUN_DIR.y<.02)a=0;a*=facing;u.sunPos.value.set(_sp.x*.5+.5,_sp.y*.5+.5);u.amt.value=lerp(u.amt.value,a*(isTouch?.8:1),Math.min(1,dt*4));u.col.value.copy(sun.color);u.thr.value=e==='snow'?1.05:.78;}}
// contact shadows (soft blobs computed in shader — no alpha textures)
const BLOB_N=72;const blobMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,uniforms:{op:{value:.5}},
  vertexShader:'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader:'uniform float op;varying vec2 vU;void main(){float r=length(vU);float a=(1.-smoothstep(.15,1.,r));gl_FragColor=vec4(0.,0.,0.,a*a*op);}'});
const BLOBS=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),blobMat,BLOB_N);BLOBS.frustumCulled=false;BLOBS.renderOrder=2;BLOBS.count=0;scene.add(BLOBS);
const _bm=new THREE.Matrix4(),_bq=new THREE.Quaternion(),_bs=new V3(),_bp=new V3(),_up=new V3(0,1,0);
function updBlobs(){let n=0;const add=(x,y,z,sx,sz,ry)=>{if(n>=BLOB_N)return;_bp.set(x,y,z);_bq.setFromAxisAngle(_up,ry||0);_bs.set(sx,1,sz);_bm.compose(_bp,_bq,_bs);BLOBS.setMatrixAt(n++,_bm);};
  const cp=camera.position;for(const list of [enemies,allies]){for(const s of list){if(s.delay>0||s.fling)continue;const p=s.pos;if(Math.abs(p.x-cp.x)>70||Math.abs(p.z-cp.z)>70)continue;const k=s.alive?1.15:1.8;add(p.x,p.y+.035,p.z,k,k*(s.alive?1:1.4),s.g?s.g.rotation.y:0);}}
  if(LV&&LV.tanks)for(const T of LV.tanks){const p=T.g.position;add(p.x,p.y+.08,p.z,4.6,8.2,T.g.rotation.y);}
  if(TP&&state==='play')add(pl.pos.x,pl.pos.y+.035,pl.pos.z,1.15,1.15,0);
  BLOBS.count=n;BLOBS.instanceMatrix.needsUpdate=true;blobMat.uniforms.op.value=(S.shadows&&QUAL[S.quality].sh)?.32:.55;}
// floating dust motes in the light
const MOTE_N=260;const moteGeo=new THREE.BufferGeometry();{const a=new Float32Array(MOTE_N*3),s=new Float32Array(MOTE_N);for(let i=0;i<MOTE_N;i++){a[i*3]=Math.random()*36;a[i*3+1]=Math.random()*9;a[i*3+2]=Math.random()*36;s[i]=Math.random();}moteGeo.setAttribute('position',new THREE.BufferAttribute(a,3));moteGeo.setAttribute('seed',new THREE.BufferAttribute(s,1));}
const moteMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{t:{value:0},cam:{value:new V3()},col:{value:new THREE.Color(1,.92,.75)},op:{value:0},sz:{value:1}},
  vertexShader:`attribute float seed;uniform float t,sz;uniform vec3 cam;varying float vA;
void main(){vec3 p=position+vec3(sin(t*.13+seed*40.)*1.5+t*.25,sin(t*.21+seed*17.)*.6+t*.05,cos(t*.11+seed*23.)*1.5);
p=mod(p-cam+vec3(18.,1.,18.),vec3(36.,9.,36.))-vec3(18.,1.,18.)+cam;vec4 mv=modelViewMatrix*vec4(p,1.);vA=.5+.5*sin(t*1.7+seed*60.);
gl_PointSize=sz*(1.2+seed*1.6)*(90./-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader:'uniform vec3 col;uniform float op;varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(.2,1.,r))*op*vA;gl_FragColor=vec4(col*a,a);}'});
const MOTES=new THREE.Points(moteGeo,moteMat);MOTES.frustumCulled=false;scene.add(MOTES);
function updMotes(dt){const e=ENV_CUR||'day';const want=(S.quality==='high'||S.quality==='ultra')&&(state==='play'||state==='cine')&&/dawn|day|dusk|overcast|interior/.test(e);
  moteMat.uniforms.op.value=lerp(moteMat.uniforms.op.value,want?(e==='interior'?.5:.3):0,Math.min(1,dt*2));MOTES.visible=moteMat.uniforms.op.value>.01;
  moteMat.uniforms.t.value+=dt;moteMat.uniforms.cam.value.copy(camera.position);moteMat.uniforms.col.value.copy(sun.color).lerp(new THREE.Color(1,1,1),.4);moteMat.uniforms.sz.value=renderer.getPixelRatio();}
// distant battle smoke on the horizon
function addHorizonSmoke(def){return;/* replaced by B15 GPU smoke columns */if(!LV||/interior/.test(def.env||''))return;const n=def.env==='night'||def.env==='snowNight'?2:4;for(let i=0;i<n;i++){const a=rnd(0,Math.PI*2),r=rnd(150,190);const p=new V3(Math.sin(a)*r,0,Math.cos(a)*r);p.y=H(Math.max(-130,Math.min(130,p.x)),Math.max(-130,Math.min(130,p.z)));LV.emit.push({pos:p,type:'bsmoke',rate:rnd(.35,.6),t:0,ttl:1e9});}emitters.length=0;emitters.push(...LV.emit);}
// automatic graphics quality for phones (steps up when there is headroom)
const AQ={t:0,f:0,changes:0,cool:12};
function updAutoQ(dt){if(!isTouch||S.autoQ===false||state!=='play'||AQ.changes>=3)return;AQ.cool-=dt;if(AQ.cool>0)return;AQ.t+=dt;AQ.f++;if(AQ.t<10)return;const fps=AQ.f/AQ.t;AQ.t=0;AQ.f=0;
  const order=['low','medium','high'];const i=order.indexOf(S.quality);if(i<0)return;let to=null;if(fps>52&&i<2)to=order[i+1];else if(fps<22&&i>0)to=order[i-1];if(!to)return;
  S.quality=to;AQ.changes++;AQ.cool=20;try{localStorage.setItem('ir_settings',JSON.stringify(S));}catch(e){}applySettings();banner('GRAPHICS: '+({low:'SMOOTH',medium:'BALANCED',high:'HD'})[to],'Auto-tuned for your device','');}
function updGfx(dt){updPost(dt);updBlobs();updMotes(dt);updAutoQ(dt);}

/* ================= BUILD 0.9: real footsteps, PUBG-style spotting, aim feel, bullet cam ================= */
// ---- recorded footsteps (CC0, Kenney) ----
const STEPK=['grass','concrete','snow','wood','carpet','sand','water'];const STEPB={};let stepLoading=false;
function loadSteps(){if(stepLoading||!A.ctx)return;stepLoading=true;for(const k of STEPK){STEPB[k]=[];for(let i=0;i<5;i++)fetch(BASE+'audio/fx/step_'+k+'_'+i+'.mp3').then(r=>r.ok?r.arrayBuffer():null).then(b=>b?A.ctx.decodeAudioData(b):null).then(buf=>{if(buf)STEPB[k].push(buf);}).catch(()=>{});}}
const _dn=new V3(0,-1,0);
function stepSurface(p){if(CUR===1&&p.z>39.3)return 'water';if(LV&&LV.def&&LV.def.sand&&p.y<60){const r0=castShot(new V3(p.x,p.y+.6,p.z),_dn,1.4,statics);if(!r0||r0.terrain)return 'sand';}if(LV&&LV.water&&p.y<LV.water.position.y+.15)return 'water';
  const env=ENV_CUR||'day';if(CUR===1&&p.z>-12)return 'sand';
  const r=castShot(new V3(p.x,p.y+.6,p.z),_dn,1.4,statics);if(r&&!r.terrain){const s=surfOf(r.obj);if(s==='wood')return 'wood';if(s==='metal'||s==='stone'||s==='concrete')return 'concrete';}
  if(/snow/.test(env))return 'snow';if(ENV[env]&&ENV[env].inside)return r&&!r.terrain&&Math.random()<.5?'wood':'concrete';return 'grass';}
let lastStepI=-1;
function playStep(kind,vol,pos,rate){if(!A.ctx)return false;loadSteps();const L=STEPB[kind];if(!L||!L.length)return false;const c=A.ctx;let i=(Math.random()*L.length)|0;if(i===lastStepI&&L.length>1)i=(i+1)%L.length;lastStepI=i;
  const s=c.createBufferSource();s.buffer=L[i];s.playbackRate.value=(rate||1)*rnd(.92,1.08);const g=c.createGain();g.gain.value=vol;const t=c.currentTime;
  let out=A.sfx;if(pos){const dist=pos.distanceTo(camera.position);out=spatial({pos},dist,t,.4);g.gain.value=vol/(1+dist*.09);const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=Math.max(900,9000/(1+dist*.12));s.connect(f);f.connect(g);}else s.connect(g);
  g.connect(out);s.start(t);return true;}
const _oldStep=SND.step;
SND.step=(water)=>{const kind=water?'water':stepSurface(pl.pos);let v=pl.sprint?.95:.7;if(pl.stance===1)v*=.45;if(pl.ads>.5)v*=.7;if(kind==='snow'||kind==='sand')v*=.9;
  if(!playStep(kind,v*1.1,null,pl.sprint?1.05:1))_oldStep(water);
  if(pl.sprint&&Math.random()<.5)sfxN({f0:3800,f1:1600,d:.07,vol:.035,type:'bandpass',q:3});};
// ---- enemy footsteps you can hear (and see on the footstep ring) ----
function updEnemySteps(dt){if(state!=='play')return;let n=0;for(const e of enemies){if(!e.alive||e.delay>0){e._lp=null;continue;}const d=e.pos.distanceTo(pl.pos);
  if(!e._lp){e._lp=e.pos.clone();continue;}const mv=Math.hypot(e.pos.x-e._lp.x,e.pos.z-e._lp.z);e._lp.copy(e.pos);if(mv<.004||mv>3)continue;e._sp=(e._sp||0)+mv;
  if(e._sp>1.45){e._sp=0;if(d<28){e.heardT=time+.9;if(n<3){n++;playStep(stepSurface(e.pos),.9,e.pos.clone().add(new V3(0,.1,0)));}}}}}
// ---- spotting ----
const SPOT={scan:0,pop:0,popEl:null,ring:[],edge:[],AIMK:1,over:null};
function headPt(e){const h=e.s&&e.s.hit&&e.s.hit.find(h=>h.userData.part==='head');if(h){h.updateWorldMatrix(true,false);return h.getWorldPosition(new V3());}return e.pos.clone().add(new V3(0,1.65-(e.crouch||0)*.55,0));}
function spotPopup(txt){if(!SPOT.popEl){const d=document.createElement('div');d.id='spotPop';$('hud').appendChild(d);SPOT.popEl=d;}const el=SPOT.popEl;el.textContent=txt;el.classList.remove('on');void el.offsetWidth;el.classList.add('on');}
function spotEnemy(e,dur,announce){const was=e.spotT>time;e.spotT=Math.max(e.spotT||0,time+dur);if(!was&&announce&&time>SPOT.pop){SPOT.pop=time+2.5;spotPopup('ENEMY SPOTTED · '+Math.round(e.pos.distanceTo(pl.pos))+'m');try{SND.spotPing();}catch(_){}}}
function updSpotting(dt){if(state!=='play'){SPOT.AIMK=1;SPOT.over=null;return;}const o=eyePos(),f=camFwd();
  // enemies that fire are revealed (muzzle flash)
  for(const e of enemies){if(!e.alive)continue;if(time-(e.lastFire||-9)<.25&&!(e.spotT>time+2.5)){const d=e.pos.distanceTo(pl.pos);if(d<200&&!blocked(o,chestPos(e)))spotEnemy(e,3,false);}}
  SPOT.scan-=dt;if(SPOT.scan<=0){SPOT.scan=.12;let best=null,ba=1;SPOT.AIMK=1;
    for(const e of enemies){if(!e.alive||e.delay>0)continue;const c=chestPos(e);const v=c.clone().sub(o);const L=v.length();if(L>180)continue;v.normalize();const a=Math.acos(clamp(v.dot(f),-1,1));
      const lim=Math.max(.012,Math.min(.09,1.2/L));if(a<.075&&a<ba&&!blocked(o,c)){ba=a;best=e;}}
    SPOT.over=best;if(best){spotEnemy(best,5,true);if(isTouch&&S.aimAssist)SPOT.AIMK=pl.ads>.5?.5:.68;}}
  const xh=$('xh');if(xh)xh.classList.toggle('foe',!!SPOT.over);}
// aim magnetism: bend the shot toward a target that is already almost under the crosshair (touch)
function magnetDir(o){const f=camFwd();if(!isTouch||!S.aimAssist)return f;let best=null,ba=pl.ads>.5?.04:.055;
  for(const e of enemies){if(!e.alive)continue;for(const p of [headPt(e),chestPos(e)]){const v=p.clone().sub(o);const L=v.length();if(L>120)continue;v.normalize();const a=Math.acos(clamp(v.dot(f),-1,1));if(a<ba&&!blocked(o,p)){ba=a;best=v;}}}
  return best?f.lerp(best,.85).normalize():f;}
// ---- marks: enemy markers with distance, off-screen arrows, footstep ring ----
function ensureEl(arr,i,cls,parent){if(!arr[i]){const d=document.createElement('div');d.className=cls;(parent||$('marks')).appendChild(d);arr[i]=d;}return arr[i];}
function updMarks(){let i=0,j=0,k=0;const show=state==='play'&&!BCAM.on;const W=innerWidth,Hh=innerHeight;
  if(show){if(RECON.until>time){for(const e of enemies)if(e.alive&&e.pos.distanceTo(pl.pos)<170)e.spotT=RECON.until;}
    const list=enemies.filter(e=>e.alive&&e.spotT>time).sort((a,b)=>a.pos.distanceTo(pl.pos)-b.pos.distanceTo(pl.pos)).slice(0,14);
    if(SQ.markTank&&SQ.markTank.alive&&SQ.markT>time)list.push({pos:SQ.markTank.g.position,tank:1});if(U.ping&&U.ping.t>time)list.push({pos:U.ping.p,ping:1});
    for(const e of list){const wp=e.pos.clone().add(new V3(0,e.tank?3.4:e.ping?0:2.3,0));const p=wp.clone().project(camera);const dist=Math.round(e.pos.distanceTo(pl.pos));
      const on=p.z<1&&Math.abs(p.x)<1&&Math.abs(p.y)<1;
      if(on){const el=markEl(i++);el.style.display='block';el.className='emark'+(e.ping?' ping':e===SQ.mark?' tgt':'')+(e.tank?' tank':'');el.style.left=((p.x*.5+.5)*W)+'px';el.style.top=((-p.y*.5+.5)*Hh)+'px';el.dataset.d=e.ping?'':dist+'m';}
      else if(!e.ping&&dist<160){const a=ensureEl(SPOT.edge,j++,'earrow');const v=e.pos.clone().sub(camera.position);const yw=pl.yaw;const lx=v.x*Math.cos(yw)-v.z*Math.sin(yw),lz=-v.x*Math.sin(yw)-v.z*Math.cos(yw);
        const ang=Math.atan2(lx,lz);const rx=W*.42,ry=Hh*.38;a.style.display='block';a.style.left=(W/2+Math.sin(ang)*rx)+'px';a.style.top=(Hh/2-Math.cos(ang)*ry)+'px';a.style.setProperty('--r',ang+'rad');a.dataset.d=dist+'m';}}
    // footstep ring (PUBG style)
    for(const e of enemies){if(!e.alive||!(e.heardT>time)||k>=6)continue;const v=e.pos.clone().sub(pl.pos);const yw=pl.yaw;const lx=v.x*Math.cos(yw)-v.z*Math.sin(yw),lz=-v.x*Math.sin(yw)-v.z*Math.cos(yw);const ang=Math.atan2(lx,lz);
      const el=ensureEl(SPOT.ring,k++,'fstep');const R=Math.min(W,Hh)*.2;el.style.display='block';el.style.left=(W/2+Math.sin(ang)*R)+'px';el.style.top=(Hh/2-Math.cos(ang)*R)+'px';el.style.transform=`rotate(${ang}rad)`;el.style.opacity=clamp((e.heardT-time)/.9,0,1)*(1-clamp(v.length()/28,0,.4));}}
  for(;i<MARKS.length;i++)MARKS[i].style.display='none';for(;j<SPOT.edge.length;j++)SPOT.edge[j].style.display='none';for(;k<SPOT.ring.length;k++)SPOT.ring[k].style.display='none';}
// last enemies of an objective get revealed and then push toward you, so nothing can stall a mission
function updStragglers(dt){if(state!=='play'||MODE)return;let grp=null;
  if(CUR===1&&mission.phase==='trench')grp=enemies.filter(e=>e.m1&&e.alive);
  else if(LV&&LV.def){const o=LV.def.objectives[LV.oi];if(o&&o.type==='clear'&&o.st&&!o.st.done){const g=o.spawn[0].g;grp=enemies.filter(e=>e.alive&&e.group===g);}}
  if(!grp||!grp.length||grp.length>3){U.strag=0;return;}U.strag=(U.strag||0)+dt;for(const e of grp){e.spotT=Math.max(e.spotT||0,time+1);}
  if(U.strag>25){U.strag=0;for(const e of grp){wake&&wake(e);if(e.perch||e.type==='mg'||e.boss)continue;e.trench=false;e.crouch=0;if(e.s&&e.s.rig)e.s.rig.position.y=0;const d=e.pos.distanceTo(pl.pos);
    const boxed=colliders.some(c=>e.pos.x>c.minx&&e.pos.x<c.maxx&&e.pos.z>c.minz&&e.pos.z<c.maxz&&c.maxy-c.miny>1.05&&e.pos.y+1>c.miny&&e.pos.y+1<c.maxy);if(d>70||boxed||e.pos.y<groundAt(e.pos.x,e.pos.z)-.8){const a=Math.atan2(e.pos.x-pl.pos.x,e.pos.z-pl.pos.z);const [x,z]=freeSpot(pl.pos.x+Math.sin(a)*30,pl.pos.z+Math.cos(a)*30,24,8);e.pos.set(x,groundAt(x,z),z);}
    e.target=new V3(pl.pos.x+rnd(-8,8),0,pl.pos.z+rnd(-8,8));}spotPopup('LAST ENEMIES MARKED');}}
// ---- bullet cam (slow-motion kill shot) ----
const BCAM={on:false,cool:0};let bcamDt=0;
const bulletMesh=(()=>{const g=new THREE.Group();const b=new THREE.Mesh(new THREE.CylinderGeometry(.004,.016,.085,12).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:0xe8c060}));
  const tr=new THREE.Mesh(new THREE.CylinderGeometry(.009,.001,1,10,1,true).rotateX(Math.PI/2).translate(0,0,.5),new THREE.MeshBasicMaterial({color:0xffe2b0,transparent:true,opacity:.32,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));
  const gl=new THREE.Mesh(new THREE.SphereGeometry(.024,12,8),new THREE.MeshBasicMaterial({color:0xffc070,transparent:true,opacity:.3,blending:THREE.AdditiveBlending,depthWrite:false}));gl.scale.set(1,1,2.2);g.add(b,tr,gl);g.userData.trail=tr;g.visible=false;return g;})();
function bulletCam(from,to,e,head){if(BCAM.on||S.slowmo===false||state!=='play')return;const now=performance.now()/1000;if(now<BCAM.cool)return;
  const L=from.distanceTo(to);if(L<3)return;BCAM.on=true;BCAM.t0=now;BCAM.from=from.clone();BCAM.to=to.clone();BCAM.e=e;BCAM.fly=clamp(.55+L/90,.7,1.4);BCAM.dur=BCAM.fly+1.25;BCAM.head=head;
  BCAM.side=Math.random()<.5?1:-1;chalEv('bcam');document.body.classList.add('bcam');if(bulletMesh.parent!==scene)scene.add(bulletMesh);bulletMesh.userData._vis=false;bulletMesh.frustumCulled=false;bulletMesh.traverse(o=>o.frustumCulled=false);VM.visible=false;bulletMesh.visible=true;try{SND.bcamWhoosh();}catch(_){}if(A.muffle)A.muffle.frequency.setTargetAtTime(1400,A.ctx.currentTime,.05);}
function bcamScale(){if(!BCAM.on)return 1;const k=performance.now()/1000-BCAM.t0;return k<BCAM.fly?.03:.22;}
function updBulletCam(){if(!BCAM.on)return;const k=performance.now()/1000-BCAM.t0;const dir=BCAM.to.clone().sub(BCAM.from).normalize();
  const side=new V3().crossVectors(dir,new V3(0,1,0)).normalize().multiplyScalar(BCAM.side);
  if(k<BCAM.fly){const u=ease(k/BCAM.fly);const bp=lp(BCAM.from,BCAM.to,u);bulletMesh.visible=true;bulletMesh.position.copy(bp);bulletMesh.lookAt(bp.clone().add(dir));bulletMesh.rotateZ(k*40);
    const tl=Math.min(4,BCAM.from.distanceTo(bp));bulletMesh.userData.trail.scale.set(1,1,tl);bulletMesh.userData.trail.position.set(0,0,0);bulletMesh.userData.trail.rotation.set(0,Math.PI,0);
    camera.position.copy(bp).addScaledVector(dir,-.35).addScaledVector(side,.28).add(new V3(0,.06,0));camera.lookAt(bp.clone().addScaledVector(dir,.5));
    if(Math.floor(k*20)!==Math.floor((k-.016)*20))emit('msmoke',bp.clone(),1);}
  else{if(bulletMesh.visible){bulletMesh.visible=false;emit('blood',BCAM.to,8);emit('bmist',BCAM.to,6,dir.clone().multiplyScalar(2.5));try{SND.bcamHit();}catch(_){}}
    const u=(k-BCAM.fly)/(BCAM.dur-BCAM.fly);const c=BCAM.to.clone().addScaledVector(dir,-2.6).addScaledVector(side,1.4+u*.8).add(new V3(0,.4+u*.4,0));camera.position.copy(c);camera.lookAt(BCAM.to.clone().add(new V3(0,-.3,0)));}
  if(camera.fov!==50){camera.fov=50;camera.updateProjectionMatrix();}if(ARMS)ARMS.wrap.visible=false;VM.visible=false;if(pl.vm)pl.vm.forEach(g=>g&&(g.visible=false));
  if(k>=BCAM.dur||state!=='play')endBulletCam();}
function endBulletCam(){BCAM.on=false;BCAM.cool=performance.now()/1000+5;bulletMesh.visible=false;scene.remove(bulletMesh);document.body.classList.remove('bcam');VM.visible=!TP;if(pl.vm&&pl.vm[pl.cur])pl.vm[pl.cur].visible=true;camera.fov=S.fov;camera.updateProjectionMatrix();if(A.muffle&&!(pl.deaf>0))A.muffle.frequency.setTargetAtTime(20000,A.ctx.currentTime,.2);}
SND.spotPing=()=>{if(!A.ctx)return;const c=A.ctx,t=c.currentTime;const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.setValueAtTime(1320,t);o.frequency.setValueAtTime(1760,t+.06);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.08,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+.18);o.connect(g);g.connect(A.sfx);o.start(t);o.stop(t+.2);};
SND.bcamWhoosh=()=>{sfxN({type:'bandpass',f0:600,f1:2400,d:.9,vol:.35,q:.8});sfxN({type:'lowpass',f0:220,f1:60,d:1.2,vol:.4});};
SND.bcamHit=()=>{sfxN({type:'lowpass',f0:900,f1:80,d:.5,vol:.7});};
// called every frame
function upd09(dt){updDebris(dt);updTankFx(dt);updScope(dt);updMusic(dt);updSnow(dt);updStealth(dt);updSqBar();updRevive(dt);updEnemySteps(dt);updSpotting(dt);updStragglers(dt);}

/* ================= LAST STAND (battle royale) ================= */
const BR_NAMES=['Krause','Becker','Hartmann','Vogel','Keller','Brandt','Lang','Ziegler','Busch','Roth','Kraft','Engel','Frank','Graf','Haas','Jung','Lorenz','Mayer','Otto','Pohl','Seidel','Thiel','Ullrich','Winter','Adler','Baumann','Fuchs','Kuhn'];
const BR_GUNS=['garand','carbine','springfield','thompson','greasegun','bar','trenchgun','kar98k','g43','mp40','stg44','enfield','sten','bren','ppsh','mosin'];
const BR_PH=[{wait:50,shrink:35,r:95,dps:1},{wait:40,shrink:30,r:60,dps:2},{wait:35,shrink:25,r:34,dps:4},{wait:30,shrink:20,r:16,dps:7},{wait:25,shrink:20,r:3,dps:11}];
let BRL=null;
const brGeo={box:new THREE.BoxGeometry(.55,.32,.38),pil:new THREE.CylinderGeometry(.05,.05,2.2,6,1,true)};
const BR_COL={weapon:0xe9c46a,ammo:0x9fc36a,bandage:0xf2f2f2,medkit:0xe5534b,helmet:0x6fa8dc,vest:0x4a78c2,nade:0x8a8f5a};
function brItem(){const r=Math.random();if(r<.28)return{t:'weapon',w:BR_GUNS[(Math.random()*BR_GUNS.length)|0]};if(r<.48)return{t:'ammo'};if(r<.62)return{t:'bandage',n:3};if(r<.68)return{t:'medkit'};
  const lv=Math.random()<.6?1:Math.random()<.75?2:3;if(r<.78)return{t:'helmet',lv};if(r<.88)return{t:'vest',lv};return{t:'nade',n:2};}
function brItemName(it){return it.t==='weapon'?WEAPONS[it.w].name:it.t==='ammo'?'AMMO PACK':it.t==='bandage'?'BANDAGES ×3':it.t==='medkit'?'FIRST AID KIT':it.t==='helmet'?'HELMET LV.'+it.lv:it.t==='vest'?'VEST LV.'+it.lv:'GRENADES ×2';}
function brSpawnLoot(n){const list=[];const near=colliders.filter(c=>c.maxy-c.miny>1.5&&Math.abs(c.minx)<118&&Math.abs(c.minz)<118);
  for(let i=0;i<n;i++){let x,z;if(near.length&&Math.random()<.6){const c=near[(Math.random()*near.length)|0];const side=(Math.random()*4)|0;x=side<2?(side?c.maxx+1:c.minx-1):rnd(c.minx,c.maxx);z=side>=2?(side===2?c.maxz+1:c.minz-1):rnd(c.minz,c.maxz);}else{x=rnd(-110,110);z=rnd(-110,110);}
    [x,z]=freeSpot(x,z,12,3);const it=brItem();const g=new THREE.Group();const col=BR_COL[it.t];
    const b=new THREE.Mesh(brGeo.box,new THREE.MeshStandardMaterial({color:it.t==='weapon'?0x5a4630:0x4d5238,roughness:.8}));b.position.y=.16;b.castShadow=true;
    const band=new THREE.Mesh(new THREE.BoxGeometry(.57,.07,.4),new THREE.MeshBasicMaterial({color:col}));band.position.y=.2;
    const p=new THREE.Mesh(brGeo.pil,new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.28,blending:THREE.AdditiveBlending,depthWrite:false}));p.position.y=1.1;
    g.add(b,band,p);g.position.set(x,groundAt(x,z),z);g.rotation.y=rnd(0,6);scene.add(g);list.push({g,it,x,z,taken:false});}
  return list;}
function brZoneMesh(){const m=new THREE.Mesh(new THREE.CylinderGeometry(1,1,90,96,1,true),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{t:{value:0}},
  vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform float t;varying vec2 vU;void main(){float s=.5+.5*sin(vU.y*60.-t*2.+vU.x*200.);float a=(.16+.08*s)*(1.-smoothstep(.55,1.,vU.y));gl_FragColor=vec4(.25,.55,1.,a);}'}));
  m.position.y=20;m.renderOrder=3;scene.add(m);return m;}
function brHudEls(){const mk=(id,parent)=>{let d=$(id);if(!d){d=document.createElement('div');d.id=id;(parent||$('hud')).appendChild(d);}return d;};
  const heal=$('tHeal')||(()=>{const d=document.createElement('div');d.className='tb';d.id='tHeal';d.textContent='HEAL';$('touch').appendChild(d);tbtn('tHeal',()=>brHeal());return d;})();
  return{top:mk('brHud'),arm:mk('brArm'),para:mk('brPara'),zone:mk('brZone'),heal,tint:mk('brTint',document.body),bar:mk('brHealBar')};}
function beginBR(map){const def=LEVELS[map];MODE.total=30;MODE.virt=30-1-14;MODE.ph=-1;MODE.phT=25;MODE.shr=0;
  MODE.c0={x:0,z:0,r:175};MODE.c1={x:0,z:0,r:175};MODE.cur={x:0,z:0,r:175};MODE.out=0;MODE.zoneT=0;
  BRL={loot:brSpawnLoot(48),near:null,zone:brZoneMesh(),meds:{bandage:0,medkit:0},heal:null,els:brHudEls(),botT:3,vT:20,canopy:null};
  // bots
  for(let i=0;i<14;i++){let x,z;for(let k=0;k<10;k++){x=rnd(-110,110);z=rnd(-110,110);if(Math.hypot(x,z)>20)break;}[x,z]=freeSpot(x,z,12,6);
    const e=spawnEnemy(x,z,'rifle',{group:'w',counts:false,wid:BR_GUNS[(Math.random()*BR_GUNS.length)|0]});e.aware=false;e.mode=true;e.br=true;e.brName=BR_NAMES[i%BR_NAMES.length];e.hp*=1.15;}
  // drop the player from the sky
  const a=Math.random()*Math.PI*2;const sx=Math.sin(a)*rnd(30,90),sz=Math.cos(a)*rnd(30,90);resetPlayer(new V3(sx,0,sz),a+Math.PI);
  pl.pos.y=H(sx,sz)+150;pl.onG=false;pl.para={open:false};pl.pitch=-.9;pl.arm={h:0,hd:0,v:0,vd:0};
  pl.ws.forEach(ws=>{ws.res=Math.round(ws.res*.4);});pl.nades=0;
  const can=new THREE.Mesh(new THREE.SphereGeometry(3.2,16,8,0,Math.PI*2,0,Math.PI*.42),new THREE.MeshStandardMaterial({color:0x7a7f55,side:THREE.DoubleSide,roughness:.9}));can.scale.y=.55;can.visible=false;scene.add(can);BRL.canopy=can;
  document.body.classList.add('br');setObj('<b>LAST STAND</b> — loot up, stay inside the zone, be the last one alive');$('modeHud').style.display='none';BRL.els.top.style.display='flex';
  enterPlay();banner('LAST STAND',def.title+' · 30 soldiers · 1 survivor','gold');SND.bcamWhoosh&&SND.bcamWhoosh();}
function brAlive(){return enemies.filter(e=>e.alive&&e.br).length+MODE.virt+(pl.alive?1:0);}
function brEliminate(e,by){if(!e.alive)return;killEnemy(e,false,false,false,'br');feed(`<b>${by||BR_NAMES[(Math.random()*BR_NAMES.length)|0]}</b> ▸ ${e.brName||'Soldier'}`);}
function brTake(){const L=BRL.near;if(!L||L.taken)return;const it=L.it;let ok=true;
  if(it.t==='weapon'){const nw=WEAPONS[it.w];const slot=nw.cls==='pistol'?1:(pl.wdef[0].id===it.w?0:pl.cur===1&&pl.wdef[1].cls==='pistol'?0:pl.cur);const old=pl.wdef[slot].id;equip(slot,it.w,{},true);pl.ws[slot].res=Math.round(pl.wdef[slot].res*.6);if(slot!==pl.cur)switchW(slot);L.it={t:'weapon',w:old};ok=false;}
  else if(it.t==='ammo'){pl.ws.forEach((ws,i)=>ws.res=Math.min(ws.res+pl.wdef[i].mag*3,pl.wdef[i].res*1.5|0));}
  else if(it.t==='bandage')BRL.meds.bandage+=it.n;else if(it.t==='medkit')BRL.meds.medkit++;
  else if(it.t==='helmet'){if(it.lv<pl.arm.h&&pl.arm.hd>0){ok=false;banner('','You already wear a better helmet','');return;}pl.arm.h=it.lv;pl.arm.hd=60+it.lv*40;}
  else if(it.t==='vest'){if(it.lv<pl.arm.v&&pl.arm.vd>0){ok=false;banner('','You already wear a better vest','');return;}pl.arm.v=it.lv;pl.arm.vd=80+it.lv*60;}
  else if(it.t==='nade')pl.nades=Math.min(6,pl.nades+it.n);
  SND.reload();xp('+ '+brItemName(it));if(ok){L.taken=true;scene.remove(L.g);}else{const band=L.g.children[1];band.material.color.setHex(BR_COL.weapon);}}
function brHeal(){if(!BRL||BRL.heal||pl.hp>=100||!pl.alive)return;let k=null;if(BRL.meds.medkit>0&&(pl.hp<60||BRL.meds.bandage===0))k='medkit';else if(BRL.meds.bandage>0&&pl.hp<75)k='bandage';else if(BRL.meds.medkit>0)k='medkit';if(!k){banner('','Bandages only heal up to 75 HP','');return;}
  BRL.heal={k,t:0,dur:k==='medkit'?5:3};SND.click();}
function brArmor(d){if(!pl.arm)return d;let out=d;if(pl.arm.v&&pl.arm.vd>0){const k=[0,.3,.4,.55][pl.arm.v];out*=1-k;pl.arm.vd-=d*k*1.6;if(pl.arm.vd<=0){pl.arm.v=0;banner('','Vest destroyed!','');}}
  if(pl.arm.h&&pl.arm.hd>0){const k=[0,.08,.12,.18][pl.arm.h];out*=1-k;pl.arm.hd-=d*k*2;if(pl.arm.hd<=0){pl.arm.h=0;banner('','Helmet destroyed!','');}}return out;}
function brCircleNext(){const p=BR_PH[MODE.ph];const prev=MODE.c1;const maxOff=Math.max(0,prev.r-p.r);const a=Math.random()*Math.PI*2,d=Math.random()*maxOff*.8;
  let x=clamp(prev.x+Math.sin(a)*d,-110+p.r*.3,110-p.r*.3),z=clamp(prev.z+Math.cos(a)*d,-110+p.r*.3,110-p.r*.3);MODE.c0={...MODE.cur};MODE.c1={x,z,r:p.r};}
function updBR(dt){const els=BRL.els;
  // zone phases
  MODE.phT-=dt;if(MODE.shr>0){MODE.shr-=dt;const p=BR_PH[MODE.ph];const k=1-Math.max(0,MODE.shr)/p.shrink;MODE.cur={x:lerp(MODE.c0.x,MODE.c1.x,k),z:lerp(MODE.c0.z,MODE.c1.z,k),r:lerp(MODE.c0.r,MODE.c1.r,k)};if(MODE.shr<=0){MODE.phT=(BR_PH[MODE.ph+1]||{wait:1e9}).wait;}}
  else if(MODE.phT<=0&&MODE.ph<BR_PH.length-1){if(MODE.ph<0||MODE.announced){MODE.ph++;brCircleNext();MODE.announced=false;MODE.phT=BR_PH[MODE.ph].wait;banner('ZONE '+(MODE.ph+1),'The safe zone has been marked on the map','');}
    else{MODE.shr=BR_PH[MODE.ph].shrink;MODE.announced=true;banner('ZONE SHRINKING','Get inside the white circle!','');}}
  const z=BRL.zone;z.position.set(MODE.cur.x,20,MODE.cur.z);z.scale.set(MODE.cur.r,1,MODE.cur.r);z.material.uniforms.t.value+=dt;
  const dps=MODE.ph<0?1:BR_PH[Math.max(0,MODE.ph)].dps;const out=Math.hypot(pl.pos.x-MODE.cur.x,pl.pos.z-MODE.cur.z)>MODE.cur.r;
  els.tint.style.opacity=out&&pl.alive?.5:0;if(out&&pl.alive&&!pl.para){MODE.zoneT+=dt;if(MODE.zoneT>1){MODE.zoneT=0;if(!window.__god){pl.hp-=dps;pl.lastHurt=time;SND.hurt();if(pl.hp<=0)die();}}}
  // parachute
  if(pl.para){const g=H(pl.pos.x,pl.pos.z);const alt=pl.pos.y-g;if(!pl.para.open&&alt<70){pl.para.open=true;SND.bcamWhoosh&&SND.bcamWhoosh();banner('','Parachute open','');}
    els.para.style.display='block';els.para.innerHTML=`<b>${Math.round(alt)} m</b><span>${pl.para.open?'PARACHUTE':'FREEFALL'}</span><i style="height:${clamp(alt/150*100,0,100)}%"></i>`;
    BRL.canopy.visible=pl.para.open;BRL.canopy.position.set(pl.pos.x,pl.pos.y+pl.eye+5.5,pl.pos.z);if(!pl.para.open&&Math.random()<dt*3)sfxN({type:'bandpass',f0:900,f1:500,d:.5,vol:.12,q:.6});
    if(pl.onG||alt<.3){pl.para=null;BRL.canopy.visible=false;els.para.style.display='none';banner('LANDED','Find weapons and armour','');}}
  // loot
  BRL.near=null;let nd=2;for(const L of BRL.loot){if(L.taken)continue;L.g.children[2].material.opacity=.22+.12*Math.sin(time*3+L.x);const d=Math.hypot(pl.pos.x-L.x,pl.pos.z-L.z);if(d<nd){nd=d;BRL.near=L;}}
  // healing
  if(BRL.heal){const h=BRL.heal;h.t+=dt;els.bar.style.display='block';els.bar.innerHTML=`<span>${h.k==='medkit'?'FIRST AID KIT':'BANDAGE'}</span><i style="width:${h.t/h.dur*100}%"></i>`;
    if(pl.lastShot>time-.1||pl.sprint){BRL.heal=null;els.bar.style.display='none';}else if(h.t>=h.dur){if(h.k==='medkit'){BRL.meds.medkit--;pl.hp=100;}else{BRL.meds.bandage--;pl.hp=Math.min(75,pl.hp+20);}BRL.heal=null;els.bar.style.display='none';SND.click();}}
  else els.bar.style.display='none';
  els.heal.style.display=isTouch&&(BRL.meds.bandage+BRL.meds.medkit)>0&&pl.hp<100?'flex':'none';els.heal.innerHTML=`HEAL<br><small>${BRL.meds.bandage}·${BRL.meds.medkit}</small>`;
  // bots: roam to loot / into the zone; off-screen fights; zone damage
  BRL.botT-=dt;if(BRL.botT<=0){BRL.botT=1;const c=MODE.ph>=0?MODE.c1:MODE.cur;
    for(const e of enemies){if(!e.alive||!e.br)continue;const dPl=e.pos.distanceTo(pl.pos);const outZ=Math.hypot(e.pos.x-MODE.cur.x,e.pos.z-MODE.cur.z)>MODE.cur.r;
      if(outZ){e.zd=(e.zd||0)+dps;if(e.zd>e.hp*.8){brEliminate(e,'The zone');continue;}}
      if((!e.aware||dPl>70)&&(!e.target||outZ&&Math.random()<.3||Math.random()<.04)){const a=Math.random()*Math.PI*2,r=Math.random()*c.r*.8;const [x,y]=freeSpot(clamp(c.x+Math.sin(a)*r,-118,118),clamp(c.z+Math.cos(a)*r,-118,118),8,4);e.target=new V3(x,0,y);e.trench=false;e.crouch=0;}}
    const far=enemies.filter(e=>e.alive&&e.br&&e.pos.distanceTo(pl.pos)>75);if(far.length>=2&&Math.random()<.09+MODE.ph*.03){const a=far[(Math.random()*far.length)|0];const b=far.find(o=>o!==a&&o.pos.distanceTo(a.pos)<70);if(b)brEliminate(b,a.brName);}
    BRL.vT-=1;if(MODE.virt>0&&BRL.vT<=0){BRL.vT=rnd(8,20)/(1+Math.max(0,MODE.ph)*.4);MODE.virt--;feed(`<b>${BR_NAMES[(Math.random()*BR_NAMES.length)|0]}</b> ▸ ${BR_NAMES[(Math.random()*BR_NAMES.length)|0]}`);}
    if(MODE.ph>=3&&MODE.virt>0){MODE.virt--;}}
  // HUD
  const alive=brAlive();const tl=MODE.shr>0?'SHRINKING':MODE.ph>=BR_PH.length-1&&MODE.announced?'FINAL':(MODE.announced||MODE.ph<0?'ZONE IN ':'SHRINK IN ')+Math.ceil(Math.max(0,MODE.phT))+'s';
  els.top.innerHTML=`<span class="al"><b>${alive}</b> ALIVE</span><span class="kl"><b>${stats.kills}</b> KILLS</span><span class="zn">${tl}</span>`;
  const A=pl.arm;els.arm.innerHTML=`<span class="${A.h?'on':''}">⛑ ${A.h?'LV'+A.h:'—'}${A.h?`<i style="width:${clamp(A.hd/(60+A.h*40)*100,0,100)}%"></i>`:''}</span><span class="${A.v?'on':''}">🦺 ${A.v?'LV'+A.v:'—'}${A.v?`<i style="width:${clamp(A.vd/(80+A.v*60)*100,0,100)}%"></i>`:''}</span>`;
  if(out&&pl.alive)els.zone.style.display='block',els.zone.textContent='OUTSIDE THE ZONE · −'+dps+' HP/s';else els.zone.style.display='none';
  if(pl.alive&&alive<=1&&!MODE.over){MODE.win=true;endMode();}}
function brMinimap(m,P,sc){if(!MODE||MODE.kind!=='br')return;const c=MODE.cur;let [x,z]=P(c.x,c.z);m.strokeStyle='rgba(90,160,255,.95)';m.lineWidth=2;m.beginPath();m.arc(x,z,c.r*sc,0,7);m.stroke();
  if(MODE.ph>=0){[x,z]=P(MODE.c1.x,MODE.c1.z);m.strokeStyle='rgba(255,255,255,.9)';m.lineWidth=1.5;m.beginPath();m.arc(x,z,MODE.c1.r*sc,0,7);m.stroke();}
  if(BRL)for(const L of BRL.loot){if(L.taken)continue;const d=Math.hypot(L.x-pl.pos.x,L.z-pl.pos.z);if(d>45)continue;[x,z]=P(L.x,L.z);m.fillStyle='#'+BR_COL[L.it.t].toString(16).padStart(6,'0');m.fillRect(x-1.5,z-1.5,3,3);}}
function endBR(){if(!BRL)return;document.body.classList.remove('br');for(const L of BRL.loot)scene.remove(L.g);scene.remove(BRL.zone);if(BRL.canopy)scene.remove(BRL.canopy);const e=BRL.els;['top','arm','para','zone','bar'].forEach(k=>e[k].style.display='none');e.tint.style.opacity=0;e.heal.style.display='none';pl.para=null;pl.arm=null;BRL=null;}

/* ================= DESTRUCTION + LASTING BATTLE DAMAGE ================= */
const DEB={pool:[],live:[],mats:{}};
(()=>{const geo=new THREE.BoxGeometry(1,1,1);const M=(c,r=.85,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});DEB.mats={sandbag:M(0x8a7a56),crate:M(0x6b5434),barrel:M(0x5a3a26,.6,.5),wire:M(0x555555,.5,.7)};
  for(let i=0;i<180;i++){const m=new THREE.Mesh(geo,DEB.mats.crate);m.visible=false;m.castShadow=true;m.userData={v:new V3(),w:new V3(),rest:false};DEB.pool.push(m);}})();
function debris(p,kind,n,power){for(let i=0;i<n;i++){let m=DEB.pool.find(o=>!o.visible);if(!m){m=DEB.live.shift();if(!m)return;}if(m.parent!==scene)scene.add(m);m.material=DEB.mats[kind]||DEB.mats.crate;
  const s=kind==='sandbag'?rnd(.22,.4):kind==='wire'?rnd(.05,.12):rnd(.12,.32);m.scale.set(s*rnd(.7,1.4),s*(kind==='sandbag'?.55:rnd(.3,1)),s*rnd(.7,1.4));m.position.copy(p).add(new V3(rnd(-.5,.5),rnd(.1,.8),rnd(-.5,.5)));
  m.rotation.set(rnd(0,6),rnd(0,6),rnd(0,6));const u=m.userData;u.v.set(rnd(-1,1),rnd(.6,1.4),rnd(-1,1)).normalize().multiplyScalar(rnd(3,7)*power);u.w.set(rnd(-9,9),rnd(-9,9),rnd(-9,9));u.rest=false;m.visible=true;DEB.live.push(m);}}
function updDebris(dt){for(const m of DEB.live){const u=m.userData;if(u.rest||!m.visible)continue;u.v.y-=16*dt;m.position.addScaledVector(u.v,dt);m.rotation.x+=u.w.x*dt;m.rotation.y+=u.w.y*dt;m.rotation.z+=u.w.z*dt;
  const g=H(m.position.x,m.position.z)+m.scale.y*.5;if(m.position.y<=g){m.position.y=g;if(Math.abs(u.v.y)<2){u.rest=true;m.rotation.x=0;m.rotation.z=0;}else{u.v.y*=-.3;u.v.x*=.5;u.v.z*=.5;u.w.multiplyScalar(.5);}}}}
// scorch marks + shallow craters that stay for the whole mission
const SCORCH=(()=>{const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,uniforms:{},
  vertexShader:'attribute float seed;varying vec2 vU;varying float vS;void main(){vU=uv*2.-1.;vS=seed;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 vU;varying float vS;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2))+vS*91.)*43758.5);}void main(){float r=length(vU);float a=atan(vU.y,vU.x);float edge=.75+.18*sin(a*7.+vS*20.)+.08*sin(a*13.+vS*7.);float k=1.-smoothstep(edge*.55,edge,r);float ring=smoothstep(.15,.45,r)*(1.-smoothstep(.45,.7,r));float n=h(floor(vU*14.));gl_FragColor=vec4(vec3(.05,.04,.03)+ring*.06,k*(.78+.2*n));}'});
  const g=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);const sd=new Float32Array(60);for(let i=0;i<60;i++)sd[i]=Math.random();g.setAttribute('seed',new THREE.InstancedBufferAttribute(sd,1));
  const m=new THREE.InstancedMesh(g,mat,60);m.count=0;m.frustumCulled=false;m.renderOrder=1;return{m,i:0};})();
function addScorch(p,big){if(SCORCH.m.parent!==scene)scene.add(SCORCH.m);const s=big?rnd(4.5,6):rnd(2.4,3.2);const y=H(p.x,p.z);if(Math.abs(p.y-y)>1.5)return;const M=new THREE.Matrix4().compose(new V3(p.x,y+.05,p.z),new THREE.Quaternion().setFromAxisAngle(new V3(0,1,0),rnd(0,6)),new V3(s,1,s));
  SCORCH.m.setMatrixAt(SCORCH.i%60,M);SCORCH.i++;SCORCH.m.count=Math.min(60,SCORCH.i);SCORCH.m.instanceMatrix.needsUpdate=true;}
function clearScorch(){SCORCH.i=0;SCORCH.m.count=0;for(const m of DEB.live)m.visible=false;DEB.live.length=0;}
function destroyD(d,p,power){if(d.dead)return;d.dead=true;for(const o of d.objs)o.visible=false;for(const c of d.cols){const i=colliders.indexOf(c);if(i>=0)colliders.splice(i,1);}
  for(const s of d.stat){const i=statics.indexOf(s);if(i>=0)statics.splice(i,1);}rebuildHit();const c=new V3(d.x,H(d.x,d.z)+.4,d.z);
  debris(c,d.kind,d.kind==='sandbag'?12:d.kind==='wire'?6:9,power||1);emit('dust',c,d.kind==='sandbag'?10:6);emit('dirt',c,4);
  if(d.kind==='crate'){sfxN({type:'bandpass',f0:1800,f1:400,d:.35,vol:.5,q:1.2,pos:c,dist:c.distanceTo(camera.position)});}
  else if(d.kind==='sandbag'){sfxN({type:'lowpass',f0:700,f1:120,d:.5,vol:.55,pos:c,dist:c.distanceTo(camera.position)});}
  if(d.kind==='barrel'){setTimeout(()=>{if(state==='play'||state==='cine')explode(c.clone().add(new V3(0,.4,0)),false,d.owner||null);},rnd(120,320));}
  if(d.owner==='player')chalEv('destroy');if(state==='play'&&d.kind!=='wire'&&c.distanceTo(pl.pos)<25&&Math.random()<.4)xp(d.kind==='sandbag'?'COVER DESTROYED':d.kind==='barrel'?'BARREL!':'CRATE SMASHED');}
function blastDestroy(p,big,owner){if(!LV||!LV.destr)return;const R=big?6.5:4.5;for(const d of LV.destr){if(d.dead)continue;const dd=Math.hypot(d.x-p.x,d.z-p.z);if(dd>R)continue;d.hp-=(big?260:150)*(1-dd/R*.6);d.owner=owner;if(d.hp<=0)destroyD(d,p,big?1.4:1);}}
function shotDestroy(obj,dmg){if(!obj||!LV||!LV.destr)return;let o=obj;while(o&&!o.userData.destr)o=o.parent;if(!o)return;const d=o.userData.destr;if(d.dead||d.kind==='sandbag'||d.kind==='wire')return;d.hp-=dmg;d.owner='player';if(d.hp<=0)destroyD(d,null,.7);else if(d.kind==='crate')emit('dirt',new V3(d.x,H(d.x,d.z)+.6,d.z),1);}

/* ================= SQUAD COMMAND, CHARISMA, REVIVE (Freedom Fighters style) ================= */
const CH={v:0,lv:0,rec:0};const CH_LV=[0,25,60,110,180,260];
function chReset(){CH.v=0;CH.lv=0;CH.rec=0;updChHud();}
function chGain(n,why){if(BRL||(MODE&&MODE.kind==='tdm'))return;CH.v+=n;let lv=0;for(let i=0;i<CH_LV.length;i++)if(CH.v>=CH_LV[i])lv=i;
  if(lv>CH.lv){CH.lv=lv;chalEv('charisma',lv);banner('CHARISMA LEVEL '+lv,lv<=4?'A soldier joins your squad':'Your squad will follow you anywhere','gold');if(CH.rec<4&&state==='play'&&CUR!==1){CH.rec++;const a=Math.random()*Math.PI*2;const [x,z]=freeSpot(pl.pos.x-Math.sin(pl.yaw)*-6+Math.sin(a)*4,pl.pos.z+Math.cos(pl.yaw)*6+Math.cos(a)*4,12,5);const al=spawnAlly(x,z,pl.pos.x+rnd(-3,3),pl.pos.z+rnd(-3,3),0);al.hp=100;al.recruit=true;chat(al.name||'Recruit','Reporting in, Sergeant. Where do you need me?');}}
  updChHud();}
function updChHud(){let el=$('chHud');if(!el){el=document.createElement('div');el.id='chHud';$('hud').appendChild(el);}const nx=CH_LV[CH.lv+1];const pr=nx?(CH.v-CH_LV[CH.lv])/(nx-CH_LV[CH.lv]):1;
  el.innerHTML=`<span>${'★'.repeat(CH.lv)}<em>${'★'.repeat(5-CH.lv)}</em></span><i style="width:${Math.round(pr*100)}%"></i>`;el.style.display=BRL||(MODE&&MODE.kind==='tdm')?'none':'block';}
// one-tap command bar
function sqBar(){let el=$('sqBar');if(el)return el;el=document.createElement('div');el.id='sqBar';el.innerHTML='<button data-o="follow">FOLLOW</button><button data-o="hold">HOLD</button><button data-o="attack">ATTACK</button><button data-o="go">GO THERE</button>';$('hud').appendChild(el);
  const h=e=>{const b=e.target.closest('[data-o]');if(!b)return;e.preventDefault();e.stopPropagation();sqOrder(b.dataset.o);};el.addEventListener('touchstart',h,{passive:false});el.addEventListener('mousedown',h);return el;}
function sqOrder(o){if(state!=='play')return;if(o==='go'){const eye=eyePos(),d=camFwd();const r=castShot(eye,d,140,statics);let p=r?r.point.clone():eye.clone().addScaledVector(d,60);p.y=groundAt(p.x,p.z);
    SQ.orders='hold';SQ.holdPos=p;allies.forEach(a=>{a.target=null;a.hold=null;});U.ping={p:p.clone().add(new V3(0,.3,0)),t:time+6};say('KANE','Move up — take that position!',2.2,'cb_q_attack');reply('r_attack',CL.attack);SQ.go=true;}
  else{SQ.go=false;quickChat(o);}SND.ui();}
function updSqBar(){const el=sqBar();const n=allies.filter(a=>a.alive&&!a.hero&&a.delay<=0).length;const show=state==='play'&&n>0&&!BRL&&!BCAM.on;el.style.display=show?'flex':'none';if(!show)return;
  el.querySelectorAll('button').forEach(b=>b.classList.toggle('on',(b.dataset.o==='go'&&SQ.go&&SQ.orders==='hold')||(!SQ.go&&b.dataset.o===SQ.orders)));}
// revive downed squadmates
let RV={a:null,t:0,els:[]};
function updRevive(dt){if(state!=='play'){RV.t=0;return;}let near=null,nd=2.3;let i=0;
  for(const a of allies){if(!a.downed)continue;if(time>a.downUntil){a.downed=false;continue;}const d=Math.hypot(a.pos.x-pl.pos.x,a.pos.z-pl.pos.z);if(d<nd){nd=d;near=a;}
    const p=a.pos.clone().add(new V3(0,1.1,0)).project(camera);if(p.z<1&&Math.abs(p.x)<1&&Math.abs(p.y)<1){const el=ensureEl(RV.els,i++,'rmark');el.style.display='block';el.style.left=((p.x*.5+.5)*innerWidth)+'px';el.style.top=((-p.y*.5+.5)*innerHeight)+'px';el.textContent='✚ '+Math.ceil(a.downUntil-time)+'s';}}
  for(;i<RV.els.length;i++)RV.els[i].style.display='none';
  if(near&&pl.alive){const holding=keys['KeyE']||tState.act;$('prompt').style.display='block';$('ptxt').innerHTML=(isTouch?'Hold <kbd>HOLD</kbd>':'Hold <kbd>E</kbd>')+' to revive <b>'+(near.name||'squadmate')+'</b>';if(isTouch)$('tAct').style.display='flex';
    RV.t=holding?RV.t+dt:Math.max(0,RV.t-dt*2);$('pbar').firstChild.style.width=(RV.t/2.4*100)+'%';
    if(RV.t>=2.4){RV.t=0;near.downed=false;near.alive=true;near.hp=60;near.deathT=0;animRevive(near.s);near.s.rig.rotation.set(0,0,0);near.s.rig.position.y=0;near.target=null;$('prompt').style.display='none';$('tAct').style.display='none';
      chat(near.name||'Squadmate',['Thanks, Sarge. I owe you one.','I\'m good — let\'s move!','Back in the fight!'][(Math.random()*3)|0]);xp('+150 REVIVE');chalEv('revive');stats.score+=150;giveXP&&giveXP(150);chGain(12);SND.reload();}}
  else RV.t=0;}

/* ================= STEALTH (Mission 11: night raid) ================= */
const STL={det:0,lights:[],flares:[],sirenT:0,el:null};
function stealthOn(){return !!(LV&&LV.def&&LV.def.stealth&&!LV.alarm);}
function stPatrol(e,pts){e.aware=false;e.patrol=pts.map(p=>new V3(p[0],0,p[1]));e.pi=0;e.pwait=rnd(1,3);e.stealthy=true;}
function stSpawn(g,x,z,pts,wid){const e=spawnEnemy(x,z,'rifle',{group:g,counts:false,wid:wid||(Math.random()<.5?'kar98k':'mp40')});if(pts)stPatrol(e,pts);else{e.aware=false;e.stealthy=true;e.g.rotation.y=rnd(0,6.28);}return e;}
function stSearchlight(x,z,a0,a1){const y=H(x,z);const L=new THREE.SpotLight(0xfff4d8,320,90,.16,.5,1.4);L.position.set(x,y+5.5,z);const t=new THREE.Object3D();LV.root.add(t);L.target=t;LV.root.add(L);
  const cone=new THREE.Mesh(new THREE.ConeGeometry(Math.tan(.16)*60,60,24,1,true).translate(0,-30,0).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xfff0c8,transparent:true,opacity:.06,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));cone.position.copy(L.position);LV.root.add(cone);
  if(AS.has('searchlight')){const m=AS.clone('searchlight');m.position.set(x,y,z);LV.root.add(m);}const post=new THREE.Mesh(new THREE.CylinderGeometry(.12,.15,5.2,8),new THREE.MeshStandardMaterial({color:0x3a3a34}));post.position.set(x,y+2.6,z);LV.root.add(post);
  STL.lights.push({L,t,cone,a0,a1,ph:rnd(0,6),x,z,y:y+5.5,lit:false});}
function stFlare(x,z){const p=new V3(x,H(x,z)+2,z);const L=new THREE.PointLight(0xffe0d8,0,120,1.6);L.position.copy(p);scene.add(L);const s=new THREE.Mesh(new THREE.SphereGeometry(.35,8,6),new THREE.MeshBasicMaterial({color:0xfff2ee}));s.position.copy(p);scene.add(s);STL.flares.push({L,s,v:24,t:0});SND.whistle&&SND.whistle(p.distanceTo(pl.pos));}
function raiseAlarm(){if(!LV||LV.alarm)return;LV.alarm=true;banner('ALARM RAISED','The whole garrison is awake — fight your way through!','');STL.sirenT=7;
  for(const e of enemies)if(e.alive&&e.pos.distanceTo(pl.pos)<140){wake(e,rnd(.2,1.2));e.patrol=null;}
  for(let i=0;i<3;i++)setTimeout(()=>{if(state==='play'&&LV)stFlare(pl.pos.x+rnd(-30,30),pl.pos.z+rnd(-30,30));},i*1800);
  for(let i=0;i<5;i++){const a=Math.random()*Math.PI*2;const [x,z]=freeSpot(clamp(pl.pos.x+Math.sin(a)*60,-118,118),clamp(pl.pos.z+Math.cos(a)*60,-118,118),10,6);const e=spawnEnemy(x,z,'rifle',{group:'alarm',counts:false,wid:Math.random()<.5?'mp40':'stg44',target:new V3(pl.pos.x+rnd(-10,10),0,pl.pos.z+rnd(-10,10))});e.aware=true;}}
function stealthK(e){if(!LV||!LV.def||!LV.def.stealth)return 1;let k=.55;const lit=STL.lights.some(s=>s.lit);if(lit)k*=3.2;for(const f of STL.flares)if(f.L.intensity>50&&f.L.position.distanceTo(pl.pos)<60)k*=2.5;return k;}
function stealthFacing(e,d){if(!LV||!LV.def||!LV.def.stealth||d<3)return true;const fx=Math.sin(e.g.rotation.y),fz=Math.cos(e.g.rotation.y);return fx*(pl.pos.x-e.pos.x)/d+fz*(pl.pos.z-e.pos.z)/d>.15;}
function updStealth(dt){if(!LV||!LV.def||!LV.def.stealth||state!=='play'){if(STL.el)STL.el.style.display='none';return;}
  // patrol walking
  for(const e of enemies){if(!e.alive||e.aware!==false||!e.patrol)continue;if(!e.target){e.pwait-=dt;if(e.pwait<=0){e.pi=(e.pi+1)%e.patrol.length;e.target=e.patrol[e.pi].clone();e.pwait=rnd(2,4.5);}}}
  // searchlights sweep
  const ey=eyePos();for(const s of STL.lights){s.ph+=dt*(LV.alarm?.9:.35);const a=lerp(s.a0,s.a1,.5+.5*Math.sin(s.ph));const dist=38;s.t.position.set(s.x+Math.sin(a)*dist,H(s.x+Math.sin(a)*dist,s.z+Math.cos(a)*dist),s.z+Math.cos(a)*dist);
    s.cone.lookAt(s.t.position);const dir=s.t.position.clone().sub(s.L.position).normalize();const to=pl.pos.clone().add(new V3(0,.8,0)).sub(s.L.position);const L=to.length();to.normalize();s.lit=L<70&&dir.dot(to)>Math.cos(.17)&&!blocked(s.L.position,ey);
    if(s.lit&&!LV.alarm){STL.det+=dt*(pl.stance===2?.12:pl.stance===1?.25:.36);}}
  // flares
  for(let i=STL.flares.length-1;i>=0;i--){const f=STL.flares[i];f.t+=dt;if(f.v>0){f.s.position.y+=f.v*dt;f.v-=14*dt;}else{f.s.position.y-=1.2*dt;f.s.position.x+=.6*dt;}f.L.position.copy(f.s.position);f.L.intensity=f.t<1.5?f.t/1.5*900:f.t>11?Math.max(0,900*(1-(f.t-11)/2)):900*(.85+.15*Math.sin(f.t*30));if(f.t>13){scene.remove(f.L);scene.remove(f.s);STL.flares.splice(i,1);}}
  if(STL.sirenT>0){STL.sirenT-=dt;if(Math.floor(STL.sirenT*1.2)!==Math.floor((STL.sirenT+dt)*1.2)&&A.ctx){const c=A.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type='sawtooth';o.frequency.setValueAtTime(420,t);o.frequency.linearRampToValueAtTime(760,t+.4);o.frequency.linearRampToValueAtTime(420,t+.8);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.05,t+.1);g.gain.linearRampToValueAtTime(.0001,t+.8);o.connect(g);g.connect(A.sfx);o.start(t);o.stop(t+.85);}}
  // detection meter
  let mx=0;for(const e of enemies)if(e.alive&&e.aware===false&&e.spot>mx)mx=e.spot;STL.det=Math.max(0,STL.det-dt*.25);const lvl=Math.max(mx,STL.det);
  if(!LV.alarm&&(STL.det>=1||enemies.some(e=>e.alive&&e.stealthy&&e.aware===true)))raiseAlarm();
  if(!STL.el){STL.el=document.createElement('div');STL.el.id='detEye';$('hud').appendChild(STL.el);}const el=STL.el;el.style.display='block';
  const txt=LV.alarm?'ALARM':lvl>.6?'ALERT':lvl>.15?'SUSPICIOUS':(STL.lights.some(s=>s.lit)?'IN THE LIGHT':'HIDDEN');el.className=LV.alarm?'al':lvl>.15||STL.lights.some(s=>s.lit)?'sus':'';
  el.innerHTML=`<b>👁</b><span>${txt}</span><i style="width:${LV.alarm?100:Math.round(clamp(lvl,0,1)*100)}%"></i>`;}
function stealthStart(){STL.det=0;STL.lights=[];for(const f of STL.flares){scene.remove(f.L);scene.remove(f.s);}STL.flares=[];STL.sirenT=0;LV.alarm=false;LV.ghost=true;
  try{equip(0,'thompson',{muzzle:'supp'});equip(1,'m1911',{muzzle:'supp'});pl.cur=0;}catch(_){}
  for(const a of allies)scene.remove(a.g);allies.length=0;stSearchlight(-45,44,-.15,.9);stSearchlight(45,44,-.9,.15);stSearchlight(-30,-46,-.2,.7);}
LEVELS[11]={title:'SILENT NIGHT',op:'OPERATION NEPTUNE — SPECIAL OPS',place:'German fuel depot near Carentan',date:'June 9, 1944 — 02:15',env:'night',grass:8160,artillery:false,stealth:true,
  brief:['Bonus mission. A German fuel depot is refuelling the armour that has the bocage locked down.','Go in at night with a silenced Thompson and pistol. Stay low — crouch and prone make you much harder to see. Searchlights sweep the hedgerows.','Knife sentries from behind, cut the field telephones, plant charges on the fuel trucks, and get out. If the alarm goes off, flares go up and reinforcements come running.'],
  H:LEVELS[2].H,col:LEVELS[2].col,start:[0,85,0],
  build(B){LEVELS[2].build(B);B.put('radio',-40,H(-40,-4),-4,0,1,{});B.put('radio',38,H(38,-3),-3,0,1,{});B.barrel(-30,-50,true);B.barrel(22,-58,true);},
  objectives:[
    {type:'reach',text:'Slip through the first hedgerow — stay out of the searchlights',pos:[0,22],r:7,onStart(){[[-30,44],[0,46],[30,44]].forEach(([x,z],i)=>stSpawn('p0',x,z,[[x-14,z],[x+14,z]]));stSpawn('p0',8,30,[[8,30],[-12,22],[-20,32]]);},
      lines:[['LT. HAYES (radio)','Kane, the depot is beyond the second hedgerow. Quiet in, quiet out.','',3.4],['KANE','Stay low. Knives first, guns last.','',2.6]]},
    {type:'interact',text:'Cut the field telephones',label:'cut the telephone line',hold:2,targets:[[-40,-4],[38,-3]],checkpoint:true,onStart(){stSpawn('p1',-40,-12,[[-46,-10],[-28,-14]]);stSpawn('p1',38,-11,[[44,-10],[26,-14]]);stSpawn('p1',0,-18,[[-15,-20],[15,-20]]);stSpawn('p1',-15,-30);stSpawn('p1',20,-32);},
      lines:[['KANE','Cut those lines and nobody calls for help.','',2.6]]},
    {type:'clear',text:'Silently take out the sentries at the depot',checkpoint:true,spawn:[{g:'d1',at:[[-14,-56],[14,-54],[0,-66],[-24,-66],[24,-64]]}],onStart(){const P=[[[-20,-52],[-6,-58]],[[8,-52],[22,-58]],[[-6,-68],[8,-68]],null,null];enemies.filter(e=>e.alive&&e.group==='d1').forEach((e,i)=>{if(P[i])stPatrol(e,P[i]);else{e.aware=false;e.stealthy=true;}});}},
    {type:'plant',text:'Plant charges on the fuel trucks',targets:[[10,-60],[-8,-62]],fuse:12,checkpoint:true},
    {type:'reach',text:'Get clear — fall back to the hedgerow',pos:[0,-8],r:8}
  ],
  outro:[['KANE','That fire will burn till sunrise.','',2.6],['LT. HAYES (radio)','Good work. Every Panther in this sector just ran out of gas.','',3.6]]};
LV_ASSETS[11]={...LV_ASSETS[2],m:[...LV_ASSETS[2].m,'searchlight']};DECOR[11]=DECOR[2];

/* ================= MISSION 12: FLAK ALLEY (bomber gunner set piece) ================= */
const AIRDEF={title:'FLAK ALLEY',op:'OPERATION ARGUMENT — SPECIAL OPS',place:'25,000 ft over Schweinfurt',date:'February 24, 1944 — 13:40',
  brief:['Bonus mission. Kane volunteered to fly as top-turret gunner aboard the B-17 "Sweet Sue" — her regular gunner is in hospital.','Enemy fighters will hit the formation in waves. Drag anywhere to swing the turret, hold FIRE to shoot. Fighters are fast: aim at the diamond marker in front of them, not at the plane itself.','Watch the barrel heat. Keep Sweet Sue in the air until the bomb run.'],
  objectives:[{text:'Defend the bomber formation from three fighter waves'},{text:'Keep "Sweet Sue" in the air'},{text:'Complete the bomb run over the ball-bearing works'}]};
let AIR=null;
function airMat(c,r=.6,m=.3){return new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});}
function airTex(draw,w=256,h=256){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function buildAir(){const S2=new THREE.Scene();S2.fog=new THREE.Fog(0xb9c8d8,900,5200);const cam=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.1,9000);cam.rotation.order='YXZ';S2.add(cam);
  const sky=new THREE.Mesh(new THREE.SphereGeometry(8000,24,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{sd:{value:new V3(.4,.55,-.7).normalize()}},
    vertexShader:'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform vec3 sd;varying vec3 vD;void main(){float h=clamp(vD.y,-.2,1.);vec3 top=vec3(.16,.32,.62),hor=vec3(.74,.82,.9),low=vec3(.62,.68,.74);vec3 c=h>0.?mix(hor,top,pow(h,.55)):mix(hor,low,-h*4.);float s=max(dot(vD,sd),0.);c+=vec3(1.,.92,.75)*(pow(s,600.)*3.+pow(s,8.)*.25);gl_FragColor=vec4(c,1.);}'}));S2.add(sky);
  try{const pm=new THREE.PMREMGenerator(renderer);const es=new THREE.Scene();const sk2=sky.clone();sk2.scale.setScalar(.1);es.add(sk2);const gp=new THREE.Mesh(new THREE.PlaneGeometry(2000,2000).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x8a9070}));gp.position.y=-300;es.add(gp);S2.environment=pm.fromScene(es,0,.1,2000).texture;}catch(e){}
  S2.add(new THREE.HemisphereLight(0xcfe0ff,0x6a7060,1.6));const sun=new THREE.DirectionalLight(0xfff2dc,2.6);sun.position.set(400,550,-700);S2.add(sun);
  const gtex=airTex((x,w,h)=>{x.fillStyle='#5c6a48';x.fillRect(0,0,w,h);for(let i=0;i<220;i++){x.fillStyle=['#6f7b52','#4e5b3c','#7d7a58','#59603f','#8a8a6a'][i%5];x.fillRect(Math.random()*w,Math.random()*h,8+Math.random()*40,8+Math.random()*40);}x.strokeStyle='rgba(200,190,160,.5)';for(let i=0;i<10;i++){x.beginPath();x.moveTo(Math.random()*w,0);x.lineTo(Math.random()*w,h);x.stroke();}});
  gtex.wrapS=gtex.wrapT=THREE.RepeatWrapping;gtex.repeat.set(30,30);const ground=new THREE.Mesh(new THREE.PlaneGeometry(16000,16000).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({map:gtex,roughness:1}));ground.position.y=-1600;S2.add(ground);
  const ctex=airTex((x,w,h)=>{const g=x.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.5,'rgba(245,248,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,w,h);},128,128);
  const clouds=[];const cm=new THREE.SpriteMaterial({map:ctex,depthWrite:false,fog:true,color:0xffffff});for(let i=0;i<110;i++){const s=new THREE.Sprite(cm);const k=rnd(120,320);s.scale.set(k,k*.55,1);s.position.set(rnd(-2500,2500),rnd(-420,-160),rnd(-2500,2500));S2.add(s);clouds.push(s);}
  const ptex=airTex((x,w,h)=>{const g=x.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(40,38,36,.95)');g.addColorStop(.6,'rgba(50,48,46,.5)');g.addColorStop(1,'rgba(60,60,60,0)');x.fillStyle=g;x.fillRect(0,0,w,h);},64,64);
  const smk=airTex((x,w,h)=>{const g=x.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(255,255,255,.8)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,w,h);},64,64);
  const parts=[];for(let i=0;i<260;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:smk,depthWrite:false,transparent:true}));s.visible=false;S2.add(s);parts.push({s,t:0,life:1,v:new V3()});}
  const flak=[];for(let i=0;i<16;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:ptex,depthWrite:false,transparent:true}));s.visible=false;S2.add(s);flak.push({s,t:9});}
  const me=mkBomber();S2.add(me);const form=[me];for(const [x,y,z] of [[-38,-8,22],[38,-6,20],[-20,14,48],[22,12,52],[0,-22,64]]){const b=mkBomber();b.position.set(x,y,z);b.userData.base=b.position.clone();S2.add(b);form.push(b);}me.userData.base=new V3();
  const guns=new THREE.Group();const gm=airMat(0x222320,.5,.7);for(const x of [-.24,.24]){const br=new THREE.Mesh(new THREE.CylinderGeometry(.014,.02,1.3,8).rotateX(Math.PI/2),gm);br.position.set(x,-.4,-1.45);guns.add(br);const jk=new THREE.Mesh(new THREE.CylinderGeometry(.032,.032,.55,8).rotateX(Math.PI/2),gm);jk.position.set(x,-.4,-.95);guns.add(jk);const mz=new THREE.Mesh(new THREE.CylinderGeometry(.026,.026,.08,8).rotateX(Math.PI/2),gm);mz.position.set(x,-.4,-2.08);guns.add(mz);}const fl=new THREE.PointLight(0xffc070,0,8);fl.position.set(0,-.3,-1.7);guns.add(fl);cam.add(guns);
  const tr=[];for(let i=0;i<60;i++){const m=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,6,4).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:0xffd27a}));m.visible=false;S2.add(m);tr.push({m,v:new V3(),t:0,mine:false});}
  return{scene:S2,cam,me,form,guns,fl,clouds,parts,flak,tr,ground,fighters:[]};}
function airUI(){let el=$('airUI');if(el)return el;el=document.createElement('div');el.id='airUI';el.innerHTML=`<div class="ah"><span id="aWave">WAVE 1</span><span id="aKills">0 KILLS</span><span id="aHpW">SWEET SUE <i><b id="aHp"></b></i></span></div><div id="aSight"><i></i></div><div id="aLead"></div><div id="aHeat"><b></b><span>BARREL HEAT</span></div><div id="aMsg"></div><div id="aFire">FIRE</div><div id="aQuit">✕</div><div id="aEnd"><h1></h1><p></p><div class="btns"><button class="btn" id="aRetry">Fly Again</button><button class="btn g" id="aMenu">Main Menu</button></div></div>`;document.body.appendChild(el);
  const fire=$('aFire');let lookId=null,lx=0,ly=0;
  fire.addEventListener('touchstart',e=>{e.preventDefault();AIR&&(AIR.firing=true);},{passive:false});fire.addEventListener('touchend',e=>{e.preventDefault();AIR&&(AIR.firing=false);},{passive:false});
  fire.addEventListener('mousedown',e=>{e.stopPropagation();AIR&&(AIR.firing=true);});addEventListener('mouseup',()=>{AIR&&(AIR.firing=false);});
  el.addEventListener('touchstart',e=>{for(const t of e.changedTouches){if(t.target.closest('#aFire,#aQuit,#aEnd'))continue;if(lookId===null){lookId=t.identifier;lx=t.clientX;ly=t.clientY;}}},{passive:true});
  el.addEventListener('touchmove',e=>{for(const t of e.changedTouches){if(t.identifier!==lookId||!AIR)continue;const k=.0042*(S.touchSens||1);AIR.yaw-=(t.clientX-lx)*k;AIR.pitch-=(t.clientY-ly)*k;lx=t.clientX;ly=t.clientY;}e.preventDefault();},{passive:false});
  el.addEventListener('touchend',e=>{for(const t of e.changedTouches)if(t.identifier===lookId)lookId=null;});
  let md=false;el.addEventListener('mousedown',e=>{if(e.target.closest('#aFire,#aQuit,#aEnd'))return;md=true;lx=e.clientX;ly=e.clientY;});addEventListener('mousemove',e=>{if(!md||!AIR)return;AIR.yaw-=(e.clientX-lx)*.004;AIR.pitch-=(e.clientY-ly)*.004;lx=e.clientX;ly=e.clientY;});addEventListener('mouseup',()=>md=false);
  addEventListener('keydown',e=>{if(AIR&&e.code==='Space')AIR.firing=true;});addEventListener('keyup',e=>{if(AIR&&e.code==='Space')AIR.firing=false;});
  $('aQuit').addEventListener('click',()=>{endAir();toMenu();});$('aMenu').addEventListener('click',()=>{endAir();toMenu();});$('aRetry').addEventListener('click',()=>{endAir();startAir();});return el;}
function startAir(){if(!AIR||!AIR.built){const B=buildAir();AIR={...B,built:true};}hideAll();const A2=AIR;A2.yaw=0;A2.pitch=.15;A2.hp=100;A2.heat=0;A2.over=false;A2.kills=0;A2.wave=0;A2.waveT=4;A2.flakT=3;A2.shotT=0;A2.end=null;A2.firing=false;A2.shake=0;A2.t=0;A2.alt=0;A2.gun=0;A2.pending=0;A2.tok=(A2.tok||0)+1;
  for(const f of A2.fighters)A2.scene.remove(f.g);A2.fighters=[];for(const t of A2.tr)t.m.visible=false;for(const p of A2.parts)p.s.visible=false;
  const ui=airUI();ui.style.display='block';$('aEnd').style.display='none';state='air';document.body.classList.remove('play','cine');musicDuck=.25;applyVolumes&&applyVolumes();airMsg('Bandits will come out of the sun. Stay sharp, Kane.',4);airEngine(true);}
function airMsg(t,d=3){const m=$('aMsg');if(!m)return;m.textContent=t;m.style.opacity=1;clearTimeout(airMsg.h);airMsg.h=setTimeout(()=>m.style.opacity=0,d*1000);}
function airEngine(on){if(!A.ctx)return;if(on&&!AIR.eng){const c=A.ctx;const g=c.createGain();g.gain.value=.0001;g.gain.setTargetAtTime(.14,c.currentTime,1);const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=260;f.connect(g);g.connect(A.sfx);const os=[];for(const fr of [62,63.3,93.6,124.4]){const o=c.createOscillator();o.type='sawtooth';o.frequency.value=fr;o.connect(f);o.start();os.push(o);}AIR.eng={g,os};}
  else if(!on&&AIR.eng){const c=A.ctx;AIR.eng.g.gain.setTargetAtTime(.0001,c.currentTime,.3);const e=AIR.eng;setTimeout(()=>e.os.forEach(o=>o.stop()),1200);AIR.eng=null;}}
function airPuff(p,col,sz,life,v){const P=AIR.parts.find(q=>!q.s.visible);if(!P)return;P.s.visible=true;P.s.position.copy(p);P.s.material.color.setHex(col);P.s.material.opacity=1;P.s.scale.setScalar(sz);P.t=0;P.life=life;P.v.copy(v||new V3());P.sz=sz;}
function airSpawnFighter(kind){const a=Math.random()*Math.PI*2;const fromSun=Math.random()<.35;const d=900;const p=fromSun?new V3(400,550,-700).normalize().multiplyScalar(d):new V3(Math.sin(a)*d,rnd(-150,260),Math.cos(a)*d-200);
  const g=mkFighter();g.position.copy(p);AIR.scene.add(g);const tg=Math.random()<.55?0:1+((Math.random()*(AIR.form.length-1))|0);AIR.fighters.push({g,v:new V3().subVectors(AIR.form[tg].position,p).normalize().multiplyScalar(150),st:'in',tg,hp:kind==='heavy'?11:7,cool:rnd(.2,1),t:0,smoke:0,dead:false,roll:0,kind});}
function airFireTracer(from,dir,mine,spd){const T=AIR.tr.find(t=>!t.m.visible);if(!T)return;T.m.visible=true;T.m.position.copy(from);T.v.copy(dir).multiplyScalar(spd);T.m.lookAt(from.clone().add(dir));T.t=0;T.mine=mine;T.m.material.color.setHex(mine?0xffe0a0:0xff9a5a);}
function airBoom(p,big){airPuff(p,0xffa040,big?40:18,.5);for(let i=0;i<(big?10:5);i++)airPuff(p.clone().add(new V3(rnd(-6,6),rnd(-6,6),rnd(-6,6))),0x2a2826,big?rnd(18,30):rnd(8,14),rnd(1.5,3),new V3(rnd(-4,4),rnd(-2,4),rnd(-4,4)));
  const d=p.distanceTo(AIR.cam.position);sfxN({type:'lowpass',f0:500,f1:50,d:big?1.3:.8,vol:big?.9:.6,dist:d*.15});}
function updAir(dt){const A2=AIR;if(!A2)return;A2.t+=dt;const cam=A2.cam;cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
  // formation gently bobs; the world scrolls under it
  A2.form.forEach((b,i)=>{const bs=b.userData.base;b.position.set(bs.x+Math.sin(A2.t*.4+i)*1.2,bs.y+Math.sin(A2.t*.55+i*2)*1.6,bs.z);b.rotation.z=Math.sin(A2.t*.4+i)*.03;b.userData.props.forEach(p=>p.rotation.z+=dt*31);});
  for(const c of A2.clouds){c.position.z+=dt*70;if(c.position.z>2500)c.position.z-=5000;}A2.ground.material.map.offset.y+=dt*.0012;
  A2.pitch=clamp(A2.pitch,-.35,1.35);const me=A2.me;cam.position.set(me.position.x,me.position.y+2.7,me.position.z-3.4);
  A2.shake=Math.max(0,A2.shake-dt*2);cam.rotation.set(A2.pitch+rnd(-1,1)*A2.shake*.02,A2.yaw+rnd(-1,1)*A2.shake*.02,0);
  if(A2.end){updAirEnd(dt);if(!window.__airNR)renderer.render(A2.scene,cam);return;}
  // waves
  const alive=A2.fighters.filter(f=>!f.dead).length+(A2.pending||0);if(alive===0&&!A2.over){A2.waveT-=dt;if(A2.waveT<=0){if(A2.wave>=3){airBombRun();}else{A2.wave++;const n=[0,4,6,8][A2.wave];A2.pending=n;const wv=A2.wave,tok=A2.tok;for(let i=0;i<n;i++)setTimeout(()=>{if(AIR&&AIR.tok===tok){AIR.pending--;if(!AIR.end)airSpawnFighter(i%3===2&&wv>1?'heavy':'');}},i*900);airMsg(['','Bandits, twelve o\'clock high!','Here they come again — fighters, all around!','Last push before the target — give them everything!'][A2.wave],3);A2.waveT=6;}}}
  $('aWave').textContent='WAVE '+Math.max(1,A2.wave)+' / 3';$('aKills').textContent=A2.kills+' KILLS';$('aHp').style.width=Math.max(0,A2.hp)+'%';$('aHp').style.background=A2.hp<35?'#e5534b':'#9fc36a';
  // gunfire
  const fwd=new V3();cam.getWorldDirection(fwd);
  // lead marker + magnetism (touch)
  let best=null,ba=.12,leadP=null;for(const f of A2.fighters){if(f.dead)continue;const rel=f.g.position.clone().sub(cam.position);const tt=rel.length()/950;const lp=f.g.position.clone().addScaledVector(f.v,tt);const dir=lp.clone().sub(cam.position).normalize();const a=Math.acos(clamp(dir.dot(fwd),-1,1));if(a<ba){ba=a;best=f;leadP=lp;}}
  const ld=$('aLead');if(best&&leadP){const pr=leadP.clone().project(cam);if(pr.z<1){ld.style.display='block';ld.style.left=((pr.x*.5+.5)*innerWidth)+'px';ld.style.top=((-pr.y*.5+.5)*innerHeight)+'px';}else ld.style.display='none';
    if(isTouch&&S.aimAssist&&ba<.05&&A2.firing){const dir=leadP.clone().sub(cam.position).normalize();const ty=Math.atan2(-dir.x,-dir.z),tp=Math.asin(dir.y);A2.yaw+=(((ty-A2.yaw+Math.PI*3)%(Math.PI*2))-Math.PI)*Math.min(1,dt*2.5);A2.pitch+=(tp-A2.pitch)*Math.min(1,dt*2.5);}}else ld.style.display='none';
  A2.shotT-=dt;A2.heat=Math.max(0,A2.heat-dt*(A2.lock?.45:.3));if(A2.lock&&A2.heat<.35)A2.lock=false;
  if(A2.firing&&!A2.lock&&A2.shotT<=0&&!A2.over){A2.shotT=1/13;A2.gun^=1;const mz=new V3(A2.gun?.24:-.24,-.4,-2.1).applyMatrix4(cam.matrixWorld);const dir=fwd.clone().add(new V3(rnd(-.006,.006),rnd(-.006,.006),rnd(-.006,.006))).normalize();airFireTracer(mz,dir,true,950);
    A2.heat+=.032;if(A2.heat>=1){A2.lock=true;airMsg('GUNS OVERHEATED!',1.6);sfxN({type:'highpass',f0:3000,f1:5000,d:.5,vol:.25});}A2.fl.intensity=6;A2.shake=Math.max(A2.shake,.35);
    sfxN({type:'lowpass',f0:2600,f1:300,d:.09,vol:.55});sfxN({type:'lowpass',f0:280,f1:60,d:.12,vol:.5});A2.guns.position.z=.04;}else{A2.guns.position.z*=.7;A2.fl.intensity*=.6;}
  const hb=$('aHeat').firstChild;hb.style.width=Math.round(A2.heat*100)+'%';hb.style.background=A2.lock?'#e5534b':A2.heat>.7?'#f2a03a':'#e9c46a';
  // tracers
  for(const T of A2.tr){if(!T.m.visible)continue;T.t+=dt;const p0=T.m.position.clone();T.m.position.addScaledVector(T.v,dt);if(T.t>1.6){T.m.visible=false;continue;}
    if(T.mine){for(const f of A2.fighters){if(f.dead)continue;const seg=T.m.position.clone().sub(p0);const L=seg.length();seg.normalize();const w=f.g.position.clone().sub(p0);const k=clamp(w.dot(seg),0,L);const cl=p0.clone().addScaledVector(seg,k);if(cl.distanceTo(f.g.position)<5.2){T.m.visible=false;f.hp--;airPuff(cl,0xffd080,3,.15);f.smoke=Math.max(f.smoke,f.hp<4?2:.5);if(f.hp<=0)airKill(f);break;}}}}
  // fighters
  for(let i=A2.fighters.length-1;i>=0;i--){const f=A2.fighters[i];f.t+=dt;const g=f.g;
    if(f.dead){f.v.y-=30*dt;g.position.addScaledVector(f.v,dt);g.rotation.z+=dt*3;if(Math.random()<dt*30)airPuff(g.position.clone(),0x2a2a2a,rnd(5,9),rnd(1.5,2.5));if(Math.random()<dt*12)airPuff(g.position.clone(),0xff9030,rnd(3,5),.3);if(f.t>4){airBoom(g.position,false);A2.scene.remove(g);A2.fighters.splice(i,1);}continue;}
    const tgt=A2.form[f.tg].position;const to=tgt.clone().sub(g.position);const d=to.length();let want;
    if(f.st==='in'){want=to.normalize();if(d<380){f.cool-=dt;if(f.cool<=0){f.cool=rnd(.05,.12);if(f.burst===undefined||f.burst<=0)f.burst=rnd(8,14);f.burst--;if(f.burst<=0)f.cool=rnd(.8,1.6);const mz=g.position.clone().add(f.v.clone().normalize().multiplyScalar(6));const dir=tgt.clone().add(new V3(rnd(-6,6),rnd(-4,4),rnd(-6,6))).sub(mz).normalize();airFireTracer(mz,dir,false,700);
        if(f.tg===0&&Math.random()<.22*(1-d/420)){A2.hp-=rnd(1.2,2.4);A2.shake=Math.max(A2.shake,.8);sfxN({type:'bandpass',f0:1800,f1:600,d:.12,vol:.4,q:2});if(Math.random()<.2)airMsg(['We\'re hit!','Number three engine is smoking!','Hydraulics shot out!','Waist gunner is down!'][(Math.random()*4)|0],2);}}}
      if(d<70){f.st='out';f.t=0;const side=new V3().crossVectors(f.v,new V3(0,1,0)).normalize().multiplyScalar(Math.random()<.5?1:-1);f.esc=f.v.clone().normalize().add(side.multiplyScalar(.8)).add(new V3(0,rnd(-.6,.4),0)).normalize();sfxN({type:'bandpass',f0:300,f1:1500,d:1.1,vol:.45,q:.7,pos:g.position.clone(),dist:20});}}
    else{want=f.esc;if(f.t>5&&d>500){f.st='in';f.tg=Math.random()<.55?0:1+((Math.random()*(A2.form.length-1))|0);}}
    const sp=f.kind==='heavy'?125:150;const v=f.v.clone().normalize();const turn=Math.min(1,dt*(f.st==='in'?1.4:1.1));const nv=v.clone().lerp(want,turn).normalize();const bank=clamp(new V3().crossVectors(v,nv).y*40,-1.2,1.2);f.roll=lerp(f.roll,bank,Math.min(1,dt*3));
    f.v.copy(nv).multiplyScalar(sp);g.position.addScaledVector(f.v,dt);g.lookAt(g.position.clone().add(f.v));g.rotateY(Math.PI);g.rotateZ(-f.roll);if(g.userData.prop)g.userData.prop.rotation.z+=dt*29;if(f.smoke>0&&Math.random()<dt*20)airPuff(g.position.clone(),0x555555,rnd(3,6),rnd(1,1.8));}
  // flak
  A2.flakT-=dt;if(A2.flakT<=0&&!A2.over){A2.flakT=rnd(.7,2.2);const F=A2.flak.find(q=>q.t>2.5)||A2.flak[0];const p=new V3(rnd(-160,160),rnd(-60,90),rnd(-200,140));F.s.position.copy(p);F.s.visible=true;F.t=0;F.s.scale.setScalar(4);
    const dd=p.distanceTo(cam.position);airPuff(p,0xff8a30,10,.12);setTimeout(()=>sfxN({type:'lowpass',f0:700,f1:60,d:.9,vol:clamp(1.2-dd/300,.15,.9)}),dd*2.5);if(dd<45){A2.hp-=rnd(3,6);A2.shake=1.2;airMsg('Flak! Close one!',1.5);}}
  for(const F of A2.flak){if(!F.s.visible)continue;F.t+=dt;F.s.scale.setScalar(4+F.t*16);F.s.material.opacity=clamp(1-F.t/3,0,1);F.s.position.z+=dt*70;if(F.t>3)F.s.visible=false;}
  for(const P of A2.parts){if(!P.s.visible)continue;P.t+=dt;P.s.position.addScaledVector(P.v,dt);P.s.position.z+=dt*55;P.s.scale.setScalar(P.sz*(1+P.t*.8));P.s.material.opacity=clamp(1-P.t/P.life,0,1);if(P.t>P.life)P.s.visible=false;}
  if(A2.hp<=0&&!A2.over){A2.over=true;A2.firing=false;airMsg('Sweet Sue is going down! Bail out! Bail out!',4);A2.shake=2;setTimeout(()=>airResult(false),3500);}
  if(A2.over&&A2.hp<=0){A2.me.userData.base.y-=dt*6;A2.pitch+=dt*.05;if(Math.random()<dt*20)airPuff(A2.me.position.clone().add(new V3(rnd(-10,10),0,rnd(-3,6))),0x333333,rnd(5,9),2);}
  if(!window.__airNR)renderer.render(A2.scene,cam);}
function airKill(f){if(f.dead)return;f.dead=true;chalEv('fighter');f.t=0;AIR.kills++;f.v.multiplyScalar(.8);airBoom(f.g.position,false);xpAir('+150 FIGHTER DOWN');if(Math.random()<.5)airMsg(['Got him! He\'s going down!','Scratch one bandit!','Nice shooting, Kane!','He\'s smoking — he\'s done!'][(Math.random()*4)|0],1.8);}
function xpAir(t){giveXP&&giveXP(150);const d=document.createElement('div');d.className='axp';d.textContent=t;$('airUI').appendChild(d);setTimeout(()=>d.remove(),1400);}
function airBombRun(){const A2=AIR;A2.end={t:0,bombs:[],flashes:0};A2.firing=false;airMsg('Target in sight — bomb bay doors open. BOMBS AWAY!',5);$('aLead').style.display='none';
  const bm=airMat(0x3a3d36,.6,.4);for(const b of A2.form)for(let i=0;i<8;i++){const m=new THREE.Mesh(new THREE.CylinderGeometry(.25,.25,1.6,8).rotateX(Math.PI/2),bm);m.visible=false;A2.scene.add(m);A2.end.bombs.push({m,b,d:i*.35+rnd(0,.2),v:0});}}
function updAirEnd(dt){const A2=AIR,E=A2.end;E.t+=dt;A2.pitch=lerp(A2.pitch,-1.05,Math.min(1,dt*.8));A2.yaw=lerp(A2.yaw,0,Math.min(1,dt*.8));
  for(const B of E.bombs){if(E.t<B.d)continue;if(!B.m.visible&&!B.done){B.m.visible=true;B.m.position.copy(B.b.position).add(new V3(0,-1.4,-2));B.v=0;}if(B.m.visible){B.v+=9.8*dt*4;B.m.position.y-=B.v*dt;B.m.position.z+=dt*20;if(B.m.position.y<-1580){B.m.visible=false;B.done=true;airPuff(new V3(B.m.position.x,-1590,B.m.position.z),0xffa040,rnd(60,120),.8);airPuff(new V3(B.m.position.x,-1590,B.m.position.z),0x3a3634,rnd(80,140),5,new V3(0,8,0));}}}
  if(E.t>4.5&&E.t<11&&Math.random()<dt*6)sfxN({type:'lowpass',f0:200,f1:40,d:1.4,vol:.35});
  for(const P of A2.parts){if(!P.s.visible)continue;P.t+=dt;P.s.position.addScaledVector(P.v,dt);P.s.scale.setScalar(P.sz*(1+P.t*.5));P.s.material.opacity=clamp(1-P.t/P.life,0,1);if(P.t>P.life)P.s.visible=false;}
  if(E.t>12&&!E.done){E.done=true;airResult(true);}}
function airResult(win){const A2=AIR;airEngine(false);$('aEnd').style.display='block';$('aEnd').querySelector('h1').textContent=win?'MISSION COMPLETE':'MISSION FAILED';
  $('aEnd').querySelector('p').textContent=win?`Sweet Sue made it home. ${A2.kills} fighters shot down · bomber integrity ${Math.max(0,Math.round(A2.hp))}%`:`Sweet Sue went down over Germany. ${A2.kills} fighters shot down.`;
  if(win){PROGRESS.done[12]=1;saveProgress();giveXP(1500+A2.kills*100);PROF.missions=(PROF.missions||0)+1;saveProf();renderMissions();}}
function endAir(){if(!AIR)return;airEngine(false);AIR.firing=false;if(AIR.end){for(const B of AIR.end.bombs)AIR.scene.remove(B.m);}AIR.end=null;const ui=$('airUI');if(ui)ui.style.display='none';}

/* ================= SCOPES, REACTIVE MUSIC, SNOW DETAILS, VAULT ================= */
// --- scopes: sway, hold breath, shifting lens shadow, range readout
const SCP={breath:0,hold:false,gasp:0,sx:0,sy:0,rngT:0};
function scopeBtn(){let b=$('tBreath');if(b)return b;b=document.createElement('div');b.className='tb';b.id='tBreath';b.innerHTML='HOLD<br>BREATH';$('touch').appendChild(b);tbtn('tBreath',()=>{SCP.hold=true;},()=>{SCP.hold=false;});return b;}
function updScope(dt){const cw=pl.wdef[pl.cur];const sc=state==='play'&&cw&&cw.scoped&&pl.ads>.85&&!BCAM.on;const b=scopeBtn();b.style.display=sc&&isTouch?'flex':'none';const el=$('scope');
  if(!sc){SCP.breath=Math.max(0,SCP.breath-dt*.5);SCP.gasp=Math.max(0,SCP.gasp-dt);return;}
  const holding=(SCP.hold||keys.ShiftLeft)&&SCP.gasp<=0;if(holding){SCP.breath+=dt;if(SCP.breath>4.5){SCP.gasp=2.2;SCP.breath=0;sfxN({type:'bandpass',f0:900,f1:400,d:.5,vol:.18,q:1});}}else SCP.breath=Math.max(0,SCP.breath-dt*.8);
  const amp=(holding?.1:SCP.gasp>0?2.4:1)*(pl.stance===2?.35:pl.stance===1?.65:1)*(Math.hypot(pl.vel.x,pl.vel.z)>.5?2:1);
  const dy=Math.sin(time*1.1)*.0011*amp+Math.sin(time*2.9)*.0004*amp,dx=Math.cos(time*.8)*.0009*amp;pl.yaw+=dx*dt*60*.25;pl.pitch+=dy*dt*60*.25;
  SCP.sx=lerp(SCP.sx,clamp(-pl.vel.x*2+dx*1600,-22,22),Math.min(1,dt*6));SCP.sy=lerp(SCP.sy,clamp(dy*1600,-18,18),Math.min(1,dt*6));
  el.style.background=`radial-gradient(circle at calc(50% + ${SCP.sx.toFixed(1)}px) calc(50% + ${SCP.sy.toFixed(1)}px),transparent 0,transparent 31vh,rgba(0,0,0,.55) 32.5vh,#000 34vh)`;
  SCP.rngT-=dt;if(SCP.rngT<=0){SCP.rngT=.25;const r=castShot(eyePos(),camFwd(),600,hitList);let rg=$('scopeRng');if(!rg){rg=document.createElement('div');rg.id='scopeRng';el.appendChild(rg);}rg.textContent=(r?Math.round(r.dist)+' m':'— m')+(holding?' · STEADY':SCP.gasp>0?' · OUT OF BREATH':'');}}
// --- reactive music layers
let MUSIC_CH=null,MUSIC_LP=null;const MUSX={lvl:0,want:0,step:0,g1:null,g2:null,started:false,stingT:0};
function musInit(){if(MUSX.started||!A.ctx||!A.mus)return;MUSX.started=true;const c=A.ctx;MUSX.g1=c.createGain();MUSX.g1.gain.value=0;MUSX.g1.connect(A.mus);MUSX.g2=c.createGain();MUSX.g2.gain.value=0;MUSX.g2.connect(A.mus);
  setInterval(()=>{if(!A.ctx||MUSX.lvl<.05||!MUSIC_CH)return;const t=c.currentTime;const k=MUSX.step++;const ch=MUSIC_CH;
    // ostinato (tension+)
    const n=ch[[0,1,2,1,0,2,1,2][k%8]]*(k%16<8?1:2);const o=c.createOscillator();o.type='square';o.frequency.value=n;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=900+MUSX.lvl*900;const g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.05,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+.2);o.connect(f);f.connect(g);g.connect(MUSX.g1);o.start(t);o.stop(t+.22);
    // percussion (combat)
    if(MUSX.lvl>1.2){const accent=k%4===0;const s=c.createBufferSource();s.buffer=A.noise;const sf=c.createBiquadFilter();sf.type=accent?'bandpass':'highpass';sf.frequency.value=accent?1800:6000;const sg=c.createGain();sg.gain.setValueAtTime(accent?.22:.06,t);sg.gain.exponentialRampToValueAtTime(.0001,t+(accent?.18:.05));s.connect(sf);sf.connect(sg);sg.connect(MUSX.g2);s.start(t,Math.random());s.stop(t+.2);
      if(k%8===0){const kk=c.createOscillator();kk.frequency.setValueAtTime(120,t);kk.frequency.exponentialRampToValueAtTime(42,t+.25);const kg=c.createGain();kg.gain.setValueAtTime(.5,t);kg.gain.exponentialRampToValueAtTime(.0001,t+.3);kk.connect(kg);kg.connect(MUSX.g2);kk.start(t);kk.stop(t+.32);}
      if(k%16===0){for(const fr of ch){const b=c.createOscillator();b.type='sawtooth';b.frequency.value=fr;const bf=c.createBiquadFilter();bf.type='lowpass';bf.frequency.value=1400;const bg=c.createGain();bg.gain.setValueAtTime(.0001,t);bg.gain.linearRampToValueAtTime(.045,t+.05);bg.gain.exponentialRampToValueAtTime(.0001,t+1.1);b.connect(bf);bf.connect(bg);bg.connect(MUSX.g2);b.start(t);b.stop(t+1.15);}}}},250);}
function musSting(){if(!A.ctx||!A.mus||!MUSIC_CH)return;const c=A.ctx,t=c.currentTime;MUSX.stingT=time+4;MUSIC_CH.concat(MUSIC_CH.map(f=>f*2)).forEach((fr,i)=>{const o=c.createOscillator();o.type=i<3?'sawtooth':'triangle';o.frequency.value=fr;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=2200;const g=c.createGain();g.gain.setValueAtTime(.0001,t+i*.06);g.gain.linearRampToValueAtTime(.05,t+i*.06+.08);g.gain.exponentialRampToValueAtTime(.0001,t+2.6);o.connect(f);f.connect(g);g.connect(A.mus);o.start(t+i*.06);o.stop(t+2.7);});}
function updMusic(dt){musInit();if(!MUSX.started)return;let want=0;if(state==='play'){const near=enemies.some(e=>e.alive&&e.aware&&e.pos.distanceTo(pl.pos)<95);const hot=time-(pl.lastShot||-9)<4||time-(pl.lastHurt||-9)<4||enemies.some(e=>e.alive&&time-(e.lastFire||-9)<3&&e.pos.distanceTo(pl.pos)<80);want=hot&&near?2:near||hot?1:0;if(LV&&LV.def&&LV.def.stealth&&!LV.alarm)want=Math.min(want,1);}
  MUSX.lvl=lerp(MUSX.lvl,want,Math.min(1,dt*(want>MUSX.lvl?1.2:.3)));const c=A.ctx;MUSX.g1.gain.setTargetAtTime(clamp(MUSX.lvl,0,1)*.9,c.currentTime,.3);MUSX.g2.gain.setTargetAtTime(clamp(MUSX.lvl-1,0,1),c.currentTime,.3);if(MUSIC_LP)MUSIC_LP.frequency.setTargetAtTime(800+MUSX.lvl*900,c.currentTime,.5);}
// --- snow: breath fog + footprints
const FP=(()=>{const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 vU;void main(){vec2 p=vU*2.-1.;float sole=1.-smoothstep(.75,1.,length(vec2(p.x*1.9,(p.y+.18)*1.05)));float heel=1.-smoothstep(.7,1.,length(vec2(p.x*2.2,(p.y-.62)*2.6)));float a=max(sole*step(p.y,.35),heel);gl_FragColor=vec4(.55,.6,.7,a*.55);}'});
  const m=new THREE.InstancedMesh(new THREE.PlaneGeometry(.16,.32).rotateX(-Math.PI/2),mat,160);m.count=0;m.frustumCulled=false;m.renderOrder=1;return{m,i:0,side:1};})();
function footprint(p,yaw){if(FP.m.parent!==scene)scene.add(FP.m);FP.side*=-1;const o=new V3(Math.cos(yaw)*.13*FP.side,0,-Math.sin(yaw)*.13*FP.side);const M=new THREE.Matrix4().compose(new V3(p.x+o.x,H(p.x,p.z)+.03,p.z+o.z),new THREE.Quaternion().setFromAxisAngle(new V3(0,1,0),yaw),new V3(1,1,1));FP.m.setMatrixAt(FP.i%160,M);FP.i++;FP.m.count=Math.min(160,FP.i);FP.m.instanceMatrix.needsUpdate=true;}
let breathT=0;function updSnow(dt){const env=ENV_CUR||'';if(!/snow/.test(env)||state!=='play'){if(FP.m.count&&!/snow/.test(env)){FP.m.count=0;FP.i=0;}return;}
  breathT-=dt;if(breathT<=0){breathT=rnd(2.4,3.6)/(pl.sprint?2:1);const p=eyePos().add(camFwd().multiplyScalar(.55)).add(new V3(0,-.12,0));emit('dust',p,2);}}
const _stepSnow=SND.step;SND.step=(water)=>{_stepSnow(water);if(/snow/.test(ENV_CUR||'')&&!water)footprint(pl.pos,pl.yaw);};
// --- vault over low cover
function tryVault(){if(!pl.onG||pl.vault||pl.stance)return false;const f=camFwdFlat();const p=pl.pos;for(const c of colliders){const h=c.maxy-H(p.x,p.z);if(h<.45||h>1.45)continue;
  for(let d=.4;d<=1.3;d+=.15){const x=p.x+f.x*d,z=p.z+f.z*d;if(x>c.minx&&x<c.maxx&&z>c.minz&&z<c.maxz){let ex=null;for(let e=d;e<d+2.6;e+=.15){const qx=p.x+f.x*e,qz=p.z+f.z*e;if(!(qx>c.minx-.4&&qx<c.maxx+.4&&qz>c.minz-.4&&qz<c.maxz+.4)){ex=[qx,qz];break;}}
      if(!ex)return false;if(!pointFree(ex[0],ex[1]))return false;pl.vault={a:p.clone(),b:new V3(ex[0],groundAt(ex[0],ex[1]),ex[1]),h:c.maxy+.35,t:0};SND.step(false);sfxN({type:'bandpass',f0:1200,f1:500,d:.25,vol:.18,q:1});return true;}}}return false;}
function updVault(dt){const v=pl.vault;if(!v)return;v.t+=dt/.5;const k=Math.min(1,v.t);pl.pos.x=lerp(v.a.x,v.b.x,k);pl.pos.z=lerp(v.a.z,v.b.z,k);pl.pos.y=lerp(v.a.y,v.b.y,k)+Math.sin(k*Math.PI)*(v.h-Math.max(v.a.y,v.b.y));pl.vel.set(0,0,0);pl.pitch=lerp(pl.pitch,-.12,dt*4);if(k>=1){pl.vault=null;pl.onG=true;}}

/* ================= ACHIEVEMENTS, DAILY LOGIN REWARDS, SAVE BACKUP ================= */
const ACH=[
 {id:'first',t:'First Blood',d:'Get your first kill',ev:'kill',n:1,xp:100},{id:'k100',t:'Centurion',d:'Kill 100 enemies',ev:'kill',n:100,xp:1000},{id:'k500',t:'One-Man Army',d:'Kill 500 enemies',ev:'kill',n:500,xp:3000},
 {id:'h50',t:'Marksman',d:'Get 50 headshots',ev:'head',n:50,xp:1000},{id:'knife',t:'Cold Steel',d:'Get 15 knife kills',ev:'knife',n:15,xp:800},{id:'nade',t:'Grenadier',d:'Get 20 explosive kills',ev:'nade',n:20,xp:800},
 {id:'tank',t:'Tank Buster',d:'Destroy 5 tanks',ev:'tank',n:5,xp:1200},{id:'long',t:'Long Shot',d:'Get 10 kills over 100 m',ev:'long',n:10,xp:900},{id:'supp',t:'Silent Partner',d:'Get 25 suppressed kills',ev:'k_supp',n:25,xp:800},
 {id:'bcam',t:'Bullet Time',d:'Trigger the slow-motion kill cam 15 times',ev:'bcam',n:15,xp:600},{id:'destroy',t:'Demolition Man',d:'Destroy 30 pieces of cover',ev:'destroy',n:30,xp:700},{id:'revive',t:'Medic!',d:'Revive 10 squadmates',ev:'revive',n:10,xp:900},
 {id:'charisma',t:'Born Leader',d:'Reach charisma level 5 in one mission',ev:'charisma',n:5,max:1,xp:1000},{id:'camp',t:'Hero of the War',d:'Complete all 10 campaign missions',ev:'campaign',n:10,max:1,xp:5000},
 {id:'ghost',t:'Ghost',d:'Finish Silent Night without raising the alarm',ev:'ghost',n:1,xp:2000},{id:'ace',t:'Ace Gunner',d:'Shoot down 50 fighters in Flak Alley',ev:'fighter',n:50,xp:1500},
 {id:'brtop',t:'Top Five',d:'Finish in the top 5 in Last Stand',ev:'br_top5',n:1,xp:800},{id:'brwin',t:'Last Man Standing',d:'Win a Last Stand match',ev:'brwin',n:1,xp:2500},
 {id:'wave10',t:'Unbreakable',d:'Survive 10 waves in Survival',ev:'wave',n:10,max:1,xp:2000},{id:'streak',t:'Unstoppable',d:'Reach a 15 kill streak',ev:'kstreak',n:15,max:1,xp:1200}];
function achEv(ev,v=1){if(!PROF.ach)PROF.ach={};let ch=false;for(const a of ACH){if(a.ev!==ev)continue;const s=PROF.ach[a.id]||(PROF.ach[a.id]={p:0,done:false});if(s.done)continue;s.p=a.max?Math.max(s.p,v):s.p+v;ch=true;
  if(s.p>=a.n){s.p=a.n;s.done=true;giveXP(a.xp);setTimeout(()=>banner('ACHIEVEMENT UNLOCKED',a.t+' · +'+a.xp+' XP','gold'),900);try{SND.spotPing&&SND.spotPing();}catch(_){}}}if(ch)saveProf();}
function achHTML(){if(!PROF.ach)PROF.ach={};const n=ACH.filter(a=>PROF.ach[a.id]&&PROF.ach[a.id].done).length;
  return `<h4>ACHIEVEMENTS · ${n} / ${ACH.length}</h4><div class="achl">`+ACH.map(a=>{const s=PROF.ach[a.id]||{p:0};return `<div class="ach ${s.done?'done':''}"><b>${s.done?'🏅':'🔒'} ${a.t}</b><small>${a.d}</small><span>${s.done?'+'+a.xp+' XP':Math.min(s.p,a.n)+' / '+a.n}</span></div>`;}).join('')+'</div>';}
// daily login calendar
const LOGIN_R=[200,300,400,500,700,900,2000];
function dayNum(k){const [y,m,d]=k.split('-').map(Number);return Math.floor(Date.UTC(y,m-1,d)/864e5);}
function checkLogin(){const k=todayKey();if(!PROF.login)PROF.login={last:null,streak:0,claimed:null};const L=PROF.login;if(L.claimed===k)return;
  const gap=L.last?dayNum(k)-dayNum(L.last):99;const streak=gap===1?(L.streak%7)+1:gap===0?L.streak:1;showLogin(streak,k);}
function showLogin(streak,k){let el=$('loginCal');if(!el){el=document.createElement('div');el.id='loginCal';document.body.appendChild(el);}
  el.innerHTML=`<div class="panel"><h2>DAILY REWARD</h2><p>Log in every day — day 7 pays the most.</p><div class="days">${LOGIN_R.map((x,i)=>`<div class="day ${i+1<streak?'got':i+1===streak?'now':''}"><small>DAY ${i+1}</small><b>${i===6?'⭐ ':''}${x}</b><span>XP</span></div>`).join('')}</div><button class="btn" id="loginClaim">Claim +${LOGIN_R[streak-1]} XP</button></div>`;el.style.display='flex';
  $('loginClaim').onclick=()=>{PROF.login={last:k,streak,claimed:k};giveXP(LOGIN_R[streak-1]);saveProf();el.style.display='none';SND.ui&&SND.ui();try{menuRank();}catch(_){}};}
// backup / restore
function backupCode(){const data={v:1,prof:PROF,prog:PROGRESS,lo:(()=>{try{return JSON.parse(localStorage.getItem('ir_loadout')||'null');}catch(e){return null;}})()};return 'IR1:'+btoa(unescape(encodeURIComponent(JSON.stringify(data))));}
function restoreCode(code){try{code=code.trim();if(!code.startsWith('IR1:'))throw 0;const d=JSON.parse(decodeURIComponent(escape(atob(code.slice(4)))));if(!d.prof||!d.prog)throw 0;localStorage.setItem('ir_profile',JSON.stringify(d.prof));localStorage.setItem('ir_progress',JSON.stringify(d.prog));if(d.lo)localStorage.setItem('ir_loadout',JSON.stringify(d.lo));return true;}catch(e){return false;}}
function backupHTML(){return `<h4>BACK UP YOUR PROGRESS</h4><p class="sm">Copy this code somewhere safe (WhatsApp it to yourself). Paste it back after reinstalling to restore rank, unlocks and missions.</p><textarea id="bkCode" readonly></textarea><div class="btns"><button class="btn g" id="bkCopy">Copy code</button><button class="btn g" id="bkRestore">Restore from code</button></div>`;}
function wireBackup(){const ta=$('bkCode');if(!ta)return;ta.value=backupCode();$('bkCopy').onclick=()=>{ta.select();try{navigator.clipboard&&navigator.clipboard.writeText(ta.value);}catch(_){}try{document.execCommand('copy');}catch(_){}banner('','Backup code copied','');};
  $('bkRestore').onclick=()=>{const c=prompt('Paste your backup code:');if(!c)return;if(restoreCode(c)){alert('Progress restored. The game will reload.');location.reload();}else alert('That code is not valid.');};}

/* ================= REALISM: weathering shader, skin sheen, cine depth of field, tank exhaust/dust ================= */
const WEA={uDustCol:{value:new THREE.Color(.58,.53,.44)},uDust:{value:.3},uWet:{value:0},uMudCol:{value:new THREE.Color(.21,.17,.12)},uSnow:{value:0}};
const WEA_GLSL_V=`attribute float aH;attribute vec3 aNP;varying vec4 vWEA;uniform float uWN;`;
const WEA_GLSL_F=`uniform vec3 uDustCol,uMudCol;uniform float uDust,uWet,uSnow,uMudH;varying vec4 vWEA;
#define vNP vWEA.xyz
#define vAH vWEA.w
float wh3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float wnz(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(wh3(i),wh3(i+vec3(1,0,0)),f.x),mix(wh3(i+vec3(0,1,0)),wh3(i+vec3(1,1,0)),f.x),f.y),mix(mix(wh3(i+vec3(0,0,1)),wh3(i+vec3(1,0,1)),f.x),mix(wh3(i+vec3(0,1,1)),wh3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const WEA_BUMP=`#ifdef WEA_BUMP
{vec3 q=vNP;float h;
#if WEA_K==1
 float wv=sin(q.x*42.+q.y*3.)*sin(q.y*42.)*.5+.5;float wr=wnz(vec3(q.x*2.2,q.y*7.,q.z*2.2));float wr2=wnz(vec3(q.x*5.,q.y*13.,q.z*5.));h=wr*.6+wr2*.25+wv*.15;
#elif WEA_K==2
 h=wnz(q*34.)*.45+wnz(q*7.)*.55;
#else
 h=wnz(q*4.5)*.55+wnz(q*19.)*.3+wnz(q*60.)*.15;
#endif
 vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);float hx=dFdx(h),hy=dFdy(h);vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);vec3 gb=sign(det)*(hx*r1+hy*r2);
 normal=normalize(abs(det)*normal-WEA_BS*gb);diffuseColor.rgb*=1.-WEA_CV*(1.-h);}
#endif
`;
const WEA_APPLY=`{vec3 wN=normalize((vec4(normal,0.)*viewMatrix).xyz);float n1=wnz(vNP*2.1),n2=wnz(vNP*8.7),n3=wnz(vNP*23.);
 diffuseColor.rgb*=.9+.2*n1;roughnessFactor=clamp(roughnessFactor+(n2-.5)*.14,0.,1.);
 float up=smoothstep(.4,.95,wN.y);
 float mud=uMudH>0.?(1.-smoothstep(uMudH*.5,uMudH,vAH+(n2-.5)*.08))*smoothstep(.25,.65,n1*.65+n3*.35+.15):0.;
 diffuseColor.rgb=mix(diffuseColor.rgb,uMudCol*(.75+.5*n3),mud*.82);roughnessFactor=mix(roughnessFactor,.96,mud);metalnessFactor*=1.-mud;
 float dust=up*uDust*smoothstep(.3,.75,n1*.7+n2*.3);diffuseColor.rgb=mix(diffuseColor.rgb,uDustCol,dust*.5);roughnessFactor=mix(roughnessFactor,1.,dust*.5);
 float sn=up*uSnow*smoothstep(.35,.62,n1*.6+n3*.4+.1);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,.93,.98),sn);roughnessFactor=mix(roughnessFactor,.75,sn);metalnessFactor*=1.-sn;
 float wet=uWet*(1.-sn);diffuseColor.rgb*=1.-.3*wet;roughnessFactor=mix(roughnessFactor,roughnessFactor*.4,wet*(.6+.4*n1));}`;
function weaPatch(m,mudH,worldNoise,scale){if(m.userData.wea)return;m.userData.wea=1;const prev=Object.prototype.hasOwnProperty.call(m,'onBeforeCompile')?m.onBeforeCompile:null;const pk=m.customProgramCacheKey?m.customProgramCacheKey.bind(m):null;
  m.onBeforeCompile=(sh,r)=>{if(prev)prev(sh,r);Object.assign(sh.uniforms,WEA);sh.uniforms.uMudH={value:mudH};sh.uniforms.uWN={value:worldNoise?1:0};
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+WEA_GLSL_V).replace('#include <project_vertex>',`#include <project_vertex>
#ifdef USE_AH
vWEA.w=aH;
#else
vWEA.w=1.;
#endif
#ifdef USE_INSTANCING
vec3 wwp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
#else
vec3 wwp=(modelMatrix*vec4(transformed,1.)).xyz;
#endif
#ifdef USE_NP
vWEA.xyz=aNP;
#else
vWEA.xyz=wwp;
#endif
`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+WEA_GLSL_F).replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+WEA_BUMP+WEA_APPLY);};
  m.customProgramCacheKey=()=>(pk?pk():'')+'|wea'+(mudH>0?1:0)+JSON.stringify(m.defines||{});m.needsUpdate=true;}
function skinPhysical(m){const p=new THREE.MeshPhysicalMaterial();THREE.MeshStandardMaterial.prototype.copy.call(p,m);p.defines={STANDARD:'',PHYSICAL:''};p.sheen=.55;p.sheenColor=new THREE.Color(1,.6,.5);p.sheenRoughness=.5;p.roughness=Math.min(m.roughness??.7,.6);p.name=m.name;return p;}
function weatherize(root,url){url=String(url);let kind=/fp_arms/.test(url)?'arms':/weapons\//.test(url)?'wpn':/nature\//.test(url)?'nat':/vehicles\/|sherman_destroyed|landing_craft/.test(url)?'veh':/us_soldier|axis_soldier|mg_gunner|chars\//.test(url)?'char':'env';
  if(kind==='wpn')return;if(window.__weaOff&&(window.__weaOff==='all'||window.__weaOff.includes(kind)))return;const lowQ=S.quality==='low';if(lowQ&&(kind==='env'||kind==='nat'))return;const mudH={char:.3,veh:.36,env:.1,nat:0,arms:0}[kind];const worldN=kind==='env'||kind==='nat';
  root.updateMatrixWorld(true);const bb=new THREE.Box3();{const t=new V3();root.traverse(o=>{if(!o.isMesh||!o.geometry||!o.geometry.attributes.position)return;const P=o.geometry.attributes.position;const st=Math.max(1,Math.floor(P.count/400));for(let i=0;i<P.count;i+=st){t.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld);bb.expandByPoint(t);}});if(bb.isEmpty())bb.setFromObject(root);}const y0=bb.min.y,hh=Math.max(.01,bb.max.y-bb.min.y);const sz=bb.getSize(new V3());const sc=kind==='char'?1.78/Math.max(.01,sz.y):kind==='veh'?6/Math.max(.01,Math.max(sz.x,sz.z)):1;
  const v=new V3();root.traverse(o=>{if(!o.isMesh)return;if(kind==='char'||kind==='veh'){o.castShadow=true;o.receiveShadow=true;}const g=o.geometry;if(!worldN&&g&&g.attributes.position&&!g.attributes.aNP){const P=g.attributes.position;const a=new Float32Array(P.count),n=new Float32Array(P.count*3);for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld);a[i]=(v.y-y0)/hh;n[i*3]=(v.x-bb.min.x)*sc;n[i*3+1]=(v.y-y0)*sc;n[i*3+2]=(v.z-bb.min.z)*sc;}g.setAttribute('aH',new THREE.BufferAttribute(a,1));g.setAttribute('aNP',new THREE.BufferAttribute(n,3));}
    const mats=Array.isArray(o.material)?o.material:[o.material];const out=mats.map(m=>{if(!m||!m.isMeshStandardMaterial)return m;if(m.transparent||m.alphaTest>0||/eye|dark|glass|visor|scar/i.test(m.name||''))return m;
      if(window.__noSkinP!==1&&kind==='char'&&/skin/i.test(m.name||'')&&!/_B$/.test(m.name)){const p=skinPhysical(m);return p;}
      if(g&&g.attributes.aNP){m.defines=m.defines||{};if(mudH>0)m.defines.USE_AH='';m.defines.USE_NP='';}{const nm=m.name||'';const k=/jacket|trouser|tunic|wool|coat|breech|canvas|webbing|cap_crown|uniform|cloth|chute/i.test(nm)?1:/leather|boot|glove|strap/i.test(nm)?2:/steel|helmet|metal|paint|armou?r|iron|rust/i.test(nm)||kind==='veh'?3:0;if(k&&!lowQ&&!/_B$/.test(nm)&&(kind==='char'||kind==='veh'||kind==='arms')){m.defines=m.defines||{};m.defines.WEA_BUMP='';m.defines.WEA_K=k;m.defines.WEA_BS=(k===1?'0.05':k===2?'0.025':kind==='veh'?'0.03':'0.02');m.defines.WEA_CV=(k===1?'0.16':k===2?'0.08':'0.07');}}if(/_Baked$/.test(m.name||'')){m.defines.WEA_BUMP!==undefined&&delete m.defines.WEA_BUMP;}weaPatch(m,/_Baked$/.test(m.name||'')?.10:mudH,worldN,sc);if(kind==='veh'||kind==='env')m.envMapIntensity=/_Baked$/.test(m.name||'')?1.7:Math.max(m.envMapIntensity||1,.9);return m;});
    o.material=Array.isArray(o.material)?out:out[0];});}
function updWeather01(){const e=ENV_CUR||'day';let dust=.3,wet=0,snow=0,dc=[.58,.53,.44],mc=[.21,.17,.12];
  if(e==='overcast'){dust=.22;}else if(e==='rain'){dust=0;wet=S.weather!==false?.85:.35;mc=[.16,.13,.1];}else if(/snow/.test(e)){dust=0;snow=.7;mc=[.3,.29,.29];}else if(e==='night'){dust=.15;}else if(e==='dusk'){dust=.32;dc=[.6,.5,.4];}
  if(CUR===1&&!MODE&&state!=='air'){wet=.3;dc=[.72,.64,.5];dust=.32;}
  WEA.uDust.value=dust;WEA.uWet.value=wet;WEA.uSnow.value=snow;WEA.uDustCol.value.setRGB(...dc);WEA.uMudCol.value.setRGB(...mc);}
// cutscene depth of field
let BOKEH=null;function updBokeh(){if(!BOKEH)return;const on=state==='cine';BOKEH.enabled=on;if(on){const u=BOKEH.uniforms;u.focus.value=cine&&cine.focus?cine.focus:9;u.aperture.value=.0009;u.maxblur.value=.006;}}
// tanks: exhaust + dust while moving
function updTankFx(dt){if(!LV||!LV.tanks)return;for(const T of LV.tanks){if(!T.alive)continue;const p=T.g.position;if(!T._lp){T._lp=p.clone();continue;}const mv=Math.hypot(p.x-T._lp.x,p.z-T._lp.z);const sp=mv/Math.max(dt,1e-3);
  if(sp>.3){const dx=(T._lp.x-p.x)/(mv||1),dz=(T._lp.z-p.z)/(mv||1);T._fx=(T._fx||0)-dt;if(T._fx<=0){T._fx=.12;const back=p.clone().add(new V3(dx*3.4,0,dz*3.4));const side=new V3(-dz,0,dx);
      for(const s of [-1.4,1.4])emit(/snow/.test(ENV_CUR||'')?'smoke':'dust',back.clone().addScaledVector(side,s).add(new V3(0,.4,0)),1);emit('smoke',back.clone().add(new V3(0,2.1,0)),1);}}
  else{T._idle=(T._idle||0)-dt;if(T._idle<=0){T._idle=.6;const r=T.g.rotation.y;emit('smoke',p.clone().add(new V3(-Math.sin(r)*3,2.1,-Math.cos(r)*3)),1);}}
  T._lp.copy(p);}}

/* ================= DETAILED AIRCRAFT ================= */
function latheZ(prof,seg=28){const pts=prof.map(([y,r])=>new THREE.Vector2(Math.max(r,.001),y));const g=new THREE.LatheGeometry(pts,seg);g.rotateX(-Math.PI/2);return g;}
function wingGeo(span,c0,c1,t0,t1,sweep,dih,round=true){const AF=[[0,0],[.025,.045],[.1,.085],[.28,.1],[.55,.075],[.8,.035],[1,0],[.8,-.012],[.55,-.025],[.28,-.035],[.1,-.03],[.025,-.018]];const N=10;const pos=[],idx=[];
  for(let s=0;s<=N;s++){const t=s/N;let c=c0+(c1-c0)*t;if(round&&t>.82){c*=Math.sqrt(Math.max(.04,1-((t-.82)/.18)**2));}const th=(t0+(t1-t0)*t)/.1;const x=span*t;const le=sweep*t+(c0-c)*.25;const y=x*Math.tan(dih);
    for(const [u,v] of AF)pos.push(x,y+v*c*th*.1*10/10*1,le+u*c);}
  const M=AF.length;for(let s=0;s<N;s++)for(let k=0;k<M;k++){const a=s*M+k,b=s*M+(k+1)%M,c=(s+1)*M+k,d=(s+1)*M+(k+1)%M;idx.push(a,b,c,b,d,c);}
  const tip=N*M;const ci=pos.length/3;pos.push(span,span*Math.tan(dih),sweep+(c0-c1)*.25+c1*.4);for(let k=0;k<M;k++)idx.push(tip+k,tip+(k+1)%M,ci);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  const uv=[];for(let i=0;i<pos.length/3;i++)uv.push(pos[i*3]/4,pos[i*3+2]/4);g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));return g;}
function pairWings(g,mat,x,y,z){const G=new THREE.Group();const r=new THREE.Mesh(g,mat);const l=new THREE.Mesh(g,mat);l.scale.x=-1;G.add(r,l);G.position.set(x,y,z);return G;}
function finGeo(pts,th){const sh=new THREE.Shape();sh.moveTo(pts[0][0],pts[0][1]);for(const p of pts.slice(1))sh.lineTo(p[0],p[1]);const g=new THREE.ExtrudeGeometry(sh,{depth:th,bevelEnabled:true,bevelThickness:th*.4,bevelSize:th*.6,bevelSegments:2,curveSegments:6});g.translate(0,0,-th/2);g.rotateY(-Math.PI/2);return g;}
function frameRings(parent,mat,z0,z1,n,rad,yOff){for(let i=0;i<=n;i++){const t=new THREE.Mesh(new THREE.TorusGeometry(rad(i/n),.025,4,20),mat);t.position.set(0,yOff||0,z0+(z1-z0)*i/n);parent.add(t);}}
function propeller(blades,len,col){const g=new THREE.Group();const bm=new THREE.MeshStandardMaterial({color:col||0x1c1c1c,roughness:.6,metalness:.3});for(let i=0;i<blades;i++){const b=new THREE.Mesh(new THREE.BoxGeometry(.18,len,.05),bm);b.position.y=len/2;const p=new THREE.Group();p.add(b);p.rotation.z=i*Math.PI*2/blades;b.rotation.y=.35;g.add(p);const tip=new THREE.Mesh(new THREE.BoxGeometry(.18,.16,.052),new THREE.MeshBasicMaterial({color:0xd8b830}));tip.position.y=len-.08;p.add(tip);}
  const disc=new THREE.Mesh(new THREE.CircleGeometry(len,28),new THREE.MeshBasicMaterial({color:0x202020,transparent:true,opacity:.07,depthWrite:false,side:THREE.DoubleSide}));g.add(disc);return g;}
function usStar(r){const g=new THREE.Group();const blue=new THREE.MeshBasicMaterial({color:0x1d2d5a,side:THREE.DoubleSide}),white=new THREE.MeshBasicMaterial({color:0xeeeeea,side:THREE.DoubleSide});
  const c=new THREE.Mesh(new THREE.CircleGeometry(r,24),blue);g.add(c);for(const s of [-1,1]){const bar=new THREE.Mesh(new THREE.PlaneGeometry(r*.95,r*.5),white);bar.position.set(s*r*1.3,0,-.001);g.add(bar);const bo=new THREE.Mesh(new THREE.PlaneGeometry(r*1.05,r*.66),blue);bo.position.set(s*r*1.33,0,-.002);g.add(bo);}
  const st=new THREE.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,rr=i%2?r*.38:r*.95;const x=Math.cos(a)*rr,y=Math.sin(a)*rr;i?st.lineTo(x,y):st.moveTo(x,y);}const sm=new THREE.Mesh(new THREE.ShapeGeometry(st),white);sm.position.z=.002;g.add(sm);return g;}
function cross(r){const g=new THREE.Group();const w=new THREE.MeshBasicMaterial({color:0xf0f0f0,side:THREE.DoubleSide}),b=new THREE.MeshBasicMaterial({color:0x111111,side:THREE.DoubleSide});for(const [m,s,z] of [[w,1,0],[b,.7,.002]]){const h=new THREE.Mesh(new THREE.PlaneGeometry(r*2*s,r*.55*s),m);h.position.z=z;g.add(h);const v=new THREE.Mesh(new THREE.PlaneGeometry(r*.55*s,r*2*s),m);v.position.z=z;g.add(v);}return g;}
function mkBomber(){const g=new THREE.Group();if(!mkBomber.tex){mkBomber.tex=airTex((x,w,h)=>{x.fillStyle='#a9aca4';x.fillRect(0,0,w,h);x.strokeStyle='rgba(55,58,54,.55)';x.lineWidth=1.4;for(let i=0;i<=w;i+=26){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke();}for(let j=0;j<=h;j+=52){x.beginPath();x.moveTo(0,j);x.lineTo(w,j);x.stroke();}x.fillStyle='rgba(60,60,58,.55)';for(let i=0;i<=w;i+=26)for(let j=0;j<h;j+=6)x.fillRect(i-1,j,1.2,1.2);for(let i=0;i<40;i++){x.fillStyle=Math.random()<.5?'rgba(70,72,66,.1)':'rgba(220,222,214,.12)';x.fillRect(Math.random()*w,Math.random()*h,20+Math.random()*60,8+Math.random()*30);}x.fillStyle='rgba(40,34,28,.25)';for(let i=0;i<14;i++)x.fillRect(Math.random()*w,Math.random()*h,2,30+Math.random()*60);},512,512);mkBomber.tex.wrapS=mkBomber.tex.wrapT=THREE.RepeatWrapping;mkBomber.tex.repeat.set(3,3);}
  const al=new THREE.MeshStandardMaterial({color:0xc4c7c0,roughness:.38,metalness:.75,map:mkBomber.tex,side:THREE.DoubleSide}),od=new THREE.MeshStandardMaterial({color:0x4a4e36,roughness:.8,metalness:.1}),dk=new THREE.MeshStandardMaterial({color:0x26282a,roughness:.6,metalness:.4}),
    gl=new THREE.MeshStandardMaterial({color:0x9fbfd0,roughness:.05,metalness:.1,transparent:true,opacity:.4,depthWrite:false}),fr=new THREE.MeshStandardMaterial({color:0x5a5e58,roughness:.5,metalness:.6});
  const L=22.6;const prof=[[0,.12],[1.2,.45],[3,.85],[6,1.18],[10,1.38],[15,1.42],[18.6,1.34],[20.2,1.15],[21.2,.9]];const fus=new THREE.Mesh(latheZ(prof),al);fus.position.z=L/2-1.4;fus.scale.x=.94;g.add(fus);
  const nose=new THREE.Mesh(new THREE.SphereGeometry(.95,20,12,0,Math.PI*2,0,Math.PI/2),gl);nose.rotation.x=-Math.PI/2;nose.position.z=-10.9;nose.scale.set(.94,1,1.5);g.add(nose);frameRings(g,fr,-11.6,-10.2,3,t=>.55+t*.38);
  const chin=new THREE.Mesh(new THREE.SphereGeometry(.42,12,10),dk);chin.position.set(0,-.95,-10.2);g.add(chin);for(const x of[-.12,.12]){const b=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.9,6).rotateX(Math.PI/2),dk);b.position.set(x,-.95,-10.8);g.add(b);}
  const ag=new THREE.Mesh(new THREE.BoxGeometry(1.5,.05,3.2),od);ag.position.set(0,1.1,-8.4);ag.rotation.x=.18;g.add(ag);
  const cp=new THREE.Mesh(new THREE.SphereGeometry(.9,16,10,0,Math.PI*2,0,Math.PI/2),gl);cp.position.set(0,1.05,-7.3);cp.scale.set(1,.55,1.6);g.add(cp);for(const z of[-8.4,-7.8,-7.2,-6.6])for(const s of[-1,1]){const f=new THREE.Mesh(new THREE.BoxGeometry(.04,.5,.04),fr);f.position.set(s*.55,1.25,z);f.rotation.z=s*-.5;g.add(f);}
  const ball=new THREE.Mesh(new THREE.SphereGeometry(.6,16,12),dk);ball.position.set(0,-1.45,1.5);g.add(ball);for(const x of[-.1,.1]){const b=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,1,6).rotateX(Math.PI/2),dk);b.position.set(x,-1.5,.9);g.add(b);}
  for(const s of[-1,1])for(const z of[3.2,4.6]){const wnd=new THREE.Mesh(new THREE.PlaneGeometry(.9,.6),dk);wnd.position.set(s*1.33,.25,z);wnd.rotation.y=s*Math.PI/2;g.add(wnd);}
  const tg=new THREE.Mesh(new THREE.BoxGeometry(.7,.8,1.2),dk);tg.position.set(0,-.1,10.4);g.add(tg);
  const wg=wingGeo(15.6,5.8,2.1,.62,.2,1.6,.075);g.add(pairWings(wg,al,.9,-.35,-6.6));
  const fin=new THREE.Mesh(finGeo([[0,0],[5.6,0],[4.4,4.8],[3.6,5.6],[2.6,5.7],[1.4,3.2],[-2.2,.8],[-3.4,0]],.18),al);fin.position.set(0,.6,7.4);g.add(fin);
  const hs=wingGeo(5.2,3,1.3,.3,.12,.6,0);g.add(pairWings(hs,al,.4,.25,8.4));
  g.userData.props=[];for(const x of[-10.2,-5,5,10.2]){const n=new THREE.Mesh(new THREE.CylinderGeometry(.72,.6,3.6,18).rotateX(Math.PI/2),al);n.position.set(x,-.15,-6.7);g.add(n);const cw=new THREE.Mesh(new THREE.TorusGeometry(.72,.09,8,20),dk);cw.position.set(x,-.15,-8.45);g.add(cw);
    const face=new THREE.Mesh(new THREE.CircleGeometry(.66,18),dk);face.position.set(x,-.15,-8.47);face.rotation.y=Math.PI;g.add(face);for(let k=0;k<9;k++){const a=k/9*Math.PI*2;const cy=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,.3,6),fr);cy.position.set(x+Math.cos(a)*.45,-.15+Math.sin(a)*.45,-8.5);cy.rotation.x=Math.PI/2;g.add(cy);}
    const sp=new THREE.Mesh(new THREE.ConeGeometry(.24,.5,12).rotateX(-Math.PI/2),dk);sp.position.set(x,-.15,-8.75);g.add(sp);const pr=propeller(3,1.75);pr.position.set(x,-.15,-8.65);g.add(pr);g.userData.props.push(pr);
    const ex=new THREE.Mesh(new THREE.CylinderGeometry(.12,.14,.6,8),new THREE.MeshStandardMaterial({color:0x5a3a2a,roughness:.8,metalness:.5}));ex.position.set(x+.5,-.75,-5.8);ex.rotation.x=Math.PI/2;g.add(ex);
    const tr=new THREE.Mesh(new THREE.CylinderGeometry(.08,.7,150,8,1,true).rotateX(Math.PI/2).translate(0,0,75),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.16,depthWrite:false}));tr.position.set(x,-.15,-4.6);g.add(tr);}
  for(const s of[-1,1]){const st=usStar(.75);st.position.set(s*1.36,.1,5.8);st.rotation.y=s*Math.PI/2;g.add(st);}const ws=usStar(1.1);ws.rotation.x=-Math.PI/2;ws.position.set(-11,-.05+11*Math.tan(.075),-5.2);g.add(ws);
  g.traverse(o=>{if(o.isMesh)o.castShadow=false;});return g;}
function mkFighter(){const g=new THREE.Group();if(!mkFighter.tex){mkFighter.tex=airTex((x,w,h)=>{x.fillStyle='#7a8180';x.fillRect(0,0,w,h);for(let i=0;i<180;i++){x.fillStyle=Math.random()<.5?'rgba(70,82,78,.55)':'rgba(96,100,104,.5)';x.beginPath();x.ellipse(Math.random()*w,Math.random()*h,4+Math.random()*16,3+Math.random()*10,Math.random()*3,0,7);x.fill();}x.strokeStyle='rgba(30,30,30,.35)';x.lineWidth=1;for(let i=0;i<=w;i+=40){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke();}x.fillStyle='rgba(30,26,20,.35)';for(let i=0;i<10;i++)x.fillRect(Math.random()*w,Math.random()*h,1.5,20+Math.random()*40);},256,256);mkFighter.tex.wrapS=mkFighter.tex.wrapT=THREE.RepeatWrapping;}
  const c=new THREE.MeshStandardMaterial({color:0xb8bec0,roughness:.55,metalness:.35,map:mkFighter.tex,side:THREE.DoubleSide}),y=new THREE.MeshStandardMaterial({color:0xd8b23a,roughness:.55,metalness:.2}),d=new THREE.MeshStandardMaterial({color:0x2a2c2a,roughness:.6,metalness:.4}),
    gl=new THREE.MeshStandardMaterial({color:0x9ab8c8,roughness:.05,transparent:true,opacity:.45,depthWrite:false}),fr=new THREE.MeshStandardMaterial({color:0x50564f,roughness:.5,metalness:.4});
  const prof=[[0,.05],[1,.32],[3,.5],[5.2,.62],[6.6,.6],[7.6,.55],[8.3,.42]];const f=new THREE.Mesh(latheZ(prof,20),c);f.position.z=4.3;f.scale.set(.85,1,1);g.add(f);
  const cowl=new THREE.Mesh(new THREE.CylinderGeometry(.55,.6,1.3,18).rotateX(Math.PI/2),y);cowl.position.z=-4.35;g.add(cowl);const sp=new THREE.Mesh(new THREE.ConeGeometry(.3,.75,14).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0xe8e8e0,roughness:.5}));sp.position.z=-5.3;g.add(sp);
  const pr=propeller(3,1.5,0x222222);pr.position.z=-5.05;g.add(pr);g.userData.prop=pr;
  for(const s of[-1,1])for(let k=0;k<3;k++){const ex=new THREE.Mesh(new THREE.BoxGeometry(.08,.08,.22),new THREE.MeshStandardMaterial({color:0x4a2a1a,roughness:.7,metalness:.5}));ex.position.set(s*.5,.05-k*.13,-3.6);g.add(ex);}
  const cn=new THREE.Mesh(new THREE.SphereGeometry(.42,14,10,0,Math.PI*2,0,Math.PI/2),gl);cn.position.set(0,.45,-1.4);cn.scale.set(1,.85,2.2);g.add(cn);for(const z of[-2.1,-1.4,-.7]){const fm=new THREE.Mesh(new THREE.TorusGeometry(.4,.025,4,14,Math.PI),fr);fm.position.set(0,.45,z);g.add(fm);}
  const wg=wingGeo(4.9,2.1,.95,.3,.12,.4,.1);g.add(pairWings(wg,c,.4,-.32,-2.2));const hs=wingGeo(1.6,.95,.5,.12,.06,.25,0);g.add(pairWings(hs,c,.2,.35,3.6));
  const fin=new THREE.Mesh(finGeo([[0,0],[1.4,0],[1.2,1.1],[.6,1.35],[0,1.2],[-.4,.2]],.08),c);fin.position.set(0,.35,3.4);g.add(fin);
  const rud=new THREE.Mesh(new THREE.BoxGeometry(.09,1,.4),y);rud.position.set(0,.95,4.9);g.add(rud);
  for(const s of[-1,1]){const cr=cross(.42);cr.rotation.x=-Math.PI/2;cr.position.set(s*3.6,-.3+3.2*.1+.12,-1.6);g.add(cr);const cs=cross(.38);cs.position.set(s*.53,.05,2.2);cs.rotation.y=s*Math.PI/2;g.add(cs);}
  for(const s of[-1,1]){const gn=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.7,6).rotateX(Math.PI/2),d);gn.position.set(s*1.9,-.2,-2.7);g.add(gn);}
  return g;}

/* ================= LOBBY (PUBG-style main menu) ================= */
let LBM=(()=>{try{return localStorage.getItem('ir_lbm')||'campaign';}catch(e){return 'campaign';}})();let LOBBY=null;
const LB_INFO={campaign:['CAMPAIGN','Story missions across Europe, 1944–45'],br:['LAST STAND','30 soldiers · loot · shrinking zone'],tdm:['SKIRMISH','5 v 7 bots · first to 40 kills'],surv:['SURVIVAL','Endless waves · tanks from wave 4']};
function nextMission(){const ids=[1,...Object.keys(LEVELS).map(Number).filter(n=>n!==1&&n<100).sort((a,b)=>a-b),12];return ids.find(n=>!PROGRESS.done[n])||1;}
function lbRender(){const el=$('lbMode');if(!el)return;document.querySelectorAll('[data-lbm]').forEach(b=>b.classList.toggle('on',b.dataset.lbm===LBM));const [t,d]=LB_INFO[LBM];let sub=d;
  if(LBM==='campaign'){const n=nextMission();const L=n===12?AIRDEF:LEVELS[n]||{title:'OMAHA BEACH'};sub=`Next: Mission ${n} — ${n===1?'BLOODY OMAHA':L.title}`;}
  el.innerHTML=`<small>SELECTED MODE</small><b>${t}</b><span>${sub}</span>`;const xp=$('lbXP');if(xp)xp.textContent=(PROF.xp||0).toLocaleString();
  const ch=$('lbChal');if(ch){try{const d=dailies();const done=d.filter(x=>x.done).length;ch.innerHTML=`<b>DAILY CHALLENGES</b> ${done}/${d.length}<i style="width:${done/d.length*100}%"></i>`;}catch(_){}}
  const dot=$('lbGiftDot');if(dot)dot.style.display=PROF.login&&PROF.login.claimed===todayKey()?'none':'block';}
function lbStart(){if(LBM==='campaign'){SELECTED=nextMission();briefing();}else openModes(LBM);}
function lbDaily(){const k=todayKey();if(PROF.login&&PROF.login.claimed===k){showLogin(PROF.login.streak||1,k);const b=$('loginClaim');if(b){b.textContent='Come back tomorrow';b.onclick=()=>{$('loginCal').style.display='none';};}}else checkLogin();}
function ensureLobby(){if(LOBBY||!CHAR.us||!CHAR.us.length||CUR!==1)return;const s=makeSoldier('us',0);if(!s)return;try{setSoldierGun(s,LOADOUT.primary||'garand');}catch(_){}scene.add(s.g);
  const x=12,z=30;s.g.position.set(x,H(x,z),z);s.g.rotation.y=-.12;LOBBY={s,x,z,gun:LOADOUT.primary,t:0};}
function updLobby(dt){const inMenu=state==='menu'&&CUR===1;if(inMenu)ensureLobby();if(!LOBBY)return;LOBBY.s.g.visible=inMenu;if(!inMenu)return;const s=LOBBY.s;
  if(s.mixer&&!mixers.includes(s.mixer))mixers.push(s.mixer);if(LOBBY.gun!==LOADOUT.primary){try{setSoldierGun(s,LOADOUT.primary);}catch(_){}LOBBY.gun=LOADOUT.primary;}animRun(s,0,dt,0,0);
  LOBBY.t+=dt;const S=new V3(LOBBY.x,H(LOBBY.x,LOBBY.z),LOBBY.z);const nar=innerWidth/innerHeight<1.6;camera.position.set(S.x-.9+Math.sin(LOBBY.t*.15)*.08,S.y+1.38+Math.sin(LOBBY.t*.21)*.03,S.z+3.15);camera.lookAt(S.x+(nar?.15:.32),S.y+.98,S.z);
  if(camera.fov!==45){camera.fov=45;camera.updateProjectionMatrix();}}

/* ==== B13 START */
/* ================= BUILD 1.3: TWO FRONTS — Indian Army campaign ================= */
const ssf=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const isInd=()=>!!(LEVELS[CUR]&&LEVELS[CUR].front==='ind');
const HERO=()=>isInd()?'Arjun':'Kane';const HEROU=()=>isInd()?'ARJUN':'KANE';
// ---- uniforms: recolour the existing soldier textures + period headgear ----
const RECOL=new Map();
function recolorTex(tex,hex,gain=1){if(!tex||!tex.image)return tex;const key=tex.uuid+'|'+hex+'|'+gain;if(RECOL.has(key))return RECOL.get(key);
  const img=tex.image;const W=Math.min(1024,img.width||1024),Hh=Math.min(1024,img.height||1024);const cv=document.createElement('canvas');cv.width=W;cv.height=Hh;const cx=cv.getContext('2d',{willReadFrequently:true});
  try{cx.drawImage(img,0,0,W,Hh);}catch(e){return tex;}const d=cx.getImageData(0,0,W,Hh),p=d.data;let sum=0,n=0;for(let i=0;i<p.length;i+=64){const l=p[i]*.3+p[i+1]*.59+p[i+2]*.11;if(l<6)continue;sum+=l;n++;}const mean=Math.max(8,sum/Math.max(1,n))*1.12;
  const tr=(hex>>16&255)*gain,tg=(hex>>8&255)*gain,tb=(hex&255)*gain;for(let i=0;i<p.length;i+=4){const l=(p[i]*.3+p[i+1]*.59+p[i+2]*.11)/mean;const k=Math.pow(l,.9);p[i]=Math.min(255,tr*k);p[i+1]=Math.min(255,tg*k);p[i+2]=Math.min(255,tb*k);}
  cx.putImageData(d,0,0);const t=tex.clone();t.source=new THREE.Source(cv);t.needsUpdate=true;RECOL.set(key,t);return t;}
function cloneWea(m){const c=m.clone();if(m.userData.wea){c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey;c.userData.wea=1;}return c;}
const HG_MATS={};function hgMat(hex,rough=.92,metal=0){const k=hex+'|'+rough;return HG_MATS[k]||(HG_MATS[k]=new THREE.MeshStandardMaterial({color:hex,roughness:rough,metalness:metal}));}
function headgear(kind){const g=new THREE.Group();const add=(geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.scale.set(sx,sy,sz);m.castShadow=true;g.add(m);return m;};
  if(kind==='pagri'||kind==='pagriO'){const M=hgMat(kind==='pagri'?0x9d8a60:0x5f5c40,.97);add(new THREE.SphereGeometry(.112,18,10,0,Math.PI*2,0,Math.PI*.6),M,0,-.045,.002,0,0,0,1,.82,1.1);
    for(let i=0;i<5;i++){const t=add(new THREE.TorusGeometry(.104-i*.005,.019,6,24),M,0,-.05+i*.021,.004,Math.PI/2,0,0,1,1.12,1);t.rotation.order='YXZ';t.rotation.set(Math.PI/2+(i%2?.32:-.32)*(1-i*.12),0,0);t.rotation.y=(i%2?.5:-.5);}
    add(new THREE.SphereGeometry(.03,8,6),M,0,.035,.05,0,0,0,1,.7,1);}
  else if(kind==='brodie'||kind==='brodieS'||kind==='brodieJ'){const M=hgMat(kind==='brodieS'?0x9b8b63:kind==='brodieJ'?0x434a30:0x4d5038,.62,.25);add(new THREE.SphereGeometry(.128,18,8,0,Math.PI*2,0,Math.PI/2),M,0,-.005,.005,0,0,0,1,.62,1.08);
    add(new THREE.CylinderGeometry(.195,.2,.012,24),M,0,-.008,.005,.04,0,0,1,1,1.05);if(kind==='brodieJ'){const N=hgMat(0x3c4128,1);add(new THREE.SphereGeometry(.132,10,6,0,Math.PI*2,0,Math.PI/2),N,0,-.002,.005,0,0,0,1.02,.66,1.1).material.wireframe=true;}}
  else if(kind==='slouch'){const M=hgMat(0x4d4b33,.98);add(new THREE.CylinderGeometry(.088,.112,.1,16),M,0,.02,.005);add(new THREE.CylinderGeometry(.22,.22,.012,24),M,0,-.03,.005,0,0,.32);add(new THREE.TorusGeometry(.105,.012,5,20),hgMat(0x2e2a1c,1),0,-.02,.005,Math.PI/2);}
  else if(kind==='t90'){const M=hgMat(0x5b5a3e,.7,.2);add(new THREE.SphereGeometry(.128,18,10,0,Math.PI*2,0,Math.PI*.55),M,0,-.02,.004,0,0,0,1,.88,1.06);add(new THREE.TorusGeometry(.124,.01,5,24),M,0,-.034,.004,Math.PI/2+.08);
    add(new THREE.CircleGeometry(.014,5),hgMat(0xc9a63a,.5,.4),0,.03,.118,-.35);}
  else if(kind==='cap'){const M=hgMat(0x8a7b4c,.97);add(new THREE.CylinderGeometry(.104,.112,.08,16),M,0,.0,.004);add(new THREE.BoxGeometry(.13,.01,.06),hgMat(0x2a2418,.6),0,-.035,.115,.2);
    const F=new THREE.MeshStandardMaterial({color:0x8f8256,roughness:1,side:THREE.DoubleSide});for(let i=0;i<4;i++){const a=Math.PI*.55+i*Math.PI*.3;add(new THREE.PlaneGeometry(.075,.16),F,Math.sin(a)*.108,-.1,Math.cos(a)*.108,.08,a,0);}
    add(new THREE.CircleGeometry(.012,5),hgMat(0xc9a63a,.5,.4),0,.005,.113);}
  return g;}
const UNI={ind:{base:'us',jac:0xa38c60,tro:0x958058,web:0xa8966e,skin:[.72,.62,.53],heads:['pagri','brodieS','slouch','pagriO']},
  indJ:{base:'us',jac:0x666046,tro:0x5c573f,web:0x6e6c4c,skin:[.72,.62,.53],heads:['pagriO','slouch','brodieJ','pagri']},
  jpn:{base:'axis',jac:0x8b7c4d,tro:0x837449,web:0x9c8c62,lea:0x4e3e2a,skin:[.95,.84,.7],heads:['t90','cap','t90']},
  dak:{base:'axis',jac:0xa69672,tro:0x988a62,web:0xa89a72,helm:0xa8956a,heads:[null]}};
function buildUniform(key){if(CHAR[key]&&CHAR[key].length)return;const U=UNI[key];const list=CHAR[U.base];if(!list||!list.length)return;const src=list.find(c=>/us_soldier|axis_soldier/.test(c.file))||list[0];const out=[];
  for(const hk of U.heads){const sc=SkeletonUtils.clone(src.scene);sc.traverse(o=>{if(!o.isMesh||!o.material)return;const m=o.material,nm=m.name||'';let c=cloneWea(m);
      if(/^helmet_(steel|dark|canvas)/i.test(nm)&&!U.helm)o.visible=false;else if(/jacket|tunic/i.test(nm))c.map=recolorTex(m.map,U.jac);else if(/trouser/i.test(nm))c.map=recolorTex(m.map,U.tro);else if(/canvas/i.test(nm))c.map=recolorTex(m.map,U.web);else if(/leather/i.test(nm)&&U.lea)c.map=recolorTex(m.map,U.lea);
      else if(/^skin/i.test(nm)&&U.skin){c.color.setRGB(...U.skin);}else if(/helmet/i.test(nm)){if(U.helm)c.map=recolorTex(m.map,U.helm);else o.visible=false;}o.material=c;});
    if(hk){const hb=findBone(sc,'Head');if(hb){sc.updateMatrixWorld(true);const ws=hb.getWorldScale(new V3()).x||1;const f=1/(ws*src.scale);const h=headgear(hk);const ff=h.userData.fit?1/((ws)||1):f;h.scale.setScalar(ff);h.position.set(0,.135*ff,.012*ff);hb.add(h);}}
    out.push({scene:sc,anims:src.anims,scale:src.scale,minY:src.minY,file:key+'_'+(hk||'x')});}
  CHAR[key]=out;}
// first-person sleeves + hands
let ARMS_T=null,ARMS_TK=null;
function setArmsTone(kind){if(!ARMS||!ARMS.root)return;if(!ARMS_MATS){const ms=[];ARMS.root.traverse(o=>{if(o.isMesh)ms.push(o);});ARMS_MATS=ms.map(m=>m.material);}if(ARMS_TK===kind)return;ARMS_TK=kind;const ms=[];ARMS.root.traverse(o=>{if(o.isMesh)ms.push(o);});
  if(!kind){ms.forEach((m,i)=>m.material=ARMS_MATS[i]);return;}const U=UNI[kind];ms.forEach((m,i)=>{const o=ARMS_MATS[i];const nm=o.name||'';if(/sleeve/i.test(nm)){const c=cloneWea(o);c.map=recolorTex(o.map,U.jac);c.fog=false;m.material=c;}else if(/skin/i.test(nm)){const c=cloneWea(o);c.color.setRGB(...U.skin);c.fog=false;m.material=c;}else m.material=o;});}
// ---- environments ----
Object.assign(ENV,{desert:{elev:58,az:65,turb:10,ray:1.1,sun:0xfff0d2,sunI:4.8,hemiS:0xc0b8a0,hemiG:0x7a6648,hemiI:1.7,fog:0xc8b894,fogK:.8,exp:.66},
  cassino:{elev:78,az:-30,turb:12,ray:1.6,sun:0xffc894,sunI:2.8,hemiS:0x8a94a4,hemiG:0x3e3a30,hemiI:1.5,fog:0x6f737c,fogK:1.35,exp:1},
  jungle:{elev:55,az:30,turb:14,ray:1.1,sun:0xfff0d8,sunI:3.9,hemiS:0xa8b8a0,hemiG:0x3e4a2c,hemiI:2.0,fog:0x99a892,fogK:1.7,exp:.95},
  jungleNight:{elev:100,az:30,turb:2,ray:.2,sun:0x9cb8d0,sunI:2.1,hemiS:0x6f8a88,hemiG:0x2a3428,hemiI:1.7,fog:0x1b2a26,fogK:1.6,exp:1.6,night:1},
  hillDusk:{elev:86,az:200,turb:14,ray:2.6,sun:0xff9a5a,sunI:3.3,hemiS:0x8a8a8c,hemiG:0x3e3a2c,hemiI:1.5,fog:0x7a6a5e,fogK:1.6,exp:1.05}});
Object.assign(SKYZ,{cassino:0x56647e,desert:0x6d9ac6,jungle:0x6f8fa8,jungleNight:0x07100e,hillDusk:0x3c4058});
Object.assign(GRADES,{cassino:[.95,1.08,[0,.004,.016],[.025,.01,-.01]],desert:[1.04,1.07,[-.01,-.004,.012],[.035,.02,-.015]],jungle:[1.1,1.05,[-.012,.006,.01],[.012,.016,-.01]],jungleNight:[.95,1.05,[0,.01,.02],[.01,.015,0]],hillDusk:[1.06,1.07,[-.008,-.004,.02],[.04,.012,-.016]]});
{const _uw=updWeather01;updWeather01=function(){_uw();const e=ENV_CUR;if(e==='desert'){WEA.uDust.value=.55;WEA.uDustCol.value.setRGB(.78,.68,.5);}else if(e==='jungle'||e==='jungleNight'){WEA.uWet.value=.3;WEA.uDust.value=.12;WEA.uMudCol.value.setRGB(.2,.15,.1);}else if(e==='hillDusk'){WEA.uDust.value=.3;WEA.uMudCol.value.setRGB(.22,.16,.11);}};}
// ---- tropical & desert vegetation (instanced, procedural) ----
const VEG={};
function vegTex(kind){return VEG['t'+kind]||(VEG['t'+kind]=(()=>{const t=ctex(128,256,(x,w,h)=>{x.clearRect(0,0,w,h);
  if(kind==='frond'){x.strokeStyle='#3d5226';x.lineWidth=5;x.beginPath();x.moveTo(64,256);x.lineTo(64,0);x.stroke();for(let y=8;y<250;y+=7){const L=44*Math.sin(y/256*Math.PI)+10;for(const s of[-1,1]){x.strokeStyle=`hsl(${rnd(78,96)},${rnd(35,50)}%,${rnd(22,34)}%)`;x.lineWidth=4;x.beginPath();x.moveTo(64,y);x.lineTo(64+s*L,y-L*.55);x.stroke();}}}
  else if(kind==='leaf'){x.fillStyle='#4a6a2a';x.beginPath();x.ellipse(64,128,56,124,0,0,Math.PI*2);x.fill();for(let i=0;i<220;i++){x.fillStyle=`rgba(${rnd(30,80)|0},${rnd(70,110)|0},${rnd(20,50)|0},.5)`;x.fillRect(rnd(20,108),rnd(10,246),rnd(2,8),2);}
    x.strokeStyle='#8a9a5a';x.lineWidth=3;x.beginPath();x.moveTo(64,250);x.lineTo(64,6);x.stroke();x.globalCompositeOperation='destination-out';for(let i=0;i<6;i++){x.beginPath();x.moveTo(rnd(0,1)<.5?0:128,rnd(30,230));x.lineTo(64,rnd(30,230));x.lineWidth=2;x.stroke();}}
  else if(kind==='bam'){for(let i=0;i<40;i++){const cx=rnd(15,113),cy=rnd(15,240),a=rnd(-1.2,1.2);x.save();x.translate(cx,cy);x.rotate(a);x.fillStyle=`hsl(${rnd(70,95)},${rnd(35,55)}%,${rnd(25,40)}%)`;x.beginPath();x.ellipse(0,0,4,22,0,0,Math.PI*2);x.fill();x.restore();}}});t.colorSpace=THREE.SRGBColorSpace;return t;})());}
function vegMat(kind,tint){const k='m'+kind+tint;return VEG[k]||(VEG[k]=(()=>{const m=new THREE.MeshStandardMaterial({map:vegTex(kind),alphaTest:.45,side:THREE.DoubleSide,roughness:.85,color:tint});m.userData.depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:m.map,alphaTest:.45});return m;})());}
function bendPlane(w,L,segs,droop,fold=.15){const g=new THREE.PlaneGeometry(w,L,2,segs);g.translate(0,L/2,0);const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);const t=y/L;p.setXYZ(i,x,y*Math.cos(t*droop)-0,-(Math.abs(x)/w)*fold*L*.3-y*Math.sin(t*droop)*.9);}g.computeVertexNormals();return g;}
function vegGeo(kind){return VEG['g'+kind]||(VEG['g'+kind]=(()=>{const parts=[];
  if(kind==='palm'){const tr=new THREE.CylinderGeometry(.14,.22,8,7,8);tr.translate(0,4,0);const p=tr.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setX(i,p.getX(i)+Math.pow(y/8,2)*1.1);}tr.computeVertexNormals();
    const fr=[];for(let i=0;i<9;i++){const f=bendPlane(1.05,3.6,6,1.3);f.rotateX(-Math.PI*.18-rnd(0,.25));f.rotateY(i/9*Math.PI*2+rnd(-.2,.2));f.translate(1.1,7.9,0);fr.push(f);}parts.push([tr,'bark'],[mergeGeos(fr),'frond']);}
  else if(kind==='bamboo'){const cs=[],ls=[];for(let i=0;i<11;i++){const h=rnd(6,9.5),a=rnd(0,6.28),r=rnd(.1,.7),lean=rnd(.05,.22);const c=new THREE.CylinderGeometry(.045,.06,h,5,4);c.translate(0,h/2,0);c.rotateZ(lean);c.rotateY(a);c.translate(Math.cos(a)*r,0,Math.sin(a)*r);cs.push(c);
      for(let k=0;k<3;k++){const l=new THREE.PlaneGeometry(1.3,2.4);l.rotateY(rnd(0,3));l.rotateX(rnd(-.4,.4));const yy=h*(.62+k*.13);l.translate(Math.cos(a)*r+Math.sin(lean)*yy*Math.cos(a),yy,Math.sin(a)*r+Math.sin(lean)*yy*Math.sin(a));ls.push(l);}}
    parts.push([mergeGeos(cs),'culm'],[mergeGeos(ls),'bam']);}
  else if(kind==='banana'){const st=new THREE.CylinderGeometry(.12,.16,1.6,6);st.translate(0,.8,0);const ls=[];for(let i=0;i<7;i++){const l=bendPlane(.75,2.3,5,1.1,.05);l.rotateX(-Math.PI*.12-rnd(0,.35));l.rotateY(i/7*Math.PI*2+rnd(-.3,.3));l.translate(0,1.4,0);ls.push(l);}parts.push([st,'culmD'],[mergeGeos(ls),'leaf']);}
  else if(kind==='canopy'){const tr=new THREE.CylinderGeometry(.32,.5,13,12,9);tr.translate(0,6.5,0);{const P=tr.attributes.position;for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),a=Math.atan2(z,x),k=Math.exp(-y*.75);const f=1+k*(.55+.75*Math.max(0,Math.cos(a*4+.6)))+.05*Math.sin(a*3+y*.9);P.setXYZ(i,x*f+Math.sin(y*.35)*.12,y,z*f+Math.cos(y*.28)*.1-.1);}tr.computeVertexNormals();}const cs=[];if(!window.__oldTrees)for(let i=0;i<64;i++){const a=rnd(0,6.283),q=Math.sqrt(Math.random())*4.6,z=rnd(1.9,2.7);const c=new THREE.PlaneGeometry(z,z);c.rotateZ(rnd(-.5,.5));c.rotateX(rnd(-1.1,.2));c.rotateY(rnd(0,6.283));const y=14.6-q*q*.11-rnd(0,1.5);c.translate(Math.cos(a)*q,y,Math.sin(a)*q);const n=c.attributes.normal;for(let j=0;j<n.count;j++){const v=new V3(Math.cos(a)*q*.16,.9,Math.sin(a)*q*.16).normalize();n.setXYZ(j,v.x,v.y,v.z);}cs.push(c);}else for(let i=0;i<5;i++){const c=lumpy(new THREE.IcosahedronGeometry(rnd(2.6,3.8),1),.35,i*7+3);c.scale(1,.5,1);c.translate(rnd(-2.2,2.2),rnd(11,14.5),rnd(-2.2,2.2));cs.push(c);}parts.push([tr,'bark'],[mergeGeos(cs),'crown']);}
  else if(kind==='scrub'&&!window.__oldTrees)parts.push([foliageCards(1.25,-.03,.62,3,0),'scrub']);
  else if(kind==='scrub'){const cs=[];for(let i=0;i<4;i++){const c=lumpy(new THREE.IcosahedronGeometry(rnd(.3,.6),0),.4,i*3+1);c.scale(1,.6,1);c.translate(rnd(-.5,.5),.25,rnd(-.5,.5));cs.push(c);}parts.push([mergeGeos(cs),'scrub']);}
  else if(kind==='fern'){const ls=[];for(let i=0;i<6;i++){const l=bendPlane(.5,1.3,4,1.3,.05);l.rotateX(-Math.PI*.3);l.rotateY(i/6*Math.PI*2);ls.push(l);}parts.push([mergeGeos(ls),'frond']);}
  return parts;})());}
function mergeGeos(list){const gs=list.map(g=>{const n=g.index?g.toNonIndexed():g;for(const k of Object.keys(n.attributes))if(!['position','normal','uv'].includes(k))n.deleteAttribute(k);return n;});return BGU.mergeGeometries(gs,false);}
const VEGM={bark:()=>new THREE.MeshStandardMaterial({color:0x6b5a44,roughness:.95}),culm:()=>new THREE.MeshStandardMaterial({color:0x8d9a4c,roughness:.6}),culmD:()=>new THREE.MeshStandardMaterial({color:0x5c6a34,roughness:.8}),
  crown:()=>!window.__oldTrees?foliageMat('sprig'):new THREE.MeshStandardMaterial({color:0x2f4a22,roughness:.9,flatShading:true}),scrub:()=>!window.__oldTrees?(()=>{const m=foliageMat('grass');m.color.setHex(0xb09a62);m.emissive.setHex(0);return m;})():new THREE.MeshStandardMaterial({color:0x7a7046,roughness:1,flatShading:true}),frond:()=>vegMat('frond',0xffffff),leaf:()=>vegMat('leaf',0xffffff),bam:()=>vegMat('bam',0xffffff)};
function vegMatOf(k){return VEG['M'+k]||(VEG['M'+k]=VEGM[k]());}
function vegPut(kind,x,z,s=1){if(!LV)return;const y=H(x,z);(LV.veg=LV.veg||{});(LV.veg[kind]=LV.veg[kind]||[]).push(new THREE.Matrix4().compose(new V3(x,y-.05,z),new THREE.Quaternion().setFromAxisAngle(UP,rnd(0,6.28)),new V3(s,s*rnd(.9,1.12),s)));
  if(kind==='palm'||kind==='canopy'){const sc=kind==='canopy'?s*1.4:s*.6;const t=new THREE.Mesh(TRUNK_GEO,AS.COLMAT);t.position.set(x,y+2.5,z);t.scale.set(sc,1,sc);LV.root.add(t);t.updateMatrixWorld(true);LV.statics.push(t);LV.colliders.push({minx:x-.35*sc,maxx:x+.35*sc,minz:z-.35*sc,maxz:z+.35*sc,miny:y-1,maxy:y+6});}
  if(kind==='bamboo'){LV.colliders.push({minx:x-.8*s,maxx:x+.8*s,minz:z-.8*s,maxz:z+.8*s,miny:y-1,maxy:y+5});}}
function vegScatter(kind,n,x0,z0,x1,z1,avoid,s0=.8,s1=1.25){for(let i=0;i<n;i++){const x=rnd(x0,x1),z=rnd(z0,z1);if(avoid&&avoid(x,z))continue;if(!pointFreeRaw(x,z))continue;vegPut(kind,x,z,rnd(s0,s1));}}
function vegFlush(){if(!LV||!LV.veg)return;const lowQ=S.quality==='low';for(const kind in LV.veg){const mats=LV.veg[kind];if(!mats.length)continue;for(const [geo,mk] of vegGeo(kind)){const mat=vegMatOf(mk);const im=new THREE.InstancedMesh(geo,mat,mats.length);mats.forEach((m,i)=>im.setMatrixAt(i,m));im.instanceMatrix.needsUpdate=true;
    im.castShadow=!lowQ&&kind!=='fern'&&kind!=='scrub';im.receiveShadow=true;if(mat.userData.depth)im.customDepthMaterial=mat.userData.depth;im.computeBoundingSphere();LV.root.add(im);}}LV.veg={};}
// ---- set pieces ----
function tent(B,x,z,ry=0,w=4,d=5,hosp=false){const g=new THREE.Group();const M=new THREE.MeshStandardMaterial({color:hosp?0x7e7a5e:0x5f5d42,roughness:1,side:THREE.DoubleSide});const h=2.4;const sl=Math.hypot(w/2,h);
  for(const s of[-1,1]){const q=new THREE.Mesh(new THREE.BoxGeometry(sl,.04,d),M);q.position.set(s*w/4,h/2,0);q.rotation.z=s*-Math.atan2(h,w/2);q.castShadow=true;q.receiveShadow=true;g.add(q);}
  const tri=new THREE.Shape([new THREE.Vector2(-w/2,0),new THREE.Vector2(w/2,0),new THREE.Vector2(0,h)]);const eg=new THREE.ShapeGeometry(tri);const back=new THREE.Mesh(eg,M);back.position.z=-d/2;g.add(back);
  {const fr=new THREE.Mesh(eg,M);fr.position.z=d/2;g.add(fr);}
  if(hosp){const cm=new THREE.MeshBasicMaterial({map:ctex(64,64,(c)=>{c.clearRect(0,0,64,64);c.fillStyle='#e8e4d8';c.beginPath();c.arc(32,32,30,0,7);c.fill();c.fillStyle='#b02020';c.fillRect(25,10,14,44);c.fillRect(10,25,44,14);}),transparent:true});for(const s of[-1,1]){const cr=new THREE.Mesh(new THREE.PlaneGeometry(1,1),cm);cr.position.set(0,h*.42,s*(d/2+.02));cr.rotation.y=s>0?0:Math.PI;g.add(cr);}}
  g.position.set(x,H(x,z),z);g.rotation.y=ry;B.reg(g,true);return g;}
function court(B,x,z){const C=cmat();const t=ctex(256,512,(c,w,h)=>{c.fillStyle='#5c6438';c.fillRect(0,0,w,h);for(let i=0;i<900;i++){c.fillStyle=`rgba(${rnd(60,110)|0},${rnd(70,105)|0},${rnd(30,55)|0},.5)`;c.fillRect(Math.random()*w,Math.random()*h,rnd(2,6),rnd(2,6));}
    c.strokeStyle='rgba(225,220,200,.75)';c.lineWidth=5;c.strokeRect(20,20,w-40,h-40);c.beginPath();c.moveTo(50,20);c.lineTo(50,h-20);c.moveTo(w-50,20);c.lineTo(w-50,h-20);c.moveTo(50,h*.28);c.lineTo(w-50,h*.28);c.moveTo(50,h*.72);c.lineTo(w-50,h*.72);c.moveTo(w/2,h*.28);c.lineTo(w/2,h*.72);c.stroke();
    for(let i=0;i<7;i++){const cx=rnd(30,w-30),cy=rnd(30,h-30),r=rnd(14,30);const g=c.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,'rgba(30,22,14,.9)');g.addColorStop(1,'rgba(60,50,30,0)');c.fillStyle=g;c.fillRect(cx-r,cy-r,r*2,r*2);}});t.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(11,22),new THREE.MeshStandardMaterial({map:t,roughness:1,polygonOffset:true,polygonOffsetFactor:-4}));m.rotation.x=-Math.PI/2;m.position.set(x,H(x,z)+.1,z);(LV.noGrass=LV.noGrass||[]).push([x-6.5,x+6.5,z-12,z+12]);m.receiveShadow=true;B.root.add(m);
  for(const s of[-1,1])B.bx(.08,1.1,.08,C.metal,x+s*5.8,H(x,z)+.55,z,0,false);const nt=ctex(64,32,(c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle='rgba(30,30,25,.9)';c.lineWidth=1;for(let i=0;i<w;i+=4){c.beginPath();c.moveTo(i,0);c.lineTo(i,h);c.stroke();}for(let j=0;j<h;j+=4){c.beginPath();c.moveTo(0,j);c.lineTo(w,j);c.stroke();}c.fillStyle='#ddd';c.fillRect(0,0,w,3);});
  const net=new THREE.Mesh(new THREE.PlaneGeometry(11.6,.9),new THREE.MeshStandardMaterial({map:nt,transparent:true,side:THREE.DoubleSide,alphaTest:.3}));net.position.set(x+0,H(x,z)+.5,z);net.rotation.z=.05;B.root.add(net);}
function trenchLine(B,x0,z0,x1,z1,step=3.6){const L=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.round(L/step));const ry=Math.atan2(x1-x0,z1-z0)+Math.PI/2;for(let i=0;i<=n;i++){const t=i/n;B.sandbags(x0+(x1-x0)*t,z0+(z1-z0)*t,3.5,ry);}}
function bunkerLog(B,x,z,ry=0){const C=cmat();const g=new THREE.Group();const W=new THREE.MeshStandardMaterial({color:0x5a4a34,roughness:1});const E=new THREE.MeshStandardMaterial({color:0x5d5a3a,roughness:1,flatShading:true});
  for(let i=0;i<6;i++){const l=new THREE.Mesh(new THREE.CylinderGeometry(.16,.16,5,6),W);l.rotation.z=Math.PI/2;l.position.set(0,1.75,-1.5+i*.6);g.add(l);}const mound=lumpy(new THREE.SphereGeometry(3.3,10,6,0,Math.PI*2,0,Math.PI/2),.25,x|0);const m=new THREE.Mesh(mound,E);m.scale.set(1,.55,1);m.position.y=.3;g.add(m);
  const slit=new THREE.Mesh(new THREE.BoxGeometry(2.4,.35,.5),C.dark);slit.position.set(0,1.05,2.85);g.add(slit);g.traverse(c=>{if(c.isMesh){c.castShadow=true;c.receiveShadow=true;}});g.position.set(x,H(x,z)-.2,z);g.rotation.y=ry;B.reg(g,true);return g;}

// ---- the five chapters of The Forgotten Front ----
const MUDM=()=>{const m=cmat().plaster.clone();m.color.setHex(0xc9ae7e);return m;};
const IND_CH=[101,102,103,104,105];const ROMAN={101:'I',102:'II',103:'III',104:'IV',105:'V'};
const H101=(x,z)=>{const d=Math.sin(x*.045+z*.021)*1.5+Math.sin(x*.09-z*.055)*.7+Math.sin(z*.031+x*.012)*1.3;return d+ssf(-26,-42,z)*7-Math.exp(-(x*x)/162)*2.2*(1-ssf(-20,-32,z))+(Math.abs(x)>90?(Math.abs(x)-90)*.25:0);};
LEVELS[101]={front:'ind',units:'3rd Indian Motor Brigade · Royal Garhwal Rifles',ch:'I',title:'DESERT WIND',op:'THE GAZALA LINE',place:'Western Desert, Libya',date:'June 5, 1942 — 06:10',env:'desert',grass:0,artillery:true,sand:true,procHouses:true,noOfficer:true,hero:'Havildar Arjun Rawat — Indian Army',
  brief:['June 1942. Rommel\'s Afrika Korps has swung around the Gazala Line and is hammering the Allied boxes in the Libyan desert.','An Indian brigade has already been overrun once. Your battalion holds the next escarpment, and the German 88s on top of it are destroying every tank we send forward.','Havildar Arjun Rawat — take your section up the wadi, knock out the guns, and hold the ridge until the panzers break.'],
  H:H101,col:(x,z,y)=>z<-24&&z>-46?(Math.sin(x*.5+z*.4)>.1?0xa88d62:0x9c825a):(Math.sin(x*.3)*Math.sin(z*.27)>.3?0xbfa06c:0xcdb380),start:[0,96,0],
  build(B){const C=cmat();const MUD=MUDM();for(let i=0;i<34;i++){const x=rnd(-110,110),z=rnd(-50,-22);if(Math.abs(x)<8||Math.hypot(x+22,z+44)<12||Math.hypot(x-28,z+48)<12)continue;B.rock(x,z,rnd(2.5,6));}for(let i=0;i<20;i++){const x=rnd(-110,110),z=rnd(-110,110);if(Math.abs(x)<14&&z>-60)continue;B.rock(x,z,rnd(1.5,4));}
    vegScatter('scrub',220,-115,-115,115,115,(x,z)=>Math.abs(x)<5);for(const [x,z] of [[-46,26],[-52,18],[-40,16],[-50,30],[-56,24],[-44,32]])vegPut('palm',x+rnd(-1,1),z+rnd(-1,1),rnd(.85,1.1));
    B.house(-48,22,7,6,{flat:true,mat:MUD,rot:.2});B.house(-58,12,6,5,{flat:true,mat:MUD,ruined:true});B.house(52,-4,8,6,{flat:true,mat:MUD,rot:-.4,ruined:true});
    B.truck(-20,58,.6);B.truck(30,36,-1.1);B.truck(-62,-8,2.2);B.tank(-34,8,.8);B.tank(44,62,2.4);B.tank(70,-12,-1.2);
    B.sandbags(-14,12,7);B.sandbags(16,8,7);B.sandbags(0,10.5,3.5);trenchLine(B,-28,15,-18,13);trenchLine(B,22,10,30,12);B.crates(-6,4,4);B.barrel(6,3,true);
    for(const [x,z] of [[-24,-44],[26,-48]]){B.put('flak',x,H(x,z)-.02,z,Math.PI,1,{box:.4});B.sandbags(x,z+3.2,7);}B.sandbags(-6,-42,7);B.sandbags(10,-44,7);B.crates(0,-50,3);B.put('radio',2,H(2,-48),-48,0,1,{});
    vegFlush();},
  story:'desert',
  objectives:[
    {type:'reach',text:'Move up the wadi',pos:[0,34],r:8,lines:[['CAPT. MEHRA (radio)','Rawat! Panzer box pe chadh aaye hain! Wadi se upar jao... aur unki guns dhoondo!','i1_1'],['NAIK IQBAL','Oye, daant mein ret, rifle mein ret! Paaji, fauj kyun join ki thi?','i1_2'],['ARJUN','Teen waqt ki roti... aur maa ko har mahine chitthi. Chalte raho!','i1_3']]},
    {type:'clear',text:'Clear the forward outpost',checkpoint:true,spawn:[{g:'d1',type:'mg',wid:'mg42',at:[[0,9.4]]},{g:'d1',at:[[-14,11],[16,7],[-24,14],[24,10],[-6,-2],[8,-4],[-30,6]],trench:true}],lines:[['SUBEDAR GURDEV','Saamne chowki! Phail jao, pattharon ki aad lo!','i1_4']]},
    {type:'interact',text:'Search the overrun trench for survivors',targets:[[-23,12.4]],hold:2.2,label:'give him your water',checkpoint:true,lines:[['SUBEDAR GURDEV','Yeh humari brigade ka morcha tha. Aakhri goli tak lade hain yeh log.','i1_18'],['SEPOY NEGI','Paani... bas do ghoont.','i1_19']]},
    {type:'talk',lines:[['ARJUN','Paani pee, bhai. Dheere. Main Rawat hoon... Garhwal se.','i1_20'],['SEPOY NEGI','Unki do topein hain... pahadi ke upar. Daayin taraf se jaana.','i1_21'],['SEPOY NEGI','Meri chitthi... Lansdowne pahuncha dena, bhai.','i1_23'],['ARJUN','Tu khud pahunchayega, Negi. Sun raha hai na?','i1_22'],['CAPT. MEHRA (radio)','Rawat! Stretcher party nikal chuki hai. Guns khatam karo, tabhi woh zinda laut payega!','i1_24']]},
    {type:'plant',text:'Destroy the 88mm guns on the escarpment',targets:[[-19.2,-44.5],[30.8,-48.5]],fuse:4,checkpoint:true,spawn:[{g:'d2',at:[[-28,-46],[-18,-48],[30,-50],[20,-50],[0,-52],[-10,-56],[12,-58]]}],lines:[['CAPT. MEHRA (radio)','Woh eighty-eights hamare har tank ko jala rahe hain! Uda do unhe, Havildar!','i1_5']]},
    {type:'interact',text:'Sit with your section and read Negi\'s letter',targets:[[4,-45.6]],hold:.6,label:'sit down and open the letter',checkpoint:true,lines:[['SUBEDAR GURDEV','Baith le do minute, Havildar. Toofan se pehle ki khamoshi hai.','i1_29']]},
    {type:'talk',sit:true,lines:[['NAIK IQBAL','Khol le, Arjun. Kisi ko toh padhna chahiye.','i1_25'],['ARJUN','Likha hai... "Maa, seb ke ped pe phool aane tak, main ghar aa jaunga."','i1_26'],['NAIK IQBAL','Meri beti teen saal ki ho gayi hogi. Usne mujhe sirf photo mein dekha hai.','i1_28'],['RFN. DIL BAHADUR','Sun lo... tankon ki awaaz. Door hai. Par aa rahi hai.','i1_16']]},
    {type:'defend',text:'Hold the ridge against the panzer attack',pos:[0,-46],checkpoint:true,waves:[{n:6,from:[[-50,-110],[0,-115],[50,-110]]},{n:7,from:[[-90,-70],[90,-75]],smg:true},{n:8,from:[[-40,-115],[40,-115],[0,-118]]}],lines:[['RFN. DIL BAHADUR','Panzer, Havildar-ji! Dhool mein se aa rahe hain!','i1_6'],['ARJUN','Badri Vishal Lal ki... JAI! Ek inch peeche nahi hatna hai!','i1_7']]}],
  outro:[['CAPT. MEHRA (radio)','Line tiki rahi. Shabash, Rawat. Shabash!','i1_8'],['CAPT. MEHRA (radio)','Negi nahi bacha, Rawat. Par usne jo bataya... usse poori battalion bach gayi.','i1_31'],['SUBEDAR GURDEV','Jo chala gaya, uska kaam ab humara hai.','i1_27'],['ARJUN','Negi ki maa ke naam. Aapka beta akela nahi tha. Hum uske saath the.','i1_30'],['NAIK IQBAL','Suna hai agla Italy hai. Pahad, Arjun... tere ghar jaise.','i1_9'],['ARJUN','Ghar jaisa kuch nahi hota. Par pahad... main samajhta hoon.','i1_10']]};

const H102=(x,z)=>{const up=ssf(90,-80,z)*30;const spine=Math.max(0,Math.abs(x)-14)*(.18+.25*ssf(70,-40,z));return up-spine+nz(x,z,.5)+Math.sin(x*.21+z*.17)*.45+4*Math.exp(-((x+20)**2+(z-8)**2)/200)+(z<-70?ssf(-70,-80,z)*1.5:0);};
LEVELS[102]={front:'ind',units:'4th Indian Division · Gurkhas, Rajputs, Sikhs',ch:'II',title:'THE MONASTERY',op:'THE BATTLE OF MONTE CASSINO',place:'Snakeshead Ridge, Monte Cassino, Italy',date:'February 18, 1944 — 05:10',env:'cassino',grass:2720,artillery:true,procHouses:false,noOfficer:false,hero:'Havildar Arjun Rawat — 4th Indian Division',
  brief:['February 1944. The road to Rome runs past Monte Cassino, and the ancient monastery on its summit looks down on every Allied move.','American and New Zealand attacks have failed. Now it is the turn of the 4th Indian Division — Gurkhas, Rajputs and Sikhs — climbing by night up Snakeshead Ridge.','Take Point 593, cut through the wire, and hold the slope below the monastery walls.'],
  H:H102,col:(x,z,y)=>z<-60?0x857c6c:(Math.sin(x*.4+z*.3)>.2?0x7a7263:0x6c6a4c),start:[0,95,0],
  build(B){const C=cmat();for(let i=0;i<60;i++){const x=rnd(-70,70),z=rnd(-85,110);if(Math.abs(x)<6&&z>-40)continue;B.rock(x,z,rnd(1.5,5));}
    for(let i=0;i<40;i++){const x=rnd(-60,60),z=rnd(-80,100);if(!pointFreeRaw(x,z))continue;if(AS.has('dead'))B.put('dead',x,H(x,z)-.2,z,rnd(0,6),rnd(.7,1.1),{box:.3});}vegScatter('scrub',120,-80,-85,80,110);
    for(const [x,z,r] of [[-18,-55,.3],[16,-60,-.2],[-30,-70,.5],[28,-72,-.4],[2,-78,0]])B.house(x,z,rnd(7,9),rnd(7,8),{ruined:true,mat:C.stone,rot:r});
    for(const s of[-1,1]){B.bx(42,11,3,C.stone,s*24,H(s*24,-88)+4.5,-88);for(let i=0;i<5;i++)B.bx(2.2,12,2.2,C.stone,s*(6+i*9),H(s*(6+i*9),-86)+5,-86.4);}B.bx(6,4,3,C.stone,0,H(0,-88)+9,-88);
    {const y0=H(0,-108);const ST=C.stone;B.bx(64,15,30,ST,0,y0+7,-110);B.bx(20,8,20,ST,0,y0+18,-110);const dm=new THREE.Mesh(new THREE.SphereGeometry(6,20,10,0,Math.PI*2,0,Math.PI/2),C.slate);dm.position.set(0,y0+22,-110);dm.castShadow=true;B.root.add(dm);
      for(let r=0;r<3;r++)for(let i=0;i<14;i++){const w=new THREE.Mesh(new THREE.BoxGeometry(1.1,1.8,.1),C.dark);w.position.set(-28.6+i*4.4,y0+3.5+r*4,-94.9);B.root.add(w);}
      for(let i=0;i<8;i++){const r=new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(1.5,3),0),ST);r.position.set(rnd(-30,30),y0+rnd(0,2),-94+rnd(-1,2));r.castShadow=true;B.root.add(r);}}
    {const T=tower(B,0,16,0,4);B.put('radio',.9,T.y,15.2,.4,1,{});}
    for(const [x,z] of [[-10,-30],[2,-31],[14,-29],[-22,-28],[26,-30]])B.wire(x,z,rnd(-.2,.2));trenchLine(B,-28,12,-14,14);B.sandbags(-20,2,7);B.sandbags(-6,-62,7);B.sandbags(8,-64,7);B.crates(-2,-58,3);
    vegFlush();},
  objectives:[
    {type:'reach',text:'Climb Snakeshead Ridge',pos:[0,48],r:8,lines:[['SUBEDAR GURDEV','Dheere. Ek patthar khiska... toh poora pahad jaag jayega.','i2_1'],['RFN. DIL BAHADUR','Pahad toh mera ghar hai, Havildar-ji. Main aage jaunga.','i2_2'],['ARJUN','Ja, Dil Bahadur. Hum theek tere peeche hain.','i2_3']]},
    {type:'clear',text:'Take Point 593',checkpoint:true,spawn:[{g:'p1',type:'mg',wid:'mg42',at:[[-20,3]]},{g:'p1',at:[[-22,6],[-16,10],[-28,12],[-12,2],[-24,-2],[-8,8]],trench:true}],lines:[['CAPT. MEHRA (radio)','Point five nine three le lo... monastery ka raasta khul jayega!','i2_4']]},
    {type:'interact',text:'Climb the observation tower and use the field telephone',targets:[[.6,15.4,4]],hold:1.6,label:'call the artillery',checkpoint:true,lines:[]},
    {type:'interact',text:'Cut the wire below the monastery',targets:[[-10,-30],[2,-31],[14,-29]],hold:2,label:'cut the wire',checkpoint:true,spawn:[{g:'p2',at:[[-6,-46],[10,-48],[-20,-50],[22,-52]]}],lines:[['ARJUN','Taar! Jaldi kaato, flare uthne se pehle!','i2_5']]},
    {type:'drag',text:'Drag Sepoy Bisht to cover',who:'SEPOY BISHT',at:[4,-38],to:[0,-14],r:3.4,yaw:.6,label:'drag Bisht to cover',checkpoint:true,lines:[['RFN. DIL BAHADUR','Bisht ko goli lagi! Khule mein pada hai!','i2_15'],['ARJUN','Main laata hoon use! Cover do!','i2_16']]},
    {type:'talk',lines:[['ARJUN','Pakad ke rakh, Bisht. Ghar door hai... par raasta mujhe pata hai.','i2_17']]},
    {type:'clear',text:'Clear the paratroopers from the ruins',spawn:[{g:'p3',at:[[-18,-52],[16,-56],[-30,-66],[28,-68],[0,-66],[-8,-74],[10,-76]],smg:true}],lines:[['NAIK IQBAL','Khandaron mein paratrooper! Yeh bhaagne waale nahi hain!','i2_6']]},
    {type:'talk',lines:[['NAIK IQBAL','Un deewaron ke peeche bhi... koi chitthi likh raha hoga, Arjun.','i2_18'],['ARJUN','Shayad. Isiliye yeh jung jaldi khatam honi chahiye.','i2_19']]},
    {type:'defend',text:'Hold the slope below the walls',pos:[0,-62],checkpoint:true,waves:[{n:6,from:[[-36,-82],[36,-82],[0,-82]]},{n:7,from:[[-50,-78],[50,-80]],smg:true},{n:8,from:[[-30,-83],[30,-83],[0,-84]]}],lines:[['RFN. DIL BAHADUR','Aane do unhe! Ayo Gorkhali!','i2_7']]}],
  outro:[['CAPT. MEHRA (radio)','Brigade peeche bula rahi hai. Jitna koi tik sakta tha... hum tike.','i2_8'],['NAIK IQBAL','Ek pahadi ke liye... itna khoon, yaara.','i2_9'],['ARJUN','Toh hum har ek ko yaad rakhenge. Ab Burma.','i2_10']]};

const H103=(x,z)=>{const r=Math.max(Math.abs(x)*.95,Math.abs(z));return nz(x,z,.25)+Math.max(0,r-52)*.32+Math.pow(Math.max(0,r-52)/60,2)*12+Math.sin(x*.07)*Math.sin(z*.06)*ssf(50,70,r)*3;};
LEVELS[103]={front:'ind',units:'7th Indian Division · Punjab, Sikh, Gurkha battalions',ch:'III',title:'THE ADMIN BOX',op:'THE BATTLE OF THE ADMIN BOX',place:'Sinzweya, Arakan, Burma',date:'February 7, 1944 — 22:30',env:'jungleNight',grass:6120,artillery:false,procHouses:true,noOfficer:true,jungle:true,hero:'Havildar Arjun Rawat — 7th Indian Division',
  brief:['February 1944. In the Arakan jungle the Japanese have cut off the 7th Indian Division. Its men have gathered in a small clearing at Sinzweya — the Admin Box — full of supply dumps, mules and the wounded.','There is no retreat. Food and ammunition now arrive only by parachute.','Hold the box, Havildar. If it falls, the whole front falls with it.'],
  H:H103,col:(x,z,y)=>Math.max(Math.abs(x)*.95,Math.abs(z))>52?0x3f4d2c:(Math.sin(x*.2)*Math.cos(z*.23)>.25?0x6e5c40:0x5f6a3c),start:[-6,18,0],
  build(B){const C=cmat();const R=(x,z)=>Math.max(Math.abs(x)*.95,Math.abs(z));
    for(let i=0;i<4;i++)tent(B,-34+i*7,-26,0,4.4,6);for(let i=0;i<3;i++)tent(B,-34+i*8,-36,0,4.4,6);for(let i=0;i<4;i++)tent(B,26+(i%2)*9,14+Math.floor(i/2)*11,Math.PI/2,4.6,7,true);
    for(const [x,z] of [[-12,-14],[-4,-18],[6,-14],[-18,-4],[16,-26]])B.crates(x,z,4);for(const [x,z] of [[-8,-24],[2,-26],[12,-20]])B.barrel(x,z,false);B.barrel(-2,6,true);B.barrel(20,2,true);B.barrel(-30,8,true);
    tower(B,-6,-34,Math.PI,4.2);B.truck(12,-36,.3);B.put('jeep',-16,H(-16,10),10,.9,1,{box:.1});B.put('sherman',-10,H(-10,30),30,.2,1,{box:.2});B.put('sherman',16,H(16,32),32,-.3,1,{box:.2});
    for(const [x,z,r] of [[-26,-12,.3],[-40,4,1.2],[34,-30,2],[42,40,-.6]])B.put('chute',x,H(x,z),z,r,1,{});
    for(const [x0,z0,x1,z1] of [[-44,-44,-8,-46],[8,-46,44,-44],[46,-40,46,-8],[46,8,46,40],[44,46,8,46],[-8,46,-44,46],[-46,40,-46,8],[-46,-8,-46,-40]])trenchLine(B,x0,z0,x1,z1,4.2);
    vegScatter('canopy',90,-118,-118,118,118,(x,z)=>R(x,z)<60);vegScatter('bamboo',60,-90,-90,90,90,(x,z)=>R(x,z)<52||R(x,z)>80);vegScatter('banana',90,-80,-80,80,80,(x,z)=>R(x,z)<48||R(x,z)>72);vegScatter('palm',16,-70,-70,70,70,(x,z)=>R(x,z)<50);vegScatter('fern',220,-100,-100,100,100,(x,z)=>R(x,z)<46);
    vegFlush();},
  objectives:[
    {type:'talk',lines:[['CAPT. MEHRA (radio)','Box chaaron taraf se ghira hai. Aaj raat har cook, har clerk ke haath mein rifle hai!','i3_1',3.8],['NAIK IQBAL','Jungle hil raha hai, Arjun... pedon ki line dekh.','i3_2',3]]},
    {type:'clear',text:'Clear the infiltrators from the hospital lines',spawn:[{g:'a1',at:[[30,18],[36,24],[26,28],[40,16],[33,30],[22,20]]}],lines:[['SUBEDAR GURDEV','Woh hospital mein ghus aaye! Zakhmiyon ko bahar nikalo!','i3_3']]},
    {type:'drag',text:'Drag the wounded doctor to the aid post',v:3,at:[31,21],to:[10,10],r:3.4,yaw:2,label:'drag the doctor to safety',checkpoint:true,lines:[['SUBEDAR GURDEV','Zakhmiyon ko tent tak kheench ke lao!','i3_13'],['ARJUN','Aankhen khuli rakhna, doctor sahab!','i3_14']]},
    {type:'pickup',text:'Recover the air-dropped ammunition',pos:[-26,-12],refill:true,label:'take the ammunition',checkpoint:true,lines:[['CAPT. MEHRA (radio)','Dakota ka gola-barood dump se pehle gir gaya. Utha ke lao!','i3_4']]},
    {type:'defend',text:'Hold the perimeter',pos:[0,0],checkpoint:true,waves:[{n:7,from:[[-70,-40],[-75,10],[-60,50]]},{n:8,from:[[70,-30],[72,20],[60,-60]],smg:true},{n:9,from:[[0,-75],[-40,-70],[40,-72]]}],lines:[['ARJUN','Stand to! Har jawan morche pe!','i3_5']]},
    {type:'talk',lines:[['CAPT. MEHRA (radio)','Subah tak tika lo, Rawat. Bas subah tak.','i3_15'],['RFN. DIL BAHADUR','Andhere se darr nahi lagta, Havildar-ji. Andhera humse darta hai.','i3_16']]},
    {type:'defend',text:'Hold until the relief column breaks through',pos:[0,0],checkpoint:true,waves:[{n:9,from:[[0,75],[-40,70],[40,72]]},{n:10,from:[[-75,0],[75,0],[0,-75],[0,75]],smg:true}],lines:[['NAIK IQBAL','Oye, aur kitne hain yeh?!','i3_6'],['SUBEDAR GURDEV','Humse zyada. Par ginti se jung nahi jeeti jaati, puttar!','i3_7']]}],
  outro:[['CAPT. MEHRA (radio)','Relief column pahunch gaya! Box tika raha, Rawat... Pehli baar, woh humse toote hain!','i3_8'],['NAIK IQBAL','Toh ab yeh jungle humara hai!','i3_9']]};

const RV4=x=>47+Math.sin(x*.045)*4;   // the stream at the foot of the ridge: a ford by the road, deep water either side
const H104=(x,z)=>{const up=ssf(55,-60,z)*26;let h=up-Math.max(0,Math.abs(x)-10)*.22*ssf(60,-40,z)-(z<-80?(-80-z)*.5:0)+nz(x,z,.35)+Math.sin(x*.13+z*.09)*.4;const d=(z-RV4(x))/1,q=Math.exp(-d*d/170);h=h*(1-q)+.35*q;return h-Math.exp(-d*d/16)*(1.05+2.0*ssf(5,13,Math.abs(x+4)));};
LEVELS[104]={front:'ind',units:'1st/17th Dogra · 3rd Carabiniers (tanks)',ch:'IV',title:'SIEGE OF IMPHAL',op:'THE BATTLE OF IMPHAL',place:'Nunshigum Ridge, Imphal, India',date:'April 13, 1944 — 09:00',env:'jungle',grass:10880,artillery:false,procHouses:true,noOfficer:true,jungle:true,hero:'Havildar Arjun Rawat — 5th Indian Division',
  brief:['March 1944. The Japanese have crossed into India itself. Imphal is surrounded and supplied only from the air.','Nunshigum ridge looks straight down on the main airfield. If the enemy holds it, Imphal starves.','Advance with the tanks, blow the bunkers on the crest, and take the summit back.'],
  H:H104,col:(x,z,y)=>Math.abs(z-RV4(x))<6.5?0x5f5238:Math.abs(x+3)<2.6&&z>-72?0x7a6448:(Math.sin(x*.35+z*.2)>.3?0x7f8248:0x6f7a40),start:[-4,92,0],
  build(B){const C=cmat();B.water(-.12,-130,30,130,64);for(const [x,z,r] of [[-24,70,.4],[-34,58,.1],[18,76,-.5],[28,64,-.2],[-16,84,.8]])tent(B,x,z,r,4,4.6);B.crates(-10,72,3);B.barrel(10,70,false);
    for(const [x,z] of [[-14,-8],[12,-12],[-26,-20]])bunkerLog(B,x,z,0);for(const [x,z] of [[-10,-62],[8,-66],[0,-74]])bunkerLog(B,x,z,0);
    for(let i=0;i<24;i++){const x=rnd(-80,80),z=rnd(-80,60);if(Math.abs(x)<10)continue;B.rock(x,z,rnd(1.5,3.5));}
    vegScatter('canopy',60,-118,-100,118,110,(x,z)=>(Math.abs(x)<34&&z<70)||Math.abs(z-RV4(x))<7);vegScatter('bamboo',50,-110,-60,110,100,(x,z)=>Math.abs(x)<22||Math.abs(z-RV4(x))<7);vegScatter('banana',70,-60,40,60,110,(x,z)=>Math.abs(x)<8||Math.abs(z-RV4(x))<7);vegScatter('palm',10,-50,50,50,110,(x,z)=>Math.abs(x)<10||Math.abs(z-RV4(x))<7);
    vegFlush();},
  objectives:[
    {type:'reach',text:'Advance with the tanks to the foot of the ridge',pos:[-4,32],r:9,lines:[['CAPT. MEHRA (radio)','Dogra aur tank saath chadhenge. Tank ke saath raho... bunker intezaar kar rahe hain!','i4_1'],['NAIK IQBAL','Yeh apni mitti hai, Arjun! Na Libya, na Italy... Apni!','i4_2']]},
    {type:'clear',text:'Clear the lower bunkers',checkpoint:true,spawn:[{g:'n1',type:'mg',wid:'mg42',at:[[-14,-5.4],[12,-9.4]]},{g:'n1',at:[[-20,-14],[4,-16],[-30,-18],[18,-20],[-8,-24],[24,-6]],trench:true}],lines:[['SUBEDAR GURDEV','Bunker line! Dhalaan pe machine gun!','i4_3']]},
    {type:'talk',lines:[['SEPOY KUNDAN NEGI','Mere haath kaanp rahe hain, Havildar sahab.','i4_15'],['ARJUN','Mere bhi kaanp rahe hain. Sabke kaanpte hain. Bas rifle mat chhodna.','i4_16']]},
    {type:'plant',text:'Blow the bunkers on the crest',targets:[[-10,-58.6],[8,-62.6],[0,-70.6]],fuse:4,checkpoint:true,spawn:[{g:'n2',at:[[-16,-56],[14,-58],[-4,-64],[6,-70],[-12,-68],[12,-72]],trench:true}],lines:[['ARJUN','Grenade se chhat nahi tootegi. Bunker pe charge lagao!','i4_4']]},
    {type:'clear',text:'Take the summit',checkpoint:true,spawn:[{g:'n3',at:[[-20,-92],[0,-96],[20,-92],[-10,-100],[10,-100],[0,-88]],target:[0,-70],smg:true}],lines:[['ARJUN','Badri Vishal Lal ki... JAI!','w_arjun',2.4],['ARJUN','Upar! Choti pe kabza karo!','i4_5'],['RFN. DIL BAHADUR','Ayo Gorkhali!','w_dil',2.2]]}],
  outro:[['CAPT. MEHRA (radio)','Nunshigum humara hai! Airfield bach gaya!','i4_6'],['RFN. DIL BAHADUR','Ab Kohima, Havildar-ji. Kehte hain sabse buri jagah hai.','i4_7'],['ARJUN','Toh hum sabse buri jagah jaayenge.','i4_8']]};

const H105=(x,z)=>{let h=0;for(const e of[50,24,-2,-30,-58])h+=ssf(e+1.6,e-1.6,z)*2.6;return h+Math.max(0,Math.abs(x)-55)*.35+nz(x,z,.12);};
LEVELS[105]={front:'ind',units:'Assam Regiment · Royal West Kents · 1st Punjab relief',ch:'V',title:'THE TENNIS COURT',op:'THE BATTLE OF KOHIMA',place:'The Deputy Commissioner\'s bungalow, Kohima',date:'April 18, 1944 — 18:40',env:'hillDusk',grass:6120,artillery:true,procHouses:false,noOfficer:true,jungle:true,final:true,hero:'Havildar Arjun Rawat — Indian Army',
  brief:['April 1944. At Kohima, a few hundred men hold a ridge against an entire Japanese division.','On the terraced garden of the Deputy Commissioner\'s bungalow, the two sides are dug in on either side of a tennis court — barely twenty yards apart.','Hold the tennis court, Havildar. Relief is coming. It has to be.'],
  H:H105,col:(x,z,y)=>{const e=[50,24,-2,-30,-58].some(v=>Math.abs(z-v)<2);return e?0x6e5a40:(Math.sin(x*.3+z*.25)>.35?0x55603a:0x5f6a3c);},start:[0,70,0],
  build(B){const C=cmat();court(B,0,-16);trenchLine(B,-30,0,30,0,3.8);B.sandbags(-18,1.6,3.5);B.sandbags(18,1.6,3.5);trenchLine(B,-30,-33.5,30,-33.5,3.8);
    for(const [x,z,r] of [[-34,-46,.2],[32,-48,-.3],[38,12,.5],[-40,30,-.2]])B.house(x,z,rnd(8,10),rnd(7,9),{ruined:true,mat:C.plaster,rot:r});
    for(let i=0;i<46;i++){const x=rnd(-60,60),z=rnd(-90,80);if(!pointFreeRaw(x,z)||(Math.abs(x)<9&&z<-4&&z>-28))continue;if(AS.has('dead'))B.put('dead',x,H(x,z)-.2,z,rnd(0,6),rnd(.6,1),{box:.3});}
    for(const [x,z] of [[-8,8],[10,9],[-22,6]])B.crates(x,z,3);B.put('radio',4,H(4,10),10,0,1,{});
    vegScatter('canopy',40,-118,-118,118,118,(x,z)=>Math.abs(x)<70&&z<90);vegScatter('bamboo',26,-110,-110,110,110,(x,z)=>Math.abs(x)<60);vegScatter('fern',120,-60,-90,60,80,(x,z)=>Math.abs(x)<8&&z<0&&z>-30);
    vegFlush();},
  objectives:[
    {type:'reach',text:'Reach the trenches by the tennis court',pos:[0,3],r:6,lines:[['LT. COLE (R. WEST KENT)','Havildar! Damned glad to see you. Get your men into the pits by the court.','i5_1']]},
    {type:'defend',text:'Hold the tennis court',pos:[0,0],checkpoint:true,waves:[{n:7,from:[[-30,-52],[0,-54],[30,-52]]},{n:8,from:[[-40,-60],[40,-60]],smg:true},{n:9,from:[[-20,-56],[20,-56],[0,-62]]}],lines:[['NAIK IQBAL','Grenade! Court ke us paar se phenk rahe hain!','i5_2']]},
    {type:'interact',text:'Carry ammunition to the forward pits',targets:[[-18,0.5],[18,0.5]],hold:1.6,label:'hand over ammunition',spawn:[{g:'k2',at:[[-25,-36],[25,-38],[0,-40],[-10,-37]],trench:true}],lines:[['SUBEDAR GURDEV','Aage ke morche khaali hain! Goliyan pahunchao!','i5_3']]},
    {type:'drag',text:'Drag Mathura Das back to the trench',who:'SEPOY MATHURA DAS',v:3,at:[9,-11],to:[3,-2.6],r:2.6,yaw:2.6,label:'drag Mathura to the trench',checkpoint:true,lines:[['SUBEDAR GURDEV','Mathura gir gaya! Court ke kinaare!','i5_13']]},
    {type:'talk',lines:[['SEPOY MATHURA DAS','Havildar sahab... meri biwi ko mat batana, ki main tennis khelte hue gira.','i5_14'],['SUBEDAR GURDEV','Chup kar, Mathura Das. Tujhe kuch nahi hoga. Yeh mera hukum hai.','i5_15']]},
    {type:'defend',text:'Hold against the final attack',pos:[0,0],checkpoint:true,waves:[{n:10,from:[[-30,-55],[0,-58],[30,-55]]},{n:11,from:[[-45,-50],[45,-50]],smg:true},{n:12,from:[[-25,-60],[25,-60],[0,-64]]}],lines:[['SUBEDAR GURDEV','Jo Bole So Nihaal! ... Sat Sri Akaal!','w_gurdev',2.4],['ARJUN','Sun lo! Jab tak ek bhi jawan zinda hai... yeh morcha nahi girega!','i5_4']]},
    {type:'talk',lines:[['LT. COLE (R. WEST KENT)','Tanks on the road! It\'s the relief. The Punjabis are through!','i5_5',3.6],['ARJUN','Kundan. Yeh tere bhai ki chitthi hai. Do saal se sambhaal ke rakhi hai.','i5_16'],['SEPOY KUNDAN NEGI','Maa ke naam likhi hai... Main khud pahunchaunga.','i5_17'],['SEPOY MATHURA DAS','Toh... match kaun jeeta?','i5_18'],['NAIK IQBAL','Arjun... hum abhi bhi zinda hain.','i5_6',2.6],['ARJUN','Haan, yaar... hum abhi bhi zinda hain.','i5_7',2.2]]}],
  outro:[['ARJUN','Jab ghar jao... unhe humare baare mein batana. Ki tumhare kal ke liye... humne apna aaj de diya.','i5_8',5.5]]};
Object.assign(LV_ASSETS,{101:{m:['opel','sherman','panzer','flak','crates','ammo','drum','rock','jeep','radio','rubble'],c:[],uni:['ind','dak'],arms:0},
  102:{m:['ruinA','ruinB','church','rock','dead','rubble','crates','ammo','drum','radio'],c:[],uni:['ind']},
  103:{m:['crates','ammo','drum','opel','jeep','sherman','chute','radio'],c:[],uni:['indJ','jpn']},
  104:{m:['sherman','crates','ammo','drum','radio','rock'],c:[],uni:['indJ','jpn']},
  105:{m:['ruinA','ruinB','dead','rubble','crates','ammo','drum','radio'],c:[],uni:['indJ','jpn']}});
Object.assign(LV_TEAM,{101:{us:'ind',axis:'dak'},102:{us:'ind'},103:{us:'indJ',axis:'jpn'},104:{us:'indJ',axis:'jpn'},105:{us:'indJ',axis:'jpn'}});
Object.assign(TANKS,{101:[{oi:0,key:'sherman',ally:true,at:[14,90],ry:Math.PI,path:[[12,52],[8,24]]},{oi:3,key:'panzer',at:[-30,-100],ry:0,path:[[-24,-66]],speed:1.6},{oi:3,key:'panzer',at:[34,-104],ry:-.2,path:[[26,-68]],speed:1.5}],
  104:[{oi:0,key:'sherman',ally:true,at:[-6,96],ry:Math.PI,path:[[-6,52],[-5,22],[-4,-6],[-3,-40]],speed:1.4}]});
const ARMS_OF={101:'ind',102:'ind',103:'indJ',104:'indJ',105:'indJ'};
const VODUR={"i2_11":5.94,"i2_13":4.62,"i2_15":2.62,"i2_16":1.77,"i2_17":3.54,"i2_18":3.02,"i2_19":3.24,"i3_11":6.09,"i3_12":2.59,"i3_14":1.49,"i3_15":3.21,"i3_16":4.36,"i4_10":1.74,"i4_12":2.47,"i4_13":1.2,"i4_14":2.76,"i4_16":4.32,"i5_12":1.52,"i5_16":4.11,"i5_9":6.16,"i1_11":6.1,"i1_14":2.57,"i1_20":3.66,"i1_22":2.25,"i1_26":4.73,"i1_30":4.63,"i1_13":2.13,"i1_15":2.89,"i1_25":2.73,"i1_28":4.63,"i1_12":3.02,"i1_18":4.28,"i1_29":3.89,"i1_27":2.69,"i1_24":4.56,"i1_31":4.99,"i1_19":2.59,"i1_21":4.57,"i1_23":3.1,"i1_16":4.87,"i1_17":3.54,"i1_1":4.93,"i1_10":3.37,"i1_2":6.64,"i1_3":3.86,"i1_4":3.52,"i1_5":4.13,"i1_6":2.73,"i1_7":3.74,"i1_8":3.01,"i1_9":4.84,"i2_1":3.79,"i2_10":2.47,"i2_2":3.15,"i2_3":2.31,"i2_4":3.39,"i2_5":2.24,"i2_6":3.39,"i2_7":2.66,"i2_8":4.44,"i2_9":2.9,"i3_1":5.1,"i3_2":3.13,"i3_3":3.31,"i3_4":3.52,"i3_5":2.59,"i3_6":1.67,"i3_7":3.64,"i3_8":5.49,"i3_9":1.89,"i4_1":4.75,"i4_2":4.63,"i4_3":2.32,"i4_4":3.1,"i4_5":1.9,"i4_6":2.51,"i4_7":3.36,"i4_8":1.97,"i5_1":4.77,"i5_2":3.35,"i5_3":2.91,"i5_4":4.08,"i5_5":3.82,"i5_6":2.27,"i5_7":2.17,"i5_8":5.42,"ic_clear":2.43,"ic_contact":1.2,"ic_grenade":1.56,"ic_mandown":2.31,"ic_medic":2.0,"ic_nice":1.76,"ic_reload":1.99,"ic_tank":1.55,"ic_up":2.1,"w_arjun":1.88,"w_dil":1.64,"w_gurdev":2.74,"fm_1":5.48,"fm_10":4.4,"fm_2":3.64,"fm_3":4.32,"fm_4":3.36,"fm_5":4.01,"fm_6":4.97,"fm_7":3.67,"fm_8":2.68,"fm_9":4.27,"sc_1":3.65,"sc_2":2.9,"sc_3":3.26,"sc_4":3.67,"sc_5":3.02};
for(const n of IND_CH){const L=LEVELS[n];const fix=ls=>{for(const l of ls||[])if(VODUR[l[2]])l[3]=Math.max(l[3]||0,VODUR[l[2]]+.35);};for(const o of L.objectives)fix(o.lines);fix(L.outro);}
const IND_NAMES=['NAIK IQBAL','SUBEDAR GURDEV','RFN. DIL BAHADUR','SEPOY MATHURA DAS','SEPOY BISHT','SEPOY PILLAI'],US_NAMES=SQ_NAMES.slice();
const CL_IND={nice:['Shabash!','Gira diya!','Ek kam!','Kya nishana hai, Havildar!'],head:['Seedha helmet ke aar-paar!','Shabash, kya goli maari!','Saaf nishana!'],medic:['Arjun ko goli lagi! Cover karo!','Neeche raho, Havildar — hum hain na!'],
  banter:['Aankhen khuli rakho.','Yeh jung khatam ho, phir meri maa sabko khana khilayegi.','Hafte bhar se sookha nahi hoon, yaar.','Kisi ke paas bidi hai?','Aaj raat ghar chitthi likh dena, bhaiyon. Kya pata.','Abhi ek poori handi daal kha jaaun.','Ram Ram, Subedar sahab.','Sat Sri Akal, jawano. Hosh mein raho.'],
  follow:['Aapke saath, Havildar!','Theek peeche hoon!','Chalo, saath chalte hain!'],hold:['Yahin datey hain!','Morcha pakad liya!','Hum hilenge nahi, Havildar!'],attack:['Aage badho!','Chalo, dhaava!','Badhte raho!'],
  how:['Theek hoon, Havildar. Bas gaon yaad aa raha hai.','Pair jawab de gaye, par zinda hoon.','Ghar pahunch ke poochna.','Darr lag raha hai, Havildar. Kisi ko batana mat.','Aap aa gaye, ab theek hoon.','Biwi ki chitthi aayi hai. Salaam bola hai.'],tank:['Tank! Aad lo!','Panzer! Uski nali se door raho!'],armor:['Hamare tank aa gaye! Unke peeche raho!','Tank aage badh rahe hain — saath chalo!'],
  cover:['Cover de raha hoon!','Aapko dekh raha hoon, Havildar!'],covering:['Covering fire!','Sar uthane mat do!'],ammo:['Lo — pakdo!','Meri magazine le lo!'],noammo:['Mere paas bhi khatam, Havildar!','Kuch nahi bacha, maaf karna!'],
  spotted:['Dikh gaya!','Nazar mein hai!'],nospot:['Kahan? Mujhe nahi dikha!','Koi nahi dikh raha, Havildar.'],hurt:['Lag gayi!','Aah — goli lagi!'],frag:['Grenade!','Phenk diya!'],reload:['Reload kar raha hoon!','Magazine badal raha hoon — cover karo!'],clear:['Saaf hai!','Ilaaka saaf, aage badho!'],mandown:['Ek jawan gira!','Jawan gira — firing jaari rakho!'],incoming:['Grenade! Neeche!','Grenade aaya — hato!']};
const CL_US={};for(const k in CL)CL_US[k]=CL[k].slice();
let SIDE_LINES=null;function applySideLines(ind){if(SIDE_LINES===ind)return;SIDE_LINES=ind;for(const k in CL){const src=ind&&CL_IND[k]?CL_IND[k]:CL_US[k];CL[k].length=0;CL[k].push(...src);}SQ_NAMES.length=0;SQ_NAMES.push(...(ind?IND_NAMES:US_NAMES));}
function allyGun(){if(isInd()){const r=Math.random();return r<.6?'enfield':r<.85?'sten':'bren';}return Math.random()<.65?'garand':'thompson';}
function enemyGun(){const L=LEVELS[CUR];if(L&&L.front==='ind'&&LV_TEAM[CUR]&&LV_TEAM[CUR].axis==='jpn')return Math.random()<.85?'kar98k':'mosin';const r=Math.random();return r<.55?'kar98k':r<.8?'mp40':r<.93?'stg44':'g43';}
const IND={role:'rifle'};const ROLE_GUN={rifle:['enfield','webley'],medic:['sten','webley'],gunner:['bren','webley']};
// ---- Indian Army flavour: section roster, voiced callouts, war cry, kukri ----
const IND_VAR={'NAIK IQBAL':1,'SUBEDAR GURDEV':0,'RFN. DIL BAHADUR':2,'SEPOY MATHURA DAS':3};const IND_VARJ={'NAIK IQBAL':2,'SUBEDAR GURDEV':3,'RFN. DIL BAHADUR':1,'SEPOY MATHURA DAS':0};
function indVariant(i){if(!isInd())return undefined;const n=SQ_NAMES[i%SQ_NAMES.length];const m=LV_TEAM[CUR]&&LV_TEAM[CUR].us==='indJ'?IND_VARJ:IND_VAR;return m[n];}
const IND_VO={incoming:['RFN. DIL BAHADUR','ic_grenade','Grenade! Neeche!'],tank:['RFN. DIL BAHADUR','ic_tank','Tank! Aad lo!'],nice:['NAIK IQBAL','ic_nice','Shabash! Gira diya!'],head:['NAIK IQBAL','ic_nice','Shabash! Gira diya!'],
  reload:['NAIK IQBAL','ic_reload','Reload kar raha hoon, cover karo!'],clear:['SUBEDAR GURDEV','ic_clear','Ilaaka saaf! Shabash, jawano!'],mandown:['SUBEDAR GURDEV','ic_mandown','Jawan gira! Firing jaari rakho!'],medic:['NAIK IQBAL','ic_medic','Arjun ko goli lagi! Cover karo!']};
{const _co=callout;callout=function(key,cd,lines,fromKane,prob=1){if(isInd()&&!fromKane&&state==='play'){const k=CLN.get(lines);const v=IND_VO[k];if(v&&!((SQ.cd[key]||-99)>time)&&Math.random()<=prob){const a=allies.find(a=>a.alive&&a.name===v[0]&&a.pos.distanceTo(pl.pos)<80);if(a){SQ.cd[key]=time+cd;chat(v[0],v[2],v[1]);return true;}}}return _co(key,cd,lines,fromKane,prob);};}
const WAR={t:-99};
function warCry(){if(!isInd()||state!=='play')return;if(time-WAR.t<45){chat(HEROU(),'(jaikara '+Math.ceil(45-(time-WAR.t))+'s mein taiyaar)');return;}WAR.t=time;
  chat(HEROU(),'Badri Vishal Lal ki Jai!','w_arjun');const has=n=>allies.find(a=>a.alive&&a.name===n&&a.pos.distanceTo(pl.pos)<90);
  setTimeout(()=>{if(has('SUBEDAR GURDEV'))chat('SUBEDAR GURDEV','Jo Bole So Nihaal! Sat Sri Akaal!','w_gurdev');},2300);setTimeout(()=>{if(has('RFN. DIL BAHADUR'))chat('RFN. DIL BAHADUR','Ayo Gorkhali!','w_dil');},4600);
  SQ.coverT=time+14;SQ.orders='attack';allies.forEach(a=>{a.target=null;a.hold=null;});banner('WAR CRY','Squad fires faster · enemies nearby falter','gold');
  for(const e of enemies){if(e.alive&&e.pos.distanceTo(pl.pos)<45){e.flinch=1;e.cool+=rnd(1,2.5);e.tac=rnd(0,1);}}pl.hp=Math.min(100,pl.hp+25);giveXP(50);}
// Rifleman Dil Bahadur's kukri: enemies that get too close to him do not get up
function updKukri(dt){if(!isInd()||state!=='play'||NET.client)return;const d=allies.find(a=>a.alive&&!a.net&&a.name==='RFN. DIL BAHADUR');if(!d)return;d.kT=(d.kT||0)-dt;if(d.kT>0)return;
  for(const e of enemies){if(!e.alive||e.boss)continue;const dd=e.pos.distanceTo(d.pos);if(dd<2.6||(e.charge&&dd<6)){d.kT=2.5;d.g.rotation.y=Math.atan2(e.pos.x-d.pos.x,e.pos.z-d.pos.z);if(d.s.full)animOnce(d.s,'melee');setTimeout(()=>{if(e.alive){killEnemy(e,false,true,false,'br');squadEnemyDown(e);feed('<b>RFN. DIL BAHADUR</b> <span class="fw">🗡 KUKRI</span> ▸ '+(e.type==='mg'?'Machine Gunner':'Rifleman'));}},350);if(Math.random()<.4&&d.pos.distanceTo(pl.pos)<60){if(Math.random()<.35&&!BANT.used.fm_7k){BANT.used.fm_7k=1;setTimeout(()=>chat('RFN. DIL BAHADUR','Kukri dekh ke toh aadha dushman waise hi bhaag jaata hai, Havildar-ji.','fm_7'),900);}else chat('RFN. DIL BAHADUR','Ayo Gorkhali!','w_dil');}break;}}}
{const _u=upd13;upd13=function(dt){_u(dt);try{updKukri(dt);}catch(_){}const b=$('qWar');if(b)b.style.display=isInd()?'':'none';};}
/*ROSTER*/const ROSTER=[['HAVILDAR ARJUN RAWAT','Royal Garhwal Rifles','You · Garhwali, from Pauri'],['NAIK IQBAL KHAN','1st Punjab Regiment','Punjabi · your oldest friend'],['SUBEDAR GURDEV SINGH','The Sikh Regiment','Sikh · the section’s rock'],['RFN. DIL BAHADUR THAPA','2nd Gurkha Rifles','Gurkha · never without his kukri'],['SEPOY MATHURA DAS','The Jat Regiment','The joker · misses home, never misses chai']];


// ================= SIDE CHOICE, INDIAN LOBBY, HQ =================
let SIDE=(()=>{try{return localStorage.getItem('ir_side');}catch(e){return null;}})();
try{const r=localStorage.getItem('ir_role');if(r&&ROLE_GUN[r])IND.role=r;}catch(_){}
try{IND.name=localStorage.getItem('ir_name')||'';}catch(_){}
const IND_MODE={m:'solo'};let HQ_SEL=101;
function chUnlocked(n){return n===101||!!PROGRESS.done[n-1];}
function nextChapter(){return IND_CH.find(n=>!PROGRESS.done[n])||101;}
function setSide(s){SIDE=s;try{localStorage.setItem('ir_side',s);}catch(_){}document.body.classList.toggle('side-ind',s==='ind');if(LOBBY){scene.remove(LOBBY.s.g);LOBBY=null;}if(s==='ind')try{buildUniform('ind');}catch(_){}lbRender();}
const LB_ORIG={};
{const _lr=lbRender;lbRender=function(){const ind=SIDE==='ind';document.body.classList.toggle('side-ind',ind);const lg=document.querySelector('#menu .logo');const mo=document.querySelector('#menu .lb-modes');const ev=document.querySelector('#menu .lb-event');
  if(lg&&LB_ORIG.logo===undefined){LB_ORIG.logo=lg.innerHTML;LB_ORIG.modes=mo.innerHTML;LB_ORIG.ev=ev.innerHTML;}
  const sb=$('lbSide');if(sb)sb.innerHTML=ind?'<b>IN</b>⇄':'<b>US</b>⇄';
  if(!ind){if(lg&&lg.dataset.ind){lg.innerHTML=LB_ORIG.logo;mo.innerHTML=LB_ORIG.modes;ev.innerHTML=LB_ORIG.ev;ev.dataset.a='laststand';delete lg.dataset.ind;}return _lr();}
  if(lg&&!lg.dataset.ind){lg.dataset.ind=1;lg.innerHTML='THE FORGOTTEN<br>FRONT<span>INDIAN ARMY · 1942–44</span>';ev.innerHTML='<small>NEW · CO-OP</small><b>PLAY WITH FRIENDS</b><span>Story missions for 1–4 players · revive each other</span>';ev.dataset.a='hqcoop';}
  mo.innerHTML=`<button data-lbi="solo" class="${IND_MODE.m==='solo'?'on':''}">Story</button><button data-lbi="coop" class="${IND_MODE.m==='coop'?'on':''}">Play with friends</button>`;
  const n=nextChapter(),L=LEVELS[n];$('lbMode').innerHTML=`<small>SELECTED MODE</small><b>${IND_MODE.m==='coop'?'STORY CO-OP':'STORY'}</b><span>Next: Chapter ${L.ch} — ${L.title}</span>`;
  const xp=$('lbXP');if(xp)xp.textContent=(PROF.xp||0).toLocaleString();};}
document.addEventListener('click',e=>{const b=e.target.closest('[data-lbi]');if(!b)return;IND_MODE.m=b.dataset.lbi;lbRender();SND.ui&&SND.ui();});
{const _ls=lbStart;lbStart=function(){if(SIDE==='ind'){openHQ(IND_MODE.m);return;}_ls();};}
{const _el=ensureLobby;ensureLobby=function(){if(SIDE!=='ind')return _el();if(LOBBY||!CHAR.us||!CHAR.us.length||CUR!==1)return;try{buildUniform('ind');}catch(_){}if(!CHAR.ind)return _el();const s=makeSoldierGLB('ind',0);const gun=(ROLE_GUN[IND.role]||ROLE_GUN.rifle)[0];try{setSoldierGun(s,gun);}catch(_){}scene.add(s.g);const x=12,z=30;s.g.position.set(x,H(x,z),z);s.g.rotation.y=-.12;LOBBY={s,x,z,gun:LOADOUT.primary,t:0};};}
function openHQ(mode){IND_MODE.m=mode||IND_MODE.m;HQ_SEL=chUnlocked(HQ_SEL)?HQ_SEL:nextChapter();if(!PROGRESS.done[HQ_SEL-1]&&HQ_SEL!==101)HQ_SEL=nextChapter();show('indhq');hqRender();}
function hqRender(){const ch=$('hqCh');if(!ch)return;ch.innerHTML='<div class="hq-h">STORY · 5 CHAPTERS</div>'+IND_CH.map(n=>{const L=LEVELS[n],ok=chUnlocked(n),dn=PROGRESS.done[n];return `<button class="hq-c ${HQ_SEL===n?'on':''} ${ok?'':'lock'} ${dn?'done':''}" data-hqc="${n}"><b>${L.ch} · ${L.title}</b><span>${dn?'✓ complete':ok?'● ready':'🔒 locked'}</span></button>`;}).join('');
  const L=LEVELS[HQ_SEL];$('hqCard').innerHTML=`<small>CHAPTER ${L.ch} · ${L.place.toUpperCase()} · ${L.date.split('—')[0].trim().toUpperCase()}</small><b>${L.title}</b><em class="hq-units">${L.units||''}</em><p>${L.brief[L.brief.length-1]}</p>`;{const r=$('hqRoster');if(r)r.innerHTML=ROSTER.map(([n,u,d])=>`<div class="hq-m"><b>${n}</b><span>${u}</span><i>${d}</i></div>`).join('');}
  $('hqRoles').innerHTML=[['rifle','Rifleman','Lee-Enfield · long range'],['medic','Medic','Sten · revives twice as fast'],['gunner','Gunner','Bren · suppressing fire']].map(([k,t,d])=>`<button class="hq-r ${IND.role===k?'on':''}" data-hqr="${k}"><b>${t}</b><span>${d}</span></button>`).join('');
  const coop=IND_MODE.m==='coop';$('indhq').classList.toggle('coop',coop);$('hqTabs').innerHTML=`<button data-lbi2="solo" class="${coop?'':'on'}">Solo</button><button data-lbi2="coop" class="${coop?'on':''}">With friends</button>`;netRenderLobby();}
document.addEventListener('click',e=>{const c=e.target.closest('[data-hqc]');if(c){const n=+c.dataset.hqc;if(!chUnlocked(n)){SND.ui();return;}HQ_SEL=n;SND.ui();hqRender();if(NET.host)NET.bc({t:'lob',...netLobbyState()});return;}
  const r=e.target.closest('[data-hqr]');if(r){IND.role=r.dataset.hqr;try{localStorage.setItem('ir_role',IND.role);}catch(_){}SND.ui();hqRender();if(NET.on)netSendHello();if(LOBBY){scene.remove(LOBBY.s.g);LOBBY=null;}return;}
  const t=e.target.closest('[data-lbi2]');if(t){IND_MODE.m=t.dataset.lbi2;SND.ui();hqRender();return;}});
function chapterSolo(n){SELECTED=n;briefing();}
{const _br=briefing;briefing=function(){_br();const L=LEVELS[SELECTED];const b=document.querySelector('#briefing [data-a="toLoadout"],#briefing [data-a="deployInd"]');if(b){if(L&&L.front==='ind'){b.textContent='Deploy ▸';b.dataset.a='deployInd';}else{b.textContent='Choose Loadout ▸';b.dataset.a='toLoadout';}}};}
function indEnding(){state='complete';document.body.classList.remove('play','cine');exitLock();if(NET.on)netLeave(true);show('indend');const el=$('indend');el.classList.remove('go');void el.offsetWidth;el.classList.add('go');}
// ---- action buttons ----
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
  if(a==='pickus'||a==='pickind'){const first=!localStorage.getItem('ir_sidechosen');try{localStorage.setItem('ir_sidechosen','1');}catch(_){}setSide(a==='pickus'?'us':'ind');show('menu');lbRender();menuRank();if(first)setTimeout(()=>{try{checkLogin();}catch(_){}},700);}else if(a==='side'){show('side');}
  else if(a==='hqcoop'){openHQ('coop');}else if(a==='hqback'){if(NET.on&&!confirm('Leave the room?'))return;netLeave();show('menu');lbRender();}
  else if(a==='hqsolo'){if(NET.on)netLeave();chapterSolo(HQ_SEL);}else if(a==='deployInd'){deploy();}
  else if(a==='hqhost'){netHost();}else if(a==='hqjoin'){const v=($('hqCode').value||'').trim().toUpperCase();if(v.length<4){$('hqNetMsg').textContent='Type the room code your friend sent you.';return;}netJoin(v);}
  else if(a==='hqshare'){const t=`Join my Iron Requiem squad — room code ${NET.code}`;if(navigator.share)navigator.share({title:'Iron Requiem',text:t}).catch(()=>{});else{try{navigator.clipboard.writeText(NET.code);}catch(_){}$('hqNetMsg').textContent='Room code copied.';}}
  else if(a==='hqstart'){if(NET.host)netLaunch(HQ_SEL);}else if(a==='hqleave'){netLeave();hqRender();}
  else if(a==='indendBack'){toMenu();openHQ();}},true);
// back from briefing to HQ for Indian chapters
document.addEventListener('click',e=>{const b=e.target.closest('[data-a="back2"]');if(b&&LEVELS[SELECTED]&&LEVELS[SELECTED].front==='ind'){e.stopImmediatePropagation();briefTok++;openHQ();}},true);
// co-op: next / replay buttons go through the room
document.addEventListener('click',e=>{const b=e.target.closest('[data-a="next"],[data-a="replay"]');if(!b||!NET.on)return;e.stopImmediatePropagation();if(!NET.host){$('nextTxt').innerHTML='Waiting for the host to continue…';return;}const n=b.dataset.a==='next'?CUR+1:CUR;if(LEVELS[n])netLaunch(n);},true);

// ================= DOWNED & REVIVE (Indian story, solo and co-op) =================
const DWN={max:30};
function downable(){return !MODE&&!BRL&&LV&&(isInd()||NET.on);}
{const _die=die;die=function(){if(downable()&&state==='play'&&!DWN.force){if(pl.down){pl.bleed-=6;pl.hp=1;return;}goDown();return;}DWN.force=false;_die();};}
function goDown(){pl.down=true;pl.hp=1;pl.bleed=DWN.max;pl.downN=(pl.downN||0)+1;pl.stance=2;pl.sprint=false;pl.adsOn=false;if(pl.cur!==1&&pl.wdef[1])switchW(1);rumble(500,1);SND.hurt();feed(`<b>${HEROU()}</b> is down`);
  $('downUI').style.display='flex';if(!NET.on){const live=allies.filter(a=>a.alive&&!a.net).sort((x,y)=>x.pos.distanceTo(pl.pos)-y.pos.distanceTo(pl.pos));const a=live.find(a=>a.name==='SUBEDAR GURDEV'&&a.pos.distanceTo(pl.pos)<60)||live[0];if(a){a.medic=true;a.revT=0;a.target=null;const iq=live.find(x=>x.name==='NAIK IQBAL');if(iq)chat(iq.name,'Arjun ko goli lagi! Cover karo!','ic_medic');else chat(a.name,CL.medic[(Math.random()*CL.medic.length)|0]);}}
  if(NET.on)NET.sendState&&NET.sendState(true);}
function getUp(hp=45,by){if(!pl.down)return;pl.down=false;pl.hp=hp;pl.stance=1;pl.lastHurt=time;$('downUI').style.display='none';for(const a of allies)a.medic=false;xp(by?`REVIVED BY ${by}`:'REVIVED');SND.reload();}
function bleedOut(){$('downUI').style.display='none';pl.down=false;pl.revBy=null;if(NET.on){pl.alive=false;pl.respawnT=time+12;$('respawnUI').style.display='flex';return;}DWN.force=true;pl.hp=0;die();$('deadq').textContent='Stay close to your squad — they can only reach you if they are near.';}
function updDown(dt){if(!LV||state!=='play'){return;}
  if(!pl.alive&&NET.on&&pl.respawnT){const left=pl.respawnT-time;$('respawnT').textContent=Math.max(0,left).toFixed(0);if(left<=0){pl.respawnT=0;$('respawnUI').style.display='none';const t=netSpawnPoint();resetPlayer(t,pl.yaw);pl.alive=true;pl.hp=70;xp('BACK IN THE FIGHT');}return;}
  if(!pl.down)return;pl.stance=2;pl.hp=Math.min(pl.hp,2);pl.bleed-=dt;const k=Math.max(0,pl.bleed/DWN.max);$('downT').textContent=Math.max(0,pl.bleed).toFixed(0);$('downRing').style.strokeDashoffset=(1-k)*163;
  const helper=NET.on?netHelperName():allies.find(a=>a.medic&&a.alive);$('downMsg').textContent=pl.revBy?`${pl.revBy} is reviving you…`:helper?(NET.on?'Your squad can revive you — hold on':`${helper.name} is coming to help`):'No one can reach you — keep shooting';
  if(pl.bleed<=0)bleedOut();
  // AI medic (solo)
  if(!NET.on)for(const a of allies){if(!a.medic||!a.alive)continue;const d=a.pos.distanceTo(pl.pos);if(d>1.6){if(!a.target||a.target.distanceTo(pl.pos)>1.2)a.target=new V3(pl.pos.x+.8,0,pl.pos.z+.8);a.revT=0;pl.revBy=null;}
    else{a.target=null;a.crouch=1;a.g.rotation.y=Math.atan2(pl.pos.x-a.pos.x,pl.pos.z-a.pos.z);a.revT=(a.revT||0)+dt;pl.revBy=a.name;if(a.revT>3.2){a.medic=false;pl.revBy=null;getUp(45,a.name);if(a.name==='SUBEDAR GURDEV')chat(a.name,'Uth, puttar! Abhi jung baaki hai!','ic_up');else chat(a.name,'Utho, Havildar! Abhi jung baaki hai.');}}}}
// enemies ignore a downed player
// ================= CO-OP NETWORK (peer-to-peer, host-authoritative) =================
const NET={on:false,host:false,client:false,peer:null,conns:{},conn:null,code:null,id:null,av:{},lob:[],ch:101,fs:0,nid:1,aid:1,eBy:{},aBy:{},tick:null,ready:{},kn:'Squad',
  bc(m,except){for(const id in this.conns){if(id===except)continue;const c=this.conns[id];if(c.open)try{c.send(m);}catch(_){}}},
  send(m){if(this.host)return;if(this.conn&&this.conn.open)try{this.conn.send(m);}catch(_){}},
  to(id,m){if(id===this.id)return netRecv(m,id);const c=this.conns[id];if(c&&c.open)try{c.send(m);}catch(_){}}};
window.__NET=NET;
function peerOpts(){let o=null;try{o=JSON.parse(localStorage.getItem('ir_peer')||'null');}catch(_){}if(window.__peerOpts)o=window.__peerOpts;
  return Object.assign({debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'},{urls:'turn:openrelay.metered.ca:80',username:'openrelayproject',credential:'openrelayproject'},{urls:'turn:openrelay.metered.ca:443?transport=tcp',username:'openrelayproject',credential:'openrelayproject'}]}},o||{});}
function myName(){return (IND.name||'').trim()||'Player';}
function netCount(){return 1+Math.max(Object.keys(NET.av).length,Object.keys(NET.conns).length);}
function netMsg(t){const m=$('hqNetMsg');if(m)m.textContent=t;}
async function netPeerLib(){const m=await import('peerjs');return m.Peer||m.default;}
async function netHost(){if(NET.on)return;netMsg('Creating room…');const Peer=await netPeerLib();const code=Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[(Math.random()*32)|0]).join('');
  const p=new Peer('ironrq-'+code,peerOpts());NET.peer=p;
  p.on('open',id=>{Object.assign(NET,{on:true,host:true,client:false,code,id,lob:[]});netMsg('Room ready. Send the code to your friends.');netRenderLobby();netStartTick();});
  p.on('connection',c=>{if(Object.keys(NET.conns).length>=3){c.on('open',()=>{c.send({t:'full'});setTimeout(()=>c.close(),300);});return;}c.on('open',()=>{NET.conns[c.peer]=c;});c.on('data',d=>netRecv(d,c.peer));c.on('close',()=>netDrop(c.peer));c.on('error',()=>netDrop(c.peer));});
  p.on('error',err=>{netMsg(err&&err.type==='unavailable-id'?'That code is taken — try again.':'Could not reach the room server. Check your internet and try again.');console.warn('peer',err&&err.type);if(!NET.on)netReset();});
  p.on('disconnected',()=>{try{p.reconnect();}catch(_){}});}
async function netJoin(code){if(NET.on)netLeave();netMsg('Joining room '+code+'…');const Peer=await netPeerLib();const p=new Peer(undefined,peerOpts());NET.peer=p;
  p.on('open',id=>{NET.id=id;const c=p.connect('ironrq-'+code,{reliable:true});NET.conn=c;NET.log=['open '+id];c.on('error',er=>NET.log.push('cerr '+(er&&er.type||er)));p.on('connection',x=>NET.log.push('incoming?'));const to=setTimeout(()=>{if(!NET.on){netMsg('No room with that code, or it is full.');netLeave();}},12000);
    c.on('open',()=>{NET.log&&NET.log.push('conn open');clearTimeout(to);Object.assign(NET,{on:true,host:false,client:true,code});netSendHello();netMsg('Joined! Waiting for the host to start.');netStartTick();});
    c.on('data',d=>netRecv(d,'host'));c.on('close',()=>{if(NET.on){netLeave();toast('The host left the room.');if(state!=='menu'){toMenu();openHQ('coop');}}});});
  p.on('error',err=>{netMsg(err&&err.type==='peer-unavailable'?'No room with that code.':'Could not connect. Check your internet and the code.');console.warn('peer',err&&err.type);netReset();});}
function netSendHello(){const m={t:'hi',n:myName(),r:IND.role};if(NET.host){netLobbyChanged();}else NET.send(m);}
function netLobbyState(){const pl0=[{id:NET.id,n:myName(),r:IND.role,h:1},...Object.values(NET.lobMap||{})];return {p:pl0,ch:HQ_SEL};}
function netLobbyChanged(){NET.lob=netLobbyState().p;NET.bc({t:'lob',...netLobbyState()});netRenderLobby();}
function netDrop(id){delete NET.conns[id];if(NET.ps)delete NET.ps[id];if(NET.lobMap)delete NET.lobMap[id];const a=NET.av[id];if(a){feed(`<b>${a.name}</b> left the game`);scene.remove(a.s.g);if(a.tag)a.tag.remove();delete NET.av[id];}if(NET.host)netLobbyChanged();}
function netReset(){try{NET.peer&&NET.peer.destroy();}catch(_){}for(const id in NET.av){const a=NET.av[id];scene.remove(a.s.g);if(a.tag)a.tag.remove();}Object.assign(NET,{on:false,host:false,client:false,peer:null,conns:{},conn:null,code:null,av:{},lob:[],lobMap:{},eBy:{},aBy:{}});if(NET.tick){clearInterval(NET.tick);NET.tick=null;}}
function netLeave(quiet){if(NET.host)NET.bc({t:'bye'});netReset();if(!quiet)netRenderLobby();}
function toast(t){feed(t);const m=$('hqNetMsg');if(m)m.textContent=t;}
function netRenderLobby(){const el=$('hqRoom');if(!el)return;const nm=$('hqName');if(nm&&document.activeElement!==nm)nm.value=IND.name||'';
  if(!NET.on){el.innerHTML='';$('indhq').classList.remove('inroom');return;}$('indhq').classList.add('inroom');
  const P=NET.host?netLobbyState().p:(NET.lob||[]);const RN={rifle:'Rifleman',medic:'Medic',gunner:'Gunner'};
  el.innerHTML=`<div class="hq-code">ROOM <b>${NET.code}</b>${NET.host?'<button data-a="hqshare">Share</button>':''}<button data-a="hqleave">Leave</button></div><div class="hq-squad">`+[0,1,2,3].map(i=>{const p=P[i];return p?`<div class="hq-s ${p.id===NET.id?'me':''}"><small>${p.h?'HOST':'SQUAD'}</small><b>${p.n}</b><span>${RN[p.r]||'Rifleman'}</span></div>`:`<div class="hq-s empty"><small>EMPTY</small><b>+</b><span>${NET.host?'Share the code':'—'}</span></div>`;}).join('')+'</div>'+
    (NET.host?`<button class="lb-start hq-go" data-a="hqstart">START CHAPTER ${LEVELS[HQ_SEL].ch} · ${P.length}/4</button>`:`<div class="hq-wait">Waiting for the host to start Chapter ${LEVELS[NET.ch||101].ch}…</div>`);}
document.addEventListener('input',e=>{if(e.target&&e.target.id==='hqName'){IND.name=e.target.value.slice(0,16);try{localStorage.setItem('ir_name',IND.name);}catch(_){}if(NET.on){clearTimeout(NET._nt);NET._nt=setTimeout(netSendHello,500);}}});
// ---- launching a chapter together ----
function netLaunch(ch){if(!NET.host)return;NET.ready={};NET.lid=(NET.lid||0)+1;NET.bc({t:'go',ch,lid:NET.lid});netGo(ch,NET.lid);}
function netGo(ch,lid){NET.ch=ch;SELECTED=ch;HQ_SEL=ch;briefTok++;show('loading');$('lbar').style.width='5%';const tok=briefTok;
  ensureLevelAssets(ch,f=>{$('lbar').style.width=(10+f*85)+'%';}).then(()=>{if(tok!==briefTok)return;if(NET.host){NET.ready[NET.id]=1;netMaybeBegin(ch);setTimeout(()=>netBegin(ch,lid),25000);}else NET.send({t:'rdy'});});}
function netMaybeBegin(ch){const need=Object.keys(NET.conns).length+1;if(Object.keys(NET.ready).length>=need)netBegin(ch,NET.lid);}
function netBegin(ch,lid){if(NET.host){if(NET.begun===lid)return;NET.begun=lid;NET.bc({t:'beg',ch});}for(const id in NET.av){const a=NET.av[id];scene.remove(a.s.g);if(a.tag)a.tag.remove();}NET.av={};NET.eBy={};NET.aBy={};hideAll();startLevel(ch);}
function netAiCount(){return NET.client?0:NET.on?Math.max(0,4-netCount()):4;}
function netSpawnPoint(){const a=Object.values(NET.av).find(a=>!a.down&&a.alive!==false);if(a)return new V3(a.pos.x+rnd(-1.5,1.5),0,a.pos.z+rnd(-1.5,1.5));return LV&&LV.cp?LV.cp.pos.clone():new V3(LV.def.start[0],0,LV.def.start[1]);}
function netHelperName(){const a=Object.values(NET.av).filter(a=>!a.down).sort((x,y)=>x.pos.distanceTo(pl.pos)-y.pos.distanceTo(pl.pos))[0];return a?a.name:null;}
// ---- avatars of the other players ----
function netAvatar(id,st){let a=NET.av[id];if(a)return a;const s=makeSoldier('us',(Object.keys(NET.av).length+1));if(!s)return null;scene.add(s.g);const tag=document.createElement('div');tag.className='ntag';document.body.appendChild(tag);
  a=NET.av[id]={id,s,pos:new V3(st[1],st[2],st[3]),tp:new V3(st[1],st[2],st[3]),yaw:st[4],pitch:0,st:0,down:false,hp:100,wid:null,fs:0,name:'Player',role:'rifle',tag,remote:true,alive:true,g:s.g,lastT:performance.now()};s.g.position.copy(a.pos);return a;}
function netApplyPlayer(st){const id=st[0];if(id===NET.id)return;const a=netAvatar(id,st);if(!a)return;a.tp.set(st[1],st[2],st[3]);a.yaw=st[4];a.pitch=st[5];a.st=st[6];a.hp=st[7];a.down=!!st[8];a.alive=st[12]!==0;
  if(st[9]&&st[9]!==a.wid){a.wid=st[9];try{setSoldierGun(a.s,a.wid);a.s.pistol=WEAPONS[a.wid]&&WEAPONS[a.wid].cls==='pistol';}catch(_){}}
  if(st[10]!==a.fs){const shots=Math.min(4,(st[10]-a.fs+1000)%1000);a.fs=st[10];if(a.lastT)netShotFx(a,shots);}a.name=st[11]||a.name;a.lastT=performance.now();}
const _nf=new V3(),_nm=new V3();
function netShotFx(a,n){const from=new V3();a.s.muz.getWorldPosition(from);const d=new V3(-Math.sin(a.yaw)*Math.cos(a.pitch),Math.sin(a.pitch),-Math.cos(a.yaw)*Math.cos(a.pitch));const r=castShot(from,d,200,statics);const end=r?r.point:from.clone().addScaledVector(d,120);
  tracer(from,end,0xffe2a0);emit('mflash',from,1);a.s.fireT=.35;const dist=from.distanceTo(pl.pos);const w=WEAPONS[a.wid];at(from,()=>{if(w&&w.cls==='lmg')SND.mg(dist);else SND.eRifle(dist);});if(r)impact(r.point,r.terrain);}
function updAvatars(dt){const cam=camera;for(const id in NET.av){const a=NET.av[id];const k=Math.min(1,dt*10);const prev=a.pos.clone();a.pos.lerp(a.tp,k);const spd=prev.distanceTo(a.pos)/Math.max(dt,1e-3);a.s.g.position.copy(a.pos);a.s.g.visible=a.alive;
    const ry=a.yaw+Math.PI;a.s.g.rotation.y+=(((ry-a.s.g.rotation.y)+Math.PI*3)%(Math.PI*2)-Math.PI)*k;a.s.pose=a.down||a.st===2?'prone':null;animRun(a.s,spd>.4?1:0,dt,spd,a.st===1?1:0);if(a.s.mixer&&!mixers.includes(a.s.mixer))mixers.push(a.s.mixer);
    if(a.down&&!(a.s.acts&&a.s.acts.prone)){a.s.rig.rotation.x=-1.3;a.s.rig.position.y=.25;}else if(!a.s.acts||!a.s.acts.prone){a.s.rig.rotation.x=0;a.s.rig.position.y=0;}
    // name tag
    const p=a.pos.clone().add(new V3(0,a.down?.9:2.05,0));const d=p.distanceTo(cam.position);p.project(cam);const vis=state==='play'&&p.z<1&&Math.abs(p.x)<1.1&&Math.abs(p.y)<1.1&&a.alive;a.tag.style.display=vis?'block':'none';
    if(vis){a.tag.style.left=((p.x*.5+.5)*innerWidth)+'px';a.tag.style.top=((-p.y*.5+.5)*innerHeight)+'px';a.tag.className='ntag'+(a.down?' down':'');a.tag.innerHTML=a.down?`<b>✚ ${a.name}</b><span>DWN · ${d.toFixed(0)}m</span>`:`<b>${a.name}</b>${d>25?`<span>${d.toFixed(0)}m</span>`:''}`;}}
  // reviving a downed friend
  if(state==='play'&&pl.alive&&!pl.down){let best=null,bd=2.3;for(const id in NET.av){const a=NET.av[id];if(!a.down)continue;const d=a.pos.distanceTo(pl.pos);if(d<bd){bd=d;best=a;}}
    if(best){const need=IND.role==='medic'?1.5:3;if(holdPrompt(true,'revive '+best.name,need,dt)){const msg={t:'rv',to:best.id,by:myName()};if(NET.host)NET.to(best.id,msg);else NET.send(msg);xp('+150 REVIVE');giveXP(150);stats.score+=150;}NET._revNear=best.id;}
    else if(NET._revNear){NET._revNear=null;$('prompt').style.display='none';$('tAct').style.display='none';}}}
// ---- messages ----
function netRecv(m,from){if(!m||!m.t)return;const H=NET.host;
  switch(m.t){
    case 'hi':if(H){NET.lobMap=NET.lobMap||{};NET.lobMap[from]={id:from,n:(m.n||'Player').slice(0,16),r:m.r};netLobbyChanged();const a=NET.av[from];if(a){a.name=m.n;a.role=m.r;}}break;
    case 'lob':if(!H){NET.lob=m.p;NET.ch=m.ch;HQ_SEL=m.ch;if(document.getElementById('indhq').classList.contains('on'))hqRender();}break;
    case 'full':netMsg('That room is full (4 players).');netLeave();break;
    case 'bye':if(!H){netLeave();toast('The host closed the room.');if(state!=='menu'){toMenu();}openHQ('coop');}break;
    case 'go':if(!H)netGo(m.ch,m.lid);break;
    case 'rdy':if(H){NET.ready[from]=1;netMaybeBegin(NET.ch);}break;
    case 'beg':if(!H)netBegin(m.ch);break;
    case 'p':if(H){m.s[0]=from;NET.ps=NET.ps||{};NET.ps[from]=m.s;if(LV&&LV.def&&state!=='menu')netApplyPlayer(m.s);}break;
    case 's':if(!H)netApplySnap(m);break;
    case 'hu':if(!H||from===NET.id){if(state==='play'&&pl.alive)hurt(m.d,new V3(m.p[0],m.p[1],m.p[2]),true);}break;
    case 'bm':{const p=new V3(m.p[0],m.p[1],m.p[2]);if(H){explode._net=1;explode(p,!!m.b,null);explode._net=0;NET.bc({t:'bm',p:m.p,b:m.b,o:'v'},from);}else explode(p,!!m.b,m.o==='e'?'enemy':null);break;}
    case 'kc':if(H){const e=NET.eBy[m.n];if(e&&e.alive){NET.kn=(NET.lobMap&&NET.lobMap[from]&&NET.lobMap[from].n)||'Squad';killEnemy(e,!!m.h,false,false,'netp');}}break;
    case 'kf':if(!H)feed(`<b>${m.k}</b> ▸ ${m.v}${m.h?' <em class="hs">⊕</em>':''}`);break;
    case 'obj':if(!H&&LV){netClientObjective(m.oi);}break;
    case 'act':if(H)netHostAct(m.oi,m.i,m.k);break;
    case 'rv':if(m.to===NET.id){if(pl.down)getUp(45,m.by);}else if(H)NET.to(m.to,m);break;
    case 'end':if(!H&&LV&&!LV.netEnd){LV.netEnd=1;levelComplete();}break;
    case 'wipe':if(!H)netDoWipe(m.oi);break;
    case 'tk':if(H&&LV&&LV.tanks&&LV.tanks[m.i]&&LV.tanks[m.i].alive)destroyTank(LV.tanks[m.i]);break;
    case 'qc':chat(m.n,m.x);break;}}
// ---- host: snapshots ----
function netStartTick(){if(NET.tick)clearInterval(NET.tick);NET.tick=setInterval(netTick,90);}
function myState(){const w=pl.wdef[pl.cur];return [NET.id,+pl.pos.x.toFixed(2),+pl.pos.y.toFixed(2),+pl.pos.z.toFixed(2),+pl.yaw.toFixed(3),+pl.pitch.toFixed(3),pl.stance|0,Math.round(pl.hp),pl.down?1:0,w?w.id:'enfield',NET.fs%1000,myName(),pl.alive?1:0];}
NET.sendState=()=>{if(!NET.on||!LV)return;if(NET.client)NET.send({t:'p',s:myState()});};
function netTick(){if(!NET.on)return;if(state==='menu'||!LV){if(NET.host&&!(NET._lt>performance.now()-2000)){NET._lt=performance.now();NET.bc({t:'lob',...netLobbyState()});}return;}
  if(NET.client){if(state==='play'||state==='pause')NET.send({t:'p',s:myState()});return;}
  const P=[myState(),...Object.values(NET.ps||{})];
  const E=[];for(const e of enemies){if(!e.nid)e.nid=NET.nid++;NET.eBy[e.nid]=e;if(!e.alive&&e.diedT&&time-e.diedT>8)continue;E.push([e.nid,+e.pos.x.toFixed(2),+e.pos.y.toFixed(2),+e.pos.z.toFixed(2),+e.g.rotation.y.toFixed(2),e.alive?1:0,e.crouch>.5?1:0,(e.fs||0)%1000,e.type==='mg'?'m':'r',e.group||'',e.wid||'kar98k',e.g.visible?1:0,e.charge?1:0]);}
  const A=[];for(const a of allies){if(a.net)continue;if(!a.nid)a.nid=NET.aid++;A.push([a.nid,+a.pos.x.toFixed(2),+a.pos.y.toFixed(2),+a.pos.z.toFixed(2),+a.g.rotation.y.toFixed(2),a.alive?1:0,a.crouch>.5?1:0,(a.fs||0)%1000,a.name]);}
  const T=(LV.tanks||[]).map((t,i)=>[i,+t.g.position.x.toFixed(2),+t.g.position.z.toFixed(2),+t.g.rotation.y.toFixed(3),t.turret?+t.turret.rotation.y.toFixed(3):0,t.alive?1:0]);
  const o=lvObj();const O=o&&o.st?{oi:LV.oi,pl:o.st.planted,cu:o.st.cut,w:o.st.wave}:{oi:LV.oi};
  NET.bc({t:'s',P,E,A,T,O});
  // wipe check
  if(state==='play'){const all=[pl.down||!pl.alive,...Object.values(NET.av).map(a=>a.down||!a.alive)];if(all.every(Boolean)){NET.wipeT=(NET.wipeT||0)+.09;if(NET.wipeT>2.5){NET.wipeT=0;const oi=LV.cp?LV.cp.oi:0;NET.bc({t:'wipe',oi});netDoWipe(oi);}}else NET.wipeT=0;}}
function netDoWipe(oi){banner('SQUAD WIPED','Back to the last checkpoint','red');$('downUI').style.display='none';$('respawnUI').style.display='none';pl.down=false;pl.respawnT=0;
  if(NET.host){levelRestart();}else{for(const e of enemies){if(e.alive){e.alive=false;e.g.visible=false;}}rebuildHit();const cp=LV.cp||{pos:new V3(LV.def.start[0],0,LV.def.start[1]),yaw:0};resetPlayer(cp.pos.clone().add(new V3(rnd(-2.5,2.5),0,rnd(1,3))),cp.yaw);pl.alive=true;enterPlay();}}
// ---- client: apply host snapshot ----
function netApplySnap(m){if(!LV||state==='menu')return;for(const st of m.P)netApplyPlayer(st);const seenP=new Set(m.P.map(s=>s[0]));for(const id in NET.av)if(!seenP.has(id)){const a=NET.av[id];scene.remove(a.s.g);a.tag.remove();delete NET.av[id];}
  for(const r of m.E){let e=NET.eBy[r[0]];if(!e){if(!r[5])continue;e=spawnEnemy(r[1],r[3],r[8]==='m'?'mg':'rifle',{group:r[9],wid:r[10],counts:false,aware:true});e.net=true;e.nid=r[0];e.fs=r[7];NET.eBy[r[0]]=e;e.pos.y=r[2];}
    e.tp=e.tp||new V3();e.tp.set(r[1],r[2],r[3]);e.try=r[4];e.crouch=r[6];e.group=r[9];if(r[11]===0&&e.g.visible&&!e.alive){}if(r[7]!==e.fs){const n=Math.min(3,(r[7]-e.fs+1000)%1000);e.fs=r[7];netEnemyShotFx(e,n);}
    if(!r[5]&&e.alive){killEnemy(e,false,false,false,'br');}if(r[11]===0)e.g.visible=false;}
  for(const r of m.A){let a=NET.aBy[r[0]];if(!a){a=spawnAlly(r[1],r[3],r[1],r[3],0,false,{});a.net=true;a.nid=r[0];a.name=r[8];a.fs=r[7];NET.aBy[r[0]]=a;}a.tp=a.tp||new V3();a.tp.set(r[1],r[2],r[3]);a.try=r[4];if(!r[5]&&a.alive){a.alive=false;a.deathT=0;}else if(r[5]&&!a.alive){a.alive=true;animRevive(a.s);a.s.rig.rotation.x=0;}a.crouch=r[6];if(r[7]!==a.fs){a.fs=r[7];netAllyShotFx(a);}}
  for(const r of m.T){const T=LV.tanks&&LV.tanks[r[0]];if(!T)continue;T.netP={x:r[1],z:r[2],ry:r[3],tur:r[4]};if(!r[5]&&T.alive){T.netKill=1;try{destroyTank(T);}catch(_){T.alive=false;}}}
  if(m.O){if(m.O.oi!==LV.oi)netClientObjective(m.O.oi);const o=lvObj();if(o&&o.st){if(m.O.pl)o.st.planted=m.O.pl.slice();if(m.O.cu)o.st.cut=m.O.cu.slice();if(m.O.w!==undefined)o.st.wave=m.O.w;}}}
function netClientObjective(oi){if(!LV||LV.oi===oi)return;if(!LV.def.objectives[oi])return;startLevelObjective(oi);}
function netEnemyShotFx(e,n){const from=new V3();e.s.muz.getWorldPosition(from);let tgt=pl.pos.clone().add(new V3(rnd(-3,3),rnd(.5,2),rnd(-3,3)));let bd=from.distanceTo(pl.pos);for(const id in NET.av){const a=NET.av[id];const d=from.distanceTo(a.pos);if(d<bd){bd=d;tgt=a.pos.clone().add(new V3(rnd(-1.5,1.5),rnd(.5,1.8),rnd(-1.5,1.5)));}}
  emit('mflash',from,1);e.s.fireT=e.type==='mg'?.25:.4;const d=tgt.sub(from).normalize();const r=castShot(from,d,200,statics);const end=r?r.point:from.clone().addScaledVector(d,150);tracer(from,end,e.type==='mg'?0xffb060:0xffd27a);if(r)impact(r.point,r.terrain);const dist=from.distanceTo(pl.pos);at(from,()=>{if(e.type==='mg')SND.mg(dist);else SND.eRifle(dist);});}
function netAllyShotFx(a){const tg=enemies.filter(e=>e.alive).sort((x,y)=>x.pos.distanceTo(a.pos)-y.pos.distanceTo(a.pos))[0];if(!tg)return;const f=new V3();a.s.muz.getWorldPosition(f);a.s.fireT=.4;tracer(f,tg.pos.clone().add(new V3(rnd(-1.5,1.5),rnd(.5,2.5),rnd(-1.5,1.5))));emit('mflash',f,1);at(f,()=>SND.eRifle(a.pos.distanceTo(pl.pos)));}
function netPuppet(o,dt){if(!o.tp)return;const k=Math.min(1,dt*10);const px=o.pos.x,pz=o.pos.z;o.pos.lerp(o.tp,k);const spd=Math.hypot(o.pos.x-px,o.pos.z-pz)/Math.max(dt,1e-3);const ry=o.try??o.g.rotation.y;o.g.rotation.y+=(((ry-o.g.rotation.y)+Math.PI*3)%(Math.PI*2)-Math.PI)*k;animRun(o.s,spd>.5?1:0,dt,spd,o.crouch||0);}
// ---- client: objectives it can complete (plant, interact, pickup) ----
function netClientObj(dt){const o=lvObj();if(!o||!o.st)return;NET._ot=(NET._ot||0)-dt;if(NET._ot<=0&&o.text){NET._ot=.5;setObjQuiet(o);}if(NET._revNear)return;const dist=(x,z)=>Math.hypot(pl.pos.x-x,pl.pos.z-z);if(pl.down||!pl.alive)return;
  if(o.type==='plant'){let near=-1;o.targets.forEach((t,i)=>{if(!o.st.planted.includes(i)&&dist(t[0],t[1])<3.2)near=i;});if(holdPrompt(near>=0,'plant explosive charge',2.5,dt)){o.st.planted.push(near);NET.send({t:'act',oi:LV.oi,i:near,k:'plant'});SND.beep();xp('+250 CHARGE SET');}}
  else if(o.type==='interact'){let near=-1;o.targets.forEach((t,i)=>{if(!o.st.cut.includes(i)&&dist(t[0],t[1])<2.8)near=i;});if(holdPrompt(near>=0,o.label||'interact',o.hold||2,dt)){o.st.cut.push(near);NET.send({t:'act',oi:LV.oi,i:near,k:'int'});SND.click();xp('+100');}}
  else if(o.type==='pickup'){if(o.st.got)return;if(holdPrompt(dist(o.pos[0],o.pos[1])<2.4,o.label||'pick up',.8,dt)){o.st.got=1;NET.send({t:'act',oi:LV.oi,i:0,k:'pick'});if(o.refill){pl.ws.forEach((ws,i)=>ws.res=pl.wdef[i].res);pl.nades=4;pl.hp=100;xp('AMMO RESUPPLIED');}}}
  else{$('prompt').style.display='none';$('tAct').style.display='none';}}
function netHostAct(oi,i,k){if(!LV||LV.oi!==oi)return;const o=lvObj();if(!o||!o.st||o.st.done)return;
  if(k==='plant'&&o.type==='plant'&&!o.st.planted.includes(i)){o.st.planted.push(i);const t=o.targets[i];setTimeout(()=>{const p=new V3(t[0],H(t[0],t[1])+1,t[1]);explode(p,true,'player');LV.emit.push({pos:p.clone(),type:'bsmoke',rate:.25,t:0,ttl:1e9});emitters.push(LV.emit[LV.emit.length-1]);},(o.fuse||4)*1000);setObjQuiet(o);}
  else if(k==='int'&&o.type==='interact'&&!o.st.cut.includes(i)){o.st.cut.push(i);setObjQuiet(o);}
  else if(k==='pick'&&o.type==='pickup'){o.st.netDone=1;}}
// ---- host: who do the enemies shoot at? ----
function netAimPos(e){if(!e._tgtT||e._tgtT<time){e._tgtT=time+rnd(.6,1.2);let best=pl.alive&&!pl.down?'me':null,bd=best?e.pos.distanceTo(pl.pos):1e9;for(const id in NET.av){const a=NET.av[id];if(a.down||!a.alive)continue;const d=e.pos.distanceTo(a.pos)*rnd(.9,1.1);if(d<bd){bd=d;best=a;}}e._tgt=best;}
  const t=e._tgt;return t&&t!=='me'&&NET.av[t.id]?t.pos:pl.pos;}
function netTargetFor(e){const t=e._tgt;if(!t||t==='me'||!NET.av[t.id]||t.down||!t.alive)return null;return e.pos.distanceTo(t.pos)<(e.type==='mg'?150:88)?t:null;}
{const _esa=enemyShootAlly;enemyShootAlly=function(e,a,from){if(!a||!a.remote)return _esa(e,a,from);e.lastFire=time;e.s.fireT=.4;e.fs=(e.fs||0)+1;emit('mflash',from,1);const tgt=a.pos.clone().add(new V3(0,a.st===2?.4:a.st===1?.9:1.35,0));const dist=e.pos.distanceTo(a.pos);const los=!blocked(from,tgt);
  const p=(e.type==='mg'?.065:.24)*DIFF[S.difficulty].acc*clamp(1.25-dist/70,.07,1)*(a.st===1?.6:a.st===2?.4:1);const hit=los&&Math.random()<p;const end=hit?tgt:tgt.clone().add(new V3(rnd(-2,2),rnd(-1,1.4),rnd(-2,2)));tracer(from,end,e.type==='mg'?0xffb060:0xffd27a);at(from,()=>{if(e.type==='mg')SND.mg(e.pos.distanceTo(pl.pos));else SND.eRifle(e.pos.distanceTo(pl.pos));});
  if(hit){const dmg=(e.type==='mg'?10:({bolt:34,rifle:20,smg:9,ar:12})[WEAPONS[e.wid].cls]||18)*DIFF[S.difficulty].dmg;NET.to(a.id,{t:'hu',d:dmg,p:[e.pos.x,e.pos.y+1.4,e.pos.z]});}
  const c=WEAPONS[e.wid].cls;e.cool=e.type==='mg'?.095:c==='bolt'?rnd(2.2,3.4):c==='smg'||c==='ar'?rnd(.5,1):rnd(1.4,2.4);};}
function netAnyNear(p,r){for(const id in NET.av){const a=NET.av[id];if(performance.now()-a.lastT>1500||a.down)continue;if(Math.hypot(a.pos.x-p[0],a.pos.z-p[1])<r)return true;}return false;}
// ---- wrappers on the existing game flow ----
{const _f=fire;fire=function(){const w=pl.wdef[pl.cur],ws=pl.ws[pl.cur];const m0=ws?ws.mag:0;const r=_f.apply(this,arguments);if(ws&&ws.mag<m0)NET.fs++;return r;};}
{const _ex=explode;explode=function(p,big,owner){_ex(p,big,owner);if(!NET.on||explode._net)return;if(NET.host)NET.bc({t:'bm',p:[+p.x.toFixed(2),+p.y.toFixed(2),+p.z.toFixed(2)],b:big?1:0,o:owner==='enemy'?'e':'v'});else if(owner==='player')NET.send({t:'bm',p:[+p.x.toFixed(2),+p.y.toFixed(2),+p.z.toFixed(2)],b:big?1:0});};}
{const _ke=killEnemy;killEnemy=function(e,head,melee,nade,by){const was=e.alive;if(NET.client&&e.net&&was&&by!=='br'){NET.send({t:'kc',n:e.nid,h:head?1:0});}const r=_ke(e,head,melee,nade,by);
  if(NET.host&&was&&!e.alive&&by!=='br'){const nm=e.type==='mg'?'Machine Gunner':'Rifleman';NET.bc({t:'kf',k:by==='netp'?NET.kn:by==='squad'||by==='ally'?'Squad':myName(),v:nm,h:head?1:0});}return r;};}
{const _sle=startLevelObjective;startLevelObjective=function(i){const r=_sle(i);if(NET.host&&LV&&LV.def.objectives[i])NET.bc({t:'obj',oi:i});return r;};}
{const _lc=levelComplete;levelComplete=function(){if(NET.host){NET.bc({t:'end'});}if(LV)LV.netEnd=1;$('downUI').style.display='none';pl.down=false;return _lc();};}
{const _se=spawnEnemy;spawnEnemy=function(x,z,type,o={}){const e=_se(x,z,type,o);if(NET.host)e.nid=NET.nid++;const L=LEVELS[CUR];if(L&&L.front==='ind'&&LV_TEAM[CUR]&&LV_TEAM[CUR].axis==='jpn'&&!e.net&&e.type!=='mg'&&(e.group==='w'||e.target)&&Math.random()<.22)e.charge=true;return e;};}
{const _qc=quickChat;quickChat=function(q){_qc(q);if(q==='warcry')return;if(NET.on){const t={follow:'On me! Follow me!',hold:'Hold this position!',attack:'Move up! Push them!',spot:'Enemy spotted!',ammo:'I need ammo!',cover:'Cover me!',how:'How you holding up?'}[q];if(t){const m={t:'qc',n:myName(),x:t};if(NET.host)NET.bc(m);else NET.send(m);}}};}
// banzai charge: some Japanese soldiers rush the nearest player with the bayonet
function updCharges(dt){if(state!=='play'||NET.client)return;for(const e of enemies){if(!e.alive||!e.charge||e.net)continue;const tp=NET.host?netAimPos(e):pl.pos;const dx=tp.x-e.pos.x,dz=tp.z-e.pos.z,d=Math.hypot(dx,dz);if(d>45){continue;}
    e.target=null;e.trench=false;e.tac=9;if(d>1.3){const sp=5.6;const nx=e.pos.x+dx/d*sp*dt,nz=e.pos.z+dz/d*sp*dt;if(pointFree(nx,nz)){e.pos.x=nx;e.pos.z=nz;e.pos.y=groundAt(nx,nz);}e.g.rotation.y=Math.atan2(dx,dz);animRun(e.s,1,dt,sp,0);e.cool=Math.max(e.cool,.5);if(!e.yell&&d<25){e.yell=1;SND.whistle&&0;}}
    else{e.mT=(e.mT||0)-dt;if(e.mT<=0){e.mT=1.2;if(e.s.full)animOnce(e.s,'melee');if(tp===pl.pos){if(!pl.down)hurt(38,e.pos);}else{const a=e._tgt;if(a&&a.id)NET.to(a.id,{t:'hu',d:38*DIFF[S.difficulty].dmg,p:[e.pos.x,e.pos.y+1.2,e.pos.z]});}}}}}
function upd13(dt){try{updDown(dt);}catch(err){console.warn(err);}if(NET.on&&LV){try{updAvatars(dt);}catch(err){console.warn(err);}}try{updCharges(dt);}catch(err){}}

{const _rp=resetPlayer;resetPlayer=function(pos,yaw){pl.down=false;pl.revBy=null;pl.respawnT=0;const d=$('downUI');if(d)d.style.display='none';const r=$('respawnUI');if(r)r.style.display='none';return _rp(pos,yaw);};}
{const _tm=toMenu;toMenu=function(){if(NET.on&&LV)netLeave(true);for(const t of document.querySelectorAll('.ntag'))t.remove();pl.down=false;const d=$('downUI');if(d)d.style.display='none';const r=$('respawnUI');if(r)r.style.display='none';return _tm();};}
{const _dt=destroyTank;destroyTank=function(T){const was=T&&T.alive;const r=_dt(T);if(NET.client&&was&&!T.netKill&&LV&&LV.tanks){NET.send({t:'tk',i:LV.tanks.indexOf(T)});}return r;};}


// ---- Sepoy Mathura Das, banter and the Subedar's scolding ----
const FUN=[['SEPOY MATHURA DAS','fm_1','Ghar se chitthi aayi hai. Biwi likhti hai, wapas aate waqt Italy se saree laana!',[101,102],'fm_6'],['SEPOY MATHURA DAS','fm_2','Havildar sahab, yeh jung khatam hote hote meri moonchh safed ho jayegi.'],
  ['SEPOY MATHURA DAS','fm_3','Dushman ki goli se itna darr nahi lagta, jitna biwi ke belan se lagta hai!',0,'fm_6'],['NAIK IQBAL','fm_4','Oye Mathura, itna darta hai toh fauj mein aaya kyun?',0,'fm_5'],
  ['RFN. DIL BAHADUR','fm_7','Kukri dekh ke toh aadha dushman waise hi bhaag jaata hai, Havildar-ji.'],['NAIK IQBAL','fm_9','Yeh jungle ke machchhar bhi Japani hain kya? Kaat kaat ke maar diya!',[103,104,105]],
  ['SEPOY MATHURA DAS','fm_10','Subedar sahab, ek cup chai mil jaati na, toh main akela Kohima jeet leta!',[104,105]]];
const FUNR={fm_5:['SEPOY MATHURA DAS','Khana free tha, paaji! Aur wardi mein photo achchi aati hai.'],fm_6:['SUBEDAR GURDEV','Mathura Das! Ek baar aur biwi ka naam liya, toh poore raaste ammunition tu hi uthayega!']};
const SCOLD={head:['SUBEDAR GURDEV','sc_1','Oye Havildar! Sir neeche kar! Goli pe tera naam likha hai kya?'],alone:['SUBEDAR GURDEV','sc_2','Akela hero banega? Squad ke saath chal, puttar!'],ammo:['NAIK IQBAL','sc_3','Paaji, goliyaan muft ki nahi aati! Nishana lagao!'],
  idle:['CAPT. MEHRA (radio)','sc_4','Rawat! Wahan khade khade chai pi rahe ho kya? Aage badho!'],revive:['SUBEDAR GURDEV','sc_5','Agli baar sir uthaya na, toh dushman se pehle main maarunga!'],streak:['SEPOY MATHURA DAS','fm_8','Havildar sahab, thoda dushman humare liye bhi chhod do!']};
const BANT={used:{},cd:{},hurt:[],kills:[],farT:0,idleP:null,idleT:0,shots0:0,hits0:0,winT:0};
function near(n){return n.endsWith('(radio)')?true:allies.find(a=>a.alive&&!a.net&&a.name===n&&a.pos.distanceTo(pl.pos)<85);}
function vline(who,id,text){if(!near(who))return false;chat(who,text,id);return true;}
function scold(k){if(!isInd()||state!=='play'||NET.client)return;if((BANT.cd[k]||-99)>time||(BANT.cd.any||-99)>time)return;const v=SCOLD[k];if(vline(v[0],v[1],v[2])){BANT.cd[k]=time+({head:70,alone:120,ammo:150,idle:200,revive:60,streak:90})[k];BANT.cd.any=time+8;}}
function funnyBanter(){const opts=FUN.filter(f=>!BANT.used[f[1]]&&(!f[3]||f[3].includes(CUR))&&near(f[0]));if(!opts.length){BANT.used={};return false;}const f=opts[(Math.random()*opts.length)|0];BANT.used[f[1]]=1;vline(f[0],f[1],f[2]);
  if(f[4]&&(f[4]!=='fm_6'||Math.random()<.6)){const r=FUNR[f[4]];setTimeout(()=>{if(state==='play')vline(r[0],f[4],r[1]);},((VODUR[f[1]]||3.5)+.6)*1000);}return true;}
{const _co2=callout;callout=function(key,cd,lines,fromKane,prob=1){if(isInd()&&!fromKane&&CLN.get(lines)==='banter'&&state==='play'&&!NET.client){if((SQ.cd[key]||-99)>time||Math.random()>prob)return false;SQ.cd[key]=time+Math.max(cd,40);return funnyBanter();}return _co2(key,cd,lines,fromKane,prob);};}
{const _h=hurt;hurt=function(dmg,src,raw){const h0=pl.hp;const r=_h(dmg,src,raw);if(isInd()&&pl.hp<h0){BANT.hurt.push([time,h0-pl.hp]);BANT.hurt=BANT.hurt.filter(x=>time-x[0]<4);const tot=BANT.hurt.reduce((a,x)=>a+x[1],0);if(tot>=40&&pl.stance===0&&!pl.down)setTimeout(()=>scold('head'),600);}return r;};}
{const _gu=getUp;getUp=function(hp,by){const r=_gu(hp,by);if(isInd()&&Math.random()<.65)setTimeout(()=>scold('revive'),3200);return r;};}
{const _ke2=killEnemy;killEnemy=function(e,head,melee,nade,by){const was=e.alive;const r=_ke2(e,head,melee,nade,by);if(was&&!e.alive&&isInd()&&!by){BANT.kills.push(time);BANT.kills=BANT.kills.filter(t=>time-t<7);if(BANT.kills.length>=3){BANT.kills=[];setTimeout(()=>scold('streak'),900);}}return r;};}
function updBanter(dt){if(!isInd()||state!=='play'||!LV||NET.client||pl.down)return;
  // straying far from the section
  const live=allies.filter(a=>a.alive&&!a.net);if(live.length){const d=Math.min(...live.map(a=>a.pos.distanceTo(pl.pos)));BANT.farT=d>60?BANT.farT+dt:0;if(BANT.farT>8){BANT.farT=0;scold('alone');}}
  // standing around while the objective waits
  if(!BANT.idleP||BANT.idleP.distanceTo(pl.pos)>3){BANT.idleP=pl.pos.clone();BANT.idleT=0;}else BANT.idleT+=dt;const o=lvObj();if(BANT.idleT>40&&o&&(o.type==='reach'||o.type==='plant'||o.type==='interact'||o.type==='pickup')){BANT.idleT=0;scold('idle');}
  // wasting ammunition
  BANT.winT+=dt;if(BANT.winT>20){const sh=stats.shots-BANT.shots0,ht=stats.hits-BANT.hits0;if(sh>=25&&ht/sh<.12)scold('ammo');BANT.winT=0;BANT.shots0=stats.shots;BANT.hits0=stats.hits;}}
{const _u2=upd13;upd13=function(dt){_u2(dt);try{updBanter(dt);}catch(_){}};}

/* ==== B15 GFX START: living battlefield — GPU smoke columns, embers, blast rings, debris, horizon artillery, flak, aircraft flyovers ==== */
// One instanced draw for all smoke (normal blend) and one for all glow (additive). Positions are animated in the
// vertex shader from a per-puff seed, so hundreds of puffs cost almost nothing on the CPU. Phone-friendly.
const GX={t:0,key:null,cols:[],debris:[],art:0,fly:0,flight:null,flakT:0};
const GX_PUFF=(()=>{const N=128,d=new Float32Array(N*N);let s=7;const r=()=>((s=Math.imul(s^s>>>15,2246822507)+0x9e3779b9|0)>>>0)/4294967296;
  const bl=[];for(let i=0;i<26;i++){const a=r()*6.283,q=Math.sqrt(r())*.24;bl.push([.5+Math.cos(a)*q,.5+Math.sin(a)*q*.9,.12+r()*.2]);}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N,v=y/N;let a=0;for(const b of bl){const dx=u-b[0],dy=v-b[1];a+=Math.exp(-(dx*dx+dy*dy)/(b[2]*b[2]*.5));}
    const e=Math.hypot(u-.5,v-.5)*2;const w=Math.max(0,1-e*e);d[y*N+x]=Math.min(1,a*.3)*w*w;}
  const px=new Uint8Array(N*N*4);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,a=d[i];const g=(d[Math.max(0,y-3)*N+Math.max(0,x-2)]-d[Math.min(N-1,y+3)*N+Math.min(N-1,x+2)]);
    px[i*4]=Math.max(0,Math.min(255,(.55+g*1.6+(a-.5)*.25)*255));px[i*4+1]=px[i*4];px[i*4+2]=px[i*4];px[i*4+3]=Math.max(0,Math.min(255,Math.pow(a,1.35)*255));}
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
        else if(k>4.5){c.y+=H*sin(age*3.1416);c.xz+=uWind*age*12.;}
        float size=W*mix(a2.w,1.,sqrt(age))*alive;
        vec4 mvPosition;
        if(k>3.5&&k<4.5){vec3 wp=c+vec3(position.x,0.,-position.y)*size;mvPosition=modelViewMatrix*vec4(wp,1.);}
        else{mvPosition=modelViewMatrix*vec4(c,1.);float ang=a0.w*6.283+uTime*.05*(fract(ph)-.5);vec2 p=position.xy;p=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*p;mvPosition.xy+=p*size;}
        gl_Position=projectionMatrix*mvPosition;vUv=uv;vA=age;vK=k;vDark=a2.z;vFog=-mvPosition.z;}`,
    fragmentShader:`uniform sampler2D uPuff;uniform vec3 uSun;uniform vec3 uAmb;uniform vec3 uFogC;uniform float uFogD;uniform vec3 uFire;
      varying vec2 vUv;varying float vA;varying float vK;varying float vDark;varying float vFog;
      void main(){vec4 t=texture2D(uPuff,vUv);float a;vec3 col;float ff=1.-exp(-uFogD*uFogD*vFog*vFog);
        #ifdef ADD
          if(vK<2.5){float tw=.55+.45*sin(vA*70.+vDark*40.);float r=length(vUv-.5)*2.;a=smoothstep(1.,.0,r)*(1.-vA)*tw;col=vec3(1.,.5,.16)*2.6;}
          else{float r=length(vUv-.5)*2.;float h=clamp(t.r*t.a*1.7+t.a*.35-r*.95+.12-vA*.45,0.,1.);a=smoothstep(.02,.4,h)*(1.-vA);col=mix(vec3(1.,.24,.04),vec3(1.,.80,.46),smoothstep(.3,.95,h))*mix(1.9,1.1,vA);}
          a*=1.-ff*.85;gl_FragColor=vec4(col,a);
        #else
          if(vK<1.5){float fade=smoothstep(0.,.08,vA)*(1.-smoothstep(.5,1.,vA));a=min(1.,t.a*1.25)*fade;
            float lit=mix(1.-vDark,1.,smoothstep(.25,1.,vA)*.45);vec3 base=mix(vec3(.045,.042,.04),vec3(.5,.5,.49),lit);
            col=base*(uAmb*1.15+uSun*(.2+.55*t.r));
            if(vK>.5)col+=uFire*smoothstep(.2,0.,vA)*3.*(.7+.3*sin(vA*90.+vDark*20.));}
          else if(vK>4.5){a=t.a*.2*sin(vA*3.1416);col=mix(uFogC,uAmb+uSun*.4,.3);}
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
function gxColumn(x,z,{H=55,W=11,n=26,period=18,dark=.75,fire=false}={}){const M=GX_SM,u=M.userData;const y=groundAt(x,z);
  for(let j=0;j<n&&u.res<u.N-60;j++){gxSet(M,u.res++,x+rnd(-2,2),y+.5,z+rnd(-2,2),j/n+rnd(0,.02),H*rnd(.85,1.1),W*rnd(.8,1.15),1/period,0,1,fire?1:0,dark,.32);}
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
function gxBlast(p,big){const lv=LV&&LV.def;const g=groundAt(p.x,p.z);const onG=p.y-g<2;const dustC=lv&&lv.snow?.2:/desert|101/.test(String(lv&&lv.env)+CUR)?.5:.72;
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
// merge an aircraft into one mesh per material (138 -> ~6 draw calls for a bomber), built once and shared
const GX_TPL={};
function gxPlaneTpl(kind){if(GX_TPL[kind])return GX_TPL[kind];const src=kind==='bomb'?mkBomber():mkFighter();src.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(src.matrixWorld).invert();const by=new Map();
  src.traverse(o=>{if(!o.isMesh)return;let g=o.geometry.clone();g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));if(g.index)g=g.toNonIndexed();
    for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);if(!g.attributes.normal)g.computeVertexNormals();if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
    const m=Array.isArray(o.material)?o.material[0]:o.material;const key=[m.type,m.color&&m.color.getHex(),m.map&&m.map.uuid,m.roughness,m.metalness,m.transparent,m.opacity,m.side,m.emissive&&m.emissive.getHex()].join('|');if(!by.has(key))by.set(key,{m,gs:[]});by.get(key).gs.push(g);});
  const T=new THREE.Group();for(const {m,gs} of by.values()){const g=BGU.mergeGeometries(gs,false);if(!g)continue;const me=new THREE.Mesh(g,m);me.castShadow=false;me.receiveShadow=false;T.add(me);}
  return GX_TPL[kind]=T;}
function gxFlight(){const kind=Math.random()<.6?'bomb':'fight';const cam=camera.position;const hd=rnd(0,6.283),dir=new V3(Math.cos(hd),0,Math.sin(hd)),side=new V3(-dir.z,0,dir.x);
  const off=rnd(-140,140),L=kind==='bomb'?1500:1000,alt=kind==='bomb'?rnd(230,320):rnd(45,85),sp=kind==='bomb'?rnd(70,82):rnd(125,145);
  const start=new V3(cam.x,0,cam.z).addScaledVector(side,off).addScaledVector(dir,-L/2);start.y=alt;const n=Math.min(S.quality==='low'?3:6,kind==='bomb'?(2+Math.random()*5|0):(2+Math.random()*2|0));const planes=[];
  const tpl=gxPlaneTpl(kind);for(let i=0;i<n;i++){const g=tpl.clone();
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
  if(/overcast|rain|snow|dawn|night/.test(ENV_CUR)||CUR===6||CUR===7){const nf=lowQ?8:18;for(let i=0;i<nf;i++){const x=c.x+rnd(-90,90),z=c.z+rnd(-90,90);gxSet(GX_SM,GX_SM.userData.res++,x,groundAt(x,z)+.8,z,Math.random(),1.5,rnd(20,32),1/rnd(30,45),0,1,5,0,.8);}}
  for(let i=0;i<nC;i++){const a=i/nC*6.283+rnd(-.35,.35),r=rnd(115,210);const fire=i%2===0;gxColumn(c.x+Math.cos(a)*r,c.z+Math.sin(a)*r,{H:rnd(60,90),W:rnd(18,26),n:lowQ?22:40,period:rnd(18,26),dark:fire?rnd(.8,.95):rnd(.45,.7),fire});}}
// wind sway for trees and bushes (vertex shader only)
const GX_WT={value:0};
{const _w0=weatherize;weatherize=function(root,url){const r=_w0(root,url);const u=String(url);if(/nature\//.test(u)&&!/rock/.test(u))root.traverse(o=>{if(!o.isMesh||!o.material)return;(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{if(m.userData.gxSway)return;m.userData.gxSway=1;
    const ob=m.onBeforeCompile;m.onBeforeCompile=function(sh,rr){if(ob)ob.call(this,sh,rr);sh.uniforms.uWT=GX_WT;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uWT;').replace('#include <begin_vertex>',`#include <begin_vertex>
      {float h=max(0.,position.y);vec3 wq=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
      #ifdef USE_INSTANCING
        wq+=instanceMatrix[3].xyz;
      #endif
      float sw=sin(uWT*1.1+wq.x*.13+wq.z*.09)+.45*sin(uWT*2.6+wq.z*.21+wq.x*.07);transformed.x+=sw*h*.016;transformed.z+=sw*h*.009;}`);};
    const ck=m.customProgramCacheKey;m.customProgramCacheKey=function(){return (ck?ck.call(this):'')+'|sway';};m.needsUpdate=true;});});return r;};}
function gxUpdate(dt){if(state==='air'||state==='menu'&&!LV){GX_SM.visible=GX_AM.visible=false;return;}GX_SM.visible=GX_AM.visible=true;
  const key=(typeof CUR==='number'?CUR:0)+':'+(LV?LV.def&&LV.def.title:'-')+':'+ENV_CUR;if(key!==GX.key){GX.key=key;gxLevelSetup();}
  const live=state==='play'||state==='cine';if(live)GX.t+=dt;GX_WT.value=GX.t;
  for(const M of[GX_SM,GX_AM]){const u=M.material.uniforms;u.uTime.value=GX.t;if(M.userData.dirty){M.userData.A.forEach(a=>a.needsUpdate=true);M.userData.dirty=false;}
    if(scene.fog){u.uFogC.value.copy(scene.fog.color);u.uFogD.value=scene.fog.density;}u.uSun.value.copy(sun.color).multiplyScalar(Math.min(1.6,sun.intensity*.32));u.uAmb.value.copy(hemi.color).multiplyScalar(hemi.intensity*.28);}
  if(!live)return;gxUpdDebris(dt);gxUpdFlight(dt);if(!GX.outdoor)return;
  // horizon artillery: flash, rolling dust cloud, delayed rumble
  GX.art-=dt;if(GX.art<=0){GX.art=rnd(4,11);const a=rnd(0,6.283),r=rnd(170,320),c=camera.position;const x=c.x+Math.cos(a)*r,z=c.z+Math.sin(a)*r,y=groundAt(x,z);
    gxBurst(GX_AM,x,y+4,z,0,rnd(26,40),.4,3,0,.3);for(let i=0;i<5;i++)gxBurst(GX_SM,x+rnd(-5,5),y+1,z+rnd(-5,5),rnd(16,30),rnd(12,20),rnd(8,13),0,.6,.25,i*.12);
    const d=Math.hypot(x-c.x,z-c.z);at(new V3(x,y,z),()=>SND.boom(d*1.3));}
  if(!GX.flight){GX.fly-=dt;if(GX.fly<=0){GX.fly=rnd(35,70);try{gxFlight();}catch(e){GX.flight=null;}}}}
{const _ug0=updGfx;updGfx=function(dt){_ug0(dt);try{gxUpdate(dt);}catch(e){}};}
window.__gx={GX,gxFlight,gxUpdFlight,gxBlast};
/* ==== B15 GFX END */

/* ==== B16 ANIM START: gun look + feel, soldier reactions, tanks, weather, trees, night flares, searchlights, cutscene camera ==== */
// ---------- 1. weapon materials (viewmodel only): varnished wood, worn steel edges ----------
function gunMat(m){if(!m||m.userData.gunUp)return m;const n=m.name||'';let out=m;
  if(/walnut|wood|stock/i.test(n)){out=new THREE.MeshPhysicalMaterial({name:n,map:m.map,normalMap:m.normalMap,color:m.color,roughness:Math.max(.5,m.roughness*.85),metalness:0,clearcoat:.22,clearcoatRoughness:.45,envMapIntensity:m.envMapIntensity??.7});}
  else if(/steel|parker|blued|metal/i.test(n)){out=m;out.roughness=Math.max(.38,out.roughness*.92);
    out.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      {float fr=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.4);reflectedLight.directSpecular+=vec3(.5,.49,.46)*fr*.12;}`);};out.customProgramCacheKey=()=>'gunsteel';}
  else if(/bakelite|grip|check/i.test(n)){out.roughness=.45;}
  out.fog=false;out.userData.gunUp=1;return out;}
// viewmodel lights follow the level's sun; a cool rim light shapes the gun; a flash light lights hands and gun when firing
const VML={hemi:null,key:null,rim:new THREE.DirectionalLight(0xcfe0ff,1.4),flash:new THREE.PointLight(0xffb060,0,2.2,2)};
VML.rim.position.set(1.4,.9,-2.4);vmScene.add(VML.rim);VML.flash.position.set(.06,-.03,-.6);vmScene.add(VML.flash);
vmScene.children.forEach(o=>{if(o.isHemisphereLight)VML.hemi=o;else if(o.isDirectionalLight&&o!==VML.rim)VML.key=o;});
function updVML(){if(vmScene.environment!==scene.environment)vmScene.environment=scene.environment;const e=ENV[ENV_CUR]||{};const night=!!e.night;
  if(VML.key){VML.key.color.copy(sun.color).lerp(new THREE.Color(0xffd2a8),.35);VML.key.intensity=clamp(sun.intensity*.68,night?.5:.9,3.4);}
  if(VML.hemi){VML.hemi.color.copy(hemi.color);VML.hemi.groundColor.copy(hemi.groundColor);VML.hemi.intensity=hemi.intensity*(night?.8:1);}
  VML.rim.intensity=night?.45:e.inside?.3:1.4;VML.flash.intensity=muzzleLight.intensity*.05;}
// ---------- 2. gun animation: spring recoil, staged reload, bolt / pump cycle, sprint figure-8, breathing, idle inspect ----------
const VMA={pz:0,pzv:0,rx:0,rxv:0,rz:0,rzv:0,lh:new V3(),rh:new V3(),idle:0,insp:-1,bolt:-1,pump:-1,last:-9,burst:0,smT:0};
function vmShot(w){const c=w.cls;const heavy=c==='bolt'||c==='shotgun'||c==='lmg';VMA.pzv+=heavy?1.25:c==='pistol'?.7:.8;VMA.rxv+=heavy?2.4:c==='pistol'?1.9:1.1;VMA.rzv+=rnd(-.7,.7);
  if(c==='bolt')VMA.bolt=0;if(c==='shotgun')VMA.pump=0;VMA.idle=0;VMA.insp=-1;VMA.burst=time-VMA.last<.35?VMA.burst+1:1;VMA.last=time;}
const bump=(k,c,w)=>Math.max(0,1-Math.abs(k-c)/w);const sst=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function vmAnim(dt,w){const o={x:0,y:0,z:0,rx:0,ry:0,rz:0};VMA.lh.set(0,0,0);VMA.rh.set(0,0,0);const d=Math.min(dt,.033);
  // springs (stiff, slightly under-damped so the gun kicks and settles)
  VMA.pzv+=(-210*VMA.pz-17*VMA.pzv)*d;VMA.pz+=VMA.pzv*d;VMA.rxv+=(-190*VMA.rx-15*VMA.rxv)*d;VMA.rx+=VMA.rxv*d;VMA.rzv+=(-150*VMA.rz-13*VMA.rzv)*d;VMA.rz+=VMA.rzv*d;
  o.z+=VMA.pz*.075;o.rx+=VMA.rx*.075;o.rz+=VMA.rz*.06;
  const pist=w.cls==='pistol';
  if(pl.reload>0){const k=clamp(1-pl.reload/w.rl,0,1);const tilt=sst(0,.16,k)*(1-sst(.84,1,k));
    o.rz+=tilt*(pist?.3:.45);o.rx-=tilt*.1;o.y-=tilt*.015;o.x-=tilt*.03;
    o.y-=bump(k,.24,.07)*.03;o.rx-=bump(k,.24,.07)*.12;                     // mag out
    const hand=sst(.24,.36,k)*(1-sst(.52,.66,k));VMA.lh.set(-.04*hand,-.26*hand,.14*hand); // hand to belt and back
    o.y+=bump(k,.66,.05)*.04;o.rx+=bump(k,.66,.05)*.16;                      // slap new mag in
    if(!pist){const ch=bump(k,.8,.07);o.rz-=ch*.28;o.z+=ch*.05;VMA.rh.set(.03*ch,.05*ch,.08*ch);} // charging handle / bolt
    else{o.rx+=bump(k,.82,.05)*.12;}}
  if(VMA.bolt>=0){VMA.bolt+=dt;const b=VMA.bolt,env=sst(.12,.28,b)*(1-sst(.72,.9,b));o.rz+=env*.32;o.ry-=env*.12;o.y-=env*.02;
    const pull=Math.sin(clamp((b-.3)/.38,0,1)*Math.PI);VMA.rh.set(.05*env,.07*env,.03*env+.12*pull);o.z+=pull*.015;if(b>.95)VMA.bolt=-1;}
  if(VMA.pump>=0){VMA.pump+=dt;const p=VMA.pump,s=Math.sin(clamp((p-.12)/.42,0,1)*Math.PI);VMA.lh.z+=.13*s;o.z+=s*.02;o.rx+=s*.05;if(p>.6)VMA.pump=-1;}
  const spd=Math.hypot(pl.vel.x,pl.vel.z);
  if(pl.sprint){o.x+=Math.sin(pl.bob)*.035;o.y+=Math.sin(pl.bob*2)*.022;o.rz+=Math.sin(pl.bob)*.09;o.ry+=Math.cos(pl.bob)*.04;}
  const br=Math.sin(time*1.5)*(1-pl.ads*.8);o.y+=br*.0035;o.rx+=br*.006;
  o.y-=Math.sin((pl.land||0)*Math.PI)*.06;
  // idle inspect after ~9 s standing still
  const busy=spd>.4||pl.ads>.1||pl.reload>0||pl.switchT>0||pl.fireCool>0||pl.melee>0||state!=='play';
  if(busy){VMA.idle=0;if(VMA.insp>=0&&VMA.insp<3)VMA.insp=-1;}else{VMA.idle+=dt;if(VMA.idle>9&&VMA.insp<0)VMA.insp=0;}
  if(VMA.insp>=0){VMA.insp+=dt;const u=VMA.insp/3.2,env=sst(0,.18,u)*(1-sst(.82,1,u));o.ry+=env*(-.85+.45*Math.sin(u*Math.PI*2));o.rz+=env*.5;o.rx+=env*.12;o.x-=env*.07;o.y+=env*.05;o.z+=env*.06;
    if(u>=1){VMA.insp=-1;VMA.idle=0;}}
  // barrel smoke curls out after a burst
  const since=time-VMA.last;if(VMA.burst>=4&&since>.1&&since<1.7){VMA.smT-=dt;if(VMA.smT<=0){VMA.smT=.07;const g=pl.vm[pl.cur];if(g&&g.userData.muz&&VM.visible){const mw=new V3();g.userData.muz.getWorldPosition(mw);mw.applyMatrix4(camera.matrixWorld);emit('msmoke',mw,1);}}}
  vmExtra(dt,o);mvVM(dt,o);return o;}
// ---------- 3. soldiers: physical stagger when hit, dive away from grenades ----------
const _yAx=new V3(0,1,0);
function unitTilt(u,dir,th){const yaw=u.g?u.g.rotation.y:0;const l=dir.clone().applyAxisAngle(_yAx,-yaw);u.s.rig.rotation.x=th*l.z;u.s.rig.rotation.z=-th*l.x;}
function updSoldierFx(dt){const units=[];for(const e of enemies)units.push(e);if(typeof allies!=='undefined')for(const a of allies)units.push(a);
  for(const n of nades){if(n.fuse>2.2||n.v.length()>4||n._dv)continue;n._dv=1;const p=n.m.position;
    for(const u of units){if(!u.alive||!u.s||!u.s.full||u._dv!==undefined||!u.pos)continue;const dx=u.pos.x-p.x,dz=u.pos.z-p.z,d=Math.hypot(dx,dz);if(d>7)continue;
      u._dv=0;u._dd=new V3(dx,0,dz).normalize();if(d<.01)u._dd.set(1,0,0);if(typeof u.cool==='number')u.cool+=2.5;}}
  for(const u of units){if(!u.s||!u.s.rig)continue;if(!u.alive){u._dv=undefined;u._stg=0;u._hp0=undefined;continue;}if(!u.s.full)continue;
    if(u._hp0!==undefined&&u.hp<u._hp0-.5&&u._dv===undefined){u._stg=1;u._sd=new V3(u.pos.x-pl.pos.x,0,u.pos.z-pl.pos.z).normalize();u._big=(u._hp0-u.hp)>40;}u._hp0=u.hp;
    if(u._dv!==undefined){u._dv+=dt;const t=u._dv;if(t<.5){u.pos.addScaledVector(u._dd,7.5*dt*(1-t/.5));u.pos.y=groundAt(u.pos.x,u.pos.z);}
      const th=t<.35?1.45*sst(0,.35,t):t<1.7?1.45:1.45*(1-sst(1.7,2.3,t));unitTilt(u,u._dd,th);u.s.rig.position.y=-.18*Math.min(1,th);
      if(t>2.3){u._dv=undefined;u.s.rig.rotation.x=u.s.rig.rotation.z=0;u.s.rig.position.y=0;}continue;}
    if(u._stg>0){u._stg=Math.max(0,u._stg-dt*(u._big?1.6:3.2));const k=1-u._stg;const th=Math.sin(k*Math.PI)*(u._big?.42:.26);unitTilt(u,u._sd,th);
      if(k<.35)u.pos.addScaledVector(u._sd,(u._big?2.6:1.2)*dt);if(u._stg===0){u.s.rig.rotation.x=u.s.rig.rotation.z=0;}}}}
// ---------- 5. tanks: scrolling tracks, dust trail, main-gun recoil + blast ----------
function tankInit(T){T._b16=1;T._trk=[];const tr=AS.node?AS.node(T.g,'Tracks'):null;
  if(tr)tr.traverse(o=>{if(o.isMesh&&o.material&&o.material.map){o.material=o.material.clone();o.material.map=o.material.map.clone();o.material.map.wrapS=o.material.map.wrapT=THREE.RepeatWrapping;o.material.map.needsUpdate=true;
    const g=o.geometry,p=g.attributes.position,uv=g.attributes.uv;let ax='y';if(p&&uv){let su=0,sv=0,sx=0,mu=0,mv=0,mz=0;const n=p.count;for(let i=0;i<n;i++){mz+=p.getZ(i);mu+=uv.getX(i);mv+=uv.getY(i);}mz/=n;mu/=n;mv/=n;
      let cu=0,cv=0;for(let i=0;i<n;i++){const dz=p.getZ(i)-mz;cu+=dz*(uv.getX(i)-mu);cv+=dz*(uv.getY(i)-mv);su+=(uv.getX(i)-mu)**2;sv+=(uv.getY(i)-mv)**2;sx+=dz*dz;}ax=Math.abs(cu)/Math.sqrt(su*sx+1e-9)>Math.abs(cv)/Math.sqrt(sv*sx+1e-9)?'x':'y';}
    T._trk.push({m:o.material.map,ax});}});
  if(T.gun)T._gz=T.gun.position.z;T._rec=0;T._dust=0;T._lp=T.g.position.clone();}
function tankFireFx(T,from){T._rec=1;const g=groundAt(from.x,from.z);const snow=LV&&LV.def&&LV.def.snow;
  gxBurst(GX_AM,from.x,from.y,from.z,0,rnd(4,5.5),.14,3,0,.35);gxBurst(GX_SM,from.x,g+.1,from.z,0,14,.8,4,0,.15);
  for(let i=0;i<6;i++)gxBurst(GX_SM,from.x+rnd(-2,2),g+.4,from.z+rnd(-2,2),rnd(1.5,3),rnd(3,5),rnd(2.5,4),0,snow?.15:.78,.3,i*.04);
  const d=from.distanceTo(camera.position);if(d<45&&state==='play')shake=Math.max(shake,clamp(1-d/45,0,1)*.9);}
function b16TankFx(dt){if(!LV||!LV.tanks)return;for(const T of LV.tanks){if(!T.g)continue;if(!T._b16)tankInit(T);const gp=T.g.position;
    const mv=Math.hypot(gp.x-T._lp.x,gp.z-T._lp.z)/Math.max(dt,1e-4);T._lp.copy(gp);
    if(T.alive&&mv>.15){for(const t of T._trk){t.m.offset[t.ax]+=dt*mv*.12;}
      T._dust-=dt;if(T._dust<=0&&!(ENV[ENV_CUR]||{}).inside){T._dust=.14;const ry=T.g.rotation.y,bx=-Math.sin(ry)*2.6,bz=-Math.cos(ry)*2.6,sx=Math.cos(ry)*1.5,sz=-Math.sin(ry)*1.5;const snow=LV.def&&LV.def.snow;
        for(const s of[-1,1]){const x=gp.x+bx+sx*s,z=gp.z+bz+sz*s;gxBurst(GX_SM,x,groundAt(x,z)+.2,z,rnd(1,2.2),rnd(2.2,3.6),rnd(2.2,3.4),0,snow?.1:.5,.35);}}}
    if(T.gun&&T._gz!==undefined){if(T._rec>0){T._rec=Math.max(0,T._rec-dt*1.3);}const r=T._rec;T.gun.position.z=T._gz-.6*Math.min(1,(1-r)*14)*r;}}}
// ---------- 7. weather: GPU rain streaks + ground splashes, snow with gusts, low fog banks ----------
function wxMat(kind){return new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uTime:{value:0},uCam:{value:new V3()},uWind:{value:new THREE.Vector2(.15,.05)},uGust:{value:0},uCol:{value:new THREE.Color(kind==='rain'?0xb8c2cc:0xffffff)}},
  defines:kind==='rain'?{RAIN:''}:{},
  vertexShader:`attribute vec4 aS;uniform float uTime;uniform vec3 uCam;uniform vec2 uWind;uniform float uGust;varying vec2 vUv;varying float vF;
    void main(){const vec3 B=vec3(36.,26.,36.);
      #ifdef RAIN
        float sp=21.+aS.w*7.;vec3 vd=normalize(vec3(uWind.x*.25,-1.,uWind.y*.25));
      #else
        float sp=1.2+aS.w*.7;vec3 vd=vec3(0.,-1.,0.);
      #endif
      vec3 p;p.x=uCam.x+(fract(aS.x-uCam.x/B.x)-.5)*B.x;p.z=uCam.z+(fract(aS.z-uCam.z/B.z)-.5)*B.z;p.y=uCam.y-9.+fract(aS.y-uTime*sp/B.y)*B.y;
      #ifndef RAIN
        p.x+=sin(uTime*.7+aS.w*40.)*.6+uGust*(.5+aS.w)*sin(uTime*.25+aS.y*6.)*1.8;p.z+=cos(uTime*.55+aS.x*30.)*.5+uGust*.6*cos(uTime*.31+aS.w*9.);
      #endif
      vec3 toC=normalize(cameraPosition-p);
      #ifdef RAIN
        vec3 side=normalize(cross(vd,toC))*.011;vec3 wp=p+side*position.x*2.+vd*position.y*(.55+aS.w*.35);
      #else
        vec3 r=normalize(cross(vec3(0.,1.,0.),toC));vec3 u=cross(toC,r);float s=.045+aS.w*.05;vec3 wp=p+(r*position.x+u*position.y)*s;
      #endif
      vec4 mv=viewMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mv;vUv=uv;vF=clamp(1.-length(p-uCam)/18.,0.,1.);}`,
  fragmentShader:`uniform vec3 uCol;varying vec2 vUv;varying float vF;void main(){
    #ifdef RAIN
      float a=(1.-abs(vUv.x-.5)*2.)*smoothstep(0.,.3,vUv.y)*smoothstep(1.,.6,vUv.y)*.3*vF;
    #else
      float a=smoothstep(.5,.1,length(vUv-.5))*.85*vF;
    #endif
    gl_FragColor=vec4(uCol,a);
    #include <colorspace_fragment>
  }`});}
{const _sw0=setWeather;setWeather=function(kind){if(WX){scene.remove(WX.pts);WX=null;}if(!kind)return;const n=kind==='rain'?(isTouch?2200:5000):(isTouch?1800:4000);
  const pg=new THREE.PlaneGeometry(1,1);const g=new THREE.InstancedBufferGeometry();g.index=pg.index;g.setAttribute('position',pg.attributes.position);g.setAttribute('uv',pg.attributes.uv);
  const a=new Float32Array(n*4);for(let i=0;i<n*4;i++)a[i]=Math.random();g.setAttribute('aS',new THREE.InstancedBufferAttribute(a,4));g.instanceCount=n;
  const pts=new THREE.Mesh(g,wxMat(kind));pts.frustumCulled=false;pts.renderOrder=4;scene.add(pts);WX={pts,kind,n,gust:0,gT:rnd(4,9),gv:0};};}
{const _uw0=updWeather;updWeather=function(dt){if(!WX)return;WX.pts.visible=!(CUR===10&&camera.position.z<-47&&Math.abs(camera.position.x)<52)&&!(ENV[ENV_CUR]||{}).inside;
  const u=WX.pts.material.uniforms;u.uTime.value=time;u.uCam.value.copy(camera.position);
  if(WX.kind==='snow'){WX.gT-=dt;if(WX.gT<=0){WX.gT=rnd(6,13);WX.gv=rnd(1.5,3);
      if(state==='play')for(let i=0;i<5;i++){const a=rnd(0,6.28),r=rnd(4,14),x=camera.position.x+Math.cos(a)*r,z=camera.position.z+Math.sin(a)*r;gxBurst(GX_SM,x,groundAt(x,z)+.2,z,rnd(.5,1.2),rnd(3,5.5),rnd(1.8,2.8),0,0,.4,i*.15);}}
    WX.gv=Math.max(0,WX.gv-dt*.9);WX.gust+=(WX.gv-WX.gust)*Math.min(1,dt*2);u.uGust.value=WX.gust;}
  else if(state==='play'){WX.spl=(WX.spl||0)+dt*(isTouch?28:45);while(WX.spl>=1){WX.spl--;const a=rnd(0,6.28),r=Math.sqrt(Math.random())*11,x=camera.position.x+Math.cos(a)*r,z=camera.position.z+Math.sin(a)*r;
      gxBurst(GX_SM,x,groundAt(x,z)+.03,z,0,rnd(.25,.5),.3,4,0,.15);}}};}
// ---------- 9. night: parachute flares and sweeping searchlights ----------
const NX={beams:[],flare:null,light:null,ft:0};
function beamMesh(){const g=new THREE.ConeGeometry(7,420,18,1,true);g.translate(0,-210,0);g.rotateX(-Math.PI/2);
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{uK:{value:1}},
    vertexShader:`varying float vY;varying float vE;void main(){vY=clamp(position.z/420.,0.,1.);vec3 n=normalMatrix*normal;float ln=length(n);vec4 mv=modelViewMatrix*vec4(position,1.);float lv=length(mv.xyz);vE=(ln>1e-4&&lv>1e-4)?abs(dot(n/ln,-mv.xyz/lv)):0.;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform float uK;varying float vY;varying float vE;void main(){float a=pow(max(1.-vY,0.),1.6)*pow(clamp(vE,0.,1.),1.5)*.22*uK;gl_FragColor=vec4(vec3(.85,.9,1.)*clamp(a,0.,1.),1.);}`});
  const me=new THREE.Mesh(g,m);me.frustumCulled=false;me.renderOrder=3;return me;}
function nightSetup(){for(const b of NX.beams)scene.remove(b.m);NX.beams=[];if(NX.light){scene.remove(NX.light);NX.light=null;}if(NX.flare){scene.remove(NX.flare.s);NX.flare=null;}
  const e=ENV[ENV_CUR];if(!e||!e.night||e.inside)return;const c=camera.position;const nb=S.quality==='low'?1:3;
  for(let i=0;i<nb;i++){const a=rnd(0,6.28),r=rnd(150,240);const m=beamMesh();const x=c.x+Math.cos(a)*r,z=c.z+Math.sin(a)*r;m.position.set(x,groundAt(x,z)+2,z);scene.add(m);NX.beams.push({m,ph:rnd(0,6.28),sp:rnd(.08,.16),yaw:Math.atan2(-Math.cos(a),-Math.sin(a))+rnd(-.5,.5)});}
  if(S.quality!=='low'){NX.light=new THREE.PointLight(0xfff0d0,0,160,1.4);scene.add(NX.light);}NX.ft=rnd(4,10);}
function updNight(dt){for(const b of NX.beams){b.ph+=dt*b.sp;b.m.rotation.set(0,0,0);b.m.rotateY(b.yaw+Math.sin(b.ph)*.7);b.m.rotateX(-(.75+Math.sin(b.ph*1.7)*.22));}
  const e=ENV[ENV_CUR];if(!e||!e.night||e.inside)return;
  if(!NX.flare){NX.ft-=dt;if(NX.ft<=0&&state==='play'){const a=rnd(0,6.28),r=rnd(35,85);const x=pl.pos.x+Math.cos(a)*r,z=pl.pos.z+Math.sin(a)*r;
      if(!NX.tex)NX.tex=radTex([[0,'rgba(255,255,255,1)'],[.12,'rgba(255,250,235,.95)'],[.35,'rgba(255,225,180,.35)'],[1,'rgba(255,200,150,0)']]);const s=new THREE.Sprite(new THREE.SpriteMaterial({map:NX.tex,color:0xffffff,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));s.scale.setScalar(7);s.position.set(x,groundAt(x,z)+70,z);scene.add(s);NX.flare={s,t:0,dur:rnd(20,26)};}}
  else{const F=NX.flare;F.t+=dt;const p=F.s.position;p.y-=dt*2.1;p.x+=Math.sin(F.t*.6)*dt*1.2;p.z+=Math.cos(F.t*.45)*dt*.9;const fl=.85+Math.random()*.3;const life=sst(0,.8,F.t)*(1-sst(F.dur-2,F.dur,F.t));
    F.s.material.opacity=life;F.s.scale.setScalar(7*fl);if(NX.light){NX.light.position.copy(p);NX.light.intensity=life*fl*650;}
    if(Math.random()<dt*6)gxBurst(GX_SM,p.x,p.y+.5,p.z,rnd(2,4),rnd(1.2,2),rnd(4,6),0,.1,.3);
    if(F.t>F.dur||p.y<groundAt(p.x,p.z)+3){scene.remove(F.s);if(NX.light)NX.light.intensity=0;NX.flare=null;NX.ft=rnd(14,28);}}}
// ---------- 10. cutscene camera: handheld drift and a slow push-in ----------
function updCineCam(){if(state!=='cine'||!cine)return;const t=time;const sh=cine.shots&&cine.shots[cine.i];const k=sh?clamp(cine.t/sh.dur,0,1):0;
  const f=new V3();camera.getWorldDirection(f);camera.position.addScaledVector(f,k*.7);
  camera.position.x+=Math.sin(t*.9)*.03+Math.sin(t*2.3)*.01;camera.position.y+=Math.sin(t*1.1+1)*.025;camera.rotation.z+=Math.sin(t*.7)*.006;camera.rotation.x+=Math.sin(t*1.3+2)*.004;}
// ---------- 6. richer bullet impacts on top of the surface-matched ones ----------
{const _im0=impact;impact=function(p,terr,water,n,obj){_im0(p,terr,water,n,obj);try{if(water)return;const d=p.distanceTo(camera.position);if(d>60)return;const snow=LV&&LV.def&&LV.def.snow;const s=terr?(snow?'snow':'dirt'):surfOf(obj);
  if(s==='metal'){for(let i=0;i<5;i++)gxBurst(GX_AM,p.x,p.y,p.z,rnd(.6,1.6),rnd(.06,.1),rnd(.2,.4),2,Math.random(),.6);gxBurst(GX_AM,p.x,p.y,p.z,0,.7,.08,3,0,.4);}
  else if(s!=='leaf')gxBurst(GX_SM,p.x,p.y,p.z,rnd(.5,1),rnd(.8,1.5),rnd(.9,1.5),0,s==='snow'?0:s==='wood'?.45:s==='dirt'?.6:.35,.3);}catch(e){}};}
// ---------- per-frame driver ----------
let NX_KEY=null;
{const _ug1=updGfx;updGfx=function(dt){_ug1(dt);try{const k=GX.key;if(k!==NX_KEY){NX_KEY=k;nightSetup();}updVML();if(state==='play'||state==='cine'){updSoldierFx(dt);b16TankFx(dt);updNight(dt);}updCineCam();}catch(e){if(!updGfx._w){updGfx._w=1;console.warn('B16',e);}}};}
window.__b16={VMA,vmShot,NX,nightSetup,tankFireFx};
/* ==== B16 ANIM END */

/* ==== B17 START: faces, hedgerows, FP legs, throw/knife/switch, foot IK, slope deaths, dogfights, damage screen, destruction, water ==== */
// ---------- 2. soldier skin: less pink, a little grime ----------
{const _w1=weatherize;weatherize=function(root,url){const r=_w1(root,url);const u=String(url);if(/us_soldier|axis_soldier|mg_gunner|chars\//.test(u))root.traverse(o=>{if(!o.isMesh||!o.material)return;(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{
    if(!/skin/i.test(m.name||'')||/_B$/.test(m.name)||m.userData.skinUp)return;m.userData.skinUp=1;m.color.multiply(new THREE.Color(.86,.75,.66));m.roughness=Math.max(m.roughness,.6);
    const ob=m.onBeforeCompile;m.onBeforeCompile=function(sh,rr){if(ob)ob.call(this,sh,rr);
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSkW;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvSkW=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vSkW;').replace('#include <color_fragment>',`#include <color_fragment>
        {float g=fract(sin(dot(floor(vSkW*38.),vec3(12.9898,78.233,37.719)))*43758.5453);float g2=sin(vSkW.x*23.+vSkW.y*31.+vSkW.z*17.)*.5+.5;diffuseColor.rgb*=mix(1.,.78,smoothstep(.55,1.,g2)*.6)*(.94+g*.08);}`);};
    const ck=m.customProgramCacheKey;m.customProgramCacheKey=function(){return (ck?ck.call(this):'')+'|skin';};m.needsUpdate=true;});});return r;};}
// ---------- 4. hedgerow clumps: several leafy lumps with dark undersides instead of one ball ----------
let HEDGE_LUMP=null;
function hedgeLump(){if(HEDGE_LUMP)return HEDGE_LUMP;if(!window.__oldTrees)return HEDGE_LUMP={g:foliageCards(2.5,-.82,.95,3,0),m:foliageMat('bush')};const parts=[];for(let i=0;i<5;i++){const sg=new THREE.IcosahedronGeometry(rnd(.42,.62),1);sg.translate(rnd(-.45,.45),rnd(-.25,.45),rnd(-.35,.35));parts.push(lumpy(sg,.35,71+i));}
  let g=mergeGeometries(parts.map(x=>x.index?x.toNonIndexed():x),false);g.computeVertexNormals();
  g=tint(g,(v,c)=>{const n=Math.sin(v.x*7.1+v.y*5.3+v.z*6.7)*.5+.5;const ao=clamp((v.y+.55)/1.1,0,1);c.setRGB((.07+n*.05)*(.5+ao*.7),(.12+n*.07)*(.5+ao*.7),(.05+n*.03)*(.5+ao*.6));});
  return HEDGE_LUMP={g,m:new THREE.MeshStandardMaterial({vertexColors:true,roughness:1})};}
// ---------- 5/6. first-person legs, grenade throw arm, knife melee, weapon switch ----------
const FPL=(()=>{const g=new THREE.Group();const tr=new THREE.MeshStandardMaterial({color:0x585440,roughness:1}),bt=new THREE.MeshStandardMaterial({color:0x2b2118,roughness:.85});
  const legs=[];for(const s of[-1,1]){const hip=new THREE.Group();hip.position.set(s*.13,.9,-.2);const th=new THREE.Mesh(new THREE.CapsuleGeometry(.082,.34,4,10),tr);th.position.y=-.24;hip.add(th);
    const knee=new THREE.Group();knee.position.y=-.47;hip.add(knee);const sh=new THREE.Mesh(new THREE.CapsuleGeometry(.066,.32,4,10),tr);sh.position.y=-.22;knee.add(sh);
    const boot=new THREE.Mesh(new THREE.BoxGeometry(.11,.11,.27),bt);boot.position.set(0,-.46,-.05);knee.add(boot);g.add(hip);legs.push({hip,knee,s});}
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});g.visible=false;scene.add(g);return {g,legs,tr};})();
function updFPLegs(dt){const on=state==='play'&&!TP&&pl.alive&&VM.visible&&pl.stance!==2&&pl.pitch<-.42;FPL.g.visible=on;if(!on)return;
  FPL.tr.color.setHex(typeof isInd==='function'&&isInd()?0x7c6a48:LV&&LV.def&&LV.def.snow?0x6a6a62:0x585440);
  FPL.g.position.set(pl.pos.x,pl.pos.y+(pl.stance===1?-.35:0),pl.pos.z);FPL.g.rotation.y=pl.yaw;const sp=Math.hypot(pl.vel.x,pl.vel.z);const sw=Math.min(1,sp/4)*(pl.sprint?.75:.45);
  for(const L of FPL.legs){const ph=Math.sin(pl.bob+(L.s>0?Math.PI:0));L.hip.rotation.x=.32+ph*sw+(pl.stance===1?.95:0);L.knee.rotation.x=-.42-Math.max(0,-ph)*sw*1.3-(pl.stance===1?1.3:0);}}
const KNIFE=(()=>{const g=new THREE.Group();const bl=new THREE.Mesh(new THREE.BoxGeometry(.014,.04,.27),new THREE.MeshStandardMaterial({color:0x9ea2a4,roughness:.25,metalness:.9}));bl.position.z=-.13;
  const hd=new THREE.Mesh(new THREE.BoxGeometry(.026,.032,.1),new THREE.MeshStandardMaterial({color:0x3a2a1c,roughness:.8}));g.add(bl,hd);g.traverse(o=>{if(o.isMesh){o.renderOrder=10;o.material.fog=false;}});g.visible=false;vmScene.add(g);return g;})();
VMA.kn=null;VMA.thr=-1;VMA.nd=null;
function vmExtra(dt,o){ // called from vmAnim; adds throw / knife / switch motion
  if(VMA.nd!==null&&pl.nades<VMA.nd)VMA.thr=0;VMA.nd=pl.nades;
  if(VMA.thr>=0){VMA.thr+=dt;const t=VMA.thr,wind=sst(0,.22,t)*(1-sst(.22,.34,t)),fling=sst(.22,.36,t)*(1-sst(.45,.7,t));
    o.y-=(wind+fling)*.12;o.rz-=(wind+fling)*.35;o.x+=(wind+fling)*.05;VMA.lh.add(new V3(-.05*wind+.02*fling,.18*wind+.28*fling,.22*wind-.5*fling));if(t>.75)VMA.thr=-1;}
  if(pl.melee>0){const k=1-pl.melee/.45,wind=sst(0,.3,k)*(1-sst(.3,.45,k)),hit=sst(.3,.48,k)*(1-sst(.6,1,k));
    o.x+=(wind+hit)*.1;o.y-=(wind+hit)*.13;o.rz-=(wind+hit)*.45;
    const p=new V3(.16,-.3,-.52).lerp(new V3(.26,-.2,-.46),wind).lerp(new V3(-.1,-.1,-.78),hit);VMA.kn=p;KNIFE.visible=true;KNIFE.position.copy(p);KNIFE.rotation.set(-.2-hit*.5,.6-hit*1.4+wind*.5,-.3+hit*.6);}
  else{VMA.kn=null;KNIFE.visible=false;}
  if(pl.switchT>0){const t=1-pl.switchT/.45;const down=t<.49?sst(0,.49,t):1-sst(.49,1,t);const over=t>.49?bump(t,.88,.12)*.4:0;o.y-=down*.32-over*.02;o.rx-=down*.75-over*.08;o.rz+=down*(t<.49?.45:-.3);}}
// ---------- 7/8. dead bodies settle onto the slope; living soldiers plant their feet ----------
const _ikU=new V3(0,1,0);
function slopeN(x,z){const e=.6;return new V3(groundAt(x-e,z)-groundAt(x+e,z),2*e,groundAt(x,z-e)-groundAt(x,z+e)).normalize();}
function footIK(u){const s=u.s;if(!s._ik){const r=s.rig;s._ik={lu:r.getObjectByName('LeftUpLeg'),ll:r.getObjectByName('LeftLeg'),lf:r.getObjectByName('LeftFoot'),ru:r.getObjectByName('RightUpLeg'),rl:r.getObjectByName('RightLeg'),rf:r.getObjectByName('RightFoot'),y:0};}
  const K=s._ik;if(!K.lf||!K.rf)return;s.rig.position.y=0;K.y=0;s.rig.updateMatrixWorld(true);
  const gc=groundAt(u.pos.x,u.pos.z);const FL=K.lf.getWorldPosition(new V3()),FR=K.rf.getWorldPosition(new V3());
  const oL=clamp(groundAt(FL.x,FL.z)-gc,-.45,.45),oR=clamp(groundAt(FR.x,FR.z)-gc,-.45,.45);if(Math.abs(oL)<.03&&Math.abs(oR)<.03)return;
  const d=Math.min(0,oL,oR);const ws=s.rig.parent?s.rig.parent.getWorldScale(new V3()).y:1;K.y=d/ws;s.rig.position.y=K.y;s.rig.updateMatrixWorld(true);
  const fw=new V3(Math.sin(u.g?u.g.rotation.y:0),0,Math.cos(u.g?u.g.rotation.y:0));
  const tL=K.lf.getWorldPosition(new V3()).addScaledVector(_ikU,oL-d),tR=K.rf.getWorldPosition(new V3()).addScaledVector(_ikU,oR-d);
  if(oL-d>.02)ik2(K.lu,K.ll,K.lf,tL,fw.clone());if(oR-d>.02)ik2(K.ru,K.rl,K.rf,tR,fw.clone());}
function updBodies(dt){const units=[...enemies];if(typeof allies!=='undefined')units.push(...allies);const c=camera.position;const ikOn=S.quality!=='low';let nIK=0;
  for(const u of units){if(!u.s||!u.s.rig||!u.s.full||!u.pos)continue;const d2=(u.pos.x-c.x)**2+(u.pos.z-c.z)**2;
    if(!u.alive){if(d2>3600||u.fling)continue;if(u.s._ik&&u.s._ik.y){u.s.rig.position.y-=u.s._ik.y;u.s._ik.y=0;}const n=slopeN(u.pos.x,u.pos.z);const yaw=u.g?u.g.rotation.y:0;const l=n.clone().applyAxisAngle(_ikU,-yaw);
      u.s.rig.rotation.x+=(Math.atan2(l.z,l.y)-u.s.rig.rotation.x)*Math.min(1,dt*3);u.s.rig.rotation.z+=(-Math.atan2(l.x,l.y)-u.s.rig.rotation.z)*Math.min(1,dt*3);continue;}
    if(!ikOn||u._dv!==undefined||u._stg>0||d2>1225||nIK>=12){if(u._dv===undefined&&u.s._ik&&u.s._ik.y){u.s.rig.position.y=0;u.s._ik.y=0;}continue;}nIK++;try{footIK(u);}catch(e){}}}
// ---------- 9. dogfights: a chaser hunts a fighter with tracer bursts; sometimes the leader goes down trailing smoke ----------
function gxDogfight(){const cam=camera.position;const hd=rnd(0,6.283),dir=new V3(Math.cos(hd),0,Math.sin(hd)),side=new V3(-dir.z,0,dir.x);const L=1100,sp=rnd(105,125);
  const start=new V3(cam.x,rnd(85,140),cam.z).addScaledVector(side,rnd(-120,120)).addScaledVector(dir,-L/2);const tpl=gxPlaneTpl('fight');
  const lead=tpl.clone(),chase=tpl.clone();scene.add(lead,chase);
  GX.flight={kind:'dog',dir,side,sp,start,planes:[{g:lead},{g:chase}],t:0,dur:L/sp+8,eng:gxEngine(),fireT:1,hit:Math.random()<.55?rnd(3,L/sp*.6):-1,down:false,dt0:0};}
function dogPos(F,t){return F.start.clone().addScaledVector(F.dir,F.sp*t).addScaledVector(F.side,Math.sin(t*.85)*28).add(new V3(0,Math.sin(t*.6)*12,0));}
function gxUpdDog(dt){const F=GX.flight;F.t+=dt;const [PA,B2]=F.planes;let pa=dogPos(F,F.t),na=dogPos(F,F.t+.1);
  if(F.down){F.dt0+=dt;F.sink=(F.sink||0)+dt*dt*30+dt*F.dt0*12;pa.y-=F.sink;na.y-=F.sink+F.dt0*3;if(Math.random()<dt*25)gxBurst(GX_SM,pa.x,pa.y,pa.z,rnd(1,3),rnd(3,6),rnd(5,8),0,.95,.3);if(Math.random()<dt*15)gxBurst(GX_AM,pa.x,pa.y,pa.z,0,rnd(1.5,2.5),.15,3,0,.4);
    if(pa.y<groundAt(pa.x,pa.z)+4&&!F.crashed){F.crashed=1;PA.g.visible=false;const g=groundAt(pa.x,pa.z);gxBurst(GX_AM,pa.x,g+5,pa.z,0,40,.5,3,0,.3);for(let i=0;i<8;i++)gxBurst(GX_SM,pa.x+rnd(-6,6),g+2,pa.z+rnd(-6,6),rnd(20,35),rnd(14,22),rnd(10,15),1,.9,.25,i*.1);const dd=pa.distanceTo(camera.position);at(pa.clone(),()=>SND.boom(dd));}}
  PA.g.position.copy(pa);PA.g.lookAt(na);PA.g.rotateY(Math.PI);PA.g.rotateZ(-Math.cos(F.t*.85)*.6-(F.down?F.dt0*1.5:0));
  const pb=dogPos(F,F.t-.75),nb=dogPos(F,F.t-.65);if(F.down){pb.y-=Math.min(F.sink*.3,20);}B2.g.position.copy(pb);B2.g.lookAt(nb);B2.g.rotateY(Math.PI);B2.g.rotateZ(-Math.cos((F.t-.75)*.85)*.6);
  if(!F.down){F.fireT-=dt;if(F.fireT<=0){F.fireT=F.burst>0?.07:rnd(.9,1.8);F.burst=F.burst>0?F.burst-1:8;if(F.burst>0){const from=pb.clone(),to=pa.clone().add(new V3(rnd(-6,6),rnd(-4,4),rnd(-6,6)));tracer(from,to,0xffc070);}}
    if(F.hit>0&&F.t>F.hit){F.down=true;}}
  const near=Math.min(pa.distanceTo(camera.position),pb.distanceTo(camera.position));
  if(F.eng){const c=A.ctx;F.eng.g.gain.setTargetAtTime(Math.min(.2,60/Math.max(40,near)),c.currentTime,.25);F.eng.os.forEach((o,i)=>o.frequency.setTargetAtTime(F.eng.base[i]*1.7*(F.down?1.25:1),c.currentTime,.2));}
  if(F.t>F.dur){for(const P of F.planes)scene.remove(P.g);gxEngineStop(F.eng);GX.flight=null;}}
{const _uf0=gxUpdFlight;gxUpdFlight=function(dt){const F=GX.flight;if(F&&F.kind==='dog'){gxUpdDog(dt);return;}_uf0(dt);};}
{const _fl0=gxFlight;gxFlight=function(){if(Math.random()<.35&&!(LV&&LV.def&&(LV.def.env||'').includes('Night')))gxDogfight();else _fl0();};}
// ---------- 10. hurt screen: colour drains, edges blur, close blasts split colour ----------
const HURTV={h:0,ca:0};
function updHurtFx(dt){if(!GRADE||!GRADE.uniforms.hurt)return;const tgt=state==='play'?Math.pow(clamp(1-pl.hp/100,0,1),1.3):0;HURTV.h+=(tgt-HURTV.h)*Math.min(1,dt*3);HURTV.ca=Math.max(0,HURTV.ca-dt*1.8);
  GRADE.uniforms.hurt.value=HURTV.h;GRADE.uniforms.hca.value=HURTV.ca;}
// ---------- 11. destruction: sandbags spray sand, stone chips, wrecks burn on ----------
function modelKey(obj){let o=obj,k=null;while(o&&!k){k=o.userData&&o.userData.model;o=o.parent;}return k||'';}
{const _im1=impact;impact=function(p,terr,water,n,obj){_im1(p,terr,water,n,obj);try{if(water||terr||!obj)return;if(p.distanceTo(camera.position)>50)return;const k=modelKey(obj),s=surfOf(obj);
  if(/sand|bag/i.test(k)||obj.material===MAT.bags){gxBurst(GX_SM,p.x,p.y,p.z,rnd(.4,.8),rnd(.7,1.2),rnd(.8,1.3),0,.35,.3);gxDebris(p,3,0x9a8462);}
  else if(s==='stone'){gxDebris(p,2,0x7a746a);}}catch(e){}};}
{const _ex2=explode;explode=function(p,big,owner){_ex2(p,big,owner);try{const r=big?5:3.5;for(const sb of SBAGS){if(!sb.m.visible&&!sb.m.parent)continue;const q=sb.m.getWorldPosition(new V3());if(q.distanceTo(p)<r){for(let i=0;i<5;i++)gxBurst(GX_SM,q.x+rnd(-1.5,1.5),q.y+.4,q.z+rnd(-.4,.4),rnd(1,2.5),rnd(1.5,2.6),rnd(2,3.5),0,.3,.3,i*.05);gxDebris(q,6,0x9a8462);}}
  if(state==='play'){const d=p.distanceTo(camera.position);if(d<(big?22:14))HURTV.ca=Math.max(HURTV.ca,clamp(1-d/(big?22:14),0,1));}}catch(e){}};}
{const _dt0=destroyTank;destroyTank=function(T,by){const was=T.alive;_dt0(T,by);if(was&&!T.alive){const p=T.g.position;setTimeout(()=>{try{gxColumn(p.x,p.z,{H:rnd(26,38),W:rnd(7,10),n:22,period:rnd(10,14),dark:.92,fire:true});}catch(e){}},900);}};}
// ---------- 12. water: rain rings on puddles, splashes when wading ----------
function inWater(x,z){if(CUR===1&&z>40.3)return true;if(LV&&LV.puddles)for(const q of LV.puddles){if((x-q[0])**2+(z-q[1])**2<q[2]*q[2])return true;}return false;}
function updWater2(dt){if(!LV)return;if(LV.puddles&&WX&&WX.kind==='rain'){LV.rr=(LV.rr||0)+dt*LV.puddles.length*1.6;while(LV.rr>=1){LV.rr--;const q=LV.puddles[Math.random()*LV.puddles.length|0];const a=rnd(0,6.28),r=Math.sqrt(Math.random())*q[2]*.9;
      const x=q[0]+Math.cos(a)*r,z=q[1]+Math.sin(a)*r;if((x-camera.position.x)**2+(z-camera.position.z)**2<1600)gxBurst(GX_SM,x,groundAt(x,z)+.06,z,0,rnd(.35,.8),rnd(.5,.8),4,0,.1);}}
  const sp=Math.hypot(pl.vel.x,pl.vel.z);if(state==='play'&&pl.onG&&sp>1&&inWater(pl.pos.x,pl.pos.z)){LV.wsT=(LV.wsT||0)-dt;if(LV.wsT<=0){LV.wsT=pl.sprint?.22:.34;const f=new V3(pl.pos.x,groundAt(pl.pos.x,pl.pos.z)+.05,pl.pos.z);emit('splash',f,2);gxBurst(GX_SM,f.x,f.y,f.z,0,rnd(.6,1),.6,4,0,.15);}}}
// ---------- driver ----------
{const _ug2=updGfx;updGfx=function(dt){_ug2(dt);try{updHurtFx(dt);if(state==='play'||state==='cine'){updFPLegs(dt);updBodies(dt);updWater2(dt);}else FPL.g.visible=false;}catch(e){if(!updGfx._w2){updGfx._w2=1;console.warn('B17',e);}}};}
window.__b17={FPL,KNIFE,HURTV,gxDogfight,footIK,HEDGE:()=>HEDGE_LUMP};
/* ==== B17 END */

/* ==== B18 MOVE START: true-shape rocks, climbing, sitting, crawling, directional run, stance transitions; Desert Wind story scenes ==== */
const MV={t:0,climb:null,seat:null,by:null,lean:0,leanS:0,rx:0,rz:0,air:0,crawl:0,vm:0,hold:0,lvx:0,lvz:0};
const smooth01=k=>{k=clamp(k,0,1);return k*k*(3-2*k);};
// highest standable surface at x,z that is not above maxY
function topAt(x,z,maxY){let t=H(x,z);for(const c of colliders){if(c.rock)continue;if(x>c.minx&&x<c.maxx&&z>c.minz&&z<c.maxz&&c.maxy<=maxY&&c.maxy>t)t=c.maxy;}
  if(LV&&LV.colMeshes&&LV.colMeshes.length){const m=meshGround(x,z,maxY,Math.max(.5,maxY-t+.6),nearCols(x,maxY-1,z,2.5));if(m>t)t=m;}return t;}
function roomAbove(x,z,y,h=1.45){for(const c of colliders){if(c.rock)continue;if(x+.25>c.minx&&x-.25<c.maxx&&z+.25>c.minz&&z-.25<c.maxz&&c.maxy>y+.25&&c.miny<y+h)return false;}
  if(LV&&LV.colMeshes&&LV.colMeshes.length){const L=nearCols(x,y+1,z,2);if(L.length){_rc.set(_ro.set(x,y+.25,z),UP);_rc.far=h-.25;if(_rc.intersectObjects(L,false).length)return false;}}return true;}
// a ledge in front that can be climbed: .5 m to 2.3 m high
function climbProbe(){const p=pl.pos,f=camFwdFlat();for(let d=.4;d<=1.4;d+=.125){const x=p.x+f.x*d,z=p.z+f.z*d;const t=topAt(x,z,p.y+2.35),h=t-p.y;if(h<.5||h/d<1.05)continue;
    if(h>2.3)return null;let q=null;for(const e of [.5,.3,.12]){const x2=p.x+f.x*(d+e),z2=p.z+f.z*(d+e),t2=topAt(x2,z2,p.y+2.7);if(t2-p.y>.4&&t2-p.y<2.6&&Math.abs(t2-t)<.75&&roomAbove(x2,z2,t2)){q=[x2,z2,t2];break;}}
    return q&&{x:q[0],z:q[1],y:q[2],h:q[2]-p.y};}return null;}
{const _tv=tryVault;tryVault=function(){if(pl.para||pl.down||pl.slideT>0)return false;if(pl.sit){sitDown(false);return true;}if(pl.stance===2||pl.vault||!pl.onG)return false;
  if(_tv())return true;const c=climbProbe();if(!c)return false;if(pl.stance)pl.stance=0;const p=pl.pos;
  pl.vault={climb:true,a:p.clone(),b:new V3(c.x,c.y,c.z),h:c.h,t:0,dur:.42+.3*c.h,s:0};pl.sprint=false;pl.adsOn=false;SND.step(false);sfxN({type:'bandpass',f0:900,f1:380,d:.3,vol:.2,q:1});return true;};}
{const _uv=updVault;updVault=function(dt){const v=pl.vault;if(!v||!v.climb)return _uv(dt);v.t+=dt/v.dur;const k=Math.min(1,v.t);
  // pull up first, then swing the body over the edge
  const up=smooth01(k/.72),ov=smooth01((k-.42)/.58);pl.pos.set(lerp(v.a.x,v.b.x,ov),lerp(v.a.y,v.b.y,up)+Math.sin(ov*Math.PI)*.06,lerp(v.a.z,v.b.z,ov));pl.vel.set(0,0,0);pl.fireCool=Math.max(pl.fireCool,.15);
  if(v.s<1&&k>.3){v.s=1;sfxN({type:'bandpass',f0:700,f1:300,d:.22,vol:.2,q:1});emit('dust',new V3(v.b.x,v.b.y+.05,v.b.z),1);}if(v.s<2&&k>.8){v.s=2;SND.step(false);}
  if(k>=1){pl.pos.copy(v.b);pl.vault=null;pl.onG=true;pl.land=.5;}};}
// ---------- sitting on rocks, crates, sandbags, walls or the edge you stand on ----------
function seatProbe(){if(!pl.alive||pl.down||pl.para||pl.vault||!pl.onG||pl.stance===2||pl.slideT>0)return null;const p=pl.pos,f=camFwdFlat();const here=p.y-H(p.x,p.z);
  if(here>.28){for(const d of [.25,.45,.7,.95])for(const a of [0,.6,-.6]){const dx=f.x*Math.cos(a)-f.z*Math.sin(a),dz=f.x*Math.sin(a)+f.z*Math.cos(a);if(topAt(p.x+dx*(d+.35),p.z+dz*(d+.35),p.y+.6)<p.y-.32){const e=Math.max(0,d-.15),x=p.x+dx*e,z=p.z+dz*e,y=topAt(x,z,p.y+.5);if(Math.abs(y-p.y)<.35)return{x,y,z,yaw:Math.atan2(-dx,-dz),on:true};}}
    return{x:p.x,y:p.y,z:p.z,yaw:pl.yaw,on:true,flat:true};}                       // already standing on something: sit where you are
  let best=null;for(let a=0;a<8;a++){const an=a*Math.PI/4,dx=f.x*Math.cos(an)-f.z*Math.sin(an),dz=f.x*Math.sin(an)+f.z*Math.cos(an);
    for(const d of [.45,.65,.85]){const x=p.x+dx*d,z=p.z+dz*d,t=topAt(x,z,p.y+1),h=t-p.y;if(h<.3||h>.98)continue;const t2=topAt(x+dx*.18,z+dz*.18,p.y+1.2);if(Math.abs(t2-t)>.28||!roomAbove(x,z,t,1))continue;
      const sc=d+a*.02+Math.abs(h-.5);if(!best||sc<best.sc)best={sc,x:x+dx*.05,y:t,z:z+dz*.05,yaw:Math.atan2(dx,dz)};break;}}return best;}
function sitDown(on,seat){if(!on){if(pl.sit){pl.sit=null;pl.stance=0;}return false;}const s=seat||seatProbe();if(!s)return false;pl.sit={...s,t:0,from:pl.yaw};pl.sprint=false;tState.sprint=false;$('tSprint').classList.remove('act');pl.vel.set(0,0,0);pl.stance=1;
  sfxN({type:'bandpass',f0:500,f1:240,d:.25,vol:.16,q:1});return true;}
{const _ss=setStance;setStance=function(n){if(pl.vault)return;if(pl.sit){pl.sit=null;if(n!==2){pl.stance=0;return;}}if(n===0&&!roomAbove(pl.pos.x,pl.pos.z,pl.pos.y,1.6))n=1;const was=pl.stance;_ss(n);if(pl.stance!==was&&(n===2||was===2)){MV.hold=.45;pl.fireCool=Math.max(pl.fireCool,.4);}};}
{const _tsl=trySlide;trySlide=function(){return pl.vault||pl.sit?false:_tsl();};}
{const _rp=resetPlayer;resetPlayer=function(p,y){pl.sit=null;pl.vault=null;MV.by=null;return _rp(p,y);};}
{const _gd=goDown;goDown=function(){pl.sit=null;pl.vault=null;return _gd();};}
function mvSpeedK(f,r){if(pl.sit)return 0;if(pl.vault)return 0;let k=1;if(f<-.2)k*=.78;else if(Math.abs(r)>.7&&Math.abs(f)<.3)k*=.88;   // slower backwards and sideways, like a person
  if(pl.onG&&!pl.para){const n=slopeN(pl.pos.x,pl.pos.z);const vx=pl.vel.x,vz=pl.vel.z,v=Math.hypot(vx,vz);if(v>.5){const up=-(n.x*vx+n.z*vz)/(v*Math.max(.3,n.y));k*=clamp(1-up*.45,.6,1.1);}}if(MV.hold>0)k*=.35;return k;}
function mvEye(){if(pl.sit)return Math.max(.6,pl.sit.y-pl.pos.y+.78);return [1.65,1.05,.45][pl.stance];}
function mvEyeRate(){return pl.sit?5:pl.stance===2||pl.eye<.85?5:9;}
{const _up=updPlayer;updPlayer=function(dt){MV.hold=Math.max(0,MV.hold-dt);
  if(pl.sit){const s=pl.sit;s.t+=dt;const L=Math.hypot(tState.jx||0,tState.jy||0);const mv=L>.35||keys.KeyW||keys.KeyA||keys.KeyS||keys.KeyD;
    if(!pl.alive||pl.stance!==1||(mv&&s.t>.5&&!s.lock)){pl.sit=null;if(pl.stance===1)pl.stance=0;}
    else{if(s.t<.55){const dy=((s.yaw-pl.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;pl.yaw+=dy*Math.min(1,dt*8);}pl.sprint=false;
      if(time-pl.lastHurt>2&&pl.hp<100)pl.hp=Math.min(100,pl.hp+9*dt);}}   // resting heals sooner
  const r=_up(dt);const hs=Math.hypot(pl.vel.x,pl.vel.z);if(pl.stance===2&&hs>.25){const o=MV.crawl;MV.crawl+=dt*hs*3.4;if(Math.floor(o/Math.PI)!==Math.floor(MV.crawl/Math.PI)){sfxN({type:'bandpass',f0:420,f1:220,d:.2,vol:.07,q:1});if(!TP)emit('dust',pl.pos.clone().addScaledVector(camFwdFlat(),.5).add(new V3(0,.04,0)),1);}}
  MV.t-=dt;if(MV.t<=0){MV.t=.2;const busy=time-(pl.lastShot||-9)<1.2;MV.climb=!pl.vault&&!pl.stance&&pl.onG&&!pl.para?climbProbe():null;MV.seat=pl.sit||(!busy&&hs<1.5?seatProbe():null);
    const j=$('tJump'),b=$('tSit');if(j){const l=pl.sit?'STAND':MV.climb?'CLIMB':'JUMP';if(j.textContent!==l){j.textContent=l;j.classList.toggle('on',l==='CLIMB');}}if(b){b.style.display=MV.seat?'flex':'none';const l=pl.sit?'STAND':'SIT';if(b.textContent!==l)b.textContent=l;}}
  return r;};}
// ---------- first-person feel ----------
function mvCam(dt,hs){const v=pl.vault;if(pl.sit){const s=pl.sit,k=smooth01(s.t/.55);camera.position.x=lerp(camera.position.x,s.x+Math.sin(s.yaw)*0-Math.sin(s.yaw)*.12,k);camera.position.z=lerp(camera.position.z,s.z-Math.cos(s.yaw)*.12,k);camera.position.y+=Math.sin(time*1.3)*.006;}
  if(v&&v.climb){const k=Math.min(1,v.t),b=Math.sin(k*Math.PI);camera.rotation.x-=b*.3;camera.rotation.z+=Math.sin(k*Math.PI*2)*.07;camera.position.y-=b*.16;}
  if(pl.stance===2&&hs>.2){const s=Math.sin(MV.crawl);camera.rotation.z+=s*.022;camera.position.x+=Math.cos(pl.yaw)*s*.035;camera.position.z-=Math.sin(pl.yaw)*s*.035;camera.position.y+=Math.abs(Math.cos(MV.crawl))*.025;}
  const st=(Math.cos(pl.yaw)*pl.vel.x-Math.sin(pl.yaw)*pl.vel.z)/7;MV.leanS=lerp(MV.leanS,st,Math.min(1,dt*6));if(S.shake!==false)camera.rotation.z-=MV.leanS*.022;}
function mvVM(dt,o){const v=pl.vault;let w=0;if(v)w=1;else if(MV.hold>0)w=.8;else if(pl.stance===2&&Math.hypot(pl.vel.x,pl.vel.z)>.3&&pl.ads<.5)w=.42;MV.vm=lerp(MV.vm,w,Math.min(1,dt*(w>MV.vm?11:7)));if(MV.vm<.004)return;const m=MV.vm;
  o.y-=m*.24;o.rx-=m*.5;o.rz+=m*.35;if(pl.stance===2){const s=Math.sin(MV.crawl);o.x+=s*.03*m;o.z+=Math.abs(Math.cos(MV.crawl))*-.04*m;}}
// ---------- full-body poses laid over the recorded clips ----------
const BMN=['Hips','Spine','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase'];
function bonesOf(s){if(!s._bm){s._bm={};for(const n of BMN)s._bm[n]=findBone(s.rig,n);s._ok=BMN.every(n=>s._bm[n]);s._ov={};}return s._bm;}
// clips that hold still do not rewrite a bone each frame, so undo last frame's pose first
function ovUndo(s){const O=s._ov;if(!O)return;for(const n in O){const r=O[n],b=s._bm[n];if(r.on&&b.quaternion.equals(r.set))b.quaternion.copy(r.base);r.on=false;}}
function ovSave(s,names){const B=bonesOf(s);for(const n of names){const r=s._ov[n]||(s._ov[n]={base:new THREE.Quaternion(),set:new THREE.Quaternion(),on:false});if(!r.on){r.base.copy(B[n].quaternion);r.on=true;}}}
function ovDone(s){for(const n in s._ov)if(s._ov[n].on)s._ov[n].set.copy(s._bm[n].quaternion);}
const _pq=new THREE.Quaternion(),_pq2=new THREE.Quaternion(),_pd=new V3();
function aimTo(s,a,b,x,y,z,w,yaw){const B=s._bm;_pd.set(x*Math.cos(yaw)+z*Math.sin(yaw),y,-x*Math.sin(yaw)+z*Math.cos(yaw)).normalize();const q0=_pq2.copy(B[a].quaternion).clone();aimBone(B[a],B[b],_pd);if(w<1){_pq.copy(B[a].quaternion);B[a].quaternion.copy(q0).slerp(_pq,w);B[a].updateMatrixWorld(true);}}
const LEGS=['LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'],ARMSB=['LeftArm','LeftForeArm','RightArm','RightForeArm'];
// model space: +z forward, left side +x
function poseSit(s,w,yaw,v=0){ovSave(s,LEGS);s.g.updateMatrixWorld(true);if(v===9){aimTo(s,'LeftUpLeg','LeftLeg',.2,.8,1,w,yaw);aimTo(s,'LeftLeg','LeftFoot',.04,-.85,.6,w,yaw);aimTo(s,'LeftFoot','LeftToeBase',.12,-.2,1,w,yaw);aimTo(s,'RightUpLeg','RightLeg',-.24,.55,1,w,yaw);aimTo(s,'RightLeg','RightFoot',-.04,-.55,.9,w,yaw);aimTo(s,'RightFoot','RightToeBase',-.12,.1,1,w,yaw);return;}
  const o=[.16,.24,.1][v%3],e=v%3===1?.5:.12;
  aimTo(s,'LeftUpLeg','LeftLeg',o,.04,1,w,yaw);aimTo(s,'LeftLeg','LeftFoot',.02,-1,e,w,yaw);aimTo(s,'LeftFoot','LeftToeBase',.12,-.35,1,w,yaw);aimTo(s,'RightUpLeg','RightLeg',-o,.04,1,w,yaw);aimTo(s,'RightLeg','RightFoot',-.02,-1,v%3===2?.45:.05,w,yaw);aimTo(s,'RightFoot','RightToeBase',-.12,-.35,1,w,yaw);}
function poseCrawl(s,ph,w,yaw){ovSave(s,[...LEGS,...ARMSB]);s.g.updateMatrixWorld(true);const c=Math.sin(ph);
  for(const [S,sg,k] of [['Left',1,c],['Right',-1,-c]]){const r=.5+.5*k,d=.5-.5*k;aimTo(s,S+'Arm',S+'ForeArm',sg*(.62-.25*r),-.42+.12*r,.25+.75*r,w*.75,yaw);aimTo(s,S+'ForeArm',S+'Hand',-sg*(.25+.2*d),.02+.16*r,1,w*.7,yaw);
    aimTo(s,S+'UpLeg',S+'Leg',sg*(.12+.5*d),-.06,-1+.5*d,w,yaw);aimTo(s,S+'Leg',S+'Foot',sg*(.08-.05*d),.05,-1,w,yaw);}}
function poseClimb(s,k,yaw){ovSave(s,[...LEGS,...ARMSB]);s.g.updateMatrixWorld(true);const w=Math.min(1,k/.12,(1-k)/.16),y=1-2.1*smooth01((k-.12)/.55),kn=Math.sin(smooth01((k-.25)/.65)*Math.PI);
  for(const [S,sg] of [['Left',1],['Right',-1]]){aimTo(s,S+'Arm',S+'ForeArm',sg*.3,y,.75,w,yaw);aimTo(s,S+'ForeArm',S+'Hand',-sg*.1,Math.min(.6,y+.2),.8,w,yaw);}
  aimTo(s,'LeftUpLeg','LeftLeg',.12,-1+1.05*kn,.25+.9*kn,w,yaw);aimTo(s,'LeftLeg','LeftFoot',0,-1,-.35*kn,w,yaw);aimTo(s,'RightUpLeg','RightLeg',-.06,-1,-.1+.3*(1-kn),w,yaw);aimTo(s,'RightLeg','RightFoot',0,-1,-.45,w,yaw);}
function poseAir(s,w,yaw){ovSave(s,LEGS);s.g.updateMatrixWorld(true);aimTo(s,'LeftUpLeg','LeftLeg',.1,-.72,.7,w,yaw);aimTo(s,'LeftLeg','LeftFoot',0,-1,-.45,w,yaw);aimTo(s,'RightUpLeg','RightLeg',-.1,-1,.12,w,yaw);aimTo(s,'RightLeg','RightFoot',0,-.8,-.75,w,yaw);}
{const _um=updPlayerModel;updPlayerModel=function(dt,hs){const s=pModel;if(!s.full){_um(dt,hs);return;}bonesOf(s);if(!s._ok){_um(dt,hs);return;}ovUndo(s);ovSave(s,['Spine']);
  const v=pl.vault&&pl.vault.climb?pl.vault:null,sit=pl.sit;
  // travel direction relative to where we look: hips turn, chest stays on target, legs run backwards when backing up
  let th=0;s._rev=false;if(hs>.35&&!sit&&!v){const fw=-Math.sin(pl.yaw)*pl.vel.x-Math.cos(pl.yaw)*pl.vel.z,rt=Math.cos(pl.yaw)*pl.vel.x-Math.sin(pl.yaw)*pl.vel.z;th=Math.atan2(rt,fw);if(Math.abs(th)>1.85){s._rev=true;th-=Math.sign(th)*Math.PI;}th=clamp(th,-1.25,1.25);}
  // standing still the feet stay planted until the turn is large, then step round
  if(MV.by===null)MV.by=pl.yaw;let df=((pl.yaw-MV.by+Math.PI*3)%(Math.PI*2))-Math.PI;if(hs>.35||pl.stance===2||sit||v){MV.by+=df*Math.min(1,dt*10);MV.turn=0;}else{if(Math.abs(df)>.85)MV.turn=1;if(MV.turn){MV.by+=clamp(df,-1,1)*Math.min(1,dt*5);if(Math.abs(df)<.08)MV.turn=0;}if(Math.abs(df)>1.3)MV.by=pl.yaw-Math.sign(df)*1.3;}df=((pl.yaw-MV.by+Math.PI*3)%(Math.PI*2))-Math.PI;
  MV.th=lerp(MV.th||0,pl.stance===2?0:th,Math.min(1,dt*9));const y0=pl.yaw;const hsA=MV.turn&&hs<.35?.9:hs;
  _um(dt,hsA);const tw=(sit?((sit.yaw-pl.yaw+Math.PI*3)%(Math.PI*2))-Math.PI:-df)-MV.th;const yaw=pl.yaw+Math.PI+tw;s.g.rotation.y=yaw;
  s.g.updateMatrixWorld(true);{const sp=s._bm.Spine;const tc=clamp(tw,-1.3,1.3)*(sit?.8:1);_pq.setFromAxisAngle(_ikU,-tc);sp.parent.getWorldQuaternion(_q2);_q3.copy(_q2).multiply(sp.quaternion);_q3.premultiply(_pq);sp.quaternion.copy(_q2.invert().multiply(_q3));}
  // weight: lean into a start, back into a stop
  const ax=(pl.vel.x-MV.lvx)/Math.max(dt,.004),az=(pl.vel.z-MV.lvz)/Math.max(dt,.004);MV.lvx=pl.vel.x;MV.lvz=pl.vel.z;const fa=Math.sin(yaw)*ax+Math.cos(yaw)*az,ra=Math.cos(yaw)*ax-Math.sin(yaw)*az;
  let rx=clamp(fa*.012,-.16,.16)+(pl.sprint?.09:0),rz=-clamp(ra*.01,-.12,.12);if(pl.stance===2){const n=slopeN(pl.pos.x,pl.pos.z).applyAxisAngle(_ikU,-yaw);rx=Math.atan2(n.z,n.y);rz=-Math.atan2(n.x,n.y);}if(sit||v)rx=rz=0;
  MV.rx=lerp(MV.rx,rx,Math.min(1,dt*7));MV.rz=lerp(MV.rz,rz,Math.min(1,dt*7));s.rig.rotation.x=MV.rx;s.rig.rotation.z=MV.rz;s.rig.position.y=-Math.sin((pl.land||0)*Math.PI)*.09;
  if(pl.slideT>0)s.rig.rotation.x=-.38*Math.min(1,pl.slideT/.2);
  MV.air=lerp(MV.air,!pl.onG&&!pl.para&&!v?1:0,Math.min(1,dt*9));
  if(sit){const k=smooth01(sit.t/.55);s.g.position.set(lerp(pl.pos.x,sit.x,k),lerp(pl.pos.y,sit.y+.13-.97,k),lerp(pl.pos.z,sit.z,k));s.g.updateMatrixWorld(true);if(s.acts.idle&&s.W.cIdle!==undefined){}poseSit(s,k,yaw,sit.flat?9:0);}
  else if(v)poseClimb(s,Math.min(1,v.t),yaw);else if(pl.stance===2&&hs>.25)poseCrawl(s,MV.crawl,Math.min(1,hs),yaw);else if(MV.air>.05)poseAir(s,MV.air*.85,yaw);
  ovDone(s);};}
// the sitting body uses the standing clip for its back and arms
{const _bk=baseKey;baseKey=function(s,spd,c,f){if((s===pModel&&(pl.sit||(pl.vault&&pl.vault.climb)))||s._sit)return s.pistol&&s.acts.pIdle?'pIdle':(f?'fire':'idle');return _bk(s,spd,c,f);};}
// ---------- section members can sit too ----------
function allySit(a,x,y,z,yaw,v=0){a._st={x,y,z,yaw,v,t:0};a.target=null;a.crouch=0;}
function updSitters(dt){const L=typeof allies!=='undefined'?allies:[];for(const a of L){const s=a.s;if(!s||!s.full)continue;if(!a._st){if(s._sit){ovUndo(s);s._sit=0;}continue;}
    const q=a._st;if(q.hold)a.target=null;if(!a.alive||a.target||(state==='play'&&enemies.some(e=>e.alive&&e.pos.distanceTo(a.pos)<70))){a._st=null;ovUndo(s);s._sit=0;a.pos.y=groundAt(a.pos.x,a.pos.z);continue;}
    bonesOf(s);if(!s._ok)continue;s._sit=1;q.t+=dt;const k=smooth01(q.t/.6);ovUndo(s);a.pos.set(lerp(a.pos.x,q.x,k),lerp(groundAt(a.pos.x,a.pos.z),q.y+.13-.97,k),lerp(a.pos.z,q.z,k));a.g.rotation.y=q.yaw;s.rig.position.y=0;if(s._ik)s._ik.y=0;poseSit(s,k,q.yaw,q.v);if(q.rest)poseRest(s,q.yaw,q.v);ovDone(s);}}
function poseRest(s,yaw,v){if(s.handGun)s.handGun.visible=false;ovSave(s,ARMSB);s.g.updateMatrixWorld(true);const b=Math.sin(time*1.3+v*2)*.03,g=v===4?.25:0;aimTo(s,'LeftArm','LeftForeArm',.28,-1,.42+b,1,yaw);aimTo(s,'LeftForeArm','LeftHand',-.22-g,-.5+g*1.6+b,1,1,yaw);aimTo(s,'RightArm','RightForeArm',-.28,-1,.42-b,1,yaw);aimTo(s,'RightForeArm','RightHand',.22+g,-.52+g*1.6-b,1,1,yaw);}
{const _fi=footIK;footIK=function(u){if(u._st||u===undefined)return;return _fi(u);};}
// touch button + key
{const b=document.createElement('div');b.className='tb';b.id='tSit';b.textContent='SIT';b.style.cssText='width:50px;height:50px;left:84px;bottom:180px;display:none';$('touch').appendChild(b);tbtn('tSit',()=>{if(state!=='play')return;if(pl.sit)sitDown(false);else sitDown(true,MV.seat);});
  addEventListener('keydown',e=>{if(state==='play'&&e.code==='KeyV'&&!e.repeat){if(pl.sit)sitDown(false);else sitDown(true);}});}

// ---------- Desert Wind (Indian chapter I): camp before dawn, the lost trench, the letter ----------
const DW={negi:null,seats:null};
function dwProp(m,x,y,z,ry=0){m.position.set(x,y,z);m.rotation.y=ry;m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});LV.root.add(m);return m;}
function dwCamp(cx=0,cz=88){const M=(c,r=.9)=>new THREE.MeshStandardMaterial({color:c,roughness:r});const wood=M(0x6b4f30),tin=new THREE.MeshStandardMaterial({color:0x6c6a62,roughness:.5,metalness:.7}),char=M(0x1b1714);
  const g=new THREE.Group();const y=H(cx,cz);
  for(let i=0;i<9;i++){const a=i/9*6.28,st=new THREE.Mesh(new THREE.DodecahedronGeometry(.13,0),M(0x7d6f58));st.position.set(Math.cos(a)*.42,.05,Math.sin(a)*.42);st.rotation.set(a,a*2,0);g.add(st);}
  for(let i=0;i<4;i++){const l=new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,.6,7),char);l.rotation.set(Math.PI/2-.25,0,i*.8);l.position.y=.1;l.rotation.order='YXZ';l.rotation.y=i*.8;g.add(l);}
  const pot=new THREE.Mesh(new THREE.CylinderGeometry(.13,.11,.17,14),tin);pot.position.set(0,.34,0);g.add(pot);const em=new THREE.PointLight(0xffb070,6,9,1.7);em.position.y=.5;g.add(em);dwProp(g,cx,y,cz);DW.fire=em;DW.firePos=new V3(cx,y+.15,cz);
  DW.seats=[];for(let i=0;i<5;i++){const a=.35+i*1.12,r=1.75,x=cx+Math.sin(a)*r,z=cz+Math.cos(a)*r,gy=H(x,z);const c=new THREE.Mesh(new THREE.BoxGeometry(.82,.44,.46),wood);dwProp(c,x,gy+.2,z,a);for(const e of[-.14,.14]){const b=new THREE.Mesh(new THREE.BoxGeometry(.84,.03,.48),char);b.position.y=e;c.add(b);}
    DW.seats.push({x,y:gy+.42,z,yaw:a+Math.PI});}}
{const L=LEVELS[101],_b=L.build;L.build=function(B){_b(B);dwCamp();const gy=H(4,-45.6);
  // boulders to rest on beside the ridge
  DW.ridge=[];for(const [x,z,s,yw] of [[2.2,-46.6,.55,.55],[4.2,-47.3,.6,0],[6.2,-46.7,.55,-.5],[7.2,-44.8,.5,-1.3],[1.2,-44.7,.5,1.3]]){B.rock(x,z,s*1.15);DW.ridge.push({x,y:clamp(topAt(x,z,H(x,z)+1.4),H(x,z)+.34,H(x,z)+.75),z,yaw:yw});}};}
function dwNegi(){if(DW.negi&&DW.negi.lv===LV)return DW.negi;const s=makeSoldier('us',indVariant(4));const x=-23,z=12.4;s.g.position.set(x,H(x,z),z);scene.add(s.g);DW.negi={s,g:s.g,lv:LV,x,z,on:true};return DW.negi;}
function dwNegiPose(){const n=DW.negi;if(!n||!n.on)return;const s=n.s;if(!s.full)return;bonesOf(s);if(!s._ok)return;ovUndo(s);const yaw=2.4;const y=H(n.x,n.z);s.g.rotation.y=yaw;s.g.position.set(n.x,y+.14-.97,n.z);s._sit=1;ovSave(s,[...LEGS,...ARMSB,'Spine']);s.g.updateMatrixWorld(true);
  aimTo(s,'LeftUpLeg','LeftLeg',.2,.5,1,1,yaw);aimTo(s,'LeftLeg','LeftFoot',.05,-1,.55,1,yaw);aimTo(s,'RightUpLeg','RightLeg',-.3,.02,1,1,yaw);aimTo(s,'RightLeg','RightFoot',-.08,-.04,1,1,yaw);
  aimTo(s,'LeftArm','LeftForeArm',.25,-1,.25,1,yaw);aimTo(s,'LeftForeArm','LeftHand',-.75,-.15,.55,1,yaw);aimTo(s,'RightArm','RightForeArm',-.35,-1,-.05,1,yaw);aimTo(s,'RightForeArm','RightHand',-.2,-.6,.7,1,yaw);ovDone(s);}
function dwClear(){if(DW.negi){scene.remove(DW.negi.g);if(DW.negi.s.mixer){const i=mixers.indexOf(DW.negi.s.mixer);if(i>=0)mixers.splice(i,1);}DW.negi=null;}if(DW.cast){for(const a of DW.cast){scene.remove(a.g);const i=allies.indexOf(a);if(i>=0)allies.splice(i,1);}DW.cast=null;}}
function dwIntro(def){const L=(id,who,t)=>[who,t,VODUR[id]||3,id];const c=new V3(0,H(0,88),88);let t=0;const seq=(arr,t0)=>{t=t0;const o=[];for(const l of arr){o.push([t,...l]);t+=l[2]+.45;}return o;};
  const s1=seq([L('i1_11','ARJUN','Maa... yahan ret hi ret hai. Par subah ki hawa mein, kabhi kabhi Pauri ki khushboo aati hai.')],2.4),d1=t+.4;
  const s2=seq([L('i1_17','SEPOY MATHURA DAS','Havildar sahab, yeh chai hai ya ret ka sharbat?'),L('i1_12','SUBEDAR GURDEV','Pee le, puttar. Kal subah yeh chai bhi naseeb na ho.')],.5),d2=t+.2;
  const s3=seq([L('i1_13','NAIK IQBAL','Kise likh raha hai, Arjun? Maa ko?'),L('i1_14','ARJUN','Haan. Likha hai... sab theek hai.'),L('i1_15','NAIK IQBAL','Jhooth likhna bhi ek hunar hai, yaara.')],.4),d3=t+.5;
  const S0=DW.seats||[],at=i=>new V3(S0[i].x,S0[i].y+.62,S0[i].z);
  const cast=()=>{DW.cast=[];for(let i=0;i<5;i++){const a=spawnAlly(S0[i].x,S0[i].z,S0[i].x,S0[i].z);if(i===4)a.name='ARJUN';allySit(a,S0[i].x,S0[i].y,S0[i].z,S0[i].yaw,i);a._st.t=9;DW.cast.push(a);}};
  const fire=()=>{if(DW.fire)DW.fire.intensity=5+Math.sin(time*17)*.9+Math.sin(time*31)*.7;if(Math.random()<.12&&DW.firePos)emit('dust',DW.firePos.clone().add(new V3(0,.5,0)),1);};
  const cut=(a,b,la,lb)=>k=>({p:lp(a,b,ease(k)),l:lp(la,lb,ease(k))});
  return[{dur:d1,start:()=>{cast();camera.fov=46;camera.updateProjectionMatrix();levelTitleCard(def);},cam:cut(c.clone().add(new V3(-9,3.4,10)),c.clone().add(new V3(-4.2,1.7,5.4)),c.clone().add(new V3(0,1.4,-6)),c.clone().add(new V3(0,.8,0))),subs:s1,upd:fire,end:()=>{$('title').style.opacity=0;}},
    {dur:d2,start:()=>{camera.fov=38;camera.updateProjectionMatrix();},cam:cut(c.clone().add(new V3(-2.6,1.5,-2.2)),c.clone().add(new V3(-2.1,1.35,-2.5)),at(1),at(1).lerp(at(0),.5)),subs:s2,upd:fire},
    {dur:d3,start:()=>{camera.fov=34;camera.updateProjectionMatrix();},cam:cut(c.clone().add(new V3(2.7,1.35,.6)),c.clone().add(new V3(2.3,1.25,.2)),at(4),at(4).lerp(at(3),.35)),subs:s3,upd:fire},
    {dur:2.6,start:()=>{camera.fov=50;camera.updateProjectionMatrix();const d=c.clone().add(new V3(14,0,-20));d.y=H(d.x,d.z);SND.whistle(30);setTimeout(()=>{if(state==='cine')explode(d,true,null);},650);setTimeout(()=>{if(state==='cine')for(const a of DW.cast||[])a._st=null;},900);},cam:cut(c.clone().add(new V3(-3.5,1.9,7)),c.clone().add(new V3(-2.5,2.1,5.5)),c.clone().add(new V3(3,1.5,-6)),c.clone().add(new V3(6,2,-12))),upd:fire,end:()=>{if(DW.cast){for(const a of DW.cast){scene.remove(a.g);const i=allies.indexOf(a);if(i>=0)allies.splice(i,1);}DW.cast=null;}}}];}
{const _li=levelIntroCine;levelIntroCine=function(def){if(def.story==='desert'&&!NET.on)try{return dwIntro(def);}catch(e){console.warn('B18 intro',e.message);}return _li(def);};}
{const _so=startLevelObjective;startLevelObjective=function(i){const r=_so(i);if(!LV||!LV.def||LV.def.story!=='desert')return r;const o=lvObj();if(!o)return r;
  if(i>=1&&i<=4)dwNegi();else dwClear();if(DW.negi)DW.negi.on=true;
  if(i===5&&DW.ridge){const L=allies.filter(a=>a.alive&&!a.net);L.slice(0,4).forEach((a,k)=>{const q=DW.ridge[[0,2,3,4][k]];if(a.pos.distanceTo(pl.pos)>60||true){a.pos.set(q.x,groundAt(q.x,q.z),q.z);}allySit(a,q.x,q.y,q.z,q.yaw,k);a._st.hold=1;});}
  if(i===3||i===5||i===6)mission.art=40;
  if(o.sit&&DW.ridge){const q=DW.ridge[1];sitDown(true,{x:q.x,y:q.y,z:q.z,yaw:q.yaw+Math.PI});pl.pos.set(q.x,H(q.x,q.z+.7),q.z+.7);if(pl.sit)pl.sit.lock=true;}
  else{if(pl.sit&&pl.sit.lock)sitDown(false);if(i!==5){for(const a of allies)if(a._st)a._st.hold=0,a._st=null;if(i===7)mission.art=8;}}return r;};}
{const _cd=clearDynamic;clearDynamic=function(){DW.cast=null;dwClear();return _cd();};}
{const _ug=updGfx;updGfx=function(dt){_ug(dt);try{if(state==='play'||state==='cine'){updSitters(dt);dwNegiPose();}}catch(e){if(!updGfx._w3){updGfx._w3=1;console.warn('B18',e.message);}}};}
{const _fl=updFPLegs;updFPLegs=function(dt){_fl(dt);const q=pl.sit;if(!q||!FPL.g.visible)return;FPL.g.position.set(q.x,q.y+(q.flat?-.72:-.78),q.z);FPL.g.rotation.y=q.yaw;for(const L of FPL.legs){L.hip.rotation.x=q.flat?1.95:1.5;L.knee.rotation.x=q.flat?-1.5:-1.42;}};}
window.__b18={MV,DW,climbProbe,seatProbe,sitDown,topAt,get allies(){return allies}};
/* ==== B18 END */

/* ==== B19 START: ladders + watchtowers, swimming, dragging the wounded, real first-person legs, enemy cover / crawl / climb, moving tank tracks, Chapters II-V story ==== */
MV.swim=false;MV.br=1;MV.under=false;
// ---------- water ----------
function waterAt(x,z){const w=LV&&LV.water;if(!w)return null;const p=w.geometry.parameters;if(!p)return null;return Math.abs(x-w.position.x)<p.width/2&&Math.abs(z-w.position.z)<p.height/2?w.position.y:null;}
function mvWater(ground){const wy=waterAt(pl.pos.x,pl.pos.z);MV.wy=wy;if(wy===null||pl.vault||pl.lad||wy-ground<1.28){MV.swim=false;return ground;}if(!MV.swim&&pl.pos.y<wy-.6){MV.swim=true;try{SND.splash(2);}catch(_){}for(let i=0;i<3;i++)emit('splash',new V3(pl.pos.x+rnd(-.5,.5),wy,pl.pos.z+rnd(-.5,.5)),3);pl.drag=null;}
  if(MV.swim)return Math.max(ground,wy-1.42);return ground;}
const UW=(()=>{const d=document.createElement('div');d.id='uwater';d.style.cssText='position:fixed;inset:0;pointer-events:none;opacity:0;transition:opacity .25s;background:radial-gradient(circle at 50% 35%,rgba(58,104,100,.55),rgba(10,34,38,.88));z-index:3';d.innerHTML='<div style="position:absolute;left:50%;bottom:22%;width:150px;height:5px;margin-left:-75px;background:rgba(0,0,0,.4)"><i style="display:block;height:100%;width:100%;background:#cfe6e4"></i></div>';document.body.appendChild(d);return d;})();
// ---------- ladders ----------
function ladderNear(){if(!LV||!LV.ladders||pl.stance===2||pl.vault||pl.para||pl.down||!pl.alive)return null;for(const L of LV.ladders){const p=pl.pos;if(Math.hypot(p.x-L.x,p.z-L.z)<.85&&Math.abs(p.y-L.y0)<.7)return{L,h:0};if(Math.hypot(p.x-L.x-L.nx*.75,p.z-L.z-L.nz*.75)<.95&&Math.abs(p.y-L.y1)<.6)return{L,h:L.y1-L.y0-.05,top:1};}return null;}
function ladGrab(q){pl.lad={L:q.L,h:q.h,ph:0};pl.stance=0;pl.sit=null;pl.adsOn=false;pl.sprint=false;tState.sprint=false;$('tSprint').classList.remove('act');pl.drag=null;pl.vel.set(0,0,0);SND.step(false);return true;}
{const _tv=tryVault;tryVault=function(){if(pl.lad){pl.lad=null;pl.vel.y=0;return true;}const q=ladderNear();if(q)return ladGrab(q);return _tv();};}
const inFwd=()=>clamp((keys.KeyW?1:0)-(keys.KeyS?1:0)-(tState.jy||0),-1,1);
function ladStep(dt){const l=pl.lad,L=l.L,f=inFwd();const o=l.h;l.h+=f*1.75*dt;l.ph+=(l.h-o)*4.6;if(Math.floor(l.h/.62)!==Math.floor(o/.62))sfxN({type:'bandpass',f0:340,f1:160,d:.09,vol:.16,q:2});
  const top=L.y1-L.y0;if(l.h>=top){pl.pos.set(L.x+L.nx*.95,L.y1,L.z+L.nz*.95);pl.lad=null;pl.vel.set(0,0,0);pl.onG=true;SND.step(false);return;}if(l.h<=0&&f<0){pl.lad=null;pl.pos.y=L.y0;pl.onG=true;return;}l.h=Math.max(0,l.h);
  pl.pos.set(L.x,L.y0+l.h,L.z);pl.vel.set(0,0,0);pl.fireCool=Math.max(pl.fireCool,.2);pl.adsOn=false;const want=Math.atan2(-L.nx,-L.nz);const dy=((want-pl.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;if(Math.abs(f)>.2)pl.yaw+=dy*Math.min(1,dt*4);}
// wooden watchtower with a climbable ladder; ladder side given by ry (0 = +z side)
function tower(B,x,z,ry=0,h=4){const y=H(x,z),C=cmat(),W=MAT.wood,g=new THREE.Group();const s=1.6;const add=(w,hh,d,px,py,pz,rx=0,rz=0)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,hh,d),W);m.position.set(px,py,pz);m.rotation.set(rx,0,rz);g.add(m);return m;};
  for(const a of[-1,1])for(const b of[-1,1])add(.16,h+2.3,.16,a*(s-.08),(h+2.3)/2-.5,b*(s-.08));
  for(let i=0;i<8;i++)add(.385,.07,s*2,-s+.2+i*.4,h-.035,0);add(s*2,.14,.12,0,h-.14,s-.1);add(s*2,.14,.12,0,h-.14,-s+.1);
  const L=Math.hypot(s*2,h*.8),an=Math.atan2(h*.8,s*2);for(const b of[-1,1])for(const q of[-1,1])add(L,.09,.05,0,h*.45,b*(s-.02),0,q*an);
  for(const yy of[.5,1.0]){add(s*2,.07,.05,0,h+yy,-s+.04);for(const a of[-1,1]){const m=add(.05,.07,s*2,a*(s-.04),h+yy,0);}for(const a of[-1,1])add(s-.5,.07,.05,a*(s+.5)/2,h+yy,s-.04);}
  for(const a of[-1,1])add(.07,h+1.1,.07,a*.27,(h+1.1)/2,s+.16);for(let i=0;i<(h+.8)/.31;i++)add(.5,.045,.05,0,.28+i*.31,s+.16);
  const rf=new THREE.Mesh(new THREE.BoxGeometry(s*2+.5,.06,s*2+.5),new THREE.MeshStandardMaterial({color:0x5b5940,roughness:1}));rf.position.set(0,h+1.95,0);rf.rotation.x=.09;g.add(rf);
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.geometry.applyMatrix4(new THREE.Matrix4().makeRotationY(0));}});g.position.set(x,y,z);g.rotation.y=ry;
  // one draw call for all timber
  g.updateMatrix();const geos=[];for(const m of[...g.children]){if(m.material!==W)continue;m.updateMatrix();const q=m.geometry.clone().applyMatrix4(m.matrix);const u=q.attributes.uv,p=q.attributes.position,n=q.attributes.normal;for(let i=0;i<p.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i));u.setXY(i,(ax>.5?p.getZ(i):p.getX(i))*.7,(ay>.5?p.getZ(i):p.getY(i))*.7);}geos.push(q);g.remove(m);}
  const tm=new THREE.Mesh(mergeGeometries(geos,false),W);tm.castShadow=tm.receiveShadow=true;g.add(tm);LV.root.add(g);g.updateMatrixWorld(true);LV.statics.push(tm,rf);
  const c=Math.cos(ry),sn=Math.sin(ry),T=(a,b)=>[x+a*c+b*sn,z-a*sn+b*c];const box=(a0,b0,a1,b1,y0,y1,f)=>{const p=[T(a0,b0),T(a1,b1),T(a0,b1),T(a1,b0)];LV.colliders.push({minx:Math.min(...p.map(q=>q[0])),maxx:Math.max(...p.map(q=>q[0])),minz:Math.min(...p.map(q=>q[1])),maxz:Math.max(...p.map(q=>q[1])),miny:y+y0,maxy:y+y1,...f});};
  box(-s,-s,s,s,h-.18,h,{deck:1});box(-s,-s-.05,s,-s+.08,h,h+1.05,{deck:1,rail:1});box(-s-.05,-s,-s+.08,s,h,h+1.05,{deck:1,rail:1});box(s-.08,-s,s+.05,s,h,h+1.05,{deck:1,rail:1});box(-s,s-.08,-.5,s+.05,h,h+1.05,{deck:1,rail:1});box(.5,s-.08,s,s+.05,h,h+1.05,{deck:1,rail:1});
  for(const a of[-1,1])for(const b of[-1,1])box(a*(s-.08)-.1,b*(s-.08)-.1,a*(s-.08)+.1,b*(s-.08)+.1,-.5,h-.2,{});
  const [lx,lz]=T(0,s+.5);(LV.ladders=LV.ladders||[]).push({x:lx,z:lz,y0:H(lx,lz),y1:y+h,nx:-sn,nz:-c});LV.noGrass&&LV.noGrass.push([x-.6,x+.6,z-.6,z+.6]);return{x,z,y:y+h};}
// ---------- dragging the wounded ----------
function npcLie(o,x,z,yaw){const s=makeSoldier('us',o.v??indVariant(4));if(s.gun)s.gun.visible=false;s.g.position.set(x,H(x,z),z);scene.add(s.g);const n={s,g:s.g,x,z,yaw,o,lv:LV,ph:0};(DW.npcs=DW.npcs||[]).push(n);return n;}
function npcDrop(n){scene.remove(n.g);if(n.s.mixer){const i=mixers.indexOf(n.s.mixer);if(i>=0)mixers.splice(i,1);}}
function npcClear(f){if(!DW.npcs)return;DW.npcs=DW.npcs.filter(n=>{if(f&&!f(n))return true;npcDrop(n);return false;});}
function dragObj(o,dt,dist){const S=o.st;if(!S.npc){S.npc=npcLie(o,o.at[0],o.at[1],o.yaw??1);if(o.who)for(const a of[...allies])if(a.name===o.who&&!a.net){scene.remove(a.g);const i=mixers.indexOf(a.s.mixer);if(i>=0)mixers.splice(i,1);allies.splice(allies.indexOf(a),1);}}
  const n=S.npc;if(pl.drag===n){$('prompt').style.display='none';$('tAct').style.display='none';if(pl.down||!pl.alive){pl.drag=null;return false;}
    // the body follows like a weight on a short rope: head and shoulders toward the player
    const dx=n.x-pl.pos.x,dz=n.z-pl.pos.z,d=Math.hypot(dx,dz)||1,R=2.35;const mv=Math.max(0,d-R);if(mv>0){n.x-=dx/d*mv;n.z-=dz/d*mv;n.ph+=mv;}n.yaw=Math.atan2(n.x-pl.pos.x,n.z-pl.pos.z);
    if(mv>0&&Math.floor(n.ph/.7)!==Math.floor((n.ph-mv)/.7)){sfxN({type:'bandpass',f0:380,f1:170,d:.3,vol:.12,q:1});emit('dust',new V3(n.x,groundAt(n.x,n.z)+.05,n.z),1);}
    if(d>6){pl.drag=null;return false;}if(dist(o.to[0],o.to[1])<(o.r||3)){pl.drag=null;xp('+150 COMRADE SAVED');stats.score+=150;return true;}return false;}
  const near=Math.hypot(n.x-pl.pos.x,n.z-pl.pos.z)<2.6&&!MV.swim;if(holdPrompt(near,o.label||'drag him to cover',.7,dt)){pl.drag=n;if(pl.stance)setStance(0);sfxN({type:'bandpass',f0:500,f1:240,d:.25,vol:.16,q:1});setObj('Drag him to the <b>marked position</b>');}return false;}
function poseLie(n){const s=n.s;if(!s.full)return;bonesOf(s);if(!s._ok)return;ovUndo(s);const y=groundAt(n.x,n.z),hx=n.x-Math.sin(n.yaw)*1.5,hz=n.z-Math.cos(n.yaw)*1.5,yh=groundAt(hx,hz);s.g.rotation.y=n.yaw;s.g.position.set(n.x,y+.13,n.z);s.rig.rotation.x=-Math.PI/2+clamp(Math.atan2(yh-y,1.5),-.6,.6);s._sit=1;
  const dr=pl.drag===n;ovSave(s,[...LEGS,...ARMSB]);s.g.updateMatrixWorld(true);const yaw=n.yaw,w=Math.sin(n.ph*4)*.06,br=Math.sin(time*1.6)*.02;
  aimTo(s,'LeftUpLeg','LeftLeg',.16+w,.02,1,1,yaw);aimTo(s,'LeftLeg','LeftFoot',.05,-.02,1,1,yaw);aimTo(s,'RightUpLeg','RightLeg',-.2+w,dr?.05:.55,1,1,yaw);aimTo(s,'RightLeg','RightFoot',-.04,dr?0:-.62,1,1,yaw);
  if(dr){aimTo(s,'LeftArm','LeftForeArm',.45,.35,-1,1,yaw);aimTo(s,'LeftForeArm','LeftHand',-.1,.5,-1,1,yaw);aimTo(s,'RightArm','RightForeArm',-.45,.35,-1,1,yaw);aimTo(s,'RightForeArm','RightHand',.1,.5,-1,1,yaw);}
  else{aimTo(s,'LeftArm','LeftForeArm',.75,.1+br,.6,1,yaw);aimTo(s,'LeftForeArm','LeftHand',-1,.32,.15,1,yaw);aimTo(s,'RightArm','RightForeArm',-1,-.02,.35,1,yaw);aimTo(s,'RightForeArm','RightHand',-.7,-.05,.8,1,yaw);}ovDone(s);}
// ---------- movement wrappers ----------
{const _k=mvSpeedK;mvSpeedK=function(f,r){if(pl.lad)return 0;const k=_k(f,r);return MV.swim?k*.5:pl.drag?k*.42:k;};}
{const _e=mvEye;mvEye=function(){return MV.swim&&!pl.stance?1.62:_e();};}
{const _ss=setStance;setStance=function(n){if(pl.lad)return;if(pl.drag&&n===2)return;return _ss(n);};}
{const _rp=resetPlayer;resetPlayer=function(p,y){pl.lad=null;pl.drag=null;MV.swim=false;MV.br=1;return _rp(p,y);};}
{const _gd=goDown;goDown=function(){pl.lad=null;pl.drag=null;return _gd();};}
{const _up=updPlayer;updPlayer=function(dt){
  if(pl.lad&&pl.alive)ladStep(dt);else if(pl.alive&&!pl.lad){const q=ladderNear();if(q&&!q.top&&inFwd()>.55&&(q.L.nx*-Math.sin(pl.yaw)+q.L.nz*-Math.cos(pl.yaw))>.6)ladGrab(q);}
  if(MV.swim||pl.drag){pl.fireCool=Math.max(pl.fireCool,.2);pl.adsOn=false;if(pl.drag){pl.sprint=false;tState.sprint=false;}}
  const r=_up(dt);
  if(MV.swim){const hs=Math.hypot(pl.vel.x,pl.vel.z);MV.st=(MV.st||0)+dt*(.7+hs*.55);if(Math.floor(MV.st)!==Math.floor(MV.st-dt*(.7+hs*.55))&&hs>.4&&!MV.under){sfxN({type:'bandpass',f0:900,f1:280,d:.4,vol:.13,q:.8});emit('splash',new V3(pl.pos.x+rnd(-.4,.4),MV.wy,pl.pos.z+rnd(-.4,.4)).addScaledVector(camFwdFlat(),.6),2);}}
  const un=MV.swim&&pl.pos.y+pl.eye<MV.wy-.05;if(un!==MV.under){MV.under=un;UW.style.opacity=un?1:0;try{SND.splash(3);}catch(_){}}
  MV.br=clamp(MV.br+(un?-dt/14:dt/3),0,1);if(un){UW.firstChild.firstChild.style.width=MV.br*100+'%';if(MV.br<=0){setStance(0);pl.stance=0;}}
  if(MV.t===.2){const q=ladderNear(),j=$('tJump');if(j){const l=pl.lad?'LET GO':q?(q.top?'DOWN':'LADDER'):null;if(l){j.textContent=l;j.classList.add('on');}}if(MV.swim){const c=$('tCrouch');if(c&&c.textContent!=='DIVE')c.textContent='DIVE';}else{const c=$('tCrouch');if(c&&c.textContent==='DIVE')c.textContent='CROUCH';}}
  return r;};}
{const _c=mvCam;mvCam=function(dt,hs){_c(dt,hs);if(MV.swim){camera.position.y+=Math.sin(time*2.1)*.035;camera.rotation.z+=Math.sin(time*1.5)*.018;}if(pl.lad){camera.rotation.z+=Math.sin(pl.lad.ph)*.03;camera.position.x+=Math.cos(pl.yaw)*Math.sin(pl.lad.ph)*.03;camera.position.z-=Math.sin(pl.yaw)*Math.sin(pl.lad.ph)*.03;}};}
{const _v=mvVM;mvVM=function(dt,o){_v(dt,o);const w=MV.swim||pl.lad?1:pl.drag?.8:0;MV.vm2=lerp(MV.vm2||0,w,Math.min(1,dt*8));if(MV.vm2>.004){o.y-=MV.vm2*.5;o.rx-=MV.vm2*.6;}};}
function poseSwim(s,ph,w,yaw){ovSave(s,[...LEGS,...ARMSB]);s.g.updateMatrixWorld(true);const c=Math.sin(ph),k=.5+.5*c;for(const [S,g] of [['Left',1],['Right',-1]]){aimTo(s,S+'Arm',S+'ForeArm',g*(.25+k*.9),-.1-.25*k,1-k*.9,w,yaw);aimTo(s,S+'ForeArm',S+'Hand',g*(.05+.2*k),-.25*k,1-.3*k,w,yaw);aimTo(s,S+'UpLeg',S+'Leg',g*(.12+.3*(1-k)),-.55-.2*k,-.75,w,yaw);aimTo(s,S+'Leg',S+'Foot',g*(.1+.2*k),-.35,-1,w,yaw);}}
function poseLadder(s,ph,yaw){ovSave(s,[...LEGS,...ARMSB]);s.g.updateMatrixWorld(true);const c=Math.sin(ph);for(const [S,g,k] of [['Left',1,c],['Right',-1,-c]]){aimTo(s,S+'Arm',S+'ForeArm',g*.35,.25+.55*k,.8,1,yaw);aimTo(s,S+'ForeArm',S+'Hand',-g*.15,.7+.3*k,.7,1,yaw);aimTo(s,S+'UpLeg',S+'Leg',g*.2,-.65-.5*k,.75-.4*k,1,yaw);aimTo(s,S+'Leg',S+'Foot',0,-1,-.45+.25*k,1,yaw);}}
{const _um=updPlayerModel;updPlayerModel=function(dt,hs){_um(dt,hs);const s=pModel;if(!s.full||!s._ok)return;const sw=MV.swim,ld=pl.lad,dg=!!pl.drag;if(s.handGun&&TP)s.handGun.visible=!(sw||ld||dg);if(dg&&!sw&&!ld){ovSave(s,ARMSB);s.g.updateMatrixWorld(true);const y=s.g.rotation.y;for(const [S,g] of [['Left',1],['Right',-1]]){aimTo(s,S+'Arm',S+'ForeArm',g*.12,-1,.55,1,y);aimTo(s,S+'ForeArm',S+'Hand',-g*.05,-1,.8,1,y);}s.rig.rotation.x=.3;ovDone(s);return;}if(!sw&&!ld)return;ovUndo(s);const yaw=ld?Math.atan2(ld.L.nx,ld.L.nz):pl.yaw+Math.PI;s.g.rotation.y=yaw;if(sw){{const th=.55+.45*Math.min(1,hs/2);s.rig.rotation.x=th;s.rig.position.y=1.42+.1-1.6*Math.cos(th);}s.rig.position.z=0;poseSwim(s,(MV.st||0)*Math.PI*2,1,yaw);}else{s.rig.rotation.x=0;poseLadder(s,ld.ph,yaw);}ovDone(s);};}
// ---------- first-person body: the real soldier model from the waist down ----------
let FPCAP=null;
updFPLegs=function(dt){FPL.g.visible=false;if(FPCAP)FPCAP.visible=false;if(TP){if(pModel&&pModel._fp){pModel._fp=false;pModel._bm&&pModel._bm.Spine.scale.setScalar(1);if(pModel.handGun)pModel.handGun.visible=true;}return;}
  const on=state==='play'&&pl.alive&&!pl.down&&!pl.para&&pl.pitch<-.36&&!MV.swim&&!BCAM.on;if(!on){if(pModel&&pModel._fp)pModel.g.visible=false;return;}
  const s=ensurePlayerModel();if(!s||!s.full)return;updPlayerModel(dt,Math.hypot(pl.vel.x,pl.vel.z));if(!s._ok)return;s._fp=true;s.g.visible=true;s._bm.Spine.scale.setScalar(.001);if(s.handGun)s.handGun.visible=false;
  const b=pl.stance===2?.75:pl.sit?.1:clamp(.12+(-pl.pitch-.6)*.3,.12,.3);if(!FPCAP){FPCAP=new THREE.Mesh(new THREE.SphereGeometry(.19,14,8),new THREE.MeshStandardMaterial({color:0x4a4634,roughness:1}));FPCAP.scale.set(1.02,.42,.8);scene.add(FPCAP);}FPCAP.visible=true;FPCAP.material.color.setHex(isInd()?(LV&&LV.def&&LV.def.jungle?0x66764e:0xbfa878):LV&&LV.def&&LV.def.snow?0xa09c8a:0x86805e);s.g.updateMatrixWorld(true);s._bm.Hips.getWorldPosition(FPCAP.position);FPCAP.position.x+=Math.sin(pl.yaw)*b;FPCAP.position.z+=Math.cos(pl.yaw)*b;FPCAP.position.y+=.06;FPCAP.rotation.y=pl.yaw;s.g.position.x+=Math.sin(pl.yaw)*b;s.g.position.z+=Math.cos(pl.yaw)*b;};
// ---------- enemy tactics: cover behind rocks and walls, crawling, climbing ----------
function aiClimb(e,dx,dz){if(e.vt||!e.s||!e.s.full||e.type==='mg')return false;const p=e.pos;for(let d=.25;d<=1.2;d+=.16){const x=p.x+dx*d,z=p.z+dz*d,t=topAt(x,z,p.y+2.1),h=t-p.y;if(h<.5)continue;if(h>2||t-H(x,z)<.35)return false;for(const q of [.5,.25]){const x2=x+dx*q,z2=z+dz*q,t2=topAt(x2,z2,p.y+2.4);if(t2-p.y>.4&&Math.abs(t2-t)<.7){e.vt={a:p.clone(),b:new V3(x2,t2,z2),t:0,dur:.7+.42*h};return true;}}return false;}return false;}
function aiVault(e,dt){const v=e.vt;v.t+=dt/v.dur;const k=Math.min(1,v.t),up=smooth01(k/.72),ov=smooth01((k-.42)/.58);e.pos.set(lerp(v.a.x,v.b.x,ov),lerp(v.a.y,v.b.y,up),lerp(v.a.z,v.b.z,ov));if(k>=1){e.vt=null;}}
function spotFree(x,z){for(const c of colliders){if(c.rock||c.deck)continue;if(x>c.minx-.3&&x<c.maxx+.3&&z>c.minz-.3&&z<c.maxz+.3&&c.maxy-H(x,z)>.5&&c.miny<H(x,z)+1.5)return false;}return groundAt(x,z)-H(x,z)<.45;}
function coverSpot(e,dist){const P=pl.pos,E=e.pos,eye=eyePos();let best=null,bs=1e9;const C=[];if(LV&&LV.colMeshes)for(const m of LV.colMeshes)if(m.userData.rock){const s=m.userData.sphere;C.push([s.center.x,s.center.z,s.radius*.72,s.center.y+s.radius*.5]);}
  for(const c of colliders){if(c.rock||c.deck)continue;const h=c.maxy-H((c.minx+c.maxx)/2,(c.minz+c.maxz)/2),w=Math.max(c.maxx-c.minx,c.maxz-c.minz);if(h>.65&&h<2.6&&w>.7&&w<9)C.push([(c.minx+c.maxx)/2,(c.minz+c.maxz)/2,Math.min(w,c.maxx-c.minx+c.maxz-c.minz)*.5,c.maxy]);}
  for(const [cx,cz,r,ty] of C){const d=Math.hypot(cx-E.x,cz-E.z);if(d>17+r)continue;const dx=cx-P.x,dz=cz-P.z,L=Math.hypot(dx,dz);if(L<8)continue;const x=cx+dx/L*(r+.75),z=cz+dz/L*(r+.75);const go=Math.hypot(x-E.x,z-E.z);if(go<1||go>18)continue;const sc=go+Math.abs(L-26)*.18+rnd(0,3);if(sc>=bs||ty-H(x,z)<.6||!spotFree(x,z))continue;
    if(enemies.some(o=>o!==e&&o.alive&&Math.hypot((o.target||o.pos).x-x,(o.target||o.pos).z-z)<1.6))continue;if(!blocked(new V3(x,H(x,z)+.55,z),eye))continue;bs=sc;best=new V3(x,0,z);}return best;}
{const _ts=tacticalSpot;tacticalSpot=function(e,dist,dx,dz){e.prone=false;e.inCov=false;if(CUR!==1&&dist<75&&Math.random()<.72){const c=coverSpot(e,dist);if(c){e.inCov=true;return c;}}
  const r=_ts(e,dist,dx,dz);if(r&&CUR!==1&&!e.perch&&e.s&&e.s.full&&e.s.acts.prone&&WEAPONS[e.wid].cls!=='smg'&&dist>24&&Math.random()<.42){e.prone=true;const k=Math.min(1,3.2/Math.hypot(r.x-e.pos.x,r.z-e.pos.z));r.x=lerp(e.pos.x,r.x,k);r.z=lerp(e.pos.z,r.z,k);}return r;};}
function aiSpeed(e,es){return e.prone?.95:e.inCov?4.3:es;}
function updAiPose(dt){const c=camera.position,L=[...enemies,...(typeof allies!=='undefined'?allies:[])];for(const u of L){const s=u.s;if(!s||!s.full||u._st)continue;if(!u.alive){s.pose=null;continue;}
  s.pose=u.prone?'prone':null;if(!u.prone)u._pw=0;const wy=waterAt(u.pos.x,u.pos.z),sw=wy!==null&&wy-H(u.pos.x,u.pos.z)>1.25&&groundAt(u.pos.x,u.pos.z)<wy-1;const need=u.vt||sw||(u.prone&&u.target);if(!need){if(s._ovA){ovUndo(s);s._ovA=0;s.rig.rotation.x=0;s.rig.position.y=0;}continue;}
  if((u.pos.x-c.x)**2+(u.pos.z-c.z)**2>4900)continue;bonesOf(s);if(!s._ok)continue;s._ovA=1;ovUndo(s);const yaw=u.g.rotation.y;u._ph=(u._ph||rnd(0,6))+dt*(sw?4.4:3.3);
  if(u.vt)poseClimb(s,Math.min(1,u.vt.t),yaw);else if(sw){u.pos.y=wy-1.35;s.rig.rotation.x=.9;s.rig.position.y=1.45-1.6*Math.cos(.9);poseSwim(s,u._ph,1,yaw);}else{u._pw=Math.min(1,(u._pw||0)+dt*1.6);poseCrawl(s,u._ph,smooth01(u._pw),yaw);}ovDone(s);}}
// ---------- tanks with real moving track links and turning wheels ----------
{const _ti=tankInit;tankInit=function(T){const tr=AS.node(T.g,'Tracks'),lk=AS.node(T.g,'Link'),bt=AS.node(T.g,'Belt');let bd=null;if(tr)tr.traverse(o=>{if(o.userData&&o.userData.belt)bd=o.userData.belt;});if(!tr||!lk||!bt||!bd)return _ti(T);
  T._b16=1;T._trk=[];const B=typeof bd==='string'?JSON.parse(bd):bd;let lm=null,bm=null;lk.traverse(o=>{if(o.isMesh)lm=o;});bt.traverse(o=>{if(o.isMesh)bm=o;});const n=B.pts.length;
  if(lm&&bm){const im=new THREE.InstancedMesh(lm.geometry,bm.material,n*2);im.castShadow=im.receiveShadow=true;im.frustumCulled=false;lm.updateMatrix();T._belt={im,n,B,s:0,bm,base:new THREE.Matrix4().makeTranslation(0,-.9,0).multiply(lm.matrix),on:false};im.visible=false;tr.add(im);}
  T._ax=[];tr.traverse(o=>{if(/^Axle_\d\d$/.test(o.name))T._ax.push([o,B.r[o.name.slice(0,7)]||.3]);});
  if(T.gun)T._gz=T.gun.position.z;T._rec=0;T._dust=0;T._lp=T.g.position.clone();T._yw=T.g.rotation.y;};}
const _tm=new THREE.Matrix4(),_tm2=new THREE.Matrix4();
function tankTracks(T,dt){const B=T._belt;if(!B||!T.alive)return;const p=T.g.position;T._tp=T._tp||p.clone();const mv=Math.hypot(p.x-T._tp.x,p.z-T._tp.z);if(mv<1e-4)return;const fwd=Math.sin(T.g.rotation.y)*(p.x-T._tp.x)+Math.cos(T.g.rotation.y)*(p.z-T._tp.z);T._tp.copy(p);if(mv>2)return;
  for(const [o,r] of T._ax)o.rotation.x+=fwd/r;if(p.distanceTo(camera.position)>80)return;if(!B.on){B.on=true;B.im.visible=true;B.bm.visible=false;}
  B.s=((B.s-fwd/B.B.len*B.n)%B.n+B.n)%B.n;const P=B.B.pts,n=B.n;for(let i=0;i<n;i++){const u=i+B.s,a=Math.floor(u)%n,f=u-Math.floor(u),A=P[a],C=P[(a+1)%n],Z=P[(a+n-1)%n],D=P[(a+2)%n];const y=A[0]+(C[0]-A[0])*f,z=A[1]+(C[1]-A[1])*f;let ty=(C[0]-Z[0])*(1-f)+(D[0]-A[0])*f,tz=(C[1]-Z[1])*(1-f)+(D[1]-A[1])*f;const L=Math.hypot(ty,tz)||1;ty/=L;tz/=L;
    for(let k=0;k<2;k++){_tm.identity();const e=_tm.elements;e[5]=-tz;e[6]=ty;e[9]=-ty;e[10]=-tz;e[12]=(k?1:-1)*B.B.x;e[13]=y;e[14]=z;_tm2.multiplyMatrices(_tm,B.base);B.im.setMatrixAt(i*2+k,_tm2);}}
  B.im.instanceMatrix.needsUpdate=true;}
{const _ug=updGfx;updGfx=function(dt){if(state==='play'||state==='cine'){if(LV&&LV.tanks)for(const T of LV.tanks)if(T._b16)tankTracks(T,dt);}_ug(dt);try{if(state==='play'||state==='cine'){updAiPose(dt);if(DW.npcs)for(const n of DW.npcs)poseLie(n);}else if(MV.under){MV.under=false;UW.style.opacity=0;}}catch(e){if(!updGfx._w4){updGfx._w4=1;console.warn('B19 Error',e.stack);}}};}

// ---------- Chapters II-V: one story, carried in Arjun's pocket ----------
const Q=(id,who,t)=>[who,t,id];
const STORY={
 101:{c:[0,88],shell:true,shots:[[Q('i1_11','ARJUN','Maa... yahan ret hi ret hai. Par subah ki hawa mein, kabhi kabhi Pauri ki khushboo aati hai.')],[Q('i1_17','SEPOY MATHURA DAS','Havildar sahab, yeh chai hai ya ret ka sharbat?'),Q('i1_12','SUBEDAR GURDEV','Pee le, puttar. Kal subah yeh chai bhi naseeb na ho.')],[Q('i1_13','NAIK IQBAL','Kise likh raha hai, Arjun? Maa ko?'),Q('i1_14','ARJUN','Haan. Likha hai... sab theek hai.'),Q('i1_15','NAIK IQBAL','Jhooth likhna bhi ek hunar hai, yaara.')]]},
 102:{c:[0,89],shots:[[Q('i2_11','ARJUN','Do saal ho gaye, Maa. Registaan se pahadon tak. Negi ki chitthi ab bhi meri jeb mein hai.')],[Q('i2_12','SEPOY MATHURA DAS','Itni thand! Rome jaana tha... seedha swarg bhej rahe hain.'),Q('i2_13','RFN. DIL BAHADUR','Mera gaon isse ooncha hai. Wahan bachche aisi pahadi pe bakri charaate hain.')],[Q('i2_14','SUBEDAR GURDEV','Bam gire, deewarein tooti. Par toote patthar aur achchhi aad dete hain... dushman ko.')]]},
 103:{c:[2,18],shots:[[Q('i3_10','SEPOY MATHURA DAS','Rasoi wale ko rifle de di! Ab dushman bhookha marega ya hum?')],[Q('i3_11','NAIK IQBAL','Zainab ki chitthi aayi hai, Arjun. Pehli baar khud likhi hai. Sirf ek shabd... Abbu.')],[Q('i3_12','ARJUN','Toh uske liye... aaj raat zinda rehna hai.')]]},
 104:{c:[-4,84],kundan:true,shots:[[Q('i4_9','SEPOY KUNDAN NEGI','Sepoy Kundan Negi, reporting, Havildar sahab! Mere bhai Libya mein the.')],[Q('i4_10','ARJUN','Negi... Lansdowne ke?'),Q('i4_11','SEPOY KUNDAN NEGI','Haan ji. Aap unhe jaante the?'),Q('i4_12','ARJUN','Jung ke baad... tujhe kuch dena hai.')],[Q('i4_13','NAIK IQBAL','Bata de use, Arjun.'),Q('i4_14','ARJUN','Aaj nahi, Iqbal. Aaj use ladna hai.')]]},
 105:{c:[0,64],kundan:true,shell:true,shots:[[Q('i5_9','ARJUN','Maa, shayad yeh meri aakhri chitthi ho. Agar ho... toh jaan lena, main ghar ke bahut paas hoon.')],[Q('i5_10','SEPOY MATHURA DAS','Tennis court pe jung? Pehle racket toh dete!')],[Q('i5_11','SEPOY KUNDAN NEGI','Havildar sahab, woh jo dena tha... kal mil sakta hai?'),Q('i5_12','ARJUN','Kal. Vaada raha.')]]}};
const SEAT={'NAIK IQBAL':0,'SUBEDAR GURDEV':1,'RFN. DIL BAHADUR':2,'SEPOY MATHURA DAS':3,'ARJUN':4};
for(const n of [102,103,104,105]){const L=LEVELS[n],_b=L.build,q=STORY[n];L.build=function(B){LV.noGrass&&LV.noGrass.push([q.c[0]-4.5,q.c[0]+4.5,q.c[1]-4.5,q.c[1]+4.5]);_b(B);dwCamp(q.c[0],q.c[1]);};}
function campIntro(def,q){const C=new V3(q.c[0],H(q.c[0],q.c[1]),q.c[1]),S0=DW.seats;const dur=l=>VODUR[l[2]]||Math.max(2.2,l[1].length/14);const at=i=>new V3(S0[i].x,S0[i].y+.62,S0[i].z);const KP=(()=>{const s=S0[4],dx=C.x-s.x,dz=C.z-s.z,d=Math.hypot(dx,dz);const x=C.x+dx/d*2.1,z=C.z+dz/d*2.1;return new V3(x,H(x,z)+1.5,z);})();
  const head=who=>who==='SEPOY KUNDAN NEGI'?KP.clone():at(SEAT[who]??4);
  const cast=()=>{DW.cast=[];for(let i=0;i<5;i++){const a=spawnAlly(S0[i].x,S0[i].z,S0[i].x,S0[i].z);if(i===4)a.name='ARJUN';allySit(a,S0[i].x,S0[i].y,S0[i].z,S0[i].yaw,i);a._st.t=9;a._st.hold=1;a._st.rest=1;DW.cast.push(a);}if(q.kundan){const a=spawnAlly(KP.x,KP.z,KP.x,KP.z);a.name='SEPOY KUNDAN NEGI';a.target=null;a.crouch=0;a.g.rotation.y=Math.atan2(S0[4].x-KP.x,S0[4].z-KP.z);DW.cast.push(a);}};
  const uncast=()=>{if(DW.cast){for(const a of DW.cast){scene.remove(a.g);const m=mixers.indexOf(a.s.mixer);if(m>=0)mixers.splice(m,1);const i=allies.indexOf(a);if(i>=0)allies.splice(i,1);}DW.cast=null;}};
  const fire=()=>{if(DW.fire)DW.fire.intensity=5+Math.sin(time*17)*.9+Math.sin(time*31)*.7;if(DW.cast)for(const a of DW.cast)if(!a._st){a.target=null;a.crouch=0;}};
  // look across the fire at whoever is speaking
  const view=(who,k)=>{const h=head(who),d=new V3(C.x-h.x,0,C.z-h.z).normalize(),sd=new V3(d.z,0,-d.x);const p=h.clone().addScaledVector(d,2.2-k*.3).addScaledVector(sd,1.25-k*.2);p.y=Math.max(H(p.x,p.z)+.95,h.y+.12);return{p,l:h.clone().add(new V3(0,-.08,0))};};
  const out=[];q.shots.forEach((ls,si)=>{let t=si?.45:2.4;const subs=[];for(const l of ls){subs.push([t,l[0],l[1],dur(l),l[2]]);t+=dur(l)+.45;}
    out.push({dur:t+.25,subs,upd:fire,start:()=>{if(!si){cast();levelTitleCard(def);}camera.fov=si?36:46;camera.updateProjectionMatrix();},end:()=>{if(!si)$('title').style.opacity=0;},
      cam:(k,tt)=>{if(!si){const a=C.clone().add(new V3(-9,0,10)),b=C.clone().add(new V3(-4.2,0,5.4));a.y=Math.max(H(a.x,a.z)+1.4,C.y+3.2);b.y=Math.max(H(b.x,b.z)+1.1,C.y+1.7);return{p:lp(a,b,ease(k)),l:C.clone().add(new V3(0,lerp(1.4,.8,k),0))};}let cur=ls[0];for(const s of subs)if(tt>=s[0]-.25)cur=[s[1]];return view(cur[0],k);}});});
    if(q.shell)out.push({dur:2.6,start:()=>{camera.fov=50;camera.updateProjectionMatrix();const d=C.clone().add(new V3(14,0,-18));d.y=H(d.x,d.z);SND.whistle(30);setTimeout(()=>{if(state==='cine')explode(d,true,null);},650);setTimeout(()=>{if(state==='cine')for(const a of DW.cast||[])if(a._st){a._st.hold=0;a._st=null;if(a.s.handGun)a.s.handGun.visible=true;}},900);},cam:k=>({p:lp(C.clone().add(new V3(-3.5,1.9,7)),C.clone().add(new V3(-2.5,2.1,5.5)),ease(k)),l:lp(C.clone().add(new V3(3,1.5,-6)),C.clone().add(new V3(6,2,-12)),ease(k))}),upd:fire});
  const L=out[out.length-1],e0=L.end;L.end=()=>{e0&&e0();uncast();$('title').style.opacity=0;};return out;}
{const _li=levelIntroCine;levelIntroCine=function(def){const n=CUR;if(STORY[n]&&LEVELS[n]===def&&!NET.on&&!MODE&&DW.seats)try{return campIntro(def,STORY[n]);}catch(e){console.warn('B19 Error intro',e.stack);}return _li(def);};}
{const _so=startLevelObjective;startLevelObjective=function(i){const o0=LV&&LV.def.objectives[i];pl.drag=null;if(o0)npcClear(n=>n.o===o0||LV.def.objectives.indexOf(n.o)>=i);const r=_so(i);if(!LV||!STORY[CUR]||MODE)return r;
  if(STORY[CUR].kundan&&!NET.client&&!allies.some(a=>a.alive&&a.name==='SEPOY KUNDAN NEGI')){const x=pl.pos.x+1.6,z=pl.pos.z+1.8;const a=spawnAlly(x,z,x,z);a.name='SEPOY KUNDAN NEGI';a.hero=true;}return r;};}
{const _cd=clearDynamic;clearDynamic=function(){DW.npcs&&npcClear();pl.drag=null;pl.lad=null;return _cd();};}
window.__b19={audio:()=>{try{audioInit();}catch(e){return e.message}return !!A.ctx},waterAt,ladderNear,ladGrab,coverSpot,STORY,tower,get npcs(){return DW.npcs}};
{const _su=setupMission;setupMission=function(){setGroundSet(BASE,['grass','soil','sand','rock'],texCap(1024,512,512),isTouch?4:8);return _su();};}
/* ==== B19 END */
/* ==== B20 FACES, HEADGEAR, BARK ==== */
// jaws that move while a line is spoken: the rest-pose head is read in metres and the lower jaw swings about the ear
const uTalk={value:0};const TALK={who:null,t:0,amp:0,bark:null,barkT:0};
function jawPatch(m,B){if(!m||m.userData.jaw)return;m.userData.jaw=1;m.userData.wea=m.userData.wea||1;const p0=m.onBeforeCompile,k0=m.customProgramCacheKey?m.customProgramCacheKey.bind(m):()=>'';const uB={value:B};
  m.onBeforeCompile=function(sh,r){p0&&p0.call(this,sh,r);sh.uniforms.uTalk=uTalk;sh.uniforms.uJB=uB;
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uTalk;uniform mat4 uJB;varying vec3 vJP;').replace('#include <begin_vertex>',`#include <begin_vertex>
{vec3 q=(uJB*vec4(position,1.)).xyz;vJP=q;if(uTalk>.004){float ax=abs(q.x);float lip=smoothstep(1.6255,1.6225,q.y),soft=smoothstep(1.646,1.606,q.y);float w=mix(lip,soft,smoothstep(.018,.046,ax));w*=smoothstep(1.505,1.560,q.y)*smoothstep(-.005,.045,q.z);
float a=uTalk*.115*w;vec3 d=vec3(0.,-a*(q.z-.005),a*(q.y-1.650));mat3 J=mat3(uJB);transformed+=(transpose(J)*d)/max(1e-9,dot(J[0],J[0]));}}`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uTalk;varying vec3 vJP;').replace('#include <color_fragment>',`#include <color_fragment>
{float mo=smoothstep(.0021,.0008,abs(vJP.y-1.6240))*smoothstep(.026,.018,abs(vJP.x))*step(.07,vJP.z);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.028,.008,.007),mo*clamp(uTalk*2.4,0.,1.)*.95);}`);};
  m.customProgramCacheKey=()=>k0()+'|jaw';m.needsUpdate=true;}
function faceRig(root){root.updateMatrixWorld(true);const I=new THREE.Matrix4().copy(root.matrixWorld).invert();root.traverse(o=>{if(!o.isSkinnedMesh||!o.skeleton||Array.isArray(o.material)||!/^skin/i.test(o.material.name||''))return;const h=o.skeleton.bones.findIndex(b=>/(^|:|_)Head$/.test(b.name));if(h<0)return;
  jawPatch(o.material,new THREE.Matrix4().multiplyMatrices(I,o.skeleton.bones[h].matrixWorld).multiply(o.skeleton.boneInverses[h]));o.userData.jaw=1;});}
{const _w=weatherize;weatherize=function(root,url){_w(root,url);if(/us_soldier|axis_soldier|chars\//.test(String(url)))try{faceRig(root);}catch(e){console.warn('B20 Error face',e.message);}};}
{const _ms=makeSoldier;makeSoldier=function(...a){const s=_ms.apply(this,a);const r=s&&(s.rig||s.g||s.root);if(r&&r.traverse){const T=s.talkU={v:0};r.traverse(o=>{if(o.isMesh&&o.userData.jaw)o.onBeforeRender=(re,sc,ca,ge,m)=>{if(uTalk.value!==T.v){uTalk.value=T.v;m.uniformsNeedUpdate=true;}};});}return s;};}
{const _ch=chat;chat=function(who,text,id){if(who){TALK.bark=who;TALK.barkT=Math.max(.8,Math.min(3.2,String(text).length/15));}return _ch(who,text,id);};}
const sameMan=(a,w)=>!!w&&!!a&&(a===w||w.endsWith(' '+a)||a.endsWith(' '+w));
function updTalk(dt){TALK.t+=dt;TALK.barkT=Math.max(0,TALK.barkT-dt);const t=TALK.t;const syl=Math.max(0,Math.sin(t*15.5+Math.sin(t*3.1)*2.2))*(.55+.45*Math.sin(t*6.3+1.2)),amp=clamp(.12+syl,0,1)*(Math.sin(t*2.05)>-.86?1:.05);
  const w=subT>.35&&curSub?curSub.who:null;const go=a=>{const T=a&&a.s&&a.s.talkU;if(!T)return;const on=a.alive!==false&&(sameMan(a.name,w)||(TALK.barkT>0&&sameMan(a.name,TALK.bark)));const v=on?amp:0;T.v=Math.abs(v-T.v)<.01?v:T.v+(v-T.v)*Math.min(1,dt*22);if(!on&&T.v<.01)T.v=0;};
  for(const a of allies)go(a);if(DW.npcs)for(const a of DW.npcs)go(a);for(const e of enemies)if(e.boss)go(e);}
{const _us=updSubs;updSubs=function(dt){_us(dt);updTalk(dt);};}
// baked turban, steel helmet and felt hat (with hair, beards and moustaches)
const HGS={};const HGK={pagri:['pagri',0xbcae8a],pagriO:['pagri',0x77765a],brodie:['brodie',0x646846],brodieS:['brodie',0xb0a27c],brodieJ:['brodie',0x59623f],slouch:['slouch',0x716c55]};
{const _lp=loadProps;loadProps=async function(){const L=mkLoader();await Promise.all([_lp(),...['pagri','brodie','slouch'].map(async k=>{try{const g=await L.loadAsync(BASE+'models/gear/hg_'+k+'.glb');await capTex(g.scene,texCap(512,512,256));HGS[k]=g.scene;}catch(e){console.warn('B20 gear',k,e.message);}})]);if(PROPS.sherman)PROPS.sherman.traverse(o=>{if(o.isMesh&&/_Baked$/.test(o.material.name||''))o.material.color.setRGB(.36,.41,.45);});};}
{const _hg=headgear;headgear=function(kind){const q=HGK[kind];if(!q||!HGS[q[0]])return _hg(kind);const g=new THREE.Group(),c=HGS[q[0]].clone(true);c.updateMatrixWorld(true);g.add(c);g.userData.fit=1;
  c.traverse(o=>{if(!o.isMesh)return;const m=o.material.clone();m.color.setHex(q[1]);const F=new THREE.Color(q[1]);
    // cloth and steel take the uniform colour; the dark hair and the strap keep their own
    m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
{vec3 raw=diffuseColor.rgb/max(diffuse,vec3(.001));float sat=max(raw.r,max(raw.g,raw.b))-min(raw.r,min(raw.g,raw.b));float own=max(smoothstep(.10,.04,raw.g),smoothstep(.05,.12,sat));diffuseColor.rgb=mix(diffuseColor.rgb,raw,own);}`);};
    m.customProgramCacheKey=()=>'gear';m.side=THREE.DoubleSide;const B=new THREE.Matrix4().makeTranslation(0,1.755,.022).multiply(o.matrixWorld);jawPatch(m,B);o.material=m;o.userData.jaw=1;o.castShadow=true;});return g;};}
// bark for the tall jungle trees and palms
{const mk=VEGM.bark;VEGM.bark=()=>{const m=mk();const draw=(x,w,h,b)=>{x.fillStyle=b?'#808080':'#5d5244';x.fillRect(0,0,w,h);const W=f=>{for(const ox of[-w,0,w])for(const oy of[-h,0,h]){x.save();x.translate(ox,oy);f();x.restore();}};
    for(let i=0;i<1300;i++){const X=rnd(0,w),Y=rnd(0,h),L=rnd(12,60),l=rnd(0,1),a=rnd(-4,4),c=rnd(-4,4),e=rnd(-3,3);x.strokeStyle=b?`rgba(${l*255|0},${l*255|0},${l*255|0},.30)`:`rgba(${44+l*86|0},${38+l*76|0},${31+l*62|0},.34)`;x.lineWidth=rnd(1,3.5);W(()=>{x.beginPath();x.moveTo(X,Y);x.bezierCurveTo(X+a,Y+L*.3,X+c,Y+L*.6,X+e,Y+L);x.stroke();});}
    for(let i=0;i<120;i++){const X=rnd(0,w),Y=rnd(0,h),L=rnd(30,120),a=rnd(-7,7),c=rnd(-7,7),e=rnd(-6,6);x.strokeStyle=b?'rgba(0,0,0,.6)':'rgba(24,19,14,.45)';x.lineWidth=rnd(.8,3);W(()=>{x.beginPath();x.moveTo(X,Y);x.bezierCurveTo(X+a,Y+L*.3,X+c,Y+L*.7,X+e,Y+L);x.stroke();});}
    if(!b)for(let i=0;i<16;i++){const X=rnd(0,w),Y=rnd(0,h),R=rnd(14,44);W(()=>{const g=x.createRadialGradient(X,Y,0,X,Y,R);g.addColorStop(0,'rgba(76,88,52,.38)');g.addColorStop(1,'rgba(76,88,52,0)');x.fillStyle=g;x.fillRect(X-R,Y-R,R*2,R*2);});}};
  const wrap=(t,srgb)=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,5);t.anisotropy=4;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t;};m.color.setHex(0xd9d4ca);m.map=wrap(ctex(256,512,(x,w,h)=>draw(x,w,h,0)),1);if(S.quality!=='low'){m.bumpMap=wrap(ctex(256,512,(x,w,h)=>draw(x,w,h,1)));m.bumpScale=2.2;}return m;};}
// daylight bouncing around inside houses: ceilings and beams are no longer pure black
const INT_M=[];{const _w=weatherize;weatherize=function(root,url){_w(root,url);if(!/buildings\//.test(String(url)))return;root.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){const k={Timber_Dark:.6,Floorboards:.42,Plaster_Interior:.10,Bed_Linen:.08}[m&&m.name];if(!k||!m.emissive||INT_M.some(q=>q[0]===m))continue;m.emissive.setHex(0xfff0dc);m.emissiveMap=m.map;m.emissiveIntensity=k;m.needsUpdate=true;INT_M.push([m,k]);}});};}
{const _uw=updWeather01;updWeather01=function(){_uw();const e=ENV[ENV_CUR]||{};const f=e.night?.12:/dusk|dawn|cassino/i.test(ENV_CUR||'')?.6:1;for(const [m,k] of INT_M)m.emissiveIntensity=k*f;};}
window.__b20={TALK,uTalk,HGS,updTalk};
/* ==== B20 END */
function stoneGeo21(){if(stoneGeo21.g)return stoneGeo21.g;const g=BGU.mergeVertices(new THREE.IcosahedronGeometry(1,1).deleteAttribute('normal').deleteAttribute('uv'));const P=g.attributes.position,u=new Float32Array(P.count*2);for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i);const k=.86+.16*Math.sin(x*4.1+z*2.3)+.13*Math.sin(y*5.3+x*3.7)+.08*Math.sin(z*8.1+y*2);P.setXYZ(i,x*k,Math.max(-.5,y*k)*(y>.45?.86:1),z*k*.94);u[i*2]=x*.5+z*.3;u[i*2+1]=y*.5+z*.4;}g.setAttribute('uv',new THREE.BufferAttribute(u,2));g.computeVertexNormals();return stoneGeo21.g=g;}
function stoneMat21(def){const k=/desert/.test(def.env||'')?0xffd9a0:/jungle/.test(def.env||'')?0xb8b8a0:0xe0d8c8;const m=new THREE.MeshStandardMaterial({color:k,roughness:.95,map:new THREE.TextureLoader().load(BASE+'textures/gnd_rock.webp')});m.map.wrapS=m.map.wrapT=THREE.RepeatWrapping;m.map.colorSpace=THREE.SRGBColorSpace;return m;}
/* ==== B21 WORLD: raymarched skies, Blender horizons, churning smoke, grown trees ==== */
const TXL=u=>new THREE.TextureLoader().loadAsync(BASE+'textures/'+u+'.webp');
// ---- skies: rendered offline with real cloud volumes, sun and moon placed where the light comes from ----
const SKYC={};let skyReq=0;
function setSkyTex(t){scene.background=t;PMG=PMG||new THREE.PMREMGenerator(renderer);const o=PENV;PENV=PMG.fromEquirectangular(t);scene.environment=PENV.texture;if(o)o.dispose();}
async function loadSky(name){if(SKYC[name])return SKYC[name];const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=BASE+'textures/sky/'+name+'.webp';});
  const W=Math.min(im.width,texCap(3072,2048,1536)),k=W/im.width,Hh=W/2,ih=Math.round(im.height*k);const c=document.createElement('canvas');c.width=W;c.height=Hh;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,0,0,W,ih);x.drawImage(im,0,im.height-2,im.width,1,0,ih-1,W,Hh-ih+1);
  const t=new THREE.CanvasTexture(c);t.mapping=THREE.EquirectangularReflectionMapping;t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;for(const o in SKYC){SKYC[o].dispose();delete SKYC[o];}return SKYC[name]=t;}
{const _as=applySkyMode;applySkyMode=function(name){_as(name);const id=++skyReq,e=ENV[name];if(S.sky!=='painted'||!e||e.inside)return;loadSky(name).then(t=>{if(id===skyReq&&S.sky==='painted')setSkyTex(t);}).catch(()=>{});};}
{const _ae=applyEnv;applyEnv=function(name){_ae(name);const e=ENV[name];if(e&&e.night&&!e.inside)SUN_DIR.setFromSphericalCoords(1,THREE.MathUtils.degToRad(52),THREE.MathUtils.degToRad(-42));horizonSet(name);};}
// more bounce light at dusk and by moonlight, so shadows keep their detail
for(const [k,h,c,g] of [['dusk',3.7,0xa89c9c,0x6a5644],['hillDusk',3.7,0xa8a09c,0x605844],['cassino',2.0,0,0],['night',2.7,0x8c98b4,0x4c4c58],['snowNight',3.6,0x7e88a0,0x565c6c],['jungleNight',3.0,0x8e94a4,0x4e4c44],['dawn',1.75,0,0]]){const e=ENV[k];e.hemiI=h;if(c)e.hemiS=c;if(g)e.hemiG=g;}
// ---- horizon: distant country modelled in Blender, tinted by the level's own light and fog ----
const HZT={2:'farm',3:'city',4:'farm',5:'farm',6:'mount',7:'mount',8:'mount',9:'farm',10:'mount',11:'farm',101:'desert',102:'italy',103:'jungle',104:'jungle',105:'jungle'};
const HZC={farm:[0xb0a468,0x46582a],city:[0xc2b498,0x545a5e],mount:[0x8a8468,0x2c4030],desert:[0xd8b884,0x6e6a40],italy:[0xa89468,0x4a5430],jungle:[0x8a8450,0x36562a]};
const HZ=(()=>{const R=100,lo=-1.5*Math.PI/180;const g=new THREE.CylinderGeometry(R,R,1,64,6,true);const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthTest:false,depthWrite:false,fog:false,transparent:false,blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    uniforms:{t:{value:null},cA:{value:new THREE.Color()},cB:{value:new THREE.Color()},uS:{value:new THREE.Color()},uH:{value:new THREE.Color()},uF:{value:new THREE.Color()},uSnow:{value:0},uD:{value:1}},
    vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D t;uniform vec3 cA,cB,uS,uH,uF;uniform float uSnow,uD;varying vec2 vU;void main(){vec4 p=texture2D(t,vec2(vU.x*2.,vU.y));if(p.a<.01)discard;float L=p.r*p.r;vec3 c=mix(cA,cB,p.b);c=mix(c,mix(vec3(.80,.84,.90),vec3(.42,.48,.52),p.b),uSnow*.8);c*=L*2.1*(uS+uH);float h=1.-pow(1.-p.g,uD);c=mix(c,uF,clamp(h*.97+.05,0.,1.));gl_FragColor=vec4(c,p.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});const o=new THREE.Mesh(g,m);o.frustumCulled=false;o.renderOrder=-9e5;o.visible=false;o.userData={R,lo,key:null};
  o.onBeforeRender=(r,sc,cam)=>{o.position.set(cam.position.x,cam.position.y+o.userData.cy,cam.position.z);o.updateMatrixWorld(true);const u=m.uniforms;if(scene.fog)u.uF.value.copy(scene.fog.color).multiplyScalar(o.userData.fk);u.uS.value.copy(sun.color).multiplyScalar(sun.intensity*.17);u.uH.value.copy(hemi.color).multiplyScalar(hemi.intensity*.17);};
  scene.add(o);return o;})();
const HZTEX={};
function horizonSet(name){const e=ENV[name];const n=typeof CUR!=='undefined'?HZT[CUR]:null;if(!e||e.inside||!n||window.__oldLook){HZ.visible=false;return;}
  const hi=(n==='farm'?9:15)*Math.PI/180,y0=Math.tan(HZ.userData.lo)*100,y1=Math.tan(hi)*100;HZ.scale.y=y1-y0;HZ.userData.cy=(y0+y1)/2;const u=HZ.material.uniforms;u.cA.value.setHex(HZC[n][0]);u.cB.value.setHex(HZC[n][1]);u.uSnow.value=/snow/i.test(name)?1:0;HZ.userData.fk=e.night?1:.86;u.uD.value=/rain|snow$/.test(name)?2.2:/overcast|jungle$/.test(name)?1.35:1;
  HZ.userData.key=n;const go=t=>{if(HZ.userData.key===n){u.t.value=t;HZ.visible=true;}};if(HZTEX[n])return go(HZTEX[n]);HZ.visible=false;TXL('hz_'+n).then(t=>{t.wrapS=THREE.RepeatWrapping;t.colorSpace=THREE.NoColorSpace;t.anisotropy=4;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;HZTEX[n]=t;go(t);}).catch(()=>{});}
{const _la=typeof captureM1==='function'?captureM1:null;}
// ---- smoke: sixteen frames of a churning, side-lit cloud ----
TXL('puff').then(t=>{t.colorSpace=THREE.NoColorSpace;t.flipY=true;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.needsUpdate=true;const m=GX_SM.material;m.uniforms.uPuff={value:t};m.uniforms.uFlip={value:1};
  m.vertexShader=m.vertexShader.replace('varying float vFog;','varying float vFog;varying float vSd;').replace('float ang=a0.w*6.283+uTime*.05*(fract(ph)-.5);','float ang=(fract(ph*3.1)-.5)*.9;size*=1.32;vSd=fract(ph*7.3);').replace('gl_Position=projectionMatrix','if(k>3.5&&k<4.5)vSd=0.;gl_Position=projectionMatrix');
  m.fragmentShader=m.fragmentShader.replace('varying float vFog;','varying float vFog;varying float vSd;uniform float uFlip;vec4 puff(vec2 u,float f){f=mod(floor(f),16.);vec2 c=vec2(mod(f,4.),3.-floor(f/4.));return texture2D(uPuff,(c+clamp(u,.01,.99))*.25);}').replace('vec4 t=texture2D(uPuff,vUv);','float fr=(vSd+vA*1.1)*16.;vec2 pu=vec2(uFlip>0.?vUv.x:1.-vUv.x,vUv.y);vec4 t=mix(puff(pu,fr),puff(pu,fr+1.),fract(fr));')
    .replace('col=base*(uAmb*1.15+uSun*(.2+.55*t.r));','col=base*(uAmb*1.25*(.25+.75*t.g)+uSun*(.10+1.05*t.r));').replace('a=min(1.,t.a*1.25)*fade;','a=t.a*fade*.96;');
  m.needsUpdate=true;const R=new V3();GX_SM.onBeforeRender=(r,sc,cam)=>{R.setFromMatrixColumn(cam.matrixWorld,0);m.uniforms.uFlip.value=R.dot(SUN_DIR)>=0?1:-1;};}).catch(()=>{});
// ---- grown trees ----
const T21={};
async function loadTrees(){const L=mkLoader();const [bk,bn]=await Promise.all([TXL('bark'),TXL('barkn')]);for(const t of[bk,bn]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;t.needsUpdate=true;}bk.colorSpace=THREE.SRGBColorSpace;
  T21.bark=new THREE.MeshStandardMaterial({map:bk,normalMap:bn,normalScale:new THREE.Vector2(1.1,1.1),roughness:.96,envMapIntensity:.6});const lm=T21.leaf=foliageMat('boughs').clone();{const b=foliageMat('boughs');lm.onBeforeCompile=b.onBeforeCompile;lm.map=b.map;lm.vertexColors=true;lm.color.setHex(0xffffff);lm.emissive.setHex(0x0b1006);lm.customProgramCacheKey=()=>'boughs21';}
  for(const k of['oak','canopy']){const g=await L.loadAsync(BASE+'models/nature/t_'+k+'.glb');g.scene.updateMatrixWorld(true);const o={};g.scene.traverse(q=>{if(q.isMesh){const ge=q.geometry.clone();const G=new THREE.BufferGeometry();for(const a of['position','normal','uv','color']){const A=ge.attributes[a];if(!A)continue;const n=a==='color'?3:A.itemSize,f=new Float32Array(A.count*n);const GT=['getX','getY','getZ'];for(let j=0;j<n;j++){const q0=GT[j];for(let i=0;i<A.count;i++)f[i*n+j]=A[q0](i);}G.setAttribute(a,new THREE.BufferAttribute(f,n));}G.setIndex(ge.index);G.applyMatrix4(q.matrixWorld);o[/leaf|leaves/i.test(q.name)||(q.parent&&/leaves/i.test(q.parent.name))?'leaf':'bark']=G;}});T21[k]=o;}}
{const _lp=loadProps;loadProps=async function(){await Promise.all([_lp(),loadTrees().catch(e=>console.warn('B21 Error trees',e.message))]);};}
{const _fn=foliageNear;foliageNear=function(k){if(k==='oak'&&T21.oak&&T21.oak.leaf){return FOLN.oak21||(FOLN.oak21=[{g:T21.oak.leaf,m:T21.leaf},{g:T21.oak.bark,m:T21.bark}]);}const o=_fn(k);if(k==='hedge'&&T21.leaf&&!o._h){o._h=1;const g=o[0].g,u=g.attributes.uv,P=g.attributes.position,n=u.count,c=new Float32Array(n*3);for(let i=0;i<n;i++){const q=((i/6|0)*7)%2;u.setXY(i,u.getX(i)*.5+q*.5,u.getY(i)*.5+.5);const v=Math.min(1,.38+Math.max(0,P.getY(i))*.27+Math.hypot(P.getX(i),P.getZ(i))*.12);c[i*3]=c[i*3+1]=c[i*3+2]=v;}g.setAttribute('color',new THREE.BufferAttribute(c,3));o[0]={g,m:T21.leaf};}if(T21.bark&&!o._b){o._b=1;for(const q of o)if(!q.g.attributes.uv){const P=q.g.attributes.position,n=P.count,u=new Float32Array(n*2);for(let i=0;i<n;i++){u[i*2]=Math.atan2(P.getZ(i),P.getX(i))/6.2832*3;u[i*2+1]=P.getY(i)*.45;}for(let i=0;i+2<n;i+=3){const m=Math.max(u[i*2],u[i*2+2],u[i*2+4]);for(let j=0;j<3;j++)if(m-u[(i+j)*2]>1.5)u[(i+j)*2]+=3;}q.g.setAttribute('uv',new THREE.BufferAttribute(u,2));q.m=T21.bark;}}return o;};}
{const _lg=lodGeo;lodGeo=function(k){if(k==='oak'&&!window.__oldTrees)return LODG.oak21||(LODG.oak21={g:foliageCards(13.59,0,12.28,3,1),m:foliageMat('oakfar')});return _lg(k);};}
{const _vg=vegGeo;vegGeo=function(k){if(k==='canopy'&&T21.canopy&&T21.canopy.leaf)return VEG.gcan21||(VEG.gcan21=(()=>{const s=g=>{const q=g.clone();q.scale(.86,.80,.86);return q;};return [[s(T21.canopy.bark),'bark21'],[s(T21.canopy.leaf),'crown21']];})());
    if(k==='palm'&&!VEG.gpalm21){VEG.gpalm21=1;const tr=new THREE.CylinderGeometry(.12,.20,8,9,22);tr.translate(0,4,0);{const P=tr.attributes.position;for(let i=0;i<P.count;i++){const y=P.getY(i),q=1+.13*Math.abs(Math.sin(y*8.6))+Math.exp(-y*2.2)*.7;P.setX(i,P.getX(i)*q+Math.pow(y/8,2)*1.1);P.setZ(i,P.getZ(i)*q);}tr.computeVertexNormals();const u=tr.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*2,u.getY(i)*7);}
      const fr=[];for(let i=0;i<19;i++){const lv=i%3;const f=bendPlane(1.25,3.4+rnd(-.3,.3),7,1.05+lv*.32,.42);f.rotateX(-Math.PI*(.04+lv*.13)-rnd(0,.1));f.rotateY(i*2.399+rnd(-.12,.12));f.translate(1.1,7.92+(2-lv)*.05,0);fr.push(f);}VEG.gpalm=[[tr,'bark21'],[mergeGeos(fr),'frond']];}
    return _vg(k);};}
VEGM.bark21=()=>T21.bark||VEGM.bark();VEGM.crown21=()=>T21.leaf;
{const A={frond:'fol_palm',leaf:'fol_banana',bam:'fol_bam'},_vt=vegTex;vegTex=function(k){if(!A[k])return _vt(k);if(VEG['t21'+k])return VEG['t21'+k];const t=VEG['t21'+k]=new THREE.TextureLoader().load(BASE+'textures/'+A[k]+'.webp');t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;};
 const _vm=vegMat;vegMat=function(k,t){const m=_vm(k,t);if(!m.userData.b21){m.userData.b21=1;m.alphaTest=.4;m.roughness=.62;m.color.setRGB(1.12,1.1,1.05);m.onBeforeCompile=sh=>{sh.uniforms.uWT=GX_WT;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uWT;').replace('#include <begin_vertex>',`#include <begin_vertex>
      #ifdef USE_INSTANCING
      {vec3 w=instanceMatrix[3].xyz;float h=max(0.,position.y-.6);float g=sin(uWT*1.2+w.x*.21+w.z*.13);transformed.x+=g*h*.012+sin(uWT*2.9+position.z*2.+w.x)*.05*length(position.xz)*.35;transformed.y+=sin(uWT*2.3+position.x*1.7+w.z)*.045*length(position.xz);}
      #endif`);};m.customProgramCacheKey=()=>'veg21';}return m;};}
// jungle giants far from the fighting are shown as flat views of the same tree
VEGM.cfar21=()=>foliageMat('canopyfar');
{const _vf=vegFlush;vegFlush=function(){const v=LV&&LV.veg&&LV.veg.canopy;if(v&&v.length&&T21.canopy&&T21.canopy.leaf){const d=LV.def,pts=[[d.start[0],d.start[1]],[0,0]];for(const o of d.objs||d.objectives||[]){for(const q of [o.pos,o.at,...(o.targets||[])])if(Array.isArray(q)&&typeof q[0]==='number')pts.push([q[0],q[1]]);}
    const D=m=>Math.min(...pts.map(q=>Math.hypot(m.elements[12]-q[0],m.elements[14]-q[1])));const L=v.map(m=>[D(m),m]).sort((a,b)=>a[0]-b[0]);const N=isTouch||S.quality==='medium'?14:S.quality==='low'?6:26;const nr=[],fr=[];L.forEach(([q,m],i)=>(i<N&&q<62?nr:fr).push(m));LV.veg.canopy=nr;if(fr.length)LV.veg.canopyfar=fr;}
    _vf();};}
{const _v3=vegGeo;vegGeo=function(k){if(k==='canopyfar')return VEG.gcfar||(VEG.gcfar=[[foliageCards(15.98,0,16.98,3,1),'cfar21']]);return _v3(k);};}
// ---- calmer, more natural greens ----
{const _bg=buildGrass;buildGrass=function(n){_bg(n);if(grass&&!grass.material.userData.b21){const m=grass.material,p=m.onBeforeCompile;m.userData.b21=1;m.onBeforeCompile=function(sh,r){p.call(this,sh,r);sh.fragmentShader=sh.fragmentShader.replace('#include <alphatest_fragment>','{float l=dot(diffuseColor.rgb,vec3(.3,.59,.11));diffuseColor.rgb=mix(vec3(l),diffuseColor.rgb,.74)*vec3(1.09,1.,.88);}\n#include <alphatest_fragment>');};m.customProgramCacheKey=()=>'grass21';m.needsUpdate=true;}};}
// camp seats are real ammunition boxes
{const _dc=dwCamp;dwCamp=function(cx=0,cz=88){const n0=LV&&LV.root?LV.root.children.length:0;_dc(cx,cz);try{const M=AS.MODELS.ammo;if(!M||!DW.seats)return;for(const q of DW.seats){let box=null;const find=o=>{if(o.isMesh&&o.geometry.type==='BoxGeometry'&&Math.abs(o.geometry.parameters.width-.82)<.01&&Math.hypot(o.position.x-q.x,o.position.z-q.z)<.2)box=o;};(LV.root||scene).traverse(find);if(!box)scene.traverse(find);if(!box)continue;const c=AS.clone('ammo'),f=.86/Math.max(M.size.x,M.size.z);c.scale.set(f,.44/M.size.y,f);c.position.set(0,-.22-M.box.min.y*.44/M.size.y,0);if(M.size.z>M.size.x)c.rotation.y=Math.PI/2;box.material=new THREE.MeshBasicMaterial({visible:false});for(const h of box.children)h.visible=false;box.add(c);}}catch(e){console.warn('B21 Error seats',e.message);}};}
// searchlight beams fade out at their edges and with distance (they looked like solid glass tubes)
const BEAMS=new WeakSet();function softBeams(){if(!LV||!LV.root||LV._bm)return;LV._bm=1;LV.root.traverse(o=>{if(!o.isMesh||BEAMS.has(o)||!o.geometry||o.geometry.type!=='ConeGeometry'||!o.geometry.parameters.openEnded||o.geometry.parameters.height<20)return;BEAMS.add(o);
  o.material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,fog:false,uniforms:{c:{value:new THREE.Color(0xfff0cc)}},vertexShader:'varying vec3 vN,vP;varying float vL;void main(){vL=uv.y;vec4 m=modelViewMatrix*vec4(position,1.);vP=m.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*m;}',
    fragmentShader:'uniform vec3 c;varying vec3 vN,vP;varying float vL;void main(){float f=clamp(abs(dot(normalize(vN+vec3(1e-5)),normalize(vP))),0.,1.);float a=pow(f+1e-4,2.2)*pow(clamp(vL,1e-3,1.),1.6)*.11*smoothstep(2.,14.,-vP.z);gl_FragColor=vec4(c*a,a);}'});});}
{const _uw2=updWeather01;updWeather01=function(){_uw2();try{softBeams();}catch(e){}};}
// distant tree cards seen edge-on fade away instead of showing as a stripe
{const _fe=foliageMat;foliageMat=function(k){const m=_fe(k);if(/^(oakfar|canopyfar|pine|snowpine|bush|oak)$/.test(k)&&!m.userData.edge){m.userData.edge=1;const p=m.onBeforeCompile;m.onBeforeCompile=function(sh,r){p.call(this,sh,r);sh.fragmentShader=sh.fragmentShader.replace('#include <alphatest_fragment>','{vec3 gn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));diffuseColor.a*=smoothstep(.10,.34,abs(dot(gn,normalize(vViewPosition))));}\n#include <alphatest_fragment>');};m.customProgramCacheKey=()=>'fol_edge_'+(/snow/.test(k)?1:0);m.needsUpdate=true;}return m;};}
// frost, not chalk, on the winter pines
{const _fm=foliageMat;foliageMat=function(k){const m=_fm(k);if(/snow/.test(k)&&!m.userData.b21){m.userData.b21=1;m.color.setHex(0xaab4be);m.envMapIntensity=.7;}return m;};}
window.__b21={HZ,T21,SKYC};
/* ==== B21 END */




/* clearer look: less milky haze, deeper skies, richer grade (window.__oldLook keeps the old look for comparison) */
if(!window.__oldLook){
  for(const q of Object.values(QUAL))q.fog*=.6;
  const dk=(h,k)=>new THREE.Color(h).multiplyScalar(k).getHex();
  for(const e of Object.values(ENV)){if(e.night||e.inside)continue;e.turb=Math.max(2.5,e.turb*.45);e.fog=dk(e.fog,.86);e.hemiI*=.92;}
  for(const g of Object.values(GRADES)){g[0]=g[0]*1.06;g[1]=g[1]*1.05;}
  Object.assign(SKYZ,{dawn:0x46668e,day:0x3a6fb4,desert:0x3d74b4,jungle:0x4a7294,cassino:0x46546e,hillDusk:0x2a2f46,dusk:0x2a3350});
}
/* ==== B13 END */
/* ================= LOOP ================= */
const gctx=$('grain').getContext('2d');const gimg=gctx.createImageData(320,180);let gT=0;
function updGrain(dt){if(!S.grain)return;gT-=dt;if(gT>0)return;gT=.05;const d=gimg.data;for(let i=0;i<d.length;i+=4){const v=Math.random()*255;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;}gctx.putImageData(gimg,0,0);}
let wT=0;const WAVES=[];for(let i=0;i<3;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(500,1.4),new THREE.MeshBasicMaterial({color:0xe8eeea,transparent:true,opacity:0,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.06;scene.add(m);WAVES.push({m,ph:i/3});}
function updWater(dt){wT+=dt;for(const w of WAVES){const k=(wT*.09+w.ph)%1;w.m.position.z=52-k*11.5;w.m.material.opacity=Math.sin(k*Math.PI)*.38;w.m.scale.y=1+k*1.5;}if(!water.visible){foam.material.opacity=.25+Math.sin(wT*1.7)*.12;foam.position.z=40.6+Math.sin(wT*.8)*.5;return;}const p=water.geometry.attributes.position,b=water.userData.base;for(let i=0;i<p.count;i++){const x=b[i*3],z=b[i*3+2];p.array[i*3+1]=b[i*3+1]+Math.sin(x*.12+wT*1.3)*.18+Math.sin(z*.2-wT*1.7)*.22;}p.needsUpdate=true;if((wT*20|0)%3===0)water.geometry.computeVertexNormals();foam.material.opacity=.25+Math.sin(wT*1.7)*.12;foam.position.z=40.6+Math.sin(wT*.8)*.5;}
let last=performance.now(),fpsA=0,fpsN=0,menuT=0;
let slowT=0;
initAds();
function loop(now){requestAnimationFrame(loop);if(window.__noRender)return;if(capSkip(now))return;LOOPB(now);}
function LOOPB(now){updListener();let dt=Math.min(.05,(now-last)/1000);if(state==='air'){last=now;updAir(dt);return;}updDRS(dt);updGrass(dt);updEye(dt);last=now;if(slowT>0&&state==='play'){slowT-=dt;dt*=.33;}if(BCAM.on&&state==='play')dt*=bcamScale();
  if(state!=='pause')time+=dt;
  fpsA+=dt;fpsN++;if(fpsA>.5){if(S.fps)$('fps').textContent=Math.round(fpsN/fpsA)+' FPS';fpsA=fpsN=0;}
  if(state!=='pause'&&state!=='dead'){for(const mx of mixers)mx.update(dt);updWater(dt);updParts(dt);updTracers(dt);updEmitters(dt);updSubs(dt);aimTrack(dt);updAllies(dt);updEnemies(dt);updTanks(dt);updProcRigs(dt);updNades(dt);updMission(dt);updUpgrades(dt);upd09(dt);upd13(dt);}
  if(state==='play'){updPlayer(dt);updVault(dt);updHUD(dt);updBulletCam();}
  else if(state==='cine'&&cine){updCine(dt);}
  else if(state==='menu'&&LOBBY&&CUR===1){}else if(state==='menu'||state==='complete'){menuT+=dt*.04;camera.position.set(Math.sin(menuT)*30+10,5+Math.sin(menuT*.7)*1.5,52+Math.cos(menuT)*8);camera.lookAt(0,6,-30);}
  flashLight.intensity*=Math.exp(-dt*9);
  const fp0=state==='play'?pl.pos:camera.position;const sts=90/(sun.shadow.mapSize.x||1024);const fp={x:Math.round(fp0.x/sts)*sts,z:Math.round(fp0.z/sts)*sts};sun.target.position.set(fp.x,0,fp.z-10);sun.position.set(fp.x+SUN_DIR.x*150,SUN_DIR.y*150,fp.z+SUN_DIR.z*150);
  CLOUDS.position.set(camera.position.x,0,camera.position.z);CLOUDS.rotation.y+=dt*.002;
  updShells(dt);updWeather(dt);updDressing(dt);if(FLARE){FLARE.position.copy(camera.position).addScaledVector(SUN_DIR,900);}
  updLoadoutPreview(dt);updGrain(dt);if(water2)water2.material.uniforms.time.value+=dt*.6;
  if(BCAM.on)updBulletCam();updWeather01();updBokeh();try{updLobby(dt);}catch(_){}updGfx(dt);if(window.__camHook)window.__camHook(dt);if(composer){composer.render();if(FLARE)renderer.render(flareScene,camera);}else{renderer.clear();renderer.render(scene,camera);}if(state==='play')solveArms();else if(ARMS)ARMS.wrap.visible=false;
  if(VM.visible&&state==='play'&&!BCAM.on){renderer.clearDepth();vmCam.fov=lerp(52,40,pl.ads);vmCam.updateProjectionMatrix();renderer.render(vmScene,vmCam);}}
upgradeInput();menuRank();renderMissions();applySettings();resize();camera.fov=55;camera.updateProjectionMatrix();VM.visible=false;show('loading');requestAnimationFrame(loop);
Promise.all([loadProps(),loadCharacters(p=>{$('lbar').style.width=(p*100)+'%';})]).then(()=>setTimeout(()=>{if(SIDE==='ind')try{buildUniform('ind');}catch(_){}lbRender();if(!SIDE){show('side');return;}show('menu');setTimeout(()=>{try{if(state!=='air')checkLogin();}catch(_){}},900);},300));
function simStep(dt){time+=dt;for(const mx of mixers)mx.update(dt);updParts(dt);updTracers(dt);updEmitters(dt);updSubs(dt);updAllies(dt);updEnemies(dt);updTanks(dt);updProcRigs(dt);updNades(dt);updMission(dt);updUpgrades(dt);upd09(dt);upd13(dt);if(state==='play'){updPlayer(dt);updVault(dt);updHUD(dt);}else if(state==='cine'&&cine)updCine(dt);}
window.__step=(dt=1/24)=>{last=performance.now()-dt*1000;LOOPB(performance.now());};
window.__game={renderer,endCine,loadWeapon,WMODELS,S,NET,IND,setSide,openHQ,netHost,netJoin,netLaunch,get SIDE(){return SIDE},getUp,goDown,buildUniform,LEVELS_IND:IND_CH,PROGRESS:()=>PROGRESS,get ARMS(){return ARMS},solveArms,get vmCam(){return vmCam},get BRL(){return BRL},tryVault,airSim:(n,dt=.05)=>{window.__airNR=1;for(let i=0;i<n;i++)updAir(dt);window.__airNR=0;},get AIR(){return AIR},startAir,airSpawnFighter,airKill,get STL(){return STL},brTake,brHeal,launchMode,get modeSel(){return modeSel},beginMode,bulletCam,bulletMesh,ensureLevelAssets:(n,f)=>ensureLevelAssets(n,f||(()=>{})),lvObj,tState,keys,get BCAM(){return BCAM},groundAt,colliders,sim:(n,dt=.05)=>{for(let i=0;i<n;i++)simStep(dt);},get MODE(){return MODE},beginMode,quickChat,setLean,useStreak,get MATCH(){return MATCH},SQ,get PROF(){return PROF},U,spawnArmor,streakCheck,trySlide,impact,surfOf,H,AS,fire:()=>fire(),explode:(x,y,z,b)=>explode(new V3(x,y,z),b,null),get hemi(){return hemi},get sun(){return sun},get rnd(){return renderer},get LO(){return LOADOUT},THREE,get EYE(){return EYE},FILL,get cine(){return cine},get LV(){return LV},get CUR(){return CUR},LEVELS,startLevel,startLevelObjective,switchWorld,lvTarget,WMODELS,mixers,get pModel(){return pModel},get TP(){return TP},hurt,spawnEnemy,CHAR,PROPS,VM,equip,LOADOUT:()=>LOADOUT,camera,scene,pl,mission,enemies,allies,stats,get state(){return state},setState:s=>state=s,startGameplay,setupMission,playCine,introCine,deploy,killEnemy};
