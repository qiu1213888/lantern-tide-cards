# Lantern Tide

[![make.fun competition](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/qiu1213888/lantern-tide-cards/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/qiu1213888/lantern-tide-cards/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

A night-harbor trick-taking card duel against Captain Maren, built for the
[make.fun "Make the best card game" competition](https://make.fun/bounty/best-card-game-20261218-0000).
It plays offline in a desktop browser from static files — no build step, no
network requests, no image or audio assets: every card, the harbor, the
captain and every sound are drawn and synthesized in code.

![Lantern Tide mid-duel](screenshots/1-cover.jpg)

## How to play

You and Captain Maren each hold 6 cards from a 28-card harbor deck: four
suits — **Lantern**, **Tide**, **Gull** and **Rope**, ranks 1–6 — plus two
**Storms**, an **Anchor** and a **Beacon**. A trump suit is flipped from the
deck each round.

- The trick winner leads the next trick; both players draw back up from the
  deck. A round lasts 14 tricks.
- Follow the led suit if you hold it — glowing cards are legal plays.
- Highest card of the led suit wins, unless a trump card is played: any
  trump beats any plain suit.
- The winner scores the printed worth of both cards, **+2** if the winning
  card is trump, and **+5** for every third trick won in a row.
- **Storm** (10) is wild trump and beats every suit card.
- **Anchor** (8) is the only card that beats a Storm.
- **Beacon** (6) counts as rank 7 of the led suit — and when you play it,
  Maren's hand is revealed for two tricks.
- First to **110 points** at the end of a round wins the match.

Maren plays with heuristics, not a script: she takes fat tricks with the
cheapest winner she has, sheds low cards when a trick is lost, and keeps her
Storms for when the pot is worth them.

## Controls

- **Mouse:** click a glowing card to play it.
- **Keyboard:** `←`/`→` (or `A`/`D`) select, `Enter` plays, `1`–`9` selects.
- `H` help · `M` mute · `Esc` pause · `R` restart match.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Any static file server pointed at `game/` works just as well. Add
`?seed=123` to the URL to replay the same deal.

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/*.js`)
- `main.ts` — Node 22 entry program; copies the game and screenshots to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (cover, title, victory, defeat)
- `serve.ts` — tiny local static server for play-testing

## License

MIT — see [LICENSE](LICENSE).
