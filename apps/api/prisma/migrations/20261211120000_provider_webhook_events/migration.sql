CREATE TABLE `ProviderWebhookEvent` (
  `id` CHAR(36) NOT NULL,
  `eventId` VARCHAR(191) NOT NULL,
  `type` VARCHAR(191) NOT NULL,
  `payload` JSON NOT NULL,
  `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE UNIQUE INDEX `ProviderWebhookEvent_eventId_key` ON `ProviderWebhookEvent`(`eventId`);
