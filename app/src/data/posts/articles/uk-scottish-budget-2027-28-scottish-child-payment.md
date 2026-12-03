> [[FILL: delete this note before release. Draft companion to the Scottish Budget 2027-28 briefing: the household figures below are computed on current law; every double-bracket marker waits for the statement or the dashboard's population results]]

The [Scottish Child Payment](https://www.mygov.scot/scottish-child-payment) is paid for each child under 16 in a family that receives Universal Credit or another qualifying benefit, at a weekly rate paid every four weeks. Under current law the rate rises with inflation from £28.20 a week in 2026-27 to £29.20 in 2027-28, and a premium takes the payment for a child under one to £40 a week from a date in 2027-28, a decision of the [Scottish Budget 2026-27](https://www.gov.scot/publications/scottish-budget-2026-2027/pages/7/). In the Scottish Budget on 3 December 2026, the Finance Secretary [[FILL: what the statement said on the Scottish Child Payment: the 2027-28 rate, the under-one premium's start date, or no change, linked to the gov.scot Budget document]]

This post sets out what the payment is worth to example families in 2027-28, what a higher rate would add, and how it interacts with two UK rules: the removal of the two-child limit in Universal Credit and the benefit cap. It is a companion to our [briefing on the Budget](https://www.policyengine.org/uk/research/uk-scottish-budget-2027-28-briefing); the [Scottish Budget 2027-28 dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28) has the full results.

Key results, from PolicyEngine's household simulations for 2027-28:

- At £29.20 a week, the payment is worth £1,518 a year for each child aged one to 15, and £3,037 to a couple with two children on Universal Credit.
- Each £1 a week on the standard rate adds £52 a year for each child aged one to 15. A rate of £40 a week, which the Scottish Greens [pledged](https://greens.scot/news/scottish-greens-pledge-major-boost-to-scottish-child-payment) in March 2026 for their manifesto (when the rate was £28.20), would add £1,123 a year for a family with two children and £1,685 for a family with three.
- The payment is outside the benefit cap: a capped family keeps every pound of it, and of any rise.
- A family loses the whole payment when its only qualifying benefit ends. Universal Credit is the only qualifying benefit of our example couple with two children, who lose £3,037 a year when the main earner's pay rises from £68,500 to £68,600.
- [[FILL: the statement's rate in one sentence: if £29.20, say the payment is uprated with inflation and no family's payment changes from current law; otherwise the annual gain for each family in Table 2]]
- [[FILL: if the Budget raises the rate, its cost in 2027-28 against current law at £29.20, £ million, from budgetary_impact for scp_increase in the dashboard's results.json, and say that the change in child poverty from this one measure is too small to estimate reliably from the survey; if the rate stays at £29.20, delete this bullet]]

## The payment in 2027-28

**Table 1: Scottish Child Payment under current law**

| | 2026-27 | 2027-28 |
| - | -: | -: |
| Standard rate, £ a week | 28.20 | 29.20 |
| Child under one, £ a week | 28.20 | 40.00 from the premium's start date |
| Standard rate, £ a year (52 weeks) | 1,466.40 | 1,518.40 |

Sources: Scottish Government, [Scottish Budget 2026-27](https://www.gov.scot/publications/scottish-budget-2026-2027/pages/7/); Scottish Fiscal Commission, [Scotland's Economic and Fiscal Forecasts, January 2026](https://fiscalcommission.scot/wp-content/uploads/2026/02/Scotlands-Economic-and-Fiscal-Forecasts-January-2026-revised-11-02-2026.pdf); policyengine-uk 2.179.2.

The rate rises each April with the previous September's CPI inflation, rounded to the nearest 5p; £29.20 is that rise at the published September 2026 CPI figure. [[FILL: confirm £29.20 against the statement, or give the rate it set]]

The Scottish Government expects the premium to reach around 12,000 children once in place ([Scottish Budget 2026-27](https://www.gov.scot/publications/scottish-budget-2026-2027/pages/7/), citing the Scottish Fiscal Commission), but its start date is not yet fixed. Following the timing in the Commission's January 2026 costing, our baseline pays the premium for half of 2027-28. [[FILL: the start date the statement or the regulations give, and whether the baseline's half year still holds]]

The payment is forecast to cost £485 million in 2026-27, and the Scottish Budget meets all of it, since no block grant adjustment comes with it ([SPICe, 26 November 2026](https://spice-spotlight.scot/2026/11/26/spotlight-on-the-budget-how-the-scottish-budget-is-funded/)). [[FILL: the Scottish Fiscal Commission's December 2026 forecast of Scottish Child Payment spending in 2027-28, linked (the dashboard's results.json has no figure for total spending); if the Budget raises the rate, add the extra cost of scp_increase against £29.20, £ million, from budgetary_impact in results.json, beside the Commission's costing of the change]]

## What it is worth to example families

We model four families in Scotland in 2027-28. Each claims every benefit it is eligible for, and rents its home.

- **Lone parent with a baby:** aged 24, earning £10,000 a year, child under one, rent £6,600 a year, council tax band A.
- **Couple with two children:** aged 34 and 32, one earner on £18,000, children aged 4 and 7, rent £7,800 a year, band B.
- **Lone parent with three children:** aged 30, earning £12,000, children aged 2, 6 and 10, rent £8,400 a year, band B.
- **The same couple with two children, above Universal Credit:** the earner on £68,600 a year.

The first two are example households on our dashboard. Table 2 compares the payment under current law with three illustrative rates for 2027-28; none is a Budget measure unless the statement says so.

**Table 2: Scottish Child Payment and the gain from a higher rate, example families, 2027-28 (£ a year)**

| Family | Payment under current law (£29.20) | Gain at £30 | Gain at £35 | Gain at £40 |
| - | -: | -: | -: | -: |
| Lone parent with a baby | 1,799 | 21 | 151 | 281 |
| Couple with two children, one earner on £18,000 | 3,037 | 83 | 603 | 1,123 |
| Lone parent with three children, earning £12,000 | 4,555 | 125 | 905 | 1,685 |
| Couple with two children, one earner on £68,600 | 0 | 0 | 0 | 0 |

Each gain is the change in household net income. Universal Credit, Child Benefit and Council Tax Reduction are the same in every column: none of them changes with the Scottish Child Payment, so the gain equals the rise in the payment: 52 weeks times the weekly rise, for each child.

```chart
{
  "type": "bar",
  "title": "Figure 1: Gain from a higher Scottish Child Payment, example families, 2027-28",
  "subtitle": "Change in household net income against £29.20 a week, £ a year. Illustrative rates; [[FILL: say which, if any, the Budget set]]",
  "xKey": "family",
  "orientation": "horizontal",
  "valueLabels": false,
  "series": [
    {"key": "r30", "name": "£30 a week", "color": "quinary"},
    {"key": "r35", "name": "£35 a week", "color": "tertiary"},
    {"key": "r40", "name": "£40 a week", "color": "primary"}
  ],
  "data": [
    {"family": "Parent, baby", "r30": 21, "r35": 151, "r40": 281},
    {"family": "Couple, 2 children", "r30": 83, "r35": 603, "r40": 1123},
    {"family": "Parent, 3 children", "r30": 125, "r35": 905, "r40": 1685},
    {"family": "Couple, £68,600", "r30": 0, "r35": 0, "r40": 0}
  ],
  "source": "PolicyEngine UK household simulations, policyengine-uk 2.179.2, OBR October 2026 forecast",
  "format": {"decimals": 0, "prefix": "£"}
}
```

The family with a baby is the exception in Figure 1. Its gain covers 26 weeks of 2027-28, not 52: from the premium's assumed start halfway through the year, a child under one is paid £40 a week at every rate shown, so a higher standard rate raises the baby's payment only before that date. The couple on £68,600 is above Universal Credit and gains nothing.

### The family with a baby

The lone parent's £1,799 is an average over the year, not a rate anyone is paid: £29.20 a week for half of 2027-28 and £40 for the other half, as our baseline assumes for the premium's start. If the premium starts after 2027-28 the payment is £1,518; if it starts on 1 April 2027, £2,080. The model treats the child as under one for the whole year.

In the illustrative rates, the payment for a child under one stays at £40 a week from the premium's start: the premium is the gap between £40 and the standard rate, so it shrinks as the standard rate rises and is nil at £40. That is why the family with a baby gains £281 at £40 a week, half the £562 a family with one older child would gain. If the premium were instead kept at £10.80 on top of a higher standard rate, a baby's payment at £40 would be £50.80 a week from its start date, and the family's gain would be £562.

### Where the payment ends

The payment depends on receiving a [qualifying benefit](https://www.socialsecurity.gov.scot/scottish-child-payment/qualifying-benefits-for-scottish-child-payment), not on income directly: Universal Credit, or Income Support, Pension Credit, income-based Jobseeker's Allowance or income-related Employment and Support Allowance. Universal Credit is our couple's only qualifying benefit, so the payment stops in full when their Universal Credit does. Our couple with two children still receives £9 of Universal Credit a year at £68,500, and so the full £3,037 of Scottish Child Payment; at £68,600 it receives neither, and its net income is £3,015 lower despite the higher pay. Universal Credit reaches this far up the earnings scale for this family because it pays an amount for rent and a child element for each child; a family without rent to pay, or with fewer children, leaves Universal Credit at much lower earnings. A higher rate makes the step larger: at £40 a week it would be £4,160 for this family. Universal Credit is assessed each month, so a family whose pay varies can qualify in some months and not others; our figures are for a full year at steady pay.

## The two-child limit and the benefit cap

**The two-child limit.** Universal Credit has paid a child element for every child since April 2026, when the UK Government removed the two-child limit ([Budget 2025](https://www.gov.uk/government/publications/budget-2025-document/budget-2025-html)). It is in our baseline. For the lone parent with three children earning £12,000, the third child's element is worth £3,775 a year in 2027-28: with the limit, their Universal Credit would be £17,585 instead of £21,360. The Scottish Child Payment has never had a two-child limit and pays the same for each child, so its effect adds to the UK change. The Scottish Conservatives have proposed "a limit of two children for future Scottish Child Payment eligibility" ([Highland Times, 30 November 2026](https://thehighlandtimes.com/findlay-demands-tax-cuts-and-welfare-reform-ahead-of-scottish-budget/)); where it applied, a third child aged one to 15 would go without £1,518 a year at £29.20. We have not modelled the proposal.

**The benefit cap.** The cap limits the total of some benefits a household without much earned income can receive; the Scottish Child Payment is not one of them. If the lone parent with three children did not work, the cap would cut their Universal Credit by £6,406 in 2027-28, and their Scottish Child Payment of £4,555 would be paid in full, as would any rise: £1,685 a year at £40 a week, the same as when they work.

The Scottish Government mitigates the cap through Discretionary Housing Payments. If their council awards one in full, it makes up the whole £6,406, since that is less than their rent. The two-child limit's removal reaches this family only through that payment: with the limit, the cap would cut £2,631 rather than £6,406, and their Universal Credit after the cap would be £18,637 either way. So the £3,775 the removal adds arrives as a larger Discretionary Housing Payment. Councils decide these awards; in our population results the baseline pays a smaller share of each capped family's reduction, set to match councils' spending in 2025-26.

## Child poverty

[[FILL: one or two sentences: the share and number of children in relative poverty after housing costs in Scotland in 2027-28 under current law, from the dashboard's outlook.json (poverty and people_in_poverty: year 2027, measure relative_ahc, group children), and before housing costs too (relative_bhc); the dashboard has no run without the payment, so give no figure for that]]

[[FILL: if the statement changes the rate: one sentence that the change in child poverty from this one measure (scp_increase) is too small to estimate reliably from the survey, so we don't report it; otherwise delete]]

These are modelled poverty rates on our data, not the official Households Below Average Income series that the statutory child poverty targets for 2030-31 use.

## Methodology

The household figures come from PolicyEngine UK household simulations: policyengine-uk 2.179.2, certified in policyengine 6.20.3, run with the same household code as the [Scottish Budget 2027-28 dashboard's](https://www.policyengine.org/uk/budgets/scottish-2027-28) example households. Prices and earnings follow the Office for Budget Responsibility's [October 2026 Economic and fiscal outlook](https://obr.uk/efo/economic-and-fiscal-outlook-october-2026/). The baseline is current law and the decisions listed in our briefing, including the under-one premium for half of 2027-28 and the removal of the two-child limit.

- **Families.** Constructed households, not survey households. Each claims every benefit it is eligible for, including the Scottish Child Payment, and keeps the same circumstances all year. Net income is after council tax, from Scotland's average Band D charge and the household's band, and after the £180 TV licence fee, which the model counts as a household tax.
- **Annual amounts.** A weekly rate times 52.
- **Illustrative rates.** £30, £35 and £40 a week in 2027-28 replace the standard rate for the year; the payment for a child under one stays at £40 a week from the premium's start, as in the dashboard's measure for a higher rate. The £40 rate is the Scottish Greens' [pledge](https://greens.scot/news/scottish-greens-pledge-major-boost-to-scottish-child-payment) of 24 March 2026, made for their manifesto, with at least £55 by 2030. The Fraser of Allander Institute's [analysis of the manifesto](https://fraserofallander.org/2026-scottish-manifesto-analysis-scottish-greens/) (16 April 2026) describes the £40 as an immediate rise and notes that the manifesto does not set out the cost.
- **Benefit cap.** Household examples receive a Discretionary Housing Payment that makes up the cap reduction in full, up to the rent still to be met, as Scottish Government guidance expects for a family that applies. Our population results assume a smaller share.
- **Static.** People work and earn the same at every rate.
- [[FILL: if the post quotes any population figure, one sentence: population figures come from the dashboard's results.json and outlook.json, on Microcosm UK build b891aa69, and a figure resting on fewer than 3 survey households (meta.headline_floor) is withheld; otherwise delete]]
