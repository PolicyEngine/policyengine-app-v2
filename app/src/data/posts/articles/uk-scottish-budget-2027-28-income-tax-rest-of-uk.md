In the Scottish Budget on 3 December 2026, the Finance Secretary, Jenny Gilruth, raised the starter and basic income tax bands with inflation for 2027-28, kept the higher, advanced and top thresholds at their current cash levels, and left the six rates on earnings and pensions unchanged ([Scottish Budget 2027-28, chapter 2](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/)). This post compares income tax for a Scottish taxpayer in 2027-28 with income tax for someone on the same earnings elsewhere in the UK, and shows what the rise in the starter and basic thresholds and the freeze of the higher, advanced and top thresholds do to that comparison. Our [Scottish Budget 2027-28 briefing](https://www.policyengine.org/uk/research/uk-scottish-budget-2027-28-briefing) covers all the measures we model, and our [Scottish Budget 2027-28 dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28) lets you explore the results by measure, year and household.

Key results for 2027-28, from PolicyEngine's household calculations and population estimates:

- Under the Budget's thresholds, a single employee in Scotland earning up to £34,223 pays up to £41 a year less income tax than in the rest of the UK, and £1,489 more at £50,000.
- The Budget raises the top of the starter band by £139 and the top of the basic band by £591. Had it frozen both in cash, no taxpayer would pay more than about £7 a year extra (£7.30).
- The Scottish Government expects over 52% of Scottish taxpayers to pay less than they would elsewhere in the UK in 2027-28 ([Scottish Budget 2027-28, chapter 2](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/)). PolicyEngine estimates that 55.2% of Scottish income taxpayers pay less income tax than they would on the rest-of-UK schedule, against 59.1% in our baseline, which leaves out the Budget's rates on property income.
- The rise is already in the Scottish Fiscal Commission's baseline forecast, so it has no Budget cost.
- Against thresholds raised by 3.5%, the freeze of the higher, advanced and top thresholds adds £228 a year to income tax for a single employee earning between £44,746 and £75,000, £293 between £77,177 and £125,140, and £424 from £129,503.
- The Scottish Fiscal Commission forecasts 896,000 higher, advanced and top rate taxpayers in 2027-28, 27.2% of Scottish taxpayers, up from 825,000 (25.9%) in 2026-27.
- PolicyEngine estimates that the freeze raises about £215 million in 2027-28 against thresholds raised by 3.5%, before any behavioural response, and that about 50,000 taxpayers pay the higher rate who would not with the threshold raised.

National Insurance is reserved to Westminster and is the same in Scotland as in the rest of the UK, so every difference below comes from income tax.

## What the Budget set for 2027-28

Scotland sets six income tax bands for earnings and pensions; savings and dividend income are taxed on the UK schedule. The rest of the UK has three bands. Both share the £12,570 personal allowance, which is frozen to 2030-31 and withdrawn by £1 for every £2 of income above £100,000.

The Scottish Budget 2026-27 froze the higher, advanced and top rate thresholds at £43,662, £75,000 and £125,140 to 2028-29, and this Budget keeps them there. The SNP's 2026 manifesto pledged not to increase the number of bands or rates, and it does not mention thresholds ([Fraser of Allander Institute, 17 April 2026](https://fraserofallander.org/2026-scottish-manifesto-analysis-scottish-national-party/)). The Budget changes neither the number of bands nor the rates on earnings, self-employment and pension income. It raises the starter and basic bands, whose tops rose by 7.4% in 2026-27.

```chart
{
  "type": "bar",
  "title": "Figure 1: Income tax bands on earnings, Scotland and the rest of the UK",
  "subtitle": "Width of each band in £ of annual income above the £12,570 personal allowance, up to £150,000, coloured by rate. Band tops are in the text below.",
  "xKey": "schedule",
  "orientation": "horizontal",
  "stacked": true,
  "valueLabels": false,
  "series": [
    {"key": "r19", "name": "19% (starter)", "color": "primary"},
    {"key": "r20", "name": "20% (basic)", "color": "secondary"},
    {"key": "r21", "name": "21% (intermediate)", "color": "tertiary"},
    {"key": "r40", "name": "40% (rest-of-UK higher)", "color": "quaternary"},
    {"key": "r42", "name": "42% (higher)", "color": "quinary"},
    {"key": "r45", "name": "45% (advanced; rest-of-UK additional)", "color": "positive"},
    {"key": "r48", "name": "48% (top)", "color": "negative"}
  ],
  "data": [
    {"schedule": "Scotland 2026-27", "r19": 3967, "r20": 12989, "r21": 14136, "r42": 31338, "r45": 50140, "r48": 24860},
    {"schedule": "Scotland 2027-28", "r19": 4106, "r20": 13441, "r21": 13545, "r42": 31338, "r45": 50140, "r48": 24860},
    {"schedule": "Rest of the UK", "r20": 37700, "r40": 74870, "r45": 24860}
  ],
  "yLabel": "Income above the personal allowance (£)",
  "format": {"decimals": 0, "prefix": "£", "separator": true},
  "source": "Scottish Budget 2027-28, Table 2.01 (gov.scot); Scottish rate resolution 2026-27; policyengine-uk 2.179.2 for the rest of the UK"
}
```

The 2027-28 Scottish bands are those of [Table 2.01 of the Scottish Budget 2027-28](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/), which the Scottish Parliament has still to confirm in a Scottish rate resolution: starter (19%) from £12,571 to £16,676, basic (20%) to £30,117, intermediate (21%) to £43,662, higher (42%) to £75,000, advanced (45%) to £125,140 and top (48%) above it. In 2026-27 the starter band ran to £16,537 and the basic band to £29,526, with the other thresholds the same ([Scottish rate resolution 2026-27](https://www.parliament.scot/chamber-and-committees/votes-and-motions/S6M-20844), S6M-20844). The rest of the UK charges 20% to £50,270, 40% to £125,140 and 45% above it in both years.

The Budget raises the top of the starter band by £139 (£16,676 less £16,537, or 0.8%) and the top of the basic band by £591 (£30,117 less £29,526, or 2.0%). Measured above the personal allowance, the starter limit rises from £3,967 to £4,106 and the basic limit from £16,956 to £17,547, each by 3.5%, the September 2026 Consumer Prices Index rate that the Scottish Government's [ready reckoners](https://www.gov.scot/publications/scottish-budget-2027-2028-scottish-tax-ready-reckoners/pages/3/) give for inflationary uprating.

Our baseline for 2027-28 already raised both limits with the Consumer Prices Index on the Office for Budget Responsibility's October 2026 forecast, 3.4%, without rounding, which puts the band tops at £16,672.67 and £30,105.91. The Budget's band tops are £3.33 and £11.09 higher, which lowers income tax by at most £0.14 a year against our baseline.

The Budget also sets Scottish income tax on property income 6p above the rate on earnings in every band, from 25% to 54%, where the UK Government has set rest-of-UK property income rates 4p above its rates on other income. The Scottish Fiscal Commission estimates that the 6p raises £76 million in 2027-28 ([Scotland's Economic and Fiscal Forecasts, December 2026](https://fiscalcommission.scot/publications/scotlands-economic-and-fiscal-forecasts-december-2026/)), and the Scottish Government says that about 4.5% of Scottish taxpayers receive property income ([Scottish Budget 2027-28, chapter 2](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/)). The Scottish Government estimates that the UK's 4p rate reduced the Scottish Budget by £69 million. The household comparisons below cover earnings only; the population estimates in Table 2 include property income.

## Income tax at a range of salaries

Figure 2 compares a single employee aged 35 in Scotland with the same employee taxed on the rest-of-UK schedule, with the thresholds as set in the Budget.

```chart
{
  "type": "line",
  "title": "Figure 2: Income tax by gross earnings, Scotland and the rest of the UK, single employee, 2027-28",
  "subtitle": "£ a year, thresholds as set in the Budget. Points every £1,000 from £13,000, plus £12,570 and each threshold; the lines are straight between thresholds.",
  "xKey": "gross",
  "xLabel": "Gross earnings (£ a year)",
  "series": [
    {
      "key": "scotland",
      "name": "Scotland",
      "color": "primary"
    },
    {
      "key": "ruk",
      "name": "Rest of the UK",
      "color": "quinary"
    }
  ],
  "data": [
    {"gross": 12570, "scotland": 0, "ruk": 0},
    {"gross": 13000, "scotland": 81.7, "ruk": 86},
    {"gross": 14000, "scotland": 271.7, "ruk": 286},
    {"gross": 15000, "scotland": 461.7, "ruk": 486},
    {"gross": 16000, "scotland": 651.7, "ruk": 686},
    {"gross": 16537, "scotland": 753.73, "ruk": 793.4},
    {"gross": 16676, "scotland": 780.14, "ruk": 821.2},
    {"gross": 17000, "scotland": 844.94, "ruk": 886},
    {"gross": 18000, "scotland": 1044.94, "ruk": 1086},
    {"gross": 19000, "scotland": 1244.94, "ruk": 1286},
    {"gross": 20000, "scotland": 1444.94, "ruk": 1486},
    {"gross": 21000, "scotland": 1644.94, "ruk": 1686},
    {"gross": 22000, "scotland": 1844.94, "ruk": 1886},
    {"gross": 23000, "scotland": 2044.94, "ruk": 2086},
    {"gross": 24000, "scotland": 2244.94, "ruk": 2286},
    {"gross": 25000, "scotland": 2444.94, "ruk": 2486},
    {"gross": 26000, "scotland": 2644.94, "ruk": 2686},
    {"gross": 27000, "scotland": 2844.94, "ruk": 2886},
    {"gross": 28000, "scotland": 3044.94, "ruk": 3086},
    {"gross": 29000, "scotland": 3244.94, "ruk": 3286},
    {"gross": 29526, "scotland": 3350.14, "ruk": 3391.2},
    {"gross": 30000, "scotland": 3444.94, "ruk": 3486},
    {"gross": 30117, "scotland": 3468.34, "ruk": 3509.4},
    {"gross": 31000, "scotland": 3653.77, "ruk": 3686},
    {"gross": 32000, "scotland": 3863.77, "ruk": 3886},
    {"gross": 33000, "scotland": 4073.77, "ruk": 4086},
    {"gross": 34000, "scotland": 4283.77, "ruk": 4286},
    {"gross": 34223, "scotland": 4330.6, "ruk": 4330.6},
    {"gross": 35000, "scotland": 4493.77, "ruk": 4486},
    {"gross": 36000, "scotland": 4703.77, "ruk": 4686},
    {"gross": 37000, "scotland": 4913.77, "ruk": 4886},
    {"gross": 38000, "scotland": 5123.77, "ruk": 5086},
    {"gross": 39000, "scotland": 5333.77, "ruk": 5286},
    {"gross": 40000, "scotland": 5543.77, "ruk": 5486},
    {"gross": 41000, "scotland": 5753.77, "ruk": 5686},
    {"gross": 42000, "scotland": 5963.77, "ruk": 5886},
    {"gross": 43000, "scotland": 6173.77, "ruk": 6086},
    {"gross": 43662, "scotland": 6312.79, "ruk": 6218.4},
    {"gross": 44000, "scotland": 6454.75, "ruk": 6286},
    {"gross": 45000, "scotland": 6874.75, "ruk": 6486},
    {"gross": 46000, "scotland": 7294.75, "ruk": 6686},
    {"gross": 47000, "scotland": 7714.75, "ruk": 6886},
    {"gross": 48000, "scotland": 8134.75, "ruk": 7086},
    {"gross": 49000, "scotland": 8554.75, "ruk": 7286},
    {"gross": 50000, "scotland": 8974.75, "ruk": 7486},
    {"gross": 50270, "scotland": 9088.15, "ruk": 7540},
    {"gross": 51000, "scotland": 9394.75, "ruk": 7832},
    {"gross": 52000, "scotland": 9814.75, "ruk": 8232},
    {"gross": 53000, "scotland": 10234.75, "ruk": 8632},
    {"gross": 54000, "scotland": 10654.75, "ruk": 9032},
    {"gross": 55000, "scotland": 11074.75, "ruk": 9432},
    {"gross": 56000, "scotland": 11494.75, "ruk": 9832},
    {"gross": 57000, "scotland": 11914.75, "ruk": 10232},
    {"gross": 58000, "scotland": 12334.75, "ruk": 10632},
    {"gross": 59000, "scotland": 12754.75, "ruk": 11032},
    {"gross": 60000, "scotland": 13174.75, "ruk": 11432},
    {"gross": 61000, "scotland": 13594.75, "ruk": 11832},
    {"gross": 62000, "scotland": 14014.75, "ruk": 12232},
    {"gross": 63000, "scotland": 14434.75, "ruk": 12632},
    {"gross": 64000, "scotland": 14854.75, "ruk": 13032},
    {"gross": 65000, "scotland": 15274.75, "ruk": 13432},
    {"gross": 66000, "scotland": 15694.75, "ruk": 13832},
    {"gross": 67000, "scotland": 16114.75, "ruk": 14232},
    {"gross": 68000, "scotland": 16534.75, "ruk": 14632},
    {"gross": 69000, "scotland": 16954.75, "ruk": 15032},
    {"gross": 70000, "scotland": 17374.75, "ruk": 15432},
    {"gross": 71000, "scotland": 17794.75, "ruk": 15832},
    {"gross": 72000, "scotland": 18214.75, "ruk": 16232},
    {"gross": 73000, "scotland": 18634.75, "ruk": 16632},
    {"gross": 74000, "scotland": 19054.75, "ruk": 17032},
    {"gross": 75000, "scotland": 19474.75, "ruk": 17432},
    {"gross": 76000, "scotland": 19924.75, "ruk": 17832},
    {"gross": 77000, "scotland": 20374.75, "ruk": 18232},
    {"gross": 78000, "scotland": 20824.75, "ruk": 18632},
    {"gross": 79000, "scotland": 21274.75, "ruk": 19032},
    {"gross": 80000, "scotland": 21724.75, "ruk": 19432},
    {"gross": 81000, "scotland": 22174.75, "ruk": 19832},
    {"gross": 82000, "scotland": 22624.75, "ruk": 20232},
    {"gross": 83000, "scotland": 23074.75, "ruk": 20632},
    {"gross": 84000, "scotland": 23524.75, "ruk": 21032},
    {"gross": 85000, "scotland": 23974.75, "ruk": 21432},
    {"gross": 86000, "scotland": 24424.75, "ruk": 21832},
    {"gross": 87000, "scotland": 24874.75, "ruk": 22232},
    {"gross": 88000, "scotland": 25324.75, "ruk": 22632},
    {"gross": 89000, "scotland": 25774.75, "ruk": 23032},
    {"gross": 90000, "scotland": 26224.75, "ruk": 23432},
    {"gross": 91000, "scotland": 26674.75, "ruk": 23832},
    {"gross": 92000, "scotland": 27124.75, "ruk": 24232},
    {"gross": 93000, "scotland": 27574.75, "ruk": 24632},
    {"gross": 94000, "scotland": 28024.75, "ruk": 25032},
    {"gross": 95000, "scotland": 28474.75, "ruk": 25432},
    {"gross": 96000, "scotland": 28924.75, "ruk": 25832},
    {"gross": 97000, "scotland": 29374.75, "ruk": 26232},
    {"gross": 98000, "scotland": 29824.75, "ruk": 26632},
    {"gross": 99000, "scotland": 30274.75, "ruk": 27032},
    {"gross": 100000, "scotland": 30724.75, "ruk": 27432},
    {"gross": 101000, "scotland": 31399.75, "ruk": 28032},
    {"gross": 102000, "scotland": 32074.75, "ruk": 28632},
    {"gross": 103000, "scotland": 32749.75, "ruk": 29232},
    {"gross": 104000, "scotland": 33424.75, "ruk": 29832},
    {"gross": 105000, "scotland": 34099.75, "ruk": 30432},
    {"gross": 106000, "scotland": 34774.75, "ruk": 31032},
    {"gross": 107000, "scotland": 35449.75, "ruk": 31632},
    {"gross": 108000, "scotland": 36124.75, "ruk": 32232},
    {"gross": 109000, "scotland": 36799.75, "ruk": 32832},
    {"gross": 110000, "scotland": 37474.75, "ruk": 33432},
    {"gross": 111000, "scotland": 38149.75, "ruk": 34032},
    {"gross": 112000, "scotland": 38824.75, "ruk": 34632},
    {"gross": 113000, "scotland": 39499.75, "ruk": 35232},
    {"gross": 114000, "scotland": 40174.75, "ruk": 35832},
    {"gross": 115000, "scotland": 40849.75, "ruk": 36432},
    {"gross": 116000, "scotland": 41524.75, "ruk": 37032},
    {"gross": 117000, "scotland": 42199.75, "ruk": 37632},
    {"gross": 118000, "scotland": 42874.75, "ruk": 38232},
    {"gross": 119000, "scotland": 43549.75, "ruk": 38832},
    {"gross": 120000, "scotland": 44224.75, "ruk": 39432},
    {"gross": 121000, "scotland": 44899.75, "ruk": 40032},
    {"gross": 122000, "scotland": 45574.75, "ruk": 40632},
    {"gross": 123000, "scotland": 46249.75, "ruk": 41232},
    {"gross": 124000, "scotland": 46924.75, "ruk": 41832},
    {"gross": 125000, "scotland": 47599.75, "ruk": 42432},
    {"gross": 125140, "scotland": 47694.25, "ruk": 42516},
    {"gross": 126000, "scotland": 48107.05, "ruk": 42903},
    {"gross": 127000, "scotland": 48587.05, "ruk": 43353},
    {"gross": 128000, "scotland": 49067.05, "ruk": 43803},
    {"gross": 129000, "scotland": 49547.05, "ruk": 44253},
    {"gross": 130000, "scotland": 50027.05, "ruk": 44703},
    {"gross": 131000, "scotland": 50507.05, "ruk": 45153},
    {"gross": 132000, "scotland": 50987.05, "ruk": 45603},
    {"gross": 133000, "scotland": 51467.05, "ruk": 46053},
    {"gross": 134000, "scotland": 51947.05, "ruk": 46503},
    {"gross": 135000, "scotland": 52427.05, "ruk": 46953},
    {"gross": 136000, "scotland": 52907.05, "ruk": 47403},
    {"gross": 137000, "scotland": 53387.05, "ruk": 47853},
    {"gross": 138000, "scotland": 53867.05, "ruk": 48303},
    {"gross": 139000, "scotland": 54347.05, "ruk": 48753},
    {"gross": 140000, "scotland": 54827.05, "ruk": 49203},
    {"gross": 141000, "scotland": 55307.05, "ruk": 49653},
    {"gross": 142000, "scotland": 55787.05, "ruk": 50103},
    {"gross": 143000, "scotland": 56267.05, "ruk": 50553},
    {"gross": 144000, "scotland": 56747.05, "ruk": 51003},
    {"gross": 145000, "scotland": 57227.05, "ruk": 51453},
    {"gross": 146000, "scotland": 57707.05, "ruk": 51903},
    {"gross": 147000, "scotland": 58187.05, "ruk": 52353},
    {"gross": 148000, "scotland": 58667.05, "ruk": 52803},
    {"gross": 149000, "scotland": 59147.05, "ruk": 53253},
    {"gross": 150000, "scotland": 59627.05, "ruk": 53703}
  ],
  "markers": [
    {
      "x": 43662,
      "label": "Scottish higher rate from £43,663"
    },
    {
      "x": 50270,
      "label": "Rest-of-UK higher rate from £50,271"
    }
  ],
  "yLabel": "Income tax (£ a year)",
  "format": {
    "decimals": 0,
    "prefix": "£",
    "separator": true
  },
  "xFormat": {
    "decimals": 0,
    "prefix": "£",
    "separator": true
  },
  "source": "PolicyEngine UK household calculations, policyengine-uk 2.179.2; thresholds from the Scottish Budget 2027-28, Table 2.01"
}
```

**Table 1: Income tax, National Insurance and take-home pay for a single employee at five salaries, 2027-28 (£ a year)**

| Gross earnings | Income tax, Scotland | Income tax, rest of the UK | Scotland less rest of the UK | Employee National Insurance (both) | Take-home pay, Scotland | Take-home pay, rest of the UK |
| -: | -: | -: | -: | -: | -: | -: |
| £20,000 | £1,445 | £1,486 | -£41 | £594 | £17,961 | £17,920 |
| £30,000 | £3,445 | £3,486 | -£41 | £1,394 | £25,161 | £25,120 |
| £50,000 | £8,975 | £7,486 | +£1,489 | £2,994 | £38,031 | £39,520 |
| £100,000 | £30,725 | £27,432 | +£3,293 | £4,011 | £65,265 | £68,557 |
| £150,000 | £59,627 | £53,703 | +£5,924 | £5,011 | £85,362 | £91,286 |

Take-home pay is gross earnings less income tax and employee National Insurance. The employee has no other income, no pension contributions, no student loan and no benefits. Figures are rounded to the nearest pound, so they may not subtract exactly.

The pattern follows from the bands. Between £16,676 and £30,117, the 19% starter rate saves a Scottish taxpayer £41.06 a year against the rest-of-UK basic rate: 1% of the £4,106 starter band. Above £30,117, the 21% intermediate rate takes 1p more of each pound than the rest-of-UK basic rate, which uses up that saving £4,106 later, at £34,223. From £43,663 the 42% higher rate applies in Scotland while the rest of the UK charges 20% up to £50,270, so the gap widens from £94 at £43,662 to £1,548 at £50,270. Between £100,000 and £125,140, where the personal allowance is withdrawn, the Scottish advanced rate of 45% compares with the rest-of-UK higher rate of 40%.

<details>
<summary>Show more: the difference, take-home pay, National Insurance and a threshold freeze</summary>

```chart
{
  "type": "line",
  "title": "Figure 3: Income tax in Scotland less income tax on the rest-of-UK schedule, single employee, 2027-28",
  "subtitle": "£ a year; above zero, more tax in Scotland. The two are equal at £34,223.",
  "xKey": "gross",
  "xLabel": "Gross earnings (£ a year)",
  "series": [
    {
      "key": "gap",
      "name": "Scotland less rest of the UK",
      "color": "primary"
    }
  ],
  "data": [
    {"gross": 12570, "gap": 0},
    {"gross": 13000, "gap": -4.3},
    {"gross": 14000, "gap": -14.3},
    {"gross": 15000, "gap": -24.3},
    {"gross": 16000, "gap": -34.3},
    {"gross": 16537, "gap": -39.67},
    {"gross": 16676, "gap": -41.06},
    {"gross": 17000, "gap": -41.06},
    {"gross": 18000, "gap": -41.06},
    {"gross": 19000, "gap": -41.06},
    {"gross": 20000, "gap": -41.06},
    {"gross": 21000, "gap": -41.06},
    {"gross": 22000, "gap": -41.06},
    {"gross": 23000, "gap": -41.06},
    {"gross": 24000, "gap": -41.06},
    {"gross": 25000, "gap": -41.06},
    {"gross": 26000, "gap": -41.06},
    {"gross": 27000, "gap": -41.06},
    {"gross": 28000, "gap": -41.06},
    {"gross": 29000, "gap": -41.06},
    {"gross": 29526, "gap": -41.06},
    {"gross": 30000, "gap": -41.06},
    {"gross": 30117, "gap": -41.06},
    {"gross": 31000, "gap": -32.23},
    {"gross": 32000, "gap": -22.23},
    {"gross": 33000, "gap": -12.23},
    {"gross": 34000, "gap": -2.23},
    {"gross": 34223, "gap": 0},
    {"gross": 35000, "gap": 7.77},
    {"gross": 36000, "gap": 17.77},
    {"gross": 37000, "gap": 27.77},
    {"gross": 38000, "gap": 37.77},
    {"gross": 39000, "gap": 47.77},
    {"gross": 40000, "gap": 57.77},
    {"gross": 41000, "gap": 67.77},
    {"gross": 42000, "gap": 77.77},
    {"gross": 43000, "gap": 87.77},
    {"gross": 43662, "gap": 94.39},
    {"gross": 44000, "gap": 168.75},
    {"gross": 45000, "gap": 388.75},
    {"gross": 46000, "gap": 608.75},
    {"gross": 47000, "gap": 828.75},
    {"gross": 48000, "gap": 1048.75},
    {"gross": 49000, "gap": 1268.75},
    {"gross": 50000, "gap": 1488.75},
    {"gross": 50270, "gap": 1548.15},
    {"gross": 51000, "gap": 1562.75},
    {"gross": 52000, "gap": 1582.75},
    {"gross": 53000, "gap": 1602.75},
    {"gross": 54000, "gap": 1622.75},
    {"gross": 55000, "gap": 1642.75},
    {"gross": 56000, "gap": 1662.75},
    {"gross": 57000, "gap": 1682.75},
    {"gross": 58000, "gap": 1702.75},
    {"gross": 59000, "gap": 1722.75},
    {"gross": 60000, "gap": 1742.75},
    {"gross": 61000, "gap": 1762.75},
    {"gross": 62000, "gap": 1782.75},
    {"gross": 63000, "gap": 1802.75},
    {"gross": 64000, "gap": 1822.75},
    {"gross": 65000, "gap": 1842.75},
    {"gross": 66000, "gap": 1862.75},
    {"gross": 67000, "gap": 1882.75},
    {"gross": 68000, "gap": 1902.75},
    {"gross": 69000, "gap": 1922.75},
    {"gross": 70000, "gap": 1942.75},
    {"gross": 71000, "gap": 1962.75},
    {"gross": 72000, "gap": 1982.75},
    {"gross": 73000, "gap": 2002.75},
    {"gross": 74000, "gap": 2022.75},
    {"gross": 75000, "gap": 2042.75},
    {"gross": 76000, "gap": 2092.75},
    {"gross": 77000, "gap": 2142.75},
    {"gross": 78000, "gap": 2192.75},
    {"gross": 79000, "gap": 2242.75},
    {"gross": 80000, "gap": 2292.75},
    {"gross": 81000, "gap": 2342.75},
    {"gross": 82000, "gap": 2392.75},
    {"gross": 83000, "gap": 2442.75},
    {"gross": 84000, "gap": 2492.75},
    {"gross": 85000, "gap": 2542.75},
    {"gross": 86000, "gap": 2592.75},
    {"gross": 87000, "gap": 2642.75},
    {"gross": 88000, "gap": 2692.75},
    {"gross": 89000, "gap": 2742.75},
    {"gross": 90000, "gap": 2792.75},
    {"gross": 91000, "gap": 2842.75},
    {"gross": 92000, "gap": 2892.75},
    {"gross": 93000, "gap": 2942.75},
    {"gross": 94000, "gap": 2992.75},
    {"gross": 95000, "gap": 3042.75},
    {"gross": 96000, "gap": 3092.75},
    {"gross": 97000, "gap": 3142.75},
    {"gross": 98000, "gap": 3192.75},
    {"gross": 99000, "gap": 3242.75},
    {"gross": 100000, "gap": 3292.75},
    {"gross": 101000, "gap": 3367.75},
    {"gross": 102000, "gap": 3442.75},
    {"gross": 103000, "gap": 3517.75},
    {"gross": 104000, "gap": 3592.75},
    {"gross": 105000, "gap": 3667.75},
    {"gross": 106000, "gap": 3742.75},
    {"gross": 107000, "gap": 3817.75},
    {"gross": 108000, "gap": 3892.75},
    {"gross": 109000, "gap": 3967.75},
    {"gross": 110000, "gap": 4042.75},
    {"gross": 111000, "gap": 4117.75},
    {"gross": 112000, "gap": 4192.75},
    {"gross": 113000, "gap": 4267.75},
    {"gross": 114000, "gap": 4342.75},
    {"gross": 115000, "gap": 4417.75},
    {"gross": 116000, "gap": 4492.75},
    {"gross": 117000, "gap": 4567.75},
    {"gross": 118000, "gap": 4642.75},
    {"gross": 119000, "gap": 4717.75},
    {"gross": 120000, "gap": 4792.75},
    {"gross": 121000, "gap": 4867.75},
    {"gross": 122000, "gap": 4942.75},
    {"gross": 123000, "gap": 5017.75},
    {"gross": 124000, "gap": 5092.75},
    {"gross": 125000, "gap": 5167.75},
    {"gross": 125140, "gap": 5178.25},
    {"gross": 126000, "gap": 5204.05},
    {"gross": 127000, "gap": 5234.05},
    {"gross": 128000, "gap": 5264.05},
    {"gross": 129000, "gap": 5294.05},
    {"gross": 130000, "gap": 5324.05},
    {"gross": 131000, "gap": 5354.05},
    {"gross": 132000, "gap": 5384.05},
    {"gross": 133000, "gap": 5414.05},
    {"gross": 134000, "gap": 5444.05},
    {"gross": 135000, "gap": 5474.05},
    {"gross": 136000, "gap": 5504.05},
    {"gross": 137000, "gap": 5534.05},
    {"gross": 138000, "gap": 5564.05},
    {"gross": 139000, "gap": 5594.05},
    {"gross": 140000, "gap": 5624.05},
    {"gross": 141000, "gap": 5654.05},
    {"gross": 142000, "gap": 5684.05},
    {"gross": 143000, "gap": 5714.05},
    {"gross": 144000, "gap": 5744.05},
    {"gross": 145000, "gap": 5774.05},
    {"gross": 146000, "gap": 5804.05},
    {"gross": 147000, "gap": 5834.05},
    {"gross": 148000, "gap": 5864.05},
    {"gross": 149000, "gap": 5894.05},
    {"gross": 150000, "gap": 5924.05}
  ],
  "markers": [
    {
      "x": 34223,
      "label": "Equal at £34,223"
    },
    {
      "x": 43662,
      "label": "Scottish higher rate from £43,663"
    },
    {
      "x": 50270,
      "label": "Rest-of-UK higher rate from £50,271"
    }
  ],
  "yLabel": "Difference in income tax (£ a year)",
  "format": {
    "decimals": 0,
    "prefix": "£",
    "separator": true,
    "signed": true
  },
  "xFormat": {
    "decimals": 0,
    "prefix": "£",
    "separator": true
  },
  "source": "PolicyEngine UK household calculations, policyengine-uk 2.179.2; thresholds from the Scottish Budget 2027-28, Table 2.01"
}
```

```chart
{
  "type": "line",
  "title": "Figure 4: Take-home pay by gross earnings, Scotland and the rest of the UK, single employee, 2027-28",
  "subtitle": "£ a year: gross earnings less income tax and employee National Insurance.",
  "xKey": "gross",
  "xLabel": "Gross earnings (£ a year)",
  "series": [
    {
      "key": "scotland",
      "name": "Scotland",
      "color": "primary"
    },
    {
      "key": "ruk",
      "name": "Rest of the UK",
      "color": "quinary"
    }
  ],
  "data": [
    {"gross": 12570, "scotland": 12570, "ruk": 12570},
    {"gross": 13000, "scotland": 12883.9, "ruk": 12879.6},
    {"gross": 14000, "scotland": 13613.9, "ruk": 13599.6},
    {"gross": 15000, "scotland": 14343.9, "ruk": 14319.6},
    {"gross": 16000, "scotland": 15073.9, "ruk": 15039.6},
    {"gross": 16537, "scotland": 15465.91, "ruk": 15426.24},
    {"gross": 16676, "scotland": 15567.38, "ruk": 15526.32},
    {"gross": 17000, "scotland": 15800.66, "ruk": 15759.6},
    {"gross": 18000, "scotland": 16520.66, "ruk": 16479.6},
    {"gross": 19000, "scotland": 17240.66, "ruk": 17199.6},
    {"gross": 20000, "scotland": 17960.66, "ruk": 17919.6},
    {"gross": 21000, "scotland": 18680.66, "ruk": 18639.6},
    {"gross": 22000, "scotland": 19400.66, "ruk": 19359.6},
    {"gross": 23000, "scotland": 20120.66, "ruk": 20079.6},
    {"gross": 24000, "scotland": 20840.66, "ruk": 20799.6},
    {"gross": 25000, "scotland": 21560.66, "ruk": 21519.6},
    {"gross": 26000, "scotland": 22280.66, "ruk": 22239.6},
    {"gross": 27000, "scotland": 23000.66, "ruk": 22959.6},
    {"gross": 28000, "scotland": 23720.66, "ruk": 23679.6},
    {"gross": 29000, "scotland": 24440.66, "ruk": 24399.6},
    {"gross": 29526, "scotland": 24819.38, "ruk": 24778.32},
    {"gross": 30000, "scotland": 25160.66, "ruk": 25119.6},
    {"gross": 30117, "scotland": 25244.9, "ruk": 25203.84},
    {"gross": 31000, "scotland": 25871.83, "ruk": 25839.6},
    {"gross": 32000, "scotland": 26581.83, "ruk": 26559.6},
    {"gross": 33000, "scotland": 27291.83, "ruk": 27279.6},
    {"gross": 34000, "scotland": 28001.83, "ruk": 27999.6},
    {"gross": 34223, "scotland": 28160.16, "ruk": 28160.16},
    {"gross": 35000, "scotland": 28711.83, "ruk": 28719.6},
    {"gross": 36000, "scotland": 29421.83, "ruk": 29439.6},
    {"gross": 37000, "scotland": 30131.83, "ruk": 30159.6},
    {"gross": 38000, "scotland": 30841.83, "ruk": 30879.6},
    {"gross": 39000, "scotland": 31551.83, "ruk": 31599.6},
    {"gross": 40000, "scotland": 32261.83, "ruk": 32319.6},
    {"gross": 41000, "scotland": 32971.83, "ruk": 33039.6},
    {"gross": 42000, "scotland": 33681.83, "ruk": 33759.6},
    {"gross": 43000, "scotland": 34391.83, "ruk": 34479.6},
    {"gross": 43662, "scotland": 34861.85, "ruk": 34956.24},
    {"gross": 44000, "scotland": 35030.85, "ruk": 35199.6},
    {"gross": 45000, "scotland": 35530.85, "ruk": 35919.6},
    {"gross": 46000, "scotland": 36030.85, "ruk": 36639.6},
    {"gross": 47000, "scotland": 36530.85, "ruk": 37359.6},
    {"gross": 48000, "scotland": 37030.85, "ruk": 38079.6},
    {"gross": 49000, "scotland": 37530.85, "ruk": 38799.6},
    {"gross": 50000, "scotland": 38030.85, "ruk": 39519.6},
    {"gross": 50270, "scotland": 38165.85, "ruk": 39714},
    {"gross": 51000, "scotland": 38574.65, "ruk": 40137.4},
    {"gross": 52000, "scotland": 39134.65, "ruk": 40717.4},
    {"gross": 53000, "scotland": 39694.65, "ruk": 41297.4},
    {"gross": 54000, "scotland": 40254.65, "ruk": 41877.4},
    {"gross": 55000, "scotland": 40814.65, "ruk": 42457.4},
    {"gross": 56000, "scotland": 41374.65, "ruk": 43037.4},
    {"gross": 57000, "scotland": 41934.65, "ruk": 43617.4},
    {"gross": 58000, "scotland": 42494.65, "ruk": 44197.4},
    {"gross": 59000, "scotland": 43054.65, "ruk": 44777.4},
    {"gross": 60000, "scotland": 43614.65, "ruk": 45357.4},
    {"gross": 61000, "scotland": 44174.65, "ruk": 45937.4},
    {"gross": 62000, "scotland": 44734.65, "ruk": 46517.4},
    {"gross": 63000, "scotland": 45294.65, "ruk": 47097.4},
    {"gross": 64000, "scotland": 45854.65, "ruk": 47677.4},
    {"gross": 65000, "scotland": 46414.65, "ruk": 48257.4},
    {"gross": 66000, "scotland": 46974.65, "ruk": 48837.4},
    {"gross": 67000, "scotland": 47534.65, "ruk": 49417.4},
    {"gross": 68000, "scotland": 48094.65, "ruk": 49997.4},
    {"gross": 69000, "scotland": 48654.65, "ruk": 50577.4},
    {"gross": 70000, "scotland": 49214.65, "ruk": 51157.4},
    {"gross": 71000, "scotland": 49774.65, "ruk": 51737.4},
    {"gross": 72000, "scotland": 50334.65, "ruk": 52317.4},
    {"gross": 73000, "scotland": 50894.65, "ruk": 52897.4},
    {"gross": 74000, "scotland": 51454.65, "ruk": 53477.4},
    {"gross": 75000, "scotland": 52014.65, "ruk": 54057.4},
    {"gross": 76000, "scotland": 52544.65, "ruk": 54637.4},
    {"gross": 77000, "scotland": 53074.65, "ruk": 55217.4},
    {"gross": 78000, "scotland": 53604.65, "ruk": 55797.4},
    {"gross": 79000, "scotland": 54134.65, "ruk": 56377.4},
    {"gross": 80000, "scotland": 54664.65, "ruk": 56957.4},
    {"gross": 81000, "scotland": 55194.65, "ruk": 57537.4},
    {"gross": 82000, "scotland": 55724.65, "ruk": 58117.4},
    {"gross": 83000, "scotland": 56254.65, "ruk": 58697.4},
    {"gross": 84000, "scotland": 56784.65, "ruk": 59277.4},
    {"gross": 85000, "scotland": 57314.65, "ruk": 59857.4},
    {"gross": 86000, "scotland": 57844.65, "ruk": 60437.4},
    {"gross": 87000, "scotland": 58374.65, "ruk": 61017.4},
    {"gross": 88000, "scotland": 58904.65, "ruk": 61597.4},
    {"gross": 89000, "scotland": 59434.65, "ruk": 62177.4},
    {"gross": 90000, "scotland": 59964.65, "ruk": 62757.4},
    {"gross": 91000, "scotland": 60494.65, "ruk": 63337.4},
    {"gross": 92000, "scotland": 61024.65, "ruk": 63917.4},
    {"gross": 93000, "scotland": 61554.65, "ruk": 64497.4},
    {"gross": 94000, "scotland": 62084.65, "ruk": 65077.4},
    {"gross": 95000, "scotland": 62614.65, "ruk": 65657.4},
    {"gross": 96000, "scotland": 63144.65, "ruk": 66237.4},
    {"gross": 97000, "scotland": 63674.65, "ruk": 66817.4},
    {"gross": 98000, "scotland": 64204.65, "ruk": 67397.4},
    {"gross": 99000, "scotland": 64734.65, "ruk": 67977.4},
    {"gross": 100000, "scotland": 65264.65, "ruk": 68557.4},
    {"gross": 101000, "scotland": 65569.65, "ruk": 68937.4},
    {"gross": 102000, "scotland": 65874.65, "ruk": 69317.4},
    {"gross": 103000, "scotland": 66179.65, "ruk": 69697.4},
    {"gross": 104000, "scotland": 66484.65, "ruk": 70077.4},
    {"gross": 105000, "scotland": 66789.65, "ruk": 70457.4},
    {"gross": 106000, "scotland": 67094.65, "ruk": 70837.4},
    {"gross": 107000, "scotland": 67399.65, "ruk": 71217.4},
    {"gross": 108000, "scotland": 67704.65, "ruk": 71597.4},
    {"gross": 109000, "scotland": 68009.65, "ruk": 71977.4},
    {"gross": 110000, "scotland": 68314.65, "ruk": 72357.4},
    {"gross": 111000, "scotland": 68619.65, "ruk": 72737.4},
    {"gross": 112000, "scotland": 68924.65, "ruk": 73117.4},
    {"gross": 113000, "scotland": 69229.65, "ruk": 73497.4},
    {"gross": 114000, "scotland": 69534.65, "ruk": 73877.4},
    {"gross": 115000, "scotland": 69839.65, "ruk": 74257.4},
    {"gross": 116000, "scotland": 70144.65, "ruk": 74637.4},
    {"gross": 117000, "scotland": 70449.65, "ruk": 75017.4},
    {"gross": 118000, "scotland": 70754.65, "ruk": 75397.4},
    {"gross": 119000, "scotland": 71059.65, "ruk": 75777.4},
    {"gross": 120000, "scotland": 71364.65, "ruk": 76157.4},
    {"gross": 121000, "scotland": 71669.65, "ruk": 76537.4},
    {"gross": 122000, "scotland": 71974.65, "ruk": 76917.4},
    {"gross": 123000, "scotland": 72279.65, "ruk": 77297.4},
    {"gross": 124000, "scotland": 72584.65, "ruk": 77677.4},
    {"gross": 125000, "scotland": 72889.65, "ruk": 78057.4},
    {"gross": 125140, "scotland": 72932.35, "ruk": 78110.6},
    {"gross": 126000, "scotland": 73362.35, "ruk": 78566.4},
    {"gross": 127000, "scotland": 73862.35, "ruk": 79096.4},
    {"gross": 128000, "scotland": 74362.35, "ruk": 79626.4},
    {"gross": 129000, "scotland": 74862.35, "ruk": 80156.4},
    {"gross": 130000, "scotland": 75362.35, "ruk": 80686.4},
    {"gross": 131000, "scotland": 75862.35, "ruk": 81216.4},
    {"gross": 132000, "scotland": 76362.35, "ruk": 81746.4},
    {"gross": 133000, "scotland": 76862.35, "ruk": 82276.4},
    {"gross": 134000, "scotland": 77362.35, "ruk": 82806.4},
    {"gross": 135000, "scotland": 77862.35, "ruk": 83336.4},
    {"gross": 136000, "scotland": 78362.35, "ruk": 83866.4},
    {"gross": 137000, "scotland": 78862.35, "ruk": 84396.4},
    {"gross": 138000, "scotland": 79362.35, "ruk": 84926.4},
    {"gross": 139000, "scotland": 79862.35, "ruk": 85456.4},
    {"gross": 140000, "scotland": 80362.35, "ruk": 85986.4},
    {"gross": 141000, "scotland": 80862.35, "ruk": 86516.4},
    {"gross": 142000, "scotland": 81362.35, "ruk": 87046.4},
    {"gross": 143000, "scotland": 81862.35, "ruk": 87576.4},
    {"gross": 144000, "scotland": 82362.35, "ruk": 88106.4},
    {"gross": 145000, "scotland": 82862.35, "ruk": 88636.4},
    {"gross": 146000, "scotland": 83362.35, "ruk": 89166.4},
    {"gross": 147000, "scotland": 83862.35, "ruk": 89696.4},
    {"gross": 148000, "scotland": 84362.35, "ruk": 90226.4},
    {"gross": 149000, "scotland": 84862.35, "ruk": 90756.4},
    {"gross": 150000, "scotland": 85362.35, "ruk": 91286.4}
  ],
  "yLabel": "Take-home pay (£ a year)",
  "format": {
    "decimals": 0,
    "prefix": "£",
    "separator": true
  },
  "xFormat": {
    "decimals": 0,
    "prefix": "£",
    "separator": true
  },
  "source": "PolicyEngine UK household calculations, policyengine-uk 2.179.2; thresholds from the Scottish Budget 2027-28, Table 2.01"
}
```

```chart
{
  "type": "line",
  "title": "Figure 5: Employee National Insurance by gross earnings, single employee, 2027-28",
  "subtitle": "£ a year; the same in Scotland and the rest of the UK.",
  "xKey": "gross",
  "xLabel": "Gross earnings (£ a year)",
  "series": [
    {
      "key": "ni",
      "name": "Employee National Insurance",
      "color": "primary"
    }
  ],
  "data": [
    {"gross": 12570, "ni": 0},
    {"gross": 13000, "ni": 34.4},
    {"gross": 14000, "ni": 114.4},
    {"gross": 15000, "ni": 194.4},
    {"gross": 16000, "ni": 274.4},
    {"gross": 16537, "ni": 317.36},
    {"gross": 16676, "ni": 328.48},
    {"gross": 17000, "ni": 354.4},
    {"gross": 18000, "ni": 434.4},
    {"gross": 19000, "ni": 514.4},
    {"gross": 20000, "ni": 594.4},
    {"gross": 21000, "ni": 674.4},
    {"gross": 22000, "ni": 754.4},
    {"gross": 23000, "ni": 834.4},
    {"gross": 24000, "ni": 914.4},
    {"gross": 25000, "ni": 994.4},
    {"gross": 26000, "ni": 1074.4},
    {"gross": 27000, "ni": 1154.4},
    {"gross": 28000, "ni": 1234.4},
    {"gross": 29000, "ni": 1314.4},
    {"gross": 29526, "ni": 1356.48},
    {"gross": 30000, "ni": 1394.4},
    {"gross": 30117, "ni": 1403.76},
    {"gross": 31000, "ni": 1474.4},
    {"gross": 32000, "ni": 1554.4},
    {"gross": 33000, "ni": 1634.4},
    {"gross": 34000, "ni": 1714.4},
    {"gross": 34223, "ni": 1732.24},
    {"gross": 35000, "ni": 1794.4},
    {"gross": 36000, "ni": 1874.4},
    {"gross": 37000, "ni": 1954.4},
    {"gross": 38000, "ni": 2034.4},
    {"gross": 39000, "ni": 2114.4},
    {"gross": 40000, "ni": 2194.4},
    {"gross": 41000, "ni": 2274.4},
    {"gross": 42000, "ni": 2354.4},
    {"gross": 43000, "ni": 2434.4},
    {"gross": 43662, "ni": 2487.36},
    {"gross": 44000, "ni": 2514.4},
    {"gross": 45000, "ni": 2594.4},
    {"gross": 46000, "ni": 2674.4},
    {"gross": 47000, "ni": 2754.4},
    {"gross": 48000, "ni": 2834.4},
    {"gross": 49000, "ni": 2914.4},
    {"gross": 50000, "ni": 2994.4},
    {"gross": 50270, "ni": 3016},
    {"gross": 51000, "ni": 3030.6},
    {"gross": 52000, "ni": 3050.6},
    {"gross": 53000, "ni": 3070.6},
    {"gross": 54000, "ni": 3090.6},
    {"gross": 55000, "ni": 3110.6},
    {"gross": 56000, "ni": 3130.6},
    {"gross": 57000, "ni": 3150.6},
    {"gross": 58000, "ni": 3170.6},
    {"gross": 59000, "ni": 3190.6},
    {"gross": 60000, "ni": 3210.6},
    {"gross": 61000, "ni": 3230.6},
    {"gross": 62000, "ni": 3250.6},
    {"gross": 63000, "ni": 3270.6},
    {"gross": 64000, "ni": 3290.6},
    {"gross": 65000, "ni": 3310.6},
    {"gross": 66000, "ni": 3330.6},
    {"gross": 67000, "ni": 3350.6},
    {"gross": 68000, "ni": 3370.6},
    {"gross": 69000, "ni": 3390.6},
    {"gross": 70000, "ni": 3410.6},
    {"gross": 71000, "ni": 3430.6},
    {"gross": 72000, "ni": 3450.6},
    {"gross": 73000, "ni": 3470.6},
    {"gross": 74000, "ni": 3490.6},
    {"gross": 75000, "ni": 3510.6},
    {"gross": 76000, "ni": 3530.6},
    {"gross": 77000, "ni": 3550.6},
    {"gross": 78000, "ni": 3570.6},
    {"gross": 79000, "ni": 3590.6},
    {"gross": 80000, "ni": 3610.6},
    {"gross": 81000, "ni": 3630.6},
    {"gross": 82000, "ni": 3650.6},
    {"gross": 83000, "ni": 3670.6},
    {"gross": 84000, "ni": 3690.6},
    {"gross": 85000, "ni": 3710.6},
    {"gross": 86000, "ni": 3730.6},
    {"gross": 87000, "ni": 3750.6},
    {"gross": 88000, "ni": 3770.6},
    {"gross": 89000, "ni": 3790.6},
    {"gross": 90000, "ni": 3810.6},
    {"gross": 91000, "ni": 3830.6},
    {"gross": 92000, "ni": 3850.6},
    {"gross": 93000, "ni": 3870.6},
    {"gross": 94000, "ni": 3890.6},
    {"gross": 95000, "ni": 3910.6},
    {"gross": 96000, "ni": 3930.6},
    {"gross": 97000, "ni": 3950.6},
    {"gross": 98000, "ni": 3970.6},
    {"gross": 99000, "ni": 3990.6},
    {"gross": 100000, "ni": 4010.6},
    {"gross": 101000, "ni": 4030.6},
    {"gross": 102000, "ni": 4050.6},
    {"gross": 103000, "ni": 4070.6},
    {"gross": 104000, "ni": 4090.6},
    {"gross": 105000, "ni": 4110.6},
    {"gross": 106000, "ni": 4130.6},
    {"gross": 107000, "ni": 4150.6},
    {"gross": 108000, "ni": 4170.6},
    {"gross": 109000, "ni": 4190.6},
    {"gross": 110000, "ni": 4210.6},
    {"gross": 111000, "ni": 4230.6},
    {"gross": 112000, "ni": 4250.6},
    {"gross": 113000, "ni": 4270.6},
    {"gross": 114000, "ni": 4290.6},
    {"gross": 115000, "ni": 4310.6},
    {"gross": 116000, "ni": 4330.6},
    {"gross": 117000, "ni": 4350.6},
    {"gross": 118000, "ni": 4370.6},
    {"gross": 119000, "ni": 4390.6},
    {"gross": 120000, "ni": 4410.6},
    {"gross": 121000, "ni": 4430.6},
    {"gross": 122000, "ni": 4450.6},
    {"gross": 123000, "ni": 4470.6},
    {"gross": 124000, "ni": 4490.6},
    {"gross": 125000, "ni": 4510.6},
    {"gross": 125140, "ni": 4513.4},
    {"gross": 126000, "ni": 4530.6},
    {"gross": 127000, "ni": 4550.6},
    {"gross": 128000, "ni": 4570.6},
    {"gross": 129000, "ni": 4590.6},
    {"gross": 130000, "ni": 4610.6},
    {"gross": 131000, "ni": 4630.6},
    {"gross": 132000, "ni": 4650.6},
    {"gross": 133000, "ni": 4670.6},
    {"gross": 134000, "ni": 4690.6},
    {"gross": 135000, "ni": 4710.6},
    {"gross": 136000, "ni": 4730.6},
    {"gross": 137000, "ni": 4750.6},
    {"gross": 138000, "ni": 4770.6},
    {"gross": 139000, "ni": 4790.6},
    {"gross": 140000, "ni": 4810.6},
    {"gross": 141000, "ni": 4830.6},
    {"gross": 142000, "ni": 4850.6},
    {"gross": 143000, "ni": 4870.6},
    {"gross": 144000, "ni": 4890.6},
    {"gross": 145000, "ni": 4910.6},
    {"gross": 146000, "ni": 4930.6},
    {"gross": 147000, "ni": 4950.6},
    {"gross": 148000, "ni": 4970.6},
    {"gross": 149000, "ni": 4990.6},
    {"gross": 150000, "ni": 5010.6}
  ],
  "yLabel": "Employee National Insurance (£ a year)",
  "format": {
    "decimals": 0,
    "prefix": "£",
    "separator": true
  },
  "xFormat": {
    "decimals": 0,
    "prefix": "£",
    "separator": true
  },
  "source": "PolicyEngine UK household calculations, policyengine-uk 2.179.2; thresholds from the Scottish Budget 2027-28, Table 2.01"
}
```

```chart
{
  "type": "line",
  "title": "Figure 6: Extra income tax if the starter and basic thresholds had been frozen, single employee, 2027-28",
  "subtitle": "£ a year against the Budget's thresholds, with the starter and basic thresholds at their 2026-27 cash values. The Budget did not freeze them.",
  "xKey": "gross",
  "xLabel": "Gross earnings (£ a year)",
  "series": [
    {
      "key": "extra",
      "name": "Extra tax with a freeze",
      "color": "primary"
    }
  ],
  "data": [
    {"gross": 12570, "extra": 0},
    {"gross": 13000, "extra": 0},
    {"gross": 14000, "extra": 0},
    {"gross": 15000, "extra": 0},
    {"gross": 16000, "extra": 0},
    {"gross": 16537, "extra": 0},
    {"gross": 16676, "extra": 1.39},
    {"gross": 17000, "extra": 1.39},
    {"gross": 18000, "extra": 1.39},
    {"gross": 19000, "extra": 1.39},
    {"gross": 20000, "extra": 1.39},
    {"gross": 21000, "extra": 1.39},
    {"gross": 22000, "extra": 1.39},
    {"gross": 23000, "extra": 1.39},
    {"gross": 24000, "extra": 1.39},
    {"gross": 25000, "extra": 1.39},
    {"gross": 26000, "extra": 1.39},
    {"gross": 27000, "extra": 1.39},
    {"gross": 28000, "extra": 1.39},
    {"gross": 29000, "extra": 1.39},
    {"gross": 29526, "extra": 1.39},
    {"gross": 30000, "extra": 6.13},
    {"gross": 30117, "extra": 7.3},
    {"gross": 31000, "extra": 7.3},
    {"gross": 32000, "extra": 7.3},
    {"gross": 33000, "extra": 7.3},
    {"gross": 34000, "extra": 7.3},
    {"gross": 34223, "extra": 7.3},
    {"gross": 35000, "extra": 7.3},
    {"gross": 36000, "extra": 7.3},
    {"gross": 37000, "extra": 7.3},
    {"gross": 38000, "extra": 7.3},
    {"gross": 39000, "extra": 7.3},
    {"gross": 40000, "extra": 7.3},
    {"gross": 41000, "extra": 7.3},
    {"gross": 42000, "extra": 7.3},
    {"gross": 43000, "extra": 7.3},
    {"gross": 43662, "extra": 7.3},
    {"gross": 44000, "extra": 7.3},
    {"gross": 45000, "extra": 7.3},
    {"gross": 46000, "extra": 7.3},
    {"gross": 47000, "extra": 7.3},
    {"gross": 48000, "extra": 7.3},
    {"gross": 49000, "extra": 7.3},
    {"gross": 50000, "extra": 7.3},
    {"gross": 50270, "extra": 7.3},
    {"gross": 51000, "extra": 7.3},
    {"gross": 52000, "extra": 7.3},
    {"gross": 53000, "extra": 7.3},
    {"gross": 54000, "extra": 7.3},
    {"gross": 55000, "extra": 7.3},
    {"gross": 56000, "extra": 7.3},
    {"gross": 57000, "extra": 7.3},
    {"gross": 58000, "extra": 7.3},
    {"gross": 59000, "extra": 7.3},
    {"gross": 60000, "extra": 7.3},
    {"gross": 61000, "extra": 7.3},
    {"gross": 62000, "extra": 7.3},
    {"gross": 63000, "extra": 7.3},
    {"gross": 64000, "extra": 7.3},
    {"gross": 65000, "extra": 7.3},
    {"gross": 66000, "extra": 7.3},
    {"gross": 67000, "extra": 7.3},
    {"gross": 68000, "extra": 7.3},
    {"gross": 69000, "extra": 7.3},
    {"gross": 70000, "extra": 7.3},
    {"gross": 71000, "extra": 7.3},
    {"gross": 72000, "extra": 7.3},
    {"gross": 73000, "extra": 7.3},
    {"gross": 74000, "extra": 7.3},
    {"gross": 75000, "extra": 7.3},
    {"gross": 76000, "extra": 7.3},
    {"gross": 77000, "extra": 7.3},
    {"gross": 78000, "extra": 7.3},
    {"gross": 79000, "extra": 7.3},
    {"gross": 80000, "extra": 7.3},
    {"gross": 81000, "extra": 7.3},
    {"gross": 82000, "extra": 7.3},
    {"gross": 83000, "extra": 7.3},
    {"gross": 84000, "extra": 7.3},
    {"gross": 85000, "extra": 7.3},
    {"gross": 86000, "extra": 7.3},
    {"gross": 87000, "extra": 7.3},
    {"gross": 88000, "extra": 7.3},
    {"gross": 89000, "extra": 7.3},
    {"gross": 90000, "extra": 7.3},
    {"gross": 91000, "extra": 7.3},
    {"gross": 92000, "extra": 7.3},
    {"gross": 93000, "extra": 7.3},
    {"gross": 94000, "extra": 7.3},
    {"gross": 95000, "extra": 7.3},
    {"gross": 96000, "extra": 7.3},
    {"gross": 97000, "extra": 7.3},
    {"gross": 98000, "extra": 7.3},
    {"gross": 99000, "extra": 7.3},
    {"gross": 100000, "extra": 7.3},
    {"gross": 101000, "extra": 7.3},
    {"gross": 102000, "extra": 7.3},
    {"gross": 103000, "extra": 7.3},
    {"gross": 104000, "extra": 7.3},
    {"gross": 105000, "extra": 7.3},
    {"gross": 106000, "extra": 7.3},
    {"gross": 107000, "extra": 7.3},
    {"gross": 108000, "extra": 7.3},
    {"gross": 109000, "extra": 7.3},
    {"gross": 110000, "extra": 7.3},
    {"gross": 111000, "extra": 7.3},
    {"gross": 112000, "extra": 7.3},
    {"gross": 113000, "extra": 7.3},
    {"gross": 114000, "extra": 7.3},
    {"gross": 115000, "extra": 7.3},
    {"gross": 116000, "extra": 7.3},
    {"gross": 117000, "extra": 7.3},
    {"gross": 118000, "extra": 7.3},
    {"gross": 119000, "extra": 7.3},
    {"gross": 120000, "extra": 7.3},
    {"gross": 121000, "extra": 7.3},
    {"gross": 122000, "extra": 7.3},
    {"gross": 123000, "extra": 7.3},
    {"gross": 124000, "extra": 7.3},
    {"gross": 125000, "extra": 7.3},
    {"gross": 125140, "extra": 7.3},
    {"gross": 126000, "extra": 7.3},
    {"gross": 127000, "extra": 7.3},
    {"gross": 128000, "extra": 7.3},
    {"gross": 129000, "extra": 7.3},
    {"gross": 130000, "extra": 7.3},
    {"gross": 131000, "extra": 7.3},
    {"gross": 132000, "extra": 7.3},
    {"gross": 133000, "extra": 7.3},
    {"gross": 134000, "extra": 7.3},
    {"gross": 135000, "extra": 7.3},
    {"gross": 136000, "extra": 7.3},
    {"gross": 137000, "extra": 7.3},
    {"gross": 138000, "extra": 7.3},
    {"gross": 139000, "extra": 7.3},
    {"gross": 140000, "extra": 7.3},
    {"gross": 141000, "extra": 7.3},
    {"gross": 142000, "extra": 7.3},
    {"gross": 143000, "extra": 7.3},
    {"gross": 144000, "extra": 7.3},
    {"gross": 145000, "extra": 7.3},
    {"gross": 146000, "extra": 7.3},
    {"gross": 147000, "extra": 7.3},
    {"gross": 148000, "extra": 7.3},
    {"gross": 149000, "extra": 7.3},
    {"gross": 150000, "extra": 7.3}
  ],
  "markers": [
    {
      "x": 16676,
      "label": "£1.39 from £16,676"
    },
    {
      "x": 30117,
      "label": "£7.30 from £30,117"
    }
  ],
  "yLabel": "Extra income tax (£ a year)",
  "format": {
    "decimals": 2,
    "prefix": "£",
    "separator": true
  },
  "xFormat": {
    "decimals": 0,
    "prefix": "£",
    "separator": true
  },
  "source": "PolicyEngine UK household calculations, policyengine-uk 2.179.2; thresholds from the Scottish Budget 2027-28, Table 2.01"
}
```

</details>

## Where a Scottish taxpayer starts to pay more

Figure 3, in the section above, shows the gap at each salary. With the thresholds as set in the Budget, Scottish and rest-of-UK income tax are equal at £34,223: the top of the basic band plus the width of the starter band, £30,117 + £4,106. In 2026-27 the same sum gives £29,526 + £3,967 = £33,493, so the Budget moves the crossover up by £730, the £139 and £591 by which the two band tops rise. The rest-of-UK schedule doesn't change between the two years.

## If the starter and basic thresholds had been frozen

The Budget raised the starter and basic thresholds with inflation, so a cash freeze is a counterfactual. Had the Budget held both at their 2026-27 values, no taxpayer would pay more than £7.30 a year extra, about £7. A freeze would move £139 of income from the 19% starter band into the 20% basic band, which adds £1.39, and £591 from the 20% basic band into the 21% intermediate band, which adds £5.91. A taxpayer earning £30,117 or more would pay the full £7.30, one earning between £16,676 and £29,526 would pay £1.39, and one earning up to £16,537 would pay nothing extra. Figure 6, in the section above, shows the extra tax at each salary. With a freeze, Scottish and rest-of-UK income tax would be equal at £33,493, as in 2026-27.

## The frozen higher, advanced and top thresholds

The Budget holds the higher, advanced and top rate thresholds at £43,662, £75,000 and £125,140. The Scottish Government's [ready reckoners](https://www.gov.scot/publications/scottish-budget-2027-2028-scottish-tax-ready-reckoners/pages/3/) put inflationary uprating at 3.5%, the September 2026 Consumer Prices Index rate, and say that it would raise the higher rate threshold by £1,084, to £44,746. We compare the Budget's schedule with one that raises all three thresholds in that proportion: the higher rate threshold to £44,746, the advanced to £77,177 and the top to £129,503. The last two figures are our derivation.

### What the freeze adds to a tax bill

The freeze adds tax in three steps (Figure 7):

- **Higher rate threshold.** £1,084 of earnings is taxed at 42% and would be taxed at the 21% intermediate rate: £1,084 × 21% = £228 a year, for a single employee earning between £44,746 and £75,000.
- **Advanced rate threshold.** £2,177 of earnings is taxed at 45% and would be taxed at 42%: £2,177 × 3% = £65, for £293 in total between £77,177 and £125,140.
- **Top rate threshold.** £4,363 of earnings is taxed at 48% and would be taxed at 45%: £4,363 × 3% = £131, for £424 in total from £129,503.

```chart
{
  "type": "line",
  "title": "Figure 7: Extra income tax from the frozen higher, advanced and top rate thresholds, single employee in Scotland, 2027-28",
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
  "source": "PolicyEngine UK household calculations, policyengine-uk 2.179.2; thresholds from the Scottish Budget 2027-28, Table 2.01"
}
```

At £50,000, the freeze accounts for £228 of the £1,489 by which Scottish income tax exceeds the rest-of-UK schedule (15%). At £150,000 it accounts for £424 of £5,924 (7%).

### How many taxpayers pay the higher rates

The Scottish Fiscal Commission's [December 2026 forecast](https://fiscalcommission.scot/publications/scotlands-economic-and-fiscal-forecasts-december-2026/) (Chapter 4 supplementary figures, Figure S4.4) gives the number of taxpayers whose marginal rate falls in each band:

- **Higher rate:** 676,000 in 2027-28, up from 626,000 in 2026-27.
- **Advanced rate:** 166,000, up from 150,000.
- **Top rate:** 53,000, up from 49,000.

The three bands together hold 896,000 of 3.30 million taxpayers in 2027-28 (27.2%), against 825,000 of 3.19 million in 2026-27 (25.9%). The rise of 71,000 reflects earnings growth and a larger number of taxpayers as well as the frozen thresholds.

PolicyEngine estimates the freeze against the same schedule with the three thresholds raised by 3.5%, to £44,746, £77,177 and £129,503, holding behaviour fixed:

- **Higher rate taxpayers.** About 50,000 Scottish taxpayers pay the higher rate in 2027-28 with the threshold at £43,662 and would not with it at £44,746. Our model has about 870,000 taxpayers at the higher rate or above with the thresholds frozen, against the Commission's 896,000, and about 820,000 with them raised.
- **Advanced and top rate taxpayers.** We give no estimate. Fewer than 30 survey households have taxable income between the frozen and the raised threshold for either rate.
- **Taxpayers paying more.** About 870,000 taxpayers pay more income tax because of the freeze, £243 a year on average.
- **Revenue.** The freeze raises about £215 million in 2027-28, of which about £195 million comes from the higher rate threshold.

Two official estimates of the freeze:

- **Revenue.** When the Scottish Government announced the freeze, the Commission [estimated in January 2026](https://fiscalcommission.scot/publications/scotlands-economic-and-fiscal-forecasts-january-2026/) that it would raise £124 million in 2027-28 after behavioural responses: £116 million from the higher rate threshold, £7 million from the advanced and £1 million from the top. Its baseline then raised the higher rate threshold to £44,376, on forecast inflation of 2.3%: £714 above the frozen threshold, where a 3.5% rise is £1,084 above it. The Scottish Government's [ready reckoners](https://www.gov.scot/publications/scottish-budget-2027-2028-scottish-tax-ready-reckoners/pages/2/) estimate that raising the higher rate threshold by £1,000 in 2027-28 would cost £157 million, with some behavioural responses included. Our static estimate is about £180 million for each £1,000. The ready reckoners put the same £1,000 rise at £5 million for the advanced rate threshold and £1 million for the top rate threshold. Scaled to the 3.5% rises of £1,084, £2,177 and £4,363, the three give about £185 million (157 × 1.084 + 5 × 2.177 + 1 × 4.363), against our £215 million.
- **Households.** The Scottish Government's [distributional analysis](https://www.gov.scot/publications/scottish-budget-2027-2028-distributional-analysis/pages/4/) estimates that the threshold freezes reduce household income in the highest income decile by almost £400 a year on average, and by close to zero in the lowest.

## Revenue and the share paying less

The rise in the starter and basic thresholds is already in the Scottish Fiscal Commission's baseline forecast, so it has no Budget cost ([Scottish Budget 2027-28, chapter 2](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/)). The Commission forecasts that Scottish income tax raises £23,279 million in 2027-28 ([Scotland's Economic and Fiscal Forecasts, December 2026](https://fiscalcommission.scot/publications/scotlands-economic-and-fiscal-forecasts-december-2026/)), £1,298 million more than the projected block grant adjustment of £21,981 million (Table 2.02 of the Budget chapter). Before the Budget, the Fraser of Allander Institute put that net position at about £903 million, using the Commission's January forecast of £22.8 billion ([Scotland's Budget Report 2027-28](https://fraserofallander.org/wp-content/uploads/2026/11/Scotlands-Budget-Report-2027-28.pdf)).

**Table 2: PolicyEngine estimates of Scottish income taxpayers paying less than on the rest-of-UK income tax schedule**

|   | Pay less | Pay the same or more |
| - | -: | -: |
| 2026-27 | 57.9% | 42.1% |
| 2027-28, PolicyEngine baseline (starter and basic thresholds raised by 3.4%) | 59.1% | 40.9% |
| 2027-28, with the Budget's income tax schedule | 55.2% | 44.8% |

PolicyEngine estimates that 1.84 million of 3.33 million Scottish income taxpayers pay less in 2027-28 under the Budget's schedule. The comparison changes only the income tax schedule and holds everything else as in Scotland. It covers income tax on all income, including savings and dividends, which both schedules tax alike. We count a difference within £1 a year as paying the same, and group it with paying more because fewer than 30 survey households pay the same in 2027-28. In 2026-27, 2.0% pay the same and 40.0% pay more.

The Budget's rates on property income account for the fall from 59.1% to 55.2%. With the announced thresholds alone, 59.2% pay less.

- **Baseline.** A Scottish taxpayer pays 19%, 20% or 21% on property income in the first three bands, below the rest of the UK's 24% from April 2027.
- **Budget.** The same taxpayer pays 25%, 26% or 27%, above the rest of the UK's 24%.
- **Taxpayers without property income.** 58.7% pay less under both the baseline and the Budget's schedule.

The property income step rests on 92 survey households, the fewest behind any figure in the table. Our data has 6.4% of Scottish taxpayers with taxable property income, against the Scottish Government's figure of around 4.5%, and our static estimate of the 6p's yield is about £145 million, against the Commission's £76 million. Our data therefore holds more property income than the official sources, and the property rates move more taxpayers from paying less to paying more in our estimate than they would on the official figures.

The Scottish Government's own forecast is that over 52% of Scottish taxpayers pay less than they would elsewhere in the UK in 2027-28 ([Scottish Budget 2027-28, chapter 2](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/)), 3 percentage points below our estimate. The Budget document does not set out the method, so we cannot reconcile the two. The Scottish Government and the Commission draw on HMRC's tax records, and our model on household survey data. Our model also has a smaller share of taxpayers at the higher rate or above: 26.3%, against the Commission's 27.2%.

## Methodology

The household figures come from [PolicyEngine UK](https://www.policyengine.org/uk/model), policyengine-uk 2.179.2, the version certified in policyengine 6.20.3 and used by our [Scottish Budget 2027-28 dashboard](https://www.policyengine.org/uk/budgets/scottish-2027-28). We computed them on 3 December 2026 from the thresholds in [Table 2.01 of the Scottish Budget 2027-28](https://www.gov.scot/publications/scottish-budget-2027-to-2028/pages/2/).

- **Households.** Each example is a hypothetical single adult aged 35 with employment income only, no pension contributions, no student loan and no other income, living in Scotland. Its rest-of-UK twin is the same person taxed on the rest-of-UK income tax schedule; nothing else changes.
- **Take-home pay.** Gross earnings less income tax and employee National Insurance. It leaves out council tax and other deductions, so it is not the same as the household net income in the dashboard's example households.
- **Schedules.** The Budget schedule sets the 2027-28 starter and basic limits above the personal allowance at £4,106 and £17,547, the band tops of £16,676 and £30,117 less £12,570. The frozen comparator sets them at £3,967 and £16,956, their 2026-27 values. Both keep the higher, advanced and top thresholds at £43,662, £75,000 and £125,140. The model's baseline, used for the population figures, sets the two limits at £4,102.67 and £17,535.91: the 2026-27 values raised by the Consumer Prices Index on the Office for Budget Responsibility's [October 2026 Economic and fiscal outlook](https://obr.uk/efo/economic-and-fiscal-outlook-october-2026/).
- **Crossover.** The salary at which Scottish and rest-of-UK income tax are equal, from a £1 grid between £30,000 and £40,000. A Scottish taxpayer pays more from the next pound.
- **Charts.** Figures 2 to 6 plot the model's results every £1,000 of gross earnings from £13,000 to £150,000, and at £12,570 and each threshold. Income tax and National Insurance are linear between thresholds, so the lines are exact between points.
- **Upper thresholds raised by 3.5%.** The Scottish Government's £1,084 is 3.49% of the £31,092 between the £12,570 personal allowance and the higher rate threshold. We apply the same proportion to the £62,430 between the personal allowance and the advanced rate threshold, and to the whole top rate threshold.
- **Static.** All household figures hold behaviour fixed.
- **Population figures.** PolicyEngine's estimates for all Scottish taxpayers come from a static microsimulation of Microcosm UK data (build b891aa69), on the same model version. The scripts and results are in our [analysis of the comparison and the freeze](https://github.com/PolicyEngine/uk-scottish-budget-2027-28/pull/68). The Budget's schedule there has the announced starter and basic limits, the frozen upper thresholds and property income taxed 6p above the main Scottish rates. A taxpayer is anyone in Scotland with income tax above zero. We count taxpayers by band from non-savings taxable income.
- **Small samples.** The data holds 1,684 survey households in Scotland, 1,429 of them with an income taxpayer. We publish an estimate only when it rests on at least 30 survey households, and round people to 10,000 and revenue to £5 million.
