import { connect, migrate, Store } from "../../packages/db/index";
import { dbConfig } from "./dispatch";
import { seedPilot } from "../../packages/shared/pilot";
import { seed, type State } from "../../packages/shared";

if (
  process.env.ALLOW_UAT_SEED !== "true" ||
  (process.env.RAILWAY_ENVIRONMENT_NAME &&
    !/^uat$/i.test(process.env.RAILWAY_ENVIRONMENT_NAME))
)
  throw Error("Enable ALLOW_UAT_SEED=true in the UAT environment.");
const db = await connect(dbConfig(process.env));
try {
  await migrate(db);
  const store = new Store<State>(db);
  await store.seed(seed);
  await store.initializeSearch();
  await store.change(null, "worker", "seed_zbc_data", seedPilot, "uat-seeder");
} finally {
  await db.close();
}
