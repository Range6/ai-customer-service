-- ==============================================================
-- AI 智能客服系统 - MySQL 建表脚本 (MySQL 8.0, utf8mb4)
-- 执行方式: mysql -h127.0.0.1 -uai -p123456 ai_customer_service < init_db.sql
-- 或由 docker-compose 首次启动时自动执行
-- ==============================================================

CREATE DATABASE IF NOT EXISTS `ai_customer_service`
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

USE `ai_customer_service`;

-- ---------- 用户表 ----------
CREATE TABLE IF NOT EXISTS `users` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username`      VARCHAR(64)  NOT NULL COMMENT '登录名',
  `password_hash` VARCHAR(255) NOT NULL COMMENT 'bcrypt 哈希',
  `nickname`      VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '昵称',
  `phone`         VARCHAR(32)  NOT NULL DEFAULT '' COMMENT '手机号',
  `email`         VARCHAR(128) NOT NULL DEFAULT '' COMMENT '邮箱',
  `role`          VARCHAR(16)  NOT NULL DEFAULT 'user' COMMENT 'user/admin',
  `status`        INT          NOT NULL DEFAULT 1 COMMENT '1 正常 / 0 禁用',
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_username` (`username`),
  KEY `idx_phone` (`phone`),
  KEY `idx_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- ---------- 会话表 ----------
CREATE TABLE IF NOT EXISTS `sessions` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    BIGINT UNSIGNED NOT NULL COMMENT '所属用户',
  `title`      VARCHAR(200) NOT NULL DEFAULT '新会话' COMMENT '会话标题',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_id` (`user_id`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='会话表';

-- ---------- 消息表 ----------
CREATE TABLE IF NOT EXISTS `messages` (
  `id`            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `session_id`    BIGINT UNSIGNED NOT NULL COMMENT '所属会话',
  `role`          VARCHAR(16)  NOT NULL COMMENT 'user/assistant',
  `content`       TEXT         NOT NULL COMMENT '消息内容',
  `intent`        VARCHAR(32)  NOT NULL DEFAULT '' COMMENT 'AI 回答的意图标注',
  `sources`       JSON         NULL COMMENT '引用来源列表',
  `feedback`      VARCHAR(16)  NOT NULL DEFAULT '' COMMENT 'like/dislike/空',
  `feedback_text` VARCHAR(500) NOT NULL DEFAULT '' COMMENT '反馈文字',
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_session_id` (`session_id`),
  CONSTRAINT `fk_messages_session` FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='对话消息表';

-- ---------- 知识库表 ----------
CREATE TABLE IF NOT EXISTS `knowledge_bases` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(128) NOT NULL COMMENT '知识库名称',
  `description` VARCHAR(500) NOT NULL DEFAULT '',
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识库表';

-- ---------- 知识文档表 ----------
CREATE TABLE IF NOT EXISTS `knowledge_documents` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `kb_id`       BIGINT UNSIGNED NOT NULL COMMENT '所属知识库',
  `filename`    VARCHAR(255) NOT NULL COMMENT '原始文件名',
  `file_type`   VARCHAR(16)  NOT NULL DEFAULT '' COMMENT 'txt/md/pdf',
  `file_size`   INT          NOT NULL DEFAULT 0 COMMENT '字节',
  `status`      VARCHAR(16)  NOT NULL DEFAULT 'processing' COMMENT 'processing/ready/failed',
  `chunk_count` INT          NOT NULL DEFAULT 0,
  `error_msg`   VARCHAR(500) NOT NULL DEFAULT '',
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_kb_id` (`kb_id`),
  CONSTRAINT `fk_docs_kb` FOREIGN KEY (`kb_id`) REFERENCES `knowledge_bases`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识文档表';

-- ---------- 每日用量表 ----------
CREATE TABLE IF NOT EXISTS `daily_usage` (
  `id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    BIGINT UNSIGNED NOT NULL,
  `usage_date` DATE NOT NULL,
  `used_count` INT NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_date` (`user_id`, `usage_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='每用户每日提问用量表';
