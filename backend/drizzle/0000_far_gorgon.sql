CREATE TABLE `divisions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nama_divisi` varchar(100) NOT NULL,
	`keterangan` text,
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `divisions_id` PRIMARY KEY(`id`),
	CONSTRAINT `divisions_nama_divisi_unique` UNIQUE(`nama_divisi`)
);
--> statement-breakpoint
CREATE TABLE `machines` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kode_mesin` varchar(50) NOT NULL,
	`nama_mesin` varchar(100) NOT NULL,
	`division_id` int,
	`merk_tipe` varchar(100),
	`status` enum('normal','rusak','maintenance') NOT NULL DEFAULT 'normal',
	`updated_at` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `machines_id` PRIMARY KEY(`id`),
	CONSTRAINT `machines_kode_mesin_unique` UNIQUE(`kode_mesin`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`nomor_karyawan` varchar(50) NOT NULL,
	`nama` varchar(100) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`role` enum('admin','mekanik') NOT NULL DEFAULT 'mekanik',
	`division_id` int,
	`allow_gallery_upload` boolean NOT NULL DEFAULT false,
	`allow_location_tracking` boolean NOT NULL DEFAULT true,
	`last_latitude` varchar(50),
	`last_longitude` varchar(50),
	`last_location_at` datetime,
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_nomor_karyawan_unique` UNIQUE(`nomor_karyawan`)
);
--> statement-breakpoint
CREATE TABLE `work_reports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`nomor_karyawan` varchar(50) NOT NULL,
	`division_id` int,
	`machine_id` int NOT NULL,
	`nama_pelapor` varchar(100) NOT NULL,
	`kerusakan` text NOT NULL,
	`keterangan_tambahan` text,
	`start_time` datetime,
	`finish_time` datetime,
	`duration_seconds` int,
	`photo_before_url` varchar(255),
	`photo_after_url` varchar(255),
	`photo_source` enum('camera','gallery','mixed') NOT NULL DEFAULT 'camera',
	`latitude` varchar(50),
	`longitude` varchar(50),
	`status` enum('draft','in_progress','selesai') NOT NULL DEFAULT 'in_progress',
	`created_at` timestamp DEFAULT (now()),
	CONSTRAINT `work_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `machines` ADD CONSTRAINT `machines_division_id_divisions_id_fk` FOREIGN KEY (`division_id`) REFERENCES `divisions`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_division_id_divisions_id_fk` FOREIGN KEY (`division_id`) REFERENCES `divisions`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_reports` ADD CONSTRAINT `work_reports_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_reports` ADD CONSTRAINT `work_reports_division_id_divisions_id_fk` FOREIGN KEY (`division_id`) REFERENCES `divisions`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_reports` ADD CONSTRAINT `work_reports_machine_id_machines_id_fk` FOREIGN KEY (`machine_id`) REFERENCES `machines`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_machines_division` ON `machines` (`division_id`);--> statement-breakpoint
CREATE INDEX `idx_users_division` ON `users` (`division_id`);--> statement-breakpoint
CREATE INDEX `idx_reports_user_created` ON `work_reports` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_reports_created` ON `work_reports` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_reports_division` ON `work_reports` (`division_id`);--> statement-breakpoint
CREATE INDEX `idx_reports_machine` ON `work_reports` (`machine_id`);