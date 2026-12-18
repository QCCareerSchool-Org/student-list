import type { Request, Response } from 'express';
import { hashEmail, hashPhone } from '../hash.js';
import { getLeadRequestsBySchool } from '../leads.js';
import { getSecondRequesters } from '../qualifiedLeads.js';
import { leadSchoolNames } from '../schools.js';
import { sendCsv } from './sendCsv.js';

/** Customer Match list of everyone who has ever requested a brochure again at least 24 hours later */
export const secondRequestList = async (req: Request, res: Response): Promise<void> => {
  const slug = String(req.params.schoolSlug);
  const schoolName = Object.hasOwn(leadSchoolNames, slug) ? leadSchoolNames[slug] : undefined;
  if (schoolName === undefined) {
    res.status(404).send('Unknown school');
    return;
  }

  const people = getSecondRequesters(await getLeadRequestsBySchool(schoolName));

  // Gmail normalization can make different addresses one person, so keep one row per hashed email.
  // Names and zips aren't in the leads database, so Country, which only matches with them, is left out.
  const rows = new Map<string, (string | null)[]>();
  for (const p of people) {
    const email = hashEmail(p.email);
    if (email && !rows.has(email)) {
      rows.set(email, [ email, hashPhone(p.phone) ]);
    }
  }

  sendCsv(res, `${slug}-second-requests.csv`, [ 'Email', 'Phone' ], [ ...rows.values() ]);
};
