# Schlagkraft

Finds strengths and weaknesses in your chess games and builds a weekly training plan. Runs entirely in the browser, games stay there.

**[sadtheory.github.io/schlagkraft](https://sadtheory.github.io/schlagkraft/)**

## Status

- [x] 1. Import from Lichess, Chess.com, PGN, ChessBase and Lichess studies, weighting
- [x] 2. Stockfish analysis (evaluations from Lichess are reused)
- [x] 3. Strengths, weaknesses and progress over time
- [x] 4. Weekly plan with Lichess puzzle settings, books and courses
- [x] 5. Own mistakes as puzzles with spaced repetition

First target group: about 1000 to 2000 rating. Material in German and English. Openings are trained in [Zugkraft](https://sadtheory.github.io/zugkraft/) ([code](https://github.com/Sadtheory/zugkraft)). It is only recommended from about 1720 on (1500 before the raises, `src/plan/theory.ts`), a rule of thumb. Below that the plan names the principles of the opening.

## The page

Each section has its own view, the address remembers it (`#plan`), so links and the back button work (`src/state/view.svelte.ts`). A section is built when it is first opened and stays from then on. The three colour themes are those of Zugkraft (`src/style.css`, `src/state/theme.svelte.ts`), the browser tests measure the contrast of every text in all of them.

New visitors can open an example. Its player is made up: 240 games of 186 players from Lichess, rated 1450 to 1650, without names and links (`src/example/`, written by `scripts/example.mjs`). Nothing is stored in the example, leaving it reloads the page.

The page can be installed and starts without the internet. `scripts/service-worker.ts` writes the service worker at build time with all files of the page, Stockfish is stored when it is first used. `node scripts/icons.mjs` draws the icons.

The build has a content security policy (`vite.config.ts`): only own scripts run, and only Lichess and Chess.com can be reached. Headers cannot be set on GitHub Pages, so the page cannot forbid being shown inside other pages.

## Weighting

Base weight, halved every six months (`src/model/weights.ts`):

| Game | Weight |
|---|---|
| Over the board | 3 |
| Online classical, rapid | 1 |
| Online blitz, correspondence | 0.5 |
| Online bullet | 0.25 |

Over-the-board games get a minimum share of the result, so that hundreds of online games do not drown them out: 0.8 · n / (n + 12), where n is the sum of their age factors. So 7 games of today, one tournament, get 29%, 20 get 50% and 37 get 60%.

In a PGN file sorted by date, a game without a date gets one between its neighbours. Without such neighbours it counts as one year old. Online games exported as PGN are recognised by their `Site` and `Link` tags and keep their online weight.

Tournament games can also come from a Lichess study (`src/import/study.ts`), one game per chapter with the tags `White`, `Black` and `Result`. For a chapter without a date Lichess writes the day it was made. Such a game gets a date between its neighbours, at the latest that day. If the neighbours do not help, the player is asked for month and year. The player is also asked for their colour where names are missing, and for a missing result. The answers stay in the browser. For a private study the visitor logs in on lichess.org (`src/import/lichess-login.ts`, OAuth with PKCE, only `study:read`). The token stays in memory and is revoked right after loading. Games of at least 20 moves that are already there from another source are left out.

ChessBase databases are read directly (`src/import/chessbase.ts`), the new format (`.2cbh`, `.2cbg`, `.2lid`) and the classic one (`.cbh`, `.cbg`, `.cbp`, `.cbt`). Only the main line, names, date, event, ratings and result are used. Comments, clock times and archives (`.cbv`) are not read. The formats are not documented. The reader follows [cbvault](https://github.com/itshak/cbvault) and is checked against the move table of [cbh2pgn](https://github.com/harshitpawar64/cbh2pgn), both under the MIT licence. The tests use small databases made for them.

Left out: variants, custom starting positions, unfinished games, games under 4 full moves and Lichess games against the computer.

## Analysis

Games without evaluations are analysed by Stockfish in the browser (`public/engine/`), highest weight first. Two thirds of the CPU cores are used, at most 8, on phones at most 2. Each finished game is saved at once. The analysis can be paused, and a running one goes on after a reload. A game that breaks the engine twice is left out until the next start.

A move is judged by the winning chances it loses, with the formula of Lichess: 5 points are an inaccuracy, 10 a mistake, 15 a blunder. The list shows the user's own mistakes and blunders per game.

There are three levels (`LEVELS` in `src/state/analysis.svelte.ts`), level 2 is the default. On it the engine first looks at 25,000 nodes for every position, from the last move to the first, so that it already knows what comes next. Where an own move then seems to lose at least 3 points, it looks at the positions before and after it with 100,000 nodes (`src/analysis/analyse.ts`). Results of the first 12 moves are shared between games. Compared with Lichess in 80 blitz and rapid games:

| Method | Found by both | Only Lichess | Only here | Nodes per move |
|---|---|---|---|---|
| 100,000 nodes everywhere | 546 | 128 | 78 | 100,000 |
| **quick, then close** | **536** | **138** | **71** | **55,000** |

The levels compared in 16 games, looking closely at the moves of both sides:

| Level | Nodes | Found by both | Only Lichess | Only here | Relative time |
|---|---|---|---|---|---|
| Quick | 10,000 and 40,000 | 87 | 37 | 19 | 0.45 |
| **Precise** | **25,000 and 100,000** | **97** | **27** | **21** | **1** |
| Very precise | 100,000 and 400,000 | 100 | 24 | 13 | 4 |

Each game remembers its level (`depth`). A higher level analyses the games below it again, after those without any analysis, and the old result stays until then. Evaluations from Lichess are never replaced. The time per half move is measured and converted to the other levels, before that it is a rough guess.

How the 100,000 nodes were chosen: compared with the evaluations of Lichess in 48 blitz and rapid games of players rated 1000 to 2000, 2985 moves in total, for moves that lose at least 10 points:

| Nodes | Found by both | Only Lichess | Only here | Relative time |
|---|---|---|---|---|
| 25,000 | 313 | 99 | 60 | 0.2 |
| 50,000 | 315 | 97 | 54 | 0.5 |
| **100,000** | **336** | **76** | **47** | **1** |
| 200,000 | 327 | 85 | 37 | 2 |

Most differences are close to the limit: with 100,000 nodes only 18 of the 412 moves lose less than 5 points here.

## Tactics

Each own move that loses at least 10 points gets at most one reason (`src/analysis/tactics.ts`):

| Reason | Rule |
|---|---|
| Missed mate | A mate in at most 3 was on the board and is gone after the move, whatever the loss |
| Allowed mate | The opponent has a mate in at most 3 after the move |
| Missed capture, hung piece | A capture wins at least 2 pawns worth of material after all sensible recaptures |
| Missed fork, allowed fork | A safe piece attacks at least two of: king, more valuable piece, undefended piece |

If the opponent had just made a mistake, missed chances are checked first, otherwise what the move allowed. About three quarters of all mistakes fit no rule. They are counted and shown as such.

## Phases, time and openings

`src/analysis/skills.ts` counts these per game:

| Skill | Rule |
|---|---|
| Opening phase, middlegame, endgame | Mistakes per own move in that phase. An endgame has at most six pieces besides kings and pawns |
| Time trouble | Mistakes with at most a tenth of the starting time left |
| Hasty mistakes | Mistakes after move ten with at least 30% of the time left, after thinking for at most a hundredth of the starting time (1 to 10 seconds) |
| Won games not won | At least 85% winning chances at some own move, but no win |
| Lost games saved | At most 15% winning chances at some own move, but no loss |

The phases are split further (`src/analysis/subareas.ts`). Within the situations, the kinds of mistakes and the endgames every mistake belongs to exactly one area. The areas of the opening and the plans can overlap. The rules for plans are in `src/analysis/plans.ts`.

| Area | Rule |
|---|---|
| Opening: development | Mistake with a developed piece moved again without capturing, or at least two minor pieces behind |
| Opening: king in the centre | Mistakes from move 9 on with the king on the d, e or f file |
| Opening: centre and flank pawns | Mistakes by pawns of the c to f files, or of the others |
| Opening: theory, right after it | Mistakes in positions of the opening list, or in the five own moves after it |
| Middlegame: attack, defence | At least two pieces aim at squares around a king. Attack also needs more than the opponent has |
| Middlegame: transition, no attack | Without an attack: no queens or at most eight pieces, or everything else |
| Middlegame: kind of mistake | Tactical, positional, trade, bad pawn move. An even trade wins no material, so it is no tactical mistake, whether it was played, missed or allowed |
| Middlegame: tactical mistakes by motif | What the strong move does: mate, material, fork, pin or skewer, discovered attack, taking back after a wrong capture, another check, another capture. Also split by who had the chance |
| Middlegame: other captures in detail | A pawn hung or not taken, a removed or overloaded defender, a sacrifice, a counterstrike elsewhere |
| Middlegame: other trading mistakes | A good even trade of pieces allowed or missed, a pawn trade that was wrong, missed or allowed |
| Middlegame: bad trades by kind | Bishop for knight, knight for bishop, same minor pieces, rooks, queens. Measured by the trades of that kind which the opponent took back, so looking for them is no mistake |
| Middlegame: missed plan | No tactical motif, and the better move was a lever, another pawn move, a rook on an open file, an outpost, an even trade or another quiet piece move |
| Middlegame: wrong lever, weakened pawns or king | The mistake was a lever, made isolated or doubled pawns, or moved a pawn in front of the king |
| Endgames by material | Pawns, rooks, bishops, knights, bishop against knight, queens, and the mixed ones |

These areas need three standard errors for a verdict, because there are many of them.

Time needs clocks in the game, hasty mistakes also the time control. Over-the-board PGN files usually have neither.

Openings (`src/analysis/openings.ts`) are recognised by position with the free [list of Lichess](https://github.com/lichess-org/chess-openings) (CC0, `node scripts/openings.mjs` updates it). They are judged by the winning chances after ten moves, compared with the usual value of the same opening and colour, from eight games on. Collective names such as "King's Pawn Game" cover very different lines, so their verdict says less. German names are in `src/components/opening-names.ts`. A test fails if an update of the list brings a name without one.

## Which games count

With "Only games from a date on" in the section Analysis older games are neither analysed nor counted anywhere (`games` in `src/state/library.svelte.ts`). They stay stored (`all`) and in the backup. Games without a date still count.

When the page is opened, new games are loaded for accounts that were imported before, at most every 15 minutes (`src/state/updates.svelte.ts`). Correspondence games on Lichess are looked for half a year back, because they may have started long before the newest game. They are analysed at once if everything before was. A checkbox in the import turns it off.

## Amount and comparison

The page answers two questions separately. "Where do most mistakes happen?" counts all mistakes by kind and by phase, without weights and without other players (`totals` in `src/analysis/profile.ts`). This shows where there is most to gain. "What do you do differently from equally strong players?" shows strengths and weaknesses. Each skill has two bars with the weighted rate of the player and of others, in percent: the share of the games in which it happens at least once, or the share of the chances, for example of the trades of the same kind. The share of others is moved to the games of the player, so that it fits to the ratio (`rateOf`). The areas can be sorted by comparison or by amount.

### Comparison

The rates are compared with players of the same rating and time control (`src/analysis/reference.ts`), computed from 3673 public Lichess games of December 2026 and before, about 229,000 moves of players rated 700 to 2300. To compute them again from a file of the Lichess games API with `evals=true&clocks=true`:

```
node scripts/reference.mjs games.ndjson
```

Known limits of the comparison: Ratings from elsewhere are moved to the Lichess scale. For Chess.com the offset comes from the player's own ratings on both sites, with the same time control in the same half year, and is pulled towards the rough average of +200 (`ownOffsets`). Over the board it is always +300 on the scale before the raises (see below): that rating already contains nerves or more care, so the comparison is with players who are as strong there. The reference games are those that somebody had analysed, not a random sample.

Over-the-board games have rates of their own (`BOARD`), from 14,517 sides of 3,875 players with Elo 1400 to 2300 in the [broadcasts of Lichess](https://database.lichess.org/#broadcasts) of November 2026 (CC BY-SA 4.0), at least 45 minutes per player. They make about half as many mistakes as players of the same strength in classical games online. Before that, over-the-board games were compared with the online ones, and 585 players with at least five games got 488 strengths and 1 weakness. With the own rates, taken from other players, it is 3 and 6, and the error of the prediction falls by half. To compute them again from the unpacked file:

```
node scripts/board.mjs broadcasts.pgn
```

Players in broadcasts may be a little more serious than others at a club.

A strength or weakness needs a difference of at least a quarter, a weakness also 2.5 and a strength 2.25 standard errors (`src/analysis/profile.ts`). With too few typical cases to expect, at least about six, the page says how many games are missing. Progress compares the last three months with the time before, against one fixed rating, so that a rising rating does not hide it.

As a check, 1166 games of the reference players counted as those of one player give 0.8 to 1.1 for most skills. Only the rarest ones scatter more (0.6 to 1.7, none of them certain). In 48 games analysed both by Lichess and here, 63 of the 65 named mistakes of Lichess were named the same here, and 9 more were found only here.

### Forecast

A part of every measured difference is chance and does not come back. So the words next to the bars ("probably 20% more often than others"), the weekly plan and the next level use the difference to expect in later games (`likelyRatio`): the measured one, pulled towards "like everybody", the more so the fewer cases there are and the less players of the same rating differ in this skill (`SPREADS`). The bars, the monthly curve and the verdicts stay with what was measured.

`node scripts/forecast.mjs games.ndjson` computes the spreads and checks the forecast: the older half of the games of each player has to predict the newer half. With 83 players from Lichess, rated about 770 to 2060, 9690 games:

| Prediction | Error |
|---|---|
| Like everybody of this rating | 100% |
| The difference as measured | 138% |
| Pulled towards 1, the same spread for all skills | 87% |
| Pulled towards 1, spread by skill (used) | 83% |

Of the weaknesses found in the older half (96) 83% were on the same side in the newer half, of the strengths (70) 96%, of the strengths that name a type of player (45) 91%. Games dealt out at random still give 13 weaknesses and 8 strengths, so about one weakness in seven and one strength in nine is chance. Stricter limits did not help: they lost more real weaknesses than false ones. The limit for strengths is a compromise: with 2.5 standard errors 44 were found and 3 by chance, with 2 it was 101 and 16, and only 85% of the types held. Not tested: games over the board, and players outside these ratings. A small part of the games is also in the reference.

### What is shown at once

The page has five topics: tactics, opening, middlegame, endgame, time and advantage. Each shows its proven strengths and weaknesses, or else the most significant single result (`src/components/highlights.ts`). All other areas are folded away, as are the import after the first visit, the list of games, further books and the scales on which the player is like others.

### Over the board and online

With analysed games of both kinds a table compares them side by side, each with players of the same strength. A switch limits the whole section to one kind. Both parts share the scales (`only` in `buildProfile`).

A few recent tournament games weigh as much as hundreds online, so all games together can be less certain than those online alone. The proof of one side is therefore enough for a strength or weakness, if all games together still differ by 15% and the other side does not lean the other way (`provenBy`).

Games over the board are few, so little can be proven there. Results without a proof therefore show the number of cases, how many others would have in the same games, and a tendency from one standard error on (`leanOf`). The table also lists up to four areas with at least four cases and clearly more than usual over the board.

### Raised ratings

Lower ratings over the board were raised once without anybody becoming stronger: by [FIDE](https://handbook.fide.com/chapter/B022024) on 1 March 2024 (+40% of the distance to 2000) and by the [German federation](https://www.schachbund.de/news/informationen-zur-einfuehrung-des-wertungsportals-und-der-anpassung-der-dwz.html) on 8 June 2026 (below 1000 +400, up to 2110 0.64 × old + 760). Both formulas differ by at most 40 points from 1000 on, so the German one stands for both (`afterRaise`, `beforeRaise`).

Inside, everything is on the old scale: the offset to Lichess and the levels of the books. Ratings of games are converted by their date. Between the two dates a file does not say whether a rating is from FIDE or German, so the middle is taken, except below 1400, where FIDE has none. Ratings that are typed in or shown are those of today.

## Type of player

The type says what somebody is good at, not what they like to play (`src/analysis/types.ts`). Seven areas are compared with players of the same rating: opening, tactics, strategy, defence, endgame, winning won games and the clock. The one or two best proven strengths name the type, without any it is an all-rounder. The proven weakness with the most additional mistakes is what to work on.

Openings follow the same idea (`src/analysis/style.ts`):

- The own openings, chosen at least three times in the last twelve months, are judged by the points compared with those expected from both ratings, and by the position after ten moves. It takes at least 20 games and a difference that can hardly be chance.
- Other openings are only suggested where an own one clearly does badly. The order follows the results in the traits below, never the preferences, then how common they are.
- A weakness is no reason to avoid its positions. The own opening in which it shows up most often is offered for practice, with the mistakes from exactly these games.

### Preferences

`src/analysis/traits.ts` measures how a game was played, not how well:

| Trait | Measure |
|---|---|
| Waits or advances | Share of the first 15 own moves that enter the opponent's half |
| Whole board or king | Share of the middlegame in which at least two own pieces aim at squares around the enemy king, and more than the opponent aims at the own one |
| Trades or keeps pieces | Pieces on the board after 20 moves |
| Open or closed centre | Pawns on the d and e files after 15 moves |
| Guards or gives material | At least a pawn behind for four half moves in the first 15 moves, without a bad position |
| Same minor pieces or not | Bishop against knight after 20 moves |

`src/analysis/style.ts` compares each trait with players of the same rating, time control and colour. The unit of the scales is the scatter between players, estimated from 159 players with at least eight games each. At least 100 games are needed.

The results compare the score with the one expected from both ratings, in games with much and with little of a trait. What everybody gains from a trait is subtracted, because attacking games are won more often anyway.

What an opening leads to comes from games of other players, only sound ones with at least 30 games.

Games over the board are compared with a typical game over the board (`src/analysis/style-board.json`, from the same broadcasts as `BOARD`, written by `scripts/board.mjs`). People advance less and keep more pieces there than online: by 0.4 of the scatter between games, more than most players differ from each other.

`node scripts/style.mjs games.ndjson` computes the values (`src/analysis/style-values.json`) from the same file as above.

## Backup

Games with their analysis, training progress, practice, own books and settings can be saved to a JSON file and loaded in another browser (`src/state/backup.ts`). Loading adds to what is there, of two answers about the same chapter of a study the one on this device counts. Every entry is checked first, moves have to be legal and links have to lead to Lichess or Chess.com.

Database and settings still carry the first name of the project, `schachplan`, because a new one would lose stored games.

## Stored results

Replaying a thousand games took about 15 seconds with chess.js. The own board in `src/analysis/chess.ts` needs less than half a second for the same results, `tests/chess.test.ts` compares both. Loading is still faster, so everything that is computed from one game alone is stored next to it in IndexedDB (`src/analysis/results.ts`). A stored result is only used if the game and the rules are unchanged. The rules are recognised by a hash of `src/analysis`, which `scripts/rules-version.ts` adds at build time.

## Own mistakes as puzzles

Every mistake becomes a puzzle (`src/training`). Mistakes in blitz and bullet with less than 10 seconds on the clock are left out. The same position after the same moves is one puzzle.

- A round has 10 puzzles: 4 from games over the board, 3 from classical, 2 from rapid and 1 from all other online games. If a group is empty, repetitions fill its place, then the most important group. Inside a group repetitions come first, then new puzzles at random, large mistakes more likely.
- Stockfish looks at each position again with 400,000 nodes. If the move from the game turns out to be good enough, the puzzle is dropped for good.
- Every move that costs less than 8 percentage points of winning chances is right. The engine differs by a few points between two runs, so slightly inaccurate moves pass. For missed mates only a move that keeps the forced mate is right.
- The first try counts. A wrong answer returns the next day, then after 3, 7, 21, 60 and 180 days. What is solved at once returns after 21 days.

The progress is stored in IndexedDB under the moves that lead to the position, so it survives when games are removed and imported again.

## Weekly plan

`src/plan/plan.ts` turns hours and days per week into sessions with fixed rules:

- The split is a rule of thumb: 35% long games, 25% tactics, 10% each for own mistakes as puzzles, own games, endgames and openings. Each weakness moves 5% from games to its own activity, at most 15% in total.
- Games come first, the longest time control that fits into every day. It needs at least 30 minutes on every day and has to fit into the time for games. Otherwise the page says from how many hours on there is one.
- Tactics are spread over all days that have time left besides a game. Two units on weaknesses are followed by a mixed one.
- Weaknesses choose the Lichess puzzle theme: mates `mateIn1` to `mateIn3` by rating, captures `hangingPiece`, forks `fork`, pins `pin`, discovered attacks `discoveredAttack`, defenders `capturingDefender`, sacrifices `sacrifice`, counterstrikes `intermezzo`. A weak motif replaces the group it belongs to. If at least 1.3 times the typical rate is to be expected, the plan starts with the level "Easier". Few saved games choose `defensiveMove`.
- `kingsideAttack` for the own attack, `defensiveMove` for defending the king.
- Weak endgames choose the Lichess theme of their material, `endgame` if there is none, weak openings come first in Zugkraft from the level on where theory is recommended. Time trouble, hasty mistakes, wasted wins, the middlegame and the areas of the opening get a habit to practise, at most three at once. The first one is the resolution for the long games.
- Weaknesses without puzzles on Lichess, for example wrong trades, are practised with the own mistakes of that kind (`src/training/topics.ts`), at most two per week. The longest units go to them. In turn with them comes the most frequent mistake of the middlegame by the weight of the games, whether or not others make it as often. Wrong trades are mixed with missed ones, because otherwise the answer would always be not to trade.
- Without a proven weakness the plan works on the levers for the next level instead.
- The own books (tab "My books", `src/plan/reading.ts`) appear where their topic fits, with the page to go on from. A tactics book takes turns with the Lichess puzzles for the weaknesses and replaces the mixed ones. A book about strategy or trades gets 10% of the time, half of it from games and half from tactics. Several books about one topic take turns, finished ones are left out.

The first tick starts the week (`src/plan/week.ts`). From then on the plan stays as it is until the week is finished, whatever new games or settings say.

### Does the practice help?

For each practised skill `src/analysis/effect.ts` compares the games since the first tick with the year before. A weakness is chosen because its number was high, and part of that was bad luck, so later games look better even without any practice. Therefore the comparison is not with the old number but with the forecast from it (see above). "Better" needs two standard errors. It cannot tell the reason.

### Next level

`src/plan/level.ts` always names up to three topics with at most two levers each, with or without a weakness. It compares the own mistakes per game with those of players 200 points stronger, for kinds of mistakes that do not overlap. The own number is the one to expect in later games. The gap counts by the root of how often the mistake is usual, because with the plain gap the opening came first for 52 of 83 players. Each topic comes with an exercise and a book.

### Books

- For each topic the most suitable title comes first, whatever its language. If it is in another language, an alternative in the chosen one is next. The language is always shown. Trades are only a topic if they are a weakness or a lever.
- For openings there are only books about principles and ideas. Courses on single openings are left out on purpose. Time and decisions are only a topic if they are a weakness.
- The level is the current over-the-board rating: typed in, else the median of the latest ten rated tournament games, else 300 points below the Lichess rating, converted to the scale of today.

Books and courses are kept by hand in `src/plan/material.ts`. Only add titles that were checked with a publisher, shop or library. Levels and order follow reviews and lists of coaches (`reviews`, with what they state in the comments). Only titles that at least two reviewers or coaches recommend are suggested, one to three for each topic and all fitting ones for tactics. Every weakness has a topic, and every topic a title for every level: if none fits exactly the nearest is named, and the page says so. The others can still be chosen as own books.

## Development

```
npm install
npm run dev      # http://localhost:5181
npm test         # unit tests
npm run e2e      # browser tests
npm run build    # type check and build
```

`.github/workflows/publish.yml` runs all of this for every pull request. A state of `main` that passes is published on GitHub Pages.

Licence: GPL-3.0-or-later. The ChessBase reader contains tables from cbvault, its MIT licence is in `public/cbvault-license.txt`. The pieces (`src/components/pieces.ts`) are the set by [Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett), GPL-2.0-or-later.
