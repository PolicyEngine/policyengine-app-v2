import { preloadParameterSearchFile } from "../preloadParameterSearchFile";
import ReformsRoutePage from "./ReformsRoutePage";

export default async function ReformsRoute({
  params,
}: {
  params: Promise<{ countryId: string }>;
}) {
  const { countryId } = await params;
  await preloadParameterSearchFile(countryId);
  return <ReformsRoutePage />;
}
