-- CreateEnum
CREATE TYPE "MealKind" AS ENUM ('MAIN_MEAL', 'SNACK_AND_DRINK');

-- AlterTable
ALTER TABLE "Entry" ADD COLUMN     "mealKind" "MealKind";
