-- Run once on existing installations, in the same release as the updated API.
BEGIN;
ALTER TABLE ptaky RENAME COLUMN jak_poznat TO poznavani_v_prirode;
ALTER TABLE ptaky RENAME COLUMN rozsireni TO rozsireni_a_biotop;
ALTER TABLE ptaky RENAME COLUMN hnizdi_od_mesic TO hnizdi_od;
ALTER TABLE ptaky RENAME COLUMN hnizdi_do_mesic TO hnizdi_do;
ALTER TABLE ptaky
    ADD COLUMN nazev_sk varchar(150),
    ADD COLUMN biologie text NOT NULL DEFAULT '',
    ADD COLUMN status text[] NOT NULL DEFAULT '{}' CHECK (
        status <@ ARRAY['Ex','H','NH','VH','T','NT','Z','NZ','I']
        AND array_position(status, NULL) IS NULL
    );
COMMIT;
