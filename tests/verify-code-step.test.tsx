import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const h = vi.hoisted(() => ({ verify: vi.fn(), resend: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ verifySignupCode: h.verify, resendSignupCode: h.resend }) }));

import { VerifyCodeStep } from '@/pages/auth/VerifyCodeStep';

const setup = () => {
  const onVerified = vi.fn();
  const onBack = vi.fn();
  render(<VerifyCodeStep email="stu@example.com" onVerified={onVerified} onBack={onBack} />);
  return { onVerified, onBack };
};

beforeEach(() => { h.verify.mockReset(); h.resend.mockReset(); });

describe('Qeydiyyat kodu mərhələsi', () => {
  it('düzgün kod: təsdiqlənir və hesab açılır (onVerified çağırılır)', async () => {
    h.verify.mockResolvedValue(undefined);
    const { onVerified } = setup();
    await userEvent.type(screen.getByLabelText('Təsdiq kodu'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Təsdiqlə' }));
    expect(h.verify).toHaveBeenCalledWith('stu@example.com', '123456');
    expect(onVerified).toHaveBeenCalledTimes(1);
  });

  it('yalnız rəqəm qəbul edilir, 6 simvoldan artıq yazılmır', async () => {
    setup();
    const input = screen.getByLabelText('Təsdiq kodu') as HTMLInputElement;
    await userEvent.type(input, '12a3-45678');
    expect(input.value).toBe('123456');
  });

  it('6 rəqəm yazılmayıbsa xəta göstərilir və sorğu göndərilmir', async () => {
    setup();
    await userEvent.type(screen.getByLabelText('Təsdiq kodu'), '123');
    await userEvent.click(screen.getByRole('button', { name: 'Təsdiqlə' }));
    expect(await screen.findByText('6 rəqəmli kodu daxil edin.')).toBeInTheDocument();
    expect(h.verify).not.toHaveBeenCalled();
  });

  it('yanlış kod: Azərbaycan dilində xəta, hesab açılmır', async () => {
    h.verify.mockRejectedValue({ code: 'otp_expired', message: 'Token has expired or is invalid' });
    const { onVerified } = setup();
    await userEvent.type(screen.getByLabelText('Təsdiq kodu'), '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Təsdiqlə' }));
    expect(await screen.findByText(/Kod yanlışdır və ya müddəti bitib/)).toBeInTheDocument();
    expect(onVerified).not.toHaveBeenCalled();
  });

  it('"Yenidən göndər" ilk 60 saniyə qeyri-aktivdir (spam qarşısı)', () => {
    setup();
    expect(screen.getByRole('button', { name: /Kodu yenidən göndər \(\d+ san\)/ })).toBeDisabled();
    expect(h.resend).not.toHaveBeenCalled();
  });

  it('geri qayıt düyməsi onBack çağırır', async () => {
    const { onBack } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'geri qayıdın' }));
    expect(onBack).toHaveBeenCalled();
  });
});
