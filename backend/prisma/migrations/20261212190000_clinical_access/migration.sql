-- AlterTable
ALTER TABLE "Pet" ADD COLUMN     "chronicConditions" TEXT,
ADD COLUMN     "coat" TEXT,
ADD COLUMN     "sex" TEXT;

-- AlterTable
ALTER TABLE "MedicalRecord" ADD COLUMN     "anamnesis" TEXT,
ADD COLUMN     "chiefComplaint" TEXT,
ADD COLUMN     "clinicalPlan" TEXT,
ADD COLUMN     "heartRateBpm" INTEGER,
ADD COLUMN     "physicalExam" TEXT,
ADD COLUMN     "respiratoryRatePerMin" INTEGER,
ADD COLUMN     "suspectedDiagnosis" TEXT,
ADD COLUMN     "temperatureC" DOUBLE PRECISION,
ADD COLUMN     "weightKg" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "MedicalRecordVersion" ADD COLUMN     "anamnesis" TEXT,
ADD COLUMN     "chiefComplaint" TEXT,
ADD COLUMN     "clinicalPlan" TEXT,
ADD COLUMN     "heartRateBpm" INTEGER,
ADD COLUMN     "physicalExam" TEXT,
ADD COLUMN     "respiratoryRatePerMin" INTEGER,
ADD COLUMN     "suspectedDiagnosis" TEXT,
ADD COLUMN     "temperatureC" DOUBLE PRECISION,
ADD COLUMN     "weightKg" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "Prescription" ADD COLUMN     "administrationRoute" TEXT;

-- AlterTable
ALTER TABLE "ClinicalAttachment" ADD COLUMN     "isPetPhoto" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "AccessGrant" ADD COLUMN     "downloads" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "openedAt" TIMESTAMP(3),
ADD COLUMN     "professionalId" TEXT;

-- CreateTable
CREATE TABLE "ClinicalOperation" (
    "actorId" TEXT NOT NULL,
    "clientEventId" TEXT NOT NULL,
    "petId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "resultId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalOperation_pkey" PRIMARY KEY ("actorId","clientEventId")
);

-- CreateIndex
CREATE INDEX "ClinicalOperation_petId_createdAt_idx" ON "ClinicalOperation"("petId", "createdAt");

-- CreateIndex
CREATE INDEX "Pet_primaryOwnerId_microchip_idx" ON "Pet"("primaryOwnerId", "microchip");

-- CreateIndex
CREATE INDEX "AccessGrant_petId_expiresAt_idx" ON "AccessGrant"("petId", "expiresAt");

-- AddForeignKey
ALTER TABLE "ClinicalOperation" ADD CONSTRAINT "ClinicalOperation_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalOperation" ADD CONSTRAINT "ClinicalOperation_petId_fkey" FOREIGN KEY ("petId") REFERENCES "Pet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
