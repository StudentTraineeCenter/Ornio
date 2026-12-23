-- Pouze pro databázi bez navázaných dat. Pro aktualizaci stačí seed.sql.
-- Odstraní všechny druhy i jejich odvozené statistiky. Kategorie zůstanou.
BEGIN;
LOCK TABLE ptaky IN SHARE ROW EXCLUSIVE MODE;
DO $reset$
BEGIN
    IF EXISTS (SELECT 1 FROM research_species) THEN
        RAISE EXCEPTION 'Druhy mají nastavenou ochranu. Použijte seed.sql bez resetu.';
    END IF;
    -- Cizí klíče ochrání pozorování, zprávy i výzkumné příspěvky.
    DELETE FROM ptaky;
EXCEPTION WHEN foreign_key_violation THEN
    RAISE EXCEPTION 'Na druhy odkazují další záznamy. Použijte seed.sql bez resetu.';
END
$reset$;
COMMIT;
