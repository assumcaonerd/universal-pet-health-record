import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { AllergySeverity, PetSpecies, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PushSyncEventDto } from './dto/push-sync-event.dto';

@Injectable()
export class SyncService {
  constructor(private readonly prisma: PrismaService) {}

  private petPatch(payload?: Record<string, unknown>) {
    if (!payload) return {};
    const allowed = [
      'name',
      'species',
      'breed',
      'birthDate',
      'microchip',
      'sex',
      'coat',
      'chronicConditions',
    ] as const;
    const patch: Record<string, unknown> = {};
    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(payload, key)) patch[key] = payload[key];
    }
    if (
      Object.values(patch).some((v) => v !== null && typeof v !== 'string') ||
      ('name' in patch && !String(patch.name ?? '').trim()) ||
      (patch.microchip != null && !/^[0-9]{15}$/.test(String(patch.microchip))) ||
      ('species' in patch && !Object.values(PetSpecies).includes(patch.species as PetSpecies)) ||
      (patch.birthDate != null && !Number.isFinite(Date.parse(String(patch.birthDate))))
    )
      throw new BadRequestException('Invalid pet fields');
    if (typeof patch.birthDate === 'string') patch.birthDate = new Date(patch.birthDate);
    return patch;
  }

  private parseAllergySeverity(value: unknown): AllergySeverity | null {
    if (typeof value !== 'string') return null;
    return (Object.values(AllergySeverity) as string[]).includes(value) ? (value as AllergySeverity) : null;
  }

  private encodeCursor(createdAt: Date, id: string) {
    return Buffer.from(JSON.stringify({ createdAt: createdAt.toISOString(), id }), 'utf8').toString(
      'base64url',
    );
  }

  private decodeCursor(cursor: string) {
    try {
      const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
        createdAt?: string;
        id?: string;
      };
      const createdAt = parsed.createdAt ? new Date(parsed.createdAt) : null;
      if (
        !createdAt ||
        Number.isNaN(createdAt.getTime()) ||
        typeof parsed.id !== 'string' ||
        parsed.id.length === 0
      ) {
        throw new Error('invalid');
      }
      return { createdAt, id: parsed.id };
    } catch {
      throw new BadRequestException('Invalid sync cursor');
    }
  }

  async push(userId: string, dto: PushSyncEventDto) {
    const existing = await this.prisma.syncEvent.findUnique({ where: { clientEventId: dto.clientEventId } });
    if (existing && existing.userId !== userId) throw new ForbiddenException();
    if (existing) return { accepted: false, duplicate: true, conflict: false, event: existing };

    if (dto.entityType.toLowerCase() === 'pet') return this.pushPet(userId, dto);
    if (dto.entityType.toLowerCase() === 'allergy') return this.pushAllergy(userId, dto);

    const event = await this.prisma.syncEvent.create({
      data: {
        clientEventId: dto.clientEventId,
        userId,
        deviceId: dto.deviceId,
        entityType: dto.entityType,
        entityId: dto.entityId,
        operation: dto.operation,
        version: dto.version,
        payload: dto.payload as Prisma.InputJsonValue | undefined,
      },
    });
    return { accepted: true, duplicate: false, conflict: false, applied: false, event };
  }

  private async pushAllergy(userId: string, dto: PushSyncEventDto) {
    const operation = dto.operation.toUpperCase();
    const payload = dto.payload ?? {};
    if (operation === 'CREATE') {
      const petId = payload.petId;
      if (typeof petId !== 'string')
        return { accepted: false, duplicate: false, conflict: true, reason: 'INVALID_PAYLOAD' };
      const pet = await this.prisma.pet.findFirst({ where: { id: petId, primaryOwnerId: userId } });
      if (!pet) throw new ForbiddenException('Pet access denied');
      const allergen = payload.allergen;
      const severity = this.parseAllergySeverity(payload.severity);
      if (typeof allergen !== 'string' || allergen.trim().length === 0 || !severity) {
        return { accepted: false, duplicate: false, conflict: true, reason: 'INVALID_PAYLOAD' };
      }
      try {
        const event = await this.prisma.$transaction(async (tx) => {
          const allergy = await tx.allergy.create({
            data: {
              id: dto.entityId,
              petId,
              allergen: allergen.trim(),
              reaction: typeof payload.reaction === 'string' ? payload.reaction : undefined,
              severity,
              authorId: userId,
            },
          });
          const syncEvent = await tx.syncEvent.create({
            data: {
              clientEventId: dto.clientEventId,
              userId,
              deviceId: dto.deviceId,
              entityType: dto.entityType,
              entityId: dto.entityId,
              operation: dto.operation,
              version: dto.version,
              payload: dto.payload as Prisma.InputJsonValue,
            },
          });
          await tx.auditEvent.create({
            data: {
              actorId: userId,
              action: 'ALLERGY_SYNC_CREATED',
              entityType: 'Allergy',
              entityId: allergy.id,
              metadata: { petId, clientEventId: dto.clientEventId },
            },
          });
          return syncEvent;
        });
        return { accepted: true, duplicate: false, conflict: false, applied: true, event };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          const duplicate = await this.prisma.syncEvent.findUnique({
            where: { clientEventId: dto.clientEventId },
          });
          if (duplicate?.userId !== userId) throw new ForbiddenException();
          return { accepted: false, duplicate: true, conflict: false, event: duplicate };
        }
        throw error;
      }
    }

    if (operation === 'DEACTIVATE') {
      const allergy = await this.prisma.allergy.findUnique({
        where: { id: dto.entityId },
        include: { pet: true },
      });
      if (!allergy || allergy.pet.primaryOwnerId !== userId)
        throw new ForbiddenException('Allergy access denied');
      const event = await this.prisma.$transaction(async (tx) => {
        await tx.allergy.update({ where: { id: allergy.id }, data: { active: false } });
        const syncEvent = await tx.syncEvent.create({
          data: {
            clientEventId: dto.clientEventId,
            userId,
            deviceId: dto.deviceId,
            entityType: dto.entityType,
            entityId: dto.entityId,
            operation: dto.operation,
            version: dto.version,
            payload: dto.payload as Prisma.InputJsonValue | undefined,
          },
        });
        await tx.auditEvent.create({
          data: {
            actorId: userId,
            action: 'ALLERGY_SYNC_DEACTIVATED',
            entityType: 'Allergy',
            entityId: allergy.id,
            metadata: { petId: allergy.petId, clientEventId: dto.clientEventId },
          },
        });
        return syncEvent;
      });
      return { accepted: true, duplicate: false, conflict: false, applied: true, event };
    }

    return { accepted: false, duplicate: false, conflict: true, reason: 'UNSUPPORTED_OPERATION' };
  }

  private async pushPet(userId: string, dto: PushSyncEventDto) {
    const pet = await this.prisma.pet.findUnique({ where: { id: dto.entityId } });
    if (!pet || pet.primaryOwnerId !== userId) throw new ForbiddenException('Pet access denied');
    if (!dto.version)
      return {
        accepted: false,
        duplicate: false,
        conflict: true,
        reason: 'VERSION_REQUIRED',
        serverVersion: pet.version,
      };
    if (dto.version <= pet.version)
      return {
        accepted: false,
        duplicate: false,
        conflict: true,
        reason: 'STALE_VERSION',
        serverVersion: pet.version,
      };
    if (dto.version > pet.version + 1)
      return {
        accepted: false,
        duplicate: false,
        conflict: true,
        reason: 'VERSION_GAP',
        serverVersion: pet.version,
      };
    const competing = await this.prisma.syncEvent.findFirst({
      where: { entityType: dto.entityType, entityId: dto.entityId, version: dto.version },
    });
    if (competing)
      return {
        accepted: false,
        duplicate: false,
        conflict: true,
        reason: 'CONCURRENT_VERSION',
        serverVersion: pet.version,
        competingEventId: competing.id,
      };
    if (dto.operation.toUpperCase() !== 'UPDATE')
      return {
        accepted: false,
        duplicate: false,
        conflict: true,
        reason: 'UNSUPPORTED_OPERATION',
        serverVersion: pet.version,
      };
    const patch = this.petPatch(dto.payload);
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.pet.updateMany({
          where: { id: dto.entityId, primaryOwnerId: userId, version: pet.version },
          data: { ...patch, version: { increment: 1 } } as Prisma.PetUpdateManyMutationInput,
        });
        if (updated.count !== 1) return null;
        const event = await tx.syncEvent.create({
          data: {
            clientEventId: dto.clientEventId,
            userId,
            deviceId: dto.deviceId,
            entityType: dto.entityType,
            entityId: dto.entityId,
            operation: dto.operation,
            version: dto.version,
            payload: dto.payload as Prisma.InputJsonValue | undefined,
          },
        });
        await tx.auditEvent.create({
          data: {
            actorId: userId,
            action: 'PET_SYNC_APPLIED',
            entityType: 'Pet',
            entityId: dto.entityId,
            metadata: { clientEventId: dto.clientEventId, deviceId: dto.deviceId, version: dto.version },
          },
        });
        return event;
      });
      if (!result) {
        const current = await this.prisma.pet.findUnique({ where: { id: dto.entityId } });
        return {
          accepted: false,
          duplicate: false,
          conflict: true,
          reason: 'OPTIMISTIC_LOCK_FAILED',
          serverVersion: current?.version,
        };
      }
      return { accepted: true, duplicate: false, conflict: false, applied: true, event: result };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const duplicate = await this.prisma.syncEvent.findUnique({
          where: { clientEventId: dto.clientEventId },
        });
        if (duplicate?.userId !== userId) throw new ForbiddenException();
        return { accepted: false, duplicate: true, conflict: false, event: duplicate };
      }
      throw error;
    }
  }

  async pullPage(userId: string, options: { cursor?: string; limit: number; after?: Date }) {
    const decoded = options.cursor ? this.decodeCursor(options.cursor) : null;
    const where: Prisma.SyncEventWhereInput = { userId };

    if (decoded) {
      where.OR = [
        { createdAt: { gt: decoded.createdAt } },
        { createdAt: decoded.createdAt, id: { gt: decoded.id } },
      ];
    } else if (options.after) {
      where.createdAt = { gt: options.after };
    }

    const rows = await this.prisma.syncEvent.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: options.limit + 1,
    });

    const hasMore = rows.length > options.limit;
    const items = hasMore ? rows.slice(0, options.limit) : rows;
    const last = items.at(-1);

    return {
      items,
      nextCursor: hasMore && last ? this.encodeCursor(last.createdAt, last.id) : null,
      hasMore,
    };
  }
}
