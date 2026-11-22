import { postGuestMessage } from '@/lib/guestApi';
import { need } from './db';

export interface ContactPayload { name: string; email: string; subject: string; message: string; website?: string; captchaToken?: string }

export async function sendContactMessage(p: ContactPayload) {
  need();
  await postGuestMessage({
    kind: 'contact',
    name: p.name.trim(),
    email: p.email.trim(),
    subject: p.subject.trim(),
    message: p.message.trim(),
    website: p.website ?? '',
    ...(p.captchaToken ? { captchaToken: p.captchaToken } : {}),
  });
}
