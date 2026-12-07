/*
  Warnings:

  - Made the column `taskId` on table `ActivityEntry` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE `ActivityEntry` DROP FOREIGN KEY `ActivityEntry_taskId_fkey`;

-- AlterTable
ALTER TABLE `ActivityEntry` MODIFY `taskId` CHAR(36) NOT NULL;

-- AddForeignKey
ALTER TABLE `ActivityEntry` ADD CONSTRAINT `ActivityEntry_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
