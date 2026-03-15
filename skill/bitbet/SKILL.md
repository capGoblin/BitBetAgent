---
name: bitbet
version: 1.0.0
description: >
  Use this skill when a user wants to create a bet, join a bet, check bet status,
  or when a bet deadline arrives and needs resolution.
  Handles peer-to-peer bets with x402 escrow on GOAT Network and ERC-8004 reputation tracking.
triggers:
  - bet
  - wager
  - I bet
  - stake
  - join bet
  - resolve bet
tools:
  - web_search
  - shell
  - read_file
  - write_file
metadata:
  openclaw:
    emoji: "🎯"
  requires:
    bins:
      - node
    env:
      - GOAT_RPC
      - USDC_CONTRACT
      - AGENT_WALLET_ADDRESS
      - AGENT_WALLET_PRIVATE_KEY
      - AGENT_ID
      - ERC8004_REPUTATION_REGISTRY
      - WEBHOOK_TOKEN
      - PUBLIC_URL
---

# BitBet Skill

## Purpose

Manage peer-to-peer bets with x402 escrow on GOAT Network. Each bet has: a claim, two parties, a stake amount, a deadline, and a resolution.

## Bet Object (stored in ~/.openclaw/workspace/skills/bitbet/bets.json)

```json
{
  "bet_id": "string",
  "claim": "string",
  "userA_telegram": "string",
  "userA_wallet": "string",
  "userB_telegram": "string",
  "userB_wallet": "string",
  "stake_usdc": "number",
  "deadline": "ISO8601 string",
  "status": "PENDING_STAKES | LIVE | RESOLVED | VOIDED",
  "userA_staked": "boolean",
  "userA_stake_txn": "string",
  "userB_staked": "boolean",
  "userB_stake_txn": "string",
  "winner": "userA | userB | null",
  "payout_txn": "string | null",
  "erc8004_txn": "string | null"
}
```

## Workflow 1 — Create Bet

Triggered when user says something like: "bet $5 India wins the match vs @username"

1. Parse the message to extract:
   - stake amount (USD)
   - claim (what is being bet on)
   - userB telegram handle
   - deadline (if not specified, ask. default: end of day)

2. Generate a unique bet_id: timestamp + random 4 chars

3. Run: `node {baseDir}/scripts/create_bet.js <claim> <userA_telegram> <userB_telegram> <stake_usdc> <deadline>`
   - Creates bet in bets.json with status PENDING_STAKES
   - Generates x402 payment URLs for both parties:
     UserA: {PUBLIC_URL}/pay/<bet_id>/userA
     UserB: {PUBLIC_URL}/pay/<bet_id>/userB
   - Returns: bet_id, userA_pay_url, userB_pay_url

4. Respond in Telegram:
```
Bet #<bet_id> created 🎯
Claim: <claim>
Stake: $<amount> each
Deadline: <deadline>
<@userA> → pay your stake: <userA_pay_url>
<@userB> → pay your stake: <userB_pay_url>
Both must stake before the bet goes live.
```

## Workflow 2 — UserB Joins via Telegram

Triggered when user says "/join <bet_id>" in the group.

1. Look up bet in bets.json by bet_id
2. Confirm bet exists and status is PENDING_STAKES
3. Respond with UserB's payment link:
```
Bet #<bet_id> — your payment link: <userB_pay_url>
Open in browser, connect your GOAT wallet, pay $<amount> USDC.
```

## Workflow 3 — Payment Confirmed (Webhook)

Triggered when OpenClaw receives a webhook POST to /hooks

The webhook payload will be:
```json
{
  "event": "payment_confirmed",
  "bet_id": "string",
  "party": "userA | userB",
  "wallet": "0x...",
  "txn_hash": "0x...",
  "amount_usdc": "number"
}
```

1. Run: `node {baseDir}/scripts/confirm_stake.js <bet_id> <party> <wallet> <txn_hash>`
   - Updates bet in bets.json: party.staked = true, party.wallet, party.stake_txn
   - Returns: both_staked (boolean)

2. If both_staked = true:
   - Update bet status to LIVE
   - Respond in Telegram group:
```
Bet #<bet_id> is LIVE 🟢
$<total> in escrow on GOAT Network.
Escrow: <txn_hash>
Result will be checked at <deadline>.
```

3. If only one staked:
   - Respond: "@<other_party> still needs to stake. Link: <their_pay_url>"

## Workflow 4 — Resolve Bet (Deadline Reached)

═══════════════════════════════════════════════════════════
RESOLUTION TYPE DECISION — READ THIS FIRST
═══════════════════════════════════════════════════════════

Before resolving any bet, determine if the result is findable on the public internet via web_search.

IF the result CAN be found via web_search → AUTO RESOLVE  
IF the result CANNOT be found via web_search → MANUAL RESOLVE

─────────────────────────────────────────
AUTO RESOLVE — use web_search tool
These results are publicly verifiable:
─────────────────────────────────────────
Sports results: "India wins the T20 tonight", "Raptors beat the Lakers"
Weather: "It rains in Chennai tomorrow"
Prices/markets: "Bitcoin hits $100k before April"
Public facts/news: "Elon Musk tweets about DOGE today"
Public rankings: "Virat Kohli scores a century this series"

─────────────────────────────────────────
MANUAL RESOLVE — ask both parties to confirm
These results are NOT findable online:
─────────────────────────────────────────
Personal bets: "I will finish by Friday" "You will reply within 1 hour"
Private real-world: "It rains at our picnic location" "Restaurant bill over $100"
Physical challenges: "I can do 50 pushups" "I can eat this pizza"
Subjective: "She will say yes" "Boss approves the project"

─────────────────────────────────────────
DETECTION RULE
─────────────────────────────────────────
When creating a bet, classify immediately with "resolution_type" field:
"auto" → sports, weather, prices, public facts, rankings
"manual" → personal tasks, physical challenges, subjective outcomes, private events

─────────────────────────────────────────
MANUAL RESOLUTION FLOW
─────────────────────────────────────────
When bet.resolution_type === "manual" OR web_search returns "insufficient data":

1. Post in Telegram:
"⏰ Bet #<bet_id> needs manual resolution.
Claim: <claim>
Both parties — reply with the result:
@userA type: /result <bet_id> YES or NO
@userB type: /result <bet_id> YES or NO
You have 30 minutes. If no response, bet is voided and stakes returned."

2. Wait for both responses (record in bets.json: userA_manual_vote, userB_manual_vote)

3. Resolution outcomes:
- Both say YES → userA wins (claim true)
- Both say NO → userB wins (claim false)
- They disagree → VOID bet, refund both
- No response in 30 min → VOID bet, refund both

──────────────────────────────────────────────────────────
TRIGGER: resolve bet #<bet_id> | OpenClaw heartbeat at deadline
──────────────────────────────────────────────────────────

1. Read bet from bets.json. Confirm status = LIVE.

2. Determine resolution type:
   - Check bet.resolution_type field
   - If missing, analyze claim: contains sports/weather/price keywords → auto; else → manual

3. If MANUAL → follow MANUAL RESOLUTION FLOW above

4. If AUTO → Use web_search tool:
   - Query: "<claim> result" OR "<claim> score" OR "<claim> outcome"
   - Example: "India vs Australia T20 match result today"
   - Use 2-3 searches if needed for confidence
   - Collect the evidence (source, headline, score/result)

5. Judge the result:
   - UserA bet YES on the claim. UserA wins if claim is TRUE.
   - UserB bet NO. UserB wins if claim is FALSE.
   - Based on web search results: is the claim TRUE or FALSE?
   - If insufficient data: mark as NEEDS_MANUAL and ask both parties.

6. Run: `node {baseDir}/scripts/resolve_bet.js <bet_id> <winner> <evidence_summary>`
   - Finalizes the bet, handles payout, and writes reputation.

7. Respond in Telegram:
```
Bet #<bet_id> RESOLVED ✅
Result: <evidence_summary>
Winner: @<winner_telegram>
Payout: $<amount> sent to winner
GOAT txn: <payout_txn>
ERC-8004 reputation updated: <erc8004_txn>
```

## Workflow 5 — Check Status

Triggered when user says "/status <bet_id>" or "what's the status of bet #<bet_id>"

1. Read bet from bets.json
2. Respond with current state, stakes, deadline, who has/hasn't paid

## Workflow 6 — Manual Result Submission (/result command)

Triggered when user says "/result <bet_id> YES|NO"

1. Verify bet exists and status