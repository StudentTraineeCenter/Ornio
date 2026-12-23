"""Set ORNIO_TEST_POSTGRES=1 for the rollback-only PostgreSQL checks."""
import os
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import engine, get_db
from app.main import app
from app.models import Users
from app.routers import stations
from app.security import get_current_user


@unittest.skipUnless(os.getenv("ORNIO_TEST_POSTGRES") == "1", "requires PostgreSQL")
class StationTests(unittest.TestCase):
    @classmethod
    def tearDownClass(cls):
        engine.dispose()

    def setUp(self):
        conn = self.enterContext(engine.connect())
        self.addCleanup(conn.rollback)
        schema = "station_test_" + uuid4().hex
        conn.exec_driver_sql("CREATE SCHEMA " + schema)
        conn.exec_driver_sql("SET LOCAL search_path TO " + schema)
        conn.exec_driver_sql("CREATE TABLE ptaky (id uuid PRIMARY KEY, nazev_cz text)")
        conn.exec_driver_sql("CREATE TABLE users (id uuid PRIMARY KEY, username text)")
        conn.exec_driver_sql((Path(__file__).resolve().parents[1] / "database/stations.sql").read_text())
        conn.exec_driver_sql((Path(__file__).resolve().parents[1] / "database/station_management.sql").read_text())
        self.db = self.enterContext(Session(conn, join_transaction_mode="create_savepoint"))
        self.applicant, self.admin, self.other = [
            Users(id=uuid4(), username=name, first_name=name, last_name="Test")
            for name in ("Anna", "Petr", "Jan")]
        for person in (self.applicant, self.admin, self.other):
            self.db.execute(text("INSERT INTO users VALUES (:id,:name)"),
                            {"id": person.id, "name": person.username})
        self.db.execute(text("INSERT INTO global_admins(user_id) VALUES (:id)"), {"id": self.admin.id})
        self.db.commit()
        self.user = self.applicant
        self.enterContext(patch.dict(app.dependency_overrides, {
            get_db: lambda: self.db, get_current_user: lambda: self.user,
        }))
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.form = dict(name="Test", email="test@example.org", website="https://example.org",
                         latitude=50, longitude=14)

    def test_decisions(self):
        c = self.client
        self.assertEqual(c.get("/stations/admin").status_code, 403)
        self.assertEqual(c.post("/stations", data={**self.form, "website": "javascript:x"}).status_code, 422)
        station = c.post("/stations", data=self.form).json()["id"]
        url = "/stations/" + station + "/decision"
        self.assertEqual(c.post("/stations", data=self.form).status_code, 409)
        self.assertEqual(c.post(url, json={"action": "approve"}).status_code, 403)
        self.user = self.other
        self.assertEqual(c.get("/stations/mine").json()["applications"], [])
        self.user = self.admin
        self.assertEqual(c.post(url, json={"action": "reject"}).status_code, 422)
        self.assertEqual(c.post(url, json={"action": "reject", "reason": "Missing proof"}).status_code, 204)
        self.assertEqual(c.post(url, json={"action": "approve"}).status_code, 409)
        self.user = self.applicant
        self.assertEqual(c.get("/stations/mine").json()["applications"][0]["reason"], "Missing proof")
        station = c.post("/stations", data=self.form).json()["id"]
        url = "/stations/" + station + "/decision"
        self.user = self.admin
        for action in ("approve", "suspend", "restore"):
            self.assertEqual(c.post(url, json={"action": action, "reason": "Test"}).status_code, 204)
        self.assertEqual(self.db.scalar(text("SELECT administrator_id FROM stations WHERE id=:id"),
                                        {"id": station}), self.applicant.id)
        self.assertEqual(len(c.get("/stations/admin").json()["events"]), 6)

    def approved(self):
        sid = self.client.post("/stations", data=self.form).json()["id"]
        self.user = self.admin
        self.assertEqual(self.client.post("/stations/" + sid + "/decision",
                                         json={"action": "approve"}).status_code, 204)
        self.user = self.applicant
        return sid

    def test_profile_and_ownership(self):
        sid = self.approved()
        c = self.client
        team = "/team/" + sid
        data = dict(self.form, name="New", description="Birds")
        self.assertEqual(c.put(team, json=data).status_code, 204)
        self.assertEqual(c.get("/directory").json()[0]["name"], "Test")
        staff = team + "/staff"
        target = staff + "/" + str(self.other.id)
        self.assertEqual(c.post(staff, json={"username": "Jan", "role": "admin"}).status_code, 201)
        self.assertEqual(c.post(target + "/transfer").status_code, 409)
        self.user = self.other
        self.assertEqual(c.get(staff).status_code, 403)
        self.assertEqual(c.post(team + "/respond/accept").status_code, 204)
        self.user = self.applicant
        self.assertEqual(c.post(target + "/transfer").status_code, 204)
        self.assertEqual(c.post(target + "/remove").status_code, 409)
        self.user = self.admin
        self.assertEqual(c.post(team + "/review", json={"action": "approve"}).status_code, 204)
        self.assertEqual(c.get("/directory").json()[0]["name"], "New")
        for action in ("suspend","restore"):
            self.assertEqual(c.post("/stations/" + sid + "/decision",
                                    json={"action": action,"reason": "test"}).status_code, 204)
        self.user = self.other
        self.assertTrue(c.get("/team").json()[0]["owner"])

    def test_station_inbox(self):
        c = self.client
        sid = self.approved()
        team = "/team/" + sid
        staff = team + "/staff"
        target = staff + "/" + str(self.other.id)
        inbox = "/station-chat/" + sid
        room = inbox + "?customer=" + str(self.admin.id)
        self.assertEqual(c.post(staff, json={"username":"Jan","role":"researcher"}).status_code, 201)
        self.user = self.other
        c.post(team + "/respond/accept")
        self.user = self.admin
        self.assertEqual(c.post(inbox, data={"body":"Hello"}).status_code, 201)
        self.assertEqual(c.get(room).status_code, 403)
        self.user = self.other
        self.assertEqual(c.get(room).status_code, 403)
        self.user = self.applicant
        c.post(target + "/operator")
        self.user = self.other
        self.assertEqual(c.get("/station-chat").json()[0]["unread"], 1)
        self.assertEqual(c.post(inbox + "/assign/" + str(self.admin.id)).status_code, 204)
        self.assertEqual(c.post(room, data={"body":"Hi"}).status_code, 201)
        self.user = self.applicant
        self.assertEqual(c.post(room, data={"body":"Hi"}).status_code, 409)
        self.assertEqual(c.get(room).json()["messages"][-1]["operator"], "Jan")
        self.user = self.admin
        self.assertNotIn("Jan", c.get(inbox).text)
        self.assertNotIn("Jan", c.get("/station-chat").text)
        mid = c.get(inbox).json()["messages"][-1]["id"]
        self.assertEqual(c.post(inbox+"/read/"+str(mid)).status_code, 204)
        self.assertEqual(c.get("/station-chat").json()[0]["unread"], 0)
        self.user = self.applicant
        c.post(target + "/remove")
        self.user = self.other
        self.assertEqual(c.get(room).status_code, 403)
        self.assertEqual(c.post(room, data={"body":"Hi"}).status_code, 403)
        self.user = self.admin
        c.post("/stations/"+sid+"/decision", json={"action":"suspend","reason":"test"})
        self.assertEqual(c.get("/directory").json(), [])
        self.assertEqual(c.post(inbox, data={"body":"Hi"}).status_code, 404)

    @patch("app.routers.station_chat.storage")
    @patch("app.routers.station_chat.photo_bytes", return_value=b"webp")
    def test_private_attachment(self, encode, store):
        sid = self.approved()
        c = self.client
        path = "/station-chat/" + sid
        bird = uuid4()
        self.db.execute(text("INSERT INTO ptaky VALUES (:id,'Test bird')"), {"id": bird})
        self.db.commit()
        self.user = self.other
        result = c.post(path, data={"bird_id": str(bird)}, files={"image": ("a.jpg", b"test")})
        self.assertEqual(result.status_code, 201)
        msg = c.get(path).json()["messages"][0]
        self.assertEqual(msg["species"], "Test bird")
        url = path + "/photos/" + str(msg["id"])
        store.download.return_value = b"webp"
        self.assertEqual(c.get(url).content, b"webp")
        self.user = self.admin
        self.assertEqual(c.get(url).status_code, 404)
        self.assertEqual(c.get(url + "?customer=" + str(self.other.id)).status_code, 403)
        self.user = self.applicant
        self.assertEqual(c.get(url + "?customer=" + str(self.other.id)).content, b"webp")

    def test_self_review(self):
        self.user = self.admin
        station = self.client.post("/stations", data=self.form).json()["id"]
        response = self.client.post("/stations/" + station + "/decision", json={"action": "approve"})
        self.assertEqual(response.status_code, 409)

    @patch.object(stations, "documents")
    def test_document(self, mock):
        data = b"%PDF-1.7 test"
        mock.return_value.download_blob.return_value.readall.return_value = data
        result = self.client.post("/stations", data=self.form, files={"document": ("proof.pdf", data)})
        url = "/stations/" + result.json()["id"] + "/document"
        self.assertEqual(self.client.get(url).status_code, 403)
        self.user = self.admin
        self.assertEqual(self.client.get(url).content, data)
        self.assertNotIn("document_key", self.client.get("/stations/admin").text)
