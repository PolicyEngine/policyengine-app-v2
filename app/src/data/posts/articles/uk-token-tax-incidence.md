Who would pay a UK tax on AI? A new PolicyEngine paper, [Taxing AI tokens in the UK: incidence under alternative assumptions]([[FILL: paper link]]), traces each pound of a tax on AI inference, which we call a token tax, to UK households, buyers and owners abroad, the public sector and corporation tax receipts. It then spreads the UK households' part across the Family Resources Survey with PolicyEngine UK. No UK survey records which households buy AI, so the paper compares five ways of allocating households' own purchases, and the answer turns on that choice.

Key results, for a tax charged on a preliminary 2026 spending base of £3.6 billion:

- If only households' own purchases are taxed, the top tenth of households by income bears between 16.2% and 34.0% of the household burden, depending on how purchases are allocated.
- The top tenth's share rises when AI spending is assumed to scale with pay. The buyer's occupation, on its own, changes it little.
- If business purchases are taxed too, UK households bear 74.7 pence per pound of gross token tax, through higher prices, lower returns on shares and the VAT charged on the tax. If sellers abroad absorb a quarter of the tax, that falls to 56.0 pence.
- At a 5% rate, taxing business purchases raises £180 million of gross token tax a year, and taxing households' own purchases only raises £50 million, before any behavioural response.

The token tax project, led by Lucas Irwin, commissioned and funded the paper. IPPR's [[[FILL: title of IPPR piece]]]([[FILL: IPPR link]]) cites its results. PolicyEngine takes no position on whether a token tax should be adopted.

## Which households buy AI?

A distributional analysis of an indirect tax usually allocates the tax in proportion to what each household spends on the taxed good. Survey data record that spending for fuel, alcohol or tobacco, but not for AI inference, the computation a language model or other generative model performs when it answers a request. The paper allocates households' own purchases with five keys, each built from data in the Family Resources Survey:

| Key | Households' own AI purchases follow |
| --- | --- |
| Consumption | Total household consumption |
| Headcount | Employees, each weighted by the AI exposure of their occupation |
| Earnings | Employees' earnings |
| Earnings × large-language-model exposure | Earnings, weighted by an occupation's exposure to large language models ([Eloundou et al., 2024](https://doi.org/10.1126/science.adj0998)) |
| Occupational exposure | Earnings, weighted by an occupation's exposure to AI, adjusted for complementarity ([Pizzinelli et al., 2023](https://doi.org/10.5089/9798400254802.001)) |

The token tax project preferred the occupational exposure key. The paper reports all five side by side.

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

The bottom tenth's share moves the other way, from 7.9% under the consumption key to 1.4% under the occupational exposure key. The keys built on employees give no own-purchase burden to the 39.8% of households with no employee aged 16 or over, and the keys that weight by occupational exposure also leave out households whose employees all work in elementary occupations, which score zero, for 41.9% in all. The consumption key reaches every household.

New evidence bears on the choice. Using UK bank and card records, [Datta, Lambert and Schneider (2026)](https://warwick.ac.uk/fac/soc/economics/research/centres/cage/publications/workingpapers/2026/who_pays_for_ai/) find that 5.1% of UK adults held a paid AI subscription in June 2026, and that paid adoption rises with take-home pay. Occupation, industry, location and demographics account for nearly two-thirds of that pay gradient. Their data measure individuals' subscriptions, not households' spending on AI inference, so the paper does not build a key from them.

## Where each pound goes when business purchases are taxed

About 72% of the £3.6 billion base is business spending. When the tax covers business purchases, the burden also reaches households who buy no AI themselves, through the prices of goods and services that businesses produce with it. The paper does not estimate how much of the tax each party bears. It states a share for each channel, cites the evidence behind it and varies it.

| Where each pound of gross token tax goes | Pence |
| --- | --- |
| UK households, through higher prices | 58.4 |
| UK households, through lower returns on the shares they own | 8.0 |
| Buyers and owners abroad | 11.5 |
| The public sector | 17.6 |
| Lower corporation tax receipts | 4.4 |
| **Total** | **99.9** |
| VAT charged on the tax, borne by UK households | 8.2 |

The rows above the total sum to one pound, apart from rounding. The tax sits inside the VAT base, so households also pay VAT on it, which brings their total to 74.7 pence per pound of gross token tax. If sellers abroad absorb 25% of the tax, households bear 56.0 pence. Business pass-through follows household consumption under every key, so in this design the choice of key moves the distribution less.

At a 5% rate, households' losses in this design average £4.28 a year, or 0.0098% of household consumption. These figures exclude changes in public services and the use of the revenue.

## Revenue

| Design | Gross token tax at 5%, £ million a year |
| --- | --- |
| Business and household purchases taxed | 180 |
| Households' own purchases only | 50 |

Both are illustrative static receipts on a preliminary base, not costings. The paper also reports revenue at rates of 2% and 15%, under a demand response, and on low and high spending bases of £2.2 billion and £6.2 billion.

## Methodology

The paper uses PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25 (data release 1.57.4), weighted to 31.4 million households, with 2026-27 tax and benefit parameters. It computes static incidence under assumed pass-through shares, with behaviour held fixed. The token tax project chose the tax rates and demand elasticities tested, decided that the tax sits inside the VAT base and that the households-only design covers households' own purchases, and agreed the pass-through shares PolicyEngine proposed. PolicyEngine added the other allocation keys and is responsible for the analysis.

The main limits:

- No one has measured how AI sellers pass a tax on to buyers, so every channel share is an assumption. The paper varies each one.
- No UK survey records households' spending on AI, so the five keys bracket plausible allocations without identifying the right one.
- The £3.6 billion spending base is preliminary, built from company revenue, firm surveys and a survey of workers' own spending.
- The analysis holds behaviour fixed, apart from the revenue scenario with a demand response.

Read the full paper, with the ledger, every input and its source, and the sensitivity of each result: [Taxing AI tokens in the UK: incidence under alternative assumptions]([[FILL: paper link]]).
