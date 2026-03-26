/**
 * Account / user commands for Higgsfield.ai.
 * Uses Clerk session data for user info.
 */
import { cli, Strategy } from '../../registry.js';
import { navigateToGenerator, getClerkUser } from './utils.js';

cli({
  site: 'higgsfield',
  name: 'me',
  description: 'Show current Higgsfield.ai user account info',
  domain: 'higgsfield.ai',
  strategy: Strategy.COOKIE,
  args: [],
  columns: ['field', 'value'],
  func: async (page) => {
    await navigateToGenerator(page);
    const u = await getClerkUser(page);
    return [
      { field: 'ID', value: u.id ?? '' },
      { field: 'Email', value: u.email ?? '' },
      { field: 'Name', value: [u.firstName, u.lastName].filter(Boolean).join(' ') || '' },
      { field: 'Username', value: u.username ?? '' },
      { field: 'Created', value: u.createdAt ? new Date(u.createdAt).toISOString().split('T')[0] : '' },
    ];
  },
});
