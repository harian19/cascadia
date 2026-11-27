import { describe, expect, it } from 'vitest';
import { createRandomBot } from '@cascadia/core/testing';
import type { GameEvent } from '@cascadia/core';
import { LocalGameClient } from './LocalGameClient.ts';

describe('LocalGameClient', () => {
  it('plays a full game through the client and notifies subscribers', async () => {
    const client = LocalGameClient.create('client-test', 2);
    const bot = createRandomBot('client-test');
    const events: GameEvent[] = [];
    let notifications = 0;
    const unsubscribe = client.subscribe((_state, e) => {
      notifications++;
      events.push(...e);
    });

    let steps = 0;
    while (client.getState().status === 'playing') {
      const result = await client.submit(bot.nextMove(client.getState()));
      expect(result.ok).toBe(true);
      if (++steps > 500) throw new Error('game did not finish');
    }
    expect(notifications).toBe(steps);
    expect(events.at(-1)).toEqual({ type: 'gameFinished' });
    expect(client.getState().turnsTaken).toEqual([20, 20]);

    unsubscribe();
    const before = notifications;
    await client.submit({ type: 'overpopulationWipe', by: 0 });
    expect(notifications).toBe(before);
  });

  it('never exposes the secret fields and reports illegal moves without changing state', async () => {
    const client = LocalGameClient.create('secrets', 2);
    const state = client.getState();
    expect(state).not.toHaveProperty('rng');
    expect(state).not.toHaveProperty('tileStack');
    const other = (state.currentPlayer + 1) % 2;
    const result = await client.submit({ type: 'overpopulationWipe', by: other });
    expect(result.ok ? 'ok' : result.error.code).toBe('NOT_YOUR_TURN');
    expect(client.getState()).toBe(state);
  });
});
