import { Dashboard } from "@/components/Dashboard";
import { loadSiteData } from "@/lib/queries";

export default async function Page() {
  const data = await loadSiteData(process.env.HN_DB_PATH ?? `${process.cwd()}/.data/hn.duckdb`);
  return <Dashboard data={data} />;
}
