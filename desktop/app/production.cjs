const { readFile, writeFile, rename, rm } = require('node:fs/promises');

const header = 'X-Zantra-Production-Station';
const credential = /^[A-Za-z0-9_-]{43}$/;

function makeProductionWorker({ request, printing, file, busy, onWork, protect = (value) => value, unprotect = (value) => value }) {
  let token;
  let running = false;
  let nextCheck = 0;
  const ready = readFile(file, 'utf8').then((value) => {
    const secret = unprotect(value);
    if (credential.test(secret)) token = secret;
  }).catch(() => {});
  const call = (endpoint, body, secret = token) => request('/api/production' + endpoint, { body, headers: { [header]: secret } });
  const report = (job, action) => call(`/station/jobs/${job.id}`, { lease: job.lease, action });
  return {
    header: () => token,
    async pair(secret) {
      await ready;
      if (typeof secret !== 'string' || !credential.test(secret)) throw new Error('Código de estação inválido.');
      const station = await request('/api/production/station/pair', { body: { code: secret } });
      if (!credential.test(station?.secret)) throw new Error('Não foi possível autorizar a estação.');
      await writeFile(file + '.tmp', protect(station.secret), { mode: 0o600 });
      await rename(file + '.tmp', file);
      token = station.secret;
      nextCheck = 0;
      return { id: station.id, locationId: station.locationId };
    },
    async status() {
      await ready;
      if (!token) return null;
      return call('/station');
    },
    async unpair() {
      await ready;
      if (running) throw new Error('Aguarde o envio em andamento.');
      await rm(file, { force: true });
      token = undefined;
    },
    async tick() {
      if (!token || running || busy() || Date.now() < nextCheck) return;
      running = true;
      try {
        const queues = (await printing.list()).filter((item) => !item.offline).slice(0, 100).map((item) => item.name);
        if (busy()) return;
        const job = await call('/station/claim', { queues });
        if (!job || busy()) return;
        await onWork(async () => {
          await report(job, 'start');
          let status = 'sent';
          try { await printing.printProduction(job.queue, job.ticket, job.reprint); }
          catch (error) { status = error.beforeSpool || error.spoolRejected ? 'failed' : 'uncertain'; }
          await report(job, status);
        });
      } catch {
        // Offline, expired session or temporary fault: no local retry after handing off to Windows.
        nextCheck = Date.now() + 15_000;
      } finally { running = false; }
    },
  };
}

module.exports = { makeProductionWorker, header };
