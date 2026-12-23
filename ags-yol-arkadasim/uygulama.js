{
/* ---------- Temel ---------- */
const $=(s,e=document)=>e.querySelector(s),app=$('#app');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const md=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
const kar=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const yuz=(a,b)=>b?Math.round(a/b*100):0,sec=a=>a[Math.floor(Math.random()*a.length)];
const KONU=['Eğitimin temelleri','Öğretim yöntem ve teknikleri','Sınıf yönetimi','Program okuryazarlığı','Ölçme ve değerlendirme','Öğrenme psikolojisi','Gelişim psikolojisi','Rehberlik','Öğretim teknolojileri','Türk Millî Eğitim Sistemi','Maarif Modeli'];
const HARF='ABCDE';
/* Günler yerel saate göre tam sayı olarak tutulur */
const gunNo=(d=new Date())=>Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5);
const gunAd=n=>new Date(n*864e5).toISOString().slice(0,10); // n zaten yerel gün numarası
const tarih=(n,o)=>new Date(n*864e5).toLocaleDateString('tr-TR',{timeZone:'UTC',...o});
const gunOku=s=>/^\d{4}-\d\d-\d\d$/.test(s||'')?Date.parse(s+'T00:00:00Z')/864e5:null;

/* ---------- Kayıt: önce cihazda, sonra hesapta. Birleştirme hiçbir ilerlemeyi silmez ---------- */
const AD=['profil','soru','kart','gun','deneme','not'],YER='ags-yol-v1';
const bos=()=>({uid:'',profil:{e:0,t:0,sinav:'',neden:'',hedef:20},...Object.fromEntries(AD.slice(1).map(a=>[a,{e:0,m:{}}]))});
let S=bos();
try{const x=JSON.parse(localStorage.getItem(YER));if(x?.profil)S={...S,...x}}catch{}
const yerel=()=>{try{localStorage.setItem(YER,JSON.stringify(S))}catch{}};
const enb=(a,b)=>{const o={...a};for(const k in b)o[k]=Math.max(o[k]||0,b[k]);return o};
const BIR={soru:(a,b)=>a[0]!==b[0]?(a[0]>b[0]?a:b):(a[4]>=b[4]?a:b),kart:(a,b)=>a[2]>=b[2]?a:b,gun:enb,deneme:a=>a,not:(a,b)=>Math.max(a,b)};
function birles(ad,a,b){
 if(!b)return a;if((a.e||0)!==(b.e||0))return (a.e||0)>(b.e||0)?a:b;
 if(ad==='profil')return a.t>=b.t?a:b;
 const m={...b.m};for(const k in a.m)m[k]=k in m?BIR[ad](a.m[k],m[k]):a.m[k];return{e:a.e||0,m}}
const ayni=(a,b)=>{if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(x=>ayni(a[x],b[x]))};
const dolu=(ad,d)=>d.e>0||(ad==='profil'?d.t>0:Object.keys(d.m).length>0);
const REF={},hazir={},saat={},yazan={},deneSay={};let durum='bagla',sample=null;
function kaydet(...ad){yerel();for(const a of ad){clearTimeout(saat[a]);saat[a]=setTimeout(()=>yaz(a),900)}}
async function yaz(a){
 if(!hazir[a]||!dolu(a,S[a]))return;if(yazan[a]){yazan[a]=2;return}
 yazan[a]=1;const v=JSON.parse(JSON.stringify(S[a]));
 try{await REF[a].set(v);deneSay[a]=0;setDurum('hesap')}
 catch{setDurum('hata');if((deneSay[a]=(deneSay[a]||0)+1)<4){clearTimeout(saat[a]);saat[a]=setTimeout(()=>yaz(a),2e4)}}
 const y=yazan[a];yazan[a]=0;if(y===2)yaz(a)}
const DUR={bagla:'Hesabına bağlanıyor…',hesap:'İlerlemen hesabında saklanıyor.',yerel:'İlerlemen şu an yalnızca bu cihazda saklanıyor.',hata:'Hesabına kaydedilemedi; cihazda duruyor, yeniden denenecek.'};
function setDurum(d){durum=d;const e=$('#durum');if(e)e.textContent=DUR[d]}
async function bagla(){
 if(!window.claude?.use)return setDurum('yerel');
 claude.use('sample').then(s=>{sample=s;if(s)document.body.classList.add('cl-var');document.querySelectorAll('[data-cl]').forEach(e=>e.hidden=!s)}).catch(()=>{});
 try{
  const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);const id=db&&user&&await user.id();
  if(!id)return setDurum('yerel');
  if(S.uid&&S.uid!==id){S=bos();Q=null;oturum()}
  S.uid=id;yerel();
  for(const a of AD){REF[a]=db.doc('data/users/'+id+'/'+a);
   REF[a].onSnapshot(s=>{
    const u=s.exists?s.data():null,y=birles(a,S[a],u),degisti=!ayni(y,S[a]);
    S[a]=JSON.parse(JSON.stringify(y));if(degisti){yerel();if(!alt)ciz(true)}
    if(!s.metadata?.fromCache){hazir[a]=true;if(durum==='bagla')setDurum('hesap');if(!ayni(S[a],u||{}))kaydet(a)}
   },()=>setDurum('hata'))}
 }catch{setDurum('yerel')}}

/* ---------- Ölçümler ---------- */
let D={sorular:[],kartlar:[],dy:[]},SO={},KA={};
const bugun=()=>S.gun.m[gunAd(gunNo())]||{};
function gunEkle(o){const k=gunAd(gunNo()),g={...S.gun.m[k]},once=xp();for(const x in o)g[x]=(g[x]||0)+o[x];S.gun.m[k]=g;kaydet('gun');
 if(sev(xp()).i>sev(once).i)toast('Yeni seviye: '+sev(xp()).ad+'!')}
const xp=()=>Object.values(S.gun.m).reduce((t,g)=>t+(g.x||0),0);
const SEV=[[0,'Yola çıkan'],[250,'Meraklı'],[750,'Çalışkan'],[1500,'Azimli'],[3000,'Kararlı'],[5000,'Usta'],[8000,'Yol gösteren'],[12000,'Sınıfın yıldızı']];
const sev=x=>{let i=0;while(SEV[i+1]&&x>=SEV[i+1][0])i++;return{i,ad:SEV[i][1],son:SEV[i+1]?.[0]}};
/* Seri: arka arkaya çalışılan günler. Yedi günde bir, tek günlük ara seriyi bozmaz. */
function seri(m=S.gun.m,b=gunNo()){const v=n=>(m[gunAd(n)]?.x||0)>0;let n=v(b)?b:b-1,say=0,izin=null;
 for(;;n--){if(v(n)){say++;continue}if(izin!==null&&izin-n<7)break;if(!v(n-1))break;izin=n}return say}
const kS=t=>D.sorular.filter(q=>q.t===t);
const usta=t=>{const q=kS(t);return yuz(q.filter(x=>S.soru.m[x.id]?.[2]>0).length,q.length)};
const basari=t=>{let g=0,d=0;for(const q of kS(t)){const e=S.soru.m[q.id];if(e){g+=e[0];d+=e[1]}}return{g,d,y:yuz(d,g)}};
const yanlislar=()=>D.sorular.filter(q=>S.soru.m[q.id]?.[3]);
const okunan=()=>KONU.map((_,t)=>t).filter(t=>S.not.m[t]);
const siradaki=()=>{const o=KONU.findIndex((_,t)=>!S.not.m[t]);if(o>=0)return o;return KONU.map((_,t)=>[usta(t),t]).sort((a,b)=>a[0]-b[0])[0][1]};
function cevapla(q,ok){const e=S.soru.m[q.id]||[0,0,0,0,0],r=ok?e[2]+1:0;
 S.soru.m[q.id]=[e[0]+1,e[1]+(ok?1:0),r,ok?(r>=2?0:e[3]):1,Date.now()];kaydet('soru');gunEkle({q:1,d:ok?1:0,x:ok?10:3})}
/* Zayıf ve görülmemiş sorulara öncelik verir */
function secim(havuz,n){return havuz.map(q=>{const e=S.soru.m[q.id];return[Math.random()*1.5+(!e?1.2:e[3]?1.8:e[2]===0?1.4:e[2]===1?.5:0),q]}).sort((a,b)=>b[0]-a[0]).slice(0,n).map(x=>x[1])}
const ARA=[0,1,3,7,16,35];
function kuyruk(){const b=gunNo(),v=D.kartlar.filter(k=>S.kart.m[k.id]&&S.kart.m[k.id][1]<=b).slice(0,40);
 const y=Math.max(0,10-(bugun().yk||0)),o=okunan(),yeni=D.kartlar.filter(k=>!S.kart.m[k.id]).sort((a,c)=>(o.includes(c.t)-o.includes(a.t))||0).slice(0,y);
 return[...v,...yeni].map(k=>k.id)}
const ROZET=()=>{const g=Object.values(S.gun.m),t=k=>g.reduce((a,x)=>a+(x[k]||0),0),kur=Object.values(S.soru.m).filter(e=>e[0]>e[1]&&!e[3]).length;return[
 ['İlk adım','İlk sorunu çöz',t('q'),1],['Üç gün üst üste','3 günlük seri',seri(),3],['Bir hafta','7 günlük seri',seri(),7],['Bir ay','30 günlük seri',seri(),30],
 ['Yüzler kulübü','100 soru',t('q'),100],['Beş yüzler','500 soru',t('q'),500],['Not kurdu','11 konunun notunu oku',okunan().length,11],['Kart ustası','200 kart tekrarı',t('k'),200],
 ['Yanlış avcısı','10 yanlışını düzelt',kur,10],['Maratoncu','İlk denemeyi bitir',Object.keys(S.deneme.m).length,1],['Derin odak','10 odak turu',t('o'),10],['Yolun sonu','11 durağı geç',KONU.filter((_,i)=>usta(i)>=60).length,11]]};

/* ---------- Mesajlar ---------- */
const SOZ={ilk:['Yol uzun görünebilir; bugün yalnızca ilk adımı atıyoruz.'],
 basla:['Bugünün işi belli. Kartlardan başla, gerisi gelir.','Mükemmel bir gün gerekmiyor, küçük bir başlangıç yeter.','Dün ne olduysa oldu. Bugünkü 10 soru bugünün.','Zor gelen konudan değil, kolay gelenden başla.'],
 yolda:['Başladın bile. En zor kısmı geride kaldı.','Güzel gidiyor, bir adım daha.','Az kaldı; planın kalanı kısa.'],
 bitti:['Bugünün planı tamam. Dinlenmek de çalışmanın parçası.','Hepsi bitti! Yarınki sen bugünkü sana teşekkür edecek.'],
 ara:['Ara vermek yolu silmez; kaldığın durak seni bekliyordu.','Döndün, önemli olan bu. Beş dakikayla ısınalım.'],
 iyi:['Harika sonuç! Bu konu oturuyor.','Çok iyi. Birkaç gün sonra kısa bir tekrar bunu kalıcı yapar.'],
 orta:['Sağlam bir temel var. Yanlışlara bak, fark hızla kapanır.','İyi yoldasın. Kaçırdıkların artık yanlış defterinde.'],
 zor:['Bu test sana neye bakman gerektiğini gösterdi; işe yaradı.','Yanlışlar sınavda değil, burada çıktı. İyi haber bu.']};
const gunSoz=l=>l[gunNo()%l.length];
function gunMesaj(){const g=bugun(),b=gunNo();if(!Object.keys(S.gun.m).length)return SOZ.ilk[0];
 if(plan().every(p=>p.bit))return gunSoz(SOZ.bitti);if(g.x)return gunSoz(SOZ.yolda);
 return S.gun.m[gunAd(b-1)]?.x||S.gun.m[gunAd(b-2)]?.x?gunSoz(SOZ.basla):gunSoz(SOZ.ara)}
function toast(s){const e=$('#toast');e.textContent=s;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,3500)}
const onay=(s,evet='Evet')=>new Promise(r=>{const d=$('#onay');$('p',d).textContent=s;$('[value="1"]',d).textContent=evet;d.returnValue='0';d.showModal();d.onclick=e=>{const v=e.target.closest('button')?.value;if(v)d.close(v)};d.onclose=()=>r(d.returnValue==='1')});

/* ---------- Bugün ---------- */
function plan(){const g=bugun(),t=siradaki(),h=S.profil.hedef,ku=kuyruk().length;return[
 {a:'kart',ad:'Kart tekrarı',s:ku?ku+' kart hazır':'Bugünkü kartlar tamam',bit:(g.k||0)>=15||((g.k||0)>0&&!ku)},
 {a:'konu',v:t,ad:S.not.m[t]?'Tekrar: '+KONU[t]:'Yeni konu: '+KONU[t],s:(g.n||0)?'Bugün konu çalıştın':'Kısa not ve 5 soru',bit:(g.n||0)>0},
 {a:'plantest',ad:'Günlük sorular',s:Math.min(g.q||0,h)+' / '+h+' soru',bit:(g.q||0)>=h}]}
const sahne=()=>{const n=gunOku(S.profil.sinav),k=n===null?null:n-gunNo();return`<svg viewBox="0 0 720 300" role="img" aria-label="${k===null?'Okula giden yol':'Sınava '+k+' gün'}">
<circle cx="548" cy="62" r="34" fill="var(--ay)"/><path d="M40 78q14-24 38-14 16-26 42-6 26-4 28 20zM610 128q12-20 32-12 14-20 36-4 20-2 22 16z" fill="#fff" opacity=".75"/>
<path d="M-1400 210Q-900 90-500 170T0 190Q120 110 260 170T500 140T720 180Q900 220 1150 150T2100 190V302H-1400z" fill="var(--t1)"/><path d="M-1400 230Q-700 170-360 226T0 226Q170 160 360 206T720 196Q1000 170 1300 220T2100 210V302H-1400z" fill="var(--t2)"/>
<path d="M452 178c-60 18-20 30-70 44s-140 22-100 78h170c-50-44 30-52 62-74 24-18-30-28-34-48z" fill="var(--yolr)"/>
<path d="M466 184c-40 18-8 30-50 46s-104 34-62 70" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="12 11"/>
<path d="M-1400 262Q-700 230-200 268T0 262Q90 226 200 262T330 302H-1400zM720 236q-120 0-190 66H2100V262Q1400 210 720 236z" fill="var(--t3)"/>
<g><path d="M420 128h108v54H420z" fill="#fff4dc"/><path d="M500 128h28v54h-28z" fill="#ecd9b2"/><path d="M410 130l64-38 64 38z" fill="var(--mercan)"/><path d="M464 156h20v26h-20z" fill="#0b6480"/><path d="M431 142h18v16h-18zM498 142h18v16h-18z" fill="#7cc9de"/><path d="M474 94V58" stroke="#12303d" stroke-width="4"/><path d="M475 58h32v20h-32z" fill="#e30a17"/><circle cx="487" cy="68" r="5.6" fill="#fff"/><circle cx="489" cy="68" r="4.5" fill="#e30a17"/><path d="m492 68 4.500-1.500-2.800 3.800v-4.600l2.800 3.800z" fill="#fff"/></g>
<g><path d="M588 214v44M612 220v44" stroke="#6d4c34" stroke-width="8"/><circle cx="588" cy="196" r="27" fill="var(--t3)"/><circle cx="614" cy="206" r="22" fill="var(--t2)"/></g>
${k===null?'':`<g><path d="M222 190v96" stroke="#6d4c34" stroke-width="10"/><path d="M152 112h132l24 40-24 40H152a10 10 0 0 1-10-10v-60a10 10 0 0 1 10-10z" fill="var(--deniz)" stroke="#fff" stroke-width="5"/>${k>0?`<text class="tabela" x="218" y="156">${k}</text><text class="tabela k" x="218" y="178">gün kaldı</text>`:`<text class="tabela k" x="218" y="150">${k===0?'Bugün':'Sınav'}</text><text class="tabela k" x="218" y="172">${k===0?'başarılar!':'geride kaldı'}</text>`}</g>`}</svg>`};
function vBugun(){const p=plan(),x=xp(),l=sev(x),g=bugun(),ilk=!S.profil.t,n=gunOku(S.profil.sinav),kal=n===null?0:n-gunNo(),eksik=KONU.filter((_,t)=>usta(t)<60).length,bos2=!g.x&&S.profil.neden&&Object.keys(S.gun.m).length&&!S.gun.m[gunAd(gunNo()-1)]?.x;
return`<section class="sahne"><div class="w"><h1 tabindex="-1">${esc(tarih(gunNo(),{day:'numeric',month:'long',weekday:'long'}))}</h1><p>${esc(gunMesaj())}</p></div>${sahne()}</section>
<section class="serit"><div class="w"><div><b>${seri()} gün</b><span>seri</span></div><div><b>${x}</b><span>puan</span></div><div><b>${esc(l.ad)}</b><span>${l.son?(l.son-x)+' puan sonra yeni seviye':'en üst seviye'}</span></div></div></section>
<div class="w">${Q&&!Q.bitti?`<div class="kutu sari"><h3>Yarım kalan: ${esc(Q.baslik)}</h3><p>${Q.pos+1}. sorudasın.</p><div class="dizi"><button class="btn ana" data-a="devam">Devam et</button><button class="btn" data-a="sil">Bırak</button></div></div>`:''}
${bos2?`<div class="kutu sari"><h3>Neden başlamıştın?</h3><p>${esc(S.profil.neden)}</p></div>`:''}
<section class="sec"><h2>Bugünün planı</h2><ul class="plan">${p.map(y=>`<li><button class="${y.bit?'bit':''}" data-a="${y.a}" data-v="${y.v??''}"><i></i><span><b>${esc(y.ad)}</b><small>${esc(y.s)}</small></span><em>${y.bit?'Tamam':'Başla'}</em></button></li>`).join('')}</ul>
<div class="dizi"><button class="btn deniz" data-a="bes">Sadece 5 dakikam var</button><button class="btn" data-a="odak">Odak sayacı</button></div></section>
${ilk?`<section class="sec"><h2>Yolunu kur</h2>${ayarForm()}</section>`:kal>0&&eksik?`<section class="sec"><h2>Tempo</h2><p>Sınava kadar ${eksik} durak var. ${kal>=14?`Ortalama ${Math.max(1,Math.floor(kal/eksik))} günde bir durak geçersen son güne sıkışmazsın.`:'Yeni konudan çok yanlış defterine ve denemelere ağırlık ver.'}</p></section>`:!S.profil.sinav?`<p class="sec"><button class="btn" data-a="ayar">Sınav tarihini ekle</button></p>`:''}</div>`}
const ayarForm=()=>`<form id="fayar"><label for="a-sinav">Sınav tarihin</label><input type="date" id="a-sinav" value="${esc(S.profil.sinav)}"><p class="kucuk soft">Kesinleşmediyse tahminî gir, sonra değiştir.</p>
<label for="a-hedef">Günlük soru hedefi</label><select id="a-hedef">${[10,20,30,40,60].map(h=>`<option value="${h}"${h===S.profil.hedef?' selected':''}>${h} soru</option>`).join('')}</select>
<label for="a-neden">Neden öğretmen olmak istiyorsun?</label><textarea id="a-neden" maxlength="400" placeholder="Zor günlerde bunu sana hatırlatacağım.">${esc(S.profil.neden)}</textarea><button class="btn ana tam" style="margin-top:14px">Kaydet</button></form>`;
const bant=(b,p='',g='')=>`<section class="band"><div class="w">${g?`<button class="geri" data-a="geri">${esc(g)}</button>`:''}<h1 tabindex="-1">${esc(b)}</h1>${p?`<p>${esc(p)}</p>`:''}`;
const vAyar=()=>`${bant('Ayarlar','','Geri')}</div></section><div class="w">${ayarForm()}<section class="sec"><h2>Kayıt</h2><p id="durum">${DUR[durum]}</p><div class="dizi"><button class="btn" data-a="sifirla">İlerlemeyi sıfırla</button></div></section>
<section class="sec"><h2>İçerik hakkında</h2><p>Konular ÖSYM'nin 2026 AGS konu dağılımındaki sıraya dayanır. Sorular çalışma için yazılmıştır, çıkmış soru değildir. Mevzuat ve Maarif Modeli ayrıntılarını sınavdan önce resmî metinlerden de kontrol et.</p></section></div>`;

/* ---------- Çalış ---------- */
const vCalis=()=>`${bant('Çalış','Kısa notlar, bilgi kartları ve en çok karışan kavramlar.')}</div></section><div class="w">
<section class="sec kose"><button data-a="kart"><b>Kart tekrarı</b><small>${kuyruk().length} kart bugün hazır</small></button><button class="g" data-a="ikili" data-v="0"><b>Karıştırılanlar</b><small>${IKILILER.length} kavram ikilisi</small></button></section>
<section class="sec"><h2>Konular</h2>${KONU.map((k,t)=>`<a class="sat" href="#konu-${t+1}"><span><b>${t+1}. ${k}</b><small>${esc(NOTLAR[t].ozet)}</small></span><em>${S.not.m[t]?'Okundu':'Oku'}</em></a>`).join('')}</section></div>`;
const HEDEF=(()=>{const h=(x,p,a,b)=>`<g transform="translate(${x},52)"><g fill="none" stroke="var(--mercan)" stroke-width="8" opacity=".45"><circle r="44"/><circle r="27"/></g><circle r="9" fill="var(--mercan)" opacity=".6"/>${p.map(q=>`<circle cx="${q[0]}" cy="${q[1]}" r="4.500" fill="var(--link)"/>`).join('')}<text y="72">${a}</text><text y="90">${b}</text></g>`;
return`<svg class="hdf" viewBox="0 0 360 150" role="img" aria-label="Üç hedef tahtası: dağınık atış güvenilir ve geçerli değil, kenarda toplu atış güvenilir ama geçerli değil, merkezde toplu atış ikisi de">${h(60,[[-30,-22],[28,-28],[-24,30],[34,18],[4,38]],'Güvenilmez','Geçersiz')+h(180,[[24,-26],[30,-22],[27,-31],[33,-28],[28,-24]],'Güvenilir','Geçersiz')+h(300,[[-3,2],[4,-4],[2,5],[-5,-3],[6,3]],'Güvenilir','Geçerli')}</svg>`})();
const BLOK={h:t=>`<h3>${esc(t)}</h3>`,p:t=>`<p>${md(t)}</p>`,l:a=>`<ul>${a.map(x=>`<li>${md(x)}</li>`).join('')}</ul>`,
 s:a=>`<ol class="ad">${a.map(([b,s])=>`<li><b>${esc(b)}</b><span>${md(s)}</span></li>`).join('')}</ol>`,k:a=>`<div class="kl">${a.map(([b,s])=>`<div><b>${esc(b)}</b><span>${md(s)}</span></div>`).join('')}</div>`,
 m:a=>`<div class="mr">${a.map(([b,s],i)=>`<div style="padding-bottom:${10+i*26}px"><b>${esc(b)}</b>${md(s)}</div>`).join('')}</div>`,py:a=>`<div class="py">${a.map((b,i)=>`<div style="width:${Math.round(42+58*i/(a.length-1))}%">${esc(b)}</div>`).join('')}</div>`,
 x:(st,sr,h)=>`<div class="x4"><span></span>${st.map(x=>`<span>${esc(x)}</span>`).join('')}${sr.map((x,i)=>`<span>${esc(x)}</span>`+[0,1].map(j=>{const c=h[i*2+j];return`<div class="${c[2]?'p':''}"><b>${esc(c[0])}</b>${c[1]?'Davranış '+esc(c[1]):''}</div>`}).join('')).join('')}</div>`,
 hedef:()=>HEDEF,key:t=>`<div class="im"><b>Akılda tut</b>${md(t)}</div>`,trap:t=>`<div class="im tr"><b>Sınav tuzağı</b>${md(t)}</div>`};
function vKonu(t){const n=NOTLAR[t],ik=IKILILER.map((p,i)=>[p,i]).filter(x=>x[0].t===t);return`${bant(KONU[t],n.ozet,'Konular')}</div></section><article class="w nt">${n.b.map(([k,...a])=>BLOK[k](...a)).join('')}
${ik.length?`<h3>Karıştırma</h3>${ik.map(([p,i])=>`<button class="sat" data-a="ikili" data-v="${i}"><b>${esc(p.a)} ile ${esc(p.b)}</b><em>Karşılaştır</em></button>`).join('')}`:''}
<div class="dizi" style="margin-top:24px"><button class="btn ana tam" data-a="okudum" data-v="${t}">Okudum, 5 soruyla pekiştir</button><button class="btn" data-a="konukart" data-v="${t}">Bu konunun kartları</button></div></article>`}
let ik={i:0,c:{}};
function vIkili(){const p=IKILILER[ik.i];return`${bant('Karıştırılanlar',KONU[p.t],'Geri')}</div></section><div class="w"><section class="sec"><h2>${esc(p.a)} ile ${esc(p.b)}</h2><table><thead><tr><td></td><th>${esc(p.a)}</th><th>${esc(p.b)}</th></tr></thead><tbody>${p.r.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></section>
<section class="sec"><h2>Hangisi?</h2>${p.o.map(([s,d],i)=>{const c=ik.c[i];return`<div class="kutu"><p style="font-weight:700">${esc(s)}</p><div class="iki sik" style="margin-top:10px">${['a','b'].map(h=>`<button style="grid-template-columns:1fr" data-a="ikcvp" data-v="${i}${h}" class="${c?(h===d?'d':h===c?'y':''):''}"${c?' disabled':''}>${esc(p[h])}</button>`).join('')}</div>${c?`<p style="margin-top:8px;font-weight:800">${c===d?'Doğru!':'Doğrusu: '+esc(p[d])}</p>`:''}</div>`}).join('')}
<div class="dizi"><button class="btn" data-a="ikili" data-v="${(ik.i+IKILILER.length-1)%IKILILER.length}">Önceki</button><button class="btn deniz" data-a="ikili" data-v="${(ik.i+1)%IKILILER.length}">Sonraki ikili</button></div></section></div>`}

/* ---------- Kartlar ---------- */
let K=null;
function kartBas(ids,b){if(!ids.length)return toast('Bugünkü kartlar bitti. Yarın yenileri hazır olacak.');K={ids,p:0,ac:false,b,say:0,bil:0};git('kart')}
function vKart(){if(K.p>=K.ids.length)return`${bant('Kartlar bitti',K.say+' tekrar yaptın, '+K.bil+' kez bildin.')}</div></section><div class="w"><p class="sec">Zorlandıkların yarın, bildiklerin birkaç gün sonra yeniden çıkacak.</p><div class="dizi"><button class="btn ana" data-a="geri">Tamam</button><button class="btn" data-a="kart">Başka kart var mı?</button></div></div>`;
const k=KA[K.ids[K.p]],e=S.kart.m[k.id],ar=ARA[Math.min(5,(e?e[0]:1)+1)];return`${bant(K.b,(K.p+1)+' / '+K.ids.length,'Bitir')}</div></section><div class="w"><div class="fk"><small>${KONU[k.t]}</small><b>${esc(k.o)}</b>${K.ac?`<p>${esc(k.a)}</p>`:''}</div>
${K.ac?`<div class="uc"><button class="btn" data-a="kc" data-v="0">Bilemedim<small>birazdan</small></button><button class="btn" data-a="kc" data-v="1">Zorlandım<small>yarın</small></button><button class="btn deniz" data-a="kc" data-v="2">Bildim<small>${ar===1?'yarın':ar+' gün sonra'}</small></button></div><div class="dizi" data-cl ${sample?'':'hidden'}><button class="btn" data-a="basit">Daha basit anlat</button></div><div id="cl"></div>`:`<button class="btn ana tam" style="margin-top:14px" data-a="kac">Cevabı göster</button>`}</div>`}
function kartCevap(v){const id=K.ids[K.p],e=S.kart.m[id],b=gunNo(),kt=e?e[0]:1,n=v===2?Math.min(5,kt+1):v===1?Math.max(1,kt):0;
 S.kart.m[id]=[n,b+(v===2?ARA[n]:v),Date.now()];kaydet('kart');gunEkle({k:1,yk:e?0:1,x:v?3:2});K.say++;if(v===2)K.bil++;
 if(!v&&K.ids.filter(x=>x===id).length<3)K.ids.push(id);K.p++;K.ac=false;ciz()}

/* ---------- Çöz ---------- */
let ayrT={k:-1,n:10,o:false};
function vCoz(){const y=yanlislar().length,dn=Object.values(S.deneme.m).sort((a,b)=>b.t-a.t)[0];return`${bant('Çöz',D.sorular.length+' soru, her cevaptan sonra açıklama.')}</div></section><div class="w">
<section class="sec kose"><button class="m" data-a="hata"><b>Yanlış defterim</b><small>${y?y+' soru bekliyor':'Şu an boş'}</small></button><button data-a="deneme"><b>Süreli deneme</b><small>${dn?'Son: '+dn.d+' doğru, '+dn.y+' yanlış':'30 soru, 41 dakika'}</small></button><button class="g" data-a="dy"><b>Doğru mu, yanlış mı?</b><small>60 saniyelik hızlı tur</small></button><button class="a" data-a="bes"><b>5 dakika</b><small>5 kısa soru</small></button></section>
<section class="sec"><h2>Test hazırla</h2><label for="t-konu">Konu</label><select id="t-konu"><option value="-1">Karışık, bütün konular</option>${KONU.map((k,t)=>`<option value="${t}"${ayrT.k===t?' selected':''}>${k}</option>`).join('')}</select>
<p style="font-weight:800;margin:14px 0 6px">Soru sayısı</p><div class="sg">${[5,10,20,30].map(n=>`<button data-a="tn" data-v="${n}" aria-pressed="${ayrT.n===n}">${n}</button>`).join('')}</div>
<p style="font-weight:800;margin:14px 0 6px">Soru türü</p><div class="sg"><button data-a="to" data-v="0" aria-pressed="${!ayrT.o}">Hepsi</button><button data-a="to" data-v="1" aria-pressed="${ayrT.o}">Yeni ve örnek olaylı</button></div>
<button class="btn ana tam" style="margin-top:18px" data-a="testbas">Teste başla</button></section></div>`}
let Q=null;try{Q=JSON.parse(localStorage.getItem('ags-yol-oturum'))}catch{}
const oturum=()=>{try{Q&&!Q.bitti?localStorage.setItem('ags-yol-oturum',JSON.stringify(Q)):localStorage.removeItem('ags-yol-oturum')}catch{}};
async function testBas(baslik,sorular,tip='test'){if(!sorular.length)return toast('Burada soru yok.');
 if(Q&&!Q.bitti&&Q.c.some(x=>x!=null)&&!await onay('Yarım kalan "'+Q.baslik+'" silinsin mi?','Sil ve başla'))return;
 Q={tip,baslik,ids:sorular.map(q=>q.id),sk:sorular.map(q=>kar([q.d,...q.y])),pos:0,c:sorular.map(()=>null),bas:Date.now(),bitti:false};if(tip==='deneme')Q.son=Date.now()+41*6e4;oturum();git('test')}
const mmss=s=>{s=Math.max(0,Math.ceil(s));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
const siklar=(sk,c,d,a)=>`<div class="sik">${sk.map((o,i)=>`<button data-a="${a}" data-v="${i}" class="${c==null?'':d===null?(o===c?'sec1':''):o===d?'d':o===c?'y':''}"${c!=null&&d!==null?' disabled':''}><b>${HARF[i]}</b><span>${esc(o)}</span></button>`).join('')}</div>`;
function vTest(){if(Q.bitti)return vSonuc();const q=SO[Q.ids[Q.pos]],c=Q.c[Q.pos],n=Q.ids.length,son=Q.pos===n-1;
if(Q.tip==='deneme')return`${bant('Deneme','','Çık (süre işlemeye devam eder)')}<p>Soru ${Q.pos+1} / ${n} · Kalan süre <b id="sure">${mmss((Q.son-Date.now())/1e3)}</b></p></div></section><div class="w"><p class="soru">${esc(q.s)}</p>${siklar(Q.sk[Q.pos],c,null,'cvp')}
<div class="iki" style="margin-top:16px"><button class="btn" data-a="onc"${Q.pos?'':' disabled'}>Önceki</button><button class="btn deniz" data-a="${son?'bitir':'snr'}">${son?'Denemeyi bitir':'Sonraki'}</button></div>
<section class="sec"><h2>Sorular</h2><div class="izg">${Q.c.map((x,i)=>`<button data-a="atla" data-v="${i}" class="${x!=null?'v':''}${i===Q.pos?' n':''}" aria-label="Soru ${i+1}${x!=null?', işaretli':', boş'}">${i+1}</button>`).join('')}</div><div class="dizi">${c!=null?'<button class="btn" data-a="bosalt">Bu cevabı boş bırak</button>':''}<button class="btn" data-a="bitir">Bitir</button></div></section></div>`;
return`${bant(Q.baslik,'','Ara ver')}<p>Soru ${Q.pos+1} / ${n} · ${KONU[q.t]}</p><div class="nokta">${Q.ids.map((id,i)=>`<i class="${Q.c[i]!=null?(Q.c[i]===SO[id].d?'d':'y'):i===Q.pos?'n':''}"></i>`).join('')}</div></div></section><div class="w"><p class="soru">${esc(q.s)}</p>${siklar(Q.sk[Q.pos],c,q.d,'cvp')}
${c!=null?`<div class="don ${c===q.d?'d':'y'}"><b>${c===q.d?'Doğru!':'Doğrusu: '+esc(q.d)}</b><p>${esc(q.a)}</p></div><button class="btn ana tam" id="ileri" style="margin-top:14px" data-a="snr">${son?'Sonucu gör':'Sonraki soru'}</button><div class="dizi" data-cl ${sample?'':'hidden'}><button class="btn" data-a="basit">Daha basit anlat</button><button class="btn" data-a="benzer">Benzer soru yaz</button></div><div id="cl"></div>`:''}</div>`}
function bitir(){if(Q.bitti)return;if(Q.tip==='deneme'){let d=0,y=0;Q.ids.forEach((id,i)=>{if(Q.c[i]==null)return;const ok=Q.c[i]===SO[id].d;ok?d++:y++;cevapla(SO[id],ok)});S.deneme.m[Q.bas]={t:Q.bas,d,y,b:Q.ids.length-d-y,s:Math.round((Math.min(Date.now(),Q.son)-Q.bas)/1e3)};kaydet('deneme')}
 Q.bitti=true;oturum();alt='test';ciz()}
function vSonuc(){const n=Q.ids.length,d=Q.ids.filter((id,i)=>Q.c[i]===SO[id].d).length,b=Q.c.filter(x=>x==null).length,p=yuz(d,n),y=Q.ids.map((id,i)=>[SO[id],Q.c[i]]).filter(([q,c])=>c!==q.d);
 Q.soz??=sec(p>=85?SOZ.iyi:p>=60?SOZ.orta:SOZ.zor);const say={};y.forEach(([q])=>say[q.t]=(say[q.t]||0)+1);const z=Object.entries(say).sort((a,c)=>c[1]-a[1])[0];
return`${bant(Q.baslik+' bitti')}<p class="puan">${d} / ${n}</p><p>${esc(Q.soz)}${b?' '+b+' soru boş.':''}</p></div></section><div class="w">${p<50&&S.profil.neden?`<div class="kutu sari"><h3>Kendine yazdığın not</h3><p>${esc(S.profil.neden)}</p></div>`:''}
<div class="dizi">${y.length?'<button class="btn ana" data-a="yeniden">Yanlışları yeniden çöz</button>':''}${z?`<a class="btn" href="#konu-${+z[0]+1}">${KONU[z[0]]} notuna bak</a>`:''}<button class="btn" data-a="geri">Bitir</button></div>
${y.length?`<section class="sec"><h2>${b?'Yanlış ve boşlar':'Yanlışların'}</h2>${y.map(([q,c])=>`<div class="kutu"><p style="font-weight:700">${esc(q.s)}</p><p class="kucuk soft" style="margin-top:6px">Senin cevabın: ${c==null?'boş':esc(c)}</p><p style="font-weight:800">Doğrusu: ${esc(q.d)}</p><p>${esc(q.a)}</p></div>`).join('')}</section>`:''}</div>`}
/* Doğru / yanlış turu */
let Y=null;
function dyBas(){Y={l:kar(D.dy.map((_,i)=>i)),p:0,d:0,son:Date.now()+6e4,o:null,y:[],bitti:false};git('dy')}
function vDy(){const s=D.dy[Y.l[Y.p]];if(Y.bitti||!s)return`${bant('Süre doldu')}<p class="puan">${Y.d} doğru</p><p>${Y.p} ifade yanıtladın.</p></div></section><div class="w"><div class="dizi"><button class="btn ana" data-a="dy">Bir tur daha</button><button class="btn" data-a="geri">Bitir</button></div>${Y.y.map(i=>`<div class="kutu"><p style="font-weight:700">${esc(D.dy[i].s)}</p><p><b>${D.dy[i].v?'Doğru':'Yanlış'}.</b> ${esc(D.dy[i].a)}</p></div>`).join('')}</div>`;
return`${bant('Doğru mu, yanlış mı?','','Bitir')}<p>Kalan <b id="sure">${mmss((Y.son-Date.now())/1e3)}</b> · ${Y.d} doğru</p></div></section><div class="w"><div class="fk"><small>${KONU[s.t]}</small><b>${esc(s.s)}</b></div><div class="iki" style="margin-top:14px"><button class="btn deniz tam" data-a="dyc" data-v="1">Doğru</button><button class="btn ana tam" data-a="dyc" data-v="0">Yanlış</button></div>${Y.o?`<div class="don ${Y.o.ok?'d':'y'}"><b>${Y.o.ok?'Bildin':'Kaçtı'}</b><p>${esc(D.dy[Y.o.i].a)}</p></div>`:''}</div>`}

/* ---------- Yol ---------- */
function vYol(){const H=112,h=KONU.length*H+130,u=KONU.map((_,t)=>usta(t)),sim=u.findIndex(x=>x<60);let p='M240 40';for(let i=0;i<KONU.length;i++){const y=110+i*H,x=i%2?350:130,o=i%2?130:240;p+=` C${i?(i%2?130:350):240} ${y-H*.55},${x} ${y-H*.6},${x} ${y}`}p+=` C${(KONU.length-1)%2?350:130} ${h-60},240 ${h-60},240 ${h}`;
return`${bant('Yol haritan',sim<0?'Bütün durakları geçtin. Şimdi tekrar ve deneme zamanı.':'Bir durağı geçmek için sorularının %60\'ını doğru çöz. Sıradaki durak: '+KONU[sim]+'.')}</div></section>
<section class="yol"><div class="ic" style="height:${h}px"><svg class="yl" viewBox="0 0 480 ${h}" preserveAspectRatio="none" aria-hidden="true"><g fill="var(--t3)" opacity=".55">${[180,420,640,900,1130].map((y,i)=>`<circle cx="${i%2?40:438}" cy="${y}" r="26"/><circle cx="${i%2?66:410}" cy="${y+14}" r="19"/>`).join('')}</g><path d="${p}" fill="none" stroke="var(--yolr)" stroke-width="46"/><path d="${p}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="14 13"/></svg>
${KONU.map((k,t)=>`<button class="dur ${t%2?'sag':'sol'}${u[t]>=60?' gec':''}${t===sim?' sim':''}" style="top:${110+t*H}px" data-a="durak" data-v="${t}"><i>${t+1}</i><span>${k}<small>%${u[t]}${u[t]>=85?' · altın':u[t]>=60?' · geçildi':u[t]>=30?' · yarı yolda':''}${t===sim?' · buradasın':''}</small></span></button>`).join('')}</div></section>`}

/* ---------- İlerleme ---------- */
let hf=0,ol='q';
function vIlerleme(){const b=gunNo(),bas=b-((new Date(b*864e5).getUTCDay()+6)%7)+hf*7,hs=(s,k)=>{let t=0;for(let i=0;i<7;i++)t+=S.gun.m[gunAd(s+i)]?.[k]||0;return t};
 const v=[...Array(7)].map((_,i)=>S.gun.m[gunAd(bas+i)]?.[ol]||0),mx=Math.max(...v,1),bu=hs(bas,ol),ge=hs(bas-7,ol),br=ol==='q'?'soru':'dakika';
 const zy=KONU.map((k,t)=>({k,t,...basari(t)})).filter(x=>x.g>=5&&x.y<85).sort((a,c)=>a.y-c.y).slice(0,3),dn=Object.values(S.deneme.m).sort((a,c)=>c.t-a.t).slice(0,8),r=ROZET(),al=r.filter(x=>x[2]>=x[3]).length;
return`${bant('İlerleme',al+' rozet, '+Object.keys(S.soru.m).length+' farklı soru, '+yanlislar().length+' soru yanlış defterinde.')}</div></section><div class="w">
<section class="sec"><h2>${hf===0?'Bu hafta':esc(tarih(bas,{day:'numeric',month:'short'})+' – '+tarih(bas+6,{day:'numeric',month:'short'}))}</h2><div class="sg"><button data-a="ol" data-v="q" aria-pressed="${ol==='q'}">Soru</button><button data-a="ol" data-v="m" aria-pressed="${ol==='m'}">Odak dakikası</button></div>
<p style="margin:12px 0">${bu} ${br}. ${ge?(bu>=ge?`Önceki haftadan ${bu-ge} fazla.`:`Önceki hafta ${ge} idi.`):''}${bu?'':' Tek bir küçük tur bile grafiği başlatır.'}</p>
<div class="hf">${v.map((x,i)=>`<div class="${bas+i===b?'bg':''}" title="${esc(tarih(bas+i,{day:'numeric',month:'long'}))}: ${x} ${br}"><b>${x||''}</b><i style="height:${Math.round(x/mx*130)}px"></i><span>${esc(tarih(bas+i,{weekday:'short'}))}</span></div>`).join('')}</div>
<div class="dizi"><button class="btn" data-a="hf" data-v="-1">Önceki hafta</button><button class="btn" data-a="hf" data-v="1"${hf<0?'':' disabled'}>Sonraki hafta</button></div></section>
${zy.length?`<section class="sec"><h2>Önce bunlara bak</h2>${zy.map(x=>`<a class="sat" href="#konu-${x.t+1}"><span><b>${x.k}</b><small>${x.g} cevapta ${x.d} doğru</small></span><em>%${x.y}</em></a>`).join('')}</section>`:''}
<section class="sec"><h2>Konu ustalığı</h2><p class="kucuk soft">Son cevabın doğru olan soruların oranı</p>${KONU.map((k,t)=>`<div class="cb"><span>${k}</span><em>%${usta(t)}</em><i style="--y:${usta(t)}%"></i></div>`).join('')}</section>
${dn.length?`<section class="sec"><h2>Denemeler</h2>${dn.map(x=>`<div class="sat"><span><b>${x.d} doğru, ${x.y} yanlış, ${x.b} boş</b><small>${esc(new Date(x.t).toLocaleDateString('tr-TR',{day:'numeric',month:'long'}))} · ${Math.round(x.s/60)} dakika</small></span><em>%${yuz(x.d,x.d+x.y+x.b)}</em></div>`).join('')}</section>`:''}
<section class="sec"><h2>Rozetler</h2><div class="rz">${r.map(([a,s,v,h])=>`<div class="${v>=h?'al':''}"><b>${a}</b>${s}<br>${v>=h?'Kazanıldı':v+' / '+h}</div>`).join('')}</div></section></div>`}

/* ---------- Odak ---------- */
let O=null;try{O=JSON.parse(localStorage.getItem('ags-yol-odak'))}catch{}
let oDk=25;const oYaz=()=>{try{O?localStorage.setItem('ags-yol-odak',JSON.stringify(O)):localStorage.removeItem('ags-yol-odak')}catch{}};
const oKal=()=>O?(O.dur??(O.bit-Date.now()))/1e3:oDk*60;
const vOdak=()=>`${bant('Odak',O?(O.tip==='m'?'Mola: ayağa kalk, su iç.':'Telefon sessizde, tek iş: çalışmak.'):'Süreyi seç ve tek bir işe odaklan.','Geri')}<div class="tim" id="osure">${mmss(oKal())}</div></div></section><div class="w">${O?`<div class="dizi"><button class="btn ana" data-a="odur">${O.dur!=null?'Sürdür':'Duraklat'}</button><button class="btn" data-a="obit">Bırak</button></div>`:`<section class="sec"><div class="sg">${[15,25,45].map(n=>`<button data-a="odk" data-v="${n}" aria-pressed="${oDk===n}">${n} dakika</button>`).join('')}</div><button class="btn ana tam" style="margin-top:18px" data-a="obas" data-v="c">Başlat</button><div class="dizi"><button class="btn" data-a="obas" data-v="m">5 dakika mola</button></div></section>`}
<p class="sec">Bugün ${bugun().m||0} dakika odaklandın. Sayaç başka bölümlere geçsen de sürer; süre dolunca sesli uyarı çalmaz.</p></div>`;
function tik(){
 if(O&&O.dur==null&&Date.now()>=O.bit){const o=O;O=null;oYaz();if(o.tip==='c'){gunEkle({m:o.dk,o:1,x:o.dk});toast(o.dk+' dakika tamam! 5 dakika mola zamanı.')}else toast('Mola bitti. Hazırsan yeni tur.');if(alt==='odak'||!alt)ciz(true)}
 const b=$('#odakbar');b.hidden=!O||alt==='odak';if(!b.hidden){if(!b.firstChild)b.innerHTML='<button data-a="odak"><span></span><b></b></button>';$('span',b).textContent=O.tip==='m'?'Mola':O.dur!=null?'Odak duraklatıldı':'Odak sürüyor';$('b',b).textContent=mmss(oKal())}
 if(alt==='odak'&&$('#osure'))$('#osure').textContent=mmss(oKal());
 if(Q&&!Q.bitti&&Q.tip==='deneme'&&D.sorular.length){if(Date.now()>=Q.son){toast('Deneme süresi doldu.');bitir()}else if(alt==='test'&&$('#sure'))$('#sure').textContent=mmss((Q.son-Date.now())/1e3)}
 if(alt==='dy'&&Y&&!Y.bitti){if(Date.now()>=Y.son){Y.bitti=true;ciz()}else if($('#sure'))$('#sure').textContent=mmss((Y.son-Date.now())/1e3)}}

/* ---------- Claude desteği ---------- */
let ac=null;
async function claudeSor(tur){const el=$('#cl');if(!sample||!el)return;ac?.abort();ac=new AbortController();const k=alt==='kart'?KA[K.ids[K.p]]:null,q=k?null:SO[Q.ids[Q.pos]];
 const veri=k?`Kart sorusu: ${k.o}\nCevap: ${k.a}`:`Soru: ${q.s}\nDoğru cevap: ${q.d}\nDiğer şıklar: ${q.y.join('; ')}\nAçıklama: ${q.a}`;
 el.innerHTML='<div class="don"><b></b><p class="cl"></p></div>';const p=$('.cl',el);$('b',el).textContent=tur==='basit'?'Daha basit anlatım':'Benzer soru';p.textContent='Claude düşünüyor…';
 try{
  if(tur==='basit')await sample(`MEB AGS sınavına hazırlanan bir öğretmen adayına aşağıdaki bilgiyi Türkçe, çok yalın anlat. En çok 90 kelime. Bir sınıf örneği ver, sonunda tek cümlelik bir akılda tutma ipucu yaz. Düz metin kullan, madde işareti ve yıldız kullanma. Emin olmadığın ayrıntıyı ekleme.\n\n${veri}`,{signal:ac.signal,onText:({text})=>{p.textContent=text}}).then(r=>{p.textContent=r.text});
  else{const r=await sample.json(`MEB AGS Eğitim Bilimleri için aşağıdaki soruyla aynı kavramı ölçen, sınıf içi örnek olaylı YENİ bir Türkçe soru yaz. Tek doğru cevap olsun, çeldiriciler makul ama kesin yanlış olsun. Yalnızca şu JSON'u döndür: {"soru":"...","dogru":"...","yanlis":["...","...","...","..."],"aciklama":"..."}\n\n${veri}`,{signal:ac.signal});
   if(!r?.soru||!r.dogru||!Array.isArray(r.yanlis)||r.yanlis.length!==4)throw 0;B={...r,sk:kar([r.dogru,...r.yanlis].map(String)),c:null};benzerCiz()}
 }catch(e){if(e?.name==='AbortError'||e?.code==='aborted')return;if(!p.isConnected)return;p.textContent=e?.code==='rate_limited'?'Şu an kullanım sınırına ulaşıldı. Biraz sonra yeniden dene.':e?.code==='not_granted'?'Claude desteğine izin verilmedi. Uygulamanın kalanı aynen çalışır.':'Cevap alınamadı. Yeniden deneyebilirsin.'}}
let B=null;
function benzerCiz(){const el=$('#cl');if(!el||!B)return;el.innerHTML=`<div class="don"><b>Benzer soru</b><p class="kucuk soft">Claude yazdı; hatalı olabilir, puana sayılmaz.</p><p class="soru">${esc(B.soru)}</p>${siklar(B.sk,B.c,String(B.dogru),'bcvp')}${B.c!=null?`<p style="margin-top:12px"><b>${B.c===String(B.dogru)?'Doğru!':'Doğrusu: '+esc(B.dogru)}</b> ${esc(B.aciklama||'')}</p>`:''}</div>`}

/* ---------- Gezinme ---------- */
let alt=null;const SAYFA={bugun:vBugun,calis:vCalis,coz:vCoz,yol:vYol,ilerleme:vIlerleme},ALT={ayar:vAyar,kart:vKart,test:vTest,dy:vDy,odak:vOdak,ikili:vIkili};
const yer=()=>location.hash.slice(1)||'bugun';
function ciz(kal){const h=yer(),k=/^konu-(\d+)$/.exec(h),t=k&&+k[1]-1;
 if(kal&&document.activeElement?.closest?.('form'))return; // yazılan form silinmesin
 app.innerHTML=alt?ALT[alt]():k&&KONU[t]?vKonu(t):(SAYFA[h]||vBugun)();
 const ana=k?'calis':SAYFA[h]?h:'bugun';document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+ana?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))}
function git(a){alt=a;ciz();scrollTo(0,0);$('h1',app)?.focus({preventScroll:true});tik()}
const IS={
 ayar:()=>git('ayar'),geri:()=>{ac?.abort();if(alt)git(null);else location.hash='calis'},odak:()=>git('odak'),
 kart:()=>kartBas(kuyruk(),'Kart tekrarı'),konukart:v=>kartBas(kar(D.kartlar.filter(k=>k.t===+v).map(k=>k.id)),KONU[v]),kac:()=>{K.ac=true;ciz()},kc:v=>kartCevap(+v),
 konu:v=>{alt=null;location.hash='konu-'+(+v+1)},durak:v=>{alt=null;location.hash='konu-'+(+v+1)},
 okudum:v=>{S.not.m[v]=Date.now();kaydet('not');gunEkle({n:1,x:bugun().n?5:20});testBas(KONU[v],secim(kS(+v),5))},
 plantest:()=>{const o=okunan(),t=siradaki(),h=D.sorular.filter(q=>o.length?o.includes(q.t):q.t===t),y=kar(yanlislar()).slice(0,4),n=Math.max(5,Math.min(10,S.profil.hedef-(bugun().q||0)));testBas('Günlük sorular',kar([...y,...secim(h.filter(q=>!y.includes(q)),n-y.length)]))},
 bes:()=>{const o=okunan();testBas('5 dakika',secim(o.length?D.sorular.filter(q=>o.includes(q.t)):kS(siradaki()),5))},
 hata:()=>{const y=yanlislar();y.length?testBas('Yanlış defterim',kar(y).slice(0,20)):toast('Yanlış defterin boş. Yanlış yaptıkların burada birikir.')},
 deneme:async()=>{if(await onay('30 soru, 41 dakika. Cevapları sonda göreceksin. Başlayalım mı?','Başla')){const s=kar(KONU.map((_,t)=>t)).flatMap((t,i)=>secim(kS(t),i<8?3:2));testBas('Deneme',s,'deneme')}},
 tn:v=>{ayrT.n=+v;ayrT.k=+$('#t-konu').value;ciz()},to:v=>{ayrT.o=v==='1';ayrT.k=+$('#t-konu').value;ciz()},
 testbas:()=>{ayrT.k=+$('#t-konu').value;const h=D.sorular.filter(q=>(ayrT.k<0||q.t===ayrT.k)&&(!ayrT.o||q.o));testBas(ayrT.k<0?'Karışık test':KONU[ayrT.k],secim(h,ayrT.n))},
 devam:()=>git('test'),sil:()=>{Q=null;oturum();ciz()},
 cvp:v=>{const c=Q.sk[Q.pos][v];if(Q.tip==='deneme'){Q.c[Q.pos]=c;oturum();return ciz()}if(Q.c[Q.pos]!=null)return;Q.c[Q.pos]=c;oturum();cevapla(SO[Q.ids[Q.pos]],c===SO[Q.ids[Q.pos]].d);ciz();$('#ileri')?.focus({preventScroll:true});$('#ileri')?.scrollIntoView({block:'nearest'})},
 snr:()=>{ac?.abort();B=null;if(Q.pos>=Q.ids.length-1)bitir();else{Q.pos++;oturum();ciz()}scrollTo(0,0)},onc:()=>{Q.pos--;oturum();ciz();scrollTo(0,0)},atla:v=>{Q.pos=+v;oturum();ciz();scrollTo(0,0)},bosalt:()=>{Q.c[Q.pos]=null;oturum();ciz()},
 bitir:async()=>{const b=Q.c.filter(x=>x==null).length;if(await onay(b?b+' soru boş. Deneme bitsin mi?':'Deneme bitsin mi?','Bitir')){bitir();scrollTo(0,0)}},
 yeniden:()=>testBas('Yanlışlar, ikinci tur',kar(Q.ids.filter((id,i)=>Q.c[i]!==SO[id].d).map(id=>SO[id]))),
 dy:dyBas,dyc:v=>{const i=Y.l[Y.p],ok=D.dy[i].v===(v==='1');Y.o={i,ok};ok?Y.d++:Y.y.push(i);Y.p++;gunEkle({x:ok?2:1});if(Y.p>=Y.l.length)Y.bitti=true;ciz()},
 ikili:v=>{ik={i:+v,c:{}};git('ikili')},ikcvp:v=>{const i=+v[0];if(ik.c[i])return;ik.c[i]=v[1];gunEkle({x:v[1]===IKILILER[ik.i].o[i][1]?2:1});ciz()},
 hf:v=>{hf=Math.min(0,hf+ +v);ciz()},ol:v=>{ol=v;ciz()},
 odk:v=>{oDk=+v;ciz()},obas:v=>{const dk=v==='m'?5:oDk;O={tip:v,dk,bit:Date.now()+dk*6e4};oYaz();ciz()},odur:()=>{if(O.dur!=null)O={tip:O.tip,dk:O.dk,bit:Date.now()+O.dur};else O.dur=O.bit-Date.now();oYaz();ciz()},obit:()=>{O=null;oYaz();ciz()},
 basit:()=>claudeSor('basit'),benzer:()=>claudeSor('benzer'),bcvp:v=>{if(B.c==null){B.c=B.sk[v];benzerCiz()}},
 sifirla:async()=>{if(await onay('Bütün puan, seri ve cevapların silinecek. Bu geri alınamaz.','Hepsini sil')){const e=Date.now(),u=S.uid,p=S.profil;S=bos();S.uid=u;S.profil={...p,t:e};AD.slice(1).forEach(a=>S[a].e=e);Q=null;oturum();kaydet(...AD);toast('İlerleme sıfırlandı.');git(null)}}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)IS[b.dataset.a]?.(b.dataset.v);else if(alt&&e.target.closest('a[href^="#"]')){const a=e.target.closest('a');ac?.abort();alt=null;if(a.hash===location.hash||(!location.hash&&a.hash==='#bugun')){ciz();scrollTo(0,0)}}});
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.id!=='fayar')return;S.profil={...S.profil,t:Date.now(),sinav:$('#a-sinav').value,hedef:+$('#a-hedef').value,neden:$('#a-neden').value.trim()};kaydet('profil');document.activeElement?.blur();toast('Kaydedildi.');git(null)});
addEventListener('hashchange',()=>{alt=null;ciz();scrollTo(0,0);$('h1',app)?.focus({preventScroll:true});tik()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tik();if(!alt)ciz(true)}});

/* ---------- Başlangıç ---------- */
async function basla(h){
 try{const r=await fetch('sorular.json');if(!r.ok)throw 0;const d=await r.json();D={...d,kartlar:d.kartlar}}
 catch{app.innerHTML='<p class="bekle">Sorular yüklenemedi. Bağlantını kontrol edip sayfayı yenile.</p>';return}
 D.sorular.forEach(q=>SO[q.id]=q);D.kartlar.forEach(k=>KA[k.id]=k);
 if(Q&&(Q.bitti||!Q.ids?.every(i=>SO[i]))){Q=null;oturum()}
 if(h?.alt==='test'&&Q)alt='test';else if(h?.alt==='kart'&&h.K){K=h.K;alt='kart'}else if(h?.alt==='odak'||h?.alt==='ayar')alt=h.alt;
 ciz();if(h?.f)for(const i in h.f){const e=$('#'+i);if(e)e.value=h.f[i]}
 tik();setInterval(tik,500);bagla()}
window.claude?.hot?.snapshot(()=>({alt,K,f:Object.fromEntries([...document.querySelectorAll('#fayar [id]')].map(e=>[e.id,e.value]))}));
window.claude?.hot?.ready?window.claude.hot.ready(basla):basla(window.claude?.hot?.data);
}
