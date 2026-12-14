---
name: find-similar-companies
description: Find companies similar to known customers, competitors or peers with CompanyEnrich. Use seed domains and optional filters to build a ranked account shortlist and explain why each company fits.
---

# Find similar companies

Use the connected CompanyEnrich tools. Identify the reference companies,
required filters, desired list size and any credit limit.

## Check the candidate pool for free

Use 1 to 10 distinct company domains in `lookalike.domains`. Strip URL paths
and schemes. Clarify ambiguous names instead of guessing domains. Multiple
seeds describe a combined profile, so split unrelated groups into separate
queries and share the budget across them.

Call `count_companies` first. For example, to find US peers of Stripe,
use this query.

```json
{
  "lookalike": { "domains": ["stripe.com"] },
  "filter": { "country": { "in": ["US"] } }
}
```

The search excludes resolved seeds. Use `filter.domain.notIn` to exclude
other accounts such as existing customers. Keep explicit constraints in
`filter` and omit `semantic`, which is incompatible with `lookalike`.

Report `count` as accessible candidates and `total` as the candidate pool
before plan limits. Similarity search covers a limited set of neighbors,
so these counts cannot establish market size. Stop for a count-only request,
zero accessible matches or an unresolved query.

## Retrieve and explain the shortlist

Call `search_companies` with the counted query and an explicit `pageSize`
from 1 to 100. Allow 5 credits per company, plus 1 per expansion per company.
An empty search costs 5. With 25 credits, request at most five unexpanded
results. If no size or budget was given, propose a small page and its cost.

Preserve the order of `items`. If available, match `scores` by company ID.
Scores are ranking signals, never probabilities of fit. For each company,
show its domain and concrete evidence from its description, industry or
other returned fields. Flag uncertain matches. Similarity alone cannot
establish that two companies compete.

Deduplicate by company ID across searches. For more results, pass
`nextCursor` as `cursor` with the same query within 24 hours. Cap each
page at the remaining list size and what the remaining credits can buy.
Stop at the requested size, credit limit or end of results. Sum
`creditInfo.cost` across all calls.
