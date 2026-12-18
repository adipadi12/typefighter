# Typucks checkout and Indian bank settlements

Checkout is disabled by default. The merchant owns the Razorpay account. Typefighter never needs bank credentials, card details, UPI PINs or OTPs.

## Before accepting money

1. Ask Razorpay to review this exact business model and obtain confirmation that it may process these purchases. Its [Indian terms](https://razorpay.com/terms/) restrict virtual currencies, some credits and gaming. Explain that Typucks are nontransferable in-game credits spent on cosmetics only, with no wagering, entry fees, prizes, resale or cash redemption. Leave live checkout off if the model is ineligible.
2. Create a [Razorpay merchant account](https://dashboard.razorpay.com/). Complete activation, identity and business verification, and enter the settlement bank details directly in the dashboard. Publish your product description, contact, privacy, terms, digital delivery and refund policies for review. Follow the [activation checklist](https://razorpay.com/blog/razorpay-merchant-activation-checklist/).
3. Host the Node server at an HTTPS origin with persistent storage. Use one running instance. Keep all private keys in server secrets. The browser receives only the checkout key ID and order details. Never put secrets in VITE-prefixed variables or the frontend.
4. Set prices in [catalog.ts](src/typing-test/catalog.ts) before release. Defaults are ₹49 for 100, ₹129 for 300 and ₹249 for 700 Typucks. Rebuild and restart after changes. Confirm that these prices and your published terms match.

## Test checkout

Use a separate staging deployment with separate account and leaderboard files. Test purchases grant credits in that database. The server rejects a database containing orders from the other mode.

1. In Razorpay Test Mode, generate API keys and configure automatic capture. Follow [Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/).
2. Register the public endpoint `https://your-staging-domain/api/razorpay/webhook` for [payment.captured](https://razorpay.com/docs/webhooks/payments/). Set a strong, distinct webhook signing secret. Preserve the raw request body through your proxy. See [webhook validation](https://razorpay.com/docs/webhooks/validate-test/).
3. Copy [the environment template](.env.example) to an ignored `.env` file for `npm start`, or use your host’s secret settings. Set the following variables.

| Variable | Staging value |
| --- | --- |
| PUBLIC_ORIGIN | Your exact HTTPS origin without a trailing slash |
| TYPEFIGHTER_DB | Absolute path to a writable staging SQLite file |
| TYPEFIGHTER_BOARD | Absolute path to a writable staging scoreboard JSON file |
| RAZORPAY_KEY_ID | Test key ID starting with rzp_test_ |
| RAZORPAY_KEY_SECRET | Corresponding test API secret |
| RAZORPAY_WEBHOOK_SECRET | Staging webhook signing secret |
| TYPEFIGHTER_LIVE | 0 |

4. Run `npm ci`, `npm run build`, then `npm start`. Create a staging account and buy a pack using [Razorpay test payments](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/). Check that a cancelled checkout adds nothing and one captured transaction credits exactly one pack, even if the webhook arrives twice. Verify the balance after signing back in. Check webhook delivery logs for a successful response.

## Go live and receive settlements

Only after approval and successful testing, use a production database with no test orders. Configure live keys, a live webhook with a different secret, automatic capture, the public HTTPS origin and `TYPEFIGHTER_LIVE=1`. Restart the server. The production instance must stay reachable by Razorpay. Check the first authorized customer purchase against the captured payment ID and the player’s balance.

Razorpay handles [net settlements](https://razorpay.com/docs/payments/settlements/) to the activated merchant’s verified bank account according to its settlement cycle. Fees, taxes, refunds and adjustments affect the amount. Check the dashboard settlement status and UTR for reconciliation. A successful in-game credit does not mean the bank transfer has completed.

## Operations

- The backend verifies checkout signatures, fetches captured payment details or accepts a signed capture webhook, and checks the stored order, currency and amount. SQLite updates the balance and records the payment ID in one transaction.
- If a player reports a missing credit, check the merchant payment status, webhook logs and the order ID in the SQLite orders table before requesting another payment. A delayed webhook can update the account after checkout closes. Reload the game to refresh the balance.
- Refunds, disputes, lost-account recovery and tax reporting require operator support. There is no automatic reversal of Typucks or cosmetics on refunds. Establish a reconciliation and support process before launch.
