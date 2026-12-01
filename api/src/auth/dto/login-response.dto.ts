import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountRole } from '../../accounts/account-role.js';

export class AuthUserDto {
  @ApiProperty() id: number;
  @ApiProperty() username: string;
  @ApiProperty({ enum: AccountRole }) role: AccountRole;
}

export class LoginResponseDto {
  @ApiPropertyOptional() rememberMe?: boolean;
  @ApiPropertyOptional({ format: 'date-time' }) sessionExpiresAt?: string;

  @ApiProperty({ description: 'Bearer token; loglara yazılmamalıdır' })
  accessToken: string;
  @ApiProperty({ description: 'Geçerlilik süresi, saniye', example: 900 })
  expiresIn: number;
  @ApiProperty({ type: AuthUserDto }) user: AuthUserDto;
}
