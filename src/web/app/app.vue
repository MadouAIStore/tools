<template>
  <div class="site">
    <header class="site-header">
      <NuxtLink to="/tools" class="site-brand">MadouAI Tools</NuxtLink>
      <nav aria-label="Tools navigation">
        <NuxtLink to="/tools/ai-reset">AI resets</NuxtLink>
        <NuxtLink to="/tools/2fa">2FA</NuxtLink>
        <NuxtLink to="/tools/outlook">Outlook</NuxtLink>
        <NuxtLink to="/tools/gmail">Gmail</NuxtLink>
      </nav>
    </header>
    <NuxtPage />
    <AppToaster />
  </div>
</template>
