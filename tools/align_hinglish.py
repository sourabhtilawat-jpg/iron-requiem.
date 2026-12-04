# usage: python3 tools/align_hinglish.py DIL=a.mp3 GURDEV=b.mp3 IQBAL=c.mp3 ARJUN=d.mp3
import json,subprocess,numpy as np,sys,os,re
sys.path.insert(0,os.path.dirname(__file__));from voice_hinglish_lines import H
O={}
for i,w,t in H:
    if w!='MEHRA':O.setdefault(w,[]).append([i,len(re.sub(r'\[[a-z]+\] ?','',t))])
SR=24000;hop=240;OUT=os.path.join(os.path.dirname(__file__),'..','public','audio')
def load(f):
    raw=subprocess.run(['ffmpeg','-v','error','-i',f,'-f','s16le','-ac','1','-ar',str(SR),'-'],capture_output=True,check=True).stdout
    return np.frombuffer(raw,np.int16).astype(np.float32)/32768
for arg in sys.argv[1:]:
    spk,f=arg.split('=',1);items=O[spk];x=load(f)
    db=20*np.log10(np.array([np.sqrt(np.mean(x[i:i+hop]**2)+1e-12) for i in range(0,len(x)-hop,hop)]))
    floor=np.percentile(db,8);thr=(floor+7) if floor>-50 else max(min(floor+10,db.max()-28),db.max()-45)
    sil=db<thr;runs=[];i=0
    while i<len(sil):
        if sil[i]:
            j=i
            while j<len(sil) and sil[j]:j+=1
            if i>0 and j<len(sil) and j-i>=15:runs.append(((i+j)/2*hop/SR,(j-i)*hop/SR))
            i=j
        else:i+=1
    voiced=np.where(~sil)[0];t0=voiced[0]*hop/SR;t1=voiced[-1]*hop/SR
    n=len(items);L=[c+12 for _,c in items];tot=sum(L);exp=[];c=0
    for k in range(n-1):c+=L[k];exp.append(t0+(t1-t0)*c/tot)
    m=len(runs);INF=1e18;D=[[INF]*m for _ in range(n-1)];P=[[-1]*m for _ in range(n-1)]
    cost=lambda k,r:((runs[r][0]-exp[k])/1.6)**2-3.0*runs[r][1]
    for r in range(m):D[0][r]=cost(0,r)
    for k in range(1,n-1):
        best=INF;bi=-1
        for r in range(m):
            if r>0 and D[k-1][r-1]<best:best=D[k-1][r-1];bi=r-1
            if bi>=0:D[k][r]=best+cost(k,r);P[k][r]=bi
    r=min(range(m),key=lambda r:D[n-2][r]);ch=[r]
    for k in range(n-2,0,-1):r=P[k][r];ch.append(r)
    cuts=[runs[r][0] for r in ch[::-1]];b=[0]+[int(c*SR) for c in cuts]+[len(x)]
    print(spk,'len',round(len(x)/SR,1),'cuts',[round(c,2) for c in cuts],'expected',[round(e,2) for e in exp])
    for k,(idx,ch_) in enumerate(items):
        s=x[b[k]:b[k+1]];nz=np.where(np.abs(s)>10**(thr/20))[0]
        if len(nz):s=s[max(0,nz[0]-1500):min(len(s),nz[-1]+4000)]
        fade=min(len(s),int(SR*.08));s=s.copy();s[-fade:]*=np.linspace(1,0,fade)
        p=subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-af','loudnorm=I=-16:TP=-1.5','-ar','44100','-ac','1','-b:a','64k',os.path.join(OUT,idx+'.mp3')],input=s.tobytes(),check=True)
        print(f'  {idx:6s} {len(s)/SR:5.2f}s {ch_/(len(s)/SR):5.1f} c/s')
