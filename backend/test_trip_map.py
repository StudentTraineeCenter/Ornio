import unittest
from types import SimpleNamespace

from fastapi import Response
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.routers.trip_map import map_trips


class MapTests(unittest.TestCase):
    def setUp(self):
        self.db = Session(create_engine("sqlite://"))
        self.addCleanup(self.db.close)
        self.db.connection().connection.driver_connection.executescript("""
            CREATE TABLE friendships(sender_id,recipient_id,accepted);
            CREATE TABLE users(id,username);
            CREATE TABLE lokality(id,gps_lat,gps_lon);
            CREATE TABLE zapisniky(id,user_id,lokalita_id,nazev,cas_od,cas_do,viditelnost,poznamky);
            CREATE TABLE zapisnik_ptaky(zapisnik_id,ptak_id,cas_pozorovani,poznamka);
            CREATE TABLE ptaky(id,nazev_cz,nazev_lat);
            CREATE TABLE research_species(bird_id,sensitive);
            INSERT INTO users VALUES (1,'me'),(2,'other');
            INSERT INTO lokality VALUES (1,49.83456,15.22456),(2,NULL,NULL);
            INSERT INTO zapisniky VALUES
                (1,1,1,'mine',1,2,'soukromy','secret'),
                (2,2,1,'private',1,2,'soukromy','secret'),
                (3,2,1,'friends',1,2,'pratele','secret'),
                (4,2,1,'public',1,2,'verejny','secret'),
                (5,2,2,'missing',1,2,'verejny','secret');
            INSERT INTO ptaky VALUES (1,'A','a'),(2,'B','b');
            INSERT INTO research_species VALUES (1,0),(2,1);
            INSERT INTO zapisnik_ptaky VALUES (4,1,1,'secret'),(4,1,2,'secret'),(4,2,3,'secret');
        """)

    def trips(self, viewer=1):
        result = map_trips(Response(), self.db, SimpleNamespace(id=viewer))
        self.assertNotIn("secret", str(result))
        return {t["id"]: t for t in result}

    def test_access(self):
        self.assertEqual(set(self.trips()), {1, 4})
        for sender, recipient in [(1, 2), (2, 1)]:
            self.db.execute(text("INSERT INTO friendships VALUES (:s,:r,0)"), dict(s=sender, r=recipient))
            self.assertNotIn(3, self.trips())
            self.db.execute(text("UPDATE friendships SET accepted=1"))
            self.assertEqual(set(self.trips()), {1, 3, 4})
            self.assertTrue(self.trips()[4]["friend"])
            self.db.execute(text("DELETE FROM friendships"))
            self.assertNotIn(3, self.trips())

    def test_whole_trip_mask_and_owner_exception(self):
        self.assertEqual(len(self.trips()[4]["birds"]), 2)
        self.assertEqual(self.trips()[4]["lat"], 49.8)
        self.assertEqual(self.trips(2)[4]["lat"], 49.83456)
        self.db.execute(text("DELETE FROM research_species WHERE bird_id=2"))
        self.assertNotIn(4, self.trips())
        self.assertIn(4, self.trips(2))
        self.db.execute(text("INSERT INTO research_species VALUES (2,1)"))
        self.assertEqual(self.trips()[4]["lon"], 15.2)
        self.db.execute(text("UPDATE research_species SET sensitive=0"))
        self.assertEqual(self.trips()[4]["lon"], 15.22456)
