-- CreateEnum
CREATE TYPE "BudgetScope" AS ENUM ('PERSONAL', 'HOUSEHOLD');

-- CreateTable
CREATE TABLE "Budget" (
    "id" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "scope" "BudgetScope" NOT NULL,
    "memberId" UUID,
    "amountSatang" INTEGER NOT NULL,
    "dailyAllowanceEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedById" UUID NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Budget_categoryId_memberId_key" ON "Budget"("categoryId", "memberId");

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
