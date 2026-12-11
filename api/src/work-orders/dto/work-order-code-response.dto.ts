import { ApiProperty } from '@nestjs/swagger';
export class WorkOrderCodeResponseDto {
  @ApiProperty({ example: 'ARZ-01' }) id: string;
  @ApiProperty({ example: 'ARZ-01' }) code: string;
  @ApiProperty({ type: String, nullable: true, maxLength: 100 }) mappingCode:
    string | null;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt: string;
  @ApiProperty({ type: String, nullable: true }) updatedBy: string | null;
  @ApiProperty({
    enum: ['reasonCode', 'causeCode', 'rootCauseCode', 'resolutionCode'],
  })
  field: string;
  @ApiProperty({ type: String, nullable: true }) parentId: string | null;
  @ApiProperty() name: string;
  @ApiProperty() nameEn: string;
  @ApiProperty() description: string;
  @ApiProperty() descriptionEn: string;
  @ApiProperty() isActive: boolean;
  @ApiProperty() active: boolean;
}
export class WorkOrderCodePageDto {
  @ApiProperty({ type: [WorkOrderCodeResponseDto] })
  data: WorkOrderCodeResponseDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() revision: number;
}
