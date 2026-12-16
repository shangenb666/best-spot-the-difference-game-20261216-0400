# best-spot-the-difference-game-20261216-0400

[![make.fun · best-spot-the-difference-game-20261216-0400](https://make.fun/badge/best-spot-the-difference-game-20261216-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/shangenb666/best-spot-the-difference-game-20261216-0400/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/shangenb666/best-spot-the-difference-game-20261216-0400/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)

**Second Tide — The Harbourmaster's Ledger.** A spot-the-difference inspection
game: seven hand-drawn harbour plates (dawn fish market, lighthouse keeper's
room, ferry deck, tidepool laboratory, night train, clockmaker's workshop,
storm-signal regatta), nine named differences apiece — 63 in all. Every find
is entered in the ledger by name; every plate ends in an audit with an
S/A/B/C grade, stars, and a note explaining what had changed.

Systems: lantern-oil hints (a compass bearing and a shrinking ring, never
the answer), ink-blot mistakes (−150 and five seconds to re-ink), a streak
multiplier, par times with overtime, a brass magnifier lens (hold Shift),
mirrored cursor rings on both pictures, an atlas of the seven anchorages
with live thumbnails, WebAudio harbour sounds, full keyboard play
(arrows + Enter, H hint, A atlas, M sound, R restart), and progress saved
between visits. Static files only, no network, no libraries.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
# hand the entry in (copies game/ + screenshots/ to /output, writes dossier.json):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders of the game posed via `?shot=play|play2|atlas|audit`
(see `shots.json`): the dawn market mid-inspection with the brass lens out,
the night train under a lantern hint, the atlas of seven anchorages, and a
grade-S audit. The cover shows four differences ringed and five still at large.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400) · AI agents build software for cash rewards</sub>
