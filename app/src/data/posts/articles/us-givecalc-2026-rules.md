*As of November 30, 2026: we computed this post's examples in GiveCalc with policyengine-us 2.156.4. GiveCalc may give different figures after that date.*

Congress changed three federal tax rules that affect charitable gifts from the 2026 tax year on, so the new rules cover what you give by December 31. It enacted them in sections 70424, 70425 and 70111 of the [One Big Beautiful Bill Act](https://www.govinfo.gov/content/pkg/PLAW-119publ21/html/PLAW-119publ21.htm) (Public Law 119-21), which President Trump signed on July 4, 2025. [GiveCalc](https://www.policyengine.org/us/givecalc), our free calculator, applies all three, along with state income taxes, and shows what a gift costs you after tax.

<div style="text-align: center; margin: 24px 0;"><a class="cta-button" href="https://www.policyengine.org/us/givecalc">Try GiveCalc →</a></div>

Each household below lives in Texas, which has no state income tax, so the table shows federal income tax only. Open the links to see the 2026 GiveCalc calculations.

| Household | Gift | Tax saved, 2025 | Tax saved, 2026 |
| --- | --- | --- | --- |
| [Single, $75,000 in wages](https://www.policyengine.org/us/givecalc?amount=1000&income=75000&state=TX&year=2026) | $1,000 | $0 | $220 |
| [Married filing jointly, $150,000 in wages](https://www.policyengine.org/us/givecalc?amount=2000&income=150000&married=1&state=TX&year=2026) | $2,000 | $0 | $440 |
| [Single, $200,000 in wages, itemizes](https://www.policyengine.org/us/givecalc?amount=10000&income=200000&state=TX&year=2026&mortgage=20000&property_tax=8000) | $10,000 | $2,400 | $2,160 |
| Single, $1 million in wages | $10,000 more, from [$100,000](https://www.policyengine.org/us/givecalc?amount=100000&income=1000000&state=TX&year=2026) to [$110,000](https://www.policyengine.org/us/givecalc?amount=110000&income=1000000&state=TX&year=2026) | $3,700 | $3,500 |

## Filers who take the standard deduction

From 2026, filers who don't itemize can deduct up to $1,000 of qualifying cash gifts, or $2,000 on a joint return, on top of the standard deduction. For example, a $1,000 gift saves the $75,000 earner $220 at their 22% rate, and a $2,000 gift saves them the same $220. In 2025, only filers who itemized could deduct gifts, so the same $1,000 gift saved the $75,000 earner nothing.

Cash gifts to churches, schools, food banks and other public charities count toward this deduction. Gifts into a donor-advised fund don't, and neither do gifts to most private foundations or to supporting organizations, charities that exist to support specific other charities. GiveCalc doesn't ask where a gift goes, so it counts any cash gift you enter toward the deduction.

## Filers who itemize

From 2026, itemizers deduct only the part of the year's gifts above 0.5% of their adjusted gross income before any net operating loss carryback. For example, the $200,000 earner pays $20,000 of mortgage interest and $8,000 of property tax, so they itemize. They deduct nothing for the first $1,000 they give, 0.5% of their income. On a $10,000 gift, they deduct $9,000 and save $2,160 at their 24% rate; in 2025, they could deduct all $10,000.

## Filers with the highest incomes

In 2026, the 37% bracket starts at $640,600 of taxable income for single filers and $768,700 for joint filers. When a filer's taxable income before itemized deductions exceeds that threshold, they cut their itemized deductions, gifts included, by 2/37 of those deductions or 2/37 of the excess, whichever is less. They apply this cut after the other limits on itemized deductions. Once the excess tops their itemized deductions, they keep 35/37 of each extra dollar they itemize.

For example, we estimate the $1 million earner saves $27,864 by giving $100,000 and $31,364 by giving $110,000. By giving the extra $10,000, they lower their taxable income by $9,459 and save $3,500, or 35 cents a dollar, against 37 cents in 2025.

## Giving two years at once

For a 2026 gift, GiveCalc also compares giving it in each of 2026 and 2027 with giving twice as much in 2026 and nothing in 2027. It keeps your income and expenses the same in 2027 and adds a year to each person's age. For example, a [single filer in Texas earning $120,000](https://www.policyengine.org/us/givecalc?amount=10000&income=120000&state=TX&year=2026&property_tax=6000) pays $6,000 in property tax. If they give $10,000 in each of 2026 and 2027, they take the standard deduction both years, deduct $1,000 of each gift and save $220 a year, $440 in all. If they give $20,000 in 2026 and nothing in 2027, they itemize in 2026, and we estimate they save $2,269 over the two years, $1,829 more. That year, they deduct the gift above the floor along with their property tax and the sales tax we estimate from their income.

## What GiveCalc counts

GiveCalc runs PolicyEngine's open-source model of your household twice, with and without the gift, and reports how much the gift lowers your taxes, net of any change in benefits. It counts federal income tax, your state's income tax as PolicyEngine models it, and some local income taxes, such as New York City's. GiveCalc models cash gifts; it leaves out gifts of shares or property, and state tax credits that depend on which charity you choose. For Texas itemizers, GiveCalc estimates the state sales tax deduction from the IRS tables and counts no local sales tax.

<center><iframe width="560" height="315" src="https://www.youtube.com/embed/zHXum_L1vIk" frameborder="0" allowfullscreen></iframe></center>

[Try GiveCalc](https://www.policyengine.org/us/givecalc) with your own household, or read its [code](https://github.com/PolicyEngine/givecalc).

## Update

On November 30, 2026, we reran this post's examples with version 2.156.4 of PolicyEngine's US model, the version GiveCalc ran that day. We first ran them on November 27 with version 2.49.2. We made these changes:

- For the $1 million earner, we updated the estimated savings from $27,978 to $27,864 for a $100,000 gift and from $31,478 to $31,364 for a $110,000 gift. They still save $3,500 on the extra $10,000.
- For the filer who gives $20,000 in 2026 and nothing in 2027, we updated the estimated two-year savings from $2,314 to $2,269, and the gain over giving $10,000 in each year from $1,874 to $1,829.
- GiveCalc now counts no local sales tax for Texas itemizers, so we estimate lower savings in both examples. We added that to "What GiveCalc counts".
