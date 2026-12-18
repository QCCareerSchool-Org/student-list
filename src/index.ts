import express from 'express';
import { basicAuth } from './auth.js';
import { config } from './config.js';
import { crmPool, leadsPool } from './db.js';
import { customerList } from './handlers/customerList.js';
import { leadConversions } from './handlers/leadConversions.js';
import { qualifiedLeadConversions } from './handlers/qualifiedLeadConversions.js';
import { secondRequestList } from './handlers/secondRequestList.js';

const app = express();
app.disable('x-powered-by');

app.get('/health', (_req, res) => {
  res.send('ok');
});

// Login can be skipped for local development, but never on Vercel
if (process.env.VERCEL || process.env.NODE_ENV !== 'develop') {
  app.use(basicAuth(config.auth.username, config.auth.password));
}

app.get('/lists/:schoolSlug.csv', customerList);
app.get('/lists/students/:schoolSlug.csv', customerList);
app.get('/lists/second-requests/:schoolSlug.csv', secondRequestList);
app.get('/conversions/leads/:schoolSlug.csv', leadConversions);
app.get('/conversions/qualified-leads/:schoolSlug.csv', qualifiedLeadConversions);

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
