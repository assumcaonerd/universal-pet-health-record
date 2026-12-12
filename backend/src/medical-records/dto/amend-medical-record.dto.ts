import { IsString, IsInt, Min, MaxLength, Matches } from 'class-validator';
import { ClinicalFieldsDto } from './clinical-fields.dto';
export class AmendMedicalRecordDto extends ClinicalFieldsDto {
  @Matches(/^[A-Za-z0-9_-]{43}$/) accessToken!: string;
  @IsInt() @Min(1) expectedVersion!: number;
  @IsString() @Matches(/\S/) @MaxLength(500) reason!: string;
}
