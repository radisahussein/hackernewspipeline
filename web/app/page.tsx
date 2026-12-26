import { ForwardOldLinks } from "@/components/ForwardOldLinks";
import { ProjectPage } from "@/components/ProjectPage";
import { loadSiteData } from "@/lib/queries";
import { loadStack } from "@/lib/stack";

export default async function Page() {
  const data = await loadSiteData(process.env.HN_DB_PATH ?? `${process.cwd()}/.data/hn.duckdb`);
  return (
    <>
      <ForwardOldLinks />
      <ProjectPage data={data} stack={loadStack()} />
    </>
  );
}
