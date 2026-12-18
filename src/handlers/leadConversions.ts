import type { Request, Response } from 'express';
import { hashEmail, hashPhone } from '../hash.js';
import { getRecentLeadRequestsBySchool } from '../leads.js';
import { getLeadConversions, WINDOW_DAYS } from '../qualifiedLeads.js';
import { leadSchoolNames } from '../schools.js';
import { sendCsv } from './sendCsv.js';

/** Offline conversions: every brochure request in the last 90 days */
export const leadConversions = async (req: Request, res: Response): Promise<void> => {
  const slug = String(req.params.schoolSlug);
  const schoolName = Object.hasOwn(leadSchoolNames, slug) ? leadSchoolNames[slug] : undefined;
  if (schoolName === undefined) {
    res.status(404).send('Unknown school');
    return;
  }

  const leads = getLeadConversions(await getRecentLeadRequestsBySchool(schoolName, WINDOW_DAYS), new Date());

  // Columns are mapped to fields in Google Ads Data Manager; only Email and Phone Number are hashed
  sendCsv(
    res,
    `${slug}-leads.csv`,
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
      l.createdAt,
      l.leadId,
    ]),
  );
};
