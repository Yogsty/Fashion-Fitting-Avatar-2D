ALTER TABLE dresses ADD COLUMN silhouette VARCHAR(32) NOT NULL DEFAULT 'a_line';
ALTER TABLE fitting_events ADD COLUMN metadata JSON NULL;
ALTER TABLE recommendation_logs ADD COLUMN metadata JSON NULL;
CREATE TABLE customer_feedback (
 id INTEGER NOT NULL AUTO_INCREMENT, session_id INTEGER NOT NULL, dress_id INTEGER NOT NULL,
 measurement_id INTEGER NULL, recommendation_batch_id CHAR(36) NULL,
 context_key VARCHAR(64) NOT NULL, visual INTEGER NULL, relevance INTEGER NULL, interest INTEGER NULL,
 algorithm_version VARCHAR(32) NOT NULL, created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL, PRIMARY KEY(id), UNIQUE KEY feedback_context(session_id, dress_id, context_key),
 INDEX feedback_time(created_at),
 CONSTRAINT feedback_session FOREIGN KEY(session_id) REFERENCES anonymous_sessions(id) ON DELETE CASCADE,
 CONSTRAINT feedback_dress FOREIGN KEY(dress_id) REFERENCES dresses(id) ON DELETE RESTRICT,
 CONSTRAINT feedback_measurement FOREIGN KEY(measurement_id) REFERENCES dress_measurements(id) ON DELETE SET NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
