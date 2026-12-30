<p align="center">
  <img src="public/logo.svg" width="96" alt="WickWick logosu: fare başı">
</p>

<h1 align="center">WickWick</h1>

<p align="center">
  Yerel ağda çalışan, asistan destekli Türkçe test uygulaması.
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/gorseller/cevap-koyu.png">
    <img src="docs/gorseller/cevap-acik.png" width="100%" alt="Cevabı açılmış bir soru: solda soru gezgini, ortada şıklar ve açıklamaları, sağda genel açıklama ve WickWick'e sor sohbeti">
  </picture>
</p>

## Öne çıkanlar

- **Hesap yok.** JSON soru setini bırak ve başla; arkadaşların adlarını yazıp beş haneli kodla katılır.
- **İki mod.** *Süreli yarış*: herkes aynı soruda, doğru ve hızlı cevap daha çok puan getirir. *Kendi hızında*: ileri geri gezilir, istersen “Cevabı gör” ile tek tek kontrol edersin.
- **Cevaptan öğrenme.** Her şık için açıklama, güven seviyesi, kısa gerekçe, yanlışlar ve zayıf konular.
- **Asistan desteği.** MCP bağlantılı bir asistan testi hazırlayabilir, sonuçları okuyabilir ve soruya özel sohbette sorularını yanıtlayabilir.
- **Formül, kod, görsel.** KaTeX, C/C++ ağırlıklı kod renklendirme ve soru görselleri.
- **Telefon ve bilgisayar.** 1024 px ve üstünde klavyeyle kullanılan masaüstü düzeni; açık ve koyu tema. Uzun kodlu ya da uzun metinli soruda sayfa kaymaz: açıklama ve sohbet yan sütuna geçer, uzun şıklar geniş alanda kalır.

## Ekranlar

### Bilgisayar

| Giriş | Sonuç |
| :---: | :---: |
| <img src="docs/gorseller/giris.png" alt="Giriş ekranı: devam eden test, dosya bırakma alanı ve son testler"> | <img src="docs/gorseller/sonuc.png" alt="Sonuç ekranı: 7 soruda 5 doğru, zayıf konular ve yanlış sorunun incelemesi"> |

### Telefon

<p align="center">
  <img src="docs/gorseller/telefon.png" width="100%" alt="Telefonda süreli yarış: soru ekranı, açılan cevaplar ve sonuç tablosu">
</p>

<sub>Görüntülerdeki setler, adlar ve sohbet örnek veridir.</sub>

## Hızlı başlangıç

Gereksinimler: [Node.js](https://nodejs.org) **22 veya üzeri**, npm ve Git. Derleme adımı yoktur.

```sh
git clone https://github.com/MehmetEmreee/WickWick.git
cd WickWick
npm install
npm start
```

[http://localhost:3000](http://localhost:3000) adresini açın ve [`ornek/modul3_soru_seti.json`](ornek/modul3_soru_seti.json) dosyasını yükleyin.

**Telefondan katılmak için** telefonu bilgisayarla aynı ağa bağlayın ve sunucunun terminale yazdığı ağ adresini açın (`localhost` telefonda çalışmaz). Bağlanamıyorsanız: [OKU.md → Telefondan bağlanma](OKU.md#telefondan-bağlanma).

## Soru seti

Küçük ama çalışan bir örnek; yapıştırıp deneyebilirsiniz:

```json
{
  "surum": 1,
  "set_id": "devre-temelleri",
  "baslik": "Devre Temelleri",
  "ders": "Devre Analizi",
  "sorular": [
    {
      "id": "S1",
      "etiket": "Ünite 1 | Seri dirençler",
      "metin": "Seri bağlı $10\\,\\Omega$ ve $20\\,\\Omega$ dirençlerin eşdeğeri kaç ohmdur?",
      "siklar": ["6,7", "15", "30"],
      "dogru": "C",
      "aciklama": "Seri dirençler toplanır: $R = 10 + 20 = 30\\,\\Omega$."
    }
  ]
}
```

LaTeX ters eğik çizgileri JSON içinde çift yazılır. `etiket` alanında `|` işaretinden sonrası cevap açılana kadar gizlenir. Bütün alanlar ve biçimleme kuralları: [OKU.md → Soru seti alanları](OKU.md#soru-seti-alanları).

## Klavye kısayolları

Masaüstü düzeninde geçerlidir.

| Tuş | İş |
| --- | --- |
| <kbd>A</kbd>–<kbd>E</kbd>, <kbd>1</kbd>–<kbd>5</kbd> | Şık seç |
| <kbd>Enter</kbd> | Başla / devam et, cevabı gör, sonraki soru, yarışta kilitle, lobide başlat |
| <kbd>←</kbd> <kbd>→</kbd> | Soru değiştir; sonuçta yanlışlar arasında gez |
| <kbd>R</kbd> | Sonuçta yeniden çöz |
| <kbd>/</kbd> | Sohbet kutusuna geç |
| <kbd>Esc</kbd> | Sohbetten çık; sonuçta ana sayfa |

Metin kutusunda, açık iletişim penceresinde ve <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>/<kbd>Alt</kbd> basılıyken kısayollar çalışmaz.

## Asistanla kullanım (MCP)

[`mcp/sunucu.mjs`](mcp/sunucu.mjs), stdio üzerinden çalışan bir MCP sunucusudur. Claude Code'a eklemek için proje klasöründe:

```sh
claude mcp add wickwick -- node "$PWD/mcp/sunucu.mjs"
```

Ardından örneğin şunu isteyin: *“Beni olasılık konusundan 8 soruyla sına; testi aç ve sorularımı yanıtlamak için bekle.”*

| Araç | İşlev |
| --- | --- |
| `soru_seti_semasi` | Soru seti biçimini verir |
| `test_olustur` | Seti yükler, oda kurar, katılım bağlantısını döndürür |
| `test_durumu` | Odanın evresini ve ilerlemeyi getirir |
| `test_sonucu` | Biten testin sonuçlarını getirir |
| `soru_bekle` | Oyuncu sorularını bekler (en çok 55 saniye) |
| `soru_yanitla` | Bir soruya yanıt gönderir |

“WickWick'e sor” yalnız asistanın kurduğu odalarda görünür ve yanıt için asistanın `soru_bekle` döngüsünde olması gerekir; web sunucusu kendi başına yapay zekâ yanıtı üretmez. Claude Desktop ve Codex ayarları: [OKU.md → Asistanla kullanım](OKU.md#asistanla-kullanım).

## Ortam değişkenleri

| Değişken (varsayılan) | Açıklama |
| --- | --- |
| `PORT` (`3000`) | Web sunucusunun portu: `PORT=3001 npm start` |
| `TEST_ODASI_VERI_DIZINI` (`veri/`) | Oda kayıtlarının dizini; web sunucusu ve MCP'de aynı olmalı |
| `TEST_ODASI_URL` (`http://localhost:3000`) | MCP'nin bağlanacağı sunucu; yerel adres yanıt vermezse MCP sunucuyu başlatır |

## Mimari

```mermaid
flowchart TD
  B["Telefon ve bilgisayar<br/>tarayıcıları"] <-->|"HTTP + WebSocket"| S["Node.js sunucusu"]
  A["Asistan"] <-->|"MCP (stdio)"| M["mcp/sunucu.mjs"]
  M <-->|HTTP| S
  S <--> D[("veri/ (JSON)")]
```

Arayüz derlemesiz HTML, CSS ve JavaScript modülleridir. Çalışma zamanı bağımlılıkları yalnız `ws` ve `katex`'tir. Sunucu ile arayüz arasındaki sözleşme: [`SARTNAME.md`](SARTNAME.md).

## Gizlilik ve sınırlar

**Korunanlar**

- Sunucu her oyuncuya ayrı bir görünüm üretir: başkasının cevabı, güveni ve gerekçesi ile doğru şık ve açıklamalar, açılış anından önce gönderilmez. *Kendi hızında* modunda “Cevabı gör”, o soruyu kilitler ve yalnız isteyen kişiye açar.
- Hesap, e-posta ya da parola istenmez; odalar sunucuyu çalıştıran bilgisayarda saklanır.

**Sınırlar**

- Yalnız güvendiğiniz yerel ağ içindir. HTTPS ve kullanıcı yönetimi yoktur; portu internete açmayın.
- Oda kodunu bilen ve ağa erişen herkes, oda dolmadıysa ve bitmediyse katılabilir.
- Oda verisi şifrelenmeden yazılır. Oyuncu kimliği tarayıcının yerel kaydındadır; başka tarayıcıya taşınmaz.
- Asistan kullanılan odalarda adlar, cevaplar, gerekçeler ve sohbet mesajları asistanınıza, dolayısıyla onun sağlayıcısına gidebilir.
- Dış adresli soru görselleri internetten yüklenir.
- Oda başına en çok 4 oyuncu, sunucuda en çok 300 oda; 90 günden eski odalar açılışta silinir.

## Test ve proje yapısı

```sh
npm test
```

Testler geçici veri dizini kullanır, `veri/` içine yazmaz. Yerel port açılamayan korumalı ortamlarda bağlantı testleri atlanabilir.

| Yol | İçerik |
| --- | --- |
| `public/` | Telefon ve bilgisayar arayüzü |
| `sunucu/` | HTTP, WebSocket, oda mantığı, kalıcı kayıt |
| `sunucu/test/` | `node --test` testleri |
| `mcp/` | Asistan araçları ve açıklama denetimi |
| `ornek/` | İçe aktarılabilir soru setleri |
| `docs/gorseller/` | Bu sayfanın ekran görüntüleri |
| [`OKU.md`](OKU.md) | Ayrıntılı kullanım ve ayarlar |
| [`SARTNAME.md`](SARTNAME.md) | Teknik şartname |

## Lisans

[MIT](LICENSE)
