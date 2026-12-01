const BAHT_AMOUNT = /^(\d+)(?:\.(\d{1,2}))?$/;

export function satangToBahtText(satang: number): string {
  const satangPart = satang % 100;
  const baht = String((satang - satangPart) / 100);
  return satangPart === 0 ? baht : baht + '.' + String(satangPart).padStart(2, '0');
}

export function bahtTextToSatang(text: string): number | null {
  const match = BAHT_AMOUNT.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}
