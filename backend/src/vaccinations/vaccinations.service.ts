import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { clinicalWrite, author } from '../access-grants/clinical-access';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVaccinationDto } from './dto/create-vaccination.dto';

@Injectable()
export class VaccinationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForOwner(ownerId: string, petId: string) {
    const pet = await this.prisma.pet.findFirst({ where: { id: petId, primaryOwnerId: ownerId } });
    if (!pet) throw new NotFoundException('Pet not found');
    return this.prisma.vaccination.findMany({
      where: { petId },
      include: { veterinarian: author },
      orderBy: { dateAdministered: 'desc' },
    });
  }

  async create(veterinarianId: string, petId: string, dto: CreateVaccinationDto) {
    if (dto.nextDueDate && Date.parse(dto.nextDueDate) <= Date.parse(dto.dateAdministered))
      throw new BadRequestException();
    return clinicalWrite(
      this.prisma,
      veterinarianId,
      petId,
      'Vaccination',
      dto,
      async (tx, accessGrantId) => {
        const vaccination = await tx.vaccination.create({
          include: { veterinarian: author },
          data: {
            petId,
            veterinarianId,
            organizationId: dto.organizationId,
            vaccineName: dto.vaccineName,
            manufacturer: dto.manufacturer,
            batchNumber: dto.batchNumber,
            dateAdministered: new Date(dto.dateAdministered),
            nextDueDate: dto.nextDueDate ? new Date(dto.nextDueDate) : undefined,
          },
        });
        await tx.auditEvent.create({
          data: {
            actorId: veterinarianId,
            action: 'VACCINATION_RECORDED',
            entityType: 'Vaccination',
            entityId: vaccination.id,
            metadata: { petId, accessGrantId },
          },
        });
        return vaccination;
      },
    );
  }
}
