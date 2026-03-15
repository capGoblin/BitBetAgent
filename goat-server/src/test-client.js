/**
 * Test client — simulates the full x402 payment flow
 * 
 * Run: npm run test-payment
 * 
 * Shows the exact steps a user/agent takes to use the API
 */

import 'dotenv/config'
import { readFileSync } from 'fs'

const BASE = `http://localhost:${process.env.PORT || 3000}`
const FROM_ADDRESS = process.env.AGENT_WALLET_ADDRESS || '0x0000000000000000000000000000000000000000'

async function run() {
  console.log('🐐 GOAT Agent — x402 Payment Flow Demo')
  console.log('='.repeat(50))
  console.log()

  // Step 1: Check agent card
  console.log('1️⃣  Fetching agent card...')
  const card = await fetch(`${BASE}/`).then(r => r.json())
  console.log(`   Agent: ${card.agent}`)
  console.log(`   Services: ${card.services.map(s => s.endpoint).join(', ')}`)
  console.log()

  // Step 2: Try /echo without payment → should get 402
  console.log('2️⃣  Calling /echo without payment...')
  const unpaid = await fetch(`${BASE}/echo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-From-Address': FROM_ADDRESS },
    body: JSON.stringify({ text: 'Hello GOAT!' }),
  })
  const unpaidData = await unpaid.json()
  
  console.log(`   Status: ${unpaid.status} (expected 402)`)
  console.log(`   Order ID: ${unpaidData.orderId}`)
  console.log(`   Pay ${unpaidData.amountWei / 1e6} USDC to: ${unpaidData.payToAddress}`)
  console.log()

  if (!unpaidData.orderId) {
    console.error('   ❌ No order ID returned — check your merchant config')
    return
  }

  const orderId = unpaidData.orderId

  // Step 3: Poll for payment
  console.log('3️⃣  Waiting for payment...')
  console.log(`   To simulate: cast send ${unpaidData.payToAddress?.slice(0,10)}... (see ONBOARDING.md §8b)`)
  console.log()

  let attempts = 0
  let paid = false
  while (attempts < 10) {
    await new Promise(r => setTimeout(r, 3000))
    const status = await fetch(`${BASE}/payment/status/${orderId}`).then(r => r.json())
    console.log(`   Poll ${attempts + 1}: ${status.status}`)
    
    if (status.status === 'PAYMENT_CONFIRMED' || status.status === 'INVOICED') {
      paid = true
      console.log(`   ✅ Payment confirmed! TX: ${status.txHash}`)
      break
    }
    if (status.status === 'EXPIRED' || status.status === 'FAILED') {
      console.log(`   ❌ Order ${status.status}`)
      break
    }
    attempts++
  }

  if (!paid) {
    console.log('   ⏸  Stopping poll — pay and re-run with X-Order-ID header manually:')
    console.log()
    console.log(`   curl -X POST ${BASE}/echo \\`)
    console.log(`     -H "Content-Type: application/json" \\`)
    console.log(`     -H "X-Order-ID: ${orderId}" \\`)
    console.log(`     -d '{"text":"Hello GOAT!"}'`)
    return
  }

  // Step 4: Retry with payment
  console.log()
  console.log('4️⃣  Retrying /echo with payment proof...')
  const paid_res = await fetch(`${BASE}/echo`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Order-ID': orderId,
    },
    body: JSON.stringify({ text: 'Hello GOAT!' }),
  })
  const paid_data = await paid_res.json()
  console.log(`   Status: ${paid_res.status}`)
  console.log(`   Response:`, JSON.stringify(paid_data, null, 2))
  console.log()
  console.log('🐐 Full x402 flow complete!')
}

run().catch(console.error)
