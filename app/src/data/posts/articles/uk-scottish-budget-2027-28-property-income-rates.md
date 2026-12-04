From April 2027 the Scottish Parliament can set its own income tax rates on property income, such as profit from letting a home ([Finance Act 2026, section 8](https://www.legislation.gov.uk/ukpga/2026/11/section/8)). In the [Scottish Budget on 3 December 2026](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/), the Scottish Government proposed property income rates six percentage points above the main Scottish rates in every band: 25%, 26%, 27%, 48%, 51% and 54%. The Scottish Parliament sets the rates when it passes the Scottish rate resolution for 2027-28. For the rest of the UK, the UK Government has announced rates of 24%, 44% and 49% on property income from April 2027, four points above its main rates, as our [Autumn Budget 2026 post](https://www.policyengine.org/uk/research/uk-autumn-budget-2026-property-income-tax) sets out.

Key results for 2027-28, from PolicyEngine's household calculations and population estimates:

- The proposed rates raise a Scottish landlord's income tax by 6% of taxable rental profit: £600 a year on £10,000.
- All seven of our example landlords pay more tax on their rental profit in Scotland than they would in England. An employee on £30,000 with £10,000 of rental profit pays £2,699 on that profit in Scotland and £2,400 in England.
- At the main Scottish rates, with no separate property rates, five of the seven would pay less than in England.
- The gap is widest for income between £43,663 and £50,270, where Scotland's 48% meets the rest of the UK's 24%. An employee on £45,000 with £5,000 of rental profit pays £2,400 in Scotland and £1,200 in England.
- PolicyEngine estimates that the rates raise about £90 million in 2027-28 before behavioural responses. The Scottish Fiscal Commission estimates £83 million before them and £76 million after them.

## The proposed rates

Property income sits on top of a taxpayer's earnings and pensions, so their other income decides which rate applies to each pound of rental profit. Where the taxpayer lives decides which schedule applies, not where the property is.

```chart
{
  "type": "bar",
  "title": "Figure 1: Income tax rates on property income by band, 2027-28",
  "subtitle": "% of taxable property income, by the top of each band of total income, with the full personal allowance. The Scottish higher band is split at £50,270, where the rest-of-UK higher rate starts.",
  "xKey": "band",
  "orientation": "horizontal",
  "valueLabels": false,
  "height": 460,
  "series": [
    {"key": "main", "name": "Scotland, main rates", "color": "tertiary"},
    {"key": "budget", "name": "Scotland, proposed property rates", "color": "primary"},
    {"key": "ruk", "name": "Rest of the UK, announced property rates", "color": "quinary"}
  ],
  "data": [
    {"band": "To £16,676", "main": 19, "budget": 25, "ruk": 24},
    {"band": "To £30,117", "main": 20, "budget": 26, "ruk": 24},
    {"band": "To £43,662", "main": 21, "budget": 27, "ruk": 24},
    {"band": "To £50,270", "main": 42, "budget": 48, "ruk": 24},
    {"band": "To £75,000", "main": 42, "budget": 48, "ruk": 44},
    {"band": "To £125,140", "main": 45, "budget": 51, "ruk": 44},
    {"band": "Over £125,140", "main": 48, "budget": 54, "ruk": 49}
  ],
  "source": "Scottish Budget 2027-28, Table 2.01; UK Autumn Budget 2026",
  "format": {"decimals": 0, "suffix": "%"}
}
```

Every proposed Scottish property rate is above the rest-of-UK property rate for the same income: by 1 to 3 points up to £43,662, by 24 points between £43,663 and £50,270, and by 4 to 7 points above that. At the main Scottish rates, the first three bands would be 3 to 5 points below the rest of the UK. The Budget raises the starter and basic band limits with inflation and holds the higher, advanced and top thresholds at their 2026-27 levels.

## Example landlords

We compare the same person in Scotland and in England in 2027-28: a single adult with the same earnings or pension and the same rental profit, taxed on the Scottish or the rest-of-UK schedule. Figure 2 shows the income tax charged on the rental profit.

```chart
{
  "type": "bar",
  "title": "Figure 2: Income tax on rental profit for example landlords, 2027-28",
  "subtitle": "£ a year. Single adults; rental profit after expenses, with no finance costs. England at the UK Government's announced property rates.",
  "xKey": "example",
  "orientation": "horizontal",
  "valueLabels": false,
  "height": 480,
  "series": [
    {"key": "main", "name": "Scotland, main rates", "color": "tertiary"},
    {"key": "budget", "name": "Scotland, proposed rates", "color": "primary"},
    {"key": "england", "name": "England", "color": "quinary"}
  ],
  "data": [
    {"example": "£30k pay, £10k rent", "main": 2099, "budget": 2699, "england": 2400},
    {"example": "£45k pay, £5k rent", "main": 2100, "budget": 2400, "england": 1200},
    {"example": "£50k pay, £15k rent", "main": 6300, "budget": 7200, "england": 6546},
    {"example": "£90k pay, £10k rent", "main": 4500, "budget": 5100, "england": 4400},
    {"example": "£130k pay, £20k rent", "main": 9600, "budget": 10800, "england": 9800},
    {"example": "Retired, £25k rent", "main": 5043, "budget": 6543, "england": 6000},
    {"example": "£20k rent only", "main": 1445, "budget": 1891, "england": 1783}
  ],
  "source": "PolicyEngine UK household calculations, policyengine-uk 2.179.2, certified in policyengine 6.22.0",
  "format": {"decimals": 0, "prefix": "£", "separator": true}
}
```

```chart
{
  "type": "bar",
  "title": "Figure 3: Extra income tax on rental profit in Scotland at the proposed rates, against England, 2027-28",
  "subtitle": "£ a year: tax on the rental profit in Scotland less tax on it in England, for the landlords in Figure 2.",
  "xKey": "example",
  "orientation": "horizontal",
  "series": [
    {"key": "budget", "name": "Scotland less England", "color": "primary"}
  ],
  "data": [
    {"example": "£30k pay, £10k rent", "budget": 299},
    {"example": "£45k pay, £5k rent", "budget": 1200},
    {"example": "£50k pay, £15k rent", "budget": 654},
    {"example": "£90k pay, £10k rent", "budget": 700},
    {"example": "£130k pay, £20k rent", "budget": 1000},
    {"example": "Retired, £25k rent", "budget": 543},
    {"example": "£20k rent only", "budget": 108}
  ],
  "source": "PolicyEngine UK household calculations, policyengine-uk 2.179.2, certified in policyengine 6.22.0",
  "format": {"decimals": 0, "prefix": "£", "separator": true}
}
```

Three patterns run through the examples:

- **Landlords in the first three bands.** The main Scottish rates of 19% to 21% are below the rest-of-UK property rate of 24%, so the employee on £30,000 would pay £301 less than in England on £10,000 of rental profit. At the proposed rates of 25% to 27%, they pay £299 more.
- **Landlords between £43,663 and £50,270.** The employee on £45,000 pays 48% on £5,000 of rental profit in Scotland and 24% in England, £1,200 more.
- **Higher-income landlords.** At the proposed 51% and 54%, the employee on £90,000 pays £700 more than in England and the employee on £130,000 pays £1,000 more.

The retired landlord, on the full new State Pension with £25,000 of rental profit, pays £6,543 on that profit in Scotland and £6,000 in England. The landlord with £20,000 of rental profit and no other income pays tax on £7,430 after the personal allowance: £1,891 in Scotland and £1,783 in England.

## Revenue and who pays

The Scottish Fiscal Commission [estimates](https://fiscalcommission.scot/publications/scotlands-economic-and-fiscal-forecasts-december-2026/) that the six points raise £83 million in 2027-28 before behavioural responses and £76 million after them (Annex A, Figure A.2). PolicyEngine's static estimate is about £90 million. The [Budget document](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/) sets the £76 million against the £69 million by which the Scottish Government estimates the UK's four-point rise reduced the Scottish Budget.

The Budget document says that about 4.5% of Scottish taxpayers receive property income. Our data is calibrated to the Scottish Government's 2023-24 figures for property income, and in it 4.3% of Scottish taxpayers have taxable property income in 2027-28.

```chart
{
  "type": "bar",
  "title": "Figure 4: Average change in household net income from the proposed property income rates by income decile, Scotland, 2027-28",
  "subtitle": "Households in Scotland by decile of equivalised household net income, each decile holding a tenth of the people (1 = lowest). The average covers every household in the decile, with or without property income. Choose pounds a year or the share of net income.",
  "xKey": "decile",
  "series": [
    {"key": "gbp", "name": "£ a year", "color": "primary", "yLabel": "Average change per household (£)", "format": {"decimals": 0, "prefix": "£"}},
    {"key": "pct", "name": "% of net income", "color": "primary", "yLabel": "Average change (% of net income)", "format": {"decimals": 2, "suffix": "%"}}
  ],
  "data": [
    {"decile": "1", "gbp": -35.86, "pct": -0.186},
    {"decile": "2", "gbp": -7.63, "pct": -0.024},
    {"decile": "3", "gbp": -20.44, "pct": -0.054},
    {"decile": "4", "gbp": -8.4, "pct": -0.018},
    {"decile": "5", "gbp": -22.53, "pct": -0.046},
    {"decile": "6", "gbp": -8.71, "pct": -0.016},
    {"decile": "7", "gbp": -37.73, "pct": -0.063},
    {"decile": "8", "gbp": -39.07, "pct": -0.052},
    {"decile": "9", "gbp": -35.86, "pct": -0.046},
    {"decile": "10", "gbp": -135.89, "pct": -0.11}
  ],
  "source": "PolicyEngine estimates, policyengine 6.22.0, Microcosm UK data",
  "valueLabels": false,
  "select": {"label": "Measure", "default": "gbp"}
}
```

Only the highest decile's figure rests on 30 or more survey households whose income changes. Deciles 1, 3, 7, 8 and 9 rest on 10 to 29 and deciles 2, 4, 5 and 6 on fewer than 10, so the figures below the highest decile, and the differences between them, are imprecise.

In our estimates the highest income decile has the largest average reduction, about £136 a year or 0.11% of net income. The other deciles' averages run from £8 to £39 a year; as a share of income the lowest decile's is the largest, at 0.19%, on a small sample. The Scottish Government's [distributional analysis](https://www.gov.scot/publications/scottish-budget-2027-2028-distributional-analysis/pages/4/) finds the policy progressive in cash terms and as a share of income, with an average reduction of around £150 a year in the highest household income decile, and larger average reductions for households headed by someone aged 55 to 74 and for rural households.

## Methodology

The household figures are PolicyEngine UK calculations with policyengine-uk 2.179.2, the version certified in policyengine 6.22.0. The script and results are in our [analysis of the examples](https://github.com/PolicyEngine/uk-scottish-budget-2027-28/pull/72).

- **Landlords.** Each is a constructed single adult, not a survey household. Employees are aged 45; the retired landlord is aged 70 on the full new State Pension of £13,036 a year. Rental profit is after allowable expenses, with no mortgage interest or other finance costs.
- **Scotland.** The band limits are those of [Table 2.01](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/). The model has no parameter for Scottish property rates, so we add 6% of taxable property income to the tax charged at the main Scottish rates. The rise is the same in every band, so this equals charging 25% to 54% band by band.
- **England.** The same person on the rest-of-UK schedule, at the property rates the UK Government has announced for April 2027: 24%, 44% and 49%.
- **Population figures.** The yield and the decile averages are those of our [Scottish Budget 2027-28 dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28), from its [results file](https://github.com/PolicyEngine/uk-scottish-budget-2027-28/blob/9df543032b8c8be77dbcbf93e557765656828015/dashboard/public/data/results.json): a static microsimulation of the Microcosm UK data certified in policyengine 6.22.0 (build 6608c43f), on the same model version, measured against property income taxed at the main Scottish rates. The share of taxpayers with property income is from our [analysis of the income tax comparison](https://github.com/PolicyEngine/uk-scottish-budget-2027-28/pull/68). We count the distinct survey households behind an estimate and publish it only when it rests on at least 3.
- **Static.** Landlords keep the same property and the same rents with and without the proposed rates, and the population figures hold behaviour fixed.
