-- CreateTable
CREATE TABLE `admins` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `username` VARCHAR(64) NOT NULL,
    `password_hash` VARCHAR(191) NOT NULL,
    `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `admins_username_key`(`username`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `admin_sessions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `admin_id` INTEGER NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,

    UNIQUE INDEX `admin_sessions_token_hash_key`(`token_hash`),
    INDEX `admin_sessions_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `categories_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dresses` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `category_id` INTEGER NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `status` ENUM('draft', 'active', 'inactive') NOT NULL DEFAULT 'draft',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `dresses_slug_key`(`slug`),
    INDEX `dresses_status_created_at_idx`(`status`, `created_at`),
    INDEX `dresses_category_id_status_idx`(`category_id`, `status`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dress_images` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `dress_id` INTEGER NOT NULL,
    `image_type` ENUM('catalog', 'fitting') NOT NULL,
    `image_url` VARCHAR(1024) NOT NULL,
    `storage_public_id` VARCHAR(191) NOT NULL,
    `width` INTEGER NOT NULL,
    `height` INTEGER NOT NULL,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `dress_images_storage_public_id_key`(`storage_public_id`),
    INDEX `dress_images_dress_id_image_type_sort_order_idx`(`dress_id`, `image_type`, `sort_order`),
    UNIQUE INDEX `dress_images_dress_id_id_key`(`dress_id`, `id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dress_measurements` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `dress_id` INTEGER NOT NULL,
    `size_label` VARCHAR(32) NOT NULL,
    `bust_cm` DOUBLE NOT NULL,
    `waist_cm` DOUBLE NULL,
    `hip_cm` DOUBLE NULL,
    `length_cm` DOUBLE NOT NULL,
    `shoulder_cm` DOUBLE NULL,
    `sleeve_cm` DOUBLE NULL,
    `body_fit` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `dress_measurements_dress_id_size_label_key`(`dress_id`, `size_label`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dress_anchors` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `dress_id` INTEGER NOT NULL,
    `dress_image_id` INTEGER NOT NULL,
    `anchor_points` JSON NOT NULL,
    `schema_version` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `dress_anchors_dress_id_key`(`dress_id`),
    UNIQUE INDEX `dress_anchors_dress_id_dress_image_id_key`(`dress_id`, `dress_image_id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `anonymous_sessions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `token_hash` CHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_activity_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `anonymous_sessions_token_hash_key`(`token_hash`),
    INDEX `anonymous_sessions_expires_at_idx`(`expires_at`),
    INDEX `anonymous_sessions_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fitting_events` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `session_id` INTEGER NOT NULL,
    `dress_id` INTEGER NOT NULL,
    `event_type` ENUM('product_view', 'product_selected', 'fitting_started', 'fitting_completed') NOT NULL,
    `event_key` VARCHAR(64) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fitting_events_event_type_created_at_dress_id_session_id_idx`(`event_type`, `created_at`, `dress_id`, `session_id`),
    INDEX `fitting_events_created_at_idx`(`created_at`),
    UNIQUE INDEX `fitting_events_session_id_event_key_key`(`session_id`, `event_key`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recommendation_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `session_id` INTEGER NOT NULL,
    `dress_id` INTEGER NOT NULL,
    `dress_measurement_id` INTEGER NULL,
    `recommendation_batch_id` CHAR(36) NOT NULL,
    `compatibility_score` DOUBLE NOT NULL,
    `popularity_score` DOUBLE NOT NULL,
    `final_score` DOUBLE NOT NULL,
    `rank` INTEGER NOT NULL,
    `algorithm_version` VARCHAR(32) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `recommendation_logs_created_at_dress_id_idx`(`created_at`, `dress_id`),
    UNIQUE INDEX `recommendation_logs_recommendation_batch_id_rank_key`(`recommendation_batch_id`, `rank`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `admin_sessions` ADD CONSTRAINT `admin_sessions_admin_id_fkey` FOREIGN KEY (`admin_id`) REFERENCES `admins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dresses` ADD CONSTRAINT `dresses_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dress_images` ADD CONSTRAINT `dress_images_dress_id_fkey` FOREIGN KEY (`dress_id`) REFERENCES `dresses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dress_measurements` ADD CONSTRAINT `dress_measurements_dress_id_fkey` FOREIGN KEY (`dress_id`) REFERENCES `dresses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dress_anchors` ADD CONSTRAINT `dress_anchors_dress_id_fkey` FOREIGN KEY (`dress_id`) REFERENCES `dresses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dress_anchors` ADD CONSTRAINT `dress_anchors_dress_id_dress_image_id_fkey` FOREIGN KEY (`dress_id`, `dress_image_id`) REFERENCES `dress_images`(`dress_id`, `id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fitting_events` ADD CONSTRAINT `fitting_events_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `anonymous_sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fitting_events` ADD CONSTRAINT `fitting_events_dress_id_fkey` FOREIGN KEY (`dress_id`) REFERENCES `dresses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recommendation_logs` ADD CONSTRAINT `recommendation_logs_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `anonymous_sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recommendation_logs` ADD CONSTRAINT `recommendation_logs_dress_id_fkey` FOREIGN KEY (`dress_id`) REFERENCES `dresses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recommendation_logs` ADD CONSTRAINT `recommendation_logs_dress_measurement_id_fkey` FOREIGN KEY (`dress_measurement_id`) REFERENCES `dress_measurements`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

