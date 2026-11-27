import express from 'express';
import { basicAuth } from './auth.js';
import { config } from './config.js';
import { toCsv } from './csv.js';
import { pool } from './db.js';
import { hashEmail, hashName, hashPhone } from './hash.js';
import { schools } from './schools.js';
import { getCustomersBySchool } from './students.js';

const app = express();
app.disable('x-powered-by');

app.get('/health', (_req, res) => {
  res.send('ok');
});

app.use(basicAuth(config.auth.username, config.auth.password));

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

// Vercel imports the default export; only listen on a port when running locally.
if (!process.env.VERCEL) {
  const server = app.listen(config.port, () => {
    console.log(`Listening on port ${config.port}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      void pool.end().then(() => process.exit(0));
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

export default app;
