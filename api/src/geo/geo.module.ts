import { Module } from '@nestjs/common';
import { RedisModule } from '../common/redis/redis.module.js';
import { GeoController } from './geo.controller.js';
import { GeocodeService } from './geocode.service.js';
import { NominatimClient } from './nominatim.client.js';
@Module({
  imports: [RedisModule],
  controllers: [GeoController],
  providers: [GeocodeService, NominatimClient],
})
export class GeoModule {}
