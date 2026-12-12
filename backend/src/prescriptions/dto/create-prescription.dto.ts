import {
  Matches,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreatePrescriptionDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(200)
  medication!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(200)
  dosage!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(200)
  frequency!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  duration?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  instructions?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  startsAt?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  endsAt?: string;

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(43_200)
  intervalMinutes?: number;

  @IsOptional()
  @IsUUID()
  medicalRecordId?: string;

  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  accessToken!: string;
  @IsOptional() @IsUUID() clientEventId?: string;
  @IsOptional() @IsString() @MaxLength(120) administrationRoute?: string;
}
