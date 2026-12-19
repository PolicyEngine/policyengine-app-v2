On November 10, 2026, the U.S. Department of Agriculture (USDA) published a proposed rule, "Supplemental Nutrition Assistance Program: Reforming Categorical Eligibility" (91 FR 72454). The proposal would end broad-based categorical eligibility (BBCE) for the Supplemental Nutrition Assistance Program (SNAP). Under BBCE, states confer SNAP eligibility through non-cash benefits funded by Temporary Assistance for Needy Families (TANF); 46 state agencies did so as of December 2025. Without BBCE, most SNAP households would again face the federal income and asset limits: a gross income limit of 130% of the federal poverty guidelines (FPG) for households without an elderly or disabled member, a net income limit of 100% of FPG, and the federal asset limit. USDA accepts comments through December 10, 2026.

PolicyEngine estimates that removing BBCE would, in calendar year 2029:

- Reduce SNAP benefits by $28.7 billion (29.2%)
- End SNAP for 8.6 million of 21.3 million modeled SNAP units in an average month
- Raise the Supplemental Poverty Measure (SPM) poverty rate by 0.5 percentage points and the child SPM poverty rate by 1.3 percentage points

USDA's Regulatory Impact Analysis (RIA) estimates a $14.3 billion reduction in federal and state SNAP benefits and 3.2 million households losing SNAP in fiscal year 2029, its first year of full implementation. For fiscal 2029, PolicyEngine estimates that SNAP benefits would fall by $28.5 billion and that 8.6 million SNAP units would lose SNAP in an average month, leaving out Alaska and Arkansas, where USDA's data predate BBCE. Within each group that loses SNAP for the same reason, PolicyEngine and USDA project similar average benefits. The model's groups are larger: 22% of SNAP units lose SNAP because they fail a federal income test and another 18% because they fail the asset test, compared with USDA's estimates of 5.4% and 11.5%.

## The proposed rule

Section 5(a) of the Food and Nutrition Act makes households in which every member receives TANF-funded benefits categorically eligible for SNAP. SNAP treats categorically eligible households as meeting its income and asset limits and calculates their benefits using the regular formula. Current regulations at 7 CFR 273.2(j)(2) provide eligibility routes through TANF benefits, including those financed with state maintenance-of-effort (MOE) funds, and Supplemental Security Income (SSI).

| Provision | Current rule | Proposed rule |
|---|---|---|
| 273.2(j)(2)(i)(A) | All members receive or are authorized to receive TANF or MOE-funded **cash** | All members **receive** TANF or MOE-funded **assistance** as defined at 45 CFR 260.31(a) |
| 273.2(j)(2)(i)(B)-(C) | All members receive non-cash or in-kind services from a program more than 50% funded by TANF or MOE (programs that further TANF purpose 3 or 4 must have a maximum gross monthly income limit at or below 200% of FPG) | Removed |
| 273.2(j)(2)(ii) | State option for non-cash services from programs less than 50% funded by TANF or MOE | Removed |
| 273.2(j)(2)(iii) | One member's non-cash benefit can confer eligibility on the whole household | Removed |
| 273.2(j)(2)(i)(D)-(E) | All members receive SSI, or all receive TANF and/or SSI | Kept, renumbered (B)-(C); "authorized to receive" removed |
| 273.2(j)(2)(ix) | Ineligible non-citizens, ineligible students, members ineligible under the 7 CFR 273.7 work rules, and certain others are not counted as household members | Unchanged |

States use the non-cash routes for BBCE: a household qualifies by receiving a brochure, a hotline number, or a referral funded with TANF money. USDA reports that 46 state agencies used BBCE as of December 2025. Of these, 41 set no asset limit and 37 set gross income limits above SNAP's 130% limit, up to 200% of FPG.

Under 45 CFR 260.31(a), TANF "assistance" covers cash, payments, vouchers and other benefits for ongoing basic needs. It also includes some child care and transportation services for parents who are not employed. USDA states in the preamble that "for all practical purposes" TANF assistance recipients receive cash. PolicyEngine models cash TANF and does not separately model these supportive services.

Under the retained TANF/SSI routes, every counted member must receive TANF assistance or SSI. SNAP excludes members listed under 273.2(j)(2)(ix), such as ineligible non-citizens and ineligible students, from this test. The proposal also retains separate categorical eligibility routes for qualifying state or local general-assistance recipients under 273.2(j)(4). If no other categorical eligibility route applies, a household containing another counted adult who receives neither benefit, such as a grandparent outside the TANF case, must pass the regular SNAP income and asset tests.

USDA's RIA assumes the rule takes effect on October 1, 2027, the start of fiscal year 2028. States would apply it at each household's next certification or recertification, so the rule would reach the full caseload in fiscal year 2029.

## How we model the rule

PolicyEngine models BBCE through a TANF non-cash eligibility test that applies each state's gross income limit, net income test and asset limit. A household that passes this test meets SNAP's financial eligibility rules even if it exceeds the federal limits.

PolicyEngine treats each SPM unit, the resource-sharing unit used to measure poverty, as a SNAP household. We model BBCE removal as a single parameter change: we drop the non-cash TANF test from the list of programs that confer SNAP categorical eligibility, leaving SSI and TANF cash. A household then qualifies categorically if every member receives SSI or the household receives TANF cash.

The estimates keep the model's household-level test of TANF cash receipt, based on modeled TANF benefits. They do not apply the proposal's all-members TANF/SSI receipt test or model the retained general-assistance routes.

Households that lose categorical eligibility face the federal income and asset tests. The gross income limit is 130% of FPG, with an exception for households with an elderly or disabled member; the net income limit is 100% of FPG. PolicyEngine counts bank accounts, stocks and bonds as SNAP assets.

Our 2029 estimates hold asset limits at their fiscal year 2027 values: $3,000, or $4,750 for households with an elderly or disabled member, as modeled in PolicyEngine US 2.171.3. USDA adjusts these limits for inflation each year. The estimates omit adjustments after fiscal year 2027.

We report calendar year 2029 for most figures and fiscal year 2029 (October 2028 to September 2029) for the comparison with USDA's estimates. The estimates are static: they assume no change in behavior, such as households spending down savings to stay under the asset limit.

## Household impacts

### Example 1: earnings above 130% of FPG

Consider a single parent with children aged 5 and 3 in Philadelphia, paying $1,500 a month in rent with utilities included and no savings. Pennsylvania's BBCE program sets a gross income limit of 200% of FPG and no asset limit.

```chart
{
  "type": "line",
  "title": "Figure 1: SNAP for a single parent of two in Philadelphia by earnings, 2029",
  "subtitle": "Annual SNAP benefit for a single parent with children aged 5 and 3, $1,500 monthly rent including utilities, and no savings",
  "xKey": "earnings",
  "xLabel": "Annual earnings",
  "yLabel": "Annual SNAP benefit",
  "series": [
    {
      "key": "current",
      "name": "Current rules",
      "color": "quinary",
      "step": true
    },
    {
      "key": "proposed",
      "name": "Proposed rule",
      "color": "primary",
      "step": true
    }
  ],
  "data": [
    {
      "earnings": 0,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 1000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 1500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 2000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 2500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 3000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 3500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 4000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 4500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 5000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 5500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 6000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 6500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 7000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 7500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 8000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 8500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 9000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 9500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 10000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 10500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 11000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 11500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 12000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 12500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 13000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 13500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 14000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 14500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 15000,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 15500,
      "current": 10241,
      "proposed": 10241
    },
    {
      "earnings": 16000,
      "current": 10142,
      "proposed": 10142
    },
    {
      "earnings": 16500,
      "current": 10022,
      "proposed": 10022
    },
    {
      "earnings": 17000,
      "current": 9902,
      "proposed": 9902
    },
    {
      "earnings": 17500,
      "current": 9782,
      "proposed": 9782
    },
    {
      "earnings": 18000,
      "current": 9662,
      "proposed": 9662
    },
    {
      "earnings": 18500,
      "current": 9542,
      "proposed": 9542
    },
    {
      "earnings": 19000,
      "current": 9422,
      "proposed": 9422
    },
    {
      "earnings": 19500,
      "current": 9302,
      "proposed": 9302
    },
    {
      "earnings": 20000,
      "current": 9182,
      "proposed": 9182
    },
    {
      "earnings": 20500,
      "current": 9062,
      "proposed": 9062
    },
    {
      "earnings": 21000,
      "current": 8942,
      "proposed": 8942
    },
    {
      "earnings": 21500,
      "current": 8822,
      "proposed": 8822
    },
    {
      "earnings": 22000,
      "current": 8702,
      "proposed": 8702
    },
    {
      "earnings": 22500,
      "current": 8582,
      "proposed": 8582
    },
    {
      "earnings": 23000,
      "current": 8462,
      "proposed": 8462
    },
    {
      "earnings": 23500,
      "current": 8342,
      "proposed": 8342
    },
    {
      "earnings": 24000,
      "current": 8216,
      "proposed": 8216
    },
    {
      "earnings": 24500,
      "current": 8054,
      "proposed": 8054
    },
    {
      "earnings": 25000,
      "current": 7874,
      "proposed": 7874
    },
    {
      "earnings": 25500,
      "current": 7694,
      "proposed": 7694
    },
    {
      "earnings": 26000,
      "current": 7514,
      "proposed": 7514
    },
    {
      "earnings": 26500,
      "current": 7334,
      "proposed": 7334
    },
    {
      "earnings": 27000,
      "current": 7154,
      "proposed": 7154
    },
    {
      "earnings": 27500,
      "current": 6974,
      "proposed": 6974
    },
    {
      "earnings": 28000,
      "current": 6794,
      "proposed": 6794
    },
    {
      "earnings": 28500,
      "current": 6614,
      "proposed": 6614
    },
    {
      "earnings": 29000,
      "current": 6434,
      "proposed": 6434
    },
    {
      "earnings": 29500,
      "current": 6254,
      "proposed": 6254
    },
    {
      "earnings": 30000,
      "current": 6074,
      "proposed": 6074
    },
    {
      "earnings": 30500,
      "current": 5894,
      "proposed": 5894
    },
    {
      "earnings": 31000,
      "current": 5714,
      "proposed": 5714
    },
    {
      "earnings": 31500,
      "current": 5534,
      "proposed": 5534
    },
    {
      "earnings": 32000,
      "current": 5354,
      "proposed": 5354
    },
    {
      "earnings": 32500,
      "current": 5174,
      "proposed": 5174
    },
    {
      "earnings": 33000,
      "current": 4994,
      "proposed": 4994
    },
    {
      "earnings": 33500,
      "current": 4814,
      "proposed": 4814
    },
    {
      "earnings": 34000,
      "current": 4634,
      "proposed": 4634
    },
    {
      "earnings": 34500,
      "current": 4454,
      "proposed": 4454
    },
    {
      "earnings": 35000,
      "current": 4274,
      "proposed": 4274
    },
    {
      "earnings": 35500,
      "current": 4094,
      "proposed": 4094
    },
    {
      "earnings": 36000,
      "current": 3914,
      "proposed": 3914
    },
    {
      "earnings": 36500,
      "current": 3734,
      "proposed": 3734
    },
    {
      "earnings": 37000,
      "current": 3554,
      "proposed": 3554
    },
    {
      "earnings": 37488,
      "current": 3374,
      "proposed": 3374
    },
    {
      "earnings": 37488.01,
      "current": 3374,
      "proposed": 894
    },
    {
      "earnings": 37500,
      "current": 3374,
      "proposed": 894
    },
    {
      "earnings": 38000,
      "current": 3194,
      "proposed": 849
    },
    {
      "earnings": 38376,
      "current": 3059,
      "proposed": 813
    },
    {
      "earnings": 38376.01,
      "current": 3059,
      "proposed": 0
    },
    {
      "earnings": 38500,
      "current": 3014,
      "proposed": 0
    },
    {
      "earnings": 39000,
      "current": 2834,
      "proposed": 0
    },
    {
      "earnings": 39500,
      "current": 2654,
      "proposed": 0
    },
    {
      "earnings": 40000,
      "current": 2474,
      "proposed": 0
    },
    {
      "earnings": 40500,
      "current": 2294,
      "proposed": 0
    },
    {
      "earnings": 41000,
      "current": 2114,
      "proposed": 0
    },
    {
      "earnings": 41500,
      "current": 1934,
      "proposed": 0
    },
    {
      "earnings": 42000,
      "current": 1754,
      "proposed": 0
    },
    {
      "earnings": 42500,
      "current": 1574,
      "proposed": 0
    },
    {
      "earnings": 43000,
      "current": 1394,
      "proposed": 0
    },
    {
      "earnings": 43500,
      "current": 1214,
      "proposed": 0
    },
    {
      "earnings": 44000,
      "current": 1034,
      "proposed": 0
    },
    {
      "earnings": 44500,
      "current": 854,
      "proposed": 0
    },
    {
      "earnings": 45000,
      "current": 674,
      "proposed": 0
    },
    {
      "earnings": 45500,
      "current": 494,
      "proposed": 0
    },
    {
      "earnings": 46000,
      "current": 314,
      "proposed": 0
    },
    {
      "earnings": 46500,
      "current": 134,
      "proposed": 0
    },
    {
      "earnings": 47000,
      "current": 39,
      "proposed": 0
    },
    {
      "earnings": 47500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 48000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 48500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 49000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 49500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 50000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 50500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 51000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 51500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 52000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 52500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 53000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 53500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 54000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 54500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 55000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 55500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 56000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 56500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 57000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 57500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 58000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 58500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 59000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 59500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 60000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 60500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 61000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 61500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 62000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 62500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 63000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 63500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 64000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 64500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 65000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 65500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 66000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 66500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 67000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 67500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 68000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 68500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 69000,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 69500,
      "current": 0,
      "proposed": 0
    },
    {
      "earnings": 70000,
      "current": 0,
      "proposed": 0
    }
  ],
  "markers": [
    {
      "x": 37488,
      "label": "Federal gross income limit (Jan–Sep)"
    },
    {
      "x": 38376,
      "label": "Federal gross income limit (Oct–Dec)"
    },
    {
      "x": 57670,
      "label": "200% of FPG (Pennsylvania BBCE limit, Jan–Sep)"
    }
  ],
  "format": {
    "prefix": "$",
    "decimals": 0,
    "separator": true
  },
  "xFormat": {
    "prefix": "$",
    "decimals": 2,
    "separator": true
  },
  "source": "PolicyEngine US 2.171.3 with state BBCE updates"
}
```

Under current rules, the family's SNAP benefit phases out gradually and reaches zero at about $47,500 of earnings, before the 200% limit. Under the proposed rule, the federal gross income test ends the benefit above the monthly limit. For this family, the model uses poverty guidelines of $28,835 from January through September 2029 and $29,516 from October. SNAP rounds the monthly gross income limit up to a whole dollar, giving limits of $3,124 and $3,198. With earnings spread evenly across the year, the family therefore loses nine months of SNAP once annual earnings exceed $37,488, and the remaining three months above $38,376.

| Annual earnings | SNAP, current rules | SNAP, proposed rule | Net income, current rules | Net income, proposed rule |
|---|---|---|---|---|
| $30,000 | $6,074 | $6,074 | $46,180 | $46,180 |
| $37,000 | $3,554 | $3,554 | $48,180 | $48,180 |
| $38,500 | $3,014 | $0 | $48,481 | $45,467 |
| $40,000 | $2,474 | $0 | $48,781 | $46,308 |
| $45,000 | $674 | $0 | $54,557 | $53,883 |

At $40,000 of annual earnings, the proposal reduces the family's net income by $2,474 through lower SNAP benefits. Pennsylvania covers the reduced-price lunch copayment at participating schools, so the 5-year-old keeps the same school meal benefit. Under the proposed rule, the family's net income falls by $2,713 when annual earnings increase by $1,500, from $37,000 to $38,500.

Between $40,000 and $45,000 of earnings, the family's net income rises by more than $5,000 under both sets of rules. Pennsylvania's Medicaid covers adults with income up to 138% of FPG. Medicaid uses the 2029 guideline of $29,516 for the whole year, so the limit is about $40,700 for this family. Above that income, the parent qualifies for the premium tax credit, which PolicyEngine counts in net income: $4,773 at $45,000 of earnings. Net income excludes the value of Medicaid coverage and the parent's marketplace premium.

### Example 2: savings above $3,000

The same family with $30,000 of earnings stays below 130% of FPG. Under the proposed rule, its eligibility then depends on its savings.

```chart
{
  "type": "line",
  "title": "Figure 2: SNAP for the same family by savings, 2029",
  "subtitle": "Annual SNAP benefit with $30,000 of earnings, by bank account balance",
  "xKey": "savings",
  "xLabel": "Bank account balance",
  "yLabel": "Annual SNAP benefit",
  "series": [
    {
      "key": "current",
      "name": "Current rules",
      "color": "quinary",
      "step": true
    },
    {
      "key": "proposed",
      "name": "Proposed rule",
      "color": "primary",
      "step": true
    }
  ],
  "data": [
    {
      "savings": 0,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 100,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 200,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 300,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 400,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 500,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 600,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 700,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 800,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 900,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1000,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1100,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1200,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1300,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1400,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1500,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1600,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1700,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1800,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 1900,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2000,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2100,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2200,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2300,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2400,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2500,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2600,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2700,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2800,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 2900,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 3000,
      "current": 6074,
      "proposed": 6074
    },
    {
      "savings": 3000.01,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 3100,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 3200,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 3300,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 3400,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 3500,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 3600,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 3700,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 3800,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 3900,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4000,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4100,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4200,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4300,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4400,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4500,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4600,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4700,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4800,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 4900,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5000,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5100,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5200,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5300,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5400,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5500,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5600,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5700,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5800,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 5900,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6000,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6100,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6200,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6300,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6400,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6500,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6600,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6700,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6800,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 6900,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7000,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7100,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7200,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7300,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7400,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7500,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7600,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7700,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7800,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 7900,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8000,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8100,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8200,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8300,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8400,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8500,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8600,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8700,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8800,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 8900,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9000,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9100,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9200,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9300,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9400,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9500,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9600,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9700,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9800,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 9900,
      "current": 6074,
      "proposed": 0
    },
    {
      "savings": 10000,
      "current": 6074,
      "proposed": 0
    }
  ],
  "markers": [
    {
      "x": 3000,
      "label": "Federal asset limit ($3,000)"
    }
  ],
  "format": {
    "prefix": "$",
    "decimals": 0,
    "separator": true
  },
  "xFormat": {
    "prefix": "$",
    "decimals": 2,
    "separator": true
  },
  "source": "PolicyEngine US 2.171.3 with state BBCE updates"
}
```

With a bank balance up to $3,000, the family keeps its $6,074 annual SNAP benefit. Above $3,000, the federal asset test ends SNAP, and the family's net income falls by $6,074.

## National impacts

### Budget and participation

PolicyEngine estimates changes to SNAP, school meals and the Special Supplemental Nutrition Program for Women, Infants, and Children (WIC).

| Measure, 2029 | Value |
|---|---|
| SNAP benefits, current rules | $98.4 billion |
| SNAP benefits, proposed rule | $69.7 billion |
| Change in SNAP benefits | -$28.7 billion (-29.2%) |
| Change in school meal benefits | -$0.57 billion |
| Change in WIC benefits | -$0.04 billion |
| Change in household benefits | -$29.3 billion |

In an average month of 2029, PolicyEngine projects 21.3 million SNAP units under current rules. The proposed rule ends SNAP for 8.6 million of them (40.3%): 4.7 million fail the gross or net income test, and 3.9 million pass both income tests but fail the asset test. Over the year, 8.7 million units lose all of their SNAP, an average of $3,247 each, and another 0.30 million lose SNAP for part of the year.

Modeled SNAP units average 2.8 people, compared with 1.9 people per household in USDA's fiscal 2029 baseline. In an average month, 22.9 million people live in SPM units that lose SNAP in the model. This count includes every member of those units; SNAP can count a different set of household members.

### Poverty

| Group | SPM poverty, current rules | SPM poverty, proposed rule | Change | People entering poverty |
|---|---|---|---|---|
| All people | 13.89% | 14.42% | +0.53 pp (+3.8%) | 1.86 million |
| Children under 18 | 18.35% | 19.68% | +1.32 pp (+7.2%) | 1.05 million |
| Adults 18-64 | 13.18% | 13.55% | +0.37 pp (+2.8%) | 0.77 million |
| Seniors 65+ | 10.64% | 10.72% | +0.07 pp (+0.7%) | 0.05 million |

The share of people in deep poverty, below half the SPM threshold, rises from 3.05% to 3.47% (+13.7%). Among children, it rises from 2.21% to 3.00% (+35.3%).

### Distributional impact

We rank people by their household's net income under current rules and assign them to ten income groups of roughly equal size, or deciles. The chart leaves out the 0.3 million households with negative net income, whose net income falls by $156 million in total.

```chart
{
  "type": "bar",
  "title": "Figure 3: Average change in household net income by income decile, 2029",
  "subtitle": "Proposed rule compared with current law",
  "xKey": "decile",
  "yLabel": "Average change per household",
  "series": [
    {
      "key": "change",
      "name": "Change in net income",
      "color": "primary"
    }
  ],
  "data": [
    {
      "decile": "1",
      "change": -828
    },
    {
      "decile": "2",
      "change": -497
    },
    {
      "decile": "3",
      "change": -324
    },
    {
      "decile": "4",
      "change": -144
    },
    {
      "decile": "5",
      "change": -78
    },
    {
      "decile": "6",
      "change": -36
    },
    {
      "decile": "7",
      "change": -20
    },
    {
      "decile": "8",
      "change": -8
    },
    {
      "decile": "9",
      "change": -5
    },
    {
      "decile": "10",
      "change": -28
    }
  ],
  "format": {
    "prefix": "$",
    "decimals": 0,
    "separator": true,
    "signed": true
  },
  "legend": false,
  "source": "PolicyEngine US 2.171.3 with state BBCE updates, Microcosm populace_us_2024"
}
```

Households in the bottom decile lose $828 on average, 2.9% of their net income; 27% of people in that decile live in households whose net income falls. Losses shrink to $78 per household in the fifth decile. Households in the top three deciles lose $5 to $28 on average. In those deciles, 52% to 59% of losing households contain more than one SPM unit, such as an adult relative or roommate whose own SPM unit receives SNAP within a higher-income household.

### States

Under the modeled reform, SNAP benefits change only in jurisdictions that use BBCE. PolicyEngine models BBCE in 42 jurisdictions, including the District of Columbia, and no BBCE in nine states: Idaho, Indiana, Kansas, Mississippi, Missouri, South Dakota, Tennessee, Utah and Wyoming.

| Jurisdictions | SNAP, current rules | Change in SNAP | Share of SNAP units losing SNAP |
|---|---|---|---|
| BBCE jurisdictions (42) | $91.2 billion | -$28.7 billion (-31.5%) | 43.0% |
| Non-BBCE states (9) | $7.2 billion | $0 | 0% |

```chart
{
  "type": "stateMap",
  "title": "Figure 4: Share of SNAP units losing SNAP by state, 2029",
  "subtitle": "SNAP units losing SNAP in an average month under the proposed rule. The map groups states by shares rounded to one decimal place.",
  "stateKey": "state",
  "valueKey": "share",
  "data": [
    {
      "state": "AK",
      "share": 45.8
    },
    {
      "state": "AL",
      "share": 26.7
    },
    {
      "state": "AR",
      "share": 0.0
    },
    {
      "state": "AZ",
      "share": 46.4
    },
    {
      "state": "CA",
      "share": 50.8
    },
    {
      "state": "CO",
      "share": 51.8
    },
    {
      "state": "CT",
      "share": 43.0
    },
    {
      "state": "DC",
      "share": 55.8
    },
    {
      "state": "DE",
      "share": 37.7
    },
    {
      "state": "FL",
      "share": 46.5
    },
    {
      "state": "GA",
      "share": 34.0
    },
    {
      "state": "HI",
      "share": 42.5
    },
    {
      "state": "IA",
      "share": 53.0
    },
    {
      "state": "ID",
      "share": 0.0
    },
    {
      "state": "IL",
      "share": 48.1
    },
    {
      "state": "IN",
      "share": 0.0
    },
    {
      "state": "KS",
      "share": 0.0
    },
    {
      "state": "KY",
      "share": 38.8
    },
    {
      "state": "LA",
      "share": 16.4
    },
    {
      "state": "MA",
      "share": 45.5
    },
    {
      "state": "MD",
      "share": 43.0
    },
    {
      "state": "ME",
      "share": 57.6
    },
    {
      "state": "MI",
      "share": 59.3
    },
    {
      "state": "MN",
      "share": 31.7
    },
    {
      "state": "MO",
      "share": 0.0
    },
    {
      "state": "MS",
      "share": 0.0
    },
    {
      "state": "MT",
      "share": 55.5
    },
    {
      "state": "NC",
      "share": 41.4
    },
    {
      "state": "ND",
      "share": 34.7
    },
    {
      "state": "NE",
      "share": 35.6
    },
    {
      "state": "NH",
      "share": 44.9
    },
    {
      "state": "NJ",
      "share": 25.1
    },
    {
      "state": "NM",
      "share": 51.5
    },
    {
      "state": "NV",
      "share": 28.2
    },
    {
      "state": "NY",
      "share": 41.7
    },
    {
      "state": "OH",
      "share": 40.3
    },
    {
      "state": "OK",
      "share": 34.6
    },
    {
      "state": "OR",
      "share": 55.2
    },
    {
      "state": "PA",
      "share": 44.6
    },
    {
      "state": "RI",
      "share": 19.3
    },
    {
      "state": "SC",
      "share": 19.9
    },
    {
      "state": "SD",
      "share": 0.0
    },
    {
      "state": "TN",
      "share": 0.0
    },
    {
      "state": "TX",
      "share": 25.9
    },
    {
      "state": "UT",
      "share": 0.0
    },
    {
      "state": "VA",
      "share": 61.7
    },
    {
      "state": "VT",
      "share": 61.8
    },
    {
      "state": "WA",
      "share": 53.2
    },
    {
      "state": "WI",
      "share": 50.6
    },
    {
      "state": "WV",
      "share": 40.0
    },
    {
      "state": "WY",
      "share": 0.0
    }
  ],
  "bins": [
    {
      "below": 0.05,
      "label": "Under 0.05%"
    },
    {
      "below": 20,
      "label": "0.05% to under 20%"
    },
    {
      "below": 40,
      "label": "20% to under 40%"
    },
    {
      "below": 50,
      "label": "40% to under 50%"
    },
    {
      "label": "50% and up"
    }
  ],
  "summary": {
    "label": "United States",
    "value": 40.3
  },
  "format": {
    "decimals": 1,
    "suffix": "%"
  },
  "source": "PolicyEngine US 2.171.3 with state BBCE updates, Microcosm populace_us_2024"
}
```

California (-$5.0 billion), Florida (-$2.7 billion), Illinois (-$2.0 billion), New York (-$2.0 billion) and Pennsylvania (-$1.8 billion) account for 47% of the national reduction. SNAP benefits fall by 13.5% in Texas, where the model applies a 165% gross income limit and a $5,000 asset limit.

Arkansas's BBCE program sets a gross income limit of 130% of FPG for households without an elderly or disabled member and 165% for households with one, which face no gross income test under federal rules. It also applies the federal net income test and a $5,500 asset limit. The RIA describes that asset limit as available for 12 consecutive months once every five years; PolicyEngine applies it in every month. Even so, the model finds almost no Arkansas SNAP households that pass the federal income tests and fail the federal asset test, so the modeled change in Arkansas SNAP benefits rounds to zero. Idaho and Indiana ended BBCE in July 2026, so PolicyEngine shows no change there; the RIA, whose data predate those changes, projects that 19.2% of Idaho and 12.4% of Indiana SNAP households would lose SNAP. Under Louisiana's SNAP policy manual, BBCE households must meet the federal asset limits: in sections B-1020 and B-1030 from October 1, 2026, and in section E-280, which covers BBCE, from November 15, 2026. USDA's list of BBCE states shows the same limits. Under Louisiana's administrative code, however, these households still meet the resource test without further verification. PolicyEngine follows the manual from November 15, 2026, so under the rule Louisiana SNAP units lose SNAP only by failing a federal income test, and benefits there fall by 4.3%. The RIA lists Louisiana with no asset limit and projects that 8.7% of Louisiana SNAP households would lose SNAP. Ohio's administrative code has set a BBCE gross income limit of 200% of FPG since October 2024, and PolicyEngine applies that limit; USDA's list of BBCE states and the RIA show 130%. Benefits fall by 25.2% in Ohio. The RIA shows no change in Alaska or Arkansas because its data predate both states' BBCE programs; Alaska adopted BBCE in July 2025. Tennessee amended its SNAP rules in April 2026. Households with a member who receives or is authorized to receive non-cash TANF services are now categorically eligible if their gross monthly income is at or below 200% of FPG and their net monthly income at or below 100%. They face no asset test. USDA's list of BBCE states does not include Tennessee, and PolicyEngine models Tennessee without BBCE.

## Comparison with USDA's estimates

In an average month of fiscal 2029, PolicyEngine projects 21.2 million SNAP units in 49 jurisdictions: the District of Columbia and every state except Alaska and Arkansas. USDA projects 19.1 million households across all 53 SNAP state agencies, including Guam and the U.S. Virgin Islands. In the model, 22.1% of these units lose SNAP because they fail a federal income test, and another 18.4% pass the income tests but lose SNAP because they fail the asset test. USDA projects 5.4% and 11.5%.

Within each group that loses SNAP for the same reason, PolicyEngine and USDA project similar current-rules benefits. Units that lose SNAP because of income receive $91 a month in the model; USDA's fiscal 2029 estimates imply about $89 for households it projects to lose SNAP because of income. For those losing SNAP because of assets, the figures are $502 and about $499. Across the full fiscal 2029 caseload, monthly benefits average $383 per unit in the model and $401 in USDA's baseline.

For fiscal 2029, PolicyEngine estimates that SNAP benefits would fall by $28.5 billion and that 8.6 million units would lose SNAP in an average month, compared with USDA's $14.3 billion and 3.2 million households. Most of the difference comes from the larger shares of modeled units that lose SNAP. Differences in how the two analyses measure participation, income and assets may help explain those shares:

- **Take-up.** The Microcosm dataset assumes that every household that reported SNAP in the Current Population Survey takes up SNAP when eligible; under current rules, the model pays SNAP to 53% of these households in an average month of fiscal 2029. In 29 of the 49 jurisdictions in this comparison, including California, Florida, New York and Texas, Microcosm assumes that every household takes up SNAP when eligible. These jurisdictions hold 75% of the modeled caseload. Elsewhere, Microcosm marks other households at random and adjusts the selection toward USDA's fiscal 2024 state caseloads. Neither step considers benefit size or how a household qualifies. Households that did not report SNAP make up 63% of the modeled caseload; 45% of them lose SNAP under the rule, against 33% of the reporting households that receive SNAP in the model.
- **Assets.** Microcosm imputes bank, stock and bond holdings. In an average month of calendar 2029, 27% of modeled SNAP units hold more than $3,000 in these assets. USDA uses December 2019 Survey of Income and Program Participation data to estimate the probability that each income-eligible household in its fiscal 2023 SNAP quality control sample would exceed the federal asset limit.
- **Annual income.** The model spreads annual survey income, such as earnings, evenly across the year. SNAP agencies assess monthly income when households apply or recertify.

Across the 40 jurisdictions where both analyses show losses, the correlation is 0.18 between PolicyEngine's calendar 2029 shares of SNAP units losing SNAP and USDA's state shares, which draw on fiscal 2019 and 2023 SNAP quality control data and December 2019 survey data.

USDA estimates an $11.0 billion reduction if a quarter of households above the asset limit spend down their savings, and a $17.7 billion reduction if survey data understate assets.

## What the estimates exclude

- **"Authorized to receive."** The proposal would require receipt of TANF, SSI or general-assistance benefits to confer categorical eligibility; approval alone would no longer qualify. Neither USDA nor PolicyEngine quantifies this change.
- **TANF supportive services.** PolicyEngine omits supportive services that can count as TANF assistance, including some TANF-funded child care and transportation for parents who are not employed.
- **TANF reporting.** The dataset does not flag reported TANF receipt; PolicyEngine computes TANF cash for 0.8 million SPM units in 2029.
- **Net income tests in eight states.** Under our reading of federal rules, BBCE households don't have to meet the net income limit ([7 CFR 273.9(a)](https://www.ecfr.gov/current/title-7/section-273.9#p-273.9(a))) unless the state counts net income in deciding who becomes BBCE. The model applies a net income test to BBCE households in Arkansas, Hawaii, Louisiana, North Dakota and Rhode Island, and to Alabama households in which every member is elderly or disabled, including those at or below 130% of FPG. Alabama makes net income a condition of BBCE only for such households above 130% ([Alabama Food Assistance Program Policy Manual, section 210(B)](https://apps.dhr.alabama.gov/POE/chapters/Chapter%202.pdf#page=29)). Its manual also tells caseworkers to deny BBCE households over the net limit, but we read the federal rule as exempting households that qualify at or below 130%. The model therefore leaves out some units that qualify for SNAP under our reading and would lose it under the proposal. In Nebraska and Oklahoma, the model tests only households with an elderly or disabled member. In 2021 Nebraska's legislature raised the BBCE gross income limit to 165% of FPG but left the net income limit in place ([Neb. Rev. Stat. 68-1017.02](https://nebraskalegislature.gov/laws/statutes.php?statute=68-1017.02)), so the model counts some Nebraska units as losing SNAP that don't qualify today; the runs have no Oklahoma units in that position. From 27 states and the District of Columbia with BBCE gross income limits of at least 185% of FPG and no asset limit or net income test, we estimate that about 127,000 more units would lose SNAP in an average month of fiscal 2029, with $86 million more in lost benefits. Those are 1.5% of the units and 0.3% of the benefits lost nationally, Alaska and Arkansas included. With separate ratios for units that pass or are exempt from the federal gross income test and for units that fail it, we estimate 172,000 units (2.0%) and $122 million (0.4%). We can't separate Alabama's households at or below 130% from those above in the runs, so in a sensitivity scenario we apply the ratio to all Alabama SNAP units in which every member is elderly or disabled, judged by a proxy from the dataset. That includes households above 130%, which face the net income test under our reading. In the scenario we estimate 16,000 to 18,000 more units and $5 million to $6 million.
- **Limits in Iowa and South Carolina.** Iowa limits BBCE households' assets to $15,000 from June 2025 ([441 IAC 48.2(2)](https://www.legis.iowa.gov/docs/aco/arc/9065C.pdf#page=2)), and South Carolina applies its gross income limit of 130% of FPG to BBCE households in which every member is elderly or disabled ([South Carolina SNAP Manual, section 4.1(D)](https://dss.sc.gov/media/llodk0kb/snap-manual-volume-73.pdf#page=43)). The model applies no BBCE asset limit in Iowa and a 200% limit to those South Carolina households, so it counts some units in these states as losing SNAP that don't qualify for it today. The two states have 110,000 of the units that lose SNAP in an average month (1.3%) and $485 million of the lost benefits (1.7%) in fiscal 2029, so with the limits our national estimates would fall by no more than that. With the limits, both states' shares in Figure 4 could fall.
- **Vehicles.** The model's federal SNAP asset test counts bank accounts, stocks and bonds and leaves out vehicles. Texas's BBCE asset test also counts vehicle value above the modeled exemptions.
- **Behavior.** The estimates assume no spend-down of savings, no change in earnings, and no change in application rates among households that remain eligible.
- **Administrative costs.** USDA estimates $1.2 billion in added federal and state administrative costs over fiscal years 2027-2031, which the model does not capture.
- **State cost-sharing.** The One Big Beautiful Bill Act requires some states to pay part of SNAP benefit costs from fiscal year 2028. We report total benefits without a federal-state split.

## Methodology

We use PolicyEngine US 2.171.3, with updated Indiana, Louisiana and Ohio BBCE rules ([PolicyEngine/policyengine-us#11969](https://github.com/PolicyEngine/policyengine-us/pull/11969)), for the population estimates and household examples. The population estimates project the Microcosm dataset `populace_us_2024` (build `populace-us-2024-spm-20260915`) to 2029. PolicyEngine certified this dataset with PolicyEngine US 2.2.2; our estimates apply the newer model rules to the same data and SPM thresholds. We compare the proposal with current law and assume no behavioral responses. We estimate the effect of state net income tests from the runs' results, with a ratio from comparison states and, for Alabama, a disability proxy from the dataset, and we bound the effect of the Iowa and South Carolina limits from the same results. Every other PolicyEngine estimate in this post comes from running the model under current law and the proposal; we take USDA figures from the RIA and the proposed rule or calculate them from those documents. The code and USDA source documents are in [PolicyEngine/snap-bbce-proposed-rule-2026](https://github.com/PolicyEngine/snap-bbce-proposed-rule-2026).

For the fiscal 2029 comparison, we exclude Alaska and Arkansas from PolicyEngine's totals because USDA's data predate their BBCE programs; USDA's published totals cover all 53 SNAP state agencies. We calculate changes from unrounded results and round each displayed value independently.

## References

- U.S. Department of Agriculture, Food and Nutrition Administration. ["Supplemental Nutrition Assistance Program: Reforming Categorical Eligibility," proposed rule, 91 FR 72454, November 10, 2026](https://www.govinfo.gov/content/pkg/FR-2026-11-10/pdf/2026-22936.pdf#page=1), pages 72454, 72457-72459 and 72464
- U.S. Department of Agriculture. ["Regulatory Impact Analysis: Reforming Categorical Eligibility," docket FNA-2026-0661-0002](https://downloads.regulations.gov/FNA-2026-0661-0002/content.pdf#page=4), pages 4, 20, 23, 26-28, 31, 69 and 76-83
- [7 CFR 273.2(j)(2) and (4), categorical eligibility for public assistance, SSI and general-assistance households](https://www.ecfr.gov/current/title-7/section-273.2#p-273.2(j)(2))
- [7 CFR 273.9(a), income eligibility standards](https://www.ecfr.gov/current/title-7/section-273.9#p-273.9(a))
- [Tenn. Comp. R. & Regs. 1240-01-14-.15(2), expanded categorical eligibility, effective April 15, 2026](https://publications.tnsosfiles.com/rules/1240/1240-01/1240-01-14.20260415.pdf#page=12)
- U.S. Department of Agriculture. ["Broad-Based Categorical Eligibility," list of BBCE states, November 2026](https://www.fns.usda.gov/sites/default/files/resource-files/snap-BBCEstatesChart-Nov2026.pdf)
- Alabama Department of Human Resources. [Food Assistance Program Policy Manual, chapter 2, section 210(B)](https://apps.dhr.alabama.gov/POE/chapters/Chapter%202.pdf#page=29)
- [Idaho Code 56-205A(6) and (7), added by House Bill 730 (2026)](https://legislature.idaho.gov/statutesrules/idstat/title56/t56ch2/sect56-205a/)
- [Indiana Senate Enrolled Act 1 (2026), Section 5, amending IC 12-14-30-4, effective July 1, 2026](https://iga.in.gov/pdf-documents/124/2026/senate/bills/SB0001/SB0001.05.ENRH.pdf#page=3)
- [Iowa ARC 9065C, 441 IAC 48.2(2), effective June 1, 2025](https://www.legis.iowa.gov/docs/aco/arc/9065C.pdf#page=2)
- Louisiana SNAP Policy Manual, sections [B-1020, effective October 1, 2026](https://public.powerdms.com/LADCFS/documents/398825) and [E-280, effective November 15, 2026](https://public.powerdms.com/LADCFS/documents/398402)
- [Neb. Rev. Stat. 68-1017.02(3)(b)](https://nebraskalegislature.gov/laws/statutes.php?statute=68-1017.02)
- [Ohio Adm. Code 5101:4-2-02(B)(1), categorically eligible assistance groups, effective October 1, 2024](https://codes.ohio.gov/assets/laws/administrative-code/authenticated/5101/4/2/5101$4-2-02_20241001.pdf#page=1)
- South Carolina Department of Social Services. [SNAP Manual, volume 73 (October 2026), section 4.1(D)](https://dss.sc.gov/media/llodk0kb/snap-manual-volume-73.pdf#page=43)
- [45 CFR 260.31, What does the term "assistance" mean?](https://www.ecfr.gov/current/title-45/section-260.31)
- U.S. Department of Agriculture, Food and Nutrition Administration. [SNAP Eligibility, fiscal year 2027 (October 1, 2026 through September 30, 2027)](https://www.fna.usda.gov/snap/recipient/eligibility)
- Pennsylvania Department of Education. [National School Lunch Program](https://www.pa.gov/agencies/education/programs-and-services/schools/food-and-nutrition/programs/national-school-lunch-program)
