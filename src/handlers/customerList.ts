import type { Request, Response } from 'express';
import { hashEmail, hashName, hashPhone, normalizeZip } from '../hash.js';
import { schools } from '../schools.js';
import { getCustomersBySchool } from '../students.js';
import { sendCsv } from './sendCsv.js';

/** Customer Match list of students with a valid enrollment at the school */
export const customerList = async (req: Request, res: Response): Promise<void> => {
  const slug = String(req.params.schoolSlug);
  const schoolId = Object.hasOwn(schools, slug) ? schools[slug] : undefined;
  if (schoolId === undefined) {
    res.status(404).send('Unknown school');
    return;
  }

  const customers = await getCustomersBySchool(schoolId);

  // Google Ads Customer Match column headers; Country and Zip must not be hashed
  sendCsv(
    res,
    `${slug}.csv`,
    [ 'Email', 'Phone', 'First Name', 'Last Name', 'Country', 'Zip' ],
    customers.map(c => [
      hashEmail(c.email),
      hashPhone(c.phone),
      hashName(c.firstName),
      hashName(c.lastName),
      c.country,
      normalizeZip(c.zip, c.country),
    ]),
  );
};
