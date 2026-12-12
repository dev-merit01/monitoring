import { PageTitle } from "../../packages/ui";
import { Results } from "./Performance";
import type { Screen } from "./Workspace";

export default function Strategy(screen: Screen) {
  return (
    <div className="stack">
      <PageTitle
        title="Strategic Plan"
        subtitle="2026 · Provisional results from the indicator register"
      />
      <Results screen={screen} plan />
    </div>
  );
}
