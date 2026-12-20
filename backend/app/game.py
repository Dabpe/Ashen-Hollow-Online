"""Server-owned rules for the small-deck match and training modes."""
from collections import Counter
from dataclasses import dataclass, field
from secrets import SystemRandom
from typing import Literal, NotRequired, TypedDict

from .tryal_deal import deal_tryals, setup_for

Phase = Literal["lobby", "character_pick", "role_reveal", "dawn", "day", "tryal", "conspiracy_reveal", "conspiracy_pass",
                "night", "confession", "morning", "complete", "match_over"]
Mode = Literal["opening", "scripted", "match"]
EventKind = Literal["table", "turn", "card", "draw", "reveal", "cat", "night", "dawn"]


class PublicEvent(TypedDict):
    id: int
    text: str
    kind: EventKind
    day: int
    actor: NotRequired[int]
    target: NotRequired[int]
    source: NotRequired[int]
    cardKind: NotRequired[str]
    cardName: NotRequired[str]
    tryalSlot: NotRequired[int]
    tryalFace: NotRequired[str]


NIGHT_CARD = ("special-night", "night")
CONSPIRACY_CARD = ("special-conspiracy", "conspiracy")
BLACK_CAT_CARD = ("special-black-cat", "black_cat")
BLUE = frozenset({"black_cat", "piety", "asylum", "matchmaker"})
RED = frozenset({"accusation", "evidence", "witness"})
TWO_SEAT_REMOVALS = BLUE | {"scapegoat"}
RNG = SystemRandom()
Preset = Literal["guard_save", "unprotected"]
ROLE_NAMES = ("Villager", "Villager", "Guard", "Witch")
SEAT_NAMES = ("Moss", "Fern", "Rowan", "Bramble")
CHARACTERS = ("moss", "fern", "rowan", "bramble", "hazel", "alder", "juniper", "clover",
              "pip", "sorrel", "sage", "reed", "thistle", "willow", "ash")
CARDS = {
    "evidence": ("Evidence", 3, "Add 3 accusations."),
    "accusation": ("Accusation", 1, "Add 1 accusation."),
    "alibi": ("Alibi", -3, "Remove up to 3 accusations."),
    "witness": ("Witness", 7, "Add 7 accusations."),
    "piety": ("Piety", 0, "Blocks red cards played directly on this player."),
    "stocks": ("Stocks", 0, "Skip the holder’s next turn. Each skipped turn uses one Stocks card."),
    "asylum": ("Asylum", 0, "Protects this player from a Night attack."),
    "curse": ("Curse", 0, "Discard one face-up Blue card from another seat."),
    "scapegoat": ("Scapegoat", 0, "Move all table cards from one other seat to another."),
    "black_cat": ("Black Cat", 0, "Conspiracy reveals a Tryal of the current holder."),
    "matchmaker": ("Matchmaker", 0, "Link two other seats. If a linked player is eliminated by a Night attack, their partner is eliminated too."),
}


class RuleError(Exception):
    pass


@dataclass
class Seat:
    name: str
    token: str | None
    bot: bool = False
    alive: bool = True
    accusations: int = 0
    hand: list[tuple[str, str]] = field(default_factory=list)
    tryals: list[str] = field(default_factory=list)
    revealed: set[int] = field(default_factory=set)
    red_cards: list[tuple[str, str, int]] = field(default_factory=list)
    blue_cards: list[tuple[str, str]] = field(default_factory=list)
    stocks_cards: list[tuple[str, str]] = field(default_factory=list)
    witch_aligned: bool = False
    lantern_uses: int | None = None
    character: str | None = None


@dataclass
class Table:
    seats: list[Seat] = field(default_factory=list)
    capacity: int = 4
    phase: Phase = "lobby"
    preset: Preset = "guard_save"
    revision: int = 0
    trial_target: int | None = None
    attack: int | None = None
    protection: int | None = None
    deadline_ms: int | None = None
    outcome: dict | None = None
    log: list[PublicEvent] = field(default_factory=list)
    played: bool = False
    mode: Mode | None = None
    active: int | None = None
    dawn_pick: int | None = None
    dawn_picker: int | None = None
    black_cat: int | None = None
    matchmaker: tuple[str, int, int] | None = None
    turns_finished: set[int] = field(default_factory=set)
    deck: list[tuple[str, str]] = field(default_factory=list)
    discard: list[tuple[str, str]] = field(default_factory=list)
    set_aside: list[tuple[str, str]] = field(default_factory=list)
    private_revisions: dict[int, int] = field(default_factory=dict)
    day_number: int = 1
    pending_draws: int = 0
    interrupted_seat: int | None = None
    secret_step: Literal["witch", "guard"] | None = None
    secret_deadline_ms: int | None = None
    confessions: dict[int, int | None] = field(default_factory=dict)
    lantern_pending: int | None = None
    winner: dict | None = None
    conspiracy_picks: dict[int, int] = field(default_factory=dict)
    conspiracy_received: dict[int, str] = field(default_factory=dict)
    accepted: dict[tuple[int, str], None] = field(default_factory=dict)
    character_offers: list[list[str]] = field(default_factory=list)
    character_picks: dict[int, str] = field(default_factory=dict)
    character_order: list[int] = field(default_factory=list)
    character_round: int = 0
    role_ready: set[int] = field(default_factory=set)

    def event(self, text: str, *, kind: EventKind = "table", actor: int | None = None,
              target: int | None = None, source: int | None = None, card: str | None = None,
              revealed_tryal: tuple[int, str] | None = None) -> None:
        """Append a confirmed public event, never a private choice or hand card ID."""
        self.revision += 1
        public: PublicEvent = {"id": self.revision, "text": text, "kind": kind, "day": self.day_number}
        if actor is not None:
            public["actor"] = actor
        if target is not None:
            public["target"] = target
        if source is not None:
            public["source"] = source
        if kind == "card" and card in CARDS:
            public["cardKind"], public["cardName"] = card, CARDS[card][0]
        elif kind == "draw" and card == "conspiracy":
            public["cardKind"], public["cardName"] = "conspiracy", "Conspiracy"
        if kind == "reveal" and revealed_tryal is not None:
            public["tryalSlot"], public["tryalFace"] = revealed_tryal
        self.log.append(public)

    def add_seat(self, name: str, token: str) -> int:
        if self.phase != "lobby" or len(self.seats) >= self.capacity:
            raise RuleError("This room is full or has already started.")
        if name.casefold() in {s.name.casefold() for s in self.seats}:
            raise RuleError("Choose a different name for this room.")
        self.seats.append(Seat(name, token))
        self.event(f"{name} took a seat.")
        return len(self.seats) - 1

    def start(self, fill: bool, preset: Preset) -> None:
        if self.capacity != 4:
            raise RuleError("Training requires a four-seat room.")
        if len(self.seats) < 4 and not fill:
            raise RuleError("Invite more players or fill the empty seats.")
        self.mode = "scripted"
        self.preset = preset
        while len(self.seats) < 4:
            name = SEAT_NAMES[len(self.seats)]
            while any(s.name.casefold() == name.casefold() for s in self.seats):
                name += " (demo)"
            self.seats.append(Seat(name, None, bot=True))
        for i, s in enumerate(self.seats):
            s.hand = [(f"{i+1}-{j+1}", kind) for j, kind in enumerate(
                ("evidence", "accusation", "alibi") if i % 2 == 0 else ("alibi", "evidence")
            )]
            first = "Not a Witch" if i < 2 else ("Constable" if i == 2 else "Witch")
            s.tryals = [first, "Not a Witch"]
        self.seats[1].accusations = 4
        self.phase, self.active = "day", 0
        self.event(f"Day 1. {self.seats[0].name} goes first. The fixture begins with four accusations on {self.seats[1].name}.", kind="turn", actor=0)

    def begin_character_pick(self, deadline_ms: int, mode: Mode) -> None:
        if len(self.seats) != self.capacity:
            raise RuleError(f"This room needs {self.capacity} human players before it can start.")
        self.mode, self.phase = mode, "character_pick"
        self.character_order = RNG.sample(range(len(self.seats)), len(self.seats))
        self.deal_character_round(deadline_ms)

    def deal_character_round(self, deadline_ms: int) -> None:
        available = [kind for kind in CHARACTERS if kind not in self.character_picks.values()]
        waiting = [i for i in self.character_order if i not in self.character_picks]
        count = min(len(waiting), len(available) // 2)
        assert count > 0
        cards = RNG.sample(available, count * 2)
        self.character_offers = [[] for _ in self.seats]
        for offset, seat_id in enumerate(waiting[:count]):
            self.character_offers[seat_id] = cards[2 * offset:2 * offset + 2]
        self.character_round += 1
        self.deadline_ms = deadline_ms
        self.event("The cast gathers. Each player chooses from two character cards." if self.character_round == 1
                   else "The next character cards are dealt.")

    def finish_character_round(self, next_pick_deadline_ms: int, role_deadline_ms: int) -> None:
        if self.phase != "character_pick":
            return
        assert self.mode in ("opening", "match")
        for i, offer in enumerate(self.character_offers):
            if offer and i not in self.character_picks:
                self.character_picks[i] = RNG.choice(offer)
        if len(self.character_picks) < len(self.seats):
            self.deal_character_round(next_pick_deadline_ms)
            return
        for i, seat in enumerate(self.seats):
            seat.character = self.character_picks[i]
        self.character_offers.clear()
        self.character_picks.clear()
        self.character_order.clear()
        self.start_opening(role_deadline_ms, self.mode, phase="role_reveal")

    def finish_role_reveal(self, deadline_ms: int) -> None:
        if self.phase != "role_reveal":
            return
        self.phase, self.deadline_ms = "dawn", deadline_ms
        self.role_ready.clear()
        self.event("First Dawn. Keep your Tryals private. The Black Cat will be revealed when the lantern lights.")

    def start_opening(self, deadline_ms: int, mode: Mode = "opening", *,
                      phase: Literal["dawn", "role_reveal"] = "dawn") -> None:
        if len(self.seats) != self.capacity:
            raise RuleError(f"This room needs {self.capacity} human players before it can start.")
        tryal_hands = deal_tryals(len(self.seats))
        # A transparent, limited playtest deck, not the full published deck.
        counts = (8, 5, 3, 2) if mode == "match" else (16, 10, 8, 4)
        # Scale the core stock to preserve turns between the opening deal and Night.
        counts = tuple((count * self.capacity + 3) // 4 for count in counts)
        cards = [kind for kind, count in zip(("accusation","evidence","alibi","witness"),counts)
                 for _ in range(count)]
        if mode == "match":
            cards.extend(("piety", "asylum", "curse", "scapegoat", "stocks", "stocks", "matchmaker"))
        self.deck = [(f"deal-{i + 1}", kind) for i, kind in enumerate(cards)]
        RNG.shuffle(self.deck)
        for seat, tryals in zip(self.seats, tryal_hands, strict=True):
            seat.tryals = tryals
            seat.witch_aligned = "Witch" in seat.tryals
            seat.lantern_uses = 1 if mode == "match" and seat.character == "reed" else None
            seat.hand = [self.deck.pop() for _ in range(3)]
        if mode == "match":
            self.deck.append(CONSPIRACY_CARD)
            RNG.shuffle(self.deck)
            self.deck.insert(0, NIGHT_CARD)
        self.mode, self.phase, self.deadline_ms = mode, phase, deadline_ms
        if phase == "role_reveal":
            self.event("Characters locked. Your role was dealt in secret.")
        else:
            self.event("First Dawn. Keep your Tryals private. The Black Cat will be revealed when the lantern lights.")

    def finish_dawn(self) -> None:
        if self.phase != "dawn":
            return
        # Fallback is independent of which seat holds the Witch card.
        holder = self.dawn_pick if self.dawn_pick is not None else RNG.randrange(len(self.seats))
        self.black_cat, self.active = holder, holder
        self.phase, self.deadline_ms = "day", None
        chosen = self.seats[holder].name
        self.event(f"The Black Cat sits with {chosen}. {chosen} takes the first turn.", kind="cat")

    def finish_day_turn(self) -> None:
        assert self.active is not None
        previous = self.active
        self.turns_finished.add(previous)
        self.played = False
        if self.mode == "match":
            self.advance_match_turn(previous)
            return
        for step in range(1, len(self.seats) + 1):
            following = (previous + step) % len(self.seats)
            if following not in self.turns_finished and self.seats[following].alive:
                self.active = following
                self.event(f"{self.seats[following].name} takes the next turn.", kind="turn", actor=following)
                return
        self.active, self.phase = None, "complete"
        self.event("First Day complete. Every remaining player has taken one turn.")

    def role_for(self, seat_id: int) -> str:
        if self.mode not in ("opening", "match"):
            return ROLE_NAMES[seat_id]
        own = self.seats[seat_id]
        witch = own.witch_aligned
        guard = "Constable" in own.tryals and own.tryals.index("Constable") not in own.revealed
        if witch and guard:
            return "Witch and Guard"
        return "Witch" if witch else "Guard" if guard else "Villager"

    def touch_private(self, seat_id: int) -> None:
        self.private_revisions[seat_id] = self.private_revisions.get(seat_id, 0) + 1

    def match_night_role(self, seat: int) -> str | None:
        player = self.seats[seat]
        if self.phase != "night" or not player.alive:
            return None
        if self.secret_step == "witch" and player.witch_aligned:
            return "choose"
        if self.secret_step == "guard" and "Guard" in self.role_for(seat):
            return "protect"
        return None

    def private_audience(self, seat_id: int, verb: str) -> set[int]:
        if verb == "dawn" and self.phase == "dawn" and self.seats[seat_id].witch_aligned:
            return {i for i, s in enumerate(self.seats) if s.witch_aligned}
        if verb == "night" and self.mode == "match" and self.match_night_role(seat_id) == "choose":
            return {i for i in range(len(self.seats)) if self.match_night_role(i) == "choose"}
        return {seat_id}

    def deadline(self) -> int | None:
        if self.phase == "night" and self.mode == "match":
            return self.secret_deadline_ms
        if self.phase in ("character_pick", "role_reveal", "dawn", "night", "confession", "conspiracy_reveal", "conspiracy_pass"):
            return self.deadline_ms
        return None

    def advance_match_turn(self, previous: int) -> None:
        self.phase, self.played = "day", False
        living = [seat for seat in self.seats if seat.alive]
        if not living:
            raise RuleError("No players remain.")
        # If every living seat has Stocks, allow the turn order to wrap.
        # Each visited living seat spends exactly one card per skipped turn.
        visits = len(self.seats) * (1 + max(len(seat.stocks_cards) for seat in living))
        for step in range(1, visits + 1):
            which = (previous + step) % len(self.seats)
            seat = self.seats[which]
            if not seat.alive:
                continue
            if seat.stocks_cards:
                self.discard.append(seat.stocks_cards.pop(0))
                left = len(seat.stocks_cards)
                remaining = f" {left} {'skip' if left == 1 else 'skips'} left." if left else " No skips left."
                self.event(f"{seat.name} skipped a turn because of Stocks.{remaining}", kind="turn", actor=which)
                continue
            self.active = which
            self.event(f"{seat.name} takes the next turn.", kind="turn", actor=which)
            return
        raise AssertionError("Turn scan ended with living players but no available seat")

    def living_count(self) -> int:
        return sum(p.alive for p in self.seats)

    def is_set_aside(self, kind: str) -> bool:
        return self.living_count() <= 2 and kind in TWO_SEAT_REMOVALS

    def draw_available(self) -> bool:
        return any(not self.is_set_aside(kind) for _, kind in self.deck + self.discard)

    def refill(self) -> None:
        if self.deck or not self.discard:
            return
        cards = []
        for card in self.discard:
            if self.is_set_aside(card[1]):
                self.set_aside.append(card)
            else:
                cards.append(card)
        self.discard.clear()
        if cards:
            RNG.shuffle(cards)
            self.deck = [NIGHT_CARD, *cards]

    def linked_seat(self, seat_id: int) -> int | None:
        if self.matchmaker is not None:
            _, first, second = self.matchmaker
            if seat_id == first:
                return second
            if seat_id == second:
                return first
        return None

    def public_blues(self, seat_id: int) -> list[tuple[str, str]]:
        cards = list(self.seats[seat_id].blue_cards)
        if self.black_cat == seat_id:
            cards.append(BLACK_CAT_CARD)
        if self.matchmaker is not None and self.linked_seat(seat_id) is not None:
            cards.append((self.matchmaker[0], "matchmaker"))
        return cards

    def has_blue(self, seat_id: int, kind: str) -> bool:
        return any(card_kind == kind for _, card_kind in self.public_blues(seat_id))

    def card_targets(self, actor: int, kind: str) -> list[int]:
        """Target seats for a simple play or possible source seats for Scapegoat."""
        if self.mode == "match" and self.is_set_aside(kind):
            return []
        other = [i for i, seat in enumerate(self.seats) if i != actor and seat.alive]
        if kind == "matchmaker":
            return other if len(other) > 1 and self.matchmaker is None else []
        if kind == "curse":
            return [i for i in other if self.public_blues(i)]
        if kind == "scapegoat":
            return [i for i in other if self.public_blues(i) or self.seats[i].red_cards or self.seats[i].stocks_cards] if len(other) > 1 else []
        if kind in RED:
            return [i for i in other if not self.has_blue(i, "piety")]
        return other

    def check_accusation_threshold(self, seat_id: int) -> None:
        if self.seats[seat_id].accusations >= 7:
            self.phase, self.trial_target = "tryal", seat_id

    def remove_blue(self, holder: int, card: tuple[str, str]) -> None:
        if card == BLACK_CAT_CARD:
            self.black_cat = None
        elif card[1] == "matchmaker":
            self.matchmaker = None
        else:
            self.seats[holder].blue_cards.remove(card)
        self.discard.append(card)

    def move_table(self, source: int, destination: int) -> None:
        old, new = self.seats[source], self.seats[destination]
        new.blue_cards.extend(old.blue_cards)
        old.blue_cards.clear()
        new.stocks_cards.extend(old.stocks_cards)
        old.stocks_cards.clear()
        if self.black_cat == source:
            self.black_cat = destination
        if self.matchmaker is not None and (partner := self.linked_seat(source)) is not None:
            uid = self.matchmaker[0]
            if destination == partner:
                self.remove_blue(source, (uid, "matchmaker"))
            else:
                self.matchmaker = (uid, destination, partner)
        new.red_cards.extend(old.red_cards)
        new.accusations += old.accusations
        old.red_cards.clear()
        old.accusations = 0
        # No red card is being played directly. Piety does not block this move.
        self.check_accusation_threshold(destination)

    def play_card(self, actor: int, action) -> None:
        player = self.seats[actor]
        card = next((card for card in player.hand if card[0] == action.card_id), None)
        if card is None:
            raise RuleError("That card is not in your hand.")
        _, kind = card
        name, change, _ = CARDS[kind]
        target_id = action.target
        targets = self.card_targets(actor, kind)
        if target_id is None or target_id == actor or not self.seats[target_id].alive:
            raise RuleError("Choose another living seat.")
        if kind == "matchmaker":
            source = action.source
            if source not in targets or target_id not in targets or source == target_id:
                raise RuleError("Choose two different living seats other than your own.")
            assert source is not None
            self.matchmaker = (card[0], source, target_id)
            self.event(f"{player.name} linked {self.seats[source].name} and {self.seats[target_id].name} with Matchmaker.",
                       kind="card", actor=actor, source=source, target=target_id, card=kind)
        elif kind == "scapegoat":
            source = action.source
            if source not in targets or source == target_id:
                raise RuleError("Choose two different living seats other than your own, with cards at the source.")
            assert source is not None
            moving = [name for _, name, _ in self.seats[source].red_cards]
            moving += [kind for _, kind in self.public_blues(source) + self.seats[source].stocks_cards]
            self.move_table(source, target_id)
            self.discard.append(card)
            names = ", ".join(CARDS[k][0] for k in moving)
            self.event(f"{player.name} played Scapegoat: moved {names} from {self.seats[source].name} to {self.seats[target_id].name}.",
                       kind="card", actor=actor, source=source, target=target_id, card=kind)
        elif target_id not in targets:
            if kind in RED:
                raise RuleError("Piety blocks direct red cards on that seat.")
            raise RuleError("No eligible card or seat for this move.")
        elif kind == "curse":
            removed = next((c for c in self.public_blues(target_id) if c[0] == action.table_card_id), None)
            if removed is None:
                raise RuleError("Choose a Blue card currently at that seat.")
            self.remove_blue(target_id, removed)
            self.discard.append(card)
            self.event(f"{player.name} played Curse: discarded {CARDS[removed[1]][0]} from {self.seats[target_id].name}.",
                       kind="card", actor=actor, target=target_id, card=kind)
        elif kind == "stocks":
            target = self.seats[target_id]
            target.stocks_cards.append(card)
            left = len(target.stocks_cards)
            self.event(f"{player.name} placed Stocks with {target.name}. {left} {'skip' if left == 1 else 'skips'} queued.",
                       kind="card", actor=actor, target=target_id, card=kind)
        elif kind in BLUE:
            if kind == "black_cat":
                self.black_cat = target_id
            else:
                self.seats[target_id].blue_cards.append(card)
            self.event(f"{player.name} placed {name} with {self.seats[target_id].name}.",
                       kind="card", actor=actor, target=target_id, card=kind)
        else:
            target = self.seats[target_id]
            before = target.accusations
            self.update_pressure(target, card, change)
            self.check_accusation_threshold(target_id)
            self.event(f"{player.name} played {name} on {target.name}: {before} → {target.accusations} accusations.",
                       kind="card", actor=actor, target=target_id, card=kind)
        player.hand.remove(card)
        self.played = True

    def clear_red(self, target: Seat) -> None:
        if self.mode == "match":
            self.discard.extend((cid, kind) for cid, kind, _ in target.red_cards)
        target.red_cards.clear()
        target.accusations = 0

    def update_pressure(self, target: Seat, card: tuple[str, str], change: int) -> None:
        if self.mode != "match":
            target.accusations = max(0, target.accusations + change)
            return
        if change > 0:
            target.red_cards.append((*card, change))
        else:
            self.discard.append(card)
            # The limited deck tracks points on each red card; reduce oldest first.
            remaining = -change
            keep = []
            for cid, kind, points in target.red_cards:
                reduction = min(remaining, points)
                points -= reduction
                remaining -= reduction
                if points:
                    keep.append((cid, kind, points))
                else:
                    self.discard.append((cid, kind))
            target.red_cards = keep
        target.accusations = sum(points for _, _, points in target.red_cards)

    def eliminate(self, seat_id: int) -> None:
        seat = self.seats[seat_id]
        seat.alive = False
        if self.mode == "match":
            self.discard.extend(seat.hand)
            for card in list(self.public_blues(seat_id)):
                self.remove_blue(seat_id, card)
            self.clear_red(seat)
            self.discard.extend(seat.stocks_cards)
            seat.stocks_cards.clear()
        seat.hand.clear()
        seat.revealed = set(range(len(seat.tryals)))
        if self.black_cat == seat_id:
            self.black_cat = None
        if self.mode == "match" and self.living_count() == 2:
            for player in self.seats:
                self.set_aside.extend(player.blue_cards)
                player.blue_cards.clear()
                self.set_aside.extend(c for c in player.hand if c[1] in TWO_SEAT_REMOVALS)
                player.hand = [c for c in player.hand if c[1] not in TWO_SEAT_REMOVALS]
            if self.black_cat is not None:
                self.set_aside.append(BLACK_CAT_CARD)
                self.black_cat = None
            if self.matchmaker is not None:
                self.set_aside.append((self.matchmaker[0], "matchmaker"))
                self.matchmaker = None
            self.event("Only two players remain. Blue cards in play are set aside.")

    def check_winner(self) -> bool:
        if self.mode != "match":
            return False
        if all(i in seat.revealed for seat in self.seats for i, card in enumerate(seat.tryals) if card == "Witch"):
            winner = {"team": "town", "title": "The town wins", "reason": "Every Witch Tryal was revealed."}
        elif (living := [s for s in self.seats if s.alive]) and all(s.witch_aligned for s in living):
            winner = {"team": "witches", "title": "The Witches win", "reason": "Only Witch-aligned players remain at the table."}
        else:
            return False
        self.winner = winner
        self.phase, self.active, self.deadline_ms, self.secret_deadline_ms = "match_over", None, None, None
        self.pending_draws, self.interrupted_seat = 0, None
        self.event(f"{winner['title']}. {winner['reason']}")
        return True

    def hidden_slots(self, seat_id: int) -> list[int]:
        seat = self.seats[seat_id]
        return [i for i in range(len(seat.tryals)) if i not in seat.revealed]

    def left_neighbor(self, seat_id: int) -> int | None:
        # The next clockwise seat is on your left when seated facing inward.
        for step in range(1, len(self.seats)):
            candidate = (seat_id + step) % len(self.seats)
            if self.seats[candidate].alive:
                return candidate
        return None

    def begin_conspiracy_pass(self, now_ms: int, conspiracy_ms: int) -> None:
        self.phase, self.deadline_ms = "conspiracy_pass", now_ms + conspiracy_ms
        self.event("Choose one face-down Tryal from the next living seat on your left. Picks are private.")

    def resolve_cat_reveal(self, slot: int, now_ms: int, conspiracy_ms: int) -> None:
        assert self.black_cat is not None and self.interrupted_seat is not None
        target_id = self.black_cat
        target = self.seats[target_id]
        face = target.tryals[slot]
        target.revealed.add(slot)
        drawer = self.seats[self.interrupted_seat]
        self.event(f"{drawer.name} revealed {target.name}’s Tryal {slot + 1} through the Black Cat: {face}.",
                   kind="reveal", actor=self.interrupted_seat, target=self.black_cat, revealed_tryal=(slot, face))
        # This reveal is not an accusation threshold: red cards stay unless the player is out.
        if face == "Witch" or len(target.revealed) == len(target.tryals):
            self.eliminate(target_id)
            self.event(f"{target.name} is out. Their remaining Tryals are revealed.")
            if self.check_winner():
                return
        self.begin_conspiracy_pass(now_ms, conspiracy_ms)

    def finish_conspiracy(self, now_ms: int, slot_ms: int, conspiracy_ms: int) -> None:
        assert self.interrupted_seat is not None
        # Freeze both the outgoing card faces and their old positions before writing any.
        outgoing_slots: dict[int, int] = {}
        incoming: dict[int, str] = {}
        for recipient, player in enumerate(self.seats):
            if not player.alive or (neighbor := self.left_neighbor(recipient)) is None:
                continue
            slot = self.conspiracy_picks.get(recipient)
            if slot is None:
                slot = RNG.choice(self.hidden_slots(neighbor))
            outgoing_slots[neighbor] = slot
            incoming[recipient] = self.seats[neighbor].tryals[slot]
        for recipient, face in incoming.items():
            player = self.seats[recipient]
            # Replace a hidden position so public rows don't disclose which slot was taken.
            player.tryals[outgoing_slots[recipient]] = face
            player.witch_aligned |= face == "Witch"
        self.conspiracy_received = incoming
        self.conspiracy_picks.clear()
        self.deadline_ms = None
        self.event("The Tryals have changed hands. Check your own cards in private.")
        if self.check_winner():
            return
        self.continue_match_draw(now_ms, slot_ms, conspiracy_ms)

    def tick_conspiracy(self, now_ms: int, slot_ms: int, conspiracy_ms: int) -> None:
        if self.phase == "conspiracy_reveal":
            assert self.black_cat is not None
            self.resolve_cat_reveal(RNG.choice(self.hidden_slots(self.black_cat)), now_ms, conspiracy_ms)
        elif self.phase == "conspiracy_pass":
            self.finish_conspiracy(now_ms, slot_ms, conspiracy_ms)

    def take_match_draw(self, seat_id: int, now_ms: int, slot_ms: int, conspiracy_ms: int) -> None:
        self.refill()
        if not self.draw_available():
            raise RuleError("No cards to draw. Play a card if you can.")
        self.interrupted_seat, self.pending_draws = seat_id, 2
        self.continue_match_draw(now_ms, slot_ms, conspiracy_ms)

    def continue_match_draw(self, now_ms: int, slot_ms: int, conspiracy_ms: int) -> None:
        assert self.interrupted_seat is not None
        player = self.seats[self.interrupted_seat]
        if self.pending_draws and not player.alive:
            self.event(f"{player.name} is out, so their interrupted draw is skipped.")
        resumed = self.pending_draws == 1
        while player.alive and self.pending_draws and self.deck:
            card = self.deck.pop()
            if self.is_set_aside(card[1]):
                self.set_aside.append(card)
                self.event("A card unavailable with two players left was set aside; draw again.")
                continue
            self.pending_draws -= 1
            if card == NIGHT_CARD:
                self.attack, self.protection, self.outcome = None, None, None
                self.confessions.clear()
                self.lantern_pending = None
                self.phase, self.secret_step = "night", "witch"
                self.secret_deadline_ms, self.deadline_ms = now_ms + slot_ms, now_ms + 2 * slot_ms
                self.event(f"{player.name} drew Night. Their turn is paused.", kind="night")
                return
            if card == CONSPIRACY_CARD:
                self.discard.append(card)
                self.conspiracy_picks.clear()
                self.conspiracy_received.clear()
                self.event(f"{player.name} drew Conspiracy. Their turn is paused.",
                           kind="draw", actor=self.interrupted_seat, card="conspiracy")
                if self.black_cat is not None:
                    self.phase, self.deadline_ms = "conspiracy_reveal", now_ms + conspiracy_ms
                else:
                    self.begin_conspiracy_pass(now_ms, conspiracy_ms)
                return
            player.hand.append(card)
            self.event(f"{player.name} finished the interrupted draw." if resumed else f"{player.name} drew a card.",
                       kind="draw", actor=self.interrupted_seat)
        if player.alive and self.pending_draws:
            self.event("No ordinary cards were available to finish the interrupted draw.")
        previous = self.interrupted_seat
        self.interrupted_seat, self.pending_draws = None, 0
        self.advance_match_turn(previous)

    def tick_match_secret(self, confession_ms: int) -> set[int] | None:
        """Return private recipients, or None for a public transition."""
        if self.secret_step == "witch":
            before = {i for i in range(len(self.seats)) if self.match_night_role(i)}
            self.secret_step, self.secret_deadline_ms = "guard", self.deadline_ms
            recipients = before | {i for i in range(len(self.seats)) if self.match_night_role(i)}
            for i in recipients:
                self.touch_private(i)
            return recipients
        assert self.deadline_ms is not None
        self.phase = "confession"
        self.deadline_ms += confession_ms
        self.secret_step, self.secret_deadline_ms = None, None
        self.event("The lanterns relight. Confess now or stay silent before the attack is revealed.")
        return None

    def resolve_match_night(self) -> None:
        """Public resolution: staged confessions first, then the hidden attack."""
        self.deadline_ms = None
        lantern, self.lantern_pending = self.lantern_pending, None
        safe = set()
        for i, seat in enumerate(self.seats):
            slot = self.confessions.get(i)
            if seat.alive and slot is not None:
                face = seat.tryals[slot]
                seat.revealed.add(slot)
                safe.add(i)
                self.event(f"{seat.name} confessed and revealed: {face}.")
                if face == "Witch" or len(seat.revealed) == len(seat.tryals):
                    self.eliminate(i)
                    self.event(f"{seat.name} is out. Their remaining Tryals are revealed.")
                    if self.check_winner():
                        return
        if lantern is not None and self.seats[lantern].alive:
            self.seats[lantern].lantern_uses = 0
            self.event(f"{self.seats[lantern].name} lit Quiet Lantern without revealing a Tryal.")
        else:
            lantern = None
        self.phase = "morning"
        linked = None
        if self.attack is None:
            kind, text = "quiet", "No attack was locked in. The village is quiet."
        else:
            victim = self.seats[self.attack]
            if not victim.alive:
                kind, text = "quiet", f"The attack targeted {victim.name}, who was already out."
            elif self.attack == self.protection:
                kind, text = "saved", f"{victim.name} survived: Guard protection stopped the attack."
            elif self.attack == lantern:
                kind, text = "saved", f"{victim.name} survived: Quiet Lantern stopped the attack."
            elif self.attack in safe:
                kind, text = "saved", f"{victim.name} survived the attack after confessing."
            elif self.has_blue(self.attack, "asylum"):
                kind, text = "saved", f"{victim.name} survived: Asylum stopped the attack."
            else:
                linked = self.linked_seat(self.attack)
                self.eliminate(self.attack)
                kind, text = "eliminated", f"{victim.name} was eliminated. Their remaining Tryals are revealed."
                if linked is not None:
                    self.eliminate(linked)
                    text += f" Matchmaker also eliminated {self.seats[linked].name}."
        self.outcome = {"kind": kind, "target": self.attack, "text": text}
        if linked is not None:
            self.outcome["linkedTarget"] = linked
        self.event(text, kind="dawn")
        self.check_winner()

    def resume_match(self, now_ms: int, slot_ms: int, conspiracy_ms: int) -> None:
        self.day_number += 1
        self.refill()
        self.event(f"Day {self.day_number} begins.")
        self.turns_finished.clear()
        self.continue_match_draw(now_ms, slot_ms, conspiracy_ms)

    def begin_night(self, deadline_ms: int) -> None:
        self.phase, self.active = "night", None
        self.deadline_ms = deadline_ms
        if self.seats[3].bot:
            self.attack = 1
        if self.seats[2].bot:
            self.protection = 1 if self.preset == "guard_save" else 0
        self.event("The village sleeps. Secret choices close when the bell rings.", kind="night")

    def finish_night(self) -> None:
        if self.phase != "night":
            return
        self.phase = "morning"
        self.deadline_ms = None
        if self.attack is None:
            self.outcome = {"kind": "quiet", "target": None, "text": "No attack was locked in. Everyone survives."}
        else:
            target = self.seats[self.attack]
            if self.attack == self.protection:
                kind, text = "saved", f"{target.name} survived: Guard protection stopped the attack."
            else:
                target.alive = False
                target.hand.clear()
                target.revealed = set(range(len(target.tryals)))
                kind, text = "eliminated", f"{target.name} was eliminated. Their remaining Tryals are revealed."
            self.outcome = {"kind": kind, "target": self.attack, "text": text}
        self.event(self.outcome["text"], kind="dawn")

    def apply(self, seat_id: int, action, now_ms: int, night_ms: int, dawn_ms: int = 20000,
              match_slot_ms: int = 12000, conspiracy_ms: int = 24000,
              character_ms: int = 45000, role_ms: int = 25000) -> bool:
        """Return True only for a public update. A private choice changes no public revision."""
        key = (seat_id, action.id)
        if key in self.accepted:
            return False
        if (deadline := self.deadline()) is not None and now_ms >= deadline:
            raise RuleError("This step has ended. Wait for the table to update.")
        if action.revision != self.revision:
            raise RuleError("The table changed. Review the current state first.")
        if any(i is not None and not 0 <= i < len(self.seats) for i in (action.target, action.source)):
            raise RuleError("Choose an occupied seat in this room.")
        if action.use_skill and action.type != "confess":
            raise RuleError("Quiet Lantern is only available during the Night confession choice.")
        who = self.seats[seat_id]
        if not who.alive and not (seat_id == 0 and self.phase == "morning" and action.type == "continue"):
            raise RuleError("That seat is spectating.")
        public = True
        if action.type == "start" and self.phase == "lobby" and seat_id == 0:
            if action.mode in ("opening", "match"):
                self.begin_character_pick(now_ms + character_ms, action.mode)
            else:
                self.start(action.fill, action.preset)
        elif action.type == "pick_character" and self.phase == "character_pick":
            if seat_id in self.character_picks:
                raise RuleError("Your character choice is already locked.")
            if not self.character_offers[seat_id]:
                raise RuleError("Your character cards have not been dealt yet.")
            if action.character not in self.character_offers[seat_id]:
                raise RuleError("Choose one of the two character cards you were offered.")
            self.character_picks[seat_id] = action.character
            public = all(not offer or i in self.character_picks for i, offer in enumerate(self.character_offers))
            if public:
                self.finish_character_round(now_ms + character_ms, now_ms + role_ms)
        elif action.type == "ready_role" and self.phase == "role_reveal":
            self.role_ready.add(seat_id)
            public = len(self.role_ready) == len(self.seats)
            if public:
                self.finish_role_reveal(now_ms + dawn_ms)
        elif action.type == "dawn" and self.phase == "dawn" and who.witch_aligned:
            if action.target is None:
                raise RuleError("Choose a seat for the Black Cat.")
            if self.dawn_pick is not None:
                raise RuleError("Your choice is already locked.")
            self.dawn_pick, self.dawn_picker = action.target, seat_id
            public = False
        elif action.type == "end_dawn" and self.phase == "dawn":
            if not who.witch_aligned or self.dawn_pick is None or self.dawn_picker != seat_id:
                raise RuleError("Only the Witch who locked the Black Cat can end First Dawn early.")
            self.finish_dawn()
        elif action.type == "play" and self.phase == "day" and seat_id == self.active:
            self.play_card(seat_id, action)
        elif action.type == "reveal" and self.phase == "tryal" and seat_id == self.active:
            assert self.trial_target is not None
            target = self.seats[self.trial_target]
            slot = action.slot
            if slot is None or slot >= len(target.tryals) or slot in target.revealed:
                raise RuleError("Choose a face-down Tryal.")
            target.revealed.add(slot)
            face = target.tryals[slot]
            self.clear_red(target)
            target_id = self.trial_target
            self.trial_target, self.phase = None, "day"
            self.event(f"{who.name} revealed {target.name}’s Tryal {slot + 1}: {face}. Accusations cleared.",
                       kind="reveal", actor=seat_id, target=target_id, revealed_tryal=(slot, face))
            if self.mode in ("opening", "match") and (face == "Witch" or len(target.revealed) == len(target.tryals)):
                self.eliminate(target_id)
                self.event(f"{target.name} is out. Their remaining Tryals are revealed.")
                self.check_winner()
        elif action.type in ("draw", "end") and self.phase == "day" and seat_id == self.active:
            if action.type == "draw" and self.played:
                raise RuleError("You already played a card. End your turn instead.")
            if action.type == "end" and not self.played:
                raise RuleError("Play at least one card or choose Draw 2.")
            if action.type == "draw" and self.mode == "match":
                self.take_match_draw(seat_id, now_ms, match_slot_ms, conspiracy_ms)
            elif self.mode == "match":
                self.finish_day_turn()
            else:
                if action.type == "draw":
                    if self.mode == "opening":
                        who.hand += [self.deck.pop(), self.deck.pop()]
                    else:
                        who.hand += [("draw-1", "alibi"), ("draw-2", "accusation")]
                    self.event(f"{who.name} drew two cards.", kind="draw", actor=seat_id)
                if self.mode == "opening":
                    self.finish_day_turn()
                else:
                    self.begin_night(now_ms + night_ms)
        elif action.type == "pass" and self.phase == "day" and self.mode == "match" and seat_id == self.active:
            if self.draw_available() or any(self.card_targets(seat_id, kind) for _, kind in who.hand):
                raise RuleError("A play or a draw is still available.")
            self.event(f"{who.name} passed because no cards were available.")
            self.finish_day_turn()
        elif action.type == "conspiracy_reveal" and self.phase == "conspiracy_reveal" and seat_id == self.interrupted_seat:
            assert self.black_cat is not None
            if action.target != self.black_cat or action.slot not in self.hidden_slots(self.black_cat):
                raise RuleError("Choose a face-down Tryal belonging to the Black Cat holder.")
            assert action.slot is not None
            self.resolve_cat_reveal(action.slot, now_ms, conspiracy_ms)
        elif action.type == "conspiracy_take" and self.phase == "conspiracy_pass":
            neighbor = self.left_neighbor(seat_id)
            if seat_id in self.conspiracy_picks:
                raise RuleError("Your Tryal choice is already locked.")
            if neighbor is None or action.target != neighbor or action.slot not in self.hidden_slots(neighbor):
                raise RuleError("Choose a face-down Tryal from the next living seat on your left.")
            assert action.slot is not None
            self.conspiracy_picks[seat_id] = action.slot
            public = False
        elif action.type == "night" and self.phase == "night" and self.mode == "match":
            role = self.match_night_role(seat_id)
            target = action.target
            if role is None or target is None or not self.seats[target].alive or (role == "protect" and target == seat_id):
                raise RuleError("That secret choice is not available.")
            field_name = "protection" if role == "protect" else "attack"
            if getattr(self, field_name) is not None:
                raise RuleError("Your choice is already locked.")
            setattr(self, field_name, target)
            public = False
        elif action.type == "confess" and self.phase == "confession" and self.mode == "match":
            slot = action.slot
            if seat_id in self.confessions:
                raise RuleError("Your decision is already locked.")
            if action.use_skill:
                if slot is not None or who.lantern_uses != 1:
                    raise RuleError("Choose Quiet Lantern only if you have a use left, without selecting a Tryal.")
                self.lantern_pending = seat_id
            if slot is not None and (slot >= len(who.tryals) or slot in who.revealed):
                raise RuleError("Choose one of your face-down Tryals, or stay silent.")
            self.confessions[seat_id] = slot
            public = False
        elif action.type == "night" and self.phase == "night" and self.mode == "scripted" and seat_id in (2, 3):
            target = action.target
            if target is None or not self.seats[target].alive or (seat_id == 2 and target == seat_id):
                raise RuleError("Choose an eligible seat.")
            if seat_id == 2 and self.protection is None:
                self.protection = target
            elif seat_id == 3 and self.attack is None:
                self.attack = target
            else:
                raise RuleError("Your choice is already locked.")
            public = False
        elif action.type == "continue" and self.phase == "morning" and seat_id == 0:
            if self.mode == "match":
                self.resume_match(now_ms, match_slot_ms, conspiracy_ms)
            else:
                self.phase = "complete"
                self.event("Day 2. The prototype round is complete.")
        else:
            raise RuleError("This move is not available to your seat right now.")
        if len(self.accepted) >= 128:
            self.accepted.pop(next(iter(self.accepted)))
        self.accepted[key] = None
        if not public:
            for viewer in self.private_audience(seat_id, action.type):
                self.touch_private(viewer)
        return public

    def public_discard_pile(self) -> dict:
        """Current face-up pile only: no instance IDs, discard order, or hidden cards."""
        counts = Counter(kind for _, kind in self.discard)
        event_names = {"conspiracy": "Conspiracy", "night": "Night"}
        entries = []
        for kind, count in counts.items():
            name = CARDS[kind][0] if kind in CARDS else event_names.get(kind, "Unknown card")
            entries.append({"kind": kind, "name": name, "count": count})
        entries.sort(key=lambda entry: (entry["name"], entry["kind"]))
        return {"total": len(self.discard), "cards": entries}

    def snapshot(self, seat_id: int) -> dict:
        """Return only fields this viewer is allowed to receive."""
        own = self.seats[seat_id]
        active = self.active if self.phase in ("day", "tryal") else None
        dawn = None
        if self.phase == "dawn" and own.witch_aligned:
            dawn = {"locked": self.dawn_pick is not None, "selected": self.dawn_pick,
                    "canEnd": self.dawn_picker == seat_id,
                    "allies": [i for i, s in enumerate(self.seats) if i != seat_id and s.witch_aligned]}
        night = None
        if self.phase == "night" and self.mode == "match" and (role := self.match_night_role(seat_id)):
            selected = self.protection if role == "protect" else self.attack
            night = {"kind": role, "locked": selected is not None, "selected": selected,
                     "privateDeadlineMs": self.secret_deadline_ms,
                     "targets": [i for i, p in enumerate(self.seats) if p.alive and (role != "protect" or i != seat_id)]}
        elif self.phase == "night" and self.mode == "scripted" and own.alive and seat_id in (2, 3):
            selected = self.protection if seat_id == 2 else self.attack
            night = {
                "kind": "protect" if seat_id == 2 else "choose",
                "locked": selected is not None,
                "selected": selected,
                "targets": [i for i, s in enumerate(self.seats) if s.alive and (i != seat_id or seat_id == 3)],
            }
        confession = None
        if self.phase == "confession" and own.alive:
            confession = {"locked": seat_id in self.confessions, "slot": self.confessions.get(seat_id),
                          "canUseSkill": own.lantern_uses == 1 and seat_id not in self.confessions,
                          "usingSkill": self.lantern_pending == seat_id,
                          "slots": [i for i in range(len(own.tryals)) if i not in own.revealed]}
        conspiracy = None
        if self.phase == "conspiracy_reveal" and seat_id == self.interrupted_seat and self.black_cat is not None:
            conspiracy = {"target": self.black_cat, "slots": self.hidden_slots(self.black_cat), "selected": None}
        elif self.phase == "conspiracy_pass" and own.alive and (neighbor := self.left_neighbor(seat_id)) is not None:
            conspiracy = {"target": neighbor, "slots": self.hidden_slots(neighbor),
                          "selected": self.conspiracy_picks.get(seat_id)}
        available_targets = {kind: self.card_targets(seat_id, kind) for _, kind in own.hand} if active == seat_id and self.phase == "day" else {}
        draw_available = self.draw_available() if self.mode == "match" else True
        seats = [
            {"id": i, "name": s.name, "bot": s.bot, "alive": s.alive,
             **({"character": s.character} if s.character else {}),
             "count": len(s.hand), "accusations": s.accusations,
             "tableCards": ([{"id": cid, "kind": kind, "name": CARDS[kind][0], "color": "blue",
                            **({"linkedSeat": self.linked_seat(i)} if kind == "matchmaker" else {})}
                             for cid, kind in self.public_blues(i)]
                            + [{"id": cid, "kind": "stocks", "name": "Stocks", "color": "green"}
                               for cid, _ in s.stocks_cards]
                            + [{"id": cid, "kind": kind, "name": CARDS[kind][0], "color": "red", "points": points}
                               for cid, kind, points in s.red_cards]) if self.mode == "match" else [],
             "tryals": [face if j in s.revealed else None for j, face in enumerate(s.tryals)],
             **({"skill": {"id": "quiet_lantern", "remaining": s.lantern_uses, "maximum": 1}}
                 if s.lantern_uses is not None else {})}
            for i, s in enumerate(self.seats)
        ]
        return {
            "phase": self.phase, "capacity": self.capacity, "revision": self.revision, "active": active,
            "mode": self.mode, "blackCat": self.black_cat, "turnsFinished": sorted(self.turns_finished),
            "day": self.day_number, "deckCount": len(self.deck), "winner": self.winner,
            "finalSides": [{"id": i, "team": "witches" if p.witch_aligned else "town"}
                           for i, p in enumerate(self.seats)] if self.phase == "match_over" else None,
            "players": seats, "log": self.log[-15:],
            "discardPile": self.public_discard_pile() if self.mode == "match" else None,
            "tryalsPerPlayer": (setup_for(self.capacity).tryals_per_player if self.mode != "scripted" else None),
            "tryalTarget": self.trial_target, "deadlineMs": self.deadline_ms, "outcome": self.outcome,
            "you": {
                "seat": seat_id, "host": seat_id == 0,
                "role": self.role_for(seat_id) if self.phase not in ("lobby", "character_pick") and own.alive else None,
                "characterPick": {"options": self.character_offers[seat_id][:],
                                  "selected": self.character_picks.get(seat_id), "round": self.character_round}
                                 if self.phase == "character_pick" else None,
                "roleReady": seat_id in self.role_ready if self.phase == "role_reveal" else None,
                "tryals": own.tryals[:] if own.alive else [],
                "hand": [{"id": cid, "kind": k, "name": CARDS[k][0], "effect": CARDS[k][1],
                          "detail": CARDS[k][2], "targets": available_targets.get(k, [])}
                         for cid, k in own.hand],
                "canDraw": self.phase == "day" and seat_id == active and not self.played
                           and draw_available,
                "canPass": self.phase == "day" and seat_id == active and self.mode == "match"
                           and not self.played and not draw_available and not any(available_targets.values()),
                "canEnd": self.phase == "day" and seat_id == active and self.played,
                "canPlay": self.phase == "day" and seat_id == active and own.alive,
                "canReveal": self.phase == "tryal" and seat_id == active,
                "night": night,
                "dawn": dawn,
                "confession": confession,
                "conspiracy": conspiracy,
                "conspiracyReceived": self.conspiracy_received.get(seat_id) if own.alive else None,
                "viewRevision": self.private_revisions.get(seat_id, 0),
            },
        }
