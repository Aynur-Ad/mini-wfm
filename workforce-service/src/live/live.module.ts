import { Module } from '@nestjs/common';
import { LiveService } from './live.service.js';
import { LiveController } from './live.controller.js';
@Module({ controllers: [LiveController], providers: [LiveService] })
export class LiveModule {}
