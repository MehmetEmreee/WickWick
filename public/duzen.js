// Masaüstü soru ekranının saf hesapları (DOM'a dokunmaz): uzun/kısa kararı, durak durumu ve soru rotası.
export const UST_CUBUK = 76; // üst çubuk
export const ALT_PAY = 60; // ipucu satırı ve alt boşluk
export const EN_KUCUK_KOD = 12.5;

// Şıklar altta düzendeki kart görünür alana sığmıyorsa soru uzundur.
export const uzunMu = (kartBoyu, pencereBoyu, ustBosluk) => kartBoyu > pencereBoyu - UST_CUBUK - ustBosluk - ALT_PAY;

// Cevap açılınca şıklar yalnız hepsi kısaysa (ve açıklamaları yoksa) iki sütun olur.
export const ikiSutun = (siklar, aciklamalar) => !aciklamalar?.some(Boolean) && siklar.every((m) => m.length <= 16);

// Uzun metinli şıklarda sağ sütun genişler. Yalnız cevaptan önce bilinen metne bakılır: açılınca sütunlar oynamaz.
export const genisSik = (siklar) => siklar.some((m) => m.length > 40);

// Uzun şıklar, kod kısaysa (ya da yoksa) ve görsel yoksa soru kartının geniş alanında kalır.
export const siklarKartta = ({ metin, siklar, gorsel }) =>
  genisSik(siklar) && !gorsel && (metin.match(/```[^\n]*\n([\s\S]*?)```/)?.[1].trimEnd().split('\n').length ?? 0) <= 6;

// Cevap açılınca metin çoksa doğru ve seçilen dışındaki şıklar kısalır, sohbet kapalı şerit olur.
export const uzunMetin = (siklar, aciklama, sikAciklamalari) =>
  genisSik(siklar) || (aciklama?.length ?? 0) > 450 || (sikAciklamalari ?? []).join('').length > 400;

export function durakDurumu(acik, dogru, sik) {
  if (!acik) return sik ? 'isaretli' : '';
  if (!dogru) return 'cevapli';
  return !sik ? 'bos' : sik === dogru ? 'dogru' : 'yanlis';
}

export const rotaSutunu = (n) => (n <= 30 ? 5 : 6);
// Rota yılan gibi kıvrılır: tek numaralı satırlar sağdan sola.
export function durakYeri(j, sutun) {
  const satir = Math.floor(j / sutun), k = j % sutun;
  return { satir, sutun: satir % 2 ? sutun - 1 - k : k };
}
// Satır aralığı alana göre 32–48 px; sığmazsa rota kendi içinde kayar.
export const satirBoyu = (n, sutun, alan) => Math.max(32, Math.min(48, Math.floor(alan / Math.ceil(n / sutun))));

// Durak merkezlerinden geçen yol: satır içinde düz, satır sonunda dışa doğru kıvrım.
export function rotaYolu(noktalar, sutun, kivrim) {
  return noktalar.map(([x, y], j) => {
    if (!j) return `M ${x} ${y}`;
    const [ox, oy] = noktalar[j - 1];
    if (j % sutun) return `L ${x} ${y}`;
    const dis = ox + (Math.floor((j - 1) / sutun) % 2 ? -kivrim : kivrim);
    return `C ${dis} ${oy} ${dis} ${y} ${x} ${y}`;
  }).join(' ');
}
