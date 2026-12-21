import {
  ensureStaffCoverage,
  lockForStaffChange,
} from '../teams/team-staffing.js';
import { peoplePage } from '../common/directory-pages.js';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
import { Shift } from '../shifts/entities/shift.entity.js';
import { HttpStatus, Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectRepository } from '@nestjs/typeorm';
import {
  FindOptionsWhere,
  ILike,
  In,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { CreateWorkforceUserDto } from './dto/create-workforce_user.dto.js';
import { QueryWorkforceUsersDto } from './dto/query-workforce_users.dto.js';
import { UpdateWorkforceUserDto } from './dto/update-workforce_user.dto.js';
import { WorkforceUser } from './entities/workforce_user.entity.js';
import { Team } from '../teams/entities/team.entity.js';

// İlişkili ekibin yalnızca kimliği ve adı dışarı çıkar.
const personSelect = {
  id: true,
  firstName: true,
  lastName: true,
  registrationNumber: true,
  phone: true,
  isActive: true,
  teamId: true,
  createdAt: true,
  updatedAt: true,
  team: { id: true, name: true },
} as const;

export interface WorkforceImportRow {
  row: number;
  person: CreateWorkforceUserDto;
}

@Injectable()
export class WorkforceUsersService {
  constructor(
    @InjectRepository(WorkforceUser)
    private readonly workforceUserRepository: Repository<WorkforceUser>,
  ) {}

  async create(
    createWorkforceUserDto: CreateWorkforceUserDto,
  ): Promise<WorkforceUser> {
    // 1. Aynı sicil numarasına sahip bir personel var mı kontrol et
    const existingWorkforceUser = await this.workforceUserRepository.findOne({
      where: { registrationNumber: createWorkforceUserDto.registrationNumber },
    });

    // 2. Varsa GlobalExceptionFilter'ın beklediği formatta 409 fırlat
    if (existingWorkforceUser) {
      throw new RpcException({
        statusCode: HttpStatus.CONFLICT, // 409
        message: 'Bu sicil numarasıyla kayıtlı bir personel zaten var.',
      });
    }

    // 3. Yoksa personeli oluştur ve veritabanına kaydet
    const newWorkforceUser = this.workforceUserRepository.create({
      firstName: createWorkforceUserDto.firstName,
      lastName: createWorkforceUserDto.lastName,
      registrationNumber: createWorkforceUserDto.registrationNumber,
      phone: createWorkforceUserDto.phone ?? null,
      teamId: null,
      team: null,
    });

    return this.saveWorkforceUser(newWorkforceUser);
  }

  async importCsv(rows: WorkforceImportRow[]): Promise<{ imported: number }> {
    if (requestContext.getStore()?.actor?.role !== AccountRole.ADMIN) {
      throw new RpcException({
        statusCode: HttpStatus.FORBIDDEN,
        message: 'Bu işlem için yetkiniz yok',
      });
    }
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 500) {
      throw new RpcException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'CSV 1 ile 500 arasında personel satırı içermelidir.',
      });
    }

    const occurrences = new Map<string, number>();
    for (const { person } of rows) {
      occurrences.set(
        person.registrationNumber,
        (occurrences.get(person.registrationNumber) ?? 0) + 1,
      );
    }

    try {
      return await this.workforceUserRepository.manager.transaction(
        async (manager) => {
          const repository = manager.getRepository(WorkforceUser);
          const existing = new Set(
            (
              await repository.find({
                where: { registrationNumber: In([...occurrences.keys()]) },
                select: { registrationNumber: true },
              })
            ).map(({ registrationNumber }) => registrationNumber),
          );
          const details = rows.flatMap(({ row, person }) => {
            const messages = [];
            if ((occurrences.get(person.registrationNumber) ?? 0) > 1)
              messages.push(
                'Bu sicil numarası dosyada birden fazla kez kullanılmış.',
              );
            if (existing.has(person.registrationNumber))
              messages.push(
                'Bu sicil numarasıyla kayıtlı bir personel zaten var.',
              );
            return messages.length ? [{ row, messages }] : [];
          });

          if (details.length) {
            throw new RpcException({
              statusCode: HttpStatus.CONFLICT,
              message: 'CSV satırlarında sicil numarası çakışması var.',
              details,
            });
          }

          await repository.insert(
            rows.map(({ person }) => ({
              firstName: person.firstName,
              lastName: person.lastName,
              registrationNumber: person.registrationNumber,
              phone: person.phone ?? null,
              teamId: null,
            })),
          );
          return { imported: rows.length };
        },
      );
    } catch (error: unknown) {
      if (
        error instanceof QueryFailedError &&
        error.driverError.code === '23505'
      ) {
        throw new RpcException({
          statusCode: HttpStatus.CONFLICT,
          message:
            'Bir sicil numarası eşzamanlı işlemde kaydedildi. CSV dosyasını kontrol edin.',
        });
      }
      throw error;
    }
  }

  async findAll(queryWorkforceUsersDto: QueryWorkforceUsersDto = {}): Promise<{
    data: WorkforceUser[];
    total: number;
    page: number;
    limit: number;
  }> {
    if (queryWorkforceUsersDto.table !== undefined)
      return peoplePage(this.workforceUserRepository, queryWorkforceUsersDto);
    const page = queryWorkforceUsersDto.page ?? 1;
    const limit = queryWorkforceUsersDto.limit ?? 10;
    const { search, isActive } = queryWorkforceUsersDto;

    // 1. Dinamik filtre (where) koşullarını hazırla
    const activeFilter: FindOptionsWhere<WorkforceUser> =
      isActive === undefined ? {} : { isActive };
    const searchText = search?.trim();
    // Dizi elemanları OR, eleman içindeki alanlar AND ile birleşir.
    // Aktiflik filtresi tüm arama dallarına uygulanır.
    const where:
      FindOptionsWhere<WorkforceUser> | FindOptionsWhere<WorkforceUser>[] =
      searchText
        ? [
            { ...activeFilter, firstName: ILike(`%${searchText}%`) },
            { ...activeFilter, lastName: ILike(`%${searchText}%`) },
            { ...activeFilter, registrationNumber: ILike(`%${searchText}%`) },
          ]
        : activeFilter;

    // 2. Kayıtları ve filtreye uyan toplam sayıyı (total) tek sorguda çek
    const [data, total] = await this.workforceUserRepository.findAndCount({
      where,
      relations: { team: true },
      select: personSelect,
      order: {
        createdAt: 'DESC', // En yeniden eskiye sıralama
        id: 'DESC', // Aynı tarihteki kayıtlar için kararlı sayfalama sırası.
      },
      skip: (page - 1) * limit, // Kaç kayıt atlanacak
      take: limit, // Kaç kayıt alınacak
    });

    // 3. P2 yanıt biçiminde dön
    return {
      data,
      total,
      page,
      limit,
    };
  }

  async findOne(id: number): Promise<WorkforceUser> {
    // 1. ID ile personeli veritabanında ara
    const workforceUser = await this.workforceUserRepository.findOne({
      where: { id },
      relations: { team: true },
      select: personSelect,
    });

    // 2. Yoksa GlobalExceptionFilter'ın beklediği formatta 404 fırlat
    if (!workforceUser) {
      throw new RpcException({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Personel bulunamadı.',
      });
    }

    // 3. Varsa personeli dön
    return workforceUser;
  }

  async update(
    id: number,
    updateWorkforceUserDto: UpdateWorkforceUserDto,
  ): Promise<WorkforceUser> {
    // Üyelik işlemleriyle aynı personel kilidini kullanır. Normal bir profil
    // güncellemesi eşzamanlı atamanın team_id değerini geri ezemez.
    return this.workforceUserRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(WorkforceUser);
      // 1. Personeli kilitleyerek getir; yoksa 404 döndür.
      const deactivating = updateWorkforceUserDto.isActive === false;
      const workforceUser = deactivating
        ? await lockForStaffChange(manager, id)
        : await repository.findOne({
            where: { id },
            lock: { mode: 'pessimistic_write' },
          });
      if (!workforceUser) {
        throw new RpcException({
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Personel bulunamadı.',
        });
      }

      if (deactivating) await ensureStaffCoverage(manager, workforceUser);
      // 2. Sicil değişiyorsa yeni değerin başka personelde kullanılmadığını doğrula.
      if (
        updateWorkforceUserDto.registrationNumber !== undefined &&
        updateWorkforceUserDto.registrationNumber !==
          workforceUser.registrationNumber
      ) {
        const existingWorkforceUser = await repository.findOne({
          where: {
            registrationNumber: updateWorkforceUserDto.registrationNumber,
          },
        });
        if (existingWorkforceUser) {
          throw new RpcException({
            statusCode: HttpStatus.CONFLICT,
            message: 'Bu sicil numarasıyla kayıtlı bir personel zaten var.',
          });
        }
      }

      // 3. Yalnızca gönderilen (undefined olmayan) alanları güncelle
      if (updateWorkforceUserDto.firstName !== undefined) {
        workforceUser.firstName = updateWorkforceUserDto.firstName;
      }
      if (updateWorkforceUserDto.lastName !== undefined) {
        workforceUser.lastName = updateWorkforceUserDto.lastName;
      }
      if (updateWorkforceUserDto.registrationNumber !== undefined) {
        workforceUser.registrationNumber =
          updateWorkforceUserDto.registrationNumber;
      }
      if (updateWorkforceUserDto.phone !== undefined) {
        workforceUser.phone = updateWorkforceUserDto.phone;
      }
      if (updateWorkforceUserDto.isActive !== undefined) {
        workforceUser.isActive = updateWorkforceUserDto.isActive;
      }

      // 4. Kaydet ve güncel personeli dön (save metodu updatedAt alanını otomatik günceller)
      const saved = await this.saveWorkforceUser(workforceUser, repository);
      saved.team =
        saved.teamId === null
          ? null
          : await manager.getRepository(Team).findOne({
              where: { id: saved.teamId },
              select: { id: true, name: true },
            });
      return saved;
    });
  }

  async remove(id: number): Promise<{ deleted: boolean; id: number }> {
    return this.workforceUserRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(WorkforceUser);
      const person = await lockForStaffChange(manager, id);
      if (!person)
        throw new RpcException({
          statusCode: 404,
          message: 'Personel bulunamadı.',
        });
      if (
        await manager.getRepository(Shift).existsBy({ workforceUserId: id })
      ) {
        throw new RpcException({
          statusCode: 409,
          message: 'Vardiyası olan personel silinemez',
        });
      }
      await ensureStaffCoverage(manager, person);
      try {
        await repository.remove(person);
      } catch (error: unknown) {
        // API dışından yazılan kayıtlar da FK ile korunur; ham DB hatası taşınmaz.
        if (
          error instanceof QueryFailedError &&
          error.driverError.code === '23503' &&
          error.driverError.constraint === 'FK_shift_workforce_user'
        ) {
          throw new RpcException({
            statusCode: 409,
            message: 'Vardiyası olan personel silinemez',
          });
        }
        throw error;
      }
      return { deleted: true, id };
    });
  }

  private async saveWorkforceUser(
    person: WorkforceUser,
    repository: Repository<WorkforceUser> = this.workforceUserRepository,
  ): Promise<WorkforceUser> {
    try {
      return await repository.save(person);
    } catch (error: unknown) {
      // Eşzamanlı istekler ön kontrolden sonra UNIQUE kısıtında çakışabilir.
      if (
        error instanceof QueryFailedError &&
        'code' in error.driverError &&
        error.driverError.code === '23505'
      ) {
        throw new RpcException({
          statusCode: HttpStatus.CONFLICT,
          message: 'Bu sicil numarasıyla kayıtlı bir personel zaten var.',
        });
      }
      throw error;
    }
  }
}
