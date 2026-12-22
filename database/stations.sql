CREATE TABLE global_admins (
    user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
    granted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    applicant_id uuid NOT NULL REFERENCES users,
    administrator_id uuid REFERENCES users,
    name varchar(150) NOT NULL,
    website varchar(500) NOT NULL,
    email varchar(254) NOT NULL,
    latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    document_key varchar(64),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','suspended')),
    reason varchar(1000),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((status IN ('approved','suspended')) = (administrator_id IS NOT NULL))
);
CREATE UNIQUE INDEX station_active_name ON stations(lower(name)) WHERE status <> 'rejected';
CREATE INDEX station_applicant ON stations(applicant_id);
CREATE TABLE station_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    station_id uuid NOT NULL REFERENCES stations,
    actor_id uuid NOT NULL REFERENCES users,
    action text NOT NULL,
    reason varchar(1000),
    created_at timestamptz NOT NULL DEFAULT now()
);
