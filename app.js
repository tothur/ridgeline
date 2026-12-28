// Ridgeline: raw WebGL2, no libraries. Scene units are metres: x east, y up, z south.
{
const $=i=>document.getElementById(i),cv=$('gl'),gl=cv.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,phone=Math.min(innerWidth,innerHeight)<700||/[?&]phone/.test(location.search);
let VW=innerWidth,VH=innerHeight,side=false,compact=false,pane=false,awake=0,uiUntil=0,rects=[],rectAt=-1;
// drawing stops when nothing moves; any touch, control or change wakes it
const wake=(ms=1600)=>{awake=Math.max(awake,performance.now()+ms)},ui=()=>{uiUntil=performance.now()+800;wake()};
const clamp=(x,a,b)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,sst=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};

/* ---------- shaders ---------- */
const COMMON=`precision highp float;precision highp sampler2D;
uniform vec3 uSun,uCam;uniform float uTime,uExp;
uniform vec4 uWx;// cloud 0..1, murk of rain, snow or mist 0..1, wet ground 0..1, cloud drift
// what is the same for every pixel of a frame: light(app) fills this once, see frameLight
layout(std140) uniform Fr{vec4 fS,fA,fZ,fH,fG,fD,fO,fP;};
float ovc(){return fS.w;}
vec3 skyCol(vec3 d){float t=dot(normalize(d.xz+1e-5),fP.xy)*.5+.5,y=max(d.y,0.),s=max(dot(d,fD.xyz),0.);
 vec3 c=mix(mix(fH.rgb,vec3(1.05,.47,.2),fH.w*(.18+.72*t*t*t)),fZ.rgb,1.-exp(-y*3.6));
 c=mix(c,fO.rgb+min(y*1.6,1.)*vec3(fA.w,fZ.w,fP.z),fO.w);
 float s2=s*s,s4=s2*s2,s8=s4*s4,s16=s8*s8,s32=s16*s16;return c+fG.rgb*(s8*s*fG.w+s8*s16*s32*s32*s32*fD.w);}
vec3 sunCol(){return fS.rgb;}
vec3 ambCol(){return fA.rgb;}
vec3 air(vec3 c,vec3 p){vec3 v=p-uCam;float d=length(v);v/=d;float hz=exp(-max(mix(p.y,uCam.y,.35)-600.,0.)/1500.);
 d/=1.+max(uCam.y-12000.,0.)/11000.;float f=1.-exp(-d*(.8e-5+1.9e-5*hz+uWx.y*uWx.y*8.5e-4+ovc()*1.2e-5));vec3 s=skyCol(normalize(vec3(v.x,abs(v.y)*.4+.02,v.z)));return mix(c,s,clamp(f,0.,mix(.94,.995,uWx.y)));}
vec3 tone(vec3 x){x*=.74*uExp;x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(1./2.2));}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
`;
const V=s=>'#version 300 es\n'+s,F=s=>'#version 300 es\n'+COMMON+s;
function prog(v,f){const p=gl.createProgram(),sh=[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]].map(([t,s])=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);gl.attachShader(p,o);return o});
 ['aP','aD','aA','aM','aI','aB','aJ','aU','aW'].forEach((n,i)=>gl.bindAttribLocation(p,i,n));gl.linkProgram(p);let u=null;
 return{p,get u(){if(u)return u;if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error((sh.map(o=>gl.getShaderInfoLog(o)).join('')||gl.getProgramInfoLog(p)||'shader')+'');const b=gl.getUniformBlockIndex(p,'Fr');if(b!==gl.INVALID_INDEX)gl.uniformBlockBinding(p,b,0);
  const q={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i),k=a.name.replace('[0]',''),l=gl.getUniformLocation(p,a.name);if(l)q[k]=l}return u=q}}}
// the light of this moment: sun, sky and ambient colours as every shader uses them
const FL=new Float32Array(32);let flb=null;
function frameLight(){const m3=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),E=Math.exp,el=sun[1],cl=Wx.u[0],mk=Wx.u[1],ov=sst(.55,.97,cl),day=sst(-.12,.22,el),warm=E(-(((el-.02)/.17)**2)),k=sst(-.12,.06,el);
 const S=m3([1,.36,.12],[1,.93,.82],sst(0,.42,el)).map(v=>v*sst(-.02,.09,el)*3.3*(1-.95*ov)*(1-.25*sst(.2,.6,cl)));let a=m3([.035,.055,.13],[.24,.41,.78],sst(-.14,.3,el));a=m3(a,[.62,.42,.5],.45*E(-(((el-.02)/.13)**2))*(1-ov));a=m3(a,m3([.05,.06,.09],[.80,.85,.92],sst(-.14,.3,el)).map(v=>v*mix(1,.80,mk)),ov);
 const Z=m3(m3([.006,.011,.035],[.028,.125,.44],day),[.16,.17,.42],warm*.45),Hz=m3([.018,.028,.07],[.33,.53,.82],day),sc=m3([1,.45,.16],[1,.93,.8],sst(0,.4,el)),g=c=>m3([.016,.020,.030],c,day).map(v=>v*mix(1,.68,mk)),g0=g([.62,.66,.71]),g1=g([.46,.50,.56]),h=Math.hypot(sun[0]+1e-5,sun[2]+1e-5);
 FL.set([...S,ov,...a,g1[0]-g0[0],...Z,g1[1]-g0[1],...Hz,warm,...sc.map(v=>v*k),.22*(1-ov*.75),...sun,.5*(1-ov),...g0,ov*.94,(sun[0]+1e-5)/h,(sun[2]+1e-5)/h,g1[2]-g0[2],0]);
 if(!flb){flb=gl.createBuffer();gl.bindBuffer(gl.UNIFORM_BUFFER,flb);gl.bufferData(gl.UNIFORM_BUFFER,FL,gl.DYNAMIC_DRAW)}else{gl.bindBuffer(gl.UNIFORM_BUFFER,flb);gl.bufferSubData(gl.UNIFORM_BUFFER,0,FL)}gl.bindBufferBase(gl.UNIFORM_BUFFER,0,flb)}
const FSQ=V(`out vec2 uv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=p*.5+.5;gl_Position=vec4(p,1.,1.);}`);

const terrV=V(`precision highp float;precision highp sampler2D;uniform mat4 uVP;uniform sampler2D uG;uniform int uN;uniform float uE;out vec3 P;out vec2 uv;
void main(){int i=gl_VertexID;ivec2 c=ivec2(i%(uN+1),i/(uN+1));float h=texelFetch(uG,c,0).r;uv=vec2(c)/float(uN);P=vec3((uv.x-.5)*uE,h,(uv.y-.5)*uE);gl_Position=uVP*vec4(P,1.);}`);
const terrF=F(`in vec3 P;in vec2 uv;out vec4 o;uniform sampler2D uAlb,uNor,uSh;uniform float uSnow,uCut,uIsl,uE,uEO,uWh,uAut;uniform sampler2D uAo;uniform vec3 uMode;uniform vec2 uHr;
vec3 ramp(float h){vec3 a=vec3(.42,.56,.44),b=vec3(.80,.78,.60),c=vec3(.72,.60,.50),d=vec3(.93,.94,.96);float t=(h-uHr.x)/(uHr.y-uHr.x);return t<.33?mix(a,b,t*3.):t<.66?mix(b,c,t*3.-1.):mix(c,d,min(t*3.-2.,1.));}
void main(){if(uCut>0.&&max(abs(P.x),abs(P.z))<uCut)discard;
 float dist=length(P-uCam);vec4 nt=texture(uNor,uv);vec3 n=normalize(vec3(nt.x,1.,nt.y));float ao=nt.z,fo=nt.w;
 float n1=vn(P.xz/170.),n2=vn(P.xz/46.),n3=vn(P.xz/13.);
 vec3 S=sunCol(),A=ambCol();float sh=texture(uSh,uv).r,ndl=max(dot(n,normalize(uSun)),0.);
 if(uIsl>.5){float rr=length(P.xz)/uE,f=fwidth(P.y)+1e-4,a=abs(fract(P.y/10.-.5)-.5)*10./f,b=abs(fract(P.y/50.-.5)-.5)*50./f;float k=max((1.-smoothstep(.4,1.3,a))*.20*smoothstep(7.,2.,f),(1.-smoothstep(.7,1.8,b))*.42*smoothstep(34.,9.,f));
  vec3 rc=mix(pow(ramp(P.y),vec3(2.2)),vec3(.80,.85,.92),uWh);float kn=smoothstep(.12,.62,fo);vec3 lit=rc*(S*ndl*sh*.95+A*ao*.85);lit=mix(lit,vec3(.05,.08,.15)*(S*.2+A),k);
  vec3 hz=skyCol(normalize(P-uCam));vec3 un=mix(hz,vec3(dot(hz,vec3(.3,.6,.1)))*vec3(1.02,1.06,1.12)+.10,.45)*(.74+.34*ndl)*(1.-k*.30);
  vec3 c=mix(un,lit,kn);c+=(1.-smoothstep(.0,.035,abs(fo-.30)))*.10;o=vec4(tone(mix(air(c,P),hz,smoothstep(.22,.44,rr))),1.);return;}
 vec3 alb=pow(texture(uAlb,uv).rgb,vec3(2.2));if(uCut<=0.)alb=mix(alb,pow(texture(uAo,P.xz/uEO+.5).rgb,vec3(2.2)),smoothstep(.38,.49,max(abs(uv.x-.5),abs(uv.y-.5))));float lum=dot(alb,vec3(.3,.6,.1));alb=mix(vec3(lum),alb,1.18)*1.12;
 float near=exp(-dist/900.);if(near>.02){float e=1.6;vec2 q=P.xz/7.;vec2 g=vec2(vn(q+vec2(.25,0))-vn(q-vec2(.25,0)),vn(q+vec2(0,.25))-vn(q-vec2(0,.25)));vec2 q2=P.xz/26.;g+=1.4*vec2(vn(q2+vec2(.2,0))-vn(q2-vec2(.2,0)),vn(q2+vec2(0,.2))-vn(q2-vec2(0,.2)));n=normalize(n+vec3(-g.x,0.,-g.y)*.22*near*e);}
 float line=uSnow+(n1-.5)*260.+(n2-.5)*120.-n.z*90.;
 float cover=smoothstep(line-110.,line+150.,P.y);
 float hold=smoothstep(.52,.70,n.y+(n2-.5)*.16+(n3-.5)*.08);
 float forest=smoothstep(.28,.62,fo+(n3-.5)*.35);
 float sn=cover*hold*(1.-forest*.95);
 vec3 trees=vec3(.018,.035,.024)*(.75+.7*n3);alb=mix(alb,mix(alb,trees,.80),forest*(.35+.65*cover));
 alb=mix(alb,mix(vec3(.17,.078,.026),vec3(.095,.055,.028),n2)*(.55+.75*n3),forest*uAut*.8);
 vec3 rock=vec3(dot(alb,vec3(.4,.4,.2)))*vec3(1.02,1.,.97)*.9+.035;alb=mix(alb,rock,cover*(1.-hold)*.8*(1.-forest));
 vec3 base=mix(alb,vec3(.80,.85,.92),sn);
 vec3 lit=base*(S*ndl*sh*.95+A*(.35+.65*n.y)*ao*.78+S*.05*(1.-n.y)+vec3(.5,.4,.3)*.04*S*sh);
 lit+=sn*sh*S*pow(max(dot(reflect(-normalize(uSun),n),normalize(uCam-P)),0.),26.)*.10;
 
 if(uMode.x<.999){vec3 rc=pow(ramp(P.y),vec3(2.2));vec3 rl=rc*(S*ndl*sh*.8+A*ao*.95);
  float f=fwidth(P.y);float a=abs(fract(P.y/20.-.5)-.5)*20./f,b=abs(fract(P.y/100.-.5)-.5)*100./f;float k=max((1.-smoothstep(.5,1.4,a))*.28*smoothstep(12.,4.,f),(1.-smoothstep(.8,1.9,b))*.55*smoothstep(60.,20.,f));rl=mix(rl,vec3(.10,.07,.05)*(S*.25+A),k);
  float sl=degrees(acos(clamp(n.y,0.,1.)));vec3 sc=sl<35.?vec3(1.,.74,.07):sl<40.?vec3(1.,.32,.025):sl<45.?vec3(.86,.035,.025):vec3(.25,.028,.34);float lb=(.20+.62*max(dot(n,normalize(vec3(-.5,.75,-.45))),0.))*ao*mix(.72,1.,sn);vec3 sv=mix(vec3(lb)*vec3(.92,.97,1.05),sc*(lb*.95+.1),smoothstep(28.5,30.5,sl)*.86);
  lit=lit*uMode.x+rl*uMode.y+sv*uMode.z;}
 o=vec4(tone(air(lit,P)),1.);}`);
const shF=F(`in vec2 uv;out vec4 o;uniform sampler2D uHi,uHo;uniform float uE,uOut,uEI,uEO,uTop;
float H(vec2 p){vec2 a=p/uEI+.5;if(uOut<.5&&all(greaterThan(a,vec2(.002)))&&all(lessThan(a,vec2(.998))))return texture(uHi,a).r;return texture(uHo,p/uEO+.5).r;}
void main(){vec2 p=(uv-.5)*uE;float h=H(p)+3.,m=1.;vec3 s=normalize(uSun);float cl=max(length(s.xz),.02);vec2 d=s.xz/cl;float t=s.y/cl,x=uOut>.5?70.:22.;
 for(int i=0;i<60;i++){vec2 q=p+d*x;if(max(abs(q.x),abs(q.y))>uEO*.5)break;float c=(h+x*t-H(q))/x;m=min(m,c*26.+.35);if(m<=0.)break;x*=1.105;x+=6.;if(h+x*t>uTop)break;}
 o=vec4(vec3(smoothstep(0.,1.,clamp(m,0.,1.))),1.);}`);
const skyF=F(`in vec2 uv;out vec4 o;uniform mat4 uIV;void main(){vec4 a=uIV*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);vec3 c=skyCol(d);
 float s=dot(d,normalize(uSun));c+=sunCol()*smoothstep(.99994,.99998,s)*8.*step(0.,d.y);
 float nt=smoothstep(-.02,-.16,uSun.y);if(nt>0.){vec2 g=vec2(atan(d.z,d.x)*180.,d.y*170.);vec2 i=floor(g);float r=h21(i);c+=nt*step(.982,r)*smoothstep(.42,.0,length(fract(g)-.5))*vec3(.8,.9,1.)*(r-.98)*42.*smoothstep(0.,.15,d.y);}
 vec2 cq=d.xz/(max(d.y,0.)+.13)+vec2(uWx.w,uWx.w*.6);float cl=vn(cq*2.2)*.55+vn(cq*5.4+7.)*.3+vn(cq*13.)*.15,cv=uWx.x<=0.?.35:uWx.x,e0=mix(.74,.20,pow(cv,.8)),ci=smoothstep(e0,e0+.30,cl)*smoothstep(.02,.2,d.y)*mix(.42,.94,cv);
 vec3 lit=skyCol(vec3(uSun.x,.05,uSun.z))*1.1+sunCol()*.10,gr=ambCol()*mix(1.05,.72,smoothstep(.3,.8,cl));c=mix(c,mix(lit,gr,smoothstep(.45,.9,cv)),ci);
 o=vec4(tone(c),1.);}`);
const RAMP=`vec3 heat(float t){t=clamp(t,0.,1.);vec3 a=vec3(.05,.42,1.),b=vec3(.0,.85,.95),c=vec3(1.,.84,.12),d=vec3(1.,.32,.06),e=vec3(.95,.04,.22);return t<.28?mix(a,b,t/.28):t<.55?mix(b,c,(t-.28)/.27):t<.8?mix(c,d,(t-.55)/.25):mix(d,e,(t-.8)/.2);}`;
const ribV=V(`precision highp float;in vec3 aP;in vec2 aD;in vec4 aA;in vec4 aM;uniform mat4 uVP;uniform vec3 uCam,uQ;uniform float uW,uPx,uLean,uWall,uLift,uCap,uNear;out float s,T,m,K,D,vh;out vec3 P;
void main(){s=aA.x;T=aA.y;D=aA.z;K=aA.w;m=dot(uQ,aM.xyz);float dist=distance(uCam,aP);float w=(uCap>.5&&K>.5?max(uW,uPx*dist*5.):max(uW,uPx*dist))*(K>.5?(uCap>.5?.10:.42):1.);vec3 p=aP;vec2 q=vec2(-aD.y,aD.x);
 if(uWall>0.){vh=s*.5+.5;p.y+=vh*(K>.5?0.:(.06+m)*uWall);}
 else{float a=aM.w*uLean*1.08;p+=vec3(q.x*cos(a),-sin(a),q.y*cos(a))*s*w+vec3(0.,abs(sin(a))*w+uLift,0.);vh=0.;}
 P=p;gl_Position=uVP*vec4(p,1.);gl_Position.z-=uNear*.035*smoothstep(4.,60.,dist)+uNear*.002;}`);
const ribF=F(RAMP+`in float s,T,m,K,D,vh;in vec3 P;out vec4 o;uniform float uNow,uPass,uWall,uFade;
void main(){float dist=length(P-uCam),on=step(T,uNow),tail=exp(-max(uNow-T,0.)/uFade)*on;vec3 c=heat(m);float a;
 if(uWall>0.){if(K>.5||on<.5)discard;float e=1.-smoothstep(0.,fwidth(vh)*2.2+.012,1.-vh);a=((.06+.36*vh*vh)*(.62+.38*tail))*smoothstep(150.,2200.,dist)*.8+.15*vh+e*.8;c=mix(c,vec3(1.),e*.25);o=vec4(c,a*smoothstep(26000.,9000.,dist));return;}
 float e=abs(s);
 if(uPass>.5){if(K>.5)discard;a=pow(max(1.-e,0.),2.4)*(.10*on+.75*tail)*mix(.45,1.,smoothstep(15.,200.,dist));o=vec4(c*a,a);return;}
 float aa=fwidth(s);
 if(K>.5){float dash=step(fract(D/60.),.62);a=(1.-smoothstep(1.-aa,1.,e))*dash*(.55+.45*on);o=vec4(vec3(.98),a);return;}
 float cl=smoothstep(10.,60.,dist);float core=1.-smoothstep(.66-aa,.66+aa,e);vec3 k=mix(vec3(.02,.05,.11),mix(c,vec3(1.),tail*.35),core);a=(1.-smoothstep(1.-aa,1.,e))*mix(.55*cl,1.,core)*mix(.72,1.,cl);
 if(on<.5){k=mix(vec3(.03,.07,.15),mix(c,vec3(1.),.42),core);a*=mix(.55,.70,core)*.72;}o=vec4(k,a);}`);
const pisF=F(`in float s,T,m,K,D,vh;in vec3 P;out vec4 o;uniform vec4 uCol[5];void main(){float e=abs(s),aa=fwidth(s);int i=int(T+.5);vec4 c=uCol[i];float a=(1.-smoothstep(1.-aa,1.,e))*c.a;if(i==4)a*=step(fract(D/40.),.55);o=vec4(c.rgb,a);}`);
const treV=V(`precision highp float;precision highp sampler2D;in vec3 aP;in vec4 aI;uniform mat4 uVP;uniform vec3 uCam;uniform sampler2D uSh;uniform float uEI,uDec;out vec3 P,N;out float y,sh,r;
void main(){float d=distance(uCam,aI.xyz);float k=aI.w*smoothstep(5200.,3800.,d)*mix(1.,.8,uDec),wd=mix(1.,1.75,uDec);r=fract(aI.x*.713+aI.z*.37);P=aI.xyz+vec3(aP.x*k*(.15+.06*r)*wd,aP.y*k,aP.z*k*(.15+.06*r)*wd);y=aP.y;N=normalize(vec3(aP.x,.45,aP.z)+vec3(0.,.001,0.));sh=textureLod(uSh,aI.xz/uEI+.5,0.).r;gl_Position=uVP*vec4(P,1.);}`);
const treF=F(`in vec3 P,N;in float y,sh,r;out vec4 o;uniform float uSnow,uDec,uFall;void main(){vec3 n=normalize(N);float c=smoothstep(uSnow-100.,uSnow+200.,P.y);vec3 b=mix(vec3(.016,.040,.022),vec3(.034,.060,.026),r)*(.5+.8*y);b=mix(b,mix(vec3(.035,.075,.022),mix(vec3(.20,.085,.022),vec3(.12,.060,.030),r),uFall)*(.6+.6*y),uDec);b=mix(b,vec3(.72,.79,.86),c*smoothstep(.35,.95,fract(y*2.6+r)*.55+y*.5+r*.18)*.42);
 float l=max(dot(n,normalize(uSun))*.75+.25,0.);o=vec4(tone(air(b*(sunCol()*l*sh+ambCol()*(.35+.5*y)),P)),1.);}`);
const dotV=V(`precision highp float;uniform mat4 uVP;uniform vec3 uP;uniform vec2 uS;uniform float uNear;out vec2 q;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec4 c=uVP*vec4(uP,1.);c.xy+=q*uS*c.w;c.z-=uNear*.06;gl_Position=c;}`);
const dotF=F(RAMP+`in vec2 q;out vec4 o;uniform float uM,uA;void main(){float r=length(q),a=fwidth(r);vec3 c=uM<0.?vec3(.13,.20,.34):heat(uM);float core=1.-smoothstep(.30-a,.30,r),ring=1.-smoothstep(.42-a,.42,r);float pulse=pow(max(1.-r,0.),2.)*.55;o=vec4(mix(vec3(1.),c,core),max(ring,pulse)*uA);if(ring<.5)o.rgb=c;}`);
const blurF=F(`in vec2 uv;out vec4 o;uniform sampler2D uT;uniform vec2 uD;void main(){vec3 c=texture(uT,uv).rgb*.2270270;c+=(texture(uT,uv+uD*1.3846154).rgb+texture(uT,uv-uD*1.3846154).rgb)*.3162162;c+=(texture(uT,uv+uD*3.2307692).rgb+texture(uT,uv-uD*3.2307692).rgb)*.0702703;o=vec4(c,1.);}`);
/* Glass: rounded-rect distance field, edge lens, dispersion, blur, tint, and a rim lit from the real sun azimuth */
const glassF=F(`in vec2 uv;out vec4 o;uniform sampler2D uT,uB,uB2;uniform vec2 uR;uniform vec4 uG[7];uniform vec4 uH[7];uniform int uC;uniform float uDark,uDpr;uniform vec2 uL;
float sd(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){vec2 p=vec2(uv.x,1.-uv.y)*uR;vec3 c=texture(uT,uv).rgb;c+=max(texture(uB2,uv).rgb-.72,0.)*.35;vec2 vg=uv-.5;c*=1.-dot(vg,vg)*.34;
 for(int i=0;i<uC;i++){vec2 b=uG[i].zw*.5,m=uG[i].xy+b,l=p-m;float r=uH[i].x,d=sd(l,b,r);if(d>40.*uDpr)continue;
  float sw=exp(-max(d,0.)/(11.*uDpr))*.20;c*=1.-sw*step(0.,d);
  if(d<1.){vec2 e=vec2(1.,0.);vec2 n=normalize(vec2(sd(l+e.xy,b,r)-sd(l-e.xy,b,r),sd(l+e.yx,b,r)-sd(l-e.yx,b,r))+1e-5);
   float z=20.*uDpr,k=clamp(1.+d/z,0.,1.),bend=1.-sqrt(max(1.-k*k*k*k,0.));vec2 off=-n*bend*z*1.9;off.y=-off.y;
   vec2 u=uv+off/uR,ca=vec2(n.x,-n.y)*bend*3.2*uDpr/uR;
   vec3 s1=vec3(texture(uB,u-ca).r,texture(uB,u).g,texture(uB,u+ca).b),s2=texture(uB2,u).rgb;vec3 g=mix(s1,s2,uH[i].y*(1.-k*.55));
   float L=dot(g,vec3(.3,.6,.1));g=mix(vec3(L),g,1.45);
   g=uDark>.5?mix(g*.82,vec3(.05,.075,.12),uH[i].z):mix(g,vec3(.97,.985,1.),uH[i].z+.08);
   float rim=smoothstep(-2.4*uDpr,-.4*uDpr,d)*(1.-smoothstep(-.4*uDpr,.8,d)),fc=abs(dot(n,uL));
   g+=rim*(.16+.62*pow(fc,3.))+bend*.10*(.4+fc);g+=.05*smoothstep(1.,-1.,l.y/b.y)*(uDark>.5?1.:.5);
   c=mix(c,g,smoothstep(1.,-.5,d));}}
 c+=(h21(p)-.5)/255.;o=vec4(c,1.);}`);

/* ---------- gl helpers ---------- */
if(gl){gl.getExtension('EXT_color_buffer_float');gl.getExtension('EXT_color_buffer_half_float')}
const tex=(w,h,int,fmt,type,data,flt,mip)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,int,w,h,0,fmt,type,data);const f=flt??gl.LINEAR;gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,f);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:f);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);if(mip){while(gl.getError());gl.generateMipmap(gl.TEXTURE_2D);if(gl.getError())gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);const e=gl.getExtension('EXT_texture_filter_anisotropic');if(e)gl.texParameterf(gl.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8)}return t};
const fbo=(w,h)=>{const t=tex(w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null),f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return{t,f,w,h}};
const bind=(u,n,t)=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(u,n)};
const M4={mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o},
 persp(f,a,n,z){const t=1/Math.tan(f/2),o=new Float32Array(16);o[0]=t/a;o[5]=t;o[10]=(z+n)/(n-z);o[11]=-1;o[14]=2*z*n/(n-z);return o},
 look(e,t){let zx=e[0]-t[0],zy=e[1]-t[1],zz=e[2]-t[2],l=Math.hypot(zx,zy,zz);zx/=l;zy/=l;zz/=l;let xx=zz,xz=-zx;l=Math.hypot(xx,xz)||1;xx/=l;xz/=l;const yx=zy*xz,yy=zz*xx-zx*xz,yz=-zy*xx;return new Float32Array([xx,yx,zx,0,0,yy,zy,0,xz,yz,zz,0,-(xx*e[0]+xz*e[2]),-(yx*e[0]+yy*e[1]+yz*e[2]),-(zx*e[0]+zy*e[1]+zz*e[2]),1])},
 inv(m){const o=new Float32Array(16),[a,b,c,d,e,f,g,h,i,j,k,l,n,p,q,r]=m,A=a*f-b*e,B=a*g-c*e,C=a*h-d*e,D=b*g-c*f,E=b*h-d*f,G=c*h-d*g,I=i*p-j*n,J=i*q-k*n,K=i*r-l*n,L=j*q-k*p,N=j*r-l*p,O=k*r-l*q,Z=1/(A*O-B*N+C*L+D*K-E*J+G*I);
 o.set([(f*O-g*N+h*L)*Z,(c*N-b*O-d*L)*Z,(p*G-q*E+r*D)*Z,(k*E-j*G-l*D)*Z,(g*K-e*O-h*J)*Z,(a*O-c*K+d*J)*Z,(q*C-n*G-r*B)*Z,(i*G-k*C+l*B)*Z,(e*N-f*K+h*I)*Z,(b*K-a*N-d*I)*Z,(n*E-p*C+r*A)*Z,(j*C-i*E-l*A)*Z,(f*J-e*L-g*I)*Z,(a*L-b*J+c*I)*Z,(p*B-n*D-q*A)*Z,(i*D-j*B+k*A)*Z]);return o}};

/* ---------- sun position (low-precision solar formula) ---------- */
function sunAt(ms){const d=ms/864e5+2440587.5-2451545,r=Math.PI/180,g=(357.529+.98560028*d)*r,q=280.459+.98564736*d,L=(q+1.915*Math.sin(g)+.02*Math.sin(2*g))*r,e=23.439*r,ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),de=Math.asin(Math.sin(e)*Math.sin(L)),H=((18.697374558+24.06570982441908*d)*15+A.lo)*r-ra,p=A.la*r;
 const el=Math.asin(Math.sin(p)*Math.sin(de)+Math.cos(p)*Math.cos(de)*Math.cos(H)),az=Math.atan2(-Math.sin(H),Math.tan(de)*Math.cos(p)-Math.sin(p)*Math.cos(H));return[Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)]}

/* ---------- state ---------- */
const S={w:0,play:!calm,rate:10,rates:{},cam:'exp',metric:0,wall:0,pis:1,nam:1,mode:[1,0,0],modeT:0,sunH:null,snow:900,snowT:900,gho:0,wx:1,line:1,pho:1,man:-1};
// while a video is made the picture has its own size, clock and lettering, and the panels are left alone
let film=null;
const C={cyaw:0,x:0,y:1900,z:0,yaw:.35,pitch:.42,dist:9000,uy:0,up:0,ud:1,fx:0,fz:0,fy:0,fyaw:0,ox:0,oz:0,rx:0,rz:0,dr:1,roll:0,idle:0};
let WD=null,R,A={la:47,lo:11},LIB=[],W,H,dpr,ms,sc,b1,b2,b3,b4,scale=1,sunKey='',sun=[0,.5,.5],dirty=true;

/* ---------- load with real byte progress ---------- */
const say=(p,t)=>{$('bar').style.width=clamp(p*100,0,100)+'%';if(t)$('loadt').textContent=$e(t)};


function box(a,n,r){const t=new Float32Array(n*n),o=new Float32Array(n*n),k=1/(2*r+1);for(let y=0;y<n;y++){let s=0;for(let x=-r;x<=r;x++)s+=a[y*n+clamp(x,0,n-1)];for(let x=0;x<n;x++){t[y*n+x]=s*k;s+=a[y*n+Math.min(x+r+1,n-1)]-a[y*n+Math.max(x-r,0)]}}for(let x=0;x<n;x++){let s=0;for(let y=-r;y<=r;y++)s+=t[clamp(y,0,n-1)*n+x];for(let y=0;y<n;y++){o[y*n+x]=s*k;s+=t[Math.min(y+r+1,n-1)*n+x]-t[Math.max(y-r,0)*n+x]}}return o}
function bil(g,E,x,z){const n=g.n,u=clamp((x/E+.5)*n-.5,0,n-1.001),v=clamp((z/E+.5)*n-.5,0,n-1.001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*n+i,h=g.h;return(h[k]*(1-a)+h[k+1]*a)*(1-b)+(h[k+n]*(1-a)+h[k+n+1]*a)*b}
function surface(g,E,N,hf){const G=new Float32Array((N+1)*(N+1));for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)G[j*(N+1)+i]=hf((i/N-.5)*E,(j/N-.5)*E);
 const n=g.n,cell=E/n,b1=box(g.h,n,Math.round(150/cell)||1),b2=box(g.h,n,Math.max(2,Math.round(700/cell))),d=new Float32Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=y*n+x,xa=x?k-1:k,xb=x<n-1?k+1:k,ya=y?k-n:k,yb=y<n-1?k+n:k;d[k*4]=-(g.h[xb]-g.h[xa])/((xb-xa)*cell);d[k*4+1]=-(g.h[yb]-g.h[ya])/((yb-ya)/n*cell);d[k*4+2]=1-clamp((b1[k]-g.h[k])/70,0,.45)-clamp((b2[k]-g.h[k])/520,0,.42);d[k*4+3]=g.f[k]}
 const idx=new Uint32Array(N*N*6);let q=0;const m=N+1,TL=8,ts=N/TL,tiles=[];for(let tj=0;tj<TL;tj++)for(let ti=0;ti<TL;ti++){const q0=q;let lo=1e9,hi=-1e9;for(let j=tj*ts;j<(tj+1)*ts;j++)for(let i=ti*ts;i<(ti+1)*ts;i++){const gh=G[j*m+i];if(gh<lo)lo=gh;if(gh>hi)hi=gh;const a=j*m+i;idx[q++]=a;idx[q++]=a+m;idx[q++]=a+1;idx[q++]=a+1;idx[q++]=a+m;idx[q++]=a+m+1}const w=E/TL;tiles.push({o:q0*4,n:q-q0,c:[(ti+.5)*w-E/2,(lo+hi)/2,(tj+.5)*w-E/2],r:Math.hypot(w*.71,(hi-lo)/2)+60})}
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);gl.bindVertexArray(null);
 return{G,N,E,vao,cnt:q,tiles,g:tex(m,m,gl.R32F,gl.RED,gl.FLOAT,G,gl.NEAREST),nor:tex(n,n,gl.RGBA16F,gl.RGBA,gl.FLOAT,d,gl.LINEAR,true),hl:tex(n,n,gl.R16F,gl.RED,gl.FLOAT,g.h)}}
function ground(x,z){const wg=WD&&WD.ground(x,z);return wg??base0(x,z)}
function base0(x,z){let s=A.in;if(A.out&&Math.max(Math.abs(x),Math.abs(z))>s.E*.499)s=A.out;const N=s.N,u=clamp((x/s.E+.5)*N,0,N-.001),v=clamp((z/s.E+.5)*N,0,N-.001),i=u|0,j=v|0,f=u-i,g=v-j,m=N+1,k=j*m+i,G=s.G;return f+g<=1?G[k]+f*(G[k+1]-G[k])+g*(G[k+m]-G[k]):G[k+m+1]+(1-f)*(G[k+m]-G[k+m+1])+(1-g)*(G[k+1]-G[k+m+1])}
const buf=(d,l,n,div)=>{gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,0,0);if(div)gl.vertexAttribDivisor(l,1)};
// lines: [{p:[[x,z,y?]],t,kind,m}] -> one triangle strip with degenerate joins
function strip(lines){const P=[],D=[],X=[],Q=[];for(const l of lines){const n=l.p.length;let len=0;for(let i=0;i<n;i++){const a=l.p[Math.max(i-1,0)],b=l.p[Math.min(i+1,n-1)],c=l.p[i];let dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz)||1;if(i)len+=Math.hypot(c[0]-l.p[i-1][0],c[1]-l.p[i-1][1]);const y=c[2]??ground(c[0],c[1])+1.5,m=l.m?l.m[i]:[0,0,0,0];for(const s of i===0?[-1,-1,1]:i===n-1?[-1,1,1]:[-1,1]){P.push(c[0],y,c[1]);D.push(dx/L,dz/L);X.push(s,l.t[i]??l.t,len,l.k||0);Q.push(...m)}}}
 const pf=new Float32Array(P),up=new Uint8Array(P.length/3);for(let i=0;i<up.length;i++)up[i]=X[i*4+3]>.5||(X[i*4+1]===3&&X[i*4+3]>0)?1:0;const vao=gl.createVertexArray();gl.bindVertexArray(vao);buf(pf,0,3);const b=gl.getParameter(gl.ARRAY_BUFFER_BINDING);buf(new Float32Array(D),1,2);buf(new Float32Array(X),2,4);buf(new Float32Array(Q),3,4);gl.bindVertexArray(null);return{vao,n:P.length/3,p:pf,up,b,at:0}}
// height to ride on: a bridge deck, or else the ground
const ride=(x,z)=>{const g=ground(x,z),d=WD&&WD.live()?WD.deck(x,z):null;return d!=null&&d>g?d:g};
// lay a line onto the surface as it is drawn now, a slice at a time
function drape(s,k,off){if(!s||!s.n)return;const e=Math.min(s.n,s.at+k),p=s.p;let ch=0;for(let i=s.at;i<e;i++){if(s.up[i])continue;const j=i*3,y=ride(p[j],p[j+2])+off;if(Math.abs(y-p[j+1])>.04){p[j+1]=y;ch=1}}if(ch){gl.bindBuffer(gl.ARRAY_BUFFER,s.b);gl.bufferSubData(gl.ARRAY_BUFFER,s.at*12,p,s.at*3,(e-s.at)*3);wake(200)}s.at=e>=s.n?0:e;return s.at===0}
const dens=(g,ds)=>{const o=[g[0]];for(let i=1;i<g.length;i++){const a=g[i-1],b=g[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/ds));for(let k=1;k<=n;k++)o.push([mix(a[0],b[0],k/n),mix(a[1],b[1],k/n)])}return o};

function build(T,cfg){const n=T.n;
 // iron out one-second GPS steps once, so the line, the figure and the cameras share one path
 for(let k=0;k<(T.snow?1:3);k++){const X=T.x.slice(),Z=T.z.slice();for(let i=1;i<n-1;i++){if(T.s[i-1]!==T.s[i]||T.s[i+1]!==T.s[i]||T.brk[i]||T.brk[i+1])continue;T.x[i]=X[i]*.5+(X[i-1]+X[i+1])*.25;T.z[i]=Z[i]*.5+(Z[i-1]+Z[i+1])*.25}}
 const r={...T,cfg,y:new Float32Array(n),w:new Float32Array(n)};let off=0;
 if(!A.isl){const d=[];for(let i=0;i<n;i+=9)if(T.segs[T.s[i]].k!=='L')d.push(T.e[i]-ground(T.x[i],T.z[i]));d.sort((a,b)=>a-b);off=d[d.length>>1]||0}
 for(let i=0;i<n;i++)r.y[i]=T.e[i]-off;r.alt=T.e;
 for(let i=1;i<n;i++){const g=r.segs[r.s[i]],same=r.s[i]===r.s[i-1],dt=r.t[i]-r.t[i-1];r.w[i]=r.w[i-1]+(r.brk[i]?6:g.k==='L'?dt/8:g.k==='I'?dt/60:r.v[i]<(T.foot?.9:2)?dt/14:dt)}
 r.W=r.w[n-1];r.m=(i,k)=>k===0?clamp(r.v[i]/cfg.vmax,0,1):k===1?clamp((r.h[i]-85)/95,0,1):clamp(r.q[i]/cfg.qmax,0,1);const norm=i=>[r.m(i,0),r.m(i,1),r.m(i,2),T.snow&&!T.real?r.q[i]*Math.PI/180:0];
 const L=[];r.segs.forEach(g=>{const{i0,i1}=g;if(i0<0||g.k==='I')return;const lift=g.k==='L';let p=[],t=[],m=[];
  const flush=()=>{if(p.length>1&&!(lift&&T.l3)){if(!lift){const y=p.map(a=>ground(a[0],a[1])+1.5);p.forEach((a,i)=>{let u=0,c=0;for(let b=-2;b<=2;b++){const v=y[i+b];if(v!=null){u+=v;c++}}a[2]=Math.max(y[i],u/c)})}
   for(const b of[0,1,2]){const R=T.snow?(b===2?5:4):14,z=m.map(a=>a[b]);let u=0,c=0;for(let i=0;i<R&&i<z.length;i++){u+=z[i];c++}for(let i=0;i<z.length;i++){if(i+R<z.length){u+=z[i+R];c++}if(i-R-1>=0){u-=z[i-R-1];c--}m[i][b]=u/c}}L.push({p,t,m,k:lift?1:0})}p=[];t=[];m=[]};
  const end=!T.snow&&i1<n-1&&!r.brk[i1+1]?i1+1:i1;
  for(let i=i0;i<=end;i++){const cutn=i<end&&r.brk[i+1],nx=i<end&&!cutn,a=norm(i),e=nx?norm(i+1):a,q=nx?Math.max(1,Math.ceil(Math.hypot(r.x[i+1]-r.x[i],r.z[i+1]-r.z[i])/(T.snow?3:7))):1,o=nx?i+1:i;
   for(let c=0;c<q;c++){const f=c/q,x=nx?cr(r.x,i,f,i0,end):r.x[i],z=nx?cr(r.z,i,f,i0,end):r.z[i];p.push(lift?[x,z,Math.max(ground(x,z)+9,mix(r.y[i],r.y[o],f))]:[x,z]);t.push(mix(r.w[i],r.w[o],f));m.push(a.map((v,b)=>mix(v,e[b],f)))}if(cutn)flush()}flush()});r.st=strip(L);
 r.mx=r.x.reduce((u,v)=>u+v,0)/n;r.mz=r.z.reduce((u,v)=>u+v,0)/n;let a=1e9,b=-1e9,c=1e9,d=-1e9,hi=[0,0,0],lo=[0,0,0],mid=(Math.min(...r.segs.map(g=>g.i0<0?1e9:r.y[g.i0]))+Math.max(...r.segs.map(g=>g.i0<0?-1e9:r.y[g.i0])))/2;for(let i=0;i<n;i++){a=Math.min(a,r.x[i]);b=Math.max(b,r.x[i]);c=Math.min(c,r.z[i]);d=Math.max(d,r.z[i]);const q=r.y[i]>mid?hi:lo;q[0]+=r.x[i];q[1]+=r.z[i];q[2]++}
 r.box=[a,b,c,d];r.face=Math.atan2(lo[0]/(lo[2]||1)-hi[0]/(hi[2]||1),lo[1]/(lo[2]||1)-hi[1]/(hi[2]||1));return r}
const cr=(a,i,f,lo,hi)=>{const c=k=>a[clamp(k,lo,hi)],p0=c(i-1),p1=c(i),p2=c(i+1),p3=c(i+2);return p1+.5*f*(p2-p0+f*(2*p0-5*p1+4*p2-p3+f*(3*(p1-p2)+p3-p0)))};
function at(r,w){let a=0,b=r.n-1;w=clamp(w,0,r.W);while(b-a>1){const m=(a+b)>>1;r.w[m]<=w?a=m:b=m}const f=clamp((w-r.w[a])/((r.w[b]-r.w[a])||1),0,1),l=k=>mix(r[k][a],r[k][b],f);const lift=r.segs[r.s[a]].k==='L'&&r.s[a]===r.s[b];const g=r.segs[r.s[a]],sm=r.s[a]===r.s[b];return{i:a,s:r.s[a],x:sm?cr(r.x,a,f,g.i0,g.i1):l('x'),z:sm?cr(r.z,a,f,g.i0,g.i1):l('z'),y:l('y'),alt:l('alt'),t:l('t'),v:l('v'),h:l('h'),q:l('q'),lift}}

const wAt=(r,t)=>{let a=0,b=r.n-1;while(b-a>1){const m=(a+b)>>1;r.t[m]<=t?a=m:b=m}return mix(r.w[a],r.w[b],clamp((t-r.t[a])/((r.t[b]-r.t[a])||1),0,1))};
function forest(g,occ){const EI=A.EI;const n=phone?34000:80000,o=[];let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;let tr=0;while(o.length<n*4&&tr++<n*30){const x=(rnd()-.5)*EI*.98,z=(rnd()-.5)*EI*.98,c=((z/EI+.5)*256|0)*256+((x/EI+.5)*256|0);if(!occ.far[c])continue;const f=g.f[((z/EI+.5)*1024|0)*1024+((x/EI+.5)*1024|0)];if(rnd()>f*1.35-.35||occ.near.has(((x/16)|0)+'_'+((z/16)|0)))continue;o.push(x,ground(x,z)-1,z,11+rnd()*13)}
 const P=[],tier=(y0,y1,r)=>{for(let i=0;i<6;i++){const a=i/6*6.2832,b=(i+1)/6*6.2832;P.push(Math.cos(a)*r,y0,Math.sin(a)*r,0,y1,0,Math.cos(b)*r,y0,Math.sin(b)*r)}};tier(.06,.62,1);tier(.38,1,.68);
 // sorted into squares so only nearby woods are sent to the GPU
 const Q=16,cells=new Map();for(let i=0;i<o.length;i+=4){const k=((o[i+2]/EI+.5)*Q|0)*Q+((o[i]/EI+.5)*Q|0);let c=cells.get(k);if(!c)cells.set(k,c=[]);c.push(o[i],o[i+1],o[i+2],o[i+3])}
 const all=new Float32Array(o.length),list=[];let at=0;for(const[k,c]of cells){all.set(c,at);let y=0;for(let i=1;i<c.length;i+=4)y+=c[i];list.push({o:at*4,n:c.length/4,c:[((k%Q)+.5)*EI/Q-EI/2,y/(c.length/4),((k/Q|0)+.5)*EI/Q-EI/2],r:EI/Q*.9+120});at+=c.length}
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);buf(new Float32Array(P),0,3);buf(all,4,4,1);const b=gl.getParameter(gl.ARRAY_BUFFER_BINDING);gl.bindVertexArray(null);return{vao,b,list,v:P.length/3,n:o.length/4}}

/* ---------- interface ---------- */
const press=(ids,on)=>ids.forEach(i=>$(i).setAttribute('aria-pressed',i===on));
const ICON={play:'<svg viewBox="0 0 24 24"><path d="M8 5.3v13.400a1 1 0 0 0 1.5.86l11-6.700a1 1 0 0 0 0-1.72l-11-6.700A1 1 0 0 0 8 5.3z"/></svg>',pause:'<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4.3" height="15" rx="1.4"/><rect x="13.7" y="4.5" width="4.3" height="15" rx="1.4"/></svg>'};
function setPlay(v){S.play=v;wake(2500);$('play').innerHTML=ICON[v?'pause':'play'];$('play').setAttribute('aria-label',$t(v?'Pause':'Play'))}
function setCam(c){S.cam=c;C.uy=0;C.up=0;C.ud=1;C.dr=1;S.man=-1;press(['cexp','cdrn','ccls'],'c'+c);press(['rexp','rdrn','rcls'],'r'+c);C.snap=1;if(S.rates[c]){S.rate=S.rates[c];$('rate').textContent=S.rate+'×'}wake();C.idle=c==='exp'?0:9}
const paneW=()=>film?0:pane&&document.body.classList.contains('sh')?414:side?64:0;
const frame=()=>{const b=R.box,asp=Math.max(.45,(VW-paneW())/VH),w=Math.max(b[1]-b[0],b[3]-b[2]);if(R.area)return{x:R.mx,z:R.mz,d:w*(asp<1?mix(1.35,2.05,sst(.95,.5,asp)):1.3)+900};const mk=.3;return{x:mix((b[0]+b[1])/2,R.mx,mk),z:mix((b[2]+b[3])/2,R.mz,mk),d:.62*(R.snow?w*(asp<1?mix(1.4,1.75,sst(.85,.5,asp)):1.5)+900:w*(asp<1?mix(1.1,1.5,sst(.95,.5,asp)):1.0)+900)}};
const dur=s=>{s=Math.round(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},hm=s=>Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0'),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const clock=t=>{const l=new Date(R.cfg.t0+t*1000);return String(l.getHours()).padStart(2,'0')+':'+String(l.getMinutes()).padStart(2,'0')};
let tab='phl';const tabs={thl:'phl',tan:'pan',trn:'prn'};
function setTab(t){tab=t;for(const b in tabs){$(b).setAttribute('aria-pressed',tabs[b]===t);$(tabs[b]).hidden=tabs[b]!==t}}
const bars=(z,names,cols,fmt)=>`<div class="zn">${z.s.map((s,i)=>`<div><b>${names[i]}</b><small>${fmt(i)}</small><u><s style="width:${z.all?Math.max(s/z.all*100,s>0?1.5:0):0}%;background:${cols[i]}"></s></u><em>${s>=30?Insight.dur(s):s>0?$t('{t} s',{t:Math.round(s)}):'0'}</em></div>`).reverse().join('')}</div>`;
const cells=a=>`<div class="st">${a.map(([v,l])=>`<div><b>${esc(v)}</b><small>${esc($t(l))}</small></div>`).join('')}</div>`;
const COL=['#8fa3bd','#3f9bff','#2fbf71','#ffa62b','#f0352b','#a3269b'];
function insight(){const A=R.an;if(!A)return;const n=v=>Math.round(v);
 $('hls').innerHTML=A.best.map((h,i)=>`<button class="hl" data-i="${i}"><small>${clock(h.tp)}</small><span><b>${esc(h.n)}</b><small>${esc(h.sub)}</small></span><em>${esc(h.val)}</em></button>`).join('')||`<p class="soft">${$t('This is too short to pick highlights from.')}</p>`;$('reel').hidden=A.best.length<2;
 let h='';const H=A.heart;if(H){const guess=Math.max(H.max,...LIB.map(l=>l.raw.sum?.hr||0)),z=H.zones(guess);h+=`<h3>${$t('Heart rate')}</h3>${cells([[n(H.avg),'bpm average'],[n(H.max),'bpm peak'],[$t('{t} min',{t:n((z.s[3]+z.s[4])/60)}),'zones 4 and 5']])}${bars(z,[1,2,3,4,5].map(k=>$t('Zone {n}',{n:k})),COL,i=>i<4?$t('{a} to {b}',{a:n(z.lows[i]),b:n(z.lows[i+1])-1}):$t('{a} and up',{a:n(z.lows[4])}))}<p class="soft">${$t(z.from==='garmin'?'Zones come from your Garmin settings.':z.from==='own'?'Zones are based on the maximum you set.':'Zones are a guess, based on the highest heart rate in your rides here. Set your real maximum for better ones.')}</p><label class="fld" for="hrm">${$t('Maximum heart rate')}<input id="hrm" type="number" inputmode="numeric" min="120" max="230" placeholder="${n(z.m)}" value="${hrMax()||''}"></label>`}
 const P=A.power;if(P){h+=`<h3>${$t('Power')}</h3>${cells([[n(P.avg),'W average'],P.np?[n(P.np),'W weighted']:null,[n(P.kj),'kJ of work']].filter(Boolean))}${P.best.length?`<h4>${$t('Best efforts')}</h4><div class="st four">${P.best.map(([l,v])=>`<div><b>${n(v)}</b><small>W, ${/min/.test(l)?$t('{t} min',{t:parseInt(l)}):$t('{t} s',{t:parseInt(l)})}</small></div>`).join('')}</div>`:''}${P.z?`<h4>${$t('Power zones')}</h4>${bars(P.z,['Easy','Endurance','Tempo','Threshold','VO₂ max','Above'].map(k=>$t(k)),COL,i=>i<5?$t('{a} to {b}',{a:n([0,.55,.75,.9,1.05][i]*P.ftp),b:n([.55,.75,.9,1.05,1.2][i]*P.ftp)-1})+' W':$t('{a} and up',{a:n(1.2*P.ftp)+' W'}))}<p class="soft">${$t('Based on the threshold power of {n} W in your Garmin settings.',{n:n(P.ftp)})}</p>`:''}`}
 if(A.cad&&R.foot)h+=`<h3>${$t('Steps')}</h3>${cells([[num(A.cad.steps),'steps'],[n(A.cad.avg),'steps a minute']])}`;else if(A.cad)h+=`<h3>${$t('Cadence')}</h3>${cells([[n(A.cad.avg),'rpm average'],[n(A.cad.ped*100)+'%','of the time pedalling']])}`;
 const C=R.segs.filter(g=>g.vam&&g.up>60).sort((a,b)=>b.up-a.up).slice(0,4);if(C.length)h+=`<h3>${$t('Climbing')}</h3>${C.map(g=>`<div class="hl"><span><b>${esc(g.n)}</b><small>${$t('{p}% over {d}, {t}',{p:$n(g.pct,1),d:Insight.km(g.d),t:Insight.dur(g.t1-g.t0)})}</small></span><em>${$t('{n} m/h',{n:n(g.vam/10)*10})}</em></div>`).join('')}<p class="soft">${$t('Climbing speed in vertical metres an hour, while moving.')}</p>`;
 const T=A.turns;if(R.snow){h+=`<h3>${$t('Turns')}</h3>`;if(T){const l=n(T.left*100);h+=`${cells([[T.n,'turns'],[n(T.min),'a minute'],[n(T.r)+' m','typical radius']])}<div class="bal" role="img" aria-label="${$t('{a}% left, {b}% right',{a:l,b:100-l})}"><i style="width:${l}%"></i></div><div class="ball"><span>${$t('Left {n}%',{n:l})}</span><span>${$t('Right {n}%',{n:100-l})}</span></div><p class="soft">${$t('Read from the bends in your GPS track, one point a second. Medium and long turns count well, quick short ones are often missed. Edge angle and jumps need a motion sensor, so they are not shown.')}</p>`}else h+=`<p class="soft">${$t('This track has too few GPS points to see turns. Every-second recording on the watch gives the best result.')}</p>`}
 const had=R.raw||{},pedal=R.sport==='bike';if(pedal&&!had.x)h+=`<h3>${$t('Power and cadence')}</h3><p class="soft">${$t('This ride was added before Ridgeline kept power and cadence.')}${had.gid?'':' '+$t('Open its file again to add them.')}</p>${had.gid?`<button id="again" class="wide">${$t('Fetch them from Garmin')}</button>`:''}`;
 else if(pedal&&!P&&!A.cad)h+=`<p class="soft">${$t('Power and cadence appear here when a ride was recorded with those sensors.')}</p>`;
 if(A.bends){const B=A.bends,l=n(B.left*100);h=`<h3>${$t('Bends')}</h3>${cells([[num(B.n),'bends'],[$n(B.n/(R.total/1000),1),'per kilometre'],B.lean>10?['≈ '+n(B.lean)+'°','deepest lean']:null].filter(Boolean))}<div class="bal" role="img" aria-label="${$t('{a}% left, {b}% right',{a:l,b:100-l})}"><i style="width:${l}%"></i></div><div class="ball"><span>${$t('Left {n}%',{n:l})}</span><span>${$t('Right {n}%',{n:100-l})}</span></div><p class="soft">${$t('Read from the bends in your GPS track. The lean is what the speed and the bend call for, not a measurement.')}</p>`+h}
 if(A.splits?.length){const mn=Math.min(...A.splits.map(s=>s.s)),sp=A.splits.map(s=>`<div><b>${s.part?$n(s.part/1000,2):s.k}</b><small>${s.up>=0?'+':'−'}${n(Math.abs(s.up))} m</small><u><s style="width:${clamp(mn/s.s*100,5,100)}%;background:${s.s===mn?'var(--tint)':COL[1]}"></s></u><em>${Insight.pace(s.s)}</em></div>`).join('');h=`<h3>${$t('Splits')}</h3><div class="zn">${sp}</div><p class="soft">${$t('Minutes per kilometre, with the change in height.')}</p>`+h}
 $('pan').innerHTML=h||`<p class="soft">${$t('There is no sensor data here to analyse.')}</p>`;
 if($('hrm'))$('hrm').onchange=e=>{const v=Math.round(+e.target.value);try{v>=120&&v<=230?localStorage.setItem('ridgeline-hr',v):localStorage.removeItem('ridgeline-hr')}catch(x){}const m=hrMax(),T0=R;if(cur)full(cur).then(raw=>{if(R!==T0)return;R.an={...R.an,heart:Insight.analyse(R,raw,m).heart};insight()}).catch(()=>{})};
 if($('again'))$('again').onclick=()=>{const it=cur;sheet('btop');garmin(async()=>{await Garmin.unlock();note('Fetching from Garmin');await refetch(it);note('');sheet(null,true);await open_(it)})}}
function panel(){if(R.area)return;insight();$('tgho').hidden=!R.segs.some(g=>g.lap?.length>1);$('tpis').hidden=!A.pis;$('attl').textContent=A.cred;
 let dn=0,d=0,mx=0;R.segs.forEach(g=>{if(g.k!=='L'&&g.k!=='I'){d+=g.d;dn+=g.dn;mx=Math.max(mx,g.v)}});const rn=R.segs.filter(g=>g.k==='R'),fm=(x,o=0)=>$n(x,o),el=R.t[R.n-1],pk=R.h.reduce((a,b)=>Math.max(a,b),0);
 const hms=s=>{s=Math.round(s);const h=s/3600|0,p=v=>String(v).padStart(2,'0');return(h?h+':'+p((s/60|0)%60):(s/60|0))+':'+p(s%60)},dns=R.segs.reduce((a,g)=>a+(g.k==='D'?g.dn:0),0);$('spk').value=R.sport;
 R.stats=(R.snow?[[rn.length,'runs'],[fm(dn),'m down'],[fm(d/1000,1),'km ridden'],[fm(mx),'top km/h'],[hm(el),'hours out'],[fm(pk),'bpm peak']]:R.sport==='run'?[[fm(R.total/1000,R.total<1e5?2:1),'km'],[hms(R.move||el),'moving time'],[Insight.pace((R.move||el)/Math.max(.01,R.total/1000)),'min/km'],[fm(R.up),'m up'],[R.an?.cad?fm(R.an.cad.avg):fm(R.total/1000/(R.move/3600),1),R.an?.cad?'steps a minute':'avg km/h'],[fm(pk),'bpm peak']]:R.sport==='skate'?[[fm(dns),'m down'],[fm(mx),'top km/h'],[fm(R.total/1000,1),'km'],[R.segs.filter(g=>g.k==='D').length,'descents'],[hm(R.move||el),R.move?'moving':'hours out'],[fm(pk),'bpm peak']]:R.foot?[[fm(R.total/1000,1),'km'],[fm(R.up),'m up'],[fm(R.down),'m down'],[hm(R.move||el),R.move?'moving':'hours out'],[hm(el),'hours out'],[fm(R.total/1000/(R.move/3600),1),'avg km/h']]:[[fm(R.total/1000,1),'km'],[fm(R.up),'m up'],[hm(R.move||el),R.move?'moving':'hours out'],[fm(mx),'top km/h'],[fm(R.total/1000/(R.move/3600),1),'avg km/h'],[fm(pk),'bpm peak']]);$('st').innerHTML=R.stats.map(a=>`<div><b>${a[0]}</b><small>${$t(a[1])}</small></div>`).join('');
 const best=new Set();for(const g of rn)if(g.lap?.length>2)best.add(g.lap.reduce((a,b)=>b.t1-b.t0<a.t1-a.t0?b:a));
 const av=g=>R.foot?g.d/Math.max(1,g.move)*3.6:g.v,vm=R.sport==='run'?18:R.foot?7:R.sport==='moto'?130:72;$('runs').innerHTML=R.segs.map((g,i)=>[g,i]).filter(a=>a[0].k!=='L'&&a[0].k!=='I'&&(a[0].d>150||a[0].no)).map(([g,i])=>`<button class="run" data-i="${i}"><i style="background:${badge(g)}">${esc(g.no||g.idx||{F:'→',C:'↑',D:'↓'}[g.k])}</i><b>${esc(g.n)}${best.has(g)?` <mark>${$t('fastest lap')}</mark>`:''}</b><em>${R.snow?'−'+fm(g.dn)+' m':g.k==='C'?'+'+fm(g.up)+' m':R.foot&&g.k==='D'?'−'+fm(g.dn)+' m':fm(g.d/1000,1)+' km'}</em><u><s style="width:${Math.min(100,av(g)/vm*100)}%;--w:${100*vm/Math.max(.1,av(g))}%"></s></u><small>${g.k==='C'&&g.pct?$n(g.pct,1)+'%':fm(av(g),R.foot?1:0)+' km/h'} · ${dur(g.t1-g.t0)}</small></button>`).join('');}
// Orbit looks between the middle of the ride and the rider, closer to the rider on long rides
const centre=(f,p)=>{if(R.area)return[f.x,f.z];const b=R.box,k=clamp((Math.max(b[1]-b[0],b[3]-b[2])-3500)/5500,.3,.85);return[mix(f.x,p.x,k),mix(f.z,p.z,k)]};
// credits read in full when a ride opens, then fold into a small button
let crT;function credits(){$('attr').classList.add('full');clearTimeout(crT);crT=setTimeout(()=>$('attr').classList.remove('full'),8000)}
const words=()=>{const c=R.cfg;$('rh').textContent=$t(c.h);$('q2').textContent=$t(c.qn);$('hqu').textContent=$t(c.qu);$('simn').textContent=$t(R.snow?'Runs, lifts and breaks are found from the altitude curve. Laps share the same start and finish.':'Climbed metres ignore changes under 3 m, so sensor noise does not count.')};
function show(first){const c=R.cfg;S.w=0;S.gho=0;$('tgho').setAttribute('aria-pressed',false);credits();S.rates=SP[R.sport].r||{exp:c.rate,drn:4,cls:2};$('hvu').textContent=$t(R.sport==='run'?'/km':'km/h');$('snow').min=c.snowR[0];$('snow').max=c.snowR[1];S.snowT=S.snow=c.snow;$('snow').value=c.snow;S.sunH=null;S.metric=c.metric;press(['q0','q1','q2'],'q'+S.metric);$('ico').innerHTML=ICO[R.sport];$('ttl').textContent=c.ttl;$('sub').textContent=c.sub;words();$('hwb').hidden=!R.p;$('attl').textContent=A.cred;
 $('omap').hidden=$('osnow').hidden=!!A.isl;$('oisl').hidden=!A.isl;$('tgho').hidden=!R.segs.some(g=>g.lap?.length>1);$('tpis').hidden=!A.pis;lineUI();
 const f=frame();C.pan=0;[C.x,C.z]=centre(f,at(R,S.w));C.gx=C.lx=null;C.ox=C.oz=C.rx=C.rz=0;C.y=ground(C.x,C.z);C.dist=f.d*1.3;C.goal=f.d;C.yaw=c.yaw??R.face+.55;C.pitch=R.snow?.38:.46;setCam('exp');sun=sunAt(c.t0+at(R,S.w).t*1000);sunKey='';
 panel();
 drawProf();hudT=0;listRides()}
const badge=g=>({e:'#1769e0',n:'#1769e0',i:'#d8232f',a:'#16181d',x:'#16181d',f:'#c96a00'})[g.df]||{F:'#5b6b82',C:'#e0561b',D:'#1769e0',L:'#5b6b82',R:'#1769e0',I:'#5b6b82'}[g.k];
const heat=t=>{const s=[[13,107,255],[0,217,242],[255,214,31],[255,82,15],[242,10,56]],k=[0,.28,.55,.8,1];t=clamp(t,0,1);let i=0;while(i<3&&t>k[i+1])i++;const f=(t-k[i])/(k[i+1]-k[i]);return`rgb(${s[i].map((a,j)=>Math.round(mix(a,s[i+1][j],f)))})`};
const metric=i=>R.m(i,S.metric);
let pcache;
function drawProf(){const c=$('pc'),w=c.clientWidth,h=c.clientHeight,d=Math.min(devicePixelRatio||1,2);if(!w)return;pcache=document.createElement('canvas');pcache.width=w*d;pcache.height=h*d;const x=pcache.getContext('2d');x.scale(d,d);let lo=1e9,hi=-1e9;for(const y of R.y){lo=Math.min(lo,y);hi=Math.max(hi,y)}
 let i=0;const n=Math.ceil(w)+1,Y=new Float32Array(n),M=new Float32Array(n),K=new Uint8Array(n);for(let p=0;p<n;p++){const a=p/w*R.W,b=(p+1)/w*R.W;while(i<R.n-2&&R.w[i+1]<a)i++;let y=0,m=0,k=0;for(let j=i;j<R.n&&(R.w[j]<b||!k);j++){y+=R.y[j];m+=metric(j);k++}Y[p]=h-5-(y/k-lo)/((hi-lo)||1)*(h-13);M[p]=m/k;K[p]='LI'.includes(R.segs[R.s[i]].k)?1:0}
 const sm=(A,r)=>A.map((v,p)=>{let s=0,k=0;for(let j=-r;j<=r;j++){const o=A[p+j];if(o!=null&&(A===Y||K[p+j]===K[p])){const g=r+1-Math.abs(j);s+=o*g;k+=g}}return s/k}),y=sm(Y,2),m=sm(M,5),col=x.createLinearGradient(0,0,w,0);for(let p=0;p<n;p+=2)col.addColorStop(Math.min(1,p/w),K[p]?'#8b9bb3':heat(m[p]));const path=()=>{x.beginPath();x.moveTo(0,y[0]);for(let p=1;p<n;p++)x.lineTo(p,y[p])};
 path();x.lineTo(w,h);x.lineTo(0,h);x.closePath();x.fillStyle=col;x.globalAlpha=.62;x.fill();const fd=x.createLinearGradient(0,4,0,h);fd.addColorStop(0,'#000');fd.addColorStop(1,'#0002');x.globalAlpha=1;x.globalCompositeOperation='destination-in';x.fillStyle=fd;x.fillRect(0,0,w,h);x.globalCompositeOperation='source-over';path();x.strokeStyle=col;x.lineWidth=2.4;x.lineJoin=x.lineCap='round';x.stroke();
 if(R.an)for(const b of R.an.best){const p=clamp(wAt(R,b.tp)/R.W*w,4,w-4),v=y[Math.round(p)];x.beginPath();x.arc(p,v,3.6,0,6.3);x.fillStyle='#fff';x.fill();x.lineWidth=1.6;x.strokeStyle='#0b1220';x.stroke()}
 if(S.pho)for(const q of R.ph||[]){const p=clamp(q.w/R.W*w,5,w-5),v=clamp(y[Math.round(p)],6,h-6);x.beginPath();x.roundRect(p-4,v-4,8,8,2.4);x.fillStyle='#ff4b1f';x.fill();x.lineWidth=1.8;x.strokeStyle='#fff';x.stroke()}paintProf()}
function paintProf(){const c=$('pc');if(!pcache)return;if(c.width!==pcache.width||c.height!==pcache.height){c.width=pcache.width;c.height=pcache.height}const x=c.getContext('2d'),w=c.width,h=c.height,p=S.w/R.W*w,k=w/c.clientWidth;x.clearRect(0,0,w,h);x.globalAlpha=.42;x.drawImage(pcache,0,0);x.globalAlpha=1;x.save();x.beginPath();x.rect(0,0,p,h);x.clip();x.drawImage(pcache,0,0);x.restore();x.fillStyle=getComputedStyle(document.body).color;x.beginPath();x.roundRect(clamp(p-1.5*k,0,w-3*k),0,3*k,h,2*k);x.fill()}
let hudT=0,auto=true,shape='';
// only a wide window has room for a panel beside the player; elsewhere the panel closes after a choice
const over=()=>!pane;
function layout(){const c=document.body.classList,was=pane;side=VW>VH||(VW<=500&&VH<=720);compact=VW<=700||VH<=480;const sig=[side,VW>VH,compact]+'';if(sig!==shape){shape=sig;c.add('flip');setTimeout(()=>{c.remove('flip');rectAt=0;wake(400)},80)}pane=side&&VW>=820&&VH>=480;c.toggle('side',side);c.toggle('land',VW>VH);c.toggle('compact',compact);c.toggle('pane',pane);
 const open=document.querySelector('.sheet.open');if(R&&!R.area&&pane&&!was&&auto&&!open)sheet('bride',true);else if(!pane&&was&&auto&&open?.id==='pride')sheet(null,true);ui()}
function hud(p,now){if(film||now-hudT<90)return;hudT=now;const c=R.cfg,g=R.segs[p.s];$('hv').textContent=R.sport==='run'?p.v>3.5&&!p.lift?Insight.pace(3600/p.v):'–':R.foot&&!p.lift?$n(p.v,1):Math.round(p.v);$('ha').textContent=Math.round(p.alt);$('hh').textContent=Math.round(p.h);if(R.p){let s=0,k=0;for(let j=Math.max(0,p.i-2);j<=p.i;j++){s+=R.p[j];k++}$('hw').textContent=Math.round(s/k)}$('hq').textContent=c.qu==='%'?Math.round(p.q):Math.round(Math.max(0,p.q))+'°';$('hno').textContent=g.no||g.idx||{L:'↑',F:'→',C:'↑',D:'↓',I:'·'}[g.k];$('hno').style.cssText=`background:${badge(g)};color:#fff`;const nm=p.L?p.L.nm:g.n,lab=p.L?Lifts.label(p.L):g.lap?.length>1?$t('Lap {a} of {b}',{a:g.lap.indexOf(g)+1,b:g.lap.length}):'';if($('hs').textContent!==nm)$('hs').textContent=nm;if($('hsl').textContent!==lab)$('hsl').textContent=lab;
 {const x=S.wx&&R.wx?Weather.at(R.wx,c.t0+p.t*1000,p.alt):null,s=x?c.sub.replace(/ \d{4}$|^\d{4}\. /,'')+' · '+String(Math.round(x.c)).replace('-','−')+'°, '+$t(Weather.word(x)):c.sub;if($('sub').textContent!==s){$('sub').textContent=s;ui()}}
 const l=new Date(c.t0+p.t*1000);$('ct').textContent=String(l.getHours()).padStart(2,'0')+':'+String(l.getMinutes()).padStart(2,'0');const e=Math.floor(p.t);$('cd').textContent=Math.floor(e/3600)+':'+String(Math.floor(e/60)%60).padStart(2,'0');
 $('scrub').value=S.w/R.W*1000;$('scrub').setAttribute('aria-valuetext',$('ct').textContent+', '+g.n);paintProf();
 if(S.sunH==null){const h=l.getHours()+l.getMinutes()/60;$('sun').value=h;$('suno').textContent=$t(R.sport==='foot'?'Hike time':'Ride time')}
 $('snowo').textContent=S.snowT>=+$('snow').max-30?$t('No snow'):Math.round(S.snowT)+' m'}
const sheets=[['bsea','psea'],['btop','plist'],['bride','pride'],['bmap','pmap'],['binfo','pinfo'],['bfilm','pfilm']];
function sheet(b,sys){if(!sys)auto=false;ui();for(const[x,p]of sheets){const o=x===b&&!$(p).classList.contains('open');$(p).classList.toggle('open',o);$(x).setAttribute('aria-expanded',o)}document.body.classList.toggle('sh',!!document.querySelector('.sheet.open'));if(R&&pane&&S.cam==='exp'&&!C.user)C.goal=frame().d}
sheets.forEach(([b,p])=>{$(b).onclick=()=>sheet(b);$(p).querySelector('.x:last-child').onclick=()=>{sheet(null);$(b==='bsea'?'btop':b==='bfilm'?'bride':b).focus()}});
$('attr').onclick=()=>{if(!$('pinfo').classList.contains('open'))sheet('binfo');$('crd').scrollIntoView({block:'start'})};
$('play').onclick=()=>{if(!S.play&&S.w>=R.W-1)S.w=0;setPlay(!S.play)};
const RT=[1,2,4,10,20,40,80];$('rate').onclick=()=>{S.rate=RT[(RT.indexOf(S.rate)+1)%RT.length];const l=level();if(l)S.man=l;else S.rates[S.cam]=S.rate;$('rate').textContent=S.rate+'×'};
// how near the overview camera is: 0 for the whole route, then slower and slower replay towards the rider
const level=()=>{if(S.cam!=='exp'||!R||R.area)return 0;const g=C.goal||C.dist;return g<55?3:g<180?2:g<700?1:0};
function pacing(){const l=level();if(S.cam!=='exp'||R.area||l===S.man)return;if(S.man>=0)S.man=-1;const r=Math.min(S.rates.exp,[S.rates.exp,10,4,R.foot?1:2][l]);if(r!==S.rate){S.rate=r;$('rate').textContent=r+'×'}}
// back to the whole route, pulling out from wherever the camera is now
function orbit(){const from=S.cam!=='exp'&&!calm&&cam&&tgt&&R&&!R.area;C.user=C.pan=0;C.goal=frame().d;setCam('exp');C.ox=C.oz=C.rx=C.rz=0;C.lx=null;if(from){const v=[0,1,2].map(i=>cam[i]-tgt[i]),l=Math.hypot(...v);C.dist=C.ld=clamp(l,12,C.goal);C.yaw=Math.atan2(v[0],v[2]);C.pitch=clamp(Math.asin(v[1]/l),.3,.8)}}
$('rexp').onclick=$('cexp').onclick=orbit;$('rdrn').onclick=$('cdrn').onclick=()=>setCam('drn');$('rcls').onclick=$('ccls').onclick=()=>setCam('cls');
$('scrub').oninput=e=>{S.w=e.target.value/1000*R.W;hudT=0;C.snap=1};
$('runs').onclick=e=>{const b=e.target.closest('.run');if(!b)return;S.w=R.w[R.segs[b.dataset.i].i0]+.1;hudT=0;if(S.cam!=='cls')setCam('drn');C.snap=1;setPlay(true);if(over())sheet(null,true)};
[0,1,2].forEach(i=>{$('m'+i).onclick=()=>{S.modeT=i;press(['m0','m1','m2'],'m'+i);$('leg').style.display=i===2?'flex':'none';$('legn').style.display=i===2?'block':'none'};$('q'+i).onclick=()=>{S.metric=i;press(['q0','q1','q2'],'q'+i);drawProf()}});
$('sun').oninput=e=>{S.sunH=+e.target.value;const h=Math.floor(S.sunH),m=Math.floor(S.sunH%1*60);$('suno').textContent=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')};
$('snow').oninput=e=>{S.snowT=+e.target.value;hudT=0};
$('twx').onclick=()=>{S.wx=S.wx?0:1;$('twx').setAttribute('aria-pressed',!!S.wx);const l=R&&R.wx&&S.wx&&R.wx.line!=null?Math.min(R.cfg.snow,Math.max(+$('snow').min,R.wx.line)):R?.cfg.snow;if(l!=null)$('snow').value=S.snowT=l;hudT=0;wake(1500)};
for(const[b,k]of[['tln','line'],['twall','wall'],['tpis','pis'],['tnam','nam'],['tgho','gho'],['tpho','pho']])$(b).onclick=()=>{S[k]=S[k]?0:1;$(b).setAttribute('aria-pressed',!!S[k]);if(k==='line'){mem('line',S.line);lineUI()}if(k==='pho'){hideShot();drawProf()}};
function lineUI(){$('tln').hidden=!!R?.area;$('tln').setAttribute('aria-pressed',!!S.line);$('twall').hidden=!S.line||!!R?.area}
addEventListener('keydown',e=>{if(e.target.closest('input,button')&&e.key!=='Escape')return;if(e.key===' '){e.preventDefault();$('play').click()}else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){S.w=clamp(S.w+(e.key==='ArrowRight'?1:-1)*R.W/60,0,R.W);hudT=0;C.snap=1}else if(e.key==='Escape')sheet(null)});

for(const t of['pointerdown','input','keydown','click','wheel'])addEventListener(t,()=>wake(),{capture:true,passive:true});addEventListener('visibilitychange',()=>{if(!document.hidden){last=performance.now();wake()}else keepPlace()});
/* pointer camera: one finger orbits, two fingers zoom, twist and pan */
const pts=new Map();let g0,g1;
const gest=()=>{const[a,b]=[...pts.values()];return{d:Math.hypot(a.x-b.x,a.y-b.y),a:Math.atan2(b.y-a.y,b.x-a.x),x:(a.x+b.x)/2,y:(a.y+b.y)/2}};
const pan=(dx,dy)=>{if(S.cam!=='exp')return;C.pan=1;const k=C.dist*1.05/VH,s=Math.sin(C.yaw),c=Math.cos(C.yaw);if(!R.area){C.ox=clamp((C.ox||0)-(dx*c+dy*s)*k,-A.EI*.4,A.EI*.4);C.oz=clamp((C.oz||0)-(dy*c-dx*s)*k,-A.EI*.4,A.EI*.4);return}C.x-=(dx*c-dy*s*-1)*k;C.z-=(-dx*s*-1*-1+dy*c)*k;C.x=clamp(C.x,-A.EI*.48,A.EI*.48);C.z=clamp(C.z,-A.EI*.48,A.EI*.48);C.gx=null};
const orb=(dx,dy)=>{if(S.cam==='exp'){C.yaw-=dx*.006;C.pitch=clamp(C.pitch+dy*.005,.05,1.5)}else{C.uy-=dx*.006;C.up=clamp(C.up+dy*.005,-.5,1.2)}C.idle=0};
const zoom=k=>{if(S.cam==='exp'){C.goal=clamp((C.goal||C.dist)*k,R.area||!lvw()?350:R.foot?5:7,Math.max(30000,R.wide||0))}else C.ud=clamp(C.ud*k,S.cam==='cls'?.45:.25,S.cam==='cls'?5:9);C.idle=0};
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY,b:e.button||e.shiftKey?1:0});if(pts.size===2)g0=g1=gest();if(over())sheet(null,true)};
cv.onpointermove=e=>{const p=pts.get(e.pointerId);if(!p)return;wake(2600);C.user=1;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.go=(p.go||0)+Math.abs(dx)+Math.abs(dy);if(p.go>8)p.moved=1;p.x=e.clientX;p.y=e.clientY;if(pts.size===1)p.b?pan(dx,dy):orb(dx,dy);else if(pts.size===2){const g=gest();zoom(g0.d/Math.max(g.d,1));C.dist=S.cam==='exp'?C.goal:C.dist;let a=g.a-g0.a;if(a>3)a-=6.2832;if(a<-3)a+=6.2832;if(S.cam==='exp')C.yaw+=a;else C.uy+=a;
 // a pinch wanders a little: only two fingers moving together shift the map
 if(!g1.m){if(Math.abs(Math.log(g.d/Math.max(1,g1.d)))>.10)g1.m='z';else if(Math.hypot(g.x-g1.x,g.y-g1.y)>16)g1.m='p'}if(g1.m==='p')pan(g.x-g0.x,g.y-g0.y);g0=g}};
let tapT=0,tapX=0,tapY=0;cv.addEventListener('pointerup',e=>{const n=performance.now(),p=pts.get(e.pointerId);if(!p||pts.size>1)return;const near=Math.hypot(e.clientX-tapX,e.clientY-tapY)<30;if(n-tapT<320&&near&&!p.moved){if(R.area)zoom(.5);else if(S.cam!=='exp'||level())orbit();else{C.user=1;C.goal=lvw()?R.foot?13:20:900;C.idle=0}tapT=0}else{tapT=p.moved?0:n;tapX=e.clientX;tapY=e.clientY}});
cv.onpointerup=cv.onpointercancel=e=>{pts.delete(e.pointerId);if(pts.size===2)g0=g1=gest()};
cv.onwheel=e=>{e.preventDefault();C.user=1;wake(2600);e.ctrlKey?zoom(Math.exp(e.deltaY*.01)):zoom(Math.exp(clamp(e.deltaY,-120,120)*.0014))};cv.oncontextmenu=e=>e.preventDefault();

cv.addEventListener('webglcontextlost',e=>e.preventDefault());cv.addEventListener('webglcontextrestored',()=>location.reload());
/* ---------- names ---------- */
let nmF=0;
const NONE={left:0,right:0,top:0,bottom:0};
function names(vp){const box=film?film.keep:rects.map(a=>a.r),used=[rects.hud];
 for(const n of A.nm){const[x,y,z]=n.p,w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15],X=((vp[0]*x+vp[4]*y+vp[8]*z+vp[12])/w*.5+.5)*VW,Y=(.5-(vp[1]*x+vp[5]*y+vp[9]*z+vp[13])/w*.5)*VH;let ok=S.nam&&w>(n.far?45:120)&&w<(n.far||33000)&&X>0&&X<VW&&Y>0&&Y<VH;
  if(ok&&(n.f=(n.f??(nmF+=5))+1)%12===1||n.v===undefined){n.v=1;const l=Math.hypot(x-cam[0],z-cam[2]);for(let i=1;i<48;i++){const f=(i/48)**2.4;if(ground(mix(cam[0],x,f),mix(cam[2],z,f))>mix(cam[1],y,f)+Math.min(4,.3+f*l*.01)){n.v=0;break}}}
  const r={left:X-n.w/2,right:X+n.w/2,top:Y-(n.pk?46:n.two?38:24),bottom:Y};ok=ok&&n.v&&![...box,...used].some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top)&&r.left>2&&r.right<VW-2;
  if(film){if(ok)used.push(r);n.a=clamp((n.a||0)+(ok?.12:-.12),0,1);n.X=X;n.Y=Y;continue}
  if(ok){used.push(r);n.e.style.transform=`translate(${(X-n.w/2).toFixed(1)}px,${(Y-(n.pk?46:n.two?38:24)).toFixed(1)}px)`}n.e.style.opacity=ok?1:0}}
/* ---------- photos on the mountain ---------- */
// R.ph: the ride's photos in order, each with w (its place in the replay) and a small picture; pins stand where they were taken
let shotT=0,shotQ=[],phN=0;
function dropPhotos(){phN++;hideShot();closeView();for(const q of R?.ph||[]){URL.revokeObjectURL(q.url);q.e.remove()}if(R)R.ph=null}
function pin(o){const url=URL.createObjectURL(new Blob([o.th],{type:'image/jpeg'})),e=document.createElement('button'),im=new Image();e.className='pin';im.src=url;im.alt='';im.draggable=false;e.append(im,document.createElement('i'));const q={o,url,e,im};e.onclick=()=>view(q.top||q);$('pins').append(e);return q}
function sortPhotos(){const c=R.cfg;for(const q of R.ph){q.t=clamp((q.o.at-c.t0)/1000,0,R.t[R.n-1]);q.w=wAt(R,q.t);q.v=undefined;q.e.setAttribute('aria-label',$t('Photo at {t}',{t:clock(q.t)}))}R.ph.sort((a,b)=>a.t-b.t);strip4()}
async function loadPhotos(it,mine){mine.ph=[];strip4();if(!it.own)return;const L=await Photos.store.list(it.id).catch(()=>[]);if(R!==mine)return;for(const o of L)if(!mine.ph.some(q=>q.o.id===o.id))mine.ph.push(pin(o));sortPhotos();drawProf();wake()}
const spot3=q=>{if(q.v===undefined||q.f0!==A.mv){const p=at(R,q.w);q.x=p.x;q.z=p.z;q.y=(p.lift?Math.max(p.y,ground(p.x,p.z)+3):ride(p.x,p.z)+2.4);q.f0=A.mv}return q};
function pins(vp){const L=S.pho&&!R.area&&R.ph||[],box=film?film.keep:[...rects.map(a=>a.r),rects.hud],set=[];
 for(const q of R.ph||[]){let ok=!!L.length&&!(film&&film.hide);if(ok){spot3(q);const w=vp[3]*q.x+vp[7]*q.y+vp[11]*q.z+vp[15];q.X=((vp[0]*q.x+vp[4]*q.y+vp[8]*q.z+vp[12])/w*.5+.5)*VW;q.Y=(.5-(vp[1]*q.x+vp[5]*q.y+vp[9]*q.z+vp[13])/w*.5)*VH;ok=w>5&&w<40000&&q.X>-30&&q.X<VW+30&&q.Y>0&&q.Y<VH+40;
   if(ok&&((q.f=(q.f??(nmF+=5))+1)%12===1||q.v===undefined)){q.v=1;const l=Math.hypot(q.x-cam[0],q.z-cam[2]);for(let i=1;i<40;i++){const f=(i/40)**1.6*.985;if(ground(mix(cam[0],q.x,f),mix(cam[2],q.z,f))>mix(cam[1],q.y,f)+Math.min(6,.5+f*l*.012)){q.v=0;break}}}
   ok=ok&&!!q.v}
  const r={left:q.X-25,right:q.X+25,top:q.Y-62,bottom:q.Y};q.n=1;q.top=null;
  if(ok){const o=set.find(a=>Math.hypot(a.X-q.X,a.Y-q.Y)<44);if(o){o.n++;q.top=o;ok=false}else if(box.some(b=>r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top))ok=false;else set.push(q)}
  q.on=ok;if(film){q.a=clamp((q.a||0)+(ok?.12:-.12),0,1);continue}
  if(ok)q.e.style.transform=`translate(${(q.X-25).toFixed(1)}px,${(q.Y-62).toFixed(1)}px)`;q.e.classList.toggle('on',ok)}
 if(!film)for(const q of set){const c=q.n>1?q.n:'';if(q.e.lastChild.textContent!==String(c))q.e.lastChild.textContent=c}}
// riding past a photo brings it up for a moment while the replay takes it slower
function passing(w0,now){if(document.body.classList.contains('sh')&&!pane){if(shotT)hideShot();return}if(!S.pho||!S.play||R.area||!R.ph?.length)return;const j=S.w-w0;if(j>0&&j<S.rate*.4)for(const q of R.ph)if(q.w>w0&&q.w<=S.w&&!shotQ.includes(q))shotQ.push(q);if(shotQ.length&&now>shotT-250){const q=shotQ.shift(),reel=document.body.classList.contains('reel');showShot(q);shotT=now+(shotQ.length>2?1300:reel?4200:3200)}else if(shotT&&now>shotT){hideShot()}}
function showShot(q){const e=$('shot'),d=$('dock').getBoundingClientRect(),reel=document.body.classList.contains('reel'),cap=reel?$('cap').getBoundingClientRect():null,a=q.o.w/q.o.h,bot=VH-(cap?Math.min(cap.top,d.top):d.top)+(reel?10:26),hudB=$('hud').getBoundingClientRect().bottom,mw=Math.min(VW*(VW>VH?.36:reel?.86:.62),reel?560:420),mh=Math.max(120,Math.min(VH-bot-(VW>VH?70:hudB+14),VH*.5)),w=Math.round(Math.min(mw,mh*a)),h=Math.round(w/a),pn=document.querySelector('.sheet.open'),rt=pn&&pane?paneW()+4:side?76:14;
 e.style.cssText=`width:${w}px;height:${h}px;right:calc(${reel&&!side?Math.round((VW-w)/2):rt}px + var(--sr)*${side?1:0});bottom:${Math.round(bot)}px`;$('shoti').src=q.url;$('shotc').textContent=clock(q.t);e.onclick=()=>{hideShot();view(q)};
 const b=e.getBoundingClientRect(),L=e.offsetLeft+w/2,T=e.offsetTop+h/2;e.style.setProperty('--fx',Math.round((q.on?q.X:VW/2)-L)+'px');e.style.setProperty('--fy',Math.round((q.on?q.Y-34:VH/2)-T)+'px');e.classList.remove('on');void e.offsetWidth;e.classList.add('on');
 Photos.store.full(q.o.id).then(f=>{if(f&&$('shoti').src===q.url&&e.classList.contains('on')){const u=URL.createObjectURL(new Blob([f],{type:'image/jpeg'})),i=new Image();i.src=u;i.decode().then(()=>{if($('shoti').src===q.url)$('shoti').src=u}).catch(()=>{});setTimeout(()=>URL.revokeObjectURL(u),30000)}}).catch(()=>{})}
function hideShot(){shotT=0;shotQ.length=0;$('shot').classList.remove('on')}

/* ---------- targets ---------- */
let sized=0,cw_=0,ch_=0;new ResizeObserver(()=>{sized=0;wake(600)}).observe(cv);
function size(){if(film){VW=film.vw;VH=film.vh}else{dpr=Math.min(devicePixelRatio||1,2)*scale;if(!sized){sized=1;cw_=cv.clientWidth||innerWidth;ch_=cv.clientHeight||innerHeight}const bw=cw_,bh=ch_;if(bw!==VW||bh!==VH||!shape){const oa=VW/VH;VW=bw;VH=bh;layout();rectAt=0;if(R&&S.cam==='exp'&&!C.user&&Math.abs(oa-VW/VH)>.02)C.goal=frame().d}}const w=film?film.w:Math.round(VW*dpr),h=film?film.h:Math.round(VH*dpr);if(W===w&&H===h)return;W=cv.width=w;H=cv.height=h;for(const o of[sc,b1,b2,b3,b4])if(o){gl.deleteTexture(o.t);gl.deleteFramebuffer(o.f)}if(ms){gl.deleteRenderbuffer(ms.c);gl.deleteRenderbuffer(ms.d);gl.deleteFramebuffer(ms.f)}
 sc=fbo(w,h);const q=(k)=>fbo(Math.max(2,Math.round(w/k)),Math.max(2,Math.round(h/k)));b1=q(4);b2=q(4);b3=q(8);b4=q(8);
 ms={f:gl.createFramebuffer(),c:gl.createRenderbuffer(),d:gl.createRenderbuffer()};const n=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));gl.bindFramebuffer(gl.FRAMEBUFFER,ms.f);gl.bindRenderbuffer(gl.RENDERBUFFER,ms.c);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.RGBA8,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,ms.c);gl.bindRenderbuffer(gl.RENDERBUFFER,ms.d);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,n,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,ms.d);if(R&&!film)drawProf()}
addEventListener('resize',()=>{sized=0;wake(2500);ui();if(!R){VW=innerWidth;VH=innerHeight;layout()}else if(!busy){size();draw(performance.now(),.016)}});navigator.devicePosture?.addEventListener?.('change',ui);
// glass is drawn by the GPU, so it re-reads panel positions whenever one starts or stops moving
addEventListener('transitionrun',e=>e.target.classList?.contains('g')&&ui());addEventListener('transitionend',e=>{if(e.target.classList?.contains('g')){rectAt=0;wake(400)}});
new ResizeObserver(()=>{if(R){drawProf();rectAt=0;wake(400)}}).observe($('pc'));

/* ---------- camera ---------- */
let cam=[0,3000,9000],tgt=[0,1500,0];
// the rider's line without GPS jitter
const pose=w=>{const m=at(R,w);if(!m.lift||!R.lL)return m;const i=m.i,k=R.lL[i];if(k<0)return R.segs[m.s].on3?{...m,lift:false}:m;const L=A.lf.list[k];if(!L)return m;const j=Math.min(i+1,R.n-1),f=R.lL[j]===k?clamp((w-R.w[i])/((R.w[j]-R.w[i])||1),0,1):0,s=mix(R.lS[i],R.lS[j]||0,f),o=Lifts.on(L,s,1),t=L.t==='tbr'||L.t==='plt';
 // cabins and chairs hang from the rope; on a drag lift you stand on the snow under it
 return{...m,x:o.x+(t?Math.cos(o.a)*.85:0),z:o.z+(t?Math.sin(o.a)*.85:0),y:t?m.y:o.y+(L.t==='chr'||L.t==='chf'||L.t==='mix'?Lifts.SEAT:.46-L.hang),lift:!t,tow:t,L,ls:s,la:o.a}};
// which lift was each recorded climb on, and how far up it
function lifts3d(){if(!R||!WD||!WD.live())return;const d=A.EI/2,la=d/111320,osm=(R.osm||cur?.raw.osm)?.L;A.lf=A.lf||Lifts.engine(gl,{...WD.kit,phone,ground:(x,z)=>base0(x,z),ride});const lo=la/Math.cos(R.la0*Math.PI/180);A.lf.set(Lifts.near(R.la0,R.lo0,la,lo,R.snow||R.foot?osm:null),R.proj,base0);const N=A.lf.list;A.lf.still=Sights.near(R.la0,R.lo0,la,lo).map(s=>Sights.place(s,R.proj,base0));if(!R.snow&&!R.rode){R.lL=null;return}R.lL=new Int16Array(R.n).fill(-1);R.lS=new Float32Array(R.n);if(!N.length){R.lL=null;return}if(!A.cred.includes('OpenStreetMap'))$('attl').textContent=A.cred+=' · © OpenStreetMap';
 for(const g of R.segs){if(g.k!=='L'||g.i0<0)continue;const n=g.i1-g.i0+1,b=new Int16Array(n).fill(-1),cand=N.map((L,i)=>[L,i]).filter(([L])=>{for(let i=g.i0;i<=g.i1;i+=Math.max(1,n>>4))if(Lifts.locate(L,R.x[i],R.z[i])[0]<70)return 1});if(!cand.length)continue;
  for(let i=0;i<n;i++){let bd=55;for(const[L,k]of cand){let e=0,c=0;for(const o of[-12,0,12]){const j=clamp(g.i0+i+o,g.i0,g.i1);e+=Lifts.locate(L,R.x[j],R.z[j])[0];c++}e/=c;if(e<bd){bd=e;b[i]=k}}}
  const cnt=new Map();for(let i=0;i<n;i++){const m=new Map();for(let j=Math.max(0,i-20);j<=Math.min(n-1,i+20);j++)m.set(b[j],(m.get(b[j])||0)+1);const w=[...m].sort((p,q)=>q[1]-p[1])[0][0];R.lL[g.i0+i]=w;if(w>=0)cnt.set(w,(cnt.get(w)||0)+1)}
  let run=-1,top=0;for(let i=g.i0;i<=g.i1;i++){const k=R.lL[i];if(k<0){run=-1;continue}const s=Lifts.locate(N[k],R.x[i],R.z[i])[1];if(k!==run){run=k;top=s}top=Math.max(top,s);R.lS[i]=top}
  for(let z=0;z<3;z++)for(let i=g.i0+1;i<g.i1;i++)if(R.lL[i]>=0&&R.lL[i-1]===R.lL[i]&&R.lL[i+1]===R.lL[i])R.lS[i]=R.lS[i]*.5+(R.lS[i-1]+R.lS[i+1])*.25;
  const lo={},hi={};for(let i=g.i0;i<=g.i1;i++){const k=R.lL[i];if(k>=0){lo[k]=Math.min(lo[k]??1e9,R.lS[i]);hi[k]=Math.max(hi[k]??0,R.lS[i])}}const nm=[];for(const[k,c]of cnt)if(hi[k]-lo[k]>Math.min(180,N[k].D*.3)&&c>5)nm.push(k);else for(let i=g.i0;i<=g.i1;i++)if(R.lL[i]===k)R.lL[i]=-1;g.on3=nm.length;if(nm.length)g.n=nm.map(k=>N[k].nm).join(' + ')}wake(800)}
// yaw of the path between two moments, or null when standing still
const course=(a,b)=>{if(R.foot){const m=S.w,k=pose(m).lift?1:4;a=m+(a-m)*k;b=m+(b-m)*k}const p=pose(a),q=pose(b),dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz);return l>1.2&&l<900?Math.atan2(-dx,-dz):null};
const lvw=()=>WD&&WD.live();
const turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
function camera(p,dt){const bike=!R.snow,y=p.lift?p.y:ride(p.x,p.z),cut=C.snap,rt=Math.max(1,S.play?S.rate:1),ez=k=>cut?1:1-Math.exp(-dt*k);C.snap=0;
 {const c=course(S.w-(p.lift?9:3),S.w+(p.lift?9:bike?9:6));if(c!=null)C.fyaw=turn(C.fyaw,c,ez(.45*Math.max(1.6,rt/2.5)))}
 {const c=course(S.w-(bike?2.2:1.6),S.w+(bike?1.4:1.2));if(c!=null)C.cyaw=turn(C.cyaw||0,c,ez(Math.min(9,2.2*Math.max(1,rt/2))))}
 const far=cut||Math.hypot(C.fx-p.x,C.fz-p.z)>5000,e=far?1:1-Math.exp(-dt*Math.max(5,rt*.9)),tight=S.cam!=='exp'||!R.area&&C.dist<700;C.fx=tight?p.x:mix(C.fx,p.x,e);C.fz=tight?p.z:mix(C.fz,p.z,e);C.fy=far?y:mix(C.fy,y,1-Math.exp(-dt*(tight?Math.max(9,rt*2.5):3.5)));if(tight)C.fy=clamp(C.fy,y-.45,y+.45);C.tm=(C.tm||0)+dt;
 let yaw,pit,dis,t,clr=35,mar=12;
 // woods around the rider: near cameras stay low under the crowns, and the eye adapts to the shade
 {let n=0;if(lvw())for(const[u,v]of[[0,0],[22,0],[-22,0],[0,22],[0,-22]])n+=Math.abs(WD.top(p.x+u,p.z+v)-16)<.1?.2:0;C.wd=mix(C.wd||0,n,ez(.6))}C.exp=mix(C.exp||1,S.cam!=='exp'||!R.area&&C.dist<42?1+C.wd*.85:1,ez(1.5));
 C.idle+=dt;const f0=C.oy??C.fyaw;C.oy=C.fyaw;C.roll=mix(C.roll||0,S.cam==='drn'&&!calm&&!cut&&dt>0?clamp(-Math.atan2(Math.sin(C.fyaw-f0),Math.cos(C.fyaw-f0))/dt*.22,-.085,.085):0,ez(1.3));
 if(S.cam==='exp'){if(!calm&&!pts.size&&S.play)C.yaw+=dt*.022*sst(2,6,C.idle);if(C.goal)C.dist*=(C.goal/C.dist)**(1-Math.exp(-dt*(R.area?1.6:2.2)));
  if(R.area){if(!C.pan)[C.gx,C.gz]=centre(frame(),p);if(C.gx!=null){C.x=mix(C.x,C.gx,1-Math.exp(-dt*2));C.z=mix(C.z,C.gz,1-Math.exp(-dt*2))}C.y=mix(C.y,ground(C.x,C.z),1-Math.exp(-dt*3));t=[C.x,C.y,C.z]}
  else{// far out the route is framed; the nearer the camera, the more it is centred on the rider, and a shifted map comes back to him
   const F=frame(),n=1-sst(.30,.92,C.dist/F.d),c=centre(F,p),X=mix(c[0],p.x,n),Z=mix(c[1],p.z,n),dn=Math.min(1,C.dist/(C.ld||C.dist))**1.5;C.ld=C.dist;C.ox*=dn;C.oz*=dn;
   if(C.lx!=null){const j=Math.hypot(X-C.lx,Z-C.lz);if(j>C.dist*8)C.rx=C.rz=0;else if(cut||j>20+rt*dt*60){C.rx+=C.lx-X;C.rz+=C.lz-Z}}C.lx=X;C.lz=Z;const k=Math.exp(-dt*3);C.rx*=k;C.rz*=k;
   C.x=X+C.ox+C.rx;C.z=Z+C.oz+C.rz;const g=ground(C.x,C.z),m=(1-sst(80,650,C.dist))*(1-sst(.15,.6,Math.hypot(C.ox+C.rx,C.oz+C.rz)/C.dist));C.y=Math.abs(g-C.y)>C.dist*3?g:mix(C.y,g,1-Math.exp(-dt*(3+m*6)));t=[C.x,mix(C.y,C.fy+1+C.dist*.02,m),C.z];pacing()}
  // near the rider the camera sinks, so the mountains come into the picture
  yaw=C.yaw;pit=R.area?C.pitch:Math.max(Math.min(C.pitch,.05),C.pitch-.24*(1-sst(25,500,C.dist)));if(!R.area&&C.wd>.01)pit=mix(pit,Math.min(pit,.17),C.wd*(1-sst(30,42,C.dist)));dis=C.dist;clr=clamp(dis*.05,1.2,35);mar=clamp(dis*.05,.7,12)}
 else if(S.cam==='cls'){yaw=C.cyaw+C.uy;pit=clamp((p.lift?.10:.19)+C.up,-.02,1.45);dis=(p.L&&!p.tow?({'3s':17,jig:19,fut:14,gon:12}[p.L.t]||9.5):p.lift?9:R.foot?4.6:R.sport==='moto'?5.7:R.sport==='skate'?4.9:bike?5.2:5.4)*C.ud;if(p.L){const c=/^(chr|chf|mix)$/.test(p.L.t);yaw+=p.tow?.95:c?2.3:1.2;pit-=p.tow?.05:.07;if(p.tow)dis*=1.25}t=[C.fx,C.fy+1.2+dis*.05,C.fz];clr=1;mar=.55;if(!lvw()){dis*=30;pit+=.12;clr=20;mar=10}}
 else{// the drone keeps close, swings slowly from one side to the other, drops back at speed and leans into bends; it holds still for a while after a touch
  C.dr=mix(C.dr??1,calm||C.idle<4?0:1,1-Math.exp(-dt*.7));const a=C.dr,v=clamp(p.v/(R.sport==='run'?14:R.foot?6:R.sport==='moto'?100:45),0,1);yaw=C.fyaw+C.uy+a*(.72*Math.sin(C.tm*.11)+.28*Math.sin(C.tm*.047+1));pit=clamp(.19-C.wd*.05+a*.07*(1-C.wd*.7)*Math.sin(C.tm*.083+.6)+C.up,.03,1.5);
  dis=(p.L&&!p.tow?34:R.foot?12.5:R.sport==='moto'?21:R.sport==='skate'?15:bike?19:18)*C.ud*(.85+.35*v)*(1-C.wd*.35)*(1+a*.14*Math.sin(C.tm*.067));if(!lvw())dis*=22;const h=dis*.10;t=[C.fx-Math.sin(C.fyaw)*h,C.fy+.95+dis*.03,C.fz-Math.cos(C.fyaw)*h];clr=clamp(dis*.15,1.8,8);mar=clamp(dis*.07,.8,5)}
 const cp=Math.cos(pit),EO=A.out?A.EO:A.EI*1.7,lim=EO*.47;let ex=t[0]+Math.sin(yaw)*cp*dis,ez_=t[2]+Math.cos(yaw)*cp*dis,ey=t[1]+Math.sin(pit)*dis;ex=clamp(ex,-lim,lim);ez_=clamp(ez_,-lim,lim);
 const near_=dis<700&&WD&&WD.live(),tp=near_?(x,z)=>{const h=WD.top(x,z);return h>15.9&&h<16.1&&(S.cam==='cls'||dis<42)?0:h}:()=>0;let mn=ground(ex,ez_)+clr+Math.min(dis,2500)*.02+tp(ex,ez_)*1.1;for(let i=1;i<8;i++){const f=i/8,gx=mix(t[0],ex,f),gz=mix(t[2],ez_,f),h=f>.2?tp(gx,gz):0,g=ground(gx,gz)+mar+(h===16?0:h),line=t[1]+(g-t[1])/f;if(f>.18)mn=Math.max(mn,Math.min(line,ey+dis*.8))}
 if(ey<mn)C.lift=mix(C.lift||0,mn-ey,cut?1:1-Math.exp(-dt*(tight?7:4)));else C.lift=mix(C.lift||0,0,cut?1:1-Math.exp(-dt*(tight?3:1.5)));ey=Math.max(ey+(C.lift||0),ground(ex,ez_)+Math.min(clr,20)*.7+(h=>h===16?0:h)(tp(ex,ez_)));
 cam=[ex,ey,ez_];tgt=t;return Math.hypot(ex-t[0],ey-t[1],ez_-t[2])}

/* ---------- the rider's figure ---------- */
const Fg={roll:0,pedal:0,lean:0,pit:0,w:0,n:0,last:null};
function figure(p,dt){Fg.onL=!!p.L;const d=Math.hypot(cam[0]-p.x,cam[1]-(p.lift?p.y:ride(p.x,p.z)),cam[2]-p.z);Fg.d=d;if(!WD||!WD.live()||d>900||R.area){Fg.n=0;return}const LT=p.L?.t,ch=LT==='chr'||LT==='chf'||LT==='mix',kind=p.tow?'tow':p.L?(ch?'seat':'cabin'):p.lift?'lift':R.sport==='foot'?'walk':R.sport==='snow'?'board':R.sport,sk=R.sport==='skate',ds=Fg.last?Math.min(Math.hypot(p.x-Fg.last[0],p.z-Fg.last[1]),30):0,v=p.v/3.6;Fg.last=[p.x,p.z];if(R.foot&&kind==='lift'||sk&&p.lift){Fg.n=0;return}
 const yaw=course(S.w-1,S.w+1)??C.cyaw??0,a=course(S.w-2.2,S.w-.4),b=course(S.w+.4,S.w+2.2);let k=0;if(a!=null&&b!=null&&v>1.5)k=Math.atan2(Math.sin(b-a),Math.cos(b-a))/2.4;Fg.yaw=turn(Fg.yaw??yaw,yaw,1-Math.exp(-dt*(R.foot?Math.max(3,S.rate*1.5):Math.max(8,S.rate*3))));
 const lean=R.foot?0:clamp(Math.atan(-v*k/9.81)*({snow:1.5,ski:1.25,skate:.6,scoot:.8,moto:1.05}[R.sport]||1.1),-.8,.8);Fg.lean=mix(Fg.lean,p.lift?0:lean,1-Math.exp(-dt*Math.max(4,S.rate)));const s=p.L?1:clamp(d/42,1,3),h=(R.sport==='moto'?.72:.55)*s,fx=-Math.sin(Fg.yaw)*h,fz=-Math.cos(Fg.yaw)*h,gf=ride(p.x+fx,p.z+fz),gb=ride(p.x-fx,p.z-fz),pt=p.lift?0:Math.atan2(gf-gb,2*h);Fg.pit=mix(Fg.pit,clamp(pt,-.7,.7),1-Math.exp(-dt*Math.max(10,S.rate*4)));
 // on foot the body stays upright and the legs take the slope; walking fades in and out at breaks
 const walk=kind==='walk'||kind==='run';let sl=0,st=1;if(walk){sl=Math.tan(Fg.pit);if(kind==='run')st=clamp(v/(1.2+.058*v)/Fig.RUN,.6,1.5);Fg.go=mix(Fg.go??1,p.v>(kind==='run'?2:.9)?1:0,S.play?1-Math.exp(-dt*3):0);Fg.step=((Fg.step||0)+Math.min(ds/((kind==='run'?Fig.RUN*st:Fig.stride(sl))*Math.max(1,s*.9)),S.rate>4?.045:.075))%1}
 const cap=Math.min(ds,.9);Fg.roll+=cap/.345;if(p.q>-3&&v>1)Fg.pedal+=Math.min(ds/4.4,.055)*6.2832;if(p.L&&!p.tow){Fg.yaw=Math.atan2(-Math.cos(p.la),-Math.sin(p.la));Fg.lean=0;Fg.pit=0}const zo=p.L&&!p.tow?(ch?(p.L.c%2?0:.25):-.38):0,y=p.L&&!p.tow?p.y:p.lift?Math.max(p.y,ground(p.x,p.z)+9)-4:Math.max((gf+gb)/2,ride(p.x,p.z)-.05)+(R.snow?Math.abs(Math.sin(Fg.lean))*.10*s:0);
 Fg.cr=mix(Fg.cr??.5,clamp(.04+.30*clamp(p.v/12,0,1)+p.v/90+Math.abs(Fg.lean)*.7+.12*Math.sin((Fg.tm=(Fg.tm||0)+dt*(S.play?1:0))*1.9)*clamp(p.v/20,0,1),.1,1.1),1-Math.exp(-dt*5));Fg.n=WD.figure({x:p.x-(p.la!=null?Math.sin(p.la)*zo:0)+(LT&&!ch&&!p.tow?-Math.cos(p.la)*.25:0),time:Fg.tm,crouch:Fg.cr,sway:Math.sin(Fg.tm*1.3)*.5+Fg.lean,y,z:p.z+(p.la!=null?Math.cos(p.la)*zo:0)+(LT&&!ch&&!p.tow?-Math.sin(p.la)*.25:0),yaw:Fg.yaw,pitch:walk?0:Fg.pit,phase:Fg.step,go:Fg.go,slope:sl,stretch:st,foot:R.foot,sport:R.sport,lean:Fg.lean,kind,s,roll:Fg.roll,pedal:Fg.pedal,climb:clamp(p.q/12,0,1),look:p.L?.35+.25*Math.sin(Fg.tm*.4):walk?.30*Math.sin(Fg.tm*.31)*Math.sin(Fg.tm*.13+1):0,edge:Fg.lean*.35,v:p.v});
 Fg.sp=[];if(R.snow&&!p.lift&&!p.tow&&S.play&&v>3&&d<220){const n=Math.min(4,1+v*.18+Math.abs(Fg.lean)*4);for(let i=0;i<n;i++){const q=Math.random(),o=(Math.random()-.5)*.5,sx=Math.cos(Fg.yaw),sz=-Math.sin(Fg.yaw),k=Math.sign(Fg.lean||1);Fg.sp.push({x:p.x-fx*(.9+q)+sx*o,y:y+.12,z:p.z-fz*(.9+q)+sz*o,vx:-sx*k*(1+Math.random()*2.5)*Math.abs(Fg.lean)*3+(Math.random()-.5),vy:.8+Math.random()*(1.2+Math.abs(Fg.lean)*4),vz:-sz*k*(1+Math.random()*2.5)*Math.abs(Fg.lean)*3+(Math.random()-.5),l:.7+Math.random()*.3})}}}

/* ---------- frame ---------- */
const inView=(m,c,r)=>{const[x,y,z]=c;for(let k=0;k<4;k++){const g=k<2?0:1,s=k&1?-1:1,a=m[3]+s*m[g],b=m[7]+s*m[4+g],d=m[11]+s*m[8+g],e=m[15]+s*m[12+g];if((a*x+b*y+d*z+e)/Math.hypot(a,b,d)<-r)return false}return m[3]*x+m[7]*y+m[11]*z+m[15]>-r};
// the weather as drawn now, eased so that showers come and go
const Wx={u:[.35,0,0,0],ex:1,fall:null,on:0,k:0};
function weather(p,dt){const w=S.wx&&R.wx,ms=S.sunH==null?R.cfg.t0+p.t*1000:R.cfg.day+S.sunH*36e5;Wx.on=w?1:0;const x=w?Weather.at(w,ms,Math.max(cam[1],0)):null,want=x?[Math.max(x.cloud,.03),Math.max(x.p>.05?clamp((x.snow?.34:.20)+x.p*(x.snow?.16:.055),0,.85):0,x.fog*.92)*(film&&S.cam==='exp'?.36:1),x.snow?x.wet*.4:x.wet]:[.35,0,0],e=Wx.k!==R?1:1-Math.exp(-dt*1.6);Wx.k=R;for(let i=0;i<3;i++)Wx.u[i]=mix(Wx.u[i],want[i],e);if(x&&!calm)Wx.u[3]=(Wx.u[3]+dt*x.wind*.00012)%50;Wx.ex=1+.30*sst(.55,.97,Wx.u[0]);const f=Wx.fall||(Wx.fall={n:0});f.n=mix(f.n,x&&x.p>.05?clamp(.25+x.p*.35,0,1):0,1-Math.exp(-dt*2));if(x){f.snow=x.snow?1:0;const a=(x.dir+180)*Math.PI/180;f.wx=Math.sin(a)*x.wind/3.6;f.wz=-Math.cos(a)*x.wind/3.6}if(f.n>.02)wake(300)}
// put the ride's weather in place once it is known
function setWx(w,T,sc){if(!R||!w)return;R.wx=w;const mm=minmax(T.e),mid=Weather.at(w,R.cfg.t0+T.t[T.n>>1]*1000,(mm[0]+mm[1])/2),c=mid.c-(mid.p>.3?2:0)-Math.min(3,mid.wind*.06);if(sc.se)sc.se.kit=c<8.5?2:c<14.5?1:0;WD&&WD.live()&&(WD.kitNow=sc.se.kit);
 // fresh snow lies lower than the usual line for the month
 if(S.wx&&w.line!=null&&w.line<R.cfg.snow){const v=Math.max(+$('snow').min,w.line);$('snow').value=S.snowT=v}$('wxl').textContent=Weather.sum(w,R.cfg.t0,R.cfg.t0+T.t[T.n-1]*1000,mm[0],mm[1])+' '+$t('Hourly estimate for the area, from Open-Meteo.');$('wxl').hidden=false;if(!A.cred.includes('Open-Meteo'))$('attl').textContent=A.cred+=' · Open-Meteo';hudT=0;wake(1500)}
function common(p){gl.useProgram(p.p);p.u.uSun&&gl.uniform3fv(p.u.uSun,sun);p.u.uCam&&gl.uniform3fv(p.u.uCam,cam);p.u.uExp&&gl.uniform1f(p.u.uExp,(C.exp||1)*Wx.ex);p.u.uWx&&gl.uniform4fv(p.u.uWx,Wx.u)}
const tri=()=>{gl.bindVertexArray(A.nil);gl.drawArrays(gl.TRIANGLES,0,3)};
const bk={i:null,o:null},far3=(a,b)=>!a||Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function bake(all){if(!sunKey){bk.i=bk.o=null;sunKey='x';all=true}const jobs=[];if(far3(bk.i,sun)===true||far3(bk.i,sun)>.005)jobs.push([A.shI,A.EI,0,'i']);if(A.out&&(far3(bk.o,sun)===true||far3(bk.o,sun)>.014))jobs.push([A.shO,A.EO,1,'o']);if(!jobs.length)return;
 gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);const p=A.pSh;common(p);bind(p.u.uHi,0,A.in.hl);bind(p.u.uHo,1,(A.out||A.in).hl);gl.uniform1f(p.u.uEI,A.EI);gl.uniform1f(p.u.uEO,A.out?A.EO:A.EI);gl.uniform1f(p.u.uTop,A.top);for(const[f,E,o,k]of all?jobs:jobs.slice(0,1)){gl.bindFramebuffer(gl.FRAMEBUFFER,f.f);gl.viewport(0,0,f.w,f.h);gl.uniform1f(p.u.uE,E);gl.uniform1f(p.u.uOut,o);tri();bk[k]=[...sun]}}
// what differs from sport to sport: words, the figure's models, playback speeds
const SP={bike:{n:'Bike',h:'The ride',m:['bike','cyclist']},moto:{n:'Motorcycle',h:'The ride',m:['mrider','moto'],r:{exp:40,drn:4,cls:2}},scoot:{n:'Scooter',h:'The ride',m:['scootist','scooter']},skate:{n:'Longboard',h:'The ride',m:['skater','longboard'],r:{exp:10,drn:4,cls:2}},run:{n:'Running',h:'The workout',one:'workout',m:['runner'],r:{exp:20,drn:4,cls:1}},foot:{n:'On foot',h:'The hike',one:'hike',m:['hiker'],r:{exp:40,drn:4,cls:1}},snow:{n:'Snowboard',h:'The snowboard day',m:['boarder']},ski:{n:'Ski',h:'The ski day',m:['skier','skis']}},one=(sp,n)=>(SP[sp].one||'ride')+(n===1?'':'s');
const ICO={moto:'<svg class="i" viewBox="0 0 24 24"><circle cx="5" cy="16.500" r="3.500"/><circle cx="19" cy="16.500" r="3.500"/><path d="M5 16.500 8.500 12h6l2 4.500h-7M14.500 12 13 9.500H8.500L5.500 10M19 16.500 16 7h-2.500M16 9l2.500-1"/></svg>',scoot:'<svg class="i" viewBox="0 0 24 24"><circle cx="5.500" cy="18.500" r="2.300"/><circle cx="18.500" cy="18.500" r="2.300"/><path d="M7.800 18.500h6.700c0-2.500 1.500-4 3-4.500L15.500 4H12"/></svg>',skate:'<svg class="i" viewBox="0 0 24 24"><circle cx="13.500" cy="3.900" r="1.900"/><path d="M12.500 8 9.500 12l3.500 2.500-1 3.500M9.500 12 7 14.500l.5 3.500M12.500 8l3 2.500 2.500-.5M12.500 8 9 7.500 7 9.500M3 18.500c1 .8 2 .8 3 .8h12c1 0 2 0 3-.8"/><circle cx="7.500" cy="21.500" r=".9"/><circle cx="16.500" cy="21.500" r=".9"/></svg>',run:'<svg class="i" viewBox="0 0 24 24"><circle cx="15" cy="4" r="1.900"/><path d="M13 8.500 10.500 13l3.500 2.500-1 6M10.500 13 9 17l-5 .5M13 8.500 9 8l-2.500 3M13 8.500l2.500 3.500 3.500-.5"/></svg>',ski:'<svg class="i" viewBox="0 0 24 24"><circle cx="15.500" cy="4.200" r="1.900"/><path d="M13.500 8.500 9.500 11l3.500 3-2 4M13.500 8.500l1.500 3.500 4-.5M19 11.500 16.500 19M3 15l16 6.500c1 .4 2 .2 2.700-.6"/></svg>',snow:'<svg class="i" viewBox="0 0 24 24"><path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M12 6l-2.5-2M12 6l2.5-2M12 18l-2.5 2M12 18l2.5 2"/></svg>',foot:'<svg class="i" viewBox="0 0 24 24"><circle cx="12.500" cy="4" r="1.900"/><path d="M12 8.500 10.500 14l3.200 2.800L14.500 22M10.500 14 9.300 18 6.500 21.500M12 8.500l2.200 3 3 1M8.800 7.500 7.300 12.500M12 8.500 8.800 7.500M18.500 10.500V22"/></svg>',bike:'<svg class="i" viewBox="0 0 24 24"><circle cx="5.5" cy="16.5" r="3.8"/><circle cx="18.5" cy="16.5" r="3.8"/><path d="M5.5 16.5 9 9h7l2.5 7.5M9 9l3.5 7.5L16 9M9 9 8 6.5H6.2M16 9l-.8-3H18"/></svg>'};
function draw(now,dt){size();const c=R.cfg;
 const w0=S.w;if(S.play){S.w+=dt*S.rate*(film?film.ease:shotT>now?.3:1)*(Fg.onL&&(S.cam==='cls'||S.cam==='drn')?.5:1);if(S.w>=R.W){S.w=R.W;film?S.play=false:setPlay(false)}}if(!film)passing(w0,now);
 S.snow=mix(S.snow,S.snowT,1-Math.exp(-dt*2.2));for(let i=0;i<3;i++)S.mode[i]=mix(S.mode[i],i===S.modeT?1:0,1-Math.exp(-dt*5));
 const p=pose(S.w),d=camera(p,dt),lv=WD&&WD.live();
 let want=sunAt(S.sunH==null?c.t0+p.t*1000:c.day+S.sunH*36e5);const sk=1-Math.exp(-dt*3);sun=sun.map((a,i)=>mix(a,want[i],Math.abs(a-want[i])<.0008?1:sk));const l=Math.hypot(...sun);sun=sun.map(a=>a/l);weather(p,dt);frameLight();
 bake();hud(p,now);
 const portrait=VH>VW,fv=(portrait?.86:.72)*(S.cam==='cls'?1.22:S.cam==='drn'?1.08:1),near=clamp(Math.min((cam[1]-ground(cam[0],cam[2]))*.12,d*.10),lv?.35:4,200);C.fov=mix(C.fov||fv,fv,1-Math.exp(-dt*4));const fov=C.fov,pr=M4.persp(fov,W/H,near,Math.max(70000,(A.EO||0)*1.2));
 // lift the subject above the dock
 if(film){rects=[];rects.hud=NONE;C.px=film.px||0;C.py=film.py}else{if(now<uiUntil||rectAt!==1){rects=A.glass.map(e=>({e,r:e.getBoundingClientRect(),big:e.classList.contains('sheet')})).filter(a=>(!a.big||getComputedStyle(a.e).visibility==='visible')&&a.r.width>2&&a.r.left<VW&&a.r.top<VH&&a.r.right>0);rects.hud=$('hud').getBoundingClientRect();rectAt=now<uiUntil?0:1}
  const dk=$(R.area?'abar':'dock'),dr=rects.find(a=>a.e===dk)?.r,pn=rects.find(a=>a.big)?.r,cp=pn&&!(VW>VH),top=portrait?rects.hud.bottom*.8:50,bot=cp?pn.top:dr?dr.top:VH,rt=pn&&VW>VH?pn.left:side?VW-64:VW,k=C.px==null?1:1-Math.exp(-dt*5);C.px=mix(C.px||0,1-((portrait?0:Math.min(rects.hud.right,250)*.72)+rt)/VW,k);C.py=mix(C.py||0,cp?1-(Math.max(bot,120)/VH):1-(top+bot)/VH,k)}
 pr[8]=C.px;pr[9]=-C.py;const rl=C.roll||0,vw=M4.look(cam,tgt),vp=M4.mul(pr,Math.abs(rl)>.0005?M4.mul([Math.cos(rl),Math.sin(rl),0,0,-Math.sin(rl),Math.cos(rl),0,0,0,0,1,0,0,0,0,1],vw):vw);
 let ws=null;if(lv){figure(p,dt);const fc=[[p.x,p.z,phone?1700:2700]];if(S.play)for(const k of[8,20,40]){const q=at(R,S.w+S.rate*k);fc.push([q.x,q.z,phone?420:800])}if(d<2500)fc.push([cam[0],cam[2],600]);WD.update({cam,vp,fov,H,focus:fc,now,q:A.q||1,rush:A.rush});const near_=S.cam==='cls'||S.cam==='drn'||d<400;
  ws={sun,cam,vp,now,pxk:H/(2*Math.tan(fov/2)),time:now/1000,at:cam,snow:S.snow,mode:S.mode,wh:R.snow?1:0,hr:A.hr,shade:1,exp:(C.exp||1)*Wx.ex,wx:Wx.u,fall:Wx.on&&S.modeT===0?Wx.fall:null,q:mix(.55,1,clamp((scale-.55)/.45,0,1)),see:S.cam!=='exp'||d<160?[p.x,(p.lift?p.y:ride(p.x,p.z))+1,p.z,d]:null,grass:Fg.d<34?[p.x,p.z]:null,fig:Fg.n,w:W,h:H,lifts:A.lf&&A.lf.any?A.lf:null,asp:H/W,dist:d,base:[{E:A.EI,nor:A.in.nor,sh:A.shI.t,alb:A.ai},{E:A.EO,nor:A.out.nor,sh:A.shO.t,alb:A.ao}]};if(ws.lifts){A.lf.ride(p.L||null,p.ls||0);A.lf.step(ws,S.play?dt*clamp(S.rate,1,6):0)}WD.shadows(ws,near_?[p.x,ground(p.x,p.z),p.z]:tgt,near_?clamp(d*3.2,48,700):clamp(d*.5,300,1600));if(!WD.quiet)wake(300);if(WD.moved&&WD.moved!==A.mv){A.mv=WD.moved;A.todo=2}if(A.todo||S.play){const n=A.todo?phone?1800:4000:400;if(R.area){const s=R.area.st;R.area.d=((R.area.d||0)+1)%s.length;for(let i=0;i<3;i++)drape(s[(R.area.d+i)%s.length],n,.5);if(R.area.d===0&&A.todo)A.todo--}else if(drape(R.st,n,.12)&&A.todo)A.todo--;drape(A.pis,n>>1,.3)}}
 gl.bindFramebuffer(gl.FRAMEBUFFER,ms.f);gl.viewport(0,0,W,H);gl.disable(gl.BLEND);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);
 gl.enable(gl.DEPTH_TEST);
 if(lv){WD.rider(ws);if(ws.lifts)A.lf.draw(ws);WD.objects(ws);WD.terrain(ws);gl.depthFunc(gl.LEQUAL);common(A.pSky);gl.uniformMatrix4fv(A.pSky.u.uIV,false,M4.inv(vp));tri();gl.depthFunc(gl.LESS);if(ws.lifts){gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);gl.depthMask(false);A.lf.cables(ws);A.lf.draw(ws,false,true);gl.depthMask(true);gl.disable(gl.BLEND)}}else{gl.disable(gl.DEPTH_TEST);common(A.pSky);gl.uniformMatrix4fv(A.pSky.u.uIV,false,M4.inv(vp));tri();gl.enable(gl.DEPTH_TEST);const q=A.pT;common(q);gl.uniformMatrix4fv(q.u.uVP,false,vp);gl.uniform1f(q.u.uSnow,S.snow);gl.uniform3fv(q.u.uMode,S.mode);gl.uniform1f(q.u.uIsl,A.isl?1:0);gl.uniform1f(q.u.uWh,R.snow?1:0);gl.uniform1f(q.u.uAut,A.dec?R.cfg.fall:0);gl.uniform1f(q.u.uEO,A.out?A.EO:A.EI);gl.uniform2fv(q.u.uHr,A.hr);bind(q.u.uAo,4,A.ao||A.shO.t);for(const[s,a,sh,cut]of A.out?[[A.in,A.ai,A.shI,0],[A.out,A.ao,A.shO,A.EI/2-A.EO/384*1.4]]:[[A.in,A.shO.t,A.shI,0]]){bind(q.u.uG,0,s.g);bind(q.u.uAlb,1,a);bind(q.u.uNor,2,s.nor);bind(q.u.uSh,3,sh.t);gl.uniform1i(q.u.uN,s.N);gl.uniform1f(q.u.uE,s.E);gl.uniform1f(q.u.uCut,cut);gl.bindVertexArray(s.vao);let o0=-1,n0=0;for(const t of s.tiles){if(!inView(vp,t.c,t.r))continue;if(o0>=0&&o0+n0*4===t.o)n0+=t.n;else{if(n0)gl.drawElements(gl.TRIANGLES,n0,gl.UNSIGNED_INT,o0);o0=t.o;n0=t.n}}if(n0)gl.drawElements(gl.TRIANGLES,n0,gl.UNSIGNED_INT,o0)}}
 if(S.modeT===0&&A.trees){const q=A.pTr;common(q);gl.uniform1f(q.u.uEI,A.EI);gl.uniform1f(q.u.uDec,A.dec?1:0);gl.uniform1f(q.u.uFall,R.cfg.fall);gl.uniformMatrix4fv(q.u.uVP,false,vp);gl.uniform1f(q.u.uSnow,S.snow);bind(q.u.uSh,0,A.shI.t);gl.bindVertexArray(A.trees.vao);gl.bindBuffer(gl.ARRAY_BUFFER,A.trees.b);for(const t of A.trees.list){if(Math.hypot(t.c[0]-cam[0],t.c[1]-cam[1],t.c[2]-cam[2])-t.r>5200||!inView(vp,t.c,t.r))continue;gl.vertexAttribPointer(4,4,gl.FLOAT,false,0,t.o);gl.drawArraysInstanced(gl.TRIANGLES,0,A.trees.v,t.n)}}
 gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);gl.depthMask(false);const px=Math.tan(fov/2)*2/VH;
 if(S.pis&&A.pis&&!(film&&S.cam!=='exp')){const q=A.pP;common(q);gl.uniformMatrix4fv(q.u.uVP,false,vp);gl.uniform3f(q.u.uQ,0,0,0);gl.uniform1f(q.u.uCap,1);gl.uniform1f(q.u.uNear,near);gl.uniform1f(q.u.uW,5);gl.uniform1f(q.u.uPx,px*1.3);gl.uniform1f(q.u.uLean,0);gl.uniform1f(q.u.uWall,0);gl.uniform1f(q.u.uLift,0);gl.uniform4fv(q.u.uCol,[.07,.38,.95,.42, .87,.10,.14,.36, .05,.05,.07,.45, .1,.12,.18,.8, .95,.45,.05,.55]);gl.bindVertexArray(A.pis.vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,A.pis.n)}
 {const q=A.pR;common(q);gl.uniformMatrix4fv(q.u.uVP,false,vp);gl.uniform3f(q.u.uQ,S.metric===0,S.metric===1,S.metric===2);gl.uniform1f(q.u.uNow,S.w);gl.uniform1f(q.u.uFade,S.rate*4);gl.uniform1f(q.u.uNear,near);const lw=lv?mix(.085,c.w,sst(20,500,d)):c.w,tall=lv?sst(260,1500,d):1;gl.uniform1f(q.u.uLean,0);if(R.area)drawArea(q,c,px,lv);else if(S.line){gl.bindVertexArray(R.st.vao);
  if(S.wall&&tall>.02){gl.uniform1f(q.u.uWall,c.wall*clamp(d/3400,.07,1)*tall);gl.drawArrays(gl.TRIANGLE_STRIP,0,R.st.n)}
  gl.uniform1f(q.u.uWall,0);gl.uniform1f(q.u.uLift,lv?.06+.7*tall:.8);gl.uniform1f(q.u.uW,lw);gl.uniform1f(q.u.uPx,px*3.3);gl.uniform1f(q.u.uPass,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,R.st.n);
  gl.blendFunc(gl.ONE,gl.ONE);gl.uniform1f(q.u.uPass,1);gl.uniform1f(q.u.uLean,0);gl.uniform1f(q.u.uW,lw*(lv?mix(2.6,2.2,sst(20,200,d)):2.2));gl.uniform1f(q.u.uPx,px*9);gl.drawArrays(gl.TRIANGLE_STRIP,0,R.st.n)}}
 {gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);if(lv){gl.depthMask(false);WD.fall(ws);}if(lv)WD.spray(ws,Fg.sp||[],S.play?dt*Math.min(2,Math.max(1,S.rate/2)):0);const q=A.pD;common(q);gl.uniform1f(q.u.uNear,near);const da=R.area?0:lv&&Fg.n?sst(120,260,Fg.d):1;gl.uniformMatrix4fv(q.u.uVP,false,vp);const spot=(p)=>gl.uniform3f(q.u.uP,p.x,p.lift?Math.max(p.y,ground(p.x,p.z)+4):ride(p.x,p.z)+(lv?1:4),p.z);gl.bindVertexArray(A.nil);const me=R.segs[p.s];if(S.gho&&me.lap?.length>1){gl.disable(gl.DEPTH_TEST);const e=15;gl.uniform2f(q.u.uS,e/VW*2,e/VH*2);gl.uniform1f(q.u.uM,-1);gl.uniform1f(q.u.uA,.85);for(const o of me.lap){const tt=o.t0+p.t-me.t0;if(o===me||tt>o.t1||tt<o.t0)continue;spot(at(R,wAt(R,tt)));gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}}if(da>.01){spot(p);const r=27;gl.uniform2f(q.u.uS,r/VW*2,r/VH*2);gl.uniform1f(q.u.uM,p.lift?0:metric(p.i));gl.bindVertexArray(A.nil);gl.disable(gl.DEPTH_TEST);gl.uniform1f(q.u.uA,.35*da);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.enable(gl.DEPTH_TEST);gl.uniform1f(q.u.uA,da);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}}
 gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
 gl.bindFramebuffer(gl.READ_FRAMEBUFFER,ms.f);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,sc.f);gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT]);
 {const q=A.pB,ps=(src,dst,x,y)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,dst.f);gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.COLOR_ATTACHMENT0]);gl.viewport(0,0,dst.w,dst.h);bind(q.u.uT,0,src.t);gl.uniform2f(q.u.uD,x,y);tri()};gl.useProgram(q.p);ps(sc,b1,1.4/W,1.4/H);ps(b1,b2,1/b1.w,0);ps(b2,b1,0,1/b1.h);ps(b1,b3,.7/b1.w,.7/b1.h);for(let i=0;i<2;i++){const k=1+i*1.1;ps(b3,b4,k/b3.w,0);ps(b4,b3,0,k/b3.h)}}
 {const q=A.pG,g=[],h=[];for(const{e,r,big}of rects.slice(0,7)){const k=W/VW;g.push(r.left*k,r.top*k,r.width*k,r.height*k);h.push(Math.min(big||e.id==='dock'||e.id==='abar'?32:28,r.height/2,r.width/2)*k,big?1:.8,A.dark?(big?.62:.46):(big?.66:.5),0)}
  const n=g.length/4,gr=g.slice();while(g.length<28){g.push(0,0,0,0);h.push(0,0,0,0)}
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);common(q);bind(q.u.uT,0,sc.t);bind(q.u.uB,1,b1.t);bind(q.u.uB2,2,b3.t);gl.uniform2f(q.u.uR,W,H);gl.uniform4fv(q.u.uG,g);gl.uniform4fv(q.u.uH,h);gl.uniform1i(q.u.uC,n);gl.uniform1f(q.u.uDark,A.dark?1:0);gl.uniform1f(q.u.uDpr,W/VW);
  const f=[tgt[0]-cam[0],tgt[2]-cam[2]],fl=Math.hypot(...f)||1,sx=(-sun[0]*f[1]+sun[2]*f[0])/fl;const lx=sx,ly=-Math.max(.35,sun[1]),ll=Math.hypot(lx,ly);gl.uniform2f(q.u.uL,lx/ll,ly/ll);
  // the plain picture first, then each panel with its halo; every pixel gets the same value as in one pass
  gl.uniform1i(q.u.uC,0);tri();if(n){gl.uniform1i(q.u.uC,n);gl.enable(gl.SCISSOR_TEST);const m=41*W/VW;for(let i=0;i<n;i++){const x=Math.max(0,Math.floor(gr[i*4]-m)),y=Math.max(0,Math.floor(H-gr[i*4+1]-gr[i*4+3]-m)),x1=Math.min(W,Math.ceil(gr[i*4]+gr[i*4+2]+m)),y1=Math.min(H,Math.ceil(H-gr[i*4+1]+m));if(x1>x&&y1>y){gl.scissor(x,y,x1-x,y1-y);tri()}}gl.disable(gl.SCISSOR_TEST)}}
 names(vp);pins(vp);if(!film)edge(now)}

// the colour at the screen's edge tints the browser bar; it is asked for now and read a few frames later, so nothing waits
let edgeB=null,edgeQ=null;
function edge(now){if(edgeQ){const st=gl.clientWaitSync(edgeQ,0,0);if(st===gl.TIMEOUT_EXPIRED)return;gl.deleteSync(edgeQ);edgeQ=null;const q=new Uint8Array(4);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,edgeB);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,q);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);const L=.3*q[0]+.6*q[1]+.1*q[2],k=Math.min(.82,105/Math.max(L,1)),c=`rgb(${[0,1,2].map(i=>Math.round(q[i]*k)).join()})`;$('tc')?.setAttribute('content',c);document.documentElement.style.backgroundColor=c;return}
 if(busy||edgeT&&now-edgeT<6000)return;edgeT=now;if(!edgeB){edgeB=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,edgeB);gl.bufferData(gl.PIXEL_PACK_BUFFER,4,gl.STREAM_READ)}gl.bindFramebuffer(gl.FRAMEBUFFER,b3.f);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,edgeB);gl.readPixels(b3.w-2,side?b3.h>>1:b3.h-2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,0);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);edgeQ=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);wake(300)}

/* ---------- start ---------- */
const theme=()=>{const t=document.documentElement.dataset.theme;const d=t?t==='dark':matchMedia('(prefers-color-scheme:dark)').matches;if(d!==A.dark){A.dark=d;if(R)drawProf()}};
new MutationObserver(theme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});matchMedia('(prefers-color-scheme:dark)').addEventListener('change',theme);theme();
let last=0,edgeT=0;
// resolution steps down only if that really helps, so Low Power Mode's 30 fps cap does not blur the picture
const pace={t:[],prev:0,from:1,hold:0};
function tune(ms,now){const p=pace;if(ms>200){p.t.length=0;return}p.t.push(ms);if(p.t.length<40)return;const m=p.t.sort((a,b)=>a-b)[20];p.t.length=0;if(p.prev){if(m>p.prev*.88){scale=p.from;p.hold=now+45000}p.prev=0;return}if(now<p.hold)return;if(m>20.5&&scale>.6){p.prev=m;p.from=scale;scale=Math.max(.55,scale-.15)}else if(m<17.5&&scale<1&&now>p.hold){scale=Math.min(1,scale+.1);p.hold=now+20000}}
let pc=[0,0,0],still=0,frames=0;
function loop(now){if(!self.__hold)requestAnimationFrame(loop);if(busy||!R){last=now;return}
 if(!S.play&&!pts.size&&now>awake&&still>4){last=now;return}
 const ms=now-last;last=now;draw(now,Math.min(ms/1000,.05));frames++;still=Math.hypot(cam[0]-pc[0],cam[1]-pc[1],cam[2]-pc[2])<.05?still+1:0;pc=[...cam];tune(ms,now)}
const cvsOf=(c,n)=>{const g=Object.assign(document.createElement('canvas'),{width:n,height:n}).getContext('2d',{willReadFrequently:true});g.drawImage(c,0,0,n,n);return g.getImageData(0,0,n,n).data};
const im=i=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,i);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_2D);const e=gl.getExtension('EXT_texture_filter_anisotropic');if(e)gl.texParameterf(gl.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8);return t};
const nap=()=>new Promise(r=>setTimeout(r,20)),NI=phone?512:768,minmax=h=>{let a=1e9,b=-1e9;for(const v of h){if(v<a)a=v;if(v>b)b=v}return[a,b]};
function dropScene(){dropPhotos();for(const s of[A.in,A.out])if(s){gl.deleteTexture(s.g);gl.deleteTexture(s.nor);gl.deleteTexture(s.hl);gl.deleteVertexArray(s.vao)}for(const t of[A.ai,A.ao])if(t)gl.deleteTexture(t);for(const v of[A.pis,A.trees,R&&R.st,...(R?.area?.st||[])])if(v){gl.deleteVertexArray(v.vao);v.b&&v.p&&gl.deleteBuffer(v.b)};if(A.trees)gl.deleteBuffer(A.trees.b);A.in=A.out=A.ai=A.ao=A.pis=A.trees=null;WD&&WD.close();if(A.lf)A.lf.clear();$('names').textContent='';A.nm=[]}
// downhill runs from the map, in metres around the start: the streams that cut them are bridged with snow
const pisteLines=(T,osm)=>T.snow?(osm?.P||[]).filter(p=>p.g.length>1).map(p=>p.g.flatMap(q=>T.proj(q[0],q[1]))):[];
function overlay(sc,T,osm){if(WD&&WD.live()&&sc.lay++)WD.pistes(pisteLines(T,osm));if(A.pis){gl.deleteVertexArray(A.pis.vao);A.pis=null}$('names').textContent='';
 const lv={n:0,e:0,i:1,a:2,x:2,f:4,'-':1};if(T.snow&&(T.pis?.length||T.lif?.length)){const kn=(x,z)=>{if(!A.isl)return 1;const g=sc.hi,i=((x/A.EI+.5)*g.n)|0,j=((z/A.EI+.5)*g.n)|0;return i>=0&&j>=0&&i<g.n&&j<g.n&&g.f[j*g.n+i]>.45},part=(p,o)=>{const out=[];let c=[];for(const a of p){if(kn(a[0],a[1]))c.push(a);else{if(c.length>1)out.push({...o,p:c});c=[]}}if(c.length>1)out.push({...o,p:c});return out};const all=[...T.pis.flatMap(p=>part(dens(p.p,14),{t:lv[p.d]??1})),...(sc.world?[]:T.lif).flatMap(l=>part(dens(l.p,40).map(a=>[a[0],a[1],ground(a[0],a[1])+10]),{t:3,k:1}))];if(all.length)A.pis=strip(all)}
 const far=A.isl?T.ext/2+500:A.EO*.45,N=(osm?.N||[]).map(([n,la,lo,h,pk])=>{const[x,z]=T.proj(la,lo);return{n,x,z,h,pk,d:Math.hypot(x,z)}}).filter(o=>Math.max(Math.abs(o.x),Math.abs(o.z))<far).filter(o=>!A.isl||T.x.some((v,i)=>i%25===0&&Math.hypot(v-o.x,T.z[i]-o.z)<420));
 const pks=N.filter(o=>o.pk).sort((a,b)=>b.h/(1+b.d/14000)-a.h/(1+a.d/14000)).slice(0,18),pl=N.filter(o=>!o.pk).sort((a,b)=>a.d-b.d).slice(0,16);
 const own=sc.world?Sights.near(T.la0,T.lo0,A.EI/222640,A.EI/150000).filter(s=>s.n).map(s=>{const q=Sights.place(s,T.proj,ground),e=document.createElement('span');e.textContent=s.n;if(s.k){e.className='two';const k=document.createElement('small');k.textContent=$t(Sights.KIND[s.k]);e.append(document.createElement('br'),k)}$('names').append(e);return{p:[q.x,q.y+s.h,q.z],far:s.k?1700:3600,two:s.k,e,w:e.offsetWidth}}):[];
 A.nm=own;A.nm=[...pks,...pl].filter(o=>!own.some(s=>Math.hypot(s.p[0]-o.x,s.p[2]-o.z)<60)).map(({n,x,z,h,pk})=>{const e=document.createElement('span');e.textContent=n;if(pk){e.className='pk';const s=document.createElement('small');s.textContent=Math.round(h||ground(x,z))+' m';e.append(document.createElement('br'),s)}$('names').append(e);return{p:[x,ground(x,z)+(pk?25:15),z],pk,e,w:e.offsetWidth}});A.nm=[...own,...A.nm]}
// a scene is heights + imagery around the ride: baked files, live tiles, or the rider's own altimeter
function raise(sc,T,osm){A.EI=sc.EI;A.EO=sc.EO;A.isl=!!sc.isl;A.cred=sc.cred;A.la=T.la0;A.lo=T.lo0;const mm=minmax(sc.hi.h);
 if(sc.ho){const big=!sc.world;A.out=surface(sc.ho,A.EO,big?384:128,(x,z)=>bil(sc.ho,A.EO,x,z));A.top=minmax(sc.ho.h)[1]+50;A.hr=[mm[0],Math.max(mm[1],mm[0]+900)];const e0=A.EI/2-A.EI*.02,e1=A.EI/2-A.EI*.002;const bh=(x,z)=>{const e=Math.max(Math.abs(x),Math.abs(z));if(e>=e1)return bil(sc.ho,A.EO,x,z);const k=sst(e0,e1,e);return k?mix(bil(sc.hi,A.EI,x,z),bil(sc.ho,A.EO,x,z),k):bil(sc.hi,A.EI,x,z)};A.in=surface(sc.hi,A.EI,big?NI:256,bh);if(!big){const g=cvsOf(sc.ai,256),g2=cvsOf(sc.ao,256),mean=(x0,z0,L)=>{const inn=Math.max(Math.abs(x0),Math.abs(z0),Math.abs(x0+L),Math.abs(z0+L))<A.EI/2,d=inn?g:g2,E=inn?A.EI:A.EO,o=[0,0,0],px=v=>clamp((v/E+.5)*256|0,0,255);let c=0;for(let j=px(z0);j<=px(z0+L);j++)for(let i=px(x0);i<=px(x0+L);i++){for(let k=0;k<3;k++)o[k]+=d[(j*256+i)*4+k];c++}return o.map(v=>v/c)};const tr=[];for(let i=0;i<T.n;i++){if(T.brk[i]||(i&&T.segs[T.s[i]].k==='L'))tr.push(1e9,1e9);else tr.push(T.x[i],T.z[i])}WD.open({day:sc.se.day,kit:sc.se.kit,u0:T.u0,v0:T.v0,S:T.S,la:T.la0,lo:T.lo0,EI:A.EI,EO:A.EO,baseH:bh,mean,snow:T.snow,track:new Float32Array(tr),vec:sc.world,bare:sc.bare,pis:pisteLines(T,osm),start:[T.x[0],T.z[0]],free:Sights.near(T.la0,T.lo0,.3,.4).flatMap(s=>Sights.clear(s,T.proj)),aisle:Lifts.known.filter(l=>Math.abs(l.g[0][0]-T.la0)<.3&&Math.abs(l.g[0][1]-T.lo0)<.4).map(l=>l.g.map(p=>T.proj(p[0],p[1])))});A.mv=0;A.todo=2}A.ai=im(sc.ai);A.ao=im(sc.ao);if(!sc.keep)for(const c of[sc.ai,sc.ao])if(c.getContext)c.width=c.height=1;sc.ai=sc.ao=null}
 else{A.hr=T.snow?mm:[mm[0]-30,mm[1]+(mm[1]-mm[0])*.55];A.top=mm[1]+50;A.in=surface(sc.hi,A.EI,NI,(x,z)=>bil(sc.hi,A.EI,x,z))}
 if(sc.ho){const EI=A.EI,occ={far:new Uint8Array(65536),near:new Set()},cw=Math.max(3,Math.round(330/(EI/256)));const mark=(x,z,f)=>{for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)occ.near.add((((x+a*11)/16)|0)+'_'+(((z+b*11)/16)|0));if(f){const i=(x/EI+.5)*256|0,j=(z/EI+.5)*256|0;for(let a=-cw;a<=cw;a++)for(let b=-cw;b<=cw;b++)if(i+a>=0&&i+a<256&&j+b>=0&&j+b<256)occ.far[(j+b)*256+i+a]=1}};let q=1e9,m=0;for(let i=0;i<T.n;i++){const d=Math.hypot(T.x[i]-(T.x[m]),T.z[i]-T.z[m]);if(i===0||d>9){mark(T.x[i],T.z[i],1);m=i}}(T.pis||[]).forEach(p=>dens(p.p,12).forEach(a=>mark(a[0],a[1],0)));A.trees=sc.world?null:forest(sc.hi,occ);A.dec=mm[0]<500&&mm[1]<1100}
 sc.lay=0;overlay(sc,T,osm)}
// the time of year: day of the northern year, how late spring comes at this latitude, the usual snow line and how brown the lowland woods are
const sms=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
function season(t,la){const d=new Date(t);let n=(d-new Date(d.getFullYear(),0,1))/864e5;if(la<0)n=(n+182.6)%365;const L=clamp((Math.abs(la)-47)*2.4,-45,45),K=[900,900,1250,1750,2300,2800,3150,3250,3000,2500,1700,1100],m=(n/30.4375+11.5)%12,i=m|0,line=mix(K[i],K[(i+1)%12],m-i)+(47-Math.abs(la))*110;return{n,day:[n,L],line:Math.max(0,line),la:Math.abs(la),fall:Math.max(sms(266,296,n+L),1-sms(94,124,n-L))}}
// 0 bare legs, 1 leg warmers and full gloves, 2 winter kit: from the usual temperature for the date, hour, height and latitude
function kit(se,T,t0){const h=T.e.reduce((a,b)=>a+b,0)/T.e.length,hr=new Date(t0+T.t[T.t.length>>1]*1000).getHours(),c=10.5-(se.la-47)*.75-10.5*Math.cos((se.n-20)/365*6.2832)-(h-300)*.0062+3.2*Math.cos((hr-15)/24*6.2832);return c<8.5?2:c<14?1:0}
const midnight=t=>new Date(t).setHours(0,0,0,0),day=t=>new Date(t).toLocaleDateString(Lang.locale,{day:'numeric',month:'short',year:'numeric'});
let busy=false,cur=null;
const worldOn=()=>!/[?&]classic/.test(location.search)&&(WD=WD||World(gl,{V,F,prog,tex,bind,M4,clamp,mix,phone,wake,inView:(m,c,r)=>inView(m,c,r)})).usable();
const full=async it=>it.raw.t?it.raw:Core.store.full(it.id);
// writes a ride and keeps only its summary in memory
const save=(it,raw)=>{if(!it.own)return;Core.store.put({id:it.id,raw}).then(()=>{it.raw=Core.store.meta(raw)}).catch(()=>{})};
// the squares around the start are asked for while the wide view is still being put together, so they are at hand when the ground wants them
function ahead(T){let v=null;try{v=localStorage.getItem('ridgeline-vec')}catch(e){}const u=T.x[0]/T.S+T.u0,w=T.z[0]/T.S+T.v0,L=new Set(),sq=(z,r,f)=>{const N=2**z,k=r/T.S*N;for(let y=Math.floor(w*N-k);y<=Math.floor(w*N+k);y++)for(let x=Math.floor(u*N-k);x<=Math.floor(u*N+k);x++)L.add(f(z,x,y))};
 if(v)sq(14,380,(z,x,y)=>Geo.url(v,z,x,y));if(!Geo.inHu(T.la0,T.lo0))for(const z of[12,14])sq(z,z===14?380:60,Geo.DEM);const a=Geo.airAt(T.la0,T.lo0)[0];if(a)sq(16,380,(z,x,y)=>Geo.url(a.u,z,x,y));for(const q of L)fetch(q).then(r=>r.ok&&r.arrayBuffer()).catch(()=>{})}
const hrMax=()=>{try{return+localStorage.getItem('ridgeline-hr')||0}catch(e){return 0}};
async function open_(it,area){if(busy)return;area=area?.box?area:null;stopReel();busy=true;let late=null;const ld=$('load');ld.classList.remove('off');$('hello').hidden=true;$('prog').hidden=false;say(.01,$t('Opening {n}',{n:area?area.name:it.title}));await nap();
 try{{const raw=await full(it),T=Core.process(raw,area?.box);let osm=area?null:raw.osm,sc=null;if(!area&&worldOn()){WD.fetchModels(SP[T.sport].m);if(!it.noLive)ahead(T)}const ask=(osm&&(osm.v>1||!T.snow))||it.noLive?null:Core.osmFetch(T,Core.extent(T)).catch(e=>{console.info(e.message);return null});
   if(!it.noLive)try{const vt=worldOn()?fetch('https://tiles.openfreemap.org/planet').then(r=>r.json()).then(j=>{try{localStorage.setItem('ridgeline-vec',j.tiles[0])}catch(e){}return j.tiles[0]}).catch(()=>{try{return localStorage.getItem('ridgeline-vec')}catch(e){}}):null;sc=await Core.live(T,say,!!vt);sc.world=vt&&(await vt||'x');if(sc.world){for(const a of Geo.airAt(T.la0,T.lo0).slice(0,1))sc.cred.push(a.n);sc.cred.push('OpenFreeMap © OpenMapTiles')}}catch(e){console.info('Map tiles are out of reach here, using the altimeter instead.',e.message)}
   if(ask&&sc){say(.93,'Finding pistes, lifts and names');osm=await Promise.race([ask,new Promise(r=>setTimeout(r,500,null))])||osm}const keep=o=>{if(area)return;raw.osm=o;save(it,raw)};if(osm&&osm!==raw.osm)keep(osm);T.osm=osm;T.l3=!!(sc&&sc.world&&(T.snow||T.rode)&&Lifts.near(T.la0,T.lo0,.045,.065,osm?.v>1?osm.L:[]).length);
   Core.name(T,osm);say(.96,sc?'Shaping the landscape':'Rebuilding the terrain from your altimeter');await nap();
   if(!sc){const EI=Math.max(3000,T.ext*2.3),n=phone?512:1024;sc={EI,EO:EI,hi:Core.altimeter(T,EI,n),isl:true,cred:$t('Your own altimeter')+(osm?' · © OpenStreetMap':'')}}else sc.cred=sc.cred.join(' · ')+(osm?' · © OpenStreetMap':'');
   dropScene();const se=season(raw.t0,T.la0);const mm=minmax(T.e);se.kit=kit(se,T,raw.t0);sc.se=se;raise(sc,T,osm);const wxp=area?Promise.resolve(null):raw.wx?Promise.resolve(raw.wx):it.noLive?Promise.resolve(null):Weather.get(T.la0,T.lo0,mm[0]*.6+mm[1]*.4,raw.t0,T.t[T.n-1]).then(w=>{if(w){raw.wx=w;save(it,raw)}return w}).catch(()=>null);const wx0=await Promise.race([wxp,new Promise(r=>setTimeout(r,350,null))]);const vm=T.segs.reduce((a,g)=>'LI'.includes(g.k)?a:Math.max(a,g.v),20);
   const an=area?null:Insight.analyse(T,raw,hrMax());if(an){raw.sum=Insight.digest(T,raw,an);save(it,raw)}
   R=build(T,{ttl:area?area.name:it.title,sub:area?area.sub:it.sub,h:SP[T.sport].h,t0:raw.t0,day:midnight(raw.t0),snow:T.foot?Math.min(4000,se.line):T.snow?clamp(se.line-300,Math.max(300,mm[0]-450),Math.max(300,mm[0]-60)):Math.min(4000,Math.max(se.line,mm[1]+260)),snowR:[Math.floor(Math.max(0,mm[0]-900)/100)*100,T.snow?Math.ceil((mm[1]+900)/100)*100:4000],rate:T.snow?10:20,vmax:vm*1.03,qmax:T.snow?34:T.foot?40:14,qn:T.snow?'Slope':'Gradient',qu:T.snow?'slope':'%',w:T.snow?1.5:T.foot?2:3.2,wall:T.snow?T.ext*.07:T.ext*.055,at:T.snow?.31:.6,metric:0,fall:se.fall});
   // names can take a while: show the mountain now and fill them in when they arrive
   R.an=an;R.raw=an&&{zo:raw.zo,x:raw.x,gid:raw.gid};if(area)await layArea(area,T,raw);
   late=()=>{$('wxl').hidden=true;if(area)return;if(wx0)return setWx(wx0,T,sc);const mine=R;wxp.then(w=>{if(R===mine)setWx(w,T,sc)})};
   lifts3d();if(ask&&!(osm&&osm.v>1)){const mine=R;ask.then(o=>{if(!o)return;keep(o);if(R!==mine||busy)return;Core.name(T,o);overlay(sc,T,o);R.osm=o;if(!area)R.an=Insight.analyse(T,raw,hrMax());lifts3d();if(!A.cred.includes('OpenStreetMap'))A.cred+=' · © OpenStreetMap';panel();hudT=0;wake()})}}
  cur=area?null:it;document.body.classList.remove('empty');document.body.classList.toggle('area',!!area);size();show(true);if(area)areaBar();setTab('phl');if(late)late();if(it&&!area)loadPhotos(it,R);keepPlace();if(!area&&pane&&auto&&!document.querySelector('.sheet.open'))sheet('bride',true);C.user=0;C.px=null;rectAt=0;edgeT=0;ui();setPlay(!calm&&!area);C.snap=1;A.rush=1;for(let i=0;i<6;i++){draw(performance.now(),.016);if(!WD||!WD.live())break}A.rush=0;ld.classList.add('off')}
 catch(e){console.error(e);say(0,String(e.message||e));setTimeout(()=>{if(R)ld.classList.add('off');else empty()},3500)}busy=false;last=performance.now()}
// nothing to replay yet: a welcome instead of a map
function empty(){stopReel();sheet(null,true);document.body.classList.remove('area');if(R)dropScene();R=cur=null;VW=innerWidth;VH=innerHeight;layout();document.body.classList.add('empty');$('load').classList.remove('off');$('prog').hidden=true;$('hello').hidden=false;listRides()}
const keepPlace=()=>{try{if(cur&&R)localStorage.setItem('ridgeline',JSON.stringify({id:cur.id}))}catch(e){}},place=()=>{try{return JSON.parse(localStorage.getItem('ridgeline'))||{}}catch(e){return{}}};
// the sport can be put right by hand: watches save many rides as "Other"
$('spk').onchange=async e=>{const it=cur,v=e.target.value;if(!it||busy)return;const raw=await full(it);raw.sp=v;raw.osm=null;delete raw.sum;if(it.own)await Core.store.put({id:it.id,raw}).catch(()=>{});it.raw=it.own?Core.store.meta(raw):raw;listRides();await open_(it)};
let rows=[],next=null,shown=[],asked=0;
const TRASH='<svg class="i" viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7M10.500 11v5M13.500 11v5"/></svg>',CLOUD='<svg class="i" viewBox="0 0 24 24"><path d="M7.500 17.500a4.200 4.200 0 0 1-.4-8.400 5.300 5.300 0 0 1 10.200 1.100 3.700 3.700 0 0 1-.3 7.300M12 11.500v8M9 16.800l3 3 3-3"/></svg>';
const when=r=>Date.parse(String(r.start).replace(' ','T').replace(/Z?$/,'Z'))||0,twin=r=>LIB.find(it=>it.raw.gid?it.raw.gid===r.id:Math.abs(it.raw.t0-when(r))<9e5);
// rides on this device and rides on Garmin are one list, newest first; a ride that is in both shows once
function listRides(){const own=new Map(LIB.map(it=>[it,{it,t:it.raw.t0}])),all=[...own.values()];for(const r of rows){const it=twin(r);if(it)own.get(it).r=r;else all.push({r,t:when(r)})}shown=all.sort((a,b)=>b.t-a.t);
 $('rlist').innerHTML=shown.map(({it,r,t},i)=>{const n=it?it.title:r.name,km=r?.km||it?.raw.km;return`<div class="rd"><button data-i="${i}" ${it&&it===cur?'aria-current="true"':''}><i>${ICO[it?it.kind:Core.kind(r.type)||'bike']}</i><b>${esc(n)}</b><small>${esc(t?day(t):'')}${km?' · '+esc($n(km,km%1?1:0))+' km':''}</small></button>${it?`<button class="del" data-d="${i}" aria-label="${esc($t('Remove {n} from this device',{n}))}">${TRASH}</button>`:`<span class="cl" title="${$t('On Garmin')}">${CLOUD}</span>`}</div>`}).join('');
 $('rnone').hidden=!!shown.length;$('bsea').hidden=!LIB.length;$('gmore').hidden=!(rows.length&&next!=null)}
$('rlist').onclick=e=>{const d=e.target.closest('[data-d]'),b=e.target.closest('[data-i]');
 if(d){if(d.dataset.sure==null){d.dataset.sure='';d.textContent=$t('Remove');setTimeout(()=>{if(d.isConnected){delete d.dataset.sure;d.innerHTML=TRASH}},3500);return}const it=shown[d.dataset.d].it;skip(it.raw.gid||shown[d.dataset.d].r?.id);LIB.splice(LIB.indexOf(it),1);Core.store.del(it.id).catch(()=>{});Photos.store.drop(it.id).catch(()=>{});if(LIB.length||it!==cur)listRides();else empty()}
 else if(b){const{it,r}=shown[b.dataset.i];if(it){if(over()||it!==cur)sheet(null,true);if(it!==cur)open_(it)}else{b.querySelector('small').textContent=$t('Fetching from Garmin');garmin(async()=>{await Garmin.unlock();await add(await fetchRide(r))})}}};
const entry=(raw,x={})=>({raw,title:raw.title||raw.n,sub:day(raw.t0),get kind(){const s=this.raw.sum;return this.raw.sp||s?.sp||Core.kind(this.raw.ty,this.raw.n)||(s?.foot?'foot':s?.snow?'snow':'bike')},...x});
async function take(files){const im=files.filter(f=>/^image\//.test(f.type)||/\.(jpe?g|heic|heif|png|webp|avif)$/i.test(f.name));if(im.length){files=files.filter(f=>!im.includes(f));if(cur)addPhotos(im)}for(const f of files){try{if(!/\.(gpx|tcx|fit|zip)$/i.test(f.name))throw Error('Please choose a GPX, TCX, FIT or ZIP file.');await add(await Core.read(await f.arrayBuffer(),f.name))}catch(e){if(!document.querySelector('#plist.open'))sheet('btop');$('gmsg').textContent=$e(e.message)}}}
// add a ride without opening it; a ride that is already here takes over what the new copy knows better
function stash(raw){const id=raw.t0+'-'+raw.t.length;let it=LIB.find(a=>a.id===id);if(!it){it=entry(raw,{id,own:true});LIB.unshift(it);navigator.storage?.persist?.().catch(()=>{})}else{const o=it.raw;for(const k of['gid','km','title','wx','sp'])if(raw[k]==null&&o[k]!=null)raw[k]=o[k];it.raw=raw}save(it,raw);return it}
async function add(raw){const it=stash(raw);sheet(null,true);await open_(it)}
const fetchRide=async r=>{const raw=await Core.read(await Garmin.file(r.id),r.name);raw.n=r.name;raw.gid=r.id;raw.km=r.km;if(raw.ty==='activity')raw.ty=r.type;return raw};
async function refetch(it){const m=it.raw,raw=await fetchRide({id:m.gid,name:m.n,km:m.km,type:m.ty});for(const k of['title','wx','sp'])if(m[k]!=null)raw[k]=m[k];const id=raw.t0+'-'+raw.t.length;if(id!==it.id){await Core.store.del(it.id);await Photos.store.move(it.id,id).catch(()=>{});it.id=id}it.raw=raw;save(it,raw)}
$('file').onchange=e=>{$('gmsg').textContent='';take([...e.target.files]);e.target.value=''};$('pick').onclick=()=>$('file').click();
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();take([...e.dataTransfer.files])});
if('serviceWorker'in navigator&&/\.github\.io$|^localhost$|^127\./.test(location.hostname))navigator.serviceWorker.register('sw.js').catch(()=>{});
$('inst').hidden=!(/iPhone|iPad/.test(navigator.userAgent)&&!navigator.standalone);
/* ---------- Garmin ---------- */
const note=t=>{$('gmsg').textContent=$e(t)};
function paint(){const c=Garmin.connected,u=c&&Garmin.unlocked;$('gopen').textContent=$('hg').textContent=$t(c?'Unlock Garmin rides':'Connect Garmin');$('gopen').hidden=u&&rows.length>0;$('gref').hidden=!(u&&rows.length);$('goff').hidden=!c;(c?$('foot'):$('acts')).prepend(...(c?[$('pick')]:[]));if(!c)$('acts').append($('pick'));if(Garmin.auto)$('gopen').hidden=true;autoPaint();listRides()}
/* ---------- automatic import ---------- */
// looks for new rides when the app opens or comes back, signed in with the device's own key
const Auto={on:false,last:0,said:''};
const mem=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem('ridgeline-'+k));localStorage.setItem('ridgeline-'+k,JSON.stringify(v))}catch(e){return null}};
if(mem('line')===0){S.line=0;lineUI()}
const skip=id=>{if(!id)return;const s=(mem('skip')||[]).filter(x=>x!==id);s.push(id);mem('skip',s.slice(-500))};
function autoPaint(){$('gauto').hidden=$('gautos').hidden=!Garmin.connected;$('gauto').setAttribute('aria-pressed',Garmin.auto);$('gautos').textContent=Auto.said||(Garmin.auto?(Auto.last?$t('Last checked at {t}',{t:new Date(Auto.last).toLocaleTimeString(Lang.locale,{hour:'2-digit',minute:'2-digit'})}):$t('New rides appear here each time you open Ridgeline.')):$t('Switch it on once with Face ID, and new rides appear here each time you open Ridgeline.'))}
let bnT;function banner(text,go){$('bnt').textContent=text;$('bn').classList.add('on');$('bng').hidden=!go;$('bng').onclick=()=>{$('bn').classList.remove('on');go()};clearTimeout(bnT);bnT=setTimeout(()=>$('bn').classList.remove('on'),12000)}
async function sync(force){if(!Garmin.auto||Auto.on||asked||Q.on||busy||navigator.onLine===false||!force&&Date.now()-Auto.last<9e5)return;Auto.on=true;Auto.said='';const got=[];let whole=true;
 try{await Garmin.quiet();const t0=Date.now(),seen=mem('seen'),since=Math.max(seen?seen-3*864e5:0,t0-30*864e5);let list=[],p=0;while(p!=null&&list.length<400){const j=await Garmin.list(p);list=list.concat(j.activities);p=j.next;if(j.activities.some(a=>when(a)<since))break}rows=list.length>=rows.length?list:rows;next=p;
  const no=new Set(mem('skip')||[]),todo=list.filter(a=>when(a)>=since&&!no.has(a.id)&&!twin(a)).reverse();let i=0;
  for(const r of todo){if(++i>40){whole=false;break}Auto.said=$t('Fetching ride {a} of {b}. Keep Ridgeline open.',{a:i,b:Math.min(40,todo.length)});autoPaint();try{got.push(stash(await fetchRide(r)))}catch(e){if(/unlock|pause|sign-in|refused|did not answer/i.test(e.message))throw e;if(/GPS track/.test(e.message))skip(r.id);else whole=false}await nextFrame(300)}
  if(whole)mem('seen',t0);Auto.last=t0;Auto.said=''}
 catch(e){Auto.said=/did not answer/.test(e.message)?'':$e(e.message);console.info('automatic import',e.message)}
 Auto.on=false;if(got.length){LIB.sort((x,y)=>y.raw.t0-x.raw.t0);const n=got.sort((x,y)=>y.raw.t0-x.raw.t0)[0];banner(got.length===1?$t('New ride: {n}, {d}',{n:n.title,d:n.sub}):$t('{c} new rides, latest {n}',{c:got.length,n:n.title}),()=>{sheet(null,true);open_(n)})}
 listRides();autoPaint();if(got.length&&!R&&!busy)await open_(got[0]);if(got.length)ready4(got.slice(0,3))}
// landscape, weather and names of the newest rides, fetched while there is a connection
async function ready4(its){for(const it of its){try{const raw=await full(it),T=Core.process(raw),mm=minmax(T.e);await Core.warm(raw);const[w,o]=await Promise.all([raw.wx||Weather.get(T.la0,T.lo0,mm[0]*.6+mm[1]*.4,raw.t0,T.t[T.n-1]).catch(()=>null),raw.osm||Core.osmFetch(T,Core.extent(T)).catch(()=>null)]);if(it===cur)continue;const now_=await full(it);if(w)now_.wx=w;if(o)now_.osm=o;save(it,now_)}catch(e){console.info('offline copy',e.message)}}}
$('gauto').onclick=()=>garmin(async()=>{Auto.said='';if(Garmin.auto)await Garmin.autoOff();else{await Garmin.autoOn();setTimeout(()=>sync(true),50)}autoPaint()});
addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(()=>sync(),1500)});addEventListener('online',()=>setTimeout(()=>sync(),3000));
async function garmin(f){if(asked)return;asked=1;while(Auto.on)await nextFrame(200);note();$('gopen').disabled=$('gref').disabled=true;try{await f()}catch(e){note(e.message);$('plist').querySelector('.body').scrollTop=0}asked=0;$('gopen').disabled=$('gref').disabled=false;paint()}
async function fetchList(more){note('Fetching your rides');const j=await Garmin.list(more?next:0);rows=more?rows.concat(j.activities):j.activities;next=j.next;note(rows.length?'':'No rides, hikes or snow days in your latest activities.')}
const setup=()=>{$('gform').hidden=!$('gform').hidden;if(!$('gform').hidden)$('gurl').focus({preventScroll:true})};
$('gopen').onclick=()=>{if(!Garmin.connected)return setup();garmin(async()=>{await Garmin.unlock();await fetchList()})};
$('gref').onclick=()=>garmin(async()=>{await Garmin.unlock();await fetchList()});$('gmore').onclick=()=>garmin(async()=>{await Garmin.unlock();await fetchList(true)});
$('gurl').onchange=()=>{try{Garmin.prepare(Garmin.clean($('gurl').value))}catch(e){}};
$('gform').onsubmit=e=>{e.preventDefault();garmin(async()=>{await Garmin.setup($('gurl').value,$('gcode').value);$('gcode').value='';$('gform').hidden=true;await fetchList()})};
$('goff').onclick=async()=>{await Garmin.forget();rows=[];next=null;Auto.said='';Auto.last=0;note('Disconnected on this device.');paint()};
$('btop').addEventListener('click',()=>{if(!$('gurl').value)$('gform').hidden=true;if(Garmin.connected&&!Garmin.auto&&!Garmin.unlocked)Garmin.prepare();paint();sync()});
/* ---------- highlight reel ---------- */
let reelId=0;const nextFrame=ms=>new Promise(r=>setTimeout(r,ms));
function stopReel(){if(!reelId||!document.body.classList.contains('reel'))return;reelId++;document.body.classList.remove('reel','cut');hideShot()}
async function playReel(from=0){if(!R?.an)return;stopReel();hideShot();const list=moments(R.an.best.length+Math.min(6,S.pho?(R.ph||[]).length:0)),me=++reelId,mine=R,B=document.body.classList,go=()=>me===reelId&&R===mine;sheet(null,true);B.add('reel');
 // the last picture stays while the next place loads, then melts into it
 const hold=()=>{const o=$('cutc');o.width=W>>1;o.height=H>>1;draw(performance.now(),0);o.getContext('2d').drawImage(cv,0,0,o.width,o.height);B.add('cut')};
 const show_=async h=>{hold();await nextFrame(30);if(!go())return;setPlay(false);setCam(h.cam);const lead=S.rate*(h.id==='high'?2:3);S.w=clamp(wAt(R,h.tp)-lead,0,R.W);hudT=0;C.snap=1;$('capn').textContent=h.n;$('capv').textContent=h.val;$('caps').textContent=h.sub;wake(3000);
  // let the ground sharpen before the cut opens
  for(let i=0;i<14&&go();i++){await nextFrame(120);if(i>3&&(!WD||!WD.live()||WD.quiet))break}if(!go())return;C.snap=1;B.remove('cut');setPlay(!calm);await nextFrame(6500)};
 for(let i=from;i<list.length&&go();i++)await show_(list[i]);
 if(go()){hold();await nextFrame(30);if(go()){setPlay(false);S.w=0;hudT=0;setCam('exp');orbit();C.dist=C.goal;await nextFrame(350);B.remove('cut','reel');reelId++}}}
$('reel').onclick=()=>playReel();$('capx').onclick=()=>{stopReel()};
for(const i of['dock','camr','btop','tools'])$(i).addEventListener('pointerdown',e=>{if(!e.target.closest('#cap'))stopReel()},true);
$('hls').onclick=e=>{const b=e.target.closest('.hl');if(!b)return;const h=R.an.best[b.dataset.i];jump(h.tp,h.cam)};
function jump(t,cam){stopReel();hideShot();setCam(cam);S.w=clamp(wAt(R,t)-S.rate*3,0,R.W);hudT=0;C.snap=1;setPlay(!calm);if(over())sheet(null,true)}
for(const b in tabs)$(b).onclick=()=>setTab(tabs[b]);

/* ---------- photos: adding, looking, moving ---------- */
const place4=t=>{const p=at(R,wAt(R,t)),g=R.segs[p.s];return g&&g.k!=='I'?g.n:''};
function strip4(){const L=R?.ph||[];$('phos').innerHTML=L.map((q,i)=>`<button data-p="${i}" aria-label="${esc($t('Photo at {t}',{t:clock(q.t)}))}"><img src="${q.url}" alt="" draggable="false"><small>${clock(q.t)}</small></button>`).join('');$('phos').hidden=!L.length;$('padd').textContent=$t(L.length?'Add more photos':'Add photos');$('tpho').hidden=!L.length}
$('phos').onclick=e=>{const b=e.target.closest('[data-p]');if(b)view(R.ph[b.dataset.p])};
$('padd').onclick=()=>$('pfile').click();$('pfile').onchange=e=>{addPhotos([...e.target.files]);e.target.value=''};
const pmsg=t=>{$('pmsg').textContent=t};let late4=[],phBusy=false;
async function addPhotos(files){if(!cur||!R||phBusy)return;phBusy=true;const mine=R,it=cur,T0=R.cfg.t0,got=[],bad=[];late4=[];$('panyway').hidden=true;navigator.storage?.persist?.().catch(()=>{});
 for(let i=0;i<files.length;i++){pmsg($t('Reading photo {a} of {b}',{a:i+1,b:files.length}));try{const f=await Photos.read(files[i]);got.push(f)}catch(e){bad.push(e);console.info(files[i].name,e.message)}if(R!==mine){phBusy=false;return}}
 const hour=[],out=[],none=[];let ok=0,full=false;
 const have=new Set(mine.ph.map(q=>q.o.ms+'|'+q.o.w+'x'+q.o.h+'|'+q.o.th.byteLength));
 const put=async(f,t,by)=>{const key=f.m.ms+'|'+f.w+'x'+f.h+'|'+f.th.byteLength;if(have.has(key)&&f.m.ms){ok++;return}have.add(key);const o={id:Date.now().toString(36)+Math.random().toString(36).slice(2,8),ride:it.id,at:Math.round(T0+t*1000),ms:f.m.ms??null,cam:f.m.cam||'',w:f.w,h:f.h,by,th:f.th};try{await Photos.store.add(o,f.full);ok++;if(R===mine)mine.ph.push(pin(o))}catch(e){full=true;console.error(e)}};
 for(const f of got){const r=Photos.place(mine,T0,f.m);if(r.t!=null)await put(f,r.t,r.by);else if(r.none)none.push(f);else out.push(f)}
 // a clock still on winter time puts a whole batch beside the ride: move it back by the hour
 const by={};for(const f of out)if(!f.m.sure&&f.m.la==null)(by[f.m.cam]=by[f.m.cam]||[]).push(f);let moved=0;for(const c in by){const h=Photos.shift(mine,T0,by[c].map(f=>f.m));if(h){moved=h;for(const f of by[c]){out.splice(out.indexOf(f),1);await put(f,(f.m.ms+h-T0)/1000,'time')}}}
 for(const f of none)await put(f,at(mine,S.w).t,'hand');
 phBusy=false;if(R!==mine)return;late4=out;sortPhotos();drawProf();S.pho=1;$('tpho').setAttribute('aria-pressed',true);wake(3000);
 const m=[];if(ok)m.push($t(ok===1?'One photo is on the route.':'{n} photos are on the route.',{n:ok}));if(moved)m.push($t('The camera’s clock was {h} h off, so I moved them.',{h:Math.abs(moved/36e5)}));if(none.length)m.push($t('{n} had no time or place and sit where the replay is now.',{n:none.length}));if(out.length)m.push($t('{n} were taken at another time or place.',{n:out.length}));if(bad.length)m.push($t('{n} could not be opened here.',{n:bad.length}));if(full)m.push($t('The storage of this device is full.'));pmsg(m.join(' '));$('panyway').hidden=!out.length;
 if(!document.querySelector('#pride.open'))sheet('bride',true),setTab('phl')}
// photos from a camera with a wrong date: the first goes to where the replay is, the others keep their distance in time
$('panyway').onclick=async()=>{const L=late4;late4=[];$('panyway').hidden=true;if(!L.length||!cur)return;const t0=at(R,S.w).t,first=Math.min(...L.map(f=>f.m.ms??Infinity)),end=R.t[R.n-1];for(const f of L){const o={id:Date.now().toString(36)+Math.random().toString(36).slice(2,8),ride:cur.id,at:Math.round(R.cfg.t0+clamp(t0+(isFinite(first)?((f.m.ms??first)-first)/1000:0),0,end)*1000),ms:f.m.ms??null,cam:f.m.cam||'',w:f.w,h:f.h,by:'hand',th:f.th};try{await Photos.store.add(o,f.full);R.ph.push(pin(o))}catch(e){pmsg($t('The storage of this device is full.'))}}sortPhotos();drawProf();pmsg($t('Added from where the replay is now. Open one to move it.'));wake(3000)};
let vq=null,vurl='',vback=null,vmove=null;
async function view(q){if(!q)return;const same=vq;vq=q;setPlay(false);hideShot();if(!same)vback=document.activeElement;$('pv').hidden=false;document.body.classList.add('pvo');const L=R.ph,i=L.indexOf(q);$('pvi').src=q.url;$('pvt').textContent=clock(q.t);$('pvs').textContent=[place4(q.t),`${i+1} / ${L.length}`].filter(Boolean).join(' · ');$('pvp').disabled=i<1;$('pvn').disabled=i>=L.length-1;$('pvo').hidden=!(vmove&&vmove.L.length);if(vmove&&vmove.q!==q){vmove=null;$('pvo').hidden=true}delete $('pvd').dataset.sure;$('pvd').textContent=$t('Remove');if(!same)$('pvx').focus();
 const f=await Photos.store.full(q.o.id).catch(()=>null);if(vq!==q||!f)return;const u=URL.createObjectURL(new Blob([f],{type:'image/jpeg'})),im=new Image();im.src=u;await im.decode().catch(()=>{});if(vq===q){$('pvi').src=u;if(vurl)URL.revokeObjectURL(vurl);vurl=u}else URL.revokeObjectURL(u)}
function closeView(){if(!vq)return;vq=vmove=null;$('pv').hidden=true;document.body.classList.remove('pvo');$('pvi').removeAttribute('src');if(vurl)URL.revokeObjectURL(vurl);vurl='';vback?.isConnected&&vback.focus();wake()}
const step4=d=>{const q=vq&&R.ph[R.ph.indexOf(vq)+d];if(q)view(q)};
$('pvx').onclick=closeView;$('pvp').onclick=()=>step4(-1);$('pvn').onclick=()=>step4(1);
$('pvg').onclick=()=>{const q=vq;closeView();if(over())sheet(null,true);jump(q.t,'drn')};
$('pvm').onclick=async()=>{const q=vq,t=at(R,S.w).t,d=R.cfg.t0+t*1000-q.o.at;q.o.at+=d;q.o.by='hand';await Photos.store.set(q.o).catch(()=>{});vmove={q,d,L:R.ph.filter(a=>a!==q&&a.o.cam===q.o.cam&&a.o.by!=='gps'&&a.o.by!=='hand')};sortPhotos();drawProf();view(q);$('pvo').textContent=$t('Move the other {n} by the same time',{n:vmove.L.length})};
$('pvo').onclick=async()=>{const m=vmove;vmove=null;$('pvo').hidden=true;if(!m)return;for(const a of m.L){a.o.at+=m.d;await Photos.store.set(a.o).catch(()=>{})}sortPhotos();drawProf();view(m.q)};
$('pvd').onclick=async e=>{const b=$('pvd');if(b.dataset.sure==null){b.dataset.sure='';b.textContent=$t('Remove for good');return}const q=vq,i=R.ph.indexOf(q);await Photos.store.del(q.o.id).catch(()=>{});R.ph.splice(i,1);URL.revokeObjectURL(q.url);q.e.remove();strip4();drawProf();const n=R.ph[Math.min(i,R.ph.length-1)];n?view(n):closeView()};
{let x0=null;$('pvf').addEventListener('pointerdown',e=>{x0=e.clientX});$('pvf').addEventListener('pointerup',e=>{if(x0!=null&&Math.abs(e.clientX-x0)>50)step4(e.clientX<x0?1:-1);x0=null})}
// highlights and photos in the order of the day; photos give way first when there is no room for all
const evenly=(L,n)=>n>=L.length?L:n<=0?[]:n===1?[L[L.length>>1]]:Array.from({length:n},(_,i)=>L[Math.round(i*(L.length-1)/(n-1))]);
function moments(n,ph=S.pho&&R.ph||[]){const best=R.an.best,p=Math.min(ph.length,Math.max(n-best.length,Math.ceil(n*.5))),P=evenly(ph,p),B=best.length<=n-P.length?best:[...best].sort((a,b)=>RANK.indexOf(a.id)-RANK.indexOf(b.id)).slice(0,n-P.length);
 return[...B,...P.map(q=>({photo:q,id:'photo',tp:q.t,cam:'drn',n:$t('Photo'),val:clock(q.t),sub:place4(q.t)}))].sort((a,b)=>a.tp-b.tp)}
const RANK=['speed','climb','drop','high','lean','twist','lap','steep','k5','k10','k21','five','hard','long','down','turns','rest'];

/* ---------- video ---------- */
const FO={shape:'tall',kind:'best',sec:30,q:0,skip:new Set()},SHAPE={tall:[1080,1920,430],post:[1080,1350,430],wide:[1920,1080,960]};
function filmUI(){for(const[a,k]of[['fshape','shape'],['fkind','kind'],['fsec','sec'],['fq','q']])for(const b of $(a).children)b.setAttribute('aria-pressed',String(FO[k])===b.dataset.v);const L=S.pho&&R.ph||[];$('fphw').hidden=!L.length;$('fph').innerHTML=L.map((q,i)=>`<button data-p="${i}" aria-pressed="${!FO.skip.has(q.o.id)}" aria-label="${esc($t('Photo at {t}',{t:clock(q.t)}))}"><img src="${q.url}" alt="" draggable="false"></button>`).join('');
 const n=L.filter(q=>!FO.skip.has(q.o.id)).length,fit=FO.kind==='best'?moments(roomFor(FO.sec),L.filter(q=>!FO.skip.has(q.o.id))).filter(m=>m.photo).length:Math.min(n,Math.floor(FO.sec/5));$('fphn').textContent=n>fit?$t('{a} of {b} fit into this length',{a:fit,b:n}):n?String(n):$t('none')}
for(const[a,k]of[['fshape','shape'],['fkind','kind'],['fsec','sec'],['fq','q']])$(a).onclick=e=>{const b=e.target.closest('button');if(!b)return;FO[k]=isNaN(+b.dataset.v)?b.dataset.v:+b.dataset.v;filmUI()};
$('fph').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;const id=R.ph[b.dataset.p].o.id;FO.skip.has(id)?FO.skip.delete(id):FO.skip.add(id);filmUI()};
$('bfilm').addEventListener('click',()=>{if(cur&&R&&!R.area){if(!R.an?.best.length)FO.kind='all';$('fkw').hidden=!R.an?.best.length;$('fqw').hidden=phone;filmUI()}});
const OPEN_=3.4,END_=3.2,roomFor=s=>Math.max(2,Math.round((s-OPEN_-END_)/(s<=15?2.9:s<=30?3.1:3.9)));
let filmOff=false,filmFile=null,filmUrl='';
const fshow=v=>{$('film').hidden=!v;for(const k of['fwork','fdone','ffail'])$(k).hidden=k!==v};
async function makeFilm(){if(busy||!cur||!R||film)return;stopReel();hideShot();closeView();sheet(null,true);busy=true;filmOff=false;const o={...FO},[w0,h0,vw]=SHAPE[o.shape],up=o.q&&!phone?2:1,w=w0*up,h=h0*up,fps=30,keepC={...C},keepS={w:S.w,play:S.play,cam:S.cam,rate:S.rate,scale,man:S.man},mine=R;let E=null,lock=null;
 const cv2=$('fcv');cv2.width=w;cv2.height=h;const x=cv2.getContext('2d',{alpha:false}),old=document.createElement('canvas');old.width=w;old.height=h;const ox=old.getContext('2d',{alpha:false}),P=Film.pen(x,w,h),k=P.k,u=w/vw;
 fshow('fwork');$('fbar').style.width='0';$('fmsg').textContent=$t('Getting the landscape ready');$('fcx').focus();
 try{lock=await navigator.wakeLock?.request('screen').catch(()=>null);E=await(self.__enc||Film.open)(w,h,fps);
  const ph=(S.pho&&R.ph||[]).filter(q=>!o.skip.has(q.o.id));
  film={w,h,vw,vh:vw*h/w,ease:1,py:0,mid:o.shape==='wide'?.02:.10,end:o.shape==='wide'?.10:.26,keep:[{left:0,right:vw,top:vw*h/w*(o.shape==='tall'?.70:.64),bottom:vw*h/w},...(o.kind==='all'?[{left:0,right:vw*.6,top:0,bottom:vw*h/w*.17}]:[])],hide:false};let N=performance.now()+36e5;setPlay(false);scale=1;sized=0;const big=new Map(),full4=async q=>{if(!big.has(q)){const f=await Photos.store.full(q.o.id),url=URL.createObjectURL(new Blob([f||q.o.th],{type:'image/jpeg'})),im=new Image();im.src=url;await im.decode();URL.revokeObjectURL(url);big.set(q,im)}return big.get(q)};
  const tick=dt=>{N+=dt*1000;draw(N,dt);x.globalAlpha=1;x.drawImage(cv,0,0,w,h)},wait=ms=>new Promise(r=>setTimeout(r,ms)),stop=()=>{if(filmOff||R!==mine)throw Error('stopped')};
  // the ground is sharp before the camera rolls
  const settle=async max=>{const e=performance.now()+max;for(let i=0;i<400;i++){A.rush=1;N+=60;draw(N,0);A.rush=0;stop();if(i>5&&(!WD||!WD.live()||WD.quiet)&&!A.todo||performance.now()>e)break;await wait(i<4?8:28)}};
  const labels=a=>{x.textAlign='center';x.lineJoin='round';for(const n of A.nm||[]){if(!(n.a>.02)||!S.nam)continue;const X=n.X*u,Y=n.Y*u,[t,s]=n.lab||(n.lab=[n.e.firstChild?.textContent||'',n.e.querySelector('small')?.textContent||'']);x.globalAlpha=n.a*a;x.shadowColor='rgba(8,18,34,.85)';x.shadowBlur=9*k;x.fillStyle='#fff';let y=Y-6*u;if(s){P.font(29,600);x.globalAlpha=n.a*a*.88;x.fillText(s,X,y);y-=15*u;x.globalAlpha=n.a*a}P.font(33,650);x.fillText(t,X,y);if(n.pk){x.beginPath();x.moveTo(X-5*u,y-14*u);x.lineTo(X+5*u,y-14*u);x.lineTo(X,y-22*u);x.fill()}}
   x.shadowColor='transparent';x.shadowBlur=0;
   for(const q of ph){if(!(q.a>.02)||q===film.lift)continue;const s=42*u,X=q.X*u,Y=q.Y*u;x.globalAlpha=q.a*a;x.fillStyle='#fff';x.shadowColor='rgba(4,12,26,.45)';x.shadowBlur=16*k;x.beginPath();x.roundRect(X-s/2,Y-s-10*u,s,s,12*u);x.fill();x.shadowColor='transparent';x.beginPath();x.moveTo(X-6*u,Y-10.5*u);x.lineTo(X+6*u,Y-10.5*u);x.lineTo(X,Y-3*u);x.fill();x.save();x.beginPath();x.roundRect(X-s/2+2.5*u,Y-s-7.5*u,s-5*u,s-5*u,9.500*u);x.clip();P.cover(q.im,X-s/2+2.5*u,Y-s-7.5*u,s-5*u,s-5*u);x.restore()}x.globalAlpha=1;x.textAlign='left'};
  const box4=im=>{const a=im.naturalWidth/im.naturalHeight,mw=w*(o.shape==='wide'?.62:.87),mh=h*(o.shape==='wide'?.70:o.shape==='post'?.66:.60),W_=Math.min(mw,mh*a);return{x:w/2,y:h*(o.shape==='wide'?.44:o.shape==='post'?.42:.43),w:W_,h:W_/a}};
  const from4=q=>{const on=q.on||q.a>.1,s=42*u;return{x:on?q.X*u:w/2,y:on?(q.Y-31)*u:h*.55,w:s,h:s}};
  const photo=(q,im,t,dur,first)=>{const T=Math.min(t/.62,(dur-t)/.45,1);x.fillStyle=`rgba(8,18,34,${.34*Film.ease(T)})`;x.fillRect(0,0,w,h);const b=box4(im);P.photo(im,first,b,T,t/dur);const a=clamp((T-.55)/.45,0,1),y=Math.min(b.y+b.h/2+66*k,h-40*k),s=place4(q.t);x.textAlign='center';P.line([clock(q.t),s].filter(Boolean).join('  ·  '),w/2,y,36,600,a);x.textAlign='left'};
  const say4=(h,t,dur)=>{const a=i=>clamp((t-.12-i*.09)/.35,0,1)*clamp((dur-t)/.3,0,1);P.shade(P.B-360*k,a(0));P.line(h.sub,P.L,P.B,P.fit(h.sub,34,550,P.R-P.L),550,a(2)*.92);const s=P.fit(h.val,132,700,P.R-P.L);P.line(h.val,P.L,P.B-54*k,s,700,a(1));P.line(h.n,P.L,P.B-54*k-s*k*.86,42,650,a(0))};
  const c=R.cfg,st=(R.stats||[]).filter(a=>a[1]!=='bpm peak').map(([v,l])=>[v,$t(l)]);
  const title=(t,dur)=>{const a=i=>clamp((dur-t)/.35,0,1),sz=o.shape==='wide'?96:104,L=P.wrap(c.ttl,sz,700,P.R-P.L,2);P.shade(P.B-(330+L.length*sz)*k,a(0));P.stats(st.slice(0,3),P.B,Math.min(P.R-P.L,960*k),i=>a(3+i));let y=P.B-168*k;for(let i=L.length-1;i>=0;i--){P.line(L[i],P.L,y,sz,700,a(1));y-=sz*1.02*k}P.line(c.sub,P.L,y-4*k,38,600,a(0)*.92)};
  const last4=(t)=>{const a=i=>clamp((t-.1-i*.07)/.4,0,1),S6=st.slice(0,6),cols=o.shape==='wide'?Math.min(5,S6.length):2,rows=Math.ceil(S6.length/cols),cw=(P.R-P.L)/cols,rh=158*k,cr=P.wrap('Ridgeline  ·  '+A.cred.replace(/ · /g,'  ·  '),22,500,P.R-P.L,3),b0=P.B-cr.length*30*k-34*k;x.fillStyle=`rgba(8,18,34,${.30*a(0)})`;x.fillRect(0,0,w,h);P.shade(b0-rows*rh-330*k,a(0));S6.forEach(([v,l],i)=>{const X=P.L+(i%cols)*cw,y=b0-(rows-1-Math.floor(i/cols))*rh,q=a(2+i);P.line(String(v),X,y-44*k,P.fit(String(v),96,700,cw*.92),700,q);P.line(l,X,y,32,550,q*.86)});P.line(c.ttl,P.L,b0-rows*rh-24*k,P.fit(c.ttl,54,700,P.R-P.L),700,a(0));cr.forEach((l,i)=>P.line(l,P.L,P.B-(cr.length-1-i)*30*k,22,500,a(7)*.8))};
  // elevation of the whole ride along the bottom, filling up as the rider goes
  const Q=260,ev=new Float32Array(Q);for(let i=0;i<Q;i++)ev[i]=at(R,i/(Q-1)*R.W).alt;const lo=Math.min(...ev),hi=Math.max(...ev);
  const line4=(p,a)=>{const X0=P.L,X1=P.R,Y=P.B,H4=104*k,f=S.w/R.W,X=i=>X0+(X1-X0)*i/(Q-1),y=i=>Y-(ev[i]-lo)/((hi-lo)||1)*H4;P.shade(Y-330*k,a);x.lineJoin=x.lineCap='round';x.lineWidth=5*k;const go=n=>{x.beginPath();x.moveTo(X0,y(0));for(let i=1;i<=n;i++)x.lineTo(X(i),y(i));x.stroke()};x.globalAlpha=.42*a;x.strokeStyle='#fff';go(Q-1);x.globalAlpha=a;x.strokeStyle='#ff4b1f';x.lineWidth=7*k;const n=Math.floor(f*(Q-1));go(n);x.fillStyle='#fff';x.beginPath();x.arc(X0+(X1-X0)*f,y(Math.min(Q-1,n)),11*k,0,7);x.fill();
    P.roof(330*k,a);const top=(P.tall?250:128)*k,big4=R.sport==='run'?(p.v>3.5&&!p.lift?Insight.pace(3600/p.v):'–'):R.foot?String(Math.round(p.alt)):String(Math.round(p.v)),un=R.sport==='run'?'/km':R.foot?'m':'km/h';const m=P.line(big4,P.L,top,118,700,a);P.line(un,P.L+m+12*k,top,38,600,a*.95);const km=R.dist?R.dist[p.i]/1000:0;P.line([$n(km,1)+' km',R.foot?'':Math.round(p.alt)+' m',clock(p.t)].filter(Boolean).join('   '),P.L,top+50*k,36,600,a*.95)};
  const F=()=>frame(),shots=[];
  const wideAt=(z,y)=>{setCam('exp');C.goal=null;const f=F();C.dist=f.d*z;C.goal=null;C.yaw=y;C.pitch=R.snow?.40:.50;C.pan=0;C.ox=C.oz=C.rx=C.rz=0;C.gx=C.lx=null;C.user=0;C.snap=1};
  const y0=c.yaw??R.face+.55;
  const opening=dur=>({dur,start(){S.w=0;wideAt(R.snow?1.12:1.6,y0-.25);S.rate=R.W/(dur*.82);S.play=true;C.zo=C.dist},step(t,dt){C.dist=C.zo*(1-.16*Film.ease(t/dur));C.yaw+=dt*.07},paint(t){labels(clamp(t/.6,0,1));title(t,dur)}});
  const ending=dur=>({dur,start(){S.w=R.W;S.play=false;wideAt(R.snow?1.12:1.6,y0+.5);film.py=film.end;C.zo=C.dist},step(t,dt){C.dist=C.zo*(1+.10*t/dur);C.yaw+=dt*.06},paint(t){film.hide=true;labels(.5*(1-clamp(t/.8,0,1)));last4(t)}});
  if(o.kind==='best'){const L=moments(roomFor(o.sec),ph),each=(o.sec-OPEN_-END_)/Math.max(1,L.length);shots.push(opening(OPEN_));for(const m of L){let im,first;const q=m.photo,dur=clamp(each,1.8,q?4:5.2);
     shots.push({dur,photo:q,async load(){if(q)im=await full4(q)},start(){setCam(m.cam);S.rate=S.rates[m.cam]||2;S.w=clamp(wAt(R,m.tp)-S.rate*(q?.6:Math.min(2.2,dur*.5)),0,R.W);S.play=true;C.snap=1},step(){},paint(t){const inn=.45;labels(q?1:clamp((dur-t)/.3,0,1));if(q){if(t<inn)first=from4(q);else{film.lift=q;photo(q,im,t-inn,dur-inn,first=first||from4(q))}}else say4(m,t,dur)}})}
   shots.push(ending(END_))}
  else{const P4=evenly(ph,Math.floor(o.sec/5)),hold=2.3,slow=.1,dur=o.sec-END_,run=dur-1.2-P4.length*hold*(1-slow);let at4=null,first,im,wi=0;
   shots.push({dur:dur+30,async load(){for(const q of P4)await full4(q)},start(){S.w=0;const f=F(),mps=(R.total||R.dist?.[R.n-1]||R.W*8)/Math.max(4,run);wideAt(1,y0);S.rate=R.W/Math.max(4,run);S.play=true;C.zo=clamp(Math.max(f.d*.36,mps*2.1),420,f.d*.95);C.dist=f.d*1.6;C.goal=null},
    step(t,dt){const f=F(),z=Film.ease(t/4),end=clamp((S.w/R.W-.93)/.07,0,1);C.dist=mix(mix(f.d*(R.snow?1.12:1.6),C.zo,z),f.d*(R.snow?1:1.3),sst(0,1,end)*.6);C.yaw+=dt*.055;C.pitch=mix(R.snow?.40:.50,.36,z);
     if(!at4&&wi<P4.length&&S.w>=P4[wi].w){at4={q:P4[wi],t};im=big.get(at4.q);first=null;wi++}if(at4&&t-at4.t>hold)at4=null;film.ease=at4?slow:1;film.lift=at4&&at4.q;if(S.w>=R.W&&!at4){this.dur=Math.min(this.dur,this.endAt??(this.endAt=t+.5))}},
    paint(t,p){labels(1);const h4=clamp((t-2.9)/.5,0,1)*clamp((this.dur-t)/.3,0,1);if(h4>0)line4(p,h4*(at4?.0+.35:1));if(t<3.3)title(t,3.3);if(at4)photo(at4.q,im,t-at4.t,hold,first=first||from4(at4.q))}});shots.push(ending(END_))}
  const total=Math.round(o.sec*fps);let done=0;const T1=performance.now();
  for(let i=0;i<shots.length;i++){const s=shots[i];stop();if(s.load)await s.load();if(i)ox.drawImage(cv2,0,0);film.hide=false;film.lift=null;film.ease=1;film.py=film.mid;Wx.k=null;for(const q of R.ph||[])q.a=0;for(const n of A.nm)n.a=0;s.start();const pl=S.play;S.play=false;C.snap=1;await settle(phone?9000:7000);S.play=pl;s.step(0,0);let spare=o.kind==='all'?45000:5000;
   for(let f=0;f/fps<s.dur;f++){stop();const t=f/fps;s.step(t,1/fps);tick(1/fps);
     // wait for the map when the camera runs into new ground
     if(WD&&WD.live()&&!WD.quiet&&spare>0){const b=performance.now();for(let j=0;j<9&&!WD.quiet;j++){await wait(14);N+=8;draw(N,0)}x.drawImage(cv,0,0,w,h);spare-=performance.now()-b}
     const p=at(R,S.w);x.save();s.paint(t,p);x.restore();x.globalAlpha=1;if(i&&t<.4){x.globalAlpha=1-Film.ease(t/.4);x.drawImage(old,0,0);x.globalAlpha=1}
     await E.add(cv2);done++;if(f%6===0){const g=Math.min(.99,done/total),left=(performance.now()-T1)/done*(total-done)/1000;$('fbar').style.width=(g*100).toFixed(1)+'%';$('fmsg').textContent=done<20?$t('Filming'):left>75?$t('Filming, about {n} min left',{n:Math.round(left/60)}):$t('Filming, about {n} s left',{n:Math.max(1,Math.round(left/5)*5)});await new Promise(r=>{const m=new MessageChannel;m.port1.onmessage=r;m.port2.postMessage(0)})}}}
  $('fbar').style.width='100%';const blob=await E.end();E=null;const nm=(c.ttl+' '+new Date(c.t0).toISOString().slice(0,10)).replace(/[^\p{L}\p{N} ._-]/gu,'').trim()||'Ridgeline';filmFile=new File([blob],nm+'.mp4',{type:'video/mp4'});if(filmUrl)URL.revokeObjectURL(filmUrl);filmUrl=URL.createObjectURL(filmFile);$('fvid').src=filmUrl;$('fvid').style.aspectRatio=w+'/'+h;$('fsave').href=filmUrl;$('fsave').download=filmFile.name;$('fshare').hidden=!navigator.canShare?.({files:[filmFile]});$('finf').textContent=`${w} × ${h} · ${$n(blob.size/1e6,blob.size<1e7?1:0)} MB`;fshow('fdone');$('fvid').play().catch(()=>{});($('fshare').hidden?$('fsave'):$('fshare')).focus()}
 catch(e){if(e.message==='stopped')fshow(null);else{console.error(e);$('ferr').textContent=$e(e.message||e);fshow('ffail')}}
 E?.stop();lock?.release?.().catch(()=>{});const mineStill=R===mine;film=null;WD?.settled?.();if(mineStill){Object.assign(C,keepC);C.snap=1;scale=keepS.scale;S.cam=keepS.cam;setCam(keepS.cam);S.w=keepS.w;S.rate=keepS.rate;S.man=keepS.man;$('rate').textContent=S.rate+'×';for(const q of R.ph||[])q.v=undefined}sized=0;VW=-1;rectAt=0;hudT=0;edgeT=0;busy=false;last=performance.now();ui();wake(3000);if(mineStill){size();C.goal=keepC.goal;C.dist=keepC.dist;draw(performance.now(),0)}cv2.width=cv2.height=2}
$('fgo').onclick=makeFilm;$('fcx').onclick=()=>{filmOff=true};$('fbk').onclick=$('fok').onclick=()=>{$('fvid').pause();$('fvid').removeAttribute('src');$('fvid').load();fshow(null);if(filmUrl)URL.revokeObjectURL(filmUrl);filmUrl='';filmFile=null;wake()};
$('fshare').onclick=()=>{navigator.share({files:[filmFile]}).catch(e=>{if(e.name!=='AbortError'){$('fshare').hidden=true;$('fsave').focus()}})};
addEventListener('keydown',e=>{if(!$('pv').hidden){if(e.key==='Escape'){e.stopImmediatePropagation();closeView()}else if(e.key==='ArrowLeft')step4(-1);else if(e.key==='ArrowRight')step4(1);e.stopImmediatePropagation()}else if(!$('film').hidden){e.stopImmediatePropagation();if(e.key==='Escape'&&film)filmOff=true}},true);
/* ---------- season ---------- */
const Q={snow:null,k:null,stop:false,on:false};
const num=v=>v>=1e4?Math.round(v).toLocaleString('en-GB').replace(/,/g,'\u202f'):String(Math.round(v));
const stats=()=>LIB.filter(l=>l.raw.sum?.v===Insight.VER).map(it=>({it,d:it.raw.sum,t:it.raw.t0,name:it.raw.title||it.raw.n}));
// rides added before the season view existed are read once, one at a time
let sums=0;async function sumAll(){if(sums)return;sums=1;const todo=LIB.filter(l=>l.raw.sum?.v!==Insight.VER);let i=0;for(const it of todo){$('smsg').textContent=$t('Reading ride {a} of {b}',{a:++i,b:todo.length});try{const raw=await full(it),T=Core.process(raw);Core.name(T,null);raw.sum=Insight.digest(T,raw,Insight.analyse(T,raw,hrMax()));it.raw.sum=raw.sum;if(it.own)await Core.store.put({id:it.id,raw:Core.store.meta(raw)})}catch(e){console.info('season',it.title,e.message);it.raw.sum={v:0}}await nap();if(i%8===0)seasonView()}sums=0;$('smsg').textContent='';if(todo.length)seasonView()}
const outline=(p,w=64,h=48)=>{const b=p.box,k=Math.cos((b[0]+b[1])/2*.01745),W=(b[3]-b[2])*k||1e-4,H=b[1]-b[0]||1e-4,s=Math.min((w-6)/W,(h-6)/H);return`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${p.items.slice(0,40).map(i=>{let d='';for(let j=0;j<i.d.tr.length;j+=2)d+=(j?'L':'M')+(w/2+((i.d.tr[j+1]-(b[2]+b[3])/2)*k*s)).toFixed(1)+' '+(h/2-((i.d.tr[j]-(b[0]+b[1])/2)*s)).toFixed(1);return`<path d="${d}"/>`}).join('')}</svg>`};
function seasonView(){const all=stats();if(!all.length){$('sbody').innerHTML='';return}const sp=i=>i.d.sp,has=Core.SPORTS.filter(k=>all.some(i=>sp(i)===k));if(!has.includes(Q.sp))Q.sp=sp(all[0]);Q.snow=Q.sp==='snow'||Q.sp==='ski';const w=n=>one(Q.sp,n);
 const mine=all.filter(i=>sp(i)===Q.sp),per=new Map();for(const i of mine){const p=Insight.period(i.t,Q.snow);per.set(p.k,p.n)}const ks=[...per].sort((a,b)=>b[0]-a[0]);if(Q.k!=='all'&&!per.has(Q.k))Q.k=ks[0][0];
 const L=Q.k==='all'?mine:mine.filter(i=>Insight.period(i.t,Q.snow).k===Q.k),s=Insight.season(L,Q.sp),mx=Math.max(...s.months,1),P=Insight.places(L);Q.P=P;Q.rec=s.rec;const MO=$t('J F M A M J J A S O N D').split(' '),nm=Q.snow?[...MO.slice(6),...MO.slice(0,6)]:MO,mo=i=>new Date(2026,Q.snow?(i+6)%12:i,15).toLocaleDateString(Lang.locale,{month:'long'});
 $('sbody').innerHTML=`${has.length>1?`<div class="${has.length>3?'chips':'seg fil'}" role="group" aria-label="${$t('Sport')}">${has.map(k=>`<button data-sp="${k}" aria-pressed="${k===Q.sp}">${$t(SP[k].n)}</button>`).join('')}</div>`:''}${ks.length>1?`<div class="chips" role="group" aria-label="${$t('Period')}">${[...ks,['all',$t('All')]].map(([k,n])=>`<button data-k="${k}" aria-pressed="${k===Q.k}">${n}</button>`).join('')}</div>`:''}
 ${cells(Q.snow?[[s.days,s.days===1?'day':'days'],[num(s.dn),'m down'],[num(s.runs),'runs'],[num(s.km),'km ridden'],[Math.round(s.s/3600),'hours out'],[P.length,P.length===1?'place':'places']]:[[num(s.km),'km'],[num(s.up),'m up'],[Math.round(s.s/3600),'hours moving'],[s.n,w(s.n)],[s.days,'days'],[P.length,P.length===1?'place':'places']])}
 <div class="mon" role="img" aria-label="${$t(Q.snow?'Metres down by month':'Kilometres by month')}: ${s.months.map((v,i)=>v?mo(i)+' '+num(v):'').filter(Boolean).join(', ')}">${s.months.map((v,i)=>`<i><u style="height:${v/mx*100}%"></u><small>${nm[i]}</small></i>`).join('')}</div><p class="soft cen">${$t(Q.snow?'Metres down by month, up to {n} m':'Kilometres by month, up to {n} km',{n:num(mx)})}</p>
 <h3>${$t('Records')}</h3>${s.rec.map((r,i)=>`<button class="hl" data-r="${i}"><span><b>${r.n}</b><small>${esc(Insight.clean(r.it.name)||r.it.name)}, ${day(r.it.t)}</small></span><em>${esc(r.val)}</em></button>`).join('')}
 <h3>${$t('Places')}</h3>${P.map((p,i)=>`<button class="hl pl" data-p="${i}">${outline(p)}<span><b>${esc(p.name)}</b><small>${p.items.length} ${$t(Q.snow?(p.items.length===1?'day':'days'):w(p.items.length))}, ${num(p.items.reduce((a,b)=>a+(Q.snow?b.d.dn:b.d.km),0))} ${$t(Q.snow?'m down':'km')}</small></span><svg class="i" viewBox="0 0 24 24"><path d="m10 7 5 5-5 5"/></svg></button>`).join('')}<p class="soft">${$t(Q.sp==='foot'?'Tap a place to see all its hikes together on the 3D map.':'Tap a place to see all its rides together on the 3D map.')}</p>`}
 for(const b of $('sbody').querySelectorAll('.chips [aria-pressed=true]')){const c=b.parentNode;c.scrollLeft=b.offsetLeft-c.offsetLeft-(c.clientWidth-b.offsetWidth)/2}
$('sbody').onclick=e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.sp){Q.sp=d.sp;Q.k=null;seasonView()}else if(d.k!=null){Q.k=d.k==='all'?'all':+d.k;seasonView()}else if(d.p!=null)openArea(Q.P[d.p]);else if(d.r!=null){const r=Q.rec[d.r],go=()=>{if(r.tp!=null)jump(r.tp,'cls')};if(r.it.it===cur){if(over())sheet(null,true);go()}else{sheet(null,true);open_(r.it.it).then(go)}}};
$('bsea').addEventListener('click',()=>{seasonView();$('sget').hidden=!Garmin.connected;if(Garmin.connected&&!Garmin.auto&&!Garmin.unlocked)Garmin.prepare();sumAll()});
// fetch every ride of the last year that is not here yet, one after the other
$('sget').onclick=async()=>{if(Q.on){Q.stop=true;$('sget').textContent=$t('Stopping');return}Q.on=true;Q.stop=false;let n=0,miss=0,bad=0,todo=[];const m=t=>{$('smsg').textContent=t},T_=(a,b)=>$t('{a} of {b} rides added.',{a,b});
 try{await Garmin.unlock();$('sget').textContent=$t('Stop');const from=Date.now()-400*864e5;let list=[],p=0;while(p!=null&&!Q.stop){m($t('Looking through your Garmin rides'));const j=await Garmin.list(p);list=list.concat(j.activities);p=j.next;if(j.activities.some(a=>when(a)<from))break}rows=list.length>rows.length?list:rows;if(rows===list)next=p;
  todo=list.filter(a=>when(a)>=from).filter(a=>{const it=twin(a);return!it||!it.raw.x});
  for(const r of todo){if(Q.stop)break;m($t('Fetching ride {a} of {b}. Keep Ridgeline open.',{a:n+miss+1,b:todo.length}));try{const it=twin(r);if(it){if(!it.raw.gid)it.raw.gid=r.id;await refetch(it)}else stash(await fetchRide(r))}catch(e){if(/unlock|pause|sign-in|refused|did not answer/i.test(e.message)||++bad>5)throw e;miss++;continue}bad=0;n++;await nextFrame(350)}
  m(todo.length?T_(n,todo.length)+(miss?' '+$t('{n} had no usable track.',{n:miss}):''):$t('Every ride from the last year is already here.'))}catch(e){m((n?T_(n,todo.length)+' ':'')+$e(e.message))}
 Q.on=false;$('sget').textContent=$t('Add the last year from Garmin');const t=$('smsg').textContent;LIB.sort((a,b)=>b.raw.t0-a.raw.t0);listRides();await sumAll();seasonView();$('smsg').textContent=t};

/* ---------- all rides of one place on one map ---------- */
const openArea=p=>{const its=p.items.slice(0,60);sheet(null,true);open_(its[0].it,{box:p.box,name:p.name,items:its,snow:its[0].d.snow,sp:its[0].d.sp,get sub(){const k=this.items.length;return k+' '+$t(this.snow?k===1?'day':'days':one(this.sp,k))}})};
async function layArea(area,T,raw0){const st=[],box=[1e9,-1e9,1e9,-1e9],N=area.items.length;for(let i=N-1;i>=0;i--){const o=area.items[i];say(.97,$t('Laying out ride {a} of {b}',{a:N-i,b:N}));await nap();try{const t=i?Core.process(await full(o.it),area.box):T,age=N>1?1-i/(N-1):.5,L=[];let p=[],l=-1e9;const m=[age,age,age,0],cut=()=>{if(p.length>1)L.push({p,t:0,m:p.map(()=>m)});p=[];l=-1e9};
  for(let j=0;j<t.n;j++){if(t.brk[j]||'LI'.includes(t.segs[t.s[j]].k)){cut();continue}if(t.dist[j]-l<(T.snow?9:14))continue;l=t.dist[j];p.push([t.x[j],t.z[j],ground(t.x[j],t.z[j])+2]);box[0]=Math.min(box[0],t.x[j]);box[1]=Math.max(box[1],t.x[j]);box[2]=Math.min(box[2],t.z[j]);box[3]=Math.max(box[3],t.z[j])}cut();if(L.length)st.push(Object.assign(strip(L),{o}))}catch(e){console.info('area',e.message)}}
 R.area=Object.assign(area,{st,sel:-1});R.box=box;R.mx=(box[0]+box[1])/2;R.mz=(box[2]+box[3])/2;S.sunH=null}
function areaBar(){const a=R.area,n=a.st.length,s=a.sel<0?null:a.st[a.sel].o;$('ab').textContent=s?day(s.t):$t('All together');$('as').textContent=s?(s.d.snow?num(s.d.dn)+' '+$t('m down'):$n(s.d.km,1)+' km'):$t(n>1?'Blue is oldest, red is newest':'Only one ride here so far');$('ago').hidden=!s;$('apv').disabled=$('anx').disabled=n<1;wake(600);ui()}
const areaStep=k=>{const a=R.area,n=a.st.length;a.sel=((a.sel+1+k+n+1)%(n+1))-1;areaBar()};
$('apv').onclick=()=>areaStep(-1);$('anx').onclick=()=>areaStep(1);$('ago').onclick=()=>open_(R.area.st[R.area.sel].o.it);$('abk').onclick=()=>sheet('bsea');$('abk').addEventListener('click',()=>{seasonView()});
function drawArea(q,c,px,lv){const a=R.area;gl.uniform1f(q.u.uWall,0);gl.uniform1f(q.u.uLift,lv?1.2:2.5);gl.uniform1f(q.u.uPass,0);gl.uniform1f(q.u.uFade,1);const one=(s,on,w)=>{gl.uniform1f(q.u.uNow,on?1e6:-1);gl.uniform1f(q.u.uW,c.w*w);gl.uniform1f(q.u.uPx,px*2.7*w);gl.bindVertexArray(s.vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,s.n)};a.st.forEach((s,i)=>{if(i!==a.sel)one(s,a.sel<0,1)});if(a.sel>=0)one(a.st[a.sel],1,1.7)}

/* ---------- language ---------- */
for(const b of document.querySelectorAll('[data-lang]'))b.onclick=()=>Lang.set(b.dataset.lang);
// everything that was written in the old language is written again; the mountain stays
Lang.onchange=()=>{for(const it of LIB)it.sub=day(it.raw.t0);if(R){const c=R.cfg;if(R.area)c.sub=R.area.sub;else{if(cur)c.sub=cur.sub;Core.name(R,R.osm);const lift=!!R.lL;if(lift)lifts3d();const T0=R,max=hrMax();R.an=Insight.analyse(R,{zo:R.raw?.zo},max);if(R.wx){const e=R.y;let a=1e9,b=-1e9;for(const v of R.alt){if(v<a)a=v;if(v>b)b=v}$('wxl').textContent=Weather.sum(R.wx,c.t0,c.t0+R.t[R.n-1]*1000,a,b)+' '+$t('Hourly estimate for the area, from Open-Meteo.')}}$('ttl').textContent=c.ttl;$('sub').textContent=c.sub;words();if(R.area)areaBar();else panel();setPlay(S.play)}
 $('suno').textContent=S.sunH==null?$t(R?.sport==='foot'?'Hike time':'Ride time'):$('suno').textContent;if(!Q.on)$('sget').textContent=$t('Add the last year from Garmin');note('');hudT=0;paint();if($('sbody').innerHTML)seasonView();ui();wake(600)};
$('hf').onclick=()=>$('file').click();$('hg').textContent=$t(Garmin.connected?'Unlock Garmin rides':'Connect Garmin');$('hg').onclick=()=>{sheet('btop');$('gform').hidden=true;$('gopen').click();paint()};
if(Garmin.connected&&!Garmin.auto)Garmin.prepare();
(async()=>{if(!gl)throw Error('This view needs WebGL 2, which this browser does not offer.');
 A.nil=gl.createVertexArray();A.shI=fbo(1024,1024);A.shO=fbo(768,768);A.pT=prog(terrV,terrF);A.pSh=prog(FSQ,shF);A.pSky=prog(FSQ,skyF);A.pR=prog(ribV,ribF);A.pP=prog(ribV,pisF);A.pTr=prog(treV,treF);A.pD=prog(dotV,dotF);A.pB=prog(FSQ,blurF);A.pG=prog(FSQ,glassF);A.nm=[];if(LIB.length||1)worldOn()&&WD.ready();
 A.glass=[$('btop'),$('tools'),$('camr'),$('dock'),$('abar'),...document.querySelectorAll('.sheet')];
 Core.store.wait.onblock=()=>{$('loadt').textContent=$t('Please close other Ridgeline windows to continue')};
 for(const m of await Core.store.all().catch(()=>[]))LIB.push(entry(m.raw,{id:m.id,own:true}));LIB.sort((a,b)=>b.raw.t0-a.raw.t0);
 const was=LIB.find(l=>l.id===place().id)||LIB[0];if(was)await open_(was,true);else empty();paint();self.ridge={S,C,A,get stat(){return{frames,scale,VW,VH,awake}},LIB,draw,open_,setCam,sync,get R(){return R},get world(){return WD&&WD.live()?WD:null}};last=performance.now();requestAnimationFrame(loop);setTimeout(()=>sync(true),R?4000:200)})().catch(e=>{$('loadt').textContent=$e(e.message||e);console.error(e)});
}
