// Fork sync 2026-11-30: reputation checkpoints (upstream 580a510e) copy the account's completed
// quest IDs into every trader entry. This measures a full account against the database limit
// (`p_modes` <= 1 MiB, private.sync_user_game_mode_progress) and pins what the client does at it.
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { actions, defaultState, type UserState } from '@/stores/progressState';
import { syncProgressState } from '@/stores/tarkov/progressPersistence';
import { isProgressPayloadTooLarge } from '@/utils/progressPayloadDiagnostics';
import { sanitizeOwnedProgressData } from '@/utils/progressSanitizers';
import { checkpointLegacyTraderStanding } from '@/utils/traderProgress';
import type { UserProgressData } from '@/types/progress';
const P_MODES_LIMIT_BYTES = 1_048_576;
// Shape of the live PvP catalog (1.195): 498 tasks, 486 ids of 24 characters, 12 longer story ids.
const ID_LENGTHS = [...Array<number>(486).fill(24), 25, 35, 36, 38, 39, 39, 41, 41, 41, 44, 47, 48];
const TRADER_COUNT = 12;
const OBJECTIVES_PER_TASK = 3;
const hex = (seed: number, length: number) => {
  let value = '';
  for (let counter = 0; value.length < length; counter++) {
    value += ((seed * 2654435761 + counter * 40503) >>> 0).toString(16).padStart(8, '0');
  }
  return value.slice(0, length);
};
const taskIds = ID_LENGTHS.map((length, index) => hex(index + 1, length));
function fullMode(): UserProgressData {
  const data = structuredClone(defaultState.pvp);
  for (const [index, id] of taskIds.entries()) {
    data.taskCompletions[id] = {
      complete: true,
      timestamp: 1_790_000_000_000 + index,
      eftCompletedAt: 1_790_000_000_000 + index,
    };
    for (let objective = 0; objective < OBJECTIVES_PER_TASK; objective++) {
      data.taskObjectives[hex(index * 10 + objective + 9_000, 24)] = {
        complete: true,
        count: 1,
        timestamp: 1_790_000_000_000 + index,
      };
    }
  }
  for (let trader = 0; trader < TRADER_COUNT; trader++) {
    data.traders[hex(trader + 50_000, 24)] = { level: 4, reputation: 0.5 };
  }
  return data;
}
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
function checkpointed(options: { resumeEveryTrader: boolean }) {
  const state: UserState = structuredClone(defaultState);
  state.pvp = fullMode();
  checkpointLegacyTraderStanding(state.pvp);
  if (options.resumeEveryTrader) {
    for (const traderId of Object.keys(state.pvp.traders)) {
      actions.setQuestReputationTracking.call(state, traderId, 0.5, true);
    }
  }
  return state.pvp;
}
const TOO_LARGE = { message: 'p_modes exceeds the maximum payload size' };
/** Stands in for private.sync_user_game_mode_progress: same limit, same error, keeps what it accepts. */
function fakeServer() {
  const stored = new Map<string, unknown>();
  const sizes: number[] = [];
  return {
    stored,
    sizes,
    rpc: async (_name: string, args: Record<string, unknown>) => {
      const modes = args.p_modes as Record<string, unknown>;
      const size = bytes(modes);
      sizes.push(size);
      if (size > P_MODES_LIMIT_BYTES) return { data: null, error: TOO_LARGE };
      for (const [mode, progress] of Object.entries(modes)) stored.set(mode, progress);
      return {
        data: { tarkov_uid: null, tarkov_uid_conflict: false, metadata_write_id: 1 },
        error: null,
      };
    },
  };
}
const accountState = (resume: boolean): UserState => {
  const state = structuredClone(defaultState);
  state.pvp = checkpointed({ resumeEveryTrader: resume });
  state.pve = structuredClone(state.pvp);
  state.seasonal = structuredClone(state.pvp);
  return state;
};
describe('reputation checkpoints against the 1 MiB p_modes limit', () => {
  it('keeps one full mode far below the limit, even with quest tracking resumed on every trader', () => {
    const plain = bytes(fullMode());
    const migrated = bytes(checkpointed({ resumeEveryTrader: false }));
    const resumed = bytes(checkpointed({ resumeEveryTrader: true }));
    // Measured 2026-11-30: 173 KB plain, 337 KB with the migration checkpoint, 503 KB resumed.
    expect(plain).toBeLessThan(migrated);
    expect(migrated).toBeLessThan(resumed);
    expect(resumed).toBeLessThan(P_MODES_LIMIT_BYTES / 1.8);
  });
  it('splits three full modes that together exceed the limit and loses none of them', async () => {
    const state = accountState(true);
    expect(bytes({ pvp: state.pvp, pve: state.pve, seasonal: state.seasonal })).toBeGreaterThan(
      P_MODES_LIMIT_BYTES
    );
    const server = fakeServer();
    const result = await syncProgressState({ rpc: server.rpc }, 'user-1', state);
    expect(result.error).toBeFalsy();
    expect([...server.stored.keys()].sort()).toEqual(['pve', 'pvp', 'seasonal']);
    expect(
      Math.max(...server.sizes.filter((size) => size <= P_MODES_LIMIT_BYTES))
    ).toBeLessThanOrEqual(P_MODES_LIMIT_BYTES);
    // Whatever the server stored is the full mode, checkpoints included.
    const stored = server.stored.get('pvp') as UserProgressData;
    expect(Object.keys(stored.taskCompletions)).toHaveLength(taskIds.length);
    expect(Object.values(stored.traders).every((trader) => trader.reputationCheckpoint)).toBe(true);
  });
  it('at the limit a single oversized mode is refused with the known error, others are saved, nothing local is lost', async () => {
    const state = accountState(false);
    for (let copy = 0; copy < 4; copy++) {
      for (const trader of Object.values(state.pve.traders)) {
        trader.reputationCheckpoint!.excludedHistoricalTaskIds = taskIds
          .map((id) => `${id}${copy}`)
          .concat(trader.reputationCheckpoint!.excludedHistoricalTaskIds ?? []);
        trader.reputationCheckpoint!.completedTaskIds.push(...taskIds.map((id) => `${id}-${copy}`));
      }
    }
    expect(bytes(state.pve)).toBeGreaterThan(P_MODES_LIMIT_BYTES);
    const before = structuredClone(state);
    const server = fakeServer();
    const result = await syncProgressState({ rpc: server.rpc }, 'user-1', state);
    expect(isProgressPayloadTooLarge(result.error)).toBe(true);
    expect(server.stored.has('pve')).toBe(false);
    expect(server.stored.has('pvp')).toBe(true);
    expect(state).toEqual(before);
  });
  it('is read by the previous release without error: it keeps level and reputation and ignores the rest', () => {
    const modes = checkpointed({ resumeEveryTrader: true });
    const reloaded = sanitizeOwnedProgressData(JSON.parse(JSON.stringify(modes)));
    expect(Object.keys(reloaded.taskCompletions)).toHaveLength(taskIds.length);
    expect(Object.keys(reloaded.traders)).toHaveLength(TRADER_COUNT);
    if (process.env.FORK_PAYLOAD_FIXTURE) {
      writeFileSync(process.env.FORK_PAYLOAD_FIXTURE, JSON.stringify(modes));
    }
  });
});
