# WickWick — ayrıntılı kullanım

Kurulum ve genel bakış [README](README.md) dosyasındadır; burada ayrıntılar yer alır.

## Telefondan bağlanma

1. Bilgisayarı ve telefonu aynı yerel ağa bağlayın.
2. Sunucunun açılışta konsola yazdığı `http://192.168.…:3000` veya `http://bilgisayar-adı.local:3000` adresini telefonda açın.
3. Oda bağlantısını diğer katılımcılarla paylaşın.

Bağlantı kurulamazsa aynı ağda olduğunuzu, misafir ağının cihaz yalıtımını ve güvenlik duvarını kontrol edin. Mac güvenlik duvarı sorarsa Node için gelen yerel ağ bağlantılarına izin verin. IP adresi veya port değişirse bağlantı da değişir. Sunucu `Ctrl+C` ile kapanır.

## Soru seti alanları

MCP kullanmayan bir asistana set hazırlatırken şu metni verebilirsiniz:

“Geçerli JSON üret: `surum: 1`, boş olmayan `set_id` ve `baslik`, isteğe bağlı `ders`, `aciklamalari_goster` (varsayılan true), en az bir elemanlı `sorular`. Her soruda benzersiz ve boş olmayan `id`, `metin`, 2–5 boş olmayan metinden oluşan `siklar` olsun. İsteğe bağlı alanlar: `etiket`, şıklara uygun `dogru` (A–E), `aciklama`, `sik_aciklamalari` (`siklar` ile aynı uzunlukta), `gorsel`, `sure`. `gorsel` yalnız http/https URL veya `data:image/png`, `jpeg`, `gif`, `webp`, `svg+xml` veri URI’si olsun. SVG’yi base64 ya da URI kodlamasıyla göm; beyaz arka plan ve okunur eksen adları kullan. `sure` 5–600 arası tam sayı saniyedir ve süreli yarışta oda süresini o soru için ezer. Metin, şık ve açıklamalarda satır içi `$…$` veya blok `$$…$$` LaTeX kullanılabilir; JSON içinde ters eğik çizgileri çift yaz (`\\frac`). Doğru şık ve açıklamaları içerik açısından doğrula.”

- Kod: tek ters tırnakla satır içi, dil etiketli üç ters tırnakla blok. Renklendirme C/C++ odaklıdır.
- Vurgu: `<b>`, `<i>`, `<u>` desteklenir; diğer HTML metin olarak gösterilir.
- İçe aktarma gövdesi en çok 1 MiB olabilir. Hatalı alanlar arayüzde Türkçe belirtilir.
- Süreli yarışta varsayılan soru süresi 30 saniyedir; kendi hızında modunda toplam süre dakika cinsindendir, 0 süresizdir.
- Örnekler: [`ornek/modul3_soru_seti.json`](ornek/modul3_soru_seti.json) ve görsel sınaması için [`ornek/gorsel_latex_test.json`](ornek/gorsel_latex_test.json).

Protokolde süreli yarışın değeri `kahoot`, kendi hızında modunun değeri `serbest`tir.

## Asistanla kullanım

Önce proje klasöründe `npm install` çalıştırın. MCP sunucusu ek bağımlılık olmadan stdio üzerinden çalışır. `node` istemcinin PATH'inde yoksa `which node` çıktısındaki mutlak yolu yazın. Claude Code komutu [README](README.md#asistanla-kullanım-mcp) içindedir.

Claude Desktop için `claude_desktop_config.json` dosyasındaki `mcpServers` nesnesine ekleyin (diğer girdileri koruyun):

```json
{
  "mcpServers": {
    "wickwick": {
      "command": "node",
      "args": ["/tam/yol/WickWick/mcp/sunucu.mjs"]
    }
  }
}
```

Codex için `~/.codex/config.toml` dosyasına:

```toml
[mcp_servers.wickwick]
command = "node"
args = ["/tam/yol/WickWick/mcp/sunucu.mjs"]
```

Codex alanları: [OpenAI resmî yapılandırma referansı](https://learn.chatgpt.com/docs/config-file/config-reference). Ekledikten sonra MCP bağlantısını yeniden yükleyin. Ortam değişkenleri ([liste](README.md#ortam-değişkenleri)) Claude Desktop'ta `env` nesnesiyle, Codex'te `env = { TEST_ODASI_URL = "http://localhost:3001" }` ile verilir.

### Akış

Asistan `soru_seti_semasi` aracını okur, soruları üretip `test_olustur` ile yükler ve bağlantıyı verir. İlk katılan kişi kurucu olur ve testi başlatır. Bitince **“Sonuçlarımı yorumla”** deyin. `test_durumu` yalnız evre ve ilerlemeyi verir; kod verilmezse son kurulan oda seçilir.

`test_olustur`, genel açıklamanın en az 120, her şık açıklamasının en az 30 karakter ve birbirinden farklı olmasını denetler. Açıkça açıklamasız test istediğinizde `aciklamasiz: true` bu denetimi atlar.

MCP, `/api/adres` yanıt vermiyorsa yerel sunucuyu ayrı süreç olarak başlatır; bu süreç MCP istemcisi kapansa da çalışır. Otomatik başlatma yalnız localhost adresleri içindir.

### WickWick'e sor

Cevabı gördükten sonra o soruya özel, yalnız size görünen bir sohbet açılır. Yanıtlar paragraf, liste, vurgu, kod ve KaTeX destekler; bütün olarak gelir, token akışı yoktur. Soru başına en çok 20 mesaj gönderilebilir.

## Veri

Odalar `veri/odalar.json`, asistan yönetici anahtarları `veri/asistan-odalar.json` içinde saklanır; `veri/` Git deposuna dahil değildir, yedeklemek size aittir. Yeniden başlatmada süreler duraklatılmaz, kayıtlı bitiş anına göre devam eder. Kimlik anahtarını bilen kişi o oyuncuya erişebilir; anahtarları ve `veri/` içeriğini paylaşmayın.
