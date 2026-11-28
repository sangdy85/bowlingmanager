BEGIN IMMEDIATE;
-- Additive only: no existing tables, scores, roles or manager links are changed.
CREATE TABLE "SecurityRateBucket" (
  "keyHash" TEXT NOT NULL PRIMARY KEY,
  "scope" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" DATETIME NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SecurityRateBucket_expiresAt_idx" ON "SecurityRateBucket"("expiresAt");
CREATE TABLE "CenterAdminInvite" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "centerId" TEXT NOT NULL,
  "targetUserId" TEXT NOT NULL,
  "issuedByUserId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  "claimedAt" DATETIME,
  "revokedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "CenterAdminInvite_tokenHash_key" ON "CenterAdminInvite"("tokenHash");
CREATE INDEX "CenterAdminInvite_centerId_targetUserId_idx" ON "CenterAdminInvite"("centerId", "targetUserId");
CREATE TABLE "CenterAdminAccessRequest" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "inviteId" TEXT NOT NULL,
  "centerId" TEXT NOT NULL,
  "applicantUserId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "expiresAt" DATETIME NOT NULL,
  "decidedAt" DATETIME,
  "decidedByUserId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "CenterAdminAccessRequest_inviteId_key" ON "CenterAdminAccessRequest"("inviteId");
CREATE INDEX "CenterAdminAccessRequest_centerId_status_idx" ON "CenterAdminAccessRequest"("centerId", "status");
CREATE TABLE "SecurityAuditEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "action" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "centerId" TEXT,
  "subjectUserId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SecurityAuditEvent_createdAt_idx" ON "SecurityAuditEvent"("createdAt");
COMMIT;
