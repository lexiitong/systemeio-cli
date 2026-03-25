import { cli, Strategy } from '../../registry.js';
import { sioList, sioFetch } from './utils.js';

cli({
  site: 'systemeio',
  name: 'funnels',
  description: 'List sales funnels',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of funnels to return' },
    { name: 'active', type: 'bool', help: 'Filter active funnels only' },
  ],
  columns: ['id', 'name', 'currency', 'active', 'createdAt', 'url'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const params: Record<string, string | number | boolean> = {};
    if (args.active) params['filter[isActive]'] = 'true';
    const items = await sioList(page, '/customer/funnels/list', {
      limit: Number(args.limit),
      params,
    });
    return (items as any[]).map((f: any) => ({
      id: f.id,
      name: f.name,
      currency: f.currency,
      active: f.active ? 'yes' : 'no',
      createdAt: f.createdAt?.split('T')[0] ?? '',
      url: f.viewLinkUrl ?? '',
    }));
  },
});

cli({
  site: 'systemeio',
  name: 'funnel-detail',
  description: 'Get funnel details',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'funnel-id', positional: true, required: true, help: 'Funnel ID' },
  ],
  columns: ['id', 'name', 'currency', 'active', 'domain', 'paymentMethods', 'createdAt', 'url'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const f = await sioFetch(page, `/customer/funnels/${args['funnel-id']}`) as any;
    return [{
      id: f.id,
      name: f.name,
      currency: f.currency,
      active: f.active ? 'yes' : 'no',
      domain: f.domain?.domainName ?? '',
      paymentMethods: (f.paymentMethods || []).join(', '),
      createdAt: f.createdAt?.split('T')[0] ?? '',
      url: f.viewLinkUrl ?? '',
    }];
  },
});

cli({
  site: 'systemeio',
  name: 'funnel-steps',
  description: 'List funnel steps',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'funnel-id', positional: true, required: true, help: 'Funnel ID' },
  ],
  columns: ['id', 'type', 'name'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioFetch(page, `/customer/funnels/${args['funnel-id']}/steps/list`) as any[];
    return (Array.isArray(items) ? items : []).map((s: any) => ({
      id: s.id,
      type: s.type,
      name: s.name,
    }));
  },
});

cli({
  site: 'systemeio',
  name: 'funnel-stats',
  description: 'Get funnel statistics per step (page views, opt-ins, sales, revenue)',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'funnel-id', positional: true, required: true, help: 'Funnel ID' },
  ],
  columns: ['name', 'pageViews', 'optIns', 'optInRate', 'sales', 'salesRate', 'revenue', 'earningPerView'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const result = await sioFetch(page, `/customer/funnels/${args['funnel-id']}/stats`) as any;
    const items = result?.items || [];
    const currency = result?.currency ?? 'eur';
    const symbol = currency === 'eur' ? '€' : currency === 'usd' ? '$' : currency.toUpperCase();

    const rows = (items as any[]).map((s: any) => ({
      name: s.name,
      pageViews: s.pageViewsUnique,
      optIns: s.optInAll,
      optInRate: s.optInRate ? `${(s.optInRate * 100).toFixed(0)}%` : '-',
      sales: s.salesCount || '-',
      salesRate: s.salesRate ? `${(s.salesRate * 100).toFixed(0)}%` : '-',
      revenue: s.salesGrossSum ? `${symbol}${(s.salesGrossSum / 100).toFixed(2)}` : '-',
      earningPerView: s.earningPerViewUnique ? `${symbol}${(s.earningPerViewUnique / 100).toFixed(2)}` : '-',
    }));

    // Add totals row
    if (result?.commonGross !== undefined) {
      rows.push({
        name: '── TOTAL',
        pageViews: '',
        optIns: '',
        optInRate: '',
        sales: '',
        salesRate: '',
        revenue: `${symbol}${(result.commonGross / 100).toFixed(2)}`,
        earningPerView: result.commonAverageInOrder ? `${symbol}${(result.commonAverageInOrder / 100).toFixed(2)} avg` : '',
      });
    }

    return rows;
  },
});
