from collections import Counter
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

from backend.app.game import CONSPIRACY_CARD, NIGHT_CARD, RuleError, Table
from backend.app.main import Action


class ConspiracyTests(TestCase):
    def setUp(self):
        self.table = Table()
        for name in ("Moss", "Fern", "Rowan", "Bramble"):
            self.table.add_seat(name, "test")
        self.table.start_opening(100, "match")
        for i, player in enumerate(self.table.seats):
            player.tryals = ["Not a Witch"] * 5
            player.witch_aligned = i == 2
        self.table.seats[2].tryals[0] = "Witch"
        self.table.seats[3].tryals[0] = "Constable"
        self.table.dawn_pick = 0
        self.table.finish_dawn()
        self.table.deck = [NIGHT_CARD, ("later-draw", "evidence"), CONSPIRACY_CARD]

    def command(self, seat, verb, now=100, **kwargs):
        action = Action(type=verb, id=uuid4().hex, revision=self.table.revision, **kwargs)
        return self.table.apply(seat, action, now, 2000, 100, 500, 700)

    def choose(self, seat, neighbor, slot, now=150):
        return self.command(seat, "conspiracy_take", now, target=neighbor, slot=slot)

    def tick(self, when):
        self.assertEqual(self.table.deadline(), when)
        self.table.tick_conspiracy(when, 500, 700)

    def test_cat_holder_can_choose_own_reveal_others_cannot_and_pressure_stays(self):
        self.table.update_pressure(self.table.seats[0], ("red", "accusation"), 1)
        self.command(0, "draw")
        self.assertEqual(self.table.phase, "conspiracy_reveal")
        self.assertEqual(self.table.pending_draws, 1)
        drawn = self.table.snapshot(1)["log"][-1]
        self.assertEqual((drawn["kind"], drawn["actor"], drawn["cardKind"]), ("draw", 0, "conspiracy"))
        self.assertNotIn("tryalFace", drawn)
        with self.assertRaises(RuleError):
            self.command(1, "conspiracy_reveal", target=0, slot=2)
        with self.assertRaises(RuleError):
            self.command(0, "conspiracy_reveal", target=1, slot=2)
        self.assertEqual(self.table.snapshot(0)["you"]["conspiracy"]["target"], 0)
        self.assertIsNone(self.table.snapshot(1)["you"]["conspiracy"])
        self.command(0, "conspiracy_reveal", now=200, target=0, slot=2)
        self.assertEqual(self.table.phase, "conspiracy_pass")
        self.assertEqual(self.table.seats[0].accusations, 1)
        self.assertEqual(self.table.snapshot(1)["players"][0]["tryals"][2], "Not a Witch")
        reveal = next(e for e in reversed(self.table.snapshot(1)["log"]) if e["kind"] == "reveal")
        self.assertEqual((reveal["target"], reveal["tryalSlot"], reveal["tryalFace"]), (0, 2, "Not a Witch"))
        self.assertNotIn(2, self.table.snapshot(3)["you"]["conspiracy"]["slots"])
        with self.assertRaises(RuleError):
            self.choose(3, 0, 2, now=300)

    def test_atomic_pass_preserves_faces_and_roles_follow_correct_rule(self):
        self.table.black_cat = None
        self.command(0, "draw")
        before = Counter(c for p in self.table.seats for c in p.tryals)
        observer = self.table.snapshot(3)
        with self.assertRaises(RuleError):
            self.choose(1, 0, 0)
        with self.assertRaises(RuleError):
            self.choose(1, 2, 8)
        self.assertFalse(self.choose(1, 2, 0))
        self.assertEqual(observer, self.table.snapshot(3))
        self.assertEqual(self.table.snapshot(1)["you"]["conspiracy"]["selected"], 0)
        self.assertEqual(self.table.seats[2].tryals[0], "Witch")
        with self.assertRaises(RuleError):
            self.choose(1, 2, 1)
        for seat in (0, 2, 3):
            self.choose(seat, (seat + 1) % 4, 0)
        self.assertEqual(self.table.phase, "conspiracy_pass")
        self.assertEqual(self.table.role_for(1), "Villager")
        self.tick(800)
        self.assertEqual(before, Counter(c for p in self.table.seats for c in p.tryals))
        self.assertEqual(self.table.role_for(1), "Witch")
        self.assertEqual(self.table.role_for(2), "Witch and Guard")
        self.assertEqual(self.table.role_for(3), "Villager")
        self.assertNotIn("Witch", self.table.seats[2].tryals)
        self.assertEqual(self.table.snapshot(1)["you"]["conspiracyReceived"], "Witch")
        self.assertEqual(self.table.snapshot(2)["you"]["conspiracyReceived"], "Constable")
        self.assertEqual(self.table.snapshot(0)["you"]["conspiracyReceived"], "Not a Witch")
        self.assertEqual(self.table.snapshot(0)["players"][1]["tryals"], [None] * 5)
        self.assertNotIn("Constable", " ".join(e["text"] for e in self.table.log))
        self.assertIn(("later-draw", "evidence"), self.table.seats[0].hand)
        self.assertEqual((self.table.phase, self.table.day_number, self.table.active), ("day", 1, 1))
        self.assertEqual(self.table.discard, [CONSPIRACY_CARD])

    def test_new_and_old_witch_get_night_power_and_new_guard_can_protect(self):
        self.table.black_cat = None
        self.table.deck = [NIGHT_CARD, CONSPIRACY_CARD]
        self.command(0, "draw")
        for seat in range(4):
            self.choose(seat, (seat + 1) % 4, 0)
        self.tick(800)
        self.assertEqual(self.table.pending_draws, 0)
        self.assertEqual(self.table.phase, "night")
        self.assertEqual(self.table.match_night_role(1), "choose")
        self.assertEqual(self.table.match_night_role(2), "choose")
        self.assertIsNone(self.table.match_night_role(0))
        observer = self.table.snapshot(0)
        self.assertFalse(self.command(1, "night", now=900, target=0))
        self.assertEqual(self.table.private_audience(1, "night"), {1, 2})
        self.assertEqual(self.table.snapshot(0), observer)
        self.assertTrue(self.table.snapshot(2)["you"]["night"]["locked"])
        self.assertEqual(self.table.snapshot(2)["you"]["night"]["selected"], 0)
        self.table.tick_match_secret(100)
        self.assertEqual(self.table.match_night_role(2), "protect")
        self.assertIsNone(self.table.match_night_role(3))

    def test_cat_elimination_skips_that_seat_and_preserves_revealed_slots(self):
        self.table.black_cat = 1
        self.table.seats[1].revealed = {0, 1, 2, 3}
        self.table.seats[0].revealed = {3}
        self.command(0, "draw")
        self.command(0, "conspiracy_reveal", now=200, target=1, slot=4)
        self.assertFalse(self.table.seats[1].alive)
        self.assertIsNone(self.table.black_cat)
        self.assertIsNone(self.table.snapshot(1)["you"]["conspiracy"])
        self.assertEqual(self.table.snapshot(0)["you"]["conspiracy"]["target"], 2)
        self.assertEqual(self.table.snapshot(3)["you"]["conspiracy"]["slots"], [0, 1, 2, 4])
        with self.assertRaises(RuleError):
            self.choose(1, 2, 0, now=350)
        with patch("backend.app.game.RNG.choice", side_effect=lambda choices: choices[-1]):
            self.tick(900)
        self.assertEqual(self.table.active, 2)
        self.assertEqual(self.table.seats[0].revealed, {3})

    def test_last_witch_revealed_by_cat_ends_match_before_exchange(self):
        self.table.black_cat = 2
        self.command(0, "draw")
        self.command(0, "conspiracy_reveal", target=2, slot=0)
        self.assertEqual(self.table.phase, "match_over")
        self.assertEqual(self.table.winner["team"], "town")
        self.assertIsNone(self.table.deadline())
        self.assertEqual(self.table.conspiracy_received, {})
        self.assertNotIn(("later-draw", "evidence"), self.table.seats[0].hand)

    def test_witches_win_if_last_town_seat_receives_witch_tryal(self):
        self.table.eliminate(0)
        self.table.eliminate(3)
        self.table.active = 1
        self.command(1, "draw")
        self.choose(1, 2, 0)
        self.choose(2, 1, 0)
        self.tick(800)
        self.assertEqual(self.table.winner["team"], "witches")
        self.assertFalse(any("takes the next turn" in e["text"] for e in self.table.log))
        self.assertEqual([p["team"] for p in self.table.snapshot(1)["finalSides"]],
                         ["town", "witches", "witches", "town"])

    def test_expired_choices_use_hidden_slots_and_skip_eliminated_drawer(self):
        self.table.seats[0].revealed = {0, 1, 2, 3}
        self.command(0, "draw")
        with self.assertRaises(RuleError):
            self.command(0, "conspiracy_reveal", now=800, target=0, slot=4)
        self.tick(800)
        self.assertFalse(self.table.seats[0].alive)
        with self.assertRaises(RuleError):
            self.choose(1, 2, 1, now=1500)
        with patch("backend.app.game.RNG.choice", side_effect=lambda choices: choices[-1]):
            self.tick(1500)
        self.assertEqual(self.table.active, 1)
        self.assertIn(("later-draw", "evidence"), self.table.deck)
        self.assertIsNone(self.table.snapshot(0)["you"]["conspiracyReceived"])

    def test_second_draw_conspiracy_does_not_take_a_third_card(self):
        self.table.black_cat = None
        self.table.deck = [NIGHT_CARD, CONSPIRACY_CARD, ("prior", "evidence")]
        self.command(0, "draw")
        self.assertIn(("prior", "evidence"), self.table.seats[0].hand)
        self.assertEqual(self.table.pending_draws, 0)
        self.tick(800)
        self.assertEqual(self.table.deck, [NIGHT_CARD])
        self.assertEqual(self.table.active, 1)

    def test_night_resume_can_draw_reshuffled_conspiracy_and_keep_day(self):
        self.table.black_cat = None
        self.table.deck = [NIGHT_CARD]
        self.table.discard = [CONSPIRACY_CARD]
        self.command(0, "draw")
        self.table.tick_match_secret(100)
        self.table.tick_match_secret(100)
        self.table.resolve_match_night()
        self.command(0, "continue", now=1250)
        self.assertEqual((self.table.phase, self.table.day_number), ("conspiracy_pass", 2))
        self.assertEqual(self.table.pending_draws, 0)
        self.tick(1950)
        self.assertEqual((self.table.phase, self.table.day_number, self.table.active), ("day", 2, 1))
        self.assertEqual(self.table.deck, [NIGHT_CARD])
