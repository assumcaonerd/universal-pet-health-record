import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePetDto } from './dto/create-pet.dto';
import { UpdatePetDto } from './dto/update-pet.dto';

@Injectable()
export class PetsService {
  constructor(private readonly prisma: PrismaService) {}

  listForOwner(ownerId: string) {
    return this.prisma.pet.findMany({ where: { primaryOwnerId: ownerId }, orderBy: { createdAt: 'desc' } });
  }

  reminders(ownerId: string) {
    return this.prisma.pet.findMany({
      where: { primaryOwnerId: ownerId },
      select: {
        id: true,
        vaccinations: {
          where: { nextDueDate: { not: null } },
          select: { id: true, vaccineName: true, nextDueDate: true, batchNumber: true },
        },
        prescriptions: {
          where: { startsAt: { not: null }, endsAt: { gt: new Date() }, intervalMinutes: { not: null } },
          select: {
            id: true, medication: true, dosage: true, frequency: true, instructions: true,
            prescribedAt: true, startsAt: true, endsAt: true, intervalMinutes: true,
          },
        },
        medicalRecords: {
          where: { followUpAt: { not: null } },
          select: { id: true, type: true, occurredAt: true, followUpAt: true },
        },
      },
    });
  }

  async getForOwner(id: string, ownerId: string) {
    const pet = await this.prisma.pet.findUnique({ where: { id } });
    if (!pet) throw new NotFoundException('Pet not found');
    if (pet.primaryOwnerId !== ownerId) throw new ForbiddenException('You do not have access to this pet');
    return pet;
  }

  async create(ownerId: string, dto: CreatePetDto) {
    const pet = await this.prisma.pet.create({
      data: {
        ...dto,
        birthDate: dto.birthDate ? new Date(dto.birthDate) : undefined,
        primaryOwnerId: ownerId,
      },
    });
    await this.audit(ownerId, 'PET_CREATED', pet.id, { version: pet.version });
    return pet;
  }

  async update(id: string, ownerId: string, dto: UpdatePetDto) {
    const pet = await this.getForOwner(id, ownerId);
    const updated = await this.prisma.pet.update({
      where: { id },
      data: {
        ...dto,
        birthDate: dto.birthDate ? new Date(dto.birthDate) : undefined,
        version: { increment: 1 },
      },
    });
    await this.audit(ownerId, 'PET_UPDATED', id, { previousVersion: pet.version, version: updated.version });
    return updated;
  }

  async remove(id: string, ownerId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Pet" WHERE "id"=${id} AND "primaryOwnerId"=${ownerId} FOR UPDATE`;
      const pet = await tx.pet.findFirst({
        where: { id, primaryOwnerId: ownerId },
        select: {
          _count: {
            select: {
              medicalRecords: true,
              allergies: true,
              attachments: true,
              prescriptions: true,
              vaccinations: true,
            },
          },
        },
      });
      if (!pet) throw new ForbiddenException();
      if (Object.values(pet._count).some((n) => n > 0))
        throw new ConflictException('Clinical history must be preserved');
      await tx.pet.delete({ where: { id } });
      await tx.auditEvent.create({
        data: { actorId: ownerId, action: 'PET_DELETED', entityType: 'Pet', entityId: id },
      });
      return { deleted: true };
    });
  }

  private audit(actorId: string, action: string, entityId: string, metadata?: Prisma.InputJsonValue) {
    return this.prisma.auditEvent.create({
      data: { actorId, action, entityType: 'Pet', entityId, metadata },
    });
  }
}
