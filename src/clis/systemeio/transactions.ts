import { cli, Strategy } from '../../registry.js';
import { sioList } from './utils.js';

cli({
  site: 'systemeio',
  name: 'transactions',
  description: 'List sales transactions',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of transactions to return' },
  ],
  columns: ['id', 'type', 'customer', 'offer', 'amount', 'currency', 'date'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/payment/transactions/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((t: any) => {
      const invoice = t.invoice || {};
      const payment = invoice.payment || t.payment || {};
      const customer = invoice.customer || {};
      const orderItem = payment.paymentItems?.[0]?.orderItem;
      const offerName = orderItem?.pricePlan?.name
        ?? orderItem?.pricePlan?.innerName
        ?? '';
      return {
        id: t.id,
        type: t.transactionType,
        customer: customer.fullName || customer.email || '',
        offer: offerName,
        amount: payment.total != null ? (payment.total / 100).toFixed(2) : '',
        currency: payment.currency ?? '',
        date: payment.paidAt?.split('T')[0] ?? t.transactionDate?.split('T')[0] ?? '',
      };
    });
  },
});

cli({
  site: 'systemeio',
  name: 'subscriptions',
  description: 'List active subscriptions',
  domain: 'systeme.io',
  strategy: Strategy.COOKIE,
  args: [
    { name: 'limit', type: 'int', default: 50, help: 'Number of subscriptions to return' },
  ],
  columns: ['id', 'processor', 'date', 'status', 'name', 'email', 'plan', 'amount', 'interval'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/payment/subscriptions/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((s: any) => {
      const customer = s.customer || {};
      const subItem = s.subscriptionItems?.[0]?.orderItem;
      const pricePlan = subItem?.pricePlan;
      const recurring = pricePlan?.recurringOptions;
      return {
        id: s.id,
        processor: s.paymentProcessor ?? '',
        date: s.createdAt?.split('T')[0] ?? '',
        status: s.status ?? '',
        name: customer.fullName || '',
        email: customer.email ?? '',
        plan: pricePlan?.name ?? '',
        amount: pricePlan?.amount != null ? `${(pricePlan.amount / 100).toFixed(2)} ${pricePlan.currency ?? ''}` : '',
        interval: recurring ? `${recurring.intervalCount ?? 1}/${recurring.interval ?? ''}` : '',
      };
    });
  },
});
