> [[FILL: delete this note before release. Draft template: no figure here is a result. render_post.py fills each double-bracket marker from PolicyEngine's published results]]

In the Scottish Budget on 3 December 2026, the Finance Secretary [[FILL: the statement in one sentence: the household measures, linked to the gov.scot Budget document]] This briefing sets out what the [[FILL: count of measures with figures]] for households in our [Scottish Budget 2027-28 dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28) would do, how our estimates compare with the Scottish Fiscal Commission's costings, and which measures we don't model.

Key results for Scotland, from PolicyEngine's static microsimulation:

- [[FILL: sentence on cost in the first and the last year]]
- In 2027-28, average household net income changes by [[FILL: decile_impact.package.2027.1.avg_change_gbp]] a year in the lowest income decile and by [[FILL: decile_impact.package.2027.10.avg_change_gbp]] in the highest.
- In 2027-28, [[FILL: winners_losers.package.2027.gain_share]] of people live in households whose net income rises by more than £1 a year, and [[FILL: winners_losers.package.2027.lose_share]] in households whose net income falls by more than £1.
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

In the baseline, the starter and basic rate income tax thresholds rise with CPI inflation. Council tax bills rise by about 3.7% in 2027-28, the rise in each bill that the OBR's forecast of Scottish council tax receipts implies.

The dashboard's [pre-measures forecast](https://www.policyengine.org/uk/budgets/scottish-2027-28?tab=outlook) shows incomes and poverty in Scotland under the baseline, before any measure.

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

| | 2027-28 | 2028-29 | 2029-30 | 2030-31 | 2031-32 |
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

### Inequality

The Gini coefficient of household income in Scotland changes by [[FILL: gini_change.package.bhc.2027.value]] before housing costs and by [[FILL: gini_change.package.ahc.2027.value]] after housing costs in 2027-28. [[FILL: one sentence on later years, or delete]]

### Scottish taxpayers and the rest of the UK

**Table 6: Scottish income taxpayers compared with the rest-of-UK income tax schedule**

| Year | Pay less, current law | Pay more, current law | Pay less, with the measures | Pay more, with the measures |
| - | -: | -: | -: | -: |
| 2027-28 | [[FILL: scotland_vs_rest_of_uk.current_law.2027.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2027.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2027.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2027.share_paying_more]] |
| 2028-29 | [[FILL: scotland_vs_rest_of_uk.current_law.2028.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2028.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2028.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2028.share_paying_more]] |
| 2029-30 | [[FILL: scotland_vs_rest_of_uk.current_law.2029.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2029.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2029.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2029.share_paying_more]] |
| 2030-31 | [[FILL: scotland_vs_rest_of_uk.current_law.2030.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2030.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2030.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2030.share_paying_more]] |
| 2031-32 | [[FILL: scotland_vs_rest_of_uk.current_law.2031.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.current_law.2031.share_paying_more]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2031.share_paying_less]] | [[FILL: scotland_vs_rest_of_uk.with_measures.2031.share_paying_more]] |

The remaining taxpayers pay within £1 a year of the same. The comparison changes only the income tax schedule and holds everything else as in Scotland.

## Example households

**Table 7: Net income of example households, 2027-28 (£ a year)**

| Household | Current law | With the measures | Change | With the measures, on the rest-of-UK income tax schedule | With the measures, less rest-of-UK schedule |
| - | -: | -: | -: | -: | -: |
| [[FILL: households.single_25k.label]] | [[FILL: households.single_25k.2027.baseline_net_income]] | [[FILL: households.single_25k.2027.reform_net_income]] | [[FILL: households.single_25k.2027.change]] | [[FILL: households.single_25k.2027.rest_of_uk_net_income]] | [[FILL: households.single_25k.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.single_45k.label]] | [[FILL: households.single_45k.2027.baseline_net_income]] | [[FILL: households.single_45k.2027.reform_net_income]] | [[FILL: households.single_45k.2027.change]] | [[FILL: households.single_45k.2027.rest_of_uk_net_income]] | [[FILL: households.single_45k.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.single_60k.label]] | [[FILL: households.single_60k.2027.baseline_net_income]] | [[FILL: households.single_60k.2027.reform_net_income]] | [[FILL: households.single_60k.2027.change]] | [[FILL: households.single_60k.2027.rest_of_uk_net_income]] | [[FILL: households.single_60k.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.single_100k.label]] | [[FILL: households.single_100k.2027.baseline_net_income]] | [[FILL: households.single_100k.2027.reform_net_income]] | [[FILL: households.single_100k.2027.change]] | [[FILL: households.single_100k.2027.rest_of_uk_net_income]] | [[FILL: households.single_100k.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.couple_two_children_uc.label]] | [[FILL: households.couple_two_children_uc.2027.baseline_net_income]] | [[FILL: households.couple_two_children_uc.2027.reform_net_income]] | [[FILL: households.couple_two_children_uc.2027.change]] | [[FILL: households.couple_two_children_uc.2027.rest_of_uk_net_income]] | [[FILL: households.couple_two_children_uc.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.lone_parent_under_one.label]] | [[FILL: households.lone_parent_under_one.2027.baseline_net_income]] | [[FILL: households.lone_parent_under_one.2027.reform_net_income]] | [[FILL: households.lone_parent_under_one.2027.change]] | [[FILL: households.lone_parent_under_one.2027.rest_of_uk_net_income]] | [[FILL: households.lone_parent_under_one.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.landlord_45k.label]] | [[FILL: households.landlord_45k.2027.baseline_net_income]] | [[FILL: households.landlord_45k.2027.reform_net_income]] | [[FILL: households.landlord_45k.2027.change]] | [[FILL: households.landlord_45k.2027.rest_of_uk_net_income]] | [[FILL: households.landlord_45k.2027.scotland_minus_rest_of_uk]] |
| [[FILL: households.carer_part_time.label]] | [[FILL: households.carer_part_time.2027.baseline_net_income]] | [[FILL: households.carer_part_time.2027.reform_net_income]] | [[FILL: households.carer_part_time.2027.change]] | [[FILL: households.carer_part_time.2027.rest_of_uk_net_income]] | [[FILL: households.carer_part_time.2027.scotland_minus_rest_of_uk]] |

These are constructed households, not households in the survey. Each claims every benefit it is eligible for, and net income is after council tax, from Scotland's average Band D charge and the household's band. [[FILL: one or two sentences, or delete]]
The landlord's rental profit is after allowable expenses, with no mortgage interest, and the rest-of-UK schedule taxes it at 24%, 44% and 49%.

## Measure by measure

[[FILL: links to the companion posts that are live: Scottish income tax and the rest of the UK; Scottish property income rates; the Scottish Child Payment; mitigating UK benefit rules in Scotland; council tax by band]]

**[[FILL: measures.m1.name]].** [[FILL: what m1 changes, with its dates and a gov.scot link]] We estimate [[FILL: m1: a cost or yield in 2027-28]] and [[FILL: m1: a cost or yield in 2031-32]]. In 2027-28 it changes average net income by [[FILL: decile_impact.m1.2027.1.avg_change_gbp]] a year in the lowest income decile and by [[FILL: decile_impact.m1.2027.10.avg_change_gbp]] in the highest. [[FILL: a caveat for m1, from its caveats and basis_note, or delete]]

**[[FILL: measures.m2.name]].** [[FILL: what m2 changes, with its dates and a gov.scot link]] We estimate [[FILL: m2: a cost or yield in 2027-28]] and [[FILL: m2: a cost or yield in 2031-32]]. In 2027-28 it changes average net income by [[FILL: decile_impact.m2.2027.1.avg_change_gbp]] a year in the lowest income decile and by [[FILL: decile_impact.m2.2027.10.avg_change_gbp]] in the highest. [[FILL: a caveat for m2, from its caveats and basis_note, or delete]]

## How our estimates compare with the official costings

We compare each measure with the Scottish Fiscal Commission's costing. [[FILL: a sentence linking the Commission's December 2026 publication]] Our estimates are static. Where the costing is static, we compare ours with it, and show the Commission's figure after behaviour beside it where we have one. Where the costing is a figure after behaviour, we compare ours with that, and the difference includes the behaviour ours leaves out.

**Table 8: PolicyEngine and Scottish Fiscal Commission costings by measure (£ million)**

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

## Measures outside our estimates

**Table 9: Measures we don't model**

| Measure | Why | Scottish Fiscal Commission, first year (£ million) |
| - | - | -: |
| [[FILL: measures.u1.name]] | [[FILL: measures.u1.reason]] | [[FILL: u1.2027.official]] |
| [[FILL: measures.u2.name]] | [[FILL: measures.u2.reason]] | [[FILL: u2.2027.official]] |

Our baseline leaves out some current Scottish payments, which the model has no variables for: Child Winter Heating Payment, Winter Heating Payment, Best Start Grant and Best Start Foods, Young Carer Grant, Job Start Payment and Carer Additional Person Payment. It leaves out council tax Bands I and J, which apply from April 2028 to homes worth over £1 million. It also leaves out the £100 credit on council tax accounts [announced on 30 November 2026](https://www.gov.scot/news/support-with-energy-costs-2/) (on our dashboard, the Household Energy Payment, a council tax rebate), which falls in 2026-27, before the Budget's years.

## Limitations

These results:

- hold behaviour fixed: people work, earn, save and spend as they would without the measures;
- cover only the measures in Table 1, and no spending other than cash payments to households;
- give no poverty figures, as too many of them rest on too few survey households to show;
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
- **Net income.** Market income plus benefits, less taxes (council tax among them) and pension contributions, each as policyengine-uk counts it.
- **Withheld figures.** We withhold a figure that rests on fewer than [[FILL: meta.disclosure_floor and headline_floor]] survey households. Where the parts of one run add up to a total, as a measure's deciles add up to its cost, we withhold other parts with it, so that the total less the parts shown does not give it back. The tables read "withheld" in its place, and a chart has no bar there and says so.

Every PolicyEngine figure in this briefing comes from the dashboard's published results (SHA-256 starting [[FILL: receipt.json results_sha256]]). Every official costing comes from the Scottish Budget 2027-28 documents or the Scottish Fiscal Commission's December 2026 publication, linked above.

[[FILL: funding line, if any]]
