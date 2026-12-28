import { useState } from 'react';
import { tr } from '../../i18n/tr';

// A decimal paste must never be silently changed into a different quantity.
export default function QuantityInput({ onChange, ...props }) {
  const [invalid, setInvalid] = useState(false);
  return <>
    <input {...props} type="text" inputMode="numeric" pattern="[0-9]*"
      onBlur={() => setInvalid(false)}
      onKeyDown={event => {
        // Do not turn a typed "1.5" into "15" after rejecting the point.
        if (invalid && /^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey &&
            event.currentTarget.value && event.currentTarget.selectionStart === event.currentTarget.selectionEnd) {
          event.preventDefault();
        }
        if (event.key === 'Backspace' || event.key === 'Delete') setInvalid(false);
      }}
      aria-invalid={invalid || props['aria-invalid']}
      onChange={event => {
        const raw = event.target.value;
        const valid = /^\d*$/.test(raw) && Number.isSafeInteger(Number(raw));
        setInvalid(!valid);
        if (valid) onChange(event);
      }} />
    {invalid && <small role="alert" className="block text-bad-fg">{tr('Enter a whole number.')}</small>}
  </>;
}
