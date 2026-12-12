import { IsOptional, IsString, IsUUID, IsDateString, MaxLength, Matches, IsNotEmpty } from 'class-validator';
import { ClinicalFieldsDto } from './clinical-fields.dto';
export class CreateMedicalRecordDto extends ClinicalFieldsDto {
  @Matches(/^[A-Za-z0-9_-]{43}$/) accessToken!: string;
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(80) type!: string;
  @IsDateString({ strict: true }) occurredAt!: string;
  @IsOptional() @IsDateString({ strict: true }) followUpAt?: string;
  @IsOptional() @IsUUID() organizationId?: string;
}
