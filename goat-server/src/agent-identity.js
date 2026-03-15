/**
 * ERC-8004 Agent Identity
 * 
 * Reads agent's on-chain registration from GOAT Network Identity Registry.
 * Agents register once; this module just reads + surfaces the identity.
 */

import { ethers } from 'ethers'
import { config } from './config.js'

// Minimal ERC-8004 IdentityRegistry ABI
const IDENTITY_REGISTRY_ABI = [
  'function register(string agentURI) returns (uint256 agentId)',
  'function setAgentWallet(uint256 agentId, address newWallet, uint256 deadline, bytes calldata signature) external',
  'function getAgentWallet(uint256 agentId) external view returns (address)',
  'function tokenURI(uint256 agentId) external view returns (string)',
  'function ownerOf(uint256 agentId) external view returns (address)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
]

let provider
let registry
let agentInfo = null  // cached

function getProvider() {
  if (!provider) provider = new ethers.JsonRpcProvider(config.rpcUrl)
  return provider
}

function getRegistry() {
  if (!registry) registry = new ethers.Contract(config.identityRegistry, IDENTITY_REGISTRY_ABI, getProvider())
  return registry
}

/**
 * Load agent identity from environment / on-chain
 */
export async function loadAgentIdentity() {
  if (agentInfo) return agentInfo

  // Read agentId from env (set after registration)
  const agentId = process.env.AGENT_ID
  if (!agentId) {
    console.warn('[8004] AGENT_ID not set — run `npm run register-agent` first')
    agentInfo = { registered: false }
    return agentInfo
  }

  try {
    const reg = getRegistry()
    const [owner, wallet, uri] = await Promise.all([
      reg.ownerOf(agentId).catch(() => null),
      reg.getAgentWallet(agentId).catch(() => null),
      reg.tokenURI(agentId).catch(() => null),
    ])

    let registrationFile = null
    if (uri && uri.startsWith('data:application/json;base64,')) {
      const json = Buffer.from(uri.split(',')[1], 'base64').toString('utf-8')
      registrationFile = JSON.parse(json)
    }

    agentInfo = {
      registered: true,
      agentId: agentId.toString(),
      agentRegistry: `eip155:${config.chainId}:${config.identityRegistry}`,
      owner,
      wallet,
      registrationFile,
    }

    console.log(`[8004] Agent #${agentId} loaded — owner: ${owner}`)
    return agentInfo
  } catch (err) {
    console.warn('[8004] Could not load agent identity:', err.message)
    agentInfo = { registered: false, error: err.message }
    return agentInfo
  }
}

/**
 * Register a new agent on-chain — call once per agent
 */
export async function registerAgent(name, description, serviceEndpoint) {
  if (!config.agentPrivateKey) throw new Error('AGENT_PRIVATE_KEY not set in .env')

  const wallet = new ethers.Wallet(config.agentPrivateKey, getProvider())
  const reg = new ethers.Contract(config.identityRegistry, IDENTITY_REGISTRY_ABI, wallet)

  const registrationFile = {
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
    name,
    description,
    services: [
      { name: 'web', endpoint: serviceEndpoint },
    ],
    x402Support: true,
    active: true,
    registrations: [
      {
        agentId: 0,  // placeholder — will be updated after registration
        agentRegistry: `eip155:${config.chainId}:${config.identityRegistry}`,
      },
    ],
    supportedTrust: ['reputation'],
  }

  // Encode as on-chain data URI (no IPFS needed)
  const b64 = Buffer.from(JSON.stringify(registrationFile)).toString('base64')
  const agentURI = `data:application/json;base64,${b64}`

  console.log('[8004] Registering agent on GOAT Network...')
  console.log('[8004] Wallet:', wallet.address)

  const tx = await reg.register(agentURI)
  console.log('[8004] TX sent:', tx.hash)

  const receipt = await tx.wait()
  const event = receipt.logs
    .map(log => { try { return reg.interface.parseLog(log) } catch { return null } })
    .find(e => e?.name === 'Registered')

  const agentId = event?.args?.agentId?.toString() || 'unknown'
  console.log(`[8004] ✅ Agent registered! Agent ID: #${agentId}`)
  console.log(`[8004] Add to .env: AGENT_ID=${agentId}`)

  return { agentId, txHash: tx.hash, agentURI }
}
