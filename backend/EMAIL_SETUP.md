# New Auto Palace customer email notifications

## What is included
- Customer email address on create/update.
- Automatic invoice email after a POS sale has committed.
- Payment receipt email after a customer account payment has committed.
- Sales return/refund confirmation after the return has committed.
- SMTP failures are logged and never roll back a sale, payment, stock movement, or return.

## Install dependencies
Run these commands from the `backend` folder:

```powershell
npm install nodemailer
npm install --save-dev @types/nodemailer
```

These commands update `package.json` and `package-lock.json`.

## Configure Gmail SMTP
1. Use a dedicated business Gmail account.
2. Enable 2-Step Verification on that Google account.
3. Create an App Password in Google Account security settings. Google may hide the App Password option if 2-Step Verification is not enabled or the account is managed by an organization.
4. Copy `.env.example` SMTP settings into your local `.env`; do not replace the rest of your existing `.env`.
5. Set `MAIL_ENABLED=true`. Set `MAIL_USER` to the Gmail address, `MAIL_PASS` to the App Password (not the normal Gmail password), and `MAIL_FROM` to the sender name/address.
6. Keep `MAIL_PORT=587` and `MAIL_SECURE=false` for STARTTLS.
7. Never commit `.env` or send it in a project ZIP.

## Customer email address
The backend accepts an optional `email` property when creating or updating a customer. For example:

```json
{ "name": "Customer Name", "email": "customer@example.com", "customerType": "retail" }
```

A customer without an email address will not receive an email. The frontend customer form and POS screen still need to expose the email field; that work requires the matching frontend source.

## Database schema
The `customers` table gains a nullable `email` column. If `DB_SYNC=true`, TypeORM will add it on application startup. If `DB_SYNC=false`, apply this schema change through your approved migration process (or, for a controlled local development database, `ALTER TABLE customers ADD COLUMN IF NOT EXISTS email varchar(254);`). Do not switch `DB_SYNC` on in production just for this feature.

## Online payments: important limitation
The current backend stores `online` as a payment method/reference selected or entered by staff. This project archive does not contain a payment gateway integration or provider webhook verification. Therefore, the current email is a receipt for a payment recorded by the shop; it must not be described as a gateway-verified payment. A verified online-payment confirmation requires integrating the chosen provider and sending the email only after its signed webhook/status verification succeeds.

## Final testing
No tests, builds, test sales, or database mutations were run while preparing these changes. Run the project validation and end-to-end email tests only after the rest of the development work is complete.
