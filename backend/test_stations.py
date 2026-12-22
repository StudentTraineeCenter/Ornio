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
        conn.exec_driver_sql("CREATE TABLE users (id uuid PRIMARY KEY, username text)")
        conn.exec_driver_sql((Path(__file__).resolve().parents[1] / "database/stations.sql").read_text())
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
