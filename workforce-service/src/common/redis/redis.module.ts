import { Module } from '@nestjs/common';
import { RedisConnection } from './redis.connection.js';
import { RedisService } from './redis.service.js';

@Module({ providers: [RedisConnection, RedisService], exports: [RedisService] })
export class RedisModule {}
