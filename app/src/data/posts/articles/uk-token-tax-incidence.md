Who would pay a UK tax on AI? A new PolicyEngine paper, [Taxing AI tokens in the UK: incidence under alternative assumptions]([[FILL: paper link]]), traces each pound of a tax on AI inference, which we call a token tax, to UK households, buyers and owners abroad, the public sector and corporation tax receipts. It then spreads the UK households' part across the Family Resources Survey with PolicyEngine UK. No UK survey records which households buy AI, so the paper compares five ways of allocating households' own purchases, and the answer turns on that choice.

Key results for 2026, for a tax charged on a preliminary spending base of £3.6 billion:

- If only households' own purchases are taxed, the top tenth of households by income bears between 16.2% and 34.0% of the household burden, depending on how purchases are allocated.
- The top tenth's share rises when AI spending is assumed to scale with pay. The buyer's occupation, on its own, changes it little.
- If business purchases are taxed too, UK households bear 74.7 pence per pound of gross token tax, through higher prices, lower returns on shares and the VAT charged on the tax. If sellers abroad absorb a quarter of the tax, that falls to 56.0 pence.
- At a 5% rate, taxing business purchases raises £180 million of gross token tax a year, and taxing households' own purchases only raises £50 million, before any behavioural response.
- With business purchases taxed at 5%, households' losses average £4.28 a year, or 0.0098% of household consumption.

The token tax project, led by Lucas Irwin with economics researchers Jack FitzGerald and Saskia Poulter, commissioned and funded the paper. IPPR's [[[FILL: title of IPPR piece]]]([[FILL: IPPR link]]) cites its results. PolicyEngine takes no position on whether a token tax should be adopted.

## The tax and its base

The paper taxes UK spending on AI inference, the computation a language model or other generative model performs when it answers a request. The base covers what final buyers pay for it in calendar 2026: metered tokens, charges per item or per second, subscriptions and seat-based plans, whatever the output. Purchases from providers abroad count, and a reseller's purchase for resale does not.

No official statistic measures this spending. The paper triangulates it from three angles:

- **Global provider revenue times the UK share.** Provider-by-provider revenue of US$123 billion in 2026, times a central UK share of 4%, gives US$4.92 billion, or £3.6 billion at US$1.35 to the pound. This angle anchors the total.
- **UK firms.** The ONS reports that about 35% of businesses with 10 or more employees used at least one AI technology in June 2026. Multiplying adoption by employment and an assumed spend per employee, anchored on Ramp's data for US firms, gives £0.9 billion to £4.7 billion of business spending.
- **Households.** A Deloitte survey estimates that UK workers spend £958 million a year of their own money on generative AI tools for work. The paper's household band of £0.6 billion to £1.6 billion is anchored on that figure.

**Table 1: The 2026 spending base (£ billion)**

| | Low | Central | High |
| --- | --- | --- | --- |
| Households (own purchases) | 0.6 | 1.0 | 1.6 |
| Businesses (total minus households) | 1.6 | 2.6 | 4.6 |
| **Total** | **2.2** | **3.6** | **6.2** |

Business spending is total minus household spending, so it also contains public-sector and non-profit purchases. The base excludes VAT. Households' own purchases are 27.8% of the central base.

The base is preliminary. About half of the triangulation's inputs come from secondary or aggregator sources, and the high base is nearly three times the low one.

The paper models two designs:

- **Business purchases taxed.** The tax applies to all final purchases by households and businesses, and business buyers get no credit for it.
- **Households' own purchases only.** The tax applies only to households' own purchases, as a VAT-style design with full credit for business buyers would. The household base measures workers' own spending on AI for work, so personal subscriptions used outside work sit in the business residual and go untaxed in this design.

In both designs the supplier is liable for the tax and charges it as part of the price, so the tax sits inside the VAT base. Households then pay 20% VAT on the token tax on their own purchases, so a 5% token tax costs them 6% of those purchases. In the central case business buyers recover VAT in full, and the business tax that reaches households' prices carries VAT at an effective household rate of 8.71%.

## Which households buy AI?

A distributional analysis of an indirect tax usually allocates the tax in proportion to what each household spends on the taxed good. Survey data record that spending for fuel, alcohol or tobacco, but not for AI inference. The paper allocates households' own purchases with five keys, each built from the Family Resources Survey, and treats none of them as the central result.

**Table 2: Five allocation keys for households' own purchases**

| Key | Households' own AI purchases follow |
| --- | --- |
| Consumption | Total household consumption |
| Headcount | Employees, each weighted by the AI exposure of their occupation |
| Earnings | Employees' earnings |
| Earnings × large-language-model exposure | Earnings, weighted by an occupation's exposure to large language models ([Eloundou et al., 2024](https://doi.org/10.1126/science.adj0998)) |
| Occupational exposure | Earnings, weighted by an occupation's exposure to AI ([Felten et al., 2021](https://doi.org/10.1002/smj.3286)), adjusted for complementarity ([Pizzinelli et al., 2023](https://doi.org/10.5089/9798400254802.001)) |

The token tax project preferred the occupational exposure key. The headcount and occupational exposure keys share an exposure score that ranks administrative and secretarial occupations highest and elementary occupations lowest, at zero.

When only households' own purchases are taxed, the whole household burden follows the key. Figure 1 shows the share that falls on the top and bottom tenths of households, ranked by equivalised Households Below Average Income (HBAI) net income.

```chart
{
  "type": "bar",
  "title": "Figure 1: Share of the household burden by allocation key, taxing households' own purchases only",
  "subtitle": "Share of the total household burden borne by the bottom and top tenths of households, ranked by equivalised HBAI net income.",
  "xKey": "key",
  "series": [
    {"key": "bottom", "name": "Bottom tenth", "color": "secondary"},
    {"key": "top", "name": "Top tenth", "color": "primary"}
  ],
  "data": [
    {"key": "Consumption", "bottom": 7.9, "top": 16.2},
    {"key": "Headcount", "bottom": 3.1, "top": 16.3},
    {"key": "Earnings", "bottom": 1.6, "top": 30.3},
    {"key": "Earnings × LLM exposure", "bottom": 1.5, "top": 32.5},
    {"key": "Occupational exposure", "bottom": 1.4, "top": 34.0}
  ],
  "height": 340,
  "format": {"decimals": 1, "suffix": "%"},
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK; PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25"
}
```

The top tenth bears 16.3% of the household burden under the headcount key, almost the 16.2% it bears under the consumption key. Weighting by earnings raises its share to 30.3%, and weighting earnings by occupational exposure raises it to 34.0%. Occupation without pay gives the top tenth close to its consumption share, and pay without occupation gives it nearly as much as the keys that use both. A burden concentrated at the top therefore comes from the assumption that AI spending scales with pay.

Taxing business purchases narrows the gap between the keys, to 16.9% to 24.9% for the top tenth. Households' own purchases are then 27.8% of the base, and the rest reaches households through prices and shareholdings, which follow the same keys whichever key allocates their own purchases.

**Table 3: The bottom and top tenths' shares under each key (%)**

| Key | Household burden, bottom tenth | Household burden, top tenth | Gross tax, bottom tenth | Gross tax, top tenth | Households with a zero key |
| --- | --- | --- | --- | --- | --- |
| **Business purchases taxed** | | | | | |
| Occupational exposure | 4.8 | 24.9 | 3.6 | 18.6 | 41.9 |
| Earnings | 4.9 | 23.2 | 3.6 | 17.3 | 39.8 |
| Headcount | 5.5 | 16.9 | 4.1 | 12.7 | 41.9 |
| Earnings × LLM exposure | 4.8 | 24.2 | 3.6 | 18.1 | 39.8 |
| Consumption | 7.7 | 16.9 | 5.7 | 12.6 | 0.0 |
| **Households' own purchases only** | | | | | |
| Occupational exposure | 1.4 | 34.0 | 1.7 | 40.8 | 41.9 |
| Earnings | 1.6 | 30.3 | 1.9 | 36.4 | 39.8 |
| Headcount | 3.1 | 16.3 | 3.8 | 19.5 | 41.9 |
| Earnings × LLM exposure | 1.5 | 32.5 | 1.8 | 39.0 | 39.8 |
| Consumption | 7.9 | 16.2 | 9.5 | 19.5 | 0.0 |

Tenths are of equivalised HBAI net income. The household burden columns give each tenth's share of the price and ownership losses UK households bear. The gross tax columns give its share of the token tax; because households also pay VAT on the tax, those shares can sum to more than 100%. Households with a zero key receive none of households' own purchases, but still bear business pass-through and ownership. Shares do not depend on the tax rate.

The bottom tenth's share moves the other way, from 7.9% under the consumption key to 1.4% under the occupational exposure key. The keys built on employees give no own-purchase burden to the 39.8% of households with no employee aged 16 or over. The headcount and occupational exposure keys also leave out the 2.1% of households whose employees all work in elementary occupations, for 41.9% in all. The consumption key reaches every household.

New evidence bears on the choice. Using UK bank and card records, [Datta, Lambert and Schneider (2026)](https://warwick.ac.uk/fac/soc/economics/research/centres/cage/publications/workingpapers/2026/who_pays_for_ai/) find that 5.1% of UK adults held a paid AI subscription in June 2026, and that paid adoption rises with take-home pay. Occupation, industry, location and demographics account for nearly two-thirds of that pay gradient. Their data measure individuals' subscriptions, not households' spending on AI inference, so the paper does not build a key from them.

## Where each pound goes

When the tax covers business purchases, it also reaches households who buy no AI themselves, through the prices of goods and services that businesses produce with it. The paper does not estimate how much of the tax each party bears. A ledger applies a stated share to each channel, and the paper cites the evidence behind each share and varies it.

**Table 4: Channel shares, central values and sensitivities**

| Share | Central | Sensitivities | Evidence |
| --- | --- | --- | --- |
| Absorbed by sellers abroad | 0% | 25% | Google, Amazon and Apple passed the UK Digital Services Tax on; Meta absorbed it from 2020 to mid-2026 |
| Paid by public-sector buyers | 18% | 10%, 25% | Public sector's share of UK employment |
| Passed into prices by private buyers | 70% | 0%, 40%, 100% | About 70% of energy cost changes reach US manufacturing prices |
| Price effects falling on exports | 15% | 0%, 22.8% | Exports' share of UK gross final expenditure |
| Price effects falling on public final demand | 13% | 5%, 21% | Government procurement over total national expenditure |
| Corporation tax rate on profit-borne cost | 25% | 19% | Main and small profits rates |
| Profit loss falling on owners abroad | 40% | 29%, 58.8% | Foreign-owned firms' share of output and overseas holdings of UK shares |

Each central value is a modelling assumption. The 25% absorption is a scenario value with no source estimate. Setting absorption at zero gives the highest household burden among the values tested.

Table 5 applies the central shares to £1 of gross tax.

**Table 5: Where £1 of gross token tax ends up (pence)**

| | Business purchases taxed | Households' own purchases, per £1 | Business purchases, per £1 |
| --- | --- | --- | --- |
| UK households: higher prices | 58.4 | 100.0 | 42.4 |
| UK households: VAT on the tax | 8.2 | 20.0 | 3.7 |
| UK households: lower returns on shares | 8.0 | 0.0 | 11.1 |
| Abroad: export buyers | 6.2 | 0.0 | 8.6 |
| Abroad: foreign owners | 5.3 | 0.0 | 7.4 |
| Public sector | 17.6 | 0.0 | 24.3 |
| Lower corporation tax receipts | 4.4 | 0.0 | 6.1 |
| **UK households, total** | **74.7** | **120.0** | **57.2** |
| Revenue net of offsets, including VAT | 86.2 | 120.0 | 73.2 |

The first column splits £1 between households' own purchases and business purchases in proportion to the central base; the other two show each segment alone. The households' own purchases column is also the whole of the households-only design. The burden on UK households includes the VAT on the tax, so each column's channels sum to £1 plus that VAT.

A pound levied on households' own purchases costs UK households £1.20, the tax itself plus 20% VAT on it, so under the households-only design the household burden is 120% of the gross token tax. A pound levied on business purchases reaches UK households as 57.2 pence, because the public sector pays 24.3 pence of it and 16.0 pence falls abroad.

## Burden by income decile

Table 6 gives the full decile profile under the occupational exposure key, the key the token tax project preferred.

```chart
{
  "type": "bar",
  "title": "Figure 2: Average loss per household by income decile, occupational exposure key",
  "subtitle": "£ per household a year at a 5% rate on the central base, by decile of equivalised HBAI net income.",
  "xKey": "decile",
  "series": [
    {"key": "b2b", "name": "Business purchases taxed", "color": "primary"},
    {"key": "fco", "name": "Households' own purchases only", "color": "secondary"}
  ],
  "data": [
    {"decile": "1", "b2b": 1.79, "fco": 0.23},
    {"decile": "2", "b2b": 2.10, "fco": 0.29},
    {"decile": "3", "b2b": 1.93, "fco": 0.52},
    {"decile": "4", "b2b": 2.85, "fco": 0.66},
    {"decile": "5", "b2b": 3.24, "fco": 1.16},
    {"decile": "6", "b2b": 3.63, "fco": 1.39},
    {"decile": "7", "b2b": 4.45, "fco": 2.06},
    {"decile": "8", "b2b": 6.47, "fco": 3.30},
    {"decile": "9", "b2b": 6.56, "fco": 3.73},
    {"decile": "10", "b2b": 11.36, "fco": 6.94}
  ],
  "height": 340,
  "format": {"decimals": 2, "prefix": "£"},
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK; PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25"
}
```

**Table 6: Burden by income decile, occupational exposure key**

| Decile | Households (m) | Business purchases taxed: £ per household | % of net income | Share of gross tax (%) | Own purchases only: £ per household | % of net income | Share of gross tax (%) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 3.59 | 1.79 | 0.010 | 3.6 | 0.23 | 0.001 | 1.7 |
| 2 | 3.27 | 2.10 | 0.007 | 3.8 | 0.29 | 0.001 | 1.9 |
| 3 | 2.97 | 1.93 | 0.005 | 3.2 | 0.52 | 0.001 | 3.1 |
| 4 | 3.42 | 2.85 | 0.007 | 5.4 | 0.66 | 0.002 | 4.5 |
| 5 | 3.10 | 3.24 | 0.007 | 5.6 | 1.16 | 0.002 | 7.2 |
| 6 | 3.18 | 3.63 | 0.007 | 6.4 | 1.39 | 0.003 | 8.9 |
| 7 | 3.17 | 4.45 | 0.008 | 7.8 | 2.06 | 0.004 | 13.1 |
| 8 | 2.69 | 6.47 | 0.008 | 9.7 | 3.30 | 0.004 | 17.8 |
| 9 | 2.83 | 6.56 | 0.008 | 10.3 | 3.73 | 0.004 | 21.1 |
| 10 | 2.94 | 11.36 | 0.009 | 18.6 | 6.94 | 0.005 | 40.8 |
| **All** | **31.42** | **4.28** | **0.008** | **74.7** | **1.91** | **0.003** | **120.0** |

Losses are in pounds per household a year at a 5% rate on the central base. Deciles rank people by equivalised HBAI net income and exclude households with negative income, so decile shares sum to slightly less than the total.

With business purchases taxed, households in the bottom decile lose £1.79 a year on average and households in the top decile £11.36. As a share of net income, the burden is U-shaped: 0.010% in the bottom decile, 0.005% in the third and 0.009% in the top. Business pass-through follows total consumption, which is large relative to measured net income at the bottom of the distribution, while the earnings-based key and shareholdings place more of the burden higher up. With households' own purchases taxed alone, the burden rises with income, from 0.001% of net income in the bottom decile to 0.005% in the top.

Measured against consumption, the burden rises from 0.0059% in the bottom income decile to 0.0151% in the top with business purchases taxed. Ranking households by equivalised consumption instead, it falls from 0.057% of consumption in the lowest-spending tenth to 0.0069% in the highest. Ranking by unequivalised household net income, the bottom decile bears 6.6% of gross tax and the top decile 12.8%.

## Who loses and by how much

The paper models no use of the revenue, so every household that bears part of the tax ends up worse off.

**Table 7: People in households with a loss, occupational exposure key (%)**

| Scenario | Gross revenue (£m) | Worse off at all | Lose 5% or more | Lose 0.1% to 5% | Change within 0.1% |
| --- | --- | --- | --- | --- | --- |
| **Business purchases taxed** | | | | | |
| Low base, 2% rate | 44 | 99.9 | 0.002 | 0.1 | 99.9 |
| Central base, 5% rate | 180 | 99.9 | 0.002 | 0.3 | 99.7 |
| High base, 15% rate | 930 | 99.9 | 0.030 | 6.2 | 93.8 |
| **Households' own purchases only** | | | | | |
| Low base, 2% rate | 12 | 68.2 | 0.000 | 0.0 | 100.0 |
| Central base, 5% rate | 50 | 68.4 | 0.000 | 0.0 | 100.0 |
| High base, 15% rate | 240 | 68.4 | 0.002 | 0.2 | 99.8 |

The loss bands are changes relative to baseline household net income, for households with baseline net income above £1.

With business purchases taxed, 99.9% of people live in households with a loss, because every household that consumes bears business pass-through. With households' own purchases taxed alone, 68.4% do under the occupational exposure key. At 5% on the central base, about 1,200 people lose 5% or more of their net income with business purchases taxed.

PolicyEngine UK's poverty and inequality measures do not register the burden. The model applies the tax as a lump-sum loss of household net income and leaves HBAI net income, on which those measures rest, unchanged. In official statistics a price rise would instead lower real incomes through the CPI that adjusts the absolute poverty line. The paper does not compute that effect, and its results are not estimates of the tax's effect on poverty.

## Sensitivity to the channel shares

Holding gross tax fixed and moving seller absorption from zero to 25% lowers UK households' burden from 74.7 to 56.0 pence per pound of gross tax, and raises the share borne abroad from 11.5 to 33.7 pence. Net revenue including VAT rises from 86.2 to 89.7 pence, because absorption also shrinks the tax the public sector pays and the corporation tax offset. Absorption scales the household burden down without changing its distribution: the top decile's share of gross tax falls from 18.6% to 13.9%, in proportion to the household total.

```chart
{
  "type": "bar",
  "title": "Figure 3: UK households' burden per £1 of gross token tax when one share changes",
  "subtitle": "Pence per pound of gross token tax, business purchases taxed. The central case is 74.7 pence.",
  "xKey": "variant",
  "orientation": "horizontal",
  "series": [
    {"key": "pence", "name": "UK households' burden (pence)", "color": "primary"}
  ],
  "data": [
    {"variant": "Sellers abroad absorb 25%", "pence": 56.0},
    {"variant": "All private cost to profits", "pence": 60.0},
    {"variant": "Pass-through 40%", "pence": 68.4},
    {"variant": "Public buyers 25%", "pence": 71.1},
    {"variant": "Exports 22.8%", "pence": 71.6},
    {"variant": "Public final demand 21%", "pence": 71.6},
    {"variant": "Foreign owners 58.8%", "pence": 72.1},
    {"variant": "Central", "pence": 74.7},
    {"variant": "Foreign owners 29%", "pence": 76.1},
    {"variant": "Public final demand 5%", "pence": 77.7},
    {"variant": "Public buyers 10%", "pence": 78.7},
    {"variant": "No exports", "pence": 80.5},
    {"variant": "All private cost to prices", "pence": 80.9}
  ],
  "height": 460,
  "valueLabels": true,
  "format": {"decimals": 1},
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK"
}
```

**Table 8: One-at-a-time sensitivities per £1 of gross token tax**

| Variant | UK households (p) | Abroad (p) | Public sector (p) | Corporation tax offset (p) | Net revenue incl. VAT (p) | Bottom decile's share of gross tax (%) | Top decile's share of gross tax (%) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Business purchases taxed** | | | | | | | |
| Central | 74.7 | 11.5 | 17.6 | 4.4 | 86.2 | 3.6 | 18.6 |
| Sellers abroad absorb 25% | 56.0 | 33.7 | 13.2 | 3.3 | 89.7 | 2.7 | 13.9 |
| All private cost to prices | 80.9 | 8.9 | 19.5 | 0.0 | 89.8 | 4.2 | 19.1 |
| All private cost to profits | 60.0 | 17.8 | 13.0 | 14.8 | 77.7 | 2.0 | 17.4 |
| Pass-through 40% | 68.4 | 14.2 | 15.6 | 8.9 | 82.6 | 2.9 | 18.1 |
| No exports | 80.5 | 5.3 | 18.4 | 4.4 | 85.9 | 4.0 | 19.5 |
| Exports 22.8% | 71.6 | 14.8 | 17.2 | 4.4 | 86.4 | 3.3 | 18.1 |
| Foreign owners 29% | 76.1 | 10.1 | 17.6 | 4.4 | 86.2 | 3.6 | 18.9 |
| Foreign owners 58.8% | 72.1 | 14.1 | 17.6 | 4.4 | 86.2 | 3.4 | 18.0 |
| Public buyers 10% | 78.7 | 12.7 | 12.2 | 4.9 | 91.4 | 3.9 | 19.3 |
| Public buyers 25% | 71.1 | 10.6 | 22.2 | 4.1 | 81.7 | 3.3 | 18.0 |
| Public final demand 5% | 77.7 | 11.5 | 14.8 | 4.4 | 89.3 | 3.8 | 19.1 |
| Public final demand 21% | 71.6 | 11.5 | 20.4 | 4.4 | 83.1 | 3.3 | 18.1 |
| **Households' own purchases only** | | | | | | | |
| Central | 120.0 | 0.0 | 0.0 | 0.0 | 120.0 | 1.7 | 40.8 |
| Sellers abroad absorb 25% | 90.0 | 25.0 | 0.0 | 0.0 | 115.0 | 1.2 | 30.6 |

Each row changes one share from its central value. The ledger columns are arithmetic on the shares, and the decile shares come from each variant's own PolicyEngine UK run, using the occupational exposure key and deciles of equivalised HBAI net income. The households-only design has no business segment, so only seller absorption applies to it.

Sending all of private buyers' cost to profits, with none passed into prices, lowers the household burden to 60.0 pence. Lower corporation tax receipts and owners abroad then take part of the profit loss. Studies of business taxes find that workers bear part of them through wages, a channel the paper does not model; it would move part of the profit-borne share onto UK workers in proportion to their earnings. The corporation tax rate matters little: at 19% instead of 25%, the household burden at 5% on the central base rises from £134.4 million to £135.5 million.

Three readings of the base and its buyers also move the result.

**Table 9: Alternative readings of the base, business purchases taxed**

| Reading | UK households' burden per £1 (p) |
| --- | --- |
| Central | 74.7 |
| Deloitte's £958 million includes VAT, so the household band is divided by 1.2 | 71.7 |
| Some business buyers are VAT-exempt or non-profit and cannot recover VAT on the tax | 75.8 to 76.6 |
| £0.36 billion of personal non-work subscriptions moves from businesses to households | 80.9 |

Under the VAT-inclusive reading, the households-only design raises £42 million at 5% instead of £50 million. Moving personal subscriptions to households raises their share of the base from 27.8% to 37.8%, and the top decile's share of the household burden under the occupational exposure key from 24.9% to 26.8%.

## Revenue

Gross revenue is the rate times the base. Table 10 also deducts the offsets the ledger records.

**Table 10: Gross and net revenue in 2026 (£ million)**

| Rate | Gross, low base | Gross, central base | Gross, high base | Net of corporation tax | Paid by public sector | Net of corporation tax and public sector | VAT on the tax | Net including VAT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Business purchases taxed** | | | | | | | | |
| 2% | 44 | 72 | 124 | 69 | 13 | 56 | 6 | 62 |
| 5% | 110 | 180 | 310 | 172 | 32 | 140 | 15 | 155 |
| 15% | 330 | 540 | 930 | 516 | 95 | 421 | 44 | 465 |
| **Households' own purchases only** | | | | | | | | |
| 2% | 12 | 20 | 32 | 20 | 0 | 20 | 4 | 24 |
| 5% | 30 | 50 | 80 | 50 | 0 | 50 | 10 | 60 |
| 15% | 90 | 150 | 240 | 150 | 0 | 150 | 30 | 180 |

The net columns use the central base. Deducting the tax the public sector pays is appropriate only if public budgets rise to cover it; otherwise users of public services bear it through lower provision. These are illustrative static receipts from ledger arithmetic, not costings: they assume no demand response and no change in other tax receipts beyond the corporation tax offset and the VAT on the tax.

The paper applies a constant price elasticity to the static base to show how far revenue could fall. The largest value tested, -1.1, comes from [Demirer et al. (2025)](https://www.nber.org/papers/w34608), who estimate it from price differences between providers serving the same model; it measures substitution between providers, and the authors expect the elasticity for AI as a whole to be smaller.

**Table 11: Gross revenue in 2026 under a demand response, central base (£ million)**

| Price elasticity of demand | Business purchases, 2% | 5% | 15% | Own purchases only, 2% | 5% | 15% | Change at 15% (%) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 72 | 180 | 540 | 20 | 50 | 150 | 0.0 |
| -0.25 | 72 | 178 | 521 | 20 | 49 | 145 | -3.4 |
| -0.5 | 71 | 176 | 504 | 20 | 49 | 140 | -6.7 |
| -0.75 | 71 | 174 | 486 | 20 | 48 | 135 | -10.0 |
| -1.1 | 70 | 171 | 463 | 20 | 47 | 129 | -14.3 |

The calculation sits outside PolicyEngine UK and covers revenue only; no distributional result is computed under a demand response. The percentage change depends only on the rate and the elasticity.

At an elasticity of -1.1, gross revenue falls 2.2% below the static figure at a 2% rate, 5.2% at 5% and 14.3% at 15%. Buyers could also respond by running open-weight models on their own hardware, or providers could fold AI charges into untaxed software; the paper knows of no estimate of these responses.

## Methodology

The paper uses PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25 (data release 1.57.4), which holds 52,846 household records weighted to 31.42 million households in 2026, with 2026-27 tax and benefit parameters. PolicyEngine UK serves as an allocation device: none of its tax or benefit rules changes.

The ledger sends each pound of tax to its channels, and three channels carry the UK households' part into the model:

- **Business pass-through into prices** follows each household's total consumption, through the model's consumer incidence parameter.
- **Lower returns on shares** follow each household's corporate-sector wealth, through the model's corporate incidence parameter.
- **Households' own purchases** follow the allocation key, through a structural reform that adds each household's share to the same consumer incidence variable.

Each run is checked as it is made: each channel must allocate its own amount, the weighted change in household net income must equal the sum of the three amounts, and every other tax, benefit and income in the model must stay unchanged. No reported household number is scaled from another run.

The token tax project chose the tax rates and demand elasticities tested. It decided that the tax sits inside the VAT base, that the households-only design covers households' own purchases and that HBAI deciles are the headline measure. It preferred the occupational exposure key and agreed the pass-through shares PolicyEngine proposed. PolicyEngine added the other allocation keys and is responsible for the analysis.

The main limits:

- No one has measured how AI sellers pass a tax on to buyers, so every channel share is an assumption, varied in Table 8.
- No UK survey records households' spending on AI. The five keys are proxies for who buys AI tools, and the earnings keys assume spending rises in proportion to pay.
- Business pass-through follows total consumption, although AI use is concentrated in some industries. The ownership key measures household corporate-sector wealth, including pensions, rather than ownership of the firms that buy AI.
- The £3.6 billion spending base is preliminary, and its range spans a factor of nearly three.
- The analysis is static: it holds taxed spending fixed, applies to 2026 alone and includes no wage channel, no change in AI adoption and no general-equilibrium adjustment. Only the revenue calculation in Table 11 allows a demand response.
- The household figures exclude changes in public services and the use of the revenue.

Read the full paper, with every input and its source: [Taxing AI tokens in the UK: incidence under alternative assumptions]([[FILL: paper link]]).
