import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateTeamDto } from './create-team.dto.js';

export class UpdateTeamDto extends PartialType(
  OmitType(CreateTeamDto, ['memberIds'] as const),
) {
  id: number;
  isActive?: boolean; // Ekibi aktif/pasif duruma çekebilmek için eklendi
}
