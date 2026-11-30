# Yapılacaklar

Bu liste, 30 Kasım 2026 itibarıyla sohbet ve depo notlarından çıkan açık işlerdir. Buraya transkriptte veya `README.md` içinde geçmeyen yeni fikir yazılmamıştır.

## Yayın

- Kullanıcı şarj uygulaması için alan adını kendisi ayarlayacak (Hostinger web hosting).
- `npm run data` ve `npm run build` sonrası `dist/` içeriği (`.htaccess` dahil) `public_html` köküne yüklenmeli; dosyalar alt klasöre değil doğrudan o köke gelmeli.
- Alan adı bağlanıp SSL açıldıktan ve zip yüklendikten sonra canlı adres paylaşılırsa sitede de kontrol edilecek.
- Uygulama şu ana kadar gerçek Tesla tarayıcısında denenmedi; yerleşim 1254×784, 773×601 ve 1920×1200 CSS görünümlerinde bakıldı. Araçta da denenmesi gerekir.

## Veri

- **ULASAV / EPDK** resmi listesi henüz yok. Portal `ulasav.csb.gov.tr` HTTP 500 verdi; İstanbul Büyükşehir Belediyesi CSV kopyası (`data.ibb.gov.tr`) zaman aşımına uğradı. Portal açılınca `npm run data` ve ardından `npm run build` çalıştırılacak; `public/data/ulasav.json` o zaman oluşur.
- **Anlık doluluk** eklenemedi: Open Charge Map canlı soket sayısı vermiyor, Tesla Supercharger müsaitliği kamu değil, Şarj@TR veriyi kendi uygulamasında tutuyor. Ücretsiz ve açık bir Türkiye kaynağı çıkarsa yeniden bakılabilir. OCM bilinçli olarak birleştirilmedi.
- OSM kapsamı eksik kalabilir (her ZES, Eşarj veya Trugo noktası haritada olmayabilir). Resmi EPDK listesi gelince bu boşluk daralır.

## Bilerek bekletilenler

- **Rota / güzergâh boyu şarj** (`Route` kipi) bu turda istenmedi.

## Araçta doğrulanacak belirsizlikler

Araştırma özetine göre şu konular çelişkili veya araçta henüz denenmedi:

- WebGPU
- Bildirimler
- Yerel ağ erişimi (`192.168.x.x`)
- Araçtaki gerçek Chromium sürümü (park halinde [how.box/tesla-browser](https://how.box/tesla-browser))
