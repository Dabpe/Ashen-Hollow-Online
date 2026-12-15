from collections import Counter
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

from backend.app.game import CHARACTERS, RuleError, Table
from backend.app.main import Action
from backend.app.tryal_deal import setup_for


class CharacterSetupTests(TestCase):
    def make_table(self, size):
        table = Table(capacity=size)
        for i in range(size):
            table.add_seat(f"Player {i}", f"seat-{i}")
        self.table = table
        return table

    def act(self, who, verb, now=10, **kwargs):
        action = Action(type=verb, id=uuid4().hex, revision=self.table.revision, **kwargs)
        return self.table.apply(who, action, now, 500, dawn_ms=80, character_ms=100, role_ms=60)

    def test_two_distinct_private_cards_before_role_for_every_room_size(self):
        for size in range(4, 13):
            with self.subTest(size=size):
                t = self.make_table(size)
                self.act(0, "start", mode="match")
                self.assertEqual(t.phase, "character_pick")
                offers = [t.snapshot(i)["you"]["characterPick"]["options"] for i in range(size)]
                self.assertTrue(all(len(set(offer)) == 2 and set(offer) <= set(CHARACTERS) for offer in offers))
                before = t.snapshot(1)
                for tick in range(size):
                    view = t.snapshot(tick)
                    self.assertIsNone(view["you"]["role"])
                    self.assertEqual(view["you"]["tryals"], [])
                    self.assertIsNone(view["you"]["dawn"])
                    self.assertTrue(all("role" not in p and "character" not in p for p in view["players"]))
                with self.assertRaisesRegex(RuleError, "two character cards"):
                    self.act(0, "pick_character", character=next(c for c in CHARACTERS if c not in offers[0]))
                self.assertFalse(self.act(0, "pick_character", character=offers[0][0]))
                self.assertEqual(t.snapshot(1), before)
                self.assertEqual(t.snapshot(0)["you"]["characterPick"]["selected"], offers[0][0])
                with self.assertRaisesRegex(RuleError, "already locked"):
                    self.act(0, "pick_character", character=offers[0][1])
                for i in range(1, size):
                    self.assertEqual(self.act(i, "pick_character", character=offers[i][1]), i == size - 1)
                self.assertEqual(t.phase, "role_reveal")
                self.assertEqual(t.deadline(), 70)
                self.assertEqual([s.character for s in t.seats], [offers[0][0]] + [x[1] for x in offers[1:]])
                self.assertEqual(sum(s.witch_aligned for s in t.seats), setup_for(size).witch)
                self.assertEqual(Counter(x for s in t.seats for x in s.tryals)["Constable"], 1)
                for i, p in enumerate(t.snapshot(1)["players"]):
                    self.assertEqual(p["character"], t.seats[i].character)
                    self.assertNotIn("role", p)
                    self.assertTrue(all(card is None for card in p["tryals"]))
                self.assertIsNotNone(t.snapshot(1)["you"]["role"])
                self.assertIsNone(t.snapshot(1)["you"]["dawn"])
                before = t.snapshot(1)
                self.assertFalse(self.act(0, "ready_role", now=20))
                self.assertEqual(t.snapshot(1), before)
                self.assertTrue(t.snapshot(0)["you"]["roleReady"])
                for i in range(1, size):
                    self.assertEqual(self.act(i, "ready_role", now=25), i == size - 1)
                self.assertEqual(t.phase, "dawn")
                self.assertEqual(t.deadline(), 105)

    def test_timeout_picks_only_from_own_offers_and_reed_depends_on_character_not_name(self):
        t = self.make_table(4)
        t.seats[1].name = "Reed"
        self.act(0, "start", mode="match")
        t.character_offers = [["reed", "hazel"], ["moss", "fern"], ["alder", "ash"], ["sage", "pip"]]
        self.act(0, "pick_character", character="reed")
        offers = [opts[:] for opts in t.character_offers]
        with self.assertRaisesRegex(RuleError, "has ended"):
            self.act(1, "pick_character", now=110, character="moss")
        preset = [["Witch", "Constable", "Not a Witch", "Not a Witch", "Not a Witch"]] + [["Not a Witch"] * 5 for _ in range(3)]
        with patch("backend.app.game.deal_tryals", return_value=preset) as deal:
            t.finish_character_pick(170)
            deal.assert_called_once_with(4)
        self.assertEqual(t.snapshot(0)["you"]["role"], "Witch and Guard")
        self.assertEqual(t.snapshot(1)["you"]["role"], "Villager")
        self.assertEqual(t.seats[0].character, "reed")
        self.assertEqual(t.seats[0].lantern_uses, 1)
        self.assertIsNone(t.seats[1].lantern_uses)
        self.assertTrue(all(seat.character in offer for seat, offer in zip(t.seats, offers, strict=True)))
        t.finish_role_reveal(250)
        self.assertEqual(t.phase, "dawn")
        self.assertIsNotNone(t.snapshot(0)["you"]["dawn"])
        self.assertEqual(t.snapshot(0)["deadlineMs"], 250)
