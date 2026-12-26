// Fork (FORK.md 3.21): what other people see of a shared profile.
import { describe, expect, it } from 'vitest';
import { sanitizeSharedProfileProgress } from '@/server/utils/progressProjection';
const stored = {
  level: 20,
  taskCompletions: {
    done: { complete: true, active: false, timestamp: 1 },
    failed: { complete: true, failed: true, timestamp: 2 },
    accepted: { active: true, timestamp: 3 },
    pending: { complete: false, active: true, timestamp: 4 },
  },
  achievements: { '6512ea46f7a078264a4376e4': { complete: true, timestamp: 5 } },
  lastApiUpdate: {
    id: 'u1',
    at: 6,
    source: 'api',
    tasks: [
      { id: 'done', state: 'completed' },
      { id: 'accepted', state: 'active' },
    ],
  },
};
describe('shared profile projection', () => {
  it.each([false, undefined])('hides acceptance and achievements (owner %j)', (owner) => {
    const result = sanitizeSharedProfileProgress(stored, {
      includeDisplayName: false,
      includeOwnerFields: owner,
    })!;
    expect(result.taskCompletions).toEqual({
      done: { complete: true, timestamp: 1 },
      failed: { complete: true, failed: true, timestamp: 2 },
    });
    expect(result).not.toHaveProperty('achievements');
    expect(result.lastApiUpdate?.tasks).toEqual([{ id: 'done', state: 'completed' }]);
    expect(JSON.stringify(result)).not.toContain('accepted');
  });
  it('keeps everything for the owner', () => {
    const result = sanitizeSharedProfileProgress(stored, {
      includeDisplayName: false,
      includeOwnerFields: true,
    })!;
    expect(result.taskCompletions?.accepted).toEqual({ active: true, timestamp: 3 });
    expect(result.achievements).toHaveProperty('6512ea46f7a078264a4376e4');
    expect(result.lastApiUpdate?.tasks).toHaveLength(2);
  });
});
