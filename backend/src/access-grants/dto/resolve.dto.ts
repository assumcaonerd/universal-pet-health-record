import { IsOptional, Matches } from 'class-validator';
export class ResolveDto {
  @Matches(/^[A-Za-z0-9_-]{43}$/) accessToken!: string;
  @IsOptional() @Matches(/^[0-9]{15}$/) microchip?: string;
}
