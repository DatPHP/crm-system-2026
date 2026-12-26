import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

const sendMock = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({ emails: { send: sendMock } })),
}));

function makeConfig(values: Record<string, string | undefined>) {
  return { get: jest.fn((k: string) => values[k]) } as unknown as ConfigService;
}

type SentMail = { from: string; to: string; subject: string; html: string };
const lastMail = () => sendMock.mock.calls.at(-1)[0] as SentMail;

describe('MailService', () => {
  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    sendMock.mockResolvedValue({ data: { id: 'email-1' }, error: null });
  });

  describe('without RESEND_API_KEY', () => {
    it('skips sending and does not throw', async () => {
      const service = new MailService(makeConfig({}));
      await expect(
        service.sendWelcomeEmail('John', 'john@example.com'),
      ).resolves.toBeUndefined();
      expect(sendMock).not.toHaveBeenCalled();
    });
  });

  describe('with RESEND_API_KEY', () => {
    let service: MailService;

    beforeEach(() => {
      service = new MailService(
        makeConfig({
          RESEND_API_KEY: 're_test',
          MAIL_FROM: 'CRM <noreply@crm.test>',
          FRONTEND_URL: 'https://crm.test/',
        }),
      );
    });

    it('falls back to default sender and frontend URL', async () => {
      const fallback = new MailService(
        makeConfig({ RESEND_API_KEY: 're_test' }),
      );
      await fallback.sendWelcomeEmail('John', 'john@example.com');
      expect(lastMail().from).toBe('CRM System <onboarding@resend.dev>');
      expect(lastMail().html).toContain('https://crm-system-2026.vercel.app');
    });

    it('sendWelcomeEmail() renders the welcome template', async () => {
      await service.sendWelcomeEmail('John', 'john@example.com');
      const mail = lastMail();
      expect(mail).toMatchObject({
        from: 'CRM <noreply@crm.test>',
        to: 'john@example.com',
        subject: '👋 Welcome to CRM System',
      });
      expect(mail.html).toContain('John');
      expect(mail.html).toContain('https://crm.test');
    });

    it('sendOrderConfirmation() lists items and total', async () => {
      await service.sendOrderConfirmation('john@example.com', {
        orderCode: 'ORD-20260101-001',
        customerName: 'John',
        customerEmail: 'john@example.com',
        items: [
          {
            productTitle: 'iPhone',
            quantity: 2,
            unitPrice: 500,
            subtotal: 1000,
          },
        ],
        totalPrice: 1000,
        createdAt: new Date('2026-01-01'),
      });
      const mail = lastMail();
      expect(mail.subject).toBe(
        '✅ [CRM System] Order Confirmed — ORD-20260101-001',
      );
      expect(mail.html).toContain('iPhone');
      expect(mail.html).toContain('$1,000.00');
    });

    it.each([
      ['PAID', '💳 Payment Confirmed — ORD-1'],
      ['COMPLETED', '✅ Order Completed — ORD-1'],
      ['CANCELLED', '❌ Order Cancelled — ORD-1'],
      ['PENDING', '📦 Order Update — ORD-1'],
    ])(
      'sendOrderStatusUpdate(%s) uses subject "%s"',
      async (status, subject) => {
        await service.sendOrderStatusUpdate(
          'john@example.com',
          'John',
          'ORD-1',
          status,
          'Acme',
        );
        expect(lastMail().subject).toBe(`[Acme] ${subject}`);
        expect(lastMail().html).toContain('ORD-1');
        expect(lastMail().html).toContain('<h1>Acme</h1>');
      },
    );

    it('brands order emails with the company and escapes user data', async () => {
      await service.sendOrderConfirmation(
        'x@example.com',
        {
          orderCode: 'ORD-1',
          customerName: '<script>alert(1)</script>',
          customerEmail: 'x@example.com',
          items: [
            {
              productTitle: '<b>Hack</b>',
              quantity: 1,
              unitPrice: 1,
              subtotal: 1,
            },
          ],
          totalPrice: 1,
          createdAt: new Date('2026-01-01'),
        },
        'Công ty <A&B>',
      );
      const mail = lastMail();
      expect(mail.subject).toContain('[Công ty <A&B>]');
      expect(mail.html).toContain('Công ty &lt;A&amp;B&gt;');
      expect(mail.html).not.toContain('<script>');
      expect(mail.html).not.toContain('<b>Hack</b>');
      expect(mail.html).not.toContain('CRM System');
    });

    it('sendResetPassword() includes the reset link with token', async () => {
      await service.sendResetPassword('John', 'john@example.com', 'tok123');
      const mail = lastMail();
      expect(mail.subject).toBe('🔐 Reset Your Password — CRM System');
      expect(mail.html).toContain('tok123');
    });

    it('does not throw when Resend returns an error', async () => {
      sendMock.mockResolvedValue({ data: null, error: { message: 'bad' } });
      await expect(
        service.sendWelcomeEmail('John', 'john@example.com'),
      ).resolves.toBeUndefined();
    });

    it('does not throw when Resend rejects', async () => {
      sendMock.mockRejectedValue(new Error('network'));
      await expect(
        service.sendWelcomeEmail('John', 'john@example.com'),
      ).resolves.toBeUndefined();
    });
  });
});
