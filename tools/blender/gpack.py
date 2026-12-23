import OpenEXR,numpy as np,cv2,sys,json,os
means={}
for K in sys.argv[1:]:
    f={n:p.channels[n].pixels for p in OpenEXR.File(f'gn/g_{K}.exr',separate_channels=True).parts for n in p.channels};g=lambda s:f[[n for n in f if s in n][0]].astype(np.float32)
    dc=np.stack([g('Diffuse Color.'+c) for c in'RGB'],-1);ao=g('Ambient Occlusion.R');nx,ny=g('Normal.X'),g('Normal.Y');z=g('Depth.')
    H=-z;lo,hi=np.percentile(H,.5),np.percentile(H,99.7);H=np.clip((H-lo)/(hi-lo),0,1);ao=cv2.GaussianBlur(ao,(0,0),.7)
    dc=cv2.GaussianBlur(dc,(0,0),.6);c=dc*(.25+.75*np.clip(ao,0,1))[...,None]*(.86+.28*H)[...,None];c=np.minimum(c,c.mean((0,1))*(1.9 if K in('soil','jungle') else 2.6));means[K]=[round(float(x),4) for x in c.mean((0,1))]
    if K in('sand','soil','snow','cobble'):
        g1=np.random.default_rng(3).normal(0,1,H.shape).astype(np.float32);g1=g1*.6+cv2.GaussianBlur(g1,(0,0),1.0)*1.6;c=c*(1+g1*{'sand':.075,'soil':.05,'snow':.012,'cobble':.07}[K])[...,None];nx=nx+cv2.Sobel(g1,cv2.CV_32F,1,0)*-.02;ny=ny+cv2.Sobel(g1,cv2.CV_32F,0,1)*.02
    sr=np.where(c<.0031308,c*12.92,1.055*np.power(np.maximum(c,1e-6),1/2.4)-.055);e={'grass':.8,'jungle':.8,'soil':.9,'sand':1,'rock':1,'snow':1,'cobble':1}[K]
    a=(np.clip(sr,0,1)*255).astype(np.uint8);n=np.stack([nx*.5+.5,ny*.5+.5,H],-1);n=cv2.GaussianBlur(n,(0,0),.6);n=(np.clip(n,0,1)*255).astype(np.uint8)
    cv2.imwrite(f'gn/gnd_{K}.webp',a[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,82]);cv2.imwrite(f'gn/gnn_{K}.webp',n[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,86]);cv2.imwrite(f'gn/p_{K}.jpg',np.hstack([np.tile(a,(2,2,1))[:1024,:1024][...,::-1],n[...,::-1]]))
    print(K,means[K],a.std((0,1)),os.path.getsize(f'gn/gnd_{K}.webp')//1024,os.path.getsize(f'gn/gnn_{K}.webp')//1024)
