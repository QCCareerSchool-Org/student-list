const escape = (value: string | null | undefined): string => {
  if (value === null || value === undefined) {
    return '';
  }
  return /[",\r\n]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value;
};

export const toCsv = (headers: string[], rows: (string | null)[][]): string =>
  [headers, ...rows].map(row => row.map(escape).join(',')).join('\r\n') + '\r\n';
