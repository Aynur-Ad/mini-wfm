# HTTP API

Web istemcisi `/api` üzerinden bu servise bağlanır. API istekleri doğrular, rol denetimi yapar ve ilgili TCP servisine iletir.

- [Swagger](http://localhost:3000/docs) üzerinden `POST /api/auth/login` çağrısını yapın. Dönen `accessToken` değerini **Authorize** alanına girin.
- [Sağlık kontrolü](http://localhost:3000/api/health) workforce ve Redis durumunu gösterir. Bildirim ve graf bağlantılarını ilgili uçlardan ayrıca sınayın.
- `401` için oturumu, `403` için rolü, `503` için ilgili servisin adres ve portunu kontrol edin.

## Yerel komutlar

[Kurulum](../README.md#kurulum) sonrasında proje kökünden ihtiyacınız olan komutu çalıştırın. Geliştirme sunucusunu ayrı terminalde açık tutun.

```powershell
pnpm --dir api start:dev
pnpm --dir api test
pnpm --dir api lint
pnpm --dir api build
```
