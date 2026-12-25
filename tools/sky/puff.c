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

static float rad=.80f;static _Thread_local float tt;static float S0[3]={0,0,0};
static float D(float x,float y,float z){float r=sqrtf(x*x+y*y*1.05f+z*z);if(r>1.05f)return 0;float q=tt*.55f;float wx=fb(x*1.6f+5,y*1.6f-q*1.4f,z*1.6f+q,3)-.5f,wy=fb(x*1.6f+15,y*1.6f-q*1.4f,z*1.6f+q+9,3)-.5f;x+=wx*.55f;y+=wy*.55f;r=sqrtf(x*x+y*y+z*z);
 float n=wor(x*2.1f+3,y*2.1f-q*1.6f,z*2.1f+q)*.55f+wor(x*4.6f,y*4.6f-q*2.2f+4,z*4.6f+q)*.28f+wor(x*9.7f+1,y*9.7f-q*3,z*9.7f+q)*.17f;float d=ss(1.0f,.28f,r+ (1-n)*.86f-.22f);return d;}
int main(){int C=256,N=4;uint8_t*p=calloc(C*N*C*N,4);
 #pragma omp parallel for schedule(dynamic,1)
 for(int f=0;f<16;f++){
  /* loop: blend two time offsets */
  for(int y=0;y<C;y++)for(int x=0;x<C;x++){float X=(x+.5f)/C*2.12f-1.06f,Y=1.06f-(y+.5f)/C*2.12f;float T=1,L=0,A=0,W=0;int M=44;float dt=2.1f/M;
   for(int i=0;i<M&&T>.015f;i++){float Z=1.05f-(i+.5f)*dt;float a=f/16.f;tt=a*3;float d;
     { float d0=D(X,Y,Z);float w=ss(.62f,1.f,a);if(w>0){tt=(a-1)*3;d0=d0*(1-w)+D(X,Y,Z)*w;}d=d0;}
     if(d<=.004f)continue;float od=0;float st=.07f,qx=X,qy=Y,qz=Z;tt=a*3;for(int l=0;l<6;l++){qx+=.52f*st;qy+=.68f*st;qz+=.52f*st;od+=D(qx,qy,qz)*st;st*=1.35f;}
     float am=0;am+=D(X,Y+.22f,Z);am+=D(X+.16f,Y+.1f,Z+.16f);float at=1-expf(-d*dt*8.5f);L+=T*at*(expf(-od*5.2f)*.85f+expf(-od*1.3f)*.15f);A+=T*at*expf(-am*.75f);W+=T*at;T*=1-at;}
   float al=1-T;float e=hypotf(X,Y);al*=1-ss(.93f,1.04f,e);int o=((f/N*C+y)*C*N+(f%N)*C+x)*4;float iw=W>1e-4f?1/W:0;p[o]=255*fminf(1,L*iw*1.25f);p[o+1]=255*fminf(1,A*iw);p[o+2]=0;p[o+3]=255*al;}}
 FILE*q=fopen("puff.raw","wb");fwrite(p,1,C*N*C*N*4,q);fclose(q);}
