import 'dotenv/config'

export const config = {
  // x402
  apiUrl:     process.env.GOATX402_API_URL     || 'https://x402-api-lx58aabp0r.testnet3.goat.network',
  merchantId: process.env.GOATX402_MERCHANT_ID || '',
  apiKey:     process.env.GOATX402_API_KEY     || '',
  apiSecret:  process.env.GOATX402_API_SECRET  || '',

  // Agent identity
  agentPrivateKey:    process.env.AGENT_PRIVATE_KEY    || '',
  agentWalletAddress: process.env.AGENT_WALLET_ADDRESS || '',
  agentId:            process.env.AGENT_ID,

  // Server
  port: parseInt(process.env.PORT || '3000'),

  // Pricing (USDC, 6 decimals)
  prices: {
    transcribe: process.env.PRICE_PER_TRANSCRIPTION || '10000', // 0.01 USDC
    echo:       process.env.PRICE_PER_ECHO          || '10000', // 0.01 USDC
  },

  // Chain / token
  chainId:       48816,
  tokenSymbol:   'USDC',
  tokenContract: '0x29d1ee93e9ecf6e50f309f498e40a6b42d352fa1',
  usdcContract:  process.env.USDC_CONTRACT,

  // GOAT Network
  rpcUrl:             process.env.GOAT_RPC || 'https://rpc.testnet3.goat.network',
  goatRpc:            process.env.GOAT_RPC,
  
  // Registries
  identityRegistry:   process.env.ERC8004_IDENTITY_REGISTRY
                        || '0x556089008Fc0a60cD09390Eca93477ca254A5522',
  reputationRegistry: process.env.ERC8004_REPUTATION_REGISTRY,

  // BitBet specific
  webhookToken:       process.env.WEBHOOK_TOKEN,
  publicUrl:          process.env.PUBLIC_URL,
}
