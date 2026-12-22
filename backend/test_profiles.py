"""Run with python -m unittest test_profiles (requires httpx)."""
import unittest
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi.testclient import TestClient
from PIL import Image

from app import storage
from app.database import get_db
from app.main import app
from app.models import Users
from app.security import get_current_user


class ProfileTests(unittest.TestCase):
    def setUp(self):
        self.user = Users(id=uuid4(), show_online=False, username="test", email="test@example.org",
                          created_at=datetime.now(timezone.utc))
        self.db = Mock()
        self.db.get.return_value = self.user
        self.enterContext(patch.dict(app.dependency_overrides, {
            get_db: lambda: self.db, get_current_user: lambda: self.user,
        }))
        self.folder = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(patch.object(storage, "LOCAL", self.folder))
        self.enterContext(patch.object(storage, "container", return_value=None))
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.url = f"/profiles/{self.user.id}"
        self.names = {"first_name": " Eva ", "last_name": "Nová"}

    def test_completion_and_privacy(self):
        self.assertEqual(self.client.get("/zapisniky").status_code, 403)
        result = self.client.put("/profiles/me", data=self.names).json()
        self.assertTrue(result["profile_complete"])
        self.assertEqual(result["first_name"], "Eva")
        self.assertIsNone(result["avatar_url"])
        self.assertEqual(set(self.client.get(self.url).json()), {"id", "username", "bio", "avatar_url"})
        self.assertEqual(self.client.get(self.url + "/avatar").status_code, 404)

    def test_invalid_inputs(self):
        for name in self.names:
            response = self.client.put("/profiles/me", data={**self.names, name: " "})
            self.assertEqual(response.status_code, 422)
        response = self.client.put("/profiles/me", data=self.names, files={"avatar": ("a.jpg", b"bad")})
        self.assertEqual(response.status_code, 422)
        self.db.commit.assert_not_called()

    def test_photo_lifecycle(self):
        data = BytesIO()
        Image.new("RGB", (800, 600)).save(data, "PNG")
        for _ in range(2):
            result = self.client.put("/profiles/me", data=self.names,
                                     files={"avatar": ("a.png", data.getvalue())}).json()
            photo = self.client.get(result["avatar_url"])
            self.assertEqual(photo.headers["content-type"], "image/webp")
            self.assertEqual(Image.open(BytesIO(photo.content)).size, (512, 384))
            self.assertEqual(len(list(self.folder.iterdir())), 1)
        self.client.put("/profiles/me", data={**self.names, "remove_avatar": "on"})
        self.assertEqual(list(self.folder.iterdir()), [])
        self.assertTrue(self.user.profile_complete)
