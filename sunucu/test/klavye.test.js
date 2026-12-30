import test from 'node:test';
import assert from 'node:assert/strict';
import { kisayollar } from '../../public/klavye.js';

function belgeKur() {
  const dinleyen = new Map();
  return {
    pencere: false,
    addEventListener: (ad, fn) => dinleyen.set(ad, fn),
    removeEventListener: (ad) => dinleyen.delete(ad),
    querySelector() { return this.pencere ? {} : null; },
    yolla(ad, olay) {
      let engellendi = false;
      dinleyen.get(ad)?.({ preventDefault() { engellendi = true; }, ...olay });
      return engellendi;
    },
  };
}
const hedef = (tur) => ({ closest(secici) { return secici.startsWith(tur) ? this : null; } });
const govde = hedef('body');

test('kısayollar: harf büyük/küçük, değiştirici tuş, metin kutusu, pencere ve kaldırma', () => {
  const belge = belgeKur();
  let sayi = 0;
  const birak = kisayollar({ a: () => sayi++ }, belge);
  assert.equal(belge.yolla('keydown', { key: 'A', target: govde }), true);
  assert.equal(sayi, 1);
  for (const ek of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { target: hedef('input') }]) {
    belge.yolla('keydown', { key: 'a', target: govde, ...ek });
  }
  belge.pencere = true;
  belge.yolla('keydown', { key: 'a', target: govde });
  belge.pencere = false;
  birak();
  belge.yolla('keydown', { key: 'a', target: govde });
  assert.equal(sayi, 1);
});

test('kısayollar: Enter klavyeyle odaklanan düğmeyi iki kez tetiklemez', () => {
  const belge = belgeKur();
  let sayi = 0;
  kisayollar({ Enter: () => sayi++ }, belge);
  const dugme = hedef('button');
  assert.equal(belge.yolla('keydown', { key: 'Enter', target: dugme }), false);
  assert.equal(sayi, 0);
  belge.yolla('pointerdown', { target: dugme });
  assert.equal(belge.yolla('keydown', { key: 'Enter', target: dugme }), true);
  belge.yolla('keydown', { key: 'Enter', target: dugme, repeat: true });
  assert.equal(sayi, 1);
  belge.yolla('keydown', { key: 'Tab', target: dugme });
  belge.yolla('keydown', { key: 'Enter', target: dugme });
  assert.equal(sayi, 1);
});
