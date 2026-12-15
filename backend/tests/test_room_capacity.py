from collections import Counter
from uuid import uuid4
import unittest

from fastapi.testclient import TestClient

from backend.app.game import NIGHT_CARD, RuleError, Table
from backend.app.main import Action, app, rooms
from backend.app.tryal_deal import setup_for


class RoomCapacityTests(unittest.TestCase):
    def test_create_and_join_all_size_limits(self):
        rooms.clear()
        with TestClient(app) as client:
            for bad in (3, 13, "8", True):
                self.assertEqual(client.post("/api/rooms", json={"name": "Host", "capacity": bad}).status_code, 422)
            for size in range(4, 13):
                with self.subTest(size=size):
                    created = client.post("/api/rooms", json={"name": "Host", "capacity": size})
                    self.assertEqual(created.status_code, 201, created.text)
                    room = created.json()
                    address = "/api/rooms/" + room["code"]
                    headers = {"Authorization": "Bearer " + room["token"]}
                    self.assertEqual(room["state"]["capacity"], size)
                    self.assertEqual(room["state"]["tryalsPerPlayer"], setup_for(size).tryals_per_player)
                    premature = client.post(address + "/actions", headers=headers, json={
                        "type": "start", "mode": "match", "id": uuid4().hex,
                        "revision": room["state"]["revision"],
                    })
                    self.assertEqual(premature.status_code, 409)
                    for i in range(1, size):
                        join = client.post(address + "/join", json={"name": f"Seat {i}"})
                        self.assertEqual(join.status_code, 201, join.text)
                        self.assertEqual(join.json()["state"]["you"]["seat"], i)
                    self.assertEqual(client.post(address + "/join", json={"name": "Extra"}).status_code, 409)
                    state = client.get(address, headers=headers).json()
                    start = client.post(address + "/actions", headers=headers, json={
                        "type": "start", "mode": "match", "id": uuid4().hex, "revision": state["revision"],
                    })
                    self.assertEqual(start.status_code, 200, start.text)
                    self.assertEqual(start.json()["capacity"], size)
                    self.assertEqual(len(start.json()["players"]), size)

    def test_largest_seat_rotates_and_night_does_not_leak(self):
        for size in (4, 8, 12):
            with self.subTest(size=size):
                table = Table(capacity=size)
                for i in range(size):
                    table.add_seat(f"Seat {i}", f"seat-token-{i}")
                def action(verb, seat, **kw):
                    return table.apply(seat, Action(type=verb, id=uuid4().hex, revision=table.revision, **kw),
                                       0, 500, dawn_ms=500, match_slot_ms=500)
                table.start_opening(500, "match")
                deal = setup_for(size)
                self.assertEqual(sum(s.witch_aligned for s in table.seats), deal.witch)
                self.assertEqual(Counter(c for s in table.seats for c in s.tryals)["Constable"], 1)
                self.assertEqual(len({cid for cid, _ in table.deck + [c for s in table.seats for c in s.hand]}),
                                 len(table.deck) + size * 3)
                self.assertGreaterEqual(len(table.deck), 14)
                self.assertEqual(table.deck[0], NIGHT_CARD)
                witches = [i for i, s in enumerate(table.seats) if s.witch_aligned]
                witness = next(i for i, s in enumerate(table.seats) if not s.witch_aligned)
                guard = next(i for i, s in enumerate(table.seats) if "Constable" in s.tryals)
                before = table.snapshot(witness)
                self.assertTrue(all(p["tryals"] == [None] * deal.tryals_per_player for p in before["players"]))
                self.assertIsNone(before["you"]["dawn"])
                for w in witches:
                    self.assertEqual(table.snapshot(w)["you"]["dawn"]["allies"], [i for i in witches if i != w])
                self.assertFalse(action("dawn", witches[0], target=size-1))
                self.assertEqual(table.snapshot(witness), before)
                for w in witches:
                    self.assertEqual(table.snapshot(w)["you"]["dawn"]["selected"], size-1)
                    self.assertEqual(table.snapshot(w)["you"]["viewRevision"], 1)
                table.finish_dawn()
                self.assertEqual(table.active, size-1)
                self.assertEqual(table.left_neighbor(size-1), 0)
                if size < 12:
                    with self.assertRaises(RuleError):
                        action("play", size-1, target=size, card_id=table.seats[-1].hand[0][0])
                table.deck = [NIGHT_CARD]
                action("draw", size-1)
                before = table.snapshot(witness)
                target = next(i for i in range(size) if i != guard)
                self.assertFalse(action("night", witches[0], target=target))
                self.assertEqual(table.snapshot(witness), before)
                for w in witches:
                    self.assertEqual(table.snapshot(w)["you"]["night"]["selected"], target)
                table.tick_match_secret(100)
                action("night", guard, target=target)
                table.tick_match_secret(100)
                table.resolve_match_night()
                self.assertEqual(table.outcome["kind"], "saved")
                action("continue", 0)
                self.assertEqual(table.active, 0)
                self.assertEqual(table.day_number, 2)

    def test_training_requires_four_seat_room(self):
        table = Table(capacity=8)
        table.add_seat("Host", "test")
        with self.assertRaises(RuleError):
            table.start(fill=True, preset="guard_save")
