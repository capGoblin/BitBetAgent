/**
 * One-time script: register this agent on ERC-8004 Identity Registry
 * 
 * Run: npm run register-agent
 * Then add AGENT_ID=<id> to your .env
 */

import 'dotenv/config'
import { registerAgent } from './agent-identity.js'
import { config } from './config.js'

if (!config.agentPrivateKey) {
  console.error('❌ AGENT_PRIVATE_KEY not set in .env')
  console.error('   Create a wallet: node -e "const {ethers}=require(\'ethers\'); const w=ethers.Wallet.createRandom(); console.log(\'Address:\',w.address); console.log(\'Key:\',w.privateKey)"')
  process.exit(1)
}

const PORT = config.port
const SERVICE_ENDPOINT = `http://localhost:${PORT}`

console.log('🐐 Registering agent on GOAT Network ERC-8004...')
console.log(`   Registry: ${config.identityRegistry}`)
console.log(`   Wallet:   ${config.agentWalletAddress}`)
console.log(`   Endpoint: ${SERVICE_ENDPOINT}`)
console.log()

registerAgent(
  'GOAT Transcription Agent',
  'Pay-per-use AI transcription agent. Send audio, pay 0.1 USDC via x402, receive transcript. Powered by GOAT Network.',
  SERVICE_ENDPOINT
).then(({ agentId, txHash }) => {
  console.log()
  console.log('✅ Registration complete!')
  console.log(`   Agent ID: ${agentId}`)
  console.log(`   TX Hash:  ${txHash}`)
  console.log()
  console.log('👉 Add this to your .env:')
  console.log(`   AGENT_ID=${agentId}`)
}).catch(err => {
  console.error('❌ Registration failed:', err.message)
  if (err.message.includes('insufficient funds')) {
    console.error('   Need BTC for gas → https://bridge.testnet3.goat.network/faucet')
  }
})
