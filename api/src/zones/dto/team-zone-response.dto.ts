import { ApiProperty } from '@nestjs/swagger';
import { PutTeamZoneDto } from './put-team-zone.dto.js';
export class ZoneMatchDto {
  @ApiProperty({ example: 1 }) teamId: number;
  @ApiProperty({ example: 'Merkez Ekip' }) teamName: string;
}
export class TeamZoneResponseDto extends PutTeamZoneDto {
  @ApiProperty() id: number;
  @ApiProperty() teamId: number;
  @ApiProperty() teamName: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: string;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt: string;
}
