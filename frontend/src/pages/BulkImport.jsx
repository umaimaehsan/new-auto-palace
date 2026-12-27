import { tr } from '../i18n/tr';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Papa from 'papaparse';
import { importApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import { downloadCsv } from '../utils/csv';
import { formatDateTime } from '../utils/format';

// Fields we can import. "aliases" help to guess the column automatically.
const FIELDS = [
  { key: 'name', label: 'Product name', required: true, aliases: ['name', 'productname', 'itemdescription', 'description', 'item'] },
  { key: 'sku', label: 'Shop code', required: true, aliases: ['sku', 'storesku', 'code', 'itemcode'] },
  { key: 'category', label: 'Category', required: true, aliases: ['category', 'group'] },
  { key: 'salePrice', label: 'Retail sale price', required: true, aliases: ['saleprice', 'retailprice', 'price', 'countersalepkr', 'retail'] },
  { key: 'manufacturer', label: 'Brand / manufacturer', aliases: ['manufacturer', 'brand', 'make'] },
  { key: 'partNumber', label: 'Company part number', aliases: ['partnumber', 'partno', 'oem', 'oempartnumber'] },
  { key: 'barcode', label: 'Barcode', aliases: ['barcode', 'barcodeean', 'ean', 'upc'] },
  { key: 'quality', label: 'Quality (Genuine/OEM/Aftermarket)', aliases: ['quality', 'grade'] },
  { key: 'unit', label: 'Unit', aliases: ['unit', 'uom'] },
  { key: 'origin', label: 'Country of origin', aliases: ['origin', 'country'] },
  { key: 'wholesalePrice', label: 'Wholesale price', aliases: ['wholesaleprice', 'tradeprice'] },
  { key: 'costPrice', label: 'Purchase cost', aliases: ['costprice', 'cost', 'purchaseprice'], needsCost: true },
  { key: 'minimumStock', label: 'Reorder level', aliases: ['minimumstock', 'minstock', 'reorderlevel'] },
  { key: 'openingStock', label: 'Opening stock qty', aliases: ['openingstock', 'qty', 'quantity', 'stock', 'initialqty'] },
  { key: 'rackLocation', label: 'Rack / bin', aliases: ['racklocation', 'rack', 'bin', 'location'] },
];
const clean = (text) => String(text).toLowerCase().replace(/[^a-z0-9]/g, '');

// Guess which CSV column belongs to which field
function autoMap(headers, fields) {
  const map = {};
  fields.forEach((f) => {
    const found = headers.find((h) => [f.key, f.label, ...f.aliases].map(clean).includes(clean(h)));
    map[f.key] = found || '';
  });
  return map;
}

const STEPS = ['Upload file', 'Map columns', 'Check data', 'Import'];

export default function BulkImport() {
  const { can } = useAuth();
  const toast = useToast();
  const fields = FIELDS.filter((f) => !f.needsCost || can('cost.view'));

  const [step, setStep] = useState(1);
  const [file, setFile] = useState(null); // { name, headers, rows }
  const [mapping, setMapping] = useState({});
  const [check, setCheck] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const history = useApi(() => importApi.history(), []);

  // ---- step 1: read the CSV in the browser
  const onFile = (e) => {
    const chosen = e.target.files[0];
    if (!chosen) return;
    if (!chosen.name.toLowerCase().endsWith('.csv')) { toast.error(tr('Please choose a .csv file (in Excel: Save As → CSV).')); return; }
    Papa.parse(chosen, {
      header: true, skipEmptyLines: true,
      complete: (res) => {
        if (!res.data.length) { toast.error(tr('The file has no data rows.')); return; }
        if (res.data.length > 2000) { toast.error(tr('Maximum 2000 rows per import. Split the file.')); return; }
        const headers = res.meta.fields || [];
        setFile({ name: chosen.name, headers, rows: res.data });
        setMapping(autoMap(headers, fields));
        setCheck(null); setResult(null); setStep(2);
      },
      error: () => toast.error(tr('Could not read this file.')),
    });
  };

  // rows converted to our field names using the mapping
  const mappedRows = () => file.rows.map((row) => Object.fromEntries(fields.filter((f) => mapping[f.key]).map((f) => [f.key, row[mapping[f.key]]])));
  const missingRequired = fields.filter((f) => f.required && !mapping[f.key]);

  const runCheck = async () => {
    setBusy(true);
    try { setCheck(await importApi.preview(mappedRows())); setStep(3); }
    catch (err) { toast.error(parseError(err).message); }
    finally { setBusy(false); }
  };

  const runImport = async () => {
    setBusy(true);
    try {
      setResult(await importApi.commit(mappedRows(), file.name));
      setStep(4); history.reload();
      toast.success(tr('Import finished.'));
    } catch (err) { toast.error(parseError(err).message); }
    finally { setBusy(false); }
  };

  const reset = () => { setFile(null); setCheck(null); setResult(null); setStep(1); };
  const downloadTemplate = () => downloadCsv([Object.fromEntries(fields.map((f) => [f.key, '']))], 'products_template.csv');
  const downloadErrors = () => downloadCsv(check.flagged.map((r) => ({ row: r.row, sku: r.sku, name: r.name, status: r.status, problem: r.messages.join('; ') })), 'import_problems.csv');

  return (
    <>
      <Link to="/inventory" className="mb-3 inline-flex items-center gap-1 text-label-md text-primary-container hover:underline"><span className="material-symbols-outlined text-[18px] rtl:rotate-180">arrow_back</span>{tr('Back to Inventory')}</Link>
      <PageHeader title={tr('Bulk Import Products')} subtitle={tr('Add many spare parts at once from an Excel (CSV) file. Parts you already have are left as they are.')}
        actions={<button className="btn-secondary" onClick={downloadTemplate}><span className="material-symbols-outlined">download</span>{tr('Download Template (.csv)')}</button>} />

      {/* Step indicator */}
      <ol className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-4">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? 'done' : n === step ? 'active' : 'todo';
          return (
            <li key={label} className={`flex items-center gap-3 rounded-lg border p-3 ${state === 'active' ? 'border-primary-container bg-info-bg' : 'border-line bg-panel'}`}>
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-label-md ${state === 'done' ? 'bg-success text-white' : state === 'active' ? 'bg-primary-container text-white' : 'bg-line-soft text-muted'}`}>
                {state === 'done' ? <span className="material-symbols-outlined text-[16px]">check</span> : n}
              </span>
              <span className="text-label-md">{tr(label)}</span>
            </li>
          );
        })}
      </ol>

      {/* Step 1 */}
      {step === 1 && (
        <label className="card flex cursor-pointer flex-col items-center gap-3 border-2 border-dashed p-12 text-center hover:bg-subtle">
          <span className="material-symbols-outlined text-[48px] text-primary-container">upload_file</span>
          <span className="text-headline-sm">{tr('Choose your Excel (CSV) file')}</span>
          <span className="text-body-md text-muted">{tr('First row must be the column names. Maximum 2000 rows.')}</span>
          <span className="btn-primary">{tr('Browse file')}</span>
          <input type="file" accept=".csv" className="sr-only" onChange={onFile} aria-label={tr('CSV file')} />
        </label>
      )}

      {/* Step 2: column mapping */}
      {step === 2 && file && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
            <div><h2 className="text-headline-sm">{tr('Match your columns')}</h2><p className="text-body-sm text-muted">{tr('{v0} • {v1} rows • {v2} columns', { v0: file.name, v1: file.rows.length, v2: file.headers.length })}</p></div>
            <button className="btn-ghost" onClick={reset}>{tr('Choose another file')}</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead><tr><th className="th">{tr('Information')}</th><th className="th">{tr('Column in your file')}</th><th className="th">{tr('Sample (row 1)')}</th></tr></thead>
              <tbody className="divide-y divide-line-soft">
                {fields.map((f) => (
                  <tr key={f.key}>
                    <td className="td"><span className="text-label-lg">{tr(f.label)}</span>{f.required && <span className="badge-danger ms-2">{tr('Required')}</span>}</td>
                    <td className="td">
                      <select aria-label={tr('Column for {v0}', { v0: tr(f.label) })} className={`input !w-60 ${f.required && !mapping[f.key] ? 'input-error' : ''}`} value={mapping[f.key] || ''} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })}>
                        <option value="">{tr('— not imported —')}</option>{file.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </td>
                    <td className="td font-mono text-body-sm text-muted">{mapping[f.key] ? file.rows[0][mapping[f.key]] : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
            <p className={`text-body-sm ${missingRequired.length ? 'text-danger' : 'text-success'}`}>{missingRequired.length ? tr('Still needed: {v0}', { v0: missingRequired.map((f) => tr(f.label)).join(', ') }) : tr('All required fields are matched.')}</p>
            <button className="btn-primary" disabled={missingRequired.length > 0 || busy} onClick={runCheck}>{busy ? tr('Checking…') : tr('Check data')}<span className="material-symbols-outlined rtl:rotate-180">arrow_forward</span></button>
          </div>
        </div>
      )}

      {/* Step 3: result of the check */}
      {step === 3 && check && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={tr('Total rows')} value={check.total} icon="table_rows" tone="primary" />
            <StatCard label={tr('Valid & ready')} value={check.valid} icon="check_circle" tone="success" />
            <StatCard label={tr('Duplicates (skipped)')} value={check.duplicates} icon="content_copy" tone="warning" />
            <StatCard label={tr('Errors (skipped)')} value={check.errors} icon="error" tone="danger" />
          </div>
          {check.flagged.length > 0 && (
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line p-4"><h2 className="text-headline-sm">{tr('Rows with problems')}</h2>
                <button className="btn-secondary" onClick={downloadErrors}><span className="material-symbols-outlined">download</span>{tr('Export problems')}</button></div>
              <div className="max-h-80 overflow-auto">
                <table className="w-full min-w-[600px]">
                  <thead><tr><th className="th">{tr('Row')}</th><th className="th">{tr('Type')}</th><th className="th">{tr('Code / name')}</th><th className="th">{tr('Problem')}</th></tr></thead>
                  <tbody className="divide-y divide-line-soft">
                    {check.flagged.map((r) => (
                      <tr key={r.row}><td className="td tnum">#{r.row + 1}</td>
                        <td className="td"><span className={r.status === 'duplicate' ? 'badge-warning' : 'badge-danger'}>{r.status === 'duplicate' ? tr('Duplicate') : tr('Error')}</span></td>
                        <td className="td"><span className="font-mono text-body-sm">{r.sku || '—'}</span><br /><span className="text-body-sm text-muted">{r.name}</span></td>
                        <td className="td text-body-sm">{r.messages.join(' ')}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-body-md">{check.valid > 0 ? <>{tr('Only the')}{' '}<strong>{tr('{v0} valid rows', { v0: check.valid })}</strong>{' '}{tr('will be added. Problem rows are skipped.')}</> : tr('There is nothing valid to import.')}</p>
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={() => setStep(2)}>{tr('Back to mapping')}</button>
              <button className="btn-primary" disabled={check.valid === 0 || busy} onClick={runImport}><span className="material-symbols-outlined">cloud_upload</span>{busy ? tr('Importing…') : tr('Import {v0} products', { v0: check.valid })}</button>
            </div>
          </div>
        </div>
      )}

      {/* Step 4: finished */}
      {step === 4 && result && (
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <span className="material-symbols-outlined icon-fill text-[56px] text-success">task_alt</span>
          <h2 className="text-headline-md">{tr('Import complete')}</h2>
          <p className="text-body-md text-muted"><strong className="text-ink">{result.imported}</strong>{' '}{tr('products added •')}{' '}<strong className="text-ink">{result.skipped}</strong>{' '}{tr('skipped • {v0} rows in file', { v0: result.total })}</p>
          <div className="mt-2 flex gap-2"><button className="btn-secondary" onClick={reset}>{tr('Import another file')}</button><Link to="/inventory" className="btn-primary">{tr('View Inventory')}</Link></div>
        </div>
      )}

      {/* History */}
      <div className="card mt-8 overflow-hidden">
        <h2 className="border-b border-line p-4 text-headline-sm">{tr('Recent import history')}</h2>
        {history.data?.length ? (
          <div className="overflow-x-auto"><table className="w-full min-w-[560px]">
            <thead><tr><th className="th">{tr('When')}</th><th className="th">{tr('File')}</th><th className="th text-end">{tr('Imported')}</th><th className="th text-end">{tr('Skipped')}</th><th className="th">{tr('By')}</th></tr></thead>
            <tbody className="divide-y divide-line-soft">{history.data.map((h) => (
              <tr key={h.id}><td className="td text-body-sm tnum">{formatDateTime(h.createdAt)}</td><td className="td font-mono text-body-sm">{h.fileName}</td>
                <td className="td text-end tnum text-success">{h.imported}</td><td className="td text-end tnum text-muted">{h.skipped}</td><td className="td text-body-sm">{h.username}</td></tr>
            ))}</tbody></table></div>
        ) : <p className="p-6 text-body-md text-muted">{tr('No imports yet.')}</p>}
      </div>
    </>
  );
}
