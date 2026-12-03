> [[FILL: delete this note before release. Draft: the household examples are computed and the scheme's figures are the Scottish Government's and the BBC's; the dashboard has no population result for this payment unless a 2026-27 run is added (see the marker under "How many households and what it costs")]]

The [Scottish Budget 2027-28](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/1/), published on 3 December 2026, confirms a one-off £100 payment for energy costs. The UK Government is paying £100 to households in council tax bands A to D in England. Scotland will pay the same amount to households in bands A to D and to every household in bands E to H that receives Council Tax Reduction, the means-tested scheme that cuts a low-income household's council tax bill. Councils will credit the £100 to council tax accounts.

Key points:

- The Scottish Government says the credit will reach more than 1.9 million households. At £100 each, that comes to more than £190 million (1.9 million × £100).
- The extension to bands E to H adds about 23,400 households on [Scottish Government statistics](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/pages/7/) for March 2026, as [the BBC reported](https://www.bbc.co.uk/news/articles/cvrlg20ynn38o): about £2.3 million at £100 each.
- The First Minister expects payment in early 2027. Paid before April, it falls in 2026-27, the year before the Budget's own.
- In our examples, a band C renter and a band F pensioner on Council Tax Reduction each get £100. A band F couple earning £75,000 between them get nothing.

Our [briefing on the Scottish Budget 2027-28](/uk/research/uk-scottish-budget-2027-28-briefing) covers the Budget's other measures for households.

## What Scotland announced

The UK Government's [Household Energy Payment](https://www.gov.uk/government/news/100-household-energy-payment-factsheet) covers England only. It pays £100 to each household whose main home is in bands A to D on 4 January 2027, as our [post on the Autumn Budget's energy measures](/uk/research/budget-2026-energy-bills) sets out. The Scottish Government received funding through the Barnett formula to spend as it chose.

On 30 November 2026 the Deputy First Minister [told the Scottish Parliament's local government committee](https://www.parliament.scot/-/media/files/committees/session-7/social-justice-housing-and-local-government-committee/correspondence/2026/100-council-tax-credit-household-energy-payment.pdf) that Scotland would apply a £100 credit to the council tax accounts of all households in bands A to D, and of households in bands E to H that receive Council Tax Reduction. The Budget restates both parts and gives the figure of more than 1.9 million households.

The two schemes differ in three ways:

- **Bands E to H.** England's main payment stops at band D. Councils in England share a £100 million discretionary fund, which each can use for low-income households in higher bands under its own criteria. Scotland pays every household in bands E to H that receives Council Tax Reduction.
- **Delivery.** Councils in England pay the £100 into bank accounts where they hold the details, and credit the council tax account if they have none by 1 March 2027. Scotland plans a credit to the council tax account for every household.
- **Timing.** Payments in England start on 4 January 2027. The First Minister said he expects Scotland's to arrive in the early part of 2027, the BBC reports, and the Scottish Government has not yet published guidance for councils or a qualifying date.

## Three example households

Table 1 applies the announced rule to three households in Scotland in 2026-27. PolicyEngine UK calculates each household's Council Tax Reduction, and the rule then decides the payment.

**Table 1: The £100 energy payment for three example households in Scotland, 2026-27**

| Household | Council tax band | Council tax bill (£ a year) | Council Tax Reduction (£ a year) | England's rule, bands A to D only | Scotland's rule |
| - | - | -: | -: | -: | -: |
| Single renter, aged 30, earning £28,000 | C | 1,102 | 0 | £100 | £100 |
| Single pensioner, aged 72, full new State Pension and £2,000 of private pension | F | 2,015 | 1,843 | £0 | £100 |
| Couple, both aged 45, earning £45,000 and £30,000 | F | 2,687 | 0 | £0 | £0 |

_Note: PolicyEngine UK household calculations for 2026-27. Bills use Scotland's average band D charge of £1,653.44, the band's statutory share of it and the 25% single person discount. The full new State Pension is £12,547.60 a year. The pensioner claims Council Tax Reduction._

The renter qualifies through the band alone. The pensioner's income of £14,548 a year is low enough for Council Tax Reduction of £1,843 on a £2,015 bill, and that award brings the £100. The payment follows receipt: the same pensioner without a Council Tax Reduction claim would get nothing. The couple live in the same band as the pensioner, and their earnings rule out Council Tax Reduction.

## How many households and what it costs

[458,950 households](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/pages/5/) received Council Tax Reduction in March 2026, and [5.1% of them](https://www.gov.scot/publications/council-tax-reduction-scotland-2025-2026/pages/7/) lived in bands E to H: about 23,400 households (458,950 × 5.1%), or 1.2% of the 1.9 million the credit reaches.

[[FILL: if a 2026-27 run of the dashboard's council_tax_energy_credit measure is added: one to three sentences with PolicyEngine's cost in 2026-27, the number of households reached, the split between bands A to D and bands E to H, and the average gain by income decile, each from results.json (budgetary_impact and decile_impact for council_tax_energy_credit, year 2026); otherwise delete this paragraph. The dashboard lists the payment as paid in 2026-27, before the Budget's years, and gives no figure for it]]

## Methodology and limits

The household figures are PolicyEngine UK calculations on policyengine-uk 2.179.2 for 2026-27. Each example is a constructed household. The model contains the UK payment for England only, so the £100 in Table 1 is the Scottish rule applied to each household's band and modelled Council Tax Reduction.

Scotland's Council Tax Reduction scheme also gives [partial relief to households in bands E to H](https://www.citizensadvice.org.uk/scotland/benefits/help-if-on-a-low-income/help-with-your-council-tax-council-tax-reduction-s/can-you-get-council-tax-reduction-s) on incomes too high for the main scheme. PolicyEngine UK does not model that relief, and the announcement does not say whether households receiving only that relief qualify. The couple's earnings are well above its income limits.

The Scottish Government has not published the qualifying date or how a credit works for a household whose bill Council Tax Reduction already cuts to zero. The BBC reports that the proposal needs the Scottish Parliament's approval.
