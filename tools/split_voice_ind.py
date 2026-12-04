# usage: python3 tools/split_voice_ind.py <indian_voice_pack.mp3>
import json,subprocess,sys,os
src=sys.argv[1];offs=json.load(open(os.path.join(os.path.dirname(__file__),''+(sys.argv[2] if len(sys.argv)>2 else 'voice_ind_offsets.json')+'')))
out=os.path.join(os.path.dirname(__file__),'..','public','audio')
for i,t,d in offs:
    subprocess.run(['ffmpeg','-v','error','-y','-ss',str(max(0,t-.05)),'-t',str(d+.1),'-i',src,'-ac','1','-b:a','64k',os.path.join(out,i+'.mp3')],check=True)
idx=os.path.join(out,'index.json');ids=set(json.load(open(idx)));ids.update(i for i,_,_ in offs);json.dump(sorted(ids),open(idx,'w'))
print('wrote',len(offs),'lines')
