Who would pay a UK tax on AI? A new PolicyEngine paper, [Taxing AI tokens in the UK: incidence under alternative assumptions](https://github.com/PolicyEngine/uk-token-tax), traces each pound of a tax on AI inference, which we call a token tax, to UK households, buyers and owners abroad, the public sector and corporation tax receipts. It then spreads the UK households' part across the Department for Work and Pensions' [Family Resources Survey](https://doi.org/10.5255/UKDA-SN-9563-1) with [PolicyEngine UK](https://github.com/PolicyEngine/policyengine-uk). No UK household survey records which households buy AI, so the paper compares five ways of allocating households' own purchases, and the answer turns on that choice.

Key results for 2026, under the paper's central assumptions and a preliminary spending base of £3.6 billion. The household burden is what UK households lose through higher prices, lower returns on shares and the VAT charged on the tax; gross token tax is the tax charged, before any offsets. The results exclude changes in public services and any use of the revenue.

- If only households' own purchases are taxed, the top income decile (the tenth of people in the highest-income households, after adjusting income for household size) bears between 16.2% and 34.0% of the household burden, depending on how purchases are allocated. With business purchases taxed too, the range narrows to 16.9% to 24.9%.
- The top decile's share rises when AI spending is assumed to scale with pay. The buyer's occupation, on its own, changes it little.
- If business purchases are taxed too, the model assigns UK households 74.7 pence per pound of gross token tax, through higher prices, lower returns on shares and the VAT charged on the tax (66.4 pence before that VAT, the figure the IPPR guest post quotes). If sellers abroad absorb a quarter of the tax, that falls to 56.0 pence.
- At a 5% rate, taxing business purchases raises £180 million of gross token tax a year, and taxing households' own purchases only raises £50 million, before any behavioural response.
- With business purchases taxed at 5%, households' losses average £4.28 a year, or 0.0098% of household consumption.

The [token tax project](https://tokentaxes.ai), led by Lucas Irwin with economics researchers Jack FitzGerald and Saskia Poulter, commissioned and funded the paper. In a guest post on IPPR's Model Economy Substack, [Taxing Tokens: What would it take to implement a token tax in Britain?](https://modeleconomy.substack.com/p/taxing-tokens-what-would-it-take) (15 December 2026), Lucas Irwin and co-authors set out how a token tax could be defined, enforced through international cooperation and modelled, and cite the paper's results. IPPR's [Taxing times: Policies, politics, and principles](https://www.ippr.org/articles/taxing-times) (Ben Ansell, August 2026) had proposed an international AI token tax among its options for tax reform. PolicyEngine takes no position on whether a token tax should be adopted.

## The tax and its base

The paper taxes UK spending on AI inference, the computation a language model or other generative model performs when it answers a request. The base covers what final buyers pay for it in calendar 2026: metered tokens, charges per item or per second, subscriptions and seat-based plans, whatever the output. Purchases from providers abroad count, and a reseller's purchase for resale does not.

No official statistic measures this spending. The paper triangulates it from three angles:

- **Global provider revenue times the UK share.** Provider-by-provider revenue of US$123 billion in 2026, times a central UK share of 4%, gives US$4.92 billion, or £3.6 billion at US$1.35 to the pound. This angle anchors the total.
- **UK firms.** The [ONS reports](https://www.ons.gov.uk/businessindustryandtrade/business/businessservices/articles/artificialintelligenceinukbusinesses/2023to2026) that about 35% of businesses with 10 or more employees used at least one AI technology in June 2026. Multiplying adoption by employment and an assumed spend per employee, anchored on [Ramp's data for US firms](https://ramp.com/blog/ai-token-cost-for-businesses), gives £0.9 billion to £4.7 billion of business spending.
- **Households.** A [Deloitte survey](https://www.deloitte.com/uk/en/about/press-room/british-workers-spend-one-billion-pounds-of-their-own-money-on-gen-ai-for-work.html) estimates that UK workers spend £958 million a year of their own money on generative AI tools for work. The paper's household band of £0.6 billion to £1.6 billion is anchored on that figure.

```chart
{
  "type": "bar",
  "stacked": true,
  "title": "Figure 1: The 2026 spending base",
  "subtitle": "£ billion, excluding VAT. Business spending is total minus household spending, so it also contains public-sector and non-profit purchases.",
  "xKey": "case",
  "series": [
    {
      "key": "hh",
      "name": "Households' own purchases",
      "color": "primary"
    },
    {
      "key": "biz",
      "name": "Businesses",
      "color": "quinary"
    }
  ],
  "data": [
    {
      "case": "Low",
      "hh": 0.6,
      "biz": 1.6
    },
    {
      "case": "Central",
      "hh": 1.0,
      "biz": 2.6
    },
    {
      "case": "High",
      "hh": 1.6,
      "biz": 4.6
    }
  ],
  "height": 320,
  "format": {
    "decimals": 1,
    "prefix": "£",
    "suffix": "bn"
  },
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK"
}
```

The base excludes VAT. Households' own purchases are £1.0 billion of the central £3.6 billion, or 27.8%.

The base is preliminary. About half of the triangulation's inputs come from secondary or aggregator sources, and the high base is nearly three times the low one.

The paper models two designs:

- **Business purchases taxed.** The tax applies to all final purchases by households and businesses, and business buyers get no credit for it.
- **Households' own purchases only.** The tax applies only to households' own purchases, as a VAT-style design with full credit for business buyers would. The household base measures workers' own spending on AI for work, so personal subscriptions used outside work sit in the business residual and go untaxed in this design.

In both designs the supplier is liable for the tax and charges it as part of the price, so the tax sits inside the VAT base. Households then pay 20% VAT on the token tax on their own purchases, so a 5% token tax costs them 6% of those purchases. In the central case business buyers recover VAT in full, and the business tax that reaches households' prices carries VAT at an effective household rate of 8.71%.

## Which households buy AI?

A distributional analysis of an indirect tax usually allocates the tax in proportion to what each household spends on the taxed good. Household surveys record that spending for fuel, alcohol or tobacco, but not for AI inference. The paper allocates households' own purchases with five keys, each built on PolicyEngine's enhanced Family Resources Survey, and treats none of them as the central result.

**Table 1: Five allocation keys for households' own purchases**

| Key | Households' own AI purchases follow |
| --- | --- |
| Consumption | Total household consumption |
| Headcount | Employees, each weighted by the AI exposure of their occupation |
| Earnings | Employees' earnings |
| Earnings × large-language-model exposure | Earnings, weighted by an occupation's exposure to large language models ([Eloundou et al., 2024](https://doi.org/10.1126/science.adj0998)) |
| Occupational exposure | Earnings, weighted by an occupation's exposure to AI ([Felten et al., 2021](https://doi.org/10.1002/smj.3286)), adjusted for complementarity ([Pizzinelli et al., 2023](https://doi.org/10.5089/9798400254802.001)) |

The token tax project preferred the occupational exposure key. The headcount and occupational exposure keys share an exposure score that ranks administrative and secretarial occupations highest and elementary occupations lowest, at zero.

When only households' own purchases are taxed, the whole household burden follows the key. Figure 2 shows the share that falls on the bottom and top income deciles under each key; choose either design above the chart. Deciles rank people by their household's equivalised [Households Below Average Income](https://www.gov.uk/government/statistics/households-below-average-income-for-financial-years-ending-1995-to-2025/households-below-average-income-background-information-and-methodology-report-fye-2025) (HBAI) net income, so they hold different numbers of households.

```chart
{
  "type": "bar",
  "orientation": "horizontal",
  "title": "Figure 2: Bottom and top deciles' share of the household burden, by allocation key",
  "subtitle": "Top and bottom income deciles under each key; choose the design to show. Deciles rank people by their household's equivalised HBAI net income; an equal share is 10%. Shares do not depend on the tax rate.",
  "xKey": "row",
  "series": [
    {
      "key": "own",
      "name": "Households' own purchases only",
      "color": "primary",
      "format": {
        "decimals": 1,
        "suffix": "%"
      }
    },
    {
      "key": "b2b",
      "name": "Business purchases taxed",
      "color": "secondary",
      "format": {
        "decimals": 1,
        "suffix": "%"
      }
    }
  ],
  "data": [
    {
      "row": "Consumption: top",
      "own": 16.2,
      "b2b": 16.9
    },
    {
      "row": "Consumption: bottom",
      "own": 7.9,
      "b2b": 7.7
    },
    {
      "row": "Headcount: top",
      "own": 16.3,
      "b2b": 16.9
    },
    {
      "row": "Headcount: bottom",
      "own": 3.1,
      "b2b": 5.5
    },
    {
      "row": "Earnings: top",
      "own": 30.3,
      "b2b": 23.2
    },
    {
      "row": "Earnings: bottom",
      "own": 1.6,
      "b2b": 4.9
    },
    {
      "row": "Earnings × LLM exposure: top",
      "own": 32.5,
      "b2b": 24.2
    },
    {
      "row": "Earnings × LLM exposure: bottom",
      "own": 1.5,
      "b2b": 4.8
    },
    {
      "row": "Occupational exposure: top",
      "own": 34.0,
      "b2b": 24.9
    },
    {
      "row": "Occupational exposure: bottom",
      "own": 1.4,
      "b2b": 4.8
    }
  ],
  "height": 560,
  "format": {
    "decimals": 1,
    "suffix": "%"
  },
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK; PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25",
  "legend": false,
  "select": {
    "label": "Design",
    "default": "own"
  },
  "valueLabels": true
}
```

The top decile bears 16.3% of the household burden under the headcount key, almost the 16.2% it bears under the consumption key. Weighting by earnings raises its share to 30.3%, and weighting earnings by occupational exposure raises it to 34.0%. Occupation without pay gives the top decile close to its consumption share, and pay without occupation gives it nearly as much as the keys that use both. A burden concentrated at the top therefore comes from the assumption that AI spending scales with pay.

Taxing business purchases narrows the gap between the keys, to 16.9% to 24.9% for the top decile. Households' own purchases are then 27.8% of the base. The rest reaches households through prices, allocated by consumption, and through shareholdings, allocated by corporate-sector wealth, under every key.

Figure 3 shows the whole profile when only households' own purchases are taxed, under the consumption and occupational exposure keys. Under the consumption key every decile bears between 7.0% and 19.5% of gross tax; under the occupational exposure key the share rises from 1.7% in the bottom decile to 40.8% in the top.

```chart
{
  "type": "bar",
  "title": "Figure 3: Each decile's share of gross token tax under two allocation keys",
  "subtitle": "Households' own purchases only. Shares sum to about 120% because households also pay VAT on the tax.",
  "xKey": "decile",
  "series": [
    {
      "key": "occ",
      "name": "Occupational exposure key",
      "color": "primary",
      "format": {
        "decimals": 1,
        "suffix": "%"
      },
      "yLabel": "Share of gross token tax"
    },
    {
      "key": "con",
      "name": "Consumption key",
      "color": "quinary",
      "format": {
        "decimals": 1,
        "suffix": "%"
      },
      "yLabel": "Share of gross token tax"
    }
  ],
  "data": [
    {
      "decile": "1",
      "occ": 1.7,
      "con": 9.5
    },
    {
      "decile": "2",
      "occ": 1.9,
      "con": 10.0
    },
    {
      "decile": "3",
      "occ": 3.1,
      "con": 7.0
    },
    {
      "decile": "4",
      "occ": 4.5,
      "con": 12.4
    },
    {
      "decile": "5",
      "occ": 7.2,
      "con": 10.7
    },
    {
      "decile": "6",
      "occ": 8.9,
      "con": 11.5
    },
    {
      "decile": "7",
      "occ": 13.1,
      "con": 12.3
    },
    {
      "decile": "8",
      "occ": 17.8,
      "con": 13.6
    },
    {
      "decile": "9",
      "occ": 21.1,
      "con": 12.7
    },
    {
      "decile": "10",
      "occ": 40.8,
      "con": 19.5
    }
  ],
  "valueLabels": true,
  "height": 340,
  "format": {
    "decimals": 1,
    "suffix": "%"
  },
  "yLabel": "Share of gross token tax",
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK; PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25",
  "select": {
    "label": "Allocation key",
    "default": "occ"
  },
  "legend": false
}
```

The bottom decile's share moves the other way, from 7.9% under the consumption key to 1.4% under the occupational exposure key. The keys built on employees give no own-purchase burden to the 39.8% of households with no employee aged 16 or over. The headcount and occupational exposure keys also leave out the 2.1% of households whose employees all work in elementary occupations, for 41.9% in all. The consumption key reaches every household. Households with a zero key receive none of households' own purchases, but still bear business pass-through and ownership.

New evidence bears on the choice. Using UK bank and card records, [Datta, Lambert and Schneider (2026)](https://warwick.ac.uk/fac/soc/economics/research/centres/cage/publications/workingpapers/2026/who_pays_for_ai/) find that 5.1% of UK adults held a paid AI subscription in June 2026, and that paid adoption rises with take-home pay. Occupation, industry, location and demographics account for nearly two-thirds of that pay gradient. Their data measure individuals' subscriptions, not households' spending on AI inference, so the paper does not build a key from them.

## Where each pound goes

When the tax covers business purchases, it also reaches households who buy no AI themselves, through the prices of goods and services that businesses produce with it. The paper does not estimate how much of the tax each party bears. A ledger applies a stated share to each channel, and the paper cites the evidence behind each share and varies it.

**Table 2: Channel shares, central values and sensitivities**

| Share | Central | Sensitivities | Evidence |
| --- | --- | --- | --- |
| Absorbed by sellers abroad | 0% | 25% | Google, Amazon and Apple passed the UK Digital Services Tax on; Meta absorbed it from 2020 to mid-2026 (company announcements cited in the paper; the [HM Treasury review](https://www.gov.uk/government/publications/digital-services-tax-review) finds that some groups passed on part of the cost) |
| Paid by public-sector buyers | 18% | 10%, 25% | Public sector's share of UK employment |
| Passed into prices by private buyers | 70% | 0%, 40%, 100% | About 70% of energy cost changes reach US manufacturing prices ([Ganapati et al., 2020](https://doi.org/10.1257/app.20180474)) |
| Price effects falling on exports | 15% | 0%, 22.8% | Exports' share of UK gross final expenditure |
| Price effects falling on public final demand | 13% | 5%, 21% | Government procurement over total national expenditure |
| Corporation tax rate on profit-borne cost | 25% | 19% | Main and small profits rates |
| Profit loss falling on owners abroad | 40% | 29%, 58.8% | Foreign-owned firms' share of output and overseas holdings of UK shares |

Each central value is a modelling assumption. The central export share sits below the 22.8% statistic, and the foreign-owner share between its two sources, as PolicyEngine judgements. The 25% absorption is a scenario value with no source estimate. Any absorption by sellers abroad lowers the UK burden, so the central value of zero gives the higher of the two absorption cases.

Figure 4 follows £1 of gross tax to the people who bear it, for the tax as a whole and for each kind of purchase alone. UK households also pay VAT on the tax, so each bar runs past £1.

```chart
{
  "type": "bar",
  "orientation": "horizontal",
  "stacked": true,
  "title": "Figure 4: Where £1 of gross token tax ends up",
  "subtitle": "Pence per £1 of gross token tax with business purchases taxed, central channel shares. The lower bars show £1 levied on each kind of purchase alone. Each bar sums to £1 plus the VAT charged on the tax.",
  "xKey": "design",
  "series": [
    {
      "key": "hh",
      "name": "UK households: prices and shares",
      "color": "primary"
    },
    {
      "key": "vat",
      "name": "UK households: VAT on the tax",
      "color": "secondary"
    },
    {
      "key": "pub",
      "name": "Public sector",
      "color": "tertiary"
    },
    {
      "key": "abroad",
      "name": "Abroad",
      "color": "quaternary"
    },
    {
      "key": "ct",
      "name": "Lower corporation tax receipts",
      "color": "quinary"
    }
  ],
  "data": [
    {
      "design": "Tax as a whole",
      "hh": 66.43,
      "vat": 8.22,
      "pub": 17.58,
      "abroad": 11.55,
      "ct": 4.44
    },
    {
      "design": "Own purchases alone",
      "hh": 100.0,
      "vat": 20.0,
      "pub": 0,
      "abroad": 0,
      "ct": 0
    },
    {
      "design": "Business purchases alone",
      "hh": 53.52,
      "vat": 3.7,
      "pub": 24.34,
      "abroad": 15.99,
      "ct": 6.15
    }
  ],
  "format": {
    "decimals": 1,
    "suffix": "p"
  },
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK; PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25",
  "height": 300
}
```

With business purchases taxed, UK households lose 58.4 pence per pound of gross tax through higher prices and 8.0 pence through lower returns on shares, and pay 8.2 pence of VAT on the tax, for 74.7 pence in all. The public sector pays 17.6 pence, export buyers 6.2 pence and foreign owners 5.3 pence, and corporation tax receipts fall by 4.4 pence. Revenue net of these offsets, including the VAT, is 86.2 pence per pound. The top bar splits £1 between households' own purchases and business purchases in proportion to the central base; the lower bars show each kind of purchase alone, and the middle one also covers the whole of the design that taxes households' own purchases only.

The [IPPR guest post](https://modeleconomy.substack.com/p/taxing-tokens-what-would-it-take) reports the same result before the VAT charged on the tax: 66.4 pence through prices and shareholdings (58.4 + 8.0), with the VAT shown separately. Adding the 8.2 pence of VAT gives the 74.7 pence above; the parts are rounded. Its figure of about 50 pence with 25% seller absorption likewise excludes VAT, and corresponds to the 56.0 pence here.

A pound levied on households' own purchases costs UK households £1.20, the tax itself plus 20% VAT on it, so when only households' own purchases are taxed the household burden is 120% of the gross token tax. A pound levied on business purchases reaches UK households as 57.2 pence, because the public sector pays 24.3 pence of it and 16.0 pence falls abroad.

## Burden by income decile

Figures 5 and 6 give the decile profile under the occupational exposure key, at a 5% rate on the central base. Deciles exclude households with negative income and hold between 2.69 million and 3.59 million households each. Across all households, the loss averages £4.28 a year with business purchases taxed and £1.91 when only households' own purchases are taxed.

```chart
{
  "type": "bar",
  "title": "Figure 5: Average loss per household by income decile, occupational exposure key",
  "subtitle": "£ per household a year at a 5% rate on the central base, by decile of equivalised HBAI net income.",
  "xKey": "decile",
  "series": [
    {
      "key": "b2b",
      "name": "Business purchases taxed",
      "color": "primary",
      "format": {
        "decimals": 2,
        "prefix": "£"
      }
    },
    {
      "key": "fco",
      "name": "Households' own purchases only",
      "color": "secondary",
      "format": {
        "decimals": 2,
        "prefix": "£"
      }
    }
  ],
  "data": [
    {
      "decile": "1",
      "b2b": 1.79,
      "fco": 0.23
    },
    {
      "decile": "2",
      "b2b": 2.1,
      "fco": 0.29
    },
    {
      "decile": "3",
      "b2b": 1.93,
      "fco": 0.52
    },
    {
      "decile": "4",
      "b2b": 2.85,
      "fco": 0.66
    },
    {
      "decile": "5",
      "b2b": 3.24,
      "fco": 1.16
    },
    {
      "decile": "6",
      "b2b": 3.63,
      "fco": 1.39
    },
    {
      "decile": "7",
      "b2b": 4.45,
      "fco": 2.06
    },
    {
      "decile": "8",
      "b2b": 6.47,
      "fco": 3.3
    },
    {
      "decile": "9",
      "b2b": 6.56,
      "fco": 3.73
    },
    {
      "decile": "10",
      "b2b": 11.36,
      "fco": 6.94
    }
  ],
  "height": 340,
  "format": {
    "decimals": 2,
    "prefix": "£"
  },
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK; PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25",
  "select": {
    "label": "Design",
    "default": "b2b"
  },
  "legend": false,
  "valueLabels": true
}
```

With business purchases taxed, households in the bottom decile lose £1.79 a year on average and households in the top decile £11.36. As a share of net income, the burden is U-shaped: 0.010% in the bottom decile, 0.005% in the third and 0.009% in the top. Business pass-through follows total consumption, which is large relative to measured net income at the bottom of the distribution, while the earnings-based key and shareholdings place more of the burden higher up. When only households' own purchases are taxed, the burden rises with income, from 0.001% of net income in the bottom decile to 0.005% in the top.

```chart
{
  "type": "bar",
  "title": "Figure 6: Loss as a share of net income by income decile, occupational exposure key",
  "subtitle": "% of household net income at a 5% rate on the central base, by decile of equivalised HBAI net income.",
  "xKey": "decile",
  "series": [
    {
      "key": "b2b",
      "name": "Business purchases taxed",
      "color": "primary",
      "format": {
        "decimals": 3,
        "suffix": "%"
      }
    },
    {
      "key": "fco",
      "name": "Households' own purchases only",
      "color": "secondary",
      "format": {
        "decimals": 3,
        "suffix": "%"
      }
    }
  ],
  "data": [
    {
      "decile": "1",
      "b2b": 0.01,
      "fco": 0.001
    },
    {
      "decile": "2",
      "b2b": 0.007,
      "fco": 0.001
    },
    {
      "decile": "3",
      "b2b": 0.005,
      "fco": 0.001
    },
    {
      "decile": "4",
      "b2b": 0.007,
      "fco": 0.002
    },
    {
      "decile": "5",
      "b2b": 0.007,
      "fco": 0.002
    },
    {
      "decile": "6",
      "b2b": 0.007,
      "fco": 0.003
    },
    {
      "decile": "7",
      "b2b": 0.008,
      "fco": 0.004
    },
    {
      "decile": "8",
      "b2b": 0.008,
      "fco": 0.004
    },
    {
      "decile": "9",
      "b2b": 0.008,
      "fco": 0.004
    },
    {
      "decile": "10",
      "b2b": 0.009,
      "fco": 0.005
    }
  ],
  "valueLabels": true,
  "height": 340,
  "format": {
    "decimals": 3,
    "suffix": "%"
  },
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK; PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25",
  "select": {
    "label": "Design",
    "default": "b2b"
  },
  "legend": false
}
```

With business purchases taxed, the burden measured against consumption rises from 0.0059% in the bottom income decile to 0.0151% in the top. Ranked by equivalised consumption instead, it falls from 0.057% in the lowest-spending decile to 0.0069% in the highest.

The ranking also matters. Ranking households by unequivalised net income, as PolicyEngine's standard UK outputs do, the bottom decile holds 5.53 million households rather than 3.59 million, because smaller households have lower unequivalised incomes. On that ranking it bears 6.6% of gross tax, against 3.6% on the headline ranking, and the top decile bears 12.8%, against 18.6%.

## Who loses and by how much

The paper models no use of the revenue, so every household that bears part of the tax ends up worse off.

With business purchases taxed, 99.9% of people live in households with a loss, because every household that consumes bears business pass-through. When only households' own purchases are taxed, 68.4% do under the occupational exposure key. At 5% on the central base, fewer than 0.01% of people lose 5% or more of their net income with business purchases taxed. Figure 7 shows how many lose 0.1% or more: 0.3% of people at the central 5% rate, and 6.2% on the high base at 15%.

```chart
{
  "type": "bar",
  "title": "Figure 7: People in households that lose 0.1% or more of net income",
  "subtitle": "% of people, occupational exposure key. Losses are measured against baseline net income, for households with net income above £1.",
  "xKey": "scenario",
  "series": [
    {
      "key": "b2b",
      "name": "Business purchases taxed",
      "color": "primary",
      "format": {
        "decimals": 1,
        "suffix": "%"
      }
    },
    {
      "key": "fco",
      "name": "Households' own purchases only",
      "color": "secondary",
      "format": {
        "decimals": 1,
        "suffix": "%"
      }
    }
  ],
  "data": [
    {
      "scenario": "Low base, 2%",
      "b2b": 0.1,
      "fco": 0.0
    },
    {
      "scenario": "Central base, 5%",
      "b2b": 0.3,
      "fco": 0.0
    },
    {
      "scenario": "High base, 15%",
      "b2b": 6.2,
      "fco": 0.2
    }
  ],
  "height": 320,
  "format": {
    "decimals": 1,
    "suffix": "%"
  },
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK; PolicyEngine UK 2.102.2 on the enhanced Family Resources Survey 2024-25",
  "select": {
    "label": "Design",
    "default": "b2b"
  },
  "legend": false,
  "valueLabels": true
}
```

PolicyEngine UK's HBAI-based poverty and inequality measures do not register the burden. The model applies the tax as a lump-sum loss of household net income and leaves HBAI net income, on which those measures rest, unchanged. In official statistics a price rise would instead lower real incomes through the CPI that adjusts the absolute poverty line. The paper does not compute that effect, and its results are not estimates of the tax's effect on poverty.

## Sensitivity to the channel shares

Holding gross tax fixed and moving seller absorption from zero to 25% lowers UK households' burden from 74.7 to 56.0 pence per pound of gross tax, and raises the share borne abroad from 11.5 to 33.7 pence. Net revenue including VAT rises from 86.2 to 89.7 pence, because absorption also shrinks the tax the public sector pays and the corporation tax offset. Absorption scales the household burden down without changing its distribution: the top decile's share of gross tax falls from 18.6% to 13.9%, in proportion to the household total.

Figure 8 changes one share at a time, holding the others at their central values; choose an outcome from the menu. Among them, seller absorption moves the household burden most, by 18.7 pence, ahead of sending all private cost to profits, at 14.7 pence. When only households' own purchases are taxed, seller absorption is the only share that applies: 25% absorption lowers UK households' burden from 120.0 to 90.0 pence per pound and the top decile's share of gross tax from 40.8% to 30.6%.

**Figure 8: One-at-a-time sensitivities per £1 of gross token tax**

```plotly
{"data":[{"type":"scatter","mode":"lines","x":[56.0,74.7,null,60.0,80.9,null,71.6,80.5,null,71.1,78.7,null,71.6,77.7,null,72.1,76.1,null],"y":["Seller absorption<br><span style='font-size:10px;color:#64748b'>central 0%</span>","Seller absorption<br><span style='font-size:10px;color:#64748b'>central 0%</span>",null,"Price pass-through<br><span style='font-size:10px;color:#64748b'>central 70%</span>","Price pass-through<br><span style='font-size:10px;color:#64748b'>central 70%</span>",null,"Exports<br><span style='font-size:10px;color:#64748b'>central 15%</span>","Exports<br><span style='font-size:10px;color:#64748b'>central 15%</span>",null,"Public-sector buyers<br><span style='font-size:10px;color:#64748b'>central 18%</span>","Public-sector buyers<br><span style='font-size:10px;color:#64748b'>central 18%</span>",null,"Public final demand<br><span style='font-size:10px;color:#64748b'>central 13%</span>","Public final demand<br><span style='font-size:10px;color:#64748b'>central 13%</span>",null,"Foreign owners<br><span style='font-size:10px;color:#64748b'>central 40%</span>","Foreign owners<br><span style='font-size:10px;color:#64748b'>central 40%</span>",null],"line":{"color":"#cbd5e1","width":5},"hoverinfo":"skip","showlegend":false},{"type":"scatter","mode":"markers+text","x":[56.0,60.0,68.4,80.9,80.5,71.6,78.7,71.1,77.7,71.6,76.1,72.1],"y":["Seller absorption<br><span style='font-size:10px;color:#64748b'>central 0%</span>","Price pass-through<br><span style='font-size:10px;color:#64748b'>central 70%</span>","Price pass-through<br><span style='font-size:10px;color:#64748b'>central 70%</span>","Price pass-through<br><span style='font-size:10px;color:#64748b'>central 70%</span>","Exports<br><span style='font-size:10px;color:#64748b'>central 15%</span>","Exports<br><span style='font-size:10px;color:#64748b'>central 15%</span>","Public-sector buyers<br><span style='font-size:10px;color:#64748b'>central 18%</span>","Public-sector buyers<br><span style='font-size:10px;color:#64748b'>central 18%</span>","Public final demand<br><span style='font-size:10px;color:#64748b'>central 13%</span>","Public final demand<br><span style='font-size:10px;color:#64748b'>central 13%</span>","Foreign owners<br><span style='font-size:10px;color:#64748b'>central 40%</span>","Foreign owners<br><span style='font-size:10px;color:#64748b'>central 40%</span>"],"text":["25%","0%","40%","100%","0%","22.8%","10%","25%","5%","21%","29%","58.8%"],"textposition":"top center","textfont":{"size":10,"color":"#64748b"},"marker":{"size":12,"color":["#64748b","#64748b","#64748b","#319795","#319795","#64748b","#319795","#64748b","#319795","#64748b","#319795","#64748b"],"line":{"color":"white","width":1.5}},"customdata":["Seller absorption 25%: 56.0p","Price pass-through 0%: 60.0p","Price pass-through 40%: 68.4p","Price pass-through 100%: 80.9p","Exports 0%: 80.5p","Exports 22.8%: 71.6p","Public-sector buyers 10%: 78.7p","Public-sector buyers 25%: 71.1p","Public final demand 5%: 77.7p","Public final demand 21%: 71.6p","Foreign owners 29%: 76.1p","Foreign owners 58.8%: 72.1p"],"hovertemplate":"%{customdata}<extra></extra>","showlegend":false}],"layout":{"font":{"family":"Inter, system-ui, sans-serif","size":12,"color":"#1f2937"},"margin":{"l":130,"r":20,"t":90,"b":60},"xaxis":{"range":[53.0,83.9],"ticksuffix":"p","gridcolor":"#eef2f7","zeroline":false,"fixedrange":true},"yaxis":{"autorange":"reversed","fixedrange":true,"tickfont":{"size":12}},"shapes":[{"type":"line","x0":74.7,"x1":74.7,"y0":-0.5,"y1":5.5,"line":{"color":"#1f2937","width":1.2,"dash":"dot"}}],"annotations":[{"text":"Central 74.7p","x":74.7,"y":-0.75,"showarrow":false,"font":{"size":11,"color":"#1f2937"}}],"showlegend":false,"updatemenus":[{"type":"dropdown","x":0,"y":1.16,"xanchor":"left","yanchor":"bottom","showactive":true,"bgcolor":"white","bordercolor":"#cbd5e1","font":{"size":12},"buttons":[{"label":"UK households","method":"update","args":[{"x":[[56.0,74.7,null,60.0,80.9,null,71.6,80.5,null,71.1,78.7,null,71.6,77.7,null,72.1,76.1,null],[56.0,60.0,68.4,80.9,80.5,71.6,78.7,71.1,77.7,71.6,76.1,72.1]],"marker.color":["#cbd5e1",["#64748b","#64748b","#64748b","#319795","#319795","#64748b","#319795","#64748b","#319795","#64748b","#319795","#64748b"]],"customdata":[null,["Seller absorption 25%: 56.0p","Price pass-through 0%: 60.0p","Price pass-through 40%: 68.4p","Price pass-through 100%: 80.9p","Exports 0%: 80.5p","Exports 22.8%: 71.6p","Public-sector buyers 10%: 78.7p","Public-sector buyers 25%: 71.1p","Public final demand 5%: 77.7p","Public final demand 21%: 71.6p","Foreign owners 29%: 76.1p","Foreign owners 58.8%: 72.1p"]]},{"xaxis.range":[53.0,83.9],"xaxis.ticksuffix":"p","shapes":[{"type":"line","x0":74.7,"x1":74.7,"y0":-0.5,"y1":5.5,"line":{"color":"#1f2937","width":1.2,"dash":"dot"}}],"annotations":[{"text":"Central 74.7p","x":74.7,"y":-0.75,"showarrow":false,"font":{"size":11,"color":"#1f2937"}}]}]},{"label":"Abroad","method":"update","args":[{"x":[[11.5,33.7,null,8.9,17.8,null,5.3,14.8,null,10.6,12.7,null,11.5,11.5,null,10.1,14.1,null],[33.7,17.8,14.2,8.9,5.3,14.8,12.7,10.6,11.5,11.5,10.1,14.1]],"marker.color":["#cbd5e1",["#319795","#319795","#319795","#64748b","#64748b","#319795","#319795","#64748b","#cbd5e1","#cbd5e1","#64748b","#319795"]],"customdata":[null,["Seller absorption 25%: 33.7p","Price pass-through 0%: 17.8p","Price pass-through 40%: 14.2p","Price pass-through 100%: 8.9p","Exports 0%: 5.3p","Exports 22.8%: 14.8p","Public-sector buyers 10%: 12.7p","Public-sector buyers 25%: 10.6p","Public final demand 5%: 11.5p","Public final demand 21%: 11.5p","Foreign owners 29%: 10.1p","Foreign owners 58.8%: 14.1p"]]},{"xaxis.range":[1.9,37.1],"xaxis.ticksuffix":"p","shapes":[{"type":"line","x0":11.5,"x1":11.5,"y0":-0.5,"y1":5.5,"line":{"color":"#1f2937","width":1.2,"dash":"dot"}}],"annotations":[{"text":"Central 11.5p","x":11.5,"y":-0.75,"showarrow":false,"font":{"size":11,"color":"#1f2937"}}]}]},{"label":"Public sector","method":"update","args":[{"x":[[13.2,17.6,null,13.0,19.5,null,17.2,18.4,null,12.2,22.2,null,14.8,20.4,null,17.6,17.6,null],[13.2,13.0,15.6,19.5,18.4,17.2,12.2,22.2,14.8,20.4,17.6,17.6]],"marker.color":["#cbd5e1",["#64748b","#64748b","#64748b","#319795","#319795","#64748b","#64748b","#319795","#64748b","#319795","#cbd5e1","#cbd5e1"]],"customdata":[null,["Seller absorption 25%: 13.2p","Price pass-through 0%: 13.0p","Price pass-through 40%: 15.6p","Price pass-through 100%: 19.5p","Exports 0%: 18.4p","Exports 22.8%: 17.2p","Public-sector buyers 10%: 12.2p","Public-sector buyers 25%: 22.2p","Public final demand 5%: 14.8p","Public final demand 21%: 20.4p","Foreign owners 29%: 17.6p","Foreign owners 58.8%: 17.6p"]]},{"xaxis.range":[11.0,23.4],"xaxis.ticksuffix":"p","shapes":[{"type":"line","x0":17.6,"x1":17.6,"y0":-0.5,"y1":5.5,"line":{"color":"#1f2937","width":1.2,"dash":"dot"}}],"annotations":[{"text":"Central 17.6p","x":17.6,"y":-0.75,"showarrow":false,"font":{"size":11,"color":"#1f2937"}}]}]},{"label":"Corporation tax offset","method":"update","args":[{"x":[[3.3,4.4,null,0.0,14.8,null,4.4,4.4,null,4.1,4.9,null,4.4,4.4,null,4.4,4.4,null],[3.3,14.8,8.9,0.0,4.4,4.4,4.9,4.1,4.4,4.4,4.4,4.4]],"marker.color":["#cbd5e1",["#64748b","#319795","#319795","#64748b","#cbd5e1","#cbd5e1","#319795","#64748b","#cbd5e1","#cbd5e1","#cbd5e1","#cbd5e1"]],"customdata":[null,["Seller absorption 25%: 3.3p","Price pass-through 0%: 14.8p","Price pass-through 40%: 8.9p","Price pass-through 100%: 0.0p","Exports 0%: 4.4p","Exports 22.8%: 4.4p","Public-sector buyers 10%: 4.9p","Public-sector buyers 25%: 4.1p","Public final demand 5%: 4.4p","Public final demand 21%: 4.4p","Foreign owners 29%: 4.4p","Foreign owners 58.8%: 4.4p"]]},{"xaxis.range":[-1.8,16.6],"xaxis.ticksuffix":"p","shapes":[{"type":"line","x0":4.4,"x1":4.4,"y0":-0.5,"y1":5.5,"line":{"color":"#1f2937","width":1.2,"dash":"dot"}}],"annotations":[{"text":"Central 4.4p","x":4.4,"y":-0.75,"showarrow":false,"font":{"size":11,"color":"#1f2937"}}]}]},{"label":"Net revenue incl. VAT","method":"update","args":[{"x":[[86.2,89.7,null,77.7,89.8,null,85.9,86.4,null,81.7,91.4,null,83.1,89.3,null,86.2,86.2,null],[89.7,77.7,82.6,89.8,85.9,86.4,91.4,81.7,89.3,83.1,86.2,86.2]],"marker.color":["#cbd5e1",["#319795","#64748b","#64748b","#319795","#64748b","#319795","#319795","#64748b","#319795","#64748b","#cbd5e1","#cbd5e1"]],"customdata":[null,["Seller absorption 25%: 89.7p","Price pass-through 0%: 77.7p","Price pass-through 40%: 82.6p","Price pass-through 100%: 89.8p","Exports 0%: 85.9p","Exports 22.8%: 86.4p","Public-sector buyers 10%: 91.4p","Public-sector buyers 25%: 81.7p","Public final demand 5%: 89.3p","Public final demand 21%: 83.1p","Foreign owners 29%: 86.2p","Foreign owners 58.8%: 86.2p"]]},{"xaxis.range":[76.1,93.0],"xaxis.ticksuffix":"p","shapes":[{"type":"line","x0":86.2,"x1":86.2,"y0":-0.5,"y1":5.5,"line":{"color":"#1f2937","width":1.2,"dash":"dot"}}],"annotations":[{"text":"Central 86.2p","x":86.2,"y":-0.75,"showarrow":false,"font":{"size":11,"color":"#1f2937"}}]}]},{"label":"Bottom decile's share of gross tax","method":"update","args":[{"x":[[2.7,3.6,null,2.0,4.2,null,3.3,4.0,null,3.3,3.9,null,3.3,3.8,null,3.4,3.6,null],[2.7,2.0,2.9,4.2,4.0,3.3,3.9,3.3,3.8,3.3,3.6,3.4]],"marker.color":["#cbd5e1",["#64748b","#64748b","#64748b","#319795","#319795","#64748b","#319795","#64748b","#319795","#64748b","#cbd5e1","#64748b"]],"customdata":[null,["Seller absorption 25%: 2.7%","Price pass-through 0%: 2.0%","Price pass-through 40%: 2.9%","Price pass-through 100%: 4.2%","Exports 0%: 4.0%","Exports 22.8%: 3.3%","Public-sector buyers 10%: 3.9%","Public-sector buyers 25%: 3.3%","Public final demand 5%: 3.8%","Public final demand 21%: 3.3%","Foreign owners 29%: 3.6%","Foreign owners 58.8%: 3.4%"]]},{"xaxis.range":[1.0,5.2],"xaxis.ticksuffix":"%","shapes":[{"type":"line","x0":3.6,"x1":3.6,"y0":-0.5,"y1":5.5,"line":{"color":"#1f2937","width":1.2,"dash":"dot"}}],"annotations":[{"text":"Central 3.6%","x":3.6,"y":-0.75,"showarrow":false,"font":{"size":11,"color":"#1f2937"}}]}]},{"label":"Top decile's share of gross tax","method":"update","args":[{"x":[[13.9,18.6,null,17.4,19.1,null,18.1,19.5,null,18.0,19.3,null,18.1,19.1,null,18.0,18.9,null],[13.9,17.4,18.1,19.1,19.5,18.1,19.3,18.0,19.1,18.1,18.9,18.0]],"marker.color":["#cbd5e1",["#64748b","#64748b","#64748b","#319795","#319795","#64748b","#319795","#64748b","#319795","#64748b","#319795","#64748b"]],"customdata":[null,["Seller absorption 25%: 13.9%","Price pass-through 0%: 17.4%","Price pass-through 40%: 18.1%","Price pass-through 100%: 19.1%","Exports 0%: 19.5%","Exports 22.8%: 18.1%","Public-sector buyers 10%: 19.3%","Public-sector buyers 25%: 18.0%","Public final demand 5%: 19.1%","Public final demand 21%: 18.1%","Foreign owners 29%: 18.9%","Foreign owners 58.8%: 18.0%"]]},{"xaxis.range":[12.9,20.5],"xaxis.ticksuffix":"%","shapes":[{"type":"line","x0":18.6,"x1":18.6,"y0":-0.5,"y1":5.5,"line":{"color":"#1f2937","width":1.2,"dash":"dot"}}],"annotations":[{"text":"Central 18.6%","x":18.6,"y":-0.75,"showarrow":false,"font":{"size":11,"color":"#1f2937"}}]}]}]}]}}
```

Business purchases taxed. Each row is one channel share; each dot is one value tested, with the others held at their central values. Teal dots raise the chosen outcome and grey dots lower it. Choose the outcome from the menu. Decile shares come from each variant's own PolicyEngine UK run under the occupational exposure key. Source: Ahmadi and Ghenis (2026), Taxing AI tokens in the UK.

Sending all of private buyers' cost to profits, with none passed into prices, lowers the household burden to 60.0 pence. Lower corporation tax receipts and owners abroad then take part of the profit loss. Studies of business taxes find that workers bear part of them through wages, a channel the paper does not model; it would move part of the profit-borne share onto UK workers in proportion to their earnings. The corporation tax rate matters little: with business purchases taxed at 5% on the central base, a 19% rate instead of 25% raises the household burden from £134.4 million to £135.5 million.

Three readings of the base and its buyers also move the result (Figure 9). Deloitte's £958 million may include VAT, in which case the household band is divided by 1.2. Some business buyers are VAT-exempt or non-profit and cannot recover VAT on the tax, which gives a range. And £0.36 billion of personal subscriptions used outside work may belong to households rather than businesses.

```chart
{
  "type": "bar",
  "orientation": "horizontal",
  "legend": false,
  "title": "Figure 9: UK households' burden under alternative readings of the base",
  "subtitle": "Pence per £1 of gross token tax, business purchases taxed.",
  "xKey": "reading",
  "series": [
    {
      "key": "p",
      "name": "UK households' burden",
      "color": "primary"
    }
  ],
  "data": [
    {
      "reading": "Central",
      "p": 74.7
    },
    {
      "reading": "Deloitte figure includes VAT",
      "p": 71.7
    },
    {
      "reading": "VAT-exempt buyers, low",
      "p": 75.8
    },
    {
      "reading": "VAT-exempt buyers, high",
      "p": 76.6
    },
    {
      "reading": "Personal subscriptions to households",
      "p": 80.9
    }
  ],
  "format": {
    "decimals": 1,
    "suffix": "p"
  },
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK"
}
```

Under the VAT-inclusive reading, taxing households' own purchases only raises £42 million at 5% instead of £50 million. Moving personal subscriptions to households raises their share of the base from 27.8% to 37.8%, and the top decile's share of the household burden under the occupational exposure key from 24.9% to 26.8%.

## Revenue

Gross revenue is the rate times the base (Figure 10). On the low and high bases, a 5% rate raises £110 million and £310 million with business purchases taxed, and £30 million and £80 million when only households' own purchases are taxed.

```chart
{
  "type": "bar",
  "title": "Figure 10: Gross token tax revenue in 2026 by rate",
  "subtitle": "£ million a year, central base, before any behavioural response.",
  "xKey": "rate",
  "series": [
    {
      "key": "b2b",
      "name": "Business purchases taxed",
      "color": "primary",
      "format": {
        "decimals": 0,
        "prefix": "£",
        "suffix": "m"
      }
    },
    {
      "key": "fco",
      "name": "Households' own purchases only",
      "color": "secondary",
      "format": {
        "decimals": 0,
        "prefix": "£",
        "suffix": "m"
      }
    }
  ],
  "data": [
    {
      "rate": "2%",
      "b2b": 72,
      "fco": 20
    },
    {
      "rate": "5%",
      "b2b": 180,
      "fco": 50
    },
    {
      "rate": "15%",
      "b2b": 540,
      "fco": 150
    }
  ],
  "height": 320,
  "format": {
    "decimals": 0,
    "prefix": "£",
    "suffix": "m"
  },
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK",
  "select": {
    "label": "Design",
    "default": "b2b"
  },
  "legend": false,
  "valueLabels": true
}
```

Figure 11 deducts the offsets the ledger records. At 2% and 15% on the central base, net revenue including VAT is £62 million and £465 million with business purchases taxed, and £24 million and £180 million when only households' own purchases are taxed.

```chart
{
  "type": "waterfall",
  "title": "Figure 11: From gross to net revenue at a 5% rate",
  "subtitle": "£ million a year, central base. Net revenue deducts the corporation tax offset (Corp. tax) and the tax the public sector pays (Public), and adds the VAT charged on the tax.",
  "panelKey": "design",
  "steps": [
    {
      "key": "gross",
      "name": "Gross",
      "kind": "level",
      "legend": "Revenue",
      "color": "primary"
    },
    {
      "key": "ct",
      "name": "Corp. tax",
      "kind": "change",
      "color": "quinary"
    },
    {
      "key": "pub",
      "name": "Public",
      "kind": "change",
      "color": "quinary"
    },
    {
      "key": "vat",
      "name": "VAT",
      "kind": "change",
      "color": "secondary"
    },
    {
      "key": "net",
      "name": "Net",
      "kind": "level",
      "legend": "Revenue",
      "color": "primary"
    }
  ],
  "data": [
    {
      "design": "Business purchases taxed",
      "gross": 180,
      "ct": -8,
      "pub": -32,
      "vat": 15,
      "net": 155
    },
    {
      "design": "Households' own purchases only",
      "gross": 50,
      "ct": 0,
      "pub": 0,
      "vat": 10,
      "net": 60
    }
  ],
  "format": {
    "decimals": 0,
    "prefix": "£",
    "suffix": "m"
  },
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK"
}
```

Official costings count tax paid by public bodies in a measure's yield: in the [Office for Budget Responsibility's costing](https://obr.uk/efo/economic-and-fiscal-outlook-october-2024/) of the 2024 rise in employer National Insurance contributions, the Treasury's compensation to public employers was shown separately. Deducting the tax the public sector pays is therefore appropriate only if public budgets rise to cover it; otherwise users of public services bear it through lower provision. These are illustrative static receipts from ledger arithmetic, not costings: they assume no demand response and no change in other tax receipts beyond the corporation tax offset and the VAT on the tax.

The paper applies a constant price elasticity to the static base to show how far revenue could fall. The largest value tested, −1.1, comes from [Demirer et al. (2025)](https://www.nber.org/papers/w34608), who estimate it from price differences between providers serving the same model; it measures substitution between providers, and the authors expect the elasticity for AI as a whole to be smaller.

```chart
{
  "type": "line",
  "title": "Figure 12: Change in gross revenue under a demand response",
  "subtitle": "% change from the static figure, by price elasticity of demand. The change depends only on the rate and the elasticity, so it is the same for both designs.",
  "xKey": "e",
  "xLabel": "Price elasticity of demand",
  "series": [
    {
      "key": "r15",
      "name": "15% rate",
      "color": "primary"
    },
    {
      "key": "r5",
      "name": "5% rate",
      "color": "secondary"
    },
    {
      "key": "r2",
      "name": "2% rate",
      "color": "quinary"
    }
  ],
  "data": [
    {
      "e": -1.1,
      "r15": -14.3,
      "r5": -5.2,
      "r2": -2.2
    },
    {
      "e": -0.75,
      "r15": -10.0,
      "r5": -3.6,
      "r2": -1.5
    },
    {
      "e": -0.5,
      "r15": -6.7,
      "r5": -2.4,
      "r2": -1.0
    },
    {
      "e": -0.25,
      "r15": -3.4,
      "r5": -1.2,
      "r2": -0.5
    },
    {
      "e": 0.0,
      "r15": 0.0,
      "r5": 0.0,
      "r2": 0.0
    }
  ],
  "format": {
    "decimals": 1,
    "suffix": "%"
  },
  "xFormat": {
    "decimals": 2
  },
  "yLabel": "Change in gross revenue",
  "source": "Ahmadi and Ghenis (2026), Taxing AI tokens in the UK"
}
```

The calculation sits outside PolicyEngine UK and covers revenue only; no distributional result is computed under a demand response.

At an elasticity of −1.1, gross revenue falls 2.2% below the static figure at a 2% rate, 5.2% at 5% and 14.3% at 15%; with business purchases taxed at 15%, that takes it from £540 million to £463 million. Buyers could also respond by running open-weight models on their own hardware, or providers could fold AI charges into untaxed software; the paper knows of no estimate of these responses.

## Methodology

The paper uses [PolicyEngine UK](https://github.com/PolicyEngine/policyengine-uk) 2.102.2 on the enhanced Family Resources Survey 2024-25 (data release 1.57.4), which holds 52,846 household records weighted to 31.42 million households in 2026, with 2026-27 tax and benefit parameters. PolicyEngine UK serves as an allocation device: none of its tax or benefit rules changes.

The ledger sends each pound of tax to its channels, and three channels carry the UK households' part into the model:

- **Business pass-through into prices** follows each household's total consumption, through the model's consumer incidence parameter.
- **Lower returns on shares** follow each household's corporate-sector wealth, through the model's corporate incidence parameter.
- **Households' own purchases** follow the allocation key, through a structural reform that adds each household's share to the same consumer incidence variable.

Each run is checked as it is made: each channel must allocate its own amount, the weighted change in household net income must equal minus the sum of the three amounts, and every other tax, benefit and income in the model must stay unchanged. No reported household number is scaled from another run.

The token tax project chose the tax rates and demand elasticities tested. It decided that the tax sits inside the VAT base, that the narrower design covers households' own purchases and that HBAI deciles are the headline measure. It preferred the occupational exposure key and agreed the pass-through shares PolicyEngine proposed. PolicyEngine added the other allocation keys and is responsible for the analysis.

The main limits:

- No one has measured how AI sellers pass a tax on to buyers, so every channel share is an assumption, varied in Figure 8.
- No UK household survey records spending on AI. The five keys are proxies for who buys AI tools, and the earnings keys assume spending rises in proportion to pay.
- Business pass-through follows total consumption, although AI use is concentrated in some industries. The ownership key measures household corporate-sector wealth, including pensions, rather than ownership of the firms that buy AI.
- The £3.6 billion spending base is preliminary, and its range spans a factor of nearly three, an assumed scenario scale rather than a demonstrated uncertainty band.
- The analysis is static: it holds taxed spending fixed, applies to 2026 alone and includes no wage channel, no change in AI adoption and no general-equilibrium adjustment. Only the revenue calculation in Figure 12 allows a demand response.
- The household figures exclude changes in public services and the use of the revenue.

Read the full paper, with every input and its source: [Taxing AI tokens in the UK: incidence under alternative assumptions](https://github.com/PolicyEngine/uk-token-tax).
