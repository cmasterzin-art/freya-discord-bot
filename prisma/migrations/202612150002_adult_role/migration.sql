-- AlterTable
ALTER TABLE "Session" DROP COLUMN "waitA",
DROP COLUMN "waitB";

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "adultRole" TEXT NOT NULL;
