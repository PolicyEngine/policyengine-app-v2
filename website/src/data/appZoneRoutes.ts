export interface AppZoneRoute {
  source: string;
  destination: string;
  deepDestination?: string;
  /**
   * Set while the zone asks search engines not to index its pages, as a
   * dashboard does before it launches. The route works; the sitemap leaves it
   * out. Remove it when the zone drops its own noindex.
   */
  noindex?: true;
}

function withDeepRoute(route: AppZoneRoute): AppZoneRoute[] {
  const deepDestination =
    route.deepDestination ?? `${route.destination.replace(/\/$/, "")}/:path*`;

  return [
    {
      source: route.source,
      destination: route.destination,
    },
    {
      source: `${route.source}/:path*`,
      destination: deepDestination,
    },
  ];
}

export const appZoneRoutes: AppZoneRoute[] = [
  {
    source: "/us/rent-and-property-taxes",
    destination:
      "https://property-tax-relief.vercel.app/us/rent-and-property-taxes/",
  },
  {
    source: "/uk/energy-autumn-budget",
    destination:
      "https://uk-energy-autumn-budget.vercel.app/uk/energy-autumn-budget",
  },
  {
    source: "/uk/targeted-energy-discount",
    destination:
      "https://uk-targeted-energy-discount.vercel.app/uk/targeted-energy-discount",
  },
  {
    source: "/us/taxation-of-benefits-reforms",
    destination:
      "https://crfb-tob-impacts.vercel.app/us/taxation-of-benefits-reforms",
  },
  {
    source: "/us/refundable-credit-conversion",
    destination:
      "https://refundable-credit-conversion.vercel.app/us/refundable-credit-conversion",
  },
  {
    source: "/uk/scotland-income-tax-reform",
    destination:
      "https://scotland-income-tax-reform.vercel.app/uk/scotland-income-tax-reform",
  },
  {
    source: "/uk/uk-cliff-watch",
    destination: "https://uk-cliff-watch.vercel.app/uk/uk-cliff-watch",
  },
  {
    source: "/uk/young-worker-nics",
    destination: "https://young-worker-nics.vercel.app/uk/young-worker-nics",
  },
  {
    source: "/uk/nics-exemption-inactive-employees",
    destination:
      "https://nics-exemption-inactive-employees.vercel.app/uk/nics-exemption-inactive-employees",
  },
  {
    source: "/uk/electricity-vat-cut",
    destination:
      "https://electricity-vat-cut.vercel.app/uk/electricity-vat-cut",
  },
  {
    source: "/uk/bus-fare-cap",
    destination: "https://bus-fare-cap.vercel.app/uk/bus-fare-cap",
  },
  {
    source: "/uk/triple-lock",
    destination: "https://uk-triple-lock.vercel.app/uk/triple-lock",
  },
  {
    source: "/uk/middle-east-war-living-standards",
    destination:
      "https://uk-energy-shock-impact.vercel.app/uk/middle-east-war-living-standards",
  },
  {
    source: "/uk/free-childcare-reform",
    destination:
      "https://free-childcare-reform.vercel.app/uk/free-childcare-reform",
  },
  {
    source: "/us/snap-payment-error-simulator",
    destination:
      "https://snap-qc-sim.vercel.app/us/snap-payment-error-simulator",
  },
  {
    source: "/us/pe84",
    destination: "https://april-fools-2026-two.vercel.app/us/pe84/calculator",
    deepDestination: "https://april-fools-2026-two.vercel.app/us/pe84/:path*",
  },
  {
    source: "/uk/student-loan-visualisation",
    destination: "https://student-loan-visualisation.vercel.app/",
    deepDestination: "https://student-loan-visualisation.vercel.app/:path*",
  },
  {
    source: "/uk/energy-price-shock",
    destination: "https://energy-price-shock.vercel.app/uk/energy-price-shock",
  },
  {
    source: "/us/keep-your-pay-act",
    destination: "https://keep-your-pay-act.vercel.app/us/keep-your-pay-act",
  },
  {
    source: "/us/oregon-kicker-refund",
    destination:
      "https://oregon-kicker-refund.vercel.app/us/oregon-kicker-refund",
  },
  {
    source: "/us/spm-calculator",
    destination: "https://spm-calculator.vercel.app/us/spm-calculator",
  },
  {
    source: "/us/working-parents-tax-relief-act",
    destination: "https://wptra.vercel.app/us/working-parents-tax-relief-act",
  },
  {
    source: "/us/utah-2026-tax-changes",
    destination:
      "https://policyengine-utah-2026-tax-changes.vercel.app/us/utah-2026-tax-changes",
  },
  {
    source: "/us/wv-sb392-tax-cut",
    destination: "https://wv-sb392-tax-cut.vercel.app/us/wv-sb392-tax-cut",
  },
  {
    source: "/us/missouri-income-tax-elimination",
    destination:
      "https://missouri-income-tax-elimination.vercel.app/us/missouri-income-tax-elimination",
  },
  {
    source: "/us/south-carolina-2026-tax-changes",
    destination:
      "https://south-carolina-2026-tax-changes.vercel.app/us/south-carolina-2026-tax-changes",
  },
  {
    source: "/us/qbi-calculator",
    destination: "https://qbi-visualizer.vercel.app/us/qbi-calculator",
  },
  {
    source: "/us/watca",
    destination:
      "https://working-americans-tax-cut-act-one.vercel.app/us/watca",
  },
  {
    source: "/us/california-wealth-tax",
    destination:
      "https://california-wealth-tax.vercel.app/us/california-wealth-tax",
  },
  {
    source: "/uk/uk-land-value-tax",
    destination: "https://uk-land-value-tax.vercel.app/uk/uk-land-value-tax",
  },
  {
    source: "/uk/spring-statement-2026",
    destination:
      "https://uk-spring-statement-2026-policy-engine.vercel.app/uk/spring-statement-2026",
  },
  {
    source: "/us/tanf-calculator",
    destination: "https://tanf-calculator.vercel.app/us/tanf-calculator",
  },
  {
    source: "/us/child-poverty-impact-dashboard",
    destination:
      "https://child-poverty-impact-dashboard-sigma.vercel.app/us/child-poverty-impact-dashboard",
  },
  {
    source: "/us/futa-wage-base-dashboard",
    destination:
      "https://futa-wage-base-dashboard.vercel.app/us/futa-wage-base-dashboard",
  },
  {
    source: "/us/ballot-measures-2026",
    destination:
      "https://ballot-measures-2026.vercel.app/us/ballot-measures-2026",
  },
  {
    source: "/ai-beliefs",
    destination: "https://ai-beliefs.vercel.app/ai-beliefs",
  },
  {
    source: "/us/coverage-compass",
    destination:
      "https://coverage-compass-policy-engine.vercel.app/us/coverage-compass",
  },
  {
    source: "/cliffwatch",
    destination: "https://cliff-watch.vercel.app/",
    deepDestination: "https://cliff-watch.vercel.app/:path*",
  },
  {
    source: "/us/cliffwatch",
    destination: "https://cliff-watch.vercel.app/",
    deepDestination: "https://cliff-watch.vercel.app/:path*",
  },
  // No /uk/cliffwatch entry: that app is US-only, so next.config.ts 308s
  // /uk/cliffwatch to UK CliffWatch at /uk/uk-cliff-watch (and old US share
  // links, which carry ?s=<state>, to /us/cliffwatch).
  {
    source: "/us/marriage",
    // The marriage app defaults to the UK, so the US route has to say so
    // explicitly rather than relying on the app's fallback.
    destination: "https://marriage-zeta-beryl.vercel.app/us/marriage?country=us",
    deepDestination:
      "https://marriage-zeta-beryl.vercel.app/us/marriage/:path*?country=us",
  },
  {
    source: "/uk/marriage",
    destination:
      "https://marriage-zeta-beryl.vercel.app/us/marriage?country=uk",
    deepDestination:
      "https://marriage-zeta-beryl.vercel.app/us/marriage/:path*?country=uk",
  },
  {
    source: "/:countryId/bill-tracker",
    destination: "https://policyengine--state-legislative-tracker.modal.run/",
    deepDestination:
      "https://policyengine--state-legislative-tracker.modal.run/:path*",
  },
  {
    source: "/uk/uk-salary-sacrifice-tool",
    destination:
      "https://uk-salary-sacrifice-analysis.vercel.app/uk/uk-salary-sacrifice-tool",
  },
  {
    source: "/uk/uk-student-loan-calculator",
    destination:
      "https://uk-student-loan-calculator.vercel.app/uk/uk-student-loan-calculator",
  },
  {
    source: "/us/encode-policy-multi-agent-ai",
    destination: "/assets/posts/encode-policy-multi-agent-ai/index.html",
    deepDestination: "/assets/posts/encode-policy-multi-agent-ai/:path*",
  },
  {
    source: "/uk/scottish-budget-2026-27",
    destination:
      "https://post-scottish-budget-dashboard.vercel.app/uk/scottish-budget-2026-27",
  },
  {
    source: "/uk/budgets/scottish-2027-28",
    destination:
      "https://uk-scottish-budget-2027-28.vercel.app/uk/budgets/scottish-2027-28",
  },
  {
    source: "/uk/local-areas-dashboard",
    destination:
      "https://autumn-budget-local-area.vercel.app/uk/local-areas-dashboard",
  },
  {
    source: "/uk/autumn-budget-2025",
    destination:
      "https://uk-autumn-budget-dashboard.vercel.app/uk/autumn-budget-2025",
  },
  {
    source: "/uk/autumn-budget-2026",
    destination:
      "https://uk-autumn-budget-2026.vercel.app/uk/autumn-budget-2026",
  },
  {
    source: "/uk/autumn-budget-2025-in-review",
    destination:
      "https://autumn-budget-2025-in-review.vercel.app/uk/autumn-budget-2025-in-review",
    noindex: true,
  },
  {
    source: "/uk/milburn-review",
    destination: "https://uk-milburn-review.vercel.app/uk/milburn-review",
  },
  {
    source: "/uk/public-services-spending",
    destination:
      "https://uk-public-services-imputation.vercel.app/uk/public-services-spending",
  },
  {
    source: "/uk/uc-rebalancing",
    destination: "https://uc-rebalancing.vercel.app/uk/uc-rebalancing",
  },
  {
    source: "/uk/cancelling-fuel-duty-rise",
    destination:
      "https://cancelling-fuel-duty-rise.vercel.app/uk/cancelling-fuel-duty-rise",
  },
  {
    source: "/us/aca-calc",
    destination: "https://aca-calc.vercel.app/us/aca-calc",
  },
  {
    source: "/us/child-tax-credit-calculator",
    destination:
      "https://ctc-calculator-seven.vercel.app/us/child-tax-credit-calculator",
  },
  {
    source: "/us/child-tax-credit-2024-election-calculator",
    destination:
      "https://vance-harris-ctc-comparison.vercel.app/us/child-tax-credit-2024-election-calculator",
  },
  {
    source: "/us/givecalc",
    destination: "https://givecalc.vercel.app/us/givecalc",
  },
  {
    source: "/uk/2024-manifestos",
    destination:
      "https://uk-2024-manifestos-comparison.vercel.app/uk/2024-manifestos",
  },
  {
    source: "/us/state-eitcs-ctcs",
    destination: "https://us-state-eitcs-ctcs.vercel.app/us/state-eitcs-ctcs",
  },
  {
    source: "/us/2024-election-calculator",
    destination:
      "https://2024-election-dashboard-omega.vercel.app/us/2024-election-calculator",
  },
  // OBBBA household explorer. The older slugs 308 here (next.config.ts).
  {
    source: "/us/obbba-households",
    destination:
      "https://obbba-household-by-household.vercel.app/us/obbba-households",
  },
  {
    source: "/us/salternative",
    destination: "https://salt-amt-calculator.vercel.app/us/salternative",
  },
  {
    source: "/uk/two-child-limit-comparison",
    destination:
      "https://uk-two-child-limit-app.vercel.app/uk/two-child-limit-comparison",
  },
  {
    source: "/us/rhode-island-ctc-calculator",
    destination:
      "https://ri-ctc-calculator-policy-engine.vercel.app/us/rhode-island-ctc-calculator",
  },
  {
    source: "/us/nj-ctc-increase",
    destination: "https://nj-ctc-increase.vercel.app/us/nj-ctc-increase",
  },
  {
    source: "/us/snap-district-map",
    destination: "https://snap-district-map.vercel.app/us/snap-district-map",
  },
  {
    source: "/us/ads-dashboard",
    destination:
      "https://policyengine-ads-dashboard.vercel.app/us/ads-dashboard",
  },
  {
    source: "/us/ai-inequality",
    destination: "https://ai-inequality-theta.vercel.app/us/ai-inequality",
  },
  {
    source: "/uk/ai-inequality",
    destination:
      "https://ai-inequality-theta.vercel.app/us/ai-inequality?country=uk",
    deepDestination:
      "https://ai-inequality-theta.vercel.app/us/ai-inequality/:path*?country=uk",
  },
];

export const appZoneAssetRoutes: AppZoneRoute[] = [
  // App v3's script and style files, for a published report's page.
  {
    source: "/_zones/policyengine-app/:path*",
    destination: "https://app.policyengine.org/_zones/policyengine-app/:path*",
  },
  {
    source: "/_zones/property-tax-relief/:path*",
    destination:
      "https://property-tax-relief.vercel.app/_zones/property-tax-relief/:path*",
  },
  {
    source: "/2026-year-in-review/:path*",
    destination:
      "https://policyengine-2026-year-in-review.vercel.app/2026-year-in-review/:path*",
  },
  {
    source: "/2025-year-in-review/:path*",
    destination:
      "https://policyengine-2025-year-in-review.vercel.app/2025-year-in-review/:path*",
  },
];

export const appZoneRewrites: AppZoneRoute[] = [
  {
    source: "/us/2026-year-in-review",
    destination:
      "https://policyengine-2026-year-in-review.vercel.app/2026-year-in-review/us",
  },
  {
    source: "/us/2026-year-in-review/states",
    destination:
      "https://policyengine-2026-year-in-review.vercel.app/2026-year-in-review/us/states",
  },
  {
    source: "/us/2026-year-in-review/who",
    destination:
      "https://policyengine-2026-year-in-review.vercel.app/2026-year-in-review/us/who",
  },
  {
    source: "/uk/2026-year-in-review",
    destination:
      "https://policyengine-2026-year-in-review.vercel.app/2026-year-in-review/uk",
  },
  {
    source: "/uk/2026-year-in-review/who",
    destination:
      "https://policyengine-2026-year-in-review.vercel.app/2026-year-in-review/uk/who",
  },
  {
    source: "/us/2025-year-in-review",
    destination:
      "https://policyengine-2025-year-in-review.vercel.app/2025-year-in-review/us",
  },
  {
    source: "/uk/2025-year-in-review",
    destination:
      "https://policyengine-2025-year-in-review.vercel.app/2025-year-in-review/uk",
  },
  // This static-export zone uses trailing slashes for pages. Keep these exact
  // page destinations ahead of its broad route, which also serves files.
  {
    source: "/us/rent-and-property-taxes/report",
    destination:
      "https://property-tax-relief.vercel.app/us/rent-and-property-taxes/report/",
  },
  {
    source: "/us/rent-and-property-taxes/methods",
    destination:
      "https://property-tax-relief.vercel.app/us/rent-and-property-taxes/methods/",
  },
  {
    source: "/us/rent-and-property-taxes/calculator",
    destination:
      "https://property-tax-relief.vercel.app/us/rent-and-property-taxes/calculator/",
  },
  ...appZoneRoutes.flatMap(withDeepRoute),
  ...appZoneAssetRoutes,
];

/**
 * What a published report's page reads from the browser, and the picture its
 * card shows on the research page. App v3 draws that page
 * (src/lib/publishedReportRewrite.ts) and answers these paths, only for GET.
 * Not part of `appZoneRewrites`, whose sources the sitemap lists as pages.
 */
export const appZoneApiRewrites: AppZoneRoute[] = [
  {
    source:
      "/api/policyengine/v2/:resource(policies|dynamics|households|reports|household-run-calculations)/:id",
    destination:
      "https://app.policyengine.org/api/policyengine/v2/:resource/:id",
  },
  {
    source: "/api/policyengine/v2/model-catalog",
    destination:
      "https://app.policyengine.org/api/policyengine/v2/model-catalog",
  },
  {
    source:
      "/api/policyengine/v2/model-catalog/:part(parameters|variables|dynamic-parameters)",
    destination:
      "https://app.policyengine.org/api/policyengine/v2/model-catalog/:part",
  },
  // A published report's picture: on its card, on its page and as its
  // og:image. The query, which names its country, passes on with it.
  {
    source: "/api/policyengine/v2/published-reports/:id/image",
    destination:
      "https://app.policyengine.org/api/policyengine/v2/published-reports/:id/image",
  },
];
