BEGIN IMMEDIATE;

CREATE TABLE "BowlingTrialApplication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "applicantId" TEXT NOT NULL,
    "centerName" TEXT NOT NULL,
    "centerNameKey" TEXT NOT NULL,
    "activeKey" TEXT,
    "contactMethod" TEXT NOT NULL CHECK ("contactMethod" IN ('ACCOUNT_EMAIL', 'PHONE')),
    "phone" TEXT,
    "purpose" TEXT NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED')),
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewBy" DATETIME NOT NULL,
    "deleteAfter" DATETIME NOT NULL,
    "decidedAt" DATETIME,
    "reviewerId" TEXT,
    "centerId" TEXT,
    "inviteId" TEXT,
    CHECK (("contactMethod" = 'PHONE' AND "phone" IS NOT NULL) OR ("contactMethod" = 'ACCOUNT_EMAIL' AND "phone" IS NULL)),
    CONSTRAINT "BowlingTrialApplication_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BowlingTrialApplication_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "BowlingTrialApplication_centerId_fkey" FOREIGN KEY ("centerId") REFERENCES "BowlingCenter" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "BowlingTrialApplication_inviteId_fkey" FOREIGN KEY ("inviteId") REFERENCES "CenterAdminInvite" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BowlingTrialApplication_activeKey_key" ON "BowlingTrialApplication"("activeKey");
CREATE UNIQUE INDEX "BowlingTrialApplication_inviteId_key" ON "BowlingTrialApplication"("inviteId");
CREATE INDEX "BowlingTrialApplication_applicantId_createdAt_idx" ON "BowlingTrialApplication"("applicantId", "createdAt");
CREATE INDEX "BowlingTrialApplication_status_createdAt_idx" ON "BowlingTrialApplication"("status", "createdAt");
CREATE INDEX "BowlingTrialApplication_centerNameKey_status_idx" ON "BowlingTrialApplication"("centerNameKey", "status");
CREATE INDEX "BowlingTrialApplication_deleteAfter_idx" ON "BowlingTrialApplication"("deleteAfter");

COMMIT;
