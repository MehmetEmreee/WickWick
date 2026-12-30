import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { sunucuOlustur } from '../sunucu.js';
import { odaKur, oyuncuEkle, gorunum, islem, sureyiIsle, ilerleme, yenidenKur } from '../oda.js';

const setUret = (dogru = 'B') => ({ surum: 1, set_id: 'm', baslik: 'Masaüstü', sorular: [
  { id: 'S1', metin: 'Bir', siklar: ['a', 'b'], dogru, etiket: 'Ünite | Konu' },
  { id: 'S2', metin: 'İki', siklar: ['a', 'b'], dogru },
] });
const sec = (soruId, sik, tur) => ({ tur, soruId, sik, guven: null });

test('testBaslangic/testBitis: başlangıç, gönderim, süre dolumu; eski odada null', () => {
  const oda = odaKur({ set: setUret(), mod: 'serbest', ad: 'A' }, new Map(), 500), p = oda.oyuncular[0];
  assert.equal(gorunum(oda, p.id).testBaslangic, null);
  islem(oda, p, { tur: 'baslat' }, 1000);
  assert.deepEqual([gorunum(oda, p.id).testBaslangic, gorunum(oda, p.id).testBitis], [1000, null]);
  islem(oda, p, { tur: 'gonder' }, 7000);
  assert.equal(gorunum(oda, p.id).testBitis, 7000);

  const sureli = odaKur({ set: setUret(), mod: 'serbest', toplamSure: 1, ad: 'A' });
  islem(sureli, sureli.oyuncular[0], { tur: 'baslat' }, 1000);
  sureyiIsle(sureli, 999999);
  assert.equal(sureli.testBitis, 61000);

  const kahoot = odaKur({ set: setUret(), mod: 'kahoot', ad: 'A' }), k = kahoot.oyuncular[0];
  islem(kahoot, k, { tur: 'baslat' }, 1000);
  for (const [i, id] of ['S1', 'S2'].entries()) {
    islem(kahoot, k, sec(id, 'A', 'kilitle'), 2000 + i);
    assert.equal(kahoot.testBitis, null);
    islem(kahoot, k, { tur: 'sonraki' }, 3000 + i);
  }
  assert.deepEqual([kahoot.testBaslangic, kahoot.testBitis], [1000, 3001]);

  const eski = odaKur({ set: setUret(), mod: 'serbest', ad: 'A' });
  islem(eski, eski.oyuncular[0], { tur: 'baslat' }, 1000);
  delete eski.testBaslangic; delete eski.testBitis;
  islem(eski, eski.oyuncular[0], { tur: 'gonder' }, 2000);
  const g = gorunum(eski, eski.oyuncular[0].id);
  assert.deepEqual([g.evre, g.testBaslangic, g.testBitis], ['bitti', null, null]);
});

for (const mod of ['kahoot', 'serbest']) test(`ilerleme (${mod}): açılmamış doğru cevap dolaylı yoldan da sızmaz`, () => {
  // Yalnız doğru şıkkı farklı iki oda, açılıştan önce aynı kişisel ilerlemeyi vermeli.
  const oyna = dogru => {
    const oda = odaKur({ set: setUret(dogru), mod, ad: 'A' }), a = oda.oyuncular[0];
    oyuncuEkle(oda, 'B');
    islem(oda, a, { tur: 'baslat' }, 1000);
    islem(oda, a, sec('S1', 'B', mod === 'kahoot' ? 'kilitle' : 'taslak'), 2000);
    return { oda, a };
  };
  const [x, y] = ['A', 'B'].map(oyna);
  assert.deepEqual(ilerleme(x.oda, x.a), { konum: 0, isaretli: 1, dogru: 0, yanlis: 0 });
  assert.deepEqual(ilerleme(x.oda, x.a), ilerleme(y.oda, y.a));
  if (mod === 'serbest') {
    islem(y.oda, y.a, { tur: 'kontrol', soruId: 'S1' }, 3000);
    assert.deepEqual(ilerleme(y.oda, y.a), { konum: 0, isaretli: 1, dogru: 1, yanlis: 0 });
    assert.deepEqual(ilerleme(y.oda, y.oda.oyuncular[1]), { konum: 0, isaretli: 0, dogru: 0, yanlis: 0 });
  } else {
    islem(x.oda, x.oda.oyuncular[1], sec('S1', 'A', 'kilitle'), 3000);
    assert.deepEqual(ilerleme(x.oda, x.a), { konum: 0, isaretli: 1, dogru: 0, yanlis: 1 });
  }
});

test('yenidenKur yalnız bitmiş odada; asistan odasından asistansız, tek kişilik kurulur', () => {
  const oda = odaKur({ set: setUret(), mod: 'serbest', toplamSure: 5, asistan: true });
  const p = oyuncuEkle(oda, 'Deniz');
  oyuncuEkle(oda, 'B');
  assert.throws(() => yenidenKur(oda, p, new Map()), /bitmeden/);
  islem(oda, p, { tur: 'baslat' }, 1000);
  islem(oda, p, { tur: 'simdiAc' }, 2000);
  const yeni = yenidenKur(oda, p, new Map(), 3000);
  assert.deepEqual([yeni.evre, yeni.mod, yeni.toplamSure, yeni.testBaslangic, yeni.oyuncular.map(o => o.ad), yeni.yonetici],
    ['cozum', 'serbest', 5, 3000, ['Deniz'], undefined]);
  assert.deepEqual(yeni.set, oda.set);
});

test('HTTP: hemenBasla, yeniden (403/400/429) ve gecmis.ilerleme; port gerekmez', async () => {
  const dizin = await mkdtemp(join(tmpdir(), 'test-odasi-masaustu-')), dosya = join(dizin, 'odalar.json');
  let app = await sunucuOlustur({ veriDosyasi: dosya });
  const post = (yol, govde, ip = '192.168.1.9') => new Promise(resolve => {
    const req = Readable.from([Buffer.from(JSON.stringify(govde))]);
    Object.assign(req, { url: yol, method: 'POST', headers: { host: 'x', 'content-type': 'application/json' }, socket: { remoteAddress: ip } });
    const res = new EventEmitter();
    res.setHeader = () => {};
    res.writeHead = kod => { res.kod = kod; };
    res.end = veri => resolve({ kod: res.kod, veri: JSON.parse(veri.toString()) });
    app.sunucu.emit('request', req, res);
  });
  try {
    const lobi = (await post('/api/odalar', { set: setUret(), mod: 'serbest', ad: 'A' })).veri;
    assert.equal(app.odalar.get(lobi.kod).evre, 'lobi');
    const kur = (await post('/api/odalar', { set: setUret(), mod: 'serbest', ad: 'A', hemenBasla: true })).veri;
    assert.deepEqual(Object.keys(kur).sort(), ['anahtar', 'kod', 'oyuncuId']);
    const oda = app.odalar.get(kur.kod), kimlik = { oyuncuId: kur.oyuncuId, anahtar: kur.anahtar };
    assert.equal(oda.evre, 'cozum');
    const yol = `/api/odalar/${kur.kod}/yeniden`;
    assert.equal((await post(yol, { ...kimlik, anahtar: 'yanlis' })).kod, 403);
    assert.equal((await post(yol, {})).kod, 403);
    assert.equal((await post(yol, kimlik)).kod, 400);
    const gecmis = () => post('/api/gecmis', { odalar: [{ kod: kur.kod, ...kimlik }] });
    const once = (await gecmis()).veri.odalar[0];
    assert.deepEqual(once.ilerleme, { konum: 0, isaretli: 0, dogru: 0, yanlis: 0 });
    assert.ok(!JSON.stringify(once).includes('"B"'));
    islem(oda, oda.oyuncular[0], { tur: 'gonder' }, Date.now());
    const yeni = await post(yol, kimlik);
    assert.equal(yeni.kod, 200);
    assert.notEqual(yeni.veri.kod, kur.kod);
    assert.equal(app.odalar.get(yeni.veri.kod).evre, 'cozum');
    // Kurma sınırı (dakikada 10) yeniden ucunu da kapsar.
    const kodlar = [];
    for (let i = 0; i < 11; i++) kodlar.push((await post(yol, kimlik, '192.168.1.50')).kod);
    assert.deepEqual(kodlar.slice(9), [200, 429]);
    // Yeni alanları olmayan eski kayıt açılır.
    await app.kapat();
    const veri = JSON.parse(await readFile(dosya, 'utf8'));
    for (const o of veri) { delete o.testBaslangic; delete o.testBitis; }
    await writeFile(dosya, JSON.stringify(veri));
    app = await sunucuOlustur({ veriDosyasi: dosya });
    const eski = app.odalar.get(kur.kod);
    assert.equal(gorunum(eski, kur.oyuncuId).testBitis, null);
    assert.equal((await gecmis()).veri.odalar[0].evre, 'bitti');
  } finally {
    await app.kapat();
    await rm(dizin, { recursive: true, force: true });
  }
});
