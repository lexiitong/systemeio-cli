import { cli, Strategy } from '../../registry.js';
import { sioList } from './utils.js';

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
  name: 'newsletters',
  description: 'List sent newsletters',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of newsletters to return' },
  ],
  columns: ['id', 'subject', 'fromName', 'sent', 'scheduledAt', 'tags'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/mailing/newsletters/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((n: any) => {
      const email = n.mailing?.currentEmail || {};
      return {
        id: n.id,
        subject: email.subject ?? '',
        fromName: email.fromName ?? '',
        sent: n.sent ? 'yes' : 'no',
        scheduledAt: n.scheduledAt?.split('T')[0] ?? '',
        tags: (n.tags || []).map((t: any) => t.name).join(', '),
      };
    });
  },
});
