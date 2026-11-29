(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var mode = 'login';
  var NAMES = { pastry: 'Pastry', beet: 'Beet', sprouts: 'Sprouts' };

  function el(tag, attrs) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n[k] = attrs[k]; });
    for (var i = 2; i < arguments.length; i++) n.append(arguments[i]);
    return n;
  }
  function banner(text, isError) {
    var b = $('banner');
    b.textContent = text; b.className = isError ? 'error' : ''; b.hidden = !text;
  }
  function show(which) {
    ['loading', 'signed-out', 'account-setup', 'signed-in'].forEach(function (id) { $(id).hidden = id !== which; });
    $('signout').hidden = which !== 'signed-in' && which !== 'account-setup';
  }
  function money(c) { return '$' + (c / 100).toFixed(2); }
  function api(path, body) {
    return fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  }

  function intro() {
    var need = params.get('need'), err = params.get('error'), cancelled = params.get('cancelled');
    if (err === 'config') banner('Paid modules are coming soon.');
    else if (err === 'unavailable') banner('We could not check your account just now. Try again in a minute.', true);
    else if (params.get('setup')) banner('Finish the required account setup before opening paid modules.');
    else if (need && NAMES[need]) banner('Sign in with an account that owns ' + NAMES[need] + ' to open it.');
    else if (cancelled) banner('Checkout cancelled. You were not charged.');
  }

  function renderModules(me) {
    var list = $('modules'); list.textContent = '';
    me.catalog.forEach(function (m) {
      var owned = me.owned.indexOf(m.id) >= 0;
      var head = el('h2', {}, el('span', {}, m.name, owned ? el('span', { className: 'owned' }, 'Owned') : ''),
        m.priceCents ? el('span', { className: 'price' }, money(m.priceCents)) : '');
      var action;
      if (owned && m.status === 'live') action = el('a', { className: 'open', href: '/' + m.id + '/' }, 'Open ' + m.name);
      else if (m.status !== 'live') action = el('span', { className: 'soon' }, owned ? 'Owned · available when released' : 'Coming soon');
      else {
        action = el('button', { className: 'buy', type: 'button' }, 'Buy for ' + money(m.priceCents));
        if (!me.payments) { action.disabled = true; action.textContent = 'Payments open soon'; }
        action.addEventListener('click', function () { buy(m.id, action); });
      }
      list.append(el('li', {}, head, el('div', { className: 'tag' }, m.tagline), el('p', {}, m.why), action));
    });
  }

  function buy(id, btn) {
    btn.disabled = true; var label = btn.textContent; btn.textContent = 'Opening checkout…';
    api('/api/checkout', { module: id }).then(function (r) { return r.json().then(function (b) { return { r: r, b: b }; }); })
      .then(function (x) {
        if (x.r.ok && x.b.url) { location.href = x.b.url; return; }
        banner(x.b.message || 'Could not start checkout.', true); btn.disabled = false; btn.textContent = label;
      }).catch(function () { banner('Could not start checkout.', true); btn.disabled = false; btn.textContent = label; });
  }

  function renderSetup(me) {
    $('setup-email-field').hidden = !me.emailRequired;
    $('setup-password-field').hidden = !me.passwordChangeRequired;
    $('setup-confirm-field').hidden = !me.passwordChangeRequired;
    $('setup-email').required = me.emailRequired;
    $('setup-password').required = me.passwordChangeRequired;
    $('setup-confirm').required = me.passwordChangeRequired;
    $('setup-intro').textContent = me.emailRequired && me.passwordChangeRequired
      ? 'Add your email and choose a new password before opening paid modules. This is required at every sign-in until completed.'
      : me.emailRequired ? 'Add your email before opening paid modules. This is required at every sign-in until completed.'
        : 'Choose a new password before opening paid modules. This is required at every sign-in until completed.';
    show('account-setup');
    (me.emailRequired ? $('setup-email') : $('setup-password')).focus();
  }

  // Accounts are not switched on yet: show what is coming, with no sign-in form to fail.
  function showComingSoon(catalog) {
    $('who').textContent = 'Paid modules are coming soon.';
    renderModules({ catalog: catalog, owned: [], payments: false });
    document.querySelectorAll('#modules .buy').forEach(function (b) { b.textContent = 'Coming soon'; });
    banner('');
    show('signed-in'); $('signout').hidden = true;
  }

  function load(retry) {
    return api('/api/me').then(function (r) { return r.json().then(function (b) { return { r: r, b: b }; }); }).then(function (x) {
      if (x.r.ok) {
        if (x.b.setupRequired) { renderSetup(x.b); return; }
        $('who').textContent = 'Signed in as @' + x.b.username + (x.b.email ? ' · ' + x.b.email : '');
        renderModules(x.b); show('signed-in');
        var paid = params.get('paid');
        if (paid && NAMES[paid] && x.b.owned.indexOf(paid) < 0) waitForPurchase(paid, 0);
        else if (paid && x.b.owned.indexOf(paid) >= 0) banner('Thank you. ' + NAMES[paid] + ' is unlocked.');
        return;
      }
      if (x.b.error === 'expired' && !retry) {
        return api('/api/refresh', {}).then(function (r) { return r.ok ? load(true) : (show('signed-out'), null); });
      }
      if (x.b.error === 'not_configured') { showComingSoon(x.b.catalog || []); return; }
      if (x.r.status >= 500) banner('We could not load your account. Run the latest database setup and try again.', true);
      show('signed-out');
    }).catch(function () { banner('Could not reach the server. Check your connection.', true); show('signed-out'); });
  }

  // Stripe tells us about the payment a moment after you return; check a few times.
  function waitForPurchase(id, n) {
    banner('Payment received. Unlocking ' + NAMES[id] + '…');
    setTimeout(function () {
      api('/api/me').then(function (r) { return r.json(); }).then(function (b) {
        if (b.owned && b.owned.indexOf(id) >= 0) { renderModules(b); banner('Thank you. ' + NAMES[id] + ' is unlocked.'); }
        else if (n < 15) waitForPurchase(id, n + 1);
        else banner('Your payment is processing. Refresh this page in a minute. If it stays locked, contact support with your receipt.');
      }).catch(function () { if (n < 15) waitForPurchase(id, n + 1); });
    }, 2000);
  }

  function setMode(m) {
    mode = m;
    $('tab-login').setAttribute('aria-selected', String(m === 'login'));
    $('tab-signup').setAttribute('aria-selected', String(m === 'signup'));
    $('submit').textContent = m === 'login' ? 'Sign in' : 'Create account';
    $('identifier-label').textContent = m === 'login' ? 'Username or email' : 'Email';
    $('identifier').autocomplete = m === 'login' ? 'username' : 'email';
    $('identifier').inputMode = m === 'login' ? 'text' : 'email';
    $('username-field').hidden = m === 'login';
    $('username').required = m === 'signup';
    $('pw-hint').hidden = m !== 'signup';
    $('password').autocomplete = m === 'login' ? 'current-password' : 'new-password';
    if (m === 'login') $('password').removeAttribute('minlength');
    else $('password').setAttribute('minlength', '8');
  }
  $('tab-login').addEventListener('click', function () { setMode('login'); });
  $('tab-signup').addEventListener('click', function () { setMode('signup'); });

  $('auth-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('submit'); btn.disabled = true; banner('');
    var payload = { action: mode, password: $('password').value };
    if (mode === 'login') payload.identifier = $('identifier').value;
    else { payload.email = $('identifier').value; payload.username = $('username').value; }
    api('/api/auth', payload)
      .then(function (r) { return r.json().then(function (b) { return { r: r, b: b }; }); })
      .then(function (x) {
        if (x.r.ok && x.b.confirm) { banner('Check your email to confirm your account, then sign in.'); setMode('login'); }
        else if (x.r.ok) { $('password').value = ''; return load(false); }
        else banner(x.b.message || 'Something went wrong. Try again.', true);
      }).catch(function () { banner('Could not reach the server. Check your connection.', true); })
      .then(function () { btn.disabled = false; });
  });

  $('setup-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if ($('setup-password').required && $('setup-password').value !== $('setup-confirm').value) {
      banner('The new passwords do not match.', true); $('setup-confirm').focus(); return;
    }
    var btn = $('setup-submit'); btn.disabled = true; banner('');
    api('/api/account-setup', { email: $('setup-email').value, password: $('setup-password').value })
      .then(function (r) { return r.json().then(function (b) { return { r: r, b: b }; }); })
      .then(function (x) {
        if (!x.r.ok) { banner(x.b.message || 'Could not save account setup.', true); return; }
        $('setup-password').value = ''; $('setup-confirm').value = '';
        params.delete('setup');
        banner('Account setup complete. Your paid modules are ready.');
        return load(false);
      }).catch(function () { banner('Could not reach the server. Check your connection.', true); })
      .then(function () { btn.disabled = false; });
  });

  $('signout').addEventListener('click', function () {
    api('/api/auth', { action: 'logout' }).then(function () { banner('Signed out.'); setMode('login'); show('signed-out'); });
  });

  intro();
  setMode('login');
  load(false);
})();
