-- Earlier migrations omitted these fields already declared by the client.
ALTER TABLE "MedicalRecord" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3);
UPDATE "MedicalRecord" SET "updatedAt" = "createdAt" WHERE "updatedAt" IS NULL;
ALTER TABLE "MedicalRecord" ALTER COLUMN "updatedAt" SET NOT NULL;
ALTER TABLE "OrganizationMembership" ADD COLUMN IF NOT EXISTS "status" "VerificationStatus" NOT NULL DEFAULT 'PENDING';
