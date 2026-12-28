import Papa from 'papaparse';

export async function allPages(load, filters) {
  const rows = [];
  let page = 1;
  let pages;
  do {
    const result = await load({ ...filters, page, limit: 100 });
    rows.push(...result.items);
    pages = result.meta.totalPages;
    page += 1;
  } while (page <= pages);
  return rows;
}

// Downloads a list of objects as a .csv file (opens in Excel)
export function downloadCsv(rows, fileName) {
  // Keep numeric balances numeric, including advances. Escape spreadsheet
  // formulas only in free text, and keep Urdu readable via a UTF-8 BOM.
  const csv = Papa.unparse(rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) =>
    [key, typeof value === 'string' && /^\s*[=+@-]/.test(value) ? "'" + value : value]
  ))));
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }); // BOM so Excel shows Urdu/symbols correctly
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
