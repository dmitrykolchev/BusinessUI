import { Project, TimeDisplayMode, TimeRoundingMode, UserCustomization } from '../types';

/** Allowed accounting quanta in minutes (canonical set). */
export const TIME_QUANTUM_OPTIONS: number[] = [1, 3, 5, 6, 10, 12, 15, 20, 30, 60];

export interface TimePolicy {
  quantumMin: number;
  rounding: TimeRoundingMode;
}

/**
 * Renders a logged value under the display mode. Values are quantum multiples, so the
 * decimal form needs at most two digits; the hh:mm form keeps whole minutes exact.
 */
export function formatTimeValue(hours: number, mode: TimeDisplayMode): string {
  if (mode === 'decimal') {
    return String(Math.round((Number(hours) || 0) * 100) / 100);
  }
  const totalMinutes = Math.round((Number(hours) || 0) * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

/** Defaults: 15-minute quantum, rounded up. */
export const DEFAULT_TIME_POLICY: TimePolicy = { quantumMin: 15, rounding: 'up' };

function clampQuantum(quantumMin: number): number {
  if (TIME_QUANTUM_OPTIONS.includes(quantumMin)) return quantumMin;
  // nearest allowed quantum keeps the policy usable for legacy/foreign data
  return TIME_QUANTUM_OPTIONS.reduce(
    (best, q) => (Math.abs(q - quantumMin) < Math.abs(best - quantumMin) ? q : best),
    TIME_QUANTUM_OPTIONS[0]
  );
}

/**
 * Rounds elapsed hours to the accounting quantum. `up` always ceils; `down` floors
 * but never below one quantum — a logged entry is never zeroed. Result is snapped to
 * 6 decimals to keep float noise out of money math.
 */
export function roundToQuantum(hours: number, quantumMin: number, rounding: TimeRoundingMode): number {
  const quantumHours = clampQuantum(quantumMin) / 60;
  if (hours <= 0) return quantumHours;
  const units = hours / quantumHours;
  // float noise from a value that is already a quantum multiple (0.333333 / 0.1666667 =
  // 1.999998, 2.000004 for ceil): snap units before floor/ceil so a double quantization
  // never loses or adds a quantum. The epsilon covers the 6-decimal snap (≈2e-6) and is
  // well under a sub-second of real time
  const eps = 1e-5;
  const rounded = rounding === 'up' ? Math.ceil(units - eps) : Math.max(1, Math.floor(units + eps));
  return Math.round(rounded * quantumHours * 1e6) / 1e6;
}

/**
 * Resolves the accounting policy for a time entry: project fields win, user
 * customization is the fallback (tracking outside a project, projects without their
 * own policy).
 */
export function resolveTimePolicy(
  project: Project | undefined,
  customization: Pick<UserCustomization, 'timeQuantumMin' | 'timeRoundingMode'>
): TimePolicy {
  if (project && project.timeQuantumMin && project.timeRoundingMode) {
    return {
      quantumMin: clampQuantum(project.timeQuantumMin),
      rounding: project.timeRoundingMode,
    };
  }
  return {
    quantumMin: clampQuantum(customization.timeQuantumMin),
    rounding: customization.timeRoundingMode,
  };
}
