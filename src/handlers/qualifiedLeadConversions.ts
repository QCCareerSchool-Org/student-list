import type { Request, Response } from 'express';
import { hashEmail, hashPhone } from '../hash.js';
import { getLeadRequestsBySchool } from '../leads.js';
import { getQualifiedLeads } from '../qualifiedLeads.js';
import { leadSchoolNames } from '../schools.js';
import { sendCsv } from './sendCsv.js';

/** Offline conversions: people who requested a brochure again, at least 24 hours later, in the last 90 days */
export const qualifiedLeadConversions = async (req: Request, res: Response): Promise<void> => {
  const slug = String(req.params.schoolSlug);
  const schoolName = Object.hasOwn(leadSchoolNames, slug) ? leadSchoolNames[slug] : undefined;
  if (schoolName === undefined) {
    res.status(404).send('Unknown school');
    return;
  }

  const leads = getQualifiedLeads(await getLeadRequestsBySchool(schoolName), new Date());

  // Columns are mapped to fields in Google Ads Data Manager; only Email and Phone Number are hashed
  sendCsv(
    res,
    `${slug}-qualified-leads.csv`,
    [
      'Email',
      'Phone Number',
      'Google Click ID',
      'GBRAID',
      'WBRAID',
      'User IP Address',
      'User Agent',
      'Session Attributes',
      'Conversion Time',
      'Order ID',
    ],
    leads.map(l => [
      hashEmail(l.email),
      hashPhone(l.phone),
      l.gclid,
      l.gbraid,
      l.wbraid,
      l.ipAddress,
      l.userAgent,
      l.sessionAttributes,
      l.qualifiedAt,
      l.leadId,
    ]),
  );
};
