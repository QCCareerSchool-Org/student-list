import express from 'express';
import { basicAuth } from './auth.js';
import { config } from './config.js';
import { toCsv } from './csv.js';
import { crmPool, leadsPool } from './db.js';
import { hashEmail, hashName, hashPhone } from './hash.js';
import { getLeadRequestsBySchool } from './leads.js';
import { getQualifiedLeads } from './qualifiedLeads.js';
import { leadSchoolNames, schools } from './schools.js';
import { getCustomersBySchool } from './students.js';

const app = express();
app.disable('x-powered-by');

app.get('/health', (_req, res) => {
  res.send('ok');
});

// Login can be skipped for local development, but never on Vercel
if (process.env.VERCEL || process.env.NODE_ENV !== 'develop') {
  app.use(basicAuth(config.auth.username, config.auth.password));
}

app.get('/lists/:schoolSlug.csv', async (req, res) => {
  const slug = String(req.params.schoolSlug);
  const schoolId = Object.hasOwn(schools, slug) ? schools[slug] : undefined;
  if (schoolId === undefined) {
    res.status(404).send('Unknown school');
    return;
  }

  const customers = await getCustomersBySchool(schoolId);

  // Google Ads Customer Match column headers; Country and Zip must not be hashed
  const csv = toCsv(
    [ 'Email', 'Phone', 'First Name', 'Last Name', 'Country', 'Zip' ],
    customers.map(c => [
      hashEmail(c.email),
      hashPhone(c.phone),
      hashName(c.firstName),
      hashName(c.lastName),
      c.country,
      c.zip?.trim() || null,
    ]),
  );

  res
    .type('text/csv; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="${slug}.csv"`)
    .set('Cache-Control', 'no-store')
    .send(csv);
});

/** Offline conversions: people who requested a brochure again, at least 24 hours later, in the last 90 days */
app.get('/conversions/qualified-leads/:schoolSlug.csv', async (req, res) => {
  const slug = String(req.params.schoolSlug);
  const schoolName = Object.hasOwn(leadSchoolNames, slug) ? leadSchoolNames[slug] : undefined;
  if (schoolName === undefined) {
    res.status(404).send('Unknown school');
    return;
  }

  const leads = getQualifiedLeads(await getLeadRequestsBySchool(schoolName), new Date());

  // Columns are mapped to fields in Google Ads Data Manager; only Email and Phone Number are hashed
  const csv = toCsv(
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

  res
    .type('text/csv; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="${slug}-qualified-leads.csv"`)
    .set('X-Total-Count', String(leads.length))
    .set('Cache-Control', 'no-store')
    .send(csv);
});

// Vercel imports the default export; only listen on a port when running locally.
if (!process.env.VERCEL) {
  const server = app.listen(config.port, () => {
    console.log(`Listening on port ${config.port}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      void Promise.all([ crmPool.end(), leadsPool.end() ]).then(() => process.exit(0));
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

export default app;
