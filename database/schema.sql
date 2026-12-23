CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username      varchar(50)  NOT NULL UNIQUE,
    email         varchar(255) NOT NULL UNIQUE,
    first_name    varchar(100),
    last_name     varchar(100),
    bio           varchar(500),
    avatar_key    varchar(64),
    password_hash varchar(255) NOT NULL,
    created_at    timestamptz  NOT NULL DEFAULT now()
);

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

CREATE TABLE lokality (
    owner_id uuid REFERENCES users(id),
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nazev       varchar(150) NOT NULL,
    okres       varchar(100) NOT NULL DEFAULT '',
    gps_lat     double precision CHECK (gps_lat BETWEEN -90 AND 90),
    gps_lon     double precision CHECK (gps_lon BETWEEN -180 AND 180),
    typ_biotopu varchar(100) NOT NULL DEFAULT ''
);

CREATE TABLE typy_ptaku (
    id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nazev varchar(100) NOT NULL UNIQUE
);

CREATE TABLE ptaky (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    typ_ptaka_id    uuid NOT NULL REFERENCES typy_ptaku(id),
    nazev_cz        varchar(150) NOT NULL UNIQUE,
    nazev_lat       varchar(150) NOT NULL UNIQUE,
    nazev_sk        varchar(150),
    biologie        text NOT NULL DEFAULT '',
    status          text[] NOT NULL DEFAULT '{}' CHECK (
        status <@ ARRAY['Ex','H','NH','VH','T','NT','Z','NZ','I']
        AND array_position(status, NULL) IS NULL
    ),
    poznavani_v_prirode text NOT NULL DEFAULT '',
    rozsireni_a_biotop       text NOT NULL DEFAULT '',
    potrava         text NOT NULL DEFAULT '',
    hnizdi_od smallint NOT NULL CHECK (hnizdi_od BETWEEN 1 AND 12),
    hnizdi_do smallint NOT NULL CHECK (hnizdi_do BETWEEN 1 AND 12)
);


CREATE TABLE zapisniky (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lokalita_id uuid NOT NULL REFERENCES lokality(id),
    nazev       varchar(200) NOT NULL,
    cas_od      timestamptz NOT NULL,
    cas_do      timestamptz NOT NULL,
    poznamky    text NOT NULL DEFAULT '',
    viditelnost varchar(10) NOT NULL DEFAULT 'soukromy'
                CHECK (viditelnost IN ('soukromy', 'pratele', 'verejny')),
    CHECK (cas_do >= cas_od)
);


CREATE TABLE zapisnik_ptaky (
    photo_key varchar(37),
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    zapisnik_id    uuid NOT NULL REFERENCES zapisniky(id) ON DELETE CASCADE,
    ptak_id        uuid NOT NULL REFERENCES ptaky(id),
    chovani        varchar(100) NOT NULL DEFAULT '',
    cas_pozorovani timestamptz NOT NULL,
    poznamka       text NOT NULL DEFAULT ''
);

CREATE TABLE statistiky_ptaku (
    ptak_id             uuid PRIMARY KEY REFERENCES ptaky(id) ON DELETE CASCADE,
    pocet_pozorovani    integer NOT NULL DEFAULT 0,
    pocet_lokalit       integer NOT NULL DEFAULT 0,
    posledni_pozorovani timestamptz,
    obsazenost_cr       numeric(5,2) NOT NULL DEFAULT 0
);


CREATE INDEX idx_zapisniky_user_cas  ON zapisniky (user_id, cas_od DESC);
CREATE INDEX idx_zapisniky_lokalita  ON zapisniky (lokalita_id);
CREATE INDEX idx_spatreni_zapisnik   ON zapisnik_ptaky (zapisnik_id);
CREATE INDEX idx_spatreni_ptak       ON zapisnik_ptaky (ptak_id);
CREATE INDEX idx_ptaky_typ           ON ptaky (typ_ptaka_id);


CREATE FUNCTION prepocitej_statistiku(p_ptak_id uuid) RETURNS void AS $$
DECLARE
    v_lokalit_celkem integer;
BEGIN
    SELECT count(*) INTO v_lokalit_celkem FROM lokality;

    INSERT INTO statistiky_ptaku
        (ptak_id, pocet_pozorovani, pocet_lokalit, posledni_pozorovani, obsazenost_cr)
    SELECT
        p_ptak_id,
        count(zp.id),
        count(DISTINCT z.lokalita_id),
        max(zp.cas_pozorovani),
        CASE WHEN v_lokalit_celkem = 0 THEN 0
             ELSE round(100.0 * count(DISTINCT z.lokalita_id) / v_lokalit_celkem, 2)
        END
    FROM zapisnik_ptaky zp
    JOIN zapisniky z ON z.id = zp.zapisnik_id
    WHERE zp.ptak_id = p_ptak_id
    ON CONFLICT (ptak_id) DO UPDATE SET
        pocet_pozorovani    = EXCLUDED.pocet_pozorovani,
        pocet_lokalit       = EXCLUDED.pocet_lokalit,
        posledni_pozorovani = EXCLUDED.posledni_pozorovani,
        obsazenost_cr       = EXCLUDED.obsazenost_cr;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION trg_spatreni_statistiky() RETURNS trigger AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        PERFORM prepocitej_statistiku(NEW.ptak_id);
    END IF;
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        PERFORM prepocitej_statistiku(OLD.ptak_id);
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER spatreni_statistiky
AFTER INSERT OR UPDATE OR DELETE ON zapisnik_ptaky
FOR EACH ROW EXECUTE FUNCTION trg_spatreni_statistiky();

CREATE FUNCTION trg_zapisnik_lokalita() RETURNS trigger AS $$
DECLARE
    v_ptak uuid;
BEGIN
    FOR v_ptak IN
        SELECT DISTINCT ptak_id FROM zapisnik_ptaky WHERE zapisnik_id = NEW.id
    LOOP
        PERFORM prepocitej_statistiku(v_ptak);
    END LOOP;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER zapisnik_zmena_lokality
AFTER UPDATE OF lokalita_id ON zapisniky
FOR EACH ROW EXECUTE FUNCTION trg_zapisnik_lokalita();

CREATE FUNCTION trg_ptak_statistika() RETURNS trigger AS $$
BEGIN
    INSERT INTO statistiky_ptaku (ptak_id) VALUES (NEW.id);
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ptak_nova_statistika
AFTER INSERT ON ptaky
FOR EACH ROW EXECUTE FUNCTION trg_ptak_statistika();

ALTER TABLE users ADD COLUMN IF NOT EXISTS show_online boolean NOT NULL DEFAULT false;

CREATE TABLE conversations (
    id varchar(73) PRIMARY KEY
);
CREATE TABLE conversation_members (
    conversation_id varchar(73) REFERENCES conversations ON DELETE CASCADE,
    user_id uuid REFERENCES users ON DELETE CASCADE,
    last_read integer NOT NULL DEFAULT 0,
    PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX member_user ON conversation_members(user_id);
CREATE TABLE messages (
    id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    conversation_id varchar(73) NOT NULL REFERENCES conversations ON DELETE CASCADE,
    sender_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
    body varchar(4000) NOT NULL,
    bird_id uuid REFERENCES ptaky,
    sent_at timestamptz NOT NULL DEFAULT now(),
    edited boolean NOT NULL DEFAULT false
);
CREATE INDEX message_history ON messages(conversation_id,id);
CREATE TABLE message_attachments (
    message_id integer PRIMARY KEY REFERENCES messages ON DELETE CASCADE,
    blob_key varchar(64) NOT NULL UNIQUE
);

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

ALTER TABLE zapisniky ADD COLUMN research_excluded boolean NOT NULL DEFAULT false;
ALTER TABLE zapisnik_ptaky ADD COLUMN bird_count integer CHECK (bird_count > 0);
CREATE TABLE research_preferences (
    user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
    station_id uuid REFERENCES stations,
    enabled boolean NOT NULL DEFAULT false,
    CHECK (NOT enabled OR station_id IS NOT NULL)
);
CREATE TABLE research_contributions (
    sighting_id uuid PRIMARY KEY REFERENCES zapisnik_ptaky ON DELETE CASCADE,
    station_id uuid NOT NULL REFERENCES stations,
    bird_id uuid NOT NULL REFERENCES ptaky,
    observed timestamptz NOT NULL,
    individuals integer,
    latitude double precision,
    longitude double precision,
    shared_at timestamptz NOT NULL DEFAULT now(),
    withdrawn_at timestamptz
);
CREATE INDEX research_station ON research_contributions(station_id) WHERE withdrawn_at IS NULL;
CREATE TABLE research_species (
    bird_id uuid PRIMARY KEY REFERENCES ptaky ON DELETE CASCADE,
    sensitive boolean NOT NULL DEFAULT true
);
CREATE TABLE research_exports (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    station_id uuid NOT NULL REFERENCES stations,
    actor_id uuid NOT NULL REFERENCES users,
    exported_at timestamptz NOT NULL DEFAULT now(),
    filters text NOT NULL,
    records integer NOT NULL
);
CREATE TABLE research_export_items (
    export_id bigint REFERENCES research_exports ON DELETE CASCADE,
    user_id uuid REFERENCES users ON DELETE CASCADE,
    records integer NOT NULL,
    PRIMARY KEY (export_id, user_id)
);

CREATE FUNCTION snapshot_sighting() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    SELECT o.ptak_id,o.cas_pozorovani,o.bird_count,l.gps_lat,l.gps_lon
    INTO NEW.bird_id,NEW.observed,NEW.individuals,NEW.latitude,NEW.longitude
    FROM zapisnik_ptaky o JOIN zapisniky z ON z.id=o.zapisnik_id
    JOIN lokality l ON l.id=z.lokalita_id WHERE o.id=NEW.sighting_id;
    RETURN NEW;
END $$;
CREATE TRIGGER research_snapshot BEFORE INSERT ON research_contributions
FOR EACH ROW EXECUTE FUNCTION snapshot_sighting();

CREATE FUNCTION share_new_sighting() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO research_contributions(sighting_id, station_id)
    SELECT NEW.id, p.station_id FROM zapisniky z
    JOIN research_preferences p ON p.user_id=z.user_id
    JOIN stations s ON s.id=p.station_id
    WHERE z.id=NEW.zapisnik_id AND p.enabled AND NOT z.research_excluded AND s.status='approved'
    FOR SHARE OF p,s;
    RETURN NEW;
END $$;
CREATE TRIGGER research_insert AFTER INSERT ON zapisnik_ptaky
FOR EACH ROW EXECUTE FUNCTION share_new_sighting();

CREATE FUNCTION exclude_research_trip() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE research_contributions c SET withdrawn_at=now()
    FROM zapisnik_ptaky o WHERE o.zapisnik_id=NEW.id AND c.sighting_id=o.id AND c.withdrawn_at IS NULL;
    RETURN NEW;
END $$;
CREATE TRIGGER research_exclusion AFTER UPDATE OF research_excluded ON zapisniky
FOR EACH ROW WHEN (NEW.research_excluded) EXECUTE FUNCTION exclude_research_trip();
