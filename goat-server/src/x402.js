/**
 * x402 middleware — charges for API access per endpoint
 * 
 * Flow:
 *  1. Client hits endpoint without payment → 402 + order details
 *  2. Client pays on-chain, retries with X-Order-ID header
 *  3. Middleware verifies payment → request proceeds
 */

import { GoatX402Client } from 'goatx402-sdk-server'
import { config } from './config.js'

const client = new GoatX402Client({
  baseUrl:   config.apiUrl,
  apiKey:    config.apiKey,
  apiSecret: config.apiSecret,
})

// In-memory payment cache (use Redis in prod)
const paidOrders = new Map() // orderId → { paidAt, fromAddress, amount }

/**
 * Create x402 middleware for a given price
 */
export function requirePayment(amountWei) {
  return async (req, res, next) => {
    const orderId = req.headers['x-order-id']

    // No payment header → create order, return 402
    if (!orderId) {
      const fromAddress = req.headers['x-from-address'] || '0x0000000000000000000000000000000000000000'

      try {
        const order = await client.createOrder({
          dappOrderId:   `agent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          chainId:       config.chainId,
          tokenSymbol:   config.tokenSymbol,
          tokenContract: config.tokenContract,
          fromAddress,
          amountWei,
        })

        return res.status(402).json({
          error:        'Payment required',
          orderId:      order.orderId,
          flow:         order.flow,
          payToAddress: order.payToAddress,
          amountWei,
          tokenSymbol:  config.tokenSymbol,
          chainId:      config.chainId,
          expiresAt:    order.expiresAt,
          instructions: `Pay ${amountWei / 1e6} USDC to ${order.payToAddress} on chain ${config.chainId}, then retry with header: X-Order-ID: ${order.orderId}`,
        })
      } catch (err) {
        console.error('[x402] Order creation failed:', err.message)
        return res.status(500).json({ error: 'Failed to create payment order', details: err.message })
      }
    }

    // Already verified this order? Let it through
    if (paidOrders.has(orderId)) {
      req.payment = paidOrders.get(orderId)
      return next()
    }

    // Verify payment on-chain
    try {
      const status = await client.getOrderStatus(orderId)

      if (status.status === 'PAYMENT_CONFIRMED' || status.status === 'INVOICED') {
        const paymentInfo = {
          orderId,
          paidAt:      status.confirmedAt,
          fromAddress: status.fromAddress,
          amountWei:   status.amountWei,
          txHash:      status.txHash,
        }
        paidOrders.set(orderId, paymentInfo)
        req.payment = paymentInfo
        console.log(`[x402] ✅ Payment verified: ${orderId} (${amountWei / 1e6} USDC, tx: ${status.txHash})`)
        return next()
      }

      return res.status(402).json({
        error:   'Payment not confirmed',
        orderId,
        status:  status.status,
        message: `Order status is ${status.status}. Pay first, then retry.`,
      })
    } catch (err) {
      console.error('[x402] Status check failed:', err.message)
      return res.status(402).json({ error: 'Could not verify payment', details: err.message })
    }
  }
}

export { client }
