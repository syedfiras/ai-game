import type { AiTuning } from '../config';
import type { MonsterState } from './types';

export interface StateDecisionInput {
  state: MonsterState;
  canSeePlayer: boolean;
  secondsSinceSeen: number | null;
  heardNewNoise: boolean;
  patrolSeconds: number;
  investigationComplete: boolean;
  searchAttempts: number;
  searchExhausted: boolean;
  ambushExpired: boolean;
  probabilityPeak: number;
  keysRemaining: number;
  tuning: AiTuning;
}

export interface StateDecision {
  state: MonsterState;
  reason: string;
  changed: boolean;
}

const same = (state: MonsterState, reason = ''): StateDecision => ({ state, reason, changed: false });

/**
 * Pure transition rules for the monster FSM.
 *
 * PATROL      -> CHASE on vision, INVESTIGATE on new sound, AMBUSH after a long quiet patrol
 * INVESTIGATE -> CHASE on vision, SEARCH if probability is high after looking, else PATROL
 * CHASE       -> SEARCH when sight has been lost for the difficulty's grace period
 * SEARCH      -> CHASE on vision, INVESTIGATE on sound, AMBUSH if keys remain, else PATROL
 * AMBUSH      -> CHASE on vision, INVESTIGATE on sound, SEARCH/PATROL when the timer expires
 */
export function decideState(input: StateDecisionInput): StateDecision {
  const { state, tuning } = input;

  if (input.canSeePlayer) {
    if (state === 'CHASE') return same('CHASE');
    return { state: 'CHASE', reason: 'Player in sight — chasing directly.', changed: true };
  }

  if (state === 'CHASE') {
    const lostFor = input.secondsSinceSeen ?? Infinity;
    if (lostFor >= tuning.loseSightSeconds) {
      return {
        state: 'SEARCH',
        reason: `Lost sight ${lostFor.toFixed(1)}s ago — searching around the last seen position.`,
        changed: true,
      };
    }
    return same('CHASE');
  }

  if (input.heardNewNoise) {
    return { state: 'INVESTIGATE', reason: 'Heard a new noise — moving to investigate.', changed: true };
  }

  switch (state) {
    case 'PATROL':
      if (input.keysRemaining > 0 && input.patrolSeconds >= tuning.patrolToAmbushSeconds) {
        return {
          state: 'AMBUSH',
          reason: 'Patrol found nothing for a while — camping a key or favourite hiding spot.',
          changed: true,
        };
      }
      return same('PATROL');

    case 'INVESTIGATE':
      if (input.investigationComplete) {
        if (input.probabilityPeak >= tuning.searchProbThreshold) {
          return {
            state: 'SEARCH',
            reason: `Nothing at the noise, but the probability map is still warm (${Math.round(
              input.probabilityPeak * 100,
            )}%). Starting a search.`,
            changed: true,
          };
        }
        return {
          state: 'PATROL',
          reason: 'Nothing at the noise and no strong lead — returning to patrol.',
          changed: true,
        };
      }
      return same('INVESTIGATE');

    case 'SEARCH':
      if (input.searchExhausted || input.searchAttempts >= tuning.maxSearchTargets) {
        if (input.keysRemaining > 0) {
          return {
            state: 'AMBUSH',
            reason: 'Search exhausted — waiting near a remaining key or a known hiding spot.',
            changed: true,
          };
        }
        return {
          state: 'PATROL',
          reason: 'Search exhausted and no keys remain — resuming patrol.',
          changed: true,
        };
      }
      return same('SEARCH');

    case 'AMBUSH':
      if (input.ambushExpired) {
        if (input.probabilityPeak >= tuning.ambushReturnProbThreshold) {
          return {
            state: 'SEARCH',
            reason: 'Ambush timed out, but the probability map suggests a search.',
            changed: true,
          };
        }
        return { state: 'PATROL', reason: 'Ambush timed out — resuming patrol.', changed: true };
      }
      return same('AMBUSH');

    default:
      return same(state);
  }
}
