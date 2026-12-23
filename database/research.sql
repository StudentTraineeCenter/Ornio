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
