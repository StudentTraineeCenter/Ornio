ALTER TABLE lokality ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES users(id);
