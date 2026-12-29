// Cihaz içi temel motor: LUFS, yaklaşık True Peak, spektrum, EQ, kompresör, limiter
async function render(buf,build){const o=new OfflineAudioContext(2,buf.length,48000),s=o.createBufferSource();s.buffer=buf;build(o,s).connect(o.destination);s.start();return o.startRendering()}
const F=(o,type,f,g=0,q=.7)=>{const n=o.createBiquadFilter();n.type=type;n.frequency.value=f;n.gain.value=g;n.Q.value=q;return n};
const chain=(s,...n)=>n.reduce((a,b)=>a.connect(b),s);
const chans=b=>[b.getChannelData(0),b.getChannelData(b.numberOfChannels>1?1:0)];
async function loud(b){const k=chans(await render(b,(o,s)=>chain(s,F(o,'highshelf',1682,4),F(o,'highpass',38,0,-6))));
const z=[];for(let i=0;i+19200<=b.length;i+=4800){let e=0;for(const c of k)for(let j=i;j<i+19200;j++)e+=c[j]*c[j];z.push(e/19200)}
const L=e=>-.691+10*Math.log10(e+1e-12),mean=a=>a.reduce((x,y)=>x+y,0)/(a.length||1),g=z.filter(e=>L(e)>-70),t=L(mean(g))-10;return L(mean(g.filter(e=>L(e)>t)))}
function peakAt(c,i){const a=c[i-1]||0,b=c[i],d=c[i+1]||0,e=c[i+2]||0;let m=Math.abs(b);for(const t of[.25,.5,.75])m=Math.max(m,Math.abs(b+.5*t*(d-a+t*(2*a-5*b+4*d-e+t*(3*(b-d)+e-a)))));return m}
function spectrum(x){const N=4096,edges=[...Array(61)].map((_,i)=>25*800**(i/60)),P=new Float64Array(N/2);
const step=Math.max(N,Math.floor(x.length/60));for(let s=0;s+N<x.length;s+=step){const re=new Float64Array(N),im=new Float64Array(N);
for(let i=0,j=0;i<N;i++){re[j]=x[s+i]*(.5-.5*Math.cos(2*Math.PI*i/N));let m=N>>1;while(m&&j&m){j^=m;m>>=1}j|=m}
for(let l=2;l<=N;l*=2)for(let i=0;i<N;i+=l)for(let k=0;k<l/2;k++){const w=-2*Math.PI*k/l,c=Math.cos(w),d=Math.sin(w),a=i+k,b=a+l/2,tr=re[b]*c-im[b]*d,ti=re[b]*d+im[b]*c;re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti}
for(let i=0;i<N/2;i++)P[i]+=re[i]**2+im[i]**2}
const hz=48000/N,sum=(a,b)=>{let s=0;for(let i=Math.floor(a/hz);i<Math.max(Math.floor(b/hz),Math.floor(a/hz)+1);i++)s+=P[i];return s};
return{spec:edges.slice(0,60).map((a,i)=>10*Math.log10(sum(a,edges[i+1])/Math.max(1,(edges[i+1]-a)/hz)+1e-20)),share:(a,b)=>10*Math.log10(sum(a,b)/sum(20,18000)+1e-12)}}
async function measure(b){const[l,r]=chans(b);let tp=0,pk=0,sq=0,lr=0,ll=0,rr=0,clip=0,run=0;const m=new Float32Array(b.length);
for(let i=0;i<b.length;i++){m[i]=(l[i]+r[i])/2;tp=Math.max(tp,peakAt(l,i),peakAt(r,i));const a=Math.max(Math.abs(l[i]),Math.abs(r[i]));pk=Math.max(pk,a);run=a>=.999?run+1:0;if(run==3)clip++;sq+=(l[i]**2+r[i]**2)/2;lr+=l[i]*r[i];ll+=l[i]**2;rr+=r[i]**2}
const s=spectrum(m),n=v=>+v.toFixed(2),o={lufs:n(await loud(b)),true_peak:n(20*Math.log10(tp+1e-12)),crest:n(20*Math.log10(pk/Math.sqrt(sq/b.length+1e-20))),clipped_runs:clip,correlation:n(lr/Math.sqrt(ll*rr+1e-20)),spectrum:s.spec,bands:{bass:n(s.share(20,120)),lowmid:n(s.share(200,500)),harsh:n(s.share(2500,6000))}};
o.issues=[[o.bands.lowmid>-7,'Çamurluluk'],[o.bands.harsh>-11,'Sert tizler'],[o.bands.bass>-2,'Bas fazla'],[o.bands.bass<-9,'Bas zayıf'],[clip>0,'Clipping'],[o.true_peak>-1,'True Peak yüksek'],[o.correlation<.2,'Mono uyumluluğu zayıf'],[o.crest<8,'Dinamik sıkışmış']].filter(x=>x[0]).map(x=>x[1]);return o}
function wav(c){const n=c[0].length,v=new DataView(new ArrayBuffer(44+n*6)),t=(p,s)=>[...s].forEach((h,i)=>v.setUint8(p+i,h.charCodeAt(0)));
t(0,'RIFF');v.setUint32(4,36+n*6,true);t(8,'WAVEfmt ');[[16,16,4],[20,1,2],[22,2,2],[24,48000,4],[28,288000,4],[32,6,2],[34,24,2],[40,n*6,4]].forEach(([p,x,s])=>s==4?v.setUint32(p,x,true):v.setUint16(p,x,true));t(36,'data');
let p=44;for(let i=0;i<n;i++)for(const d of c){const x=Math.round(Math.max(-1,Math.min(1,d[i]))*8388607);v.setUint8(p++,x&255);v.setUint8(p++,x>>8&255);v.setUint8(p++,x>>16&255)}return new Blob([v],{type:'audio/wav'})}
async function offlineMaster(file,target){const ac=new(window.AudioContext||webkitAudioContext)({sampleRate:48000}),src=await ac.decodeAudioData(await file.arrayBuffer());ac.close();
if(src.duration>480)throw Error('Cihaz içi motor en çok 8 dakikalık dosya işler.');
const before=await measure(src),b=before.bands,mud=-Math.min(3,Math.max(0,b.lowmid+7)*.7),harsh=-Math.min(3,Math.max(0,b.harsh+11)*.6),bass=Math.max(-3,Math.min(2.5,(-5-b.bass)*.4));
const y=await render(src,(o,s)=>{const g=o.createGain();g.gain.value=10**((-18-before.lufs)/20);const c=o.createDynamicsCompressor();c.threshold.value=-18;c.ratio.value=1.8;c.attack.value=.02;c.release.value=.15;return chain(s,g,F(o,'highpass',25,0,-3),F(o,'peaking',300,mud,1),F(o,'peaking',3500,harsh,1.2),F(o,'lowshelf',100,bass),c)});
const gain=10**((target-await loud(y))/20),[l,r]=chans(y),ceil=10**(-1.3/20),N=y.length,g=new Float32Array(N);let e=1;const rel=Math.exp(-1/4800);
for(let i=0;i<N;i++){l[i]*=gain;r[i]*=gain}
for(let i=0;i<N;i++){const need=Math.min(1,ceil/(Math.max(peakAt(l,i),peakAt(r,i))+1e-12));e=Math.min(need,1-(1-e)*rel);g[i]=e}
e=1;const att=Math.exp(-1/48);for(let i=N-1;i>=0;i--){e=Math.min(g[i],1-(1-e)*att);l[i]*=e;r[i]*=e}
const after=await measure(y);return{name:file.name,before,after,url:URL.createObjectURL(wav([l,r])),steps:[`EQ: 300 Hz ${mud.toFixed(1)} dB, 3,5 kHz ${harsh.toFixed(1)} dB, bas ${bass.toFixed(1)} dB`,'Tek bant kompresör 1.8:1',`Limiter, hedef ${target} LUFS (çevrimdışı modda multiband, de-esser ve saturation yok)`]}}
