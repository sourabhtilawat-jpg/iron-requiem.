import numpy as np,sys
from PIL import Image
out='/home/claude/iron-requiem._/public/textures/hz_%s.webp'
for K in sys.argv[1:]:
    a=np.asarray(Image.open(K+'_0.png')).astype(float)/255;b=np.asarray(Image.open(K+'_1.png')).astype(float)/255
    al=a[...,3];d=np.maximum(al,1e-3)[...,None];l=np.sqrt(np.clip(a[...,0]*0+a[...,0],0,1));
    im=np.stack([l,1-b[...,0],b[...,1],al],-1);Image.fromarray((np.clip(im,0,1)*255).astype('uint8'),'RGBA').save(out%K,quality=88,method=6,exact=True)
    # preview: warm light over farmland, hazy
    c0=np.array([.62,.55,.40]);c1=np.array([.30,.38,.18]);fog=np.array([.60,.66,.70]);sky=np.array([.45,.62,.85]);m=im[...,2:3];c=(c0*(1-m)+c1*m)*(im[...,0:1]**2)*1.9;c=c*(1-im[...,1:2])+fog*im[...,1:2]*.9;c=c*al[...,None]+(fog*.3+sky*.7)*(1-al[...,None]);Image.fromarray((np.clip(c,0,1)**.45*255).astype('uint8')).save(K+'_p.jpg',quality=88)
