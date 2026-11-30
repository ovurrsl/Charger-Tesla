# Yararlı repolar ve kaynaklar

30 Kasım 2026 tarihinde, şarj haritası ve Steam projesi için GitHub taraması yapıldı. Aşağıda **bu uygulama için gerçekten işe yarayan** kaynaklar var. Steam tarafındaki parçalar (Selkies, coturn, inputtino) [SteamLink-Tesla](https://github.com/ovurrsl/SteamLink-Tesla) deposuna aittir; burada yalnızca şarj haritasıyla ilgili olanlar durur.

## Kullanılan veya yaklaşımı alınanlar

### [novelmartis/ev-mapping](https://github.com/novelmartis/ev-mapping)

MIT lisanslı. Leaflet ile Open Charge Map ve OpenStreetMap verisini birleştirip yinelenen kayıtları ayıklıyor. Bu uygulamaya en yakın örnek olarak işaretlendi. Supercharger / OSM birleştirmesindeki yaklaşık 120 m tekilleştirme, bu projedeki otomatik tekilleştirmenin yaklaşımıdır; kodu kopyalanmamıştır.

### [Leaflet/Leaflet.markercluster](https://github.com/Leaflet/Leaflet.markercluster)

Yoğun bölgelerde iğneleri gruplar. Eski Tesla’larda (MCU2) performansı artırmak için seçildi. Uygulamada `leaflet.markercluster` bağımlılığı olarak durur (`package.json` içinde `^2.0.0`, Leaflet `^1.9.4`).

## İncelenen ama doğrudan kullanılmayanlar

### [aliok/ev-charge-along-the-route](https://github.com/aliok/ev-charge-along-the-route)

Türkiye’de EPDK üzerinden müsaitlik bilgisi çekmeyi deniyor. Lisansı yok, bu yüzden yalnızca fikir almak için bakılabilir. Bu turda **rota kipi istenmedi**; anlık doluluk da açık bir kaynaktan alınamadı.

### Open Charge Map

İkinci sürümde ücretsiz bir anahtarla birleştirilmesi düşünüldü. Ücretsiz anahtar yalnızca bir sitenin bir zamanlar “Operational” işaretlenip işaretlenmediğini bildiriyor, canlı boş soket sayısını vermiyor. Bu yüzden OCM birleştirilmedi; anahtar da eklenmedi.

## Resmî / topluluk veri kaynakları (GitHub deposu değil)

- [ULASAV / EPDK veri seti](https://ulasav.csb.gov.tr/dataset/akillisehirler-elektrikli-arac-sarj-istasyonlar-verileri-c46dfc15): Türkiye’deki istasyonların ve soketlerin resmi listesi. OSM’deki eksikleri kapatır. İstanbul Büyükşehir Belediyesi kopyası CC BY 4.0 diye işaretlidir. Portal derleme sırasında HTTP 500 verdiği ve İBB CSV kopyası zaman aşımına uğradığı için henüz pakette yoktur. Ayrıntı: [`MIMARI_VE_KARARLAR.md`](MIMARI_VE_KARARLAR.md).
- [supercharge.info](https://supercharge.info/about) ve [tüm siteler uç noktası](https://supercharge.info/service/supercharge/allSites): Supercharger’ların güç ve şarj noktası sayısı. Dünya dosyası yaklaşık 6 MB olduğu için derlemede yalnızca Türkiye’deki 41 açık veya inşaat halindeki site `public/data/superchargers-tr.json` içine yazılır.

Anlık doluluk bilgisi için hâlâ açık bir kaynak yoktur. Bu bilgi ancak operatörlerle anlaşma yapılarak (OCPI) alınabiliyor.
