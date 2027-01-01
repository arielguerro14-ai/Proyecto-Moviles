export type GForceState = 'normal' | 'near_zero' | 'impact';

export class GForce {
  static readonly NEAR_ZERO_G = 0.05;
  static readonly DEFAULT_THRESHOLD_G = 2.5;

  readonly value: number;

  private constructor(value: number) {
    this.value = value;
  }

  static fromAxes(x: number, y: number, z: number): GForce {
    if (![x, y, z].every(Number.isFinite)) {
      throw new RangeError('Las lecturas del acelerómetro deben ser números finitos.');
    }

    return GForce.fromMagnitude(Math.hypot(x, y, z));
  }

  static fromMagnitude(value: number): GForce {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError('La magnitud debe ser finita y mayor o igual a cero.');
    }

    return new GForce(value);
  }

  classify(thresholdG = GForce.DEFAULT_THRESHOLD_G): GForceState {
    if (!Number.isFinite(thresholdG) || thresholdG <= GForce.NEAR_ZERO_G) {
      throw new RangeError('El umbral de impacto debe superar 0.05 g.');
    }

    if (this.value >= thresholdG) return 'impact';
    if (this.value <= GForce.NEAR_ZERO_G) return 'near_zero';

    // El acelerómetro bruto incluye la gravedad: en reposo suele medir 1 g.
    // Una magnitud cercana a cero no demuestra que el teléfono esté en reposo.
    return 'normal';
  }
}
