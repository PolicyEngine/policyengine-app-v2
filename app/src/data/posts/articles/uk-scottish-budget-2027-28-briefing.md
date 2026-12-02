> [[FILL: delete this note before release. Draft template: no figure here is a result. render_post.py fills each double-bracket marker from PolicyEngine's published results]]

In the Scottish Budget on 3 December 2026, the Finance Secretary [[FILL: the statement in one sentence: the household measures, linked to the gov.scot Budget document]] This briefing sets out what the [[FILL: count of measures with figures]] for households in our [Scottish Budget 2027-28 dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28) would do, how our estimates compare with the Scottish Fiscal Commission's costings, and which measures we don't model.

Key results for Scotland, from PolicyEngine's static microsimulation:

- [[FILL: sentence on cost in the first and the last year]]
- In 2027-28, average household net income changes by [[FILL: decile_impact.package.2027.1.avg_change_gbp]] a year in the lowest income decile and by [[FILL: decile_impact.package.2027.10.avg_change_gbp]] in the highest.
- In 2027-28, [[FILL: winners_losers.package.2027.gain_share]] of people live in households whose net income rises by more than £1 a year, and [[FILL: winners_losers.package.2027.lose_share]] in households whose net income falls by more than £1.
- The share of people in relative poverty after housing costs goes from [[FILL: poverty.package.all.ahc.2027.baseline_rate]] under current law to [[FILL: poverty.package.all.ahc.2027.reform_rate]] with the measures in 2027-28.
- The share of children in relative poverty after housing costs goes from [[FILL: poverty.package.children.ahc.2027.baseline_rate]] under current law to [[FILL: poverty.package.children.ahc.2027.reform_rate]] with the measures in 2027-28.
- With the measures, [[FILL: scotland_vs_rest_of_uk.with_measures.2027.share_paying_less]] of Scottish income taxpayers pay less income tax than they would on the rest-of-UK schedule in 2027-28, against [[FILL: scotland_vs_rest_of_uk.current_law.2027.share_paying_less]] under current law.

These figures cover only the measures in Table 1, and none of the Budget's other measures.

_[Use PolicyEngine's Scottish Budget 2027-28 dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28) to explore the results by measure, year and household._ [[FILL: if the calculator is live: a sentence saying readers can calculate the effect on their own household; otherwise delete]]

## What the Budget does for households

**Table 1: The measures we model**

| Measure | What changes | When |
| - | - | - |
| [[FILL: measures.m1.name]] | [[FILL: measures.m1.description and what_changes]] | [[FILL: measures.m1.first_year, or From 2027-28]] |
| [[FILL: measures.m2.name]] | [[FILL: measures.m2.description and what_changes]] | [[FILL: measures.m2.first_year, or From 2027-28]] |

Sources: [[FILL: gov.scot Scottish Budget 2027-28, linked; Scottish Fiscal Commission, linked]]

We score these measures against current law and the decisions made before the statement (Table 2). A statement line that restates one of those decisions is in the baseline and has no figure below.

**Table 2: Decisions made before the statement, in our baseline**

| Decision | Where it was decided |
| - | - |
| Higher, advanced and top thresholds frozen | Scottish Budget 2026-27 |
| Scottish Child Payment premium for children under one | Scottish Budget 2026-27 |
| Benefit cap mitigation | Existing policy |
| Scottish Child Payment uprated with inflation | Existing policy |
| Scottish Carer Supplement uprated with inflation | Existing policy |
| Savings income tax rates of 24%, 44% and 49% | UK Autumn Budget 2026 |
| Pension Tax Allowance | UK Autumn Budget 2026 |
| Property income tax rates of 24%, 44% and 49% outside Scotland | UK Autumn Budget 2026 |
| Two-child limit removed from Universal Credit | UK Budget 2025 |

The Budget makes other changes. [Measures outside our estimates](#measures-outside-our-estimates) lists those we don't model.

## The combined effect

We run the measures together in a single simulation for each year, alongside a run of each measure on its own.

### Cost to the Scottish budget

[[FILL: one to three sentences on cost by measure and year]]

```chart
{
  "type": "bar",
  "title": "Figure 1: Cost to the Scottish budget, static, 2027-28 to 2031-32",
  "subtitle": "£ million a year; a negative number is a cost. Choose a measure. [[FILL: data: measures.budgetary_impact.value_bn; package cost]]",
  "xKey": "year",
  "series": [
    {"key": "package", "name": "All measures together", "color": "primary"},
    {"key": "m1", "name": "[[FILL: measures.m1.name]]", "color": "tertiary"},
    {"key": "m2", "name": "[[FILL: measures.m2.name]]", "color": "quinary"}
  ],
  "data": [
    {"year": "2027-28"},
    {"year": "2028-29"},
    {"year": "2029-30"},
    {"year": "2030-31"},
    {"year": "2031-32"}
  ],
  "source": "PolicyEngine UK microsimulation, Scottish Budget 2027-28 dashboard",
  "yLabel": "£ million",
  "format": {"decimals": 0, "signed": true, "separator": true},
  "select": {"label": "Measure", "default": "package"}
}
```

**Table 3: Cost to the Scottish budget by measure, static (£ million)**

|   | 2027-28 | 2028-29 | 2029-30 | 2030-31 | 2031-32 |
| - | -: | -: | -: | -: | -: |
| [[FILL: measures.m1.name]] | [[FILL: m1.2027.value_bn]] | [[FILL: m1.2028.value_bn]] | [[FILL: m1.2029.value_bn]] | [[FILL: m1.2030.value_bn]] | [[FILL: m1.2031.value_bn]] |
| [[FILL: measures.m2.name]] | [[FILL: m2.2027.value_bn]] | [[FILL: m2.2028.value_bn]] | [[FILL: m2.2029.value_bn]] | [[FILL: m2.2030.value_bn]] | [[FILL: m2.2031.value_bn]] |
| All measures together | [[FILL: package.2027.value_bn]] | [[FILL: package.2028.value_bn]] | [[FILL: package.2029.value_bn]] | [[FILL: package.2030.value_bn]] | [[FILL: package.2031.value_bn]] |
| Scottish Fiscal Commission, the same measures, static | [[FILL: official.2027.sum]] | [[FILL: official.2028.sum]] | [[FILL: official.2029.sum]] | [[FILL: official.2030.sum]] | [[FILL: official.2031.sum]] |

A negative number is a cost. Each estimate is the change in households' net income with its sign reversed, in cash terms, before any block grant adjustment. Where a measure also changes Universal Credit or council tax, part of it falls on the UK Government or councils.

A run of one measure leaves out how measures interact, so the measures' own figures need not add up to those for all measures together.

We explain the differences from the Commission [below](#how-our-estimates-compare-with-the-official-costings).

### Household net income by Scottish income decile

[[FILL: one to three sentences on deciles; explain any decile that moves the other way to the rest]]

```chart
{
  "type": "bar",
  "title": "Figure 2: Change in household net income by Scottish income decile, 2027-28",
  "subtitle": "Percentage of net income. Choose a measure. [[FILL: data: decile_impact.pct_change; package deciles]]",
  "xKey": "decile",
  "series": [
    {"key": "package", "name": "All measures together", "color": "primary"},
    {"key": "m1", "name": "[[FILL: measures.m1.name]]", "color": "tertiary"},
    {"key": "m2", "name": "[[FILL: measures.m2.name]]", "color": "quinary"}
  ],
  "data": [
    {"decile": "1"},
    {"decile": "2"},
    {"decile": "3"},
    {"decile": "4"},
    {"decile": "5"},
    {"decile": "6"},
    {"decile": "7"},
    {"decile": "8"},
    {"decile": "9"},
    {"decile": "10"}
  ],
  "source": "PolicyEngine UK microsimulation, Scottish Budget 2027-28 dashboard",
  "yLabel": "Change in net income (%)",
  "format": {"decimals": 2, "suffix": "%", "signed": true},
  "select": {"label": "Measure", "default": "package"}
}
```

**Table 4: Average change in household net income by Scottish income decile, 2027-28 (£ a year)**

| Income decile | [[FILL: measures.m1.name]] | [[FILL: measures.m2.name]] | All measures together |
| - | -: | -: | -: |
| 1 (lowest) | [[FILL: decile_impact.m1.2027.1.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.1.avg_change_gbp]] | [[FILL: decile_impact.package.2027.1.avg_change_gbp]] |
| 2 | [[FILL: decile_impact.m1.2027.2.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.2.avg_change_gbp]] | [[FILL: decile_impact.package.2027.2.avg_change_gbp]] |
| 3 | [[FILL: decile_impact.m1.2027.3.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.3.avg_change_gbp]] | [[FILL: decile_impact.package.2027.3.avg_change_gbp]] |
| 4 | [[FILL: decile_impact.m1.2027.4.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.4.avg_change_gbp]] | [[FILL: decile_impact.package.2027.4.avg_change_gbp]] |
| 5 | [[FILL: decile_impact.m1.2027.5.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.5.avg_change_gbp]] | [[FILL: decile_impact.package.2027.5.avg_change_gbp]] |
| 6 | [[FILL: decile_impact.m1.2027.6.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.6.avg_change_gbp]] | [[FILL: decile_impact.package.2027.6.avg_change_gbp]] |
| 7 | [[FILL: decile_impact.m1.2027.7.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.7.avg_change_gbp]] | [[FILL: decile_impact.package.2027.7.avg_change_gbp]] |
| 8 | [[FILL: decile_impact.m1.2027.8.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.8.avg_change_gbp]] | [[FILL: decile_impact.package.2027.8.avg_change_gbp]] |
| 9 | [[FILL: decile_impact.m1.2027.9.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.9.avg_change_gbp]] | [[FILL: decile_impact.package.2027.9.avg_change_gbp]] |
| 10 (highest) | [[FILL: decile_impact.m1.2027.10.avg_change_gbp]] | [[FILL: decile_impact.m2.2027.10.avg_change_gbp]] | [[FILL: decile_impact.package.2027.10.avg_change_gbp]] |

Deciles rank people in Scotland by their household's net income under current law, adjusted for household size, with each decile holding a tenth of people in Scotland.

### People in households that gain and lose

**Table 5: Share of people in Scotland by the change in their household's net income, all measures together**

| Year | Gain | Lose | Little change |
| - | -: | -: | -: |
| 2027-28 | [[FILL: winners_losers.package.2027.gain_share]] | [[FILL: winners_losers.package.2027.lose_share]] | [[FILL: winners_losers.package.2027.little_change]] |
| 2028-29 | [[FILL: winners_losers.package.2028.gain_share]] | [[FILL: winners_losers.package.2028.lose_share]] | [[FILL: winners_losers.package.2028.little_change]] |
| 2029-30 | [[FILL: winners_losers.package.2029.gain_share]] | [[FILL: winners_losers.package.2029.lose_share]] | [[FILL: winners_losers.package.2029.little_change]] |
| 2030-31 | [[FILL: winners_losers.package.2030.gain_share]] | [[FILL: winners_losers.package.2030.lose_share]] | [[FILL: winners_losers.package.2030.little_change]] |
| 2031-32 | [[FILL: winners_losers.package.2031.gain_share]] | [[FILL: winners_losers.package.2031.lose_share]] | [[FILL: winners_losers.package.2031.little_change]] |

A household gains or loses when its net income changes by more than £1 a year.

[[FILL: one or two sentences on who gains and loses, and which measure accounts for it]]

### Relative poverty

[[FILL: one to three sentences on poverty, for all people and for children]]

```chart
{
  "type": "bar",
  "title": "Figure 3: Change in relative poverty in Scotland, all measures together",
  "subtitle": "Percentage points, after housing costs. [[FILL: data: poverty, package rows]]",
  "xKey": "year",
  "series": [
    {"key": "all", "name": "All people", "color": "primary"},
    {"key": "children", "name": "Children", "color": "quinary"}
  ],
  "data": [
    {"year": "2027-28"},
    {"year": "2028-29"},
    {"year": "2029-30"},
    {"year": "2030-31"},
    {"year": "2031-32"}
  ],
  "source": "PolicyEngine UK microsimulation, Scottish Budget 2027-28 dashboard",
  "yLabel": "Change in rate (percentage points)",
  "format": {"decimals": 1, "signed": true},
  "valueLabels": false
}
```

**Table 6: People in relative poverty in Scotland, all measures together**

| Year | After housing costs, current law | After housing costs, with the measures | After housing costs, change in people | Before housing costs, current law | Before housing costs, with the measures | Before housing costs, change in people |
| - | -: | -: | -: | -: | -: | -: |
| 2027-28 | [[FILL: poverty.package.all.ahc.2027.baseline_rate]] | [[FILL: poverty.package.all.ahc.2027.reform_rate]] | [[FILL: poverty.package.all.ahc.2027.change_count]] | [[FILL: poverty.package.all.bhc.2027.baseline_rate]] | [[FILL: poverty.package.all.bhc.2027.reform_rate]] | [[FILL: poverty.package.all.bhc.2027.change_count]] |
| 2028-29 | [[FILL: poverty.package.all.ahc.2028.baseline_rate]] | [[FILL: poverty.package.all.ahc.2028.reform_rate]] | [[FILL: poverty.package.all.ahc.2028.change_count]] | [[FILL: poverty.package.all.bhc.2028.baseline_rate]] | [[FILL: poverty.package.all.bhc.2028.reform_rate]] | [[FILL: poverty.package.all.bhc.2028.change_count]] |
| 2029-30 | [[FILL: poverty.package.all.ahc.2029.baseline_rate]] | [[FILL: poverty.package.all.ahc.2029.reform_rate]] | [[FILL: poverty.package.all.ahc.2029.change_count]] | [[FILL: poverty.package.all.bhc.2029.baseline_rate]] | [[FILL: poverty.package.all.bhc.2029.reform_rate]] | [[FILL: poverty.package.all.bhc.2029.change_count]] |
| 2030-31 | [[FILL: poverty.package.all.ahc.2030.baseline_rate]] | [[FILL: poverty.package.all.ahc.2030.reform_rate]] | [[FILL: poverty.package.all.ahc.2030.change_count]] | [[FILL: poverty.package.all.bhc.2030.baseline_rate]] | [[FILL: poverty.package.all.bhc.2030.reform_rate]] | [[FILL: poverty.package.all.bhc.2030.change_count]] |
| 2031-32 | [[FILL: poverty.package.all.ahc.2031.baseline_rate]] | [[FILL: poverty.package.all.ahc.2031.reform_rate]] | [[FILL: poverty.package.all.ahc.2031.change_count]] | [[FILL: poverty.package.all.bhc.2031.baseline_rate]] | [[FILL: poverty.package.all.bhc.2031.reform_rate]] | [[FILL: poverty.package.all.bhc.2031.change_count]] |

**Table 7: Children in relative poverty in Scotland, all measures together**

| Year | After housing costs, current law | After housing costs, with the measures | After housing costs, change in children | Before housing costs, current law | Before housing costs, with the measures | Before housing costs, change in children |
| - | -: | -: | -: | -: | -: | -: |
| 2027-28 | [[FILL: poverty.package.children.ahc.2027.baseline_rate]] | [[FILL: poverty.package.children.ahc.2027.reform_rate]] | [[FILL: poverty.package.children.ahc.2027.change_count]] | [[FILL: poverty.package.children.bhc.2027.baseline_rate]] | [[FILL: poverty.package.children.bhc.2027.reform_rate]] | [[FILL: poverty.package.children.bhc.2027.change_count]] |
| 2028-29 | [[FILL: poverty.package.children.ahc.2028.baseline_rate]] | [[FILL: poverty.package.children.ahc.2028.reform_rate]] | [[FILL: poverty.package.children.ahc.2028.change_count]] | [[FILL: poverty.package.children.bhc.2028.baseline_rate]] | [[FILL: poverty.package.children.bhc.2028.reform_rate]] | [[FILL: poverty.package.children.bhc.2028.change_count]] |
| 2029-30 | [[FILL: poverty.package.children.ahc.2029.baseline_rate]] | [[FILL: poverty.package.children.ahc.2029.reform_rate]] | [[FILL: poverty.package.children.ahc.2029.change_count]] | [[FILL: poverty.package.children.bhc.2029.baseline_rate]] | [[FILL: poverty.package.children.bhc.2029.reform_rate]] | [[FILL: poverty.package.children.bhc.2029.change_count]] |
| 2030-31 | [[FILL: poverty.package.children.ahc.2030.baseline_rate]] | [[FILL: poverty.package.children.ahc.2030.reform_rate]] | [[FILL: poverty.package.children.ahc.2030.change_count]] | [[FILL: poverty.package.children.bhc.2030.baseline_rate]] | [[FILL: poverty.package.children.bhc.2030.reform_rate]] | [[FILL: poverty.package.children.bhc.2030.change_count]] |
| 2031-32 | [[FILL: poverty.package.children.ahc.2031.baseline_rate]] | [[FILL: poverty.package.children.ahc.2031.reform_rate]] | [[FILL: poverty.package.children.ahc.2031.change_count]] | [[FILL: poverty.package.children.bhc.2031.baseline_rate]] | [[FILL: poverty.package.children.bhc.2031.reform_rate]] | [[FILL: poverty.package.children.bhc.2031.change_count]] |

A person is in relative poverty when their household's income is below 60% of the UK median in the same year. Changes in the number of people are to the nearest 100. Figures may not subtract exactly because of rounding. Scotland's statutory child poverty targets also use absolute poverty, low income with material deprivation and persistent poverty, which this briefing does not estimate.

### Inequality

The Gini coefficient of household income in Scotland changes by [[FILL: gini_change.package.bhc.2027.value]] before housing costs and by [[FILL: gini_change.package.ahc.2027.value]] after housing costs in 2027-28. [[FILL: one sentence on later years, or delete]]

### Council tax bands

```chart
{
  "type": "bar",
  "title": "Figure 4: Change in household net income by council tax band, all measures together",
  "subtitle": "Average, £ a year per household. Choose a year. [[FILL: data: council_tax_bands.avg_change_gbp]]",
  "xKey": "band",
  "series": [
    {"key": "y2027", "name": "2027-28", "color": "primary"},
    {"key": "y2028", "name": "2028-29", "color": "primary"},
    {"key": "y2029", "name": "2029-30", "color": "primary"},
    {"key": "y2030", "name": "2030-31", "color": "primary"},
    {"key": "y2031", "name": "2031-32", "color": "primary"}
  ],
  "data": [
    {"band": "A"},
    {"band": "B"},
    {"band": "C"},
    {"band": "D"},
    {"band": "E"},
    {"band": "F"},
    {"band": "G"},
    {"band": "H"}
  ],
  "source": "PolicyEngine UK microsimulation, Scottish Budget 2027-28 dashboard",
  "yLabel": "Average change (£ a year)",
  "format": {"decimals": 0, "prefix": "£", "signed": true, "separator": true},
  "select": {"label": "Year", "default": "y2027"}
}
```

Figure 4 shows each band's average across all households in the band in Scotland. [[FILL: one sentence, or delete]]

### Council areas

[[FILL: optional section: --councils includes it once the council check and its disclosure check are signed off; one or two sentences, or delete]]

```chart
{
  "type": "bar",
  "title": "Figure 5: Change in household net income by council area, 2027-28",
  "subtitle": "Average, £ a year per household. Choose a measure. [[FILL: data: council_impact.avg_change_gbp]]",
  "xKey": "council",
  "series": [
    {"key": "m1", "name": "[[FILL: measures.m1.name]]", "color": "primary"},
    {"key": "m2", "name": "[[FILL: measures.m2.name]]", "color": "tertiary"},
    {"key": "sum", "name": "Sum of each measure's own effect", "color": "quinary"}
  ],
  "data": [
    {"council": "Aberdeen City"},
    {"council": "Aberdeenshire"},
    {"council": "Angus"},
    {"council": "Argyll and Bute"},
    {"council": "City of Edinburgh"},
    {"council": "Clackmannanshire"},
    {"council": "Dumfries and Galloway"},
    {"council": "Dundee City"},
    {"council": "East Ayrshire"},
    {"council": "East Dunbartonshire"},
    {"council": "East Lothian"},
    {"council": "East Renfrewshire"},
    {"council": "Falkirk"},
    {"council": "Fife"},
    {"council": "Glasgow City"},
    {"council": "Highland"},
    {"council": "Inverclyde"},
    {"council": "Midlothian"},
    {"council": "Moray"},
    {"council": "Na h-Eileanan Siar"},
    {"council": "North Ayrshire"},
    {"council": "North Lanarkshire"},
    {"council": "Orkney Islands"},
    {"council": "Perth and Kinross"},
    {"council": "Renfrewshire"},
    {"council": "Scottish Borders"},
    {"council": "Shetland Islands"},
    {"council": "South Ayrshire"},
    {"council": "South Lanarkshire"},
    {"council": "Stirling"},
    {"council": "West Dunbartonshire"},
    {"council": "West Lothian"}
  ],
  "source": "PolicyEngine UK microsimulation, Scottish Budget 2027-28 dashboard",
  "yLabel": "Average change (£ a year)",
  "orientation": "horizontal",
  "format": {"decimals": 0, "prefix": "£", "signed": true, "separator": true},
  "select": {"label": "Measure", "default": "m1"}
}
```

Council figures come from a separate local-area dataset, which reweights the Scottish sample to each council, so they do not add up to the Scotland-wide figures exactly. Differences between councils come out narrower than in official figures. [[FILL: if a council tax measure is shown: it follows the council tax bills households report in the survey, not each council's rates; otherwise delete]]

The sum adds up the effects of the measures run one at a time. We do not run the measures together by council, so it leaves out how they interact. It is withheld where any of its parts is withheld.

### Scottish taxpayers and the rest of the UK

**Table 8: Scottish income taxpayers compared with the rest-of-UK income tax schedule**

| Year | Pay less, current law | Pay more, current law | Pay less, with the measures | Pay more, with the measures |
| - | -: | -: | -: | -: |
| 2027-28 | [[FILL: scotland_vs_rest_of_uk.current_law.2027.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2027.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2027.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2027.share_paying_more]] |
| 2028-29 | [[FILL: scotland_vs_rest_of_uk.current_law.2028.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2028.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2028.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2028.share_paying_more]] |
| 2029-30 | [[FILL: scotland_vs_rest_of_uk.current_law.2029.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2029.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2029.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2029.share_paying_more]] |
| 2030-31 | [[FILL: scotland_vs_rest_of_uk.current_law.2030.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2030.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2030.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2030.share_paying_more]] |
| 2031-32 | [[FILL: scotland_vs_rest_of_uk.current_law.2031.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2031.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2031.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2031.share_paying_more]] |

The remaining taxpayers pay within £1 a year of the same. The comparison changes only the income tax schedule and holds everything else as in Scotland.

```chart
{
  "type": "bar",
  "title": "Figure 6: Income tax in Scotland less income tax on the rest-of-UK schedule, single adult, 2027-28",
  "subtitle": "£ a year, by gross earnings; above zero, more tax in Scotland. [[FILL: data: income_tax_curve, each Scottish column less rest_of_uk]]",
  "xKey": "gross",
  "series": [
    {"key": "scotland_current_law", "name": "Current law", "color": "quinary"},
    {"key": "scotland_with_measures", "name": "With the measures", "color": "primary"}
  ],
  "data": [
    {"gross": "£20k"},
    {"gross": "£30k"},
    {"gross": "£40k"},
    {"gross": "£50k"},
    {"gross": "£60k"},
    {"gross": "£70k"},
    {"gross": "£80k"},
    {"gross": "£90k"},
    {"gross": "£100k"},
    {"gross": "£110k"},
    {"gross": "£120k"},
    {"gross": "£130k"},
    {"gross": "£140k"},
    {"gross": "£150k"}
  ],
  "source": "PolicyEngine UK microsimulation, Scottish Budget 2027-28 dashboard",
  "yLabel": "Difference in income tax (£ a year)",
  "format": {"decimals": 0, "prefix": "£", "signed": true, "separator": true},
  "valueLabels": false
}
```

## Example households

**Table 9: Net income of example households, 2027-28 (£ a year)**

| Household | Current law | With the measures | Change | With the measures, on the rest-of-UK income tax schedule | With the measures, less rest-of-UK schedule |
| - | -: | -: | -: | -: | -: |
| [[FILL: households.single_25k.label]] | [[FILL: households.single_25k.2027.baseline_net_income]] | [[FILL: households.single_25k.2027.reform_net_income]] | [[FILL: households.single_25k.2027.change]] | [[FILL: households.single_25k.2027.rest_of_uk_net_income]] | [[FILL: households.single_25k.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.single_45k.label]] | [[FILL: households.single_45k.2027.baseline_net_income]] | [[FILL: households.single_45k.2027.reform_net_income]] | [[FILL: households.single_45k.2027.change]] | [[FILL: households.single_45k.2027.rest_of_uk_net_income]] | [[FILL: households.single_45k.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.single_60k.label]] | [[FILL: households.single_60k.2027.baseline_net_income]] | [[FILL: households.single_60k.2027.reform_net_income]] | [[FILL: households.single_60k.2027.change]] | [[FILL: households.single_60k.2027.rest_of_uk_net_income]] | [[FILL: households.single_60k.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.single_100k.label]] | [[FILL: households.single_100k.2027.baseline_net_income]] | [[FILL: households.single_100k.2027.reform_net_income]] | [[FILL: households.single_100k.2027.change]] | [[FILL: households.single_100k.2027.rest_of_uk_net_income]] | [[FILL: households.single_100k.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.couple_two_children_uc.label]] | [[FILL: households.couple_two_children_uc.2027.baseline_net_income]] | [[FILL: households.couple_two_children_uc.2027.reform_net_income]] | [[FILL: households.couple_two_children_uc.2027.change]] | [[FILL: households.couple_two_children_uc.2027.rest_of_uk_net_income]] | [[FILL: households.couple_two_children_uc.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.lone_parent_under_one.label]] | [[FILL: households.lone_parent_under_one.2027.baseline_net_income]] | [[FILL: households.lone_parent_under_one.2027.reform_net_income]] | [[FILL: households.lone_parent_under_one.2027.change]] | [[FILL: households.lone_parent_under_one.2027.rest_of_uk_net_income]] | [[FILL: households.lone_parent_under_one.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.pensioner_full_state_pension.label]] | [[FILL: households.pensioner_full_state_pension.2027.baseline_net_income]] | [[FILL: households.pensioner_full_state_pension.2027.reform_net_income]] | [[FILL: households.pensioner_full_state_pension.2027.change]] | [[FILL: households.pensioner_full_state_pension.2027.rest_of_uk_net_income]] | [[FILL: households.pensioner_full_state_pension.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.carer_part_time.label]] | [[FILL: households.carer_part_time.2027.baseline_net_income]] | [[FILL: households.carer_part_time.2027.reform_net_income]] | [[FILL: households.carer_part_time.2027.change]] | [[FILL: households.carer_part_time.2027.rest_of_uk_net_income]] | [[FILL: households.carer_part_time.2027.scotland_minus_rest_of_uk]] |

These are constructed households, not households in the survey. Each claims every benefit it is eligible for, and net income is after council tax, from Scotland's average Band D charge and the household's band. [[FILL: one or two sentences, or delete]]

## Measure by measure

**[[FILL: measures.m1.name]].** [[FILL: what m1 changes, with its dates and a gov.scot link]] We estimate [[FILL: m1: a cost or yield in 2027-28]] and [[FILL: m1: a cost or yield in 2031-32]]. In 2027-28 it changes average net income by [[FILL: decile_impact.m1.2027.1.avg_change_gbp]] a year in the lowest income decile and by [[FILL: decile_impact.m1.2027.10.avg_change_gbp]] in the highest. Run on its own, it takes the share of people in relative poverty after housing costs from [[FILL: poverty.m1.all.ahc.2027.baseline_rate]] to [[FILL: poverty.m1.all.ahc.2027.reform_rate]] in 2027-28. Run on its own, it takes the share of children in relative poverty after housing costs from [[FILL: poverty.m1.children.ahc.2027.baseline_rate]] to [[FILL: poverty.m1.children.ahc.2027.reform_rate]] in 2027-28. [[FILL: a caveat for m1, from its caveats and basis_note, or delete]]

**[[FILL: measures.m2.name]].** [[FILL: what m2 changes, with its dates and a gov.scot link]] We estimate [[FILL: m2: a cost or yield in 2027-28]] and [[FILL: m2: a cost or yield in 2031-32]]. In 2027-28 it changes average net income by [[FILL: decile_impact.m2.2027.1.avg_change_gbp]] a year in the lowest income decile and by [[FILL: decile_impact.m2.2027.10.avg_change_gbp]] in the highest. Run on its own, it takes the share of people in relative poverty after housing costs from [[FILL: poverty.m2.all.ahc.2027.baseline_rate]] to [[FILL: poverty.m2.all.ahc.2027.reform_rate]] in 2027-28. Run on its own, it takes the share of children in relative poverty after housing costs from [[FILL: poverty.m2.children.ahc.2027.baseline_rate]] to [[FILL: poverty.m2.children.ahc.2027.reform_rate]] in 2027-28. [[FILL: a caveat for m2, from its caveats and basis_note, or delete]]

## How our estimates compare with the official costings

We compare each measure with the Scottish Fiscal Commission's costing. [[FILL: a sentence linking the Commission's December 2026 publication]] Our estimates are static. Where the costing is static, we compare ours with it, and show the Commission's figure after behaviour beside it where we have one. Where the costing is a figure after behaviour, we compare ours with that, and the difference includes the behaviour ours leaves out.

**Table 10: PolicyEngine and Scottish Fiscal Commission costings by measure (£ million)**

| Measure | Estimate | 2027-28 | 2028-29 | 2029-30 | 2030-31 | 2031-32 |
| - | - | -: | -: | -: | -: | -: |
| [[FILL: measures.m1.name]] | PolicyEngine, static | [[FILL: m1.2027.value_bn]] | [[FILL: m1.2028.value_bn]] | [[FILL: m1.2029.value_bn]] | [[FILL: m1.2030.value_bn]] | [[FILL: m1.2031.value_bn]] |
| [[FILL: measures.m1.name]] | Commission, static | [[FILL: m1.2027.official static]] | [[FILL: m1.2028.official static]] | [[FILL: m1.2029.official static]] | [[FILL: m1.2030.official static]] | [[FILL: m1.2031.official static]] |
| [[FILL: measures.m1.name]] | Commission, after behaviour | [[FILL: m1.2027.official after behaviour]] | [[FILL: m1.2028.official after behaviour]] | [[FILL: m1.2029.official after behaviour]] | [[FILL: m1.2030.official after behaviour]] | [[FILL: m1.2031.official after behaviour]] |
| [[FILL: measures.m2.name]] | PolicyEngine, static | [[FILL: m2.2027.value_bn]] | [[FILL: m2.2028.value_bn]] | [[FILL: m2.2029.value_bn]] | [[FILL: m2.2030.value_bn]] | [[FILL: m2.2031.value_bn]] |
| [[FILL: measures.m2.name]] | Commission, static | [[FILL: m2.2027.official static]] | [[FILL: m2.2028.official static]] | [[FILL: m2.2029.official static]] | [[FILL: m2.2030.official static]] | [[FILL: m2.2031.official static]] |
| [[FILL: measures.m2.name]] | Commission, after behaviour | [[FILL: m2.2027.official after behaviour]] | [[FILL: m2.2028.official after behaviour]] | [[FILL: m2.2029.official after behaviour]] | [[FILL: m2.2030.official after behaviour]] | [[FILL: m2.2031.official after behaviour]] |

A negative number is a cost. A cell reads "not available" where our record of the costings has no figure on that basis.

Why each differs:

- **[[FILL: measures.m1.name]].** [[FILL: m1 reason, from the costings file's reason column]]
- **[[FILL: measures.m2.name]].** [[FILL: m2 reason, from the costings file's reason column]]

## The outlook under current law

Our baseline projects incomes in Scotland under current law, on the OBR's October 2026 forecast, before any measure in the statement.

```chart
{
  "type": "bar",
  "title": "Figure 7: Relative poverty in Scotland under current law",
  "subtitle": "Share of each group after housing costs, 2024-25 to 2031-32, before any measure in the Budget. [[FILL: data: outlook.json poverty]]",
  "xKey": "year",
  "series": [
    {"key": "all", "name": "All people", "color": "primary"},
    {"key": "children", "name": "Children", "color": "quinary"}
  ],
  "data": [
    {"year": "2024-25"},
    {"year": "2025-26"},
    {"year": "2026-27"},
    {"year": "2027-28"},
    {"year": "2028-29"},
    {"year": "2029-30"},
    {"year": "2030-31"},
    {"year": "2031-32"}
  ],
  "source": "PolicyEngine UK microsimulation, Scottish Budget 2027-28 dashboard, current-law outlook",
  "yLabel": "Share of the group (%)",
  "format": {"decimals": 1, "suffix": "%"},
  "valueLabels": false
}
```

**Table 11: Median income in Scotland under current law**

| Year | After housing costs (£ a year) | Before housing costs (£ a year) |
| - | -: | -: |
| 2024-25 | [[FILL: outlook.median_income.2024.ahc]] | [[FILL: outlook.median_income.2024.bhc]] |
| 2025-26 | [[FILL: outlook.median_income.2025.ahc]] | [[FILL: outlook.median_income.2025.bhc]] |
| 2026-27 | [[FILL: outlook.median_income.2026.ahc]] | [[FILL: outlook.median_income.2026.bhc]] |
| 2027-28 | [[FILL: outlook.median_income.2027.ahc]] | [[FILL: outlook.median_income.2027.bhc]] |
| 2028-29 | [[FILL: outlook.median_income.2028.ahc]] | [[FILL: outlook.median_income.2028.bhc]] |
| 2029-30 | [[FILL: outlook.median_income.2029.ahc]] | [[FILL: outlook.median_income.2029.bhc]] |
| 2030-31 | [[FILL: outlook.median_income.2030.ahc]] | [[FILL: outlook.median_income.2030.bhc]] |
| 2031-32 | [[FILL: outlook.median_income.2031.ahc]] | [[FILL: outlook.median_income.2031.bhc]] |

**Table 12: Relative poverty in Scotland under current law**

| Year | All people, after housing costs | All people, before housing costs | Children, after housing costs | Children, before housing costs |
| - | -: | -: | -: | -: |
| 2024-25 | [[FILL: outlook.poverty.2024.relative_ahc.all]] | [[FILL: outlook.poverty.2024.relative_bhc.all]] | [[FILL: outlook.poverty.2024.relative_ahc.children]] | [[FILL: outlook.poverty.2024.relative_bhc.children]] |
| 2025-26 | [[FILL: outlook.poverty.2025.relative_ahc.all]] | [[FILL: outlook.poverty.2025.relative_bhc.all]] | [[FILL: outlook.poverty.2025.relative_ahc.children]] | [[FILL: outlook.poverty.2025.relative_bhc.children]] |
| 2026-27 | [[FILL: outlook.poverty.2026.relative_ahc.all]] | [[FILL: outlook.poverty.2026.relative_bhc.all]] | [[FILL: outlook.poverty.2026.relative_ahc.children]] | [[FILL: outlook.poverty.2026.relative_bhc.children]] |
| 2027-28 | [[FILL: outlook.poverty.2027.relative_ahc.all]] | [[FILL: outlook.poverty.2027.relative_bhc.all]] | [[FILL: outlook.poverty.2027.relative_ahc.children]] | [[FILL: outlook.poverty.2027.relative_bhc.children]] |
| 2028-29 | [[FILL: outlook.poverty.2028.relative_ahc.all]] | [[FILL: outlook.poverty.2028.relative_bhc.all]] | [[FILL: outlook.poverty.2028.relative_ahc.children]] | [[FILL: outlook.poverty.2028.relative_bhc.children]] |
| 2029-30 | [[FILL: outlook.poverty.2029.relative_ahc.all]] | [[FILL: outlook.poverty.2029.relative_bhc.all]] | [[FILL: outlook.poverty.2029.relative_ahc.children]] | [[FILL: outlook.poverty.2029.relative_bhc.children]] |
| 2030-31 | [[FILL: outlook.poverty.2030.relative_ahc.all]] | [[FILL: outlook.poverty.2030.relative_bhc.all]] | [[FILL: outlook.poverty.2030.relative_ahc.children]] | [[FILL: outlook.poverty.2030.relative_bhc.children]] |
| 2031-32 | [[FILL: outlook.poverty.2031.relative_ahc.all]] | [[FILL: outlook.poverty.2031.relative_bhc.all]] | [[FILL: outlook.poverty.2031.relative_ahc.children]] | [[FILL: outlook.poverty.2031.relative_bhc.children]] |

Median income is equivalised household net income, in [[FILL: outlook.json price_base]] prices. [[FILL: one or two sentences on the path, or delete]]

## Measures outside our estimates

**Table 13: Measures we don't model**

| Measure | Why | Scottish Fiscal Commission, first year (£ million) |
| - | - | -: |
| [[FILL: measures.u1.name]] | [[FILL: measures.u1.reason]] | [[FILL: u1.2027.official]] |
| [[FILL: measures.u2.name]] | [[FILL: measures.u2.reason]] | [[FILL: u2.2027.official]] |

Our baseline leaves out some current Scottish payments, which the model has no variables for: Child Winter Heating Payment, Winter Heating Payment, Best Start Grant and Best Start Foods, Young Carer Grant, Job Start Payment and Carer Additional Person Payment. It leaves out council tax Bands I and J, which apply from April 2028 to homes worth over £1 million. It also leaves out the £100 credit on council tax accounts announced on 30 November 2026, which falls in 2026-27, before the Budget's years.

## Limitations

These results:

- hold behaviour fixed: people work, earn, save and spend as they would without the measures;
- cover only the measures in Table 1, and no spending other than cash payments to households;
- rest on a baseline without the payments listed above, so the baseline incomes of some low-income families run below their actual incomes;
- treat Adult Disability Payment as Personal Independence Payment, and are not calibrated to Social Security Scotland's caseloads for Adult Disability Payment and Carer Support Payment;
- [[FILL: the baseline's benefit cap mitigation as decided for the final run, from METHOD, Baseline]];
- [[FILL: the start date the baseline gives the under-one premium, from METHOD, Baseline, or delete if the statement sets it]];
- [[FILL: further limits that apply to the published measures, from their caveats, or delete]];
- use the council tax bill each survey household reports, and cover main homes only.

## Methodology

Our estimates come from PolicyEngine's [Scottish Budget 2027-28 dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28): build b891aa69, policyengine-uk 2.179.2, certified in policyengine 6.20.3. The data are [Microcosm UK](https://www.policyengine.org/uk/model/data), built from 2024-25 survey data and projected to each year. Prices and earnings follow the Office for Budget Responsibility's [October 2026 Economic and fiscal outlook](https://obr.uk/efo/economic-and-fiscal-outlook-october-2026/) in every simulation, with and without the measures; the Scottish Fiscal Commission's costings rest on its own December 2026 forecast.

- **Static.** Each estimate holds behaviour fixed.
- **Years.** Each figure is for a fiscal year, April to March, from 2027-28 to 2031-32, in cash terms unless we say otherwise. A change that stops early returns to current law afterwards.
- **Baseline.** Current law and the decisions in Table 2.
- **Net income.** Earnings, pensions, other income and benefits, less direct taxes, council tax, student loan repayments and pension contributions.
- **Withheld figures.** We withhold a figure that rests on fewer than [[FILL: meta.disclosure_floor and headline_floor]] survey households. Where the parts of one run add up to a total, as a measure's deciles add up to its cost, we withhold other parts with it, so that the total less the parts shown does not give it back. The tables read "withheld" in its place, and a chart has no bar there and says so.

Every PolicyEngine figure in this briefing comes from the dashboard's published results (SHA-256 starting [[FILL: receipt.json results_sha256]]). Every official costing comes from the Scottish Budget 2027-28 documents or the Scottish Fiscal Commission's December 2026 publication, linked above.

[[FILL: funding line, if any]]
