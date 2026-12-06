The [Scottish Budget 2027-28](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/1/), published on 3 December 2026, sets October 2027 as the start of a higher [Scottish Child Payment](https://www.mygov.scot/scottish-child-payment) for children under one: £40 a week, against a standard rate of £29.20 in 2027-28. The Scottish Government announced the £40 rate in last year's Budget, the [Scottish Budget 2026-27](https://www.gov.scot/publications/scottish-budget-2026-2027/pages/7/), with payment to start in 2027-28 and no date given. This Budget gives the date and allocates £3.5 million for 2027-28. The estimate of 12,000 children is [unchanged](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/6/).

This post shows what the higher rate adds for two example families in 2027-28, and in a full year at 2027-28 rates.

Key results, from PolicyEngine's simulations for 2027-28:

- An eligible child under one receives £10.80 a week more from October 2027: about £281 if eligible for all 26 weeks to the end of March 2028. Over a full year at 2027-28 rates, the difference would be £562.
- A lone parent whose baby is under one all year receives £1,799 of Scottish Child Payment in 2027-28, against £1,518 at the standard rate. A couple with a baby and a four-year-old receives £3,318, against £3,037.
- A family loses the whole payment when it loses entitlement to its last qualifying benefit. The example couple's net income is £3,296 lower with the earner on £68,600 a year than on £68,500, £281 more than at the standard rate.
- PolicyEngine estimates that about 15,000 children receive the higher rate, at a cost of about £4.3 million in 2027-28, against the Scottish Government's 12,000 children and £3.5 million. Our estimate rests on a small sample of survey households.

## What changes and for whom

Social Security Scotland pays the Scottish Child Payment for each child under 16 in a family that receives Universal Credit or another [qualifying benefit](https://www.socialsecurity.gov.scot/scottish-child-payment/qualifying-benefits-for-scottish-child-payment). At present it pays the same weekly rate for every child, every four weeks.

The standard rate rises from £28.20 a week in 2026-27 to £29.20 in April 2027, on the Scottish Fiscal Commission's [December 2026 forecast](https://fiscalcommission.scot/publications/scotlands-economic-and-fiscal-forecasts-december-2026/) (Figure S5.3), which uprates payments by the 3.5% CPI inflation of September 2026. From October 2027 a child under one receives £40 a week, £10.80 more than the standard rate. A child moves to the standard rate at their first birthday. The Commission forecasts a standard rate of £30.20 and an under-one rate of £41.35 in 2028-29.

```chart
{
  "type": "bar",
  "title": "Figure 1: Scottish Child Payment weekly rates",
  "subtitle": "£ a week for each child, from the date shown. April 2028 is the Scottish Fiscal Commission's forecast",
  "xKey": "period",
  "valueLabels": false,
  "series": [
    {"key": "standard", "name": "Child aged one to 15", "color": "tertiary"},
    {"key": "underOne", "name": "Child under one", "color": "primary"}
  ],
  "data": [
    {"period": "Apr 2026", "standard": 28.20, "underOne": 28.20},
    {"period": "Apr 2027", "standard": 29.20, "underOne": 29.20},
    {"period": "Oct 2027", "standard": 29.20, "underOne": 40.00},
    {"period": "Apr 2028", "standard": 30.20, "underOne": 41.35}
  ],
  "source": "Scottish Government, Scottish Budget 2027-28; Scottish Fiscal Commission, Scotland's Economic and Fiscal Forecasts, December 2026, Figure S5.3",
  "format": {"decimals": 2, "prefix": "£"}
}
```

## What it adds for example families

We model two families in Scotland in 2027-28. Each rents its home and claims every benefit it is eligible for.

- **Lone parent with a baby:** aged 24, earning £10,000 a year, rent £6,600 a year.
- **Couple with a baby and an older child:** aged 34 and 32, one earner on £18,000 a year, children aged under one and 4, rent £7,800 a year.

Both families receive Universal Credit, so both receive the Scottish Child Payment. Each has one child under one, so each gains the same amount: £10.80 a week for the baby. That is about £281 in 2027-28 if the baby is eligible for all 26 weeks from October 2027 to March 2028. The £562 is an illustration of a full year at 2027-28 rates, not an amount paid in 2027-28.

```chart
{
  "type": "bar",
  "title": "Figure 2: Scottish Child Payment for two example families",
  "subtitle": "£ a year, at 2027-28 rates. In 2027-28 the under-one rate applies for 26 weeks, from October to March",
  "xKey": "family",
  "orientation": "horizontal",
  "stacked": true,
  "series": [
    {"key": "standard", "name": "At the standard rate, £29.20 a week", "color": "tertiary"},
    {"key": "higher", "name": "Added by the under-one rate", "color": "primary"}
  ],
  "data": [
    {"family": "Lone parent: 2027-28", "standard": 1518.40, "higher": 280.80},
    {"family": "Lone parent: full year", "standard": 1518.40, "higher": 561.60},
    {"family": "Couple: 2027-28", "standard": 3036.80, "higher": 280.80},
    {"family": "Couple: full year", "standard": 3036.80, "higher": 561.60}
  ],
  "source": "PolicyEngine UK household simulations, policyengine 6.22.0 (policyengine-uk 2.179.2)",
  "format": {"decimals": 0, "prefix": "£", "separator": true}
}
```

The lone parent's payment in 2027-28 is £1,799: £29.20 a week for 26 weeks and £40 for 26. The couple's is £3,318, which adds £1,518 for the four-year-old. Universal Credit and Child Benefit do not change with the Scottish Child Payment, so each family's net income rises by the same £281.

These figures assume the baby is under one for the whole of October to March. A baby who turns one during those months receives the higher rate only until that birthday, at £10.80 for each week.

### Where the payment ends

The payment depends on an award of a qualifying benefit, and stops in full when the family loses entitlement to its last one. Universal Credit is the example couple's only qualifying benefit. With the earner on £68,500 a year, the couple is still entitled to £9 a year of Universal Credit, and so receives £3,318 of Scottish Child Payment in 2027-28. On £68,600 its earnings end the Universal Credit award, it receives neither, and its net income is £3,296 lower despite the higher pay. At the standard rate for both children the fall would be £3,015, and in a full year at £40 it is £3,577.

A Universal Credit award that a sanction or a deduction reduces to nothing still counts ([Scottish Child Payment Regulations 2020, regulation 15](https://www.legislation.gov.uk/ssi/2020/351/regulation/15)), so the payment ends only when the entitlement itself does.

Universal Credit reaches this far up the earnings scale for this family because it includes an amount for rent and an element for each child. The couple rents privately for £650 a month, and the model places it in the Lothian rental market area, its default, where the Local Housing Allowance covers that rent. A lower rent, a lower Local Housing Allowance cap or no rent at all ends Universal Credit at lower earnings. The Department for Work and Pensions assesses Universal Credit each month, so a family whose pay varies can qualify in some months and not in others; our figures cover a full year at steady pay.

## The cost and the number of children

The Scottish Government and the Scottish Fiscal Commission publish the cost and the number of children, and we set our own estimate beside theirs.

- **Children:** the Scottish Government and the Scottish Fiscal Commission (Figure S5.9) both put the number receiving the higher rate at 12,000. PolicyEngine estimates about 15,000.
- **Cost in 2027-28:** £3.5 million in the Budget, and £3.4 million in the Commission's forecast (Figure S5.5). The Commission's figure matches the rates: 12,000 children × £10.80 × 26 weeks = £3.4 million. PolicyEngine estimates about £4.3 million.
- **Cost in a full year:** the Commission forecasts £7.0 million in 2028-29, the first full year: 12,000 children × £11.15 × 52 weeks, where £11.15 is the gap between that year's forecast rates. PolicyEngine estimates about £8.6 million for a full year at 2027-28 rates, where the official 12,000 children would give £6.7 million (12,000 × £10.80 × 52 weeks).

```chart
{
  "type": "bar",
  "title": "Figure 3: The under-one rate in 2027-28, official figures and PolicyEngine's estimate",
  "subtitle": "Choose the number of children receiving the higher rate or its cost from October 2027 to March 2028. PolicyEngine's estimate rests on a small sample.",
  "xKey": "source",
  "orientation": "horizontal",
  "series": [
    {"key": "children", "name": "Children", "color": "primary", "yLabel": "Children receiving the higher rate", "format": {"decimals": 0, "separator": true}},
    {"key": "cost", "name": "Cost in 2027-28", "color": "primary", "yLabel": "Cost in 2027-28 (£ million)", "format": {"decimals": 1, "prefix": "£", "suffix": "m"}}
  ],
  "data": [
    {"source": "Scottish Government", "children": 12000, "cost": 3.5},
    {"source": "Fiscal Commission", "children": 12000, "cost": 3.4},
    {"source": "PolicyEngine", "children": 15000, "cost": 4.3}
  ],
  "source": "Scottish Budget 2027-28; Scottish Fiscal Commission, December 2026, Figures S5.5 and S5.9; PolicyEngine estimates, policyengine 6.22.0 (policyengine-uk 2.179.2, Microcosm UK build 6608c43f)",
  "select": {"label": "Measure", "default": "children"}
}
```

Our estimate is about a quarter above the official one on both counts, and all of the gap comes from the number of children: the model pays every one of them the same £10.80 a week for 26 weeks. The estimate rests on a small number of survey households with a child under one who receive the payment (see Methodology), so it is imprecise, and we have not tested whether the gap exceeds sampling variation. We give no estimate by income decile, because some deciles rest on fewer than three survey households.

The Budget plans £499.2 million for the Scottish Child Payment in 2027-28 ([Table 6.07](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/6/)). The higher rate for children under one is 0.7% of that (£3.5 million / £499.2 million).

## Methodology

The household figures come from PolicyEngine UK household simulations: policyengine 6.22.0, which certifies policyengine-uk 2.179.2, with prices and earnings from the Office for Budget Responsibility's [October 2026 Economic and fiscal outlook](https://obr.uk/efo/economic-and-fiscal-outlook-october-2026/). The scripts and results are in our [analysis of the measure](https://github.com/PolicyEngine/uk-scottish-budget-2027-28/pull/67).

- **Families.** We construct the two households; they are not survey households. Each claims every benefit it is eligible for and keeps the same circumstances all year. Both rent privately, the lone parent for £550 a month and the couple for £650, in the model's default rental market area, Lothian. We enter no council tax bill, so net income is before council tax and Council Tax Reduction.
- **Part year.** The model pays a yearly amount and treats the baby as under one all year. For 2027-28 we enter a child under one's rate as £34.60 a week, the average of £29.20 for 26 weeks and £40 for 26. The Budget gives the start as October 2027, and we count October to March as 26 weeks.
- **Population.** We ran the measure on the certified dataset, Microcosm UK build 6608c43f, which policyengine 6.22.0 certifies, for 2027-28, and took 26/52 of the full-year cost. The model treats every child under one who receives the payment as under one for all 26 weeks. We publish an estimate only when it rests on at least 3 survey households, as our dashboard does. The estimate of children and cost rests on 10 to 29 survey households in Scotland with a child under one who receive the payment, out of 30 or more with a child under one, so it is imprecise.
- **Static.** People work, earn and claim the same with and without the higher rate.
