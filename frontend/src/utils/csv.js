import Papa from 'papaparse';

// Downloads a list of objects as a .csv file (opens in Excel)
export function downloadCsv(rows, fileName) {
  const csv = Papa.unparse(rows);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }); // BOM so Excel shows Urdu/symbols correctly
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
