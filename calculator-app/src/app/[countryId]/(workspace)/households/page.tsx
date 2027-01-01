import { preloadParameterSearchFile } from "../preloadParameterSearchFile";
import HouseholdsRoutePage from "./HouseholdsRoutePage";

export default async function HouseholdsRoute({
  params,
}: {
  params: Promise<{ countryId: string }>;
}) {
  const { countryId } = await params;
  await preloadParameterSearchFile(countryId);
  return <HouseholdsRoutePage />;
}
