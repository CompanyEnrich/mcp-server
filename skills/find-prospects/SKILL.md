---
name: find-prospects
description: Find and shortlist people who match a buyer profile, role, location or target employer using CompanyEnrich. Size the audience for free before retrieving contacts and optionally find selected work emails.
---

# Find prospects

Use the connected CompanyEnrich tools. Establish the target role, employer
criteria, desired number of people and any credit limit from the request.

## Size the audience for free

Start with `count_people`. Use the same query for `search_people` later.
For example, to find sales leaders in Germany working for US SaaS companies,
use this count query.

```json
{
  "filter": {
    "country": { "in": ["DE"] },
    "department": { "in": ["sales"] },
    "seniority": { "in": ["vp", "head", "director"] }
  },
  "company": {
    "filter": {
      "country": { "in": ["US"] },
      "categories": { "in": ["saas"] }
    }
  }
}
```

- Use `filter.domain.in` for known current employers. Use `filter.pastExperience`
  for former roles. Person and employer locations are separate. State and city
  take integer IDs, so use known IDs or ask for them. A semantic city name can
  broaden the search to the whole country.
- Prefer explicit filters for precise criteria. For a broader description
  use `semantic.query` and inspect the returned
  `interpretation`. Correct unwanted inferences before paying. For employers
  similar to given domains use `company.lookalike.domains`. Complex company
  criteria such as lookalike, technology or workforce filters restrict the
  people search to the best 1,000 matching companies.
- Report `count` as accessible matches and `total` as matches before plan
  limits. Stop for a sizing-only request or zero accessible matches. If the
  user gave no list size or spending limit, propose a small page and its cost.

## Retrieve a bounded shortlist

Call `search_people` with the counted query and an explicit `pageSize` from
1 to 100 within the requested size and budget. Each person costs 2 credits
and an empty search costs 2. Omit expansions by default. The company expansion
can charge for multiple current and former employers per person.

Use `experiences[].isMatched` and `isCurrent` to identify the relevant job.
Show the name, role, employer domain, location, profile link and evidence of
fit when available. Deduplicate by person ID. For additional authorized pages,
pass `nextCursor` as `cursor` with the same query. Stop at the requested limit,
the budget or the end of the results. Track actual costs via `creditInfo.cost`.

Only if work emails were requested, use `enrich_person_email` for selected
person IDs with the matching employer domain. Allow up to 10 more credits per
person. Report only returned addresses with status `found`. Keep `pending`
separate from `not-found` and `unavailable`, and avoid repeated polling.
