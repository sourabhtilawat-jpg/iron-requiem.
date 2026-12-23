// Procedural first-person weapon models (original geometry, built in code).
// Conventions match the old GLBs: metres, muzzle toward +Z, origin at the trigger, +Y up.
// Each gun carries named points used by the viewmodel: Muzzle, SightRear, SightFront, SupportHand, Grip.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- materials (names drive the viewmodel shader upgrades) ----------
function grainTex(base, dark, seed) {
  const W = 512, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  let s = seed; const r = () => ((s = Math.imul(s ^ s >>> 15, 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  x.fillStyle = base; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { // long wavy grain lines
    const y0 = r() * H, a = r() * 6, f = .004 + r() * .01, w = .6 + r() * 2.2; x.strokeStyle = `rgba(${dark},${.08 + r() * .22})`; x.lineWidth = w; x.beginPath();
    for (let X = 0; X <= W; X += 8) { const Y = y0 + Math.sin(X * f + a) * 6 + Math.sin(X * f * 3.1 + a * 2) * 2; X ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke();
  }
  for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(${dark},${r() * .12})`; x.fillRect(r() * W, r() * H, 1 + r() * 6, 1); } // pores
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,240,210,${r() * .05})`; x.fillRect(r() * W, r() * H, 10 + r() * 60, 1 + r() * 2); } // sheen streaks
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.2, 4); t.anisotropy = 4; return t;
}
function metalTex(base, seed) {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  let s = seed; const r = () => ((s = Math.imul(s ^ s >>> 15, 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  x.fillStyle = base; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 2600; i++) { const v = r() < .5 ? 0 : 255; x.fillStyle = `rgba(${v},${v},${v},${r() * .06})`; x.fillRect(r() * N, r() * N, 1, 1); }
  for (let i = 0; i < 14; i++) { x.strokeStyle = `rgba(200,200,190,${r() * .08})`; x.lineWidth = .6; x.beginPath(); const y = r() * N; x.moveTo(0, y); x.lineTo(N, y + r() * 4 - 2); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 12); return t;
}
let MATS = null;
function mats() {
  if (MATS) return MATS;
  const std = (name, o) => Object.assign(new THREE.MeshStandardMaterial(o), { name });
  MATS = {
    wood: std('Walnut_Stock', { map: grainTex('#5a3420', '38,18,8', 11), color: 0x9c8070, roughness: .62, metalness: 0 }),
    woodL: std('Walnut_Light', { map: grainTex('#7a4a2a', '52,26,12', 23), color: 0x9a7e6c, roughness: .62, metalness: 0 }),
    park: std('Steel_Parker', { map: metalTex('#3c3d3a', 5), color: 0xffffff, roughness: .62, metalness: .7 }),
    blue: std('Steel_Blued', { map: metalTex('#23262c', 9), color: 0xffffff, roughness: .38, metalness: .85 }),
    bak: std('Bakelite_Grip', { color: 0x2b1a12, roughness: .42, metalness: 0 }),
    black: std('Steel_Black', { map: metalTex('#1d1e1f', 13), color: 0xffffff, roughness: .5, metalness: .8 }),
    brass: std('Brass', { color: 0xb08a3c, roughness: .35, metalness: .9 }),
  };
  return MATS;
}

// ---------- parts kit ----------
class Kit {
  constructor() { this.by = new Map(); this.nodes = {}; }
  add(g, m) { if (!this.by.has(m)) this.by.set(m, []); g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); this.by.get(m).push(g); return g; }
  // side-profile outline in (z,y), extruded across X with a rounded bevel
  prof(pts, w, m, bev = .005, x = 0) {
    const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) { const p = pts[i]; if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]); else sh.lineTo(p[0], p[1]); }
    const d = Math.max(.001, w - bev * 2);
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * .9, bevelSegments: 3, curveSegments: 10 });
    g.rotateY(-Math.PI / 2); g.translate(d / 2 + x, 0, 0); g.computeVertexNormals(); return this.add(g, m);
  }
  // rounded box from z0..z1, y0..y1, width w
  box(z0, z1, y0, y1, w, m, r = .004, x = 0) { const g = new RoundedBoxGeometry(w, y1 - y0, z1 - z0, 2, Math.min(r, w / 2 - 1e-4, (y1 - y0) / 2 - 1e-4)); g.translate(x, (y0 + y1) / 2, (z0 + z1) / 2); return this.add(g, m); }
  // cylinder along Z
  tube(r0, z0, z1, y, m, seg = 16, x = 0, r1 = r0) { const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, seg, 1); g.rotateX(Math.PI / 2); g.translate(x, y, (z0 + z1) / 2); return this.add(g, m); }
  // lathe profile [[r,z],...] along Z
  lathe(rz, y, m, seg = 18, x = 0) { const g = new THREE.LatheGeometry(rz.map(([r, z]) => new THREE.Vector2(r, z)), seg); g.rotateX(Math.PI / 2); g.translate(x, y, 0); return this.add(g, m); }
  ring(R, r, z, y, m, x = 0) { const g = new THREE.TorusGeometry(R, r, 6, 20); g.translate(x, y, z); return this.add(g, m); }
  sphere(r, x, y, z, m) { const g = new THREE.SphereGeometry(r, 10, 8); g.translate(x, y, z); return this.add(g, m); }
  cyl(r, h, x, y, z, m, rx = 0, rz = 0, seg = 10) { const g = new THREE.CylinderGeometry(r, r, h, seg); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return this.add(g, m); }
  // trigger guard loop + trigger blade
  guard(z, y, m, R = .024) { const g = new THREE.TorusGeometry(R, .0032, 6, 18, Math.PI * 1.15); g.rotateY(Math.PI / 2); g.rotateX(Math.PI * .93); g.translate(0, y, z); this.add(g, m); this.prof([[z - .004, y + .012], [z + .002, y + .012], [z + .004, y - .004, z - .002, y - .014], [z - .008, y - .006]], .006, m, .0015); }
  // ring band around barrel/stock
  band(z, y, R, len, m) { this.tube(R, z - len / 2, z + len / 2, y, m, 18); }
  node(name, x, y, z) { this.nodes[name] = new THREE.Vector3(x, y, z); }
  build(name) {
    const G = new THREE.Group(); G.name = name;
    for (const [m, gs] of this.by) { const g = mergeGeometries(gs, false); if (!g) continue; const me = new THREE.Mesh(g, m); me.castShadow = true; G.add(me); }
    for (const [n, p] of Object.entries(this.nodes)) { const o = new THREE.Object3D(); o.name = n; o.position.copy(p); G.add(o); }
    return G;
  }
}

// ---------- shared assemblies ----------
// classic full-wood rifle stock (Garand / Springfield / Kar98k / Enfield / Mosin / G43 / Carbine)
function woodStock(K, M, o) {
  const { z0, zs, by = .04, drop = .1, wrist = -.07, w = .042 } = o;
  K.prof([[z0, by - .004], [z0 + .2, by - .01], [wrist - .02, by - .03, wrist + .03, by - .03], [.1, by - .024], [.14, by - .011], [zs - .025, by - .011], [zs, by - .02], [zs, by - .048], [zs - .04, by - .058],
    [.08, by - .066], [.02, by - .072], [-.02, by - .074], [wrist, by - .085, wrist - .07, by - .1], [z0 + .03, by - drop - .01], [z0, by - drop], [z0 - .006, by - drop / 2, z0, by - .004]], w, M.wood, .007);
  K.prof([[z0 - .006, by - .004], [z0, by - .004], [z0, by - drop], [z0 - .006, by - drop]], w + .002, M.park, .002); // butt plate
}
function sightsRifle(K, M, zr, zf, top, by, ears = true, notch = false, m = M.park) {
  (notch ? rearNotch : rearAp)(K, M, zr, top, by, m); frontPost(K, M, zf, top, by, m, ears);
}
// rear sights you can actually look through: aperture ring or open notch; the line of sight passes through the node
function rearAp(K, M, z, top, by, m, x = 0) { const g = new THREE.TorusGeometry(.0058, .0019, 6, 16); g.translate(x, top, z); K.add(g, m); K.box(z - .003, z + .003, by + .006, top - .006, .01, m, .001, x); K.node('SightRear', x, top, z); }
function rearNotch(K, M, z, top, by, m, x = 0) { K.box(z - .004, z + .004, by + .006, top - .004, .03, m, .002, x); for (const s of [-1, 1]) K.box(z - .003, z + .003, top - .006, top + .003, .006, m, .001, x + s * .0055); K.node('SightRear', x, top, z); }
function frontPost(K, M, z, top, by, m, ears = true, x = 0) { K.box(z - .012, z + .006, by + .006, by + .016, .016, m, .003, x); K.box(z - .003, z + .002, by + .014, top, .0035, m, .001, x);
  if (ears) for (const s of [-1, 1]) K.box(z - .01, z + .004, by + .012, top + .002, .003, m, .001, x + s * .009); K.node('SightFront', x, top, z); }
function boltHandle(K, M, z, by, bent = true) { K.cyl(.0045, .055, .03, by - (bent ? .018 : .004), z, M.blue, 0, Math.PI / 2 - (bent ? .55 : .05)); K.sphere(.011, .055, by - (bent ? .035 : .006), z, M.blue); }

// ---------- recipes ----------
const R = {};
R.garand = (K, M) => { const by = .045; woodStock(K, M, { z0: -.36, zs: .5, by });
  K.box(-.09, .16, by - .02, by + .022, .032, M.park, .006); K.box(-.02, .1, by + .004, by + .0245, .016, M.park, .003); // receiver + clip glint
  K.prof([[.17, by + .006], [.44, by + .01], [.48, by - .004], [.17, by - .008]], .036, M.wood, .006); // top handguard
  K.tube(.0095, .16, .74, by, M.park); K.lathe([[0, .73], [.011, .73], [.0115, .755], [.006, .757], [0, .757]], by, M.park);
  K.box(.5, .58, by - .025, by + .006, .03, M.park, .005); K.band(.3, by - .012, .026, .012, M.park);
  K.box(.03, .07, by - .012, by + .006, .012, M.park, .002, .02); K.cyl(.004, .02, .026, by + .006, .05, M.park, 0, Math.PI / 2); // op rod handle
  sightsRifle(K, M, -.05, .735, by + .045, by); K.guard(0, by - .075, M.park); K.ring(.01, .002, .45, by - .07, M.park);
  K.node('Muzzle', 0, by, .757); K.node('SupportHand', 0, by - .05, .32); K.node('Grip', 0, by - .06, -.06); };
R.carbine = (K, M) => { const by = .042; woodStock(K, M, { z0: -.31, zs: .36, by, drop: .088 });
  K.box(-.08, .12, by - .018, by + .02, .03, M.park, .006); K.prof([[.13, by + .005], [.33, by + .008], [.36, by - .006], [.13, by - .008]], .034, M.woodL, .005);
  K.tube(.009, .12, .6, by, M.park); K.lathe([[0, .59], [.0105, .59], [.0105, .605], [0, .605]], by, M.park); K.band(.3, by - .012, .025, .018, M.park);
  K.box(-.01, .05, by - .13, by - .05, .026, M.blue, .004); // 15-round box mag
  sightsRifle(K, M, -.055, .585, by + .04, by, true); K.guard(.07, by - .074, M.park);
  K.node('Muzzle', 0, by, .605); K.node('SupportHand', 0, by - .05, .24); K.node('Grip', 0, by - .06, -.06); };
function boltRifle(K, M, o) { const { by = .044, z0 = -.38, zs, mz, bent, rec = .03, mag } = o; woodStock(K, M, { z0, zs, by });
  K.tube(.0145, -.1, .13, by + .004, M.blue, 16); K.tube(.011, -.15, -.09, by + .004, M.blue, 14); boltHandle(K, M, -.035, by + .004, bent);
  K.prof([[.15, by + .008], [zs - .06, by + .011], [zs - .03, by - .006], [.15, by - .01]], .034, M.wood, .006);
  K.tube(.0095, .13, mz, by, M.blue, 16); K.lathe([[0, mz - .01], [.0105, mz - .01], [.0105, mz + .005], [0, mz + .005]], by, M.blue);
  K.box(zs - .02, zs + .05, by - .03, by + .006, rec, M.blue, .005); K.band(.32, by - .012, .026, .014, M.blue);
  if (mag) K.box(-.005, .06, by - .1, by - .055, .03, M.blue, .004);
  sightsRifle(K, M, o.notch ? .2 : -.12, mz - .015, by + .036, by, o.ears !== false, !!o.notch, M.blue); K.guard(.005, by - .076, M.blue); K.ring(.01, .002, zs - .1, by - .07, M.blue);
  K.node('Muzzle', 0, by, mz + .005); K.node('SupportHand', 0, by - .05, .34); K.node('Grip', 0, by - .06, -.07); }
R.springfield = (K, M) => boltRifle(K, M, { zs: .55, mz: .73, bent: false });
R.kar98k = (K, M) => boltRifle(K, M, { zs: .5, mz: .73, bent: true, notch: true });
R.mosin = (K, M) => boltRifle(K, M, { zs: .62, mz: .855, bent: false, z0: -.4, notch: true });
R.enfield = (K, M) => boltRifle(K, M, { zs: .6, mz: .77, bent: true, mag: true, ears: true });
R.g43 = (K, M) => { const by = .045; woodStock(K, M, { z0: -.37, zs: .42, by }); K.box(-.1, .14, by - .02, by + .022, .032, M.blue, .006);
  K.box(.0, .07, by - .11, by - .055, .03, M.blue, .004); K.tube(.012, .14, .42, by + .022, M.blue, 12); // gas cylinder above barrel
  K.tube(.0095, .14, .72, by, M.blue); K.lathe([[0, .71], [.011, .71], [.011, .725], [0, .725]], by, M.blue); K.band(.3, by - .012, .026, .014, M.blue);
  boltHandle(K, M, -.04, by + .006, false); sightsRifle(K, M, .12, .7, by + .045, by, true, true, M.blue); K.guard(.0, by - .075, M.blue);
  K.node('Muzzle', 0, by, .725); K.node('SupportHand', 0, by - .05, .3); K.node('Grip', 0, by - .06, -.06); };
R.trenchgun = (K, M) => { const by = .045; // pump shotgun with ventilated heat shield
  K.prof([[-.32, by - .004], [-.12, by - .014], [-.07, by - .028, -.03, by - .03], [-.03, by - .062], [-.08, by - .08, -.13, by - .088], [-.3, by - .1], [-.32, by - .095], [-.326, by - .05, -.32, by - .004]], .04, M.wood, .007);
  K.box(-.04, .16, by - .028, by + .02, .034, M.blue, .007); K.tube(.0115, .16, .69, by, M.blue); K.tube(.01, .17, .6, by - .024, M.blue); // barrel + tube mag
  for (let z = .24; z < .58; z += .022) K.prof([[z, by - .036], [z + .012, by - .036], [z + .012, by - .012], [z, by - .012]], .036, M.woodL, .002); // ribbed pump
  K.tube(.016, .62, .67, by - .012, M.blue, 12); for (let z = .2; z < .58; z += .045) K.box(z, z + .03, by + .006, by + .016, .028, M.black, .003); // heat shield
  K.sphere(.004, 0, by + .016, .68, M.brass); K.guard(.0, by - .065, M.blue);
  K.node('SightRear', 0, by + .02, .1); K.node('SightFront', 0, by + .02, .68); K.node('Muzzle', 0, by, .69); K.node('SupportHand', 0, by - .045, .38); K.node('Grip', 0, by - .06, -.06); };
// sub-machine guns and assault rifle
function pistolGrip(K, m, z, y, h = .085, ang = .32) { const dz = Math.sin(ang) * h; K.prof([[z - .022, y], [z + .016, y], [z + .016 - dz, y - h + .005, z + .004 - dz, y - h], [z - .03 - dz, y - h], [z - .034 - dz * .6, y - h * .5, z - .022, y]], .03, m, .006); }
R.thompson = (K, M) => { const by = .03;
  K.prof([[-.36, by - .006], [-.16, by - .018], [-.12, by - .022], [-.12, by - .05], [-.2, by - .07], [-.35, by - .1], [-.37, by - .08, -.36, by - .006]], .038, M.wood, .007); // butt
  K.box(-.12, .17, by - .032, by + .022, .036, M.blue, .006); K.box(-.06, .08, by + .02, by + .03, .02, M.blue, .003); // receiver + top
  pistolGrip(K, M.wood, -.04, by - .03, .09); K.guard(.0, by - .05, M.blue);
  K.tube(.012, .17, .42, by, M.blue); for (let z = .2; z < .36; z += .014) K.ring(.0125, .0035, z, by, M.blue); // finned barrel
  K.lathe([[0, .4], [.016, .4], [.016, .45], [.009, .462], [0, .462]], by, M.blue); // Cutts compensator
  K.prof([[.1, by - .03], [.145, by - .03], [.15, by - .1, .13, by - .11], [.11, by - .108], [.1, by - .07]], .03, M.wood, .006); // vertical foregrip
  K.box(.025, .065, by - .22, by - .03, .024, M.blue, .004); // 20-round stick mag
  rearAp(K, M, -.085, by + .042, by + .016, M.blue); frontPost(K, M, .435, by + .042, by + .006, M.blue, false); K.node('Muzzle', 0, by, .462); K.node('SupportHand', 0, by - .07, .125); K.node('Grip', 0, by - .07, -.06); };
R.mp40 = (K, M) => { const by = .03;
  K.tube(.018, -.12, .2, by, M.black, 14); K.box(-.06, .14, by - .04, by - .005, .03, M.bak, .006); // receiver tube + bakelite lower
  pistolGrip(K, M.bak, -.035, by - .04, .085, .22); K.guard(-.005, by - .055, M.black);
  K.tube(.01, .2, .44, by, M.black); K.box(.21, .26, by - .024, by - .012, .016, M.black, .003); // barrel + rest lug
  K.box(.04, .075, by - .23, by - .03, .026, M.black, .004); // magazine
  for (const s of [-1, 1]) K.tube(.004, -.38, -.12, by - .01, M.black, 8, s * .02); K.box(-.4, -.375, by - .07, by + .01, .05, M.black, .004); // folding stock
  K.cyl(.005, .03, .025, by + .008, -.06, M.black, 0, Math.PI / 2); K.sphere(.007, .04, by + .008, -.06, M.black);
  rearNotch(K, M, -.088, by + .036, by + .012, M.black); frontPost(K, M, .43, by + .036, by + .006, M.black, true); K.node('Muzzle', 0, by, .445); K.node('SupportHand', 0, by - .06, .06); K.node('Grip', 0, by - .07, -.06); };
R.sten = (K, M) => { const by = .03; // skeleton stock, side magazine on the left
  K.tube(.017, -.1, .2, by, M.park, 14); K.tube(.012, .2, .38, by, M.park, 12); for (let z = .22; z < .36; z += .03) K.ring(.0125, .002, z, by, M.black);
  K.tube(.0045, -.4, -.1, by - .005, M.park, 8); K.box(-.41, -.385, by - .075, by + .005, .045, M.park, .003); K.tube(.004, -.38, -.15, by - .06, M.park, 8, 0, .004);
  K.box(.02, .065, by - .012, by + .012, .05, M.park, .003, -.03); K.box(.025, .06, by - .005, by + .005, .2, M.park, .003, -.13); // mag housing + mag
  pistolGrip(K, M.park, -.04, by - .015, .07, .15); K.guard(-.005, by - .03, M.park);
  rearAp(K, M, -.08, by + .036, by + .014, M.park); frontPost(K, M, .375, by + .036, by + .008, M.park, false); K.node('Muzzle', 0, by, .39); K.node('SupportHand', -.02, by - .03, .1); K.node('Grip', 0, by - .05, -.06); };
R.greasegun = (K, M) => { const by = .03;
  K.tube(.026, -.12, .14, by, M.park, 18); K.lathe([[.026, .14], [.014, .17], [.01, .17], [0, .17]], by, M.park); K.tube(.008, .17, .36, by, M.park);
  pistolGrip(K, M.park, -.07, by - .022, .085, .2); K.guard(-.035, by - .04, M.park);
  K.box(.04, .08, by - .23, by - .025, .025, M.park, .004); K.tube(.0045, -.39, -.12, by - .01, M.park, 8, .018); K.tube(.0045, -.39, -.12, by - .01, M.park, 8, -.018); K.box(-.4, -.38, by - .06, by + .02, .045, M.park, .003);
  rearAp(K, M, -.06, by + .04, by + .022, M.park); frontPost(K, M, .12, by + .04, by + .022, M.park, false);
  K.node('Muzzle', 0, by, .36); K.node('SupportHand', 0, by - .05, .06); K.node('Grip', 0, by - .07, -.09); };
R.ppsh = (K, M) => { const by = .035;
  K.prof([[-.31, by - .002], [-.12, by - .014], [-.08, by - .03], [-.05, by - .04], [-.03, by - .045], [.08, by - .045], [.12, by - .03], [.12, by - .015], [-.05, by - .02], [-.09, by - .06, -.14, by - .07], [-.29, by - .1], [-.315, by - .09, -.31, by - .002]], .042, M.woodL, .007);
  K.box(-.1, .12, by - .016, by + .02, .034, M.blue, .007); K.tube(.017, .12, .5, by, M.blue, 16); for (let z = .15; z < .46; z += .035) for (const s of [-1, 1]) K.box(z, z + .018, by - .006, by + .006, .004, M.black, .001, s * .0165); // perforated jacket slots
  K.lathe([[.017, .5], [.02, .51], [.02, .54], [0, .54]], by, M.blue); K.tube(.06, .0, .055, by - .085, M.blue, 22); K.lathe([[0, -.002], [.058, -.002]], by - .085, M.blue); // drum
  K.guard(-.03, by - .05, M.blue); rearNotch(K, M, -.04, by + .036, by + .016, M.blue); frontPost(K, M, .505, by + .036, by + .014, M.blue, true); K.node('Muzzle', 0, by, .54); K.node('SupportHand', 0, by - .05, .25); K.node('Grip', 0, by - .06, -.07); };
R.stg44 = (K, M) => { const by = .035;
  K.prof([[-.3, by - .004], [-.14, by - .012], [-.14, by - .05], [-.29, by - .095], [-.305, by - .08, -.3, by - .004]], .04, M.wood, .007);
  K.box(-.14, .17, by - .036, by + .022, .036, M.black, .007); K.box(-.05, .1, by + .02, by + .03, .026, M.black, .004);
  pistolGrip(K, M.bak, -.06, by - .036, .085, .25); K.guard(-.025, by - .055, M.black);
  K.prof([[.03, by - .036], [.08, by - .036], [.11, by - .17, .14, by - .24], [.1, by - .25], [.07, by - .17, .03, by - .036]], .03, M.black, .004); // curved mag
  K.box(.17, .36, by - .022, by + .016, .036, M.black, .008); K.tube(.011, .17, .4, by + .022, M.black, 12); K.tube(.0095, .36, .64, by, M.black); K.lathe([[0, .63], [.011, .63], [.011, .66], [0, .66]], by, M.black);
  rearNotch(K, M, .0, by + .046, by + .026, M.black); frontPost(K, M, .61, by + .046, by + .01, M.black, true); K.node('Muzzle', 0, by, .66); K.node('SupportHand', 0, by - .045, .26); K.node('Grip', 0, by - .08, -.08); };
// machine guns
R.bar = (K, M) => { const by = .045; woodStock(K, M, { z0: -.28, zs: .18, by, w: .046 });
  K.box(-.04, .32, by - .04, by + .024, .044, M.park, .008); K.box(.04, .12, by - .16, by - .04, .04, M.park, .005);
  K.prof([[.32, by - .03], [.5, by - .03], [.52, by - .01], [.32, by + .012]], .04, M.wood, .006); K.tube(.0115, .32, .93, by, M.park); K.tube(.012, .3, .6, by - .028, M.park, 12);
  K.lathe([[0, .92], [.016, .92], [.016, .95], [0, .95]], by, M.park); for (const s of [-1, 1]) K.cyl(.005, .3, s * .06, by - .15, .86, M.park, -.3, s * .35); // bipod
  sightsRifle(K, M, -.02, .93, by + .055, by); K.guard(.0, by - .08, M.park);
  K.node('Muzzle', 0, by, .95); K.node('SupportHand', 0, by - .045, .42); K.node('Grip', 0, by - .065, -.06); };
R.bren = (K, M) => { const by = .04;
  K.prof([[-.32, by - .004], [-.12, by - .014], [-.12, by - .06], [-.3, by - .11], [-.33, by - .09, -.32, by - .004]], .044, M.wood, .007);
  K.box(-.12, .25, by - .042, by + .03, .046, M.park, .008); pistolGrip(K, M.wood, -.06, by - .042, .085, .3); K.guard(-.02, by - .06, M.park);
  K.prof([[.03, by + .028], [.09, by + .028], [.12, by + .11, .17, by + .17], [.12, by + .18], [.075, by + .11, .03, by + .028]], .024, M.park, .004); // curved top magazine
  K.tube(.022, .25, .42, by, M.park, 16); for (let z = .27; z < .41; z += .016) K.ring(.022, .003, z, by, M.park); K.tube(.012, .42, .78, by, M.park); K.lathe([[0, .77], [.02, .77], [.02, .83], [0, .83]], by, M.park);
  K.cyl(.006, .12, 0, by + .06, .33, M.wood, 0, 0); K.box(.28, .38, by + .115, by + .13, .016, M.park, .004); // carry handle
  for (const s of [-1, 1]) K.cyl(.006, .32, s * .065, by - .15, .62, M.park, -.25, s * .35);
  K.box(-.07, -.05, by + .02, by + .04, .07, M.park, .002, .035); rearAp(K, M, -.06, by + .055, by + .035, M.park, .065); K.box(.69, .72, by + .01, by + .03, .07, M.park, .002, .035); frontPost(K, M, .71, by + .055, by + .028, M.park, true, .065); K.node('Muzzle', 0, by, .83); K.node('SupportHand', 0, by - .06, .1); K.node('Grip', 0, by - .08, -.08); };
R.mg42 = (K, M) => { const by = .06;
  K.prof([[-.38, by - .01], [-.16, by - .02], [-.16, by - .07], [-.36, by - .11], [-.39, by - .09, -.38, by - .01]], .046, M.bak, .007);
  K.box(-.16, .1, by - .04, by + .035, .05, M.black, .007); pistolGrip(K, M.bak, -.09, by - .04, .085, .25); K.guard(-.05, by - .06, M.black);
  K.box(.1, .7, by - .032, by + .032, .056, M.black, .01); for (let z = .14; z < .66; z += .05) for (const s of [-1, 1]) K.box(z, z + .03, by - .012, by + .012, .004, M.black, .002, s * .028); // cooling slots
  for (let z = .14; z < .66; z += .05) K.box(z, z + .03, by + .028, by + .034, .03, M.black, .002);
  K.lathe([[0, .7], [.026, .7], [.03, .79], [.02, .82], [0, .82]], by, M.black); K.box(-.06, .06, by - .03, by + .02, .03, M.brass, .004, -.05); // belt entry
  for (let i = 0; i < 5; i++) K.cyl(.005, .05, -.09, by - .01 - i * .02, -.02 + i * .012, M.brass, 0, Math.PI / 2, 8);
  for (const s of [-1, 1]) K.cyl(.006, .3, s * .07, by - .14, .6, M.black, -.25, s * .35);
  rearNotch(K, M, -.11, by + .064, by + .034, M.black); frontPost(K, M, .77, by + .064, by + .028, M.black, true); K.node('Muzzle', 0, by, .82); K.node('SupportHand', 0, by - .05, .14); K.node('Grip', 0, by - .08, -.11); };
// pistols
R.m1911 = (K, M) => { const by = .055;
  K.box(-.03, .2, by - .012, by + .026, .028, M.park, .005); for (let z = -.02; z < .03; z += .006) K.box(z, z + .003, by - .006, by + .022, .03, M.black, .001); // slide + serrations
  K.box(-.03, .13, by - .03, by - .01, .026, M.park, .004); K.tube(.006, .19, .205, by + .004, M.black, 10);
  K.prof([[-.03, by - .03], [.025, by - .03], [.0, by - .128], [-.062, by - .13], [-.056, by - .05, -.03, by - .03]], .029, M.park, .005);
  K.prof([[-.024, by - .042], [.014, by - .042], [-.006, by - .118], [-.052, by - .118]], .032, M.woodL, .004); // grip panels
  K.guard(.03, by - .045, M.park, .02); rearNotch(K, M, -.024, by + .036, by + .024, M.black); frontPost(K, M, .186, by + .036, by + .022, M.black, false); K.node('Muzzle', 0, by + .004, .206); K.node('Grip', 0, by - .07, -.02); K.node('SupportHand', 0, by - .08, -.01); };
R.luger = (K, M) => { const by = .05;
  K.box(-.03, .06, by - .016, by + .014, .024, M.blue, .004); K.tube(.008, .06, .17, by, M.blue, 12); // receiver + barrel
  K.cyl(.009, .03, 0, by + .018, -.02, M.blue, 0, Math.PI / 2, 12); K.box(-.02, .02, by + .012, by + .024, .016, M.blue, .004); // toggle
  K.prof([[-.03, by - .016], [.012, by - .016], [-.012, by - .125], [-.06, by - .12], [-.055, by - .07, -.03, by - .016]], .028, M.blue, .005);
  K.prof([[-.028, by - .025], [.004, by - .025], [-.014, by - .11], [-.05, by - .108]], .03, M.wood, .004); K.guard(.02, by - .038, M.blue, .019);
  rearNotch(K, M, -.022, by + .03, by + .02, M.blue); frontPost(K, M, .164, by + .03, by + .006, M.blue, false); K.node('Muzzle', 0, by, .172); K.node('Grip', 0, by - .07, -.03); K.node('SupportHand', 0, by - .08, -.02); };
R.webley = (K, M) => { const by = .06;
  K.tube(.009, .06, .24, by + .004, M.blue, 14); K.box(.06, .24, by + .006, by + .016, .012, M.blue, .003); // barrel + rib
  K.tube(.024, -.005, .055, by - .01, M.blue, 18); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; K.tube(.005, .052, .057, by - .01 + Math.sin(a) * .015, M.black, 8, Math.cos(a) * .015); } // cylinder + chambers
  K.box(-.04, .065, by - .03, by + .022, .026, M.blue, .005); K.cyl(.005, .03, 0, by + .02, -.045, M.blue, -.6, 0); // frame + hammer
  K.prof([[-.04, by - .03], [.0, by - .03], [-.02, by - .13], [-.07, by - .125], [-.06, by - .06, -.04, by - .03]], .03, M.bak, .005); K.guard(.02, by - .05, M.blue, .019);
  rearNotch(K, M, -.03, by + .03, by + .02, M.blue); frontPost(K, M, .234, by + .03, by + .016, M.blue, false); K.node('Muzzle', 0, by + .004, .242); K.node('Grip', 0, by - .08, -.04); K.node('SupportHand', 0, by - .09, -.03); };

const CACHE = {};
export function hasGunModel(id) { return !!R[id]; }
export function buildGunModel(id) {
  if (!R[id]) return null;
  if (!CACHE[id]) { const K = new Kit(); R[id](K, mats()); CACHE[id] = K.build('gun_' + id); }
  return CACHE[id].clone(true);
}
export const GUN_IDS = Object.keys(R);
