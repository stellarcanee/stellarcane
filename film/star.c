// Draws a giant star (and optionally the Sun in front of it) in true relative size.
// stdin: one line per picture "W H t turn R ox oy view sx sy sun corona"; stdout: raw rgb24 pictures.
// Lengths in solar radii. (sx,sy) = pixel where the point (ox,oy) of the giant appears.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{float x,y,z;}V;
static inline unsigned H(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*2147483647u; h=(h^(h>>13))*1274126177u; return h^(h>>16);}
static inline float g(unsigned h,float x,float y,float z){h&=15;float u=h<8?x:y,v=h<4?y:(h==12||h==14?x:z);return ((h&1)?-u:u)+((h&2)?-v:v);}
static float N(float x,float y,float z){int X=floorf(x),Y=floorf(y),Z=floorf(z);x-=X;y-=Y;z-=Z;float u=x*x*x*(x*(x*6-15)+10),v=y*y*y*(y*(y*6-15)+10),w=z*z*z*(z*(z*6-15)+10);
#define L(a,b,t) ((a)+(t)*((b)-(a)))
#define G(i,j,k) g(H(X+i,Y+j,Z+k),x-i,y-j,z-k)
return L(L(L(G(0,0,0),G(1,0,0),u),L(G(0,1,0),G(1,1,0),u),v),L(L(G(0,0,1),G(1,0,1),u),L(G(0,1,1),G(1,1,1),u),v),w);}
// octaves fade out once they get smaller than a pixel (px = pixel size on the unit sphere)
static float fbm(V p,float f,float px,float t,int maxo,float gain,int ridge){float s=0,a=1,n=0;for(int o=0;o<maxo;o++){float lim=.5f/px; float w=f<lim*.5f?1:f<lim?2-2*f/lim:0; if(w<=0&&o>0)break; float q=N(p.x*f+o*17.3f,p.y*f+t*(1+.25f*o),p.z*f-o*9.1f); if(ridge)q=.5f-fabsf(q); s+=a*w*q;n+=a;a*=gain;f*=2.03f;}return s/n;}
static float sm(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
static void ramp(float v,const float (*c)[4],int n,float*o){int i=0;while(i<n-2&&v>c[i+1][0])i++;float t=(v-c[i][0])/(c[i+1][0]-c[i][0]);t=t<0?0:t>1?1:t;for(int k=0;k<3;k++)o[k]=c[i][k+1]+(c[i+1][k+1]-c[i][k+1])*t;}
static const float RB[6][4]={{0,.07,.004,.001},{.3,.36,.028,.005},{.5,.85,.13,.02},{.68,1.25,.33,.06},{.85,1.6,.58,.14},{1,2.1,1.1,.40}};
static const float RS[4][4]={{0,1.0,.36,.07},{.4,1.9,1.0,.36},{.7,2.7,1.9,1.0},{1,3.4,2.9,2.1}};
int main(void){int W,HH,sun,cor; float t,a,R,ox,oy,view,sx,sy; unsigned char*b=0; float*im=0; int cap=0;
 while(scanf("%d %d %f %f %f %f %f %f %f %f %d %d",&W,&HH,&t,&a,&R,&ox,&oy,&view,&sx,&sy,&sun,&cor)==12){
  if(W*HH>cap){cap=W*HH;b=realloc(b,cap*3);im=realloc(im,cap*12);} float px=view/W;
  #pragma omp parallel for schedule(dynamic,8)
  for(int y=0;y<HH;y++)for(int x=0;x<W;x++){ float*o=im+(y*W+x)*3; float X=(x-sx)*px+ox,Y=-(y-sy)*px+oy; float r=sqrtf(X*X+Y*Y)/R; o[0]=o[1]=o[2]=0;
   float ang=atan2f(Y,X); float wob=1+.012f*N(cosf(ang)*2.2f,sinf(ang)*2.2f,t*.6f)+.004f*N(cosf(ang)*9,sinf(ang)*9,t); if(cor!=1)wob=1; float rr=r/wob;
   // corona 2: no hard surface. The gas thins out over about 1.5 % of the radius: sharp from afar, a haze from close by
   float soft=1,gas=0; if(cor==2){ float P2=px/R; V e={X/R,Y/R,t*.05f}; float n=fbm(e,9,P2,t*.35f,10,.60f,0), m=fbm(e,34,P2,t*.6f,9,.62f,1)-.33f; float dd=(r-1)/.012f+5.2f*n-3.0f*m*sm(.004f,.0006f,P2); soft=1/(1+expf(1.5f*dd)); gas=expf(-(dd>0?dd:0)*.30f)*(.42f+2.1f*m*sm(.004f,.0006f,P2)+.5f*n); if(gas<0)gas=0; if(r>=.985f&&soft>.004f)rr=.985f; else if(r>=1)rr=r; }
   if(rr<1){ float z=sqrtf(1-rr*rr); V p={(X/R)*cosf(a)+z*sinf(a),Y/R,-(X/R)*sinf(a)+z*cosf(a)}; float P=px/R/(z*.75f+.25f);
     V q={p.x+.34f*N(p.x*1.7f,p.y*1.7f,p.z*1.7f+t*.5f),p.y+.34f*N(p.x*1.7f+9,p.y*1.7f,p.z*1.7f-t*.5f),p.z+.34f*N(p.x*1.7f,p.y*1.7f+7,p.z*1.7f)};
     float big=fbm(q,1.5f,P,t*.5f,14,.60f,0), rg=fbm(q,3.1f,P,t*.7f,12,.62f,1); float u=.45f+1.0f*big+.70f*(rg-.36f);
     if(P<.004f){float det=fbm(p,130,P,t*3,8,.62f,1)-.33f; u+=.34f*det*sm(.004f,.0008f,P);}
     float col[3]; ramp(u,RB,6,col); float ld=.34f+.66f*powf(z,.55f); float edge=sm(1,1-1.5f*px/R,rr); for(int k=0;k<3;k++)o[k]=col[k]*(k==0?powf(ld,.8f):k==1?powf(ld,1.35f):powf(ld,1.8f))*(cor==2?soft:.62f+.38f*edge); }
   float d=cor==2?r-1:rr-1; if(cor==2){ float g0=gas*(1-soft)*.95f; o[0]+=g0*1.0f;o[1]+=g0*.20f;o[2]+=g0*.035f; } if(cor==2&&d<0)d=0; if((d>0||cor==2)&&cor){ if(px>.9f){unsigned h=H(x/3,y/3,7); if(h%900==0){float q=((x%3)-1)*((x%3)-1)+((y%3)-1)*((y%3)-1),m=(h>>12)%100/100.f; m=m*m*m*.9f*expf(-q*1.4f)*sm(.9f,1.4f,px)*sm(.05f,.4f,d); o[0]+=m;o[1]+=m*.9f;o[2]+=m*.85f;}} float w=.5f+.5f*fbm((V){cosf(ang)*3,sinf(ang)*3,d*3-t*.4f},1,.001f,0,5,.6f,0)*2; float gl=.42f*expf(-d*22)+.13f*w*expf(-d*5); if(cor==2)gl*=(1-soft)*.55f; o[0]+=gl;o[1]+=gl*.20f;o[2]+=gl*.045f; }
   if(!sun)continue; float SX=X-ox,SY=Y-oy,s=sqrtf(SX*SX+SY*SY),aa=px*1.2f;
   if(s<1){ float z=sqrtf(1-s*s),c=t*.6f; V p={SX*cosf(c)+z*sinf(c),SY,-SX*sinf(c)+z*cosf(c)}; float P=px/(z*.7f+.3f); float u=.62f+.75f*fbm(p,3,P,t*2,3,.5f,0)+.95f*(fbm(p,24,P,t*5,5,.68f,1)-.33f); float act=fbm(p,1.8f,P,0,4,.55f,0); u+=.6f*sm(.22f,.42f,act)-1.2f*sm(.33f,.42f,-act);
     float col[3]; ramp(u,RS,4,col); float ld=.42f+.58f*powf(z,.6f),k0=sm(1,1-aa,s); for(int k=0;k<3;k++)o[k]=o[k]*(1-k0)+k0*col[k]*(k==2?ld*ld:ld)*1.15f; }
   else { float e=s-1; float gl=1.1f*expf(-e*11)+.34f*expf(-e*2.6f); gl*=sm(.35f,.02f,px)*(.75f+.5f*N(SX/s*3.2f,SY/s*3.2f,s*.6f+t*2)); o[0]+=gl*1.1f;o[1]+=gl*.72f;o[2]+=gl*.30f; }
  }
  for(int i=0;i<W*HH;i++)for(int k=0;k<3;k++){float x=im[i*3+k]*.80f; x=(x*(2.51f*x+.03f))/(x*(2.43f*x+.59f)+.14f); x=x<0?0:x>1?1:x; b[i*3+k]=(unsigned char)(255*powf(x,1/2.2f)+.5f);}
  fwrite(b,1,W*HH*3,stdout); fflush(stdout); }
 return 0;}
