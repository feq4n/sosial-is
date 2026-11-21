import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const h = vi.hoisted(() => ({ register: vi.fn() }));

vi.mock('@/config/site', async (orig) => ({ ...(await orig<typeof import('@/config/site')>()), ALLOWED_EMAIL_DOMAINS: ['college.az', 'student.college.az'] }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ register: h.register }) }));

import { ThemeProvider } from '@/context/ThemeContext';
import Register from '@/pages/auth/Register';

describe('Register formu', () => {
  it('icazəsiz domen üçün forma xətası göstərilir və qeydiyyat çağırılmır', async () => {
    render(<ThemeProvider><MemoryRouter><Register /></MemoryRouter></ThemeProvider>);
    await userEvent.type(screen.getByLabelText('Ad'), 'Aysel');
    await userEvent.type(screen.getByLabelText('Soyad'), 'Məmmədova');
    await userEvent.type(screen.getByLabelText('E-poçt ünvanı'), 'a@gmail.com');
    await userEvent.click(screen.getByRole('button', { name: 'Hesab yarat' }));
    expect(await screen.findByText(/Qeydiyyat yalnız bu e-poçt domenləri üçün açıqdır: college\.az, student\.college\.az/)).toBeInTheDocument();
    expect(h.register).not.toHaveBeenCalled();
  });
});
