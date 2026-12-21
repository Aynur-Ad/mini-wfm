# Workforce servisi

Ekip, personel, vardiya, izin, iş emri ve stok kurallarını uygular. API yerel geliştirmede TCP 4001 üzerinden bağlanır.

İlk çalıştırmadan önce `.env` içinde veritabanını ve ilk yönetici hesabını ayarlayın. Başlangıçta TypeORM bekleyen migration dosyalarını uygular. Şema değişiklikleri için `src/migrations` altında migration kullanın.

İş emri ve izin bildirimleri ana işlemle aynı transaction içinde kaydedilir. Bekleyen olayları izlemek için [kuyruk sorgusunu](../README.md#bildirimlerin-yeniden-gönderilmesi) kullanın. Dosya ekleri için `ATTACHMENT_DIRECTORY` dizinine yazma izni gerekir.

## Yerel komutlar

[Kurulum](../README.md#kurulum) sonrasında proje kökünden ihtiyacınız olan komutu çalıştırın. Geliştirme sunucusunu ayrı terminalde açık tutun.

```powershell
pnpm --dir workforce-service start:dev
pnpm --dir workforce-service test
pnpm --dir workforce-service lint
pnpm --dir workforce-service build
```

Docker açıkken entegrasyon testleri için `pnpm --dir workforce-service test:int` çalıştırın.
