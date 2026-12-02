-- DropIndex
DROP INDEX "Budget_categoryId_memberId_key";

-- AlterTable
ALTER TABLE "Budget" ADD COLUMN "effectiveFrom" DATE NOT NULL DEFAULT DATE '0001-01-01',
ALTER COLUMN "amountSatang" DROP NOT NULL;

ALTER TABLE "Budget" ALTER COLUMN "effectiveFrom" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "Budget_categoryId_memberId_effectiveFrom_key" ON "Budget"("categoryId", "memberId", "effectiveFrom") NULLS NOT DISTINCT;
