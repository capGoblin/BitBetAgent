/**
 * 🐐 GOAT Agent Demo — Pay-per-use AI on GOAT Network
 *
 * ERC-8004 identity + x402 payments
 *
 * Routes:
 *   GET  /                    → agent info (identity + pricing)
 *   GET  /identity            → ERC-8004 on-chain identity
 *   POST /transcribe          → pay 0.01 USDC → transcribe audio
 *   POST /echo                → pay 0.01 USDC → echo text (demo endpoint)
 *   GET  /payment/status/:id  → check order status
 */

import express from 'express'
import multer from 'multer'
import { readFileSync, existsSync } from 'fs'
import { execSync } from 'child_process'
import { config } from './config.js'
import { requirePayment, client } from './x402.js'
import { loadAgentIdentity } from './agent-identity.js'
import { transcribeAudio } from './transcribe.js'
import { JsonRpcProvider } from 'ethers'

const BETS_PATH = '/root/.openclaw/workspace/skills/bitbet/bets.json'
const SCRIPTS_PATH = '/root/.openclaw/workspace/skills/bitbet/scripts'

const app = express()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } })

app.use(express.json())

// ── Load agent identity on startup ───────────────────────────
let agentIdentity = {}
loadAgentIdentity().then(id => { agentIdentity = id })

// ── Root — agent card ─────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    agent: '🐐 GOAT Transcription Agent',
    description: 'Pay-per-use AI transcription powered by GOAT Network x402',
    identity: agentIdentity.registered ? {
      agentId:      agentIdentity.agentId,
      agentRegistry: agentIdentity.agentRegistry,
      name:         agentIdentity.registrationFile?.name,
    } : { registered: false, hint: 'Run: npm run register-agent' },
    services: [
      {
        endpoint: 'POST /transcribe',
        description: 'Transcribe an audio file (ogg, mp3, wav)',
        price: `${config.prices.transcribe / 1e6} USDC`,
        chain: `GOAT Testnet3 (${config.chainId})`,
        how: '1. POST without X-Order-ID → get 402 with order details\n2. Pay on-chain\n3. Retry with X-Order-ID header',
      },
      {
        endpoint: 'POST /echo',
        description: 'Echo back your text (cheapest demo endpoint)',
        price: `${config.prices.echo / 1e6} USDC`,
      },
    ],
    x402Support: true,
    network: {
      chainId:     config.chainId,
      token:       config.tokenSymbol,
      contract:    config.tokenContract,
      rpc:         config.rpcUrl,
    },
  })
})

// ── Identity — ERC-8004 ───────────────────────────────────────
app.get('/identity', async (req, res) => {
  const identity = await loadAgentIdentity()
  res.json(identity)
})

// ── Payment status ────────────────────────────────────────────
app.get('/payment/status/:orderId', async (req, res) => {
  try {
    const status = await client.getOrderStatus(req.params.orderId)
    res.json(status)
  } catch (err) {
    res.status(404).json({ error: err.message })
  }
})

// ── Echo — cheapest demo endpoint (0.01 USDC) ─────────────────
app.post('/echo',
  requirePayment(config.prices.echo),
  (req, res) => {
    const { text } = req.body
    res.json({
      echo:    text || '(no text provided)',
      payment: req.payment,
      agent:   agentIdentity.agentId ? `Agent #${agentIdentity.agentId}` : 'GOAT Agent',
    })
  }
)

// ── Transcribe — main paid endpoint (0.1 USDC) ────────────────
app.post('/transcribe',
  requirePayment(config.prices.transcribe),
  upload.single('audio'),
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No audio file provided. Send as multipart field: audio' })
    }

    console.log(`[transcribe] Processing ${req.file.size} bytes (${req.file.mimetype})`)

    try {
      const transcript = transcribeAudio(req.file.buffer, req.file.mimetype)
      console.log(`[transcribe] Result: "${transcript}"`)

      res.json({
        transcript,
        payment: req.payment,
        agent: agentIdentity.agentId ? `Agent #${agentIdentity.agentId}` : 'GOAT Agent',
        meta: {
          fileSize: req.file.size,
          mimetype: req.file.mimetype,
          paidAmountUsdc: config.prices.transcribe / 1e6,
        },
      })
    } catch (err) {
      console.error('[transcribe] Error:', err.message)
      res.status(500).json({ error: 'Transcription failed', details: err.message })
    }
  }
)
// ── BitBet Routes ───────────────────────────────────────────

// Route 1: Status
app.get('/bet/:betId/status', (req, res) => {
  if (!existsSync(BETS_PATH)) return res.status(404).json({ error: 'No bets found' })
  const bets = JSON.parse(readFileSync(BETS_PATH, 'utf8'))
  const bet = bets.find(b => b.bet_id === req.params.betId)
  if (!bet) return res.status(404).json({ error: 'Bet not found' })
  res.json(bet)
})

// Route 2: Create Bet
app.post('/bet/create', (req, res) => {
  const { claim, userA_telegram, userB_telegram, stake_usdc, deadline } = req.body
  try {
    const output = execSync(`node ${SCRIPTS_PATH}/create_bet.js "${claim}" "${userA_telegram}" "${userB_telegram}" "${stake_usdc}" "${deadline}"`, { encoding: 'utf8' })
    const jsonMatch = output.match(/\{[\s\S]*\}/)
    res.json(JSON.parse(jsonMatch ? jsonMatch[0] : output))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Route 3: Pay Page
app.get('/pay/:betId/:party', (req, res) => {
  const { betId, party } = req.params
  if (!existsSync(BETS_PATH)) return res.status(404).send('No bets found')
  const bets = JSON.parse(readFileSync(BETS_PATH, 'utf8'))
  const bet = bets.find(b => b.bet_id === betId)
  if (!bet) return res.status(404).send('Bet not found')

  const deadlineFormatted = new Date(bet.deadline).toLocaleString()

  res.send(`
<!DOCTYPE html>
<html>
<head>
  <title>BitBet — Pay Stake</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script src="https://cdnjs.cloudflare.com/ajax/libs/ethers/6.7.0/ethers.umd.min.js"></script>
  <style>
    body { font-family: sans-serif; max-width: 480px; margin: 40px auto; padding: 20px; background: #f9f9f9; color: #333; }
    .card { background: #fff; border: 1px solid #eee; border-radius: 12px; padding: 24px; margin-bottom: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); }
    h2 { text-align: center; margin-bottom: 30px; }
    p { margin: 10px 0; }
    button { background: #000; color: #fff; border: none; padding: 14px 24px; border-radius: 8px; font-size: 16px; cursor: pointer; width: 100%; transition: opacity 0.2s; }
    button:hover { opacity: 0.8; }
    button:disabled { background: #999; cursor: not-allowed; }
    .status { margin-top: 16px; font-size: 14px; color: #666; text-align: center; line-height: 1.5; }
    .success { color: #28a745; font-weight: bold; }
    .error { color: #dc3545; }
    a { color: #007bff; text-decoration: none; }
  </style>
</head>
<body>
  <h2>🎯 BitBet</h2>
  <div class="card">
    <p><strong>Claim:</strong> ${bet.claim}</p>
    <p><strong>Your stake:</strong> $${bet.stake_usdc} USDC</p>
    <p><strong>Deadline:</strong> ${deadlineFormatted}</p>
    <p><strong>Party:</strong> ${party === 'userA' ? 'YES (Proponent)' : 'NO (Opponent)'}</p>
  </div>
  <button id="payBtn" onclick="pay()">Connect Wallet & Pay $${bet.stake_usdc} USDC</button>
  <div class="status" id="status"></div>

  <script>
    const GOAT_CHAIN_ID = 48816
    const GOAT_RPC = 'https://rpc.testnet3.goat.network'
    const USDC_CONTRACT = '${config.usdcContract}'
    const AGENT_WALLET = '${config.agentWalletAddress}'
    const STAKE_AMOUNT = ${bet.stake_usdc * 1e6}
    const BET_ID = '${betId}'
    const PARTY = '${party}'

    async function pay() {
      const btn = document.getElementById('payBtn')
      const status = document.getElementById('status')
      btn.disabled = true

      try {
        status.textContent = 'Connecting wallet...'
        if (!window.ethereum) throw new Error('MetaMask or other wallet not found')
        const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' })
        const account = accounts[0]

        status.textContent = 'Switching to GOAT Network...'
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: '0xBEB0' }]
          })
        } catch (e) {
          if (e.code === 4902) {
            await window.ethereum.request({
              method: 'wallet_addEthereumChain',
              params: [{
                chainId: '0xBEB0',
                chainName: 'GOAT Network Testnet 3',
                rpcUrls: [GOAT_RPC],
                nativeCurrency: { name: 'BTC', symbol: 'BTC', decimals: 18 },
                blockExplorerUrls: ['https://explorer.testnet3.goat.network']
              }]
            })
          } else throw e
        }

        status.textContent = 'Waiting for payment approval...'
        const provider = new ethers.BrowserProvider(window.ethereum)
        const signer = await provider.getSigner()
        const usdc = new ethers.Contract(
          USDC_CONTRACT,
          ['function transfer(address to, uint256 amount) returns (bool)'],
          signer
        )
        const tx = await usdc.transfer(AGENT_WALLET, STAKE_AMOUNT)
        status.textContent = 'Confirming transaction (' + tx.hash.slice(0, 10) + '...)...'
        const receipt = await tx.wait()

        status.textContent = 'Recording stake on server...'
        const res = await fetch('/bet/' + BET_ID + '/confirm/' + PARTY, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            txn_hash: receipt.hash,
            wallet_address: account
          })
        })
        const data = await res.json()

        status.className = 'status success'
        status.innerHTML = '✅ Stake confirmed!<br>' +
          '<a href="https://explorer.testnet3.goat.network/tx/' + receipt.hash + '" target="_blank">View on GOAT Explorer</a>'

      } catch (e) {
        btn.disabled = false
        status.className = 'status error'
        status.textContent = '❌ ' + (e.reason || e.message)
      }
    }
  </script>
</body>
</html>
  `)
})

// Route 4: Confirm Stake
app.post('/bet/:betId/confirm/:party', async (req, res) => {
  const { betId, party } = req.params
  const { txn_hash, wallet_address } = req.body
  
  try {
    const provider = new JsonRpcProvider(config.goatRpc)
    const receipt = await provider.getTransactionReceipt(txn_hash)
    if (!receipt || receipt.status !== 1) {
      return res.status(400).json({ error: 'Transaction not found or failed' })
    }

    const output = execSync(`node ${SCRIPTS_PATH}/confirm_stake.js "${betId}" "${party}" "${wallet_address}" "${txn_hash}"`, { encoding: 'utf8' })
    const jsonMatch = output.match(/\{[\s\S]*\}/)
    const result = JSON.parse(jsonMatch ? jsonMatch[0] : output)

    if (result.both_staked) {
      const bets = JSON.parse(readFileSync(BETS_PATH, 'utf8'))
      const bet = bets.find(b => b.bet_id === betId)
      
      console.log(`[BitBet] Both staked for ${betId}. Triggering OpenClaw webhook...`)
      fetch('http://localhost:18789/hooks', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          event: 'payment_confirmed',
          bet_id: betId,
          party,
          wallet: wallet_address,
          txn_hash,
          amount_usdc: bet.stake_usdc,
          token: config.webhookToken
        })
      }).catch(e => console.error('[BitBet] Webhook trigger failed:', e.message))
    }

    res.json(result)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── Start ─────────────────────────────────────────────────────
app.listen(config.port, () => {
  console.log(`
🐐 GOAT Transcription Agent running on :${config.port}

  GET  http://localhost:${config.port}/          → agent card
  GET  http://localhost:${config.port}/identity  → ERC-8004 identity
  POST http://localhost:${config.port}/echo      → 0.01 USDC
  POST http://localhost:${config.port}/transcribe → 0.01 USDC

Chain: GOAT Testnet3 (${config.chainId})
Token: ${config.tokenSymbol} (${config.tokenContract})
Merchant: ${config.merchantId || '⚠️  Set GOATX402_MERCHANT_ID in .env'}
  `)
})
