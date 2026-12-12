import {
  IsOptional,
  IsString,
  IsInt,
  IsNumber,
  IsPositive,
  MaxLength,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
export class ClinicalFieldsDto {
  @IsOptional() @IsUUID() clientEventId?: string;
  @IsOptional() @IsString() @MaxLength(2000) chiefComplaint?: string;
  @IsOptional() @IsString() @MaxLength(8000) anamnesis?: string;
  @IsOptional() @IsNumber() @IsPositive() weightKg?: number;
  @IsOptional() @IsNumber() temperatureC?: number;
  @IsOptional() @IsInt() @Min(0) @Max(2147483647) heartRateBpm?: number;
  @IsOptional() @IsInt() @Min(0) @Max(2147483647) respiratoryRatePerMin?: number;
  @IsOptional() @IsString() @MaxLength(8000) physicalExam?: string;
  @IsOptional() @IsString() @MaxLength(4000) suspectedDiagnosis?: string;
  @IsOptional() @IsString() @MaxLength(4000) clinicalPlan?: string;
  @IsOptional() @IsString() @MaxLength(4000) diagnosis?: string;
  @IsOptional() @IsString() @MaxLength(4000) treatment?: string;
  @IsOptional() @IsString() @MaxLength(8000) notes?: string;
}
