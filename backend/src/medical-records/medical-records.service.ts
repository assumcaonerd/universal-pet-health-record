import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { clinicalWrite, verified, author } from '../access-grants/clinical-access';
import { AmendMedicalRecordDto } from './dto/amend-medical-record.dto';
import { CreateMedicalRecordDto } from './dto/create-medical-record.dto';
import { MedicalRecord } from '@prisma/client';

function snapshot(r: MedicalRecord) {
  const {
    chiefComplaint,
    anamnesis,
    weightKg,
    temperatureC,
    heartRateBpm,
    respiratoryRatePerMin,
    physicalExam,
    suspectedDiagnosis,
    diagnosis,
    clinicalPlan,
    treatment,
    notes,
  } = r;
  return {
    chiefComplaint,
    anamnesis,
    weightKg,
    temperatureC,
    heartRateBpm,
    respiratoryRatePerMin,
    physicalExam,
    suspectedDiagnosis,
    diagnosis,
    clinicalPlan,
    treatment,
    notes,
  };
}
@Injectable()
export class MedicalRecordsService {
  constructor(private readonly prisma: PrismaService) {}
  async listForOwner(ownerId: string, petId: string) {
    if (!(await this.prisma.pet.findFirst({ where: { id: petId, primaryOwnerId: ownerId } })))
      throw new ForbiddenException();
    return this.prisma.medicalRecord.findMany({
      where: { petId },
      include: { veterinarian: author, versions: { orderBy: { version: 'asc' } } },
      orderBy: { occurredAt: 'desc' },
    });
  }
  async create(veterinarianId: string, petId: string, dto: CreateMedicalRecordDto) {
    const { accessToken, clientEventId, occurredAt, followUpAt, ...data } = dto;
    if (followUpAt && Date.parse(followUpAt) <= Date.parse(occurredAt))
      throw new BadRequestException('Invalid follow-up');
    return clinicalWrite(
      this.prisma,
      veterinarianId,
      petId,
      'MedicalRecord',
      dto,
      async (tx, accessGrantId) => {
        const record = await tx.medicalRecord.create({
          data: {
            ...data,
            petId,
            veterinarianId,
            occurredAt: new Date(occurredAt),
            followUpAt: followUpAt ? new Date(followUpAt) : null,
          },
          include: { veterinarian: author },
        });
        const version = await tx.medicalRecordVersion.create({
          data: {
            ...snapshot(record),
            medicalRecordId: record.id,
            version: 1,
            reason: 'Registro inicial',
            authorId: veterinarianId,
          },
        });
        await tx.auditEvent.create({
          data: {
            actorId: veterinarianId,
            action: 'MEDICAL_RECORD_CREATED',
            entityType: 'MedicalRecord',
            entityId: record.id,
            metadata: { petId, version: 1, accessGrantId },
          },
        });
        return { ...record, versions: [version] };
      },
    );
  }
  async amend(veterinarianId: string, recordId: string, dto: AmendMedicalRecordDto) {
    await verified(this.prisma, veterinarianId);
    const current = await this.prisma.medicalRecord.findUnique({ where: { id: recordId } });
    if (!current) throw new NotFoundException();
    if (current.veterinarianId !== veterinarianId) throw new ForbiddenException();
    const { accessToken, clientEventId, reason, expectedVersion, ...changes } = dto;
    if (!Object.keys(changes).some((k) => changes[k as keyof typeof changes] !== undefined))
      throw new BadRequestException();
    return clinicalWrite(
      this.prisma,
      veterinarianId,
      current.petId,
      'amend:' + recordId,
      dto,
      async (tx, accessGrantId) => {
        await verified(tx, veterinarianId, current.organizationId);
        const changed = await tx.medicalRecord.updateMany({
          where: { id: recordId, veterinarianId, currentVersion: expectedVersion },
          data: { ...changes, currentVersion: { increment: 1 } },
        });
        if (!changed.count) throw new ConflictException('Record changed');
        const record = await tx.medicalRecord.findUniqueOrThrow({ where: { id: recordId } });
        const version = await tx.medicalRecordVersion.create({
          data: {
            ...snapshot(record),
            medicalRecordId: recordId,
            version: record.currentVersion,
            authorId: veterinarianId,
            reason,
          },
        });
        await tx.auditEvent.create({
          data: {
            actorId: veterinarianId,
            action: 'MEDICAL_RECORD_AMENDED',
            entityType: 'MedicalRecord',
            entityId: recordId,
            metadata: { accessGrantId, previousVersion: expectedVersion, version: record.currentVersion },
          },
        });
        return version;
      },
    );
  }
}
