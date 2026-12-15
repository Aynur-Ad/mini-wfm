import { EventSubscriber } from 'typeorm';
import type { EntitySubscriberInterface, TransactionStartEvent } from 'typeorm';
import { requestContext } from '../logging/request-context.js';
@EventSubscriber()
export class AuditContextSubscriber implements EntitySubscriberInterface {
  async afterTransactionStart(event: TransactionStartEvent) {
    const state = requestContext.getStore(),
      actor = state?.actor;
    await event.queryRunner.query(
      "SELECT set_config('mwfm.audit_context',$1,true)",
      [
        JSON.stringify({
          actorId: actor?.id ?? null,
          actorName: actor?.username ?? null,
          actorRole: actor?.role ?? null,
          correlationId: state?.correlationId ?? null,
        }),
      ],
    );
  }
}
