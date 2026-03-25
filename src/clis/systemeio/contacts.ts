import { cli, Strategy } from '../../registry.js';
import { sioList, sioFetch } from './utils.js';

cli({
  site: 'systemeio',
  name: 'contacts',
  description: 'List contacts',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of contacts to return' },
  ],
  columns: ['id', 'email', 'firstName', 'registeredAt', 'tags', 'unsubscribed', 'bounced'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/contact/contacts/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((c: any) => {
      const firstName = c.fieldValues?.find((f: any) => f.contactField?.slug === 'first_name')?.value
        ?? c.firstName ?? '';
      return {
        id: c.id,
        email: c.email,
        firstName,
        registeredAt: c.registeredAt?.split('T')[0] ?? '',
        tags: (c.tags || []).map((t: any) => t.name).join(', '),
        unsubscribed: c.unsubscribed ? 'yes' : 'no',
        bounced: c.bounced ? 'yes' : 'no',
      };
    });
  },
});

cli({
  site: 'systemeio',
  name: 'contacts-count',
  description: 'Get total contact count',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [],
  columns: ['count', 'limitExceeded'],
  func: async (page) => {
    await page.goto('https://systeme.io/dashboard');
    const result = await sioFetch(page, '/customer/contact/contacts/count') as any;
    return [{ count: result.count, limitExceeded: result.limitExceeded ? 'yes' : 'no' }];
  },
});

cli({
  site: 'systemeio',
  name: 'contact-fields',
  description: 'List custom contact fields',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [],
  columns: ['id', 'fieldName', 'slug'],
  func: async (page) => {
    await page.goto('https://systeme.io/dashboard');
    return sioList(page, '/customer/contact/fields/list');
  },
});
