import { NOISE } from '../../config';
import type { NoiseEvent, NoiseSource } from '../../ai/types';

export class NoiseSystem {
  private events: NoiseEvent[] = [];
  private nextId = 1;

  emit(
    x: number,
    y: number,
    radiusTiles: number,
    strength: number,
    source: NoiseSource,
    now: number,
  ): NoiseEvent {
    const event: NoiseEvent = {
      id: this.nextId,
      x,
      y,
      radius: radiusTiles,
      strength,
      time: now,
      source,
    };
    this.nextId += 1;
    this.events.push(event);
    this.prune(now);
    return event;
  }

  active(now: number): NoiseEvent[] {
    this.prune(now);
    return this.events;
  }

  all(now: number): NoiseEvent[] {
    return this.active(now);
  }

  private prune(now: number): void {
    this.events = this.events.filter((event) => now - event.time <= NOISE.lifetimeSeconds);
  }

  clear(): void {
    this.events = [];
  }
}
