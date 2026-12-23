import unittest
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4

from PIL import Image
from sqlalchemy.orm import sessionmaker
from starlette.websockets import WebSocketDisconnect

import test_friends
from app import storage
from app.models import Conversation, Member, Message, Attachment, Ptaky
from app.routers import chat
from app.security import create_access_token


class ChatTests(unittest.TestCase):
    def setUp(self):
        test_friends.FriendTests.setUp(self)
        db = self.client.app.dependency_overrides[chat.get_db]()
        for model in (Ptaky, Conversation, Member, Message, Attachment):
            model.__table__.create(db.bind)
        self.enterContext(patch.object(chat, "SessionLocal", sessionmaker(bind=db.bind)))
        self.enterContext(patch.object(storage, "container", return_value=None))
        self.enterContext(patch.object(storage, "LOCAL", Path(self.enterContext(TemporaryDirectory()))))
        self.a, self.b, self.c = [str(p.id) for p in self.people]
        self.ab = "/chat/" + self.b + "/messages"
        self.ba = "/chat/" + self.a + "/messages"
        invite = self.client.post("/friends/requests", json={"user_id": self.b}).json()["id"]
        self.me = 1
        self.client.post("/friends/requests/" + invite + "/accept")
        self.me = 0

    def test_delivery(self):
        self.assertEqual(self.client.post(self.ab, data={"body": " "}).status_code, 422)
        self.assertEqual(self.client.get("/chat").json()[0]["unread"], 0)
        with self.client.websocket_connect("/chat/live") as ws:
            ws.send_text(create_access_token(self.people[1].id))
            self.assertEqual(ws.receive_json()["event"], "refresh")
            mid = str(self.client.post(self.ab, data={"body": "Ahoj"}).json()["id"])
            self.assertEqual(ws.receive_json()["event"], "refresh")
        self.assertEqual(self.client.patch(self.ab+"/"+mid, data={"body": "Nová"}).status_code, 204)
        self.me = 1
        self.assertEqual(self.client.get("/chat").json()[0]["unread"], 1)
        self.assertEqual(self.client.get(self.ba).json()["messages"][0]["body"], "Nová")
        self.assertEqual(self.client.delete(self.ba+"/"+mid).status_code, 404)
        self.assertEqual(self.client.post("/chat/"+self.a+"/read/"+mid).status_code, 204)
        self.assertEqual(self.client.get("/chat").json()[0]["unread"], 0)
        self.client.delete("/friends/"+self.a)
        self.assertFalse(self.client.get(self.ba).json()["friend"])
        self.assertEqual(self.client.post(self.ba, data={"body": "x"}).status_code, 403)
        self.me = 0
        self.assertEqual(self.client.delete(self.ab+"/"+mid).status_code, 204)

    def test_private_image(self):
        data = BytesIO()
        Image.new("RGB", (20, 20)).save(data, "PNG")
        response = self.client.post(self.ab, files={"photo": ("bird.png", data.getvalue())})
        mid = str(response.json()["id"])
        path = "/chat/photos/" + mid
        self.me = 1
        self.assertEqual(self.client.get(path).headers["content-type"], "image/webp")
        self.me = 2
        self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(self.client.get(self.ab).status_code, 403)
        self.assertEqual(self.client.get("/chat").json(), [])
        self.me = 0
        self.client.delete(self.ab+"/"+mid)
        self.assertEqual(self.client.get(path).status_code, 404)

    def test_species_and_history(self):
        db = self.client.app.dependency_overrides[chat.get_db]()
        bird = Ptaky(id=uuid4(), typ_ptaka_id=uuid4(), nazev_cz="Labuť velká",
                     nazev_lat="Cygnus olor", poznavani_v_prirode="", rozsireni_a_biotop="", potrava="",
                     hnizdi_od=3, hnizdi_do=7)
        db.add(bird)
        db.commit()
        self.assertEqual(self.client.post(self.ab, data={"bird_id": str(uuid4())}).status_code, 404)
        saved = self.client.post(self.ab, data={"bird_id": str(bird.id)})
        self.assertEqual(saved.status_code, 201)
        db.add_all([Message(conversation_id=chat.room(self.a, self.b),
                            sender_id=self.people[0].id, body=str(i)) for i in range(50)])
        db.commit()
        page = self.client.get(self.ab).json()
        self.assertTrue(page["more"])
        self.assertEqual(len(page["messages"]), 50)
        older = self.client.get(self.ab, params={"before": page["messages"][0]["id"]}).json()
        self.assertFalse(older["more"])
        self.assertEqual(older["messages"][0]["species"], "Labuť velká")

    def test_typing_and_presence(self):
        with self.client as client:
            with client.websocket_connect("/chat/live") as alice, client.websocket_connect("/chat/live") as bob:
                alice.send_text(create_access_token(self.people[0].id))
                bob.send_text(create_access_token(self.people[1].id))
                self.assertEqual(alice.receive_json()["event"], "refresh")
                self.assertEqual(bob.receive_json()["event"], "refresh")
                self.assertFalse(client.get("/chat").json()[0]["online"])
                self.people[1].show_online = True
                self.assertTrue(client.get("/chat").json()[0]["online"])
                alice.send_text(self.b)
                self.assertEqual(bob.receive_json(), {"event": "typing", "peer": self.a})

    def test_invalid_socket(self):
        with self.assertRaises(WebSocketDisconnect):
            with self.client.websocket_connect("/chat/live") as ws:
                ws.send_text("invalid")
                ws.receive_json()
