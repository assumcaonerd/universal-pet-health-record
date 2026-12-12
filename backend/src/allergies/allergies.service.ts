import { ForbiddenException, Injectable } from '@nestjs/common';
import { Tx, clinicalWrite } from '../access-grants/clinical-access';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAllergyDto } from './dto/create-allergy.dto';

@Injectable()
export class AllergiesService {
  constructor(private readonly prisma: PrismaService) {}

  private async requireOwner(petId: string, userId: string) {
    const pet = await this.prisma.pet.findFirst({ where: { id: petId, primaryOwnerId: userId } });
    if (!pet) throw new ForbiddenException('Pet access denied');
  }

  async list(userId: string, petId: string) {
    await this.requireOwner(petId, userId);
    return this.prisma.allergy.findMany({ where: { petId }, orderBy: { createdAt: 'desc' } });
  }

  async create(userId: string, petId: string, dto: CreateAllergyDto) {
    const write = async (tx: Tx) => {
      const allergy = await tx.allergy.create({
        data: {
          petId,
          allergen: dto.allergen,
          reaction: dto.reaction,
          severity: dto.severity ?? 'MODERATE',
          authorId: userId,
        },
      });

      await tx.auditEvent.create({
        data: {
          actorId: userId,
          action: 'ALLERGY_CREATED',
          entityType: 'Allergy',
          entityId: allergy.id,
          metadata: { petId, severity: allergy.severity },
        },
      });
      return allergy;
    };
    const own = await this.prisma.pet.findFirst({ where: { id: petId, primaryOwnerId: userId } });
    return own
      ? this.prisma.$transaction(write)
      : clinicalWrite(this.prisma, userId, petId, 'Allergy', dto, write);
  }

  async deactivate(userId: string, petId: string, allergyId: string) {
    await this.requireOwner(petId, userId);
    const allergy = await this.prisma.allergy.findFirst({ where: { id: allergyId, petId } });
    if (!allergy) throw new ForbiddenException('Allergy not found for pet');

    const updated = await this.prisma.allergy.update({ where: { id: allergyId }, data: { active: false } });
    await this.prisma.auditEvent.create({
      data: {
        actorId: userId,
        action: 'ALLERGY_DEACTIVATED',
        entityType: 'Allergy',
        entityId: allergyId,
        metadata: { petId },
      },
    });
    return updated;
  }
}
