import { expect, test } from "vitest";
import { allocate, settlement } from "../lib/domain";

test("allocation conserves minor units and settlement clears every balance across group sizes", () => {
  for (let size = 2; size <= 16; size++) {
    const ids = Array.from({ length: size }, (_, i) => String(i));
    for (const amount of [1, size - 1, size, size + 1, 10001]) {
      const shares = allocate(amount, ids);
      expect(shares).toEqual(allocate(amount, [...ids].reverse()));
      expect(Object.values(shares).reduce((sum, share) => sum + share, 0)).toBe(
        amount,
      );
      const balances = new Map(
        ids.map((id, i) => [id, (i === 1 ? amount : 0) - shares[id]]),
      );
      const rows = Array.from(balances, ([id, outstanding]) => ({
        id,
        outstanding,
      }));
      for (const { from, to, amount: transfer } of settlement(rows).plan) {
        expect(transfer).toBeGreaterThan(0);
        balances.set(from, balances.get(from)! + transfer);
        balances.set(to, balances.get(to)! - transfer);
      }
      expect([...balances.values()].every((balance) => balance === 0)).toBe(
        true,
      );
    }
  }
});
