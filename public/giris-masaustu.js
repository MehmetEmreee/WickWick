// Masaüstü giriş ekranı (>= 1024px): devam eden test, sürükle-bırak/seç/yapıştır, son testler, yanlışlarım.
import { el, depo, api, hataMetni } from './ortak.js';
import { kisayollar } from './klavye.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SIMGE_YOLLARI = {
  sag: 'M4 12h16m-7-7 7 7-7 7',
  yukle: 'M3 15v5h18v-5M12 15V3m-5 5 5-5 5 5',
  kisi: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M19 7v6m-3-3h6',
  tekrar: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  not: 'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3',
};

const EVRE_ADI = { lobi: 'Lobide', soru: 'Sürüyor', acik: 'Sürüyor', cozum: 'Sürüyor', bitti: 'Bitti' };
const SORU_SURELERI = [20, 30, 45, 60, 90].map((s) => [s, `${s} sn`]);
const TOPLAM_SURELER = [[0, 'Süresiz'], ...[10, 20, 30, 45].map((s) => [s, `${s} dk`])];

function simge(ad) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', SIMGE_YOLLARI[ad] || '');
  s.append(p);
  return s;
}

// ---- Saf yardımcılar (test edilebilir)
export function dosyaKontrol(dosyalar) {
  if (!dosyalar || !dosyalar.length) return { ok: false, hata: 'Dosya seçilmedi.' };
  if (dosyalar.length > 1) return { ok: false, hata: 'Tek seferde yalnızca bir JSON dosyası bırakabilirsin.' };
  const f = dosyalar[0];
  const ad = String(f.name || '').toLowerCase();
  const tip = String(f.type || '').toLowerCase();
  const jsonMu = ad.endsWith('.json') || tip === 'application/json' || tip === 'text/json';
  if (!jsonMu) return { ok: false, hata: 'Yalnızca .json uzantılı soru seti dosyası yüklenebilir.' };
  return { ok: true, dosya: f };
}

export function ilerlemeMetni(oda) {
  if (!oda || !oda.ilerleme || typeof oda.ilerleme.konum !== 'number' || !oda.soruSayisi) return '';
  const soruNo = Math.min(oda.soruSayisi, Math.max(1, oda.ilerleme.konum + 1));
  return `${soruNo}. soru / ${oda.soruSayisi} soru`;
}

export function yanlisliSonOda(liste, kimlikBul) {
  for (const o of liste) {
    if (o.evre !== 'bitti' || !o.puanli) continue;
    if (o.ilerleme && typeof o.ilerleme.yanlis === 'number') {
      if (o.ilerleme.yanlis > 0) return o;
      continue;
    }
    const kim = typeof kimlikBul === 'function' ? kimlikBul(o.kod) : null;
    const oyuncu = (o.oyuncular || []).find((p) => kim && p.ad === kim.ad) || (o.oyuncular || [])[0];
    if (oyuncu && typeof oyuncu.dogruSayisi === 'number' && typeof o.soruSayisi === 'number' && oyuncu.dogruSayisi < o.soruSayisi) {
      return o;
    }
  }
  return null;
}

export function tarihKisa(t, simdi = Date.now()) {
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '';
  const bugun = new Date(simdi);
  bugun.setHours(0, 0, 0, 0);
  const gun = new Date(d);
  gun.setHours(0, 0, 0, 0);
  const fark = Math.round((bugun - gun) / 86400000);
  if (fark === 0) return 'bugün';
  if (fark === 1) return 'dün';
  if (fark > 1 && fark < 7) return `${fark} gün önce`;
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}

export function skorMetni(oda, kimlik) {
  if (oda.evre !== 'bitti') return { yazi: EVRE_ADI[oda.evre] || '', soluk: true };
  if (!oda.puanli) return { yazi: '', soluk: false };
  const oyuncu = (oda.oyuncular || []).find((p) => kimlik && p.ad === kimlik.ad) || (oda.oyuncular || [])[0];
  if (!oyuncu || oyuncu.dogruSayisi == null || !oda.soruSayisi) return { yazi: '', soluk: false };
  return { yazi: `${oyuncu.dogruSayisi}/${oda.soruSayisi}`, soluk: false };
}

export function odaKurGovde({ set, mod, soruSuresi, toplamSure, ad, hemenBasla }) {
  const govde = { set, mod, soruSuresi, toplamSure, ad };
  if (hemenBasla) govde.hemenBasla = true;
  return govde;
}

function setBasligiCikar(metin, dosyaAdi) {
  try {
    const d = JSON.parse(metin);
    if (d && typeof d.baslik === 'string' && d.baslik.trim()) return d.baslik.trim();
  } catch { /* sunucu doğrulaması halleder */ }
  return dosyaAdi ? dosyaAdi.replace(/\.json$/i, '') : 'Soru seti';
}

function secenekHaplari(liste, secili, degisti) {
  return el('div', { class: 'gm-onay-secenekler', role: 'group' },
    liste.map(([deger, yazi]) => el('button', {
      type: 'button',
      class: 'gm-hap',
      'aria-pressed': String(deger === secili),
      text: yazi,
      onclick: () => degisti(deger),
    })));
}

// ---- Ana kurucu
export function masaustuGirisAc(kok, taslak, secenek = {}) {
  if (!taslak.mod) taslak.mod = 'serbest';
  let etkinOda = null;
  let arkadasModu = false;
  let yapistirAcik = Boolean(secenek.yapistirAcik);
  let dogrulamaSira = 0;
  let dogrulamaZaman = null;
  let surukleSayac = 0;
  let yukleniyor = false;

  const dosyaGirdi = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'gorunmez',
    tabIndex: -1,
    'aria-label': 'JSON soru seti seç',
    onchange() {
      const kontrol = dosyaKontrol(dosyaGirdi.files);
      dosyaGirdi.value = '';
      if (!kontrol.ok) { hataGoster([kontrol.hata]); return; }
      dosyaOku(kontrol.dosya);
    },
  });

  const arkadasDugme = el('button', {
    type: 'button',
    class: 'gm-dugme gm-cerceve',
    onclick() {
      arkadasModu = !arkadasModu;
      arkadasDugme.classList.toggle('etkin', arkadasModu);
      arkadasDugme.setAttribute('aria-pressed', String(arkadasModu));
      yukleBolumuCiz();
      if (arkadasModu) yukleKapsayici.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },
  }, simge('kisi'), 'Arkadaş çağır');

  const ust = el('header', { class: 'gm-ust' },
    el('div', { class: 'gm-ust-ic' },
      el('a', { href: '#/', class: 'gm-marka' },
        el('img', { src: '/logo.svg', alt: '', width: 43, height: 43 }), 'WickWick'),
      el('div', { class: 'gm-bosluk' }),
      arkadasDugme));

  const ikili = el('div', { class: 'gm-ikili gm-tek' });
  const yukleKapsayici = el('div', { class: 'gm-yukle-kapsayici' });
  const hataKutu = el('div', { class: 'gm-hata-kutu', 'aria-live': 'polite' });

  const gecmisBaslik = el('div', { class: 'gm-satir gm-gecmis-baslik' }, el('h2', { text: 'Son testler' }));
  const gecmisKutu = el('div');

  // İkincil koda katıl kutusu
  const kodKutu = el('input', {
    type: 'text', inputMode: 'numeric', pattern: '[0-9]*', maxLength: 5, autocomplete: 'off',
    placeholder: '5 haneli kod', 'aria-label': 'Oda kodu', value: taslak.kod || '',
    oninput() { taslak.kod = kodKutu.value; kodHata.hidden = true; },
  });
  const kodHata = el('p', { class: 'hata gm-kod-hata', hidden: true });
  const kodForm = el('form', {
    class: 'gm-kod-form',
    onsubmit(e) {
      e.preventDefault();
      const kod = kodKutu.value.replace(/\D/g, '');
      if (kod.length !== 5) { kodHata.textContent = 'Kod 5 haneli olmalı.'; kodHata.hidden = false; return; }
      taslak.kod = '';
      location.hash = `#/oda/${kod}`;
    },
  }, kodKutu, el('button', { type: 'submit', class: 'gm-dugme gm-cerceve', text: 'Katıl' }));
  const kodBolum = el('section', { class: 'gm-kod-bolum', 'aria-label': 'Koda katıl' },
    el('span', { class: 'gm-kod-aciklama', text: 'Oda kodun mu var?' }),
    kodForm,
    kodHata);

  const govde = el('div', { class: 'gm-govde' },
    el('h1', { text: 'Testlerim' }),
    ikili,
    gecmisBaslik,
    gecmisKutu,
    kodBolum);

  const sayfa = el('div', { class: 'gm-sayfa' }, ust, govde, dosyaGirdi);
  kok.replaceChildren(sayfa);
  scrollTo(0, 0);

  let sonYukleAlan = null;
  let aktifAdGirdi = null;
  let onayHataKutu = null;

  function hataGoster(hatalar) {
    if (!hatalar || !hatalar.length) { hataKutu.replaceChildren(); return; }
    if (hatalar.length === 1) {
      hataKutu.replaceChildren(el('p', { class: 'hata', text: String(hatalar[0]) }));
      return;
    }
    hataKutu.replaceChildren(
      el('p', { class: 'hata', text: 'Sette hatalar var:' }),
      el('ul', { class: 'hatalar' }, hatalar.map((h) => el('li', { text: String(h) }))));
  }

  function dosyaOku(f) {
    clearTimeout(dogrulamaZaman);
    const sira = ++dogrulamaSira;
    const okuyucu = new FileReader();
    okuyucu.onload = () => {
      if (sira !== dogrulamaSira || !sayfa.isConnected) return;
      taslak.metin = String(okuyucu.result || '');
      taslak.dosyaAdi = f.name || '';
      dogrula(taslak.metin);
    };
    okuyucu.onerror = () => {
      if (sira === dogrulamaSira && sayfa.isConnected) hataGoster(['Dosya okunamadı.']);
    };
    okuyucu.readAsText(f);
  }

  async function dogrula(metin) {
    clearTimeout(dogrulamaZaman);
    const sira = ++dogrulamaSira;
    const kirpilmis = String(metin || '').trim();
    taslak.dogrulandi = null;
    if (!kirpilmis) {
      hataGoster([]);
      yukleBolumuCiz();
      return false;
    }
    const r = await api('/api/dogrula', { set: kirpilmis });
    if (sira !== dogrulamaSira || !sayfa.isConnected) return false;
    if (r.ok && r.veri.tamam) {
      hataGoster([]);
      taslak.dogrulandi = {
        baslik: setBasligiCikar(kirpilmis, taslak.dosyaAdi),
        soruSayisi: r.veri.soruSayisi,
      };
      yukleBolumuCiz();
      return true;
    }
    const liste = Array.isArray(r.veri.hatalar) && r.veri.hatalar.length
      ? r.veri.hatalar
      : [hataMetni(r.veri)];
    hataGoster(liste);
    yukleBolumuCiz();
    return false;
  }

  async function odaBaslat(hemenBasla) {
    if (yukleniyor || !taslak.dogrulandi) return;
    if (onayHataKutu) onayHataKutu.replaceChildren();
    const kayitliAd = depo.sonAd().trim();
    const adi = kayitliAd || (aktifAdGirdi ? aktifAdGirdi.value.trim() : (taslak.ad || '').trim());
    if (!adi) {
      if (onayHataKutu) onayHataKutu.replaceChildren(el('p', { class: 'hata', text: 'Başlamak için adını yaz.' }));
      aktifAdGirdi?.focus();
      return;
    }
    taslak.ad = adi;
    yukleniyor = true;
    yukleBolumuCiz();
    const govdeVeri = odaKurGovde({
      set: taslak.metin.trim(),
      mod: taslak.mod,
      soruSuresi: taslak.soruSuresi,
      toplamSure: taslak.toplamSure,
      ad: adi,
      hemenBasla,
    });
    const r = await api('/api/odalar', govdeVeri);
    yukleniyor = false;
    if (!sayfa.isConnected) return;
    if (r.ok && r.veri.kod) {
      depo.kaydet({ kod: r.veri.kod, oyuncuId: r.veri.oyuncuId, anahtar: r.veri.anahtar, ad: adi });
      taslak.metin = '';
      taslak.dosyaAdi = '';
      taslak.dogrulandi = null;
      location.hash = `#/oda/${r.veri.kod}`;
      return;
    }
    yukleBolumuCiz();
    if (onayHataKutu) {
      if (Array.isArray(r.veri.hatalar) && r.veri.hatalar.length) {
        onayHataKutu.replaceChildren(el('ul', { class: 'hatalar' }, r.veri.hatalar.map((h) => el('li', { text: String(h) }))));
      } else {
        onayHataKutu.replaceChildren(el('p', { class: 'hata', text: hataMetni(r.veri) }));
      }
    }
  }

  function yukleBolumuCiz() {
    sonYukleAlan = null;
    aktifAdGirdi = null;
    onayHataKutu = null;
    arkadasDugme.hidden = Boolean(taslak.dogrulandi); // onay kartında aynı düğme zaten var

    if (taslak.dogrulandi) {
      const kayitliAd = depo.sonAd().trim();
      const sureGrup = taslak.mod === 'kahoot'
        ? el('div', { class: 'gm-onay-grup' },
          el('span', { class: 'gm-onay-etiket', text: 'Süre' }),
          secenekHaplari(SORU_SURELERI, taslak.soruSuresi, (v) => { taslak.soruSuresi = v; yukleBolumuCiz(); }))
        : el('div', { class: 'gm-onay-grup' },
          el('span', { class: 'gm-onay-etiket', text: 'Süre' }),
          secenekHaplari(TOPLAM_SURELER, taslak.toplamSure, (v) => { taslak.toplamSure = v; yukleBolumuCiz(); }));

      let adSatiri = null;
      if (!kayitliAd) {
        aktifAdGirdi = el('input', {
          type: 'text', maxLength: 20, value: taslak.ad || '',
          autocomplete: 'nickname', autocapitalize: 'words', placeholder: 'Adın',
          oninput() { taslak.ad = aktifAdGirdi.value; },
          onkeydown(e) { if (e.key === 'Enter') { e.preventDefault(); odaBaslat(!arkadasModu); } },
        });
        adSatiri = el('label', { class: 'gm-ad-satir' },
          el('span', { class: 'gm-onay-etiket', text: 'Adın' }),
          aktifAdGirdi);
      }

      onayHataKutu = el('div', { class: 'gm-hata-kutu', 'aria-live': 'polite' });

      const baslaDugme = el('button', {
        type: 'button',
        class: 'gm-dugme gm-ana',
        disabled: yukleniyor,
        onclick: () => odaBaslat(!arkadasModu),
      }, arkadasModu ? 'Odayı kur (Lobi)' : 'Başla', el('kbd', { text: 'Enter ↵' }));

      const ikincilDugme = el('button', {
        type: 'button',
        class: 'gm-dugme gm-cerceve',
        disabled: yukleniyor,
        onclick: () => odaBaslat(arkadasModu),
      }, arkadasModu ? 'Tek başına başla' : [simge('kisi'), 'Arkadaş çağır']);

      const onayKart = el('section', { class: 'gm-onay', 'aria-label': 'Test onayı' },
        el('div', { class: 'gm-onay-ust' },
          el('span', { class: 'gm-oge-simge' }, simge('not')),
          el('div', { class: 'gm-onay-baslik' },
            el('strong', { text: taslak.dogrulandi.baslik }),
            el('div', { class: 'gm-onay-meta' },
              el('span', { text: `${taslak.dogrulandi.soruSayisi} soru` }),
              arkadasModu ? el('span', { class: 'gm-arkadas-etiket', text: 'Arkadaş çağır · Lobi' }) : null)),
          el('button', {
            type: 'button',
            class: 'gm-dugme gm-onay-temizle',
            text: 'Değiştir',
            onclick() {
              taslak.metin = '';
              taslak.dosyaAdi = '';
              taslak.dogrulandi = null;
              hataGoster([]);
              yukleBolumuCiz();
            },
          })),
        el('div', { class: 'gm-onay-secimler' },
          el('div', { class: 'gm-onay-grup' },
            el('span', { class: 'gm-onay-etiket', text: 'Mod' }),
            secenekHaplari([['serbest', 'Kendi hızında'], ['kahoot', 'Süreli yarış']], taslak.mod, (v) => {
              taslak.mod = v;
              yukleBolumuCiz();
            })),
          sureGrup,
          adSatiri),
        onayHataKutu,
        el('div', { class: 'gm-onay-eylemler' }, baslaDugme, ikincilDugme));

      yukleKapsayici.replaceChildren(onayKart);
      return;
    }

    let yapistirBolum = null;
    if (yapistirAcik) {
      const alan = el('textarea', {
        rows: 5, spellcheck: false, autocomplete: 'off', autocapitalize: 'off',
        placeholder: 'Soru setinin JSON metnini buraya yapıştır',
        'aria-label': 'Soru seti (JSON)',
        value: taslak.metin || '',
        onclick(e) { e.stopPropagation(); },
        oninput() {
          taslak.metin = alan.value;
          taslak.dosyaAdi = '';
          clearTimeout(dogrulamaZaman);
          dogrulamaSira++;
          hataGoster([]);
          if (alan.value.trim()) dogrulamaZaman = setTimeout(() => dogrula(alan.value), 600);
        },
      });
      yapistirBolum = el('div', { class: 'gm-yapistir-kutu', onclick: (e) => e.stopPropagation() }, alan);
    }

    const dosyaSecDugme = el('button', {
      type: 'button',
      class: 'gm-yukle-sec',
      text: 'dosya seç',
      onclick(e) { e.stopPropagation(); dosyaGirdi.click(); },
    });

    const yapistirDugme = el('button', {
      type: 'button',
      class: 'gm-dugme gm-yapistir-ac',
      text: yapistirAcik ? 'Yapıştırmayı gizle' : 'JSON metni yapıştır',
      onclick(e) {
        e.stopPropagation();
        yapistirAcik = !yapistirAcik;
        yukleBolumuCiz();
        if (yapistirAcik) yukleKapsayici.querySelector('textarea')?.focus();
      },
    });

    sonYukleAlan = el('div', {
      class: 'gm-yukle',
      role: 'region',
      'aria-label': 'Yeni test başlat',
      onclick() { dosyaGirdi.click(); },
    },
    arkadasModu ? el('span', { class: 'gm-arkadas-etiket', text: 'Arkadaş çağır · Lobiyle açılır' }) : null,
    el('span', { class: 'gm-yukle-simge' }, simge('yukle')),
    el('strong', { text: arkadasModu ? 'Arkadaşlarınla test kur' : 'Yeni test başlat' }),
    el('p', { class: 'gm-yukle-aciklama' }, 'JSON dosyasını buraya bırak veya ', dosyaSecDugme),
    el('div', { class: 'gm-yukle-alt' }, yapistirDugme),
    yapistirBolum,
    hataKutu);

    yukleKapsayici.replaceChildren(sonYukleAlan);
  }

  function ustKartlariCiz() {
    if (etkinOda) {
      const ilerleme = ilerlemeMetni(etkinOda);
      const kahraman = el('section', { class: 'gm-kahraman' },
        el('div', {},
          el('small', { text: 'DEVAM EDEN TEST' }),
          el('h2', { text: etkinOda.baslik || etkinOda.kod }),
          ilerleme ? el('p', { text: ilerleme }) : null),
        el('a', { href: `#/oda/${etkinOda.kod}`, class: 'gm-dugme gm-beyaz' },
          'Devam et', simge('sag')),
        el('div', { class: 'gm-sanat', 'aria-hidden': 'true' }, simge('not')));
      ikili.classList.remove('gm-tek');
      ikili.replaceChildren(kahraman, yukleKapsayici);
    } else {
      ikili.classList.add('gm-tek');
      ikili.replaceChildren(yukleKapsayici);
    }
  }

  yukleBolumuCiz();
  ustKartlariCiz();

  // Taslakta metin varsa (ör. mobil yeni ekranından 1024 sınırını geçince) doğrula
  if (taslak.metin && taslak.metin.trim() && !taslak.dogrulandi) {
    dogrula(taslak.metin);
  }

  // Pencere geneli sürükle-bırak (tarayıcı dosyayı sayfa olarak açmasın)
  const surukleGirdi = (e) => {
    e.preventDefault();
    surukleSayac++;
    sonYukleAlan?.classList.add('gm-ustunde');
  };
  const surukleUstunde = (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  };
  const surukleCikti = (e) => {
    e.preventDefault();
    surukleSayac = Math.max(0, surukleSayac - 1);
    if (surukleSayac === 0) sonYukleAlan?.classList.remove('gm-ustunde');
  };
  const birakildi = (e) => {
    e.preventDefault();
    surukleSayac = 0;
    sonYukleAlan?.classList.remove('gm-ustunde');
    const kontrol = dosyaKontrol(e.dataTransfer?.files);
    if (!kontrol.ok) {
      taslak.dogrulandi = null;
      yukleBolumuCiz();
      hataGoster([kontrol.hata]);
      return;
    }
    dosyaOku(kontrol.dosya);
  };

  // Pencere geneli JSON yapıştırma (metin kutusu dışındayken)
  const yapistirildi = (e) => {
    const hedef = e.target;
    if (hedef && hedef.matches && hedef.matches('input, textarea, [contenteditable]')) return;
    const metin = e.clipboardData?.getData('text/plain');
    if (!metin || !metin.trim()) return;
    e.preventDefault();
    taslak.metin = metin;
    taslak.dosyaAdi = '';
    dogrula(metin);
  };

  addEventListener('dragenter', surukleGirdi);
  addEventListener('dragover', surukleUstunde);
  addEventListener('dragleave', surukleCikti);
  addEventListener('drop', birakildi);
  addEventListener('paste', yapistirildi);

  // Kısayol: Enter onaylı testi başlatır, yoksa devam eden testi açar.
  const klavyeKaldir = kisayollar({
    Enter() {
      if (taslak.dogrulandi) {
        odaBaslat(!arkadasModu);
      } else if (etkinOda) {
        location.hash = `#/oda/${etkinOda.kod}`;
      }
    },
  });

  // Geçmişi doldur
  (async function gecmisYukle() {
    const odalar = depo.odalar();
    if (!odalar.length) {
      gecmisKutu.replaceChildren(el('p', { class: 'gm-bos-not', text: 'Henüz kayıtlı test yok. Yukarıya bir JSON soru seti bırakarak başlayabilirsin.' }));
      return;
    }
    gecmisKutu.replaceChildren(el('p', { class: 'gm-bos-not', text: 'Yükleniyor…' }));
    const r = await api('/api/gecmis', { odalar: odalar.map(({ kod, oyuncuId, anahtar }) => ({ kod, oyuncuId, anahtar })) });
    if (!sayfa.isConnected) return;
    if (!r.ok) {
      gecmisKutu.replaceChildren(el('p', { class: 'hata', text: hataMetni(r.veri, 'Geçmiş alınamadı.') }));
      return;
    }
    const liste = (r.veri.odalar || []).slice().sort((a, b) => new Date(b.tarih) - new Date(a.tarih));
    etkinOda = liste.find((o) => o.evre !== 'bitti') || null;
    ustKartlariCiz();

    const yanlisli = yanlisliSonOda(liste, depo.kimlik);
    gecmisBaslik.replaceChildren(el('h2', { text: 'Son testler' }));
    if (yanlisli) gecmisBaslik.append(el('a', { href: `#/oda/${yanlisli.kod}`, class: 'gm-dugme gm-link' }, simge('tekrar'), 'Yanlışlarım'));

    const digerleri = etkinOda ? liste.filter((o) => o.kod !== etkinOda.kod) : liste;
    if (!digerleri.length) {
      gecmisKutu.replaceChildren(el('p', { class: 'gm-bos-not', text: etkinOda ? 'Tamamlanmış başka test yok.' : 'Kayıtlı oda bulunamadı.' }));
      return;
    }

    gecmisKutu.replaceChildren(el('section', { class: 'gm-liste', 'aria-label': 'Son testler' },
      digerleri.map((o) => {
        const skor = skorMetni(o, depo.kimlik(o.kod));
        return el('a', { href: `#/oda/${o.kod}`, class: 'gm-liste-oge' },
          el('span', { class: 'gm-oge-simge', 'aria-hidden': 'true' }, simge('not')),
          el('strong', { class: 'gm-oge-ad', text: o.baslik || o.kod }),
          el('span', { class: 'gm-oge-tarih', text: tarihKisa(o.tarih) }),
          skor.yazi ? el('b', { class: `gm-oge-skor${skor.soluk ? ' gm-soluk' : ''}`, text: skor.yazi }) : null,
          el('span', { class: 'gm-oge-ok', 'aria-hidden': 'true' }, simge('sag')));
      })));
  })();

  return function kapat() {
    clearTimeout(dogrulamaZaman);
    removeEventListener('dragenter', surukleGirdi);
    removeEventListener('dragover', surukleUstunde);
    removeEventListener('dragleave', surukleCikti);
    removeEventListener('drop', birakildi);
    removeEventListener('paste', yapistirildi);
    klavyeKaldir?.();
  };
}
