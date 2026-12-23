// Kaynak metinleri uygulamanın okuduğu sorular.json dosyasına dönüştürür: node kaynak/derle.mjs
import {readFileSync as R,writeFileSync as W} from 'node:fs';
const d=new URL('.',import.meta.url),rd=f=>R(new URL(f,d),'utf8');
const eski=JSON.parse(rd('eski-denemeler.json'));
const lines=f=>{let t=-1;return rd(f).split('\n').filter(Boolean).flatMap(l=>l[0]==='#'?(t=+l.slice(1),[]):[[t,...l.split('|')]])};
// Eski denemede düzeltilen sorular: "konu-soru": [soru, doğru, çeldiriciler, açıklama] (null = aynı kalsın)
const duzelt={
'0-26':["Toplumun kendi kültürünü bireye kazandırması sürecine ne ad verilir?","Kültürleme",["Kültürleşme","Kültürel gecikme","Asimilasyon","Kültürel yayılma"],"Kişinin kendi toplumunun kültürünü edinmesi kültürlemedir; farklı kültürlerin karşılıklı etkileşimi kültürleşmedir."],
'1-4':[null,null,["Kavram haritası","Rubrik","Ünite planı","Belirtke tablosu"],null],
'2-7':["Aşağıdakilerden hangisi Dreikurs'a göre istenmeyen davranışların altında yatan yanlış amaçlardan biri değildir?",null,null,null],
'2-10':["Ödevini yapmayan öğrencinin ödevini teneffüste tamamlaması gibi, davranışla ilişkili ve yetişkinin düzenlediği bir sonuç yaşatma hangi modele aittir?",null,null,"Davranışla ilişkili sonucu yetişkinin düzenlemesi mantıksal sonuçtur; kendiliğinden oluşan ise doğal sonuçtur."],
'4-12':["Bir sınavın sorularının, öğretilen konuları dengeli biçimde temsil etmesi hangi geçerlik türüyle ilgilidir?",null,null,null],
'9-6':["Öğretim programlarını ve ders kitaplarını inceleyen kurul hangisidir?",null,null,"Talim ve Terbiye Kurulu, Bakanlığın bilimsel danışma ve inceleme organıdır."],
'9-16':["Örgün eğitime hiç girmemiş ya da örgün eğitimden ayrılmış bireylere yönelik eğitim türü hangisidir?",null,null,null],
'9-26':["Millî Eğitim Bakanlığında öğretim programları ve ders kitaplarıyla ilgili çalışmaları yürüten, bilimsel danışma ve inceleme organı hangisidir?",null,["Yükseköğretim Kurulu","Millî Eğitim Şûrası","Teftiş Kurulu","Okul aile birliği"],"Şûra genel konularda tavsiye kararı alır; programlar ve kitaplar Talim ve Terbiye Kurulunun alanıdır."],
// Çeldiricisi fazla kolay olan Maarif Modeli soruları
'10-14':[null,null,["Kuram – uygulama","Örgün – yaygın","Teknoloji – doğa","Yerel – küresel"],null],
'10-16':[null,null,["Okul temelli planlama","Program dışı etkinlikler","Öğretmen yansıtmaları","Programlar arası bileşenler"],null],
'10-17':[null,null,["Farklılaştırılmış öğretim","Öğretmen yansıtmaları","Programlar arası bileşenler","Öğrenme çıktıları çerçevesi"],null],
'10-18':[null,null,["Program dışı etkinlikler","Okul temelli planlama","Farklılaştırılmış öğretim","Programlar arası bileşenler"],null],
'10-22':[null,null,["Yarışma","Ezberleme","Sınama","Taklit"],null],
'10-24':[null,null,["Merkezi yerleştirme puanı","Başarı sıralaması listesi","Sınıf tekrarı uygulaması","Davranış notu ortalaması"],null],
'10-27':[null,null,["Bilgi ve beceri bütünlüğü","Okul ve aile bütünlüğü","Geçmiş ve gelecek bütünlüğü","Kuram ve uygulama bütünlüğü"],null],
'10-28':[null,null,["Ontolojik bütünlük","Zamansal bütünlük","Aksiyolojik olgunluk","Toplumsal bütünlük"],null],
'10-23':["Aşağıdakilerden hangisi Erdem-Değer-Eylem Çerçevesi'nin hedefleri arasında yer almaz?",null,["Huzurlu insan","Huzurlu aile ve toplum","Yaşanabilir çevre","Değerleri içselleştirmiş insan"],"Çerçeve erdemli insan yoluyla huzurlu insan, huzurlu aile ve toplum ile yaşanabilir çevreyi hedefler."]};
const S=[];
eski.forEach((k,t)=>k.q.forEach((q,j)=>{const id=t+'-'+j,f=duzelt[id];S.push({id,t,s:f?.[0]??q[0],d:f?.[1]??q[1],y:f?.[2]??q[2],a:f?.[3]??q[3]})}));
const n={};lines('yeni-sorular.txt').forEach(([t,s,d,y1,y2,y3,y4,a])=>{n[t]=(n[t]??-1)+1;S.push({id:'n'+t+'-'+n[t],t,s,d,y:[y1,y2,y3,y4],a,o:1})});
const c={},K=lines('kartlar.txt').map(([t,o,a])=>{c[t]=(c[t]??-1)+1;return{id:'k'+t+'-'+c[t],t,o,a}});
const DY=lines('dogru-yanlis.txt').map(([t,v,s,a])=>({t,v:v==='D',s,a}));
const bad=S.filter(q=>q.y.length!==4||new Set([q.d,...q.y]).size!==5||!q.a||!(q.t>=0));
if(bad.length)throw Error(JSON.stringify(bad));
const stems=new Set();S.forEach(q=>{if(stems.has(q.s))console.log('aynı soru:',q.id,q.s);stems.add(q.s)});
const rows=a=>'[\n'+a.map(x=>JSON.stringify(x)).join(',\n')+'\n]';
W(new URL('../sorular.json',d),`{"sorular":${rows(S)},\n"kartlar":${rows(K)},\n"dy":${rows(DY)}}\n`);
console.log(S.length,'soru',K.length,'kart',DY.length,'ifade');
