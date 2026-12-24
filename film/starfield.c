// Real star field. usage: starfield stars.bin W H ; one camera per line on stdin:
// Cx Cy Cz  Fx Fy Fz  Rx Ry Rz  Ux Uy Uz  focal(px) centreX centreY  zeroMagnitude   -> one rgb24 picture on stdout
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define Q 4
static float lo(float a,float b){return a<b?a:b;} static float hi(float a,float b){return a>b?a:b;}
int main(int ac,char**av){
 if(ac<4)return 1; int W=atoi(av[2]),H=atoi(av[3]),QW=W/Q,QH=H/Q; FILE*f=fopen(av[1],"rb"); if(!f)return 2;
 fseek(f,0,SEEK_END); long n=ftell(f)/28; rewind(f); float*S=malloc(n*28); if(fread(S,28,n,f)!=(size_t)n)return 3; fclose(f);
 float*B=malloc(sizeof(float)*W*H*3),*G=malloc(sizeof(float)*QW*QH*3); unsigned char*o=malloc(W*H*3); float c[16];
 for(;;){ for(int i=0;i<16;i++) if(scanf("%f",c+i)!=1) return 0;
  memset(B,0,sizeof(float)*W*H*3); memset(G,0,sizeof(float)*QW*QH*3);
  for(long i=0;i<n;i++){ float*q=S+7*i,x=q[0]-c[0],y=q[1]-c[1],z=q[2]-c[2],d=sqrtf(x*x+y*y+z*z),w=x*c[3]+y*c[4]+z*c[5]; if(w<.05f)continue;
   float X=c[13]+c[12]*(x*c[6]+y*c[7]+z*c[8])/w,Y=c[14]-c[12]*(x*c[9]+y*c[10]+z*c[11])/w; if(X<-150||Y<-150||X>W+150||Y>H+150)continue;
   float m=q[3]+5*log10f(hi(d,.5f)/10),F=.8f*powf(10,-.4f*(m-c[15])); if(F<.008f)continue; F=lo(powf(F,.86f),400);
   float s=1+.16f*log1pf(F),r=s*sqrtf(2*logf(F/.004f+1))+1; int xa=hi(0,ceilf(X-r)),xb=lo(W-1,floorf(X+r)),ya=hi(0,ceilf(Y-r)),yb=lo(H-1,floorf(Y+r));
   for(int v=ya;v<=yb;v++)for(int u=xa;u<=xb;u++){ float k=F*expf(-((u-X)*(u-X)+(v-Y)*(v-Y))/(2*s*s)); for(int j=0;j<3;j++)B[(v*W+u)*3+j]+=k*(q[4+j]*.85f+.15f); }
   if(F>2){ float a=X/Q-.375f,b=Y/Q-.375f,A=.055f*powf(F,.62f); int R=36; xa=hi(0,a-R);xb=lo(QW-1,a+R);ya=hi(0,b-R);yb=lo(QH-1,b+R);
    for(int v=ya;v<=yb;v++)for(int u=xa;u<=xb;u++){ float e=(u-a)*(u-a)+(v-b)*(v-b),k=A*(1/(1+e/5)-1/(1+R*R/5.f)); if(k>0)for(int j=0;j<3;j++)G[(v*QW+u)*3+j]+=k*q[4+j]; } } }
  static const float bg[3]={.0035f,.005f,.011f};
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){ float a=lo(hi((x-1.5f)/Q,0),QW-1.001f),b=lo(hi((y-1.5f)/Q,0),QH-1.001f); int u=a,v=b; float s=a-u,t=b-v; float*g=G+(v*QW+u)*3,*h=g+QW*3;
   for(int j=0;j<3;j++){ float l=(g[j]*(1-s)+g[j+3]*s)*(1-t)+(h[j]*(1-s)+h[j+3]*s)*t; o[(y*W+x)*3+j]=lo(255,powf(1-expf(-(B[(y*W+x)*3+j]+l+bg[j])*1.15f),1/1.62f)*255); } }
  fwrite(o,1,W*H*3,stdout); fflush(stdout); } }
