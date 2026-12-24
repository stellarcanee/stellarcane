// Real 3D clouds of gas and dust around an optional star, drawn by marching rays through them.
// stdin, one line per picture: W H time  cam(x y z) look(x y z) fov  Rs starR starG starB glow  mode dens cover scale r0 r1 flow  dustR dustG dustB ambR ambG ambB skystars seed
// mode 0 = fills space, 1 = shell between r0 and r1 around the star, 2 = gas streaming away from the star. stdout: raw rgb24.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{float x,y,z;}V;
static inline V add(V a,V b){return (V){a.x+b.x,a.y+b.y,a.z+b.z};} static inline V mul(V a,float k){return (V){a.x*k,a.y*k,a.z*k};} static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V crs(V a,V b){return (V){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};} static inline V nrm(V a){return mul(a,1/sqrtf(dot(a,a)+1e-12f));}
static inline unsigned H(int x,int y,int z){unsigned h=x*374761393u+y*668265263u+z*2147483647u; h=(h^(h>>13))*1274126177u; return h^(h>>16);}
static inline float g(unsigned h,float x,float y,float z){h&=15;float u=h<8?x:y,v=h<4?y:(h==12||h==14?x:z);return ((h&1)?-u:u)+((h&2)?-v:v);}
static inline float N(float x,float y,float z){int X=(int)floorf(x),Y=(int)floorf(y),Z=(int)floorf(z);x-=X;y-=Y;z-=Z;float u=x*x*x*(x*(x*6-15)+10),v=y*y*y*(y*(y*6-15)+10),w=z*z*z*(z*(z*6-15)+10);
#define L(a,b,t) ((a)+(t)*((b)-(a)))
#define G(i,j,k) g(H(X+i,Y+j,Z+k),x-i,y-j,z-k)
return L(L(L(G(0,0,0),G(1,0,0),u),L(G(0,1,0),G(1,1,0),u),v),L(L(G(0,0,1),G(1,0,1),u),L(G(0,1,1),G(1,1,1),u),v),w);}
static float sm(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
static float T,Rs,dens,cover,scale,r0,r1,flow,seed; static int mode;
static float D(V p,int oct){ float r=sqrtf(dot(p,p)); float env=1; V q=p;
  if(mode==1){ env=sm(r0*.75f,r0*1.15f,r)*(1-sm(r1*.7f,r1,r)); if(env<=0)return 0; }
  if(mode==2){ env=sm(Rs*.99f,Rs*1.05f,r)*(1-sm(r1*.6f,r1,r))*powf(Rs/(r+1e-3f),1.3f)*1.6f; if(env<=0)return 0; float k=1+.55f*(r-Rs)/Rs; q=mul(p,1/k); q=add(q,mul(nrm(p),-flow*T)); }
  q=mul(q,scale); q.x+=seed*7.1f; q.y+=mode==0?flow*T:0; float wx=N(q.x*.6f+3,q.y*.6f,q.z*.6f+T*.05f),wy=N(q.x*.6f,q.y*.6f+9,q.z*.6f); q.x+=.9f*wx;q.y+=.9f*wy;
  float s=0,a=1,n=0,f=1; for(int o=0;o<oct;o++){float v=N(q.x*f+o*5.2f,q.y*f,q.z*f+T*.03f*(o+1)); if(o>1)v=.42f-1.25f*fabsf(v); s+=a*v;n+=a;a*=.62f;f*=2.13f;} s=s/n;
  float d=s*2.6f+cover-.45f; return d<=0?0:fminf(d*d*3.2f+d*.5f,2.2f)*env*dens; }
int main(void){int W,HH; V c,l,sc,du,am; float fov,glow,sky; unsigned char*b=0;float*im=0;int cap=0;
 while(scanf("%d %d %f %f %f %f %f %f %f %f %f %f %f %f %f %d %f %f %f %f %f %f %f %f %f %f %f %f %f %f",&W,&HH,&T,&c.x,&c.y,&c.z,&l.x,&l.y,&l.z,&fov,&Rs,&sc.x,&sc.y,&sc.z,&glow,&mode,&dens,&cover,&scale,&r0,&r1,&flow,&du.x,&du.y,&du.z,&am.x,&am.y,&am.z,&sky,&seed)==30){
  if(W*HH>cap){cap=W*HH;b=realloc(b,cap*3);} V F=nrm(add(l,mul(c,-1))),Ri=nrm(crs(F,(V){0,1,0})),U=crs(Ri,F); float k=tanf(fov*.5f*M_PI/180); float far=mode?r1*1.02f:9; 
  #pragma omp parallel for schedule(dynamic,6)
  for(int y=0;y<HH;y++)for(int x=0;x<W;x++){ float px=(x+.5f-W*.5f)/(HH*.5f)*k,py=-(y+.5f-HH*.5f)/(HH*.5f)*k; V d=nrm(add(add(F,mul(Ri,px)),mul(U,py))); float o[3]={0,0,0},tr=1;
    float B=dot(c,d),cc=dot(c,c),t0=.02f,t1=far; float hit=1e9; if(Rs>0){float q=B*B-cc+Rs*Rs; if(q>0){float t=-B-sqrtf(q); if(t>0)hit=t;}}
    if(mode){float q=B*B-cc+far*far; if(q<=0)t1=-1; else {t0=fmaxf(.02f,-B-sqrtf(q)); t1=-B+sqrtf(q);}} if(hit<t1)t1=hit;
    int S=64; float jit=(H(x,y,3)&1023)/1023.f; if(t1>t0){ float span=t1-t0; for(int i=0;i<S&&tr>.012f;i++){ float u0=(i+jit)/S, t=t0+span*(mode?u0:u0*u0*.75f+u0*.25f), dt=span/S*(mode?1:1.5f*u0+.25f); V p=add(c,mul(d,t)); float de=D(p,tr>.4f?7:5); if(!mode)de*=sm(0,.35f,t); if(de<=0)continue;
       float r2=dot(p,p),r=sqrtf(r2),sh=1; if(glow>0){ V s=mul(p,-1/(r+1e-4f)); float tau=0,st=fminf(.35f,r*.3f); for(int j=1;j<4;j++)tau+=D(add(p,mul(s,st*j*.8f)),2)*st; sh=glow*expf(-tau*2.6f)/(.12f+r2*(mode?1/(Rs*Rs*6+.05f):.8f)); }
       float a=1-expf(-de*dt*6.0f),e=tr*a; float amb=.55f+.45f*p.y*.5f; o[0]+=e*(du.x*sc.x*sh+am.x*amb);o[1]+=e*(du.y*sc.y*sh+am.y*amb);o[2]+=e*(du.z*sc.z*sh+am.z*amb); tr*=1-a; } }
    if(hit<1e8){ V p=mul(add(c,mul(d,hit)),1/Rs); float z=-dot(p,d); z=z<0?0:z; float s=0,a=1,n=0,f=1.6f; V q=add(p,(V){.35f*N(p.x*1.7f,p.y*1.7f,p.z*1.7f+T*.1f),.35f*N(p.x*1.7f+9,p.y*1.7f,p.z*1.7f),0}); for(int i=0;i<8;i++){s+=a*N(q.x*f+i*17,q.y*f+T*.1f,q.z*f);n+=a;a*=.6f;f*=2.03f;} float v=.62f+1.5f*s/n; float ld=.32f+.68f*powf(z,.6f); o[0]+=tr*sc.x*v*ld*3.4f;o[1]+=tr*sc.y*v*v*ld*ld*2.9f;o[2]+=tr*sc.z*v*v*ld*ld*2.6f; }
    else { if(sky>0){ float th=atan2f(d.x,d.z)*420,ph=asinf(d.y)*420; int X=(int)floorf(th),Y=(int)floorf(ph); for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){unsigned h=H(X+i,Y+j,(int)seed+11); if(h%1000<13){float fx=X+i+((h>>10)&255)/255.f-th,fy=Y+j+((h>>18)&255)/255.f-ph,m=((h>>5)%100)/100.f; m=.12f+1.6f*m*m*m*m; float e=m*expf(-(fx*fx+fy*fy)*7)*sky*tr; o[0]+=e;o[1]+=e*.93f;o[2]+=e*.9f;}} }
      if(Rs>0&&glow>0){ float t=-B; if(t>0){ float q=sqrtf(fmaxf(0,cc-B*B))-Rs; if(q<0)q=0; float e=(.55f*expf(-q/Rs*7)+.13f*expf(-q/Rs*1.6f))*fminf(1.4f,glow)*(.35f+.65f*tr); o[0]+=e*sc.x;o[1]+=e*sc.y*.8f;o[2]+=e*sc.z*.7f; } } }
    for(int i=0;i<3;i++){float v=o[i]*.9f; v=(v*(2.51f*v+.03f))/(v*(2.43f*v+.59f)+.14f); v=v<0?0:v>1?1:v; b[(y*W+x)*3+i]=(unsigned char)(255*powf(v,1/2.2f)+.5f);} }
  fwrite(b,1,W*HH*3,stdout); fflush(stdout); } return 0;}
