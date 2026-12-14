import unittest
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from backend.app.main import app, rooms, Action
from backend.app.game import Table, RuleError

class RulesTests(unittest.TestCase):
    def make(self, humans=1):
        table = Table()
        for i in range(humans):
            table.add_seat("Person " + str(i), "test")
        return table

    def cmd(self, table, type_, seat=0, **kw):
        a = Action(type=type_, id=uuid4().hex, revision=table.revision, **kw)
        return table.apply(seat, a, 1_000, 30_000)

    def test_seat_hand_and_roles_are_projected(self):
        t = self.make(2)
        self.cmd(t, "start", fill=True)
        a, b = t.snapshot(0), t.snapshot(1)
        self.assertEqual(a["players"], b["players"])
        self.assertEqual(a["you"]["hand"][0]["id"], "1-1")
        self.assertEqual(b["you"]["hand"][0]["id"], "2-1")
        self.assertNotIn("1-1", str(b))
        self.assertNotIn("Constable", str(a))
        self.assertTrue(all(f is None for p in a["players"] for f in p["tryals"]))

    def test_card_cannot_apply_twice_and_wrong_seat_cannot_play(self):
        t = self.make(2)
        self.cmd(t, "start", fill=True)
        with self.assertRaises(RuleError):
            self.cmd(t, "play", 1, target=0, card_id="2-1")
        with self.assertRaises(RuleError):
            self.cmd(t, "play", target=0, card_id="1-1")
        with self.assertRaises(RuleError):
            self.cmd(t, "play", target=1, card_id="2-1")
        cmd = Action(type="play", id="unique-001", revision=t.revision, target=1, card_id="1-1")
        self.assertTrue(t.apply(0, cmd, 0, 10))
        self.assertFalse(t.apply(0, cmd, 0, 10))
        self.assertEqual(t.phase, "tryal")
        self.assertEqual(t.seats[1].accusations, 7)
        with self.assertRaises(RuleError):
            self.cmd(t, "end")
        self.cmd(t, "reveal", slot=1)
        self.assertEqual(t.seats[1].accusations, 0)
        self.assertEqual(t.snapshot(1)["players"][1]["tryals"], [None, "Not a Witch"])
        with self.assertRaises(RuleError):
            self.cmd(t, "draw")
        self.cmd(t, "end")
        self.assertEqual(t.phase, "night")

    def test_night_secrets_have_no_public_transition(self):
        t = self.make(4)
        self.cmd(t, "start")
        self.cmd(t, "draw")
        before = t.snapshot(1)
        with self.assertRaises(RuleError):
            self.cmd(t, "night", 2, target=2)
        with self.assertRaises(RuleError):
            self.cmd(t, "night", 1, target=0)
        self.assertFalse(self.cmd(t, "night", 3, target=1))
        self.assertFalse(self.cmd(t, "night", 2, target=1))
        self.assertEqual(before, t.snapshot(1))
        self.assertTrue(t.snapshot(2)["you"]["night"]["locked"])
        t.finish_night()
        self.assertEqual(t.outcome["kind"], "saved")

    def test_attack_without_protection_and_quiet_night(self):
        t = self.make()
        self.cmd(t, "start", fill=True, preset="unprotected")
        self.cmd(t, "draw")
        t.finish_night()
        self.assertFalse(t.seats[1].alive)
        self.assertEqual(t.outcome["kind"], "eliminated")
        self.assertEqual(t.snapshot(1)["you"]["hand"], [])
        self.assertEqual(t.snapshot(0)["players"][1]["tryals"], ["Not a Witch", "Not a Witch"])
        self.cmd(t, "continue")
        self.assertEqual(t.phase, "complete")
        q = self.make(4)
        self.cmd(q, "start")
        self.cmd(q, "draw")
        q.finish_night()
        self.assertEqual(q.outcome["kind"], "quiet")


class TransportTests(unittest.TestCase):
    def setUp(self):
        rooms.clear()
        self.client = TestClient(app)
        self.client.__enter__()
        self.host = self.client.post("/api/rooms", json={"name": "Moss"}).json()
        self.code = self.host["code"]
        self.address = "/api/rooms/" + self.code
        self.guest = self.client.post(self.address + "/join", json={"name": "Fern"}).json()

    def tearDown(self):
        self.client.__exit__(None, None, None)

    def headers(self, seat):
        return {"Authorization": "Bearer " + seat["token"]}

    def post(self, seat, data):
        snapshot = self.client.get(self.address, headers=self.headers(seat)).json()
        r = self.client.post(self.address + "/actions", headers=self.headers(seat),
                             json={"id":uuid4().hex, "revision":snapshot["revision"], **data})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def test_authentication_and_reconnect(self):
        self.assertEqual(self.client.get(self.address).status_code, 401)
        with self.assertRaises(WebSocketDisconnect) as denied:
            with self.client.websocket_connect("/ws/" + self.code) as socket:
                socket.send_json({"token": "wrong-token"})
                socket.receive_json()
        self.assertEqual(getattr(denied.exception, "code", None), 1008)
        self.post(self.host, {"type":"start","fill":True})
        changed = self.post(self.host, {"type":"play","card_id":"1-1","target":1})
        with self.client.websocket_connect("/ws/" + self.code) as socket:
            socket.send_json({"token": self.guest["token"]})
            s = socket.receive_json()
        self.assertEqual(changed["revision"], s["revision"])
        self.assertEqual(s["you"]["seat"], 1)
        self.assertNotIn("1-1", str(s))
        self.assertNotIn(self.host["token"], str(s))

    @patch("backend.app.main.NIGHT_MS", 900)
    def test_two_websockets_see_one_public_move_then_a_shared_morning(self):
        with self.client.websocket_connect("/ws/" + self.code) as host:
            host.send_json({"token": self.host["token"]})
            self.assertEqual(host.receive_json()["phase"], "lobby")
            with self.client.websocket_connect("/ws/" + self.code) as guest:
                guest.send_json({"token": self.guest["token"]})
                self.assertEqual(guest.receive_json()["phase"], "lobby")
                self.post(self.host, {"type":"start","fill":True})
                self.assertEqual(host.receive_json()["phase"], "day")
                self.assertEqual(guest.receive_json()["phase"], "day")
                self.post(self.host, {"type":"play","card_id":"1-1","target":1})
                self.assertEqual(host.receive_json()["log"][-1], guest.receive_json()["log"][-1])
                self.post(self.host, {"type":"reveal","slot":0})
                self.assertEqual(host.receive_json()["phase"], "day")
                self.assertEqual(guest.receive_json()["phase"], "day")
                self.post(self.host, {"type":"end"})
                self.assertEqual(host.receive_json()["phase"], "night")
                wait = guest.receive_json()
                self.assertEqual(wait["phase"], "night")
                self.assertIsNone(wait["you"]["night"])
                self.assertIsNone(wait["outcome"])
                self.assertEqual(host.receive_json()["outcome"]["kind"], "saved")
                self.assertEqual(guest.receive_json()["outcome"]["kind"], "saved")


if __name__ == "__main__":
    unittest.main()
