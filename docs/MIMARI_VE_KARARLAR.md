# Mimari ve kararlar

Şarj Noktası, Tesla’nın araç içi tarayıcısında kullanılmak üzere tasarlanmış, Türkiye’deki elektrikli araç şarj istasyonlarını gösteren statik bir haritadır. Sunucu süreci yoktur; `npm run build` çıktısı (`dist/`) herhangi bir statik sunucuya, bu projede Hostinger `public_html` klasörüne, konabilir. API anahtarı gerekmez.

Arayüz dili Türkçedir. Harita tam ekrandır. Konum, tarayıcı izniyle alınır; izin yoksa seçilen şehir (varsayılan İstanbul) merkez alınır. Konum izni her açılışta yeniden istenir; izin varsa kayıtlı yerin önüne geçer.

## İlk sürüm

İlk çalışan sürüm OpenStreetMap verisini anahtarsız Overpass servisiyle çeken, Leaflet tabanlı bir haritaydı. İstanbul merkezde 51 canlı istasyon göründü (Tesla Supercharger, ZES, Eşarj, Sharz, Voltrun ve gönüllülerin işlediği diğer ağlar). 150 kW+ ve Supercharger süzgeci üç adet 250 kW noktayı bıraktı; seçim yenilemeden sonra da durdu. Yerleşim 1254×784, 773×601 ve 1920×1200 görünümlerinde kontrol edildi.

İstasyon kartında ad, operatör, soket tipi, güç (kW), şarj noktası sayısı, ücret, çalışma saatleri ve mesafe gösterilir. **Navigasyona gönder** şu biçimde bir Google Maps rota bağlantısı açar:

```text
https://www.google.com/maps/dir/?api=1&destination=ENLEM,BOYLAM&travelmode=driving
```

Araç bu bağlantıyı genellikle navigasyona devreder. Yeni sekme açılamazsa aynı sekmede gidilir; geri tuşuyla haritaya dönülür.

## İkinci sürümde eklenenler

- Haritanın yanında, mesafeye göre sıralı bir **liste** sütunu. **Liste** düğmesi onu açar ve kapatır.
- Yazı gerektirmeyen **şehir düğmeleri**. Nominatim yalnızca **Ara** düğmesine basılınca çalışır, en fazla saniyede bir kez. Son bakılan yerler büyük düğme olarak kalır.
- Overpass sonuçları **IndexedDB** içinde 6 saat taze tutulur; aynı bölge yeniden sorulmaz. 429 veya zaman aşımında diğer Overpass aynası denenir, sonra en fazla 7 günlük kayıtlı listeye düşülür. Boş sonuç 30 dakika tutulur.
- [supercharge.info](https://supercharge.info/about) verisinden Türkiye’deki 41 açık veya inşaat halindeki Supercharger, derleme anında pakete alınır.
- Leaflet işaret kümelemesi ilk sürümden beri vardır; MCU2 araçlarda yoğun bölgelerde performansı artırmak için konmuştur.

## Veri kaynakları ve birleştirme

Canlı sorgu, sırayla şu Overpass sunucularına gider. Biri 429, 502 veya zaman aşımı verirse diğeri denenir:

1. `https://maps.mail.ru/osm/tools/overpass/api/interpreter`
2. `https://overpass.openstreetmap.fr/api/interpreter`

Veri [ODbL](https://www.openstreetmap.org/copyright) lisanslıdır. Katkı: © OpenStreetMap katılımcıları. Harita altlığı da OpenStreetMap karolarıdır; koyu görünüm yalnızca karo katmanına uygulanan bir renk filtresidir.

### Supercharger anlık görüntüsü

supercharge.info tüm dünya dosyasını tarayıcıya açık yayınlar (`Access-Control-Allow-Origin: *`) ama dosya yaklaşık 6 MB’tır. MCU2 için `npm run data` yalnızca Türkiye’deki açık ve inşaat halindeki istasyonları `public/data/superchargers-tr.json` içine yazar. Bu topluluk verisidir, Tesla’nın resmi listesi değildir ve sitede açık bir yeniden dağıtım lisansı yazmaz; uygulamada kaynak belirtilir. Söylenti (`PLAN`, `VOTING`) kayıtları haritaya konmaz.

Yaklaşık **120 m** içindeki OSM kaydıyla aynı istasyon sayılır, ikinci iğne olmaz. Güç ve soket sayısı eksikse anlık görüntü tamamlar. Bu birleştirme, [ev-mapping](https://github.com/novelmartis/ev-mapping) (MIT) projesindeki otomatik tekilleştirmenin yaklaşımıdır; kodu kopyalanmamıştır.

### Resmî liste (ULASAV / EPDK)

[ULASAV veri seti](https://ulasav.csb.gov.tr/dataset/akillisehirler-elektrikli-arac-sarj-istasyonlar-verileri-c46dfc15) EPDK şarj istasyonu listesinin GeoJSON ve CSV kopyasıdır. İstanbul Büyükşehir Belediyesi kopyası **CC BY 4.0** diye işaretlidir. Derleme sırasında ulusal portal **HTTP 500** verdi; İstanbul Büyükşehir Belediyesi CSV kopyası (`data.ibb.gov.tr`) **zaman aşımına** uğradı. Bu yüzden `public/data/ulasav.json` henüz yok. Portal açılınca `npm run data` dosyayı indirip sıkıştırır. Dosya yoksa uygulama OSM ve Supercharger anlık görüntüsüyle çalışır.

### Anlık doluluk neden yok

Ücretsiz ve açık bir Türkiye doluluk kaynağı bulunamadı.

- Open Charge Map ücretsiz anahtar ister ve “Operational” alanı canlı soket sayısı değildir; bir sitenin bir zamanlar çalışır işaretlenip işaretlenmediğini bildirir. Bu yüzden OCM birleştirilmedi.
- Tesla Supercharger müsaitliği kamuya açık değildir.
- Şarj@TR canlı durumu yalnızca kendi uygulamasında gösterir.

Kartta “Anlık doluluk bilgisi yok” yazar. Anlık doluluk bilgisi ancak operatörlerle anlaşma yapılarak (OCPI) alınabiliyor, denmiştir.

### OSM sınırları

- Yalnızca gönüllülerin haritaya işlediği istasyonlar görünür. Türkiye’deki her ZES, Eşarj veya Trugo noktası OSM’de yoktur.
- Güç çoğu zaman `socket:*:output` etiketinden okunur. Etiket yoksa 400 V / 32 A gibi değerlerden yaklaşık AC güç tahmin edilir ve kartta `≈` ile gösterilir. Gücü bilinmeyen istasyonlar 50 / 100 / 150 kW süzgeçlerinde gizlenir (tahmin yürütülmez).
- `proposed=yes` kayıtlar “Planlanan” diye işaretlenir. Hizmet dışı ve tekerlekli sandalye şarj noktaları listelenmez.

Sunucu yanıt vermezse: aynı bölgenin IndexedDB kaydı varsa o liste gösterilir; İstanbul çevresinde `data/istanbul-fallback.json` yedeği kullanılır; paketlenmiş Supercharger dosyası, Overpass boş kalsa da o istasyonları ekler.

## Filtreler ve kayıtlı ayarlar

Alt şeritteki düğmeler:

- Güç: tümü, 50 kW ve üzeri, 100 kW ve üzeri, 150 kW ve üzeri
- Soket: tümü, CCS, Type 2, CHAdeMO
- Supercharger: yalnızca Tesla Supercharger

Kayıt yerleri:

- Filtreler: `localStorage` anahtarı `sarjistasyonu.filters.v1`
- Şehir ve arama: `sarjistasyonu.place.v1`
- Son bakılan yerler: `sarjistasyonu.recent.v1`
- Listenin açık kalması: `sarjistasyonu.list.v1`
- İstasyon önbelleği: IndexedDB `sarj-noktasi`

Belirli bir noktayı açmak için:

```text
http://127.0.0.1:47321/?lat=41.015&lon=28.979&ad=İstanbul
```

## Bilerek ertelenenler

Bu turda **rota / güzergâh boyu şarj** (`Route` kipi) istenmedi.

## Derleme ve Hostinger’a yükleme

Node.js 22 yeterlidir. Yerel çalışma:

```bash
npm install
npm run dev
```

Uygulama `http://127.0.0.1:47321` adresinde açılır. `npm test`, `npm run build` ve `npm run preview` de vardır. `npm run build` çıktısı `dist/` klasörüdür.

Hostinger’a yükleme:

```bash
npm run data
npm run build
```

`npm run data` Supercharger anlık görüntüsünü yeniler. ULASAV kapalıysa bu adım uyarı basar ve durmaz.

1. hPanel → **Dosyalar → Dosya Yöneticisi** → `public_html`. Eski `index.html` varsa yedekleyin.
2. `dist` içindeki her şeyi yükleyin: `index.html`, `assets/`, `data/`, `favicon.svg`, `.htaccess`. Gizli dosya görünmüyorsa Dosya Yöneticisi’nde gizli dosyaları açın. Dosyalar ayrı bir alt klasöre değil, doğrudan `public_html` içine gelmelidir. FTP ile de aynı klasöre atılır (FileZilla: host `ftp.alanadiniz.com`, dizin `public_html`).
3. hPanel → **SSL** ile sertifikayı açın. `.htaccess` düz HTTP’yi HTTPS’e alır, `index.html` önbelleğe takılmaz, `js`/`css` bir hafta tutulur.
4. `https://alanadiniz.com` adresini araçta yer imine ekleyin.

`node_modules` ve kaynak klasörü sunucuya konmaz. Alt alan adı kullanılıyorsa dosyalar o alanın `public_html` klasörüne konur; adresler görecelidir.

Hazır bir Hostinger paketi daha önce `sarj-noktasi-public_html.zip` (80 KB) olarak üretilmişti. İçinde `index.html`, `favicon.svg`, hash’li `assets/`, `.htaccess`, `data/superchargers-tr.json` (41 Türkiye sitesi) ve `data/istanbul-fallback.json` vardı; `ulasav.json` yoktu.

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
