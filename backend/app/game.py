"""Server-owned rules for the four-player opening and scripted training round."""
from dataclasses import dataclass, field
import json
from pathlib import Path
from secrets import SystemRandom
from typing import Literal

Phase = Literal["lobby", "dawn", "day", "tryal", "night", "morning", "complete"]
Mode = Literal["opening", "scripted"]
RNG = SystemRandom()
TRYAL_DATA = Path(__file__).resolve().parents[2] / "game_data" / "tryals.json"
FOUR_PLAYER_DEAL = next(row for row in json.loads(TRYAL_DATA.read_text(encoding="utf-8"))["distribution"]
                        if row["players"] == 4)
Preset = Literal["guard_save", "unprotected"]
ROLE_NAMES = ("Villager", "Villager", "Guard", "Witch")
SEAT_NAMES = ("Moss", "Fern", "Rowan", "Bramble")
CARDS = {
    "evidence": ("Evidence", 3, "Add 3 accusations."),
    "accusation": ("Accusation", 1, "Add 1 accusation."),
    "alibi": ("Alibi", -3, "Remove up to 3 accusations."),
    "witness": ("Witness", 7, "Add 7 accusations."),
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


@dataclass
class Table:
    seats: list[Seat] = field(default_factory=list)
    phase: Phase = "lobby"
    preset: Preset = "guard_save"
    revision: int = 0
    trial_target: int | None = None
    attack: int | None = None
    protection: int | None = None
    deadline_ms: int | None = None
    outcome: dict | None = None
    log: list[dict] = field(default_factory=list)
    played: bool = False
    mode: Mode | None = None
    active: int | None = None
    dawn_pick: int | None = None
    black_cat: int | None = None
    turns_finished: set[int] = field(default_factory=set)
    deck: list[tuple[str, str]] = field(default_factory=list)
    accepted: dict[tuple[int, str], None] = field(default_factory=dict)

    def event(self, text: str) -> None:
        self.revision += 1
        self.log.append({"id": self.revision, "text": text})

    def add_seat(self, name: str, token: str) -> int:
        if self.phase != "lobby" or len(self.seats) >= 4:
            raise RuleError("This room is full or has already started.")
        if name.casefold() in {s.name.casefold() for s in self.seats}:
            raise RuleError("Choose a different name for this room.")
        self.seats.append(Seat(name, token))
        self.event(f"{name} took a seat.")
        return len(self.seats) - 1

    def start(self, fill: bool, preset: Preset) -> None:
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
        self.event(f"Day 1. {self.seats[0].name} goes first. The fixture begins with four accusations on {self.seats[1].name}.")

    def start_opening(self, deadline_ms: int) -> None:
        if len(self.seats) != 4:
            raise RuleError("The four-player opening requires four human players. Use the training round for fewer.")
        deal = FOUR_PLAYER_DEAL
        tryals = (
            ["Not a Witch"] * deal["not_a_witch"]
            + ["Witch"] * deal["witch"]
            + ["Constable"] * deal["constable"]
        )
        RNG.shuffle(tryals)
        # A transparent, limited playtest deck, not the full published deck.
        cards = ["accusation"] * 16 + ["evidence"] * 10 + ["alibi"] * 8 + ["witness"] * 4
        self.deck = [(f"opening-{i + 1}", kind) for i, kind in enumerate(cards)]
        RNG.shuffle(self.deck)
        width = deal["tryals_per_player"]
        for i, seat in enumerate(self.seats):
            seat.tryals = tryals[i * width:(i + 1) * width]
            seat.hand = [self.deck.pop() for _ in range(3)]
        self.mode, self.phase, self.deadline_ms = "opening", "dawn", deadline_ms
        self.event("First Dawn. Keep your Tryals private. The Black Cat will be revealed when the lantern lights.")

    def finish_dawn(self) -> None:
        if self.phase != "dawn":
            return
        # Fallback is independent of which seat holds the Witch card.
        holder = self.dawn_pick if self.dawn_pick is not None else RNG.randrange(len(self.seats))
        self.black_cat, self.active = holder, holder
        self.phase, self.deadline_ms = "day", None
        chosen = self.seats[holder].name
        self.event(f"The Black Cat sits with {chosen}. {chosen} takes the first turn.")

    def finish_day_turn(self) -> None:
        assert self.active is not None
        previous = self.active
        self.turns_finished.add(previous)
        self.played = False
        for step in range(1, len(self.seats) + 1):
            following = (previous + step) % len(self.seats)
            if following not in self.turns_finished and self.seats[following].alive:
                self.active = following
                self.event(f"{self.seats[following].name} takes the next turn.")
                return
        self.active, self.phase = None, "complete"
        self.event("First Day complete. Every remaining player has taken one turn.")

    def role_for(self, seat_id: int) -> str:
        if self.mode != "opening":
            return ROLE_NAMES[seat_id]
        own = self.seats[seat_id]
        witch = "Witch" in own.tryals
        guard = "Constable" in own.tryals and own.tryals.index("Constable") not in own.revealed
        if witch and guard:
            return "Witch and Guard"
        return "Witch" if witch else "Guard" if guard else "Villager"

    def begin_night(self, deadline_ms: int) -> None:
        self.phase, self.active = "night", None
        self.deadline_ms = deadline_ms
        if self.seats[3].bot:
            self.attack = 1
        if self.seats[2].bot:
            self.protection = 1 if self.preset == "guard_save" else 0
        self.event("The village sleeps. Secret choices close when the bell rings.")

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
        self.event(self.outcome["text"])

    def apply(self, seat_id: int, action, now_ms: int, night_ms: int, dawn_ms: int = 20000) -> bool:
        """Return True only for a public update. A private choice changes no public revision."""
        key = (seat_id, action.id)
        if key in self.accepted:
            return False
        if self.phase in ("night", "dawn") and self.deadline_ms is not None and now_ms >= self.deadline_ms:
            raise RuleError("Secret choices have closed. Wait for the table to update.")
        if action.revision != self.revision:
            raise RuleError("The table changed. Review the current state first.")
        who = self.seats[seat_id]
        if not who.alive and not (seat_id == 0 and self.phase == "morning" and action.type == "continue"):
            raise RuleError("That seat is spectating.")
        public = True
        if action.type == "start" and self.phase == "lobby" and seat_id == 0:
            if action.mode == "opening":
                self.start_opening(now_ms + dawn_ms)
            else:
                self.start(action.fill, action.preset)
        elif action.type == "dawn" and self.phase == "dawn" and "Witch" in who.tryals:
            if action.target is None:
                raise RuleError("Choose a seat for the Black Cat.")
            if self.dawn_pick is not None:
                raise RuleError("Your choice is already locked.")
            self.dawn_pick = action.target
            public = False
        elif action.type == "play" and self.phase == "day" and seat_id == self.active:
            if action.target is None or action.target == seat_id or not self.seats[action.target].alive:
                raise RuleError("Choose another living seat.")
            card = next((c for c in who.hand if c[0] == action.card_id), None)
            if card is None:
                raise RuleError("That card is not in your hand.")
            target = self.seats[action.target]
            name, change, _ = CARDS[card[1]]
            before = target.accusations
            who.hand.remove(card)
            self.played = True
            target.accusations = max(0, before + change)
            if target.accusations >= 7:
                self.phase, self.trial_target = "tryal", action.target
            self.event(f"{who.name} played {name} on {target.name}: {before} → {target.accusations} accusations.")
        elif action.type == "reveal" and self.phase == "tryal" and seat_id == self.active:
            assert self.trial_target is not None
            target = self.seats[self.trial_target]
            slot = action.slot
            if slot is None or slot >= len(target.tryals) or slot in target.revealed:
                raise RuleError("Choose a face-down Tryal.")
            target.revealed.add(slot)
            face = target.tryals[slot]
            target.accusations = 0
            self.trial_target, self.phase = None, "day"
            self.event(f"{who.name} revealed {target.name}’s Tryal {slot + 1}: {face}. Accusations cleared.")
            if self.mode == "opening" and (face == "Witch" or len(target.revealed) == len(target.tryals)):
                target.alive = False
                target.hand.clear()
                target.revealed = set(range(len(target.tryals)))
                self.event(f"{target.name} is out. Their remaining Tryals are revealed.")
        elif action.type in ("draw", "end") and self.phase == "day" and seat_id == self.active:
            if action.type == "draw" and self.played:
                raise RuleError("You already played a card. End your turn instead.")
            if action.type == "end" and not self.played:
                raise RuleError("Play at least one card or choose Draw 2.")
            if action.type == "draw":
                if self.mode == "opening":
                    who.hand += [self.deck.pop(), self.deck.pop()]
                else:
                    who.hand += [("draw-1", "alibi"), ("draw-2", "accusation")]
                self.event(f"{who.name} drew two cards.")
            if self.mode == "opening":
                self.finish_day_turn()
            else:
                self.begin_night(now_ms + night_ms)
        elif action.type == "night" and self.phase == "night" and seat_id in (2, 3):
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
            self.phase = "complete"
            self.event("Day 2. The prototype round is complete.")
        else:
            raise RuleError("This move is not available to your seat right now.")
        if len(self.accepted) >= 128:
            self.accepted.pop(next(iter(self.accepted)))
        self.accepted[key] = None
        return public

    def snapshot(self, seat_id: int) -> dict:
        """Return only fields this viewer is allowed to receive."""
        own = self.seats[seat_id]
        active = self.active if self.phase in ("day", "tryal") else None
        dawn = None
        if self.phase == "dawn" and "Witch" in own.tryals:
            dawn = {"locked": self.dawn_pick is not None, "selected": self.dawn_pick}
        night = None
        if self.phase == "night" and own.alive and seat_id in (2, 3):
            selected = self.protection if seat_id == 2 else self.attack
            night = {
                "kind": "protect" if seat_id == 2 else "choose",
                "locked": selected is not None,
                "selected": selected,
                "targets": [i for i, s in enumerate(self.seats) if s.alive and (i != seat_id or seat_id == 3)],
            }
        seats = [
            {"id": i, "name": s.name, "bot": s.bot, "alive": s.alive,
             "count": len(s.hand), "accusations": s.accusations,
             "tryals": [face if j in s.revealed else None for j, face in enumerate(s.tryals)]}
            for i, s in enumerate(self.seats)
        ]
        return {
            "phase": self.phase, "revision": self.revision, "active": active,
            "mode": self.mode, "blackCat": self.black_cat, "turnsFinished": sorted(self.turns_finished),
            "players": seats, "log": self.log[-15:],
            "tryalTarget": self.trial_target, "deadlineMs": self.deadline_ms, "outcome": self.outcome,
            "you": {
                "seat": seat_id, "host": seat_id == 0,
                "role": self.role_for(seat_id) if self.phase != "lobby" and own.alive else None,
                "tryals": own.tryals if own.alive else [],
                "hand": [{"id": cid, "name": CARDS[k][0], "effect": CARDS[k][1], "detail": CARDS[k][2]}
                         for cid, k in own.hand],
                "canDraw": self.phase == "day" and seat_id == active and not self.played,
                "canEnd": self.phase == "day" and seat_id == active and self.played,
                "canPlay": self.phase == "day" and seat_id == active and own.alive,
                "canReveal": self.phase == "tryal" and seat_id == active,
                "night": night,
                "dawn": dawn,
            },
        }
