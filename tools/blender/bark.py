import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G
rng=np.random.default_rng(4);N=512
def nz(sx,sy):return (lambda a:(a-a.mean())/a.std())(G(rng.normal(size=(N,N)),(sy,sx),mode='wrap'))
warp=nz(26,60)*9+nz(9,22)*2.2;x=np.arange(N)[None]+warp;h=np.zeros((N,N))
for k,(f,a) in enumerate(((13,1.),(29,.45))):p=(x/N*f+nz(5,34)*.16+k*.3)%1;h+=a*np.minimum(1,np.abs(p-.5)*3.1)
# plates: horizontal breaks
y=np.arange(N)[:,None]+nz(8,6)*5+nz(30,12)*11;q=(y/N*9+np.floor(x/N*13)*.37)%1;h-=.55*np.exp(-((q-.5)/.045)**2)*(nz(12,12)>-.5)
h+=nz(1.2,3)*.06+nz(3,9)*.07;h=(h-h.min())/(h.max()-h.min());g=np.stack([(np.roll(h,1,1)-np.roll(h,-1,1))*5,(np.roll(h,-1,0)-np.roll(h,1,0))*5,np.ones_like(h)],-1);g/=np.linalg.norm(g,axis=-1)[...,None]
c=np.array([.20,.165,.13])[None,None]*(.30+1.15*h[...,None]**1.3)*(1+.10*nz(20,20)[...,None]);ms=np.clip(nz(40,55)*.7+nz(6,6)*.35-.6,0,1)[...,None]*h[...,None];c=c*(1-ms*.7)+np.array([.115,.150,.055])*ms*.7*1.1;li=np.clip(nz(11,11)-1.75,0,1)[...,None]*.6;c=c*(1-li)+np.array([.33,.36,.30])*li
Image.fromarray((np.clip(c,0,1)**(1/2.2)*255).astype('uint8')).save('bark.png');Image.fromarray(((g*.5+.5)*255).astype('uint8')).save('barkn.png')
