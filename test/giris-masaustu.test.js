import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { register } from 'node:module';

globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};

const klavyeYolu = new URL('../public/klavye.js', import.meta.url);
if (!existsSync(klavyeYolu)) {
  const kanca = `export async function resolve(specifier, context, next) {
    if (specifier === './klavye.js' && context.parentURL?.endsWith('/giris-masaustu.js')) {
      return { shortCircuit: true, url: 'data:text/javascript,export function kisayollar(){return()=>{};}' };
    }
    return next(specifier, context);
  }`;
  register(`data:text/javascript,${encodeURIComponent(kanca)}`);
}

const {
  dosyaKontrol,
  ilerlemeMetni,
  yanlisliSonOda,
  tarihKisa,
  skorMetni,
  odaKurGovde,
} = await import('../public/giris-masaustu.js');

test('dosyaKontrol: tek .json dosyası kabul edilir, çoklu ve JSON dışı reddedilir', () => {
  assert.equal(dosyaKontrol([]).ok, false);
  assert.equal(dosyaKontrol([{ name: 'a.json' }, { name: 'b.json' }]).ok, false);
  assert.match(dosyaKontrol([{ name: 'a.json' }, { name: 'b.json' }]).hata, /bir JSON/);
  assert.equal(dosyaKontrol([{ name: 'not.txt', type: 'text/plain' }]).ok, false);
  assert.match(dosyaKontrol([{ name: 'resim.png', type: 'image/png' }]).hata, /\.json/);
  assert.equal(dosyaKontrol([{ name: 'set.JSON', type: '' }]).ok, true);
  assert.equal(dosyaKontrol([{ name: 'adsiz', type: 'application/json' }]).ok, true);
});

test('ilerlemeMetni: ilerleme yoksa boş döner, varsa kaçıncı soru metnini kurar', () => {
  assert.equal(ilerlemeMetni({ soruSayisi: 20 }), '');
  assert.equal(ilerlemeMetni({ soruSayisi: 20, ilerleme: null }), '');
  assert.equal(ilerlemeMetni({ soruSayisi: 20, ilerleme: { konum: 6, isaretli: 6 } }), '7. soru / 20 soru');
  assert.equal(ilerlemeMetni({ soruSayisi: 5, ilerleme: { konum: 0 } }), '1. soru / 5 soru');
  assert.equal(ilerlemeMetni({ soruSayisi: 5, ilerleme: { konum: 99 } }), '5. soru / 5 soru');
});

test('yanlisliSonOda: en son puanlı ve bitmiş yanlışlı testi bulur, yoksa null döner', () => {
  const kimlik = () => ({ ad: 'Ali' });
  const liste = [
    { kod: '10001', evre: 'cozum', puanli: true, soruSayisi: 10, ilerleme: { yanlis: 2 } },
    { kod: '10002', evre: 'bitti', puanli: false, soruSayisi: 10, ilerleme: { yanlis: 2 } },
    { kod: '10003', evre: 'bitti', puanli: true, soruSayisi: 10, ilerleme: { yanlis: 0 } },
    { kod: '10004', evre: 'bitti', puanli: true, soruSayisi: 10, ilerleme: { yanlis: 3 } },
    { kod: '10005', evre: 'bitti', puanli: true, soruSayisi: 10, ilerleme: { yanlis: 1 } },
  ];
  assert.equal(yanlisliSonOda(liste, kimlik)?.kod, '10004');
  assert.equal(yanlisliSonOda(liste.slice(0, 3), kimlik), null);

  // ilerleme alanı olmayan eski/birleşmemiş sunucu yanıtında doğru sayısından geriye düşer
  const eskiListe = [
    { kod: '20001', evre: 'bitti', puanli: true, soruSayisi: 7, oyuncular: [{ ad: 'Ali', dogruSayisi: 7 }] },
    { kod: '20002', evre: 'bitti', puanli: true, soruSayisi: 7, oyuncular: [{ ad: 'Ali', dogruSayisi: 5 }] },
  ];
  assert.equal(yanlisliSonOda(eskiListe, kimlik)?.kod, '20002');
});

test('tarihKisa: göreli ve kısa Türkçe tarih üretir', () => {
  const simdi = new Date(2026, 4, 15, 14, 0, 0).getTime();
  assert.equal(tarihKisa(new Date(2026, 4, 15, 9, 0, 0).toISOString(), simdi), 'bugün');
  assert.equal(tarihKisa(new Date(2026, 4, 14, 21, 0, 0).toISOString(), simdi), 'dün');
  assert.equal(tarihKisa(new Date(2026, 4, 12, 10, 0, 0).toISOString(), simdi), '3 gün önce');
  assert.equal(tarihKisa('gecersiz', simdi), '');
});

test('skorMetni: puanlı bitmişte skor, puansız bitmişte boş, sürerken evre adı döner', () => {
  const kim = { ad: 'Ali' };
  assert.deepEqual(
    skorMetni({ evre: 'bitti', puanli: true, soruSayisi: 20, oyuncular: [{ ad: 'Ali', dogruSayisi: 16 }] }, kim),
    { yazi: '16/20', soluk: false },
  );
  assert.deepEqual(
    skorMetni({ evre: 'bitti', puanli: false, soruSayisi: 20, oyuncular: [{ ad: 'Ali', dogruSayisi: 0 }] }, kim),
    { yazi: '', soluk: false },
  );
  assert.deepEqual(
    skorMetni({ evre: 'cozum', puanli: true, soruSayisi: 20, oyuncular: [{ ad: 'Ali' }] }, kim),
    { yazi: 'Sürüyor', soluk: true },
  );
});

test('odaKurGovde: tek başına başlatmada hemenBasla ekler, arkadaş çağırda eklemez', () => {
  const tek = odaKurGovde({ set: '{}', mod: 'serbest', soruSuresi: 30, toplamSure: 0, ad: 'Ali', hemenBasla: true });
  assert.equal(tek.hemenBasla, true);
  assert.equal(tek.mod, 'serbest');

  const arkadas = odaKurGovde({ set: '{}', mod: 'serbest', soruSuresi: 30, toplamSure: 0, ad: 'Ali', hemenBasla: false });
  assert.equal('hemenBasla' in arkadas, false);
});
