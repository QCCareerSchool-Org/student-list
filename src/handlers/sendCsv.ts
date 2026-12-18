import type { Response } from 'express';
import { toCsv } from '../csv.js';

/** Send rows as a CSV download that is never cached. The X-Total-Count header gives the number of rows. */
export const sendCsv = (res: Response, filename: string, headers: string[], rows: (string | null)[][]): void => {
  res
    .type('text/csv; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="${filename}"`)
    .set('X-Total-Count', String(rows.length))
    .set('Cache-Control', 'no-store')
    .send(toCsv(headers, rows));
};
