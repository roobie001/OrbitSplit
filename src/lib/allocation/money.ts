/**
 * Deterministic integer-stroop money arithmetic for Stellar (7 decimal places).
 * Never uses floating-point arithmetic for monetary calculations.
 */

export const STROOPS_PER_UNIT = 10_000_000n;
export const STELLAR_DECIMALS = 7;
/** 100.0000% represented in parts-per-million (0.0001% precision). */
export const PERCENT_SCALE_PPM = 1_000_000n;
export const PPM_PER_PERCENT = 10_000n;

const DECIMAL_REGEX = /^\d+(?:\.\d+)?$/;

export function parseDecimalToStroops(raw: string | number): bigint {
  const value = (typeof raw === "number" ? raw.toString() : raw).trim();
  if (!value) {
    throw new Error("Amount is required.");
  }
  if (value.startsWith("-")) {
    throw new Error("Amount cannot be negative.");
  }
  if (!DECIMAL_REGEX.test(value)) {
    throw new Error(`Invalid decimal amount: "${value}".`);
  }

  const [wholePart, fracPart = ""] = value.split(".");
  if (fracPart.length > STELLAR_DECIMALS) {
    throw new Error(
      `Amount "${value}" exceeds Stellar's ${STELLAR_DECIMALS}-decimal precision.`
    );
  }

  const paddedFrac = fracPart.padEnd(STELLAR_DECIMALS, "0");
  const whole = BigInt(wholePart) * STROOPS_PER_UNIT;
  const frac = BigInt(paddedFrac || "0");
  return whole + frac;
}

export function formatStroops(
  stroops: bigint,
  options?: { trimTrailingZeros?: boolean; minDecimals?: number }
): string {
  const negative = stroops < 0n;
  const abs = negative ? -stroops : stroops;
  const whole = abs / STROOPS_PER_UNIT;
  const frac = (abs % STROOPS_PER_UNIT).toString().padStart(STELLAR_DECIMALS, "0");

  const trim = options?.trimTrailingZeros ?? true;
  const minDecimals = options?.minDecimals ?? 2;

  let fracDisplay = frac;
  if (trim) {
    fracDisplay = frac.replace(/0+$/, "");
    if (fracDisplay.length < minDecimals) {
      fracDisplay = frac.slice(0, minDecimals);
    }
  }

  const sign = negative ? "-" : "";
  return fracDisplay.length > 0 ? `${sign}${whole}.${fracDisplay}` : `${sign}${whole}`;
}

/**
 * Parses a percentage value (0..100, up to 4 decimals) into integer parts-per-million.
 * Example: "30" -> 300_000n, "33.33" -> 333_300n, "0.0001" -> 1n.
 */
export function parsePercentageToPpm(raw: string | number): bigint {
  const value = (typeof raw === "number" ? raw.toString() : raw).trim();
  if (!value) {
    throw new Error("Percentage is required.");
  }
  if (value.startsWith("-")) {
    throw new Error("Percentage cannot be negative.");
  }
  if (!DECIMAL_REGEX.test(value)) {
    throw new Error(`Invalid percentage value: "${value}".`);
  }

  const [wholePart, fracPart = ""] = value.split(".");
  if (fracPart.length > 4) {
    throw new Error(`Percentage "${value}%" supports up to 4 decimal places.`);
  }

  const paddedFrac = fracPart.padEnd(4, "0");
  const ppm = BigInt(wholePart) * PPM_PER_PERCENT + BigInt(paddedFrac || "0");
  if (ppm > PERCENT_SCALE_PPM) {
    throw new Error(`Percentage "${value}%" cannot exceed 100%.`);
  }
  return ppm;
}

export function formatPpmAsPercent(ppm: bigint): string {
  const whole = ppm / PPM_PER_PERCENT;
  const frac = (ppm % PPM_PER_PERCENT).toString().padStart(4, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
}

/**
 * Distributes `totalStroops` across weights (`ppmValues`) using deterministic
 * largest-remainder (Hamilton) allocation so the sum of outputs equals `totalStroops` exactly.
 * Ties are broken deterministically by original array index ascending.
 */
export function allocateByPercentagePpm(
  totalStroops: bigint,
  ppmValues: bigint[]
): bigint[] {
  if (totalStroops <= 0n) {
    throw new Error("Total amount must be greater than zero.");
  }
  const sumPpm = ppmValues.reduce((acc, v) => acc + v, 0n);
  if (sumPpm !== PERCENT_SCALE_PPM) {
    throw new Error(
      `Percentage allocations must sum to exactly 100% (got ${formatPpmAsPercent(sumPpm)}%).`
    );
  }

  const floors: bigint[] = [];
  const remainders: { index: number; rem: bigint }[] = [];
  let allocatedSum = 0n;

  for (let i = 0; i < ppmValues.length; i++) {
    const numerator = totalStroops * ppmValues[i];
    const floor = numerator / PERCENT_SCALE_PPM;
    const rem = numerator % PERCENT_SCALE_PPM;
    floors.push(floor);
    remainders.push({ index: i, rem });
    allocatedSum += floor;
  }

  const leftover = totalStroops - allocatedSum;
  remainders.sort((a, b) => {
    if (b.rem > a.rem) return 1;
    if (b.rem < a.rem) return -1;
    return a.index - b.index;
  });

  for (let k = 0n; k < leftover; k++) {
    const target = remainders[Number(k)];
    floors[target.index] += 1n;
  }

  return floors;
}
