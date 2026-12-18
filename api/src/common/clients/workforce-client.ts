import type { AuthUser } from '../../auth/auth-user.js';
import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { timeout, type Observable } from 'rxjs';
import {
  requestContext,
  resolveCorrelationId,
} from '../logging/request-context.js';

// Daha kısa uç nokta süreleri geçerliliğini korur. Yazma istekleri yeniden gönderilmez.
const WORKFORCE_TIMEOUT_MS = 15_000;

export interface CorrelatedMessage<T> {
  correlationId: string;
  actor: AuthUser | null;
  data: T;
}

@Injectable()
export class WorkforceClient {
  constructor(@Inject('WORKFORCE_TCP') private readonly client: ClientProxy) {}

  send<T = unknown>(pattern: string, data: unknown): Observable<T> {
    const envelope: CorrelatedMessage<unknown> = {
      correlationId: resolveCorrelationId(
        requestContext.getStore()?.correlationId,
      ),
      actor: requestContext.getStore()?.actor ?? null,
      data,
    };
    // Kimlik burada, tek yerde eklenir. Service'ler iş verisini eskisi gibi gönderir.
    return this.client
      .send<T>(pattern, envelope)
      .pipe(timeout(WORKFORCE_TIMEOUT_MS));
  }
}
