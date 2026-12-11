# Ekipera — Zincirleme Arıza ve Çözüm Kodları

## Yapılanlar

- 8 neden × 4 sebep × 3 kök neden; her kök nedene uygun bir çözüm: toplam 232 kayıt.
- Neden → Sebep → Kök Neden → Çözüm zinciri; yalnız ilgili çocuklar gösterilir.
- Üst seçim değişince bütün alt seçimler null olur. Pasif alanlar önce hangi seçimin yapılacağını açıklar.
- Kod/açıklama araması, yüklenme göstergesi, başarısız istek için yeniden deneme, eski isteği iptal etme.
- 2×2 düzen, zümrüt renkleri, açık/koyu tema ve Türkçe/İngilizce desteği korunur.
- Oluşturma, kısmi güncelleme ve tamamlama sırasında workforce-service ilişki kontrolü yapar. Eski alt seçimlerle üst kodu değiştiren bir istemci 400 alır. Version/409 eşzamanlılık koruması korunur.
- Kök neden ve çözüm olmadan tamamlanamaz; yeni katalogda tüm zincir de geçerli olmalıdır.

## Eski kayıtlar neden sürümlendi?

Önceden ARZ-02 "Dağıtım Trafosu / Pano Arızası" idi; yeni istekte aynı ID "AG Şebeke / Branşman Arızası" oldu. Otomatik yeniden etiketleme geçmişi yanlış gösterirdi.

- `legacy-v1`: mevcut kayıtlar ve sürüm göndermeyen eski oluşturma istemcileri. Tarihsel açıklamalar korunur.
- `edas-v2`: yeni arayüzün oluşturduğu kayıtlar ve ilişkisel katalog.
- Eski kodları bulunan kayıtta "Yeni kataloğa geç" işlemi dört seçimi temizler; kaydedilene kadar veritabanı değişmez. Ardından kodlar yeniden seçilir. Başlık/açıklama gibi diğer alanlar geçiş yapmadan düzenlenebilir.
- Sadece sürüm değiştirip eski kodları yeni anlamla kaydetmek reddedilir: sürüm geçişinde dört kod alanı da açıkça gönderilmelidir (null kabul edilir). Yeni katalogdan eskiye dönüş reddedilir.
- Kod uzunluğu 6 karakter kalır. Yeni `fault_code_version` alanı varchar(16), NOT NULL, varsayılan `legacy-v1` olur. Mevcut dört kod için CHECK güncellenir; sürüm için bir CHECK eklenir.

## 1. Dosyaları uygulama ve branch

Önce proje kökünde:

```powershell
git status
git branch --show-current
```

Önceki geliştirmelerin bulunduğu branch'teyken, değişikliklerin kayıtlı olduğundan emin olarak:

```powershell
git switch -c feature/ekipera-zincirleme-ariza-kodlari
```

Bu isimde branch zaten açıksa yeniden oluşturma. ZIP içindeki `api`, `workforce-service`, `web`, `docs` klasörlerini mevcut proje köküyle birleştir. ZIP yalnız bu geliştirmede değişen dosyaları içerir. `.env`, önceki migration'lar, veritabanı ve node_modules içermez. Eski migration dosyalarını silme veya yeniden adlandırma.

## 2. Migration OLUŞTUR — henüz ÇALIŞTIRMA

API ve workforce-service süreçlerini/Docker uygulama servislerini durdur. PostgreSQL açık kalsın. Workforce servisinde `migrationsRun: true` bulunduğu için servisi açmak bekleyen migration'ı otomatik uygulayabilir. Kullanılan `.env` dosyasının hedef veritabanını doğrula ve veritabanı yedeğini al.

Daha önce oluşturup uyguladığın `CreateAuthSession` ve `RemoveUnusedAccountRecoveryFields` migration dosyaları projende kalmalı. Bu paket bunları değiştirmez. Eski bir ZIP'i tüm projeye tekrar uygulama.

Proje kökünden:

```powershell
pnpm --dir workforce-service migration:generate src/migrations/VersionWorkOrderFailureCatalog
```

Bu komut SQL dosyasını üretir. **Burada dur ve oluşan migration'ın tamamını bu sohbete gönder. Kontrol edilmeden migration:run veya servis başlatma yapma.**

Beklenen `up` değişiklikleri yalnız `workforce.work_order` üzerindedir:

1. Mevcut dört kod CHECK kısıtının kaldırılıp sürüme göre genişletilmesi.
2. `fault_code_version` sütununun `DEFAULT 'legacy-v1' NOT NULL` ile eklenmesi.
3. `CHK_work_order_fault_code_version` kısıtının eklenmesi.

`account` sütunu silme, auth_session değiştirme, enum yeniden oluşturma, iş emri/kod sütunu silme, DROP TABLE veya ilgisiz tablolar görürsen **çalıştırma**. `DROP CONSTRAINT CHK_work_order_...` satırları bu değişiklik için beklenir; `DROP COLUMN` ile aynı şey değildir. `down` sadece yeni sütunu kaldırıp eski CHECK'lere dönmelidir.

Hazır migration pakette bulunmaz; kendi veritabanına göre sen üreteceksin. Daha önce uygulanmış migration'ları düzenleyerek bu değişikliği eklemiyoruz.

## 3. İnceleme onayından SONRA uygula ve doğrula

Yalnız SQL incelenip uygun bulunduğunda:

```powershell
pnpm --dir workforce-service typeorm migration:run -d ./src/data-source.ts
pnpm --dir workforce-service typeorm migration:show -d ./src/data-source.ts
```

`migration:show` çıktısında yeni migration `[X]` olmalı. Hata varsa servisi başlatmadan çıktıyı paylaş. Yeni sürümde kayıtlar oluştuysa `migration:revert` komutunu gelişigüzel çalıştırma: bu kayıtların eski kod kısıtlarına nasıl dönüştürüleceği ayrıca planlanmalıdır; kod anlamları otomatik çevrilemez.

## 4. Testler

```powershell
pnpm --dir api test
pnpm --dir workforce-service test
pnpm --dir web test
pnpm --dir api build
pnpm --dir workforce-service build
pnpm --dir web build
pnpm --dir api lint
pnpm --dir workforce-service lint
pnpm --dir web lint
```

Docker Desktop açıkken, yeni migration üretildikten sonra:

```powershell
pnpm --dir workforce-service test:int src/test/work-order-fault-codes.int-spec.ts src/test/migrations.int-spec.ts src/test/auth-sessions.int-spec.ts
```

Entegrasyon testleri ayrı geçici PostgreSQL konteynerlerinde çalışır. Tüm migration dosyalarını sıfırdan uygularlar; eski migration dosyalarının projede eksiksiz bulunması önemlidir.

Bu paketin hazırlandığı ortamda Docker bulunmadığı için gerçek PostgreSQL entegrasyon testleri çalıştırılmadı. Birim/arayüz testleri, build, lint ve masaüstü tarayıcı akışı kontrol edildi. Vite'ın mevcut büyük bundle uyarısı build'i engellemez.

## 5. Servis katmanı — mock ve HTTP

Varsayılan, yaklaşık 180 ms gecikmeli yerel API simülasyonudur. Dört fonksiyon Promise döndürür, AbortSignal ile iptal edilebilir:

- `getReasonCodes(signal?)`
- `getCauseCodes(reasonId, signal?)`
- `getRootCauseCodes(causeId, signal?)`
- `getResolutionCodes(rootCauseId, signal?)`

Gerçek HTTP uçları da eklenmiştir. Arayüz bileşenini değiştirmeden HTTP'ye geçmek için `web/.env.local` içine:

```dotenv
VITE_FAILURE_CODE_SOURCE=http
```

Ardından Vite'ı yeniden başlat veya üretim build'ini yeniden al. Bu değişken istemci derlemesinde okunur. Backend/API yeniden başlatılmış olmalıdır. Mevcut proxy `/api` üzerinden kullanılır; gizli anahtar gerekmez. HTTP adaptörü aynı oturum ve hata yönetimini kullanır.

| Metot | API yolu | Parametre |
| --- | --- | --- |
| GET | `/api/failure-codes/reasons` | Yok |
| GET | `/api/failure-codes/causes` | `parentId=ARZ-01` |
| GET | `/api/failure-codes/root-causes` | `parentId=SBP-01` |
| GET | `/api/failure-codes/resolutions` | `parentId=KNK-02` |

ADMIN, PLANNER ve VIEWER oturumu ile okunabilir. API → TCP `findFailureCodes` → workforce-service akışı vardır. Eksik/geçersiz üst kod 400 döndürür. Dönüş JSON dizisidir; kayıt şekli:

```json
{"id":"KNK-02","code":"KNK-02","field":"rootCauseCode","parentId":"SBP-01","description":"Kablo izolasyon eskimesi","descriptionEn":"Cable insulation aging"}
```

Katalog sürümü bu okuma uçlarında `edas-v2`'dir. Tarihsel etiketler ayrıca korunur. Kalıcı kayıtlar normal iş emri API'siyle yapılır. İki katalog dosyasının anlamsal eşitliği testle denetlenir. Katalog revizyonu gerekiyorsa iki kopyayı birlikte güncelle; kullanılmaya başlanmış kimliklerin anlamını değiştirme.

## 6. Elle kontrol senaryoları

1. Yeni iş emrini aç: neden aktif; diğer üç alan pasif ve açıklamalı.
2. ARZ-01 → SBP-01 → KNK-02 → CZM-02 seç. "izolasyon" veya "KNK-02" ile arama yap. Kaydet ve yeniden aç; aynı seçimler görünmeli.
3. Neden kodunu ARZ-02 yap. Sebep, kök neden, çözüm temizlenmeli. Sebep listesinde yalnız SBP-05…08 olmalı.
4. Sebebi değiştir: yalnız kök ve çözüm temizlenmeli. Kökü değiştir: yalnız çözüm temizlenmeli. Temizle ikonları da aynı zinciri sıfırlamalı.
5. Ağ yavaşken nedenleri hızla değiştir; eski yanıt yeni seçenekleri değiştirmemeli. HTTP modunda isteği başarısız yapıp yeniden denemeyi kontrol et.
6. Kök/çözümü eksik işi tamamlamayı dene: mevcut uyarı gösterilmeli; servis de isteği reddetmeli.
7. Eski ARZ-02 kaydı "Dağıtım Trafosu / Pano Arızası" olarak kalmalı. Yeni kataloğa açık geçiş yapıldığında dört alan temizlenmeli.
8. HTTP modunda API'ye yanlış birleşim gönder: `edas-v2 + ARZ-01 + SBP-32` → 400; doğru zincir → başarılı. `faultCodeVersion` için null/bilinmeyen değer → 400.
9. Açık/koyu tema ve İngilizce görünümde 2×2 form/özet kartını kontrol et. VIEWER düzenleyememeli; kod listesini okuyabilmeli.

## 7. Türkçe commit ve PR

Dosyaları ve yeni oluşturduğun migration'ı gözden geçirdikten/testler geçtikten sonra:

```powershell
git diff --stat
git diff --check
git status
git add api/src workforce-service/src web/src docs
git diff --cached --stat
git commit -m "Arıza ve çözüm kodlarına sürümlü katalog ve zincirleme seçim ekle"
git push -u origin feature/ekipera-zincirleme-ariza-kodlari
```

`git add` önceki çalışmadan kalan ilgisiz dosyalar içeriyorsa onları stage'e alma; yalnız bu geliştirmeyi ve ürettiğin migration'ı ekle. Branch adın farklıysa push komutunda kendi adını kullan.

PR başlığı: **Arıza ve çözüm kodlarını hiyerarşik servis yapısına taşı**

PR açıklaması:

> İş emri düzenleme ekranındaki kod seçimleri, elektrik dağıtım operasyonlarına yönelik 232 kayıtlık sürümlü katalogdan asenkron yüklenir. Üst seçim değişince alt alanlar temizlenir; arayüz ve workforce servisi yalnız geçerli kod zincirlerini kabul eder. Eski kayıtlar legacy-v1 açıklamalarıyla korunur; yeni kataloğa açık geçiş sunulur. Mevcut 2×2 özet kartı ve tema korunur. Dört yetkilendirilmiş okuma API'si ve mock/HTTP adaptörleri eklendi.
>
> Veritabanı: fault_code_version ve sürüme göre kod CHECK kısıtları. Migration üretildi, incelendi ve test edildiğinde ilgili sonucu buraya ekleyin.
>
> Doğrulama: API/workforce/web test, lint ve build; masaüstü tarayıcıda seçim–arama–kaydetme–sıfırlama. PostgreSQL entegrasyon sonucunu yerelde çalıştırdıktan sonra ekleyin.

Önceki PR merge edildiyse hedef/base `main` olur. Önceki PR hâlâ açıksa ve bu branch onun devamıysa hedef/base önceki feature branch'i olsun; önceki PR merge edilince bu PR'ın hedefini `main` yapıp farkları kontrol et. Bu çalışma PR açılması içindir; otomatik merge yapılmaz.

## Araştırma ve kapsam

Kaynaklar (1 Aralık 2026 tarihinde incelendi):

- [EPDK elektrik mevzuatı / yönetmelikler](https://www.epdk.gov.tr/detay/icerik/3-0-0-49/yonetmelikler)
- [29.12.2020, 31349 1. Mükerrer Resmî Gazete yönetmelik metni — dağıtım şirketindeki kopya](https://www.sedas.com/Home/TenderFileDownload?fileId=37765), Madde 9–10.
- [Inavitas WFM ürün açıklaması](https://www.inavitas.com/tr/energy-management/workforce-management): yapılandırılabilir iş türleri, kontrol listeleri ve yönlendirmeli iş akışı yaklaşımı.

EPDK metni kesintileri kaynak (iletim/dağıtım-OG/dağıtım-AG), süre, sebep ve bildirim durumuna göre ayrı eksenlerde sınıflandırır. Buradaki ARZ/SBP/KNK/CZM kimlikleri Ekipera'ya ait operasyon kodlarıdır; EPDK tarafından yayımlanmış resmî kodlar veya bir uygunluk sertifikası değildir. Kullanıcının istediği sekiz operasyon kategorisi bu eksenlerle birebir aynı kavram değildir.

Sayaç haberleşmesi, gerilim kalitesi ve usulsüz kullanım incelemesi her zaman bir tedarik kesintisi anlamına gelmez. Fırtına/yıldırım gibi teknik bulgular otomatik olarak mevzuattaki mücbir sebep sınıfına çevrilmez. Şüpheli kullanım bulgusu otomatik hukuki tespit sayılmaz. Tam EPDK raporlaması için başlangıç/bitiş, etkilenen varlık ve kullanıcılar, bildirim zamanı ve yetkili sınıflandırma ayrıca gerekir; bu geliştirme bunları otomatik üretmez. İşletmeye özgü eşleştirmeler yetkili alan uzmanıyla doğrulanmalıdır.

Inavitas'ın kamuya açık sayfası kapalı ürünün ayrıntılı kod ağacını yayımlamaz. Uygulanan zincir, talep edilen Ekipera iş kuralıdır; özel ürün şeması kopyası değildir.
