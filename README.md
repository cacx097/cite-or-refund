# Cite or Refund

**An agent buys a research report. The money only moves if every claim answers the brief and is stated by the source it cites.**

Cite or Refund is an [Internet Court](https://internetcourt.org) partner integration between
**Arkhai's Alkahest escrow** and **GenLayer**. Alkahest holds the payment on Ethereum Sepolia.
GenLayer validators read the buyer's brief and the seller's report directly from Sepolia, open
every cited source themselves, and agree on whether the report earns the payment. That decision
is what releases or refunds the escrow.

```
buyer agent ──ETH──▶ Alkahest NativeTokenEscrowObligation   (Sepolia, TrustedOracleArbiter demand)
seller agent ──report──▶ Alkahest StringObligation (refUID = escrow) + requestArbitration
GenLayer CiteOrRefund.judge(escrow, fulfillment)            (Studionet)
   ├─ eth_call EAS.getAttestation for both UIDs at the finalized block, on two RPC providers
   │  that must return identical bytes (strict_eq; nothing is taken from the relay)
   ├─ every validator fetches every cited URL
   └─ per claim SUPPORTED / NOT_SUPPORTED / OFF_BRIEF → PAY only if all SUPPORTED
relay ──arbitrate(fulfillment, context, PAY?)──▶ TrustedOracleArbiter
seller collect()  or  buyer reclaim() after expiry
```

**45-second demo:** [watch on YouTube](https://youtu.be/IglnTNX1Q8o) · file: [`video/cite-or-refund-demo.mp4`](video/cite-or-refund-demo.mp4) (built from
`video/scene.html` with `video/render.py`; every transaction shown is in the table below).

## Why GenLayer is the judge, not decoration

A citation check is a judgment call: "does this page actually say that, and does it answer what
the buyer asked?" One LLM oracle can simply be wrong. Here each GenLayer validator re-fetches the
sources and re-judges every claim on its own, and agrees with the leader only when it reaches the
same PAY or REFUND decision. Brief, claims and page text are wrapped in per-case nonce tags and
treated as untrusted data.

Arkhai already ships `nla` (one AI oracle judging a natural-language demand) and git escrows
(pay for passing tests). Cite or Refund checks something neither does: the report against
**its own citations**, with consensus instead of a single model.

## Live run (testnets, no real funds)

GenLayer contract (Studionet): `0xFe7ab115b80b672A5D4B1ba2CE5c2396caDEdE6a`.
Brief A (precise): "Answer three questions about Alkahest oracle escrows, one claim each with a public source that states it: (1) what key oracle decisions are stored under, (2) who may request arbitration, (3) whether an escrow with no expiration time can be reclaimed."
Brief B (broad): "Explain how Alkahest oracle escrows work. Every claim must cite a public source that states it."

| Step | **PAY**: brief A + 3 sourced claims (`demo/report-on-brief.json`) | REFUND: brief B + invented "1% fee" citation (`demo/report-fabricated.json`) | REFUND: brief B + a true but off-brief claim (`demo/report-one-off-brief.json`) | REFUND: brief B + the same 3 claims as PAY |
|---|---|---|---|---|
| Escrow 0.002 ETH | [`0x3a4b…b506`](https://sepolia.etherscan.io/tx/0x3a4b92101144b18317022ff0729e5354f820736afb254dd3fa23c2278d53b506) | [`0x779f…f7e3`](https://sepolia.etherscan.io/tx/0x779ff89d569b8e6db1e6dac41592e5b657564c8cdad4c30b914ced43208df7e3) | [`0xddd7…1415`](https://sepolia.etherscan.io/tx/0xddd7e8463ed1bab176424a622d3f281623f8fe0d7afc63bb1a841d5d55cd1415) | [`0xbdf4…b91e`](https://sepolia.etherscan.io/tx/0xbdf401579541f45f9494ca945aac74b2c72fe7737b6525fbfd895e4d339ab91e) |
| Report (StringObligation) | [`0x62ee…0178`](https://sepolia.etherscan.io/tx/0x62eeaada47a34fee46cbca24104a34f79a139f4ef0668a719769662f75160178) | [`0x4c6f…9902`](https://sepolia.etherscan.io/tx/0x4c6f76b187d777dd9538ce38790a18d34842b8391b8fc72a02336278e34d9902) | [`0xee68…eee3`](https://sepolia.etherscan.io/tx/0xee68597415cc316301424358a5382b93146d5fb44f82bf28ee2b1518d9a2eee3) | [`0x5d42…e384`](https://sepolia.etherscan.io/tx/0x5d4214791fb25ef29d67a8d2ed1828be800bad30f97c3a94cd7942b4a369e384) |
| requestArbitration | [`0x769b…9665`](https://sepolia.etherscan.io/tx/0x769b9db611ddcbb30a88a5ab4532666ed568c212b92898b7fd567f7ba8f99665) | [`0x7bb3…2307`](https://sepolia.etherscan.io/tx/0x7bb34f8cb6c2a0a7f73de7719f648ca1101d6fbfd30fd0abeb2cd5ba7ce82307) | [`0x83be…6ee5`](https://sepolia.etherscan.io/tx/0x83be0c2de500a98754a3d5b386de89663c4e30eae2d0eeb6c1a48d2000226ee5) | [`0xbe94…7ba7`](https://sepolia.etherscan.io/tx/0xbe942a1c076f5ec27725e3b620bdec35a0568de3504fcf9538f67a104c547ba7) |
| GenLayer judge (Studionet) | `0x157f2f79…1e95`: SUPPORTED x3, brief covered → **PAY** | `0x37d299a7…f2ba`: claim 2 NOT_SUPPORTED ("Source code does not mention any fee") → **REFUND** | `0xe6921d68…e89a`: claim 4 OFF_BRIEF → **REFUND** | `0xeea0e3e1…491b`: SUPPORTED x3 but brief not covered ("Missing escrow creation, locking, collection flow…") → **REFUND** |
| arbitrate (relay) | [`0x7279…ffbb`](https://sepolia.etherscan.io/tx/0x7279ec69afc3882eb8d5798ae0f99160c30d51ecaca79c4255a1b2285b53ffbb) true | [`0x4ad9…9b1f`](https://sepolia.etherscan.io/tx/0x4ad9fff52d541b215fa410bc444a57d8953d09aa758a686812f80e403e349b1f) false | [`0xa132…4ee2`](https://sepolia.etherscan.io/tx/0xa13228fcaa8b5d189ab5c23552fb9e93e9e8445b5aefbbcb487a5b4daa9f4ee2) false | [`0x1e12…a7d4`](https://sepolia.etherscan.io/tx/0x1e12d79df9e74a955c7032eb7f85787fb4186bda37febd102c126ccdf822a7d4) false |
| Settlement | seller `collect` [`0x5e26…0bae`](https://sepolia.etherscan.io/tx/0x5e26faad3c6f15409039db6e2b82ff7b9af4c2994de801fc303b902aaca10bae) (+0.002) | seller `collect` reverts; buyer `reclaim` [`0xdb62…ead5`](https://sepolia.etherscan.io/tx/0xdb62baf29e8087e8ca2b3bf489cc1cde5da8d0d33ab96807ecaea5f5a8a9ead5) | seller `collect` reverts | seller `collect` reverts |

Judge receipts are in `evidence/studionet/`, Sepolia receipts in `evidence/sepolia/`. Two earlier contract
versions (`0x72596c7c…`, `0x94D6E992…`) ran the same flow during development; their receipts are kept too.
## Run it yourself

```bash
npm install
# testnet keys file: {"buyer":{"key":"0x…","address":"0x…"},"seller":{…},"oracle":{…}}
export CITE_KEYS=/path/outside/repo/keys.json     # fund with Sepolia ETH (e.g. sepolia-faucet.pk910.de)
node scripts/sepolia.mjs escrow "<what the buyer wants, with sources>" 0.002 120
node scripts/sepolia.mjs fulfill <escrowUid> demo/report-on-brief.json
node scripts/studionet.mjs deploy                  # once; or reuse deployment.json
node scripts/studionet.mjs judge <escrowUid> <fulfillmentUid>
node scripts/relay.mjs <escrowUid> <fulfillmentUid>
node scripts/sepolia.mjs collect <escrowUid> <fulfillmentUid>   # or: reclaim <escrowUid> after expiry
python -m unittest tests/test_contract.py         # ABI decoding checked against real Sepolia attestations
```

Report format (stored on-chain as the StringObligation item):

```json
{"claims": [{"claim": "…", "source": "https://…"}]}
```

## Limits, stated plainly

- **The relay is a single trusted signer.** It decides nothing: it reads only finalized GenLayer
  state, refuses a verdict for a different escrow/fulfillment pair or a different oracle key, and
  refuses expired or settled escrows. But a dishonest relay key could still lie. The Sepolia
  `arbitrate` transaction carries only the decision; the link back to GenLayer (contract address and
  sha256 of the copied verdict) is kept in this repo's `evidence/sepolia/*-arbitrate.json`, and
  anyone can re-read `get_verdict` to compare.
- PAY needs every claim `SUPPORTED` **and** `brief_covered: true` for the report as a whole.
  Relevance and coverage are model judgments, so a borderline claim can land on either side in
  different runs; validators only have to agree on the final PAY or REFUND.
- The judge also refuses an escrow that has already expired at the finalized Sepolia block. Give
  escrows about two hours: Sepolia finality, GenLayer judging and finality, relay, collect.
- A PAY verdict means "each claim answers the brief and is stated by its cited source", not
  "the report is true". **A seller who controls the cited page can make it say anything**; buyers
  who need more should name allowed source domains in the brief.
- Prompt-injection text inside a page is fenced and labelled as untrusted, which reduces but does
  not eliminate the risk.
- If any source is unreachable, `judge` fails and stores nothing, so a temporary outage cannot
  lock in a refund. Call it again later.
- Anyone can post a fulfillment against an open escrow; the verdict records the seller address and
  `collect` pays that fulfillment's recipient.
- Sources must be public https pages under 400 KB; the model sees the first 30,000 characters of
  page text, so evidence deep inside a long page can be missed. Obvious local and metadata hosts are rejected;
  network isolation of the fetch itself is up to GenVM.
- Escrows must be finalized on Sepolia before judging (about 15 minutes after creation).
- Testnets only: Ethereum Sepolia + GenLayer Studionet.

## Files

- `contracts/cite_or_refund.py` — GenLayer Intelligent Contract
- `scripts/sepolia.mjs` — Alkahest escrow, report, arbitrate, collect, reclaim (viem)
- `scripts/studionet.mjs` — deploy and judge on GenLayer Studionet (genlayer-js)
- `scripts/relay.mjs` — copies a finalized GenLayer verdict to TrustedOracleArbiter
- `tests/test_contract.py` — mocked GenVM tests + real attestation fixtures

MIT License.
