/* ==========================================================================
   PENTOL ASIK DIGITAL — CORE APP SHELL, NAVIGATION & ROLE ACCESS
   Phase 1: Fondasi Project & Desain UI
   ========================================================================== */

(function (window, document) {
  'use strict';

  const STORAGE_KEYS = {
    USERS: 'pentol_asik_users',
    SESSION: 'pentol_asik_session',
    SIDEBAR_COLLAPSED: 'pentol_asik_ui_sidebar_collapsed'
  };

  /**
   * Akun demo awal untuk pengujian peran Admin / Pemilik dan Kasir.
   * Catatan: Website statis menggunakan LocalStorage (pembatas akses sisi tampilan).
   */
  const DEFAULT_DEMO_USERS = [
    {
      id: 'usr-admin-demo',
      username: 'admin',
      password: 'admin123',
      name: 'Roni (Pemilik)',
      role: 'admin',
      roleLabel: 'Admin / Pemilik',
      isDemo: true
    },
    {
      id: 'usr-kasir-demo',
      username: 'kasir',
      password: 'kasir123',
      name: 'Kasir Utama',
      role: 'kasir',
      roleLabel: 'Kasir',
      isDemo: true
    }
  ];

  const PAGE_META = {
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Ringkasan usaha & akses cepat',
      icon: 'layout-dashboard',
      roles: ['admin', 'kasir']
    },
    kasir: {
      title: 'Kasir / POS',
      subtitle: 'Transaksi penjualan pentol & QRIS',
      icon: 'shopping-bag',
      roles: ['admin', 'kasir']
    },
    produk: {
      title: 'Data Produk',
      subtitle: 'Kelola varian & harga pentol',
      icon: 'utensils',
      roles: ['admin']
    },
    stok: {
      title: 'Stok Bahan Baku',
      subtitle: 'Gudang bahan baku & komposisi',
      icon: 'boxes',
      roles: ['admin']
    },
    transaksi: {
      title: 'Riwayat Transaksi',
      subtitle: 'Daftar transaksi & cetak ulang struk',
      icon: 'receipt-text',
      roles: ['admin', 'kasir']
    },
    laporan: {
      title: 'Laporan Penjualan',
      subtitle: 'Grafik pendapatan, CSV & cetak',
      icon: 'bar-chart-3',
      roles: ['admin']
    },
    pengaturan: {
      title: 'Pengaturan',
      subtitle: 'Profil usaha, QRIS resmi & backup JSON',
      icon: 'settings',
      roles: ['admin']
    }
  };

  const state = {
    currentUser: null,
    activePage: 'dashboard',
    clockTimer: null
  };

  /* ------------------------------------------------------------------------
     PENYIMPANAN AKUN & SESI LOKAL
  ------------------------------------------------------------------------ */
  function ensureUsersSeeded() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.USERS);
      if (!raw) {
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_DEMO_USERS));
        return DEFAULT_DEMO_USERS;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_DEMO_USERS));
        return DEFAULT_DEMO_USERS;
      }
      return parsed;
    } catch (err) {
      return DEFAULT_DEMO_USERS;
    }
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SESSION);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.username && parsed.role ? parsed : null;
    } catch (err) {
      return null;
    }
  }

  function saveSession(user) {
    const safeSession = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      roleLabel: user.roleLabel || (user.role === 'admin' ? 'Admin / Pemilik' : 'Kasir'),
      loggedInAt: new Date().toISOString()
    };
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(safeSession));
    state.currentUser = safeSession;
  }

  function clearSession() {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
    state.currentUser = null;
  }

  /* ------------------------------------------------------------------------
     AUTENTIKASI UI
  ------------------------------------------------------------------------ */
  function showLoginError(message) {
    const errorBox = document.getElementById('login-error');
    const errorText = document.getElementById('login-error-text');
    if (!errorBox || !errorText) return;
    errorText.textContent = message;
    errorBox.classList.remove('hidden');
  }

  function hideLoginError() {
    const errorBox = document.getElementById('login-error');
    if (errorBox) errorBox.classList.add('hidden');
  }

  function handleLoginSubmit(event) {
    event.preventDefault();
    hideLoginError();

    const usernameInput = document.getElementById('login-username');
    const passwordInput = document.getElementById('login-password');
    const username = (usernameInput?.value || '').trim().toLowerCase();
    const password = passwordInput?.value || '';

    if (!username || !password) {
      showLoginError('Mohon isi nama pengguna dan kata sandi terlebih dahulu.');
      return;
    }

    const users = ensureUsersSeeded();
    const matched = users.find(
      (u) => String(u.username).toLowerCase() === username && u.password === password
    );

    if (!matched) {
      showLoginError('Nama pengguna atau kata sandi tidak sesuai. Silakan periksa kembali.');
      return;
    }

    saveSession(matched);
    enterAppShell();
    window.AppUtils.showToast({
      title: `Selamat datang, ${matched.name}`,
      message: `Masuk sebagai ${matched.roleLabel || matched.role}.`,
      type: 'success'
    });
  }

  function syncBusinessIdentityUI() {
    if (!window.PentolStorage) return;
    const settings = window.PentolStorage.getSettings();
    const sidebarSub = document.querySelector('.sidebar-brand-text .brand-sub');
    const sidebarStoreName = document.querySelector('.sidebar-store-info .store-badge strong');
    const sidebarStoreAddr = document.querySelector('.sidebar-store-info .store-badge span');
    if (sidebarSub) sidebarSub.textContent = settings.businessName || 'Pentol Asik Roni';
    if (sidebarStoreName) sidebarStoreName.textContent = settings.businessName || 'Pentol Asik Roni';
    if (sidebarStoreAddr) sidebarStoreAddr.textContent = settings.businessAddress || 'Jalan Sersan Nasrul, Kabupaten Pamekasan';
  }

  function renderActivePageModule(pageKey) {
    const renderers = {
      dashboard: () => window.PentolDashboard?.render(),
      kasir: () => window.PentolKasir?.render(),
      produk: () => window.PentolProduk?.render(),
      stok: () => window.PentolStok?.render(),
      transaksi: () => window.PentolTransaksi?.render(),
      laporan: () => window.PentolLaporan?.render(),
      pengaturan: () => window.PentolPengaturan?.render()
    };
    const fn = renderers[pageKey];
    if (typeof fn === 'function') fn();
  }

  function enterAppShell() {
    const loginScreen = document.getElementById('login-screen');
    const appShell = document.getElementById('app-shell');
    if (!loginScreen || !appShell || !state.currentUser) return;

    loginScreen.classList.add('hidden');
    appShell.classList.remove('hidden');

    syncBusinessIdentityUI();
    applyUserHeaderInfo();
    applyRoleNavigation();
    renderDashboardQuickNav();
    restoreSidebarCollapsedState();

    const requestedPage = (window.location.hash || '').replace('#', '').trim();
    const targetPage = PAGE_META[requestedPage] ? requestedPage : 'dashboard';
    navigateTo(targetPage, false);

    startTopbarClock();
    window.AppUtils.refreshIcons();
  }

  function exitToLoginScreen() {
    clearSession();
    stopTopbarClock();
    closeMobileSidebar();

    const loginScreen = document.getElementById('login-screen');
    const appShell = document.getElementById('app-shell');
    const loginForm = document.getElementById('login-form');

    if (appShell) appShell.classList.add('hidden');
    if (loginScreen) loginScreen.classList.remove('hidden');
    if (loginForm) loginForm.reset();
    hideLoginError();
    window.location.hash = '';
    window.AppUtils.refreshIcons();
  }

  function applyUserHeaderInfo() {
    if (!state.currentUser) return;
    const avatarEl = document.getElementById('header-user-avatar');
    const nameEl = document.getElementById('header-user-name');
    const roleEl = document.getElementById('header-user-role');
    const dashRoleNote = document.getElementById('dashboard-role-note');

    const displayName = state.currentUser.name || state.currentUser.username;
    const roleLabel = state.currentUser.roleLabel || (state.currentUser.role === 'admin' ? 'Admin / Pemilik' : 'Kasir');

    if (avatarEl) avatarEl.textContent = displayName.charAt(0).toUpperCase();
    if (nameEl) nameEl.textContent = displayName;
    if (roleEl) roleEl.textContent = roleLabel;
    if (dashRoleNote) dashRoleNote.textContent = `Hak akses aktif: ${roleLabel}`;
  }

  /* ------------------------------------------------------------------------
     NAVIGASI & PEMBATASAN HAK AKSES
  ------------------------------------------------------------------------ */
  function isRoleAllowed(pageKey) {
    if (!state.currentUser) return false;
    const meta = PAGE_META[pageKey];
    if (!meta) return false;
    return meta.roles.includes(state.currentUser.role);
  }

  function applyRoleNavigation() {
    const navButtons = document.querySelectorAll('.sidebar-nav .nav-item');
    navButtons.forEach((btn) => {
      const pageKey = btn.getAttribute('data-page');
      const allowed = isRoleAllowed(pageKey);
      btn.classList.toggle('hidden', !allowed);
    });
  }

  function renderDashboardQuickNav() {
    const container = document.getElementById('dashboard-quick-nav');
    if (!container || !state.currentUser) return;

    const entries = Object.entries(PAGE_META).filter(([key, meta]) => {
      return key !== 'dashboard' && meta.roles.includes(state.currentUser.role);
    });

    container.innerHTML = entries
      .map(
        ([key, meta]) => `
        <button type="button" class="quick-nav-card" data-goto-page="${key}">
          <span class="quick-nav-card-icon">
            <i data-lucide="${meta.icon}"></i>
          </span>
          <div>
            <strong>${window.AppUtils.escapeHTML(meta.title)}</strong>
            <span>${window.AppUtils.escapeHTML(meta.subtitle)}</span>
          </div>
        </button>
      `
      )
      .join('');

    window.AppUtils.refreshIcons();
  }

  function navigateTo(pageKey, updateHash = true) {
    if (!state.currentUser) return;

    let target = PAGE_META[pageKey] ? pageKey : 'dashboard';
    if (!isRoleAllowed(target)) {
      window.AppUtils.showToast({
        title: 'Akses Terbatas',
        message: 'Menu tersebut hanya dapat diakses oleh Admin / Pemilik.',
        type: 'warning'
      });
      target = 'dashboard';
    }

    state.activePage = target;

    // Update sidebar active state
    document.querySelectorAll('.sidebar-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-page') === target);
    });

    // Update active page view
    document.querySelectorAll('.page-view').forEach((section) => {
      section.classList.toggle('active', section.id === `page-${target}`);
    });

    // Update topbar title
    const titleEl = document.getElementById('page-title');
    if (titleEl) {
      titleEl.textContent = PAGE_META[target].title;
    }

    renderActivePageModule(target);

    if (updateHash) {
      window.location.hash = target;
    }

    closeMobileSidebar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ------------------------------------------------------------------------
     SIDEBAR RESPONSIF & COLLAPSE
  ------------------------------------------------------------------------ */
  function openMobileSidebar() {
    const appShell = document.getElementById('app-shell');
    if (appShell) appShell.classList.add('mobile-sidebar-open');
  }

  function closeMobileSidebar() {
    const appShell = document.getElementById('app-shell');
    if (appShell) appShell.classList.remove('mobile-sidebar-open');
  }

  function toggleDesktopSidebarCollapse() {
    const appShell = document.getElementById('app-shell');
    if (!appShell) return;
    const isCollapsed = appShell.classList.toggle('sidebar-collapsed');
    localStorage.setItem(STORAGE_KEYS.SIDEBAR_COLLAPSED, isCollapsed ? '1' : '0');
  }

  function restoreSidebarCollapsedState() {
    const appShell = document.getElementById('app-shell');
    if (!appShell) return;
    const saved = localStorage.getItem(STORAGE_KEYS.SIDEBAR_COLLAPSED);
    appShell.classList.toggle('sidebar-collapsed', saved === '1');
  }

  /* ------------------------------------------------------------------------
     JAM REALTIME TOPBAR
  ------------------------------------------------------------------------ */
  function updateClockText() {
    const el = document.getElementById('topbar-datetime');
    if (!el) return;
    el.textContent = window.AppUtils.formatDateTimeID(new Date());
  }

  function startTopbarClock() {
    stopTopbarClock();
    updateClockText();
    state.clockTimer = setInterval(updateClockText, 1000);
  }

  function stopTopbarClock() {
    if (state.clockTimer) {
      clearInterval(state.clockTimer);
      state.clockTimer = null;
    }
  }

  /* ------------------------------------------------------------------------
     EVENT BINDING & INISIALISASI
  ------------------------------------------------------------------------ */
  function bindEvents() {
    // Login form
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', handleLoginSubmit);
    }

    // Show/hide password
    const togglePassBtn = document.getElementById('toggle-password-btn');
    const passwordInput = document.getElementById('login-password');
    if (togglePassBtn && passwordInput) {
      togglePassBtn.addEventListener('click', () => {
        const isPass = passwordInput.type === 'password';
        passwordInput.type = isPass ? 'text' : 'password';
        togglePassBtn.innerHTML = `<i data-lucide="${isPass ? 'eye-off' : 'eye'}"></i>`;
        window.AppUtils.refreshIcons();
      });
    }

    // Demo account quick-fill buttons
    document.querySelectorAll('.demo-account-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const user = btn.getAttribute('data-demo-user') || '';
        const pass = btn.getAttribute('data-demo-pass') || '';
        const userField = document.getElementById('login-username');
        const passField = document.getElementById('login-password');
        if (userField) userField.value = user;
        if (passField) passField.value = pass;
        hideLoginError();
        if (userField) userField.focus();
      });
    });

    // Sidebar menu clicks
    document.querySelectorAll('.sidebar-nav .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const page = btn.getAttribute('data-page');
        navigateTo(page);
      });
    });

    // Delegated quick navigation buttons ([data-goto-page], [data-nav-link])
    document.addEventListener('click', (event) => {
      const target = event.target.closest('[data-goto-page], [data-nav-link]');
      if (!target) return;
      event.preventDefault();
      const page = target.getAttribute('data-goto-page') || target.getAttribute('data-nav-link');
      navigateTo(page);
    });

    // Sidebar collapse & mobile drawer
    document.getElementById('sidebar-collapse-btn')?.addEventListener('click', toggleDesktopSidebarCollapse);
    document.getElementById('mobile-menu-btn')?.addEventListener('click', openMobileSidebar);
    document.getElementById('sidebar-close-btn')?.addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

    // Logout with confirmation
    document.getElementById('btn-logout')?.addEventListener('click', () => {
      window.AppUtils.confirmDialog({
        title: 'Konfirmasi Keluar',
        message: 'Apakah Anda yakin ingin keluar dari sesi aplikasi PENTOL ASIK DIGITAL?',
        confirmLabel: 'Ya, Keluar',
        confirmClass: 'btn btn-danger',
        onConfirm: () => {
          exitToLoginScreen();
          window.AppUtils.showToast({
            title: 'Berhasil Keluar',
            message: 'Sesi Anda telah diakhiri.',
            type: 'info'
          });
        }
      });
    });

    // Global modal close handlers
    document.getElementById('modal-close-btn')?.addEventListener('click', window.AppUtils.closeModal);
    document.getElementById('app-modal-backdrop')?.addEventListener('click', (event) => {
      if (event.target.id === 'app-modal-backdrop') {
        window.AppUtils.closeModal();
      }
    });

    // Escape key closes modal or mobile drawer
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        window.AppUtils.closeModal();
        closeMobileSidebar();
      }
    });

    // Browser hash change
    window.addEventListener('hashchange', () => {
      if (!state.currentUser) return;
      const hashPage = (window.location.hash || '').replace('#', '').trim();
      if (hashPage && PAGE_META[hashPage] && hashPage !== state.activePage) {
        navigateTo(hashPage, false);
      }
    });

    // Sinkronisasi otomatis antar modul saat data berubah
    window.addEventListener('pentol:data-changed', (event) => {
      if (!state.currentUser) return;
      if (event.detail?.collection === 'settings' || event.detail?.collection === 'all') {
        syncBusinessIdentityUI();
      }
      if (state.activePage === 'dashboard') {
        window.PentolDashboard?.render();
      }
    });
  }

  function init() {
    ensureUsersSeeded();
    bindEvents();

    const existingSession = loadSession();
    if (existingSession) {
      state.currentUser = existingSession;
      enterAppShell();
    } else {
      window.AppUtils.refreshIcons();
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  // Ekspos API inti secara terstruktur untuk Phase 2-6
  window.PentolApp = {
    STORAGE_KEYS,
    PAGE_META,
    getState: () => ({ ...state }),
    navigateTo
  };
})(window, document);

