import { renderHook, waitFor, act } from '@testing-library/react';
import { useApi } from '../hooks/useApi';

describe('useApi custom hook', () => {
  it('goes loading -> data', async () => {
    const { result } = renderHook(() => useApi(() => Promise.resolve({ ok: 1 }), []));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual({ ok: 1 });
    expect(result.current.error).toBeNull();
  });
  it('exposes a parsed error and can reload', async () => {
    let n = 0;
    const fn = () => (++n === 1 ? Promise.reject({ response: { status: 500, data: { message: 'Boom' } } }) : Promise.resolve('fine'));
    const { result } = renderHook(() => useApi(fn, []));
    await waitFor(() => expect(result.current.error?.message).toBe('Boom'));
    await act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe('fine'));
    expect(result.current.error).toBeNull();
  });
});
