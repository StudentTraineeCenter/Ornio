import unittest
from datetime import datetime
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import get_db
from app.main import app
from app.models import Users, Friendship
from app.security import get_current_user


class FriendTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool,
                               connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)

        @event.listens_for(engine, "connect")
        def functions(conn, _):
            conn.create_function("least", 2, min, deterministic=True)
            conn.create_function("greatest", 2, max, deterministic=True)

        Users.__table__.create(engine)
        Friendship.__table__.create(engine)
        db = self.enterContext(Session(engine, expire_on_commit=False))
        self.people = [Users(id=uuid4(), username=name, email=name+"@example.org",
                             password_hash="unused", first_name=name, last_name="Test",
                             created_at=datetime.now())
                       for name in ("Anna", "Petr", "Jan")]
        db.add_all(self.people)
        db.commit()
        self.me = 0
        self.enterContext(patch.dict(app.dependency_overrides, {
            get_db: lambda: db, get_current_user: lambda: self.people[self.me],
        }))
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def send(self, index):
        return self.client.post("/friends/requests", json={"user_id": str(self.people[index].id)})

    def test_privacy_and_permissions(self):
        self.assertEqual(self.send(0).status_code, 400)
        result = self.client.get("/users/search?q=ET").json()
        self.assertEqual([p["username"] for p in result], ["Petr"])
        self.assertEqual(set(result[0]), {"id", "username", "bio", "avatar_url"})
        path = "/friends/requests/" + self.send(1).json()["id"]
        self.assertFalse(self.client.get("/friends/requests").json()[0]["incoming"])
        self.assertEqual(self.client.post(path+"/accept").status_code, 404)
        self.me = 2
        self.assertEqual(self.client.post(path+"/reject").status_code, 404)
        self.assertEqual(self.client.get("/friends/requests").json(), [])
        self.me = 1
        self.assertTrue(self.client.get("/friends/requests").json()[0]["incoming"])
        self.assertEqual(self.client.delete(path).status_code, 404)
        self.assertEqual(self.send(0).status_code, 409)
        self.assertEqual(self.client.post(path+"/accept").status_code, 204)
        self.assertEqual(self.client.get("/friends").json()[0]["first_name"], "Anna")
        self.me = 0
        self.assertEqual(self.client.get("/friends").json()[0]["first_name"], "Petr")
        self.assertEqual(self.send(1).status_code, 409)
        self.assertEqual(self.client.delete("/friends/"+str(self.people[1].id)).status_code, 204)
        self.assertEqual(self.client.get("/friends").json(), [])

    def test_cancel_and_reject(self):
        path = "/friends/requests/" + self.send(1).json()["id"]
        self.assertEqual(self.client.delete(path).status_code, 204)
        path = "/friends/requests/" + self.send(1).json()["id"]
        self.me = 1
        self.assertEqual(self.client.post(path+"/reject").status_code, 204)
        self.assertEqual(self.client.get("/friends/requests").json(), [])
