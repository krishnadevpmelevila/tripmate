/**
 * Keeps contact details out of chat so coordination stays in the app (and reports have context).
 * Masks phone numbers (8+ digits, allowing separators) and email addresses.
 */
export function redactContactDetails(text: string): { text: string; redacted: boolean } {
  let redacted = false;
  const out = text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, () => {
      redacted = true;
      return '[email hidden]';
    })
    .replace(/(?:\+?\d[\s().-]*){8,}\d/g, () => {
      redacted = true;
      return '[number hidden]';
    });
  return { text: out, redacted };
}
