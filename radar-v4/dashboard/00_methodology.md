# Token Radar — methodology

Every number on this page is computed from the frozen snapshot of 2026-11-14
(758 protocols, 40 on the watchlist) by `lib/model.ts`. Nothing is hardcoded
from another entry, and no data after 14 November enters any coefficient.

## The model

`impliedValue() = launchValue() × launchOdds()`.

`launchValue()` is the two-stage fit `valueFit()`: log10(value) = 3.9578
(±0.92) + 0.3940 (±0.12) × log10(TVL) − 1.994 (±1.87) × log10(1 + 0.03 ×
min(chains−1, 5)), fitted on the 92 protocols whose token already trades.
Only the size curve and the chains term survived the selection gate; family,
category, growth, age and the control probe all leave both blind tests
unchanged or worse (see the ablation tables in the Methodology tab).

`launchOdds()` is the logit `oddsFit()`: logit = −4.299 + 0.759 × years +
3.301 × undated + 0.149 × ln(TVL) − 4.522 × market-relative growth + 3.011 ×
kinship, fitted on 442 peers. Standard errors are bootstrap (200 refits, seed
20261125): intercept ±1.49, years ±0.12, undated ±0.58, ln TVL ±0.09, growth
±1.67, kinship ±0.49. Sign-holds (100 refits): 100%, 100%, 95%, 100%, 100%.

Market-relative growth is the protocol's 7-day TVL change minus the market
median (−8.23%), clamped to ±25%. Kinship is 1 when another protocol sharing
the first word of this name already records a token, self excluded. Age is
years since DefiLlama first listed the protocol; undated protocols score
years = 0 and undated = 1. The odds are the peers' record, not a forecast:
0–1y 31% (36/116), 1–2y 39% (48/124), 2–3y 63% (40/64), 3+y 86% (68/79),
undated 88% (52/59) of peers at each age already record a token.

## Tested out of sample

Value, median miss: leave-one-out ×3.02, walk-forward ×2.04 (cutoff
2024-07-15, 35 train / 35 test), 5-fold ×3.36. Flat baseline (predict the
training median mcap): ×3.42 / ×2.81. Odds, Brier: leave-one-out 0.155
(accuracy 0.79), walk-forward 0.220 (0.67; 118 train / 324 test), 5-fold 0.154
(0.78). Constant baselines: 0.247 (leave-one-out) and 0.360 (walk-forward,
intercept-only). Range factors from the leave-one-out ratios: P10 0.091, P25
0.379, P75 4.106, P90 9.781. Coverage of the stated 50% / 80% bands:
leave-one-out 50% / 80%, walk-forward 57% / 63%, 5-fold 47% / 80%. The
walk-forward coverage uses factors from the train fit's own residuals, the
stricter test; with the leave-one-out factors it would read 60% / 74%.

Nested validation (selection redone inside each split, so the test rows never
inform the terms): value walk-forward ×2.11 (selection on the 35-token train
picked no term), value 5-fold ×3.43; odds walk-forward 0.304 (selection on
the 118-peer train picked kinship + ln(1+years)), odds 5-fold 0.172. The
fixed rule wins all four comparisons. The odds walk-forward gap is honest:
the train split holds no undated peer and a 79.7% token rate, so the
re-selected model cannot learn the undated term and miscalibrates on the
test set (46.3% token rate, 59 undated rows).

## What was tried and rejected

The greedy selection (a term is kept only if it improves both blind tests)
picks years, kinship, years cap 1, raw growth and ln TVL for the odds, with
walk-forward Brier 0.188 — but leave-one-out 0.171, worse than the final
model's 0.155, so it is not adopted. The dated-only odds variant (381 dated
peers, category share included) wins the walk-forward (0.208 vs 0.220) but
loses leave-one-out (0.159 vs 0.155), so it is not adopted either. Category
share on all 442 peers fails the walk-forward on both data vintages and is
not added back. The value model keeps its chains term despite an 86%
sign-hold (below the 90% gate) because dropping it breaks both blind tests
(×3.27 / ×2.11). The odds walk-forward target of 0.200 was not reached.

## Farm plans and verdicts

Plan size = min(ticket, max($1,000, min($20,000, 0.02% of TVL))). Expected
airdrop = drop share × implied value × plan / TVL. Gas = 6 transactions at
the primary chain's cost (Ethereum $0.10, BSC $0.03, Solana $0.01, Base
$0.02, Arbitrum $0.03, Polygon $0.02, Optimism $0.02, Avalanche $0.05, Tron
$0.03, other $0.03). Hold = 30 + min(age, 1095) / 1095 × 30 days; undated
protocols are assumed 365 days old for the hold. Active work is 1.1 hours.
Verdicts on the P25 case net of gas and of the T-bill opportunity cost: FARM
at ≥$14/hour, WATCH at $5–14, MARGINAL at $0–5, SKIP below $0. At the $5,000
default ticket and 0% T-bills: 11 FARM, 58 WATCH, 128 MARGINAL, 1 SKIP.
Rank 1 is Polymarket International ($18,217,136 implied, 89% odds); rank 2 is
Steakhouse Financial ($16,195,968, 45%). Total implied value $617.4M.

## Honest limits

The chains term is not stable: its coefficient is −1.994 on the frozen
snapshot but 0.000 on a fresh 28 November refit of the same rule. Kinship
rests on 7 ranked rows. The T-bill default is 0%: at 4%, only 10 of 198 rows
still beat doing nothing on the P25 case and none reaches the $14/hour FARM
bar, so the FARM tier would be empty. A protocol "records no token" when its
DefiLlama record carries none; that is not proof it has none. The implied
value is the model's claim, never a promise, and no airdrop is guaranteed.
