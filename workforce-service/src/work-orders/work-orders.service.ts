import { stageNotifications } from '../common/outbox/notification-outbox.js';
import { TableQuery } from '../common/table-query.js';
import {
  normalizePoint,
  pointTransformer,
} from '../common/geo/point.transformer.js';
import type { Point, GeoPoint } from '../common/geo/point.transformer.js';
import { FailureCatalogService } from './failure-catalog.service.js';
import type { EntityManager } from 'typeorm';
import {
  faultCodeError,
  faultCodeUpdateError,
  type FaultSelection,
} from './fault-codes.js';
import { randomUUID } from 'node:crypto';
import { InventoryEventsPublisher } from '../inventory/inventory-events.publisher.js';
import { WorkOrderEventsPublisher } from './events/work-order-events.publisher.js';
import type { WorkOrderEvent } from './events/work-order-events.js';
import type { QueryWorkOrdersDto } from './dto/query-work-orders.dto.js';
import { WorkOrderStatusHistory } from './entities/work-order-status-history.entity.js';
import {
  STATUS_TRANSITIONS,
  STATUS_LABELS,
} from './rules/status-transitions.js';
import type { ChangeWorkOrderStatusDto } from './dto/change-work-order-status.dto.js';
import { Team } from '../teams/entities/team.entity.js';
import { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { WorkOrder } from './entities/work-order.entity.js';
import { WorkOrderPriority, WorkOrderStatus } from './work-order.enums.js';
import type { CreateWorkOrderDto } from './dto/create-work-order.dto.js';
import type { UpdateWorkOrderDto } from './dto/update-work-order.dto.js';
import { requestContext } from '../common/logging/request-context.js';

function fail(statusCode: number, message: string, code?: string): never {
  throw new RpcException({
    statusCode,
    message,
    ...(code ? { details: { code } } : {}),
  });
}

@Injectable()
export class WorkOrdersService {
  constructor(
    @InjectRepository(WorkOrder) private readonly orders: Repository<WorkOrder>,
    private readonly events?: WorkOrderEventsPublisher,
    private readonly catalog?: FailureCatalogService,
    private readonly inventoryEvents?: InventoryEventsPublisher,
  ) {}

  async create(dto: CreateWorkOrderDto): Promise<WorkOrder> {
    const actor = requestContext.getStore()?.actor;
    if (!actor) fail(401, 'İşlemi yapan kullanıcı bilgisi eksik');
    const dueAt = new Date(dto.dueAt);
    this.checkDueAt(dueAt);
    const location = this.locationValue(dto.location);
    const created = await this.orders.manager.transaction(async (manager) => {
      await this.checkFaultCodes(dto, manager);
      // SERIAL migration sırasında sahipli sequence üretir. Aynı sequence değerini
      // hem id hem kod için kullanırız; MAX(id)+1 gibi yarışa açık hesap yapılmaz.
      const rows = await manager.query<{ value: number }[]>(
        "SELECT nextval(pg_get_serial_sequence('workforce.work_order', 'id'))::int AS value",
      );
      const id = rows[0].value;
      const year = new Date().getUTCFullYear();
      const code = `IE-${year}-${String(id).padStart(5, '0')}`;
      const repository = manager.getRepository(WorkOrder);
      this.checkDueAt(dueAt);
      // Bu TypeORM sürümünde save(), generated ID'yi INSERT'ten çıkarır.
      // Ayırdığımız ID'yi açıkça yaz; default nextval ikinci kez çalışmasın.
      // Bütün kullanıcı verileri parametredir, SQL metnine birleştirilmez.
      const inserted = await manager.query<
        (Omit<WorkOrder, 'location'> & { location: GeoPoint | null })[]
      >(
        `INSERT INTO "workforce"."work_order"
           ("id", "code", "title", "description", "priority", "due_at", "created_by_id", "reason_code", "cause_code", "root_cause_code", "resolution_code", "fault_code_version", "location", "address")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, ST_SetSRID(ST_GeomFromGeoJSON($13::text),4326)::geography, $14)
         RETURNING "id", "code", "title", "description", "priority", "status",
           "team_id" AS "teamId", "due_at" AS "dueAt", "version",
           "created_by_id" AS "createdById", "created_at" AS "createdAt",
           "updated_at" AS "updatedAt",
           "reason_code" AS "reasonCode", "cause_code" AS "causeCode",
           "root_cause_code" AS "rootCauseCode", "resolution_code" AS "resolutionCode", "fault_code_version" AS "faultCodeVersion",
           ST_AsGeoJSON("location")::json AS "location", "address"`,
        [
          id,
          code,
          dto.title,
          dto.description ?? null,
          dto.priority ?? WorkOrderPriority.MEDIUM,
          dueAt,
          actor.id,
          dto.reasonCode ?? null,
          dto.causeCode ?? null,
          dto.rootCauseCode ?? null,
          dto.resolutionCode ?? null,
          dto.faultCodeVersion ?? 'legacy-v1',
          location == null
            ? null
            : JSON.stringify(pointTransformer.to(location)),
          dto.address ?? null,
        ],
      );
      const order = repository.create({
        ...inserted[0],
        location: pointTransformer.from(inserted[0].location),
      });
      const history = manager.getRepository(WorkOrderStatusHistory);
      await history.save(
        history.create({
          workOrderId: order.id,
          fromStatus: null,
          toStatus: WorkOrderStatus.OPEN,
          teamId: null,
          reason: null,
          changedById: actor.id,
        }),
      );
      return order;
    });
    await this.inventoryEvents?.changed(
      'workOrderMaterialsChanged',
      created.id,
    );
    return created;
  }

  async findAll(dto: QueryWorkOrdersDto = {}) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;
    const sortBy = dto.sortBy ?? 'createdAt';
    const sortOrder = dto.sortOrder ?? 'desc';
    // Alan ve yön yalnız sabit beyaz listeden seçilir; istemci SQL üretemez.
    const sortColumns = {
      createdAt: 'wo.createdAt',
      dueAt: 'wo.dueAt',
      priority: 'priority_rank',
    };
    if (
      !Object.hasOwn(sortColumns, sortBy) ||
      !['asc', 'desc'].includes(sortOrder)
    )
      fail(400, 'Geçersiz sıralama alanı veya yönü');
    const now = new Date();
    const closed = [WorkOrderStatus.COMPLETED, WorkOrderStatus.CANCELLED];
    // Aynı referans anı hem filtrede hem hesaplanan alanda kullanılır.
    const overdueSql = '(wo.dueAt < :now AND wo.status NOT IN (:...closed))';
    const query = this.orders
      .createQueryBuilder('wo')
      .leftJoin('wo.team', 'team')
      .select('wo.id', 'id')
      .addSelect('wo.code', 'code')
      .addSelect('wo.title', 'title')
      .addSelect('wo.description', 'description')
      .addSelect('ST_AsGeoJSON(wo.location)::json', 'location')
      .addSelect('wo.address', 'address')
      .addSelect('wo.reasonCode', 'reasonCode')
      .addSelect('wo.causeCode', 'causeCode')
      .addSelect('wo.rootCauseCode', 'rootCauseCode')
      .addSelect('wo.resolutionCode', 'resolutionCode')
      .addSelect('wo.faultCodeVersion', 'faultCodeVersion')
      .addSelect('wo.priority', 'priority')
      .addSelect('wo.status', 'status')
      .addSelect('wo.teamId', 'teamId')
      .addSelect('wo.dueAt', 'dueAt')
      .addSelect('wo.version', 'version')
      .addSelect('wo.createdById', 'createdById')
      .addSelect('wo.createdAt', 'createdAt')
      .addSelect('wo.updatedAt', 'updatedAt')
      .addSelect('team.id', 'joinedTeamId')
      .addSelect('team.name', 'teamName')
      .addSelect(overdueSql, 'isOverdue')
      .addSelect(
        "CASE wo.priority WHEN 'LOW' THEN 1 WHEN 'MEDIUM' THEN 2 WHEN 'HIGH' THEN 3 WHEN 'URGENT' THEN 4 END",
        'priority_rank',
      )
      .setParameters({ now, closed });
    const search = dto.search?.trim();
    if (search) {
      // LIKE jokerleri arama metninde gerçek karakter olarak ele alınır.
      const escaped = search.replace(
        /[\\%_]/g,
        (character) => `\\${character}`,
      );
      query.andWhere('(wo.code ILIKE :search OR wo.title ILIKE :search)', {
        search: `%${escaped}%`,
      });
    }
    if (dto.status?.length)
      query.andWhere('wo.status IN (:...statuses)', { statuses: dto.status });
    if (dto.priority !== undefined)
      query.andWhere('wo.priority = :priority', { priority: dto.priority });
    if (dto.teamId !== undefined)
      query.andWhere('wo.teamId = :teamId', { teamId: dto.teamId });
    if (dto.overdue === true) query.andWhere(overdueSql);
    if (dto.completedOn !== undefined) {
      const date = dto.completedOn;
      if (
        typeof date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        fail(400, 'Geçersiz tamamlanma günü');
      query.andWhere(
        "EXISTS (SELECT 1 FROM workforce.work_order_status_history h WHERE h.work_order_id=wo.id AND h.to_status='COMPLETED' AND h.changed_at >= (:completedOn::date::timestamp AT TIME ZONE 'Europe/Istanbul') AND h.changed_at < ((:completedOn::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul'))",
        { completedOn: date },
      );
    }

    let column = sortColumns[sortBy];
    let direction: 'ASC' | 'DESC' = sortOrder === 'asc' ? 'ASC' : 'DESC';
    let summary:
      { total: number; inProgress: number; overdue: number } | undefined;
    if (dto.table !== undefined) {
      const filter = new TableQuery(query, dto.table);
      filter.text('orderText', "concat(wo.title, ' ', wo.code)");
      filter.choices(
        'priorities',
        'wo.priority',
        Object.values(WorkOrderPriority),
      );
      filter.choices('states', 'wo.status', Object.values(WorkOrderStatus));
      filter.teams('wo.teamId');
      filter.dates('wo.dueAt');
      filter.choices(
        'deadlines',
        'CASE WHEN ' +
          overdueSql +
          " THEN 'overdue' WHEN wo.status IN (:...closed) THEN 'closed' ELSE 'onTime' END",
        ['overdue', 'closed', 'onTime'],
      );
      ({ column, direction } = filter.finish(
        { ...sortColumns, order: 'wo.title', team: 'team.name' },
        sortBy,
        sortOrder,
      ));
      summary = await query
        .clone()
        .select('COUNT(*)::int', 'total')
        .addSelect(
          "COUNT(*) FILTER (WHERE wo.status = 'IN_PROGRESS')::int",
          'inProgress',
        )
        .addSelect('COUNT(*) FILTER (WHERE ' + overdueSql + ')::int', 'overdue')
        .getRawOne<{ total: number; inProgress: number; overdue: number }>();
    }
    const total = summary?.total ?? (await query.clone().getCount());
    const rows = await query
      .orderBy(column, direction)
      .addOrderBy('wo.id', direction)
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<{
        id: number;
        code: string;
        title: string;
        description: string | null;
        location: GeoPoint | null;
        address: string | null;
        reasonCode: string | null;
        causeCode: string | null;
        rootCauseCode: string | null;
        resolutionCode: string | null;
        faultCodeVersion: string;
        priority: WorkOrderPriority;
        status: WorkOrderStatus;
        teamId: number | null;
        dueAt: Date;
        version: number;
        createdById: number;
        createdAt: Date;
        updatedAt: Date;
        joinedTeamId: number | null;
        teamName: string | null;
        isOverdue: boolean;
        priority_rank: number;
      }>();
    return {
      ...(summary && {
        summary: { inProgress: summary.inProgress, overdue: summary.overdue },
      }),
      data: rows.map(
        ({
          joinedTeamId,
          teamName,
          priority_rank: _rank,
          location,
          ...order
        }) => ({
          ...order,
          location: pointTransformer.from(location),
          team:
            joinedTeamId === null
              ? null
              : { id: joinedTeamId, name: teamName! },
        }),
      ),
      total,
      page,
      limit,
    };
  }

  async findOne(id: number): Promise<WorkOrder> {
    const order = await this.orders.findOneBy({ id });
    if (!order) fail(404, 'İş emri bulunamadı');
    return order;
  }

  async update(id: number, dto: UpdateWorkOrderDto): Promise<WorkOrder> {
    return this.orders.manager.transaction(async (manager) => {
      const repository = manager.getRepository(WorkOrder);
      const order = await repository.findOne({ where: { id } });
      if (!order) fail(404, 'İş emri bulunamadı');
      this.checkVersion(order.version, dto.version);
      if (
        order.status === WorkOrderStatus.COMPLETED ||
        order.status === WorkOrderStatus.CANCELLED
      )
        fail(409, 'Kapanmış iş emri güncellenemez');
      const codeError = faultCodeUpdateError(
        order,
        dto,
        await this.catalog?.selectionNodes(
          {
            faultCodeVersion: dto.faultCodeVersion ?? order.faultCodeVersion,
            ...Object.fromEntries(
              (
                [
                  'reasonCode',
                  'causeCode',
                  'rootCauseCode',
                  'resolutionCode',
                ] as const
              ).map((field) => [
                field,
                dto[field] === undefined ? order[field] : dto[field],
              ]),
            ),
          },
          manager,
          order,
        ),
      );
      if (codeError) fail(400, codeError);
      const changes: Partial<
        Pick<
          WorkOrder,
          | 'title'
          | 'description'
          | 'priority'
          | 'dueAt'
          | 'overdueNotifiedAt'
          | 'reasonCode'
          | 'causeCode'
          | 'rootCauseCode'
          | 'resolutionCode'
          | 'faultCodeVersion'
          | 'location'
          | 'address'
        >
      > = {};
      if (dto.dueAt !== undefined) {
        const dueAt = new Date(dto.dueAt);
        this.checkDueAt(dueAt);
        changes.dueAt = dueAt;
        if (dueAt.getTime() > order.dueAt.getTime())
          changes.overdueNotifiedAt = null;
      }
      if (dto.location !== undefined)
        changes.location = this.locationValue(dto.location);
      if (dto.address !== undefined) changes.address = dto.address;
      if (dto.title !== undefined) changes.title = dto.title;
      if (dto.description !== undefined) changes.description = dto.description;
      if (dto.priority !== undefined) changes.priority = dto.priority;
      if (dto.reasonCode !== undefined) changes.reasonCode = dto.reasonCode;
      if (dto.causeCode !== undefined) changes.causeCode = dto.causeCode;
      if (dto.rootCauseCode !== undefined)
        changes.rootCauseCode = dto.rootCauseCode;
      if (dto.resolutionCode !== undefined)
        changes.resolutionCode = dto.resolutionCode;
      if (dto.faultCodeVersion !== undefined)
        changes.faultCodeVersion = dto.faultCodeVersion;
      // Durum/ekip/kod/oluşturan alanları buradan değişmez. version yalnız koşuldur.
      return this.updateIfVersionMatches(repository, id, dto.version, changes);
    });
  }

  async changeStatus(
    id: number,
    dto: ChangeWorkOrderStatusDto,
  ): Promise<WorkOrder> {
    const actor = requestContext.getStore()?.actor;
    if (!actor) fail(401, 'İşlemi yapan kullanıcı bilgisi eksik');
    const correlationId =
      requestContext.getStore()?.correlationId ?? randomUUID();
    const result = await this.orders.manager.transaction(async (manager) => {
      const repository = manager.getRepository(WorkOrder);
      const order = await repository.findOne({ where: { id } });
      if (!order) fail(404, 'İş emri bulunamadı');
      this.checkVersion(order.version, dto.version);
      // API'deki dinamik rol kontrolü ile mutation arasındaki yarış kapatılır.
      if (order.status !== dto.expectedStatus) this.versionConflict();
      const rule = STATUS_TRANSITIONS[order.status]?.[dto.status];
      if (!rule)
        fail(
          409,
          `İş emri ${STATUS_LABELS[order.status]} durumundan ${STATUS_LABELS[dto.status] ?? dto.status} durumuna alınamaz`,
        );
      if (
        dto.status === WorkOrderStatus.COMPLETED &&
        (!order.rootCauseCode || !order.resolutionCode)
      )
        fail(
          400,
          'İş emrini tamamlamak için Kök Neden Kodu ve Çözüm Kodu seçilmelidir',
        );
      if (dto.status === WorkOrderStatus.COMPLETED)
        await this.checkFaultCodes(order, manager, order);
      const reason = dto.reason?.trim() || null;
      if (rule.reasonRequired && !reason) fail(400, 'İptal nedeni zorunludur');
      if (reason && Array.from(reason).length > 500)
        fail(400, 'Neden en fazla 500 karakter olabilir');
      let teamId = order.teamId;
      let workforceUserIds: number[] = [];
      if (rule.teamAction === 'assign') {
        if (!Number.isInteger(dto.teamId) || !dto.teamId || dto.teamId < 1)
          fail(400, 'Atamada geçerli ekip ID zorunludur');
        const team = await manager.getRepository(Team).findOne({
          where: { id: dto.teamId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!team) fail(404, 'Ekip bulunamadı');
        if (!team.isActive) fail(409, 'Pasif ekibe iş emri atanamaz');
        const active = await manager
          .getRepository(WorkforceUser)
          .createQueryBuilder('person')
          .select(['person.id'])
          .where('person.teamId = :teamId', { teamId: team.id })
          .andWhere('person.isActive = :isActive', { isActive: true })
          .orderBy('person.id', 'ASC')
          .setLock('pessimistic_read')
          .getMany();
        if (active.length === 0) fail(409, 'Ekibin aktif üyesi bulunmuyor');
        teamId = team.id;
        workforceUserIds = active.map((person) => person.id);
      } else if (rule.teamAction === 'clear') teamId = null;
      const fromStatus = order.status;
      const saved = await this.updateIfVersionMatches(
        repository,
        id,
        dto.version,
        { status: dto.status, teamId },
        dto.expectedStatus,
      );
      const history = manager.getRepository(WorkOrderStatusHistory);
      await history.save(
        history.create({
          workOrderId: id,
          fromStatus,
          toStatus: saved.status,
          teamId: saved.teamId,
          reason,
          changedById: actor.id,
        }),
      );
      await manager.query(
        'UPDATE workforce.work_order SET material_version=material_version+1 WHERE id=$1',
        [id],
      );
      const event: WorkOrderEvent = {
        eventId: randomUUID(),
        correlationId,
        workOrderId: saved.id,
        workOrderCode: saved.code,
        teamId: saved.teamId,
        occurredAt: new Date().toISOString(),
        fromStatus: fromStatus,
        toStatus: saved.status,
        workforceUserIds: workforceUserIds,
      };
      const assigned =
        saved.status === WorkOrderStatus.ASSIGNED
          ? { ...event, eventId: randomUUID() }
          : undefined;
      if (this.events) {
        await stageNotifications(manager, [
          { topic: 'workOrderStatusChanged', payload: event },
        ]);
        if (assigned)
          await stageNotifications(manager, [
            { topic: 'workOrderAssigned', payload: assigned },
          ]);
      }
      return { saved, event, assigned };
    });
    if (this.events) {
      const pending = [
        this.events.publish('workOrderStatusChanged', result.event),
      ];
      if (result.assigned)
        pending.push(this.events.publish('workOrderAssigned', result.assigned));
      await Promise.all(pending);
    }
    await this.inventoryEvents?.changed('workOrderMaterialsChanged', id);
    return result.saved;
  }

  async findHistory(id: number) {
    await this.findOne(id);
    const rows = await this.orders.manager
      .getRepository(WorkOrderStatusHistory)
      .createQueryBuilder('history')
      .innerJoinAndSelect('history.changedBy', 'account')
      .select([
        'history.id',
        'history.workOrderId',
        'history.fromStatus',
        'history.toStatus',
        'history.teamId',
        'history.reason',
        'history.changedById',
        'history.changedAt',
        'account.id',
        'account.username',
      ])
      .where('history.workOrderId = :id', { id })
      .orderBy('history.changedAt', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();
    return rows.map((row) => ({
      id: row.id,
      workOrderId: row.workOrderId,
      fromStatus: row.fromStatus,
      toStatus: row.toStatus,
      teamId: row.teamId,
      reason: row.reason,
      changedById: row.changedById,
      changedAt: row.changedAt,
      changedBy: { id: row.changedBy.id, username: row.changedBy.username },
    }));
  }

  private versionConflict(): never {
    fail(
      409,
      'Kayıt siz düzenlerken değişti, sayfayı yenileyin',
      'WORK_ORDER_VERSION_CONFLICT',
    );
  }

  private checkVersion(current: number, requested: number): void {
    if (current !== requested) this.versionConflict();
  }

  private async updateIfVersionMatches(
    repository: Repository<WorkOrder>,
    id: number,
    version: number,
    changes: Partial<
      Pick<
        WorkOrder,
        | 'title'
        | 'description'
        | 'priority'
        | 'dueAt'
        | 'status'
        | 'teamId'
        | 'overdueNotifiedAt'
        | 'reasonCode'
        | 'causeCode'
        | 'rootCauseCode'
        | 'resolutionCode'
        | 'faultCodeVersion'
        | 'location'
        | 'address'
      >
    >,
    expectedStatus?: WorkOrderStatus,
  ): Promise<WorkOrder> {
    // Okuma anındaki kontrol tek başına yeterli değildir. PostgreSQL, bekleyen
    // UPDATE'in WHERE koşulunu satırın güncel sürümü üzerinde tekrar değerlendirir.
    // Sürümü aynı SQL'de bir artırırız; save() ile ikinci güncelleme yapılmaz.
    const query = repository
      .createQueryBuilder()
      .update(WorkOrder)
      .set({
        ...changes,
        version: () => '"version" + 1',
        updatedAt: () => 'CURRENT_TIMESTAMP',
      })
      .where('"id" = :id', { id })
      .andWhere('"version" = :version', { version });
    if (expectedStatus !== undefined)
      query.andWhere('"status" = :expectedStatus', { expectedStatus });
    const result = await query.execute();
    if (result.affected !== 1) this.versionConflict();
    // Transaction bitene kadar UPDATE satır kilidini tutar; kendi yeni sürümümüz okunur.
    return repository.findOneByOrFail({ id });
  }

  private async checkFaultCodes(
    dto: FaultSelection,
    manager: EntityManager,
    current?: FaultSelection,
  ): Promise<void> {
    const nodes = await this.catalog?.selectionNodes(dto, manager, current);
    const error = faultCodeError(dto, nodes, current);
    if (error) fail(400, error);
  }

  private locationValue(value: Point | null | undefined): Point | null {
    if (value == null) return null;
    try {
      return normalizePoint(value);
    } catch {
      return fail(400, 'Konum Türkiye sınırları dışında');
    }
  }

  private checkDueAt(dueAt: Date): void {
    if (!Number.isFinite(dueAt.getTime()) || dueAt.getTime() < Date.now())
      fail(400, 'Son tarih geçerli bir tarih olmalı ve geçmişte olmamalıdır');
  }
}
