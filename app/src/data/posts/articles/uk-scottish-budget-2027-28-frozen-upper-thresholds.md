> [[FILL: delete this note before release. Draft companion to the Scottish Budget 2027-28 briefing. The household figures are PolicyEngine calculations for the thresholds in the Budget document; the one remaining marker needs a population run that the dashboard does not yet hold]]

The [Scottish Budget 2027-28](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/), published on 3 December 2026, raises the starter and basic rate bands of Scottish income tax with inflation and holds the higher, advanced and top rate thresholds at £43,662, £75,000 and £125,140. The Scottish Budget 2026-27 set that freeze, which runs to 2028-29. This post shows what the freeze adds to income tax in 2027-28 for employees earning between £40,000 and £150,000. Our [post on Scottish income tax against the rest of the UK](https://www.policyengine.org/uk/research/uk-scottish-budget-2027-28-income-tax-rest-of-uk) covers the lower bands and the salary at which a Scottish taxpayer starts to pay more, and our [Scottish Budget 2027-28 briefing](https://www.policyengine.org/uk/research/uk-scottish-budget-2027-28-briefing) covers the measures we model.

Key results for 2027-28:

- In PolicyEngine's household calculations, against thresholds raised by 3.5%, the freeze adds £228 a year to income tax for a single employee earning between £44,746 and £75,000, £293 between £77,177 and £125,140, and £424 from £129,503.
- A Scottish employee on £50,000 pays £1,489 more income tax than on the rest-of-UK schedule, of which the freeze accounts for £228, or 15%. At £150,000 the freeze accounts for £424 of £5,924 (7%).
- The Scottish Fiscal Commission forecasts 896,000 higher, advanced and top rate taxpayers in 2027-28, 27.2% of Scottish taxpayers, up from 825,000 (25.9%) in 2026-27.

## What the freeze adds to a tax bill

The Scottish Government's [ready reckoners](https://www.gov.scot/publications/scottish-budget-2027-2028-scottish-tax-ready-reckoners/pages/3/) put inflationary uprating at 3.5%, the September 2026 Consumer Prices Index rate, and say that it would raise the higher rate threshold by £1,084, which gives £44,746. We compare the Budget's schedule with one that raises all three upper thresholds in that proportion: the higher rate threshold to £44,746, the advanced to £77,177 and the top to £129,503. The last two figures are our derivation.

The freeze adds tax in three steps (Figure 1):

- **Higher rate threshold.** £1,084 of earnings is taxed at 42% and would be taxed at the 21% intermediate rate: £1,084 × 21% = £228.
- **Advanced rate threshold.** £2,177 of earnings is taxed at 45% and would be taxed at 42%: £2,177 × 3% = £65, for £293 in total.
- **Top rate threshold.** £4,363 of earnings is taxed at 48% and would be taxed at 45%: £4,363 × 3% = £131, for £424 in total.

```chart
{
  "type": "line",
  "title": "Figure 1: Extra income tax from the frozen higher, advanced and top rate thresholds, single employee in Scotland, 2027-28",
  "subtitle": "£ a year, against the same thresholds raised by 3.5%",
  "xKey": "gross",
  "xLabel": "Gross earnings",
  "series": [
    {"key": "extra", "name": "Extra income tax from the freeze", "color": "primary"}
  ],
  "data": [
    {"gross": 40000, "extra": 0},
    {"gross": 43662, "extra": 0},
    {"gross": 44746, "extra": 228},
    {"gross": 45000, "extra": 228},
    {"gross": 50000, "extra": 228},
    {"gross": 55000, "extra": 228},
    {"gross": 60000, "extra": 228},
    {"gross": 65000, "extra": 228},
    {"gross": 70000, "extra": 228},
    {"gross": 75000, "extra": 228},
    {"gross": 77177, "extra": 293},
    {"gross": 80000, "extra": 293},
    {"gross": 85000, "extra": 293},
    {"gross": 90000, "extra": 293},
    {"gross": 95000, "extra": 293},
    {"gross": 100000, "extra": 293},
    {"gross": 105000, "extra": 293},
    {"gross": 110000, "extra": 293},
    {"gross": 115000, "extra": 293},
    {"gross": 120000, "extra": 293},
    {"gross": 125000, "extra": 293},
    {"gross": 125140, "extra": 293},
    {"gross": 129503, "extra": 424},
    {"gross": 130000, "extra": 424},
    {"gross": 135000, "extra": 424},
    {"gross": 140000, "extra": 424},
    {"gross": 145000, "extra": 424},
    {"gross": 150000, "extra": 424}
  ],
  "markers": [
    {"x": 43662, "label": "Higher rate threshold, £43,662"},
    {"x": 75000, "label": "Advanced rate threshold, £75,000"},
    {"x": 125140, "label": "Top rate threshold, £125,140"}
  ],
  "yLabel": "Extra income tax (£ a year)",
  "format": {"prefix": "£", "decimals": 0, "separator": true},
  "xFormat": {"prefix": "£", "decimals": 0, "separator": true},
  "source": "PolicyEngine UK household calculations, policyengine-uk 2.179.2"
}
```

## The difference from the rest of the UK

The rest of the UK taxes earnings at 20% up to £50,270, 40% up to £125,140 and 45% above. Table 1 compares the Scottish employee's income tax with the same employee's on that schedule.

**Table 1: Income tax for a single employee in Scotland with the upper thresholds frozen and raised by 3.5%, 2027-28 (£ a year)**

| Gross earnings | Income tax, thresholds as set | Income tax, upper thresholds raised by 3.5% | Extra tax from the freeze | Scotland less rest of the UK, as set | Scotland less rest of the UK, raised by 3.5% | Freeze's share of the difference as set |
| -: | -: | -: | -: | -: | -: | -: |
| £40,000 | £5,544 | £5,544 | £0 | +£58 | +£58 | 0% |
| £45,000 | £6,875 | £6,647 | £228 | +£389 | +£161 | 59% |
| £50,000 | £8,975 | £8,747 | £228 | +£1,489 | +£1,261 | 15% |
| £60,000 | £13,175 | £12,947 | £228 | +£1,743 | +£1,515 | 13% |
| £75,000 | £19,475 | £19,247 | £228 | +£2,043 | +£1,815 | 11% |
| £80,000 | £21,725 | £21,432 | £293 | +£2,293 | +£2,000 | 13% |
| £100,000 | £30,725 | £30,432 | £293 | +£3,293 | +£3,000 | 9% |
| £125,000 | £47,600 | £47,307 | £293 | +£5,168 | +£4,875 | 6% |
| £130,000 | £50,027 | £49,603 | £424 | +£5,324 | +£4,900 | 8% |
| £150,000 | £59,627 | £59,203 | £424 | +£5,924 | +£5,500 | 7% |

The freeze's share is largest just above the higher rate threshold: 59% at £45,000, where Scotland charges 42% and the rest of the UK 20%.

A pay rise moves an employee through the frozen thresholds. An employee who earned £43,000 in 2026-27 paid £95 more income tax than on the rest-of-UK schedule. After a 3.5% pay rise to £44,505, the employee crosses the higher rate threshold and pays £280 more in 2027-28. With the threshold at £44,746, the difference would be £103.

## How many taxpayers pay the higher rates

The Scottish Fiscal Commission's [December 2026 forecast](https://fiscalcommission.scot/publications/scotlands-economic-and-fiscal-forecasts-december-2026/) (Chapter 4 supplementary figures, Figure S4.4) gives the number of taxpayers whose marginal rate falls in each band:

- **Higher rate:** 676,000 in 2027-28, up from 626,000 in 2026-27.
- **Advanced rate:** 166,000, up from 150,000.
- **Top rate:** 53,000, up from 49,000.

The three bands together hold 896,000 of 3.30 million taxpayers in 2027-28 (27.2%), against 825,000 of 3.19 million in 2026-27 (25.9%). The rise of 71,000 reflects earnings growth and a larger number of taxpayers as well as the frozen thresholds. [[FILL: the number of Scottish taxpayers who pay the higher, advanced or top rate in 2027-28 with the thresholds frozen but would not with them raised by 3.5%, and the static yield of the freeze. measures.upper_thresholds_frozen is a ledger entry in results.json (in_baseline true, budgetary_impact null), so it holds no figures: this needs a modelled run of the baseline against the 3.5% schedule above (£44,746, £77,177, £129,503). If no such run is made, delete this marker]]

Two official estimates of the freeze:

- **Revenue.** When the Scottish Government announced the freeze, the Commission [estimated in January 2026](https://fiscalcommission.scot/publications/scotlands-economic-and-fiscal-forecasts-january-2026/) that it would raise £124 million in 2027-28 after behavioural responses: £116 million from the higher rate threshold, £7 million from the advanced and £1 million from the top. Its baseline then raised the higher rate threshold to £44,376, on forecast inflation of 2.3%. The Scottish Government's [ready reckoners](https://www.gov.scot/publications/scottish-budget-2027-2028-scottish-tax-ready-reckoners/pages/2/) estimate that raising the higher rate threshold by £1,000 in 2027-28 would cost £157 million.
- **Households.** The Scottish Government's [distributional analysis](https://www.gov.scot/publications/scottish-budget-2027-2028-distributional-analysis/pages/4/) estimates that the threshold freezes reduce household income in the highest income decile by almost £400 a year on average, and by close to zero in the lowest.

## Methodology

The household figures come from [PolicyEngine UK](https://www.policyengine.org/uk/model), policyengine-uk 2.179.2, the model behind our [Scottish Budget 2027-28 dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28).

- **Households.** Each example is a single adult aged 35 living in Scotland with employment income only and no pension contributions. The rest-of-UK comparison taxes the same person on the rest-of-UK income tax schedule. The thresholds as set are those in Table 2.01 of the Budget document.
- **Thresholds raised by 3.5%.** The Scottish Government's £1,084 is 3.49% of the £31,092 between the £12,570 personal allowance and the higher rate threshold. We apply the same proportion to the £62,430 between the personal allowance and the advanced rate threshold, and to the whole top rate threshold. The Scottish Fiscal Commission's baseline thresholds for later years (Figure S4.1) are consistent with that approach.
- **Static.** The household figures hold earnings and behaviour fixed. We round them to the nearest pound, so they may not subtract exactly.
