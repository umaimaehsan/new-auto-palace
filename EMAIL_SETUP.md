# New Auto Palace email notifications

## What is included
- Optional email address on customer records.
- Optional one-time receipt email for Walk-in POS sales.
- Invoice email after the sale transaction commits successfully.
- Customer account payment receipt after the payment transaction commits successfully.
- SMTP failures are logged and do not roll back a sale/payment.

## Install dependencies
From `backend`:
```powershell
npm install nodemailer
npm install --save-dev @types/nodemailer
```

## Configure backend/.env
```env
MAIL_ENABLED=true
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_SECURE=false
MAIL_USER=your-business-email@gmail.com
MAIL_PASS=your-google-app-password
MAIL_FROM=New Auto Palace <your-business-email@gmail.com>
```
Use a Google App Password with 2-Step Verification; never use or share your normal Gmail password. Keep `.env` private.

## Database schema
The customer entity now has a nullable `email` column. If `DB_SYNC=true`, TypeORM will add it at startup in this development setup. If `DB_SYNC=false`, create and apply a migration before running the updated backend. Do not enable synchronize on a production database just for this change.

## Payment gateway boundary
The current `online` method remains a manually recorded payment method. It is not gateway-verified. Do not treat it as confirmed online money until a provider integration verifies signed callbacks/webhooks, amount, currency, transaction reference and status. Provider selection and merchant onboarding are still required.
