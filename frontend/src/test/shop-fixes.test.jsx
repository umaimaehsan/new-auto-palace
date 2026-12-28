import { allPages } from '../utils/csv';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import QuantityInput from '../components/ui/QuantityInput';
import Modal from '../components/ui/Modal';
import PermissionMatrix from '../components/users/PermissionMatrix';
import { rolesApi } from '../api/services';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user:{ role:{name:'owner'} }, can: p => p === 'role.manage' }) }));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ success:vi.fn(), error:vi.fn() }) }));
vi.mock('../api/services', () => ({ rolesApi: { updatePermissions:vi.fn().mockResolvedValue({ added:['sale.view'], removed:[] }) } }));

it('keeps typing in the same modal field across parent renders', async () => {
  const closed = vi.fn();
  function Demo() {
    const [value, setValue] = useState('');
    return <Modal open title="Reset" onClose={() => closed(value)}>
      <input aria-label="First" /><input aria-label="Password" type="password" value={value} onChange={e=>setValue(e.target.value)} />
    </Modal>;
  }
  render(<Demo />);
  const keyboard = userEvent.setup();
  const field = screen.getByLabelText('Password');
  await keyboard.type(field,'Temporary321');
  expect(field).toHaveFocus();
  expect(field).toHaveValue('Temporary321');
  await keyboard.keyboard('{Escape}');
  expect(closed).toHaveBeenCalledWith('Temporary321');
});

it('allows the owner to edit a staff role while protecting owner access', async () => {
  const roles = ['owner','manager'].map(name=>({id:name,name,displayName:name,permissions:[]}));
  render(<PermissionMatrix roles={roles} catalogue={[{module:'Sales',label:'Sales',code:'sale.view'}]} onChanged={vi.fn()} />);
  expect(screen.getByLabelText('owner: Sales')).toBeDisabled();
  await userEvent.click(screen.getByLabelText('manager: Sales'));
  await userEvent.click(screen.getByRole('button',{name:'Save manager'}));
  expect(rolesApi.updatePermissions).toHaveBeenCalledWith('manager',['sale.view']);
});

it('rejects a fractional paste and never turns typed 1.5 into 15', async () => {
  function Demo() {
    const [value,setValue] = useState('');
    return <QuantityInput value={value} onChange={e=>setValue(e.target.value)} />;
  }
  render(<Demo />);
  const user = userEvent.setup();
  const input = screen.getByRole('textbox');
  await user.click(input);
  await user.paste('4.5');
  expect(input).toHaveValue('');
  await user.keyboard('1.5');
  expect(input).toHaveValue('1');
  await user.clear(input);
  await user.type(input,'125');
  expect(input).toHaveValue('125');
});

it('exports all filtered supplier or customer pages from the beginning', async () => {
  const load = vi.fn(async ({page})=>({items:[page],meta:{totalPages:23}}));
  const rows = await allPages(load,{q:'Autos',page:4,limit:8});
  expect(rows).toHaveLength(23);
  expect(load).toHaveBeenCalledWith({q:'Autos',page:1,limit:100});
  expect(load).toHaveBeenLastCalledWith({q:'Autos',page:23,limit:100});
});
