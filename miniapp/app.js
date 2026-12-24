(() => {
  const telegram = window.Telegram?.WebApp;
  telegram?.ready();
  telegram?.expand();

  const API_BASE = document.querySelector('meta[name="api-base"]')?.content || '';
  const content = document.getElementById('content');
  const title = document.getElementById('page-title');
  const userLabel = document.getElementById('user-label');
  const notice = document.getElementById('notice');
  let initData = telegram?.initData || '';

  async function api(path) {
    if (!initData) throw new Error('Open Sullivan from its Telegram bot to authenticate.');
    const response = await fetch(API_BASE + path, {
      headers: { Authorization: 'tma ' + initData },
      cache: 'no-store'
    });
    if (!response.ok) throw new Error(response.status === 401 ? 'Telegram session invalid or expired. Reopen the Mini App.' : 'Could not load workspace data.');
    return response.json();
  }

  async function apiPost(path, payload) {
    if (!initData) throw new Error('Open Sullivan from its Telegram bot to authenticate.');
    const response = await fetch(API_BASE + path, {
      method: 'POST',
      headers: { Authorization: 'tma ' + initData, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const messages = { ai_billing_not_configured: 'AI billing is not configured yet.', ai_not_configured: 'Groq API key is not configured on the server.', insufficient_tokens: 'You do not have enough Sullivan tokens.', rate_limited: 'Too many requests. Please wait a minute.', ai_user_daily_limit: 'You have reached your daily AI limit for your plan.', ai_global_daily_limit: 'Sullivan has reached today’s shared AI capacity. Try again tomorrow.', invalid_prompt: 'Enter a prompt of up to 3,000 characters.' };
      throw new Error(messages[data.error] || 'AI generation failed. Please try again.');
    }
    return data;
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  async function loadOverview() {
    const [me, overview] = await Promise.all([api('/api/me'), api('/api/overview')]);
    const user = me.user;
    userLabel.textContent = user.firstName || ('User ' + user.telegramId);
    document.getElementById('plan-value').textContent = overview.plan;
    document.getElementById('token-value').textContent = overview.tokens;
    document.getElementById('channel-value').textContent = overview.channelCount;
    document.getElementById('scheduled-value').textContent = overview.scheduledCount;
    notice.textContent = 'Connected securely through Telegram.';
  }

  async function showView(view) {
    document.querySelectorAll('[data-view]').forEach((button) => button.classList.toggle('active', button.dataset.view === view));
    const labels = { overview: 'Overview', ai: 'AI Studio', posts: 'Posts', channels: 'Channels', calendar: 'Calendar', analytics: 'Analytics', subscription: 'Subscription', settings: 'Settings' };
    title.textContent = labels[view] || 'Overview';
    if (view === 'ai') {
      content.innerHTML = `<div class="welcome"><div><p class="eyebrow">SULLIVAN INTELLIGENCE</p><h2>Make your next <span>post stand out.</span></h2><p>Describe what you want to publish. Review and edit the generated result before using it.</p></div><div class="orb">✦</div></div><section class="metric"><label for="ai-prompt">YOUR PROMPT</label><textarea id="ai-prompt" rows="6" maxlength="3000" placeholder="Example: Write an engaging Telegram post announcing our new product…"></textarea><button class="quick-card" id="ai-generate" type="button"><strong>✦ Generate content · 10 tokens</strong><small>Uses your Sullivan token balance</small></button><p class="notice" id="ai-status">Loading your daily AI allowance…</p><div id="ai-result"></div></section>`;
      api('/api/ai/quota').then((quota) => { const status = document.getElementById('ai-status'); if (status) status.textContent = 'Daily allowance: ' + quota.remaining + '/' + quota.dailyLimit + ' generations remaining.'; }).catch(() => {});
      return;
    }
    if (view === 'overview') {
      content.innerHTML = '<div class="empty">Loading workspace…</div>';
      content.innerHTML = `<div class="welcome"><div><p class="eyebrow">YOUR CONTENT WORKSPACE</p><h2>Publish with <span>precision.</span></h2><p>Manage your channels, prepare posts and keep your publishing schedule in control.</p></div><div class="orb">S</div></div><div class="metric-grid"><article class="metric"><span>PLAN</span><strong id="plan-value">—</strong><small>Your current subscription</small></article><article class="metric"><span>AVAILABLE TOKENS</span><strong id="token-value">—</strong><small>AI usage balance</small></article><article class="metric"><span>CONNECTED CHANNELS</span><strong id="channel-value">—</strong><small>Channels you manage</small></article><article class="metric"><span>SCHEDULED POSTS</span><strong id="scheduled-value">—</strong><small>Waiting to be published</small></article></div><p class="notice" id="notice">Loading…</p>`;
      await loadOverview();
      return;
    }
    if (view === 'channels' || view === 'posts') {
      content.innerHTML = '<div class="empty">Loading…</div>';
      const result = await api(view === 'channels' ? '/api/channels' : '/api/posts');
      const items = view === 'channels' ? result.channels : result.posts;
      if (view === 'channels') {
        const botInfo = await api('/api/bot-info');
        const addAction = `<div class="section-heading"><div><p class="eyebrow">TELEGRAM DESTINATIONS</p><h2>Connected channels</h2></div><a class="action-link" href="${escapeHtml(botInfo.addChannelUrl)}" target="_blank" rel="noopener">＋ Add channel</a></div>`;
        const list = items.length ? '<div class="data-list">' + items.map((item) =>
          `<article class="data-row"><div><strong>${escapeHtml(item.name)}</strong><div class="notice">${item.username ? '@' + escapeHtml(item.username) : escapeHtml(item.telegramChatId)}</div></div><span class="channel-state">${item.canPost ? 'Posting enabled' : 'Check permissions'}</span></article>`).join('') + '</div>'
          : '<div class="empty">No channel connected yet. Add Sullivan as an administrator to a channel, then return here. Telegram will synchronize it automatically.</div>';
        content.innerHTML = addAction + list;
      } else {
        content.innerHTML = items.length ? '<div class="data-list">' + items.map((item) =>
          `<article class="data-row"><div><strong>Post #${escapeHtml(item.id)}</strong><div class="notice">Channel ${escapeHtml(item.channelTelegramId)} · ${escapeHtml(new Date(item.scheduledAt).toLocaleString())}</div></div><span>${escapeHtml(item.status)}</span></article>`).join('') + '</div>' : '<div class="empty">No scheduled posts yet. Create and schedule posts in the Sullivan Telegram bot.</div>';
      }
      return;
    }
    const messages = {
      calendar: 'Calendar view will be connected after the scheduling workflow is implemented.',
      analytics: 'Analytics will only show metrics that Telegram makes available.',
      subscription: 'Your current plan and token balance are available on Overview. Billing management is not enabled yet.',
      settings: 'Account, appearance, language, AI preferences and security settings are not enabled yet.'
    };
    content.innerHTML = '<div class="empty">' + escapeHtml(messages[view] || 'Coming soon.') + '</div>';
  }

  document.getElementById('navigation').addEventListener('click', (event) => {
    const button = event.target.closest('[data-view]');
    if (!button) return;
    showView(button.dataset.view).catch((error) => {
      content.innerHTML = '<div class="empty error">' + escapeHtml(error.message) + '</div>';
    });
  });
  content.addEventListener('click', async (event) => {
    const generateButton = event.target.closest('#ai-generate');
    if (generateButton) {
      const prompt = document.getElementById('ai-prompt')?.value || '';
      const status = document.getElementById('ai-status');
      const resultBox = document.getElementById('ai-result');
      if (!prompt.trim()) { status.textContent = 'Write a prompt first.'; return; }
      generateButton.disabled = true;
      status.textContent = 'Generating…';
      resultBox.innerHTML = '';
      try {
        const data = await apiPost('/api/ai/generate', { prompt });
        resultBox.innerHTML = `<article class="metric"><span>GENERATED DRAFT</span><p>${escapeHtml(data.result).replace(/\\n/g, '<br>')}</p><button type="button" class="quick-card" id="ai-copy"><strong>Copy result</strong></button></article>`;
        status.textContent = data.balance === null ? 'Generated · Owner account' : `Generated · ${data.tokenCost} tokens used · ${data.balance} remaining · ${data.quota.remaining}/${data.quota.dailyLimit} AI generations left today`;
      } catch (error) { status.textContent = error.message; }
      finally { generateButton.disabled = false; }
      return;
    }
    if (event.target.closest('#ai-copy')) {
      const text = document.querySelector('#ai-result article p')?.innerText || '';
      try { await navigator.clipboard.writeText(text); document.getElementById('ai-status').textContent = 'Copied.'; }
      catch { document.getElementById('ai-status').textContent = 'Copy is unavailable in this browser.'; }
      return;
    }
    const button = event.target.closest('[data-view]');
    if (button) showView(button.dataset.view).catch((error) => {
      content.innerHTML = '<div class="empty error">' + escapeHtml(error.message) + '</div>';
    });
  });

  showView('overview').catch((error) => {
    userLabel.textContent = 'Not connected';
    content.innerHTML = '<div class="empty error">' + escapeHtml(error.message) + '</div>';
  });
})();
