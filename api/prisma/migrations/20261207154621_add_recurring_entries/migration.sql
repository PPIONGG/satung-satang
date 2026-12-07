-- CreateEnum
CREATE TYPE "RecurringEntryType" AS ENUM ('EXPENSE', 'INCOME');

-- CreateEnum
CREATE TYPE "RecurringFrequency" AS ENUM ('EVERY_CYCLE', 'YEARLY');

-- CreateTable
CREATE TABLE "RecurringEntry" (
    "id" UUID NOT NULL,
    "type" "RecurringEntryType" NOT NULL DEFAULT 'EXPENSE',
    "title" TEXT NOT NULL,
    "totalSatang" INTEGER NOT NULL,
    "categoryId" UUID NOT NULL,
    "splitMethod" "SplitMethod",
    "ownerId" UUID,
    "frequency" "RecurringFrequency" NOT NULL DEFAULT 'EVERY_CYCLE',
    "dueDay" INTEGER,
    "dueMonth" INTEGER,
    "stopped" BOOLEAN NOT NULL DEFAULT false,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedById" UUID NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RecurringEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringEntryShare" (
    "recurringEntryId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "amountSatang" INTEGER NOT NULL,

    CONSTRAINT "RecurringEntryShare_pkey" PRIMARY KEY ("recurringEntryId","memberId")
);

-- CreateIndex
CREATE INDEX "RecurringEntry_categoryId_idx" ON "RecurringEntry"("categoryId");

-- CreateIndex
CREATE INDEX "RecurringEntryShare_memberId_idx" ON "RecurringEntryShare"("memberId");

-- AddForeignKey
ALTER TABLE "RecurringEntry" ADD CONSTRAINT "RecurringEntry_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringEntry" ADD CONSTRAINT "RecurringEntry_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringEntry" ADD CONSTRAINT "RecurringEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringEntry" ADD CONSTRAINT "RecurringEntry_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringEntryShare" ADD CONSTRAINT "RecurringEntryShare_recurringEntryId_fkey" FOREIGN KEY ("recurringEntryId") REFERENCES "RecurringEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringEntryShare" ADD CONSTRAINT "RecurringEntryShare_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
