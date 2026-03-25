import { cli, Strategy } from '../../registry.js';
import { sioFetch } from './utils.js';

cli({
  site: 'systemeio',
  name: 'me',
  description: 'Show current user account info',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [],
  columns: ['field', 'value'],
  func: async (page) => {
    await page.goto('https://systeme.io/dashboard');
    const u = await sioFetch(page, '/user/user-data') as any;
    return [
      { field: 'ID', value: u.id },
      { field: 'Name', value: `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() },
      { field: 'Country', value: u.country },
      { field: 'Plan', value: u.userPlanId },
      { field: 'Subdomain', value: u.subdomain },
      { field: 'Roles', value: (u.roles || []).join(', ') },
      { field: 'Timezone', value: u.timezone },
      { field: 'Created', value: u.createdAt?.split('T')[0] ?? '' },
      { field: 'Locale', value: u.dashboardLocale },
    ];
  },
});

cli({
  site: 'systemeio',
  name: 'domains',
  description: 'List user domains',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [],
  columns: ['id', 'name', 'isDefault'],
  func: async (page) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioFetch(page, '/customer/user-domains') as any[];
    return (Array.isArray(items) ? items : []).map((d: any) => ({
      id: d.id,
      name: d.name,
      isDefault: d.isDefault ? 'yes' : 'no',
    }));
  },
});

cli({
  site: 'systemeio',
  name: 'notifications',
  description: 'List notifications',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [],
  columns: ['id', 'type', 'read', 'date', 'message'],
  func: async (page) => {
    await page.goto('https://systeme.io/dashboard');
    const result = await sioFetch(page, '/notification-center/notifications') as any;
    return (result?.items || []).map((n: any) => ({
      id: n.id,
      type: n.eventType,
      read: n.read ? 'yes' : 'no',
      date: n.createdAt?.split('T')[0] ?? '',
      message: (n.message || '').replace(/<[^>]+>/g, '').substring(0, 100),
    }));
  },
});
