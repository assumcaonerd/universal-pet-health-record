import { ForbiddenException, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { author, digest, lockGrant, verified, Tx } from './clinical-access';
import { CreateAccessGrantDto } from './dto/create-access-grant.dto';
import { ResolveDto } from './dto/resolve.dto';

const summary = {
  id: true,
  level: true,
  expiresAt: true,
  maxUses: true,
  uses: true,
  revokedAt: true,
  openedAt: true,
};
@Injectable()
export class AccessGrantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}
  async list(ownerId: string, petId: string) {
    return this.prisma.accessGrant.findMany({
      where: {
        petId,
        pet: { primaryOwnerId: ownerId },
        revokedAt: null,
        expiresAt: { gt: new Date() },
        // The final READ can still be on screen and must remain revocable.
        OR: [
          { uses: { lt: this.prisma.accessGrant.fields.maxUses } },
          { level: 'READ', openedAt: { not: null } },
        ],
      },
      select: summary,
      orderBy: { expiresAt: 'asc' },
    });
  }
  create(ownerId: string, petId: string, dto: CreateAccessGrantDto) {
    return this.prisma.$transaction(async (tx) => {
      if (!(await tx.pet.findFirst({ where: { id: petId, primaryOwnerId: ownerId } })))
        throw new ForbiddenException();
      const token = randomBytes(32).toString('base64url');
      const grant = await tx.accessGrant.create({
        data: {
          petId,
          tokenHash: digest(token),
          level: dto.level ?? 'READ',
          expiresAt: new Date(Date.now() + (dto.expiresInMinutes ?? 15) * 60000),
          maxUses: dto.maxUses ?? 1,
        },
        select: summary,
      });
      await tx.auditEvent.create({
        data: {
          actorId: ownerId,
          action: 'ACCESS_GRANT_CREATED',
          entityType: 'AccessGrant',
          entityId: grant.id,
          metadata: {
            petId,
            level: grant.level,
            expiresAt: grant.expiresAt.toISOString(),
            maxUses: grant.maxUses,
          },
        },
      });
      return { token, grant };
    });
  }
  async resolve(actorId: string, dto: ResolveDto) {
    return this.prisma.$transaction(async (tx) => {
      await verified(tx, actorId);
      const g = await lockGrant(tx, actorId, dto.accessToken);
      if (g.uses >= g.maxUses || (g.level === 'WRITE' && g.openedAt)) throw new ForbiddenException();
      const pet = await tx.pet.findFirst({
        where: { id: g.petId, microchip: dto.microchip ?? undefined },
        select: {
          id: true,
          name: true,
          breed: true,
          birthDate: true,
          sex: true,
          coat: true,
          chronicConditions: true,
          species: true,
          microchip: true,
          version: true,
          medicalRecords: {
            include: { veterinarian: author, versions: { orderBy: { version: 'asc' } } },
            orderBy: { occurredAt: 'desc' },
          },
          allergies: {
            select: {
              id: true,
              allergen: true,
              reaction: true,
              severity: true,
              active: true,
              createdAt: true,
            },
          },
          vaccinations: { include: { veterinarian: author }, orderBy: { dateAdministered: 'desc' } },
          prescriptions: { include: { veterinarian: author }, orderBy: { prescribedAt: 'desc' } },
          attachments: {
            select: {
              id: true,
              fileName: true,
              sizeBytes: true,
              mimeType: true,
              createdAt: true,
              isPetPhoto: true,
            },
          },
        },
      });
      if (!pet) throw new ForbiddenException();
      const organizations = await tx.organization.findMany({
        where: {
          memberships: {
            some: { userId: actorId, status: 'VERIFIED', role: { in: ['ADMIN', 'VETERINARIAN'] } },
          },
        },
        select: { id: true, name: true },
      });
      const grant = await tx.accessGrant.update({
        where: { id: g.id },
        data: {
          openedAt: new Date(),
          professionalId: actorId,
          uses: { increment: g.level === 'READ' ? 1 : 0 },
        },
        select: summary,
      });
      await tx.auditEvent.create({
        data: {
          actorId,
          action: 'CLINICAL_ACCESS_OPENED',
          entityType: 'AccessGrant',
          entityId: g.id,
          metadata: { petId: g.petId, level: g.level, uses: grant.uses },
        },
      });
      return { pet, grant, organizations };
    });
  }
  private async active(tx: Tx, actorId: string, dto: ResolveDto) {
    await verified(tx, actorId);
    const g = await lockGrant(tx, actorId, dto.accessToken);
    if (!g.openedAt || g.professionalId !== actorId || (g.level === 'WRITE' && g.uses >= g.maxUses))
      throw new ForbiddenException();
    return g;
  }
  status(actorId: string, dto: ResolveDto) {
    return this.prisma.$transaction(async (tx) => {
      const g = await this.active(tx, actorId, dto);
      return { petId: g.petId, uses: g.uses, level: g.level, maxUses: g.maxUses, expiresAt: g.expiresAt };
    });
  }
  download(actorId: string, dto: ResolveDto, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const g = await this.active(tx, actorId, dto);
      if (g.downloads >= 8) throw new ForbiddenException();
      const attachment = await tx.clinicalAttachment.findFirst({ where: { id, petId: g.petId } });
      if (!attachment) throw new ForbiddenException();
      const seconds = Math.min(60, Math.floor((g.expiresAt.getTime() - Date.now()) / 1000));
      if (seconds < 1) throw new ForbiddenException();
      const signed = await this.storage.createPresignedDownload(
        attachment.storageKey,
        attachment.fileName,
        attachment.mimeType,
        seconds,
      );
      await tx.accessGrant.update({ where: { id: g.id }, data: { downloads: { increment: 1 } } });
      await tx.auditEvent.create({
        data: {
          actorId,
          action: 'CLINICAL_ATTACHMENT_DOWNLOAD_AUTHORIZED',
          entityType: 'ClinicalAttachment',
          entityId: id,
          metadata: { grantId: g.id },
        },
      });
      return signed;
    });
  }
  revoke(ownerId: string, grantId: string) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.accessGrant.updateMany({
        where: { id: grantId, pet: { primaryOwnerId: ownerId } },
        data: { revokedAt: new Date() },
      });
      if (!r.count) throw new ForbiddenException();
      await tx.auditEvent.create({
        data: {
          actorId: ownerId,
          action: 'ACCESS_GRANT_REVOKED',
          entityType: 'AccessGrant',
          entityId: grantId,
        },
      });
      return { id: grantId, revoked: true };
    });
  }
}
