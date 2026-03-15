# 🎯 BitBet

**Peer-to-peer bet arbitration agent — powered by OpenClaw, x402, ERC-8004, and GOAT Network.**

> Your word. On-chain. Paid instantly.

---

## What is BitBet?

BitBet is an autonomous AI agent that lets two people make a bet on anything publicly verifiable — cricket scores, crypto prices, weather, news — and trustlessly holds their stakes, calls the result, and pays the winner.

No platform. No trust required. Settled on Bitcoin L2.

```
UserA: "bet $5 India wins the T20 tonight vs @UserB"

→ Agent creates bet, sends payment links to both parties
→ Both pay USDC on GOAT Network via MetaMask
→ At deadline, agent web searches the result
→ LLM judges the outcome
→ Winner paid automatically via USDC transfer
→ Result recorded permanently on ERC-8004
```

---

## Stack

| Layer | Technology | Role |
|---|---|---|
| Agent Runtime | OpenClaw | Telegram bot, natural language parsing, web search, script execution |
| Payment Rail | x402 on GOAT Testnet 3 | Escrow stakes in, payout to winner |
| Identity + Trust | ERC-8004 (Agent #236) | On-chain agent identity + arbitration reputation |
| Settlement Chain | GOAT Network (Bitcoin L2) | All transactions settle here — permanent, credible |
| Interface | Telegram | Users create and monitor bets via natural language |
| Pay Page | Express + ethers.js | Browser-based MetaMask payment page |

---

## How It Works

### 1. Create a Bet (Telegram)
```
"bet $5 India wins the T20 tonight vs @teammate"
```
The OpenClaw agent parses the message, creates a bet in `bets.json`, and posts payment links for both parties.

### 2. Both Parties Stake (Browser)
Each user clicks their payment link, opens a MetaMask-enabled page, and pays USDC on GOAT Testnet 3. The Express server verifies the on-chain transaction and updates the bet status to `LIVE`.

### 3. Auto-Resolution (At Deadline)
The `deadline_watcher.js` background process detects the expired bet and notifies the group via Telegram. OpenClaw uses its built-in web search tool to find the result, LLM judges the outcome, and `resolve_bet.js` fires the payout.

### 4. Payout + Reputation
Winner receives `stake × 2 × 0.98` USDC (2% agent fee). The resolution is written to ERC-8004 Reputation Registry on GOAT Network — permanently recording the agent's arbitration history.

---

## Resolution Types

**Auto-resolve** (web search) — result findable on the internet:
- Sports: `"India wins the T20 tonight"`, `"Raptors beat the Lakers"`
- Weather: `"It rains in Mumbai tomorrow"`
- Prices: `"Bitcoin above $80k today"`
- News: `"Apple announces new iPhone this week"`

**Manual resolve** (both parties confirm) — result NOT findable online:
- Personal: `"I finish the landing page by Friday"`
- Physical: `"I can do 50 pushups in a row"`
- Private: `"Restaurant bill over $100"`

---

## Architecture

```
TELEGRAM GROUP
  UserA types bet → OpenClaw parses → create_bet.js
                 ↓
  Payment links posted in group
                 ↓
BROWSER (pay page — port 3000)
  User connects MetaMask → pays USDC on GOAT
  POST /bet/:id/confirm/:party → confirm_stake.js
  bets.json updated → status = LIVE
  Telegram: "Bet is LIVE 🟢"
                 ↓
DEADLINE WATCHER (background)
  deadline_watcher.js — every 30s checks bets.json
  Expired bet → Telegram: "⏰ Resolving now..."
                 ↓
OPENCLAW (resolution)
  web_search → LLM judges → resolve_bet.js
  payout.js → USDC transfer on GOAT Network
  erc8004_write.js → reputation record
  Telegram: "✅ Resolved. Winner paid."
```

---

## Project Structure

```
goat-agent-demo/src/
  server.js           — Express server (port 3000)
                        Routes: /pay/:betId/:party
                                /bet/:betId/confirm/:party
                                /bet/:betId/status
                                /bet/create
  config.js           — Environment config
  x402.js             — x402 payment middleware
  agent-identity.js   — ERC-8004 identity management

~/.openclaw/workspace/skills/bitbet/
  SKILL.md            — OpenClaw skill (workflows, triggers)
  bets.json           — Live bet state (v1 — moves to contract in v2)
  scripts/
    create_bet.js     — Create bet + generate payment URLs
    confirm_stake.js  — Mark party as staked
    resolve_bet.js    — Finalize bet after result determined
    payout.js         — USDC transfer to winner on GOAT
    erc8004_write.js  — Write reputation record on-chain
    deadline_watcher.js — Background deadline monitor
```

---

## Setup

### Prerequisites
- Node.js 18+
- OpenClaw installed and running
- MetaMask with GOAT Testnet 3 configured
- GOAT Testnet 3 USDC (from faucet)

### GOAT Network Config
```
Chain ID:   48816
RPC:        https://rpc.testnet3.goat.network
Explorer:   https://explorer.testnet3.goat.network
USDC:       0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1
BTC Faucet: https://bridge.testnet3.goat.network/faucet
```

### ERC-8004 Contracts
```
Identity Registry:    0x556089008Fc0a60cD09390Eca93477ca254A5522
Reputation Registry:  0x8004BAa17C55a88189AE136b182e5fdA19dE9b63
BitBet Agent ID:      236
Agent Wallet:         0xe63CD6628CB18914E945D91d51Db3f831D50FD25
```

### Environment Variables
```bash
# x402 (from GOATBot in GOAT Builder Telegram)
GOATX402_API_URL=https://api.x402.goat.network
GOATX402_API_KEY=
GOATX402_API_SECRET=
GOATX402_MERCHANT_ID=bit_bet

# Agent wallet
AGENT_WALLET_ADDRESS=0xe63CD6628CB18914E945D91d51Db3f831D50FD25
AGENT_WALLET_PRIVATE_KEY=
AGENT_PRIVATE_KEY=

# ERC-8004
AGENT_ID=236
ERC8004_IDENTITY_REGISTRY=0x556089008Fc0a60cD09390Eca93477ca254A5522
ERC8004_REPUTATION_REGISTRY=0x8004BAa17C55a88189AE136b182e5fdA19dE9b63

# GOAT Network
GOAT_RPC=https://rpc.testnet3.goat.network
USDC_CONTRACT=0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1

# BitBet
WEBHOOK_TOKEN=
PUBLIC_URL=http://<your-server-ip>:3000
TELEGRAM_BOT_TOKEN=
TELEGRAM_GROUP_ID=
```

### Run

```bash
# Start Express server
cd goat-agent-demo && npm start

# Start deadline watcher (separate terminal)
node ~/.openclaw/workspace/skills/bitbet/scripts/deadline_watcher.js

# OpenClaw handles Telegram automatically
```

---

## Demo Flow (3 minutes)

```
[0:00] "Two people. One claim. Agent holds the money.
        No platform. No trust. Settled on Bitcoin."

[0:20] Type in Telegram:
       "bet $5 India wins the T20 tonight vs @teammate"
       → Agent creates bet, posts 2 payment links

[0:50] Both click links → connect GOAT wallets → pay USDC
       → Agent: "Bet is LIVE 🟢 — $10 in escrow"

[1:30] "resolve bet #001"
       → Agent web searches match result
       → LLM judges → payout fires
       → Agent: "India won. @you wins $9.80. Txn: 0x..."

[2:10] Show GOAT explorer — stake + payout txns
       Show ERC-8004 — reputation updated
       "Permanent. On Bitcoin."

[2:40] "Same agent. Cricket. Prices. Any public fact.
        Your word. On-chain. Paid instantly."
```

---

## Hackathon

Built for **OpenClaw × GOAT Network Hackathon**, March 2026.

Track: **GOAT Network — Agent-Native Payments**

---

## v2 Roadmap

- Move agent execution into a TEE (Trusted Execution Environment) — cryptographic proof that the agent ran the correct resolution logic without tampering. The resolution becomes verifiable, not just trusted.
- ZK or TEE attestation written to ERC-8004 Validation Registry — anyone can verify the agent's resolution was honest without trusting the operator
- Multi-party bets (pools, not just 1v1)