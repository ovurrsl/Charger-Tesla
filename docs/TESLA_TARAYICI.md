# Tesla tarayıcısı kısıtları

Bu not, 30 Kasım 2026 tarihinde (Europe/Istanbul) yapılan tarayıcı araştırmasının özetidir. Ayrıntılı dış kaynak listesi bu depoda saklı bir rapor olarak durmuyordu; aşağıdakiler o gün kullanıcıya iletilen araştırma özetine, aynı araştırmaya dayanarak yazılan uygulama tasarım notlarına ve bu depodaki `README.md` dosyasına dayanır.

Uygulama henüz gerçek bir Tesla tarayıcısında denenmedi. Yerleşim, 1254×784, 773×601 ve 1920×1200 CSS pikseli görünümlerinde kontrol edildi. Araçtaki Chromium sürümünü park halindeyken [how.box/tesla-browser](https://how.box/tesla-browser) sayfasından görmek mümkün.

## Sürüm ve donanım

- Güncel araçlarda tarayıcı **Chromium 148** tabanlı, sıradan bir web tarayıcısıdır. Site açılır ve yer imine eklenir. Mağaza, kurulum, eklenti ya da dosya indirme yoktur. PWA olarak “ana ekrana ekle” de yoktur; yer imi kurulumun kendisidir.
- Donanım farkı büyüktür. Yeni araçlardaki AMD Ryzen (**MCU3**) akıcı çalışır. Eski Intel Atom (**MCU2**) ağır 3D ve oyunlarda yavaş kalır. Bu yüzden uygulama hafif tutulmuştur: Leaflet ve işaret kümeleme kullanılır, ağır bir çerçeve yoktur.

## Ekran ölçüleri

Ağustos 2026 güncellemesinden sonra (uygulama notlarında **2026.26** diye geçer) `devicePixelRatio` yaklaşık **1,53** oldu. Yerleşim CSS pikseline göredir, sabit piksel tuvaline değil. Esnek bir yerleşim gerekir.

Hedef CSS görünümleri:

- Model 3 / Y, 2026.26 sonrası: yaklaşık **1254×784** (pencere). Tasarım notunda pencere için ayrıca yaklaşık 1256×706 de geçer.
- Bölünmüş ekran: yaklaşık **773×601**.
- Eski araçlar: `devicePixelRatio` 1 ve yaklaşık **1920×1200**.

Dokunmatik kullanım için düğmeler en az **64 piksel**dir. Fareyle üzerine gelince çıkan menü yoktur. Not: dokunmatik ekrana rağmen tarayıcı `pointer: fine` / `hover: hover` bildirebilir; dokunmayı algılamak için bu medya sorgularına güvenilmemelidir.

## Giriş

Ana giriş dokunmatik ekrandır. Büyük düğmeler kullanılmalı, mümkün olduğunca az yazı yazdırılmalıdır. Bluetooth oyun kolları (özellikle PS5) **Gamepad API** ile çalışır.

## Video, ses ve diğer API’ler

- Video yalnızca **park halinde** oynar. Sürüşte görüntü durur, ses devam edebilir.
- Çalıştığı belirtilen web API’leri: WebGL, Web Audio, WebSocket, WebAssembly, konum (Geolocation) ve `localStorage`.
- Ses için ilk dokunuş gerekir; otomatik oynatma çoğu zaman engellidir.
- Kamera ve mikrofon yalnızca park halindeyken ve yalnızca Ryzen’li (MCU3) araçlarda çalışır. Google Meet ve Teams bu şartlarda kullanılabilir. Bu uygulamalar WebRTC kullandığı için, park halindeki MCU3 araçlarda WebRTC’nin çalıştığı sonucuna varıldı.

## Ağ ve yayın

- Araç tarayıcısı sayfayı **HTTPS** ile, **gerçek bir alan adından** ister. `localhost` ve düz HTTP araçta açılmaz.
- Yerel ağ (`192.168.x.x`) erişimi konusundaki bilgiler çelişkilidir; kendi araçta denenmesi gerekir.

## Araç verisi

Hız, şarj veya klima bilgisi tarayıcıdan okunamaz. Bunun için ücretli **Tesla Fleet API** ve kendi sunucusu gerekir.

## Kesin olmayanlar

**WebGPU**, **bildirimler** ve yerel ağ erişimi hakkındaki bilgiler çelişkilidir. Bunların kendi araçta denenmesi gerekir.

## Kaynaklar

- 30 Kasım 2026 araştırma özeti (bu sohbette kullanıcıya iletildi).
- Araçta sürümü görmek için önerilen sayfa: <https://how.box/tesla-browser>
- Araştırmanın uygulamaya işlenmiş hali: bu depodaki [`README.md`](../README.md) içindeki “Tesla tarayıcısında açma” bölümü.
