import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class InviteUserDto {
  @ApiProperty({ example: 'Tran Thi B' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'staff@acme.com' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ description: 'Initial password (min 8)', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;

  @ApiPropertyOptional({ enum: ['ADMIN', 'STAFF'], default: 'STAFF' })
  @IsOptional()
  @IsIn(['ADMIN', 'STAFF']) // SUPER_ADMIN chỉ có một: chủ công ty
  role?: 'ADMIN' | 'STAFF';
}
