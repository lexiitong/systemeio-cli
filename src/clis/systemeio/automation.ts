import { cli, Strategy } from '../../registry.js';
import { sioList } from './utils.js';

cli({
  site: 'systemeio',
  name: 'rules',
  description: 'List automation rules',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of rules to return' },
  ],
  columns: ['id', 'trigger', 'action', 'active', 'createdAt'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/automation/rules/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((r: any) => {
      const trigger = r.triggers?.[0];
      const action = r.actions?.[0];
      const triggerLabel = trigger
        ? `${trigger.type}${trigger.funnelStep ? ` (${trigger.funnelStep.funnel?.name})` : ''}`
        : '';
      const actionLabel = action
        ? `${action.type}${action.course ? ` → ${action.course.name}` : ''}${action.tag ? ` → ${action.tag.name}` : ''}`
        : '';
      return {
        id: r.id,
        trigger: triggerLabel,
        action: actionLabel,
        active: r.active ? 'yes' : 'no',
        createdAt: r.createdAt?.split('T')[0] ?? '',
      };
    });
  },
});

cli({
  site: 'systemeio',
  name: 'workflows',
  description: 'List workflows',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of workflows to return' },
  ],
  columns: ['id', 'name', 'active', 'createdAt'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/workflows/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((w: any) => ({
      id: w.id,
      name: w.name,
      active: w.active ? 'yes' : 'no',
      createdAt: w.createdAt?.split('T')[0] ?? '',
    }));
  },
});
