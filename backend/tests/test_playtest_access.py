from contextlib import ExitStack
import os
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend.app import main
from backend.app.access import COOKIE, MAX_AGE, PlaytestAccess

ORIGIN = "https://playtest.example"
KEY = "test-only-playtest-key-change-before-use"


class PlaytestAccessTests(TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        self.stack.enter_context(patch.object(main, "playtest_access", PlaytestAccess(KEY, ORIGIN)))
        self.stack.enter_context(patch.dict(main.rooms, clear=True))
        self.client = self.stack.enter_context(TestClient(main.app, base_url=ORIGIN))

    def test_lan_has_no_invite_gate_and_advertises_host_address(self):
        with patch.object(main, "playtest_access", PlaytestAccess(None, lan_origin="http://192.168.1.8:8000")):
            self.assertEqual(self.client.get("/api/access").json(),
                             {"required": False, "allowed": True, "inviteBase": "http://192.168.1.8:8000"})
            self.assertEqual(self.client.post("/api/rooms", json={"name": "Alder"}).status_code, 201)

    def test_private_host_and_join_need_the_key_and_keep_seat_keys_separate(self):
        self.assertFalse(self.client.get("/api/access").json()["allowed"])
        self.assertEqual(self.client.post("/api/rooms", json={"name": "Alder"}).status_code, 401)
        self.assertEqual(self.client.post("/api/access", json={"key": "not an invitation"}).status_code, 403)
        admitted = self.client.post("/api/access", json={"key": KEY})
        self.assertEqual(admitted.status_code, 200)
        cookie = admitted.headers["set-cookie"]
        for flag in ("HttpOnly", "Secure", "Path=/", "SameSite=lax"):
            self.assertIn(flag, cookie)
        self.assertFalse(KEY in cookie)
        self.assertEqual(admitted.headers["cache-control"], "no-store")
        room = self.client.post("/api/rooms", json={"name": "Alder"}).json()
        other = self.stack.enter_context(TestClient(main.app, base_url=ORIGIN))
        route = "/api/rooms/" + room["code"]
        self.assertEqual(other.post(route + "/join", json={"name": "Fern"}).status_code, 401)
        other.post("/api/access", json={"key": KEY})
        self.assertEqual(other.get(route).status_code, 401)
        joined = other.post(route + "/join", json={"name": "Fern"}).json()
        self.assertNotEqual(joined["token"], room["token"])
        self.assertEqual(joined["state"]["you"]["seat"], 1)
        snapshot = self.client.get(route, headers={"Authorization": f"Bearer {room['token']}"})
        self.assertEqual(snapshot.status_code, 200)
        self.assertEqual(snapshot.json()["you"]["seat"], 0)
        self.assertEqual(snapshot.headers["cache-control"], "no-store")

    def test_socket_requires_invitation_and_the_configured_browser_origin(self):
        self.client.post("/api/access", json={"key": KEY})
        room = self.client.post("/api/rooms", json={"name": "Alder"}).json()
        url = f"wss://playtest.example/ws/{room['code']}"
        with self.assertRaises(WebSocketDisconnect):
            with self.client.websocket_connect(url, headers={"Origin": "https://other.example"}):
                pass
        no_invite = self.stack.enter_context(TestClient(main.app, base_url=ORIGIN))
        with self.assertRaises(WebSocketDisconnect):
            with no_invite.websocket_connect(url, headers={"Origin": ORIGIN}):
                pass
        with self.client.websocket_connect(url, headers={"Origin": ORIGIN}) as ws:
            ws.send_json({"token": room["token"]})
            self.assertEqual(ws.receive_json()["you"]["seat"], 0)

    def test_expiry_and_invite_rotation_end_old_access(self):
        access = main.playtest_access
        issued = access.issue(now=10)
        self.assertTrue(access.allowed(issued, now=11))
        self.assertFalse(access.allowed(issued, now=10 + MAX_AGE))
        self.assertFalse(PlaytestAccess("replacement-test-key-change-before-use", ORIGIN).allowed(issued, now=11))
        self.assertEqual(COOKIE, "__Host-ashen-playtest")

    def test_friends_mode_fails_closed_without_https_and_a_long_key(self):
        with patch.dict(os.environ, {"ASHEN_MODE": "friends"}, clear=True):
            with self.assertRaises(ValueError):
                PlaytestAccess.from_env()
        with patch.dict(os.environ, {"ASHEN_MODE": "friends", "ASHEN_PLAYTEST_KEY": KEY,
                                    "ASHEN_PUBLIC_ORIGIN": "http://playtest.example"}, clear=True):
            with self.assertRaises(ValueError):
                PlaytestAccess.from_env()
        with patch.dict(os.environ, {"ASHEN_MODE": "friends", "ASHEN_PLAYTEST_KEY": KEY,
                                    "ASHEN_PUBLIC_ORIGIN": "https://playtest.example:443/"}, clear=True):
            self.assertEqual(PlaytestAccess.from_env().public_origin, ORIGIN)
