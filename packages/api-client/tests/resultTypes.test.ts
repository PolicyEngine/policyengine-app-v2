import { describe, expectTypeOf, test } from "vitest";

import type { components } from "../../../app/src/api/publicApi/schema";
import { createPolicyEngineApiClient } from "../src/client";
import type {
  CatalogDatedValue,
  CatalogDynamicParameters,
  CatalogParameter,
  CatalogParameterChild,
  CatalogParameters,
  CatalogVariable,
  CatalogVariables,
  DashboardApiAnswer,
  ParameterSearchFile,
} from "../src/types";

/** API v2's answers, generated from its own OpenAPI document. */
type ApiV2Schemas = components["schemas"];

interface CalculatedHousehold {
  readonly people: Record<string, Record<string, Record<string, number>>>;
}

interface CountryMetadata {
  readonly variables: Record<string, { readonly label: string }>;
}

interface EconomyImpact {
  readonly budget: { readonly budgetary_impact: number };
}

// These are checked by the package's type check (tsc --noEmit), not at run
// time: each method takes the caller's result type. The methods are only
// named, never called, so no request is made.
describe("result types", () => {
  const client = createPolicyEngineApiClient({
    fetch: async () => new Response("{}"),
  });

  test("given a result type then each method resolves with it", () => {
    expectTypeOf(
      client.calculateHousehold<CalculatedHousehold>,
    ).returns.resolves.toEqualTypeOf<CalculatedHousehold>();
    expectTypeOf(
      client.getMetadata<CountryMetadata>,
    ).returns.resolves.toEqualTypeOf<CountryMetadata>();
    expectTypeOf(
      client.compareEconomy<EconomyImpact>,
    ).returns.resolves.toEqualTypeOf<EconomyImpact>();
    expectTypeOf(
      client.getEconomyComparison<EconomyImpact>,
    ).returns.resolves.toEqualTypeOf<DashboardApiAnswer<EconomyImpact>>();
  });

  test("given no result type then each method resolves with unknown", () => {
    // Calls inside functions that are never run, so the methods' default
    // type arguments apply, not their constraints.
    const calculateWithoutType = () =>
      client.calculateHousehold({ country: "us", household: {} });
    const metadataWithoutType = () => client.getMetadata("us");
    const comparisonWithoutType = () =>
      client.compareEconomy({
        country: "us",
        policy: 98765,
        baseline: 2,
        region: "us",
        year: 2026,
      });
    const oneReadWithoutType = () =>
      client.getEconomyComparison({
        country: "us",
        policy: 98765,
        baseline: 2,
        region: "us",
        year: 2026,
      });

    expectTypeOf(
      calculateWithoutType,
    ).returns.resolves.toEqualTypeOf<unknown>();
    expectTypeOf(metadataWithoutType).returns.resolves.toEqualTypeOf<unknown>();
    expectTypeOf(
      comparisonWithoutType,
    ).returns.resolves.toEqualTypeOf<unknown>();
    expectTypeOf(oneReadWithoutType).returns.resolves.toEqualTypeOf<
      DashboardApiAnswer<unknown>
    >();
  });

  test("given a catalog read then it resolves with that read's own type", () => {
    expectTypeOf(
      client.getVariables,
    ).returns.resolves.toEqualTypeOf<CatalogVariables>();
    expectTypeOf(client.getParameterChildren).returns.resolves.toEqualTypeOf<
      CatalogParameterChild[]
    >();
    expectTypeOf(
      client.getParameters,
    ).returns.resolves.toEqualTypeOf<CatalogParameters>();
    expectTypeOf(
      client.getDynamicParameters,
    ).returns.resolves.toEqualTypeOf<CatalogDynamicParameters>();
    expectTypeOf(
      client.getParameterSearchFile,
    ).returns.resolves.toEqualTypeOf<ParameterSearchFile>();
  });

  test("given a child of a folder then it has its count of logical parameters, or null", () => {
    expectTypeOf<CatalogParameterChild>()
      .toHaveProperty("logical_parameter_count")
      .toEqualTypeOf<number | null>();
  });

  // Each of these fails the type check when API v2 removes or changes a
  // field that the client's type requires. A field that API v2 adds does
  // not fail it, and neither does the loss of the one optional field,
  // editable_changes.
  test("given API v2's generated catalog types then they satisfy the client's", () => {
    expectTypeOf<
      ApiV2Schemas["MetadataCatalogVariablesResult"]
    >().toExtend<CatalogVariables>();
    expectTypeOf<
      ApiV2Schemas["MetadataVariable"]
    >().toExtend<CatalogVariable>();
    // API v2 always sends a child's every field, null where it has none; its
    // document marks those with a default as ones that may be left out.
    expectTypeOf<
      Required<ApiV2Schemas["MetadataParameterChild"]>
    >().toExtend<CatalogParameterChild>();
    expectTypeOf<
      ApiV2Schemas["MetadataCatalogParametersResult"]
    >().toExtend<CatalogParameters>();
    expectTypeOf<
      ApiV2Schemas["MetadataCatalogParameter"]
    >().toExtend<CatalogParameter>();
    expectTypeOf<
      ApiV2Schemas["MetadataDatedValue"]
    >().toExtend<CatalogDatedValue>();
    expectTypeOf<
      ApiV2Schemas["MetadataCatalogDynamicParametersResult"]
    >().toExtend<CatalogDynamicParameters>();
    // The generated type has any format; the client refuses all but 2.
    expectTypeOf<
      ApiV2Schemas["MetadataParameterSearchFileContent"] & { format: 2 }
    >().toExtend<ParameterSearchFile>();
  });
});
