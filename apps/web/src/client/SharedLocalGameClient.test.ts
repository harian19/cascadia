import { describe, expect, it } from 'vitest';
import { createGame } from '@cascadia/core';
import { createRandomBot } from '@cascadia/core/testing';
import type { GameEvent } from '@cascadia/core';
import { SharedLocalGameClient } from './SharedLocalGameClient.ts';
import type { SharedStore } from './SharedLocalGameClient.ts';

/** One saved value shared by several "tabs". Like the browser's storage event, a write
 *  notifies every other tab but not the one that wrote. */
function sharedValue() {
  let value: string | null = null;
  const tabs = new Set<{ notify: () => void }>();
  return {
    tab(): SharedStore {
      const self = { notify: () => {} };
      return {
        read: () => value,
        write(v) {
          value = v;
          for (const t of tabs) if (t !== self) t.notify();
        },
        onExternalChange(cb) {
          self.notify = cb;
          tabs.add(self);
          return () => tabs.delete(self);
        },
      };
    },
    get raw() {
      return value;
    },
  };
}

const create = (seed: string) => () => createGame(seed, 2);

describe('SharedLocalGameClient', () => {
  it('starts the game once and opens the same game in another tab', () => {
    const shared = sharedValue();
    const a = new SharedLocalGameClient(shared.tab(), 0, create('same'));
    const b = new SharedLocalGameClient(shared.tab(), 1, () => {
      throw new Error('should load the saved game, not create one');
    });
    expect(b.getState()).toEqual(a.getState());
    expect(b.version).toBe(0);
  });

  it('keeps two seat tabs in sync through a full game, passing events along', async () => {
    const shared = sharedValue();
    const tabs = [0, 1].map((seat) => new SharedLocalGameClient(shared.tab(), seat, create('sync')));
    const seen: GameEvent[][] = [[], []];
    tabs.forEach((t, i) => t.subscribe((_s, events) => seen[i]!.push(...events)));
    const bot = createRandomBot('sync');

    let steps = 0;
    while (tabs[0]!.getState().status === 'playing') {
      const mover = tabs[tabs[0]!.getState().currentPlayer]!;
      const result = await mover.submit(bot.nextMove(mover.getState()));
      expect(result.ok).toBe(true);
      expect(tabs[1]!.getState()).toEqual(tabs[0]!.getState());
      if (++steps > 500) throw new Error('game did not finish');
    }
    expect(tabs[0]!.version).toBe(steps);
    expect(tabs[1]!.version).toBe(steps);
    expect(seen[0]).toEqual(seen[1]);
    expect(seen[1]!.at(-1)).toEqual({ type: 'gameFinished' });
  });

  it("refuses a move for another player's seat", async () => {
    const shared = sharedValue();
    const state = createGame('seat', 2);
    const other = (state.currentPlayer + 1) % 2;
    const tab = new SharedLocalGameClient(shared.tab(), other, () => state);
    const bot = createRandomBot('seat');
    const move = { ...bot.nextMove(tab.getState()), by: state.currentPlayer };
    const result = await tab.submit(move);
    expect(result.ok ? 'ok' : result.error.code).toBe('NOT_YOUR_TURN');
    expect(tab.version).toBe(0);
  });

  it('refuses a move made from an out-of-date view and loads the newer state', async () => {
    const shared = sharedValue();
    // Neither tab is subscribed, so neither hears about the other's write.
    const a = new SharedLocalGameClient(shared.tab(), 'all', create('stale'));
    const b = new SharedLocalGameClient(shared.tab(), 'all', create('stale'));
    const bot = createRandomBot('stale');
    const move = bot.nextMove(a.getState());
    expect((await a.submit(move)).ok).toBe(true);

    const before = b.getState();
    const result = await b.submit(move);
    expect(result.ok ? 'ok' : result.error.code).toBe('STALE');
    expect(b.version).toBe(1);
    expect(b.getState()).not.toBe(before);
    expect(b.getState()).toEqual(a.getState());
  });

  it('catches up on changes made while it was not subscribed', async () => {
    const shared = sharedValue();
    const a = new SharedLocalGameClient(shared.tab(), 'all', create('catch-up'));
    const b = new SharedLocalGameClient(shared.tab(), 'all', create('catch-up'));
    const bot = createRandomBot('catch-up');
    await a.submit(bot.nextMove(a.getState()));

    let notified = 0;
    b.subscribe(() => notified++);
    expect(notified).toBe(1);
    expect(b.getState()).toEqual(a.getState());
  });

  it('starts a new game when the saved value is missing or unreadable', () => {
    const shared = sharedValue();
    const tab = shared.tab();
    tab.write('not json');
    const client = new SharedLocalGameClient(tab, 'all', create('fresh'));
    expect(client.version).toBe(0);
    expect(JSON.parse(shared.raw!).version).toBe(0);
  });
});
