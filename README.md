# Mini WFM

Ekipera (Mini WFM), saha ekiplerinin vardiyalarını, izinlerini, iş emirlerini ve malzeme hareketlerini web üzerinden yönetir. Harita, raporlar ve uygulama içi bildirimler günlük takibi destekler.

[Web](web/README.md) · [API](api/README.md) · [Workforce](workforce-service/README.md) · [Bildirimler](notification-service/README.md) · [Graf](graph-service/README.md)

[MWFM-72 ve MWFM-73 demo akışı](docs/mwfm-72-73-demo.md) · [Temiz kurulum kontrolü](#temiz-kurulum-kontrolü)

**Hızlı başlangıç.** İlk kullanımda [ortam dosyalarını ve yönetici hesabını](#kurulum) hazırlayın. Daha önce kurduysanız aynı proje dizininde çalışın. Başka bir Compose proje adı yepyeni bir veritabanı açabilir.

```powershell
docker compose --profile full up -d --build --wait --wait-timeout 300
```

[Web](http://localhost:5173) · [Swagger](http://localhost:3000/docs) · [API durumu](http://localhost:3000/api/health) · [Neo4j Browser](http://localhost:7474)

## Mimari

| Bileşen | Görevi |
| --- | --- |
| `web` | React, TypeScript, Vite ve Ant Design arayüzü; API'ye HTTP ile bağlanır. |
| `api` | NestJS HTTP API; doğrulama, JWT, rol kontrolü ve Swagger. Servislere TCP ile bağlanır, veritabanına erişmez. |
| `workforce-service` | İş kurallarını uygular; TypeORM ile PostgreSQL'in `workforce` şemasına erişir. İş emri ve izin bildirimlerini kalıcı kuyruğa yazar. Envanter değişikliklerini ayrı olaylarla yayınlar. |
| `notification-service` | RabbitMQ olaylarından bildirim oluşturur; `notification` şemasına yazar ve API'ye TCP üzerinden okuma sağlar. HTTP portu açmaz. |
| `graph-service` | Envanter olaylarıyla Neo4j grafını günceller. Malzeme bileşeni, etki ve kaynak sorgularını yanıtlar. |
| Neo4j | Malzeme ve depo ilişkilerini graf olarak saklar. |
| PostgreSQL / PostGIS | Uygulama verilerini ve iş emri konumlarını saklar. |
| RabbitMQ | İş emri ve izin olaylarını bildirim servisine, envanter olaylarını graf servisine iletir. |
| Redis | Adres arama sonuçlarını süreli önbellekte tutar; erişilemediğinde uygulamalar önbelleksiz devam eder. |

## Gereksinimler

- Node.js 24.x
- pnpm 11 veya üzeri; yerel kurulum pnpm 12.10.1 ile doğrulanmıştır.
- Git
- Docker Desktop ve Docker Compose; Docker Desktop Linux container modunda açık olmalıdır.
- Web arayüzü ve Swagger için tarayıcı

Nest CLI uygulamaların bağımlılıklarında bulunur; global kurulum gerekmez. Aşağıdaki komutlar **Windows PowerShell** içindir ve aksi belirtilmedikçe **proje kökünde** çalıştırılır.

## Kurulum

### 1. Depoyu indirin

```powershell
git clone https://github.com/Aynur-Ad/mini-wfm.git
cd mini-wfm
```

### 2. Ortam dosyalarını hazırlayın

Aşağıdaki komutlar yalnızca eksik `.env` dosyalarını oluşturur:

```powershell
if (!(Test-Path api/.env)) { Copy-Item api/.env.example api/.env }
if (!(Test-Path workforce-service/.env)) { Copy-Item workforce-service/.env.example workforce-service/.env }
if (!(Test-Path graph-service/.env)) { Copy-Item graph-service/.env.example graph-service/.env }
if (!(Test-Path notification-service/.env)) { Copy-Item notification-service/.env.example notification-service/.env }
```

`workforce-service/.env` ve `notification-service/.env` içindeki veritabanı ayarlarını Compose ile eşleştirin. Depodaki yerel geliştirme varsayılanları:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=5433
DB_USER=postgres
DB_PASSWORD=mysecretpassword
DB_NAME=mini_wfm
```

İki servis aynı veritabanında ayrı şemaları kullanır. Compose kullanıcı/şifresini değiştirdiyseniz iki `.env` dosyasını da güncelleyin. Gerçek `.env` dosyaları Git'e eklenmez.

RabbitMQ ayarları iki serviste aynı olmalıdır:

```dotenv
RABBITMQ_URL=amqp://mini_wfm:local_dev_only@127.0.0.1:5672
RABBITMQ_QUEUE=work_order_events
```

Compose, backend container’larına ağ içi PostgreSQL, RabbitMQ ve ilgili uygulamalar için Redis adreslerini verir. Yukarıdaki bağlantı adresleri yerel geliştirme içindir. Workforce-service'te `EVENT_PUBLISH_TIMEOUT_MS` varsayılanı `1500` milisaniyedir.

API'nin servis bağlantıları:

```dotenv
PORT=3000
WORKFORCE_HOST=127.0.0.1
WORKFORCE_PORT=4001
NOTIFICATION_HOST=127.0.0.1
NOTIFICATION_PORT=4002
GRAPH_HOST=127.0.0.1
GRAPH_PORT=4003
```

API'de ayrıca en az 32 karakterlik `JWT_SECRET` gerekir. Bir anahtar üretin ve çıkan değeri yalnızca `api/.env` içindeki `JWT_SECRET` alanına yazın:

```powershell
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
```

Redis için `api` ve `workforce-service` uygulamalarının varsayılan adresi `redis://127.0.0.1:6379` olur. Mevcut `.env` dosyalarına yeni alan eklemek zorunlu değildir. Adresi açıkça belirtmek veya değiştirmek isterseniz iki dosyada da şu ayarı kullanın:

```dotenv
REDIS_URL=redis://127.0.0.1:6379
```

API'nin varsayılan adres arama ayarları:

```dotenv
NOMINATIM_URL=https://nominatim.openstreetmap.org/search
NOMINATIM_USER_AGENT=Ekipera-MiniWFM/1.0 (internship project)
```

Bu iki ayar yalnızca `api/.env` içindir ve varsayılanları kullanılacaksa eklenmeleri gerekmez. Compose, API ve workforce-service container'larında `REDIS_URL=redis://redis:6379` değerini verir. Notification-service için Redis ayarı gerekmez.

Uygulamalar açılışta ortam değişkenlerini doğrular; zorunlu ayarlar eksik veya hatalıysa başlamaz.

### 3. İlk yönetici hesabını ayarlayın

İlk çalıştırmadan önce `workforce-service/.env` içindeki şu alanları doldurun:

```dotenv
INITIAL_ADMIN_USERNAME=admin
INITIAL_ADMIN_PASSWORD=
```

Şifreyi kendiniz belirleyin: en az 8 karakter, en fazla 72 UTF-8 byte olmalı ve yalnızca boşluklardan oluşmamalıdır. Hazır bir yönetici şifresi yoktur.

İlk yönetici seed migration'ıyla bir kez oluşturulur. Sonradan `.env` içindeki şifreyi değiştirmek mevcut hesabın şifresini değiştirmez. Kullanıcı adları küçük harfle saklanır.

## Uygulamaları çalıştırma

### Web dahil Docker kurulumu

| Seçim | Çalışan servisler | Başlatma |
| --- | --- | --- |
| Altyapı | PostgreSQL/PostGIS, Redis, RabbitMQ, Neo4j | `docker compose up -d --wait` |
| Backend | Altyapı, API, workforce, bildirim ve graf | `docker compose --profile backend up -d --build --wait` |
| Tam sistem | Backend ve Nginx üzerinden web, toplam dokuz servis | `docker compose --profile full up -d --build --wait --wait-timeout 300` |

Önce yerel NestJS ve Vite süreçlerini durdurun. Çift çalışan görevler aynı kayıtları işleyebilir. Web ve API için 5173 ve 3000 portları boş olmalı. Profili değiştirmek çalışan diğer servisleri otomatik durdurmaz. Yalnız web'i yerelde geliştirmek için `docker compose --profile full stop web` kullanın.

```powershell
docker compose --profile full config --quiet
docker compose --profile full ps
docker compose --profile full exec postgres psql -U postgres -d mini_wfm -c "SELECT PostGIS_Version();"
Invoke-RestMethod http://localhost:5173/api/health
```

Neo4j ve RabbitMQ hazır olunca graf servisi açılır. Workforce ve bildirim servisleri kendi migration dosyalarını çalıştırır. PostGIS eklentisini workforce migration'ı etkinleştirir. API bu iki servisi, web de API'yi bekler. Web, derlenmiş dosyaları sunar ve `/api/` isteklerini Docker ağındaki API'ye iletir.

#### Kalıcı veriler ve iş emri ekleri

| Volume | İçerik |
| --- | --- |
| `postgres_data` | Uygulama kayıtları ve eklerin veritabanı bilgileri |
| `work_order_attachments` | Workforce içinde `/data/attachments` altındaki dosyalar |
| `neo4j_data` | Neo4j içinde `/data` altındaki graf |
| `rabbitmq_data` | RabbitMQ verileri |

Yerelde `workforce-service/.env` içindeki `ATTACHMENT_DIRECTORY` varsayılanı `./uploads/work-orders` olur. Dosyalar PostgreSQL'e gömülmez. Yerelden Docker'a ilk geçişte eski ekler varsa sistem açıldıktan sonra aynı Compose projesinde `node tools/import-attachments.mjs` çalıştırın. Özel dizin kullandıysanız yolu ilk argüman olarak verin. Araç yalnız UUID adlı dosyaları kopyalar. Kaynak dosyaları korur, aynı içerikleri atlar ve çakışmada durur. Eski bir eki indirip kontrol edin. Docker'da sonradan eklenen dosyalar yerel dizine kendiliğinden dönmez.

### Temiz kurulum kontrolü

```powershell
node tools/docker-smoke.mjs
```

Node 24, Docker Desktop, `!reset` destekli Compose ve yukarıdaki yerel örnek ayarları gerekir. Bu test ek bir sistem başlatır. Bellek kısıtlıysa önce mevcut sistemi `docker compose --profile full stop` ile durdurup testten sonra aynı dizinde tekrar açın.

Her çalışmada benzersiz bir Compose projesi, yayımlanmayan portlar ve ayrı volume'ler kullanılır. Test PostGIS ve tabloları denetler, oturum açar, web üzerinden API'yi sınar, örnek veri üretir ve container'ları yeniden oluşturur. PostgreSQL kayıtları, dosya ve graf kalıcılığını kontrol eder. Yalnız test grafını boşaltarak geri kurar. Redis ve Neo4j durduğunda ekip ve özet okumaları sürmeli, graf sorgusu 503 dönmelidir. Test sonunda yalnız oluşturduğu projenin container ve volume'lerini kaldırır. Ana proje için `down -v` kullanmayın.

### Docker ile backend

Ortam dosyalarını hazırladıktan sonra proje kökünde çalıştırın:

```powershell
docker compose --profile backend up --build -d --wait
```

Bu komut PostGIS destekli PostgreSQL, RabbitMQ, Redis, Neo4j ve dört backend uygulamasını başlatır. Servisler açılırken bekleyen migration'lar otomatik uygulanır. Swagger'a `http://localhost:3000/docs` adresinden erişebilirsiniz.

Web arayüzü ayrı çalışır. Başka bir terminalde şu komutları çalıştırın.

```powershell
pnpm --dir web install --frozen-lockfile
pnpm --dir web dev
```

### Yerelde geliştirme

Backend Docker'da çalışıyorsa önce uygulama container'larını durdurun:

```powershell
docker compose --profile full stop web api workforce-service notification-service graph-service
```

Altyapıyı başlatıp yerelde çalıştıracağınız uygulamaların bağımlılıklarını kurun:

```powershell
docker compose up -d --wait postgres rabbitmq redis neo4j
pnpm --dir api install --frozen-lockfile
pnpm --dir workforce-service install --frozen-lockfile
pnpm --dir notification-service install --frozen-lockfile
pnpm --dir graph-service install --frozen-lockfile
pnpm --dir web install --frozen-lockfile
```

Her yerel uygulamayı proje kökünden ayrı bir terminalde başlatın. Backend Docker'da çalışıyorsa web için yalnızca web kurulum ve çalıştırma komutları yeterlidir.

| Terminal | Komut |
| --- | --- |
| Workforce service | `pnpm --dir workforce-service start:dev` |
| Notification service | `pnpm --dir notification-service start:dev` |
| Graph service | `pnpm --dir graph-service start:dev` |
| API | `pnpm --dir api start:dev` |
| Web | `pnpm --dir web dev` |

Servisler başlarken bekleyen migration'lar otomatik uygulanır; tabloları elle oluşturmanız veya yeni migration üretmeniz gerekmez. `synchronize` kapalıdır. Bildirim servisinin migration geçmişi `notification_migrations` tablosunda ayrı tutulur.

- Swagger: http://localhost:3000/docs
- Servis kontrolü: http://localhost:3000/api/health — API ve workforce-service çalışırken `{"status":"ok","workforce":"up","redis":"up"}` döner. Redis erişilemiyorsa `redis` alanı `down` olur; workforce-service çalışıyorsa HTTP yanıtı yine `200` olur.
- Web: http://localhost:5173
- RabbitMQ yönetimi: http://localhost:15672 — yerel kullanıcı `mini_wfm`, şifre `local_dev_only`.

Web geliştirme sunucusu `/api` isteklerini Vite proxy ile `http://localhost:3000` adresine iletir. API portunu değiştirirseniz proxy hedefini de güncelleyin.

## Port listesi

| Bileşen | Port | Protokol / kullanım |
| --- | --- | --- |
| Web | 5173 | Yerelde Vite, Docker içinde Nginx 8080 |
| API ve Swagger | 3000 | HTTP; `/api` ve `/docs` |
| Workforce service | 4001 | TCP. Docker ağında servisler arası erişim. |
| Notification service | 4002 | TCP. Docker ağında servisler arası erişim. |
| Graph service | 4003 | TCP, Docker ağında servisler arası erişim |
| Neo4j | 7474 / 7687 | HTTP / Bolt |
| PostgreSQL | 5433 → 5432 | Bilgisayardan erişim → container içi port |
| RabbitMQ | 5672 | AMQP |
| RabbitMQ yönetimi | 15672 | HTTP |
| Redis | 6379 | TCP; yalnız önbellek |

## Giriş ve roller

Web arayüzünde `http://localhost:5173/login` adresinden ilk yönetici hesabınızla giriş yapın. Swagger kullanıyorsanız `POST /api/auth/login` ile kullanıcı adı ve şifrenizi gönderin. Dönen `accessToken` değerini **Authorize** alanına yapıştırın. `GET /api/auth/me` ile giriş yapan hesabı kontrol edebilirsiniz.

Yeni hesaplar ADMIN tarafından `POST /api/accounts` ile oluşturulur. `GET /api/accounts` yalnızca ADMIN'e açıktır. Login ve health herkese açıktır. Tarayıcı oturumu yenileme/çıkış uçları Bearer token yerine oturum cookie'si ve `X-Ekipera-Session: 1` başlığı kullanır. Diğer endpoint'ler Bearer token ister.

| İşlem | VIEWER | PLANNER | ADMIN |
| --- | --- | --- | --- |
| Ekip, personel, vardiya ve iş emirlerini okuma | ✓ | ✓ | ✓ |
| Puantaj, ekip önerisi, bildirim ve rapor okuma | ✓ | ✓ | ✓ |
| Ekip/personel oluşturma, güncelleme, silme ve üyelik yönetimi | — | — | ✓ |
| Hesap oluşturma ve listeleme | — | — | ✓ |
| Vardiya oluşturma, güncelleme, silme ve toplu atama | — | ✓ | ✓ |
| Rotasyon planı önizleme ve kaydetme | — | ✓ | ✓ |
| İş emri oluşturma, güncelleme ve durum değiştirme | — | ✓ | ✓ |
| IN_PROGRESS iş emrini iptal etme | — | — | ✓ |

Geçersiz veya süresi dolmuş token `401`, yetersiz rol `403` döndürür. Yetki kontrolü API'de yapılır.

Erişim tokenı 15 dakika geçerlidir ve web uygulamasında yalnız bellekte tutulur. Tarayıcı oturumu HttpOnly cookie ile yenilenir; normal oturum süresi 8 saat, “Beni hatırla” seçildiğinde 30 gündür. `POST /api/auth/refresh` erişim tokenını yeniler, `POST /api/auth/logout` bu tarayıcının yenileme oturumunu iptal eder.

**MWFM-26 ve MWFM-43 (B16 / F7).** Plandaki uzun ömürlü tokenı localStorage'da saklamak yerine kısa ömürlü erişim tokenı ve yenilenebilir tarayıcı oturumu kullanılır. Böylece sekme kapatıldığında erişim tokenı bellekte kalmaz. Korumalı bir istek 401 aldığında istemci oturumu yenilemeyi dener ve başarılı olursa isteği en fazla bir kez tekrarlar. Geçersiz yenileme oturumu giriş ekranına dönüşle sonuçlanır. 403 yanıtında yetki uyarısı gösterilir. Hesap erişimi için sistem yöneticisine başvurulur. Bildirimler uygulama içindedir.

**MWFM-20 · Ekip detayı → Üye Ekle.** İlk açılışta yalnızca aktif ve ekipsiz adaylar gelir. “Atanmış personelleri de göster” seçeneği, aktif üyeleri ekip adlarıyla birlikte listeye dahil eder. Bu kişiler seçilemez. Seçenek değiştirildiğinde arama korunur, seçim temizlenir ve ilk sayfaya dönülür. Filtre ve sayfalama sunucuda uygulanır.

## Demo verisi ve simülatör

Boş demo veritabanında bir kez çalıştırın. Günlük başlatma için bu komutlar gerekmez.

```powershell
docker compose --profile full exec workforce-service pnpm seed:demo --count 2000
docker compose --profile full exec workforce-service pnpm seed:staff --count 40 --weeks 4
docker compose --profile full exec workforce-service pnpm dashboard:refresh
```

İlk komut örnek ekip, depo, malzeme ve iş emirleri üretir. Tekrar çalıştırıldığında yeni `D47-` kodlu işler ekler. İkinci komut örnek personel ve vardiya oluşturur. Stok hareketlerini demo sırasında girin. Yerel süreçlerle çalışıyorsanız ilk iki komutun karşılığı `pnpm --dir workforce-service seed:demo` ve `pnpm --dir workforce-service seed:staff` olur.

Simülatör bilgisayardan Docker API'sine bağlanır. İlk hazırlığı proje kökünde yapın.

```powershell
pnpm --dir tools/simulator install --frozen-lockfile
if (!(Test-Path tools/simulator/.env)) { Copy-Item tools/simulator/.env.example tools/simulator/.env }
```

`tools/simulator/.env` içinde `SIM_API_URL=http://localhost:3000/api`, `SIM_ADMIN_USERNAME` ve `SIM_ADMIN_PASSWORD` alanlarını çalışan yönetici hesabına göre doldurun. Dosyayı Git'e eklemeyin. Aktif personel ve konumlu işler bulunmalı.

```powershell
pnpm --dir tools/simulator simulate --count 10 --interval 10
```

Haritadaki canlı personel katmanını açın. Simülatör on saniye arayla konum gönderir. Durdurmak için Ctrl+C kullanın.

## Graf modeli ve yeniden oluşturma

PostgreSQL esas kaynaktır. RabbitMQ üzerindeki `inventory_events` kuyruğu değişiklikleri taşır. Neo4j sorgular için bir kopya tutar. `ProjectionVersion` düğümleri olay sürümlerini izler.

```mermaid
flowchart LR
  T[Team] -->|USES| W[Warehouse]
  W -->|SHIPS_TO| D[Warehouse]
  W -->|HOLDS| M[Material]
  O[WorkOrder] -->|NEEDS| M
  M -->|CONTAINS| C[Material]
  C -->|CAN_BE_REPLACED_BY| A[Material]
```

**Yalnız Mini WFM'e ayrılmış Neo4j veritabanında çalıştırın.** Yeniden kurma tüm düğüm ve ilişkileri temizleyip PostgreSQL'deki envanterden oluşturur. Paylaşılan bir Neo4j veritabanındaki diğer uygulamaların verileri de silinebilir. Workforce ve graf servisi açık olmalı.

```powershell
docker compose --profile full exec graph-service pnpm graph:rebuild
```

Yerel servislerle eşdeğer komut `pnpm --dir graph-service graph:rebuild` olur. [Neo4j Browser](http://localhost:7474) için yerel Compose kullanıcısı `neo4j`, varsayılan parola `local_graph_password` olur. Grafı incelemek için şu sorguyu çalıştırın.

```cypher
MATCH p = (a)-[r]->(b) RETURN p LIMIT 50
```

## Zamanlanmış işler

| Servis | Ayar | Varsayılan zaman (İstanbul) | Görev |
| --- | --- | --- | --- |
| Workforce | `OVERDUE_CHECK_CRON` | 15 dakikada bir | Geciken işleri kontrol eder |
| Workforce | `DASHBOARD_SUMMARY_CRON` | 5 dakikada bir | Ana sayfa özetini yeniler |
| Workforce | `LEAVE_EXPIRY_CRON` | 00.05 | Süresi geçen bekleyen izinleri işler |
| Bildirim | `PURGE_NOTIFICATIONS_CRON` | 03.00 | Oluşturulalı 90 günü geçen okunmuş bildirimleri siler |
| Workforce | `@Interval(5000)` | Her 5 saniye | Bekleyen bildirimleri yeniden dener |

## Redis anahtarları

| Anahtar | TTL | Amaç |
| --- | --- | --- |
| `mwfm:dashboard:summary` | 600 saniye | Ana sayfa özeti, normal yenileme aralığı 5 dakika |
| `mwfm:geo:geocode:<normalize edilmiş sorgu>` | Sonuç varsa 30 gün (2592000 saniye), boşsa 1 gün (86400 saniye) | Adres arama sonuçlarını JSON listesi olarak önbelleğe almak |

Sağlık kontrolü `mwfm:health:probe` için yalnız GET yapar. Anahtar oluşturmaz.

Redis yalnızca önbellektir. Redis'e erişilemezse adres arama sağlayıcı üzerinden devam eder. Sağlayıcı hataları önbelleğe yazılmaz.

Sorgular baştaki/sondaki boşluklar silinerek, art arda gelen boşluklar teke indirilerek ve `toLocaleLowerCase('tr-TR')` ile normalize edilir. Örneğin `KIRIKKALE`, `kırıkkale` olur.

`GET /api/geo/geocode?q=` endpoint'i 3–200 karakterlik sorgu alır. Nominatim'e yalnız Türkiye için sorulur ve en fazla beş sonuç döner. Yanıt `{ results: [{ label, location }], source: "cache" | "provider" }` biçimindedir; konum `{ lat, lng }` olarak döner. Aynı normalize edilmiş sorgu cache'te varsa dış servis çağrılmaz. Boş sonuçlar bir gün saklanır; sağlayıcı hataları veya beş saniyelik zaman aşımı `503` döndürür ve cache'e yazılmaz.

Nominatim istekleri tek API kopyasında saniyede en fazla bir olacak şekilde sıraya alınır. [Nominatim kullanım politikası](https://operations.osmfoundation.org/policies/nominatim/) gereği arama kullanıcı tarafından başlatılmalıdır; otomatik tamamlama veya toplu tarama için kullanılmaz. İsteklerde uygulamayı tanıtan User-Agent gönderilir; sonuçları kullanan arayüzde OpenStreetMap atfı gösterilmelidir. Sağlayıcı adresi `NOMINATIM_URL` ile değiştirilebilir.

Redis'i elle kontrol etmek için:

```powershell
docker compose exec redis redis-cli SET mwfm:manual:test 1 EX 60
docker compose exec redis redis-cli GET mwfm:manual:test
docker compose exec redis redis-cli TTL mwfm:manual:test
docker compose exec redis redis-cli DEL mwfm:manual:test
```

Swagger'da aynı adresi iki kez arayın: ilkinde `source: "provider"`, ikincisinde `source: "cache"` beklenir. Örneğin `Taksim İstanbul` aramasından sonra TTL'i şu komutla kontrol edin:

```powershell
docker compose exec redis redis-cli TTL "mwfm:geo:geocode:taksim istanbul"
```

Redis kapalıyken çalışmayı doğrulamak için `docker compose stop redis` uygulayın. Health yanıtında `redis: "down"` görünmeli; adres arama provider üzerinden, diğer işlemler normal şekilde devam etmelidir. Backend Docker'da çalışıyorsa Redis kapalıyken `docker compose restart api workforce-service` ile açılışı da kontrol edin. Ardından `docker compose up -d redis` ile Redis'i yeniden başlatın; bağlantı otomatik tekrar denenir.


## Testler

Önce yukarıdaki beş uygulamanın bağımlılıklarını kurun. Proje kökündeki komutlar uygulamaları sırayla çalıştırır. İlk hata akışı durdurur. Tek bir serviste çalışıyorsanız aşağıdaki bağımsız komutlar da geçerlidir.

| Kök komutu | Kapsam |
| --- | --- |
| `pnpm test` | API, workforce, bildirim, graf ve web birim testleri |
| `pnpm run lint` | Beş uygulamanın kod denetimi |
| `pnpm run build` | Beş uygulamanın derlemesi |
| `pnpm run test:int` | Workforce, bildirim ve graf entegrasyon testleri. Docker gerekir. |

Tek uygulama için ilgili satırı çalıştırın.

```powershell
pnpm --dir api test
pnpm --dir workforce-service test
pnpm --dir notification-service test
pnpm --dir graph-service test
pnpm --dir web test
```

Backend testleri Vitest kullanır. Unit testlerde veritabanı ve istemciler mock'lanır; bildirim servisinde ayrıca yerel TCP bağlantısını kullanan bir test vardır. RedisService ve Nominatim istemcisi de mock'lanır; adres arama unit testleri internete çıkmaz. Bu komutlar Docker gerektirmez. Frontend testleri Vitest, JSDOM ve Testing Library ile çalışır.

Gerçek PostgreSQL ve Neo4j entegrasyon testleri için Docker Desktop açık olmalıdır:

```powershell
pnpm --dir workforce-service test:int
pnpm --dir notification-service test:int
pnpm --dir graph-service test:int
```

Testcontainers geçici PostgreSQL/PostGIS ve Neo4j container'ları oluşturur, migration'ları uygular ve test sonunda kaynakları temizler. Testler geliştirme `.env` dosyalarını veya geliştirme veritabanını kullanmaz. İlk çalıştırmada gerekli Docker image'ları indirilir.

## Build ve lint

```powershell
pnpm --dir api build
pnpm --dir workforce-service build
pnpm --dir notification-service build
pnpm --dir graph-service build
pnpm --dir web build
```

```powershell
pnpm --dir api lint
pnpm --dir workforce-service lint
pnpm --dir notification-service lint
pnpm --dir graph-service lint
pnpm --dir web lint
```

## Tasarım kararları ve bilinen sınırlamalar

| Konu | Sınırlama |
| --- | --- |
| B33 | Yalnız son personel konumu saklanır. Güzergâh geçmişi tutulmaz. |
| B34 | Cron görevleri tek uygulama kopyası varsayar. Yatay ölçeklemede görev koordinasyonu gerekir. |
| B36 | Ekler TCP üzerinden aktarılır. Dosya başına sınır 5 MB olur. |
| B42 | Graf, olayların işlenmesi sırasında birkaç saniye geride kalabilir. |
| B44 | Eklentisiz yol arama küçük ağlar için uygundur. Büyük ağlarda maliyeti artar. |
| Ana sayfa | Normal akışta özet 5 dakika eski olabilir. Yenileme aksarsa 600 saniyelik önbellek süresi dolana kadar eski değer görülebilir. |
| Token ömrü (B16; oturum güncellemesi) | Erişim tokenı 15 dakika geçerlidir; HttpOnly cookie ile yenilenebilir. Hesap veya rol değişikliği mevcut erişim tokenına hemen yansımaz. |
| Olay teslimi (B23) | İş emri ve izin bildirimleri ana işlemle birlikte PostgreSQL'e yazılır. RabbitMQ kesintisi tamamlanan işlemi geri almaz. Yeniden teslimlerde aynı olay kimliği korunur. |
| Saat dilimi (B25) | Yerel hesaplamalar ayardan gelen sabit UTC farkını kullanır; Türkiye için UTC+3'tür. Yaz saati değişimleri desteklenmez. |
| Frontend kimlik doğrulaması (F7; oturum güncellemesi) | Erişim tokenı yalnız bellekte, yenileme oturumu HttpOnly cookie'de tutulur. HttpOnly cookie JavaScript tarafından okunamaz; ancak XSS riski tamamen ortadan kalkmaz. |
| Vardiyada ekip filtresi (MWFM-29) | Personelin güncel ekibine göre çalışır. Geçmiş ekip üyeliği saklanmadığı için vardiya tarihindeki ekip üyeliğini göstermez. |
| Puantaj takvimi | Resmî tatil verisi 2026–2027 ile sınırlıdır. |
| Rotasyon | Greedy planlama kullanılır; her durumda en iyi planı bulma garantisi yoktur. |
| Redis kullanımı (B30) | Redis yalnızca önbellektir; kapalıyken kaynak veriden devam edilir. |
| Nominatim istek sınırı (B32) | Son istek zamanı tek API kopyasının belleğinde tutulur. Birden fazla API kopyası aynı toplam istek sınırını bu yöntemle paylaşamaz. |

## Durdurma ve sorun giderme

Uygulama terminallerini `Ctrl+C` ile durdurun. Altyapıyı kapatmak için:

```powershell
docker compose --profile full down
```

Volume'ler silinmediği için veriler korunur.

| Durum | Kontrol |
| --- | --- |
| Veritabanı bağlantı hatası | Docker Desktop'ı, `docker compose ps` çıktısını ve iki servisin DB ayarlarını kontrol edin. |
| RabbitMQ bağlantı hatası | `docker compose logs rabbitmq` ile broker'ı kontrol edin; URL kullanıcı/şifresi ve kuyruk adı iki serviste eşleşmeli. |
| `401` / `403` | Token'ın geçerliliğini ve hesabın rolünü Swagger'da kontrol edin. |
| `503` | İlgili TCP servisini ve API host/port ayarlarını kontrol edin. Adres aramada Nominatim erişimini, sağlayıcı URL'sini ve beş saniyelik zaman aşımını da kontrol edin. |
| Health'te `redis: down` | `docker compose ps redis`, `docker compose logs redis` ve ilgili Redis adresini kontrol edin. Redis kapalıyken uygulamalar önbelleksiz çalışır. |
| Malzeme ilişkileri güncel değil | `docker compose --profile full logs --tail=100 graph-service neo4j` ile bağlantıyı ve `inventory_events` kuyruğunu kontrol edin. |
| Bildirim oluşmuyor | Atanan ekibin aktif üyelerini, notification-service loglarını ve `work_order_events` kuyruğunu kontrol edin. |
| Port kullanımda | Önceden açık kalmış geliştirme sürecini durdurun. |
| Entegrasyon testinde container runtime bulunamıyor | Docker Desktop Linux container modunda açık olmalı; `docker info` çalışmalı. |

### Bildirimlerin yeniden gönderilmesi

İş emri atama, durum değişikliği, gecikme, yorum ve izin talebi, kararı, süre dolumu olayları `workforce.notification_outbox` tablosuna ana işlemle aynı transaction içinde yazılır. Kayıt eklenemezse ana işlem de geri alınır. Yayın COMMIT sonrasında denenir. Envanterin graf eşitleme olayları bu mekanizmanın dışındadır.

Workforce servisi her 5 saniyede bekleyen en fazla 50 olayı denetler. İlk başarısız gönderimde o tur durur. Bekleme 5 saniyeden başlayarak iki kat artar ve 300 saniyeyle sınırlanır. Çalışan gönderim sırasında kapanırsa 30 saniyelik kilit süresi sonunda başka bir çalışan devralabilir. Gönderim onaylanınca satır silinir. Teslim tekrarlanabilir ve sıra garantisi yoktur. Bildirim servisi aynı eventId için processed_event kaydıyla çift işlemeyi önler.

Bekleyen kayıtları izlemek için PostgreSQL'de çalıştırın.

```sql
SELECT topic, count(*) AS pending, min(created_at) AS oldest, max(attempts) AS attempts
FROM workforce.notification_outbox GROUP BY topic;
```

Kuyruk büyürse RabbitMQ bağlantısını ve workforce servisinin eventId ile correlationId içeren loglarını inceleyin. Bekleyen kayıt varken migration geri alınamaz. İlk kurulumda workforce servisini başlatıp migration tamamlandıktan sonra elle zamanlanmış işleri çalıştırın.
