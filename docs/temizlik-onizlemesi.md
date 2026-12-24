# Demo verisi temizliği öncesinde inceleme

Çalışan yerel Compose projesinin kök dizininde Node.js 24 ile çalıştırın.

```powershell
node --test tools/cleanup-preview.test.mjs
node tools/cleanup-preview.mjs
```

Komut parametre kabul etmez. PostgreSQL içinde salt okunur, tutarlı bir anlık görünüm kullanır ve ROLLBACK ile biter. Uygulama, bildirim servisi ve workforce şemalarının mevcut olmasını bekler. Docker'ın postgres servisi çalışmalıdır. Yedek alma veya silme işlemi yapmaz. Kişi adları, yorum metinleri ve dosya adları yazdırılmaz.

## İş emirleri

| Grup | Anlamı |
| --- | --- |
| Koru | Kod biçimi ve başlangıç geçmişi birlikte doğrulanamadı. |
| Engelli | İki işaret de var, fakat ek dosya veya stok hareketi bağlı. |
| İncele | İki işaret de var, ayrıca yorum, malzeme, bildirim, ilave durum geçmişi veya sürüm değişikliği var. |
| Aday | İki işaret de var ve yukarıdaki ek işaretler görülmedi. |

Başlangıç geçmişinde ilk durumun boş, açıklamanın üreticinin sabit metni ve işlemi yapan hesabın işi oluşturan hesapla aynı olması aranır. Kayıt kökeni kesin olarak kanıtlanmaz. Bir sürüm artışı otomatik konum güncellemesinden de kaynaklanabilir. Durum geçmişi başlangıç satırı dahil sayılır. Bu geçmiş de iş emrine bağlıdır. Hiçbir grup otomatik silme izni vermez.

## Diğer ilişkiler

- Demo biçimli sicil tek başına kişi silme gerekçesi değildir. Vardiya için aynı zamanda üreticinin tam notu aranır. İzin, diğer vardiya ve doğrudan personele gönderilen bildirimler ayrıca sayılır.
- Ekiplerde personel, iş emri, geçmiş ve araç deposu bağlantıları listelenir. Atanmamış iş ve personel genel sayıya girer, ekip tablosuna girmez.
- Stok hareketleri her durumda korunur. Bağlı yorumlar ve malzeme satırları iş emri silinirse kaybolabilir.
- İş emri bildirimleri WORK_ORDER türü ve doğrudan kimlik eşleşmesiyle sayılır. Bekleyen olayların içerikleri, diğer servisler, Neo4j ve fiziksel dosyalar taranmaz. Bu rapor tüm bağımlılıklar için kesin silme güvencesi vermez.
- Katalog sürümü ve sayıları karşılaştırma içindir. İçerik doğrulaması için yedekleme aracını kullanın. Ayrıntı listelerinde ilk 20, ekiplerde ilk 50 kayıt gösterilir. Toplamlar tüm satırları kapsar.

Temizliğe karar vermeden önce raporu inceleyin, güncel yedeği tekrar doğrulayın ve bağımsız bir kopyasını saklayın. Eski seed sıfırlama komutları bu rapordaki grupları kullanmaz.

## İncele grubunun ana nedenleri

Rapor, her işi tek satırda sayar. Önce yorum, malzeme satırı veya doğrudan bildirim ilişkisi, ardından ek durum geçmişi ve malzeme sürümü dikkate alınır. Kalan işlerde denetim günlüğündeki iş emri güncellemelerinin değişen alanları incelenir. Her grup için en fazla beş örnek kimlik verilir.

Yalnızca konumun kayda geçtiği ve güncelleme sayısının sürüm farkına eşit olduğu durumlar da incelemede kalır. Elle yapılan konum düzenlemeleri benzer görünebilir. Günlük kurulmadan önceki işlemler veya günlükte hariç tutulan alanlar görünmeyebilir. Güncelleme izinin olmaması kayıtların hiç düzenlenmediğini kanıtlamaz. Sürüm artmasa bile denetim izi bulunan demo işleri ayrıca incelenir.
