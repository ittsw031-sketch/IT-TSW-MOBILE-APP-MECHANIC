CREATE TABLE `machine_positions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kode_position` varchar(16) NOT NULL,
	`nama_position` varchar(120) NOT NULL,
	`created_at` timestamp DEFAULT (now()),
	`updated_at` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `machine_positions_id` PRIMARY KEY(`id`),
	CONSTRAINT `machine_positions_kode_position_unique` UNIQUE(`kode_position`)
);
--> statement-breakpoint
CREATE TABLE `machine_scans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`machine_id` int NOT NULL,
	`scanned_code` varchar(64) NOT NULL,
	`scanned_at` datetime NOT NULL,
	`expires_at` datetime NOT NULL,
	`used_at` datetime,
	`cancelled_at` datetime,
	CONSTRAINT `machine_scans_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `machine_types` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kode_type` varchar(16) NOT NULL,
	`nama_type` varchar(160) NOT NULL,
	`created_at` timestamp DEFAULT (now()),
	`updated_at` timestamp DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `machine_types_id` PRIMARY KEY(`id`),
	CONSTRAINT `machine_types_kode_type_unique` UNIQUE(`kode_type`)
);
--> statement-breakpoint
ALTER TABLE `machines` ADD `machine_type_id` int;--> statement-breakpoint
ALTER TABLE `machines` ADD `position_id` int;--> statement-breakpoint
ALTER TABLE `machines` ADD `no_mesin` int;--> statement-breakpoint
ALTER TABLE `machines` ADD `barcode_code` varchar(64);--> statement-breakpoint
ALTER TABLE `machines` ADD `photo_path` varchar(255);--> statement-breakpoint
ALTER TABLE `users` ADD `allow_direct_report` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `work_reports` ADD `scan_id` int;--> statement-breakpoint
ALTER TABLE `work_reports` ADD `scan_source` enum('scan','admin_override','legacy') DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE `machines` ADD CONSTRAINT `machines_barcode_code_unique` UNIQUE(`barcode_code`);--> statement-breakpoint
ALTER TABLE `machines` ADD CONSTRAINT `uq_machines_unit` UNIQUE(`machine_type_id`,`position_id`,`no_mesin`);--> statement-breakpoint
ALTER TABLE `machine_scans` ADD CONSTRAINT `machine_scans_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `machine_scans` ADD CONSTRAINT `machine_scans_machine_id_machines_id_fk` FOREIGN KEY (`machine_id`) REFERENCES `machines`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_scans_user` ON `machine_scans` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_scans_machine` ON `machine_scans` (`machine_id`);--> statement-breakpoint
CREATE INDEX `idx_scans_expires` ON `machine_scans` (`expires_at`);--> statement-breakpoint
ALTER TABLE `machines` ADD CONSTRAINT `machines_machine_type_id_machine_types_id_fk` FOREIGN KEY (`machine_type_id`) REFERENCES `machine_types`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `machines` ADD CONSTRAINT `machines_position_id_machine_positions_id_fk` FOREIGN KEY (`position_id`) REFERENCES `machine_positions`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `work_reports` ADD CONSTRAINT `work_reports_scan_id_machine_scans_id_fk` FOREIGN KEY (`scan_id`) REFERENCES `machine_scans`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_machines_type` ON `machines` (`machine_type_id`);--> statement-breakpoint
CREATE INDEX `idx_machines_position` ON `machines` (`position_id`);