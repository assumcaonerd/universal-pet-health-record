import { Matches, IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateVaccinationDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(160)
  vaccineName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  manufacturer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  batchNumber?: string;

  @IsDateString({ strict: true })
  dateAdministered!: string;

  @IsOptional()
  @IsDateString({ strict: true })
  nextDueDate?: string;

  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  accessToken!: string;
  @IsOptional() @IsUUID() clientEventId?: string;
}
