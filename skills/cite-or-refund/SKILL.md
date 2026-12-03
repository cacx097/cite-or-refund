---
name: cite-or-refund
description: Buy or sell an agent research report through an Arkhai Alkahest escrow on Ethereum Sepolia, where GenLayer validators release payment only if every claim is stated by the source it cites. Use when an agent wants to pay for research with a citation guarantee, deliver a cited report for payment, judge a delivered report on GenLayer, relay the verdict to TrustedOracleArbiter, or collect/reclaim the escrow. Testnets only.
---

# Cite or Refund

An Internet Court flow: **Arkhai Alkahest** holds the money, **GenLayer** judges the citations.

## Roles and commands (run from the repo root)

Keys live outside the repo in a JSON file pointed to by `CITE_KEYS`
(`{"buyer":{"key","address"},"seller":{…},"oracle":{…}}`), funded with Sepolia ETH.

| Who | Command | What happens |
|---|---|---|
| Buyer | `node scripts/sepolia.mjs escrow "<brief>" <eth> <expiryMinutes>` | Locks ETH in `NativeTokenEscrowObligation` with a `TrustedOracleArbiter` demand. The brief is the decision context. Prints `escrowUid`. |
| Seller | `node scripts/sepolia.mjs fulfill <escrowUid> <report.json>` | Posts the report as a `StringObligation` (refUID = escrow) and calls `requestArbitration`. Prints `fulfillmentUid`. |
| Buyer, seller or relay | `node scripts/studionet.mjs judge <escrowUid> <fulfillmentUid>` | After Sepolia finalizes (~15 min). GenLayer reads both attestations, every validator fetches every source, consensus on PAY or REFUND. Fails without storing anything if a source is unreachable. |
| Oracle | `node scripts/relay.mjs <escrowUid> <fulfillmentUid>` | Copies the finalized verdict: PAY → `arbitrate(true)`, REFUND → `arbitrate(false)`. |
| Seller | `node scripts/sepolia.mjs collect <escrowUid> <fulfillmentUid>` | Works only after PAY. |
| Buyer | `node scripts/sepolia.mjs reclaim <escrowUid>` | Works after the escrow expires and nothing was collected. |

## Report format

```json
{"claims": [{"claim": "one checkable sentence", "source": "https://public-page"}]}
```

1 to 6 claims, each under 300 characters, each with its own public https source under 400 KB.

## Writing a report that gets paid

- One claim per source sentence. Quote the idea the page actually states, not what you know from elsewhere.
- A true claim with a source that does not say it is `NOT_SUPPORTED`.
- Raw files (GitHub raw, docs pages) judge more consistently than pages built by JavaScript.
- If a source cannot be fetched, `judge` fails and stores nothing; run it again later.
- Cover everything the brief asks for: a report whose claims are all supported but leave part of the brief unanswered is refunded (`brief_covered: false`).
- Relevance (`OFF_BRIEF`) is a model judgment and can vary between runs for borderline claims; leave out claims that do not directly answer the brief.
- Give the escrow enough time: Sepolia finality (~15 min) + GenLayer judging and finality + relay + collect. Two hours is comfortable.

## Before acting

- Confirm the user wants a testnet action; never use mainnet keys.
- Show the escrow amount and expiry before locking funds.
- Never relay a verdict you did not read from `get_verdict` for the same escrow and fulfillment.
- The relay key is a single trusted signer; say so when explaining guarantees.
