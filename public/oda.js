// Oda: katılma, WebSocket bağlantısı ve durum nesnesinden türeyen ekranlar.
import { el, depo, api, hataMetni, matDugum, sohbetMetni, gorselKutusu, kopyaDugmesi, secenekler, HARF } from './ortak.js';
import { sonucMetni } from './sonucMetni.js';
import { kisayollar } from './klavye.js';
import { sonucEkraniSec } from './sonuc-masaustu.js';
import { uzunMu, ikiSutun, genisSik, siklarKartta, uzunMetin, durakDurumu, rotaSutunu, durakYeri, satirBoyu, rotaYolu, EN_KUCUK_KOD } from './duzen.js';

const GUVEN = { 1: 'Tahmin', 2: 'Kısmen', 3: 'Eminim' };

let o = null; // etkin oda oturumu

const masaustu = matchMedia('(min-width: 1024px)');
const DURAK_ADI = { dogru: 'doğru', yanlis: 'yanlış', bos: 'boş', isaretli: 'işaretli', cevapli: 'cevaplandı' };
const DURAK_IMI = { dogru: '✓', yanlis: '×', isaretli: '•', cevapli: '✓' };
// Genişlik sınırı geçilince ekran yeniden kurulmaz, aynı düğümler yeniden yerleştirilir.
masaustu.addEventListener('change', () => {
  if (!o?.ekran?.yerlestir) return;
  o.sohbet?.tasi();
  o.ekran.yerlestir();
  sohbetIsaretle();
});

// ---------------------------------------------------------------- Oturum
export function odaKapat() {
  delete document.getElementById('uygulama').dataset.ekran;
  if (!o) return;
  const eski = o;
  eski.sohbet?.kapat();
  eski.ekran?.kapat?.();
  o = null;
  clearTimeout(eski.zaman);
  if (eski.ws) { eski.ws.onclose = null; eski.ws.close(); }
}

export function odaAc(kok, kod) {
  odaKapat();
  const kimlik = depo.kimlik(kod);
  if (!kimlik) return katilEkrani(kok, kod);
  document.title = `Oda ${kod} · WickWick`;
  o = {
    kok, kod, kimlik, ws: null, deneme: 0, zaman: null, yeniBaglanti: false,
    ekran: null, anahtar: '', durum: null, fark: 0, taslaklar: new Map(),
    geri: el('a', { href: '#/', class: 'geri', text: '‹ Ana sayfa' }),
    baglanti: el('span', { class: 'baglanti', role: 'status' }),
    govde: el('div', { class: 'oda-govde' }, el('p', { class: 'not orta', text: 'Bağlanıyor…' })),
  };
  seritYaz('bekliyor');
  o.serit = el('div', { class: 'oda-durum' }, o.geri, o.baglanti);
  kok.replaceChildren(o.serit, o.govde);
  scrollTo(0, 0);
  baglan();
}

function seritYaz(hal) {
  o.sohbet?.guncelle();
  const b = o.baglanti;
  b.classList.toggle('kesik', hal === 'kesik');
  b.textContent = hal === 'kesik' ? 'Bağlantı kesildi, yeniden bağlanılıyor…'
    : hal === 'bagli' ? `● Oda ${o.kod}` : `Oda ${o.kod}`;
}

function baglan() {
  if (!o) return;
  const { kod, oyuncuId, anahtar } = o.kimlik;
  const sema = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const q = new URLSearchParams({ kod, oyuncuId, anahtar });
  const ws = new WebSocket(`${sema}//${location.host}/ws?${q}`);
  o.ws = ws;
  ws.onopen = () => { if (o?.ws !== ws) return; o.deneme = 0; o.yeniBaglanti = true; seritYaz('bagli'); };
  ws.onmessage = (e) => {
    if (o?.ws !== ws) return;
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    iletiIsle(m);
  };
  ws.onclose = () => {
    if (o?.ws !== ws) return;
    o.ws = null;
    seritYaz('kesik');
    clearTimeout(o.zaman);
    const bekle = Math.min(500 * 2 ** o.deneme, 10000);
    o.deneme++;
    o.zaman = setTimeout(baglan, bekle);
  };
}

function hemenDene() {
  if (!o || (o.ws && o.ws.readyState <= 1)) return;
  clearTimeout(o.zaman);
  baglan();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') hemenDene(); });
addEventListener('pageshow', hemenDene);
addEventListener('online', hemenDene);

function gonder(m) {
  if (o?.ws?.readyState !== 1) return false;
  o.ws.send(JSON.stringify(m));
  return true;
}

function iletiIsle(m) {
  if (m.tur === 'durum' && m.durum) {
    o.fark = m.durum.sunucuSaat - Date.now();
    durumIsle(m.durum);
  } else if (m.tur === 'hata') {
    if (m.kod === 'kimlik') {
      const { kok, kod } = o;
      depo.sil(kod);
      odaKapat();
      katilEkrani(kok, kod, 'Bu cihazdaki oda kaydı geçersiz. Adınla yeniden katıl.');
      return;
    }
    if (m.islem === 'sor') { o.sohbet?.hata(m.ileti); return; }
    if (o.ekran?.hata) o.ekran.hata(m);
    else alert(m.ileti || 'Bir hata oluştu.');
  }
}

function ekranAnahtari(d) {
  if (d.evre === 'soru' || d.evre === 'acik') return `${d.evre}:${d.sira}`;
  if (d.evre === 'cozum') return d.ben.gonderdi ? 'cozumBekle' : 'cozum';
  return d.evre;
}

const EKRANLAR = {
  lobi: lobiEkrani, soru: kahootSoru, acik: kahootAcik,
  cozum: serbestCozum, cozumBekle: serbestBekle, bitti: sonucEkrani,
};

function durumIsle(d) {
  const ilk = o.yeniBaglanti;
  o.yeniBaglanti = false;
  o.durum = d;
  o.sohbet?.guncelle(true);
  const anahtar = ekranAnahtari(d);
  if (anahtar === o.anahtar && o.ekran) { o.ekran.guncelle?.(d, ilk); sohbetIsaretle(); return; }
  o.ekran?.kapat?.();
  o.anahtar = anahtar;
  o.kok.dataset.ekran = anahtar.split(':')[0];
  seritSifirla();
  const kur = EKRANLAR[anahtar.split(':')[0]];
  o.ekran = kur ? kur(d) : { dugum: el('p', { class: 'not', text: 'Bilinmeyen evre.' }) };
  o.govde.replaceChildren(o.ekran.dugum);
  o.ekran.takildi?.();
  o.ekran.yerlestir?.();
  sohbetIsaretle();
  if (!o.sohbet) scrollTo(0, 0);
}

const kalanMs = (bitis) => bitis - (Date.now() + o.fark);

// ---------------------------------------------------------------- Masaüstü parçaları
function seritSifirla() {
  o.geri.textContent = '‹ Ana sayfa';
  o.serit.replaceChildren(o.geri, o.baglanti);
}
// Masaüstünde oda satırı üst çubuğa dönüşür: marka, set adı, bağlantı ve ekranın kendi ögeleri.
function seritKur(baslik, ...sag) {
  if (!masaustu.matches) return seritSifirla();
  o.geri.replaceChildren(el('img', { src: '/logo.svg', alt: '' }), 'WickWick');
  o.serit.replaceChildren(o.geri, el('strong', { class: 'md-set', text: baslik, title: baslik }), o.baglanti, ...sag.filter(Boolean));
}

// [tuşlar, açıklama] listesinden ipucu satırı.
function ipucuYaz(kutu, liste) {
  const imza = JSON.stringify(liste);
  if (kutu.dataset.imza === imza) return;
  kutu.dataset.imza = imza;
  kutu.replaceChildren(...liste.map(([tuslar, yazi]) => el('span', {}, tuslar.map((t) => el('kbd', { text: t })), ` ${yazi}`)));
}
// Odak metin kutusundayken şık kısayolları çalışmaz; ipucu buna göre değişir.
function odakIpucu() {
  const d = document.activeElement;
  if (d?.closest?.('.sohbet-gomulu') && d.tagName === 'TEXTAREA') return [[['Enter'], 'Gönder'], [['Esc'], 'Sohbetten çık']];
  if (d?.tagName === 'INPUT') return [[['Enter'], 'Gerekçeyi bitir']];
  return null;
}
function odakDinle(fn) {
  const gec = () => queueMicrotask(fn);
  document.addEventListener('focusin', gec);
  document.addEventListener('focusout', gec);
  return () => { document.removeEventListener('focusin', gec); document.removeEventListener('focusout', gec); };
}

// Şık kısayolları: A–E ve 1–5.
function sikTuslari(dugmeler) {
  const eslesme = {};
  // Düğmeler tuşa basıldığı anda okunur: soru değişince eşleşme yeniden kurulmaz.
  [...HARF].forEach((h, j) => { eslesme[h.toLowerCase()] = eslesme[String(j + 1)] = () => dugmeler()[j]?.click(); });
  return eslesme;
}
const sikIpucu = (n) => [[`A–${HARF[n - 1]}`, `1–${n}`], 'Seç'];

// Gezgin başlığı: sıra, ilerleme çubuğu ve tamamlanan/kalan.
function gezginBasi(sira, n, biten) {
  return [
    el('div', { class: 'md-gezgin-bas' }, el('h2', { text: 'Sorular' }), el('b', {}, String(sira + 1), el('span', { text: ` / ${n}` }))),
    el('div', { class: 'md-ilerleme', 'aria-hidden': 'true' }, el('div', { style: `width:${n ? 100 * biten / n : 0}%` })),
    el('p', { class: 'md-kalan' }, el('span', { text: `${biten} tamamlandı` }), el('span', { text: `${n - biten} kaldı` })),
  ];
}
function sayimListesi(satirlar) {
  return satirlar.map(([sinif, yazi, sayi]) => el('li', { class: sinif },
    el('i', { 'aria-hidden': 'true', text: DURAK_IMI[sinif] || '' }), el('span', { text: yazi }), el('b', { text: String(sayi) })));
}
function durakCiz(b, j, durum, simdiki) {
  b.className = `nokta${simdiki ? ' simdiki' : ''}${durum ? ` nokta-${durum}` : ''}`;
  b.replaceChildren(String(j + 1), ...(DURAK_IMI[durum] ? [el('i', { 'aria-hidden': 'true', text: DURAK_IMI[durum] })] : []));
  b.dataset.etiket = b.title = `${j + 1}. soru${durum ? `, ${DURAK_ADI[durum]}` : ''}`;
  b.setAttribute('aria-label', b.dataset.etiket);
  if (simdiki) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
}
// Numaraları kıvrılan bir rotaya dizer. `alan` rotanın kullanabileceği yükseklik.
function rotaDiz(nav, alan) {
  const duraklar = [...nav.querySelectorAll('.nokta')];
  const sutun = rotaSutunu(duraklar.length), boy = satirBoyu(duraklar.length, sutun, alan - 12);
  nav.classList.add('md-rota');
  nav.style.cssText = `--sutun:${sutun};--satir-boyu:${boy}px;max-height:${Math.max(alan, 80)}px`;
  duraklar.forEach((b, j) => {
    const y = durakYeri(j, sutun);
    b.style.gridArea = `${y.satir + 1} / ${y.sutun + 1}`;
  });
  let cizgi = nav.querySelector('svg');
  if (!cizgi) {
    cizgi = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    cizgi.setAttribute('aria-hidden', 'true');
    cizgi.append(document.createElementNS(cizgi.namespaceURI, 'path'));
    nav.prepend(cizgi);
  }
  cizgi.style.height = '0';
  const merkez = duraklar.map((b) => [b.offsetLeft + b.offsetWidth / 2, b.offsetTop + b.offsetHeight / 2]);
  cizgi.style.height = `${nav.scrollHeight}px`;
  cizgi.firstChild.setAttribute('d', rotaYolu(merkez, sutun, Math.min(boy * .6, nav.clientWidth / sutun * .55)));
}
function rotaSok(nav) {
  nav.classList.remove('md-rota');
  nav.style.cssText = '';
  nav.querySelector('svg')?.remove();
  for (const b of nav.querySelectorAll('.nokta')) { b.style.gridArea = ''; b.removeAttribute('title'); }
}
// Uzun düzende rota kalan yüksekliği, kısa düzende pencereden artanı kullanır.
function rotaAlani(kap) {
  return kap.closest('.md-uzun') ? kap.clientHeight : Math.max(200, innerHeight - 430);
}
// Gezginde bulunulan numara görünür kalsın (yalnız gezgin kayar, sayfa kaymaz).
function gezgineKaydir(kutu) {
  const b = kutu.querySelector('.simdiki');
  if (!b) return;
  const k = kutu.getBoundingClientRect(), r = b.getBoundingClientRect();
  if (r.top < k.top) kutu.scrollTop -= k.top - r.top + 4;
  else if (r.bottom > k.bottom) kutu.scrollTop += r.bottom - k.bottom + 4;
}
// Süreli yarışta gezgin yalnız bilgi verir; soruya tıklanamaz.
function yarisGezgini(d) {
  const sayi = { dogru: 0, yanlis: 0, bos: 0 };
  const dugmeler = Array.from({ length: d.set.soruSayisi }, (_, j) => {
    const s = d.sorular.find((x) => x.sira === j);
    const durum = s ? durakDurumu(!!s.acik, s.dogru, s.benim?.sik) : '';
    if (durum in sayi) sayi[durum]++;
    const b = el('button', { type: 'button', disabled: true });
    durakCiz(b, j, durum, j === d.sira);
    return b;
  });
  const gecen = d.sorular.filter((s) => s.acik).length;
  const nav = el('nav', { class: 'noktalar', 'aria-label': 'Sorular' }, dugmeler);
  const kap = el('div', { class: 'md-rota-kap' }, nav);
  return {
    kap, nav,
    dugumler: [
      ...gezginBasi(d.sira, d.set.soruSayisi, gecen), kap,
      d.puanli && el('ul', { class: 'md-sayim' }, sayimListesi([['dogru', 'Doğru', sayi.dogru], ['yanlis', 'Yanlış', sayi.yanlis], ['bos', 'Boş', sayi.bos]])),
    ].filter(Boolean),
  };
}

// ---------------------------------------------------------------- Uzun/kısa düzen
// Soru, şıklar altta ve cevap kapalı haliyle görünmeyen bir kopyada ölçülür. Ölçü yalnız pencereye ve içeriğe
// bağlıdır: cevap açılınca ya da düzen değişince karar değişmez. `degisti` pencere, yazı tipi, formül ve görsel sonrası çağrılır.
function duzenOlcer(degisti) {
  const kart = el('article', { class: 'md-kart' });
  const duzen = el('div', { class: 'md-duzen' }, el('div'), kart, el('div'));
  const dugum = el('div', { class: 'md-olcu', 'aria-hidden': 'true' }, duzen);
  dugum.inert = true;
  let kare = 0;
  const haber = () => { cancelAnimationFrame(kare); kare = requestAnimationFrame(degisti); };
  const gozlem = new ResizeObserver(haber);
  gozlem.observe(kart);
  addEventListener('resize', haber);
  document.fonts?.addEventListener('loadingdone', haber);
  return {
    dugum,
    kur(s) {
      kart.replaceChildren(...soruBasi(s),
        el('div', { class: 'siklar' }, s.siklar.map((m, j) => el('div', { class: 'sik' }, el('span', { class: 'rozet', text: HARF[j] }), matDugum('span', 'sik-metin', m)))),
        el('div', { class: 'alt-eylemler' }, el('span', { class: 'dugme', text: 'Sonraki' })));
    },
    uzun: () => uzunMu(kart.offsetHeight, innerHeight, parseFloat(getComputedStyle(duzen).marginTop) || 0),
    kapat() {
      cancelAnimationFrame(kare); gozlem.disconnect();
      removeEventListener('resize', haber);
      document.fonts?.removeEventListener('loadingdone', haber);
    },
  };
}
// Kod kutuya sığana dek küçülür (en az 12,5 px); yine sığmazsa yalnız kod kendi içinde kayar.
function koduSigdir(alan) {
  const kodlar = [...alan.querySelectorAll('.kod-blok')];
  if (!kodlar.length) return;
  for (const k of kodlar) k.style.fontSize = '';
  if (!alan.closest('.md-uzun')) return;
  let boy = parseFloat(getComputedStyle(kodlar[0]).fontSize);
  while (boy > EN_KUCUK_KOD && (alan.scrollHeight > alan.clientHeight + 1 || kodlar.some((k) => k.scrollHeight > k.clientHeight + 1))) {
    boy = Math.max(EN_KUCUK_KOD, boy - .5);
    for (const k of kodlar) k.style.fontSize = `${boy}px`;
  }
}
// Düğümler yer değiştirirken klavye odağı kaybolmasın.
function odagiKoru(kok, is) {
  const odak = document.activeElement;
  is();
  if (odak !== document.activeElement && kok.contains(odak)) odak.focus({ preventScroll: true });
}
// Metin yanındaki etiket yüzünden sarıyorsa etiket alta geçer; iki sütun yalnız her şık tek satıra sığıyorsa kalır.
function sikDuzelt(kok) {
  const sarar = (m) => !!m && (m.offsetHeight > parseFloat(getComputedStyle(m).lineHeight) * 1.6 || m.scrollWidth > m.clientWidth + 1);
  const metin = (b) => b.querySelector('.sik-metin, .ss-metin');
  for (const b of kok.querySelectorAll('.etiket-altta')) b.classList.remove('etiket-altta');
  for (const liste of kok.querySelectorAll('.ikili-sigmadi')) liste.classList.replace('ikili-sigmadi', 'ikili');
  for (const liste of kok.querySelectorAll('.ikili')) {
    if ([...liste.children].some((b) => sarar(metin(b)))) liste.classList.replace('ikili', 'ikili-sigmadi');
  }
  for (const b of kok.querySelectorAll('.sik, .sik-sonuc')) {
    if (b.querySelector('.sik-isaret, .ss-isaret') && sarar(metin(b))) b.classList.add('etiket-altta');
  }
}
const tasiyor = (e) => !!e && e.scrollHeight > e.clientHeight + 1;
// Sağdaki şık kartı sığmıyorsa güven ve gerekçe tek ince satıra iner; kaydırma yalnız yine sığmazsa kalır.
// Sınıf her ölçümde sıfırdan, aynı karede kararlaştırılır: titreme olmaz.
function sikSigdir(duzen) {
  const liste = duzen.querySelector('.md-sik-karti .siklar');
  if (!liste) return;
  const ust = liste.scrollTop;
  duzen.classList.remove('md-sigdir');
  liste.style.paddingBottom = '';
  liste.parentElement.querySelector(':scope > .md-devam')?.remove();
  if (duzen.classList.contains('md-uzun') && !duzen.classList.contains('md-ince')) duzen.classList.toggle('md-sigdir', tasiyor(liste));
  liste.scrollTop = ust;
  const alan = duzen.querySelector('.md-gerekce ~ .alan input, .md-gerekce ~ input, .md-yan .md-kutu input[type="text"]');
  if (!alan) return;
  alan.dataset.uzunYer ??= alan.placeholder;
  alan.placeholder = duzen.classList.contains('md-sigdir') ? 'Neden?' : alan.dataset.uzunYer;
}
// Uzun düzende sütunlar içeriğe göre: şıklar kartta mı, sağda ince güven satırıyla mı, gezgin dar mı.
function duzenSiniflari(duzen, s, uzun, kartta) {
  duzen.classList.toggle('md-uzun', uzun);
  duzen.classList.toggle('md-genis-sik', uzun && genisSik(s.siklar));
  duzen.classList.toggle('md-kartta', kartta);
  duzen.classList.toggle('md-ince', uzun && !kartta && genisSik(s.siklar));
  duzen.classList.toggle('md-az', o.durum.set.soruSayisi <= 12);
}
// Açılış listesindeki şıklar (kısa düzene dönerken sıfırlanır).
const blokSiklari = (dugumler) => dugumler.flatMap((x) => [...x.querySelectorAll('.sik-sonuc')]);
// Açılmış cevapta (k: açıklamalar) metin çok mu; cevap açılmadan hep hayır.
const cokMetin = (s, k) => !!k && uzunMetin(s.siklar, k.aciklama, k.sik_aciklamalari);
// Kayan alan: kesik kenarda solma; şık listesinde en alt konum da bir şık başına denk gelir.
function kaymaIzle(kap) {
  const ciz = () => {
    kap.classList.toggle('ust-kesik', kap.scrollTop > 1);
    kap.classList.toggle('alt-kesik', kap.scrollTop + kap.clientHeight < kap.scrollHeight - 1);
    if (kap.matches('.soru-alani, .siklar, .md-ic')) devamDugmesi(kap);
  };
  if (!kap.classList.contains('md-kayar')) {
    kap.classList.add('md-kayar');
    kap.addEventListener('scroll', ciz, { passive: true });
    // Yükseklik seçimden sonra da değişebilir (düğme satırı, sohbet şeridi): hizayı ve solmayı yenile.
    new ResizeObserver(() => {
      if (!kap.closest('.md-uzun')) return;
      if (kap.matches('.md-sik-karti .siklar, .md-kartta .soru-alani')) sonaHizala(kap);
      ciz();
    }).observe(kap, { box: 'border-box' });
  }
  ciz();
}
// Aşağıda kalan içerik solmadan anlaşılmayabilir: kaç şık kaldığını söyleyen hap kayan alanın hemen altında, kendi
// satırında durur (yazıyı ve düğmeleri örtmez). Sona gelince yeri boş kalır, düzen oynamaz.
function devamDugmesi(kap) {
  let b = kap.nextElementSibling?.matches('.md-devam') ? kap.nextElementSibling : null;
  const tasiyor = kap.scrollHeight > kap.clientHeight + 1;
  if (!tasiyor || !kap.closest('.md-uzun')) { b?.remove(); return; }
  if (!b) {
    b = el('button', { type: 'button', class: 'md-devam', tabindex: -1, 'aria-hidden': 'true' });
    b.onclick = () => kap.scrollBy({ top: kap.clientHeight * .8, behavior: 'smooth' });
    kap.after(b);
  }
  const son = kap.scrollTop + kap.clientHeight + 1;
  const kalan = [...kap.querySelectorAll('.sik, .sik-sonuc')].filter((e) => icUst(kap, e) + e.offsetHeight > son).length;
  b.textContent = kalan ? `↓ ${kalan} şık daha` : '↓ devamı';
  b.style.visibility = kap.classList.contains('alt-kesik') ? '' : 'hidden';
}
const icUst = (kap, e) => e.getBoundingClientRect().top - kap.getBoundingClientRect().top + kap.scrollTop;
function sonaHizala(kap) {
  const ust = kap.scrollTop; // dolgu sıfırlanınca kaydırma kısalmasın
  kap.style.paddingBottom = '';
  const fazla = kap.scrollHeight - kap.clientHeight;
  if (fazla <= 1) return;
  const sinir = [...kap.querySelectorAll('.sik, .sik-sonuc')].map((e) => icUst(kap, e) - 4).find((y) => y >= fazla);
  if (sinir != null) kap.style.paddingBottom = `${parseFloat(getComputedStyle(kap).paddingBottom) + sinir - fazla}px`;
  kap.scrollTop = ust;
}
function kaydirmalar(duzen) {
  for (const b of duzen.querySelectorAll('.md-devam')) b.remove();
  for (const k of duzen.querySelectorAll('.md-kayar')) if (!duzen.classList.contains('md-uzun')) k.style.paddingBottom = '';
  if (!duzen.classList.contains('md-uzun')) return;
  for (const k of duzen.querySelectorAll('.md-sik-karti .siklar, .md-kartta .soru-alani')) sonaHizala(k);
  for (const k of duzen.querySelectorAll('.md-sik-karti .siklar, .soru-alani, .md-ic, .sohbet-mesajlar, .md-gezgin, .md-rota-kap .noktalar')) kaymaIzle(k);
}
// Klavyeyle seçilen şık tam görünsün; üstte yarım satır kalmayacak bir sınıra kayılır.
function gorunurYap(oge) {
  const kap = oge.closest('.md-uzun') && oge.closest('.md-kayar');
  if (!kap) return;
  if (kap.matches('.siklar, .soru-alani')) sonaHizala(kap);
  const ust = icUst(kap, oge), alt = ust + oge.offsetHeight;
  if (ust >= kap.scrollTop && alt <= kap.scrollTop + kap.clientHeight) return;
  const gerek = ust < kap.scrollTop ? ust : alt - kap.clientHeight;
  const sinirlar = [0, ...[...kap.querySelectorAll('.soru-metin, .sik, .sik-sonuc')].map((e) => icUst(kap, e) - 4)];
  kap.scrollTop = sinirlar.find((y) => y >= gerek - 1 && y <= ust) ?? ust - 4;
}
// Cevap açık, metin çok: doğru ve seçilen tam kalır, diğerleri tek satıra iner (tıklayınca açılır).
function sikKisalt(liste, degisti) {
  for (const b of liste.querySelectorAll('.sik, .sik-sonuc')) {
    if (b.matches('.dogru-sik, .yanlis-sik, .secili, .dogru, .yanlis')) continue;
    const ac = () => {
      b.setAttribute('aria-expanded', String(b.classList.toggle('md-acik-sik')));
      degisti();
    };
    b.classList.add('md-kisa');
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', ac);
    if (b.tagName === 'BUTTON') { b.disabled = false; continue; }
    b.tabIndex = 0;
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); ac(); } });
  }
}
// Uzun metinde sohbet kapalı tek satırdır; açılınca sağ sütunu kaplar.
function sohbetSeridi(duzen) {
  const dugme = el('button', { type: 'button', class: 'metin-dugme md-buyut', onclick: () => ayarla(!acik) });
  let acik = false, metinCok = false, yuva = null, cokMu = false, kendiAcildi = false, sigmaz = false, sikisik = false;
  // Metin çoksa baştan şerittir; değilse ilk mesajla şerit/tam sütun düzenine geçer ve bir kez kendiliğinden açılır.
  function kip() {
    const mesajli = !!yuva?.querySelector('.sohbet-satir');
    metinCok = cokMu || mesajli || sigmaz;
    duzen.classList.toggle('md-sigdir', sikisik);
    if (mesajli && !cokMu && !kendiAcildi) { kendiAcildi = true; acik = true; }
    const baslik = yuva?.querySelector('.sohbet-baslik');
    if (metinCok) {
      duzen.classList.remove('md-buyuk-sohbet');
      if (baslik && dugme.parentElement !== baslik) baslik.append(dugme);
    }
    ciz();
  }
  // Kısa metinde de sonuç kartı ya da sohbet açık haliyle sığmıyorsa sohbet şeride iner; kart şeritle de sığmıyorsa
  // kısa şıklar sıkı iki sütun olur. Ölçü her seferinde aynı başlangıçtan, aynı karede alınır.
  function sigdir() {
    if (!yuva) return;
    const mesajli = !!yuva.querySelector('.sohbet-satir'), buyuktu = duzen.classList.contains('md-buyuk-sohbet');
    const ic = duzen.querySelector('.md-sonuc .md-ic'), ust = ic?.scrollTop;
    sigmaz = sikisik = false;
    duzen.classList.remove('md-serit', 'md-tam-sohbet', 'md-buyuk-sohbet', 'md-sigdir');
    if (!cokMu) {
      for (const b of duzen.querySelectorAll('.md-devam')) b.remove();
      if (!mesajli) {
        sikDuzelt(duzen);
        // Sohbette birkaç px'lik boşluk taşması sayılmaz: bir öneri düğmesi gerçekten kesiliyor mu?
        const kesik = [...yuva.querySelectorAll('.sohbet-oneriler .dugme')].some((x) => {
          const alan = x.closest('.sohbet-panel > div');
          return x.offsetParent && alan && x.getBoundingClientRect().bottom > alan.getBoundingClientRect().bottom + 1;
        });
        sigmaz = tasiyor(ic) || kesik;
      }
      if (sigmaz || mesajli) {
        duzen.classList.add('md-serit');
        sikDuzelt(duzen);
        sikisik = tasiyor(ic);
      }
    }
    if (buyuktu) duzen.classList.add('md-buyuk-sohbet');
    kip();
    // Ölçüm için sökülen yerleşim son karara göre yeniden kurulur.
    sikDuzelt(duzen);
    kaydirmalar(duzen);
    if (ic) ic.scrollTop = ust;
  }
  // Düğmenin kendi yazısı sayılmaz (yoksa ölçüm kendini tetikler).
  const gozcu = new MutationObserver((d) => { if (yuva && !cokMu && !kendiAcildi && d.some((x) => x.target !== dugme)) sigdir(); });
  function ciz() {
    const buyuk = metinCok ? acik : duzen.classList.contains('md-buyuk-sohbet');
    duzen.classList.toggle('md-serit', metinCok && !acik);
    duzen.classList.toggle('md-tam-sohbet', metinCok && acik);
    dugme.textContent = metinCok ? (acik ? 'Açıklamayı göster' : 'Aç /') : buyuk ? 'Açıklamayı göster' : 'Sohbeti büyüt';
    dugme.setAttribute('aria-expanded', String(metinCok ? acik : !buyuk));
  }
  function ayarla(yeni) {
    if (metinCok) acik = yeni; else duzen.classList.toggle('md-buyuk-sohbet');
    // Gizliyken sarma ölçülemez: kart geri gelince şıklar yeniden düzenlenir.
    sigdir();
  }
  return {
    // kur: yuva sağ sütundaysa ve uzun düzendeyse çağrılır.
    kur(y, { cok, dugmeli }) {
      yuva = y; cokMu = cok;
      gozcu.observe(y, { childList: true, subtree: true });
      const baslik = y.querySelector('.sohbet-baslik');
      y.querySelector('.md-buyut')?.remove();
      if (baslik) {
        if (dugmeli) baslik.append(dugme);
        baslik.onclick = (e) => { if (metinCok && !acik && e.target !== dugme) ayarla(true); };
      }
      sigdir();
    },
    sigdir,
    sok() {
      metinCok = sigmaz = sikisik = false;
      gozcu.disconnect();
      duzen.classList.remove('md-serit', 'md-tam-sohbet', 'md-buyuk-sohbet', 'md-sigdir');
      yuva?.querySelector('.md-buyut')?.remove();
      yuva = null;
    },
    kapat() { acik = kendiAcildi = false; duzen.classList.remove('md-serit', 'md-tam-sohbet', 'md-buyuk-sohbet'); },
    // '/' tuşu: kapalıysa açar ve yazı alanına geçer.
    odakla(y) {
      const alan = y.querySelector('textarea');
      if (!alan) return;
      if (metinCok && !acik) ayarla(true);
      alan.focus();
    },
  };
}
const sikKarti = (siklarKutu, altEylemler) => el('section', { class: 'md-kutu md-sik-karti' }, el('h2', { text: 'Şıklar' }), siklarKutu, altEylemler);

// `testBaslangic`ten beri geçen süre; alan yoksa (eski oda) gizli kalır.
function gecenOlustur() {
  const yazi = el('span', { class: 'sayac-yazi', hidden: true, 'aria-label': 'Geçen süre' });
  let bas = null, t = null;
  const tik = () => { yazi.textContent = dakikaSaniye(Math.floor(Math.max(0, Date.now() + o.fark - bas) / 1000) * 1000); };
  return {
    yazi,
    ayarla(yeni) {
      if ((yeni ?? null) === bas) return;
      bas = yeni ?? null;
      clearInterval(t);
      yazi.hidden = bas == null;
      if (bas != null) { tik(); t = setInterval(tik, 500); }
    },
    kapat: () => clearInterval(t),
  };
}

// ---------------------------------------------------------------- Ortak parçalar
// Geri sayım: çubuk CSS transform geçişiyle, yazı yalnız değişince.
function sayacOlustur(bicim, bitince) {
  const cubuk = el('div', { class: 'sayac-cubuk' });
  const iz = el('div', { class: 'sayac-iz', hidden: true }, cubuk);
  const yazi = el('span', { class: 'sayac-yazi' });
  let bitis = null, sure = null, t = null, son = '';
  function tik() {
    const k = Math.max(0, kalanMs(bitis));
    const s = bicim(k);
    if (s !== son) { yazi.textContent = s; son = s; }
    if (k <= 0) { clearInterval(t); t = null; bitince?.(); }
  }
  function ayarla(yeniBitis, sureMs, zorla) {
    if (yeniBitis === bitis && !zorla) return;
    bitis = yeniBitis;
    sure = sureMs;
    clearInterval(t); t = null;
    if (bitis == null) { iz.hidden = true; yazi.textContent = son = ''; return; }
    iz.hidden = false;
    const k = Math.max(0, kalanMs(bitis));
    cubuk.style.transition = 'none';
    cubuk.style.transform = `scaleX(${sureMs ? Math.min(1, k / sureMs) : 0})`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (bitis !== yeniBitis) return;
      cubuk.style.transition = `transform ${Math.max(0, kalanMs(bitis))}ms linear`;
      cubuk.style.transform = 'scaleX(0)';
    }));
    tik();
    if (k > 0) t = setInterval(tik, 250);
  }
  // Çubuk DOM'da taşınınca CSS geçişi sona atlar (boş görünür); kalan süreden yeniden başlatılır.
  const yenile = () => ayarla(bitis, sure, true);
  return { iz, yazi, ayarla, yenile, kapat: () => clearInterval(t) };
}
const saniye = (k) => String(Math.ceil(k / 1000));
const dakikaSaniye = (k) => {
  const s = Math.ceil(k / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Satır listesi; yalnız içerik değişince yeniden yazılır.
function canliListe(sinif) {
  const ul = el('ul', { class: sinif, 'aria-label': sinif === 'oyuncu-durum' ? 'Oyuncu durumu' : 'Katılanlar' });
  let imza = '';
  return {
    ul,
    ciz(satirlar) {
      const y = JSON.stringify(satirlar);
      if (y === imza) return;
      imza = y;
      ul.replaceChildren(...satirlar.map(([yazi, s]) => el('li', { class: s || '', text: yazi })));
    },
  };
}

function oyuncuEki(d, p) {
  return (p.id === d.ben.id ? ' (sen)' : '') + (p.bagli ? '' : ' · bağlı değil');
}

function soruBasi(s, cevapAcik = false) {
  const etiket = cevapAcik || !s.etiket?.includes('|') ? s.etiket : s.etiket.split('|', 1)[0].trim();
  // Görseli olmayan soruda gorselKutusu null döner; replaceChildren'a null gitmesin.
  return [
    el('div', { class: 'soru-ust' },
      el('span', { class: 'cip', text: s.id }),
      etiket && el('span', { class: 'cip soluk', text: etiket })),
    matDugum('p', 'soru-metin', s.metin),
    gorselKutusu(s.gorsel),
  ].filter(Boolean);
}

// Şık ve güven seçici (kahoot ve serbest ortak). degisti(alan) seçim değişince çağrılır.
function cevapSecici(s, sec, kapali, degisti) {
  const siklar = s.siklar.map((m, j) => el('button', {
    type: 'button', class: `sik renk-${HARF[j]}`,
    onclick() {
      if (kapali()) return;
      sec.sik = sec.sik === HARF[j] ? null : HARF[j]; ciz(); degisti('sik');
      gorunurYap(this);
    },
  }, el('span', { class: 'rozet', text: HARF[j] }), matDugum('span', 'sik-metin', m)));
  const guvenler = [1, 2, 3].map((g) => el('button', {
    type: 'button', class: 'guven',
    onclick() { if (kapali()) return; sec.guven = sec.guven === g ? null : g; ciz(); degisti('guven'); },
  }, el('b', { text: String(g) }), el('span', { text: GUVEN[g] })));
  let notAcik = !!sec.neden;
  const notEkle = el('button', {
    type: 'button', class: 'metin-dugme', text: '+ Not ekle',
    onclick() { notAcik = true; ciz(); neden.focus(); },
  });
  const neden = el('input', {
    type: 'text', maxLength: 120, value: sec.neden || '', placeholder: 'Neden? (isteğe bağlı)',
    autocomplete: 'off', enterKeyHint: 'done', 'aria-label': 'Neden',
    oninput() { sec.neden = neden.value; degisti('neden'); },
    onkeydown(e) { if (e.key === 'Enter') { e.preventDefault(); neden.blur(); } },
  });
  const nedenAlan = el('label', { class: 'alan' }, el('span', { class: 'gorunmez', text: 'Neden' }), neden);
  function ciz() {
    const k = kapali(), genis = masaustu.matches; // masaüstünde gerekçe alanı hep açık
    notEkle.hidden = genis || k || notAcik || !!sec.neden;
    nedenAlan.hidden = k ? !sec.neden : !genis && !notAcik && !sec.neden;
    siklar.forEach((b, j) => {
      const on = sec.sik === HARF[j];
      b.classList.toggle('secili', on);
      b.setAttribute('aria-pressed', String(on));
      b.disabled = k && !b.classList.contains('md-kisa');
    });
    guvenler.forEach((b, j) => {
      const on = sec.guven === j + 1;
      b.classList.toggle('secili', on);
      b.setAttribute('aria-pressed', String(on));
      b.disabled = k;
    });
    neden.readOnly = k;
    if (neden.value !== (sec.neden || '')) neden.value = sec.neden || '';
  }
  ciz();
  const siklarKutu = el('div', { class: 'siklar' }, siklar);
  const guvenBaslik = el('p', { class: 'alt-baslik', text: 'Ne kadar eminsin? (isteğe bağlı)' });
  const guvenKutu = el('div', { class: 'guvenler' }, guvenler);
  const dugum = el('div', { class: 'secici' });
  const topla = () => dugum.replaceChildren(siklarKutu, guvenBaslik, guvenKutu, notEkle, nedenAlan);
  topla();
  // Masaüstü yan sütunu: güven ve gerekçe.
  const yan = () => [el('h2', { text: 'Ne kadar eminsin?' }), guvenKutu,
    el('p', { class: 'md-gerekce' }, el('b', { text: 'Gerekçen' }), el('span', { text: 'İsteğe bağlı' })), nedenAlan];
  return { dugum, ciz, neden, siklar, siklarKutu, topla, yan };
}

function skorTablosu(d, payda) {
  const kahoot = d.mod === 'kahoot';
  const deger = (p) => (kahoot ? [p.puan || 0, p.dogruSayisi || 0] : [p.dogruSayisi || 0, 0]);
  const liste = [...d.oyuncular].sort((a, b) => {
    const [a1, a2] = deger(a), [b1, b2] = deger(b);
    return b1 - a1 || b2 - a2;
  });
  return el('ol', { class: 'skorlar' }, liste.map((p) => {
    const [p1, p2] = deger(p);
    const sira = 1 + liste.filter((x) => { const [x1, x2] = deger(x); return x1 > p1 || (x1 === p1 && x2 > p2); }).length;
    const yazi = kahoot
      ? `${(p.puan || 0).toLocaleString('tr-TR')} puan · ${p.dogruSayisi || 0}/${payda} doğru`
      : `${p.dogruSayisi || 0}/${payda} doğru`;
    return el('li', { class: p.id === d.ben.id ? 'ben' : '' },
      el('span', { class: 'skor-sira', text: String(sira) }),
      el('span', { class: 'skor-ad', text: p.ad + (p.id === d.ben.id ? ' (sen)' : '') }),
      el('span', { class: 'skor-deger', text: yazi }));
  }));
}

// Açılmış bir sorunun karşılaştırması (kahoot açılış ve sonuç ekranı).
function cevapBlogu(s, d) {
  const adlar = new Map(d.oyuncular.map((p) => [p.id, p.ad]));
  const cevaplar = s.cevaplar || [];
  const verenler = cevaplar.filter((c) => c.sik);
  const hepsiYanlis = !!s.dogru && verenler.length >= 2 && verenler.every((c) => c.dogruMu === false);
  const puanGoster = d.mod === 'kahoot' && d.puanli;
  const ad = (c) => (adlar.get(c.oyuncuId) ?? '?') + (c.oyuncuId === d.ben.id ? ' (sen)' : '');

  const siklar = el('ol', { class: 'sik-sonuclar' }, s.siklar.map((m, j) => {
    const h = HARF[j];
    const dogru = s.dogru === h;
    const yanlis = !!s.dogru && !dogru && cevaplar.some((c) => c.oyuncuId === d.ben.id && c.sik === h);
    const kimler = cevaplar.filter((c) => c.sik === h).map((c) => el('span', {},
      `${ad(c)}${c.guven ? ` · güven ${c.guven}` : ''}${c.dogruMu === true ? ' ✓' : c.dogruMu === false ? ' ✗' : ''}${puanGoster && c.dogruMu === true ? ` +${c.puan || 0}` : ''}`,
      c.guven === 3 && c.dogruMu === false && el('span', { class: 'etiket-uyari', text: 'emin ama yanlış' })));
    return el('li', { class: `sik-sonuc renk-${h}${dogru ? ' dogru' : yanlis ? ' yanlis' : ''}` },
      el('span', { class: 'rozet', text: h }),
      el('div', { class: 'ss-govde' },
        matDugum('div', 'ss-metin', m),
        kimler.length > 0 && el('div', { class: 'ss-kimler' }, kimler),
        s.sik_aciklamalari?.[j] && matDugum('div', `sik-aciklama${dogru || yanlis ? ' belirgin' : ''}`, s.sik_aciklamalari[j])),
      (dogru || yanlis) && el('span', { class: 'ss-isaret', text: dogru ? '✓ Doğru' : '✗ Yanlış' }));
  }));

  const boslar = cevaplar.filter((c) => !c.sik).map(ad);
  const nedenler = cevaplar.filter((c) => c.neden).map((c) => el('p', { class: 'cevap-neden', text: `${ad(c)}: ${c.neden}` }));

  return el('section', { class: 'kart soru-sonuc' },
    ...soruBasi(s, true),
    hepsiYanlis && el('p', { class: 'vurgu-kutu', text: verenler.length === 2 ? 'İkiniz de yanlış' : 'Hepiniz yanlış' }),
    siklar,
    s.aciklama && el('div', { class: 'aciklama' }, el('h3', { text: 'Açıklama' }), matDugum('div', 'aciklama-metin', s.aciklama)),
    sohbetGirisi(s, d),
    boslar.length > 0 && el('p', { class: 'not', text: `Boş: ${boslar.join(', ')}` }),
    nedenler);
}

function hataKutusu() {
  const p = el('p', { class: 'hata', hidden: true, 'aria-live': 'polite' });
  return {
    p,
    yaz(ileti) { p.textContent = ileti || ''; p.hidden = !ileti; p.classList.toggle('baglanti-uyari', !!ileti?.startsWith('Bağlantı')); },
  };
}

// ---------------------------------------------------------------- Katılma
async function katilEkrani(kok, kod, uyari) {
  document.title = `Oda ${kod} · WickWick`;
  kok.dataset.ekran = 'katil';
  const bilgi = el('div', { class: 'kart' }, el('p', { class: 'not', text: 'Oda bilgisi alınıyor…' }));
  const ad = el('input', {
    type: 'text', maxLength: 20, value: depo.sonAd(), autocomplete: 'nickname', autocapitalize: 'words',
    enterKeyHint: 'go', placeholder: 'Adın',
  });
  const hata = hataKutusu();
  hata.yaz(uyari);
  const dugme = el('button', { class: 'dugme ana buyuk', text: 'Katıl' });
  const form = el('form', {
    class: 'katil-form', hidden: true,
    async onsubmit(e) {
      e.preventDefault();
      const adi = ad.value.trim();
      if (!adi) { hata.yaz('Adını yaz.'); ad.focus(); return; }
      dugme.disabled = true;
      const r = await api(`/api/odalar/${kod}/katil`, { ad: adi });
      dugme.disabled = false;
      if (!r.ok || !r.veri.oyuncuId) { hata.yaz(hataMetni(r.veri, 'Katılınamadı.')); return; }
      depo.kaydet({ kod, oyuncuId: r.veri.oyuncuId, anahtar: r.veri.anahtar, ad: adi });
      if (location.hash === `#/oda/${kod}`) odaAc(kok, kod);
    },
  }, el('label', { class: 'alan' }, el('span', { text: 'Adın' }), ad), dugme);

  kok.replaceChildren(
    el('a', { href: '#/', class: 'geri', text: '‹ Ana sayfa' }),
    el('h1', { text: 'Odaya katıl' }),
    bilgi, form, hata.p);
  scrollTo(0, 0);

  const r = await api(`/api/odalar/${kod}`);
  if (!bilgi.isConnected) return;
  if (!r.ok) {
    bilgi.replaceChildren(el('p', { class: 'hata', text: r.durum === 404 ? `${kod} kodlu oda bulunamadı.` : hataMetni(r.veri, 'Oda bilgisi alınamadı.') }));
    return;
  }
  const v = r.veri;
  const kisiler = v.oyuncular || [];
  bilgi.replaceChildren(
    el('p', { class: 'not', text: `Oda ${v.kod || kod} · ${v.mod === 'serbest' ? 'Kendi hızında' : 'Süreli'}` }),
    el('h2', { text: v.baslik || '' }),
    el('p', { text: kisiler.length ? `Katılanlar: ${kisiler.join(', ')}` : 'Henüz kimse katılmadı.' }));
  if (v.evre === 'bitti') bilgi.append(el('p', { class: 'hata', text: 'Bu test bitti; katılım kapalı.' }));
  else if (v.dolu) bilgi.append(el('p', { class: 'hata', text: 'Oda dolu (en fazla 4 kişi).' }));
  else form.hidden = false;
}

// ---------------------------------------------------------------- Lobi
let adresSozu = null;
function yerelAdres() {
  adresSozu ||= api('/api/adres').then((r) => {
    const a = r.ok && Array.isArray(r.veri.adresler) ? r.veri.adresler[0] : null;
    if (!a || !/^https?:\/\//.test(a)) { adresSozu = null; return null; }
    return a;
  });
  return adresSozu;
}

function lobiEkrani(d) {
  let link = `${location.origin}/#/oda/${d.kod}`;
  const paylasMetni = () => `${d.set.baslik} testine katıl: ${link}`;
  const whatsapp = el('a', {
    class: 'dugme', target: '_blank', rel: 'noopener', text: 'WhatsApp',
    href: `https://wa.me/?text=${encodeURIComponent(paylasMetni())}`,
  });
  // Mac'te localhost'tan açıldıysa telefonların açabileceği yerel ağ adresini kullan.
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
    yerelAdres().then((adres) => {
      if (!adres) return;
      link = `${adres.replace(/\/+$/, '')}/#/oda/${d.kod}`;
      whatsapp.href = `https://wa.me/?text=${encodeURIComponent(paylasMetni())}`;
    });
  }
  const kisiler = canliListe('oyuncu-listesi');
  const baslat = el('button', {
    type: 'button', class: 'dugme ana buyuk', text: 'Başlat',
    onclick() { if (gonder({ tur: 'baslat' })) baslat.disabled = true; else hata.yaz('Bağlantı yok; bağlanınca tekrar dene.'); },
  });
  const bekle = el('p', { class: 'not orta', text: 'Kurucu başlatınca test açılacak.' });
  const hata = hataKutusu();
  const sayi = el('h2');
  const sureYazi = d.mod === 'kahoot'
    ? `Süreli · soru başına ${d.soruSuresi} sn`
    : `Kendi hızında · ${d.toplamSure ? `${d.toplamSure} dk` : 'süresiz'}`;

  function guncelle(y) {
    sayi.textContent = `Katılanlar (${y.oyuncular.length}/4)`;
    kisiler.ciz(y.oyuncular.map((p) => [p.ad + (p.kurucu ? ' · kurucu' : '') + oyuncuEki(y, p), p.bagli ? '' : 'soluk']));
    baslat.hidden = !y.ben.kurucu;
    bekle.hidden = y.ben.kurucu;
  }
  guncelle(d);
  const ipucu = el('p', { class: 'md-ipucu' });
  let birak = null;
  function yerlestir() {
    seritKur(d.set.baslik);
    birak?.(); birak = null;
    ipucu.remove();
    if (!masaustu.matches || !d.ben.kurucu) return;
    birak = kisayollar({ Enter: () => { if (!baslat.disabled && !baslat.hidden) baslat.click(); } });
    ipucuYaz(ipucu, [[['Enter'], 'Başlat']]);
    baslat.after(ipucu);
  }
  return {
    yerlestir,
    kapat: () => birak?.(),
    dugum: el('div', { class: 'lobi' },
      el('section', { class: 'kart orta' },
        el('p', { class: 'not', text: 'Oda kodu' }),
        el('div', { class: 'oda-kodu', text: d.kod }),
        el('h1', { class: 'lobi-baslik', text: d.set.baslik }),
        el('p', { class: 'not', text: [d.set.ders, `${d.set.soruSayisi} soru`, sureYazi].filter(Boolean).join(' · ') })),
      el('section', {}, sayi, kisiler.ul),
      baslat, bekle,
      el('section', { class: 'kart' },
        el('div', { class: 'iki-dugme' },
          kopyaDugmesi('Linki kopyala', () => link),
          whatsapp)),
      hata.p),
    guncelle,
    hata(m) { baslat.disabled = false; hata.yaz(m.ileti); },
  };
}

// ---------------------------------------------------------------- Kahoot: soru
function kahootSoru(d) {
  const s = d.sorular.find((x) => x.sira === d.sira) || d.sorular[d.sorular.length - 1];
  const sec = { sik: s.benim?.sik ?? null, guven: s.benim?.guven ?? null, neden: s.benim?.neden ?? '' };
  let kilitli = !!s.benim?.kilitli, bekliyor = false, sureBitti = false, sonIleti = null;
  const kapali = () => kilitli || bekliyor || sureBitti;

  const sayac = sayacOlustur(saniye, () => { sureBitti = true; ciz(); });
  const secici = cevapSecici(s, sec, kapali, ciz);
  const kilitle = el('button', { type: 'button', class: 'dugme ana buyuk', text: 'Kilitle', onclick: () => kilitleBas(false) });
  const bosBirak = el('button', { type: 'button', class: 'dugme', text: 'Boş bırak', onclick: () => kilitleBas(true) });
  const bilgi = el('p', { class: 'not orta' });
  const hata = hataKutusu();
  const durumlar = canliListe('oyuncu-durum');

  function kilitleBas(bos) {
    if (kapali() || (!bos && !sec.sik)) return;
    sonIleti = { tur: 'kilitle', soruId: s.id, sik: bos ? null : sec.sik, guven: bos ? null : sec.guven, neden: (sec.neden || '').trim().slice(0, 120) };
    if (!gonder(sonIleti)) { hata.yaz('Bağlantı yok; bağlanınca tekrar dene.'); return; }
    if (bos) Object.assign(sec, { sik: null, guven: null });
    hata.yaz('');
    bekliyor = true;
    secici.neden.blur();
    ciz();
  }
  function ciz() {
    secici.ciz();
    const k = kapali();
    kilitle.disabled = k || !sec.sik;
    kilitle.textContent = kilitli || bekliyor ? (sec.sik ? 'Kilitlendi ✓' : 'Boş bırakıldı ✓') : 'Kilitle';
    kilitle.classList.toggle('kilitlendi', kilitli || bekliyor);
    kilitle.classList.toggle('bos', (kilitli || bekliyor) && !sec.sik);
    bosBirak.disabled = k;
    bosBirak.hidden = kilitli || bekliyor;
    bilgi.textContent = kilitli || bekliyor ? 'Diğerleri bekleniyor…'
      : sureBitti ? 'Süre doldu, cevaplar açılıyor…' : '';
    ipucuCiz();
  }
  function ipucuCiz() {
    if (!birak) return;
    ipucuYaz(ipucu, odakIpucu() ?? (kapali() ? [] : [sikIpucu(s.siklar.length), ...(sec.sik ? [[['Enter'], 'Kilitle']] : [])]));
  }
  function guncelle(y, ilk) {
    const ys = y.sorular.find((x) => x.sira === y.sira);
    if (ys?.benim?.kilitli && !kilitli) {
      kilitli = true; bekliyor = false;
      Object.assign(sec, { sik: ys.benim.sik, guven: ys.benim.guven, neden: ys.benim.neden || '' });
    } else if (ilk && bekliyor && sonIleti) gonder(sonIleti); // kopukken gitmemiş olabilir
    sayac.ayarla(y.bitis, y.sureMs);
    durumlar.ciz(y.oyuncular.map((p) => [`${p.ad} ${p.kilitledi ? '✓' : '…'}${oyuncuEki(y, p)}`, p.kilitledi ? 'tamam' : '']));
    durumlar.ul.classList.toggle('md-tek', y.oyuncular.length < 2);
    ciz();
  }

  const dugum = el('div', { class: 'soru-ekrani' });
  const siraYazi = el('span', { class: 'sira-yazi', text: `${d.sira + 1}/${d.set.soruSayisi}` });
  const basi = soruBasi(s);
  const altEylemler = el('div', { class: 'alt-eylemler iki-dugme' }, kilitle, bosBirak);
  const ipucu = el('p', { class: 'md-ipucu' });
  let birak = null, olcer = null, uzun = false, gezgin = null, gozlem = null;
  const duzen = el('div', { class: 'md-duzen' });
  function ayril() {
    birak?.(); birak = null;
    olcer?.kapat(); olcer = null;
    gozlem?.disconnect(); gozlem = null;
  }
  // Aynı düğümler uzun/kısa düzene göre yerleşir.
  function diz() {
    const kart = el('article', { class: 'md-kart' }, el('div', { class: 'soru-alani' }, basi));
    const yanKutu = el('section', { class: 'md-kutu' }, secici.yan());
    duzen.classList.toggle('md-uzun', uzun);
    const kartta = uzun && siklarKartta(s);
    duzenSiniflari(duzen, s, uzun, kartta);
    duzen.classList.toggle('md-kodlu', !!basi.some((x) => x.querySelector('.kod-blok')));
    if (kartta) {
      kart.firstChild.append(secici.siklarKutu);
      kart.append(altEylemler);
      duzen.replaceChildren(el('aside', { class: 'md-gezgin' }, gezgin.dugumler, durumlar.ul), kart,
        el('div', { class: 'md-yan' }, yanKutu, bilgi, hata.p));
    } else if (uzun) duzen.replaceChildren(el('aside', { class: 'md-gezgin' }, gezgin.dugumler, durumlar.ul), kart,
      el('div', { class: 'md-yan' }, yanKutu, sikKarti(secici.siklarKutu, altEylemler), bilgi, hata.p));
    else {
      kart.append(secici.siklarKutu, altEylemler);
      duzen.replaceChildren(el('aside', { class: 'md-gezgin' }, gezgin.dugumler, durumlar.ul), kart,
        el('div', { class: 'md-yan' }, yanKutu, bilgi, hata.p));
    }
    yenidenOlc();
  }
  function yenidenOlc() {
    if (!olcer) return;
    sikSigdir(duzen);
    sikDuzelt(duzen);
    koduSigdir(duzen.querySelector('.soru-alani'));
    rotaDiz(gezgin.nav, rotaAlani(gezgin.kap));
    gezgineKaydir(gezgin.nav);
    kaydirmalar(duzen);
  }
  function olc() {
    const yeni = olcer.uzun();
    if (yeni === uzun) return yenidenOlc();
    uzun = yeni;
    odagiKoru(dugum, diz);
  }
  function yerlestir() {
    ayril();
    secici.topla();
    if (!masaustu.matches) {
      seritSifirla();
      kilitle.removeAttribute('data-enter');
      dugum.replaceChildren(
        el('div', { class: 'ust-cubuk' }, el('div', { class: 'ust-satir' }, siraYazi, sayac.yazi), sayac.iz),
        ...basi, secici.dugum, bilgi, hata.p, durumlar.ul, altEylemler);
      sayac.yenile();
      ciz();
      return;
    }
    seritKur(d.set.baslik, el('div', { class: 'md-saat' }, sayac.yazi, sayac.iz));
    kilitle.setAttribute('data-enter', '');
    olcer = duzenOlcer(olc);
    gezgin = yarisGezgini(d);
    dugum.replaceChildren(duzen, ipucu, olcer.dugum);
    olcer.kur(s);
    uzun = olcer.uzun();
    diz();
    gozlem = new ResizeObserver(() => requestAnimationFrame(yenidenOlc));
    gozlem.observe(duzen);
    dugum.addEventListener('load', yenidenOlc, true);
    const odak = odakDinle(ipucuCiz);
    const tuslar = kisayollar({ ...sikTuslari(() => secici.siklar), Enter: () => kilitleBas(false) });
    birak = () => { odak(); tuslar(); };
    sayac.yenile();
    ciz();
  }
  return {
    dugum,
    takildi: () => guncelle(d, false),
    guncelle,
    yerlestir,
    kapat() { ayril(); sayac.kapat(); },
    hata(m) { bekliyor = false; hata.yaz(m.ileti); ciz(); },
  };
}

// ---------------------------------------------------------------- Kahoot: açılış
function kahootAcik(d) {
  const s = d.sorular.find((x) => x.sira === d.sira) || d.sorular[d.sorular.length - 1];
  const sonMu = d.sira >= d.set.soruSayisi - 1;
  const hata = hataKutusu();
  const sonraki = el('button', {
    type: 'button', class: 'dugme ana buyuk', text: sonMu ? 'Sonuçları göster' : 'Sıradaki soru',
    onclick() { if (gonder({ tur: 'sonraki' })) sonraki.disabled = true; else hata.yaz('Bağlantı yok; bağlanınca tekrar dene.'); },
  });
  const bekle = el('p', { class: 'not orta', text: 'Kurucu sıradaki soruya geçirecek.' });
  const tablo = el('div');
  let tabloImza = '';

  function guncelle(y) {
    const kurucu = y.oyuncular.find((p) => p.kurucu);
    const izin = y.ben.kurucu || !kurucu?.bagli;
    sonraki.hidden = !izin;
    bekle.hidden = izin;
    if (y.puanli) {
      const acikSayi = y.sorular.filter((x) => x.acik).length;
      const imza = JSON.stringify(y.oyuncular.map((p) => [p.id, p.ad, p.puan, p.dogruSayisi]));
      if (imza !== tabloImza) { tabloImza = imza; tablo.replaceChildren(skorTablosu(y, acikSayi)); }
    }
  }
  guncelle(d);
  const dugum = el('div', { class: 'acik-ekrani' });
  const ipucu = el('p', { class: 'md-ipucu' });
  const sohbetYuva = el('div', { class: 'md-sohbet' });
  const puanlar = d.puanli && el('section', {}, el('h2', { text: 'Puan tablosu' }), tablo);
  let birak = null, olcer = null, uzun = false, gezgin = null, gozlem = null, parcalar = null;
  const duzen = el('div', { class: 'md-duzen' });
  const sonucUyar = () => {
    if (!olcer) return;
    serit.sigdir();
    sikDuzelt(duzen);
    koduSigdir(duzen.querySelector('.soru-alani'));
    rotaDiz(gezgin.nav, rotaAlani(gezgin.kap));
    gezgineKaydir(gezgin.nav);
    kaydirmalar(duzen);
  };
  const serit = sohbetSeridi(duzen);
  function diz() {
    const { soru, sonuc, aciklama, altEylemler } = parcalar;
    const sol = el('aside', { class: 'md-gezgin' }, gezgin.dugumler);
    const kart = el('article', { class: 'md-kart' }, el('div', { class: 'soru-alani' }, soru));
    const puan = puanlar && el('section', { class: 'md-kutu md-puan' }, puanlar);
    duzen.classList.toggle('md-uzun', uzun);
    const kartta = uzun && siklarKartta(s);
    const cok = uzun && cokMetin(s, s);
    duzenSiniflari(duzen, s, uzun, kartta);
    duzen.classList.toggle('md-kodlu', !!soru.some((x) => x.querySelector('.kod-blok')));
    if (uzun) {
      // Puan tablosu boş kalan gezgin sütununa geçer; sağ sütun sonuca ve sohbete kalır.
      if (puan) sol.append(puan);
      duzen.classList.toggle('md-puanli', !!puan);
      const liste = sonuc.find((x) => x.classList.contains('sik-sonuclar'));
      if (cok && !liste.querySelector('.md-kisa')) sikKisalt(liste, sonucUyar);
      // Metin çoksa açıklama şıklardan önce gelir; kısa şıklarda soru kartındaki yer boş kaldıysa şıklar oradadır.
      let icerik = [...sonuc, aciklama].filter(Boolean);
      if (kartta) { kart.firstChild.append(liste); kart.classList.add('md-acikli'); icerik = icerik.filter((x) => x !== liste); }
      else if (cok && aciklama) icerik.splice(1, 0, ...icerik.splice(icerik.indexOf(aciklama), 1));
      duzen.replaceChildren(sol, kart, el('div', { class: 'md-yan' },
        ...[el('section', { class: 'md-kutu md-sonuc md-acikli' }, el('div', { class: 'md-ic' }, icerik)), sohbetYuva, hata.p, altEylemler].filter(Boolean)));
      serit.kur(sohbetYuva, { cok, dugmeli: false });
    } else {
      serit.sok();
      for (const li of blokSiklari(sonuc)) li.classList.remove('md-kisa', 'md-acik-sik');
      kart.firstChild.append(...sonuc.filter((x) => !x.classList.contains('kontrol-yazi')));
      kart.append(altEylemler);
      duzen.replaceChildren(sol, kart, el('div', { class: 'md-yan' },
        ...[aciklama && el('section', { class: 'md-kutu' }, aciklama), sohbetYuva, puan, hata.p].filter(Boolean)));
    }
    sonucUyar();
  }
  function olc() {
    const yeni = olcer.uzun() || cokMetin(s, s);
    if (yeni === uzun) return sonucUyar();
    uzun = yeni;
    odagiKoru(dugum, diz);
  }
  function ayril() {
    birak?.(); birak = null;
    olcer?.kapat(); olcer = null;
    gozlem?.disconnect(); gozlem = null;
  }
  function ipucuCiz() {
    if (!birak) return;
    ipucuYaz(ipucu, odakIpucu() ?? [
      ...(!sonraki.hidden && !sonraki.disabled ? [[['Enter'], sonMu ? 'Sonuçlar' : 'Sıradaki soru']] : []),
      ...(sohbetYuva.firstChild ? [[['/'], 'Sohbet']] : []),
    ]);
  }
  function yerlestir() {
    ayril();
    const blok = cevapBlogu(s, o.durum);
    const ust = el('div', { class: 'ust-satir sabit-degil' },
      el('span', { class: 'sira-yazi', text: `${d.sira + 1}/${d.set.soruSayisi}` }),
      el('span', { class: 'not', text: 'Cevaplar açıldı' }));
    const altEylemler = el('div', { class: 'alt-eylemler' }, sonraki);
    seritKur(d.set.baslik);
    if (!masaustu.matches) {
      sonraki.removeAttribute('data-enter');
      dugum.replaceChildren(...[ust, blok, puanlar, bekle, hata.p, altEylemler].filter(Boolean));
      return;
    }
    const aciklama = blok.querySelector('.aciklama');
    blok.querySelector('.sohbet-giris')?.remove();
    sonraki.setAttribute('data-enter', '');
    altEylemler.prepend(bekle);
    aciklama?.remove();
    const soru = [...blok.querySelectorAll(':scope > :is(.soru-ust, .soru-metin, .gorsel)')];
    const liste = blok.querySelector('.sik-sonuclar');
    liste.classList.toggle('ikili', o.durum.oyuncular.length < 2 && ikiSutun(s.siklar, s.sik_aciklamalari));
    const benim = s.cevaplar?.find((c) => c.oyuncuId === d.ben.id)?.sik;
    const durum = durakDurumu(true, s.dogru, benim);
    const yazi = el('p', {
      class: `kontrol-yazi${durum === 'dogru' ? ' basari' : durum === 'yanlis' ? ' hata' : ''}`,
      text: !s.dogru ? 'Cevaplar açıldı' : durum === 'dogru' ? 'Doğru ✓' : `${durum === 'bos' ? 'Boş bıraktın' : 'Yanlış ✗'} · doğru cevap: ${s.dogru}`,
    });
    parcalar = { soru, sonuc: [yazi, ...[...blok.children].filter((x) => !soru.includes(x))], aciklama, altEylemler };
    olcer = duzenOlcer(olc);
    gezgin = yarisGezgini(o.durum);
    dugum.replaceChildren(duzen, ipucu, olcer.dugum);
    olcer.kur(s);
    uzun = olcer.uzun() || cokMetin(s, s);
    diz();
    gozlem = new ResizeObserver(() => requestAnimationFrame(sonucUyar));
    gozlem.observe(duzen);
    dugum.addEventListener('load', sonucUyar, true);
    if (o.durum.asistanVar) { sohbetAc(s.id, null, sohbetYuva); diz(); }
    const odak = odakDinle(ipucuCiz);
    const tuslar = kisayollar({
      Enter: () => { if (!sonraki.hidden && !sonraki.disabled) sonraki.click(); },
      '/': () => serit.odakla(sohbetYuva),
    });
    birak = () => { odak(); tuslar(); };
    ipucuCiz();
  }
  return {
    dugum,
    yerlestir,
    guncelle(y) { guncelle(y); ipucuCiz(); },
    kapat() { ayril(); if (sohbetYuva.firstChild) o?.sohbet?.kapat(); },
    hata(m) { sonraki.disabled = false; hata.yaz(m.ileti); },
  };
}

// ---------------------------------------------------------------- Serbest: çözüm
function serbestCozum(d) {
  const sorular = [...d.sorular].sort((a, b) => a.sira - b.sira);
  const n = sorular.length;
  const yerel = new Map(sorular.map((s) => [s.id, { sik: s.benim?.sik ?? null, guven: s.benim?.guven ?? null, neden: s.benim?.neden ?? '' }]));
  let i = Math.min(Math.max(Number(d.ben.konum) || 0, 0), n - 1);
  let sureBitti = false, gonderiliyor = false, silahli = false, silahZaman = null;
  let nedenZaman = null, nedenId = null, secici = null, kontrolD = null;
  const kapali = () => sureBitti || gonderiliyor;
  const tamamMi = (c) => !!c.sik;
  const kilitliler = new Map(); // soruId -> { dogru, aciklama, sik_aciklamalari } ("Cevabı gör" sonrası)
  const istenen = new Set(); // kontrol gönderildi, kilit henüz gelmedi
  // Sunucudan gelen kilitleri işler; görüntülenen soru yeni kilitlendiyse true.
  function kilitIsle(y) {
    let simdiki = false;
    for (const ys of y.sorular) {
      if (!ys.benim?.kilitli || kilitliler.has(ys.id) || !yerel.has(ys.id)) continue;
      kilitliler.set(ys.id, { dogru: ys.dogru ?? null, aciklama: ys.aciklama ?? null, sik_aciklamalari: ys.sik_aciklamalari });
      istenen.delete(ys.id);
      Object.assign(yerel.get(ys.id), { sik: ys.benim.sik ?? null, guven: ys.benim.guven ?? null, neden: ys.benim.neden || '' });
      if (ys.id === sorular[i]?.id) simdiki = true;
    }
    return simdiki;
  }

  const sayac = sayacOlustur(dakikaSaniye, () => { sureBitti = true; ciz(); });
  const siraYazi = el('button', {
    type: 'button', class: 'sira-yazi metin-dugme', 'aria-expanded': 'false',
    onclick() { soruGezgini.hidden = !soruGezgini.hidden; ciz(); },
  });
  const noktalar = sorular.map((s, j) => el('button', {
    type: 'button', class: 'nokta', text: String(j + 1),
    onclick() {
      if (masaustu.matches) return git(j);
      soruGezgini.hidden = true; git(j); ciz(); siraYazi.focus();
    },
  }));
  const soruGezgini = el('nav', { class: 'noktalar', 'aria-label': 'Sorular', hidden: true }, noktalar);
  const soruAlani = el('div', { class: 'soru-alani' });
  const onceki = el('button', { type: 'button', class: 'dugme', text: '‹ Önceki', onclick: () => git(i - 1) });
  const sonrakiD = el('button', { type: 'button', class: 'dugme ana buyuk', text: 'Sonraki ›', onclick: () => git(i + 1) });
  const gonderD = el('button', { type: 'button', class: 'dugme', text: 'Gönder', onclick: gonderBas });
  const altEylemler = el('div', { class: 'alt-eylemler iki-dugme' }, onceki, sonrakiD);
  const gonderAlani = el('div', { class: 'gonder-alani' });
  const bilgi = el('p', { class: 'not orta', hidden: true });
  const hata = hataKutusu();
  const durumlar = canliListe('oyuncu-durum');
  const dugum = el('div', { class: 'cozum-ekrani' });
  const gecen = gecenOlustur();
  const saat = el('div', { class: 'md-saat' });
  const gezginBas = el('div');
  const rotaKap = el('div', { class: 'md-rota-kap' });
  const sayim = el('ul', { class: 'md-sayim' });
  const duzen = el('div', { class: 'md-duzen' });
  const kart = el('article', { class: 'md-kart' });
  const yan = el('div', { class: 'md-yan' });
  const serit = sohbetSeridi(duzen);
  let olcer = null, olculen = null, uzun = false, gozlem = null, sonucDugumleri = null;
  const yanKutu = el('section', { class: 'md-kutu' });
  const sohbetYuva = el('div', { class: 'md-sohbet' });
  const ipucu = el('p', { class: 'md-ipucu' });
  const bitirD = el('button', { type: 'button', class: 'dugme ana', 'data-enter': '', onclick: gonderBas });
  let birak = null, sohbetId = null, gosterilen = null;

  function taslakGonder(id) {
    if (kilitliler.has(id)) return;
    const c = yerel.get(id);
    gonder({ tur: 'taslak', soruId: id, sik: c.sik, guven: c.guven, neden: c.neden.trim().slice(0, 120) });
  }
  function nedenBosalt() {
    if (!nedenZaman) return;
    clearTimeout(nedenZaman);
    nedenZaman = null;
    taslakGonder(nedenId);
  }
  function kontrolBas(id) {
    if (kapali() || kilitliler.has(id) || istenen.has(id)) return;
    nedenBosalt();
    if (!gonder({ tur: 'kontrol', soruId: id })) { hata.yaz('Bağlantı yok; bağlanınca tekrar dene.'); return; }
    hata.yaz('');
    istenen.add(id);
    ciz();
  }
  // Kilitli soru: doğru şık ✓, yanlış seçimim ✗; altında sonuç satırı ve varsa açıklama.
  function kontrolSonucu(s, c, k) {
    secici.siklar.forEach((b, j) => {
      const dogru = k.dogru === HARF[j], yanlis = !!k.dogru && !dogru && c.sik === HARF[j];
      if (dogru || yanlis) {
        b.classList.add(dogru ? 'dogru-sik' : 'yanlis-sik');
        b.append(el('span', { class: 'sik-isaret', text: dogru ? '✓' : '✗' }));
      }
      if (k.sik_aciklamalari?.[j]) {
        b.classList.add('aciklamali');
        b.append(matDugum('span', `sik-aciklama${dogru || yanlis ? ' belirgin' : ''}`, k.sik_aciklamalari[j]));
      }
    });
    const yazi = !k.dogru ? (c.sik ? 'Cevabın kilitlendi.' : 'Boş bıraktın; cevabın kilitlendi.')
      : !c.sik ? `Boş bıraktın ✗ · doğru cevap: ${k.dogru}`
        : c.sik === k.dogru ? 'Doğru ✓' : `Yanlış ✗ · doğru cevap: ${k.dogru}`;
    return [
      el('p', { class: `kontrol-yazi${k.dogru && c.sik ? (c.sik === k.dogru ? ' basari' : ' hata') : ''}`, text: yazi }),
      k.aciklama && el('div', { class: 'aciklama' }, el('h3', { text: 'Açıklama' }), matDugum('div', 'aciklama-metin', k.aciklama)),
      sohbetGirisi(s, d),
    ];
  }
  function soruCiz() {
    const s = sorular[i];
    const c = yerel.get(s.id);
    const k = kilitliler.get(s.id);
    secici = cevapSecici(s, c, () => kapali() || !!k || istenen.has(s.id), (alan) => {
      if (alan === 'neden') {
        nedenId = s.id;
        clearTimeout(nedenZaman);
        nedenZaman = setTimeout(() => { nedenZaman = null; taslakGonder(s.id); }, 500);
      } else {
        taslakGonder(s.id);
        ciz();
      }
    });
    kontrolD = k ? null : el('button', { type: 'button', class: 'dugme', text: 'Cevabı gör', onclick: () => kontrolBas(s.id) });
    const sonuc = (k ? kontrolSonucu(s, c, k) : [kontrolD]).filter(Boolean);
    if (masaustu.matches) masaustuSoru(s, c, k, sonuc);
    else soruAlani.replaceChildren(...soruBasi(s, !!k), secici.dugum, ...sonuc);
    ciz();
  }
  // Kısa soruda şıklar ortada; uzun soruda sağ sütunda. Sağ sütun güven/gerekçe ya da sonuç ve sohbet.
  function masaustuSoru(s, c, k, sonuc) {
    const kod = olculen === s.id ? soruAlani.querySelector('.kod-blok')?.scrollTop ?? 0 : 0;
    soruAlani.replaceChildren(...soruBasi(s, !!k));
    if (olculen !== s.id) {
      olculen = s.id;
      serit.kapat();
      olcer.kur(s);
    }
    uzun = olcer.uzun() || cokMetin(s, k);
    sonucDugumleri = null;
    if (k) {
      const benim = [c.guven && `Güvenin: ${GUVEN[c.guven]}`, c.neden && `Gerekçen: ${c.neden}`].filter(Boolean).join(' · ');
      if (!c.sik) {
        sonuc[0].textContent = k.dogru ? `Boş bıraktın · doğru cevap: ${k.dogru}` : sonuc[0].textContent;
      }
      sonucDugumleri = [...sonuc.filter((x) => !x.classList.contains('sohbet-giris')),
        ...(benim ? [el('p', { class: 'not md-benim', text: benim })] : [])];
      secici.siklarKutu.classList.toggle('ikili', ikiSutun(s.siklar, k.sik_aciklamalari));
    }
    const istenenId = k && d.asistanVar ? s.id : null;
    if (istenenId !== sohbetId || (istenenId && !sohbetYuva.firstChild)) {
      if (sohbetYuva.firstChild) o.sohbet?.kapat();
      sohbetId = istenenId;
      if (istenenId) sohbetAc(istenenId, null, sohbetYuva);
    }
    diz();
    const blok = soruAlani.querySelector('.kod-blok');
    if (blok) blok.scrollTop = kod;
  }
  function diz() {
    const soru = sorular[i];
    const k = kilitliler.get(soru.id);
    const eylem = k ? (i === n - 1 ? [bitirD] : [sonrakiD]) : [kontrolD, sonrakiD];
    altEylemler.replaceChildren(onceki, ...eylem.filter(Boolean));
    const kartta = uzun && siklarKartta(soru);
    const cok = uzun && cokMetin(soru, k);
    duzenSiniflari(duzen, soru, uzun, kartta);
    duzen.classList.toggle('md-kodlu', !!soruAlani.querySelector('.kod-blok'));
    kart.classList.toggle('md-acikli', !!k && kartta);
    if (!cok) for (const b of secici.siklar) { b.classList.remove('md-kisa', 'md-acik-sik'); b.removeAttribute('aria-expanded'); }
    else if (!secici.siklarKutu.querySelector('.md-kisa')) (secici.ciz(), sikKisalt(secici.siklarKutu, yenidenOlc));
    if (k) {
      // Metin çoksa açıklama şıklardan önce gelir.
      let icerik = [...sonucDugumleri];
      if (uzun && !kartta) icerik.splice(cok ? sonucDugumleri.length : 1, 0, secici.siklarKutu);
      if (cok && !kartta) icerik = [...icerik.filter((x) => !x.matches('.md-benim')), ...icerik.filter((x) => x.matches('.md-benim'))];
      yanKutu.replaceChildren(...(uzun ? [el('div', { class: 'md-ic' }, icerik)] : icerik));
    } else yanKutu.replaceChildren(...secici.yan());
    yanKutu.classList.toggle('md-sonuc', !!k);
    yanKutu.classList.toggle('md-acikli', !!k);
    if (uzun) {
      kart.replaceChildren(soruAlani);
      if (kartta) {
        soruAlani.append(secici.siklarKutu);
        kart.append(altEylemler);
        yan.replaceChildren(yanKutu, ...(k ? [sohbetYuva] : []), bilgi, hata.p);
      } else if (k) yan.replaceChildren(yanKutu, sohbetYuva, bilgi, hata.p, altEylemler);
      else yan.replaceChildren(yanKutu, sikKarti(secici.siklarKutu, altEylemler), bilgi, hata.p);
    } else {
      soruAlani.append(secici.siklarKutu);
      kart.replaceChildren(soruAlani, bilgi, hata.p, altEylemler);
      yan.replaceChildren(yanKutu, sohbetYuva);
    }
    if (k && uzun) serit.kur(sohbetYuva, { cok, dugmeli: !!yanKutu.querySelector('.aciklama, .sik-aciklama') });
    else serit.sok();
    yenidenOlc();
  }
  // Kod boyu ve rota, yerleşim ya da yükseklik değişince yeniden hesaplanır.
  function yenidenOlc() {
    if (!olcer) return;
    sikSigdir(duzen);
    serit.sigdir();
    sikDuzelt(duzen);
    koduSigdir(soruAlani);
    rotaDiz(soruGezgini, rotaAlani(rotaKap));
    gezgineKaydir(soruGezgini);
    kaydirmalar(duzen);
  }
  function olc() {
    if (!olcer || olculen == null) return;
    const yeni = olcer.uzun() || cokMetin(sorular[i], kilitliler.get(sorular[i].id));
    if (yeni === uzun) return yenidenOlc();
    uzun = yeni;
    odagiKoru(dugum, () => { diz(); ciz(); });
  }
  function ayril() {
    birak?.(); birak = null;
    olcer?.kapat(); olcer = null; olculen = null;
    gozlem?.disconnect(); gozlem = null;
    dugum.removeEventListener('load', yenidenOlc, true);
    if (sohbetYuva.firstChild) o?.sohbet?.kapat();
    sohbetId = null;
  }
  function yerlestir() {
    ayril();
    if (!masaustu.matches) {
      seritSifirla();
      soruGezgini.hidden = true;
      rotaSok(soruGezgini);
      sonrakiD.removeAttribute('data-enter');
      kontrolD?.removeAttribute('data-enter');
      sonrakiD.className = 'dugme ana buyuk';
      altEylemler.replaceChildren(onceki, sonrakiD);
      dugum.replaceChildren(
        el('div', { class: 'ust-cubuk' }, el('div', { class: 'ust-satir' }, siraYazi, sayac.yazi), sayac.iz),
        soruGezgini, soruAlani, bilgi, hata.p, durumlar.ul, gonderAlani, altEylemler);
      sayac.yenile();
      soruCiz();
      return;
    }
    gosterilen = null;
    saat.replaceChildren(gecen.yazi, sayac.yazi, sayac.iz);
    seritKur(d.set.baslik, saat, gonderD);
    soruGezgini.hidden = false;
    olcer = duzenOlcer(olc);
    rotaKap.replaceChildren(soruGezgini);
    duzen.replaceChildren(el('aside', { class: 'md-gezgin' }, gezginBas, rotaKap, sayim, durumlar.ul), kart, yan);
    dugum.replaceChildren(duzen, ipucu, olcer.dugum);
    gozlem = new ResizeObserver(() => requestAnimationFrame(yenidenOlc));
    gozlem.observe(duzen);
    dugum.addEventListener('load', yenidenOlc, true);
    const odak = odakDinle(ipucuCiz);
    const tuslar = kisayollar({
      ...sikTuslari(() => secici.siklar),
      Enter: enterBas,
      ArrowLeft: () => git(i - 1),
      ArrowRight: () => git(i + 1),
      '/': () => serit.odakla(sohbetYuva),
    });
    birak = () => { odak(); tuslar(); };
    sayac.yenile();
    soruCiz();
  }
  function enterBas() {
    const s = sorular[i];
    if (kilitliler.has(s.id)) { if (i < n - 1) git(i + 1); else gonderBas(); }
    else if (silahli) gonderBas();
    else if (yerel.get(s.id).sik) kontrolBas(s.id);
  }
  function ipucuCiz() {
    if (!birak) return;
    const s = sorular[i], k = kilitliler.has(s.id);
    const enter = kapali() ? null : k ? (i < n - 1 ? 'Sonraki soru' : 'Testi bitir') : silahli ? 'Testi bitir' : yerel.get(s.id).sik && !istenen.has(s.id) ? 'Cevabı gör' : null;
    ipucuYaz(ipucu, odakIpucu() ?? [
      ...(!k && !kapali() && !istenen.has(s.id) ? [sikIpucu(s.siklar.length)] : []),
      ...(enter ? [[['Enter'], enter]] : []),
      ...(n > 1 ? [[['←', '→'], 'Soru değiştir']] : []),
      ...(sohbetYuva.firstChild ? [[['/'], 'Sohbet']] : []),
    ]);
  }
  function masaustuCiz() {
    const durumlari = sorular.map((s) => durakDurumu(kilitliler.has(s.id), kilitliler.get(s.id)?.dogru, yerel.get(s.id).sik));
    const kacTane = (x) => durumlari.filter((y) => y === x).length;
    gezginBas.replaceChildren(...gezginBasi(i, n, kilitliler.size));
    sayim.replaceChildren(...sayimListesi([
      ...(d.puanli ? [['dogru', 'Doğru', kacTane('dogru')], ['yanlis', 'Yanlış', kacTane('yanlis')], ['bos', 'Boş', kacTane('bos')]]
        : [['cevapli', 'Cevaplanan', kilitliler.size]]),
      ['isaretli', 'İşaretli', kacTane('isaretli')]]));
    // Gezgin yalnız soru değişince kayar; elle kaydırılan yer her güncellemede bozulmaz.
    if (gosterilen !== i && soruGezgini.isConnected) { gosterilen = i; gezgineKaydir(soruGezgini); }
    const acik = kilitliler.has(sorular[i].id);
    sonrakiD.className = `dugme${acik ? ' ana' : ''}`;
    sonrakiD.toggleAttribute('data-enter', acik);
    if (kontrolD) { kontrolD.className = 'dugme ana'; kontrolD.toggleAttribute('data-enter', !!yerel.get(sorular[i].id).sik); }
    const bosSayi = sorular.filter((q) => !tamamMi(yerel.get(q.id))).length;
    gonderD.className = `dugme${silahli ? ' md-silahli' : ''}`;
    gonderD.textContent = bitirD.textContent = gonderiliyor ? 'Gönderiliyor…'
      : silahli ? `${bosSayi ? `${bosSayi} soru boş · ` : ''}Bitirmek için tekrar tıkla` : 'Testi bitir';
    bitirD.disabled = kapali();
    ipucuCiz();
  }
  function silahBirak() { clearTimeout(silahZaman); silahZaman = null; silahli = false; }
  function git(j) {
    if (j < 0 || j >= n || j === i) return;
    nedenBosalt();
    silahBirak();
    i = j;
    soruCiz();
    gonder({ tur: 'konum', sira: i });
    scrollTo(0, 0);
  }
  function gonderBas() {
    if (kapali()) return;
    nedenBosalt();
    if (!silahli) {
      silahli = true;
      silahZaman = setTimeout(() => { silahZaman = null; silahli = false; ciz(); }, 5000);
      ciz();
      gonderD.scrollIntoView({ block: 'nearest' });
      return;
    }
    silahBirak();
    if (!gonder({ tur: 'gonder' })) { hata.yaz('Bağlantı yok; bağlanınca tekrar dene.'); return; }
    hata.yaz('');
    gonderiliyor = true;
    ciz();
  }
  function ciz() {
    siraYazi.textContent = `${i + 1}/${n} ${soruGezgini.hidden ? '▾' : '▴'}`;
    siraYazi.setAttribute('aria-expanded', String(!soruGezgini.hidden));
    noktalar.forEach((b, j) => {
      const c = yerel.get(sorular[j].id);
      const k = kilitliler.get(sorular[j].id);
      b.dataset.sohbetSoru = sorular[j].id;
      if (masaustu.matches) return durakCiz(b, j, durakDurumu(!!k, k?.dogru, c.sik), j === i);
      // Boş bırakılan soru yanlıştan ayrı, nötr gösterilir.
      const sonuc = !k?.dogru ? '' : !c.sik ? 'bos' : c.sik === k.dogru ? 'dogru' : 'yanlis';
      b.className = `nokta${j === i ? ' simdiki' : ''}${tamamMi(c) ? ' tamam' : ''}${sonuc ? ` nokta-${sonuc}` : ''}`;
      b.textContent = `${j + 1}${{ dogru: '✓', yanlis: '✗', bos: '–' }[sonuc] ?? ''}`;
      delete b.dataset.etiket;
      b.setAttribute('aria-label', `${j + 1}. soru${sonuc ? `, ${DURAK_ADI[sonuc]}` : tamamMi(c) ? ', tamam' : ''}`);
      if (j === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    sohbetIsaretle();
    secici?.ciz();
    if (kontrolD) kontrolD.disabled = kapali() || istenen.has(sorular[i].id);
    onceki.disabled = i === 0;
    const sonMu = i === n - 1;
    sonrakiD.hidden = sonMu;
    gonderD.disabled = kapali();
    bilgi.hidden = !sureBitti;
    bilgi.textContent = sureBitti ? 'Süre doldu, sonuçlar açılıyor…' : '';
    if (masaustu.matches) return masaustuCiz();
    gonderD.className = silahli ? 'dugme ana buyuk' : sonMu ? 'dugme ana buyuk' : 'metin-dugme';
    const hedef = sonMu ? altEylemler : gonderAlani;
    if (gonderD.parentElement !== hedef) hedef.append(gonderD);
    const bosSayi = sorular.filter((q) => !tamamMi(yerel.get(q.id))).length;
    gonderD.textContent = gonderiliyor ? 'Gönderiliyor…' : silahli ? `${bosSayi ? `${bosSayi} soru boş · ` : ''}Göndermek için tekrar dokun` : 'Gönder';
  }
  function guncelle(y, ilk) {
    if (kilitIsle(y)) soruCiz(); else ciz();
    sayac.ayarla(y.bitis, y.sureMs);
    durumlar.ciz(y.oyuncular.filter((p) => p.id !== y.ben.id).map((p) => [
      `${p.ad} ${p.gonderdi ? '✓' : `${p.isaretli ?? 0}/${n}`}${oyuncuEki(y, p)}`, p.gonderdi ? 'tamam' : '']));
    gecen.ayarla(y.bitis == null ? y.testBaslangic : null);
    if (ilk) {
      // Yeniden bağlanınca sunucuya ulaşmamış taslakları gönder.
      for (const s of y.sorular) {
        const b = s.benim || {}, c = yerel.get(s.id);
        if (!kilitliler.has(s.id) && c && (c.sik !== (b.sik ?? null) || c.guven !== (b.guven ?? null) || c.neden.trim() !== (b.neden || ''))) taslakGonder(s.id);
      }
      for (const id of istenen) gonder({ tur: 'kontrol', soruId: id });
      if (gonderiliyor) gonder({ tur: 'gonder' });
    }
  }
  kilitIsle(d); // soru, ekran takıldıktan sonra `yerlestir` ile çizilir

  return {
    dugum,
    takildi: () => guncelle(d, false),
    guncelle,
    yerlestir,
    kapat() { nedenBosalt(); silahBirak(); ayril(); sayac.kapat(); gecen.kapat(); },
    hata(m) {
      gonderiliyor = false;
      hata.yaz(m.ileti);
      istenen.clear();
      ciz();
    },
  };
}

// ---------------------------------------------------------------- Serbest: gönderdikten sonra
function serbestBekle(d) {
  const n = d.set.soruSayisi;
  const sayac = sayacOlustur(dakikaSaniye);
  const durumlar = el('ul', { class: 'bekle-ilerleme', 'aria-label': 'Diğer oyuncuların ilerlemesi', 'aria-live': 'polite', role: 'status' });
  const ozet = el('p');
  const kontrol = el('p', { class: 'not', hidden: true });
  const bekleme = el('p', { class: 'bekle-mesaj' });
  const uyari = el('p', { class: 'not' });
  const hata = hataKutusu();
  let imza = '', acZaman = null;
  const acBirak = () => { clearTimeout(acZaman); acZaman = null; ac.textContent = 'Şimdi aç'; };
  const ac = el('button', {
    type: 'button', class: 'dugme', text: 'Şimdi aç',
    onclick() {
      if (!acZaman) {
        ac.textContent = 'Herkes için açmak üzere tekrar dokun';
        acZaman = setTimeout(acBirak, 5000);
        return;
      }
      acBirak();
      if (gonder({ tur: 'simdiAc' })) ac.disabled = true; else hata.yaz('Bağlantı yok; bağlanınca tekrar dene.');
    },
  });
  const kurucuAlani = el('div', { class: 'bekle-kurucu' }, ac, uyari);
  function guncelle(y) {
    sayac.ayarla(y.bitis, y.sureMs);
    const isaretli = y.sorular.filter((s) => s.benim?.sik).length;
    const kontroller = y.sorular.filter((s) => s.benim?.kilitli && s.dogru);
    ozet.textContent = `${n} sorudan ${isaretli}'sini işaretledin`;
    kontrol.hidden = !kontroller.length;
    kontrol.textContent = `${kontroller.length} soruyu kontrol ettin, ${kontroller.filter((s) => s.benim.sik === s.dogru).length}'u doğru`;
    const digerleri = y.oyuncular.filter((p) => p.id !== y.ben.id);
    const satirlar = digerleri.map((p) => [p.ad + oyuncuEki(y, p), p.gonderdi, p.isaretli ?? 0]);
    const yeni = JSON.stringify(satirlar);
    if (yeni !== imza) {
      imza = yeni;
      durumlar.replaceChildren(...satirlar.map(([ad, bitti, sayi]) => el('li', { class: bitti ? 'tamam' : '' },
        el('div', { class: 'bekle-satir' }, el('span', { text: ad }), el('span', { class: 'bekle-sayi', text: bitti ? '✓ bitirdi' : `${sayi}/${n}` })),
        el('div', { class: 'bekle-iz', 'aria-hidden': 'true' }, el('div', { class: 'bekle-cubuk', style: `width:${bitti ? 100 : Math.max(0, Math.min(100, n ? sayi / n * 100 : 0))}%` })))));
    }
    const bitirmeyenler = digerleri.filter((p) => !p.gonderdi);
    const kim = bitirmeyenler.length === 1 ? bitirmeyenler[0].ad : `${bitirmeyenler.length} kişi`;
    bekleme.textContent = bitirmeyenler.length ? `${kim} bitirince sonuçlar açılacak${y.bitis != null ? ' ya da süre dolunca' : ''}.` : 'Sonuçlar açılıyor…';
    uyari.textContent = bitirmeyenler.length === 1 ? `${bitirmeyenler[0].ad}'in kalan soruları boş sayılır.` : 'Bitirmeyenlerin kalan soruları boş sayılır.';
    kurucuAlani.hidden = !y.ben.kurucu;
  }
  return {
    yerlestir: () => seritKur(d.set.baslik),
    dugum: el('div', { class: 'bekle-ekrani' },
      el('div', { class: 'bekle-kart' },
        el('img', { src: '/logo.svg', width: 56, height: 56, alt: '' }),
        el('h1', { text: 'Gönderildi ✓' }), ozet, kontrol,
        el('div', { class: 'bekle-sayac' }, sayac.yazi, sayac.iz),
        durumlar, bekleme, kurucuAlani, hata.p)),
    takildi: () => guncelle(d),
    guncelle,
    kapat() { acBirak(); sayac.kapat(); },
    hata(m) { ac.disabled = false; hata.yaz(m.ileti); },
  };
}

// ---------------------------------------------------------------- Sonuç
function sonucEkrani(d) {
  const sorular = [...d.sorular].sort((a, b) => a.sira - b.sira);
  const yanlislar = sorular.filter((s) => s.dogru && s.cevaplar?.find((c) => c.oyuncuId === d.ben.id)?.sik !== s.dogru);
  let yanlisSuz = false;
  function telefon() {
    const liste = el('div');
    function filtrele(yanlis) {
      yanlisSuz = yanlis;
      liste.replaceChildren(...(yanlis && !yanlislar.length
        ? [el('p', { class: 'basari', text: 'Yanlış veya boş cevabın yok ✓' })]
        : (yanlis ? yanlislar : sorular).map((s) => cevapBlogu(s, d))));
    }
    filtrele(yanlisSuz);
    return el('div', { class: 'sonuc-ekrani' },
      el('h1', { text: 'Sonuçlar' }),
      el('p', { class: 'not', text: [d.set.baslik, d.set.ders].filter(Boolean).join(' · ') }),
      d.puanli && skorTablosu(d, d.set.soruSayisi),
      kopyaDugmesi('Sonuçları kopyala', () => sonucMetni(o?.durum || d), 'dugme ana buyuk'),
      d.puanli && secenekler('sonuc-filtre', [[false, 'Tümü'], [true, `Yanlışlarım (${yanlislar.length})`]], yanlisSuz, filtrele),
      liste,
      el('a', { href: '#/', class: 'dugme', text: 'Ana sayfaya dön' }));
  }
  return sonucEkraniSec(d, { durumVer: () => o?.durum || d, cevapBlogu, skorTablosu, sohbetGirisi }, telefon);
}

// ---------------------------------------------------------------- Asistana soru
const sohbetGorulen = new Map();
function sohbetAnahtari(id) { return `testOdasi.sohbet.${o.kod}.${o.kimlik.oyuncuId}.${id}`; }
function sohbetSonYanit(s) { return s?.sohbet?.findLast(m => m.kim === 'asistan')?.id ?? ''; }
function sohbetOkunmamis(s) {
  if (!s) return false;
  const anahtar = sohbetAnahtari(s.id);
  if (!sohbetGorulen.has(anahtar)) {
    let id = '';
    try { id = localStorage.getItem(anahtar) || ''; } catch { /* özel pencere */ }
    sohbetGorulen.set(anahtar, id);
  }
  return !!sohbetSonYanit(s) && sohbetGorulen.get(anahtar) !== sohbetSonYanit(s);
}
function sohbetOkundu(s) {
  const anahtar = sohbetAnahtari(s.id), id = sohbetSonYanit(s);
  sohbetGorulen.set(anahtar, id);
  try { localStorage.setItem(anahtar, id); } catch { /* özel pencere */ }
}
function sohbetIsaretle() {
  if (!o?.durum) return;
  for (const b of o.govde.querySelectorAll('[data-sohbet-soru]')) {
    const s = o.durum.sorular.find(s => s.id === b.dataset.sohbetSoru);
    const okunmamis = sohbetOkunmamis(s);
    b.classList.toggle('okunmamis', okunmamis);
    if (b.dataset.etiket) b.setAttribute('aria-label', `${b.dataset.etiket}${okunmamis ? ', yeni yanıt' : ''}`);
    if (b.classList.contains('sohbet-giris')) b.setAttribute('aria-label', `WickWick'e sor${okunmamis ? ', yeni yanıt' : ''}`);
  }
}
function sohbetGirisi(s, d) {
  if (!d.asistanVar) return null;
  const b = el('button', { type: 'button', class: 'dugme sohbet-giris', text: "WickWick'e sor", onclick: () => sohbetAc(s.id, b) });
  b.dataset.sohbetSoru = s.id;
  const okunmamis = sohbetOkunmamis(o?.durum?.sorular.find(x => x.id === s.id) ?? s);
  b.classList.toggle('okunmamis', okunmamis);
  b.setAttribute('aria-label', `WickWick'e sor${okunmamis ? ', yeni yanıt' : ''}`);
  return b;
}
// yuva verilirse (masaüstü yan sütunu) panel kalıcıdır: katman, kilit ve odak tuzağı yok.
function sohbetAc(id, giris, yuva) {
  o.sohbet?.kapat();
  const oturum = o, kaydirma = scrollY, govdeStili = document.body.getAttribute('style');
  let iyimser = [], imza = '', hata = '', altta = true;
  const dugumler = new Map();
  const icerik = el('div', { class: 'sohbet-icerik' });
  const liste = el('div', { class: 'sohbet-mesajlar', role: 'log', 'aria-label': 'Sohbet', 'aria-relevant': 'additions', tabindex: 0, onscroll() { altta = liste.scrollHeight - liste.scrollTop - liste.clientHeight < 48; } }, icerik);
  const durum = el('p', { class: 'sohbet-durum not', role: 'status' });
  const alan = el('textarea', { rows: 1, maxLength: 500, placeholder: 'Sorunu yaz…', 'aria-label': 'Sorun',
    oninput: boyutla,
    onkeydown(e) { if (yuva && e.key === 'Escape') { e.preventDefault(); alan.blur(); return; } if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); gonderBas(); } },
  });
  const gonderD = el('button', { type: 'submit', class: 'dugme ana', text: 'Gönder' });
  const oneriler = el('div', { class: 'sohbet-oneriler' }, ['Neden bu şık doğru?', 'Benim şıkkım neden yanlış?', 'Daha basit anlat', 'Benzer bir örnek ver'].map(metin =>
    el('button', { type: 'button', class: 'dugme', text: metin, onclick: () => gonderBas(metin) })));
  const bosSohbet = el('div', {}, el('p', { class: 'sohbet-ipucu not', text: 'Bu soruda takıldığın yeri sor.' }), oneriler);
  const kapatD = el('button', { type: 'button', class: 'dugme', text: 'Kapat', onclick: kapat });
  const panel = el('section', { class: `sohbet-panel${yuva ? ' sohbet-gomulu' : ''}`, role: yuva ? 'region' : 'dialog', 'aria-modal': yuva ? null : 'true', 'aria-label': `${id} · WickWick'e sor`, tabindex: -1 },
    el('header', { class: 'sohbet-baslik' }, el('h2', { text: yuva ? "WickWick'e sor" : `${id} · WickWick'e sor` }), !yuva && kapatD),
    liste, bosSohbet,
    el('form', { class: 'sohbet-form', onsubmit(e) { e.preventDefault(); gonderBas(); } }, durum, el('div', { class: 'sohbet-yaz' }, alan, gonderD)));
  const katman = el('div', { class: 'sohbet-katman', onclick(e) { if (e.target === katman) kapat(); } }, panel);
  function soru() { return oturum.durum.sorular.find(s => s.id === id); }
  function sona() {
    icerik.style.paddingBottom = '';
    const balon = yuva?.closest('.md-uzun') && [...icerik.querySelectorAll('.sohbet-satir.oyuncu')].at(-1);
    if (!balon || liste.scrollHeight <= liste.clientHeight + 1) liste.scrollTop = liste.scrollHeight;
    else {
      // Son soru balonu üstten tam görünsün; yanıt onun altında başlar.
      const hedef = icUst(liste, balon) - 8, bosluk = hedef + liste.clientHeight - liste.scrollHeight;
      if (bosluk > 0) icerik.style.paddingBottom = `${bosluk}px`;
      liste.scrollTop = hedef;
    }
    if (yuva && liste.clientHeight) kaymaIzle(liste);
  }
  function boyutla() {
    alan.style.height = 'auto';
    alan.style.height = `${Math.min(120, alan.scrollHeight)}px`;
    gonderD.disabled = !alan.value.trim() || oturum.ws?.readyState !== 1;
  }
  function gonderBas(onerilen) {
    const metin = (onerilen ?? alan.value).trim();
    if (!metin || !gonder({ tur: 'sor', soruId: id, metin })) return;
    const sayi = (soru()?.sohbet ?? []).filter(m => m.kim === 'oyuncu').length;
    iyimser.push({ id: `yerel-${Date.now()}-${iyimser.length}`, kim: 'oyuncu', metin, sira: sayi + iyimser.length + 1 });
    alan.value = ''; hata = ''; altta = true; guncelle(); boyutla(); sona();
  }
  function guncelle(sunucudan = false) {
    const s = soru();
    if (!s?.sohbet) { kapat(); return; }
    const mesajlar = s.sohbet;
    if (sunucudan) {
      const sayi = mesajlar.filter(m => m.kim === 'oyuncu').length;
      iyimser = iyimser.filter(m => m.sira > sayi);
    }
    const hepsi = [...mesajlar, ...iyimser], yeniImza = JSON.stringify(hepsi.map(m => m.id));
    if (yeniImza !== imza) {
      imza = yeniImza;
      const kalan = new Set(hepsi.map(m => m.id));
      for (const [id, d] of dugumler) if (!kalan.has(id)) { d.remove(); dugumler.delete(id); }
      for (const m of hepsi) {
        if (dugumler.has(m.id)) continue;
        const d = el('div', { class: `sohbet-satir ${m.kim}`, 'aria-label': m.kim === 'asistan' ? 'WickWick' : 'Sen' },
          m.kim === 'asistan' && el('img', { src: '/logo.svg', alt: '', class: 'sohbet-avatar' }),
          m.kim === 'asistan' ? sohbetMetni(m.metin) : el('div', { class: 'sohbet-baloncuk', text: m.metin }));
        dugumler.set(m.id, d);
      }
      hepsi.forEach((m, i) => { const d = dugumler.get(m.id); if (icerik.children[i] !== d) icerik.insertBefore(d, icerik.children[i] ?? null); });
      if (altta) sona();
    }
    sohbetOkundu(s); sohbetIsaretle();
    bosSohbet.hidden = hepsi.length > 0;
    for (const b of oneriler.children) b.disabled = oturum.ws?.readyState !== 1;
    const bekliyor = hepsi.at(-1)?.kim === 'oyuncu';
    durum.textContent = hata || (oturum.ws?.readyState !== 1 ? 'Bağlantı kesildi; yeniden bağlanılıyor…' : s.sohbetDurum === 'yaziyor' ? 'Düşünüyor…' : bekliyor ? (oturum.durum.asistanBagli ? 'Yanıt için sırada…' : 'Asistan çevrimdışı; sorun kuyrukta bekliyor.') : '');
    durum.classList.toggle('baglanti-uyari', !hata && oturum.ws?.readyState !== 1);
    gonderD.disabled = !alan.value.trim() || oturum.ws?.readyState !== 1;
  }
  function goruntu() {
    const v = window.visualViewport;
    katman.style.top = `${v?.offsetTop ?? 0}px`;
    katman.style.height = `${v?.height ?? innerHeight}px`;
  }
  function tus(e) {
    if (e.key === 'Escape') { e.preventDefault(); kapat(); }
    if (e.key !== 'Tab') return;
    const hedefler = [...panel.querySelectorAll('button, textarea')].filter(d => !d.disabled && d.getClientRects().length);
    const ilk = hedefler[0], son = hedefler.at(-1);
    if (e.shiftKey && (document.activeElement === ilk || document.activeElement === panel)) { e.preventDefault(); son.focus(); }
    else if (!e.shiftKey && document.activeElement === son) { e.preventDefault(); ilk.focus(); }
  }
  function kapat() {
    if (yuva) {
      if (oturum.sohbet !== bu) return;
      oturum.taslaklar.set(id, alan.value);
      gozlem.disconnect(); panel.remove(); oturum.sohbet = null;
      return;
    }
    if (!katman.isConnected) return;
    gozlem.disconnect(); katman.remove(); removeEventListener('keydown', tus);
    window.visualViewport?.removeEventListener('resize', goruntu);
    window.visualViewport?.removeEventListener('scroll', goruntu);
    removeEventListener('resize', goruntu);
    oturum.kok.inert = false;
    if (govdeStili === null) document.body.removeAttribute('style'); else document.body.setAttribute('style', govdeStili);
    oturum.sohbet = null;
    scrollTo(0, kaydirma);
    const hedef = giris.isConnected ? giris : [...oturum.govde.querySelectorAll('.sohbet-giris')].find(b => b.dataset.sohbetSoru === id);
    hedef?.focus({ preventScroll: true });
    sohbetIsaretle();
  }
  const gozlem = new ResizeObserver(() => {
    // Uzun düzende sohbet kartı yanıtın boyu kadar (en çok sütunun bir bölümü) yer alır.
    yuva?.style.setProperty('--yanit-boyu', `${icerik.offsetHeight + 150}px`);
    if (altta) sona();
  });
  const bu = {
    guncelle, kapat,
    tasi() { oturum.taslaklar.set(id, alan.value); kapat(); }, // genişlik sınırı geçilirken yazılan korunur
    hata(metin) { hata = metin; if (!alan.value) alan.value = iyimser.at(-1)?.metin ?? ''; iyimser = []; guncelle(); boyutla(); },
  };
  oturum.sohbet = bu;
  alan.value = oturum.taslaklar.get(id) ?? '';
  oturum.taslaklar.delete(id);
  if (yuva) {
    yuva.replaceChildren(panel);
    guncelle(); boyutla(); sona();
    gozlem.observe(icerik);
    gozlem.observe(liste);
    return;
  }
  document.body.style.position = 'fixed'; document.body.style.top = `${-kaydirma}px`; document.body.style.width = '100%'; document.body.style.overflow = 'hidden';
  oturum.kok.inert = true;
  document.body.append(katman);
  addEventListener('keydown', tus);
  window.visualViewport?.addEventListener('resize', goruntu);
  window.visualViewport?.addEventListener('scroll', goruntu);
  addEventListener('resize', goruntu);
  goruntu(); guncelle(); boyutla(); sona();
  gozlem.observe(icerik);
  panel.focus({ preventScroll: true });
  requestAnimationFrame(() => { katman.classList.add('acildi'); sona(); });
}
