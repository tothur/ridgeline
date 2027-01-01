// Ridgeline core: read a ride file, clean it, split it into runs, lifts and climbs, and build a landscape for it.
const Core=(()=>{
const clamp=(x,a,b)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,RAD=Math.PI/180,EQ=40075016.686;
const mu=lo=>(lo+180)/360,mv=la=>(1-Math.asinh(Math.tan(la*RAD))/Math.PI)/2;

/* ---------- what kind of day ---------- */
// bike, foot, run, snow (on a board), ski, moto, skate or scoot: from the sport the file names, then from its title.
// The order matters: "motorcycling" also says cycling, and a longboard is also a board
const SPORTS=['bike','moto','scoot','skate','run','foot','snow','ski'],SAYS=[['foot',/snow_?shoe|hótalp/],['',/wake|paddle|surf|ice.?skat|jégkorcs|snowmobil/],['moto',/motor|motoc|\bmoto\b|robogó/],['scoot',/scooter|\broller(?!.?(ski|blad|skat|sport))/],['ski',/skate.?ski|sífut/],['skate',/skat(e|ing)|longboard|gördeszk|görkorcs|roller.?(blad|skat)/],['snow',/snowboard|hódeszk|splitboard/],['ski',/ski|síel|sízés/],['snow',/snow|board/],['bike',/cycl|bik|mtb|\bride|kerék|bring/],['run',/\brun(s|ning|ner)?\b|running|_run|futás|jogg/],['foot',/hik|walk|trek|mountaineer|gyalog|túráz|kirándul|séta/]];
const kind=(ty,n='')=>{for(const s of[String(ty||'').toLowerCase().replace(/^(activity|other|training|\d+)$/,''),n.toLowerCase()])if(s)for(const[k,re]of SAYS)if(re.test(s))return k;return''};

/* ---------- files ---------- */
// GPX and TCX are scanned as text: a whole day at one point a second is too big for a slow XML tree on a phone
function parse(text,file){
 const tcx=/<Trackpoint>/.test(text),out={t:[],la:[],lo:[],e:[],h:[],p:[],c:[],tp:[]};let t0=0;
 const one=(s,re)=>{const m=re.exec(s);return m?m[1]:null};
 const add=(b,la,lo)=>{const ti=Date.parse(one(b,/<(?:time|Time)>([^<]+)</));if(!(isFinite(ti)&&isFinite(la)&&isFinite(lo)))return;if(!t0)t0=ti;const s=(ti-t0)/1000,n=out.t.length;if(n&&s<=out.t[n-1])return;
  out.t.push(s);out.la.push(la);out.lo.push(lo);const e=parseFloat(one(b,tcx?/<AltitudeMeters>([^<]+)</:/<ele>([^<]+)</)),h=parseFloat(one(b,tcx?/<HeartRateBpm[^>]*>\s*<Value>([^<]+)</:/<(?:\w+:)?hr>([^<]+)</));out.e.push(isFinite(e)?e:NaN);out.h.push(isFinite(h)?h:0);
  const ex=(k,re,no)=>{const v=parseFloat(one(b,re));out[k].push(isFinite(v)?v:no)};ex('p',/<(?:\w+:)?(?:power|Watts)>([^<]+)</i,0);ex('c',/<(?:\w+:)?(?:cad|Cadence)>([^<]+)</,0);ex('tp',/<(?:\w+:)?atemp>([^<]+)</,NaN)};
 if(tcx)for(const m of text.matchAll(/<Trackpoint>([\s\S]*?)<\/Trackpoint>/g))add(m[1],parseFloat(one(m[1],/<LatitudeDegrees>([^<]+)</)),parseFloat(one(m[1],/<LongitudeDegrees>([^<]+)</)));
 else for(const m of text.matchAll(/<trkpt([^>]*)>([\s\S]*?)<\/trkpt>/g))add(m[2],parseFloat(one(m[1],/lat="([^"]+)"/)),parseFloat(one(m[1],/lon="([^"]+)"/)));
 if(out.t.length<30)throw Error('No timed GPS track found in '+(file||'this file')+'.');
 const un=s=>s.replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'");
 const trk=text.slice(Math.max(0,text.search(/<trk>|<Activity/)),text.search(/<trkpt|<Trackpoint>/)),nm=un(one(trk,/<name>([\s\S]*?)<\/name>/)||(file||'Ride').replace(/\.\w+$/,'')),ty=(one(trk,/<type>([^<]+)</)||one(trk,/Sport="([^"]+)"/)||'').toLowerCase();
 // fill missing altitude so nothing downstream sees NaN
 let last=out.e.find(isFinite)??0;out.e=out.e.map(v=>isFinite(v)?last=v:last);
 return{n:nm,ty,t0,...slim(out)}}
// channels the sensor never filled are left out
const slim=o=>{for(const k of['p','c'])if(!o[k].some(v=>v>0))delete o[k];if(!o.tp.some(isFinite))delete o.tp;o.x=1;return o};
/* ---------- Garmin originals: a FIT file, usually inside a ZIP ---------- */
async function unzip(buf){const d=new DataView(buf),n=buf.byteLength;let e=n-22;while(e>=0&&d.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw Error('This ZIP file looks damaged.');let p=d.getUint32(e+16,true);const out=[];
 for(let i=d.getUint16(e+10,true);i>0&&p+46<=n&&d.getUint32(p,true)===0x02014b50;i--){const m=d.getUint16(p+10,true),cs=d.getUint32(p+20,true),us=d.getUint32(p+24,true),nl=d.getUint16(p+28,true),h=d.getUint32(p+42,true),name=new TextDecoder().decode(new Uint8Array(buf,p+46,nl));p+=46+nl+d.getUint16(p+30,true)+d.getUint16(p+32,true);
  if(!/\.(fit|gpx|tcx)$/i.test(name))continue;if(us>8e7)throw Error('That activity file is too large.');const q=h+30+d.getUint16(h+26,true)+d.getUint16(h+28,true),raw=new Uint8Array(buf,q,cs);out.push({name,data:m===0?raw.slice().buffer:await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()})}
 return out}
function fit(buf,file){const d=new DataView(buf),hs=d.getUint8(0);if(buf.byteLength<14||d.getUint32(8,true)!==0x5449462e)throw Error('This is not a FIT activity file.');const end=Math.min(buf.byteLength,hs+d.getUint32(4,true)),defs={},out={t:[],la:[],lo:[],e:[],h:[],p:[],c:[],tp:[]},zo={};let p=hs,ts=0,t0=0,sport=-1,sub=-1;const SEMI=180/2147483648;
 const val=(at,sz,ty,le)=>{const b=ty&31;if(b===0||b===2||b===10||b===13)return sz===1?(v=>v===255?null:v)(d.getUint8(at)):null;if(b===4&&sz===2)return(v=>v===65535?null:v)(d.getUint16(at,le));if(b===1&&sz===1)return(v=>v===127?null:v)(d.getInt8(at));if(b===3&&sz===2)return d.getInt16(at,le);if(b===5&&sz===4)return(v=>v===2147483647?null:v)(d.getInt32(at,le));if((b===6||b===12)&&sz===4)return(v=>v===4294967295?null:v)(d.getUint32(at,le));return null};
 while(p<end){const h=d.getUint8(p++);if(!(h&128)&&h&64){const le=d.getUint8(p+1)===0,g=d.getUint16(p+2,le),c=d.getUint8(p+4),f=[];p+=5;for(let i=0;i<c;i++,p+=3)f.push([d.getUint8(p),d.getUint8(p+1),d.getUint8(p+2)]);let x=0;if(h&32){const k=d.getUint8(p++);for(let i=0;i<k;i++,p+=3)x+=d.getUint8(p+1)}defs[h&15]={g,f,le,x,n:f.reduce((a,b)=>a+b[1],0)+x};continue}
  const D=defs[h&128?h>>5&3:h&15];if(!D)throw Error('This FIT file could not be read.');let la=null,lo=null,al=null,ea=null,hr=null,pw=null,cd=null,tc=null,at=p,stamp=null;if(h&128){const o=h&31;ts=ts-(ts&31)+o+(o<(ts&31)?32:0);stamp=ts}
  if(D.g===20||D.g===12||D.g===18)for(const[n,sz,ty]of D.f){const v=n===253||D.g!==20||n===0||n===1||n===2||n===3||n===4||n===7||n===13||n===78?val(at,sz,ty,D.le):null;at+=sz;if(v==null)continue;if(n===253){ts=stamp=v}else if(D.g===20){if(n===0)la=v;else if(n===1)lo=v;else if(n===2)al=v;else if(n===78)ea=v;else if(n===3)hr=v;else if(n===4)cd=v;else if(n===7)pw=v;else if(n===13)tc=v}else if(D.g===12){if(n===0)sport=v;else if(n===1)sub=v}else if(n===5&&sport<0)sport=v;else if(n===6&&sub<0)sub=v;else if(n===24){if(v>0&&v<=50)zo.te=v/10}else if(n===137){if(v>0&&v<=50)zo.ta=v/10}else if(n===168&&v>0&&v<65536*3000)zo.tl=Math.round(v/65536)}
  // the rider's own zones: zones_target (7) and time_in_zone (216)
  else if(D.g===7||D.g===216){for(const[n,sz,ty]of D.f){const b=ty&31;if(D.g===7){const v=val(at,sz,ty,D.le);if(v){if(n===1)zo.hr=v;if(n===2)zo.lt=v;if(n===3)zo.ftp=v}}else if(n===12||n===13){const v=val(at,sz,ty,D.le);if(v>28)zo[n===12?'rh':'lt']=v}else if(n===11||n===15){const v=val(at,sz,ty,D.le);if(v)zo[n===11?'hr':'ftp']=v}else if(n===6&&b===2)zo.hz=Array.from({length:sz},(_,i)=>d.getUint8(at+i)).filter(v=>v>40&&v<250);else if(n===9&&b===4)zo.pz=Array.from({length:sz>>1},(_,i)=>d.getUint16(at+i*2,D.le)).filter(v=>v>20&&v<65535);at+=sz}}
  // what the watch knows about its wearer (3) and made of the ride: training effect and load (18), oxygen uptake (229, and the unlisted 140)
  else if(D.g===3||D.g===229||D.g===140){for(const[n,sz,ty]of D.f){const v=D.g===3?n===1||n===4||n===8:D.g===229?n===2:n===7,q=v?val(at,sz,ty,D.le):null;if(q!=null){if(D.g===3){if(n===1)zo.sex=q;else if(n===4){if(q>250&&q<2500)zo.kg=q/10}else if(q>28&&q<110)zo.rh=zo.rh||q}else{const o=D.g===229?q/10:q*3.5/65536;if(o>15&&o<95)zo.vo=Math.round(o*100)/100}}at+=sz}}
  p+=D.n;if(D.g!==20||la==null||lo==null||stamp==null)continue;const ms=(stamp+631065600)*1000;if(!t0)t0=ms;const s=(ms-t0)/1000,n=out.t.length;if(n&&s<=out.t[n-1])continue;const a=ea??al;out.t.push(s);out.la.push(la*SEMI);out.lo.push(lo*SEMI);out.e.push(a==null?NaN:a/5-500);out.h.push(hr||0);out.p.push(pw||0);out.c.push(cd||0);out.tp.push(tc??NaN)}
 if(out.t.length<30)throw Error('This activity has no GPS track, so there is nothing to replay.');let last=out.e.find(isFinite)??0;out.e=out.e.map(v=>isFinite(v)?last=v:last);
 const ty={2:'cycling',13:'alpine_skiing',14:'snowboarding',12:'cross_country_skiing',1:'running',11:'walking',17:'hiking',16:'mountaineering',35:'snowshoeing',21:'e_biking',22:'motorcycling',30:'inline_skating',33:'ice_skating'}[sport]||'activity';return{n:(file||'Ride').replace(/\.\w+$/,''),ty,t0,...slim(out),...(Object.keys(zo).length?{zo}:{})}}
// any supported file to one ride
async function read(buf,file){const b=new Uint8Array(buf,0,Math.min(12,buf.byteLength));if(b[0]===80&&b[1]===75){const f=(await unzip(buf))[0];if(!f)throw Error('No activity file found in that ZIP.');return read(f.data,file)}if(b[8]===46&&b[9]===70&&b[10]===73&&b[11]===84)return fit(buf,file);return parse(new TextDecoder().decode(buf),file)}
const pack=r=>{const d=(a,k)=>{let p=0;return a.map(v=>{const q=Math.round(v*k),o=q-p;p=q;return o})};return{n:r.n,ty:r.ty,t0:r.t0,t:d(r.t,1),la:d(r.la,1e6),lo:d(r.lo,1e6),e:d(r.e,10),h:d(r.h,1),osm:r.osm,title:r.title}};
const unpack=j=>{const u=(a,k)=>{let p=0;return a.map(v=>(p+=v)/k)};return{...j,t:u(j.t,1),la:u(j.la,1e6),lo:u(j.lo,1e6),e:u(j.e,10),h:u(j.h,1)}};

/* ---------- cleaning and splitting ---------- */
function gauss(a,sig,brk){const n=a.length,o=new Float32Array(n),R=Math.ceil(sig*3),w=[];for(let i=0;i<=R;i++)w.push(Math.exp(-i*i/2/sig/sig));for(let i=0;i<n;i++){let s=a[i],c=1;for(let k=1;k<=R&&i-k>=0&&!(brk&&brk[i-k+1]);k++){s+=a[i-k]*w[k];c+=w[k]}for(let k=1;k<=R&&i+k<n&&!(brk&&brk[i+k]);k++){s+=a[i+k]*w[k];c+=w[k]}o[i]=s/c}return o}
// stretches of a hike that were ridden (or, for skaters, the way back up in a car): height changes no walker manages, kept up for minutes. Runners may go down fast
function lifted(t,x,z,e,brk,run){const n=t.length,o=new Uint8Array(n);let l=0,r=0;for(let i=0;i<n;i++){while(t[i]-t[l]>25)l++;while(r<n-1&&t[r+1]-t[i]<=25)r++;const dt=t[r]-t[l];if(dt<10)continue;const dh=(e[r]-e[l])/dt,v=Math.hypot(x[r]-x[l],z[r]-z[l])/dt;if(v>1.7&&(dh>.55||run!==2&&dh<-(run?1.3:.75)))o[i]=1}
 const S=[];for(let i=0;i<n;i++)if(o[i]){let j=i;while(j<n-1&&o[j+1])j++;const p=S[S.length-1];if(p&&t[i]-t[p[1]]<75)p[1]=j;else S.push([i,j]);i=j}o.fill(0);let any=0;for(const[a,b]of S){if(t[b]-t[a]<80||Math.abs(e[b]-e[a])<70)continue;o.fill(1,a,b+1);any=1}return any?o:null}
function process(raw,box){
 const n=raw.t.length;let a=90,b=-90,c=180,d=-180;for(let i=0;i<n;i++){a=Math.min(a,raw.la[i]);b=Math.max(b,raw.la[i]);c=Math.min(c,raw.lo[i]);d=Math.max(d,raw.lo[i])}
 if(box)[a,b,c,d]=box;const la0=(a+b)/2,lo0=(c+d)/2,S=EQ*Math.cos(la0*RAD),u0=mu(lo0),v0=mv(la0),proj=(la,lo)=>[(mu(lo)-u0)*S,(mv(la)-v0)*S];
 const t=Float32Array.from(raw.t),X=new Float32Array(n),Z=new Float32Array(n),brk=new Uint8Array(n);for(let i=0;i<n;i++){const p=proj(raw.la[i],raw.lo[i]);X[i]=p[0];Z[i]=p[1]}
 let known=raw.sp||kind(raw.ty,raw.n);const step=(()=>{const d=[];for(let i=1;i<n;i+=1+(n>>9))d.push(t[i]-t[i-1]);return d.sort((a,b)=>a-b)[d.length>>1]||1})();const run=known==='run';let foot=known==='foot'||run;
 // a file that names no sport: a day at walking pace is a hike
 if(!known){const v=[];for(let i=20;i<n;i+=10){const dt=t[i]-t[i-20],d=Math.hypot(X[i]-X[i-20],Z[i]-Z[i-20])/dt;if(dt<400&&d>.35)v.push(d)}v.sort((a,b)=>a-b);foot=v.length>8&&v[v.length>>1]<1.9&&v[v.length*.9|0]<3;
  // and one at road speed for most of the time is a motorcycle tour
  if(v.length>30&&v[v.length>>1]>9.5&&v[v.length*.9|0]>19)known='moto'}
 // walkers' watches save power with fewer points, so only a long silence is a gap; slow steps need more smoothing
 for(let i=1;i<n;i++){const dt=t[i]-t[i-1];if(dt>(foot?90:20)||foot&&dt>20&&Math.hypot(X[i]-X[i-1],Z[i]-Z[i-1])>dt*2.5)brk[i]=1}
 const FS=foot?clamp((run?3:5)/step,.8,5):0,MV=foot?.28:.5,WN=foot?Math.max(12,Math.round(45/step)):12;
 const x=gauss(X,FS||1.6,brk),z=gauss(Z,FS||1.6,brk),e=gauss(raw.e,3,brk),h=gauss(raw.h,2,brk),v=new Float32Array(n),vr=new Float32Array(n),q=new Float32Array(n);
 for(let i=0;i<n;i++){let l=i,r=i;while(l>0&&i-l<2&&!brk[l])l--;while(r<n-1&&r-i<2&&!brk[r+1])r++;const dt=t[r]-t[l];if(dt>0){v[i]=Math.hypot(x[r]-x[l],z[r]-z[l])/dt}}
 const vs=gauss(v,foot?Math.max(1.2,FS*.6):1.2,brk),lift=foot?lifted(t,x,z,e,brk,run||/run|fut/.test(raw.ty)):known==='skate'?lifted(t,x,z,e,brk,2):null,dist=new Float32Array(n);
 // The way is measured along a much finer line than the one that is drawn: smoothing cuts every turn short, by 2 to 3 % on snow.
 // On straight chairlifts the fine line is only 0.1 to 0.2 % too long. Slow walkers need a little more, or the noise adds up
 const DS=foot?clamp((run?1:2.5)/step,.5,3):.5,fx=gauss(X,DS,brk),fz=gauss(Z,DS,brk),st=new Float32Array(n);for(let i=1;i<n;i++){st[i]=st[i-1]+(brk[i]?0:Math.hypot(fx[i]-fx[i-1],fz[i]-fz[i-1]));dist[i]=dist[i-1]+(brk[i]||lift&&lift[i]||vs[i]<=MV?0:st[i]-st[i-1])}
 // the speed that is shown follows the same line; what counts as standing or riding is still judged by the calmer one
 const vd=vs.slice();{const a=new Float32Array(n);for(let i=0;i<n;i++){let l=i,r=i;while(l>0&&i-l<2&&!brk[l])l--;while(r<n-1&&r-i<2&&!brk[r+1])r++;a[i]=t[r]>t[l]?(st[r]-st[l])/(t[r]-t[l]):0}const b=gauss(a,foot?Math.max(1.2,FS*.6):.8,brk);for(let i=0;i<n;i++)vd[i]=vs[i]>MV?b[i]:vs[i]}
 for(let i=0;i<n;i++){let l=i,r=i;while(l>0&&i-l<WN&&!brk[l]&&dist[i]-dist[l]<45)l--;while(r<n-1&&r-i<WN&&!brk[r+1]&&dist[r]-dist[i]<45)r++;const s=dist[r]-dist[l],dh=e[r]-e[l];q[i]=s>14?clamp(dh/s,-1,1):0;vr[i]=t[r]>t[l]?dh/(t[r]-t[l]):0}
 const gr=gauss(q,2.5,brk);
 let drop=0;for(let i=1;i<n;i++)drop+=Math.max(0,-(e[i]-e[i-1]));const snow=known==='snow'||known==='ski'||(!known&&!foot&&drop>1500&&vs.some(s=>s>12));
 // Standing: under 5 km/h for at least five seconds, or a hole in the recording. A list of [from, to] within i0..i1
 // With a point every few seconds smoothing would smear a stop over half a minute, so there the plain step from point to point counts
 const rare=step>2.5,sv=rare?vs.map((v,i)=>i&&!brk[i]?Math.hypot(X[i]-X[i-1],Z[i]-Z[i-1])/Math.max(.5,t[i]-t[i-1]):0):vs;
 const stands=(i0,i1)=>{const o=[];let a=-1;for(let i=i0+(rare?1:0);i<=i1+1;i++){if(i<=i1&&(sv[i]<1.4||brk[i])){if(a<0)a=(rare||brk[i])&&i>i0?i-1:i}else if(a>=0){const b=Math.min(rare?i-1:i,i1);if(t[b]-t[a]>=5)o.push([a,b]);a=-1}}return o};
 // A run lasts from the moment the board really goes downhill to the stop at the bottom. The way from the lift to the top of the run,
 // buckling up, the queue and the pull of the next lift belong to neither: short, slow or flat stretches at both ends are cut off
 const trim=(f,g)=>{const S=stands(f,g),P=[];let a=f;for(const[x,y]of S){if(x>a)P.push([a,x]);a=y}if(g>a)P.push([a,g]);const ride=([x,y])=>{const d=dist[y]-dist[x];let m=0;for(let i=x;i<=y;i++)m=Math.max(m,vs[i]);return m>3.3&&!(d<80&&(e[x]-e[y]<4||m<4))};let i=0,j=P.length-1;while(i<=j&&!ride(P[i]))i++;while(j>=i&&!ride(P[j]))j--;if(i>j)return[f,g];if(rare)return P[j][1]-P[i][0]>2?[P[i][0],P[j][1]]:[f,g];
  let[u]=P[i],[,w]=P[j];const top=u;let k=u;while(k<w&&vs[k]<2.5)k++;while(k>top&&vs[k-1]<vs[k]&&vs[k-1]>.8)k--;u=k;
  // after the last real glide, creeping towards the lift does not count either
  let q=w;while(q>u&&vs[q]<2.2)q--;while(q<w&&vs[q]>=1.4)q++;return q-u>4?[u,q]:[f,g]};
 // turning points of the altitude curve
 const sport=known||(foot?'foot':snow?'snow':'bike');let hi0=-1e9,lo0_=1e9;if(sport==='moto')for(let i=0;i<n;i++){hi0=Math.max(hi0,e[i]);lo0_=Math.min(lo0_,e[i])}
 const TH=snow?30:sport==='moto'?clamp((hi0-lo0_)*.12,40,150):32,s=new Int16Array(n),segs=[],put=(k,i0,i1)=>{if(i1<=i0)return;const l=segs[segs.length-1];if(l&&l.k===k&&k==='I')l.i1=i1;else segs.push({k,i0,i1})};
 const split=(A,B)=>{const piv=[A];let dir=0,hi=A,lo=A;for(let i=A+1;i<=B;i++){if(e[i]>e[hi])hi=i;if(e[i]<e[lo])lo=i;if(dir>=0&&e[hi]-e[i]>TH){if(dir>0||hi>A)piv.push(hi);dir=-1;lo=i}else if(dir<=0&&e[i]-e[lo]>TH){if(dir<0||lo>A)piv.push(lo);dir=1;hi=i}}piv.push(B);
 for(let p=1;p<piv.length;p++){const i0=piv[p-1],i1=piv[p];if(i1-i0<2)continue;const dh=e[i1]-e[i0];
  if(snow){const up=dh>TH*.8,dn=dh<-TH*.8;if(!up&&!dn){put('I',i0,i1);continue}let f=i0,g=i1;if(up){while(f<g&&vr[f]<.25)f++;while(g>f&&vr[g]<.25)g--}else{while(f<g&&vs[f]<1.8)f++;while(g>f&&vs[g]<1.8)g--;[f,g]=trim(f,g)}put('I',i0,f);put(up?'L':'R',f,g);put('I',g,i1)}
  else put(dh>TH*.8?'C':dh<-TH*.8?'D':'F',i0,i1)}};
 // a cable car on the way splits a hike in two
 if(lift){let a=0;for(let i=0;i<n;i++)if(lift[i]&&!(i&&lift[i-1])){let j=i;while(j<n-1&&lift[j+1])j++;if(i-a>2)split(a,i);put('L',i,j);a=i=j}if(n-1-a>2)split(a,n-1)}else split(0,n-1);
 // In a way added by hand it is known what was a lift. All the rest was on the snow and counts as ridden, also where it is flat or climbs
 if(snow&&raw.ed?.k&&raw.ed.up){const K=raw.ed.k,U=raw.ed.up,P=segs.filter(g=>g.i0<K).map(g=>({...g,i1:Math.min(g.i1,K-1)}));const put2=(k,a,b)=>{const p=P[P.length-1];if(p&&(p.k===k||k==='R'&&p.k==='I'&&p.i1>=K&&P[P.length-2]?.k==='R')){if(p.k==='I'){P.pop();P[P.length-1].i1=b}else p.i1=b}else P.push({k,i0:a-1,i1:b})};
  for(let a=K;a<n;){const u=U[a-K]?1:0;let b=a;while(b<n-1&&(U[b+1-K]?1:0)===u)b++;let still=!u;if(!u){const d=dist[b]-dist[a];still=d<60}put2(u?'L':still?'I':'R',a,b);a=b+1}segs.length=0;segs.push(...P)}
 segs.forEach((g,j)=>{for(let i=g.i0+(j?1:0);i<=g.i1;i++)s[i]=j});segs.forEach((g,j)=>{g.i0=-1;for(let i=0;i<n;i++)if(s[i]===j){if(g.i0<0)g.i0=i;g.i1=i}});
 for(const g of segs){g.t0=t[g.i0];g.t1=t[g.i1];g.d=dist[g.i1]-dist[g.i0];g.v=0;for(let i=g.i0;i<=g.i1;i++)g.v=Math.max(g.v,vd[i]*3.6);g.h0=e[g.i0];g.h1=e[g.i1];g.dn=Math.max(0,g.h0-g.h1);g.up=Math.max(0,g.h1-g.h0);g.move=0;for(let i=g.i0+1;i<=g.i1;i++)if(vs[i]>(foot?MV:1)&&!brk[i])g.move+=t[i]-t[i-1];
  // average speed: way over time from start to stop, without standing on the way
  if(g.k==='R'||sport==='skate'&&g.k==='D'){let r=0,c=0;for(const[a,b]of stands(g.i0,g.i1)){r+=t[b]-t[a];c+=dist[b]-dist[a]}g.rest=r;g.ride=Math.max(1,g.t1-g.t0-r);g.av=(g.d-c)/g.ride*3.6}}
 // a section with points added by hand is an estimate
 const ad=raw.ed?.k||0;if(ad)for(const g of segs)if(g.i1>=ad){g.man=g.i0>=ad?1:2;if(g.man===2){g.v=0;for(let i=g.i0;i<ad;i++)g.v=Math.max(g.v,vd[i]*3.6)}}
 // climbed metres with a 3 m threshold so sensor noise does not count
 let up=0,down=0,ref=e[0],mv_=0;for(let i=1;i<n;i++){if(lift&&lift[i]){ref=e[i];continue}if(e[i]>ref+3){up+=e[i]-ref;ref=e[i]}else if(e[i]<ref-3){down+=ref-e[i];ref=e[i]}if(vs[i]>(foot?MV:.8)&&!brk[i])mv_+=t[i]-t[i-1]}
 return{n,t,x,z,e,h,dist,ad,rx:snow?gauss(X,.6,brk):null,rz:snow?gauss(Z,.6,brk):null,p:raw.p,c:raw.c,tp:raw.tp,v:vd.map(a=>a*3.6),q:snow?gr.map(a=>-Math.atan(a)/RAD):gr.map(a=>a*100),s,brk,segs,sport,snow,foot,rode:!!lift&&lift.some(v=>v),la0,lo0,S,u0,v0,proj,ext:Math.max(EQ*Math.cos(la0*RAD)*(mu(d)-mu(c)),S*Math.abs(mv(a)-mv(b))),total:dist[n-1],up,down,move:mv_,real:true}}

/* ---------- names from OpenStreetMap ---------- */
const PLACE=/hut|viewpoint/;
function osmParse(j){const P=[],L=[],N=[];for(const e of j.elements||[]){const t=e.tags||{};if(e.type==='node'){if(t.name)N.push([t.name,e.lat,e.lon,parseFloat(t.ele)||0,t.natural==='peak'?1:0])}else if(e.geometry&&PLACE.test(t.tourism)){const p=e.geometry[0];if(t.name)N.push([t.name,p.lat,p.lon,parseFloat(t.ele)||0,0])}else if(e.geometry){const g=e.geometry.map(p=>[p.lat,p.lon]);if(t.aerialway)L.push({n:t.name||'Lift',t:t.aerialway,c:t['aerialway:occupancy'],b:t['aerialway:bubble']==='yes'?1:0,g:[...g]});else{const no=t['piste:ref']||t.ref||((/^\d+[a-z]?/.exec(t['piste:name']||t.name||''))||[''])[0];P.push({n:(t['piste:name']||t.name||'').replace(/^\d+[a-z]?\s*/,''),no,d:(t['piste:difficulty']||'-')[0],...(t.area==='yes'&&g.length>3?{a:1}:{}),...(/no|backcountry|mogul/.test(t['piste:grooming']||'')||/freeride|extreme/.test(t['piste:difficulty']||'')?{w:1}:{}),g})}}}return{P,L,N,v:3}}
function name(T,osm){const near=(p,lines,R)=>{let b=R,o=null;for(const l of lines)for(let i=1;i<l.p.length;i++){const a=l.p[i-1],c=l.p[i],dx=c[0]-a[0],dz=c[1]-a[1],L=dx*dx+dz*dz,f=L?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/L,0,1):0,d=Math.hypot(p[0]-a[0]-f*dx,p[1]-a[1]-f*dz);if(d<b){b=d;o=l}}return o};
 const P=(osm?.P||[]).map(l=>({...l,p:l.g.map(a=>T.proj(a[0],a[1]))})),L=(osm?.L||[]).map(l=>({...l,p:l.g.map(a=>T.proj(a[0],a[1]))}));let k=0,c=0;
 for(const g of T.segs){const vote=(ls,R)=>{const m=new Map();for(let i=g.i0;i<=g.i1;i+=6){const o=near([T.x[i],T.z[i]],ls,R);if(o){const key=o.no?'#'+o.no:o.n;if(!key)continue;const w=m.get(key)||{c:0,o};w.c++;if(!w.o.n&&o.n)w.o=o;m.set(key,w)}}return[...m.values()].sort((a,b)=>b.c-a.c)[0]};
  if(g.k==='R'){k++;const b=vote(P,38);g.idx=k;g.no=b?b.o.no||'':'';g.df=b?b.o.d:'';g.n=b?(b.o.n||$t('Piste {n}',{n:b.o.no})):$t('Run {n}',{n:k})}
  else if(g.k==='L'){const b=vote(L,70);g.n=$t(b?b.o.n:T.sport==='skate'?'Ride back up':'Lift')}else if(g.k==='I')g.n=$t('Break');
  else{const top=g.k==='C'?g.i1:g.i0;let nm='';if(g.k!=='F'){let bd=650;for(const q of osm?.N||[]){const p=T.proj(q[1],q[2]),d=Math.hypot(p[0]-T.x[top],p[1]-T.z[top]);if(d<bd){bd=d;nm=q[0]}}}g.n=g.k==='C'?(nm?$t('Climb near {n}',{n:nm}):$t('Climb to {n} m',{n:Math.round(g.h1)})):g.k==='D'?(nm?$t('Descent near {n}',{n:nm}):$t('Descent from {n} m',{n:Math.round(g.h0)})):$t('Rolling')}}
 // laps: runs that share a start and a finish
 const R=T.segs.filter(g=>g.k==='R');for(const g of R){g.lap=R.filter(o=>Math.hypot(T.x[o.i0]-T.x[g.i0],T.z[o.i0]-T.z[g.i0])<170&&Math.hypot(T.x[o.i1]-T.x[g.i1],T.z[o.i1]-T.z[g.i1])<170)}
 T.pis=P;T.lif=L}

/* ---------- height grids ---------- */
// terrain from the rider's own altimeter: average per cell, then fill outward through a pyramid
function altimeter(T,E,n){const lv=[{n,w:new Float32Array(n*n),h:new Float32Array(n*n)}],L0=lv[0];for(let i=0;i<T.n;i++){const k=T.segs[T.s[i]].k;if(k==='L')continue;const a=Math.floor((T.x[i]/E+.5)*n),b=Math.floor((T.z[i]/E+.5)*n);if(a<1||b<1||a>=n-1||b>=n-1)continue;for(let q=-1;q<2;q++)for(let p=-1;p<2;p++){const c=(b+q)*n+a+p,w=(p||q)?.35:1;L0.w[c]+=w;L0.h[c]+=T.e[i]*w}}
 const seen=new Uint8Array(n*n);for(let i=0;i<n*n;i++)if(L0.w[i]){L0.h[i]/=L0.w[i];L0.w[i]=1;seen[i]=1}
 while(lv[lv.length-1].n>2){const p=lv[lv.length-1],m=p.n>>1,o={n:m,w:new Float32Array(m*m),h:new Float32Array(m*m)};for(let y=0;y<m;y++)for(let x=0;x<m;x++){let w=0,h=0;for(let k=0;k<4;k++){const c=(2*y+(k>>1))*p.n+2*x+(k&1);w+=p.w[c];h+=p.h[c]*p.w[c]}if(w){o.w[y*m+x]=Math.min(1,w);o.h[y*m+x]=h/w}}lv.push(o)}
 for(let l=lv.length-2;l>=0;l--){const c=lv[l],p=lv[l+1];for(let y=0;y<c.n;y++)for(let x=0;x<c.n;x++){const k=y*c.n+x;if(c.w[k]>=.999&&l===0)continue;const u=clamp(x/2-.25,0,p.n-1.001),v=clamp(y/2-.25,0,p.n-1.001),i=u|0,j=v|0,f=u-i,g=v-j,q=j*p.n+i,b=(p.h[q]*(1-f)+p.h[q+1]*f)*(1-g)+(p.h[q+p.n]*(1-f)+p.h[q+p.n+1]*f)*g;c.h[k]=c.w[k]?mix(b,c.h[k],c.w[k]):b}}
 // relax everything, holding measured cells most of the way
 const h=L0.h,keep=h.slice();for(let it=0;it<70;it++)for(let y=1;y<n-1;y++)for(let x=1+(y+it)%2;x<n-1;x+=2){const k=y*n+x,a=(h[k-1]+h[k+1]+h[k-n]+h[k+n])*.25;h[k]=seen[k]?mix(keep[k],a,.72):a}
 const D=new Float32Array(n*n).fill(1e6);for(let i=0;i<n*n;i++)if(seen[i])D[i]=0;for(let y=1;y<n;y++)for(let x=1;x<n-1;x++){const k=y*n+x;D[k]=Math.min(D[k],D[k-1]+1,D[k-n]+1,D[k-n-1]+1.414,D[k-n+1]+1.414)}for(let y=n-2;y>=0;y--)for(let x=n-2;x>0;x--){const k=y*n+x;D[k]=Math.min(D[k],D[k+1]+1,D[k+n]+1,D[k+n+1]+1.414,D[k+n-1]+1.414)}
 const cell=E/n,R=T.snow?210:230,f=new Float32Array(n*n);for(let i=0;i<n*n;i++){const u=clamp((R-D[i]*cell)/(R*.55),0,1);f[i]=u*u*(3-2*u)}return{h,f,n}}

/* ---------- live map tiles ---------- */
const DEM=(z,x,y)=>`https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`,S2=(z,x,y)=>`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/${z}/${y}/${x}.jpg`;
const AIR=[{n:'swisstopo',box:[45.82,5.95,47.81,10.49],u:(z,x,y)=>`https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg`},{n:'basemap.at',box:[46.37,9.53,49.02,17.16],u:(z,x,y)=>`https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/${z}/${y}/${x}.jpeg`}];
async function img(u,ms=15000){const c=new AbortController(),k=setTimeout(()=>c.abort(),ms);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)return null;const b=await r.blob();return await createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'}).catch(()=>createImageBitmap(b))}finally{clearTimeout(k)}}
async function pool(jobs,n,tick){let i=0,d=0;await Promise.all(Array.from({length:n},async()=>{while(i<jobs.length){await jobs[i++]();tick&&tick(++d/jobs.length)}}))}
const cvs=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
// square of E metres around the ride centre, sampled to n x n heights
async function dem(T,E,n,tick,bare){const need=E/n;let z=Math.min(16,Math.max(8,Math.round(Math.log2(T.S/(512*need)))));const N=2**z,W=N*512,cx=T.u0*W,cy=T.v0*W,half=E/T.S*W/2,x0=Math.floor((cx-half-2)/512),x1=Math.floor((cx+half+2)/512),y0=Math.floor((cy-half-2)/512),y1=Math.floor((cy+half+2)/512),cw=(x1-x0+1)*512,ch=(y1-y0+1)*512,H=new Float32Array(cw*ch),memo=new Map();
 const raw=(z,x,y)=>{const k=z+'/'+x+'/'+y;if(!memo.has(k))memo.set(k,(async()=>{const i=await img(DEM(z,x,y));if(!i)return null;const c=cvs(512,512),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(i,0,0,512,512);const d=g.getImageData(0,0,512,512).data,h=new Float32Array(262144);for(let j=0;j<262144;j++)h[j]=d[j*4]*256+d[j*4+1]+d[j*4+2]/256-32768;return h})());return memo.get(k)};
 // radar terrain without its rooftops, see Geo.bare
 const clean=async(z,x,y)=>!bare||z>12?raw(z,x,y):Geo.bareAt(raw,z,x,y,T.la0).then(h=>h===404?null:h);const cm=new Map(),tile=(z,x,y)=>{const k=z+'/'+x+'/'+y;if(!cm.has(k))cm.set(k,clean(z,x,y));return cm.get(k)};
 let ok=0;const jobs=[];for(let ty=y0;ty<=y1;ty++)for(let tx=x0;tx<=x1;tx++)jobs.push(async()=>{for(let up=0;up<=6&&z-up>=5;up++){const h=await tile(z-up,tx>>up,ty>>up);if(!h)continue;ok++;const s=2**up,ox=(tx%s)*512/s,oy=(ty%s)*512/s;for(let j=0;j<512;j++)for(let i=0;i<512;i++){const u=clamp(ox+(i+.5)/s-.5,0,510.999),v=clamp(oy+(j+.5)/s-.5,0,510.999),a=u|0,b=v|0,f=u-a,g=v-b,k=b*512+a;H[((ty-y0)*512+j)*cw+(tx-x0)*512+i]=up?(h[k]*(1-f)+h[k+1]*f)*(1-g)+(h[k+512]*(1-f)+h[k+513]*f)*g:h[j*512+i]}return}});
 await pool(jobs,6,tick);if(!ok)throw Error('no terrain');
 const h=new Float32Array(n*n),st=2*half/n;for(let j=0;j<n;j++)for(let i=0;i<n;i++){let s=0,c=0;const m=Math.max(1,Math.round(st));for(let q=0;q<m;q++)for(let p=0;p<m;p++){const u=clamp(cx-half+(i+(p+.5)/m)*st-x0*512-.5,0,cw-1.001),v=clamp(cy-half+(j+(q+.5)/m)*st-y0*512-.5,0,ch-1.001),a=u|0,b=v|0,f=u-a,g=v-b,k=b*cw+a;s+=(H[k]*(1-f)+H[k+1]*f)*(1-g)+(H[k+cw]*(1-f)+H[k+cw+1]*f)*g;c++}h[j*n+i]=s/c}return h}
async function air(T,E,n,src,tick,max){const z=Math.min(max,Math.max(8,Math.ceil(Math.log2(T.S/(256*E/n))-.25))),W=2**z*256,cx=T.u0*W,cy=T.v0*W,half=E/T.S*W/2,k=n/(2*half),c=cvs(n,n),g=c.getContext('2d',{willReadFrequently:true}),jobs=[];let ok=0;g.imageSmoothingQuality='high';
 for(let y=Math.floor((cy-half)/256);y<=(cy+half)/256;y++)for(let x=Math.floor((cx-half)/256);x<=(cx+half)/256;x++)jobs.push(async()=>{const i=await img(src(z,x,y)).catch(()=>null);if(!i)return;ok++;g.drawImage(i,(x*256-cx+half)*k,(y*256-cy+half)*k,256*k+.7,256*k+.7)});await pool(jobs,10,tick);return{c,g,ok:ok/jobs.length}}
// the same squares live() asks for, only fetched, so that the offline cache holds the ride's landscape
async function warm(raw){const T=process(raw),EI=extent(T),EO=outer(T,EI),u=[];const sq=(E,z,s,f,m=0)=>{const W=2**z*s,cx=T.u0*W,cy=T.v0*W,h=E/T.S*W/2+m*s;for(let y=Math.floor((cy-h-2)/s);y<=(cy+h+2)/s;y++)for(let x=Math.floor((cx-h-2)/s);x<=(cx+h+2)/s;x++)u.push(f(z,x,y))};
 for(const[E,n]of[[EI,1024],[EO,768]]){const z=Math.min(16,Math.max(8,Math.round(Math.log2(T.S/(512*(E/n))))));sq(E,z,512,(z,x,y)=>[0,1,2].map(k=>DEM(z-k,x>>k,y>>k)));if(Geo.inHu(T.la0,T.lo0))sq(E,Math.min(z,12),512,(z,x,y)=>[DEM(z,x,y)],1)}for(const[E,n,m]of[[EO,1024,13],[EI,2048,14]])sq(E,Math.min(m,Math.max(8,Math.ceil(Math.log2(T.S/(256*E/n))-.25))),256,(z,x,y)=>[S2(z,x,y)]);
 let ok=0;await pool(u.map(l=>async()=>{for(const a of l){const r=await fetch(a).catch(()=>null);if(r&&r.ok){await r.arrayBuffer();ok++;return}}}),4);return ok/u.length}
const mean=(d)=>{let r=0,g=0,b=0,n=0;for(let i=0;i<d.length;i+=4*37){r+=d[i];g+=d[i+1];b+=d[i+2];n++}return[r/n,g/n,b/n]};
const extent=T=>clamp(T.ext*1.45+1500,4200,32000);
// the wider landscape: far enough for the horizon, and on a long tour for the whole route
const outer=(T,EI)=>Math.max(clamp(EI*4,38000,90000),Math.min(T.ext*1.3+10000,600000));
async function live(T,say,world){
 const EI=extent(T),EO=outer(T,EI);say(.02,'Fetching elevation');
 const bare=Geo.inHu(T.la0,T.lo0)&&!(await img(DEM(13,Math.floor(T.u0*8192),Math.floor(T.v0*8192))).catch(()=>null));
 // heights and pictures come together; the bar shows the sum
 const part=[0,0,0,0],up=(i,w)=>p=>{part[i]=p*w;say(.02+part[0]+part[1]+part[2]+part[3],part[0]+part[1]<.39?'Fetching elevation':'Fetching satellite imagery')};const[hi,ho,so,si]=await Promise.all([dem(T,EI,1024,up(0,.25),bare),dem(T,EO,768,up(1,.15),bare),air(T,EO,1024,S2,up(2,.13),13),air(T,EI,2048,S2,up(3,.13),14)]);
 const lift=c=>{const g=c.g,d=g.getImageData(0,0,c.c.width,c.c.height),L=new Uint8Array(256);for(let i=0;i<256;i++)L[i]=255*Math.min(1,i/255*1.4)**.82;for(let i=0;i<d.data.length;i++)if(i%4<3)d.data[i]=L[d.data[i]];g.putImageData(d,0,0);return d};lift(so);const base=lift(si),cred=['© Mapterhorn','EOxCloudless 2024'];
 const A=!world&&AIR.find(a=>T.la0>a.box[0]&&T.la0<a.box[2]&&T.lo0>a.box[1]&&T.lo0<a.box[3]);if(A){const p=await air(T,EI,2048,A.u,p=>say(.68+p*.2,'Fetching aerial photos'),17);if(p.ok>.9){const d=p.g.getImageData(0,0,2048,2048),m=mean(d.data),w=mean(base.data),k=m.map((v,i)=>clamp(w[i]/v,.7,1.35));for(let i=0;i<d.data.length;i+=4)for(let c=0;c<3;c++)d.data[i+c]=Math.min(255,d.data[i+c]*k[c]);si.g.putImageData(d,0,0);cred.push(A.n)}}
 say(.9,'Finding the trees');const s=cvs(1024,1024),g=s.getContext('2d',{willReadFrequently:true});g.drawImage(si.c,0,0,1024,1024);const wood=(g,n,h,E)=>{const d=g.getImageData(0,0,n,n).data,f=new Float32Array(n*n);for(let i=0;i<n*n;i++){const r=d[i*4]/255,G=d[i*4+1]/255,b=d[i*4+2]/255;f[i]=clamp((.36-(r+G)/2)/.09,0,1)*(G>=r*.92?1:.2)*(b<G*1.25?1:.3)*clamp(((T.la0>46.9?1980:1950)-h[i])/140,0,1)}const o=new Float32Array(n*n);for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){const k=y*n+x;o[k]=(f[k]*2+f[k-1]+f[k+1]+f[k-n]+f[k+n])/6}return o};
 const o=cvs(768,768),og=o.getContext('2d',{willReadFrequently:true});og.drawImage(so.c,0,0,768,768);
 return{EI,EO,bare,hi:{h:hi,f:wood(g,1024,hi,EI),n:1024},ho:{h:ho,f:wood(og,768,ho,EO),n:768},ai:si.c,ao:so.c,cred}}
async function osmFetch(T,E){const d=E/2/111320,la=T.la0,lo=T.lo0,k=1/Math.cos(la*RAD),b=[la-d,lo-d*k,la+d,lo+d*k].map(v=>v.toFixed(4)).join(),w=[la-.09,lo-.13,la+.09,lo+.13].map(v=>v.toFixed(4)).join();
 const q=`[out:json][timeout:25];(${T.snow?`way["piste:type"="downhill"](${b});way["aerialway"~"gondola|chair|cable|drag|t-bar|platter|mixed|j-bar|magic"](${b});`:''}${T.foot?`way["aerialway"~"gondola|chair|cable|mixed"](${b});nwr["tourism"~"alpine_hut|wilderness_hut"]["name"](${w});node["natural"="saddle"]["name"](${w});`:''}node["natural"="peak"]["name"]["ele"](${w});node["place"~"town|village|suburb"]["name"](${w}););out tags geom;`;
 let r;for(let i=0;i<3;i++){if(i)await new Promise(k=>setTimeout(k,20000*i));r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:q})}).catch(e=>{if(i===2||!i&&location.protocol==='file:')throw e;return null});if(r&&(r.ok||r.status===400))break}if(!r||!r.ok)throw Error('Names are unavailable right now ('+r.status+')');return osmParse(await r.json())}

/* ---------- rides kept in this browser ---------- */
// two shelves: 'meta' is small and read at start, 'data' holds the tracks and is read one ride at a time.
// 'rides' is the first version's shelf; its rides move over one by one, each in a single all-or-nothing step
const BIG=['t','la','lo','e','h','p','c','tp','osm','src'],ENC={t:Float32Array,la:Int32Array,lo:Int32Array,e:Float32Array,h:Uint8Array,p:Uint16Array,c:Uint8Array,tp:Int8Array};
const meta=raw=>{const o={};for(const k in raw)if(!BIG.includes(k))o[k]=raw[k];o.N=raw.t?raw.t.length:raw.N;return o};
const enc=raw=>{const o={osm:raw.osm,...(raw.src?{src:raw.src}:{})};for(const k in ENC)if(raw[k])o[k]=ENC[k].from(raw[k],k==='la'||k==='lo'?v=>Math.round(v*1e7):k==='tp'?v=>isFinite(v)?Math.round(v):-128:k==='t'||k==='e'?undefined:v=>Math.min(k==='p'?65535:255,Math.max(0,Math.round(v))));return o};
const dec=o=>({...o,la:Float64Array.from(o.la,v=>v/1e7),lo:Float64Array.from(o.lo,v=>v/1e7),...(o.tp?{tp:Float32Array.from(o.tp,v=>v===-128?NaN:v)}:{})});
const wait={onblock:null};let con=null;
const db=()=>con=con||new Promise((ok,no)=>{const r=indexedDB.open('ridgeline',2);r.onupgradeneeded=()=>{for(const s of['meta','data'])if(!r.result.objectStoreNames.contains(s))r.result.createObjectStore(s,{keyPath:'id'})};r.onblocked=()=>wait.onblock&&wait.onblock();r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();con=null};r.result.onclose=()=>{con=null};ok(r.result)};r.onerror=()=>{con=null;no(r.error)}});
const run=async(stores,mode,f)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction(stores,mode);let out;const r=f(...stores.map(s=>t.objectStore(s)));if(r)r.onsuccess=()=>{out=r.result};t.oncomplete=()=>ok(out);t.onerror=t.onabort=()=>no(t.error||Error('Storage is not available.'))})};
async function moveOld(){const d=await db();if(!d.objectStoreNames.contains('rides'))return;for(const id of await run(['rides'],'readonly',s=>s.getAllKeys())){const o=await run(['rides'],'readonly',s=>s.get(id));if(!o?.raw?.t)continue;await run(['rides','data','meta'],'readwrite',(s,a,m)=>{a.put({id,...enc(o.raw)});m.put({id,raw:meta(o.raw)});s.delete(id)})}}
const store={wait,meta,
 all:async()=>{await moveOld().catch(e=>console.error('moving rides',e));return run(['meta'],'readonly',s=>s.getAll())},
 // with a track both shelves are written, without one only the summary
 put:({id,raw})=>raw.t?run(['data','meta'],'readwrite',(a,m)=>{a.put({id,...enc(raw)});m.put({id,raw:meta(raw)})}):run(['meta'],'readwrite',m=>{m.put({id,raw:meta(raw)})}),
 full:async id=>{const[a,m]=[await run(['data'],'readonly',s=>s.get(id)),await run(['meta'],'readonly',s=>s.get(id))];if(!a||!m)throw Error('This ride is no longer on this device.');const{id:_,...o}=dec(a);return{...m.raw,...o}},
 del:id=>run(['data','meta'],'readwrite',(a,m)=>{a.delete(id);m.delete(id)})};
return{parse,read,fit,unzip,pack,unpack,process,kind,SPORTS,name,osmParse,osmFetch,altimeter,live,warm,extent,dem,store,mu,mv,EQ}})();
if(typeof module!=='undefined')module.exports=Core;
