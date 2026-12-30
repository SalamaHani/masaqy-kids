# ADR 0003 — Moyasar as the payment provider

- Status: accepted (2026-11-29)

## Decision

Use Moyasar's hosted payment form: mada, Visa/Mastercard and Apple Pay, all in SAR. Card data never touches our servers.

## Flow

1. `billing` creates an `Order` and a `Payment(PENDING)`.
2. The parent pays on Moyasar's form.
3. Moyasar calls our callback/webhook.
4. `billing` **re-fetches the payment from the Moyasar API** using the secret key. We never trust the redirect query alone.
5. `billing` stores `WebhookEvent(providerEventId)` to stay idempotent and updates the status.
6. `billing` emits `payment.paid`, and `catalog-lms` confirms the enrollment.

## Notes

- The billing code sits behind a `PaymentProvider` interface, so a second provider (Tap, HyperPay) can be added later.
- We need sandbox keys from the client before Step 16.
