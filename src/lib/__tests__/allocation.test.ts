import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import {
  calculateAllocationPlan,
  isValidStellarPublicKey,
} from "../allocation/engine";
import {
  allocateByPercentagePpm,
  formatStroops,
  parseDecimalToStroops,
  parsePercentageToPpm,
} from "../allocation/money";

const addr1 = Keypair.random().publicKey();
const addr2 = Keypair.random().publicKey();
const addr3 = Keypair.random().publicKey();
const addr4 = Keypair.random().publicKey();
const addr5 = Keypair.random().publicKey();

describe("money stroop arithmetic", () => {
  it("parses and formats 7-decimal Stellar amounts without floating point error", () => {
    expect(parseDecimalToStroops("0.1")).toBe(1_000_000n);
    expect(parseDecimalToStroops("5000")).toBe(50_000_000_000n);
    expect(parseDecimalToStroops("12.3456789")).toBe(123_456_789n);
    expect(formatStroops(123_456_789n)).toBe("12.3456789");
    expect(formatStroops(50_000_000_000n)).toBe("5000.00");
  });

  it("rejects more than 7 decimals or negative values", () => {
    expect(() => parseDecimalToStroops("1.12345678")).toThrow();
    expect(() => parseDecimalToStroops("-10")).toThrow();
    expect(() => parseDecimalToStroops("abc")).toThrow();
  });

  it("distributes indivisible stroops deterministically by largest remainder", () => {
    // 1.0000000 XLM split 3 ways (33.3333%, 33.3333%, 33.3334%)
    const total = parseDecimalToStroops("1");
    const ppms = [
      parsePercentageToPpm("33.3333"),
      parsePercentageToPpm("33.3333"),
      parsePercentageToPpm("33.3334"),
    ];
    const result = allocateByPercentagePpm(total, ppms);
    expect(result.reduce((a, b) => a + b, 0n)).toBe(total);
    expect(result).toEqual([3_333_330n, 3_333_330n, 3_333_340n]);

    // 0.0000001 * 10 = 10 stroops split across 3 equal-ish shares
    const tiny = 10n;
    const eq = [
      parsePercentageToPpm("33.33"),
      parsePercentageToPpm("33.33"),
      parsePercentageToPpm("33.34"),
    ];
    const tinyAlloc = allocateByPercentagePpm(tiny, eq);
    expect(tinyAlloc.reduce((a, b) => a + b, 0n)).toBe(10n);
  });
});

describe("deterministic allocation engine", () => {
  it("calculates the 5-contributor 5,000 USDC example accurately", () => {
    const plan = calculateAllocationPlan({
      asset: "USDC",
      allocationMethod: "percentage",
      paymentMode: "direct",
      totalAmount: "5000",
      recipients: [
        { id: "1", name: "Project Lead", address: addr1, percentage: "30" },
        { id: "2", name: "Designer", address: addr2, percentage: "25" },
        { id: "3", name: "Backend Developer", address: addr3, percentage: "20" },
        { id: "4", name: "Frontend Developer", address: addr4, percentage: "15" },
        { id: "5", name: "Tester", address: addr5, percentage: "10" },
      ],
    });

    expect(plan.valid).toBe(true);
    expect(plan.totalStroops).toBe(50_000_000_000n);
    expect(plan.recipients.map((r) => r.amountFormatted)).toEqual([
      "1500.00",
      "1250.00",
      "1000.00",
      "750.00",
      "500.00",
    ]);
  });

  it("rejects percentage sums not equal to 100%", () => {
    const plan = calculateAllocationPlan({
      asset: "USDC",
      allocationMethod: "percentage",
      paymentMode: "direct",
      totalAmount: "1000",
      recipients: [
        { id: "1", name: "Alice", address: addr1, percentage: "50" },
        { id: "2", name: "Bob", address: addr2, percentage: "40" },
      ],
    });

    expect(plan.valid).toBe(false);
    expect(plan.errors.some((e) => e.code === "PERCENTAGE_TOTAL_INVALID")).toBe(
      true
    );
  });

  it("detects invalid Stellar public keys and duplicate addresses", () => {
    expect(isValidStellarPublicKey(addr1)).toBe(true);
    expect(isValidStellarPublicKey("GBADKEY")).toBe(false);

    const plan = calculateAllocationPlan({
      asset: "USDC",
      allocationMethod: "fixed",
      paymentMode: "direct",
      recipients: [
        { id: "1", name: "Alice", address: addr1, amount: "100" },
        { id: "2", name: "Alice Clone", address: addr1, amount: "200" },
        { id: "3", name: "Bad", address: "GNOTVALID", amount: "50" },
      ],
    });

    expect(plan.valid).toBe(false);
    expect(plan.errors.some((e) => e.code === "DUPLICATE_ADDRESS")).toBe(true);
    expect(plan.errors.some((e) => e.code === "INVALID_ADDRESS")).toBe(true);
  });

  it("detects insufficient balance", () => {
    const plan = calculateAllocationPlan({
      asset: "USDC",
      allocationMethod: "fixed",
      paymentMode: "direct",
      availableBalance: "150.00",
      recipients: [
        { id: "1", name: "Alice", address: addr1, amount: "100" },
        { id: "2", name: "Bob", address: addr2, amount: "100" },
      ],
    });

    expect(plan.valid).toBe(false);
    expect(plan.errors.some((e) => e.code === "INSUFFICIENT_BALANCE")).toBe(
      true
    );
  });

  it("enforces bounded escrow batch size of 25 recipients", () => {
    const tooMany = Array.from({ length: 26 }, (_, i) => ({
      id: `r-${i}`,
      name: `User ${i}`,
      address: Keypair.random().publicKey(),
      amount: "10",
    }));

    const plan = calculateAllocationPlan({
      asset: "USDC",
      allocationMethod: "fixed",
      paymentMode: "escrow",
      recipients: tooMany,
    });

    expect(plan.valid).toBe(false);
    expect(plan.errors.some((e) => e.code === "BATCH_LIMIT_EXCEEDED")).toBe(
      true
    );
  });
});
