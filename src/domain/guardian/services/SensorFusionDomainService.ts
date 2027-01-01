import type { SensorSuite } from '../entities/SensorSuite';

export interface FusionPolicy {
  readonly fallThresholdG: number;
  readonly inactivityMs: number;
}

export interface FusionResult {
  readonly possibleImpact: boolean;
  readonly possibleFall: boolean;
  readonly inactivityCheck: boolean;
  readonly lowBattery: boolean;
  readonly missingFallEvidence: boolean;
  readonly gForceHistory: readonly (number | null)[];
}

// Prototype thresholds for synthetic scenarios; validate on real devices
// before enabling any emergency response.
const BAROMETER_DROP_M = -1.1;
const ACOUSTIC_PEAK_DB = 86;
const DARK_LUX = 10;
const GRAVITY_TOLERANCE_G = 0.1;
const HISTORY_LIMIT = 38;
const MAX_SAMPLE_GAP_MS = 10_000;

export class SensorFusionDomainService {
  private history: (number | null)[] = [];
  private stillSince: number | null = null;
  private lastTimestamp: number | null = null;

  evaluate(sample: SensorSuite, policy: FusionPolicy): FusionResult {
    if (!Number.isFinite(policy.fallThresholdG) || policy.fallThresholdG <= 1 ||
        !Number.isFinite(policy.inactivityMs) || policy.inactivityMs <= 0) {
      throw new RangeError('Invalid sensor policy.');
    }
    if (this.lastTimestamp !== null && sample.timestampMs < this.lastTimestamp) {
      throw new RangeError('Sensor samples must be chronological.');
    }

    if (this.lastTimestamp !== null &&
        sample.timestampMs - this.lastTimestamp > MAX_SAMPLE_GAP_MS) {
      // A paused or stopped stream is not evidence of continuous inactivity.
      this.stillSince = null;
    }
    this.lastTimestamp = sample.timestampMs;
    this.history.push(sample.accelerometerG);
    if (this.history.length > HISTORY_LIMIT) this.history.shift();

    const possibleImpact = sample.accelerometerG !== null &&
      sample.accelerometerG >= policy.fallThresholdG;
    const horizontal = sample.posture === 'Horizontal (Caída)';
    const barometerDrop = sample.barometerDeltaM !== null &&
      sample.barometerDeltaM <= BAROMETER_DROP_M;
    // dBFS is relative to digital full scale; it cannot be compared to dB SPL.
    const comparableAudio = sample.microphoneScale === 'dB_SPL' ||
      (sample.source === 'simulated' && sample.microphoneScale === 'simulated');
    const acousticPeak = comparableAudio && sample.microphoneDb !== null &&
      sample.microphoneDb >= ACOUSTIC_PEAK_DB;

    const missingFallEvidence = sample.accelerometerG === null || sample.posture === null ||
      sample.barometerDeltaM === null || sample.microphoneDb === null ||
      !comparableAudio;

    const still = sample.accelerometerG !== null &&
      Math.abs(sample.accelerometerG - 1) <= GRAVITY_TOLERANCE_G &&
      (sample.posture === 'Reposo' || horizontal) &&
      sample.ambientLightLux !== null && sample.ambientLightLux <= DARK_LUX &&
      sample.proximity === 'En bolsillo / mesa';

    if (!still) this.stillSince = null;
    else if (this.stillSince === null) this.stillSince = sample.timestampMs;

    return {
      possibleImpact,
      possibleFall: possibleImpact && horizontal && barometerDrop && acousticPeak,
      inactivityCheck: this.stillSince !== null &&
        sample.timestampMs - this.stillSince >= policy.inactivityMs,
      lowBattery: sample.batteryLevel !== null && sample.batteryLevel <= 20,
      missingFallEvidence,
      gForceHistory: [...this.history],
    };
  }

  resetInactivity(): void {
    this.stillSince = null;
  }
}
