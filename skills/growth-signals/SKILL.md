---
name: growth-signals
description: Find companies with growing or shrinking teams, or measure headcount changes at a known company with CompanyEnrich. Use for workforce trends, department growth and account screening over six months, one year or two years.
---

# Analyze workforce growth

Use the connected CompanyEnrich tools. Establish the team, time period,
threshold and any credit limit. For a known company, go straight to its
workforce history.

## Find companies by growth

Start with a free `count_companies` call. For example, find companies whose
engineering team grew at least 20% in six months and now has at least
30 people.

```json
{
  "filter": {
    "workforceGrowth": {
      "period": "m6",
      "department": "engineering_technical",
      "min": 0.2
    },
    "workforceSize": [
      { "department": "engineering_technical", "min": 30 }
    ]
  }
}
```

Use one `workforceGrowth` object. Choose `m6`, `y1` or `y2` and a department
such as `sales` or `overall` for the whole company. Supply at least one
inclusive bound. A decline of at least 20% uses `"max": -0.2`. Use the
separate `workforceSize` array for current headcount constraints.

Report `count` as accessible matches and `total` as matches before plan
limits. Stop for a count-only request or zero accessible matches.
For a shortlist, call `search_companies` with the same filters and an
explicit `pageSize` from 1 to 100 within the requested size and budget.
Filter searches cost 1 credit per company or 1 for an empty result.
Include `expand: ["workforce"]` for dated evidence at 1 extra credit per
company. If no size or budget was given, propose a small page and its cost.

## Measure the change

Use the company's `workforce` expansion if already available. Otherwise
call `get_company_workforce` with exactly one of `id` or `domain`. Each
successful page costs 1 credit and covers 12 months.

If the baseline predates the window, pass `workforce.nextCursor` from
the expansion or the workforce tool's `nextCursor` as `cursor` with the
same company. Cursors expire 30 minutes after the first page. Stop once
the baseline is covered, the budget is spent or the cursor is absent.
The search response's top-level `nextCursor` is for more companies.

Read `history` as dated changes, newest first. An entry at `historyFrom`
may carry forward an earlier count. The top-level counts stay current
even on older pages. Measure back from the newest snapshot's `date` and
use the last known value on or before the target date as the baseline.
Compare `observedEmployeeCount` for overall headcount or the relevant
`departmentHeadcount` field, such as `sales` or `engineeringTechnical`
for `engineering_technical`.

Show both dates, counts and net change. For a positive baseline, calculate
`(recent - baseline) / baseline` and format it as a percentage. Flag small
baselines. For a zero baseline show only the absolute change. If history
is insufficient, state which comparison could not be verified. Observed
headcount changes alone cannot establish hires or layoffs. Report total
charges from `creditInfo.cost`.
