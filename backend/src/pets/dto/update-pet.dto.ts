import { PetSpecies } from '@prisma/client';
import { Matches, MaxLength, IsDateString, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class UpdatePetDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsEnum(PetSpecies)
  species?: PetSpecies;

  @IsOptional()
  @IsString()
  breed?: string;

  @IsOptional()
  @IsDateString()
  birthDate?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{15}$/)
  microchip?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  sex?: string;
  @IsOptional()
  @IsString()
  @MaxLength(120)
  coat?: string;
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  chronicConditions?: string;
}
