-- CreateTable
CREATE TABLE `agent_run` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `public_id` VARCHAR(191) NOT NULL,
    `thread_id` VARCHAR(32) NOT NULL,
    `owner_id` BIGINT NOT NULL,
    `store_id` BIGINT NOT NULL,
    `status` ENUM('ANSWERED', 'PROPOSED', 'APPLIED', 'FAILED') NOT NULL,
    `message` VARCHAR(500) NOT NULL,
    `reply` TEXT NULL,
    `steps` JSON NOT NULL,
    `proposal` JSON NULL,
    `expires_at` DATETIME(3) NULL,
    `applied_at` DATETIME(3) NULL,
    `results` JSON NULL,
    `failure_code` VARCHAR(40) NULL,
    `model` VARCHAR(60) NOT NULL,
    `input_tokens` INTEGER NOT NULL DEFAULT 0,
    `output_tokens` INTEGER NOT NULL DEFAULT 0,
    `latency_ms` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `agent_run_public_id_key`(`public_id`),
    INDEX `agent_run_store_id_thread_id_created_at_idx`(`store_id`, `thread_id`, `created_at`),
    INDEX `agent_run_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `agent_run` ADD CONSTRAINT `agent_run_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `owner`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `agent_run` ADD CONSTRAINT `agent_run_store_id_fkey` FOREIGN KEY (`store_id`) REFERENCES `store`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

