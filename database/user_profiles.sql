ALTER TABLE users
    ADD COLUMN IF NOT EXISTS first_name varchar(100),
    ADD COLUMN IF NOT EXISTS last_name varchar(100),
    ADD COLUMN IF NOT EXISTS bio varchar(500),
    ADD COLUMN IF NOT EXISTS avatar_key varchar(64);
