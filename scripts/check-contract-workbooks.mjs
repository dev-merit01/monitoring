// Run against a private, freshly seeded UAT database.
import assert from "node:assert/strict";
import { localContracts } from "../modules/contracts/local.mjs";
import { card } from "../modules/contracts/service.mjs";
const db = localContracts(process.argv[2]);
const expected = [
  ["CEO", "Integrated", "Q1", 2.95, 45, 100, { Self: 45 }, 3.71],
  ["CEO", "Standalone", "Q1", 2.47, 45, 100, { Agreed: 45 }],
  ["CEO", "Integrated", "Q2", 3.55, 45, 100, { Self: 45 }, 4.07],
  ["CEO", "Standalone", "Q2", 3.05, 45, 100, { Agreed: 45 }],
  ["CEO", "Integrated", "Q3", 4.52, 14, 31, { Self: 4, System: 10 }, 4.52],
  ["CEO", "Integrated", "Q4", null, 0, 0, {}, null],
  ["BOARD_CHAIR", "Integrated", "H1", 3.49, 27, 103, { Self: 27 }, 3.79],
  ["BOARD_CHAIR", "Integrated", "FY", null, 0, 0, {}, null],
];
const round = (v) => (v === null ? null : Number(v.toFixed(2)));
for (const [
  contract,
  history,
  period,
  score,
  count,
  weight,
  basis,
  measured,
] of expected) {
  const c = await card(db, {
    version: contract + "_2026",
    year: 2026,
    history,
    period,
  });
  const s = c.summary;
  assert.equal(round(s.score), score);
  assert.equal(s.ratedCount, count);
  assert.equal(s.ratedWeight, weight);
  assert.equal(s.totalWeight, contract === "CEO" ? 100 : 103);
  assert.equal(s.count, contract === "CEO" ? 45 : 27);
  assert.deepEqual(s.basis, basis);
  if (measured !== undefined) assert.equal(round(s.measuredOnly), measured);
  console.log(
    contract,
    history,
    period,
    score ?? "Unrated",
    s.ratedCount + "/" + s.count,
    s.ratedWeight + "/" + s.totalWeight,
  );
}
db.close();
