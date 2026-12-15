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
                chosen = {}
                while t.phase == "character_pick":
                    views = [t.snapshot(i) for i in range(size)]
                    offers = {i: view["you"]["characterPick"]["options"] for i, view in enumerate(views)
                              if view["you"]["characterPick"]["options"]}
                    flat = [kind for offer in offers.values() for kind in offer]
                    self.assertTrue(all(len(offer) == 2 for offer in offers.values()))
                    self.assertEqual(len(flat), len(set(flat)))
                    self.assertLessEqual(set(flat), set(CHARACTERS) - set(chosen.values()))
                    for view in views:
                        self.assertIsNone(view["you"]["role"])
                        self.assertEqual(view["you"]["tryals"], [])
                        self.assertIsNone(view["you"]["dawn"])
                        self.assertTrue(all("role" not in p and "character" not in p for p in view["players"]))
                    for i in set(range(size)) - set(offers) - set(chosen):
                        with self.assertRaisesRegex(RuleError, "not been dealt"):
                            self.act(i, "pick_character", character=flat[0])
                    for idx, (i, pair) in enumerate(offers.items()):
                        other = (i + 1) % size
                        before = t.snapshot(other)
                        with self.assertRaisesRegex(RuleError, "two character cards"):
                            self.act(i, "pick_character", character=next(c for c in CHARACTERS if c not in pair))
                        chosen[i] = pair[idx % 2]
                        last = idx == len(offers) - 1
                        self.assertEqual(self.act(i, "pick_character", character=chosen[i]), last)
                        if not last:
                            self.assertEqual(t.snapshot(other), before)
                            self.assertEqual(t.snapshot(i)["you"]["characterPick"]["selected"], chosen[i])
                            with self.assertRaisesRegex(RuleError, "already locked"):
                                self.act(i, "pick_character", character=pair[1 - (idx % 2)])
                self.assertEqual(t.phase, "role_reveal")
                self.assertEqual(t.character_round, 1 if size <= 7 else 2 if size <= 11 else 3)
                self.assertEqual(t.deadline(), 70)
                self.assertEqual([s.character for s in t.seats], [chosen[i] for i in range(size)])
                self.assertEqual(len(set(chosen.values())), size)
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
            t.finish_character_round(210, 170)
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

    def test_twelve_seat_timeouts_keep_every_pick_unique(self):
        t = self.make_table(12)
        self.act(0, "start", mode="opening")
        all_offers = {}
        for due in (110, 210, 310):
            self.assertEqual(t.deadline(), due)
            all_offers.update((i, opts[:]) for i, opts in enumerate(t.character_offers) if opts)
            t.finish_character_round(due + 100, due + 60)
        self.assertEqual(t.phase, "role_reveal")
        self.assertEqual(t.deadline(), 370)
        self.assertEqual(len({seat.character for seat in t.seats}), 12)
        self.assertTrue(all(seat.character in all_offers[i] for i, seat in enumerate(t.seats)))
