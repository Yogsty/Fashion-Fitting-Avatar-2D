ALTER TABLE customer_feedback DROP FOREIGN KEY feedback_session;
ALTER TABLE customer_feedback DROP FOREIGN KEY feedback_dress;
ALTER TABLE customer_feedback DROP FOREIGN KEY feedback_measurement;
ALTER TABLE customer_feedback ADD CONSTRAINT feedback_session FOREIGN KEY(session_id) REFERENCES anonymous_sessions(id) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE customer_feedback ADD CONSTRAINT feedback_dress FOREIGN KEY(dress_id) REFERENCES dresses(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE customer_feedback ADD CONSTRAINT feedback_measurement FOREIGN KEY(measurement_id) REFERENCES dress_measurements(id) ON DELETE SET NULL ON UPDATE CASCADE;
