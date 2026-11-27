# Cascadia rules (our implementation)

Our own summary of the rules as implemented in `packages/core`. Rule IDs (R1, R5.3, …) are cited
in test names. Sources: the draft rulebook dated 2020-09-13 (marked "not final") and the
single-player reference implementation. Where they disagree, or where neither says, the decision
is listed under [Open questions](#open-questions) and marked **provisional**.

The engine supports 2–4 players. The local app currently offers 2.

## Components

**R1.** Components:

- **Habitat tiles:** 85 of them. There are five habitats: mountain, forest, prairie, wetland
  and river.
  - 25 are **keystone** tiles: one habitat, one wildlife.
  - 60 are dual-habitat tiles, six for each pair of habitats. Of these, 45 show two wildlife and
    15 show three.
- **Starter tiles:** 5 groups of 3 tiles: a keystone on top, with a dual tile below-left and
  another below-right.
- **Wildlife tokens:** 100, 20 each of bear, elk, salmon, hawk and fox, kept in a bag.
- **Nature tokens:** an unlimited supply.

## Setup

**R2.** For P players (2–4):

1. Shuffle the habitat tiles and keep 20 × P + 3 of them (43, 63 or 83) as a face-down stack.
   The rest are not used.
2. Each player gets a different random starter.
3. Reveal 4 tiles from the stack and draw 4 tokens from the bag. Pair them by position to form
   the 4 market slots.
4. Apply R5.2.
5. Pick a random first player. Play then goes in seat order.

## Game length

**R3.** The game ends as soon as a player's taken tile can't be replaced because the stack is
empty. With the counts from R2, that means every player has exactly 20 turns.

## Turn

**R4.** On your turn, in this order:

1. Optionally wipe an overpopulation (R5.3).
2. Optionally spend nature tokens (R6).
3. Take a tile and a token.
4. Place the tile (R7).
5. Place or return the token (R8).
6. Refill the market (R5.1).
7. Play passes to the next seat.

## Market

**R5.** The market has 4 slots, each holding one tile and one token.

- **R5.1 Refill:** each emptied tile is replaced from the top of the stack, and each emptied
  token is drawn at random from the bag. Replacements go into the same slot they left.
- **R5.2 Four of a kind:** if all 4 tokens are the same species, all 4 are wiped automatically.
  Repeat as often as needed.
- **R5.3 Three of a kind:** if exactly 3 tokens are the same species, the active player *may*
  wipe those 3. This is allowed at most once per turn.
- **Wipe procedure:** set the wiped tokens aside, draw replacements one at a time in slot
  order, and only then put the wiped tokens back into the bag. A wipe can therefore never redraw
  the tokens it just removed.

## Nature tokens

**R6.** You earn a nature token when you place a wildlife token on a keystone tile. Before
taking your tile and token, you may spend nature tokens to:

- **R6a:** take any one tile and any one token from *different* slots, instead of a pair.
- **R6b:** wipe any tokens you choose and replace them, using the wipe procedure from R5.

Each unspent nature token is worth 1 point at the end of the game.

## Placement

**R7. Tile:** the new tile must touch at least one edge of a tile already in your area, and can't
go on top of another tile. It can face any of 6 directions. Habitats don't have to match
(matching only matters for scoring). Placed tiles never move.

**R8. Token:**

- A token can go on any tile in your area that has no token yet and shows that species. That
  includes the tile you just placed.
- A tile holds at most one token, and placed tokens never move.
- You may choose not to place the token. If no tile can take it, you can't place it. Either
  way, it goes back into the bag.

## Scoring

**R9. Habitat corridors:** a corridor is a group of tiles connected through edges that show the
same habitat on both sides. For each habitat, score 1 point per tile in your largest corridor of
that habitat. A dual tile can be part of two corridors, one per habitat.

- **R9.1 Majority, 2 players:** the player with the larger corridor scores +2. On a tie, each
  scores +1.
- **R9.2 Majority, 3–4 players:**
  - The single largest corridor scores +3, and the second largest +1.
  - If two players tie for largest, each scores +2. If three or four tie, each scores +1.
  - In both tie cases, nobody scores for second place.
- Nobody scores a majority bonus for a corridor of size 0.

**R10–R14. Wildlife (scoring cards "A"):**

| ID  | Species | Scores | Points |
|-----|---------|--------|--------|
| R10 | Bear | Pairs: groups of exactly 2 bears with no other bear touching them | 1/2/3/4 pairs → 4/11/19/27 |
| R11 | Elk | Straight lines of elk. Each elk counts in only one line | per line of 1/2/3/4 → 2/5/9/13 |
| R12 | Salmon | Runs: a group where every salmon touches at most 2 others, with no other salmon attached | per run of 1/2/3/4/5/6/7+ → 2/4/7/11/15/20/26 |
| R13 | Hawk | Hawks that touch no other hawk | 1–8+ such hawks → 2/5/8/11/14/18/22/26 |
| R14 | Fox | For each fox, the number of different species next to it (foxes count) | 1 point per species, up to 5 |

**R15. Nature tokens:** 1 point each.

**R16. Winner:** the highest total wins. On a tie, the player with more nature tokens wins. If
still tied, they share the win.

## Scoring-card variants

- **The reference:** only the "A" cards, hard-coded, with no choice per game.
- **The draft rulebook:** "A", "B" and "C" cards for each species, plus Family and Intermediate
  variant cards. One card per species is drawn at random each game. B and C point tables only
  appear in the card artwork.
- **Our engine:** A only. `GameConfig.cards` stores a card per species, so other cards can be
  added later without changing the data format.

## Open questions

Each one shows the **provisional** decision currently implemented. Changing any of them is a
small change plus a test update.

1. **Draft example vs printed cards:** the draft's worked example scores 2 bear pairs as 12 and
   4 hawks as 12, which contradicts the printed A cards and the reference (11 and 11).
   **Provisional:** printed card tables.
2. **Bear A, more than 4 pairs:** the card stops at 4, and the reference has a bug here.
   **Provisional:** 5 or more pairs still score 27.
3. **Elk A, lines longer than 4:** the card stops at 4.
   **Provisional:** long lines are split, choosing the split and the assignment of shared elk
   that score the most (e.g. 5 in a row = 4 + 1 = 15).
4. **Salmon A, a group with a branch** (one salmon touching 3 or more others): the rulebook says a
   run may not have other salmon attached; the reference scores the pieces left after removing
   the crowded salmon. **Provisional:** the whole group scores 0.
5. **Three-of-a-kind wipe order:** the reference returns tokens to the bag before drawing.
   **Provisional:** the rulebook's set-aside-then-return order (R5).
6. **Declining a token:** the reference only allows it when no tile can take the token, and
   removes the token from the game. **Provisional:** the rulebook's rule (R8): you may always
   decline, and the token goes back into the bag.
7. **Several nature tokens per turn:** the draft says "spend one". **Provisional:** any number of
   R6b wipes per turn, plus at most one R6a pick, since it is the turn's take.
8. **Three-of-a-kind wipe after spending a nature token:** **Provisional:** not allowed. R5.3 must
   come before any nature token is spent that turn (matches the reference).
9. **Endless four of a kind:** **Provisional:** R5.2 stops repeating if the bag holds no other
   species.
10. **First player:** **Provisional:** random, from the game seed.
11. **3–4 players, tie for second place:** the rulebook doesn't say. **Provisional:** +1 to each
    player tied for second.
12. **Map size:** the reference limits each area to 21×21. **Provisional:** no limit.
13. **Final rules:** our only rulebook is a draft from 2020-09-13. The published rules may settle
    or change several of the points above.
