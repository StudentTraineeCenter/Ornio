import os
import unittest
from pathlib import Path
from uuid import uuid4

from sqlalchemy import text
import test_stations
from app.database import engine


@unittest.skipUnless(os.getenv("ORNIO_TEST_POSTGRES") == "1", "requires PostgreSQL")
class ResearchTests(unittest.TestCase):
    @classmethod
    def tearDownClass(cls):
        engine.dispose()

    def setUp(self):
        test_stations.StationTests.setUp(self)
        self.sid = test_stations.StationTests.approved(self)
        self.path = "/research/" + self.sid
        conn = self.db.connection()
        for table in ("lokality", "zapisniky", "zapisnik_ptaky"):
            conn.exec_driver_sql("CREATE TABLE " + table + " (LIKE public." + table + " INCLUDING ALL)")
        conn.exec_driver_sql("ALTER TABLE zapisniky DROP COLUMN IF EXISTS research_excluded")
        conn.exec_driver_sql("ALTER TABLE zapisnik_ptaky DROP COLUMN IF EXISTS bird_count")
        conn.exec_driver_sql("""ALTER TABLE ptaky ADD typ_ptaka_id uuid DEFAULT gen_random_uuid(),
            ADD nazev_sk text, ADD biologie text DEFAULT '', ADD status text[] DEFAULT '{}',
            ADD nazev_lat text DEFAULT 'test', ADD poznavani_v_prirode text DEFAULT '',
            ADD rozsireni_a_biotop text DEFAULT '', ADD potrava text DEFAULT '',
            ADD hnizdi_od int DEFAULT 1, ADD hnizdi_do int DEFAULT 5""")
        conn.exec_driver_sql((Path(__file__).resolve().parents[1] / "database/research.sql").read_text())
        conn.exec_driver_sql("CREATE TABLE typy_ptaku (id uuid PRIMARY KEY, nazev text)")
        conn.exec_driver_sql((Path(__file__).resolve().parents[1] / "database/sighting_photos.sql").read_text())
        self.bird = str(uuid4())
        self.db.execute(text("INSERT INTO ptaky(id,nazev_cz) VALUES (:id,'Test bird')"), {"id": self.bird})
        self.db.commit()
        self.trip = dict(nazev="Private", location=dict(gps_lat=49.15, gps_lon=14.75, nazev="secret"),
                         cas_od="2026-02-01T10:00:00Z", cas_do="2026-02-01T14:00:00Z",
                         spatreni=[dict(ptak_id=self.bird, cas_pozorovani="2026-02-01T11:00:00Z",
                                        bird_count=7, poznamka="private notes")])

    def enable(self, historical=False):
        result = self.client.put("/research/me", json=dict(enabled=True, station_id=self.sid,
                                                            historical=historical))
        self.assertEqual(result.status_code, 204, result.text)

    def test_consent_and_export(self):
        c = self.client
        self.user = self.other
        trip = c.post("/zapisniky", json=self.trip).json()
        self.enable()
        self.assertEqual(c.get("/research/me").json()["records"], [])
        self.enable(True)
        self.assertEqual(c.get(self.path+"/dashboard").status_code, 403)
        self.user = self.applicant
        dash = c.get(self.path+"/dashboard").json()
        self.assertEqual((dash["records"], dash["individuals"], dash["points"]), (1, 7, []))
        self.assertEqual(c.get(self.path+"/dashboard?start=2026-03-01").json()["records"], 0)
        self.assertEqual(c.put("/research/species/"+self.bird+"?sensitive=false").status_code, 403)
        self.user = self.admin
        self.assertEqual(c.put("/research/species/"+self.bird+"?sensitive=false").status_code, 204)
        self.user = self.applicant
        self.assertEqual(c.get(self.path+"/dashboard").json()["points"], [[49.15,14.75,1]])
        csv = c.get(self.path+"/export").text
        self.assertIn("Test bird", csv)
        for private in ("Private","secret","private notes",str(self.other.id)):
            self.assertNotIn(private, csv)
        url = "/research/me/"+trip["spatreni"][0]["id"]
        self.assertEqual(c.delete(url).status_code, 404)
        self.user = self.other
        self.assertEqual(len(c.get("/research/me").json()["exports"]), 1)
        self.assertEqual(c.delete(url).status_code, 204)
        self.trip["spatreni"][0]["id"] = trip["spatreni"][0]["id"]
        self.assertEqual(c.put("/zapisniky/"+trip["id"], json=self.trip).status_code, 200)
        self.enable(True)
        self.user = self.applicant
        self.assertEqual(c.get(self.path+"/dashboard").json()["records"], 0)

    def test_automatic_and_exclusion(self):
        c = self.client
        self.enable()
        trip = c.post("/zapisniky", json=self.trip).json()
        self.assertEqual(c.get(self.path+"/dashboard").json()["records"], 1)
        self.trip["research_excluded"] = True
        self.trip["spatreni"][0]["id"] = trip["spatreni"][0]["id"]
        self.assertEqual(c.put("/zapisniky/"+trip["id"], json=self.trip).status_code, 200)
        self.assertEqual(c.get(self.path+"/dashboard").json()["records"], 0)
        self.assertEqual(c.post("/zapisniky",json=self.trip).status_code, 201)
        self.assertEqual(c.get(self.path+"/dashboard").json()["records"], 0)

    def test_change_station_disable_and_withdraw(self):
        c = self.client
        self.enable()
        self.assertEqual(c.post("/zapisniky", json=self.trip).status_code, 201)
        self.form["name"] = "Second"
        second = test_stations.StationTests.approved(self)
        self.assertEqual(c.put("/research/me", json=dict(enabled=True, station_id=second,
                                                        historical=True)).status_code, 204)
        self.assertEqual(c.post("/zapisniky", json=self.trip).status_code, 201)
        self.assertEqual(c.put("/research/me", json={"enabled": False}).status_code, 204)
        self.assertEqual(c.post("/zapisniky", json=self.trip).status_code, 201)
        paths = [self.path+"/dashboard", "/research/"+second+"/dashboard"]
        self.assertEqual([c.get(path).json()["records"] for path in paths], [1, 1])
        self.assertEqual(c.put("/research/me", json=dict(enabled=False, withdraw_all=True)).status_code, 204)
        self.assertEqual([c.get(path).json()["records"] for path in paths], [0, 0])

    def test_roles_suspension_and_sensitive_trip(self):
        c = self.client
        self.enable()
        second = str(uuid4())
        self.db.execute(text("INSERT INTO ptaky(id,nazev_cz) VALUES (:id,'Protected')"), {"id": second})
        self.db.execute(text("INSERT INTO research_species VALUES (:id,false)"), {"id": self.bird})
        self.db.execute(text("""INSERT INTO station_staff VALUES (:sid,:uid,'operator',true)"""),
                        {"sid": self.sid, "uid": self.other.id})
        self.db.commit()
        self.trip["spatreni"].append(dict(ptak_id=second, cas_pozorovani="2026-02-01T10:00:00Z"))
        self.assertEqual(c.post("/zapisniky", json=self.trip).status_code, 201)
        self.user = self.other
        self.assertEqual(c.get(self.path+"/dashboard").status_code, 403)
        self.assertEqual(c.get(self.path+"/export").status_code, 403)
        self.db.execute(text("UPDATE station_staff SET role='researcher' WHERE user_id=:uid"),
                        {"uid": self.other.id})
        self.db.commit()
        dash = c.get(self.path+"/dashboard?bird="+self.bird).json()
        self.assertEqual((dash["records"], dash["hidden"], dash["points"]), (1, 1, []))
        self.assertNotIn("49.15", c.get(self.path+"/export?bird="+self.bird).text)
        self.user = self.admin
        path = "/research/species/" + second
        self.assertEqual(c.put(path+"?sensitive=true").status_code, 204)
        self.user = self.other
        self.assertEqual(c.get(self.path+"/dashboard?bird="+self.bird).json()["points"], [[49.2, 14.8, 1]])
        self.assertNotIn("49.15", c.get(self.path+"/export").text)
        self.user = self.admin
        self.assertEqual(c.delete(path).status_code, 204)
        self.user = self.other
        self.assertEqual(c.get(self.path+"/dashboard").json()["points"], [])
        self.db.execute(text("UPDATE stations SET status='suspended'"))
        self.db.commit()
        self.assertEqual(c.get(self.path+"/export").status_code, 404)
        self.user = self.applicant
        self.assertEqual(c.post("/zapisniky", json=self.trip).status_code, 201)
        self.assertEqual(len(c.get("/research/me").json()["records"]), 2)

    def test_group_classification(self):
        second = str(uuid4())
        self.db.execute(text("INSERT INTO ptaky(id,nazev_cz) VALUES (:id,'Second')"), {"id": second})
        self.db.execute(text("INSERT INTO typy_ptaku SELECT DISTINCT typ_ptaka_id,'Group' FROM ptaky"))
        self.db.commit()
        path = "/research/species"
        payload = {"ids": [self.bird, second], "level": "common"}
        self.assertEqual(self.client.put(path, json=payload).status_code, 403)
        self.user = self.admin
        for level, flag in [("common", False), ("sensitive", True), ("unknown", None)]:
            payload["level"] = level
            self.assertEqual(self.client.put(path, json=payload).status_code, 204)
            birds = self.client.get(path).json()
            self.assertEqual([(b["category"], b["sensitive"]) for b in birds], [("Group", flag)] * 2)
        payload.update(ids=[self.bird, str(uuid4())], level="common")
        self.assertEqual(self.client.put(path, json=payload).status_code, 422)
        self.assertIsNone(self.client.get(path).json()[0]["sensitive"])

    def test_sighting_photos(self):
        import json
        from io import BytesIO
        from unittest.mock import patch
        from PIL import Image
        from app import storage

        blobs = {}
        self.enterContext(patch.object(storage, "upload", lambda k, data, **kw: blobs.update({k: data})))
        self.enterContext(patch.object(storage, "download", lambda k, **kw: blobs[k]))
        self.enterContext(patch.object(storage, "discard", lambda k, **kw: blobs.pop(k)))
        img = BytesIO()
        Image.new("RGB", (20, 10)).save(img, "JPEG")
        files = {"photos": ("bird.jpg", img.getvalue(), "image/jpeg")}
        item = self.trip["spatreni"][0]
        self.trip["spatreni"].append(dict(item, bird_count=2))
        data = {"payload": json.dumps(self.trip), "positions": "1"}
        c = self.client
        response = c.post("/zapisniky/with-photos", data=data, files=files)
        self.assertEqual(response.status_code, 201, response.text)
        trip = response.json()
        base = "/zapisniky/" + trip["id"]
        row = next(s for s in trip["spatreni"] if s["has_photo"])
        self.assertEqual(row["bird_count"], 2)
        self.assertNotIn("photo_key", row)
        path = base + "/spatreni/" + row["id"]
        self.assertEqual(c.get(path + "/photo").content[8:12], b"WEBP")
        self.user = self.other
        self.assertEqual(c.get(path + "/photo").status_code, 404)
        self.user = self.applicant
        self.assertEqual(c.delete(path).status_code, 204)
        self.assertFalse(blobs)
        data = {"payload": json.dumps(item), "positions": "0"}
        self.assertEqual(c.post(base + "/spatreni/with-photos", data=data, files=files).status_code, 201)
        self.assertEqual(len(blobs), 1)
        self.assertEqual(c.put(base + "/with-photos", data={"payload": json.dumps(self.trip),
                         "positions": "0"}, files=files).status_code, 200)
        self.assertEqual(len(blobs), 1)
        self.assertEqual(c.delete(base).status_code, 204)
        self.assertFalse(blobs)
