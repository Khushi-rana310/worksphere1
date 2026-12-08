CREATE TABLE `Notification` (
  `id` CHAR(36) NOT NULL,
  `orgId` CHAR(36) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  `type` VARCHAR(191) NOT NULL,
  `payload` JSON NOT NULL,
  `dedupeKey` VARCHAR(191) NOT NULL,
  `readAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `Notification_userId_dedupeKey_key` (`userId`, `dedupeKey`),
  INDEX `Notification_orgId_idx` (`orgId`),
  INDEX `Notification_userId_readAt_idx` (`userId`, `readAt`),
  CONSTRAINT `Notification_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `Notification_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `FailedJob` (
  `id` CHAR(36) NOT NULL,
  `orgId` CHAR(36) NULL,
  `queue` VARCHAR(191) NOT NULL,
  `jobId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `payload` JSON NOT NULL,
  `error` TEXT NOT NULL,
  `attempts` INTEGER NOT NULL,
  `failedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `resolvedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `FailedJob_queue_jobId_key` (`queue`, `jobId`),
  INDEX `FailedJob_resolvedAt_idx` (`resolvedAt`),
  CONSTRAINT `FailedJob_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
