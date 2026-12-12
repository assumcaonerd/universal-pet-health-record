CREATE INDEX IF NOT EXISTS "Pet_primaryOwnerId_idx" ON "Pet"("primaryOwnerId");
CREATE INDEX IF NOT EXISTS "SyncEvent_entityType_entityId_version_idx" ON "SyncEvent"("entityType","entityId","version");
