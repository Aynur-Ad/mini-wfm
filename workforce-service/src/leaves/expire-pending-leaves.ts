import { NotificationOutbox } from '../common/outbox/notification-outbox.js';
import { NotificationTransport } from '../common/outbox/notification-transport.js';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { validateEnvironment } from '../config/environment.js';
import { AccountEventsPublisher } from './account-events.publisher.js';
import { ExpireLeavesService } from './expire-leaves.service.js';
let db: DataSource | undefined;
try {
  const { dbConfig } = await import('../data-source.js');
  db = new DataSource({ ...dbConfig, migrationsRun: false, logging: false });
  await db.initialize();
  const service = new ExpireLeavesService(
    db,
    new AccountEventsPublisher(
      new NotificationOutbox(
        db,
        new NotificationTransport(
          new ConfigService(validateEnvironment(process.env)),
        ),
      ),
    ),
  );
  console.log(await service.expirePendingLeaves());
} catch {
  console.error('İzin süresi dolma işi çalıştırılamadı');
  process.exitCode = 1;
} finally {
  if (db?.isInitialized) await db.destroy();
}
