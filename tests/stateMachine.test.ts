import { describe, expect, it } from 'vitest';
import { DIFFICULTY_TUNING } from '../src/config';
import { decideState, type StateDecisionInput } from '../src/ai/stateMachine';

const tuning = DIFFICULTY_TUNING.normal;

function input(overrides: Partial<StateDecisionInput> = {}): StateDecisionInput {
  return {
    state: 'PATROL',
    canSeePlayer: false,
    secondsSinceSeen: null,
    heardNewNoise: false,
    patrolSeconds: 0,
    investigationComplete: false,
    searchAttempts: 0,
    searchExhausted: false,
    ambushExpired: false,
    probabilityPeak: 0,
    keysRemaining: 3,
    tuning,
    ...overrides,
  };
}

describe('monster state transitions', () => {
  it('PATROL -> CHASE on vision', () => {
    const decision = decideState(input({ canSeePlayer: true }));
    expect(decision.state).toBe('CHASE');
    expect(decision.changed).toBe(true);
  });

  it('PATROL -> INVESTIGATE on a new noise', () => {
    const decision = decideState(input({ heardNewNoise: true }));
    expect(decision.state).toBe('INVESTIGATE');
    expect(decision.changed).toBe(true);
  });

  it('PATROL stays put without evidence', () => {
    const decision = decideState(input({ patrolSeconds: 3 }));
    expect(decision.state).toBe('PATROL');
    expect(decision.changed).toBe(false);
  });

  it('PATROL -> AMBUSH after a long quiet patrol when keys remain', () => {
    const decision = decideState(
      input({ patrolSeconds: tuning.patrolToAmbushSeconds + 1, keysRemaining: 2 }),
    );
    expect(decision.state).toBe('AMBUSH');
  });

  it('PATROL does not ambush when no keys remain', () => {
    const decision = decideState(
      input({ patrolSeconds: tuning.patrolToAmbushSeconds + 1, keysRemaining: 0 }),
    );
    expect(decision.state).toBe('PATROL');
  });

  it('CHASE stays in CHASE during the grace period', () => {
    const decision = decideState(
      input({ state: 'CHASE', secondsSinceSeen: tuning.loseSightSeconds - 0.3 }),
    );
    expect(decision.state).toBe('CHASE');
    expect(decision.changed).toBe(false);
  });

  it('CHASE -> SEARCH after losing sight for long enough', () => {
    const decision = decideState(
      input({ state: 'CHASE', secondsSinceSeen: tuning.loseSightSeconds + 1 }),
    );
    expect(decision.state).toBe('SEARCH');
  });

  it('vision wins over a noise while chasing', () => {
    const decision = decideState(
      input({ state: 'CHASE', canSeePlayer: true, heardNewNoise: true }),
    );
    expect(decision.state).toBe('CHASE');
  });

  it('INVESTIGATE -> SEARCH when the probability map is warm', () => {
    const decision = decideState(
      input({
        state: 'INVESTIGATE',
        investigationComplete: true,
        probabilityPeak: tuning.searchProbThreshold + 0.1,
      }),
    );
    expect(decision.state).toBe('SEARCH');
  });

  it('INVESTIGATE -> PATROL when nothing was found', () => {
    const decision = decideState(
      input({
        state: 'INVESTIGATE',
        investigationComplete: true,
        probabilityPeak: 0.01,
      }),
    );
    expect(decision.state).toBe('PATROL');
  });

  it('SEARCH -> AMBUSH when exhausted and keys remain', () => {
    const decision = decideState(
      input({ state: 'SEARCH', searchExhausted: true, keysRemaining: 1 }),
    );
    expect(decision.state).toBe('AMBUSH');
  });

  it('SEARCH -> PATROL when exhausted and no keys remain', () => {
    const decision = decideState(
      input({ state: 'SEARCH', searchExhausted: true, keysRemaining: 0 }),
    );
    expect(decision.state).toBe('PATROL');
  });

  it('SEARCH -> AMBUSH after reaching the target limit', () => {
    const decision = decideState(
      input({
        state: 'SEARCH',
        searchAttempts: tuning.maxSearchTargets,
        keysRemaining: 2,
      }),
    );
    expect(decision.state).toBe('AMBUSH');
  });

  it('AMBUSH -> CHASE when the player appears', () => {
    const decision = decideState(input({ state: 'AMBUSH', canSeePlayer: true }));
    expect(decision.state).toBe('CHASE');
  });

  it('AMBUSH -> SEARCH when the timer expires with a warm map', () => {
    const decision = decideState(
      input({
        state: 'AMBUSH',
        ambushExpired: true,
        probabilityPeak: tuning.ambushReturnProbThreshold + 0.2,
      }),
    );
    expect(decision.state).toBe('SEARCH');
  });

  it('AMBUSH -> PATROL when the timer expires with a cold map', () => {
    const decision = decideState(
      input({ state: 'AMBUSH', ambushExpired: true, probabilityPeak: 0.01 }),
    );
    expect(decision.state).toBe('PATROL');
  });

  it('a noise interrupts SEARCH', () => {
    const decision = decideState(input({ state: 'SEARCH', heardNewNoise: true }));
    expect(decision.state).toBe('INVESTIGATE');
  });
});
