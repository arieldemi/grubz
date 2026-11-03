# Biological production order updates

This automation prevents a paid order from going silent when biological production takes longer than expected. It promises a **next communication date**, not a shipping date.

## Safety modes

- `off` (default): the daily job exits without scanning or sending.
- `dry_run`: the job scans and logs due orders but sends no customer email and changes no order state.
- `live`: due customers receive the `production_waiting` template. Successful sends set the next update date on the order.

The default policy sends the first update after 3 business days, repeats every 4 calendar days, and creates a high-priority admin alert after 7 calendar days. Only orders with `paymentStatus` equal to `paid` or `cash_on_delivery_pending` qualify. Shipped, delivered, cancelled, refunded, and returned orders are suppressed.

## Test before customer-facing rollout

1. Run all Functions tests:

   ```sh
   cd functions
   npm test
   ```

2. Start the local Firebase environment from the repository root:

   ```sh
   npm run dev
   ```

3. Add representative emulator orders: one recent paid order, one overdue paid order, one shipped order, and one unpaid order.
4. In Console → Settings → Emails → Biological production updates, select **Dry run** and click **Preview affected orders**. Only the overdue paid order should appear.
5. Use **Send test** on the `production_waiting` email template. Test messages go to the configured system notification recipient, not the order customer.

## Gradual rollout

1. Deploy with the mode left at **Off**. This is the default, so deployment alone cannot contact customers.
2. Change the mode to **Dry run**, save, and review **Preview affected orders** for several days.
3. Review and edit both English and Greek versions of the `production_waiting` template.
4. Set **Maximum per run** to `1`, switch to **Live**, and verify the resulting notification and order history.
5. Increase the maximum gradually after confirming delivery and wording.
6. Switch back to **Off** at any time to stop future sends immediately.

The scheduled job runs daily at 10:00 Europe/Athens. A deterministic notification record prevents the same update sequence from being sent twice, and failed attempts may be retried.
