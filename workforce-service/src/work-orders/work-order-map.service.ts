import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { parseMapBounds } from '../common/geo/map-bounds.js';
import { pointTransformer } from '../common/geo/point.transformer.js';
import type { GeoPoint } from '../common/geo/point.transformer.js';
import { WorkOrder } from './entities/work-order.entity.js';
import { WorkOrderPriority, WorkOrderStatus } from './work-order.enums.js';
import type {
  QueryNearbyWorkOrdersDto,
  QueryWorkOrderMapDto,
} from './dto/query-work-order-map.dto.js';

const OPEN_STATUSES = [
  WorkOrderStatus.OPEN,
  WorkOrderStatus.ASSIGNED,
  WorkOrderStatus.IN_PROGRESS,
];
const MAP_LIMIT = 2000;
interface RawMapItem {
  id: number;
  code: string;
  title: string;
  priority: WorkOrderPriority;
  status: WorkOrderStatus;
  teamId: number | null;
  dueAt: Date;
  location: GeoPoint;
  address: string | null;
  isOverdue: boolean;
}
const centerSql = 'ST_SetSRID(ST_MakePoint(:lng,:lat),4326)::geography';

function fail(message: string): never {
  throw new RpcException({ statusCode: 400, message });
}

@Injectable()
export class WorkOrderMapService {
  constructor(
    @InjectRepository(WorkOrder) private readonly orders: Repository<WorkOrder>,
  ) {}

  private baseQuery() {
    return this.orders
      .createQueryBuilder('wo')
      .select('wo.id', 'id')
      .addSelect('wo.code', 'code')
      .addSelect('wo.title', 'title')
      .addSelect('wo.priority', 'priority')
      .addSelect('wo.status', 'status')
      .addSelect('wo.teamId', 'teamId')
      .addSelect('wo.dueAt', 'dueAt')
      .addSelect('wo.address', 'address')
      .addSelect('ST_AsGeoJSON(wo.location)::json', 'location')
      .addSelect(
        '(wo.dueAt < :now AND wo.status IN (:...openStatuses))',
        'isOverdue',
      )
      .where('wo.location IS NOT NULL')
      .andWhere('wo.status <> :cancelledStatus', {
        cancelledStatus: WorkOrderStatus.CANCELLED,
      })
      .setParameters({ now: new Date(), openStatuses: OPEN_STATUSES });
  }

  async map(dto: QueryWorkOrderMapDto) {
    let bounds: ReturnType<typeof parseMapBounds>;
    try {
      bounds = parseMapBounds(dto?.bbox);
    } catch (error) {
      fail(error instanceof Error ? error.message : 'Geçersiz bbox');
    }
    // TCP tarafında da doğrula; HTTP doğrulamasına bağımlı SQL üretme.
    if (
      dto.status !== undefined &&
      (!Array.isArray(dto.status) ||
        dto.status.length === 0 ||
        dto.status.some(
          (status) => !Object.values(WorkOrderStatus).includes(status),
        ))
    )
      fail('Geçersiz status');
    if (
      dto.priority !== undefined &&
      !Object.values(WorkOrderPriority).includes(dto.priority)
    )
      fail('Geçersiz priority');
    if (
      dto.teamId !== undefined &&
      (!Number.isSafeInteger(dto.teamId) || dto.teamId < 1)
    )
      fail('Geçersiz teamId');
    if (dto.overdue !== undefined && typeof dto.overdue !== 'boolean')
      fail('Geçersiz overdue');
    const [minLng, minLat, maxLng, maxLat] = bounds;
    // geography GIST indeksiyle önce kapsayan daireyi tara, sonra düz bbox'u kesin uygula.
    // 112 km/derece üst sınırı Türkiye'de her iki ekseni kapsar; +1 m sayısal paydır.
    // location::geometry tek başına kullanılırsa mevcut geography indeksi kullanılamaz.
    const prefilterRadius =
      (112000 * Math.hypot(maxLng - minLng, maxLat - minLat)) / 2 + 1;
    const query = this.baseQuery()
      .andWhere(`ST_DWithin(wo.location, ${centerSql}, :prefilterRadius)`)
      .andWhere(
        'ST_Intersects(wo.location::geometry, ST_MakeEnvelope(:minLng,:minLat,:maxLng,:maxLat,4326))',
      )
      .setParameters({
        minLng,
        minLat,
        maxLng,
        maxLat,
        lng: (minLng + maxLng) / 2,
        lat: (minLat + maxLat) / 2,
        prefilterRadius,
      });
    if (dto.status !== undefined)
      query.andWhere('wo.status IN (:...statuses)', { statuses: dto.status });
    if (dto.priority !== undefined)
      query.andWhere('wo.priority = :priority', { priority: dto.priority });
    if (dto.teamId !== undefined)
      query.andWhere('wo.teamId = :teamId', { teamId: dto.teamId });
    if (dto.overdue === true)
      query.andWhere('wo.dueAt < :now AND wo.status IN (:...openStatuses)');
    const rows = await query
      .orderBy('wo.id', 'ASC')
      .limit(MAP_LIMIT + 1)
      .getRawMany<RawMapItem>();
    return {
      items: rows.slice(0, MAP_LIMIT).map((row) => this.item(row)),
      truncated: rows.length > MAP_LIMIT,
    };
  }

  async nearby(dto: QueryNearbyWorkOrdersDto) {
    if (
      !dto ||
      typeof dto.lat !== 'number' ||
      typeof dto.lng !== 'number' ||
      !Number.isFinite(dto.lat) ||
      !Number.isFinite(dto.lng) ||
      dto.lat < 35.8 ||
      dto.lat > 42.2 ||
      dto.lng < 25.6 ||
      dto.lng > 44.9
    )
      fail('Konum Türkiye sınırları dışında');
    const radius = dto.radius === undefined ? 5000 : dto.radius;
    if (
      typeof radius !== 'number' ||
      !Number.isFinite(radius) ||
      radius < 1 ||
      radius > 50000
    )
      fail('radius 1–50000 metre arasında olmalı');
    const rows = await this.baseQuery()
      .andWhere('wo.status IN (:...openStatuses)')
      .andWhere(`ST_DWithin(wo.location, ${centerSql}, :radius)`)
      .addSelect(`ST_Distance(wo.location, ${centerSql})`, 'distanceM')
      .setParameters({ lat: dto.lat, lng: dto.lng, radius })
      .orderBy('"distanceM"', 'ASC')
      .addOrderBy('wo.id', 'ASC')
      .limit(50)
      .getRawMany<RawMapItem & { distanceM: number }>();
    return {
      items: rows.map((row) => ({
        ...this.item(row),
        distanceM: Number(row.distanceM),
      })),
    };
  }

  private item(row: RawMapItem) {
    return {
      id: row.id,
      code: row.code,
      title: row.title,
      priority: row.priority,
      status: row.status,
      teamId: row.teamId,
      dueAt: row.dueAt,
      location: pointTransformer.from(row.location)!,
      address: row.address,
      isOverdue: row.isOverdue,
    };
  }
}
