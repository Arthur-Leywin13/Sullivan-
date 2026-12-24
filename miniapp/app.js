(() => {
  const telegram = window.Telegram && window.Telegram.WebApp;
  if (telegram && typeof telegram.ready === 'function') telegram.ready();
  if (telegram && typeof telegram.expand === 'function') telegram.expand();

  const apiBaseMeta = document.querySelector('meta[name="api-base"]');
  const API_BASE = apiBaseMeta ? apiBaseMeta.content : '';
  const content = document.getElementById('content');
  const bootStatus = document.getElementById('boot-status');
  if (bootStatus && bootStatus.parentNode) bootStatus.parentNode.removeChild(bootStatus);
  const title = document.getElementById('page-title');
  const userLabel = document.getElementById('user-label');
  const notice = document.getElementById('notice');
  let initData = telegram && telegram.initData ? telegram.initData : '';
  let analyticsRange = 30;
  let postSubmitMode = 'schedule';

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
      const messages = { invalid_media: 'Choose a valid JPG, PNG or WebP image.', media_too_large: 'The image must be smaller than 8 MB.', media_upload_failed: 'Telegram could not process this image. Try another file.', invalid_settings: 'Check your settings and try again.', invalid_default_channel: 'Choose a channel connected to your account with posting permission.', invalid_analytics_range: 'Choose a supported analytics range.', ai_billing_not_configured: 'AI billing is not configured yet.', ai_not_configured: 'Groq API key is not configured on the server.', insufficient_tokens: 'You do not have enough Sullivan tokens.', rate_limited: 'Too many requests. Please wait a minute.', ai_user_daily_limit: 'You have reached your daily AI limit for your plan.', ai_global_daily_limit: 'Sullivan has reached today’s shared AI capacity. Try again tomorrow.', invalid_prompt: 'Enter a prompt of up to 3,000 characters.', invalid_buttons: 'Check button labels and HTTP(S) URLs.', post_send_failed: 'Send failed or is uncertain. Check Telegram before retrying; any repeats may already be scheduled.', invalid_post: 'Check the message, repeat interval and publication date.', channel_not_available: 'This channel is not connected or Sullivan cannot post there.' };
      throw new Error(messages[data.error] || data.error || 'The request could not be completed. Please try again.');
    }
    return data;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function zonedLocalDateTimeToUtc(value, timeZone) {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
    if (!match) throw new Error('Choose a valid publication date and time.');
    const [year, month, day, hour, minute] = match.slice(1).map(Number);
    const target = Date.UTC(year, month - 1, day, hour, minute);
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    });
    let guess = target;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map((part) => [part.type, part.value]));
      const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
      const difference = target - represented;
      guess += difference;
      if (difference === 0) break;
    }
    const check = Object.fromEntries(formatter.formatToParts(new Date(guess)).map((part) => [part.type, part.value]));
    if (Number(check.year) !== year || Number(check.month) !== month || Number(check.day) !== day || Number(check.hour) !== hour || Number(check.minute) !== minute) {
      throw new Error('That local time does not exist in the selected timezone because of a clock change.');
    }
    return new Date(guess);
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
        const addAction = `<div class="section-heading"><div><p class="eyebrow">TELEGRAM DESTINATIONS</p><h2>Connected channels</h2></div><button type="button" class="action-link" data-open-telegram-url="${escapeHtml(botInfo.addChannelUrl)}">＋ Add channel</button></div>`;
        const list = items.length ? '<div class="data-list">' + items.map((item) =>
          `<article class="data-row"><div><strong>${escapeHtml(item.name)}</strong><div class="notice">${item.username ? '@' + escapeHtml(item.username) : escapeHtml(item.telegramChatId)}</div></div><span class="channel-state">${item.canPost ? 'Posting enabled' : 'Check permissions'}</span></article>`).join('') + '</div>'
          : '<div class="empty">No channel connected yet. Add Sullivan as an administrator to a channel, then return here. Telegram will synchronize it automatically.</div>';
        content.innerHTML = addAction + list;
      } else {
        const [channelResult, settingsResult] = await Promise.all([api('/api/channels'), api('/api/settings')]);
        const eligible = channelResult.channels.filter((channel) => channel.canPost);
        const preferredChannelId = settingsResult.settings.preferredChannelTelegramId;
        const form = eligible.length ? `<section class="metric post-composer"><p class="eyebrow">PUBLISHING</p><h2>Create a post</h2><form id="schedule-form" data-timezone="${escapeHtml(settingsResult.settings.timeZone)}"><label for="post-channel">Destination channel</label><select id="post-channel" required>${eligible.map((channel) => `<option value="${escapeHtml(channel.telegramChatId)}" ${String(preferredChannelId || '') === String(channel.telegramChatId) ? 'selected' : ''}>${escapeHtml(channel.name)}</option>`).join('')}</select><label for="post-ai-prompt">AI writing instructions (optional)</label><textarea id="post-ai-prompt" rows="2" maxlength="2500" placeholder="Describe the post or the rewrite…"></textarea><button type="button" class="quick-card" id="post-ai-generate">✦ Generate / rewrite message · 10 tokens</button><small class="notice">Each generation uses 10 tokens and your daily allowance.</small><label for="post-text">Message</label><textarea id="post-text" rows="5" maxlength="4000" required placeholder="Write your Telegram post…"></textarea><label for="post-image">Image (optional)</label><input id="post-image" type="file" accept="image/jpeg,image/png,image/webp"><small class="notice">Add a JPG, PNG or WebP image (maximum 8 MB).</small><div id="post-image-preview-wrap" hidden><img id="post-image-preview" alt="Selected post image" style="display:block;max-width:100%;max-height:240px;object-fit:contain;border-radius:12px;margin-top:10px"></div><div id="post-buttons"></div><button type="button" class="quick-card" id="add-url-button">+ Add URL button</button><div id="post-variants"></div><button type="button" class="quick-card" id="add-variant">+ Add repeat with different wording</button><label for="repeat-interval" id="repeat-label" hidden>Minutes between posts</label><input id="repeat-interval" type="number" min="1" max="43200" value="1440" hidden><label for="post-time">Publication date and time (${escapeHtml(settingsResult.settings.timeZone)})</label><input id="post-time" type="datetime-local"><button class="action-button" type="submit" data-mode="now">Send now</button><button class="action-button" type="submit" data-mode="schedule">Schedule post</button><p class="notice" id="post-status">Your text and optional image will be published automatically at the selected time.</p></form></section>` : '<div class="empty">Connect a channel and give Sullivan permission to post before scheduling content.</div>';
        const list = items.length ? '<div class="data-list">' + items.map((item) =>
          `<article class="data-row"><div><strong>Post #${escapeHtml(item.id)}</strong><div class="notice">Channel ${escapeHtml(item.channelTelegramId)} · ${escapeHtml(new Date(item.scheduledAt).toLocaleString())}</div></div><span>${escapeHtml(item.status)}</span></article>`).join('') + '</div>' : '<div class="empty">No scheduled posts yet.</div>';
        content.innerHTML = form + '<div class="section-heading"><div><p class="eyebrow">CONTENT QUEUE</p><h2>Scheduled posts</h2></div></div>' + list;
      }
      return;
    }
    if (view === 'subscription') {
      content.innerHTML = '<div class="empty">Loading token packs…</div>';
      const [me, packResult] = await Promise.all([api('/api/me'), api('/api/token-packs')]);
      const cards = packResult.packs.map((pack) => `<article class="metric token-pack"><p class="eyebrow">${escapeHtml(pack.name.toUpperCase())}</p><h2>${Number(pack.tokens).toLocaleString()} tokens</h2><strong>${pack.stars} ⭐</strong><button type="button" class="action-button" data-buy-pack="${escapeHtml(pack.id)}">Buy with Telegram Stars</button></article>`).join('');
      content.innerHTML = `<div class="welcome"><div><p class="eyebrow">TOKEN BALANCE</p><h2>${Number(me.user.tokens).toLocaleString()} <span>tokens</span></h2><p>Choose a pack and complete the invoice in your Telegram chat. Tokens are credited only after Telegram confirms the payment.</p></div><div class="orb">⭐</div></div><div class="metric-grid token-pack-grid">${cards}</div><p class="notice" id="payment-status">Telegram Stars (XTR) only. No card details or external payment provider.</p>`;
      return;
    }
    if (view === 'calendar') {
      content.innerHTML = '<div class="empty">Loading your publishing calendar…</div>';
      const result = await api('/api/posts');
      const posts = [...result.posts].sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
      if (!posts.length) {
        content.innerHTML = '<section class="metric"><div class="section-heading"><div><p class="eyebrow">PUBLISHING CALENDAR</p><h2>Upcoming schedule</h2></div><button type="button" class="action-button" data-view="posts">Create a scheduled post</button></div><div class="empty">No scheduled posts yet. Create a post to see it here.</div></section>';
        return;
      }
      const rows = posts.map((post) => `<article class="data-row"><div><strong>${escapeHtml(new Date(post.scheduledAt).toLocaleString())}</strong><div class="notice">Post #${escapeHtml(post.id)} · Channel ${escapeHtml(post.channelTelegramId)}</div></div><span class="channel-state">${escapeHtml(post.status)}</span></article>`).join('');
      content.innerHTML = `<section class="metric"><div class="section-heading"><div><p class="eyebrow">PUBLISHING CALENDAR</p><h2>Upcoming schedule</h2></div><button type="button" class="action-button" data-view="posts">Manage posts</button></div><div class="data-list">${rows}</div></section>`;
      return;
    }
    if (view === 'analytics') {
      content.innerHTML = '<div class="empty">Loading analytics…</div>';
      const data = await api('/api/analytics?days=' + analyticsRange);
      const metrics = [
        ['TOTAL POSTS', data.totals.total],
        ['PUBLISHED', data.totals.sent],
        ['SCHEDULED', data.totals.scheduled],
        ['FAILED', data.totals.failed]
      ];
      const cards = metrics.map(([label, value]) => `<article class="metric"><span>${label}</span><strong>${value}</strong><small>All time</small></article>`).join('');
      const maxSent = Math.max(1, ...data.activity.map((point) => point.sent));
      const bars = data.activity.map((point) => `<div class="activity-bar"><span title="${escapeHtml(point.date)}: ${point.sent} published" style="height:${Math.max(3, Math.round(point.sent / maxSent * 100))}%"></span><small>${escapeHtml(point.date.slice(5))}</small></div>`).join('');
      const channelRows = data.channels.length ? data.channels.map((channel) => `<article class="data-row"><div><strong>${escapeHtml(channel.name)}</strong><div class="notice">${channel.total} posts · ${channel.sent} published · ${channel.scheduled} scheduled · ${channel.failed} failed</div></div><span class="channel-state">${channel.total ? Math.round(channel.sent / channel.total * 100) : 0}% sent</span></article>`).join('') : '<div class="empty">No channel activity yet.</div>';
      content.innerHTML = `<div class="metric-grid analytics-grid">${cards}</div><section class="metric"><div class="section-heading"><div><p class="eyebrow">PUBLISHING ACTIVITY</p><h2>Last ${analyticsRange} days</h2></div><select id="analytics-range" aria-label="Analytics date range"><option value="7" ${analyticsRange === 7 ? 'selected' : ''}>7 days</option><option value="30" ${analyticsRange === 30 ? 'selected' : ''}>30 days</option><option value="90" ${analyticsRange === 90 ? 'selected' : ''}>90 days</option></select><span class="notice">Timezone: ${escapeHtml(data.timeZone)}</span></div><div class="activity-chart">${bars}</div><p class="notice">Daily successful publications. Telegram Bot API does not provide reliable channel post view counts here.</p></section><section class="metric analytics-channels"><div class="section-heading"><div><p class="eyebrow">CHANNEL BREAKDOWN</p><h2>Performance by channel</h2></div></div><div class="data-list">${channelRows}</div></section>`;
      return;
    }
    if (view === 'settings') {
      content.innerHTML = '<div class="empty">Loading settings…</div>';
      const [result, channelResult] = await Promise.all([api('/api/settings'), api('/api/channels')]);
      const settings = result.settings;
      const channelOptions = ['<option value="">No default channel</option>'].concat(channelResult.channels.filter((channel) => channel.canPost).map((channel) => `<option value="${escapeHtml(channel.telegramChatId)}" ${String(settings.preferredChannelTelegramId || '') === String(channel.telegramChatId) ? 'selected' : ''}>${escapeHtml(channel.name)}</option>`)).join('');
      content.innerHTML = `<form class="metric settings-form" id="settings-form"><p class="eyebrow">WORKSPACE PREFERENCES</p><h2>General settings</h2><label for="settings-language">Language</label><select id="settings-language"><option value="en" ${settings.language === 'en' ? 'selected' : ''}>English</option><option value="fr" ${settings.language === 'fr' ? 'selected' : ''}>Français</option><option value="es" ${settings.language === 'es' ? 'selected' : ''}>Español</option><option value="hi" ${settings.language === 'hi' ? 'selected' : ''}>हिन्दी</option></select><label for="settings-timezone">Timezone (IANA)</label><input id="settings-timezone" maxlength="80" value="${escapeHtml(settings.timeZone)}" placeholder="America/Port-au-Prince" required><p class="notice">Used for analytics dates and workspace time preferences.</p><label for="settings-default-channel">Default publishing channel</label><select id="settings-default-channel">${channelOptions}</select><div class="settings-toggle"><label><input id="settings-notifications" type="checkbox" ${settings.notificationsEnabled ? 'checked' : ''}> Enable Telegram notifications</label></div><div class="settings-toggle"><label><input id="settings-sent" type="checkbox" ${settings.notifyOnPostSent ? 'checked' : ''}> Notify me when a post is published</label></div><div class="settings-toggle"><label><input id="settings-failed" type="checkbox" ${settings.notifyOnPostFailed ? 'checked' : ''}> Notify me when a post fails</label></div><button class="action-button" type="submit">Save settings</button><p class="notice" id="settings-status">Your preferences are saved to your Sullivan account and shared with the bot.</p></form><section class="metric settings-note"><p class="eyebrow">ACCESS & SECURITY</p><h2>Channel permissions</h2><p class="notice">Sullivan can publish only to channels where it is an administrator and Telegram confirms posting permission. Removing the bot from a channel automatically disconnects it.</p></section>`;
      return;
    }
    const messages = {
      calendar: 'Calendar view will be connected after the scheduling workflow is implemented.',
      analytics: 'Analytics will only show metrics that Telegram makes available.',
      subscription: 'Your current plan and token balance are available on Overview. Billing management is not enabled yet.',
      settings: 'Settings are unavailable.'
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
  content.addEventListener('change', (event) => {
    if (event.target.id === 'post-image') {
      const file = event.target.files && event.target.files[0];
      const previewWrap = document.getElementById('post-image-preview-wrap');
      const preview = document.getElementById('post-image-preview');
      if (!file) { if (previewWrap) previewWrap.hidden = true; return; }
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 8 * 1024 * 1024) {
        event.target.value = '';
        if (previewWrap) previewWrap.hidden = true;
        const status = document.getElementById('post-status');
        if (status) status.textContent = 'Choose a JPG, PNG or WebP image smaller than 8 MB.';
        return;
      }
      if (preview) preview.src = URL.createObjectURL(file);
      if (previewWrap) previewWrap.hidden = false;
      const status = document.getElementById('post-status');
      if (status) status.textContent = 'Image selected. It will be uploaded when you schedule the post.';
      return;
    }
    if (event.target.id !== 'analytics-range') return;
    analyticsRange = Number(event.target.value);
    showView('analytics').catch((error) => {
      content.innerHTML = '<div class="empty error">' + escapeHtml(error.message) + '</div>';
    });
  });
  content.addEventListener('submit', async (event) => {
    if (event.target.id === 'settings-form') {
      event.preventDefault();
      const status = document.getElementById('settings-status');
      const button = event.target.querySelector('button[type="submit"]');
      button.disabled = true;
      status.textContent = 'Saving preferences…';
      try {
        await apiPost('/api/settings', {
          language: document.getElementById('settings-language').value,
          timeZone: document.getElementById('settings-timezone').value.trim(),
          preferredChannelTelegramId: document.getElementById('settings-default-channel').value || null,
          notificationsEnabled: document.getElementById('settings-notifications').checked,
          notifyOnPostSent: document.getElementById('settings-sent').checked,
          notifyOnPostFailed: document.getElementById('settings-failed').checked
        });
        status.textContent = 'Settings saved successfully.';
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
      }
      return;
    }
    if (event.target.id !== 'schedule-form') return;
    event.preventDefault();
    const status = document.getElementById('post-status');
    const button = event.target.querySelector('button[type="submit"]');
    const mode = postSubmitMode;
    postSubmitMode = 'schedule';
    let scheduledAt;
    try { scheduledAt = mode === 'now' ? new Date() : zonedLocalDateTimeToUtc(document.getElementById('post-time').value, event.target.dataset.timezone || 'UTC'); }
    catch (error) { status.textContent = error.message; return; }
    const submitButtons = event.target.querySelectorAll('button[type="submit"]');
    submitButtons.forEach(b => { b.disabled = true; });
    status.textContent = 'Preparing your post…';
    try {
      let mediaFileId = null;
      const imageInput = document.getElementById('post-image');
      const imageFile = imageInput && imageInput.files ? imageInput.files[0] : null;
      if (imageFile) {
        if (!/^image\/(jpeg|png|webp)$/.test(imageFile.type) || imageFile.size > 8 * 1024 * 1024) throw new Error('Choose a JPG, PNG or WebP image smaller than 8 MB.');
        status.textContent = 'Uploading image to Telegram…';
        const imageData = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
          reader.onerror = () => reject(new Error('Could not read the selected image.'));
          reader.readAsDataURL(imageFile);
        });
        const uploaded = await apiPost('/api/media', { mimeType: imageFile.type, fileName: imageFile.name, imageBase64: imageData });
        mediaFileId = uploaded.fileId;
      }
      status.textContent = 'Saving scheduled post…';
      await apiPost('/api/posts', {
        channelTelegramId: document.getElementById('post-channel').value,
        text: document.getElementById('post-text').value,
        scheduledAt: scheduledAt.toISOString(),
        mediaFileId, mode,
        buttons: Array.from(document.querySelectorAll('.url-button-row')).map(row => ({ text: row.querySelector('.url-text').value, url: row.querySelector('.url-url').value })),
        variants: Array.from(document.querySelectorAll('.variant-text')).map(el => el.value),
        intervalMinutes: Number(document.getElementById('repeat-interval').value)
      });
      status.textContent = mode === 'now' ? 'Post sent successfully.' : 'Post scheduled successfully.';
      await showView('posts');
    } catch (error) {
      status.textContent = error.message;
      submitButtons.forEach(b => { b.disabled = false; });
    }
  });

  content.addEventListener('click', async (event) => {
    const target = event.target;
    const submitMode = target.closest('[data-mode]');
    if (submitMode) { postSubmitMode = submitMode.dataset.mode; return; }
    if (target.closest('#add-url-button')) {
      const list = document.getElementById('post-buttons');
      if (list.children.length >= 5) return;
      const row = document.createElement('div');
      row.className = 'url-button-row';
      row.innerHTML = '<label>Button text<input class="url-text" maxlength="64" required></label><label>URL<input class="url-url" type="url" placeholder="https://example.com" required></label><button type="button" class="remove-composer-row">Remove button</button>';
      list.appendChild(row); return;
    }
    if (target.closest('#add-variant')) {
      const list = document.getElementById('post-variants');
      if (list.children.length >= 5) return;
      const row = document.createElement('div');
      row.className = 'variant-row';
      row.innerHTML = '<label>Repeat wording<textarea class="variant-text" rows="4" maxlength="4000" required></textarea></label><button type="button" class="ai-variant">✦ Generate variation · 10 tokens</button><button type="button" class="remove-composer-row">Remove repeat</button>';
      list.appendChild(row);
      document.getElementById('repeat-interval').hidden = false;
      document.getElementById('repeat-label').hidden = false;
      return;
    }
    if (target.closest('.remove-composer-row')) {
      const row = target.closest('.url-button-row, .variant-row');
      if (row) row.parentNode.removeChild(row);
      if (!document.getElementById('post-variants').children.length) {
        document.getElementById('repeat-interval').hidden = true;
        document.getElementById('repeat-label').hidden = true;
      }
      return;
    }
    const aiComposer = target.closest('#post-ai-generate, .ai-variant');
    if (aiComposer) {
      const status = document.getElementById('post-status');
      const message = document.getElementById('post-text');
      const prompt = document.getElementById('post-ai-prompt').value.trim();
      const variant = aiComposer.classList.contains('ai-variant');
      if (!prompt && !message.value.trim()) { status.textContent = 'Enter instructions or a message first.'; return; }
      const instruction = variant ? 'Rewrite this Telegram post with different wording, preserving its meaning. Return only the post.\n' + message.value + '\nInstructions: ' + prompt : 'Write or rewrite a Telegram post. Return only the post.\nInstructions: ' + prompt + '\nExisting text: ' + message.value;
      aiComposer.disabled = true;
      status.textContent = 'Generating with AI…';
      try {
        const data = await apiPost('/api/ai/generate', { prompt: instruction.slice(0, 3000) });
        const field = variant ? aiComposer.closest('.variant-row').querySelector('.variant-text') : message;
        field.value = data.result;
        status.textContent = data.balance === null ? 'Generated · Owner account' : 'Generated · ' + data.tokenCost + ' tokens used · ' + data.balance + ' remaining';
      } catch (error) { status.textContent = error.message; }
      finally { aiComposer.disabled = false; }
      return;
    }

    const telegramLinkButton = event.target.closest('[data-open-telegram-url]');
    if (telegramLinkButton) {
      const url = telegramLinkButton.dataset.openTelegramUrl;
      try {
        if (telegram && typeof telegram.openTelegramLink === 'function') telegram.openTelegramLink(url);
        else window.location.href = url;
      } catch (error) {
        window.location.href = url;
      }
      return;
    }
    const packButton = event.target.closest('[data-buy-pack]');
    if (packButton) {
      const status = document.getElementById('payment-status');
      packButton.disabled = true;
      if (status) status.textContent = 'Creating your Telegram Stars invoice…';
      try {
        await apiPost('/api/payments/invoice', { packId: packButton.dataset.buyPack });
        if (status) status.textContent = 'Invoice sent to your Telegram chat. Complete the payment there; your tokens will be credited automatically after Telegram confirms it.';
      } catch (error) {
        if (status) status.textContent = error.message;
        packButton.disabled = false;
      }
      return;
    }
    const generateButton = event.target.closest('#ai-generate');
    if (generateButton) {
      const promptElement = document.getElementById('ai-prompt');
      const prompt = promptElement ? promptElement.value : '';
      const status = document.getElementById('ai-status');
      const resultBox = document.getElementById('ai-result');
      if (!prompt.trim()) { status.textContent = 'Write a prompt first.'; return; }
      generateButton.disabled = true;
      status.textContent = 'Generating…';
      resultBox.innerHTML = '';
      try {
        const data = await apiPost('/api/ai/generate', { prompt });
        resultBox.innerHTML = `<article class="metric"><span>GENERATED DRAFT</span><p>${escapeHtml(data.result).replace(/\n/g, '<br>')}</p><button type="button" class="quick-card" id="ai-copy"><strong>Copy result</strong></button></article>`;
        status.textContent = data.balance === null ? 'Generated · Owner account' : `Generated · ${data.tokenCost} tokens used · ${data.balance} remaining · ${data.quota.remaining}/${data.quota.dailyLimit} AI generations left today`;
      } catch (error) { status.textContent = error.message; }
      finally { generateButton.disabled = false; }
      return;
    }
    if (event.target.closest('#ai-copy')) {
      const resultParagraph = document.querySelector('#ai-result article p');
      const text = resultParagraph ? resultParagraph.innerText : '';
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
