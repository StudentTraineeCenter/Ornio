CREATE TABLE friendships (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    accepted boolean NOT NULL DEFAULT false,
    CHECK (sender_id <> recipient_id)
);
CREATE UNIQUE INDEX friendships_pair ON friendships
    (least(sender_id, recipient_id), greatest(sender_id, recipient_id));
CREATE INDEX friendships_sender ON friendships(sender_id);
CREATE INDEX friendships_recipient ON friendships(recipient_id);
