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
    const labels = { overview: 'Overview', posts: 'Posts', channels: 'Channels', calendar: 'Calendar', analytics: 'Analytics', subscription: 'Subscription', settings: 'Settings' };
    title.textContent = labels[view] || 'Overview';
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
      content.innerHTML = items.length ? '<div class="data-list">' + items.map((item) => view === 'channels'
        ? `<article class="data-row"><div><strong>${escapeHtml(item.name)}</strong><div class="notice">${item.username ? '@' + escapeHtml(item.username) : escapeHtml(item.telegramChatId)}</div></div><span>${item.canPost ? 'Can post' : 'Check permissions'}</span></article>`
        : `<article class="data-row"><div><strong>Post #${escapeHtml(item.id)}</strong><div class="notice">Channel ${escapeHtml(item.channelTelegramId)} · ${escapeHtml(new Date(item.scheduledAt).toLocaleString())}</div></div><span>${escapeHtml(item.status)}</span></article>`).join('') + '</div>' : '<div class="empty">Nothing here yet.</div>';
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
  content.addEventListener('click', (event) => {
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
