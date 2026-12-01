const BAHT_AMOUNT = /^(\d+)(?:\.(\d{1,2}))?$/;

export function bahtTextToSatang(text: string): number | null {
  const match = BAHT_AMOUNT.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}
