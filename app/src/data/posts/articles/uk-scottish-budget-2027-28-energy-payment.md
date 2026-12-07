The [Scottish Budget 2027-28](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/1/), published on 3 December 2026, plans to extend the one-off £100 payment for energy costs beyond council tax bands A to D. The UK Government's core scheme pays £100 to households in bands A to D in England, and it funds councils to make discretionary payments to other households. The Scottish Government plans to pay the same amount to bands A to D and to every household in bands E to H that receives Council Tax Reduction. This means-tested scheme cuts a low-income household's council tax bill. The plan needs the Scottish Parliament's approval, [the BBC reports](https://www.bbc.co.uk/news/articles/cvrlg20ynn38o).

Key points:

- The Budget plans to extend the £100 to households in bands E to H that receive Council Tax Reduction: about 23,300 households on [Scottish Government statistics](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/documents/) for March 2026, or about £2.3 million at £100 each.
- With bands A to D included, the Scottish Government says more than 1.9 million households will receive the payment, which implies more than £190 million.
- PolicyEngine estimates that the whole payment reaches about 1.86 million households, slightly below the government's count, and costs about £186 million in 2026-27. The average gain falls from about £87 a household in the lowest income decile to about £42 in the highest, because fewer higher-income households qualify.

## England's rule and Scotland's

The UK Government's [Household Energy Payment](https://www.gov.uk/government/news/100-household-energy-payment-factsheet) covers England only, as our [post on the Autumn Budget's energy measures](https://www.policyengine.org/uk/research/budget-2026-energy-bills) sets out. The Deputy First Minister [set out Scotland's rule](https://www.parliament.scot/-/media/files/committees/session-7/social-justice-housing-and-local-government-committee/correspondence/2026/100-council-tax-credit-household-energy-payment.pdf) to a Scottish Parliament committee on 30 November 2026, and the Budget restates it.

**Table 1: The £100 energy payment in England and Scotland**

| | England | Scotland |
| - | - | - |
| Bands A to D | £100 for each household in its main home, under the core scheme. A band E home charged as band D under the disabled band reduction scheme counts as band D | £100 for every household |
| Bands E to H | No payment under the core scheme. Councils share a £100 million discretionary fund and set their own criteria; the [guidance to councils](https://www.gov.uk/government/publications/household-energy-payment-2027-guidance-for-billing-authorities/household-energy-payment-2027-guidance-for-billing-authorities) says they may pay automatically from their own records, for example to households on Local Council Tax Support | £100 for every household that receives Council Tax Reduction |
| How it is paid | Into a bank account, or as a credit to the council tax account where the council has no bank details by 1 March 2027 | A one-off credit to the council tax account |
| Timing | From 4 January 2027 | Early 2027, the First Minister expects, [the BBC reports](https://www.bbc.co.uk/news/articles/cvrlg20ynn38o) |

A payment made before April falls in 2026-27, the year before the Budget's own.

## Three example households

**Table 2: The £100 energy payment for three example households in Scotland, 2026-27**

| Household | Council tax band | Council tax bill (£ a year) | Council Tax Reduction (£ a year) | England's core scheme | Scotland's rule |
| - | - | -: | -: | -: | -: |
| Single renter, aged 30, earning £28,000 | C | 1,102 | 0 | £100 | £100 |
| Single pensioner, aged 72, full new State Pension and £2,000 of private pension | F | 2,015 | 1,843 | £0 | £100 |
| Couple, both aged 45, earning £45,000 and £30,000 | F | 2,687 | 0 | £0 | £0 |

_Note: PolicyEngine UK calculations for 2026-27, the year the one-off payment is made (early 2027). Bills use Scotland's average band D charge of £1,653.44 and the 25% single person discount. The pensioner claims Council Tax Reduction. The England column shows the core scheme only: a council in England could pay any of the three from its discretionary fund._

The renter qualifies through the band under England's core scheme and under Scotland's rule. The pensioner's income of £14,548 a year is low enough for Council Tax Reduction of £1,843 on a £2,015 bill, and that award brings the £100 in Scotland. Without a claim, the same pensioner would receive no payment in Scotland. In England, the pensioner would depend on the council's discretionary scheme. The couple's earnings rule out Council Tax Reduction.

## How many households and what it costs

[458,950 households](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/pages/5/) received Council Tax Reduction in March 2026, and 23,330 of them had a home recorded in bands E to H ([supplementary Table 4.2](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/documents/)), [5.1% of recipients](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/pages/7/). Paying each £100 costs about £2.3 million. The extension accounts for about 1.2% of the more than 1.9 million households the payment reaches (23,330 / 1.9 million), and bands A to D for the rest. The March 2026 count stands in for the households on Council Tax Reduction when the payment is made, and some records have no band.

PolicyEngine runs the announced rule as a reform on the [Microcosm UK](https://www.policyengine.org/uk/model/data) survey data for 2026-27, and measures the change in each household's net income. We estimate that the rule reaches about 1.86 million of Scotland's 2.58 million households, 72%, at a cost of about £186 million. The household count is at least 2% below the Scottish Government's figure of more than 1.9 million. For the extension alone, our model gives about 12,600 households in bands E to H on Council Tax Reduction, about half the 23,330 in the statistics, on a small sample (see Methodology and limits).

```chart
{
  "type": "bar",
  "title": "Figure 1: Average gain from the £100 energy payment by income decile, Scotland, 2026-27",
  "subtitle": "Average per household, by decile of people in Scotland ranked by equivalised household net income (1 = lowest). Choose pounds a year or the share of net income: total payments divided by total net income in each decile.",
  "xKey": "decile",
  "series": [
    {"key": "gain", "name": "£ a year", "color": "primary", "yLabel": "Average gain per household (£)", "format": {"decimals": 0, "prefix": "£"}},
    {"key": "pct", "name": "% of net income", "color": "primary", "yLabel": "Average gain (% of net income)", "format": {"decimals": 2, "suffix": "%"}}
  ],
  "data": [
    {"decile": "1", "gain": 87, "pct": 0.46},
    {"decile": "2", "gain": 82, "pct": 0.27},
    {"decile": "3", "gain": 80, "pct": 0.21},
    {"decile": "4", "gain": 77, "pct": 0.17},
    {"decile": "5", "gain": 77, "pct": 0.16},
    {"decile": "6", "gain": 75, "pct": 0.14},
    {"decile": "7", "gain": 76, "pct": 0.13},
    {"decile": "8", "gain": 58, "pct": 0.08},
    {"decile": "9", "gain": 54, "pct": 0.07},
    {"decile": "10", "gain": 42, "pct": 0.03}
  ],
  "source": "PolicyEngine estimates, policyengine 6.22.0 (policyengine-uk 2.179.2, Microcosm UK build 6608c43f)",
  "valueLabels": false,
  "select": {"label": "Measure", "default": "gain"}
}
```

The gain falls with income because fewer households qualify: 87% of households in the lowest income decile are in bands A to D, or in bands E to H on Council Tax Reduction, against 42% in the highest. As a share of net income, the gain falls from 0.46% to 0.03%. Each decile's estimate rests on between 221 and 464 survey households. We have not tested whether gaps of a few pounds between neighbouring deciles, such as £75 in the sixth and £76 in the seventh, exceed sampling variation.

## Methodology and limits

The figures are static PolicyEngine UK calculations for 2026-27: policyengine 6.22.0, which certifies policyengine-uk 2.179.2 and Microcosm UK build 6608c43f. Both simulations use the baseline of [our Scottish Budget dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28): the Office for Budget Responsibility's October 2026 forecast and current policy. They assume no behavioural response and no change in Council Tax Reduction take-up. The scripts and results are in our [analysis of the measure](https://github.com/PolicyEngine/uk-scottish-budget-2027-28/pull/66). The model contains the UK payment for England only, so we add Scotland's as a reform: a second simulation pays £100 to each household in Scotland in bands A to D, or in bands E to H with a modelled Council Tax Reduction award, and every population figure is the difference in household net income between the two simulations. The example households apply the same rule to each household's band and modelled award.

The model gives a Council Tax Reduction award to about 150,000 households in Scotland, against 458,950 recipients in March 2026. Every household in bands A to D qualifies whatever its award, so the undercount affects the total only in bands E to H. The data holds more than one weighted record of a survey household, and we count the distinct survey households behind an estimate: 1,684 in Scotland. We publish an estimate only when it rests on at least 3 survey households, as our dashboard does. Deciles are tenths of people in Scotland, ranked by equivalised household net income, and each decile's gain is the average across its households. The cost and the decile figures equal our dashboard's for this measure.

Our estimate of the extension, about 12,600 households in bands E to H with a modelled award, rests on 10 to 29 survey households: about 7,000 in band E (10 to 29 survey households) and about 5,500 in bands F to H (fewer than 10 survey households). It is imprecise, and the model's undercount of awards lowers it, so we size the extension from the statistics. Our count of all recipients is about 40,000 households below the Scottish Government's "more than 1.9 million". The undercount in bands E to H accounts for about 10,800 of that gap (23,330 less our estimate), and we have not identified the source of the rest.

Scotland also has a separate [bands E to H relief](https://www.citizensadvice.org.uk/scotland/benefits/help-if-on-a-low-income/help-with-your-council-tax-council-tax-reduction-s/applying-for-council-tax-reduction-s/check-if-you-can-get-council-tax-reduction-s/), with its own income rules, for households in those bands. PolicyEngine UK does not model that relief, and the announcement does not say whether households receiving only that relief qualify. Neither the Budget nor the Deputy First Minister's letter gives a qualifying date.
