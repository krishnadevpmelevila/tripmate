import { redactContactDetails } from './redact.js';

describe('redactContactDetails', () => {
  it.each([
    ['Call me on 98765 43210', 'Call me on [number hidden]'],
    ['my no is +91-98765-43210 ok', 'my no is [number hidden] ok'],
    ['email anjali.k@example.com', 'email [email hidden]'],
  ])('masks %s', (input, out) => {
    expect(redactContactDetails(input)).toEqual({ text: out, redacted: true });
  });

  it('leaves normal messages alone', () => {
    for (const t of ["I'm at the pickup", 'Gate 2, 8:05', 'Room 1204 in tower 3']) {
      expect(redactContactDetails(t)).toEqual({ text: t, redacted: false });
    }
  });
});
