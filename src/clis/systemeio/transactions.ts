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
  columns: ['id', 'type', 'customer', 'product', 'amount', 'currency', 'date'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/payment/transactions/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((t: any) => {
      const invoice = t.invoice || {};
      const payment = invoice.payment || t.payment || {};
      const customer = invoice.customer || {};
      const productName = payment.paymentItems?.[0]?.orderItem?.productName
        ?? payment.paymentItems?.[0]?.orderItem?.funnelStep?.name
        ?? '';
      return {
        id: t.id,
        type: t.transactionType,
        customer: customer.fullName || customer.email || '',
        product: productName,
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
  columns: ['id', 'customer', 'status', 'processor', 'createdAt'],
  func: async (page, args) => {
    await page.goto('https://systeme.io/dashboard');
    const items = await sioList(page, '/customer/payment/subscriptions/list', {
      limit: Number(args.limit),
    });
    return (items as any[]).map((s: any) => ({
      id: s.id,
      customer: s.customer?.email ?? '',
      status: s.status,
      processor: s.paymentProcessor ?? '',
      createdAt: s.createdAt?.split('T')[0] ?? '',
    }));
  },
});
