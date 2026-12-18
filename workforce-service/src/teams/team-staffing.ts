import { RpcException } from '@nestjs/microservices';
import { In, Not, type EntityManager } from 'typeorm';
import { Team } from './entities/team.entity.js';
import { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { WorkOrderStatus } from '../work-orders/work-order.enums.js';

// Atama ve üyelik işlemleriyle aynı kilit sırası: ekip, sonra personel.
// İlk okuma yalnızca hangi ekibi kilitleyeceğimizi belirler.
export async function lockForStaffChange(manager: EntityManager, id: number) {
  const people = manager.getRepository(WorkforceUser);
  const snapshot = await people.findOne({
    where: { id },
    select: { id: true, teamId: true },
  });
  if (!snapshot) return null;
  if (snapshot.teamId !== null) {
    await manager
      .getRepository(Team)
      .findOne({
        where: { id: snapshot.teamId },
        lock: { mode: 'pessimistic_write' },
      });
  }
  const person = await people.findOne({
    where: { id },
    lock: { mode: 'pessimistic_write' },
  });
  if (person && person.teamId !== snapshot.teamId)
    throw new RpcException({
      statusCode: 409,
      message: 'Ekip üyeliği değişti. Listeyi yenileyip tekrar deneyin.',
    });
  return person;
}

// Çağıran işlem ekip satırını kilitlemiş olmalıdır.
export async function ensureStaffCoverage(
  manager: EntityManager,
  person: WorkforceUser,
) {
  const { id, teamId, isActive } = person;
  if (!isActive || teamId === null) return;
  if (
    await manager
      .getRepository(WorkforceUser)
      .existsBy({ teamId, isActive: true, id: Not(id) })
  )
    return;
  if (
    await manager
      .getRepository(WorkOrder)
      .existsBy({
        teamId,
        status: In([
          WorkOrderStatus.OPEN,
          WorkOrderStatus.ASSIGNED,
          WorkOrderStatus.IN_PROGRESS,
        ]),
      })
  ) {
    throw new RpcException({
      statusCode: 409,
      message:
        'Açık iş emri olan ekibin son aktif üyesi çıkarılamaz, pasife alınamaz veya silinemez. Önce başka bir aktif üye ekleyin ya da iş emirlerini sonuçlandırın.',
    });
  }
}
