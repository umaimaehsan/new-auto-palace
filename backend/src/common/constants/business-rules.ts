// Shop rules that Settings (Module 8) will later move into the database.
// Until then they live here, in ONE place, so nothing is hard-coded in many files.

// What happens when a credit (udhaar) sale would push a customer over his credit limit:
//   'block' = the sale is refused      'warn' = the sale is allowed but the cashier is warned
export const CREDIT_LIMIT_MODE = 'block' as 'block' | 'warn';
