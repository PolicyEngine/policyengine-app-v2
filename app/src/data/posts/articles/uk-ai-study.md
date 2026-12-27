If AI displaces part of the UK workforce, who bears the loss: displaced workers, lower-income households or the Exchequer? Much UK employment is in professional, financial, administrative and managerial jobs that score high on AI-exposure measures ([Felten et al., 2021](https://onlinelibrary.wiley.com/doi/10.1002/smj.3286); [Eloundou et al., 2023](https://arxiv.org/abs/2303.10130); [Department for Education, 2023](https://www.gov.uk/government/publications/the-impact-of-ai-on-uk-jobs-and-training)).

The answer depends on how the shock is distributed as well as on its size, and evidence on who bears AI's labour-market effects remains unsettled. Several views compete:

- **Higher-paid cognitive work.** Exposure-based measures assign greater risk to higher-paid cognitive work ([Felten et al., 2021](https://onlinelibrary.wiley.com/doi/10.1002/smj.3286); [Eloundou et al., 2023](https://arxiv.org/abs/2303.10130)), unlike earlier automation waves that reduced mid-skill routine jobs ([Autor, Levy and Murnane, 2003](https://academic.oup.com/qje/article/118/4/1279/1925105); [Goos and Manning, 2007](https://direct.mit.edu/rest/article/89/1/118/57634/Lousy-and-Lovely-Jobs-The-Rising-Polarization-of)).
- **Senior wage premia.** [Autor (2024)](https://www.nber.org/papers/w32140) argues AI compresses the returns to expertise: it lets less experienced workers do tasks previously reserved for specialists, lowering senior wage premia rather than junior jobs.
- **Junior jobs.** Early empirical evidence points the opposite way: larger estimated employment effects for junior than for all positions at more AI-exposed UK firms ([Klein Teeselink, 2025](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=5516798)); US junior employment falling after firms adopt AI while senior employment is largely unchanged ([Hosseini Maasoum and Lichtinger, 2026a](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=5425555)); and, as a descriptive pattern, employment of 22–25-year-olds in the most exposed US occupations 19% below the path of less exposed peers ([Brynjolfsson, Chandar and Chen, 2026](https://digitaleconomy.stanford.edu/publications/canaries-in-the-coal-mine)).
- **Pay rather than jobs.** In US knowledge-intensive services, median hourly pay in 2025 was 4.9% lower in highly exposed occupations relative to less exposed ones, with no detectable change in employment ([Azar, Giné and Sanz-Espín, 2026](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=5842084)). The comparison is between occupations, so it does not measure changes common to all of them.
- **Little effect so far.** Danish administrative data on 11 exposed occupations rule out effects on earnings or recorded hours larger than 2% two years after ChatGPT's launch ([Humlum and Vestergaard, 2025](https://www.nber.org/papers/w33777)).

These views imply different household losses, benefit responses and tax effects.

In this [PolicyEngine study](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7174479), we trace AI employment, wage and capital shocks through the UK tax-benefit system with PolicyEngine UK ([Ahmadi et al., 2026](https://doi.org/10.21105/joss.11115)) and Microcosm, PolicyEngine's calibrated microdataset built from the Family Resources Survey 2024-25. We follow the shock in three ways: a main case in which displaced workers return to work, a five-year path, and a benchmark scenario that follows a comparable [Irish exercise](https://www.esri.ie/system/files/publications/JR16_0.pdf) (Doorley et al., 2026).

Key results:

- In the main case, 7% of employees lose their jobs in 2027-28 and most return to work within the year. The Exchequer cost in that year is £8.2 billion if AI is free to firms and £17.5 billion if firms spend 70% of the labour cost they save on AI.
- Absolute poverty rises by 0.7 percentage points before housing costs (BHC) and 1.0 point after housing costs (AHC). If every displaced worker stayed out of work all year, the rises would be 2.7 and 3.3 points.
- If 0.7% of employees lose their jobs each year instead, the net result in 2031-32 runs from a cost of £5.0 billion to a gain of £9.4 billion, depending on what firms save and what they pay for AI.
- In the benchmark scenario, the cost is £7.6 billion when job losses follow AI exposure and £1.9 billion when they are spread evenly.
- With everyone displaced out of work all year, corporation tax not counted and before any gains in pay or capital income, each £1 of earnings lost costs the Exchequer 42p through job losses and 55p through pay cuts. Job losses raise poverty by more.

These results are scenario analysis, not prediction: they trace what would follow if labour-market shocks of a given size and incidence materialised, under the tax-benefit rules legislated or announced for 2027-28.

## Methodology

The pipeline has three stages:

- **Exposure.** We give every employee in Microcosm an AI exposure score based on their occupation, using the index of [Felten et al. (2021)](https://onlinelibrary.wiley.com/doi/10.1002/smj.3286) adjusted for how much AI complements rather than substitutes for each occupation ([Pizzinelli et al., 2023](https://www.imf.org/en/publications/wp/issues/2023/10/04/labor-market-exposure-to-ai-cross-country-differences-and-distributional-implications-539656)).
- **Shock.** A set share of employees lose their jobs, more of them in more exposed occupations.
- **Tax-benefit response.** PolicyEngine UK recomputes every household's taxes and benefit entitlements with and without the shock, so results net out the interaction of earnings, Universal Credit (UC), income tax and National Insurance.

The 7% figure comes from [Briggs and Kodnani (2023)](https://www.gspublishing.com/content/research/en/reports/2023/03/27/d64e052b-0f6e-45d7-967b-d7be35fabd16.html), a US scenario covering about ten years, which the Irish study also uses. The three sets of results apply it differently:

|                                 | Main case                                | Five-year path                           | Benchmark scenario                  |
| ------------------------------- | ---------------------------------------- | ---------------------------------------- | ----------------------------------- |
| Employees displaced             | 7% in one year                           | 0.7% a year for five years               | 7% in one year                      |
| Time out of work                | 4.5 months on average                    | Set by 2025 job-finding rates            | All year                            |
| Pay on return                   | 10.6% lower                              | 10.6% lower                              | No return                           |
| Pay of remaining workers        | Unchanged                                | Unchanged                                | 2.6% higher                         |
| Capital income                  | Follows firms' savings                   | Follows firms' savings                   | Interest and dividends 39.8% higher |
| Corporation tax                 | Counted                                  | Counted                                  | Not counted                         |
| Public sector employees         | Half the private sector rate             | Half the private sector rate             | Same rate as private sector         |
| New-style Jobseeker's Allowance | 21% of those eligible claim              | 21% of those eligible claim              | Not paid to newly displaced workers |
| Universal Credit                | 72% of entitled displaced families claim | 72% of entitled displaced families claim | Existing decision on claiming kept  |

Because they count different things, costs in the benchmark are not directly comparable with those in the main case or the five-year path.

Microcosm starts from the Family Resources Survey 2024-25, adds records from the HMRC Survey of Personal Incomes to represent top incomes, and calibrates household weights to administrative totals. It grosses to 29.4 million employees in 2027-28.

In the benchmark, the Exchequer cost is the fall in PolicyEngine's government balance, which includes income tax, employee and employer National Insurance and benefit spending. The main case and the five-year path also deduct corporation tax on firms' extra profit and employer National Insurance on displaced public employees. A negative cost is a net gain. Displacement is random within occupation groups, so benchmark results are, where noted, means over 20 or 50 randomised draws. Incomes follow the official Households Below Average Income (HBAI) concept, and we measure poverty against absolute thresholds.

## The main case

By construction, the least exposed group, elementary occupations, has no job losses. Rates in the other groups rise with exposure, up to 10.2% in administrative and secretarial work. Public sector employees are half as likely to be displaced as private sector ones in the same occupation.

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

In total, 2.06 million employees lose their jobs. Before counting corporation tax on firms' extra profit, lost taxes and higher benefits, net of tax on extra dividends, cost the Exchequer £20.7 billion if AI is free to firms and £21.8 billion if it costs 70% of the labour cost saved. Corporation tax, and employer National Insurance the government no longer pays on its own displaced employees, reduce that to £8.2 billion and £17.5 billion.

```chart
{
  "type": "waterfall",
  "title": "Figure 2: What makes up the Exchequer cost of the main case, 2027-28",
  "subtitle": "£ billion; gross is lost tax and higher benefits, net of tax on extra dividends; public NI is employer National Insurance on public employees; figures may not sum because of rounding",
  "panelKey": "case",
  "steps": [
    {
      "key": "hh",
      "name": "Gross",
      "kind": "level",
      "legend": "Exchequer cost",
      "color": "primary"
    },
    {
      "key": "ct",
      "name": "Corp. tax",
      "kind": "change",
      "color": "quinary"
    },
    {
      "key": "ni",
      "name": "Public NI",
      "kind": "change",
      "color": "quinary"
    },
    {
      "key": "net",
      "name": "Net",
      "kind": "level",
      "legend": "Exchequer cost",
      "color": "primary"
    }
  ],
  "data": [
    {
      "case": "AI free to firms",
      "hh": 20.6511,
      "ct": -11.7092,
      "ni": -0.7263,
      "net": 8.2156
    },
    {
      "case": "AI costs 70% of the saving",
      "hh": 21.7506,
      "ct": -3.5128,
      "ni": -0.7263,
      "net": 17.5115
    }
  ],
  "format": {
    "decimals": 1
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

Neither figure is a central estimate: free AI is a limit, and 70% is our assumption. Both count only the pay lost in the year as firms' saving. If firms kept the full-year saving after displaced workers found new jobs, the AI-free cost would become a net gain. Both also leave out public sector pay no longer paid: £5.3 billion, or £1.6 billion if AI costs the public sector 70% of the saving. Counting it would lower the AI-free cost to £2.9 billion, but whether it is a saving depends on whether the services continue.

What AI costs firms barely changes poverty. How long people stay out of work changes it most.

```chart
{
  "type": "bar",
  "title": "Figure 3: Rise in absolute poverty by time out of work, main case settings, 2027-28",
  "xKey": "spell",
  "series": [
    {
      "key": "bhc",
      "name": "Before housing costs",
      "color": "primary"
    },
    {
      "key": "ahc",
      "name": "After housing costs",
      "color": "quinary"
    }
  ],
  "data": [
    {
      "spell": "Main case (4.5 months on average)",
      "bhc": 0.72,
      "ahc": 0.97
    },
    {
      "spell": "12 months for everyone displaced",
      "bhc": 2.72,
      "ahc": 3.26
    }
  ],
  "yLabel": "Change (percentage points)",
  "format": {
    "decimals": 2,
    "suffix": " pp",
    "signed": true
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

**Table 1: The main case under alternative assumptions, 2027-28**

| Assumption                                                  | Exchequer cost, AI free (£bn) | Exchequer cost, AI costs 70% (£bn) | Change in absolute poverty, BHC (pp) |
| ----------------------------------------------------------- | ----------------------------: | ---------------------------------: | -----------------------------------: |
| **Main case**                                               |                       **8.2** |                           **17.5** |                            **+0.72** |
| Job losses tilted towards workers under 25                  |                           8.1 |                               17.3 |                                +0.72 |
| Job losses spread evenly across employees                   |                           6.9 |                               15.3 |                                +0.75 |
| Public sector displaced at the private sector rate          |                           9.0 |                               17.2 |                                +0.72 |
| No public sector displacement                               |                           7.3 |                               17.9 |                                +0.73 |
| All eligible workers claim new-style Jobseeker's Allowance  |                           9.4 |                               18.7 |                                +0.66 |
| All displaced workers entitled to Universal Credit claim it |                           9.0 |                               18.3 |                                +0.63 |
| Pay of other private sector workers 2% higher               |                           4.0 |                               13.3 |                                +0.55 |
| Pay of other private sector workers 2% lower                |                          12.1 |                               21.4 |                                +0.81 |
| Pay on return 14.5% lower                                   |                           8.5 |                               18.3 |                                +0.76 |
| Pay on return unchanged                                     |                           6.7 |                               14.6 |                                +0.64 |
| Self-employment income also falls                           |                           9.4 |                               18.7 |                                +0.78 |
| Out of work for 12 months                                   |                          13.1 |                               34.2 |                                +2.72 |

_Each row changes one assumption. The rows on pay and self-employment cover up to three displaced employees per household, a basis on which the main case costs £8.0 billion with AI free. The rows with no public sector displacement, with every eligible worker claiming and with unchanged pay on return are limits, not estimates. Poverty is shown with AI free._

## Policy responses

We simulate three stylised responses on top of the main case, each simulated for 2027-28. They cover up to three displaced employees per household, a basis on which the main case costs £8.0 billion with AI free. The designs are ours, and we do not recommend or rank them. Costs leave out how the reforms would be funded and any change in behaviour.

- **R1: Wage insurance.** Displaced workers receive half of lost pay while out of work, up to £15,000 a year. We model it as a non-taxable transfer disregarded by means tests.
- **R2: Universal Credit standard allowance +20%.**
- **R3: Benefit cap suspension plus a Universal Credit taper cut from 55% to 45%.** The taper is the rate at which the benefit is withdrawn as earnings rise.

**Table 2: Cost and poverty effect of three reforms in the main case, 2027-28**

| Reform                                       | Cost (£bn) | Reduction in absolute poverty, BHC (pp) | Cost per point (£bn) | Share of cost to households with no job loss |
| -------------------------------------------- | ---------: | --------------------------------------: | -------------------: | -------------------------------------------: |
| R1: Wage insurance                           |        9.8 |                                    0.53 |                 18.6 |                                           0% |
| R2: Universal Credit standard allowance +20% |        7.3 |                                    0.96 |                  7.6 |                                          92% |
| R3: No benefit cap, 45% taper                |        5.4 |                                    0.68 |                  8.0 |                                          88% |

Wage insurance goes only to displaced workers, and 53% of its cost goes to the top three income deciles (30% of people), because it pays in proportion to lost earnings. The two Universal Credit reforms cost less per point of poverty reduced, but most of their cost goes to households in which nobody loses a job, so they mainly reduce poverty that exists without the shock. The cost per point measures poverty reduction only; wage insurance also replaces part of displaced workers' lost pay.

```chart
{
  "type": "bar",
  "title": "Figure 4: Share of each reform's cost going to each income decile, main case, 2027-28",
  "subtitle": "Decile 1 has the lowest incomes",
  "xKey": "d",
  "valueLabels": false,
  "series": [
    {
      "key": "r1",
      "name": "Wage insurance",
      "color": "primary"
    },
    {
      "key": "r2",
      "name": "UC standard allowance +20%",
      "color": "secondary"
    },
    {
      "key": "r3",
      "name": "No benefit cap, 45% taper",
      "color": "quinary"
    }
  ],
  "data": [
    {
      "d": "1",
      "r1": 1.4,
      "r2": 17.3,
      "r3": 18.5
    },
    {
      "d": "2",
      "r1": 3.2,
      "r2": 19.3,
      "r3": 15.8
    },
    {
      "d": "3",
      "r1": 4.6,
      "r2": 16.1,
      "r3": 13.1
    },
    {
      "d": "4",
      "r1": 6.1,
      "r2": 15.1,
      "r3": 16.0
    },
    {
      "d": "5",
      "r1": 8.2,
      "r2": 12.1,
      "r3": 11.0
    },
    {
      "d": "6",
      "r1": 10.8,
      "r2": 6.9,
      "r3": 8.1
    },
    {
      "d": "7",
      "r1": 13.0,
      "r2": 5.9,
      "r3": 7.2
    },
    {
      "d": "8",
      "r1": 15.6,
      "r2": 3.8,
      "r3": 6.7
    },
    {
      "d": "9",
      "r1": 16.7,
      "r2": 2.0,
      "r3": 2.1
    },
    {
      "d": "10",
      "r1": 20.4,
      "r2": 1.5,
      "r3": 1.4
    }
  ],
  "yLabel": "Share of cost (%)",
  "format": {
    "decimals": 1,
    "suffix": "%"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

## The shock over five years

The source of the 7% figure describes about ten years of change, so we also spread the shock out. A tenth of it lands each year from 2027-28 to 2031-32. Displaced workers look for work, some leave the labour force, most return to work at an assumed 10.6% lower pay, and each year adds a new group of displaced workers.

By 2031-32, about 1.04 million people have lost a job to AI on this path, half as many as in the main case. Unemployment is about 80,000 higher than it would have been, and about 70,000 more people are out of the labour force. Most of the others are back in work.

```chart
{
  "type": "bar",
  "title": "Figure 5: Extra people unemployed or out of the labour force, 2027-28 to 2031-32",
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

These figures assume that displaced workers find jobs at the rates unemployed people did in 2025. The Exchequer result depends on two things the study does not estimate. The first is what firms save: only the pay lost in that year, or the full cost of every job displaced to date, which assumes that each worker who returns to work adds new output. The second is what firms pay for AI.

```chart
{
  "type": "bar",
  "title": "Figure 6: Net Exchequer cost by what firms save and what AI costs them, 2027-28 to 2031-32",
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
      "a7": 1.7,
      "b0": -0.9,
      "b7": 1.2
    },
    {
      "year": "2028-29",
      "a0": 1.2,
      "a7": 2.7,
      "b0": -2.7,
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
      "a0": 2.0,
      "a7": 4.3,
      "b0": -7.0,
      "b7": 1.6
    },
    {
      "year": "2031-32",
      "a0": 2.4,
      "a7": 5.0,
      "b0": -9.4,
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

A gain of £9.4 billion requires both that AI costs firms nothing and that every return to work adds output. It is a limit, not an estimate. If every return to work adds output, the result turns from a cost into a gain once AI takes less than about 60% of the saving. The £5.0 billion cost is not a central estimate either: it assumes that returns to work add no output and that AI absorbs 70% of the saving.

We also run a slower survey path, based on what UK firms [expect](https://bfi.uchicago.edu/wp-content/uploads/2026/03/BFI_WP_2026-47.pdf), on which 670,000 people are displaced by 2031-32. Costs, gains and poverty changes are about a third smaller. That path treats the whole expected fall in employment as job losses and extends a three-year survey answer to five years.

```chart
{
  "type": "bar",
  "title": "Figure 7: Rise in absolute poverty over five years, 2027-28 to 2031-32",
  "subtitle": "Firms save the year's lost pay, AI free; compared with the same year without AI; BHC and AHC are before and after housing costs",
  "xKey": "year",
  "valueLabels": false,
  "series": [
    {
      "key": "eb",
      "name": "Even path, BHC",
      "color": "primary"
    },
    {
      "key": "ea",
      "name": "Even path, AHC",
      "color": "secondary"
    },
    {
      "key": "sb",
      "name": "Survey path, BHC",
      "color": "tertiary"
    },
    {
      "key": "sa",
      "name": "Survey path, AHC",
      "color": "quinary"
    }
  ],
  "data": [
    {
      "year": "2027-28",
      "eb": 0.09,
      "ea": 0.11,
      "sb": 0.06,
      "sa": 0.07
    },
    {
      "year": "2028-29",
      "eb": 0.13,
      "ea": 0.17,
      "sb": 0.08,
      "sa": 0.11
    },
    {
      "year": "2029-30",
      "eb": 0.16,
      "ea": 0.21,
      "sb": 0.1,
      "sa": 0.14
    },
    {
      "year": "2030-31",
      "eb": 0.18,
      "ea": 0.25,
      "sb": 0.12,
      "sa": 0.16
    },
    {
      "year": "2031-32",
      "eb": 0.19,
      "ea": 0.27,
      "sb": 0.12,
      "sa": 0.18
    }
  ],
  "yLabel": "Change (percentage points)",
  "format": {
    "decimals": 2
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

On the even path, BHC poverty is 0.19 percentage points higher in 2031-32 than without AI. It would be 0.09 points higher if nobody left the labour force, and 0.26 points higher if workers left it at the rate in the raw survey data.

## The benchmark scenario

The benchmark follows the Irish study's conventions. Displaced workers are out of work for the whole of 2027-28, workers who remain receive a 2.6% average pay rise in proportion to how far AI complements their work, and interest and dividend income rises by 39.8%. We use it to look at who bears the shock and how it arrives. Averaged over 50 draws:

- the Exchequer cost is £7.6 billion (standard deviation £2.4 billion);
- absolute poverty rises by 2.30 percentage points before housing costs and 2.57 points after;
- the Gini coefficient, a standard measure of income inequality, rises by 1.76 percentage points.

The cost is the net of large offsetting flows. Run one channel at a time over 20 draws, displacement costs £42.1 billion. The pay rise and the capital-income gain each raise net receipts by more than £17 billion, because the extra wages, interest and dividends are taxed. Over the 50 draws, lost employer National Insurance alone is £8.8 billion, more than the net cost.

The cost varies with which workers the model draws. It is £7.6 billion over 50 draws, £7.1 billion over the first 20 and £4.1 billion in the single draw that Table 4 uses. All three are the same scenario.

```chart
{
  "type": "bar",
  "title": "Figure 8: What makes up the benchmark cost, 2027-28",
  "subtitle": "Each channel run on its own; means of 20 paired draws; negative values raise net receipts",
  "xKey": "c",
  "legend": false,
  "series": [
    {
      "key": "v",
      "name": "Exchequer cost",
      "color": "primary"
    }
  ],
  "data": [
    {
      "c": "Job losses",
      "v": 42.1
    },
    {
      "c": "Pay rise",
      "v": -17.4
    },
    {
      "c": "Capital income",
      "v": -17.7
    },
    {
      "c": "Net cost",
      "v": 7.1
    }
  ],
  "yLabel": "Exchequer cost (£ billion)",
  "format": {
    "decimals": 1,
    "prefix": "£",
    "suffix": "bn"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

The cost therefore depends on the assumed gains. It reaches zero at a pay rise of about 3.6% (against 2.6%), a capital-income uplift of about 56% (against 39.8%) or out-of-work spells of about 9.5 months (against 12). Each holds the other two at their benchmark values and is a linear interpolation or extrapolation. The true break-even spell is shorter than 9.5 months, because the calculation leaves out Universal Credit that a six-month spell would pay.

### Where the displaced wage bill goes

The fiscal arithmetic also depends on where the earnings previously paid to displaced workers go. The Office for Budget Responsibility ([OBR, 2026](https://obr.uk/frs/fiscal-risks-and-sustainability-july-2026/)) notes in its fiscal risks report that a shift from labour income to profits lowers receipts, because wages carry a higher average effective tax rate (46%) than profits (27%).

The main case tracks this through firms' savings. For the benchmark, an accounting sensitivity replaces the assumed capital uplift: a share of the net fall in labour income reappears as company profit, which pays corporation tax at 25%, companies pay out half of post-tax profit, and a share reaches UK households. On one draw, the result runs from a net gain of £1.2 billion, when all of the fall becomes profit owned by UK households, to a cost of £21.7 billion, when none of it becomes profit.

## The three market-income channels

Displacement rises across the income distribution, from 0.68% of people in the lowest income decile moving to unemployment to 5.59% in the highest. (Deciles are ten equal-sized groups of people, ranked by their household's income adjusted for household size.) Most of that gradient reflects where employees sit in the income distribution, since spreading job losses evenly produces a similar one; allocating them by exposure steepens it. The allocation is an assumption, not an empirical finding about who AI will displace.

```chart
{
  "type": "bar",
  "title": "Figure 9: People moving from employment to unemployment by income decile, benchmark, 2027-28",
  "subtitle": "Decile 1 has the lowest incomes; means of 50 draws",
  "xKey": "d",
  "legend": false,
  "series": [
    {
      "key": "v",
      "name": "Share moving to unemployment",
      "color": "primary"
    }
  ],
  "data": [
    {
      "d": "1",
      "v": 0.68
    },
    {
      "d": "2",
      "v": 1.22
    },
    {
      "d": "3",
      "v": 1.47
    },
    {
      "d": "4",
      "v": 2.0
    },
    {
      "d": "5",
      "v": 2.52
    },
    {
      "d": "6",
      "v": 3.11
    },
    {
      "d": "7",
      "v": 3.7
    },
    {
      "d": "8",
      "v": 4.55
    },
    {
      "d": "9",
      "v": 4.73
    },
    {
      "d": "10",
      "v": 5.59
    }
  ],
  "yLabel": "Share of people (%)",
  "format": {
    "decimals": 1,
    "suffix": "%"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

The pay rise is close to flat across the distribution, from 2.58% in the bottom decile to 2.74% in the top. The capital channel applies the same percentage uplift to everyone's interest and dividend income, but the pound gains concentrate where capital income is held. The top decile holds 62.4% of it and the bottom decile 1.8%.

```chart
{
  "type": "bar",
  "title": "Figure 10: Share of all interest and dividend income held by each income decile, 2027-28",
  "subtitle": "Decile 1 has the lowest incomes; before any shock",
  "xKey": "d",
  "legend": false,
  "series": [
    {
      "key": "v",
      "name": "Share of capital income",
      "color": "primary"
    }
  ],
  "data": [
    {
      "d": "1",
      "v": 1.8
    },
    {
      "d": "2",
      "v": 0.9
    },
    {
      "d": "3",
      "v": 1.4
    },
    {
      "d": "4",
      "v": 2.7
    },
    {
      "d": "5",
      "v": 3.3
    },
    {
      "d": "6",
      "v": 2.8
    },
    {
      "d": "7",
      "v": 5.2
    },
    {
      "d": "8",
      "v": 7.5
    },
    {
      "d": "9",
      "v": 11.9
    },
    {
      "d": "10",
      "v": 62.4
    }
  ],
  "yLabel": "Share (%)",
  "format": {
    "decimals": 1,
    "suffix": "%"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

## How the tax-benefit system cushions the shock

The tax-benefit system converts each market-income loss into a smaller disposable-income loss. Universal Credit rises as displaced earners qualify for means-tested support, and income tax and National Insurance fall as earnings disappear.

To see this for job losses alone, we use a smaller run sized to a scenario from the OBR. In it, 1.65% of employees lose their jobs for the year, with no change in other workers' pay or in capital income.

```chart
{
  "type": "bar",
  "title": "Figure 11: Earnings and other market income lost in the OBR-sized run, by income decile, 2027-28",
  "subtitle": "Decile 1 has the lowest incomes; means of 20 draws",
  "xKey": "d",
  "series": [
    {
      "key": "n",
      "name": "Lost disposable income",
      "color": "primary"
    },
    {
      "key": "a",
      "name": "Absorbed by taxes, benefits and pension contributions",
      "color": "quinary"
    }
  ],
  "stacked": true,
  "valueLabels": false,
  "data": [
    {
      "d": "1",
      "n": 0.08,
      "a": 0.1
    },
    {
      "d": "2",
      "n": 0.3,
      "a": 0.13
    },
    {
      "d": "3",
      "n": 0.48,
      "a": 0.21
    },
    {
      "d": "4",
      "n": 0.61,
      "a": 0.28
    },
    {
      "d": "5",
      "n": 0.98,
      "a": 0.42
    },
    {
      "d": "6",
      "n": 1.37,
      "a": 0.52
    },
    {
      "d": "7",
      "n": 1.63,
      "a": 0.65
    },
    {
      "d": "8",
      "n": 2.12,
      "a": 0.87
    },
    {
      "d": "9",
      "n": 2.4,
      "a": 1.0
    },
    {
      "d": "10",
      "n": 5.26,
      "a": 3.49
    }
  ],
  "yLabel": "£ billion",
  "format": {
    "decimals": 2,
    "prefix": "£",
    "suffix": "bn"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

The top decile carries 38% of the £22.9 billion loss. Income tax, employee National Insurance and benefits absorb 28% of the total loss, and 37% in the top decile, where more earnings are taxed at higher rates. The chart also counts pension contributions and other deductions, which brings the shares to 33% and 40%.

The displaced in this run earned £48,000 on average, 60% of their benefit units have another earner, and 42% hold savings above the Universal Credit limit. Both limit Universal Credit.

In the benchmark, on one draw, 259,000 benefit units start receiving Universal Credit and 21,000 stop, which adds £2.2 billion a year to spending. (A benefit unit is a single adult or a couple, with any dependent children.)

### Comparison with the OBR's scenario

The run is sized to the OBR's March 2026 [technological displacement scenario](https://obr.uk/efo/economic-and-fiscal-outlook-march-2026/), in which equilibrium unemployment rises from 4.1% to 5.5%.

**Table 3: An OBR-sized shock (£ billion a year)**

|                        | This study, 2027-28 | OBR, average over its forecast |
| ---------------------- | ------------------: | -----------------------------: |
| Receipts lost          |                 9.2 |                              6 |
| Welfare spending added |                 0.7 |                              3 |
| Change in borrowing    |                 9.6 |                              9 |

_Our total also includes lower childcare support and statutory pay. The OBR's receipts include VAT and corporation tax, and its borrowing includes debt interest._

The totals are close only because the differences offset each other. The OBR's figure also averages years in which unemployment is still rising, while ours applies the full rise in one year.

## Distributional impact

Losses peak in the upper-middle deciles. Over 20 draws, the largest mean loss, 2.60% of disposable income, falls in decile 8, though which of deciles 6 to 9 loses most depends on how households are ranked. In the top decile, gains in capital income offset, on average, the earnings lost by displaced workers, and the net change is not distinguishable from zero. We do not show the bottom decile's income change, because it depends on how households are ranked; the same caution applies to the bottom-decile figures above.

```chart
{
  "type": "bar",
  "title": "Figure 12: Change in disposable income by income decile, benchmark, 2027-28",
  "subtitle": "Means of 20 draws",
  "xKey": "d",
  "legend": false,
  "series": [
    {
      "key": "v",
      "name": "Change in disposable income",
      "color": "primary"
    }
  ],
  "data": [
    {
      "d": "2",
      "v": -1.14
    },
    {
      "d": "3",
      "v": -1.16
    },
    {
      "d": "4",
      "v": -1.14
    },
    {
      "d": "5",
      "v": -1.81
    },
    {
      "d": "6",
      "v": -1.98
    },
    {
      "d": "7",
      "v": -2.12
    },
    {
      "d": "8",
      "v": -2.6
    },
    {
      "d": "9",
      "v": -2.4
    },
    {
      "d": "10",
      "v": 0.13
    }
  ],
  "yLabel": "Change (%)",
  "format": {
    "decimals": 1,
    "suffix": "%",
    "signed": true
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

## The shock-size grid

We also simulate 66 scenarios crossing 11 displacement rates (0% to 10%) with six pay rises (0% to 5%). With no pay rise, average disposable income still rises at 3% displacement, because of the capital gain, and falls from 4%. At 7% displacement it falls with a pay rise of up to 3%, is roughly unchanged at 4% and rises at 5%. Displacement rates are targets: at 7%, this draw displaces 6.3% of employees.

```chart
{
  "type": "heatmap",
  "title": "Figure 13: Change in average disposable income by share of employees displaced and pay rise, 2027-28",
  "subtitle": "Percent; pay rise for workers who keep their jobs; capital income rises in every case; one draw",
  "xKey": "u",
  "yKey": "w",
  "valueKey": "v",
  "xLabel": "Employees displaced",
  "yLabel": "Pay rise",
  "data": [
    {
      "u": 0,
      "w": 5,
      "v": 4.51
    },
    {
      "u": 1,
      "w": 5,
      "v": 3.93
    },
    {
      "u": 2,
      "w": 5,
      "v": 3.32
    },
    {
      "u": 3,
      "w": 5,
      "v": 2.66
    },
    {
      "u": 4,
      "w": 5,
      "v": 1.92
    },
    {
      "u": 5,
      "w": 5,
      "v": 1.45
    },
    {
      "u": 6,
      "w": 5,
      "v": 0.64
    },
    {
      "u": 7,
      "w": 5,
      "v": 0.49
    },
    {
      "u": 8,
      "w": 5,
      "v": -0.35
    },
    {
      "u": 9,
      "w": 5,
      "v": -1.38
    },
    {
      "u": 10,
      "w": 5,
      "v": -1.72
    },
    {
      "u": 0,
      "w": 4,
      "v": 4.01
    },
    {
      "u": 1,
      "w": 4,
      "v": 3.43
    },
    {
      "u": 2,
      "w": 4,
      "v": 2.83
    },
    {
      "u": 3,
      "w": 4,
      "v": 2.18
    },
    {
      "u": 4,
      "w": 4,
      "v": 1.44
    },
    {
      "u": 5,
      "w": 4,
      "v": 0.98
    },
    {
      "u": 6,
      "w": 4,
      "v": 0.17
    },
    {
      "u": 7,
      "w": 4,
      "v": 0.03
    },
    {
      "u": 8,
      "w": 4,
      "v": -0.81
    },
    {
      "u": 9,
      "w": 4,
      "v": -1.83
    },
    {
      "u": 10,
      "w": 4,
      "v": -2.17
    },
    {
      "u": 0,
      "w": 3,
      "v": 3.51
    },
    {
      "u": 1,
      "w": 3,
      "v": 2.94
    },
    {
      "u": 2,
      "w": 3,
      "v": 2.34
    },
    {
      "u": 3,
      "w": 3,
      "v": 1.69
    },
    {
      "u": 4,
      "w": 3,
      "v": 0.96
    },
    {
      "u": 5,
      "w": 3,
      "v": 0.5
    },
    {
      "u": 6,
      "w": 3,
      "v": -0.3
    },
    {
      "u": 7,
      "w": 3,
      "v": -0.44
    },
    {
      "u": 8,
      "w": 3,
      "v": -1.27
    },
    {
      "u": 9,
      "w": 3,
      "v": -2.28
    },
    {
      "u": 10,
      "w": 3,
      "v": -2.61
    },
    {
      "u": 0,
      "w": 2,
      "v": 3.01
    },
    {
      "u": 1,
      "w": 2,
      "v": 2.44
    },
    {
      "u": 2,
      "w": 2,
      "v": 1.85
    },
    {
      "u": 3,
      "w": 2,
      "v": 1.21
    },
    {
      "u": 4,
      "w": 2,
      "v": 0.49
    },
    {
      "u": 5,
      "w": 2,
      "v": 0.03
    },
    {
      "u": 6,
      "w": 2,
      "v": -0.76
    },
    {
      "u": 7,
      "w": 2,
      "v": -0.9
    },
    {
      "u": 8,
      "w": 2,
      "v": -1.72
    },
    {
      "u": 9,
      "w": 2,
      "v": -2.73
    },
    {
      "u": 10,
      "w": 2,
      "v": -3.06
    },
    {
      "u": 0,
      "w": 1,
      "v": 2.51
    },
    {
      "u": 1,
      "w": 1,
      "v": 1.94
    },
    {
      "u": 2,
      "w": 1,
      "v": 1.36
    },
    {
      "u": 3,
      "w": 1,
      "v": 0.72
    },
    {
      "u": 4,
      "w": 1,
      "v": 0.0
    },
    {
      "u": 5,
      "w": 1,
      "v": -0.44
    },
    {
      "u": 6,
      "w": 1,
      "v": -1.23
    },
    {
      "u": 7,
      "w": 1,
      "v": -1.37
    },
    {
      "u": 8,
      "w": 1,
      "v": -2.18
    },
    {
      "u": 9,
      "w": 1,
      "v": -3.18
    },
    {
      "u": 10,
      "w": 1,
      "v": -3.5
    },
    {
      "u": 0,
      "w": 0,
      "v": 2.0
    },
    {
      "u": 1,
      "w": 0,
      "v": 1.44
    },
    {
      "u": 2,
      "w": 0,
      "v": 0.86
    },
    {
      "u": 3,
      "w": 0,
      "v": 0.23
    },
    {
      "u": 4,
      "w": 0,
      "v": -0.48
    },
    {
      "u": 5,
      "w": 0,
      "v": -0.92
    },
    {
      "u": 6,
      "w": 0,
      "v": -1.71
    },
    {
      "u": 7,
      "w": 0,
      "v": -1.84
    },
    {
      "u": 8,
      "w": 0,
      "v": -2.65
    },
    {
      "u": 9,
      "w": 0,
      "v": -3.63
    },
    {
      "u": 10,
      "w": 0,
      "v": -3.95
    }
  ],
  "format": {
    "decimals": 1,
    "suffix": "%",
    "signed": true
  },
  "xFormat": {
    "decimals": 0,
    "suffix": "%"
  },
  "yFormat": {
    "decimals": 0,
    "suffix": "%"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

Measured inequality rises in all 66 cells, by between 0.73 and 2.11 percentage points. The smallest rise is the cell with no job losses and no pay rise, so it is the effect of the capital gain alone. This result is conditional on the simulated displacement, pay and capital-income channels; it is not a claim about every possible AI adjustment.

## Who loses their job

The grid holds incidence fixed. Here we keep the size of the shock and vary who bears it. Job losses follow AI exposure, tilt towards workers under 25 within each occupation group, or spread evenly across employees.

```chart
{
  "type": "bar",
  "title": "Figure 14: Exchequer cost and rise in poverty by who loses their job, benchmark, 2027-28",
  "subtitle": "Means of 50 paired draws",
  "xKey": "r",
  "legend": false,
  "select": {
    "label": "Measure",
    "default": "c"
  },
  "series": [
    {
      "key": "c",
      "name": "Exchequer cost",
      "color": "primary",
      "yLabel": "Exchequer cost (£ billion)",
      "format": {
        "decimals": 1,
        "prefix": "£",
        "suffix": "bn"
      }
    },
    {
      "key": "p",
      "name": "Absolute poverty (BHC)",
      "color": "primary",
      "yLabel": "Change (percentage points)",
      "format": {
        "decimals": 2,
        "suffix": " pp",
        "signed": true
      }
    }
  ],
  "data": [
    {
      "r": "Exposure-proportional",
      "c": 7.6,
      "p": 2.3
    },
    {
      "r": "Junior-concentrated",
      "c": 6.1,
      "p": 2.26
    },
    {
      "r": "Uniform",
      "c": 1.9,
      "p": 2.33
    }
  ],
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

The cost runs from £1.9 billion to £7.6 billion, because higher earners pay more tax. The rise in BHC poverty stays between 2.26 and 2.33 points. We do not simulate Autor's expertise-compression view as job losses, because it works mainly through wages and we found no source for how much more likely experienced workers would be to lose their jobs. The pay cuts below follow occupational exposure, not experience, so they do not test that view either.

The choice of exposure measure matters less. Across six measures the cost runs from £6.5 billion to £8.8 billion, and no difference from the one we use is statistically significant at the 5% level.

```chart
{
  "type": "bar",
  "title": "Figure 15: Benchmark Exchequer cost under six AI exposure measures, 2027-28",
  "subtitle": "Means of 20 draws",
  "xKey": "i",
  "orientation": "horizontal",
  "legend": false,
  "series": [
    {
      "key": "v",
      "name": "Exchequer cost",
      "color": "primary"
    }
  ],
  "data": [
    {
      "i": "Department for Education, all AI",
      "v": 8.8
    },
    {
      "i": "Felten et al., unadjusted",
      "v": 8.1
    },
    {
      "i": "Department for Education, language models",
      "v": 7.8
    },
    {
      "i": "Eloundou et al.",
      "v": 7.6
    },
    {
      "i": "Felten et al., adjusted (used here)",
      "v": 7.1
    },
    {
      "i": "International Labour Organization",
      "v": 6.5
    }
  ],
  "yLabel": "Exchequer cost (£ billion)",
  "format": {
    "decimals": 1,
    "prefix": "£",
    "suffix": "bn"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

## The adjustment margin: job losses versus pay cuts

Displacement is not the only way labour markets adjust. In the task-based framework of [Acemoglu and Restrepo (2022)](https://www.nber.org/papers/w28920), it can show up as relative wage declines rather than job loss. We take the earnings lost in the benchmark and deliver the same total as pay cuts, larger in more exposed occupations.

```chart
{
  "type": "bar",
  "title": "Figure 16: The same earnings loss as job losses and as pay cuts, 2027-28",
  "subtitle": "Year-long job losses; before any gains from AI; means of 20 paired draws",
  "xKey": "r",
  "legend": false,
  "select": {
    "label": "Measure",
    "default": "c"
  },
  "series": [
    {
      "key": "c",
      "name": "Exchequer cost",
      "color": "primary",
      "yLabel": "Pence per £1 of earnings lost",
      "format": {
        "decimals": 0,
        "suffix": "p"
      }
    },
    {
      "key": "p",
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
      "r": "Job losses",
      "c": 42,
      "p": 2.9
    },
    {
      "r": "Pay cuts",
      "c": 55,
      "p": 0.5
    }
  ],
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

Pay cuts remove earnings taxed at a worker's highest rates. A year-long job loss removes the whole salary, including the part covered by the Personal Allowance and National Insurance thresholds, so it forgoes less tax per £1. Job losses concentrate the loss on fewer households, and more people fall below the poverty line.

With the benchmark's gains in pay and capital income included, the same loss costs £18.9 billion through pay cuts, against £7.1 billion through job losses. BHC poverty then rises by 2.32 points under job losses and is unchanged under pay cuts, because the assumed gains offset the 0.49-point rise the cuts cause on their own (Figure 16). That offset depends on the data: an earlier version of the dataset and model gave a net rise of 0.28 points. After housing costs, poverty rises by 0.51 points under pay cuts and 2.56 under job losses. Table 4 traces the steps between the two.

**Table 4: From job losses to pay cuts at the same earnings loss, 2027-28 (one draw)**

| Share of the loss through job losses | Employees displaced (million) | Exchequer cost (£bn) | Absolute poverty, BHC (pp) | Gini (pp) |
| -----------------------------------: | ----------------------------: | -------------------: | -------------------------: | --------: |
|                                 100% |                          1.86 |                  4.1 |                      +2.02 |     +1.73 |
|                                  75% |                          1.39 |                  6.6 |                      +1.58 |     +1.40 |
|                                  50% |                          0.92 |                  9.5 |                      +1.05 |     +1.04 |
|                                  25% |                          0.43 |                 12.3 |                      +0.55 |     +0.66 |
|                                   0% |                          0.00 |                 14.6 |                      −0.07 |     +0.33 |

_Includes the benchmark's gains in pay and capital income. On this draw the two ends cost £4.1 billion and £14.6 billion, against 20-draw means of £7.1 billion and £18.9 billion._

This ordering is a result for this shock, not a general property of the UK system. Its job losses fall on workers with above-average earnings, many of whom have savings or a working partner that limit Universal Credit. If every displaced worker's family claimed Universal Credit and those eligible received new-style Jobseeker's Allowance, the job-loss figure would be about 5p higher in the one draw we tested, still below the pay-cut figure.

In the main case the gap in Exchequer cost is smaller, because someone out of work for part of a year loses their most heavily taxed pay, as a pay cut does. Before profits are taxed, each £1 of earnings lost costs the Exchequer 55p through pay cuts and 50p through job losses. Pay cuts still raise BHC poverty by less, 0.15 points against 0.72.

## Age and gender

Young workers are concentrated in low-exposure occupations: 60% of employees aged 16 to 24 work in the lowest of our three exposure groups. The early empirical evidence emphasises junior workers _within_ exposed occupations, chiefly through reduced hiring, a margin these results do not capture for young workers.

```chart
{
  "type": "bar",
  "title": "Figure 17: Employees by AI exposure of their occupation and age, 2027-28",
  "subtitle": "Employees split into three groups by exposure; share of each age band",
  "xKey": "a",
  "stacked": true,
  "segmentLabels": true,
  "series": [
    {
      "key": "e1",
      "name": "Lowest exposure",
      "color": "quinary"
    },
    {
      "key": "e2",
      "name": "Middle",
      "color": "secondary"
    },
    {
      "key": "e3",
      "name": "Highest exposure",
      "color": "primary"
    }
  ],
  "data": [
    {
      "a": "16-24",
      "e1": 60.4,
      "e2": 27.1,
      "e3": 12.6
    },
    {
      "a": "25-34",
      "e1": 33.6,
      "e2": 49.9,
      "e3": 16.6
    },
    {
      "a": "35-44",
      "e1": 28.1,
      "e2": 48.4,
      "e3": 23.5
    },
    {
      "a": "45-54",
      "e1": 30.6,
      "e2": 43.3,
      "e3": 26.1
    },
    {
      "a": "55-64",
      "e1": 35.8,
      "e2": 37.3,
      "e3": 26.9
    }
  ],
  "yLabel": "Share of employees (%)",
  "format": {
    "decimals": 0,
    "suffix": "%"
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

Exposure also carries a gender gradient. Employed women have a mean exposure score of 0.33 against 0.23 for employed men. In the benchmark, 7.3% of employed women and 6.6% of employed men lose their jobs, so women, who hold 49.0% of employment, account for 51.7% of the displaced.

## Poverty impact

**Table 5: Change in absolute poverty by scenario, 2027-28**

| Scenario                                                        | BHC (pp) | AHC (pp) |
| --------------------------------------------------------------- | -------: | -------: |
| Main case, AI free to firms                                     |    +0.72 |    +0.97 |
| Main case settings, 12 months out of work                       |    +2.72 |    +3.26 |
| Benchmark, exposure-proportional                                |    +2.30 |    +2.57 |
| Benchmark, junior-concentrated                                  |    +2.26 |    +2.51 |
| Benchmark, uniform                                              |    +2.33 |    +2.52 |
| Benchmark earnings loss as pay cuts, with the benchmark's gains |     0.00 |    +0.51 |

_Benchmark rows are means of 50 draws; the pay-cut row is a mean of 20._

The benchmark keeps each family's existing decision on whether to claim Universal Credit and pays no new-style Jobseeker's Allowance to newly displaced workers. If every benefit unit with a displaced worker claims Universal Credit, the benchmark cost is £10.0 billion, against £7.1 billion on the same 20 draws, and the BHC poverty rise is 2.06 points rather than 2.32. Adding new-style Jobseeker's Allowance for eligible workers gives £12.7 billion and 1.85 points.

## Inequality impact

Measured inequality rises in each scenario shown here, by far less in the main case than in the benchmark. The benchmark raises all interest and dividend income by 39.8%, most of which goes to the top decile, and keeps displaced workers out of work all year. Job losses alone raise the Gini by 0.88 percentage points. Pay cuts alone lower it by 0.64 points, so the rise shown for pay cuts comes from the benchmark's gains in pay and capital income.

```chart
{
  "type": "bar",
  "title": "Figure 18: Change in the Gini coefficient by scenario, 2027-28",
  "subtitle": "Benchmark: means of 50 draws; pay cuts: mean of 20 draws, with the benchmark's gains",
  "xKey": "s",
  "legend": false,
  "orientation": "horizontal",
  "series": [
    {
      "key": "v",
      "name": "Change in the Gini coefficient",
      "color": "primary"
    }
  ],
  "data": [
    {
      "s": "Benchmark, uniform",
      "v": 1.84
    },
    {
      "s": "Benchmark, junior-concentrated",
      "v": 1.77
    },
    {
      "s": "Benchmark, exposure-proportional",
      "v": 1.76
    },
    {
      "s": "Pay cuts instead of job losses",
      "v": 0.29
    },
    {
      "s": "Main case, AI free",
      "v": 0.11
    },
    {
      "s": "Main case, AI costs 70%",
      "v": 0.06
    }
  ],
  "yLabel": "Change (percentage points)",
  "format": {
    "decimals": 2,
    "suffix": " pp",
    "signed": true
  },
  "source": "PolicyEngine UK; Ahmadi (2026)"
}
```

## Limitations

- **Size and timing.** The 7% shock is an assumption, and the main case applies about ten years of displacement in one year.
- **Occupation detail.** We observe nine broad occupation groups, so differences within each group are missed.
- **Poverty levels.** The model's baseline absolute poverty rate is 12.7%, against 15.9% in official statistics. A backcast of 2007-08 to 2010-11 shows poverty rising when it fell, so the poverty results are better read as comparisons between scenarios.
- **Behaviour.** We hold household spending fixed, so VAT does not respond, and do not model changes in partners' hours or retraining.
- **Other channels.** We assume no other employment growth from AI. We also leave out redundancy pay, higher council tax reduction after job loss and the nine-month grace period before the benefit cap applies.

## Conclusion

Four findings organise the analysis:

- **Time out of work drives poverty.** Absolute BHC poverty rises by 0.7 points when displaced workers return after 4.5 months on average, and by 2.7 points when all are out of work for a year.
- **What firms save and pay for AI drives the cost.** The main case costs £8.2 billion or £17.5 billion depending on the cost of AI, and the five-year result runs from a cost to a net gain.
- **Incidence changes the cost.** The benchmark shock costs £7.6 billion when job losses follow exposure and £1.9 billion when they are spread evenly, with similar rises in poverty. In the main case with AI free, the same change is smaller, from £8.2 billion to £6.9 billion.
- **The adjustment margin changes how the loss is shared.** Moving the benchmark's earnings loss from job losses to pay cuts raises the fiscal cost and lowers the poverty and Gini changes.

The results point to three areas for further analysis: occupational reallocation, entry prospects for younger workers, and how receipts respond when income shifts from labour to profits. The full paper is available [on SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7174479), with all code and aggregate artefacts in the [uk-ai-study repository](https://github.com/PolicyEngine/uk-ai-study).
