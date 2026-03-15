# 🐐 GOAT Transcription Agent

> Pay-per-use AI agent with **ERC-8004 on-chain identity** + **x402 payments** on GOAT Network.

Built at a hackathon. Ships in 10 minutes.

---

## What This Is

A working AI agent that:
- Has a **verified on-chain identity** (ERC-8004, GOAT Network)
- Charges **per API call** using x402 (HTTP 402 payment protocol)
- Transcribes audio files for **0.1 USDC** per request
- No accounts. No API keys for users. Just pay and go.

```
User sends audio
  → Agent returns 402 + order details
  → User pays 0.1 USDC on-chain
  → User retries with X-Order-ID header
  → Agent returns transcript
  → Trust loop: user can post feedback to ERC-8004 Reputation Registry
```

---

## Quick Start

### 1. Get credentials (from GOATBot 🐐)

Tell the onboarding bot what you're building. You'll receive:
```bash
GOATX402_API_URL=https://x402-api-lx58aabp0r.testnet3.goat.network
GOATX402_MERCHANT_ID=your_id
GOATX402_API_KEY=your_key
GOATX402_API_SECRET=your_secret
```

### 2. Create an agent wallet

```bash
node -e "
const {ethers} = require('ethers');
const w = ethers.Wallet.createRandom();
console.log('Address:', w.address);
console.log('PrivKey:', w.privateKey);
"
```

Get BTC for gas (GOAT is a Bitcoin L2):
👉 https://bridge.testnet3.goat.network/faucet

### 3. Set up .env

```bash
cp .env.example .env
# Fill in your credentials + wallet
```

### 4. Install & run

```bash
npm install
npm start
```

### 5. Register on-chain identity (ERC-8004)

```bash
npm run register-agent
# → outputs: AGENT_ID=42
# Add to .env: AGENT_ID=42
```

---

## API

### `GET /`
Agent card — identity, services, pricing.

### `GET /identity`  
ERC-8004 on-chain identity details.

### `POST /echo` — **0.01 USDC**
Cheapest demo. Send `{"text": "hello"}`, get it echoed back.

### `POST /transcribe` — **0.1 USDC**
Send an audio file, get a transcript.

---

## Payment Flow

Every endpoint follows the same x402 pattern:

**Step 1 — Request without payment:**
```bash
curl -X POST http://localhost:3000/echo \
  -H "Content-Type: application/json" \
  -H "X-From-Address: 0xYourWallet" \
  -d '{"text": "hello"}'
```
```json
{
  "error": "Payment required",
  "orderId": "abc-123",
  "payToAddress": "0x8D5403...",
  "amountWei": "10000",
  "instructions": "Pay 0.01 USDC to 0x8D5403... then retry with X-Order-ID: abc-123"
}
```

**Step 2 — Pay on-chain:**
```bash
cast send 0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1 \
  "transfer(address,uint256)" 0x8D5403... 10000 \
  --private-key $PK \
  --rpc-url https://rpc.testnet3.goat.network \
  --priority-gas-price 130000 --gas-price 1000000
```

**Step 3 — Retry with payment:**
```bash
curl -X POST http://localhost:3000/echo \
  -H "Content-Type: application/json" \
  -H "X-Order-ID: abc-123" \
  -d '{"text": "hello"}'
```
```json
{
  "echo": "hello",
  "payment": { "orderId": "abc-123", "txHash": "0x..." }
}
```

---

## ERC-8004 + x402: The Stack

```
ERC-8004 Identity Registry   →  Who is this agent?
  agentId, owner, agentURI      Discoverable, portable, on-chain

x402 Payments                →  How does it pay / get paid?
  HTTP 402, USDC, GOAT L2       Frictionless, no accounts

Reputation Registry          →  Should I trust it?
  feedback + proofOfPayment     Economic reputation, hard to fake
```

---

## Chain Info

| | |
|---|---|
| Chain | GOAT Testnet3 |
| Chain ID | 48816 |
| RPC | https://rpc.testnet3.goat.network |
| Explorer | https://explorer.testnet3.goat.network |
| USDC | `0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1` |
| USDT | `0xdce0af57e8f2ce957b3838cd2a2f3f3677965dd3` |
| Identity Registry | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` |
| Reputation Registry | `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` |

---

Built on [GOAT Network](https://goat.network) — the Bitcoin L2 for the Agent Economy. 🐐
