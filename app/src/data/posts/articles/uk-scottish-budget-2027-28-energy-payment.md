The [Scottish Budget 2027-28](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/1/), published on 3 December 2026, extends the one-off £100 payment for energy costs beyond council tax bands A to D. The UK Government pays £100 to households in bands A to D in England. Scotland will pay the same amount to those bands and to every household in bands E to H that receives Council Tax Reduction, the means-tested scheme that cuts a low-income household's council tax bill.

Key points:

- The extension covers about 23,400 households in bands E to H, on [Scottish Government statistics](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/pages/7/) for March 2026: about £2.3 million at £100 each.
- The Scottish Government says the payment will reach more than 1.9 million households in all: more than £190 million (1.9 million × £100).
- PolicyEngine estimates that the whole rule reaches about 1.86 million households and costs about £186 million in 2026-27. The average gain falls from about £88 a household in the lowest income decile to about £44 in the highest.

Our [briefing on the Scottish Budget 2027-28](/uk/research/uk-scottish-budget-2027-28-briefing) covers the Budget's other measures for households.

## England's rule and Scotland's

The UK Government's [Household Energy Payment](https://www.gov.uk/government/news/100-household-energy-payment-factsheet) covers England only, as our [post on the Autumn Budget's energy measures](/uk/research/budget-2026-energy-bills) sets out. The Deputy First Minister [set out Scotland's rule](https://www.parliament.scot/-/media/files/committees/session-7/social-justice-housing-and-local-government-committee/correspondence/2026/100-council-tax-credit-household-energy-payment.pdf) to a Scottish Parliament committee on 30 November 2026, and the Budget restates it.

**Table 1: The £100 energy payment in England and Scotland**

| | England | Scotland |
| - | - | - |
| Bands A to D | £100 for every household | £100 for every household |
| Bands E to H | No payment. Councils share a £100 million discretionary fund under their own criteria | £100 for every household that receives Council Tax Reduction |
| Delivery | Bank payment, or a council tax credit | Council tax credit |
| Timing | From 4 January 2027 | Early 2027, the First Minister expects, [the BBC reports](https://www.bbc.co.uk/news/articles/cvrlg20ynn38o) |

A payment made before April falls in 2026-27, the year before the Budget's own.

## Three example households

Table 2 applies both rules to three households in Scotland in 2026-27.

**Table 2: The £100 energy payment for three example households in Scotland, 2026-27**

| Household | Council tax band | Council tax bill (£ a year) | Council Tax Reduction (£ a year) | England's rule, bands A to D only | Scotland's rule |
| - | - | -: | -: | -: | -: |
| Single renter, aged 30, earning £28,000 | C | 1,102 | 0 | £100 | £100 |
| Single pensioner, aged 72, full new State Pension and £2,000 of private pension | F | 2,015 | 1,843 | £0 | £100 |
| Couple, both aged 45, earning £45,000 and £30,000 | F | 2,687 | 0 | £0 | £0 |

_Note: PolicyEngine UK calculations for 2026-27. Bills use Scotland's average band D charge of £1,653.44 and the 25% single person discount. The pensioner claims Council Tax Reduction._

The renter qualifies through the band under either rule. The pensioner's income of £14,548 a year is low enough for Council Tax Reduction of £1,843 on a £2,015 bill, and that award brings the £100 in Scotland. Without a claim, the same pensioner would get nothing. The couple's earnings rule out Council Tax Reduction.

## How many households and what it costs

[458,950 households](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/pages/5/) received Council Tax Reduction in March 2026, and [5.1% of them](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/pages/7/) lived in bands E to H: about 23,400 households (458,950 × 5.1%). The extension accounts for 1.2% of the 1.9 million households the payment reaches, and bands A to D for the rest.

PolicyEngine applies the announced rule to the [Microcosm UK](https://www.policyengine.org/uk/model/data) survey data for 2026-27. We estimate that the rule reaches about 1.86 million of Scotland's 2.58 million households, 72%, at a cost of about £186 million. Both figures are about 2% below the Scottish Government's.

```chart
{
  "type": "bar",
  "title": "Figure 1: Average gain from the £100 energy payment by income decile, Scotland, 2026-27",
  "subtitle": "Households in Scotland by decile of equivalised household net income (1 = lowest). Choose pounds a year or the share of net income.",
  "xKey": "decile",
  "series": [
    {"key": "gain", "name": "£ a year", "color": "primary", "yLabel": "Average gain per household (£)", "format": {"decimals": 0, "prefix": "£"}},
    {"key": "pct", "name": "% of net income", "color": "primary", "yLabel": "Average gain (% of net income)", "format": {"decimals": 2, "suffix": "%"}}
  ],
  "data": [
    {"decile": "1", "gain": 88, "pct": 0.53},
    {"decile": "2", "gain": 83, "pct": 0.30},
    {"decile": "3", "gain": 81, "pct": 0.24},
    {"decile": "4", "gain": 81, "pct": 0.20},
    {"decile": "5", "gain": 73, "pct": 0.15},
    {"decile": "6", "gain": 78, "pct": 0.16},
    {"decile": "7", "gain": 75, "pct": 0.13},
    {"decile": "8", "gain": 59, "pct": 0.08},
    {"decile": "9", "gain": 58, "pct": 0.07},
    {"decile": "10", "gain": 44, "pct": 0.04}
  ],
  "source": "PolicyEngine estimates, policyengine-uk 2.179.2, Microcosm UK data",
  "valueLabels": false,
  "select": {"label": "Measure", "default": "gain"}
}
```

The average gain falls from about £88 a household in the lowest income decile to about £44 in the highest, because the share of households in bands A to D or on Council Tax Reduction falls from 88% to 44%. As a share of net income, the gain falls from 0.5% to 0.04%. Each decile holds 500 to 1,600 survey households, so differences of a few pounds between neighbouring deciles are within sampling error.

## Methodology and limits

The figures are static PolicyEngine UK calculations on policyengine-uk 2.179.2 (policyengine 6.20.3) for 2026-27. The code and results are in the [analysis pull request](https://github.com/PolicyEngine/uk-scottish-budget-2027-28/pull/66). The model contains the UK payment for England only, so each £100 here is the Scottish rule applied to a household's band and modelled Council Tax Reduction.

The model gives a Council Tax Reduction award to about 149,000 households in Scotland, against 458,950 recipients in March 2026. It puts about 12,000 households in bands E to H on Council Tax Reduction, half the 23,400 in the Scottish Government's statistics, and that estimate rests on 42 survey households. We therefore size the extension from the statistics, and give no split by band or by income decile.

Scotland's Council Tax Reduction scheme also gives [partial relief to households in bands E to H](https://www.citizensadvice.org.uk/scotland/benefits/help-if-on-a-low-income/help-with-your-council-tax-council-tax-reduction-s/can-you-get-council-tax-reduction-s) on incomes too high for the main scheme. PolicyEngine UK does not model that relief, and the announcement does not say whether households receiving only that relief qualify.

The Scottish Government has not published a qualifying date, or how a credit works for a household whose bill Council Tax Reduction already cuts to zero. The BBC reports that the proposal needs the Scottish Parliament's approval.
