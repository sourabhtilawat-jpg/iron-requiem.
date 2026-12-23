# usage: python3 tools/split_story_voices.py <pack.mp3> <offsets.json>  - clean cuts, silence trimmed, even loudness
import json,subprocess,sys,os
import numpy as np
D=os.path.dirname(os.path.abspath(__file__));out=os.path.join(D,'..','public','audio');SR=24000
x=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',sys.argv[1],'-ac','1','-ar',str(SR),'-f','f32le','-']),np.float32)
offs=json.load(open(os.path.join(D,sys.argv[2])));db=lambda a:20*np.log10(np.sqrt(np.mean(a**2))+1e-7)
dur={}
for i,t,d in offs:
    a=x[int(t*SR):int((t+d)*SR)].copy();h=240;e=np.array([db(a[k:k+h]) for k in range(0,len(a)-h,h)]);thr=e.max()-42;on=np.where(e>thr)[0]
    # a burst after a real pause in the last 0.1 s belongs to the next line
    last=on[-1]
    if last>=len(e)-10:
        k=last
        while k>0 and e[k]>thr:k-=1
        g=k
        while g>0 and e[g]<=thr:g-=1
        if last-k<10 and k-g>=4:last=g
    a=a[max(0,on[0]*h-480):min(len(a),(last+1)*h+2400)];n=480;a[:n]*=np.linspace(0,1,n)
    m=min(len(a),1800);a[-m:]*=np.linspace(1,0,m)
    e=np.array([db(a[k:k+h]) for k in range(0,len(a)-h,h)]);act=e[e>e.max()-25];lvl=10*np.log10(np.mean(10**(act/10)));a*=10**((-17-lvl)/20)
    a=np.where(np.abs(a)>.7,np.sign(a)*(.7+.27*np.tanh((np.abs(a)-.7)/.27)),a)
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-b:a','64k',os.path.join(out,i+'.mp3')],input=a.astype(np.float32).tobytes(),check=True)
    dur[i]=round(len(a)/SR,2);print(i,dur[i],'was',round(lvl),'end',round(db(a[-1200:])))
idx=os.path.join(out,'index.json');ids=set(json.load(open(idx)));ids.update(dur);json.dump(sorted(ids),open(idx,'w'))
import re
p=os.path.join(D,'..','src','main.js');s=open(p).read()
for k,v in dur.items():s=re.sub(rf'"{k}":[\d.]+',f'"{k}":{v}',s,count=1)
open(p,'w').write(s)
