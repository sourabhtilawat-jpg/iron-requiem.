// offline cloud panorama: raymarched density with sun scattering, equirect, matches the game's fog colour at the horizon
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <stdint.h>
typedef struct{float x,y,z;}V;
static uint32_t h3(int x,int y,int z){uint32_t h=x*374761393u+y*668265263u+z*2147483647u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static float hf(int x,int y,int z){return (h3(x,y,z)&0xffffff)/16777215.f;}
static float sm(float t){return t*t*(3-2*t);}
static float vn(float x,float y,float z){int X=floorf(x),Y=floorf(y),Z=floorf(z);float a=sm(x-X),b=sm(y-Y),c=sm(z-Z);
#define L(p,q,t) ((p)+((q)-(p))*(t))
 return L(L(L(hf(X,Y,Z),hf(X+1,Y,Z),a),L(hf(X,Y+1,Z),hf(X+1,Y+1,Z),a),b),L(L(hf(X,Y,Z+1),hf(X+1,Y,Z+1),a),L(hf(X,Y+1,Z+1),hf(X+1,Y+1,Z+1),a),b),c);}
static float wor(float x,float y,float z){int X=floorf(x),Y=floorf(y),Z=floorf(z);float d=9;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)for(int k=-1;k<2;k++){uint32_t h=h3(X+i+911,Y+j+77,Z+k+5);float a=X+i+(h&1023)/1023.f-x,b=Y+j+((h>>10)&1023)/1023.f-y,c=Z+k+((h>>20)&1023)/1023.f-z;float q=a*a+b*b+c*c;if(q<d)d=q;}return 1-fminf(1,sqrtf(d));}
static float fb(float x,float y,float z,int o){float a=.5,s=0,t=0;for(int i=0;i<o;i++){s+=a*vn(x,y,z);t+=a;a*=.5;x=x*2.03f+7.1f;y=y*2.03f+3.3f;z=z*2.03f+1.7f;}return s/t;}
static float ss(float a,float b,float v){float t=(v-a)/(b-a);t=t<0?0:t>1?1:t;return t*t*(3-2*t);}
float cov,dens,B0=1.5,B1=3.4,SX=.42,type; // km
static float den(V p,int full){float h=(p.y-B0)/(B1-B0);if(h<0||h>1)return 0;
  float w=fb(p.x*SX*.45f+3,type*3,p.z*SX*.45f+9,3);float c=fb(p.x*SX,p.y*SX*1.3f,p.z*SX,4)*.62f+w*.38f;
  float prof=type>.5f?ss(0,.12,h)*(1-ss(.35,1,h)*.75f):ss(0,.07,h)*(1-ss(.12+.75*ss(cov-.02f,cov+.16f,w*.7f+c*.3f),1.0,h));
  float d=ss(cov,cov+(type>.5f?.30f:.13f),c)*prof;if(d<=.001f)return 0;
  if(full){float e=wor(p.x*2.1f,p.y*2.1f,p.z*2.1f)*.52f+wor(p.x*5.3f,p.y*5.3f,p.z*5.3f)*.30f+wor(p.x*11.f,p.y*11.f,p.z*11.f)*.18f;d-=(1-e)*(type>.5f?.34f:.80f)*(1-d*.65f);}
  return d<0?0:d*dens;}
static float hg(float c,float g){float k=1+g*g-2*g*c;return (1-g*g)/(k*sqrtf(k))*.25f;}
int main(int n,char**a){ // out W cov dens type sunel sunaz zr zg zb hr hg hb sr sg sb night amb sunK
  const char*o=a[1];int W=atoi(a[2]),H=W/2;cov=atof(a[3]);dens=atof(a[4]);type=atof(a[5]);float el=atof(a[6])*M_PI/180,uaz=atof(a[7]);float z[3],hz[3],sc[3];for(int i=0;i<3;i++){z[i]=atof(a[8+i]);hz[i]=atof(a[11+i]);sc[i]=atof(a[14+i]);}int night=atoi(a[17]);float amb=atof(a[18]),sk=atof(a[19]);float off=atof(a[20]);
  V S={cosf(el)*cosf(uaz),sinf(el),cosf(el)*sinf(uaz)};uint8_t*px=malloc(W*H*3);const float R=6371;
  #pragma omp parallel for schedule(dynamic,4)
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){float az=((x+.5f)/W-.5f)*2*M_PI,e=(.5f-(y+.5f)/H)*M_PI;V d={cosf(e)*cosf(az),sinf(e),cosf(e)*sinf(az)};float C[3];float up=d.y<0?0:d.y;float k=powf(up,.5f);
    float cs=d.x*S.x+d.y*S.y+d.z*S.z;for(int i=0;i<3;i++)C[i]=hz[i]+(z[i]-hz[i])*k;
    float gl=powf(fmaxf(0,cs),6)*.16f+powf(fmaxf(0,cs),48)*.28f+powf(fmaxf(0,cs),600)*.8f;if(night){gl=powf(fmaxf(0,cs),60)*.10f+powf(fmaxf(0,cs),900)*.35f;}
    float hh=ss(-.02,.06,d.y);for(int i=0;i<3;i++)C[i]+=sc[i]*gl*(night?1:.75f)*sk*(.35f+.65f*hh);
    if(night){ // stars, milky way, moon with maria
      float g=512;V q={d.x*g,d.y*g,d.z*g};float mw=powf(fmaxf(0,1-fabsf(d.x*.62f+d.y*.55f-d.z*.56f)*2.6f),2)*(.35f+.9f*fb(d.x*5+4,d.y*5,d.z*5,5));float st=0;int cx=floorf(q.x*.5f),cy=floorf(q.y*.5f),cz=floorf(q.z*.5f);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)for(int l=-1;l<2;l++){uint32_t r=h3(cx+i,cy+j,cz+l);if((r%1000)<(uint32_t)(5+22*mw)){float ax=(cx+i+.5f)*2,ay=(cy+j+.5f)*2,az2=(cz+l+.5f)*2;float dd=(ax-q.x)*(ax-q.x)+(ay-q.y)*(ay-q.y)+(az2-q.z)*(az2-q.z);float m=powf(((r>>12)&1023)/1023.f,4);st+=(.25f+1.6f*m)*expf(-dd*(1.6f-m*.8f));}}
      float f=ss(.02,.3,d.y);C[0]+=(st*.9f+mw*.045f)*f;C[1]+=(st*.95f+mw*.05f)*f;C[2]+=(st+mw*.07f)*f;float an=acosf(fminf(1,cs))*180/M_PI;if(an<1.6f){float m=.72f+.35f*fb(d.x*60,d.y*60,d.z*60,4);float ed=1-ss(1.2,1.32,an);for(int i=0;i<3;i++)C[i]+=ed*m*(i==2?1.f:.94f);}}
    else{float an=acosf(fminf(1,cs))*180/M_PI;float ed=1-ss(.5,.9,an);for(int i=0;i<3;i++)C[i]+=ed*1.2f*(cov<.42f||type<.5f);}
    if(d.y>.012f){float t0,t1;{float b=R*d.y;t0=-b+sqrtf(b*b+2*R*B0+B0*B0);t1=-b+sqrtf(b*b+2*R*B1+B1*B1);}if(t1-t0>9)t1=t0+9;int N=64;float dt=(t1-t0)/N;float T=1,Lsum=0,As=0,tav=0,wt=0;float j=(h3(x,y,3)&1023)/1023.f;
      float ph=hg(cs,.55f)*.75f+hg(cs,-.2f)*.35f+.05f;
      for(int i=0;i<N&&T>.02f;i++){float t=t0+(i+j)*dt;V p={d.x*t+off,d.y*t+t*t*(1-d.y*d.y)/(2*R),d.z*t+off*.7f};float D=den(p,1);if(D<=.002f)continue;float od=0,st=.10f;V q=p;for(int l=0;l<6;l++){q.x+=S.x*st;q.y+=S.y*st;q.z+=S.z*st;od+=den(q,l<3)*st;st*=1.55f;}
        float h=(p.y-B0)/(B1-B0);float be=expf(-od*7)*.8f+expf(-od*1.6f)*.28f;float pw=1-expf(-D*9*.6f);float s=be*(.45f+.55f*pw)*ph*3.1f;float at=1-expf(-D*dt*9);Lsum+=T*at*s;{float mo=type>.5f?.42f+1.15f*ss(.25,.75,fb(p.x*.9f+40,p.z*.9f+3,type*7+p.y,5)):1;As+=T*at*(.42f+.58f*h)*mo;Lsum+=type>.5f?T*at*.10f*(mo-.9f):0;}tav+=T*at*t;wt+=T*at;T*=1-at;}
      if(wt>.001f){tav/=wt;float hf2=expf(-tav*(type>.5f?.055f:.036f));float ax=ss(.012,.07,d.y);for(int i=0;i<3;i++){float ac=amb*(z[i]*.45f+hz[i]*.62f);float cc=(sc[i]*Lsum*sk+ac*As)/wt;cc=C[i]*(1-hf2)+cc*hf2;float A=(1-T)*ax;C[i]=C[i]*(1-A)+cc*A;}}}
    for(int i=0;i<3;i++){float v=C[i];v=v<0?0:v;v=v>.8f?.8f+.2f*(1-expf(-(v-.8f)/.2f)):v;v=v<=.0031308f?v*12.92f:1.055f*powf(v,1/2.4f)-.055f;v+=((h3(x,y,i+9)&255)/255.f-.5f)/255;px[(y*W+x)*3+i]=v<0?0:v>1?255:(uint8_t)(v*255+.5f);}}
  FILE*f=fopen(o,"wb");fprintf(f,"P6\n%d %d\n255\n",W,H);fwrite(px,1,W*H*3,f);fclose(f);}
