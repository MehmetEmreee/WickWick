// Masaüstü kısayolları. kisayollar({ 'a': fn, 'Enter': fn, ... }) dinlemeyi başlatır, kaldırma işlevi döner.
// Metin kutusunda, açık iletişim penceresinde ve Ctrl/Cmd/Alt basılıyken çalışmaz.
const YAZI = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const DUGME = 'button, a[href], summary';

export function kisayollar(eslesme, belge = document) {
  // Fareyle tıklanmış düğme odakta kalsa da Enter kısayola gider; klavyeyle odaklanan düğme kendi işini yapar.
  let fareOdagi = null;
  const fare = (e) => { fareOdagi = e.target.closest?.(DUGME) ?? null; };
  function tus(e) {
    if (e.key === 'Tab') { fareOdagi = null; return; }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.target.closest?.(YAZI) || belge.querySelector('dialog[open], [role="dialog"]')) return;
    const is = eslesme[e.key] ?? (e.key.length === 1 ? eslesme[e.key.toLowerCase()] : undefined);
    if (!is) return;
    if (e.key === 'Enter') {
      const dugme = e.target.closest?.(DUGME);
      if (dugme && dugme !== fareOdagi) return;
      if (e.repeat) { e.preventDefault(); return; }
    }
    e.preventDefault();
    is(e);
  }
  belge.addEventListener('pointerdown', fare, true);
  belge.addEventListener('keydown', tus);
  return () => {
    belge.removeEventListener('pointerdown', fare, true);
    belge.removeEventListener('keydown', tus);
  };
}
