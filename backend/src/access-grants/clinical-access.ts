import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

export type Tx = Prisma.TransactionClient;
export const author = { select: { name: true } };
export const digest = (v: string) => createHash('sha256').update(v).digest('hex');

export async function verified(tx: Tx, userId: string, organizationId?: string | null) {
  const profile = await tx.professionalProfile.findUnique({ where: { userId } });
  if (profile?.verificationStatus !== 'VERIFIED')
    throw new ForbiddenException('Verified veterinarian required');
  if (
    organizationId &&
    !(await tx.organizationMembership.findFirst({
      where: { userId, organizationId, status: 'VERIFIED', role: { in: ['VETERINARIAN', 'ADMIN'] } },
    }))
  )
    throw new ForbiddenException('Organization access denied');
}

// Serialize readers, writers and revocations on the same PostgreSQL row.
export async function lockGrant(tx: Tx, actorId: string, token: string, petId?: string) {
  if (!token) throw new ForbiddenException();
  const tokenHash = digest(token);
  await tx.$queryRaw`SELECT "id" FROM "AccessGrant" WHERE "tokenHash" = ${tokenHash} FOR UPDATE`;
  const grant = await tx.accessGrant.findUnique({ where: { tokenHash } });
  if (
    !grant ||
    grant.revokedAt ||
    grant.expiresAt <= new Date() ||
    (grant.professionalId && grant.professionalId !== actorId) ||
    (petId !== undefined && grant.petId !== petId)
  )
    throw new ForbiddenException('Grant unavailable');
  return grant;
}

type Operation = { accessToken?: string; clientEventId?: string; organizationId?: string };
export async function clinicalWrite<T extends { id: string }>(
  db: PrismaService,
  actorId: string,
  petId: string,
  kind: string,
  dto: Operation,
  write: (tx: Tx, grantId: string) => Promise<T>,
) {
  // Reject a pending profile before doing any work with a patient.
  await verified(db, actorId, dto.organizationId);
  const { accessToken, clientEventId, ...values } = dto;
  const fingerprint = digest(JSON.stringify(values, Object.keys(values).sort()));
  return db.$transaction(async (tx) => {
    if (clientEventId) {
      const key = actorId + ':' + clientEventId;
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${key},0))`;
    }
    const grant = await lockGrant(tx, actorId, accessToken ?? '', petId);
    await verified(tx, actorId, dto.organizationId);
    if (grant.level !== 'WRITE') throw new ForbiddenException();
    if (clientEventId) {
      const done = await tx.clinicalOperation.findUnique({
        where: { actorId_clientEventId: { actorId, clientEventId } },
      });
      if (done) {
        if (done.petId !== petId || done.kind !== kind || done.fingerprint !== fingerprint)
          throw new ConflictException('Operation changed');
        // A receipt is not a new professional read.
        return { id: done.resultId, duplicate: true };
      }
    }
    if (grant.uses >= grant.maxUses) throw new ForbiddenException('Grant exhausted');
    const result = await write(tx, grant.id);
    const consumed = await tx.accessGrant.updateMany({
      where: { id: grant.id, uses: grant.uses, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { professionalId: actorId, uses: { increment: 1 } },
    });
    if (consumed.count !== 1) throw new ForbiddenException('Grant unavailable');
    if (clientEventId)
      await tx.clinicalOperation.create({
        data: { actorId, petId, kind, clientEventId, fingerprint, resultId: result.id },
      });
    await tx.auditEvent.create({
      data: {
        actorId,
        action: 'ACCESS_GRANT_USED',
        entityType: 'AccessGrant',
        entityId: grant.id,
        metadata: { petId, kind, uses: grant.uses + 1 },
      },
    });
    return result;
  });
}
