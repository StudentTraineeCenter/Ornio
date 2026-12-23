ALTER TABLE stations
    ADD COLUMN description varchar(2000) NOT NULL DEFAULT '',
    ADD COLUMN logo varchar(64),
    ADD COLUMN cover varchar(64),
    ADD COLUMN proposed_name varchar(150),
    ADD COLUMN proposed_lat double precision,
    ADD COLUMN proposed_lon double precision,
    ADD COLUMN proposed_by uuid REFERENCES users,
    ADD COLUMN change_reason varchar(1000);

CREATE TABLE station_staff (
    station_id uuid REFERENCES stations ON DELETE CASCADE,
    user_id uuid REFERENCES users ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('admin','operator','researcher')),
    accepted boolean NOT NULL DEFAULT false,
    PRIMARY KEY(station_id,user_id)
);
INSERT INTO station_staff (station_id,user_id,role,accepted)
SELECT id,administrator_id,'admin',true FROM stations WHERE administrator_id IS NOT NULL;
CREATE INDEX staff_user ON station_staff(user_id);

CREATE TABLE station_threads (
    station_id uuid REFERENCES stations ON DELETE CASCADE,
    customer_id uuid REFERENCES users ON DELETE CASCADE,
    assigned_to uuid REFERENCES users ON DELETE SET NULL,
    customer_read bigint NOT NULL DEFAULT 0,
    team_read bigint NOT NULL DEFAULT 0,
    PRIMARY KEY(station_id,customer_id)
);
CREATE TABLE station_messages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    station_id uuid NOT NULL,
    customer_id uuid NOT NULL,
    author_id uuid NOT NULL REFERENCES users,
    team boolean NOT NULL,
    body varchar(4000) NOT NULL,
    bird_id uuid REFERENCES ptaky(id),
    photo_key varchar(64) UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY(station_id,customer_id) REFERENCES station_threads ON DELETE CASCADE
);
CREATE INDEX station_history ON station_messages(station_id,customer_id,id);
