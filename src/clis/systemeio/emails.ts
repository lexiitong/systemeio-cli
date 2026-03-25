import { cli, Strategy } from '../../registry.js';
import { sioList, sioFetch } from './utils.js';
import type { IPage } from '../../types.js';

cli({
  site: 'systemeio',
  name: 'campaigns',
  description: 'List email campaigns',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of campaigns to return' },
  ],
  columns: ['id', 'name', 'steps', 'senderEmail', 'createdAt'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/mailing/campaigns/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((c: any) => ({
      id: c.id,
      name: c.name,
      steps: c.stepCount,
      senderEmail: c.senderEmailAddress ?? '',
      createdAt: c.createdAt?.split('T')[0] ?? '',
    }));
  },
});

cli({
  site: 'systemeio',
  name: 'campaign-steps',
  description: 'List steps in an email campaign (subject, delay, contacts, mailing ID)',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'campaign-id', positional: true, required: true, help: 'Campaign ID' },
  ],
  columns: ['stepId', 'subject', 'delay', 'contacts', 'mailingId', 'active'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, `/customer/mailing/campaigns/${args['campaign-id']}/steps/list`, {
      limit: 50,
    });
    return (items as any[]).map((s: any) => {
      const delaySec = s.delayFromPreviousStep || 0;
      let delay: string;
      if (delaySec >= 86400) delay = `${Math.round(delaySec / 86400)}d`;
      else if (delaySec >= 3600) delay = `${Math.round(delaySec / 3600)}h`;
      else if (delaySec >= 60) delay = `${Math.round(delaySec / 60)}m`;
      else delay = delaySec > 0 ? `${delaySec}s` : 'immediate';

      return {
        stepId: s.id,
        subject: s.mailing?.currentEmail?.subject ?? '',
        delay,
        contacts: s.contactsCount ?? 0,
        mailingId: s.mailing?.id ?? '',
        active: s.isActive ? 'yes' : 'no',
      };
    });
  },
});

cli({
  site: 'systemeio',
  name: 'newsletters',
  description: 'List newsletters with send stats (emails sent, opened, clicks)',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of newsletters to return' },
  ],
  columns: ['id', 'subject', 'mailingId', 'emailsSent', 'opened', 'clicks', 'scheduledAt', 'tags'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/mailing/newsletters/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((n: any) => {
      const email = n.mailing?.currentEmail || {};
      const stats = n.stats || {};
      return {
        id: n.id,
        subject: email.subject ?? '',
        mailingId: n.mailing?.id ?? '',
        emailsSent: stats.emailsSent ?? 0,
        opened: stats.emailsOpened ?? 0,
        clicks: stats.clicks ?? 0,
        scheduledAt: n.scheduledAt?.split('T')[0] ?? '',
        tags: (n.tags || []).map((t: any) => t.name).join(', '),
      };
    });
  },
});

/**
 * Scrape email statistics from the mailing stats page.
 * This is SSR-rendered so we must navigate and parse the DOM.
 * Works for both newsletter and campaign email mailings.
 */
async function scrapeMailingStats(page: IPage, mailingId: string): Promise<Record<string, string>[]> {
  await page.goto(`https://systeme.io/dashboard/mailing/${mailingId}/statistics`);
  await new Promise(r => setTimeout(r, 6000));

  const raw = await page.evaluate(`
    (() => {
      const text = document.body.innerText;
      const stats = {};

      // Subject — second h2 on the page (first is "Email statistics")
      const h2s = document.querySelectorAll('h2');
      for (const h of h2s) {
        const t = h.textContent?.trim();
        if (t && t !== 'Email statistics' && !/^[\\d,]+$/.test(t)) {
          stats.subject = t;
          break;
        }
      }

      // Total emails sent — pattern: "N\\nEmails"
      const emailsMatch = text.match(/([\\d,]+)\\s*\\nEmails/);
      if (emailsMatch) stats.emailsSent = emailsMatch[1].replace(/,/g, '');

      // Open rate — "Open rate\\n25.15% (1219)"
      const openMatch = text.match(/Open rate\\n([\\d.]+)%\\s*\\((\\d+)\\)/);
      if (openMatch) { stats.openRate = openMatch[1] + '%'; stats.opened = openMatch[2]; }

      // Click rate
      const clickMatch = text.match(/Click rate\\n([\\d.]+)%\\s*\\((\\d+)\\)/);
      if (clickMatch) { stats.clickRate = clickMatch[1] + '%'; stats.clicked = clickMatch[2]; }

      // Spam report rate
      const spamMatch = text.match(/Spam report rate\\n([\\d.]+)%\\s*\\((\\d+)\\)/);
      if (spamMatch) { stats.spamRate = spamMatch[1] + '%'; stats.spamReports = spamMatch[2]; }

      // Bounced rate
      const bounceMatch = text.match(/Bounced rate\\n([\\d.]+)%\\s*\\((\\d+)\\)/);
      if (bounceMatch) { stats.bouncedRate = bounceMatch[1] + '%'; stats.bounced = bounceMatch[2]; }

      return JSON.stringify(stats);
    })()
  `) as string;

  const stats = JSON.parse(raw);
  return [
    { metric: 'Subject', value: stats.subject ?? '' },
    { metric: 'Emails Sent', value: stats.emailsSent ?? '0' },
    { metric: 'Open Rate', value: stats.openRate ?? '-', count: stats.opened ?? '' },
    { metric: 'Click Rate', value: stats.clickRate ?? '-', count: stats.clicked ?? '' },
    { metric: 'Bounced Rate', value: stats.bouncedRate ?? '-', count: stats.bounced ?? '' },
    { metric: 'Spam Report Rate', value: stats.spamRate ?? '-', count: stats.spamReports ?? '' },
  ];
}

cli({
  site: 'systemeio',
  name: 'mailing-stats',
  description: 'Get detailed email statistics (open rate, click rate, bounces, spam reports)',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'mailing-id', positional: true, required: true, help: 'Mailing ID (from newsletters or campaign-steps mailingId column)' },
  ],
  columns: ['metric', 'value', 'count'],
  func: async (page, args) => {
    return scrapeMailingStats(page, String(args['mailing-id']));
  },
});
