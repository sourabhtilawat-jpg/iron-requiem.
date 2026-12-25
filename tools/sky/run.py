import subprocess,sys,math,time
from PIL import Image
lin=lambda c:[((v/255)/12.92 if v/255<=.04045 else ((v/255+.055)/1.055)**2.4) for v in((c>>16)&255,(c>>8)&255,c&255)]
# name: elev(zenith deg) az, zenith, fog, sun, cover, density, type, ambient, sunK, offset
E={'dawn':(84,-35,0x46668e,0x8c8174,0xffbe80,.475,1.0,0,1.15,1.0,3),'day':(55,40,0x3a6fb4,0x9aa4a6,0xfff2dc,.475,1.1,0,1.35,1.0,11),
'overcast':(50,20,0x868d95,0x8e969a,0xdfe4ea,.30,.75,1,1.05,.45,21),'dusk':(86,120,0x2a3350,0x8a6f5e,0xff9a55,.465,.9,0,.95,1.15,33),
'rain':(45,0,0x5f676f,0x5e6660,0xc8d0d4,.24,1.1,1,.85,.28,47),'snow':(60,10,0x98a2ac,0xc4ccd4,0xeef2ff,.26,.6,1,1.1,.5,55),
'night':(52,-42,0x070b12,0x223047,0x9cb2e6,.52,.8,0,.9,.28,63),'snowNight':(52,-42,0x0e131c,0x1c2534,0xa6b8e6,.49,.8,0,1.0,.26,71),
'desert':(58,65,0x3d74b4,0xc8b894,0xfff0d2,.525,.8,0,1.3,1.0,83),'cassino':(78,-30,0x46546e,0x6f737c,0xffc894,.41,1.0,0,1.0,.9,91),
'jungle':(55,30,0x4a7294,0x99a892,0xfff0d8,.445,1.1,0,1.25,.95,103),'jungleNight':(52,-42,0x07100e,0x1b2a26,0x9cb8d0,.50,.8,0,.9,.25,111),'hillDusk':(86,200,0x2a2f46,0x7a6a5e,0xff9a5a,.44,1.0,0,.95,1.1,123)}
W=sys.argv[1];names=sys.argv[2:] or list(E)
for n in names:
    el,az,z,f,s,cov,den,ty,amb,sk,off=E[n];ni='ight' in n;t=time.time()
    # three: setFromSphericalCoords(1,phi=el,theta=az): x=sin(phi)sin(th) z=sin(phi)cos(th)
    ph,th=math.radians(el),math.radians(az);u=math.atan2(math.sin(ph)*math.cos(th),math.sin(ph)*math.sin(th));lift=1 if ni else 1.32
    zc=[v*lift for v in lin(z)];hc=[v*(1.1 if ni else 1.18*.72) for v in lin(f)]
    subprocess.run(['./sky',n+'.ppm',W,str(cov),str(den),str(ty),str(90-el),str(u),*map(str,zc),*map(str,hc),*map(str,lin(s)),str(int(ni)),str(amb),str(sk),str(off)],check=True)
    Image.open(n+'.ppm').save(n+'.png');print(n,round(time.time()-t,1),flush=True)
