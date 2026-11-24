import { MessagingError, TwilioSmsSender, maskEmail, maskPhone } from './messaging.js';

describe('masking', () => {
  it('masks phones and emails for logs', () => {
    expect(maskPhone('+919876543210')).toBe('+91******3210');
    expect(maskEmail('anjali@example.com')).toBe('a***@example.com');
  });
});

describe('TwilioSmsSender', () => {
  const sid = 'AC' + 'a'.repeat(32);

  it('posts a form-encoded message with basic auth', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ sid: 'SM1' }), { status: 201 }));
    await new TwilioSmsSender(sid, 'token-123', 'MG' + 'b'.repeat(32), fetchImpl as never).send('+919876543210', 'hello');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`);
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${Buffer.from(`${sid}:token-123`).toString('base64')}`,
    );
    const body = init.body as URLSearchParams;
    expect(body.get('To')).toBe('+919876543210');
    expect(body.get('MessagingServiceSid')).toBe('MG' + 'b'.repeat(32));
  });

  it('raises a MessagingError without echoing the message body', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ code: 21211, message: 'Invalid To' }), { status: 400 }));
    const sender = new TwilioSmsSender(sid, 'token-123', 'MG' + 'b'.repeat(32), fetchImpl as never);
    await expect(sender.send('+910000', 'Your code is 123456')).rejects.toThrow(MessagingError);
    await expect(sender.send('+910000', 'Your code is 123456')).rejects.not.toThrow(/123456/);
  });
});
