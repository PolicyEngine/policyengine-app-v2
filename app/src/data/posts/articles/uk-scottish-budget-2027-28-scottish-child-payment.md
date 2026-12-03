The [Scottish Budget 2027-28](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/1/), published on 3 December 2026, raises the [Scottish Child Payment](https://www.mygov.scot/scottish-child-payment) to £40 a week for children under one from October 2027. The standard rate for a child in 2027-28 is £29.20 a week. The Scottish Government announced the higher rate in the [Scottish Budget 2026-27](https://www.gov.scot/publications/scottish-budget-2026-2027/pages/7/), to be paid in 2027-28 to an estimated 12,000 children. This Budget gives October 2027 as its start and allocates £3.5 million to it in 2027-28. It [repeats](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/6/) the estimate of 12,000 children.

This post shows what the higher rate adds for two example families in 2027-28, and in a full year at 2027-28 rates. It is a companion to our [briefing on the Budget](https://www.policyengine.org/uk/research/uk-scottish-budget-2027-28-briefing).

Key results, from PolicyEngine's household simulations for 2027-28:

- A child under one receives £10.80 a week more from October 2027: £281 over the 26 weeks to the end of March 2028, and £562 over a full year at 2027-28 rates.
- A lone parent with a baby receives £1,799 of Scottish Child Payment in 2027-28, against £1,518 at the standard rate. A couple with a baby and a four-year-old receives £3,318, against £3,037.
- A family loses the whole payment when its only qualifying benefit ends. The example couple's net income is £3,296 lower with the earner on £68,600 a year than on £68,500, £281 more than at the standard rate.
- The survey data behind our model holds 10 households in Scotland with a child under one receiving the payment, below our minimum of 30 for a population estimate. We report the Scottish Government's and the Scottish Fiscal Commission's figures for the cost and the number of children.

## What changes and for whom

Social Security Scotland pays the Scottish Child Payment for each child under 16 in a family that receives Universal Credit or another [qualifying benefit](https://www.socialsecurity.gov.scot/scottish-child-payment/qualifying-benefits-for-scottish-child-payment). It pays one weekly rate for every child, every four weeks.

The standard rate rises from £28.20 a week in 2026-27 to £29.20 in April 2027, on the Scottish Fiscal Commission's [December 2026 forecast](https://fiscalcommission.scot/publications/scotlands-economic-and-fiscal-forecasts-december-2026/) (Figure S5.3), which uprates payments by the 3.5% CPI inflation of September 2026. From October 2027 a child under one receives £40 a week, £10.80 more than the standard rate. A child moves to the standard rate at their first birthday. The Commission forecasts a standard rate of £30.20 and an under-one rate of £41.35 in 2028-29.

```chart
{
  "type": "bar",
  "title": "Figure 1: Scottish Child Payment weekly rates",
  "subtitle": "£ a week for each child. 2028-29 is the Scottish Fiscal Commission's forecast",
  "xKey": "period",
  "valueLabels": false,
  "series": [
    {"key": "standard", "name": "Child aged one to 15", "color": "tertiary"},
    {"key": "underOne", "name": "Child under one", "color": "primary"}
  ],
  "data": [
    {"period": "2026-27", "standard": 28.20, "underOne": 28.20},
    {"period": "Apr to Sep 2027", "standard": 29.20, "underOne": 29.20},
    {"period": "Oct 2027 to Mar 2028", "standard": 29.20, "underOne": 40.00},
    {"period": "2028-29", "standard": 30.20, "underOne": 41.35}
  ],
  "source": "Scottish Government, Scottish Budget 2027-28; Scottish Fiscal Commission, Scotland's Economic and Fiscal Forecasts, December 2026, Figure S5.3",
  "format": {"decimals": 2, "prefix": "£"}
}
```

## What it adds for example families

We model two families in Scotland in 2027-28. Each rents its home and claims every benefit it is eligible for.

- **Lone parent with a baby:** aged 24, earning £10,000 a year, rent £6,600 a year.
- **Couple with a baby and an older child:** aged 34 and 32, one earner on £18,000 a year, children aged under one and 4, rent £7,800 a year.

Both families receive Universal Credit, so both receive the Scottish Child Payment. Each has one child under one, so each gains the same amount: £10.80 a week for the baby.

- **October 2027 to March 2028:** £10.80 × 26 weeks = £281.
- **A full year at 2027-28 rates:** £10.80 × 52 weeks = £562.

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
  "source": "PolicyEngine UK household simulations, policyengine-uk 2.179.2",
  "format": {"decimals": 0, "prefix": "£", "separator": true}
}
```

The lone parent's payment in 2027-28 is £1,799: £29.20 a week for 26 weeks and £40 for 26. The couple's is £3,318, which adds £1,518 for the four-year-old. Universal Credit and Child Benefit do not change with the Scottish Child Payment, so each family's net income rises by the same £281.

These figures assume the baby is under one for the whole of October to March. A baby who turns one during those months receives the higher rate only until that birthday, at £10.80 for each week.

### Where the payment ends

The payment depends on receiving a qualifying benefit, and stops in full when the family's last one does. Universal Credit is the example couple's only qualifying benefit. With the earner on £68,500 a year, the couple still receives £9 of Universal Credit, and so £3,318 of Scottish Child Payment in 2027-28. On £68,600 it receives neither, and its net income is £3,296 lower despite the higher pay. At the standard rate for both children the fall would be £3,015, and in a full year at £40 it is £3,577.

Universal Credit reaches this far up the earnings scale for this family because it includes an amount for rent and an element for each child. A family with no rent to pay leaves Universal Credit at lower earnings. Universal Credit is assessed each month, so a family whose pay varies can qualify in some months and not in others; our figures are for a full year at steady pay.

## The cost and the number of children

We rely on official figures here. The data behind our model holds 30 survey households in Scotland with a child under one, and 10 of them receive the Scottish Child Payment. An estimate of the higher rate would rest on those 10. We publish an estimate only when it rests on at least 30 survey households, so we give no estimate of our own for the number of children, the cost, or the average gain by income decile.

- **Children:** the Scottish Government and the Scottish Fiscal Commission (Figure S5.9) both put the number receiving the higher rate at 12,000.
- **Cost in 2027-28:** £3.5 million in the Budget, and £3.4 million in the Commission's forecast (Figure S5.5). The Commission's figure matches the rates: 12,000 children × £10.80 × 26 weeks = £3.4 million.
- **Cost in a full year:** the Commission forecasts £7.0 million in 2028-29, the first full year: 12,000 children × £11.15 × 52 weeks, where £11.15 is the gap between that year's forecast rates.

The Budget plans £499.2 million for the Scottish Child Payment in 2027-28 ([Table 6.07](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/6/)). The higher rate for children under one is 0.7% of that (£3.5 million / £499.2 million).

## Methodology

The household figures come from PolicyEngine UK household simulations: policyengine-uk 2.179.2, certified in policyengine 6.20.3, with prices and earnings from the Office for Budget Responsibility's [October 2026 Economic and fiscal outlook](https://obr.uk/efo/economic-and-fiscal-outlook-october-2026/). The scripts and results are in our [analysis of the measure](https://github.com/PolicyEngine/uk-scottish-budget-2027-28/pull/67).

- **Families.** We construct the two households; they are not survey households. Each claims every benefit it is eligible for and keeps the same circumstances all year. We enter no council tax bill, so net income is before council tax and Council Tax Reduction. It is after the £180 TV licence fee, which the model counts as a household tax.
- **Part year.** The model pays a yearly amount. For 2027-28 we enter a child under one's rate as £34.60 a week, the average of £29.20 for 26 weeks and £40 for 26. The Budget gives the start as October 2027, and we count October to March as 26 weeks.
- **Under one all year.** The model treats the baby as under one throughout 2027-28.
- **Population.** We ran the measure on the certified dataset, Microcosm UK build b891aa69, and counted distinct survey households. The 10 in Scotland with a child under one receiving the payment are below our minimum of 30, so we publish no estimate from that run.
- **Static.** People work, earn and claim the same with and without the higher rate.
