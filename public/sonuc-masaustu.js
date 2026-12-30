// Sonuç ekranının masaüstü (≥ 1024 px) görünümü. Dar pencerede oda.js'teki telefon görünümü kullanılır.
import { el, depo, api, hataMetni, matDugum, gorselKutusu, kopyaDugmesi, HARF } from './ortak.js';
import { sonucMetni } from './sonucMetni.js';
import { kisayollar } from './klavye.js';

const MASAUSTU = '(min-width: 1024px)';
const AD = { d: 'doğru', y: 'yanlış', b: 'boş', n: 'işaretli' };
const IM = { d: '✓', y: '✗', b: '–', n: '●' };

export function sonucEkraniSec(d, parcalar, telefon) {
  const sorgu = matchMedia(MASAUSTU);
  const dugum = el('div');
  const hafiza = { secili: null };
  let gorunum = null;
  function kur() {
    gorunum?.kapat();
    gorunum = sorgu.matches ? masaustu(d, parcalar, hafiza) : null;
    dugum.replaceChildren(gorunum ? gorunum.dugum : telefon());
  }
  sorgu.addEventListener('change', kur);
  kur();
  return { dugum, kapat() { sorgu.removeEventListener('change', kur); gorunum?.kapat(); } };
}

function sureYazi(d) {
  if (d.testBaslangic == null || d.testBitis == null) return null;
  const s = Math.max(0, Math.round((d.testBitis - d.testBaslangic) / 1000));
  const iki = (n) => String(n).padStart(2, '0');
  const saat = Math.floor(s / 3600);
  return `${saat ? `${saat}:${iki(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${iki(s % 60)}`;
}

function konular(sorular, durum) {
  const sayilar = new Map();
  sorular.forEach((s, i) => {
    if (durum[i] !== 'y' || !s.etiket) return;
    const [unite, konu] = s.etiket.split('|');
    const ad = konu?.trim() || unite.trim();
    if (ad) sayilar.set(ad, (sayilar.get(ad) || 0) + 1);
  });
  return [...sayilar].sort((a, b) => b[1] - a[1]);
}

function masaustu(d, { durumVer, cevapBlogu, skorTablosu, sohbetGirisi }, hafiza) {
  const sorular = [...d.sorular].sort((a, b) => a.sira - b.sira);
  const benim = sorular.map((s) => s.cevaplar?.find((c) => c.oyuncuId === d.ben.id));
  const durum = sorular.map((s, i) => (!benim[i]?.sik ? 'b' : !s.dogru ? 'n' : benim[i].sik === s.dogru ? 'd' : 'y'));
  const yanlislar = sorular.flatMap((s, i) => (s.dogru && durum[i] !== 'd' ? [i] : []));
  let secili = hafiza.secili ?? yanlislar[0] ?? 0;
  const tekKisi = d.oyuncular.length === 1;
  const ben = d.oyuncular.find((p) => p.id === d.ben.id);
  const say = (x) => durum.filter((y) => y === x).length;

  const hata = el('p', { class: 'hata', hidden: true, 'aria-live': 'polite' });
  let kuruluyor = false;
  async function yeniden() {
    const kimlik = depo.kimlik(d.kod);
    if (kuruluyor || !kimlik) return;
    kuruluyor = true;
    yenidenD.disabled = true;
    const r = await api(`/api/odalar/${d.kod}/yeniden`, { oyuncuId: kimlik.oyuncuId, anahtar: kimlik.anahtar });
    kuruluyor = false;
    yenidenD.disabled = false;
    if (!dugum.isConnected) return;
    if (!r.ok || !r.veri.kod) { hata.textContent = hataMetni(r.veri, 'Yeni test kurulamadı.'); hata.hidden = false; return; }
    depo.kaydet({ kod: r.veri.kod, oyuncuId: r.veri.oyuncuId, anahtar: r.veri.anahtar, ad: kimlik.ad });
    location.hash = `#/oda/${r.veri.kod}`;
  }
  const kbd = (t) => el('kbd', { text: t });
  const yenidenD = el('button', { type: 'button', class: 'sd-dugme', onclick: yeniden }, 'Yeniden çöz', kbd('R'));

  const ozet = [
    d.puanli && `${say('y')} yanlış, ${say('b')} boş`,
    sureYazi(d) && `süre ${sureYazi(d)}`,
    d.puanli && d.mod === 'kahoot' && `${(ben?.puan || 0).toLocaleString('tr-TR')} puan`,
  ].filter(Boolean).join(', ');
  const zayif = d.puanli ? konular(sorular, durum) : [];

  const sol = el('section', { class: 'sd-sol' },
    el('div', { class: 'sd-marka' }, el('span', { text: 'WickWick' }), el('a', { href: '#/', text: 'Ana sayfa' })),
    el('h1', { text: d.set.baslik }),
    d.set.ders && el('p', { class: 'sd-ders', text: d.set.ders }),
    d.puanli && el('p', { class: 'sd-puan', 'aria-label': `${d.set.soruSayisi} soruda ${ben?.dogruSayisi || 0} doğru` },
      String(ben?.dogruSayisi || 0), el('small', { text: `/ ${d.set.soruSayisi}` })),
    ozet && el('p', { class: 'sd-ozet', text: ozet.charAt(0).toLocaleUpperCase('tr') + ozet.slice(1) }),
    d.puanli && !tekKisi && skorTablosu(d, d.set.soruSayisi),
    zayif.length > 0 && el('div', { class: 'sd-konular' },
      el('h2', { text: 'Zayıf konular' }),
      el('ul', {}, zayif.map(([ad, n]) => el('li', {},
        el('div', {}, el('b', { text: ad }), el('span', { text: `${n} yanlış` })),
        el('div', { class: 'sd-kareler', 'aria-hidden': 'true' }, Array.from({ length: n }, () => el('i'))))))),
    el('div', { class: 'sd-isler' }, yenidenD,
      kopyaDugmesi('Sonuçları kopyala', () => sonucMetni(durumVer()), 'sd-dugme')),
    hata);

  const serit = sorular.map((s, i) => {
    const b = el('button', {
      type: 'button', class: `sd-${durum[i]}`, 'aria-label': `Soru ${i + 1}, ${AD[durum[i]]}`, onclick: () => sec(i),
    }, el('span', { text: String(i + 1) }), el('small', { text: IM[durum[i]], 'aria-hidden': 'true' }));
    b.dataset.sohbetSoru = s.id;
    return b;
  });
  const detay = el('div', { class: 'sd-detay' });
  const sag = el('section', { class: 'sd-sag' }, el('div', { class: 'sd-icerik' },
    el('h2', { text: yanlislar.length ? 'Yanlışlarına dön' : 'Sorular' }),
    d.puanli && !yanlislar.length && el('p', { class: 'basari', text: 'Yanlış veya boş cevabın yok ✓' }),
    el('nav', { class: 'sd-serit', 'aria-label': 'Sorular' }, serit),
    detay));

  function sikKarti(s, j, c) {
    const h = HARF[j], dogru = s.dogru === h, sectim = c?.sik === h;
    const yanlis = !!s.dogru && sectim && !dogru;
    const yazi = dogru ? (sectim ? '✓ Senin cevabın, doğru' : '✓ Doğru cevap') : yanlis ? '✗ Senin cevabın' : sectim ? 'Senin cevabın' : '';
    return el('li', { class: `sd-sik${dogru ? ' dogru' : yanlis ? ' yanlis' : sectim ? ' sectim' : ''}` },
      el('span', { class: 'sd-harf', text: h }),
      el('div', {},
        matDugum('div', 'ss-metin', s.siklar[j]),
        s.sik_aciklamalari?.[j] && matDugum('div', 'sik-aciklama', s.sik_aciklamalari[j])),
      yazi && el('span', { class: 'sd-isaret', text: yazi }));
  }

  function tekDetay(s, i) {
    const c = benim[i];
    // Doğru cevap varsa yalnız kendi cevabım ve doğrusu; yoksa bütün şıklar.
    const gosterilen = s.siklar.map((_, j) => j).filter((j) => !s.dogru || HARF[j] === s.dogru || HARF[j] === c?.sik);
    const notlar = [
      !c?.sik && 'Boş bıraktın.',
      c?.guven && `Güven ${c.guven}${durum[i] === 'y' && c.guven === 3 ? ', emin ama yanlış' : ''}`,
      c?.neden && `Notun: ${c.neden}`,
    ].filter(Boolean);
    return el('div', { class: 'sd-iki' },
      el('div', {},
        el('div', { class: 'soru-ust' }, el('span', { class: 'cip', text: s.id }), s.etiket && el('span', { class: 'cip soluk', text: s.etiket })),
        matDugum('p', 'soru-metin', s.metin),
        gorselKutusu(s.gorsel)),
      el('div', {},
        el('ul', { class: 'sd-siklar' }, gosterilen.map((j) => sikKarti(s, j, c))),
        notlar.map((t) => el('p', { class: 'not', text: t })),
        s.aciklama && el('div', { class: 'sd-aciklama' }, el('h3', { text: 'Açıklama' }), matDugum('div', 'aciklama-metin', s.aciklama))));
  }

  function sec(i) {
    secili = hafiza.secili = i;
    serit.forEach((b, j) => { if (j === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    const s = sorular[i];
    if (!s) return;
    const sor = tekKisi ? sohbetGirisi(s, d) : null;
    sor?.append(kbd('Enter'));
    detay.replaceChildren(...[
      el('div', { class: 'sd-bas' }, el('h2', { text: `Soru ${i + 1}, ${AD[durum[i]]}` }), sor),
      tekKisi ? tekDetay(s, i) : cevapBlogu(s, d),
    ].filter(Boolean));
  }

  function gez(yon) {
    const liste = yanlislar.length ? yanlislar : sorular.map((_, i) => i);
    const hedef = yon > 0 ? liste.find((i) => i > secili) ?? liste[0] : liste.findLast((i) => i < secili) ?? liste.at(-1);
    const seritte = serit.includes(document.activeElement);
    sec(hedef);
    if (seritte) serit[hedef]?.focus();
    serit[hedef]?.scrollIntoView({ block: 'nearest' });
  }

  const tuslar = [['← →', yanlislar.length ? 'yanlışlar arasında gez' : 'sorular arasında gez'],
    d.asistanVar && ['Enter', 'WickWick’e sor'], ['R', 'yeniden çöz'], ['Esc', 'ana sayfa']].filter(Boolean);
  const dugum = el('div', { class: 'sd' }, sol, sag,
    el('footer', { class: 'sd-tuslar', 'aria-label': 'Klavye kısayolları' },
      tuslar.map(([t, a]) => el('span', {}, t.split(' ').map(kbd), ` ${a}`))));
  sec(secili);

  const kaldir = kisayollar({
    ArrowLeft: () => gez(-1),
    ArrowRight: () => gez(1),
    r: yeniden,
    R: yeniden,
    Escape: () => { location.hash = '#/'; },
    Enter: () => {
      // Odaktaki düğme ya da bağlantı kendi işini yapsın; şeritteki soru düğmesinde Enter sohbeti açar.
      const odak = document.activeElement;
      if (odak?.matches('button, a') && !serit.includes(odak)) odak.click();
      else detay.querySelector('.sohbet-giris')?.click();
    },
  });
  return { dugum, kapat: kaldir };
}
