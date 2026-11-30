# Şarj Noktası

Tesla’nın araç içi tarayıcısında kullanılmak üzere tasarlanmış, Türkiye’deki elektrikli araç şarj istasyonlarını gösteren sade bir harita.

Harita tam ekrandır. Konumunuz (tarayıcı izniyle) ya da seçtiğiniz şehir merkez alınır. İstasyonlar [OpenStreetMap](https://www.openstreetmap.org/) verisinden, anahtarsız [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) servisiyle canlı çekilir. Tesla Supercharger, ZES, Eşarj, Trugo ve haritaya işlenmiş diğer ağlar, veride varsa görünür.

## Çalıştırma

Node.js 22 yeterlidir.

```bash
npm install
npm run dev
```

Uygulama [http://127.0.0.1:47321](http://127.0.0.1:47321) adresinde açılır.

```bash
npm test
npm run build
npm run preview
```

`npm run build` çıktısı `dist/` klasörüdür. Bu klasör herhangi bir statik sunucuya konabilir.

Belirli bir noktayı açmak için:

```text
http://127.0.0.1:47321/?lat=41.015&lon=28.979&ad=İstanbul
```

## Veri kaynağı

Canlı sorgu, sırayla şu Overpass sunucularına gider. Biri 429, 502 veya zaman aşımı verirse diğeri denenir:

1. `https://maps.mail.ru/osm/tools/overpass/api/interpreter`
2. `https://overpass.openstreetmap.fr/api/interpreter`

Aynı bölge 6 saat boyunca tarayıcının IndexedDB kaydından gelir; Overpass’e yeniden sorulmaz. Kayıt 7 güne kadar eskir ama sunucu meşgulse yine gösterilir. Boş sonuç 30 dakika tutulur.

**API anahtarı gerekmez.**

Veri [ODbL](https://www.openstreetmap.org/copyright) lisanslıdır. Katkı: © OpenStreetMap katılımcıları. Altlık da OpenStreetMap karolarıdır; koyu görünüm yalnızca karo katmanına uygulanan bir renk filtresidir.

### Supercharger anlık görüntüsü

[supercharge.info](https://supercharge.info/about) tüm dünya dosyasını tarayıcıya açık yayınlar (`Access-Control-Allow-Origin: *`) ama dosya yaklaşık 6 MB’tır. MCU2 için `npm run data` yalnızca Türkiye’deki açık ve inşaat halindeki istasyonları `public/data/superchargers-tr.json` içine yazar. Bu topluluk verisidir, Tesla’nın resmi listesi değildir ve sitede açık bir yeniden dağıtım lisansı yazmaz; uygulamada kaynak belirtilir. Söylenti (`PLAN`, `VOTING`) kayıtları haritaya konmaz.

Yaklaşık 120 m içindeki OSM kaydıyla aynı istasyon sayılır, ikinci iğne olmaz. Güç ve soket sayısı eksikse anlık görüntü tamamlar. Bu birleştirme, [ev-mapping](https://github.com/novelmartis/ev-mapping) (MIT) projesindeki otomatik tekilleştirmenin yaklaşımıdır; kodu kopyalanmamıştır.

### Resmî liste (ULASAV / EPDK)

[ULASAV veri seti](https://ulasav.csb.gov.tr/dataset/akillisehirler-elektrikli-arac-sarj-istasyonlar-verileri-c46dfc15) EPDK şarj istasyonu listesinin GeoJSON ve CSV kopyasıdır. İstanbul Büyükşehir Belediyesi kopyası **CC BY 4.0** diye işaretlidir. Ulusal portal bu derleme sırasında HTTP 500 verdi ve alan adı çözülmedi, bu yüzden `public/data/ulasav.json` henüz yok. Portal açılınca:

```bash
npm run data
```

betiği dosyayı indirip sıkıştırır. Dosya yoksa uygulama OSM ve Supercharger anlık görüntüsüyle çalışır.

### Anlık doluluk

Ücretsiz ve açık bir Türkiye doluluk kaynağı yok. Open Charge Map ücretsiz anahtar ister ve “Operational” alanı canlı soket sayısı değildir; Tesla Supercharger müsaitliği de kamuya açık değildir. Şarj@TR canlı durumu yalnızca kendi uygulamasında gösterir. Bu yüzden kartta “Anlık doluluk bilgisi yok” yazar; OCM birleştirilmedi.

Sınırlar:

- Yalnızca gönüllülerin haritaya işlediği istasyonlar görünür. Türkiye’deki her ZES, Eşarj veya Trugo noktası OSM’de yoktur.
- Güç çoğu zaman `socket:*:output` etiketinden okunur. Etiket yoksa 400 V / 32 A gibi değerlerden yaklaşık AC güç tahmin edilir ve kartta `≈` ile gösterilir. Gücü bilinmeyen istasyonlar 50 / 100 / 150 kW filtrelerinde gizlenir.
- Anlık doluluk OSM’de yoktur. Kartta bu açıkça yazılır.
- `proposed=yes` kayıtlar “Planlanan” diye işaretlenir. Hizmet dışı ve tekerlekli sandalye şarj noktaları listelenmez.

Sunucu yanıt vermezse:

- Aynı bölgenin IndexedDB kaydı varsa o liste gösterilir.
- İstanbul çevresinde `data/istanbul-fallback.json` yedeği kullanılır.
- Paketlenmiş Supercharger dosyası, Overpass boş kalsa da o istasyonları ekler.

Yer araması [Nominatim](https://nominatim.openstreetmap.org/) ile yapılır ve yalnızca Ara düğmesine basılınca çalışır. Şehir düğmeleri arama sunucusuna ihtiyaç duymaz.

## Filtreler

Alt şeritteki düğmeler:

- Güç: tümü, 50 kW ve üzeri, 100 kW ve üzeri, 150 kW ve üzeri
- Soket: tümü, CCS, Type 2, CHAdeMO
- Supercharger: yalnızca Tesla Supercharger

Seçim `localStorage` anahtarı `sarjistasyonu.filters.v1` içinde durur. Şehir ve arama `sarjistasyonu.place.v1`, son bakılan yerler `sarjistasyonu.recent.v1`, listenin açık kalması `sarjistasyonu.list.v1` anahtarındadır. İstasyon önbelleği IndexedDB `sarj-noktasi` veritabanındadır. Konum izni her açılışta yeniden istenir; izin varsa kayıtlı yerin önüne geçer.

Liste, haritanın solunda mesafeye göre sıralı büyük satırlardır. **Liste** düğmesi onu açar ve kapatır. Şehir düğmesindeki büyük şehirler yazı gerektirmez; Nominatim araması yalnızca Ara’ya basılınca ve en az bir saniye arayla gider.

## Tesla tarayıcısında açma

Araç tarayıcısı sayfayı HTTPS ile, gerçek bir alan adından ister. `localhost` ve düz HTTP araçta açılmaz. İndirme, eklenti ve “ana ekrana ekle” yoktur; yer imi kurulumun kendisidir.

1. Projeyi statik olarak yayınlayın (aşağıya bakın). Adres `https://` ile başlamalı.
2. Araç park halindeyken tarayıcıyı açın.
3. Adresi yazın. İlk seferde konum iznini sorun. İzin yoksa Şehir düğmesinden devam edilir.
4. Adresi yer imlerine ekleyin.

Navigasyon düğmesi şu biçemde bir Google Maps rota bağlantısı açar:

```text
https://www.google.com/maps/dir/?api=1&destination=ENLEM,BOYLAM&travelmode=driving
```

Araç bu bağlantıyı genellikle navigasyona devreder. Yeni sekme açılamazsa aynı sekmede gidilir; geri tuşuyla haritaya dönülür.

Ekran hedefleri (CSS pikseli):

- Model 3 / Y, 2026.26 sonrası: yaklaşık 1254×784 (pencere) ve 773×601 (bölünmüş ekran). `devicePixelRatio` yaklaşık 1,53 olduğu için yerleşim CSS pikseline göredir, sabit piksel tuvaline değil.
- Eski araçlar: `devicePixelRatio` 1 ve yaklaşık 1920×1200.

Dokunmatik kullanım için düğmeler en az 64 pikseldir. Fareyle üzerine gelince çıkan menü yoktur. Harita Leaflet ve kümeleme kullanır; ikinci bir uygulama çerçevesi yoktur.

## Hostinger’a yükleme

Uygulama sunucusuzdur. `dist/` klasörünün içi `public_html` köküne konur.

```bash
npm run data
npm run build
```

`npm run data` Supercharger anlık görüntüsünü yeniler. ULASAV kapalıysa bu adım uyarı basar ve durmaz.

1. hPanel → **Dosyalar → Dosya Yöneticisi** → `public_html`. Eski `index.html` varsa yedekleyin.
2. `dist` içindeki her şeyi yükleyin: `index.html`, `assets/`, `data/`, `favicon.svg`, `.htaccess`. Gizli dosya görünmüyorsa Dosya Yöneticisi’nde gizli dosyaları açın. FTP ile de aynı klasöre atılır (FileZilla: host `ftp.alanadiniz.com`, dizin `public_html`).
3. hPanel → **SSL** ile sertifikayı açın. `.htaccess` düz HTTP’yi HTTPS’e alır, `index.html` önbelleğe takılmaz, `js`/`css` bir hafta tutulur.
4. `https://alanadiniz.com` adresini araçta yer imine ekleyin.

`node_modules` ve kaynak klasörü sunucuya konmaz. Alt alan adı kullanıyorsanız dosyaları o alanın `public_html` klasörüne koyun; adresler görecelidir.

## Proje yapısı

| Dosya | Ne işe yarar |
| --- | --- |
| `index.html` | Üst şerit, filtreler, kart, liste |
| `src/main.ts` | Harita, düğmeler, akış |
| `src/api.ts` | Overpass, ayna, statik liste birleştirme |
| `src/cache.ts` | IndexedDB, 6 saat taze / 7 gün eskimiş |
| `src/merge.ts` | OSM ile Supercharger / EPDK tekilleştirme |
| `src/stations.ts` | OSM etiketlerini istasyona çevirme ve filtre |
| `src/geo.ts` | Mesafe, şehirler, konum, Nominatim |
| `src/storage.ts` | Filtre, son yer, son aramalar, liste açık mı |
| `scripts/fetch_static_data.py` | Derleme anı veri indirici |
| `public/.htaccess` | HTTPS yönlendirme ve önbellek |
| `src/style.css` | Koyu, yüksek kontrastlı yerleşim |
| `public/data/istanbul-fallback.json` | İstanbul çevresi yedek OSM çıktısı |

Araştırma notları ve kararlar [`docs/`](docs/) klasöründedir.
