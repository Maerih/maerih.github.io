/*
 * maerih.github.io :: hacker-terminal UI
 * - Interactive terminal (inline on the home page, overlay everywhere via ` or the >_ button)
 * - Appearance settings: colour scheme, scanlines, glow, body font (persisted in localStorage)
 * - Post extras: reading progress bar, red/blue/lab badges, 2026 series navigation
 * - Projects tab filters
 * No dependencies.
 */
(function () {
  'use strict';

  var STORE_KEY = 'maerih-term';
  var SCHEMES = ['green', 'amber', 'cyan', 'red', 'white'];
  var SWATCH = { green: '#33ff99', amber: '#ffb000', cyan: '#00e5ff', red: '#ff3b5c', white: '#e8e8e8' };
  var root = document.documentElement;
  var reducedMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var TABS = [
    { name: 'home', url: '/' },
    { name: 'categories', url: '/categories/' },
    { name: 'tags', url: '/tags/' },
    { name: 'archives', url: '/archives/' },
    { name: 'projects', url: '/projects/' },
    { name: 'whoami', url: '/$whoami/' },
    { name: 'pgp', url: '/PGP-Key/' }
  ];
  var SOCIAL = [
    ['github', 'https://github.com/maerih'],
    ['x', 'https://twitter.com/Maerih_KE'],
    ['linkedin', 'https://www.linkedin.com/in/maeri/'],
    ['rss', '/feed.xml']
  ];

  /* ---------------- preferences ---------------- */

  function loadPrefs() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (e) { return {}; }
  }
  function savePrefs(p) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch (e) { /* private mode */ }
  }
  function setPref(key, value) {
    var p = loadPrefs();
    p[key] = value;
    savePrefs(p);
    root.setAttribute('data-' + key, value);
    syncSettingsUI();
  }
  function getPref(key, fallback) {
    return root.getAttribute('data-' + key) || fallback;
  }

  /* ---------------- helpers ---------------- */

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (html != null) n.innerHTML = html;
    return n;
  }
  function pad(s, n) { s = String(s); return s.length >= n ? s : s + Array(n - s.length + 1).join(' '); }

  var postsPromise = null;
  function getPosts() {
    if (!postsPromise) {
      postsPromise = fetch('/assets/js/data/search.json')
        .then(function (r) { return r.json(); })
        .then(function (list) {
          return list.map(function (p) {
            return {
              title: p.title, url: p.url, date: (p.date || '').slice(0, 10), ts: p.date || '',
              tags: (p.tags || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean),
              cats: (p.categories || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean),
              text: (p.content || '').toLowerCase()
            };
          }).sort(function (a, b) { return a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0; });
        })
        .catch(function () { return []; });
    }
    return postsPromise;
  }

  /* ---------------- terminal engine ---------------- */

  function Terminal(mount, opts) {
    opts = opts || {};
    this.history = [];
    this.hIndex = 0;
    this.lastList = [];
    var title = opts.title || 'maerih@kali: ~';
    var wrap = el('div', { class: 't-term', role: 'region', 'aria-label': 'Interactive terminal' });
    var bar = el('div', { class: 't-term__bar' },
      '<span class="t-term__dot"></span><span class="t-term__dot"></span><span class="t-term__dot"></span>' +
      '<span class="t-term__title">' + esc(title) + '</span>');
    if (opts.closable) {
      var close = el('button', { class: 't-term__close', type: 'button', 'aria-label': 'Close terminal' }, '[x]');
      close.addEventListener('click', opts.onClose);
      bar.appendChild(close);
    }
    this.out = el('div', { class: 't-term__out', 'aria-live': 'polite' });
    var line = el('label', { class: 't-term__line' },
      '<span class="t-term__ps1">maerih@kali:<b>~</b>$</span>');
    this.input = el('input', {
      class: 't-term__in', type: 'text', autocomplete: 'off', autocapitalize: 'off',
      spellcheck: 'false', 'aria-label': 'Terminal command'
    });
    line.appendChild(this.input);
    wrap.appendChild(bar);
    wrap.appendChild(this.out);
    wrap.appendChild(line);
    if (opts.chips) {
      var chips = el('div', { class: 't-chips' });
      var self = this;
      opts.chips.forEach(function (c) {
        var b = el('button', { type: 'button' }, esc(c));
        b.addEventListener('click', function () { self.run(c); self.input.focus(); });
        chips.appendChild(b);
      });
      wrap.appendChild(chips);
    }
    mount.appendChild(wrap);
    this.wrap = wrap;
    this.bind();
  }

  Terminal.prototype.print = function (html, cls) {
    var d = el('div', cls ? { class: cls } : null, html);
    this.out.appendChild(d);
    this.out.scrollTop = this.out.scrollHeight;
  };
  Terminal.prototype.echo = function (cmd) {
    this.print('<span class="c-fg">maerih@kali:~$</span> ' + esc(cmd));
  };
  Terminal.prototype.clear = function () { this.out.innerHTML = ''; };

  Terminal.prototype.bind = function () {
    var self = this;
    this.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var v = self.input.value;
        self.input.value = '';
        self.run(v);
      } else if (e.key === 'ArrowUp') {
        if (self.hIndex > 0) { self.hIndex--; self.input.value = self.history[self.hIndex] || ''; }
        e.preventDefault();
      } else if (e.key === 'ArrowDown') {
        if (self.hIndex < self.history.length) { self.hIndex++; self.input.value = self.history[self.hIndex] || ''; }
        e.preventDefault();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        self.complete();
      } else if (e.key === 'l' && e.ctrlKey) {
        e.preventDefault();
        self.clear();
      }
    });
    this.out.addEventListener('click', function () {
      if (!window.getSelection || String(window.getSelection()) === '') self.input.focus();
    });
  };

  Terminal.prototype.complete = function () {
    var v = this.input.value;
    var parts = v.split(/\s+/);
    var pool;
    if (parts.length <= 1) pool = Object.keys(COMMANDS);
    else if (parts[0] === 'cd') pool = TABS.map(function (t) { return t.name; });
    else if (parts[0] === 'theme') pool = SCHEMES;
    else if (/^(scanlines|glow)$/.test(parts[0])) pool = ['on', 'off'];
    else if (parts[0] === 'font') pool = ['mono', 'sans'];
    else if (parts[0] === 'ls') pool = ['posts', 'labs', 'tags', 'tabs', '2026'];
    else return;
    var last = parts[parts.length - 1];
    var hits = pool.filter(function (c) { return c.indexOf(last) === 0; });
    if (hits.length === 1) {
      parts[parts.length - 1] = hits[0];
      this.input.value = parts.join(' ') + ' ';
    } else if (hits.length > 1) {
      this.print('<span class="c-dim">' + esc(hits.join('  ')) + '</span>');
    }
  };

  Terminal.prototype.run = function (raw) {
    var cmdline = String(raw || '').trim();
    this.echo(cmdline);
    if (!cmdline) return;
    this.history.push(cmdline);
    this.hIndex = this.history.length;
    var argv = cmdline.split(/\s+/);
    var name = argv.shift().toLowerCase();
    var fn = COMMANDS[name] || COMMANDS[ALIASES[name]];
    if (!fn) {
      this.print('<span class="c-err">command not found: ' + esc(name) + '</span> <span class="c-dim">(try <b>help</b>)</span>');
      return;
    }
    try { fn.call(this, argv, cmdline); } catch (err) {
      this.print('<span class="c-err">error: ' + esc(err.message) + '</span>');
    }
  };

  Terminal.prototype.listPosts = function (posts, heading) {
    this.lastList = posts;
    if (!posts.length) { this.print('<span class="c-dim">no results</span>'); return; }
    var self = this;
    if (heading) this.print('<span class="c-dim">' + esc(heading) + '</span>');
    posts.forEach(function (p, i) {
      self.print('<span class="c-dim">' + pad('[' + (i + 1) + ']', 5) + p.date + '</span>  <a href="' +
        esc(p.url) + '">' + esc(p.title) + '</a>');
    });
    this.print('<span class="c-dim">type <b>open &lt;n&gt;</b> to read one</span>');
  };

  function go(url) { window.location.href = url; }

  var ALIASES = { '?': 'help', man: 'help', dir: 'ls', cls: 'clear', find: 'search', grep: 'search', exit: 'close', quit: 'close', cat: 'open', whoami: 'about', neofetch: 'about' };

  var COMMANDS = {
    help: function () {
      var rows = [
        ['ls [posts|2026|labs|tags|tabs]', 'list things'],
        ['search <words>', 'search every post'],
        ['open <n|words>', 'open a listed post (or best match)'],
        ['tag <name>', 'posts with a tag'],
        ['latest', 'newest post'],
        ['random', 'a random post'],
        ['series', 'the 2026 attack series'],
        ['cd <tab>', 'go to a page: ' + TABS.map(function (t) { return t.name; }).join(', ')],
        ['about', 'who is maerih'],
        ['contact', 'social links and email'],
        ['theme <green|amber|cyan|red|white>', 'change colour scheme'],
        ['scanlines on|off', 'CRT scanlines'],
        ['glow on|off', 'phosphor glow'],
        ['font mono|sans', 'body text font'],
        ['settings', 'open the appearance panel'],
        ['history, clear, date, echo', 'the usual'],
        ['close', 'close the overlay terminal']
      ];
      var self = this;
      this.print('<span class="c-fg">available commands</span>  <span class="c-dim">(Tab completes, ↑/↓ history, Ctrl+L clears)</span>');
      rows.forEach(function (r) {
        self.print('  <span class="c-info">' + esc(pad(r[0], 36)) + '</span><span class="c-dim">' + esc(r[1]) + '</span>');
      });
      this.print('<span class="c-dim">shortcuts: press <b>`</b> anywhere to open the terminal, <b>Esc</b> to close</span>');
    },
    ls: function (argv) {
      var self = this, what = (argv[0] || 'posts').toLowerCase();
      if (what === 'tabs') {
        TABS.forEach(function (t) { self.print('<span class="c-info">' + pad(t.name + '/', 14) + '</span><a href="' + esc(t.url) + '">' + esc(t.url) + '</a>'); });
        return;
      }
      getPosts().then(function (posts) {
        if (what === 'tags') {
          var counts = {};
          posts.forEach(function (p) { p.tags.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; }); });
          var list = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 40);
          self.print(list.map(function (t) { return '<span class="c-info">' + esc(t) + '</span><span class="c-dim">(' + counts[t] + ')</span>'; }).join('  '));
          self.print('<span class="c-dim">type <b>tag &lt;name&gt;</b> to filter</span>');
        } else if (what === 'labs') {
          self.listPosts(posts.filter(function (p) { return p.tags.indexOf('lab') > -1; }), 'hands-on labs');
        } else if (what === '2026') {
          self.listPosts(posts.filter(function (p) { return p.date.indexOf('2026') === 0; }), '2026 posts');
        } else {
          self.listPosts(posts.slice(0, 20), 'latest 20 of ' + posts.length + ' posts (ls 2026, ls labs, search ...)');
        }
      });
    },
    search: function (argv) {
      var self = this, q = argv.join(' ').toLowerCase().trim();
      if (!q) { this.print('<span class="c-warn">usage: search &lt;words&gt;</span>'); return; }
      var words = q.split(/\s+/);
      getPosts().then(function (posts) {
        var scored = posts.map(function (p) {
          var title = p.title.toLowerCase(), tags = p.tags.join(' ').toLowerCase(), s = 0;
          words.forEach(function (w) {
            if (title.indexOf(w) > -1) s += 5;
            if (tags.indexOf(w) > -1) s += 3;
            if (p.text.indexOf(w) > -1) s += 1;
          });
          return { p: p, s: s };
        }).filter(function (x) { return x.s > 0; })
          .sort(function (a, b) { return b.s - a.s; })
          .slice(0, 12).map(function (x) { return x.p; });
        self.listPosts(scored, scored.length + ' match(es) for "' + q + '"');
      });
    },
    open: function (argv) {
      var self = this, arg = argv.join(' ').trim();
      if (!arg) { this.print('<span class="c-warn">usage: open &lt;n&gt; or open &lt;words&gt;</span>'); return; }
      var n = parseInt(arg, 10);
      if (!isNaN(n) && String(n) === arg) {
        var p = this.lastList[n - 1];
        if (!p) { this.print('<span class="c-err">no item ' + n + ' in the last list</span>'); return; }
        this.print('<span class="c-dim">opening ' + esc(p.title) + ' ...</span>');
        go(p.url);
        return;
      }
      getPosts().then(function (posts) {
        var q = arg.toLowerCase();
        var hit = posts.filter(function (p) { return p.title.toLowerCase().indexOf(q) > -1; })[0] ||
          posts.filter(function (p) { return p.text.indexOf(q) > -1; })[0];
        if (!hit) { self.print('<span class="c-err">nothing matches "' + esc(arg) + '"</span>'); return; }
        self.print('<span class="c-dim">opening ' + esc(hit.title) + ' ...</span>');
        go(hit.url);
      });
    },
    tag: function (argv) {
      var self = this, t = argv.join(' ').toLowerCase();
      if (!t) { COMMANDS.ls.call(this, ['tags']); return; }
      getPosts().then(function (posts) {
        self.listPosts(posts.filter(function (p) {
          return p.tags.some(function (x) { return x.toLowerCase() === t; });
        }), 'tag: ' + t);
      });
    },
    latest: function () {
      var self = this;
      getPosts().then(function (posts) { self.listPosts(posts.slice(0, 1), 'newest post'); });
    },
    random: function () {
      var self = this;
      getPosts().then(function (posts) {
        if (!posts.length) return;
        self.listPosts([posts[Math.floor(Math.random() * posts.length)]], 'feeling lucky');
      });
    },
    series: function () {
      var self = this;
      getPosts().then(function (posts) {
        self.listPosts(posts.filter(function (p) { return p.date.indexOf('2026') === 0; }).reverse(),
          'the 2026 attack series, in reading order');
      });
    },
    cd: function (argv) {
      var name = (argv[0] || 'home').replace(/\/$/, '').replace(/^~\/?/, '').toLowerCase() || 'home';
      if (name === '..' || name === '/') name = 'home';
      var tab = TABS.filter(function (t) { return t.name === name; })[0];
      if (!tab) { this.print('<span class="c-err">cd: no such tab: ' + esc(name) + '</span> <span class="c-dim">(ls tabs)</span>'); return; }
      go(tab.url);
    },
    about: function () {
      var art = [
        '<span class="c-fg">  __  __    _    _____ ____  ___ _   _ </span>',
        '<span class="c-fg"> |  \\/  |  / \\  | ____|  _ \\|_ _| | | |</span>',
        '<span class="c-fg"> | |\\/| | / _ \\ |  _| | |_) || || |_| |</span>',
        '<span class="c-fg"> | |  | |/ ___ \\| |___|  _ &lt; | ||  _  |</span>',
        '<span class="c-fg"> |_|  |_/_/   \\_\\_____|_| \\_\\___|_| |_|</span>'
      ];
      this.print(art.join('\n'));
      this.print('<span class="c-info">user</span>     Onyonka Maeri');
      this.print('<span class="c-info">role</span>     Offensive Security Researcher @ SCIAT AFRICA');
      this.print('<span class="c-info">focus</span>    pentesting · exploit dev · reverse engineering · windows internals');
      this.print('<span class="c-info">tools</span>    C++ · Python · PowerShell · ASM · IDA · Ghidra · x64dbg · Frida');
      this.print('<span class="c-info">based</span>    Nairobi, Kenya');
      this.print('<span class="c-dim">more: <a href="/$whoami/">cd whoami</a> · <a href="/projects/">cd projects</a></span>');
    },
    contact: function () {
      var self = this;
      SOCIAL.forEach(function (s) { self.print('<span class="c-info">' + pad(s[0], 10) + '</span><a href="' + esc(s[1]) + '" rel="noopener">' + esc(s[1]) + '</a>'); });
      this.print('<span class="c-info">' + pad('pgp', 10) + '</span><a href="/PGP-Key/">/PGP-Key/</a>');
    },
    theme: function (argv) {
      var s = (argv[0] || '').toLowerCase();
      if (SCHEMES.indexOf(s) < 0) {
        this.print('<span class="c-warn">usage: theme ' + SCHEMES.join('|') + '</span> <span class="c-dim">(now: ' + getPref('term', 'green') + ')</span>');
        return;
      }
      setPref('term', s);
      this.print('<span class="c-fg">colour scheme set to ' + s + '</span>');
    },
    scanlines: function (argv) { toggleCmd.call(this, 'scan', argv[0], 'scanlines'); },
    glow: function (argv) { toggleCmd.call(this, 'glow', argv[0], 'glow'); },
    font: function (argv) {
      var f = (argv[0] || '').toLowerCase();
      if (f !== 'mono' && f !== 'sans') { this.print('<span class="c-warn">usage: font mono|sans</span>'); return; }
      setPref('font', f);
      this.print('<span class="c-fg">body font: ' + f + '</span>');
    },
    settings: function () { openSettings(); this.print('<span class="c-dim">appearance panel opened</span>'); },
    history: function () {
      var self = this;
      this.history.forEach(function (h, i) { self.print('<span class="c-dim">' + pad(i + 1, 4) + '</span>' + esc(h)); });
    },
    clear: function () { this.clear(); },
    date: function () { this.print(esc(new Date().toString())); },
    echo: function (argv) { this.print(esc(argv.join(' '))); },
    sudo: function () {
      this.print('<span class="c-err">maerih is not in the sudoers file. This incident will be reported.</span>');
      this.print('<span class="c-dim">(nice try. the posts on privilege escalation are under <b>tag linux</b>)</span>');
    },
    rm: function () { this.print('<span class="c-err">rm: permission denied. this is a read-only shell.</span>'); },
    close: function () { closeOverlay(); }
  };

  function toggleCmd(key, val, label) {
    val = (val || '').toLowerCase();
    if (val !== 'on' && val !== 'off') {
      this.print('<span class="c-warn">usage: ' + label + ' on|off</span> <span class="c-dim">(now: ' + getPref(key, 'on') + ')</span>');
      return;
    }
    setPref(key, val);
    this.print('<span class="c-fg">' + label + ' ' + val + '</span>');
  }

  /* ---------------- boot text ---------------- */

  function boot(term) {
    var lines = [
      '<span class="c-dim">[ ok ] mounting /posts ... done</span>',
      '<span class="c-dim">[ ok ] loading threat intel ... done</span>',
      '<span class="c-fg">welcome to maerih.github.io</span> <span class="c-dim">: offensive research, reverse engineering, 2026 attack deep dives</span>',
      '<span class="c-dim">type</span> <span class="c-info">help</span> <span class="c-dim">or click a command below. try</span> <span class="c-info">series</span><span class="c-dim">,</span> <span class="c-info">ls labs</span><span class="c-dim">,</span> <span class="c-info">theme amber</span>'
    ];
    if (reducedMotion) { lines.forEach(function (l) { term.print(l); }); return; }
    var i = 0;
    (function next() {
      if (i >= lines.length) return;
      term.print(lines[i++]);
      setTimeout(next, 220);
    })();
  }

  /* ---------------- overlay + dock + settings ---------------- */

  var overlay, overlayTerm, settingsPanel, lastFocus;

  function openOverlay() {
    if (!overlay) {
      overlay = el('div', { id: 't-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Terminal' });
      document.body.appendChild(overlay);
      overlayTerm = new Terminal(overlay, { title: 'maerih@kali: ~ (press Esc to close)', closable: true, onClose: closeOverlay });
      overlayTerm.print('<span class="c-dim">type <b>help</b> for commands</span>');
      overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) closeOverlay(); });
    }
    lastFocus = document.activeElement;
    overlay.classList.add('is-open');
    setTimeout(function () { overlayTerm.input.focus(); }, 0);
  }
  function closeOverlay() {
    if (overlay && overlay.classList.contains('is-open')) {
      overlay.classList.remove('is-open');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
  }

  function buildSettings() {
    settingsPanel = el('div', { id: 't-settings', role: 'dialog', 'aria-label': 'Appearance settings' });
    var sw = SCHEMES.map(function (s) {
      return '<button type="button" class="t-swatch" data-scheme="' + s + '" style="background:' + SWATCH[s] +
        '" aria-label="' + s + ' scheme" aria-pressed="false"></button>';
    }).join('');
    settingsPanel.innerHTML =
      '<h6>// appearance</h6>' +
      '<div class="t-row"><span>colour</span><span class="t-swatches">' + sw + '</span></div>' +
      '<div class="t-row"><span>scanlines</span><button type="button" class="t-toggle" data-toggle="scan" aria-pressed="false"></button></div>' +
      '<div class="t-row"><span>glow</span><button type="button" class="t-toggle" data-toggle="glow" aria-pressed="false"></button></div>' +
      '<div class="t-row"><span>mono body text</span><button type="button" class="t-toggle" data-toggle="font" aria-pressed="false"></button></div>' +
      '<div class="t-row"><span>reset</span><button type="button" class="t-toggle" data-reset="1">defaults</button></div>' +
      '<div class="t-hint">tip: press <b>`</b> for the terminal. settings stay in this browser only.</div>';
    document.body.appendChild(settingsPanel);
    settingsPanel.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.scheme) setPref('term', b.dataset.scheme);
      if (b.dataset.toggle === 'scan') setPref('scan', getPref('scan', 'on') === 'on' ? 'off' : 'on');
      if (b.dataset.toggle === 'glow') setPref('glow', getPref('glow', 'on') === 'on' ? 'off' : 'on');
      if (b.dataset.toggle === 'font') setPref('font', getPref('font', 'sans') === 'mono' ? 'sans' : 'mono');
      if (b.dataset.reset) {
        savePrefs({});
        ['term', 'scan', 'glow', 'font'].forEach(function (k) { root.removeAttribute('data-' + k); });
        syncSettingsUI();
      }
    });
    syncSettingsUI();
  }
  function syncSettingsUI() {
    if (!settingsPanel) return;
    var cur = getPref('term', 'green');
    settingsPanel.querySelectorAll('.t-swatch').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.scheme === cur));
    });
    var states = { scan: getPref('scan', 'on') === 'on', glow: getPref('glow', 'on') === 'on', font: getPref('font', 'sans') === 'mono' };
    settingsPanel.querySelectorAll('[data-toggle]').forEach(function (b) {
      var on = states[b.dataset.toggle];
      b.setAttribute('aria-pressed', String(on));
      b.textContent = on ? 'on' : 'off';
    });
  }
  function openSettings() {
    if (!settingsPanel) buildSettings();
    settingsPanel.classList.add('is-open');
  }
  function toggleSettings() {
    if (!settingsPanel) buildSettings();
    settingsPanel.classList.toggle('is-open');
  }

  function buildDock() {
    var dock = el('div', { id: 't-dock' });
    var tBtn = el('button', { type: 'button', title: 'Open terminal ( ` )', 'aria-label': 'Open terminal' }, '&gt;_');
    var sBtn = el('button', { type: 'button', title: 'Appearance settings', 'aria-label': 'Appearance settings' }, '⚙');
    tBtn.addEventListener('click', openOverlay);
    sBtn.addEventListener('click', toggleSettings);
    dock.appendChild(tBtn);
    dock.appendChild(sBtn);
    document.body.appendChild(dock);
  }

  document.addEventListener('keydown', function (e) {
    var t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (e.key === '`' && !typing) { e.preventDefault(); openOverlay(); }
    if (e.key === 'Escape') {
      closeOverlay();
      if (settingsPanel) settingsPanel.classList.remove('is-open');
    }
  });
  document.addEventListener('click', function (e) {
    if (settingsPanel && settingsPanel.classList.contains('is-open') &&
      !settingsPanel.contains(e.target) && !e.target.closest('#t-dock')) {
      settingsPanel.classList.remove('is-open');
    }
  });

  /* ---------------- home terminal ---------------- */

  function mountHomeTerminal() {
    var list = document.getElementById('post-list');
    if (!list) return;
    var mount = el('section', { id: 't-home', 'aria-label': 'Interactive terminal' });
    list.parentNode.insertBefore(mount, list);
    var term = new Terminal(mount, {
      title: 'maerih@kali: ~/blog',
      chips: ['help', 'series', 'ls labs', 'search kernel', 'about', 'contact', 'theme amber', 'random']
    });
    boot(term);
  }

  /* ---------------- post extras ---------------- */

  function progressBar() {
    if (!document.querySelector('article .content')) return;
    var bar = el('div', { id: 't-progress', 'aria-hidden': 'true' });
    document.body.appendChild(bar);
    var ticking = false;
    function update() {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      bar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + '%';
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  function postBadges(post) {
    var header = document.querySelector('article header');
    var h1 = header && header.querySelector('h1');
    if (!h1 || !post) return;
    var tags = post.tags.map(function (t) { return t.toLowerCase(); });
    var badges = [];
    if (tags.indexOf('lab') > -1) badges.push(['lab', 'hands-on lab']);
    if (tags.indexOf('red-team') > -1) badges.push(['red', 'red team']);
    if (tags.indexOf('blue-team') > -1) badges.push(['blue', 'blue team']);
    if (post.cats.join(' ').toLowerCase().indexOf('threat intelligence') > -1) badges.push(['intel', 'threat intel']);
    var words = (document.querySelector('article .content') || {}).innerText || '';
    var mins = Math.max(1, Math.round(words.split(/\s+/).length / 220));
    badges.push(['time', mins + ' min read']);
    var wrap = el('div', { class: 't-badges' }, badges.map(function (b) {
      return '<span class="t-badge t-badge--' + b[0] + '">' + esc(b[1]) + '</span>';
    }).join(''));
    h1.insertAdjacentElement('afterend', wrap);
  }

  function seriesNav(posts, current) {
    if (!current || current.date.indexOf('2026') !== 0) return;
    var series = posts.filter(function (p) { return p.date.indexOf('2026') === 0; }).reverse();
    var idx = series.indexOf(current);
    if (idx < 0 || series.length < 2) return;
    var prev = series[idx - 1], next = series[idx + 1];
    var box = el('nav', { class: 't-series', 'aria-label': '2026 series navigation' });
    box.innerHTML =
      '<div class="t-series__head"><span>// 2026 attack series · ' + (idx + 1) + '/' + series.length + '</span>' +
      '<button type="button" aria-expanded="false">show all</button></div>' +
      '<ol>' + series.map(function (p, i) {
        return '<li' + (i === idx ? ' class="is-current"' : '') + '><a href="' + esc(p.url) + '">' + esc(p.title) + '</a></li>';
      }).join('') + '</ol>' +
      '<div class="t-series__nav">' +
      (prev ? '<a href="' + esc(prev.url) + '"><small>&lt; prev</small>' + esc(prev.title) + '</a>' : '<span></span>') +
      (next ? '<a class="is-next" href="' + esc(next.url) + '"><small>next &gt;</small>' + esc(next.title) + '</a>' : '<span></span>') +
      '</div>';
    var btn = box.querySelector('button');
    btn.addEventListener('click', function () {
      var open = box.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? 'hide' : 'show all';
    });
    var content = document.querySelector('article .content');
    if (content) content.insertAdjacentElement('afterend', box);
  }

  function postExtras() {
    if (!document.querySelector('article .content')) return;
    progressBar();
    getPosts().then(function (posts) {
      var path = decodeURIComponent(location.pathname).replace(/\/?$/, '/');
      var current = posts.filter(function (p) { return decodeURIComponent(p.url) === path; })[0];
      postBadges(current);
      seriesNav(posts, current);
    });
  }

  /* ---------------- projects filters ---------------- */

  function projectFilters() {
    var bar = document.querySelector('.t-filters');
    if (!bar) return;
    var cards = document.querySelectorAll('.t-card');
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var f = b.dataset.filter;
      bar.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      cards.forEach(function (c) {
        c.hidden = !(f === 'all' || (c.dataset.kind || '').split(' ').indexOf(f) > -1);
      });
    });
  }

  /* ---------------- init ---------------- */

  function init() {
    buildDock();
    mountHomeTerminal();
    postExtras();
    projectFilters();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
