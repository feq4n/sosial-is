import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import Exams from '@/pages/dashboard/Exams';

const getMyExams = vi.hoisted(() => vi.fn());
vi.mock('@/services/exams', () => ({ getMyExams }));

const show = () => render(<MemoryRouter><Exams /></MemoryRouter>);
const session = { id: '1', title: 'Qış sessiyası' };

describe('tələbə imtahan səhifəsi', () => {
  it('gələcək və keçmiş imtahanları ayırır', async () => {
    getMyExams.mockResolvedValue({ session, state: 'matched', student: { name: 'Sınaq Bir', group: 'Sİ25/01SB' }, items: [
      { subject: 'Köhnə fənn', date: '2000-01-01' }, { subject: 'Yeni fənn', date: '2999-01-01', start: '09:00', end: '11:00', format: 'Test', place: 'zal' }] });
    show();
    expect(await screen.findByText('Yeni fənn')).toBeTruthy();
    expect(screen.getByText('Keçmiş imtahanlar (1)')).toBeTruthy();
    expect(screen.getByText('09:00–11:00')).toBeTruthy();
    expect(screen.getByText(/gün qalıb/)).toBeTruthy();
  });

  it('təsdiqlənməmiş hesaba cədvəl göstərmir', async () => {
    getMyExams.mockResolvedValue({ session, state: 'unverified', student: null, items: [] });
    show();
    expect(await screen.findByText(/təsdiqlənməyib/)).toBeTruthy();
  });
});
