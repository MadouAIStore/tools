export const ACCOUNT_TOOL_GROUPS = [
  {
    title: 'tools.signInGroup',
    tools: [{ path: '/tools/2fa', key: 'totp', icon: 'lucide:shield-ellipsis', where: 'local' }],
  },
  {
    title: 'tools.mailGroup',
    tools: [
      { path: '/tools/outlook', key: 'outlook', icon: 'lucide:mailbox', where: 'relay' },
      { path: '/tools/gmail', key: 'gmail', icon: 'lucide:mail', where: 'relayGoogle' },
    ],
  },
] as const

export const RESET_TOOL = { path: '/tools/ai-reset', title: 'aiReset.title', summary: 'tools.resetIntro' } as const
