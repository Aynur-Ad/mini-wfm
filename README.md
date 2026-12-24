<p align="center">
  <img src="web/public/favicon.svg" width="72" height="72" alt="">
</p>

<h1 align="center">Ekipera</h1>

<p align="center">
  <strong>Saha ekipleri, vardiyalar ve iş emirleri için web uygulaması</strong><br>
  <a href="#kurulum">Kurulum</a> ·
  <a href="#günlük-kullanım">Günlük kullanım</a> ·
  <a href="#demo-verisi-ve-simülatör">Demo</a> ·
  <a href="#mimari">Mimari</a> ·
  <a href="#testler">Testler</a> ·
  <a href="#sorun-giderme">Sorun giderme</a>
</p>

Bir arıza kaydı geldiğinde planlayıcının üç soruya yanıt bulması gerekir. Hangi ekip müsait? Arızaya en yakın personel kim? Ekip aracında eksik olan malzeme hangi depodan alınabilir?

**Ekipera (Mini WFM)** vardiya, konum ve stok bilgilerini bir araya getirir. Planlayıcı işi uygun ekibe atar. İş tamamlandığında kullanılan malzemeler, saha fotoğrafları ve durum geçmişi aynı kayıttan incelenebilir.

| Amacınız | Başlangıç noktası |
| --- | --- |
| İlk kez çalıştırmak | [Docker ile kurulum](#kurulum) |
| Mevcut sistemi açmak | [Başlatma, durdurma ve güncelleme](#günlük-kullanım) |
| Özellikleri denemek | [Örnek veriler](#demo-verisi-ve-simülatör) ve [üç demo senaryosu](#demo-senaryoları) |
| Kod üzerinde çalışmak | [Yerel geliştirme](#yerel-geliştirme) ve [servis rehberleri](#mimari) |

## Kurulum

Komutlar **Windows PowerShell** içindir. Depoyu indirdikten sonra tüm komutları proje kökünde, `docker-compose.yaml` dosyasının bulunduğu dizinde çalıştırın.

**Gerekenler** · Git, Linux container modunda çalışan Docker Desktop ve Docker Compose v2, Node.js 24.x. Yerel geliştirme, testler ve simülatör için pnpm 11.25.0 kullanabilirsiniz. Docker imajları kendi bağımlılıklarını kurar.

<details>
<summary>Bilgisayarımda pnpm yoksa</summary>

Node.js kuruluysa aşağıdaki komutlarla pnpm'i kurup sürümünü kontrol edin. Yalnızca Docker ile çalıştıracaksanız bu adımı atlayabilirsiniz.

```powershell
npm install --global pnpm@11.25.0
pnpm --version
```

</details>

> [!TIP]
> Uygulama bilgisayarınızda daha önce çalıştıysa aynı klasörü ve Compose proje adını kullanın. Klasörü yeniden adlandırmadan [günlük kullanıma](#günlük-kullanım) geçin. Farklı bir proje adı boş bir veritabanı açabilir.

### 1. Depoyu indirin

```powershell
git clone https://github.com/Aynur-Ad/mini-wfm.git
cd mini-wfm
docker compose version
node --version
```

### 2. Ortam dosyalarını hazırlayın

Aşağıdaki komut mevcut `.env` dosyalarınızı korur ve yalnızca eksik olanları oluşturur.

```powershell
foreach ($app in 'api', 'workforce-service', 'notification-service', 'graph-service') {
    if (!(Test-Path "$app/.env")) {
        Copy-Item "$app/.env.example" "$app/.env"
    }
}
```

API için rastgele bir imza anahtarı üretin.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Üretilen değeri kopyalayın. Ardından şu dosyaları bir metin düzenleyicide açıp **mevcut satırları** güncelleyin. Aşağıdaki veritabanı ayarları depodaki yerel Compose kurulumu içindir.

| Dosya | Alan | Yazılacak değer |
| --- | --- | --- |
| `api/.env` | `JWT_SECRET` | Az önce ürettiğiniz değer |
| `workforce-service/.env` | `DB_USER` | `postgres` |
| `workforce-service/.env` | `DB_PASSWORD` | `mysecretpassword` |
| `workforce-service/.env` | `INITIAL_ADMIN_USERNAME` | `admin` veya seçtiğiniz kullanıcı adı |
| `workforce-service/.env` | `INITIAL_ADMIN_PASSWORD` | Kendi belirlediğiniz yönetici parolası |
| `notification-service/.env` | `DB_USER` / `DB_PASSWORD` | `postgres` / `mysecretpassword` |

Parola en az 8 karakter, en fazla 72 UTF-8 baytı olmalı ve yalnızca boşluklardan oluşmamalı. Diğer örnek değerler varsayılan yerel kurulumla uyumludur. Docker kendi ağındaki servis adreslerini otomatik ayarlar.

> [!IMPORTANT]
> Yönetici hesabı ilk veritabanı kurulumunda bir kez oluşturulur. Sonradan `.env` içindeki parolayı değiştirmek hesabı güncellemez. Gerçek `.env` dosyalarını Git'e eklemeyin. Örnek servis parolaları yalnızca yerel geliştirme içindir.

### 3. Dokuz servisi başlatın

Docker Desktop açık olmalı. Yerelde çalışan Vite ve NestJS süreçleri varsa önce durdurun.

```powershell
docker compose --profile full up -d --build --wait --wait-timeout 300
```

İlk açılışta Docker gerekli imajları indirir ve uygulamaları derler. Workforce ve bildirim servisleri bekleyen veritabanı değişikliklerini uygular. PostGIS eklentisi de bu sırada etkinleştirilir. Tabloları elle oluşturmanız gerekmez.

### 4. Kurulumu doğrulayın

```powershell
docker compose --profile full ps
Invoke-RestMethod http://localhost:5173/api/health
docker compose --profile full exec postgres psql -U postgres -d mini_wfm -c "SELECT PostGIS_Version();"
```

| Kontrol | Beklenen sonuç |
| --- | --- |
| Docker | Dokuz servis çalışıyor ve sağlık kontrolleri başarılı |
| Web üzerinden API | `status = ok`, `workforce = up`, `redis = up` |
| PostgreSQL | PostGIS sürümü dönüyor |

**[Ekipera'ya giriş yapın](http://localhost:5173/login)** ve ilk yönetici hesabınızı kullanın. Yeni kurulumda iş emri listesinin boş olması normaldir. Kendi kayıtlarınızı oluşturabilir veya [demo verilerini yükleyebilirsiniz](#demo-verisi-ve-simülatör).

## Günlük kullanım

| Ne yapmak istiyorsunuz? | Proje kökünde çalıştırın |
| --- | --- |
| Sistemi açmak | `docker compose --profile full up -d --wait` |
| Servisleri görmek | `docker compose --profile full ps` |
| Verileri koruyarak durdurmak | `docker compose --profile full stop` |
| Son API kayıtlarını görmek | `docker compose --profile full logs --tail=100 api` |

<details>
<summary><strong>Yeni kodu aldıktan sonra Docker'ı güncelleme</strong></summary>

Önce `git status` ile kaydedilmemiş değişikliklerinizi kontrol edin. Aşağıdaki örnek `main` dalının güncel sürümünü çalıştırır. Derleme başarılı olunca son komuta geçin.

```powershell
git switch main
git pull --ff-only origin main
docker compose --parallel 1 --profile full build
docker compose --profile full up -d --no-build --wait --wait-timeout 300
```

Güncelleme sonrasında tekrar demo verisi üretmeniz gerekmez.

</details>

### Adresler ve portlar

| Bileşen | Yerel adres veya port | Kullanım |
| --- | --- | --- |
| Web | [localhost:5173](http://localhost:5173) | Docker'da Nginx 8080, yerelde Vite |
| API | [Swagger](http://localhost:3000/docs) · [Sağlık](http://localhost:3000/api/health) | HTTP 3000, istekler `/api` altında |
| Workforce | `4001` | TCP, Docker ağı içinde |
| Bildirim | `4002` | TCP, Docker ağı içinde |
| Graf | `4003` | TCP, Docker ağı içinde |
| PostgreSQL / PostGIS | `localhost:5433` → `5432` | Veritabanı `mini_wfm` |
| Redis | `localhost:6379` | Önbellek |
| RabbitMQ | [Yönetim paneli](http://localhost:15672) · AMQP `5672` | Yerel hesap `mini_wfm` / `local_dev_only` |
| Neo4j | [Browser](http://localhost:7474) · Bolt `7687` | Yerel hesap `neo4j` / `local_graph_password` |

## Hesaplar ve roller

**Hesap** uygulamaya giriş yapan kişiyi, **personel** ise vardiyaya veya ekibe atanan saha çalışanını temsil eder. Personel kaydı açmak kullanıcı hesabı oluşturmaz.

| İşlem | ADMIN | PLANNER | VIEWER |
| --- | :---: | :---: | :---: |
| Ekipleri, vardiyaları, iş emirlerini ve raporları görüntüleme | ✓ | ✓ | ✓ |
| Vardiya planlama, rotasyon ve izin talebi oluşturma | ✓ | ✓ | — |
| İş emri açma, atama ve tamamlama | ✓ | ✓ | — |
| Stok hareketi, malzeme planlama ve tüketim | ✓ | ✓ | — |
| Ekip, personel, depo ve malzeme tanımlarını yönetme | ✓ | — | — |
| Hesap oluşturma, izin onayı ve reddi | ✓ | — | — |
| Devam eden iş emrini iptal etme | ✓ | — | — |

### Swagger üzerinden hesap oluşturma

1. [Swagger](http://localhost:3000/docs) içinde `POST /api/auth/login` işlemini açın. **Try it out** ile `username` ve `password` alanlarını doldurup **Execute** seçeneğine basın.
2. Yanıttaki `accessToken` değerini tırnaklar olmadan kopyalayın. **Authorize** alanına yapıştırıp onaylayın.
3. `GET /api/auth/me` ile rolünüzün `ADMIN` olduğunu doğrulayın.
4. `POST /api/accounts` ile aşağıdaki örneği kullanın. Parolayı göndermeden önce değiştirin. İkinci hesap için farklı bir kullanıcı adı ve `VIEWER` rolü seçin.

```json
{
  "username": "demo_planner",
  "password": "<kendi-parolanizi-yazin>",
  "role": "PLANNER"
}
```

`GET /api/accounts` ile hesapları kontrol edin. Rolleri karşılaştırmak için ayrı tarayıcı profilleri açın. Bildirimler uygulama içinde görünür. Hesaba erişim sorunlarında sistem yöneticisine başvurun.

## Demo verisi ve simülatör

### Mevcut kayıtları inceleme

Proje kökünde çalışan yerel PostgreSQL servisi için `node tools/demo-status.mjs`
komutunu kullanın. Bu komut salt okunur bir işlemle yalnızca sayıları ve katalog
sürümünü gösterir. Demo izni gerekmez. Sonuçlar silme onayı veya yedek değildir.
Bağlı yorum ve malzeme satırları iş emri silindiğinde kaybolabilir.
Ek dosya ve stok hareketleri silmeyi engelleyebilir.

### İstanbul saha senaryosu

Bu senaryoda 12 ekip, 60 personel ve 500 iş emri bulunur. Vardiyalar, izinler, malzemeler ve ekip bölgeleri aynı ekiplerle ilişkilidir. Kayıtlar yerel PostgreSQL veritabanında tutulur. Depoyu klonlamak bu kayıtları yüklemez.

Mevcut saha kurulumunda Docker servisleri çalışırken proje kökünde `node tools/field-check.mjs` ile raporları ve veri tutarlılığını kontrol edebilirsiniz. Komut salt okunurdur. Başlangıç sayıları, uygulamada yeni kayıtlar oluşturduğunuzda değişebilir. Yedekleme için [yerel yedekleme kılavuzunu](docs/yedekleme.md) izleyin.

`tools/field-*.mjs` araçları belirli bir yerel kurulum için hazırlanmıştır. Örneğin kadro aracı 16 numaralı ekip, bağlı araç deposu ve katalog sürümü 12 bekler. Bu ön koşulları sağlamak için mevcut verilerinizi silmeyin. Saha verileri zaten yüklüyse aşağıdaki örnek veri komutlarını atlayın.

### Boş geliştirme ortamı için örnek veriler

Demo komutları varsayılan olarak kapalıdır. Yalnızca örnek veriye
ayırdığınız yerel kurulumda `workforce-service/.env` dosyasına
`APP_ENV=development` ve `DEMO_SEED_ENABLED=true` yazın. Docker kullanıyorsanız değişikliği
`docker compose --profile full up -d --wait workforce-service` ile uygulayın.
Yerel hedefler `mini_wfm` veritabanı için Docker içinde `postgres:5432`,
bilgisayarda `localhost:5433` veya `127.0.0.1:5433` ile sınırlıdır.
Bu kontrol bağlantının arkasındaki verinin kaynağını doğrulamaz.
Gerçek verilerin bulunduğu bir ortamda etkinleştirmeyin.

Her iki komut da sıfırlama için `--reset --confirm-reset` gerektirir.
İş emri sıfırlaması uygun demo işlerini ve geçmişlerini, personel
sıfırlaması seçili demo sicillerinin özel demo notunu taşıyan vardiyalarını
siler ve yeniden üretir. Personel hesaplarını silmez. Konum güncellemesi
(`--relocate`) de aynı ortam kontrolünden geçer. İşiniz bittiğinde
`DEMO_SEED_ENABLED=false` yapıp servisi aynı komutla güncelleyin.

Boş bir demo ortamında aşağıdaki komutları sırayla çalıştırın. İlk komut örnek bir ekip, depolar, malzemeler ve iş emirleri oluşturur. İkincisi personel ve vardiyaları ekler. Son komut ana sayfadaki sayıları yeniler.

```powershell
docker compose --profile full exec workforce-service pnpm seed:demo --count 2000
docker compose --profile full exec workforce-service pnpm seed:staff --count 40 --weeks 4
docker compose --profile full exec workforce-service pnpm dashboard:refresh
```

[İş emirlerinde](http://localhost:5173/work-orders) `D47-` kodlarını, [haritada](http://localhost:5173/map) kümeleri ve [ana sayfada](http://localhost:5173/dashboard) güncel özeti kontrol edin.

> [!NOTE]
> `seed:demo` her çalıştırıldığında yeni işler ekler. Mevcut verileriniz yeterliyse bu adımı atlayın. Daha küçük bir deneme için `--count 20` kullanabilirsiniz. Örnek depolara stok girişini demo sırasında yapacaksınız.

### Canlı personel hareketi

Simülatör bilgisayarınızda çalışır ve Docker'daki API'ye istek gönderir. Önce aktif personel ve konumlu iş emirleri bulunduğundan emin olun.

```powershell
pnpm --dir tools/simulator install --frozen-lockfile
if (!(Test-Path tools/simulator/.env)) {
    Copy-Item tools/simulator/.env.example tools/simulator/.env
}
```

`tools/simulator/.env` içinde `SIM_API_URL=http://localhost:3000/api` değerini koruyun. `SIM_ADMIN_USERNAME` ve `SIM_ADMIN_PASSWORD` alanlarına giriş yapabildiğiniz yönetici hesabını yazın. Ardından ayrı bir terminalde başlatın.

```powershell
pnpm --dir tools/simulator simulate --count 10 --interval 10
```

Haritada canlı personel katmanını açın. Simülatör 10 personel için 10 saniye arayla konum gönderir. İki güncelleme izledikten sonra terminalde **Ctrl+C** ile durdurabilirsiniz.

## Demo senaryoları

Aşağıdaki başlıkları açarak her aşamayı ayrı ayrı deneyebilirsiniz. Üçüncü aşamanın stok tablosu ve mentor değerlendirme formu [sunum rehberinde](docs/mwfm-72-73-demo.md) yer alıyor.

<details>
<summary><strong>01 · Ekip ve personel</strong> — Üyelik ve silme kuralları · MWFM-21</summary>

1. Yönetici olarak [Ekipler](http://localhost:5173/teams) sayfasında **Deneme Ekibi** oluşturun. Bu geçici ekibe iş emri atamayın. İş emri geçmişi olan ekipler silinemez.
2. [Personel](http://localhost:5173/workforce-users) sayfasında aktif ve ekipsiz bir personel oluşturun.
3. Ekip detayında **Üye Ekle** ile personeli sicil numarasından bulup ekleyin. İlk listede yalnızca aktif ve ekipsiz adaylar görünür.
4. Üyesi olan ekibi silmeyi deneyin. Sistem önce üyeleri çıkarmanızı istemelidir.
5. Personeli ekipten çıkarın ve ekibi silin. Personelin ekipsiz olarak listede kaldığını doğrulayın.

</details>

<details>
<summary><strong>02 · Vardiyadan tamamlanan işe</strong> — Roller, bildirim ve rapor · MWFM-45</summary>

1. Yönetici olarak planner ve viewer hesaplarını açın. En az bir aktif üyesi olan bir ekip seçin.
2. Planner hesabıyla [vardiya planına](http://localhost:5173/shifts) gidin. Ekibe toplu vardiya verin. Aynı saatlerde tekrar atama deneyerek çakışmayı gösterin.
3. Boş bir tarih aralığında rotasyonu önizleyip kaydedin. Bir personelin puantajında toplam süreyi kontrol edin.
4. Bir iş emri açıp ekibe atayın. Swagger’da `GET /api/notifications` çağrısına ekipteki bir personelin `workforceUserId` değerini verin. `workOrderAssigned` bildirimini bulun. İşi başlatıp gerekli kapanış alanlarını doldurun ve tamamlayın.
5. İş emri geçmişinde `OPEN → ASSIGNED → IN_PROGRESS → COMPLETED` sırasını izleyin. [Raporlarda](http://localhost:5173/reports) ilgili tarih aralığını seçin.
6. Viewer ile giriş yapıp iş emrini okuyabildiğinizi ve düzenleme işleminin kapalı olduğunu gösterin.
7. [İstek takibi](#servisler-arası-istek-takibi) adımıyla aynı isteği iki servisin loglarında bulun.

</details>

<details>
<summary><strong>03 · Haritadan stok tüketimine</strong> — Konum, izin, graf ve kesinti · MWFM-73</summary>

1. Ana sayfadaki açık iş sayısını kaydedin. Haritada filtreleri ve kümeleri gösterin. Yeni bir iş emrine adres arayarak konum verin. Aynı adresi yeniden arayıp önbelleği doğrulayın.
2. İki ekibin bölgelerini kısmen çakıştırın. Simülatörü açın, yakındaki personeli gösterin ve iş emrine bir yorumla fotoğraf ekleyin.
3. Planner ile vardiyalı bir güne izin isteyin. Yönetici bildiriminden talebi açın. Çakışmayı gösterin, vardiyayı taşıyın ve izni onaylayın. İzinli güne vardiya atanamadığını kontrol edin.
4. Bir kit tanımlayın. Bileşenlerini merkez depoya alın. Araca bağlı ekibe iş atayın. Araçta eksik stok varken **Nereden?** önerisini ve muadili gösterin.
5. Eksik bileşenleri araca aktarın. Kiti kullanın ve stok hareketlerini inceleyin. Örneğin bir `KIT-FBR` için 8 adet `KNK-01`, 2 adet `EK-01` ve 50 metre `FBR-01` tüketilir.
6. Neo4j Browser'da ilişkileri gösterin. [Geçici ortamda](#temiz-kurulum-kontrolü) grafın yeniden kurulmasını ve kesinti davranışını doğrulayın. Ana sayfaya dönüp sayıları karşılaştırın.

[Adım adım sunum planı, stok tablosu ve mentor inceleme formu](docs/mwfm-72-73-demo.md)

</details>

## Mimari

Tarayıcı yalnızca HTTP API ile konuşur. API isteği doğrular ve ilgili servise TCP üzerinden iletir. Örneğin bir atama sırasında Workforce iş emrini PostgreSQL'e kaydeder. Bildirim servisi atama olayını RabbitMQ üzerinden alır. Böylece bildirim işlenirken kullanıcı işine devam edebilir.

```mermaid
flowchart TB
    UI[Web] -->|HTTP| API[API]
    API -->|TCP| W[Workforce]
    API -->|TCP| N[Bildirim]
    API -->|TCP| G[Graf]
    W --> PG[(PostgreSQL / PostGIS)]
    N --> PG
    W --> Q[RabbitMQ]
    Q -->|İş emri ve izin| N
    Q -->|Envanter| G
    G --> DB[(Neo4j)]
    API --> R[(Redis)]
    W --> R
```

| Servis rehberi | Sorumluluk |
| --- | --- |
| [Web](web/README.md) | React, TypeScript, Ant Design ve Leaflet ile masaüstü ve mobil tarayıcı deneyimi |
| [API](api/README.md) | NestJS, Swagger, istek doğrulama, JWT ve rol kontrolleri |
| [Workforce](workforce-service/README.md) | Ekip, vardiya, izin, iş emri, stok ve PostGIS konum sorguları |
| [Bildirim](notification-service/README.md) | İş emri ve hesap bildirimleri, tekrar gelen olayların kontrolü |
| [Graf](graph-service/README.md) | Kit bileşenleri, muadiller, etkilenen işler ve malzeme kaynakları |

### Graf modeli ve yeniden oluşturma

PostgreSQL envanterin ana kaynağıdır. Graf servisi `inventory_events` kuyruğundan aldığı değişiklikleri Neo4j'ye yansıtır. Örneğin bir kitin hangi bileşenlerden oluştuğunu `CONTAINS`, eksik bir parçanın hangi depoda bulunduğunu `HOLDS` ilişkisi gösterir.

```mermaid
flowchart LR
    T[Team] -->|USES| V[Warehouse]
    D[Warehouse] -->|SHIPS_TO| V
    D -->|HOLDS| M[Material]
    O[WorkOrder] -->|NEEDS| K[Material]
    K -->|CONTAINS| M
    M -->|CAN_BE_REPLACED_BY| A[Material]
```

[Neo4j Browser](http://localhost:7474) içinde demo kitinin iki seviyeli bileşenlerini görmek için aşağıdaki sorguyu çalıştırın.

```cypher
MATCH p = (k:Material {code: 'KIT-FBR'})-[:CONTAINS*1..2]->(m:Material)
RETURN p
LIMIT 50
```

<details>
<summary><strong>Grafı PostgreSQL verilerinden yeniden oluşturma</strong></summary>

> [!WARNING]
> `graph:rebuild` hedef Neo4j veritabanındaki **tüm düğüm ve ilişkileri silerek** grafı yeniden kurar. Yalnızca Ekipera'ya ayrılmış bir veritabanında kullanın. Deneme için [geçici ortamı](#temiz-kurulum-kontrolü) tercih edin.

Workforce ve graf servisleri çalışırken kurulumunuza uygun tek komutu seçin.

| Ortam | Komut |
| --- | --- |
| Docker | `docker compose --profile full exec graph-service pnpm graph:rebuild` |
| Yerel servisler | `pnpm --dir graph-service graph:rebuild` |

İşlemden sonra aynı Cypher sorgusunu tekrarlayın. `ProjectionVersion` düğümleri son uygulanan olay sürümlerini tutar.

</details>

### Redis anahtarları

| Anahtar | Geçerlilik süresi | İçerik |
| --- | --- | --- |
| `mwfm:geo:geocode:<sorgu>` | Sonuç varsa 30 gün, boşsa 1 gün | Normalize edilmiş adresin arama sonuçları |
| `mwfm:dashboard:summary` | 600 saniye | Normalde 5 dakikada bir yenilenen ana sayfa özeti |

Sağlık kontrolü `mwfm:health:probe` için yalnızca okuma yapar. Redis bağlantısı kesildiğinde API özeti kaynaktan hesaplar ve adres aramasında doğrudan sağlayıcıya gider.

<details>
<summary>Adres önbelleğini doğrulama</summary>

Swagger'da giriş yaptıktan sonra `GET /api/geo/geocode` çağrısında `q` alanına daha önce aranmamış bir Türkiye adresi yazın. İlk yanıtta `source` alanı `provider`, aynı sorgunun ikinci yanıtında `cache` olmalıdır. Örneğin `Taksim İstanbul` araması için kalan süreyi saniye cinsinden görebilirsiniz.

```powershell
docker compose exec redis redis-cli TTL "mwfm:geo:geocode:taksim istanbul"
docker compose exec redis redis-cli TTL "mwfm:dashboard:summary"
```

Arama baştaki ve sondaki boşlukları temizler, tekrarlanan boşlukları birleştirir ve Türkçe küçük harfe çevirir. Nominatim'e yalnızca kullanıcının başlattığı aramalar gönderilir. Sağlayıcı hataları önbelleğe yazılmaz. [Nominatim kullanım politikası](https://operations.osmfoundation.org/policies/nominatim/)

</details>

### Zamanlanmış işler

| Görev | Varsayılan çalışma zamanı | Ayar |
| --- | --- | --- |
| Geciken iş emirlerini tarama | 15 dakikada bir, UTC | `OVERDUE_CHECK_CRON` |
| Ana sayfa özetini yenileme | 5 dakikada bir | `DASHBOARD_SUMMARY_CRON` |
| Süresi geçen bekleyen izinleri işleme | Her gece 00.05, İstanbul | `LEAVE_EXPIRY_CRON` |
| 90 günden eski okunmuş bildirimleri silme | Her gece 03.00, İstanbul | `PURGE_NOTIFICATIONS_CRON` |
| Bekleyen bildirimleri tekrar gönderme | 5 saniyede bir | `@Interval(5000)` |

### Kalıcı veriler ve dosya ekleri

| Docker volume | Saklanan veri |
| --- | --- |
| `postgres_data` | Uygulama kayıtları ve eklerin dosya bilgileri |
| `work_order_attachments` | İş emri eklerinin içeriği, `/data/attachments` |
| `neo4j_data` | Graf verileri, `/data` |
| `rabbitmq_data` | RabbitMQ verileri |

> [!WARNING]
> `docker compose --profile full down -v` kalıcı verileri silebilir. Günlük kullanımda `docker compose --profile full stop` yeterlidir.

<details>
<summary>Yerelde yüklenmiş dosyaları Docker'a taşıma</summary>

Yerel Workforce servisinde `ATTACHMENT_DIRECTORY` varsayılan olarak `./uploads/work-orders` dizinidir. Aynı PostgreSQL veritabanını kullansanız bile dosyaların kendisi Docker'a otomatik taşınmaz.

Tam sistemi başlattıktan sonra proje kökünden `node tools/import-attachments.mjs` çalıştırın. Özel bir dizin kullanıyorsanız tam yolunu tırnak içinde ilk argüman olarak verin. Araç UUID adlı dosyaları kopyalar, aynı içeriği atlar ve farklı içerikle karşılaştığında durur. Eski bir eki indirerek doğrulayın. Docker'daki yeni ekler yerel klasöre otomatik dönmez.

</details>

## Yerel geliştirme

| Çalışma biçimi | Docker'da çalışanlar | Yerelde çalışanlar |
| --- | --- | --- |
| `full` | Dokuz servis | İsteğe bağlı simülatör |
| `backend` | Altyapı ve dört backend uygulaması | Web |
| Profilsiz | PostgreSQL, RabbitMQ, Redis, Neo4j | Dört backend uygulaması ve web |

**Bağımlılık kurulumu** · Yerel geliştirme veya test için proje kökünde bir kez çalıştırın. Her uygulamanın kendi kilit dosyası vardır.

```powershell
foreach ($app in 'api', 'workforce-service', 'notification-service', 'graph-service', 'web') {
    pnpm --dir $app install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw "$app kurulumu başarısız" }
}
```

<details>
<summary><strong>Yalnızca web arayüzünü yerelde çalıştırma</strong></summary>

```powershell
docker compose --profile full stop web
docker compose --profile backend up -d --build --wait
pnpm --dir web dev
```

Vite, `/api` isteklerini `http://localhost:3000` adresine iletir. API portunu değiştirirseniz `web/vite.config.ts` içindeki proxy hedefini de güncelleyin.

</details>

<details>
<summary><strong>Altyapıyı Docker'da, uygulamaları yerelde çalıştırma</strong></summary>

Docker'da çalışan uygulamaları durdurun. Aynı servisleri iki kez açmak port çakışmasına ve zamanlanmış işlerin birden çok kez çalışmasına yol açabilir.

```powershell
docker compose --profile full stop web api workforce-service notification-service graph-service
docker compose up -d --wait postgres redis rabbitmq neo4j
```

[Kurulum](#kurulum) sırasında hazırladığınız `.env` dosyalarında yerel adresleri koruyun. PostgreSQL için `localhost:5433`, RabbitMQ için `amqp://mini_wfm:local_dev_only@127.0.0.1:5672`, Redis için `redis://127.0.0.1:6379` ve Neo4j için `http://localhost:7474` kullanılır.

Her satırı **ayrı bir terminalde** başlatın. İlk üç servisin hazır olmasını bekleyip API'yi ve web'i açın.

| Terminal | Komut |
| --- | --- |
| 1 | `pnpm --dir workforce-service start:dev` |
| 2 | `pnpm --dir notification-service start:dev` |
| 3 | `pnpm --dir graph-service start:dev` |
| 4 | `pnpm --dir api start:dev` |
| 5 | `pnpm --dir web dev` |

Yalnızca boş geliştirme ortamında örnek veri gerekirse `pnpm --dir workforce-service seed:demo` ve ardından `pnpm --dir workforce-service seed:staff` komutlarını kullanın. Tam Docker kurulumuna dönerken bu terminallerdeki süreçleri Ctrl+C ile durdurun.

</details>

## Testler

Önce [uygulama bağımlılıklarını](#yerel-geliştirme) kurun. Aşağıdaki komutlar proje kökünde çalışır. Bir uygulama hata verirse ilgili komut o aşamada durur.

| Komut | Neyi kontrol eder? |
| --- | --- |
| `pnpm test` | Beş uygulamanın birim ve arayüz testleri |
| `pnpm run lint` | Kod kuralları |
| `pnpm run build` | Beş uygulamanın derlenmesi |
| `pnpm test:int` | Docker üzerinde geçici PostgreSQL/PostGIS ve Neo4j ile entegrasyon testleri |
| `pnpm --dir tools/simulator test` | [Simülatör](#canlı-personel-hareketi) bağımlılıkları kurulduktan sonra konum ve API davranışı |

Tek bir uygulama için örneğin `pnpm --dir web test` veya `pnpm --dir workforce-service test:int` kullanın. Entegrasyon testleri geçici veritabanları açar. İlk çalıştırmada Docker imajlarının indirilmesi zaman alabilir.

### Temiz kurulum kontrolü

```powershell
node tools/docker-smoke.mjs
```

Bu test ayrı bir Compose projesi oluşturur. Node.js 24, `!reset` destekleyen Docker Compose ve kurulumdaki yerel ayarlar gerekir. Docker belleği sınırlıysa önce mevcut sistemi durdurun.

1. Boş volume'lerle dokuz servisi başlatır. PostGIS'i, tabloları, web giriş sayfasını ve API oturumunu kontrol eder.
2. Demo verisi üretir. Container'ları yeniden oluşturup iş kayıtlarını, grafı ve bir deneme dosyasını doğrular.
3. Yalnızca geçici grafı boşaltıp yeniden kurar. Redis ve Neo4j dururken ekip ve özet sorgularının çalışmasını, graf sorgusunun `503` vermesini bekler.
4. Servislerin geri dönüşünü kontrol eder ve geçici projenin container ve volume'lerini kaldırır.

Gerçek dosya yükleme, tarayıcıdaki kullanıcı akışları ve mentor değerlendirmesi için [demo kontrol listesini](docs/mwfm-72-73-demo.md) ayrıca uygulayın.

## Sorun giderme

| Belirti | İlk kontrol |
| --- | --- |
| Yalnızca dört servis görünüyor | `docker compose --profile full ps -a` ile kontrol edin. Profilsiz çalıştırma yalnızca altyapıyı açar. |
| Paket indirirken zaman aşımı | `docker compose --parallel 1 --profile full build` ile sırayla derleyin. Başarılı olunca `docker compose --profile full up -d --no-build --wait` çalıştırın. |
| Veritabanı bağlantısı kurulamıyor | İki serviste `DB_USER`, `DB_PASSWORD` ve `DB_NAME` değerlerini mevcut PostgreSQL kurulumuyla karşılaştırın. |
| Eski kayıtlar görünmüyor | `docker compose ls -a` ile önceki proje adını bulun. Yeni veri üretmeden önce doğru klasörü ve volume'leri kontrol edin. |
| `401` veya `403` | Oturumu yenileyin. Swagger'da geçerli tokenı ve işlem için gereken rolü kontrol edin. |
| `409` | Ekrandaki iş kuralı mesajını okuyun. Güncel olmayan iş emrini yeniden açın veya çakışan vardiyayı düzeltin. |
| `503` | Hata veren işlemin bağlı olduğu servisi inceleyin. Adres araması için interneti ve Nominatim'i, malzeme ağı için Neo4j'yi kontrol edin. |
| Redis `down` görünüyor | `docker compose ps redis` ile durumu kontrol edin. Önbellek kapalıyken temel işlemler devam eder. |
| Entegrasyon testi başlamıyor | Docker Desktop'ın Linux container modunda açık olduğunu `docker info` ile kontrol edin. |

### Servisler arası istek takibi

Aynı isteği API ve Workforce loglarında bulmak için her çağrıya farklı bir kimlik verin.

```powershell
$traceId = [guid]::NewGuid().ToString()
Invoke-RestMethod http://localhost:3000/api/health -Headers @{ 'X-Correlation-Id' = $traceId }
docker compose --profile full logs --since 2m api workforce-service | Select-String -SimpleMatch $traceId
```

API'deki HTTP isteği ve Workforce içindeki `ping` çağrısı aynı `correlationId` değerini taşımalıdır.

### Bildirimlerin yeniden gönderilmesi

İş emri ve izin olayları ana işlemle birlikte `workforce.notification_outbox` tablosuna kaydedilir. İşlem tamamlandıktan sonra Workforce olayı RabbitMQ'ya gönderir. Bekleyen kayıtları görmek için aşağıdaki sorguyu kullanın.

```powershell
docker compose --profile full exec postgres psql -U postgres -d mini_wfm -c "SELECT topic, count(*) AS pending, min(created_at) AS oldest, max(attempts) AS attempts FROM workforce.notification_outbox GROUP BY topic"
docker compose --profile full logs --tail=100 workforce-service notification-service rabbitmq
```

<details>
<summary>Kuyruk büyüyorsa ne kontrol edilmeli?</summary>

- [RabbitMQ panelinde](http://localhost:15672) `work_order_events` kuyruğuna, tüketici sayısına ve iki servisteki `RABBITMQ_QUEUE` ayarına bakın. Envanter grafı ayrı bir kuyruk kullanır.
- Gönderim başarısızsa bekleme süresi 5 saniyeden başlayarak ikiye katlanır ve 300 saniyeyi geçmez. Her tur en fazla 50 kayıt işler ve ilk başarısız gönderimde durur.
- Çalışan kapanırsa 30 saniyelik kilit süresi dolunca başka bir çalışan kaydı alabilir. Broker onayıyla bekleyen kayıt silinir. Tüketici aynı `eventId` için `processed_event` kaydıyla mükerrer işlemeyi önler. Teslim sırası garanti edilmez.
- Kayıt beklerken ilgili migration geri alınamaz. Loglarda `eventId` ve `correlationId` değerlerini izleyin.

</details>

## Tasarım kararları ve bilinen sınırlamalar

İkinci proje planından sonra iki karar değişti. Web uygulaması artık erişim tokenını `localStorage` yerine bellekte tutuyor. Workforce da iletilemeyen bildirimleri daha sonra yeniden göndermek üzere PostgreSQL’e kaydediyor.

| Konu | Uygulamadaki karşılığı |
| --- | --- |
| Oturum · B16, F7 | Erişim tokenı 15 dakika geçerlidir ve bellekte tutulur. HttpOnly çereziyle yenilenen oturum 8 saat, **Beni hatırla** ile 30 gün sürer. Rol değişiklikleri mevcut tokena hemen yansımaz. |
| Olay teslimi · B23 | RabbitMQ kesintisi tamamlanmış işlemi geri almaz. Kalıcı kuyruk sonradan eklenmiştir. Olay veritabanına yazılamazsa ana işlem de geri alınır. |
| Saat ve takvim · B25 | Çalışma süresi hesapları sabit UTC+3 kullanır. Yaz saati değişimi uygulanmaz. Resmî tatil verileri 2026 ve 2027 yıllarıyla sınırlıdır. |
| Ekip filtresi · MWFM-29 | Vardiya filtresi kişinin güncel ekibine bakar. Geçmiş üyelik bilgisi saklanmaz. |
| Atama ve üyelik | Pasif veya aktif üyesi olmayan ekibe yeni iş atanamaz. Ekibi pasife almak mevcut işi otomatik kapatmaz. Açık işi olan ekibin son aktif personeli çıkarılamaz, silinemez veya pasife alınamaz. |
| Rotasyon | Planlayıcı her adımda uygun bir seçim yapar. Tüm dönem için en iyi dağılımı garanti etmez. |
| Önbellek · B30 | Redis geçici verileri tutar. Ana sayfa özeti normalde 5 dakika geriden gelebilir. Yenileme aksarsa süre 10 dakikalık TTL'ye kadar uzayabilir. |
| Adres arama · B32 | Nominatim sınırı her API kopyasında ayrı uygulanır. Birden fazla kopya ortak hız sınırı paylaşmaz. |
| Konum · B33 | Yalnız son konum saklanır. Geçmiş güzergâh gösterilemez. |
| Zamanlama · B34 | Cron işleri tek servis kopyası varsayar. Birden çok kopya için koordinasyon gerekir. |
| Ekler · B36 | Dosyalar servisler arasında TCP ile aktarılır. Her dosya en fazla 5 MB olabilir. |
| Graf · B42, B44 | Graf birkaç saniye gecikebilir. Eklentisiz yol araması küçük ağlar için tasarlanmıştır. |

<p align="center"><a href="#kurulum">Kuruluma dön</a> · <a href="docs/mwfm-72-73-demo.md">Demo kontrol listesini aç</a></p>
