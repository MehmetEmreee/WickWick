import test from 'node:test';
import assert from 'node:assert/strict';
import { uzunMu, ikiSutun, genisSik, siklarKartta, uzunMetin, durakDurumu, rotaSutunu, durakYeri, satirBoyu, rotaYolu } from '../../public/duzen.js';

test('uzun/kısa kararı: kart görünür alana sığmıyorsa uzun', () => {
  // 730 − 76 (üst çubuk) − 33 (üst boşluk) − 60 (alt pay) = 561
  assert.equal(uzunMu(561, 730, 33), false);
  assert.equal(uzunMu(562, 730, 33), true);
});

test('iki sütun yalnız kısa ve açıklamasız şıklarda', () => {
  assert.equal(ikiSutun(['6 6', 'Derleme hatası'], null), true);
  assert.equal(ikiSutun(['6 6', 'Derleme hatası verir, çünkü üye kurulamaz'], null), false);
  assert.equal(ikiSutun(['a', 'b'], ['', 'çünkü']), false);
});

test('uzun metinli şık sağ sütunu genişletir', () => {
  assert.equal(genisSik(['6 6', 'Derleme hatası']), false);
  assert.equal(genisSik(['a', 'Üye, kurucunun gövdesine girilmeden önce kurulur']), true);
});

test('gezgin durak durumu', () => {
  assert.equal(durakDurumu(false, undefined, null), '');
  assert.equal(durakDurumu(false, undefined, 'A'), 'isaretli');
  assert.equal(durakDurumu(true, 'A', 'A'), 'dogru');
  assert.equal(durakDurumu(true, 'A', 'B'), 'yanlis');
  assert.equal(durakDurumu(true, 'A', null), 'bos');
  assert.equal(durakDurumu(true, null, 'B'), 'cevapli');
});

test('rota 1, 5, 26, 60 ve 100 soruda: yerler çakışmaz, yol her duraktan geçer', () => {
  for (const n of [1, 5, 26, 60, 100]) {
    const sutun = rotaSutunu(n);
    const yerler = Array.from({ length: n }, (_, j) => durakYeri(j, sutun));
    assert.equal(new Set(yerler.map((y) => `${y.satir},${y.sutun}`)).size, n);
    assert.ok(yerler.every((y) => y.sutun >= 0 && y.sutun < sutun));
    // Ardışık duraklar komşudur.
    for (let j = 1; j < n; j++) assert.equal(Math.abs(yerler[j].satir - yerler[j - 1].satir) + Math.abs(yerler[j].sutun - yerler[j - 1].sutun), 1);
    const boy = satirBoyu(n, sutun, 300);
    assert.ok(boy >= 32 && boy <= 48);
    const yol = rotaYolu(yerler.map((y) => [y.sutun * 40, y.satir * boy]), sutun, 20);
    assert.equal(yol.match(/[MLC]/g).length, n);
    assert.ok(!yol.includes('NaN'));
  }
});

test('uzun şıklar kısa kodla soru kartında kalır; görsel ya da uzun kod sağa atar', () => {
  const uzun = ['x'.repeat(60), 'y'];
  const kod = (n) => `Soru\n\`\`\`cpp\n${'a;\n'.repeat(n)}\`\`\``;
  assert.equal(siklarKartta({ metin: 'Soru', siklar: uzun }), true);
  assert.equal(siklarKartta({ metin: kod(6), siklar: uzun }), true);
  assert.equal(siklarKartta({ metin: kod(7), siklar: uzun }), false);
  assert.equal(siklarKartta({ metin: 'Soru', siklar: uzun, gorsel: 'a.png' }), false);
  assert.equal(siklarKartta({ metin: 'Soru', siklar: ['a', 'b'] }), false);
});

test('uzun metin: uzun şık, uzun açıklama ya da uzun şık açıklamaları', () => {
  assert.equal(uzunMetin(['a'], 'kısa'), false);
  assert.equal(uzunMetin(['x'.repeat(41)]), true);
  assert.equal(uzunMetin(['a'], 'x'.repeat(451)), true);
  assert.equal(uzunMetin(['a'], null, ['x'.repeat(401)]), true);
});
