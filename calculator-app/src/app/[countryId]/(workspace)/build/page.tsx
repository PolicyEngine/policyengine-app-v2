import { preloadParameterSearchFile } from "../preloadParameterSearchFile";
import BuildRoutePage from "./BuildRoutePage";

export default async function BuildRoute({
  params,
}: {
  params: Promise<{ countryId: string }>;
}) {
  const { countryId } = await params;
  await preloadParameterSearchFile(countryId);
  return <BuildRoutePage />;
}
