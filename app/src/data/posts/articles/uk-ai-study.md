_Updated 26 December 2026 to match the December version of the [paper](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7174479). The November version of this post led with a scenario in which displaced workers stay out of work all year; this one leads with a main case in which they return to work, and adds five-year results. We computed the figures with policyengine-uk 3.0.1, policyengine 6.28.3 and policyengine-core 3.43.0, on Microcosm UK build e735f9c8. PolicyEngine UK may give different figures after that date._

If AI displaces part of the UK workforce, how much of the lost income does the tax-benefit system absorb, and who bears the rest? In this [PolicyEngine study](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7174479), we run AI labour-market shocks through the UK tax-benefit system with PolicyEngine UK ([Ahmadi et al., 2026](https://doi.org/10.21105/joss.11115)) and Microcosm, PolicyEngine's calibrated microdataset built from the Family Resources Survey 2024-25.

Key results:

- In the main case, 7% of employees lose their jobs in 2027-28 and most return to work within the year. The Exchequer cost is £8.7 billion if AI is free to firms and £18.0 billion if firms spend 70% of the labour cost they save on AI.
- Absolute poverty rises by 0.7 percentage points before housing costs (BHC) and 1.0 point after. If every displaced worker stayed out of work all year, the rises would be 2.7 and 3.3 points.
- If 0.7% of employees lose their jobs each year instead, the net result in 2031-32 runs from a cost of £5.1 billion to a gain of £9.3 billion, depending on what firms save and what they pay for AI.
- In a separate benchmark scenario, where displaced workers are out of work all year and we do not count corporation tax, each £1 of earnings lost costs the Exchequer 42p through job losses and 55p through pay cuts. Job losses raise poverty by more.

These results are scenario analysis, not a forecast. They trace what the rules legislated or announced for 2027-28 would do if shocks of a given size and kind occurred.

## What we model

We give every employee in Microcosm an AI exposure score based on their occupation group, using the index of [Felten et al. (2021)](https://onlinelibrary.wiley.com/doi/10.1002/smj.3286) adjusted for how far AI complements each occupation ([Pizzinelli et al., 2023](https://www.imf.org/en/publications/wp/issues/2023/10/04/labor-market-exposure-to-ai-cross-country-differences-and-distributional-implications-539656)). Job losses follow exposure. PolicyEngine UK then recomputes each household's taxes and benefits with and without the shock.

The 7% figure comes from [Briggs and Kodnani (2023)](https://www.gspublishing.com/content/research/en/reports/2023/03/27/d64e052b-0f6e-45d7-967b-d7be35fabd16.html), a US scenario covering about ten years, which an [Irish study](https://www.esri.ie/system/files/publications/JR16_0.pdf) (Doorley et al., 2026) also uses. No official UK estimate exists. We report three sets of results:

- **Main case.** The shock lands in one year. Displaced workers return after spells fitted to official data, 4.5 months on average, at 10.6% lower pay. Public sector employees are half as likely as private sector ones to be displaced.
- **Five-year path.** A tenth of the shock lands each year from 2027-28 to 2031-32, and some displaced workers leave the labour force.
- **Benchmark scenario.** This follows the Irish study's conventions: displaced workers are out of work all year, workers who remain receive a 2.6% pay rise, and capital income rises. We use it to compare job losses with pay cuts.

The main case and the five-year path count corporation tax on the labour cost firms save. The benchmark does not, so its costs are not directly comparable with theirs.

## The main case

By construction, the least exposed group, elementary occupations, has no job losses. Rates in the other groups rise with exposure, up to 10.2% in administrative and secretarial work.

```chart
{
  "type": "bar",
  "title": "Figure 1: Employees who lose their job in the main case, by occupation group, 2027-28",
  "xKey": "group",
  "orientation": "horizontal",
  "legend": false,
  "series": [
    {
      "key": "rate",
      "name": "Employees who lose their job",
      "color": "primary"
    }
  ],
  "data": [
    {
      "group": "Administrative and secretarial",
      "rate": 10.2
    },
    {
      "group": "Managers, directors and senior officials",
      "rate": 9.8
    },
    {
      "group": "Professional",
      "rate": 8.9
    },
    {
      "group": "Associate professional",
      "rate": 8.2
    },
    {
      "group": "Sales and customer service",
      "rate": 7.7
    },
    {
      "group": "Caring, leisure and other service",
      "rate": 4.0
    },
    {
      "group": "Skilled trades",
      "rate": 3.0
    },
    {
      "group": "Process, plant and machine operatives",
      "rate": 1.5
    },
    {
      "group": "Elementary",
      "rate": 0.0
    }
  ],
  "yLabel": "Share of employees (%)",
  "format": {
    "decimals": 1,
    "suffix": "%"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

In total, 2.06 million employees lose their jobs. The cost of AI to firms, for which we found no direct estimate, moves the Exchequer cost from £8.7 billion to £18.0 billion because it decides how much of the saved labour cost becomes taxable profit. It barely changes poverty. Neither figure is a central estimate: free AI is a limit, and 70% is our assumption.

Both figures count only the pay lost in the year as firms' saving. If firms kept the full-year saving after displaced workers found new jobs, the AI-free cost would become a net gain. Both also leave out £5.3 billion of public sector pay no longer paid. Counting it would lower the AI-free cost to £3.4 billion, but whether it is a saving depends on whether the services continue.

How long people stay out of work has the largest effect on poverty.

**Table 1: The main case under alternative assumptions, 2027-28**

| Assumption                                                  | Exchequer cost, AI free (£bn) | Exchequer cost, AI costs 70% (£bn) | Change in absolute poverty, BHC (pp) |
| ----------------------------------------------------------- | ----------------------------: | ---------------------------------: | -----------------------------------: |
| **Main case**                                               |                       **8.7** |                           **18.0** |                            **+0.71** |
| Job losses tilted towards workers under 25                  |                           8.6 |                               17.8 |                                +0.70 |
| Job losses spread evenly across employees                   |                           7.4 |                               15.8 |                                +0.73 |
| Pay on return 14.5% lower                                   |                           9.0 |                               18.8 |                                +0.74 |
| Pay on return unchanged                                     |                           7.2 |                               15.1 |                                +0.62 |
| Pay of other private sector workers 2% higher               |                           4.5 |                               13.8 |                                +0.54 |
| Pay of other private sector workers 2% lower                |                          12.6 |                               21.9 |                                +0.79 |
| All displaced workers entitled to Universal Credit claim it |                           9.5 |                               18.8 |                                +0.62 |
| Out of work for 12 months                                   |                          13.1 |                               34.2 |                                +2.72 |

_Each row changes one assumption. The rows on pay cover up to three displaced employees per household, a basis on which the main case costs £8.6 billion with AI free. The rows with unchanged pay on return and with all entitled workers claiming are limits, not estimates. Poverty is shown with AI free._

## The shock over five years

By 2031-32, about 1.04 million people have lost a job to AI on this path, half as many as in the main case. Unemployment is about 80,000 higher than it would have been, and about 70,000 more people are out of the labour force. Most of the others have returned to work at lower pay.

```chart
{
  "type": "bar",
  "title": "Figure 2: Extra people unemployed or out of the labour force, 2027-28 to 2031-32",
  "subtitle": "0.7% of employees lose their jobs each year; compared with the same year without AI",
  "xKey": "year",
  "stacked": true,
  "segmentLabels": true,
  "series": [
    {
      "key": "u",
      "name": "Unemployed",
      "color": "primary"
    },
    {
      "key": "i",
      "name": "Out of the labour force",
      "color": "quinary"
    }
  ],
  "data": [
    {
      "year": "2027-28",
      "u": 60,
      "i": 20
    },
    {
      "year": "2028-29",
      "u": 70,
      "i": 40
    },
    {
      "year": "2029-30",
      "u": 80,
      "i": 60
    },
    {
      "year": "2030-31",
      "u": 80,
      "i": 70
    },
    {
      "year": "2031-32",
      "u": 80,
      "i": 70
    }
  ],
  "yLabel": "Thousands of people",
  "format": {
    "decimals": 0
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

These figures assume that displaced workers find jobs at the rates unemployed people did in 2025. BHC poverty is 0.19 percentage points higher in 2031-32 than without AI. It would be 0.09 points higher if nobody left the labour force, and 0.26 points higher if workers left it at the rate in the raw survey data.

The Exchequer result depends on two things the study does not estimate. The first is what firms save: only the pay lost in that year, or the full cost of every job displaced to date, which assumes that each worker who returns to work adds new output. The second is what firms pay for AI.

```chart
{
  "type": "bar",
  "title": "Figure 3: Net cost to the Exchequer by what firms save and what AI costs them, 2027-28 to 2031-32",
  "subtitle": "2027-28 prices; negative values are a net gain to the Exchequer",
  "xKey": "year",
  "valueLabels": false,
  "series": [
    {
      "key": "a0",
      "name": "Year's lost pay, AI free",
      "color": "primary"
    },
    {
      "key": "a7",
      "name": "Year's lost pay, AI costs 70%",
      "color": "secondary"
    },
    {
      "key": "b0",
      "name": "Every lost job, AI free",
      "color": "tertiary"
    },
    {
      "key": "b7",
      "name": "Every lost job, AI costs 70%",
      "color": "quinary"
    }
  ],
  "data": [
    {
      "year": "2027-28",
      "a0": 0.8,
      "a7": 1.8,
      "b0": -0.9,
      "b7": 1.3
    },
    {
      "year": "2028-29",
      "a0": 1.3,
      "a7": 2.8,
      "b0": -2.6,
      "b7": 1.6
    },
    {
      "year": "2029-30",
      "a0": 1.7,
      "a7": 3.6,
      "b0": -4.7,
      "b7": 1.7
    },
    {
      "year": "2030-31",
      "a0": 2.1,
      "a7": 4.4,
      "b0": -6.9,
      "b7": 1.7
    },
    {
      "year": "2031-32",
      "a0": 2.5,
      "a7": 5.1,
      "b0": -9.3,
      "b7": 1.5
    }
  ],
  "yLabel": "Net cost (£ billion)",
  "format": {
    "decimals": 1,
    "prefix": "£",
    "suffix": "bn"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

The £9.3 billion gain requires both that AI costs firms nothing and that every return to work adds output. It is a limit, not an estimate. The £5.1 billion cost is not a central estimate either: it assumes that returns to work add no output and that AI absorbs 70% of the saving. On a slower path based on what UK firms [expect](https://bfi.uchicago.edu/wp-content/uploads/2026/03/BFI_WP_2026-47.pdf), costs, gains and poverty changes are about a third smaller. That path treats the whole expected fall in employment as job losses and extends a three-year survey answer to five years.

## Job losses compared with pay cuts

AI could also lower pay without removing jobs ([Acemoglu and Restrepo, 2022](https://www.nber.org/papers/w28920)). We take the earnings lost in the benchmark scenario and deliver the same total as pay cuts, larger in more exposed occupations.

```chart
{
  "type": "bar",
  "title": "Figure 4: The same earnings loss as job losses and as pay cuts, 2027-28",
  "subtitle": "Year-long job losses; before any gains from AI; means of 20 paired draws",
  "xKey": "route",
  "legend": false,
  "select": {
    "label": "Measure",
    "default": "cost"
  },
  "series": [
    {
      "key": "cost",
      "name": "Exchequer cost",
      "color": "primary",
      "yLabel": "Pence per £1 of earnings lost",
      "format": {
        "decimals": 0,
        "suffix": "p"
      }
    },
    {
      "key": "pov",
      "name": "Absolute poverty (BHC)",
      "color": "primary",
      "yLabel": "Change (percentage points)",
      "format": {
        "decimals": 1,
        "suffix": " pp",
        "signed": true
      }
    }
  ],
  "data": [
    {
      "route": "Job losses",
      "cost": 42,
      "pov": 2.9
    },
    {
      "route": "Pay cuts",
      "cost": 55,
      "pov": 0.5
    }
  ],
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

A pay cut removes earnings taxed at a worker's highest rates. A year-long job loss removes the whole salary, including the part covered by the Personal Allowance and National Insurance thresholds. Job losses cost less per £1 but concentrate the loss on fewer households, and more people fall below the poverty line.

This ordering is a result for this shock, not a general property of the UK system. Its job losses fall on workers with above-average earnings, many of whom have savings or a working partner that limit Universal Credit. If every displaced worker's family claimed Universal Credit and those eligible received new-style Jobseeker's Allowance, the job-loss figure would be about 5p higher in the one draw we tested, still below the pay-cut figure. We have not repeated the comparison in the main case. We would expect the gap in Exchequer cost to narrow there, because spells are shorter.

## Three illustrative reforms

We simulate three reforms on top of the main case. The designs are ours, and we do not recommend or rank them. Costs leave out how the reforms would be funded and any change in behaviour.

- **Wage insurance** replaces half of lost pay while people are out of work, up to £15,000 a year.
- **A higher Universal Credit standard allowance**, raised by 20%.
- **No benefit cap and a lower taper**, with the Universal Credit taper cut from 55% to 45%.

**Table 2: Cost and poverty effect of three reforms in the main case, 2027-28**

| Reform                                   | Cost (£bn) | Reduction in absolute poverty, BHC (pp) | Cost per point (£bn) | Share of cost to households with no job loss |
| ---------------------------------------- | ---------: | --------------------------------------: | -------------------: | -------------------------------------------: |
| Wage insurance                           |        9.8 |                                    0.52 |                 18.8 |                                           0% |
| Universal Credit standard allowance +20% |        7.3 |                                    0.96 |                  7.6 |                                          92% |
| No benefit cap, 45% taper                |        5.4 |                                    0.68 |                  8.0 |                                          88% |

Wage insurance goes only to displaced workers, and 53% of its cost goes to the top three income deciles (30% of people), because it pays in proportion to lost earnings. The two Universal Credit reforms cost less per point of poverty reduced, but most of their cost goes to households in which nobody loses a job, so they mainly reduce poverty that exists without the shock.

## Limitations

- **Size and timing.** The 7% shock is an assumption, and the main case applies about ten years of displacement in one year. The paper also runs a shock sized to the Office for Budget Responsibility's March 2026 [technological displacement scenario](https://obr.uk/efo/economic-and-fiscal-outlook-march-2026/): 1.65% of employees lose their jobs, at an Exchequer cost of £9.6 billion, against an average of £9 billion a year in the OBR's scenario. Our run loses more receipts (£9.2 billion against £6 billion) and adds less welfare spending (£0.7 billion against £3 billion).
- **Occupation detail.** We observe nine broad occupation groups, so differences within each group are missed.
- **Poverty levels.** The model's baseline absolute poverty rate is 12.7%, against 15.9% in official statistics. A backcast of 2007-08 to 2010-11 shows poverty rising when it fell, so the poverty results are better read as comparisons between scenarios.
- **Behaviour.** We hold household spending fixed, so VAT does not respond, and do not model changes in partners' hours or a separate fall in hiring of young workers, which [US evidence](https://digitaleconomy.stanford.edu/publications/canaries-in-the-coal-mine) emphasises.
- **Other channels.** We assume no other employment growth from AI. We also leave out redundancy pay, higher council tax reduction after job loss and the nine-month grace period before the benefit cap applies.
- **Self-employment.** The main case excludes the self-employed.

The [full paper](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7174479) reports the methods, sources and further sensitivity tests. The code and aggregate results are in the [uk-ai-study repository](https://github.com/PolicyEngine/uk-ai-study).
