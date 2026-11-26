import { createOfflineDemoOverview } from "@hybrid/contracts";
import { Dashboard } from "../../components/Dashboard";

export default function DashboardPage() {
  return <Dashboard initialData={createOfflineDemoOverview()} />;
}
