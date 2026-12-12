// Independent integer and truth-table checks. Do not reuse application math to
// generate expected results. Decimal scale is fixed at one thousandth here.
import { strict as assert } from "node:assert";
import test from "node:test";
import { rate, select, period, type Series } from "../packages/rules";

test("All 2,401 combinations of four source ratings, including missing values", () => {
  const values = [null, 1, 2, 3, 4, 5, 6] as const;
  for (const system of values)
    for (const self of values)
      for (const consultant of values)
        for (const agreed of values) {
          const source = { system, self, consultant, agreed };
          const priority = [agreed, consultant, self, system];
          const desired = priority.findIndex((r) => r !== null);
          const selected = select(source, "12");
          assert.equal(
            selected.basis,
            ["Agreed", "Consultant", "Self", "System"][desired] ?? "Not rated",
          );
          assert.equal(selected.rating, desired < 0 ? null : priority[desired]);
          assert.equal(
            selected.review,
            self !== null && system !== null && Math.abs(self - system) >= 2,
          );
          assert.equal(select(source, "12", "tracker").rating, agreed);
        }
});

test("99,470 direction, actual, allowance and target combinations against integer inequalities", () => {
  const n = (v: number) => String(v / 1000);
  for (const target of [-10, 0, 1, 10, 100, 999, 1000])
    for (const allowance of [0, 1, 10, 25, 100])
      for (let a = -21; a < 1400; a++) {
        const higher =
          target <= 0
            ? a >= target
              ? 4
              : 2
            : a <= 0
              ? 1
              : a * 10 >= target * 13
                ? 6
                : a * 10 >= target * 11
                  ? 5
                  : a >= target
                    ? 4
                    : a >= target - allowance
                      ? 3
                      : 2;
        const lower =
          a > target
            ? a <= target + allowance
              ? 3
              : 2
            : target <= 0
              ? 4
              : a * 10 <= target * 7
                ? 6
                : a * 10 <= target * 9
                  ? 5
                  : 4;
        const diagnostic =
          "actual " +
          a +
          ", target " +
          target +
          ", allowance " +
          allowance +
          " in thousandths";
        assert.equal(
          rate(n(a), n(target), n(allowance), "Higher"),
          higher,
          diagnostic,
        );
        assert.equal(
          rate(n(a), n(target), n(allowance), "Lower"),
          lower,
          diagnostic,
        );
      }
});

test("All sixteen patterns of zero versus missing data across six period windows", () => {
  for (const window of ["Q1", "Q2", "Q3", "Q4", "H1", "FY"] as const)
    for (let mask = 0; mask < 16; mask++) {
      const actuals = Array.from({ length: 4 }, (_, i) =>
        mask & (1 << i) ? "0" : null,
      );
      const base: Omit<Series, "aggregation"> = {
        targets: ["1", "1", "1", "1"],
        actuals,
        annual: "4",
        alv: "0",
        direction: "Higher",
        period: window,
      };
      const flow = period({ ...base, aggregation: "Sum" }),
        latest = period({ ...base, aggregation: "Latest" });
      const end =
        (window === "H1" ? 2 : window === "FY" ? 4 : Number(window[1])) - 1;
      const reported = actuals[end] !== null;
      const complete =
        window === "FY"
          ? mask === 15
          : window === "H1"
            ? (mask & 3) === 3
            : reported;
      assert.equal(latest.complete, reported);
      assert.equal(flow.complete, complete);
      assert.equal(latest.system, reported ? 1 : null);
      assert.equal(flow.system, complete ? 1 : null);
    }
});
