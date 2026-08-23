export type GameMode = 'intro' | 'running' | 'bonus' | 'won' | 'lost';
export type FailureReason = 'obstacle' | 'fall' | 'missing-burger' | null;
export type FoodKind = 'burger' | 'bun' | 'luosifen' | 'cucumber' | 'tomato';
export type FoodEffect = 'fat' | 'slim';
export type GasColor = 'black' | 'green';

export interface CollectibleState {
  progress: number;
  kind: FoodKind;
  effect: FoodEffect;
  collected: boolean;
}

export interface FoodDefinition {
  progress: number;
  kind: FoodKind;
  effect: FoodEffect;
}

export interface GameSnapshot {
  mode: GameMode;
  progress: number;
  y: number;
  velocityY: number;
  fuel: number;
  bodyMass: number;
  gasColor: GasColor;
  score: number;
  flying: boolean;
  bonusStep: number;
  targetMultiplier: number;
  fallDepth: number;
  failureReason: FailureReason;
}

export const TRACK_END = 116;
export const GROUND_Y = 0.32;

export const trackSegments: ReadonlyArray<readonly [number, number]> = [
  [0, 15],
  [18, 32],
  [35, 49],
  [52, 68],
  [71, 87],
  [90, 119],
];

export const obstacles = [10.5, 27, 44, 63, 82, 103] as const;
export const foodItems: ReadonlyArray<FoodDefinition> = [
  { progress: 3.5, kind: 'burger', effect: 'fat' },
  { progress: 6, kind: 'tomato', effect: 'slim' },
  { progress: 21.5, kind: 'bun', effect: 'fat' },
  { progress: 23.5, kind: 'cucumber', effect: 'slim' },
  { progress: 37.5, kind: 'luosifen', effect: 'fat' },
  { progress: 40, kind: 'tomato', effect: 'slim' },
  { progress: 55, kind: 'burger', effect: 'fat' },
  { progress: 58.5, kind: 'cucumber', effect: 'slim' },
  { progress: 74, kind: 'bun', effect: 'fat' },
  { progress: 77.5, kind: 'tomato', effect: 'slim' },
  { progress: 93, kind: 'luosifen', effect: 'fat' },
  { progress: 96, kind: 'cucumber', effect: 'slim' },
  { progress: 98.5, kind: 'burger', effect: 'fat' },
  { progress: 108, kind: 'tomato', effect: 'slim' },
  { progress: 112, kind: 'bun', effect: 'fat' },
];

export class GameSimulation {
  snapshot: GameSnapshot = this.freshSnapshot();
  collectibles: CollectibleState[] = [];
  inputHeld = false;
  private previousProgress = 0;
  private bonusClock = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.snapshot = this.freshSnapshot();
    this.collectibles = foodItems.map((food) => ({ ...food, collected: false }));
    this.previousProgress = 0;
    this.bonusClock = 0;
    this.inputHeld = false;
  }

  start(): void {
    if (this.snapshot.mode === 'intro') this.snapshot.mode = 'running';
  }

  setInput(held: boolean): void {
    this.inputHeld = held;
  }

  update(delta: number): { collected: boolean; collectedEffect: FoodEffect | null; tookOff: boolean; landed: boolean; bonusAdvanced: boolean; slimmed: boolean } {
    const event = { collected: false, collectedEffect: null as FoodEffect | null, tookOff: false, landed: false, bonusAdvanced: false, slimmed: false };
    const state = this.snapshot;

    if (state.mode === 'bonus') {
      this.updateBonus(delta, event);
      return event;
    }
    if (state.mode !== 'running') return event;

    this.previousProgress = state.progress;
    state.progress += delta * 6.6;
    const onRoad = this.isRoadAt(state.progress);
    const wasGrounded = state.y <= GROUND_Y + 0.02 && this.isRoadAt(this.previousProgress);
    const wantsFlight = this.inputHeld && state.fuel > 0.02;
    const wasFlying = state.flying;
    state.flying = wantsFlight;

    if (wantsFlight) {
      const energyTierBefore = Math.ceil(state.fuel);
      state.fuel = Math.max(0, state.fuel - delta * 0.42);
      state.bodyMass = Math.max(0.45, state.bodyMass - delta * 0.14);
      state.velocityY = Math.min(6.2, state.velocityY + delta * 23);
      if (!wasFlying && wasGrounded && state.velocityY > 0.15) {
        state.fuel = Math.max(0, state.fuel - 0.78);
        state.bodyMass = Math.max(0.45, state.bodyMass - 0.55);
        event.tookOff = true;
        event.slimmed = true;
      } else if (Math.ceil(state.fuel) < energyTierBefore) {
        event.slimmed = true;
      }
    } else {
      state.velocityY -= delta * 17.5;
    }

    state.y += state.velocityY * delta;
    state.y = Math.min(state.y, 4.45);
    if (state.y >= 4.45 && state.velocityY > 0) state.velocityY = 0;

    if (onRoad && state.y <= GROUND_Y) {
      if (!wasGrounded) event.landed = true;
      state.y = GROUND_Y;
      state.velocityY = 0;
    }

    for (const burger of this.collectibles) {
      if (!burger.collected && Math.abs(state.progress - burger.progress) < 0.62 && state.y < 3.55) {
        burger.collected = true;
        state.fuel = Math.min(20, state.fuel + 1);
        if (burger.effect === 'fat') {
          state.bodyMass = Math.min(10, state.bodyMass + 0.75);
          state.gasColor = 'black';
        } else {
          state.bodyMass = Math.max(0.45, state.bodyMass - 0.55);
          state.gasColor = 'green';
        }
        state.score += 1;
        event.collected = true;
        event.collectedEffect = burger.effect;
      }
    }

    for (let obstacleIndex = 0; obstacleIndex < obstacles.length; obstacleIndex++) {
      const obstacle = obstacles[obstacleIndex];
      const crossed = this.previousProgress < obstacle + 0.75 && state.progress >= obstacle - 0.75;
      if (crossed) {
        const previousObstacle = obstacleIndex === 0 ? 0 : obstacles[obstacleIndex - 1];
        const missedBurger = this.collectibles.some(
          (burger) => burger.progress > previousObstacle && burger.progress < obstacle && !burger.collected,
        );
        if (missedBurger) {
          state.mode = 'lost';
          state.failureReason = 'missing-burger';
          state.flying = false;
          return event;
        }
        if (state.y < 2.1) {
          state.mode = 'lost';
          state.failureReason = 'obstacle';
          state.flying = false;
          return event;
        }
      }
    }

    if (!onRoad && state.y < -2.5) {
      state.mode = 'lost';
      state.failureReason = 'fall';
      state.flying = false;
      state.fallDepth = state.y;
      return event;
    }

    if (state.progress >= TRACK_END) {
      state.mode = 'bonus';
      state.flying = true;
      state.targetMultiplier = Math.max(2, Math.min(8, 1 + Math.floor(state.fuel + state.score * 0.12)));
      state.bonusStep = 1;
      state.y = GROUND_Y + 1.15;
      state.velocityY = 0;
      this.bonusClock = 0;
    }
    return event;
  }

  private updateBonus(delta: number, event: { bonusAdvanced: boolean }): void {
    const state = this.snapshot;
    this.bonusClock += delta;
    const stepDuration = 0.48;
    const phase = Math.min(1, this.bonusClock / stepDuration);
    const fromStep = state.bonusStep;
    state.progress = TRACK_END + (fromStep - 1 + phase) * 3.3;
    state.y = GROUND_Y + (fromStep - 1 + phase) * 1.15;
    state.fuel = Math.max(0, state.fuel - delta * 0.45);

    if (this.bonusClock >= stepDuration) {
      this.bonusClock -= stepDuration;
      if (state.bonusStep < state.targetMultiplier) {
        state.bonusStep += 1;
        event.bonusAdvanced = true;
      } else {
        state.progress = TRACK_END + (state.targetMultiplier - 1) * 3.3;
        state.y = GROUND_Y + state.targetMultiplier * 1.15;
        state.mode = 'won';
        state.flying = false;
      }
    }
  }

  private isRoadAt(progress: number): boolean {
    return trackSegments.some(([start, end]) => progress >= start && progress <= end);
  }

  private freshSnapshot(): GameSnapshot {
    return {
      mode: 'intro',
      progress: 0,
      y: GROUND_Y,
      velocityY: 0,
      fuel: 0,
      bodyMass: 2.2,
      gasColor: 'black',
      score: 0,
      flying: false,
      bonusStep: 1,
      targetMultiplier: 1,
      fallDepth: 0,
      failureReason: null,
    };
  }
}
