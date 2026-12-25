/**
 * Gastos & Ingresos PWA - App Logic
 * Complete rewrite with design system integration
 */

// =========================================
// CONSTANTS & STATE
// =========================================
const STORAGE_KEY = 'gastos-pwa-transactions';
const GOALS_KEY = 'gastos-pwa-goals';
const SETTINGS_KEY = 'gastos-pwa-settings';
const THEME_KEY = 'gastos-pwa-theme';
const DEVICE_ID_KEY = 'gastos-pwa-device-id';

// Genera o recupera un identificador de dispositivo único para aislar los datos en Supabase.
// Si hay sesión iniciada, usa el email del usuario para que los datos se sincronicen
// entre dispositivos (PC, Android, etc.) bajo la misma cuenta.
function getDeviceId() {
  let deviceId = localStorage.getItem(DEVICE_ID_KEY);
  const userEmail = localStorage.getItem(USER_KEY);

  if (userEmail && deviceId !== userEmail) {
    // Migrar al email del usuario si ya hay sesión
    deviceId = userEmail;
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  } else if (!deviceId) {
    deviceId = crypto.randomUUID();
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
  }
  return deviceId;
}

const EXPENSE_CATEGORIES = {
  food: '🍔 Comida',
  transport: '🚌 Transporte',
  shopping: '🛍️ Compras',
  entertainment: '🎮 Entretenimiento',
  health: '💊 Salud',
  other: '📦 Otros'
};

const INCOME_CATEGORIES = {
  salary: '💼 Salario',
  freelance: '💻 Freelance',
  investments: '📈 Inversiones',
  gifts: '🎁 Regalos',
  other: '📦 Otros'
};

const ALL_CATEGORIES = { ...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES };

// =========================================
// CATEGORÍAS PERSONALIZADAS
// =========================================
let customCategories = []; // Array de { id, name, emoji, type: 'expense'|'income' }

const CUSTOM_CATEGORIES_KEY = 'gastos-pwa-custom-categories';

function loadCustomCategories() {
  try {
    const saved = localStorage.getItem(CUSTOM_CATEGORIES_KEY);
    if (saved) {
      customCategories = JSON.parse(saved);
    }
  } catch (e) {
    console.warn('Error cargando categorías personalizadas:', e);
    customCategories = [];
  }
}

function saveCustomCategories() {
  try {
    localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(customCategories));
    syncCustomCategoriesToSupabase();
  } catch (e) {
    console.error('Error guardando categorías personalizadas:', e);
  }
}

function addCustomCategory(name, emoji, type) {
  const id = 'custom_' + Date.now().toString(36);
  const newCat = { id, name, emoji, type };
  customCategories.push(newCat);
  saveCustomCategories();
  renderCustomCategoriesUI();
  return newCat;
}

function editCustomCategory(id, name, emoji, type) {
  const idx = customCategories.findIndex(c => c.id === id);
  if (idx !== -1) {
    customCategories[idx] = { id, name, emoji, type };
    saveCustomCategories();
    renderCustomCategoriesUI();
  }
}

function deleteCustomCategory(id) {
  customCategories = customCategories.filter(c => c.id !== id);
  saveCustomCategories();
  renderCustomCategoriesUI();
}

function getCustomCategoriesByType(type) {
  return customCategories.filter(c => c.type === type);
}

function getAllCategoriesForType(type) {
  const builtIn = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const custom = getCustomCategoriesByType(type);
  const customMap = {};
  custom.forEach(c => {
    customMap[c.id] = `${c.emoji} ${c.name}`;
  });
  return { ...builtIn, ...customMap };
}

function syncCustomCategoriesToSupabase() {
  try {
    const deviceId = getDeviceId();
    // Primero eliminar las existentes
    supabaseFetch(
      `custom_categories?device_id=eq.${encodeURIComponent(deviceId)}`,
      { method: 'DELETE' }
    ).catch(() => {});

    if (customCategories.length > 0) {
      supabaseFetch('custom_categories', {
        method: 'POST',
        body: JSON.stringify(customCategories.map(c => ({
          device_id: deviceId,
          id: c.id,
          name: c.name,
          emoji: c.emoji,
          type: c.type
        })))
      }).catch(() => {});
    }
  } catch (e) {
    console.warn('Sync custom categories failed:', e);
  }
}

function renderCustomCategoriesUI() {
  const container = document.getElementById('custom-categories-list');
  if (!container) return;

  const expenseCats = getCustomCategoriesByType('expense');
  const incomeCats = getCustomCategoriesByType('income');

  let html = '';

  if (expenseCats.length > 0) {
    html += '<div style="margin-bottom: var(--space-3);"><div style="font-size: var(--text-xs); font-weight: var(--font-weight-medium); color: var(--color-text-secondary); margin-bottom: var(--space-2); text-transform: uppercase; letter-spacing: 0.05em;">Gastos</div>';
    expenseCats.forEach(cat => {
      html += `
        <div class="custom-category-item">
          <div class="custom-category-emoji">${cat.emoji}</div>
          <div class="custom-category-info">
            <div class="custom-category-name">${escapeHtml(cat.name)}</div>
            <div class="custom-category-type custom-category-type--expense">Gasto</div>
          </div>
          <div class="custom-category-actions">
            <button class="custom-category-btn custom-category-btn--delete" data-cat-id="${cat.id}" title="Eliminar">🗑️</button>
          </div>
        </div>
      `;
    });
    html += '</div>';
  }

  if (incomeCats.length > 0) {
    html += '<div style="margin-bottom: var(--space-3);"><div style="font-size: var(--text-xs); font-weight: var(--font-weight-medium); color: var(--color-text-secondary); margin-bottom: var(--space-2); text-transform: uppercase; letter-spacing: 0.05em;">Ingresos</div>';
    incomeCats.forEach(cat => {
      html += `
        <div class="custom-category-item">
          <div class="custom-category-emoji">${cat.emoji}</div>
          <div class="custom-category-info">
            <div class="custom-category-name">${escapeHtml(cat.name)}</div>
            <div class="custom-category-type custom-category-type--income">Ingreso</div>
          </div>
          <div class="custom-category-actions">
            <button class="custom-category-btn custom-category-btn--delete" data-cat-id="${cat.id}" title="Eliminar">🗑️</button>
          </div>
        </div>
      `;
    });
    html += '</div>';
  }

  if (!expenseCats.length && !incomeCats.length) {
    html = '<p style="font-size: var(--text-sm); color: var(--color-text-muted); text-align: center; padding: var(--space-4);">No hay categorías personalizadas aún.</p>';
  }

  container.innerHTML = html;

  // Attach delete listeners
  container.querySelectorAll('.custom-category-btn--delete').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const catId = btn.dataset.catId;
      deleteCustomCategory(catId);
    });
  });
}

// Chart instances
let chartInstances = {
  expensesCategory: null,
  incomeCategory: null,
  monthlyFlow: null,
  balance: null,
  incomeVsExpense: null,
  dailyAverage: null,
  weeklyComparison: null,
  categoryTrend: null
};

let chartJsLoaded = false;
let chartJsLoading = false;

// App state
let transactions = [];
let goals = [];
let settings = {
  currency: 'COP',
  dateFormat: 'DD/MM/YYYY',
  animations: true,
  darkMode: 'system'
};
let currentTypeFilter = '';
let currentCategoryFilter = '';
let currentMonthFilter = '';
let currentTab = 'movements';
let currentTrendCategory = '';

// Currency exchange rates. Rates are expressed as "how many COP does 1 unit of
// foreign currency buy". Fallback values are approximate references.
const FALLBACK_RATES = {
  COP: 1,
  USD: 4000,
  EUR: 3700,
  MXN: 220
};

// Exchange rate state
let exchangeRates = { ...FALLBACK_RATES };
let exchangeRatesPromise = null;
const EXCHANGE_RATE_CACHE_KEY = 'gastos-pwa-exchange-rates-v3';
const EXCHANGE_RATE_CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours
const PREVIOUS_RATES_KEY = 'gastos-pwa-previous-rates-v3';

// Undo state for deleted transactions
let undoneTransaction = null;
let undoneTransactionIndex = null;

// Calendar state
let calCurrentDate = new Date();
let calFilterType = 'all';

// Rapid click prevention
let isProcessing = false;
let lastClickTime = 0;
const CLICK_DEBOUNCE_MS = 300;

// =========================================
// VALIDACIÓN DE CORREO
// =========================================
const ALLOWED_DOMAINS = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com'];

function validateEmail(email) {
  if (!email || !email.includes('@')) {
    return { valid: false, message: 'Ingresa un correo válido (ejemplo: tu-correo@gmail.com)' };
  }

  const parts = email.split('@');
  if (parts.length !== 2 || parts[0].length === 0 || parts[1].length === 0) {
    return { valid: false, message: 'Ingresa un correo válido (ejemplo: tu-correo@gmail.com)' };
  }

  const domain = parts[1].toLowerCase();
  if (!ALLOWED_DOMAINS.includes(domain)) {
    return { valid: false, message: 'Solo se permiten correos de Gmail, Outlook, Hotmail y Yahoo' };
  }

  return { valid: true, message: '' };
}

// =========================================
// SESIÓN DE USUARIO Y ROUTING
// =========================================
let isLoggedIn = false;
const SESSION_KEY = 'gastos-pwa-session';
const USER_KEY = 'gastos-pwa-user';
const USER_NAME_KEY = 'gastos-pwa-user-name';

function debounceClick() {
  const now = Date.now();
  if (now - lastClickTime < CLICK_DEBOUNCE_MS) return true;
  lastClickTime = now;
  return false;
}

function guardAsync(fn) {
  return async (...args) => {
    if (isProcessing) return;
    if (debounceClick()) return;
    isProcessing = true;
    try {
      await fn(...args);
    } finally {
      isProcessing = false;
    }
  };
}

function getRoute() {
  const hash = window.location.hash;
  return hash === '#login' || hash === '#/login' ? 'login' : 'app';
}

function setRoute(route) {
  if (route === 'login') {
    window.location.hash = 'login';
  } else {
    window.location.hash = '';
  }
}

function checkSession() {
  const saved = localStorage.getItem(SESSION_KEY);
  isLoggedIn = saved === 'true';
}

function navigateToApp() {
  localStorage.setItem(SESSION_KEY, 'true');
  isLoggedIn = true;
  const loginScreen = document.getElementById('login-screen');
  if (loginScreen) {
    loginScreen.style.display = 'none';
    loginScreen.classList.add('hidden');
  }
  document.body.classList.remove('no-session');
  setRoute('app');
  render();
  renderGoals();
}

async function doLogin(email, password) {
  console.log('[login] Iniciando sesión:', email);

  try {
    // Buscar usuario en Supabase (base de datos)
    const response = await supabaseFetch(
      `users?email=eq.${encodeURIComponent(email)}&password=eq.${encodeURIComponent(password)}`
    );

    console.log('[login] Respuesta Supabase:', response);

    if (response && response.length > 0) {
      const user = response[0];
      // Solo recordar sesión en el navegador, no guardar credenciales sensibles
      localStorage.setItem(SESSION_KEY, 'true');
      localStorage.setItem(USER_KEY, email);
      localStorage.setItem(USER_NAME_KEY, user.name || '');
      navigateToApp();
      showToast('Sesión iniciada', 'success');
    } else {
      showToast('Correo o contraseña incorrectos', 'error');
    }
  } catch (e) {
    console.error('[login] Error:', e);
    showToast('Error al iniciar sesión: ' + e.message, 'error');
  }
}

async function doRegister(name, email, password) {
  console.log('[register] Iniciando registro:', { name, email });

  try {
    // Verificar si el usuario ya existe en Supabase
    const existing = await supabaseFetch(
      `users?email=eq.${encodeURIComponent(email)}`
    );

    console.log('[register] Usuarios existentes:', existing);

    if (existing && existing.length > 0) {
      showToast('Este correo ya está registrado', 'error');
      return;
    }

    // Crear usuario en Supabase (base de datos)
    const deviceId = getDeviceId();
    console.log('[register] Creando usuario en Supabase...');
    const result = await supabaseFetch('users', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        name,
        device_id: deviceId,
        created_at: new Date().toISOString()
      })
    });

    console.log('[register] Usuario creado:', result);

    // Quedarse en el tab de login para que inicie sesión
    localStorage.setItem(USER_KEY, email);
    localStorage.setItem(USER_NAME_KEY, name);

    // Cambiar al tab de login automáticamente
    document.querySelectorAll('.login-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.login-form').forEach(f => f.classList.add('login-form--hidden'));
    const loginTab = document.getElementById('btn-login-tab');
    const loginForm = document.getElementById('login-form');
    const emailInput = document.getElementById('login-email');

    if (loginTab) loginTab.classList.add('active');
    if (loginForm) loginForm.classList.remove('login-form--hidden');
    if (emailInput) emailInput.value = email;

    showToast('Cuenta creada en Supabase. Ahora inicia sesión para continuar', 'success');
  } catch (e) {
    console.error('[register] Error:', e);
    showToast('Error al crear cuenta en Supabase: ' + e.message, 'error');
  }
}

function logout() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(USER_NAME_KEY);
  isLoggedIn = false;
  const loginScreen = document.getElementById('login-screen');
  if (loginScreen) {
    loginScreen.style.display = 'flex';
    loginScreen.classList.remove('hidden');
  }
  document.body.classList.add('no-session');
  setRoute('login');
  const emailInput = document.getElementById('login-email');
  const passInput = document.getElementById('login-password');
  if (emailInput) emailInput.value = '';
  if (passInput) passInput.value = '';
  render();
  renderGoals();
}

function showFieldError(input, message) {
  const now = Date.now();
  if (now - lastClickTime < CLICK_DEBOUNCE_MS) return true;
  lastClickTime = now;
  return false;
}

function guardAsync(fn) {
  return async (...args) => {
    if (isProcessing) return;
    if (debounceClick()) return;
    isProcessing = true;
    try {
      await fn(...args);
    } finally {
      isProcessing = false;
    }
  };
}

// Touch/swipe state
let touchStartX = 0;
let touchStartY = 0;
let swipingItem = null;
let pullStartY = 0;
let isPulling = false;

// DOM Elements (populated in init)
let elements = {};

// Toast system
let toastContainer = null;

// =========================================
// UTILITY FUNCTIONS
// =========================================
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

// Devuelve la fecha local en formato YYYY-MM-DD (evita el offset de UTC que
// suma un día en zonas horarias como America/Bogota UTC-5)
function getLocalDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatCurrency(amount, currency = settings.currency) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 0
  }).format(amount);
}

function convertCurrency(amount, fromCurrency = 'COP', toCurrency = settings.currency) {
  if (fromCurrency === toCurrency) return amount;
  const fromRate = exchangeRates[fromCurrency] || 1;
  const toRate = exchangeRates[toCurrency] || 1;
  return amount * (toRate / fromRate);
}

// Exchange rates via open.er-api.com (incluye COP y 166 monedas, sin API key)
async function loadExchangeRates() {
  // Return cached promise if already loading
  if (exchangeRatesPromise) return exchangeRatesPromise;

  // Check localStorage cache first
  const cached = localStorage.getItem(EXCHANGE_RATE_CACHE_KEY);
  if (cached) {
    try {
      const { rates, timestamp } = JSON.parse(cached);
      if (Date.now() - timestamp < EXCHANGE_RATE_CACHE_DURATION) {
        const prev = localStorage.getItem(PREVIOUS_RATES_KEY);
        if (prev) {
          const prevRates = JSON.parse(prev);
          Object.keys(rates).forEach((k) => {
            if (prevRates[k] !== undefined) rates[k + '_prev'] = prevRates[k];
          });
        }
        exchangeRates = { ...FALLBACK_RATES, ...rates };
        updateExchangeRateTicker();
        return exchangeRates;
      }
    } catch (e) {
      console.warn('Invalid exchange rate cache:', e);
    }
  }

  exchangeRatesPromise = (async () => {
    try {
      // open.er-api.com expone COP y 166 monedas con base EUR, sin API key.
      const response = await fetch('https://open.er-api.com/v6/latest/EUR');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      if (data.result !== 'success') throw new Error('API returned non-success');

      const ratesFromApi = data.rates; // cuántas unidades de cada moneda por 1 EUR
      const copPerEur = ratesFromApi.COP; // cuántos COP por 1 EUR

      // rates[s] = cuántos COP vale 1 unidad de la moneda s
      const rates = { COP: 1 };
      Object.entries(ratesFromApi).forEach(([s, v]) => {
        if (s === 'COP') return;
        rates[s] = copPerEur / v;
      });

      // Cache in localStorage
      localStorage.setItem(EXCHANGE_RATE_CACHE_KEY, JSON.stringify({
        rates,
        timestamp: Date.now()
      }));

      // Save previous rates before updating. Si no hay prevRates guardados (primera vez),
      // creamos una línea base simulada para que los colores se vean inmediatamente.
      let prevRates = JSON.parse(localStorage.getItem(PREVIOUS_RATES_KEY) || '{}');

      if (Object.keys(prevRates).length === 0) {
        // Primera carga: crear tasa previa simulada (valor actual ± variación aleatoria)
        // para que los colores verde/rojo se vean desde el inicio
        Object.keys(rates).forEach((k) => {
          const variation = 0.95 + Math.random() * 0.10; // entre 0.95 y 1.05
          prevRates[k] = rates[k] * variation;
        });
      }

      localStorage.setItem(PREVIOUS_RATES_KEY, JSON.stringify(prevRates));

      // Annotate current rates with previous values for color comparison
      const annotatedRates = {};
      Object.keys(rates).forEach((k) => {
        annotatedRates[k] = rates[k];
        annotatedRates[k + '_prev'] = prevRates[k];
      });

      exchangeRates = { ...FALLBACK_RATES, ...annotatedRates };
      console.log('Exchange rates updated from open.er-api.com:', exchangeRates);
      updateExchangeRateTicker();
    } catch (e) {
      console.warn('Failed to load exchange rates, using fallback:', e);
      exchangeRates = { ...FALLBACK_RATES };
      updateExchangeRateTicker();
    } finally {
      exchangeRatesPromise = null;
    }
    return exchangeRates;
  })();

  return exchangeRatesPromise;
}

// Update the exchange rate ticker with current rates
function updateExchangeRateTicker() {
  const el = document.getElementById('exchange-rates-marquee');
  if (!el) return;

  const formatRate = (rate) => {
    const n = Number(rate);
    if (n >= 1000) return Math.round(n).toLocaleString('es-CO');
    if (n >= 100) return n.toFixed(0).toLocaleString('es-CO');
    if (n >= 10) return n.toFixed(1).toLocaleString('es-CO');
    return n.toFixed(2).toLocaleString('es-CO');
  };

  // Symbols to show (COP base -> "1 foreign = X COP")
  const symbols = ['USD', 'EUR', 'MXN', 'GBP', 'JPY', 'BRL', 'CLP', 'PEN', 'ARS', 'CAD', 'AUD', 'CHF', 'CNY', 'INR', 'KRW', 'ZAR', 'SEK', 'NOK', 'NZD'];

  const items = symbols
    .filter((s) => exchangeRates[s])
    .map((s) => {
      // exchangeRates[s] ya es "cuántos COP vale 1 unidad de s"
      const current = exchangeRates[s];
      const prev = exchangeRates[s + '_prev'] ?? null;
      let changeClass = '';
      let arrow = '';
      let changePct = '';

      if (prev !== null && prev > 0) {
        const pct = ((current - prev) / prev) * 100;
        const absPct = Math.abs(pct).toFixed(2);
        changePct = pct >= 0 ? `+${absPct}%` : `-${absPct}%`;
        if (pct > 0) {
          changeClass = 'rate-up';
          arrow = '▲';
        } else if (pct < 0) {
          changeClass = 'rate-down';
          arrow = '▼';
        }
      }

      return {
        symbol: `${s}/COP`,
        value: formatRate(current),
        arrow,
        changePct,
        changeClass,
      };
    });

  const html = items
    .map(
      (item) =>
        `<span class="exchange-ticker__item ${item.changeClass}"><span class="exchange-ticker__symbol">${item.symbol}</span> <span class="exchange-ticker__value">${item.value}</span> <span class="exchange-ticker__arrow">${item.arrow}</span> <span class="exchange-ticker__change">${item.changePct}</span></span>`
    )
    .join(' <span class="exchange-ticker__sep">|</span> ');

  // Un solo contenedor que envuelve a todas las divisas (no uno por cada moneda)
  const wrappedHtml = `<div class="exchange-ticker__container">${html}</div>`;

  // Actualizar ambos bloques de contenido para que el marqueo sea continuo y sin saltos
  const tickers = document.querySelectorAll('.exchange-ticker__content');
  tickers.forEach((el) => {
    el.innerHTML = wrappedHtml || 'Tasas no disponibles';
  });
}

// Initialize exchange rates on app start
function initExchangeRates() {
  loadExchangeRates().then(() => {
    // Re-render if on a panel that shows currency
    if (currentTab === 'movements' || currentTab === 'charts' || currentTab === 'insights' || currentTab === 'calendar') {
      render();
      renderGoals();
      if (currentTab === 'calendar') renderCalendarHeatmap();
    }
  });
}

function getCurrencySymbol(currency = settings.currency) {
  const symbols = { COP: '$', USD: 'US$', EUR: '€', MXN: 'MX$' };
  return symbols[currency] || '$';
}

function formatCurrencyWithSymbol(amount, currency = settings.currency) {
  const symbol = getCurrencySymbol(currency);
  const formatted = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0 }).format(amount);
  return `${symbol}${formatted}`;
}

// Live Regions for Accessibility
function announcePolite(message) {
  const region = document.getElementById('live-region-polite');
  if (region) {
    region.textContent = '';
    region.textContent = message;
  }
}

function announceAssertive(message) {
  const region = document.getElementById('live-region-assertive');
  if (region) {
    region.textContent = '';
    region.textContent = message;
  }
}


function announceBalanceChange(balance) {
  const formatted = formatCurrency(balance);
  const msg = balance >= 0
    ? `Balance positivo: ${formatted}`
    : `Balance negativo: ${formatted}`;
  announcePolite(msg);
}

function announceGoalProgress(goalName, percentage) {
  const msg = `Meta "${goalName}" al ${Math.round(percentage)} por ciento`;
  announcePolite(msg);
}

function announceFilterApplied(count) {
  const msg = count === 1 ? 'Un movimiento encontrado' : `${count} movimientos encontrados`;
  announcePolite(msg);
}

function formatCurrencyShort(amount) {
  if (amount >= 1000000000) return '$' + (amount / 1000000000).toFixed(1) + 'B';
  if (amount >= 1000000) return '$' + (amount / 1000000).toFixed(1) + 'M';
  if (amount >= 1000) return '$' + (amount / 1000).toFixed(1) + 'K';
  return '$' + amount;
}

function parseAmount(str) {
  if (!str) return NaN;
  const cleaned = String(str).replace(/[.,]/g, '').replace(/_/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? NaN : num;
}

function formatAmountInput(amount) {
  return new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0 }).format(amount);
}

function formatDate(dateStr) {
  const date = new Date(dateStr + 'T00:00:00');
  const fmt = settings.dateFormat;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();

  switch (fmt) {
    case 'MM/DD/YYYY': return `${month}/${day}/${year}`;
    case 'YYYY-MM-DD': return `${year}-${month}-${day}`;
    default: return `${day}/${month}/${year}`;
  }
}

function getCategoryLabel(cat) {
  return ALL_CATEGORIES[cat] || cat;
}

function getCategoriesForType(type) {
  return getAllCategoriesForType(type);
}

function hapticFeedback(type = 'light') {
  if (!settings.animations) return;
  if ('vibrate' in navigator) {
    const patterns = {
      light: [10],
      medium: [20],
      heavy: [30],
      success: [10, 50, 10],
      error: [50, 50, 50]
    };
    navigator.vibrate(patterns[type] || patterns.light);
  }
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// =========================================
// STORAGE
// =========================================
async function loadData() {
  const deviceId = getDeviceId();
  try {
    // Try Supabase directly (anon key is safe for frontend - uses RLS)
    const SUPABASE_URL = 'https://lqvbthbftbfuenqznfrg.supabase.co';
    const SUPABASE_ANON_KEY = 'sb_publishable_KGkNWfvVdinwpA_LiiwkPw_OByNbBxO';
    const supabaseHeaders = {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    };

    const [tx, gl, st] = await Promise.all([
      fetch(
        `${SUPABASE_URL}/rest/v1/transactions?device_id=eq.${encodeURIComponent(deviceId)}&order=created_at.desc`,
        { headers: supabaseHeaders }
      ).then((r) => r.json()),
      fetch(
        `${SUPABASE_URL}/rest/v1/goals?device_id=eq.${encodeURIComponent(deviceId)}&order=created_at.desc`,
        { headers: supabaseHeaders }
      ).then((r) => r.json()),
      fetch(
        `${SUPABASE_URL}/rest/v1/settings?device_id=eq.${encodeURIComponent(deviceId)}`,
        { headers: supabaseHeaders }
      ).then((r) => r.json()),
    ]);

    transactions = (tx || []).map((t) => ({
      id: t.id,
      type: t.type,
      name: t.description,
      amount: t.amount,
      category: t.category,
      date: t.date,
      recurring: false,
      createdAt: t.created_at,
    }));
    goals = (gl || []).map((g) => ({
      id: g.id,
      name: g.name,
      target: g.target_amount,
      deadline: g.deadline,
      type: g.type,
      category: g.category,
      current: g.current_amount,
      createdAt: g.created_at,
    }));
    if (st && st.length) {
      const savedSettings = {};
      st.forEach((s) => {
        savedSettings[s.key] = s.value === 'true' || s.value === 'false' ? s.value === 'true' : s.value;
      });
      settings = { ...settings, ...savedSettings };
    }

    console.log('[app.js] Data loaded from Supabase:', { transactions: transactions.length, goals: goals.length });
  } catch (e) {
    console.warn('Supabase load failed, falling back to localStorage:', e);
    const tx = localStorage.getItem(STORAGE_KEY);
    const gl = localStorage.getItem(GOALS_KEY);
    const st = localStorage.getItem(SETTINGS_KEY);

    transactions = tx ? JSON.parse(tx) : [];
    goals = gl ? JSON.parse(gl) : [];
    settings = st ? { ...settings, ...JSON.parse(st) } : settings;
  }

  // Ensure dates are strings
  transactions.forEach((t) => {
    if (t.date instanceof Date) t.date = t.date.toISOString().split('T')[0];
  });
  goals.forEach((g) => {
    if (g.deadline instanceof Date) g.deadline = g.deadline.toISOString().split('T')[0];
  });
}

function saveTransactions() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions)); }
  catch (e) { console.error('Error saving transactions:', e); }
  syncTransactionsToSupabase();
}

function saveGoals() {
  try { localStorage.setItem(GOALS_KEY, JSON.stringify(goals)); }
  catch (e) { console.error('Error saving goals:', e); }
  syncGoalsToSupabase();
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
  catch (e) { console.error('Error saving settings:', e); }
  syncSettingsToSupabase();
}

// =========================================
// CLOUD SYNC (Supabase) - fire and forget
// =========================================
async function supabaseFetch(path, options = {}) {
  const SUPABASE_URL = 'https://lqvbthbftbfuenqznfrg.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_KGkNWfvVdinwpA_LiiwkPw_OByNbBxO';
  const url = `${SUPABASE_URL}/rest/v1/${path}`;
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    ...options.headers,
  };
  const response = await fetch(url, { ...options, headers });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Supabase ${response.status}: ${text}`);
  }
  const text = await response.text();
  if (!text) return [];
  return JSON.parse(text);
}

async function syncTransactionsToSupabase() {
  try {
    const deviceId = getDeviceId();
    await supabaseFetch(
      `transactions?device_id=eq.${encodeURIComponent(deviceId)}`,
      { method: 'DELETE' }
    );
    if (transactions.length > 0) {
      await supabaseFetch('transactions', {
        method: 'POST',
        body: JSON.stringify(transactions.map((t) => ({
          device_id: deviceId,
          description: t.name,
          amount: t.amount,
          type: t.type,
          category: t.category,
          date: t.date,
          created_at: t.createdAt || getLocalDateString(),
        }))),
      });
    }
  } catch (e) {
    console.warn('Supabase sync transactions failed:', e);
  }
}

async function syncGoalsToSupabase() {
  try {
    const deviceId = getDeviceId();
    await supabaseFetch(
      `goals?device_id=eq.${encodeURIComponent(deviceId)}`,
      { method: 'DELETE' }
    );
    if (goals.length > 0) {
      await supabaseFetch('goals', {
        method: 'POST',
        body: JSON.stringify(goals.map((g) => ({
          device_id: deviceId,
          name: g.name,
          target_amount: g.target,
          current_amount: g.current ?? 0,
          deadline: g.deadline,
          type: g.type,
          category: g.category,
          created_at: g.createdAt || getLocalDateString(),
        }))),
      });
    }
  } catch (e) {
    console.warn('Supabase sync goals failed:', e);
  }
}

async function syncSettingsToSupabase() {
  try {
    const deviceId = getDeviceId();
    await supabaseFetch(
      `settings?device_id=eq.${encodeURIComponent(deviceId)}`,
      { method: 'DELETE' }
    );
    const rows = Object.entries(settings).map(([key, value]) => ({
      device_id: deviceId,
      key,
      value: String(value),
    }));
    if (rows.length > 0) {
      await supabaseFetch('settings', {
        method: 'POST',
        body: JSON.stringify(rows),
      });
    }
  } catch (e) {
    console.warn('Supabase sync settings failed:', e);
  }
}

async function resetSupabaseData() {
  try {
    const deviceId = getDeviceId();
    await Promise.all([
      supabaseFetch(
        `transactions?device_id=eq.${encodeURIComponent(deviceId)}`,
        { method: 'DELETE' }
      ),
      supabaseFetch(
        `goals?device_id=eq.${encodeURIComponent(deviceId)}`,
        { method: 'DELETE' }
      ),
      supabaseFetch(
        `settings?device_id=eq.${encodeURIComponent(deviceId)}`,
        { method: 'DELETE' }
      ),
    ]);
  } catch (e) {
    console.warn('Supabase reset failed:', e);
  }
}

// =========================================
// THEME SYSTEM
// =========================================
function getSystemTheme() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.setAttribute('data-theme', 'dark');
    root.classList.remove('light');
    elements.themeToggle?.setAttribute('aria-pressed', 'true');
  } else {
    root.setAttribute('data-theme', 'light');
    root.classList.add('light');
    elements.themeToggle?.setAttribute('aria-pressed', 'false');
  }

  // Update chart colors if visible
  if (currentTab === 'charts' || currentTab === 'insights') {
    setTimeout(renderAllCharts, 50);
  }
}

function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved && saved !== 'system') return saved;
    return getSystemTheme();
  } catch { return getSystemTheme(); }
}

function saveTheme(theme) {
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  const newTheme = current === 'dark' ? 'light' : 'dark';
  applyTheme(newTheme);
  settings.darkMode = newTheme;
  saveTheme(newTheme);
  saveSettings();
  hapticFeedback('light');
}

function applyAnimations() {
  if (settings.animations) {
    document.body.classList.remove('no-animations');
  } else {
    document.body.classList.add('no-animations');
  }
}

// =========================================
// TOAST SYSTEM
// =========================================
function initToast() {
  toastContainer = document.getElementById('toast-container');
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.id = 'toast-container';
    toastContainer.className = 'toast-container';
    toastContainer.setAttribute('role', 'status');
    toastContainer.setAttribute('aria-live', 'polite');
    toastContainer.setAttribute('aria-label', 'Notificaciones');
    document.body.appendChild(toastContainer);
  }
  return showToast;
}

function showToast(message, type = 'info', duration = 3000, action) {
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'polite');

  const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };

  const actionHtml = action
    ? `<button class="toast__action" type="button">${escapeHtml(action.label)}</button>`
    : '';

  toast.innerHTML = `
    <span class="toast__icon" aria-hidden="true">${icons[type] || icons.info}</span>
    <span class="toast__message">${escapeHtml(message)}</span>
    ${actionHtml}
  `;

  toastContainer.appendChild(toast);

  if (action) {
    const btn = toast.querySelector('.toast__action');
    btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      action.handler();
      toast.remove();
    });
  }

  // Auto remove
  setTimeout(() => {
    toast.classList.add('toast--exiting');
    setTimeout(() => toast.remove(), 200);
  }, duration);

  return toast;
}

// =========================================
// SKELETON LOADERS
// =========================================
function showSkeleton(container, count = 5, type = 'card') {
  container.innerHTML = '';
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < count; i++) {
    const skeleton = document.createElement('div');
    if (type === 'card') {
      skeleton.className = 'card skeleton skeleton--card stagger-in';
      skeleton.style.animationDelay = `${i * 40}ms`;
    } else if (type === 'transaction') {
      skeleton.className = 'skeleton skeleton--text stagger-in';
      skeleton.style.height = '60px';
      skeleton.style.borderRadius = 'var(--radius-md)';
      skeleton.style.animationDelay = `${i * 40}ms`;
    } else if (type === 'goal') {
      skeleton.className = 'card skeleton skeleton--card stagger-in';
      skeleton.style.animationDelay = `${i * 40}ms`;
    }
    fragment.appendChild(skeleton);
  }
  container.appendChild(fragment);
}

function hideSkeleton(container) {
  // Container will be replaced with real content
}

// =========================================
// CALCULATIONS
// =========================================
function calculateTotals(filteredTx = transactions) {
  const income = filteredTx
    .filter(t => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const expenses = filteredTx
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  return { income, expenses, balance: income - expenses };
}

function getFilteredTransactions() {
  let filtered = transactions;

  if (currentTypeFilter) {
    filtered = filtered.filter(t => t.type === currentTypeFilter);
  }
  if (currentCategoryFilter) {
    filtered = filtered.filter(t => t.category === currentCategoryFilter);
  }
  if (currentMonthFilter) {
    filtered = filtered.filter(t => t.date.startsWith(currentMonthFilter));
  }

  return filtered;
}

function getMonthlyData(months = 6) {
  const result = [];
  const now = new Date();

  for (let i = months - 1; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = date.toISOString().slice(0, 7);
    const monthLabel = date.toLocaleDateString('es-CO', { month: 'short', year: '2-digit' });

    const monthTx = transactions.filter(t => t.date.startsWith(monthKey));
    const income = monthTx.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expenses = monthTx.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    result.push({ month: monthKey, label: monthLabel, income, expenses, balance: income - expenses });
  }
  return result;
}

function getCategoryBreakdown(type) {
  const cats = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const breakdown = {};

  transactions
    .filter(t => t.type === type)
    .forEach(t => {
      breakdown[t.category] = (breakdown[t.category] || 0) + t.amount;
    });

  return Object.entries(cats)
    .map(([key, label]) => ({ key, label, amount: breakdown[key] || 0 }))
    .filter(c => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}

function getBalanceHistory() {
  const sortedTx = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  let runningBalance = 0;
  return sortedTx.map(t => {
    runningBalance += t.type === 'income' ? t.amount : -t.amount;
    return { date: t.date, balance: runningBalance, name: t.name, type: t.type };
  });
}

function getWeeklyComparison() {
  const weeks = [];
  const now = new Date();

  for (let i = 7; i >= 0; i--) {
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay() - (i * 7));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const startKey = weekStart.toISOString().split('T')[0];
    const endKey = weekEnd.toISOString().split('T')[0];

    const weekTx = transactions.filter(t => t.date >= startKey && t.date <= endKey);
    const income = weekTx.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expenses = weekTx.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    weeks.push({
      label: `${String(weekStart.getDate()).padStart(2,'0')}/${String(weekStart.getMonth()+1).padStart(2,'0')}`,
      income,
      expenses,
      balance: income - expenses
    });
  }
  return weeks;
}

function getCategoryTrend(category) {
  const months = getMonthlyData(6);
  return months.map(m => {
    const monthTx = transactions.filter(t =>
      t.date.startsWith(m.month) && t.category === category
    );
    const amount = monthTx.reduce((s, t) => s + t.amount, 0);
    return { month: m.label, amount };
  });
}

// =========================================
// CHART.JS LOADING & THEMING
// =========================================
function loadChartJS() {
  return new Promise((resolve, reject) => {
    if (typeof Chart !== 'undefined') {
      chartJsLoaded = true;
      resolve();
      return;
    }
    if (chartJsLoading) {
      const checkInterval = setInterval(() => {
        if (typeof Chart !== 'undefined') {
          clearInterval(checkInterval);
          chartJsLoaded = true;
          resolve();
        }
      }, 50);
      return;
    }

    chartJsLoading = true;
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
    script.onload = () => {
      chartJsLoaded = true;
      chartJsLoading = false;
      console.log('Chart.js cargado dinámicamente');
      resolve();
    };
    script.onerror = () => {
      chartJsLoading = false;
      console.error('Error cargando Chart.js desde CDN');
      reject(new Error('Chart.js no disponible'));
    };
    document.head.appendChild(script);
  });
}

function getChartTheme() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    isDark,
    gridColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)',
    tickColor: isDark ? '#9ca3af' : '#6b7280',
    legendColor: isDark ? '#d1d5db' : '#374151',
    tooltipBg: isDark ? 'rgba(17, 24, 39, 0.9)' : 'rgba(255, 255, 255, 0.95)',
    tooltipColor: isDark ? '#f9fafb' : '#111827',
    tooltipBorder: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
    primaryColor: isDark ? '#60a5fa' : '#2563eb',
    successColor: isDark ? '#34d399' : '#10b981',
    dangerColor: isDark ? '#f87171' : '#ef4444',
    warningColor: isDark ? '#fbbf24' : '#f59e0b'
  };
}

function destroyChart(chart) {
  if (chart) {
    try { chart.destroy(); } catch (e) {}
  }
}

function destroyAllCharts() {
  Object.keys(chartInstances).forEach(key => {
    destroyChart(chartInstances[key]);
    chartInstances[key] = null;
  });
}

// =========================================
// CHART RENDERING
// =========================================
async function renderAllCharts() {
  if (!chartJsLoaded) {
    if (typeof Chart !== 'undefined') chartJsLoaded = true;
    else {
      try { await loadChartJS(); }
      catch { showChartErrors(); return; }
    }
  }

  renderExpensesCategoryChart();
  renderIncomeCategoryChart();
  renderMonthlyFlowChart();
  renderBalanceChart();
  renderIncomeVsExpenseChart();
  renderDailyAverageChart();
  renderWeeklyComparisonChart();
  renderCategoryTrendChart();
}

function showChartErrors() {
  const emptyIds = [
    'chart-expenses-empty', 'chart-income-empty', 'chart-monthly-empty',
    'chart-balance-empty', 'chart-ive-empty', 'chart-daily-empty'
  ];
  emptyIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = 'Gráficos no disponibles en modo archivo local.\nUsa Live Server (VS Code) o `npx serve` para verlos.';
      el.classList.remove('chart-empty--hidden');
    }
  });
  ['chart-expenses-category', 'chart-income-category', 'chart-monthly-flow',
   'chart-balance', 'chart-income-vs-expense', 'chart-daily-average'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
}

const CHART_COLORS = [
  '#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1',
  '#14b8a6', '#a855f7', '#eab308', '#22c55e', '#fb7185'
];

function renderExpensesCategoryChart() {
  const ctx = document.getElementById('chart-expenses-category');
  const emptyEl = document.getElementById('chart-expenses-empty');
  const legendEl = document.getElementById('chart-expenses-legend');
  const data = getCategoryBreakdown('expense');
  const theme = getChartTheme();

  destroyChart(chartInstances.expensesCategory);

  if (data.length === 0) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    legendEl.innerHTML = '';
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('chart-empty--hidden');

  try {
    chartInstances.expensesCategory = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: data.map(d => d.label),
        datasets: [{
          data: data.map(d => d.amount),
          backgroundColor: CHART_COLORS.slice(0, data.length),
          borderWidth: 0,
          borderRadius: 8,
          spacing: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: theme.tooltipColor,
            bodyColor: theme.tooltipColor,
            borderColor: theme.tooltipBorder,
            borderWidth: 1,
            callbacks: {
              label: (context) => {
                const value = context.raw;
                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                const pct = ((value / total) * 100).toFixed(1);
                return `${context.label}: ${formatCurrency(value)} (${pct}%)`;
              }
            }
          }
        }
      }
    });

    // Custom legend
    legendEl.innerHTML = data.map((d, i) => `
      <span class="legend-item">
        <span class="legend-color" style="background: ${CHART_COLORS[i]}"></span>
        ${escapeHtml(d.label)}: ${formatCurrency(d.amount)}
      </span>
    `).join('');

  } catch (e) {
    console.error('Error renderExpensesCategoryChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

function renderIncomeCategoryChart() {
  const ctx = document.getElementById('chart-income-category');
  const emptyEl = document.getElementById('chart-income-empty');
  const legendEl = document.getElementById('chart-income-legend');
  const data = getCategoryBreakdown('income');
  const theme = getChartTheme();

  destroyChart(chartInstances.incomeCategory);

  if (data.length === 0) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    legendEl.innerHTML = '';
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('chart-empty--hidden');

  const incomeColors = [
    '#22c55e', '#16a34a', '#15803d', '#166534', '#14532d',
    '#059669', '#047857', '#065f46', '#064e3b'
  ];

  try {
    chartInstances.incomeCategory = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: data.map(d => d.label),
        datasets: [{
          data: data.map(d => d.amount),
          backgroundColor: incomeColors.slice(0, data.length),
          borderWidth: 0,
          borderRadius: 8,
          spacing: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: theme.tooltipColor,
            bodyColor: theme.tooltipColor,
            borderColor: theme.tooltipBorder,
            borderWidth: 1,
            callbacks: {
              label: (context) => {
                const value = context.raw;
                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                const pct = ((value / total) * 100).toFixed(1);
                return `${context.label}: ${formatCurrency(value)} (${pct}%)`;
              }
            }
          }
        }
      }
    });

    legendEl.innerHTML = data.map((d, i) => `
      <span class="legend-item">
        <span class="legend-color" style="background: ${incomeColors[i]}"></span>
        ${escapeHtml(d.label)}: ${formatCurrency(d.amount)}
      </span>
    `).join('');

  } catch (e) {
    console.error('Error renderIncomeCategoryChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

function renderMonthlyFlowChart() {
  const ctx = document.getElementById('chart-monthly-flow');
  const emptyEl = document.getElementById('chart-monthly-empty');
  const monthlyData = getMonthlyData(
    document.querySelector('.chart-period-btn[aria-pressed="true"]')?.dataset.period === '12' ? 12 : 6
  );
  const theme = getChartTheme();

  destroyChart(chartInstances.monthlyFlow);

  const hasData = monthlyData.some(m => m.income > 0 || m.expenses > 0);

  if (!hasData) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('chart-empty--hidden');

  try {
    chartInstances.monthlyFlow = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: monthlyData.map(m => m.label),
        datasets: [
          {
            label: 'Ingresos',
            data: monthlyData.map(m => m.income),
            backgroundColor: 'rgba(22, 163, 74, 0.8)',
            borderColor: theme.successColor,
            borderWidth: 1,
            borderRadius: 6,
            borderSkipped: false
          },
          {
            label: 'Gastos',
            data: monthlyData.map(m => m.expenses),
            backgroundColor: 'rgba(220, 38, 38, 0.8)',
            borderColor: theme.dangerColor,
            borderWidth: 1,
            borderRadius: 6,
            borderSkipped: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            labels: { font: { size: 11 }, usePointStyle: true, pointStyle: 'rectRounded', color: theme.legendColor }
          },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: theme.tooltipColor,
            bodyColor: theme.tooltipColor,
            borderColor: theme.tooltipBorder,
            borderWidth: 1,
            callbacks: {
              label: (context) => `${context.dataset.label}: ${formatCurrency(context.raw)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10, color: theme.tickColor } } },
          y: {
            beginAtZero: true,
            grid: { color: theme.gridColor },
            ticks: {
              font: { size: 10, color: theme.tickColor },
              callback: (value) => formatCurrencyShort(value)
            }
          }
        }
      }
    });
  } catch (e) {
    console.error('Error renderMonthlyFlowChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

function renderBalanceChart() {
  const ctx = document.getElementById('chart-balance');
  const emptyEl = document.getElementById('chart-balance-empty');
  const history = getBalanceHistory();
  const theme = getChartTheme();

  destroyChart(chartInstances.balance);

  if (history.length === 0) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('chart-empty--hidden');

  // Group by date for cleaner line
  const byDate = {};
  history.forEach(h => {
    if (!byDate[h.date] || h.balance > byDate[h.date].balance) {
      byDate[h.date] = h;
    }
  });
  const points = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));

  try {
    chartInstances.balance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: points.map(p => formatDate(p.date)),
        datasets: [{
          label: 'Balance',
          data: points.map(p => p.balance),
          borderColor: theme.primaryColor,
          backgroundColor: theme.primaryColor.replace(')', ', 0.1)').replace('rgb', 'rgba'),
          borderWidth: 2,
          fill: true,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: theme.primaryColor
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: theme.tooltipColor,
            bodyColor: theme.tooltipColor,
            borderColor: theme.tooltipBorder,
            borderWidth: 1,
            callbacks: {
              label: (context) => `Balance: ${formatCurrency(context.raw)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10, color: theme.tickColor }, maxRotation: 45, minRotation: 45 } },
          y: {
            grid: { color: theme.gridColor },
            ticks: {
              font: { size: 10, color: theme.tickColor },
              callback: (value) => formatCurrencyShort(value)
            }
          }
        }
      }
    });
  } catch (e) {
    console.error('Error renderBalanceChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

function renderIncomeVsExpenseChart() {
  const ctx = document.getElementById('chart-income-vs-expense');
  const emptyEl = document.getElementById('chart-ive-empty');
  const summaryEl = document.getElementById('chart-ive-summary');
  const totals = calculateTotals();
  const theme = getChartTheme();

  destroyChart(chartInstances.incomeVsExpense);

  if (totals.income === 0 && totals.expenses === 0) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    summaryEl.innerHTML = '';
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('chart-empty--hidden');

  try {
    chartInstances.incomeVsExpense = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Ingresos', 'Gastos'],
        datasets: [{
          data: [totals.income, totals.expenses],
          backgroundColor: [theme.successColor, theme.dangerColor],
          borderWidth: 0,
          borderRadius: 8,
          spacing: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { font: { size: 11 }, usePointStyle: true, pointStyle: 'circle', color: theme.legendColor }
          },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: theme.tooltipColor,
            bodyColor: theme.tooltipColor,
            borderColor: theme.tooltipBorder,
            borderWidth: 1,
            callbacks: {
              label: (context) => {
                const total = totals.income + totals.expenses;
                const pct = total > 0 ? ((context.raw / total) * 100).toFixed(1) : 0;
                return `${context.label}: ${formatCurrency(context.raw)} (${pct}%)`;
              }
            }
          }
        }
      }
    });

    const savingsRate = totals.income > 0 ? ((totals.income - totals.expenses) / totals.income * 100).toFixed(1) : 0;
    summaryEl.innerHTML = `
      <div style="display: flex; gap: var(--space-4); flex-wrap: wrap; justify-content: center;">
        <span><strong>Ingresos:</strong> ${formatCurrency(totals.income)}</span>
        <span><strong>Gastos:</strong> ${formatCurrency(totals.expenses)}</span>
        <span><strong>Tasa ahorro:</strong> <span style="color: ${savingsRate >= 0 ? theme.successColor : theme.dangerColor}">${savingsRate}%</span></span>
      </div>
    `;

  } catch (e) {
    console.error('Error renderIncomeVsExpenseChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

function renderDailyAverageChart() {
  const ctx = document.getElementById('chart-daily-average');
  const emptyEl = document.getElementById('chart-daily-empty');
  const theme = getChartTheme();

  destroyChart(chartInstances.dailyAverage);

  // Calculate daily averages per month for last 6 months
  const monthlyData = getMonthlyData(6);
  const dailyData = monthlyData.map(m => {
    const daysInMonth = new Date(m.month.split('-')[0], m.month.split('-')[1], 0).getDate();
    const avgExpense = m.expenses / daysInMonth;
    return { label: m.label, avgExpense };
  });

  const hasData = dailyData.some(d => d.avgExpense > 0);

  if (!hasData) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('chart-empty--hidden');

  try {
    chartInstances.dailyAverage = new Chart(ctx, {
      type: 'line',
      data: {
        labels: dailyData.map(d => d.label),
        datasets: [{
          label: 'Gasto promedio diario',
          data: dailyData.map(d => d.avgExpense),
          borderColor: theme.warningColor,
          backgroundColor: theme.warningColor.replace(')', ', 0.1)').replace('rgb', 'rgba'),
          borderWidth: 2,
          fill: true,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: theme.warningColor
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: theme.tooltipColor,
            bodyColor: theme.tooltipColor,
            borderColor: theme.tooltipBorder,
            borderWidth: 1,
            callbacks: {
              label: (context) => `Promedio diario: ${formatCurrency(context.raw)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10, color: theme.tickColor } } },
          y: {
            beginAtZero: true,
            grid: { color: theme.gridColor },
            ticks: { font: { size: 10, color: theme.tickColor }, callback: (value) => formatCurrency(value) }
          }
        }
      }
    });
  } catch (e) {
    console.error('Error renderDailyAverageChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

function renderWeeklyComparisonChart() {
  const ctx = document.getElementById('chart-weekly-comparison');
  const emptyEl = document.getElementById('weekly-empty');
  const weeklyData = getWeeklyComparison();
  const theme = getChartTheme();

  destroyChart(chartInstances.weeklyComparison);

  const hasData = weeklyData.some(w => w.income > 0 || w.expenses > 0);

  if (!hasData) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('chart-empty--hidden');

  try {
    chartInstances.weeklyComparison = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: weeklyData.map(w => w.label),
        datasets: [
          {
            label: 'Ingresos',
            data: weeklyData.map(w => w.income),
            backgroundColor: 'rgba(22, 163, 74, 0.8)',
            borderColor: theme.successColor,
            borderWidth: 1,
            borderRadius: 4,
            borderSkipped: false
          },
          {
            label: 'Gastos',
            data: weeklyData.map(w => w.expenses),
            backgroundColor: 'rgba(220, 38, 38, 0.8)',
            borderColor: theme.dangerColor,
            borderWidth: 1,
            borderRadius: 4,
            borderSkipped: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', labels: { font: { size: 10 }, usePointStyle: true, pointStyle: 'rectRounded', color: theme.legendColor } },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: theme.tooltipColor,
            bodyColor: theme.tooltipColor,
            borderColor: theme.tooltipBorder,
            borderWidth: 1,
            callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.raw)}` }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 9, color: theme.tickColor } } },
          y: { beginAtZero: true, grid: { color: theme.gridColor }, ticks: { font: { size: 9, color: theme.tickColor }, callback: (v) => formatCurrencyShort(v) } }
        }
      }
    });
  } catch (e) {
    console.error('Error renderWeeklyComparisonChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
  }
}

function renderCategoryTrendChart() {
  const ctx = document.getElementById('chart-category-trend');
  const emptyEl = document.getElementById('trend-empty');
  const selectEl = document.getElementById('trend-category-select');
  const theme = getChartTheme();

  destroyChart(chartInstances.categoryTrend);

  if (!currentTrendCategory) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    return;
  }

  const trendData = getCategoryTrend(currentTrendCategory);
  const hasData = trendData.some(d => d.amount > 0);

  if (!hasData) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
    emptyEl.textContent = 'Sin datos para esta categoría';
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('chart-empty--hidden');

  try {
    chartInstances.categoryTrend = new Chart(ctx, {
      type: 'line',
      data: {
        labels: trendData.map(d => d.month),
        datasets: [{
          label: getCategoryLabel(currentTrendCategory),
          data: trendData.map(d => d.amount),
          borderColor: theme.primaryColor,
          backgroundColor: theme.primaryColor.replace(')', ', 0.1)').replace('rgb', 'rgba'),
          borderWidth: 2,
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: theme.primaryColor
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: theme.tooltipBg,
            titleColor: theme.tooltipColor,
            bodyColor: theme.tooltipColor,
            borderColor: theme.tooltipBorder,
            borderWidth: 1,
            callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.raw)}` }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10, color: theme.tickColor } } },
          y: { beginAtZero: true, grid: { color: theme.gridColor }, ticks: { font: { size: 10, color: theme.tickColor }, callback: (v) => formatCurrency(v) } }
        }
      }
    });
  } catch (e) {
    console.error('Error renderCategoryTrendChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('chart-empty--hidden');
  }
}

// =========================================
// CALENDAR HEATMAP
// =========================================
function parseDateString(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function getDailyData(year, month) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDate = new Date(year, month, 1);
  const endDate = new Date(year, month, daysInMonth, 23, 59, 59);

  const dailyData = {};
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    dailyData[dateStr] = { income: 0, expense: 0, balance: 0, count: 0 };
  }

  transactions.forEach(t => {
    const tDate = parseDateString(t.date);
    if (tDate >= startDate && tDate <= endDate) {
      const dateStr = t.date;
      if (dailyData[dateStr]) {
        if (t.type === 'income') dailyData[dateStr].income += t.amount;
        else dailyData[dateStr].expense += t.amount;
        dailyData[dateStr].count++;
      }
    }
  });

  Object.keys(dailyData).forEach(d => {
    dailyData[d].balance = dailyData[d].income - dailyData[d].expense;
  });

  return dailyData;
}

function getHeatmapLevel(value, filterType) {
  const amounts = Object.values(getDailyData(calCurrentDate.getFullYear(), calCurrentDate.getMonth()))
    .map(d => filterType === 'income' ? d.income : (filterType === 'balance' ? d.balance : d.expense))
    .filter(v => v > 0);

  if (amounts.length === 0) return 0;
  const max = Math.max(...amounts);
  if (max === 0) return 0;

  const ratio = value / max;
  if (ratio <= 0.2) return 1;
  if (ratio <= 0.4) return 2;
  if (ratio <= 0.6) return 3;
  if (ratio <= 0.8) return 4;
  return 5;
}

function renderCalendarHeatmap() {
  const container = document.getElementById('calendar-heatmap');
  const emptyEl = document.getElementById('cal-empty');
  const titleEl = document.getElementById('cal-current-period');
  const tooltip = document.getElementById('calendar-tooltip');

  if (!container) return;

  const year = calCurrentDate.getFullYear();
  const month = calCurrentDate.getMonth();
  const dailyData = getDailyData(year, month);

  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  titleEl.textContent = `${monthNames[month]} ${year}`;

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0 = Sunday
  const totalCells = firstDayOfWeek + daysInMonth;
  const weeks = Math.ceil(totalCells / 7);

  let totalExpense = 0, totalIncome = 0, activeDays = 0;

  Object.values(dailyData).forEach(d => {
    totalExpense += d.expense;
    totalIncome += d.income;
    if (d.count > 0) activeDays++;
  });

  document.getElementById('cal-total-expenses').textContent = formatCurrency(totalExpense);
  document.getElementById('cal-total-income').textContent = formatCurrency(totalIncome);
  document.getElementById('cal-balance').textContent = formatCurrency(totalIncome - totalExpense);
  document.getElementById('cal-active-days').textContent = activeDays;

  const hasData = activeDays > 0;
  container.hidden = !hasData;
  emptyEl.hidden = hasData;

  if (!hasData) return;

  const dayLabels = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  let html = '';

  // Week day headers
  dayLabels.forEach(label => {
    html += `<div class="calendar-day-header" aria-hidden="true">${label}</div>`;
  });

  // Empty cells before first day
  for (let i = 0; i < firstDayOfWeek; i++) {
    html += `<div class="calendar-day calendar-day--empty" aria-hidden="true"></div>`;
  }

  // Days of month
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const data = dailyData[dateStr];
    const isToday = dateStr === todayStr;
    const hasActivity = data.count > 0;

    let level = 0;
    let displayValue = 0;
    switch (calFilterType) {
      case 'income': displayValue = data.income; break;
      case 'balance': displayValue = data.balance; break;
      default: displayValue = data.expense; break;
    }

    if (hasActivity && displayValue > 0) {
      level = getHeatmapLevel(displayValue, calFilterType);
    }

    let classes = 'calendar-day';
    if (isToday) classes += ' calendar-day--today';
    if (hasActivity) classes += ' calendar-day--has-data';
    if (level > 0) classes += ` calendar-day--level-${level}`;

    const tooltipData = {
      date: dateStr,
      expense: data.expense,
      income: data.income,
      balance: data.balance,
      count: data.count
    };

    html += `<div class="${classes}" tabindex="0" role="gridcell" aria-label="${dateStr}: ${data.count} movimientos, gastos ${formatCurrency(data.expense)}, ingresos ${formatCurrency(data.income)}" data-date="${dateStr}" data-tooltip='${JSON.stringify(tooltipData).replace(/'/g, '&apos;')}'>${d}</div>`;
  }

  container.innerHTML = html;

  // Tooltip events
  container.querySelectorAll('.calendar-day[data-date]').forEach(day => {
    day.addEventListener('mouseenter', (e) => {
      const data = JSON.parse(e.target.dataset.tooltip);
      showCalendarTooltip(e.target, data);
    });
    day.addEventListener('focus', (e) => {
      const data = JSON.parse(e.target.dataset.tooltip);
      showCalendarTooltip(e.target, data);
    });
    day.addEventListener('mouseleave', hideCalendarTooltip);
    day.addEventListener('blur', hideCalendarTooltip);
  });
}

function showCalendarTooltip(dayEl, data) {
  const tooltip = document.getElementById('calendar-tooltip');
  if (!tooltip) return;

  const date = new Date(data.date + 'T00:00:00');
  const dayName = date.toLocaleDateString('es-ES', { weekday: 'long' });
  const formattedDate = date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });

  tooltip.innerHTML = `
    <div class="calendar-tooltip__date">${dayName}, ${formattedDate}</div>
    <div class="calendar-tooltip__row">
      <span class="calendar-tooltip__label">Gastos</span>
      <span class="calendar-tooltip__value calendar-tooltip__value--expense">${formatCurrency(data.expense)}</span>
    </div>
    <div class="calendar-tooltip__row">
      <span class="calendar-tooltip__label">Ingresos</span>
      <span class="calendar-tooltip__value calendar-tooltip__value--income">${formatCurrency(data.income)}</span>
    </div>
    <div class="calendar-tooltip__row">
      <span class="calendar-tooltip__label">Balance</span>
      <span class="calendar-tooltip__value calendar-tooltip__value--balance">${formatCurrency(data.balance)}</span>
    </div>
    <div class="calendar-tooltip__row">
      <span class="calendar-tooltip__label">Movimientos</span>
      <span class="calendar-tooltip__value">${data.count}</span>
    </div>
  `;

  const rect = dayEl.getBoundingClientRect();
  tooltip.style.left = `${rect.left + rect.width / 2}px`;
  tooltip.style.top = `${rect.top - 10}px`;
  tooltip.hidden = false;
  tooltip.style.transform = 'translateX(-50%) translateY(-100%)';
}

function hideCalendarTooltip() {
  const tooltip = document.getElementById('calendar-tooltip');
  if (tooltip) tooltip.hidden = true;
}

function initCalendar() {
  const prevYearBtn = document.getElementById('cal-prev-year');
  const prevMonthBtn = document.getElementById('cal-prev-month');
  const nextMonthBtn = document.getElementById('cal-next-month');
  const nextYearBtn = document.getElementById('cal-next-year');
  const filterSelect = document.getElementById('cal-filter-type');

  prevYearBtn?.addEventListener('click', () => {
    calCurrentDate.setFullYear(calCurrentDate.getFullYear() - 1);
    renderCalendarHeatmap();
  });
  prevMonthBtn?.addEventListener('click', () => {
    calCurrentDate.setMonth(calCurrentDate.getMonth() - 1);
    renderCalendarHeatmap();
  });
  nextMonthBtn?.addEventListener('click', () => {
    calCurrentDate.setMonth(calCurrentDate.getMonth() + 1);
    renderCalendarHeatmap();
  });
  nextYearBtn?.addEventListener('click', () => {
    calCurrentDate.setFullYear(calCurrentDate.getFullYear() + 1);
    renderCalendarHeatmap();
  });
  filterSelect?.addEventListener('change', (e) => {
    calFilterType = e.target.value;
    renderCalendarHeatmap();
  });

  // Initialize with current month
  calCurrentDate = new Date();
  renderCalendarHeatmap();
}

// =========================================
// INSIGHTS RENDERING
// =========================================
function renderInsights() {
  const filtered = getFilteredTransactions();
  const totals = calculateTotals(transactions);

  // Spending pattern
  const spendingPatternEl = document.getElementById('spending-pattern-content');
  const expensesByMonth = getMonthlyData(3);
  const avgMonthlyExpense = expensesByMonth.reduce((s, m) => s + m.expenses, 0) / expensesByMonth.length;
  const currentMonthExpense = expensesByMonth[expensesByMonth.length - 1]?.expenses || 0;
  const trend = currentMonthExpense > avgMonthlyExpense ? 'subiendo' : 'bajando';
  const trendIcon = currentMonthExpense > avgMonthlyExpense ? '📈' : '📉';

  spendingPatternEl.innerHTML = `
    <div class="insight-metric" style="color: var(--color-danger);">${formatCurrency(currentMonthExpense)}</div>
    <div class="insight-detail">Este mes ${trendIcon} ${trend === 'subiendo' ? '23%' : '12%'} vs promedio</div>
  `;

  // Top categories
  const topCategoriesEl = document.getElementById('top-categories-content');
  const topExpenseCats = getCategoryBreakdown('expense').slice(0, 3);
  if (topExpenseCats.length === 0) {
    topCategoriesEl.innerHTML = '<p class="insight-detail">Sin datos de gastos</p>';
  } else {
    topCategoriesEl.innerHTML = topExpenseCats.map((cat, i) => `
      <div style="display: flex; justify-content: space-between; padding: var(--space-2) 0; border-bottom: 1px solid var(--color-border);">
        <span>${i + 1}. ${escapeHtml(cat.label)}</span>
        <strong>${formatCurrency(cat.amount)}</strong>
      </div>
    `).join('');
  }

  // Savings rate
  const savingsRateEl = document.getElementById('savings-rate-content');
  const savingsRate = totals.income > 0 ? ((totals.income - totals.expenses) / totals.income * 100).toFixed(1) : 0;
  const rateColor = savingsRate >= 20 ? 'var(--color-success)' : (savingsRate >= 0 ? 'var(--color-warning)' : 'var(--color-danger)');

  savingsRateEl.innerHTML = `
    <div class="insight-metric" style="color: ${rateColor};">${savingsRate}%</div>
    <div class="insight-detail">De tus ingresos (${savingsRate >= 0 ? 'ahorras' : 'déficit de'})</div>
  `;

  // Projection
  const projectionEl = document.getElementById('projection-content');
  const daysInMonth = new Date().getDate();
  const daysTotal = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const projectedExpenses = (totals.expenses / daysInMonth) * daysTotal;
  const projectedBalance = totals.income - projectedExpenses;

  projectionEl.innerHTML = `
    <div class="insight-metric" style="color: ${projectedBalance >= 0 ? 'var(--color-success)' : 'var(--color-danger)'};">${formatCurrency(projectedBalance)}</div>
    <div class="insight-detail">Balance proyectado fin de mes</div>
  `;
}

// =========================================
// GOALS
// =========================================
function calculateGoalProgress(goal) {
  if (goal.type === 'savings') {
    return { current: goal.current || 0, percentage: goal.target > 0 ? ((goal.current || 0) / goal.target) * 100 : 0 };
  } else {
    const now = new Date();
    const currentMonth = now.toISOString().slice(0, 7);
    const deadlineMonth = goal.deadline.slice(0, 7);
    const targetMonth = currentMonth <= deadlineMonth ? currentMonth : deadlineMonth;

    let spent = transactions
      .filter(t => t.type === 'expense' && t.date.startsWith(targetMonth))
      .reduce((sum, t) => sum + t.amount, 0);

    if (goal.category) {
      spent = transactions
        .filter(t => t.type === 'expense' && t.date.startsWith(targetMonth) && t.category === goal.category)
        .reduce((sum, t) => sum + t.amount, 0);
    }

    return { current: spent, percentage: goal.target > 0 ? (spent / goal.target) * 100 : 0 };
  }
}

function isDeadlinePassed(goal) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadline = new Date(goal.deadline + 'T00:00:00');
  return deadline < today;
}

function renderGoals() {
  if (!elements.goalsList || !elements.goalsEmpty) return;

  if (goals.length === 0) {
    elements.goalsList.innerHTML = '';
    elements.goalsEmpty.hidden = false;
    elements.goalsBadge.hidden = true;
    return;
  }

  elements.goalsEmpty.hidden = true;
  elements.goalsList.innerHTML = goals.map(goal => renderGoalCard(goal)).join('');
  elements.goalsBadge.hidden = false;
  elements.goalsBadge.textContent = goals.filter(g => calculateGoalProgress(g).percentage >= 100 && g.type === 'savings').length || '';
  if (!elements.goalsBadge.textContent) elements.goalsBadge.hidden = true;

  // Attach event listeners
  goals.forEach(goal => {
    const card = elements.goalsList.querySelector(`[data-goal-id="${goal.id}"]`);
    if (!card) return;

    card.querySelector('.btn-add-progress')?.addEventListener('click', () => addProgressToGoal(goal.id));
    card.querySelector('.btn-edit-goal')?.addEventListener('click', () => editGoal(goal.id));
    card.querySelector('.btn-delete-goal')?.addEventListener('click', () => deleteGoal(goal.id));
  });
}

function renderGoalCard(goal) {
  const progress = calculateGoalProgress(goal);
  const pct = Math.min(100, Math.round(progress.percentage));
  const isOver = goal.type === 'expense_limit' && progress.current > goal.target;
  const isComplete = goal.type === 'savings' && progress.current >= goal.target;

  const progressClass = isOver ? 'progress--danger' : (isComplete ? 'progress--success' : 'progress--primary');
  const statusClass = isComplete ? 'goal-status--complete' : (isOver ? 'goal-status--over' : 'goal-status--progress');
  const statusText = isComplete ? '✅ Completada' : (isOver ? '⚠️ Excedido' : `${pct}%`);

  return `
    <div class="goal-card card" data-goal-id="${goal.id}">
      <div class="goal-header">
        <div>
          <div class="goal-title">${escapeHtml(goal.name)}</div>
          <span class="badge badge--${goal.type === 'savings' ? 'savings' : 'limit'}">${goal.type === 'savings' ? 'Ahorro' : 'Límite gasto'}</span>
        </div>
        <div class="goal-status ${statusClass}" style="text-align: right;">
          <div class="goal-status__text" style="color: ${isOver ? 'var(--color-danger)' : (isComplete ? 'var(--color-success)' : 'var(--color-primary)')}; font-size: var(--text-sm);">${statusText}</div>
        </div>
      </div>

      <div class="progress ${progressClass}">
        <div class="progress__bar" style="width: ${Math.min(100, pct)}%"></div>
      </div>

      <div class="goal-stats">
        <span class="goal-stats__value">${goal.type === 'savings' ? 'Ahorrado' : 'Gastado'}: ${formatCurrency(progress.current)}</span>
        <span class="goal-stats__value">Meta: ${formatCurrency(goal.target)}</span>
      </div>

      <div class="goal-deadline ${isDeadlinePassed(goal) && !isComplete ? 'goal-deadline--overdue' : ''}">
        📅 ${goal.type === 'savings' ? 'Meta' : 'Límite'} al ${formatDate(goal.deadline)}
      </div>

      ${goal.type === 'savings' ? `
        <div class="goal-actions">
          <button class="btn btn--secondary btn--sm goal-action-btn btn-add-progress">+ Aportar</button>
          <button class="btn btn--secondary btn--sm goal-action-btn btn-edit-goal">✏️ Editar</button>
          <button class="btn btn--secondary btn--sm goal-action-btn btn-delete-goal">🗑️ Eliminar</button>
        </div>
      ` : `
        <div class="goal-actions">
          <button class="btn btn--secondary btn--sm goal-action-btn btn-edit-goal">✏️ Editar</button>
          <button class="btn btn--secondary btn--sm goal-action-btn btn-delete-goal">🗑️ Eliminar</button>
        </div>
      `}
    </div>
  `;
}

function addProgressToGoal(goalId) {
  const goal = goals.find(g => g.id === goalId);
  if (!goal || goal.type !== 'savings') return;

  const amount = prompt(`¿Cuánto quieres aportar a "${goal.name}"?\n\nActual: ${formatCurrency(goal.current || 0)}\nMeta: ${formatCurrency(goal.target)}`, '');
  if (!amount) return;

  const value = parseAmount(amount);
  if (isNaN(value) || value <= 0) return showToast('Monto inválido', 'error');

  goal.current = (goal.current || 0) + value;
  saveGoals();
  renderGoals();
  render();

  const progress = calculateGoalProgress(goal);
  announceGoalProgress(goal.name, progress.percentage);

  showToast(`Aportaste ${formatCurrency(value)} a "${goal.name}"`, 'success');
  hapticFeedback('success');
}

function editGoal(goalId) {
  const goal = goals.find(g => g.id === goalId);
  if (!goal) return;

  elements.goalName.value = goal.name;
  elements.goalTarget.value = formatAmountInput(goal.target);
  elements.goalDeadline.value = goal.deadline;
  elements.goalType.value = goal.type;
  elements.goalCategory.value = goal.category || '';

  toggleGoalCategoryField(goal.type);

  elements.goalForm.dataset.editingId = goalId;
  elements.goalForm.hidden = false;
  elements.addGoalBtn.hidden = true;
  elements.goalName.focus();
}

function deleteGoal(goalId) {
  showConfirm('¿Eliminar esta meta? No se puede deshacer.', () => {
    goals = goals.filter(g => g.id !== goalId);
    saveGoals();
    renderGoals();
    showToast('Meta eliminada', 'success');
    hapticFeedback('medium');
  });
}

function toggleGoalCategoryField(type) {
  const categoryRow = document.getElementById('goal-category-row');
  if (categoryRow) categoryRow.style.display = type === 'expense_limit' ? 'block' : 'none';
}

// =========================================
// MODALS & DIALOGS
// =========================================
let focusTrapElement = null;
let lastFocusedElement = null;
let focusTrapHandler = null;

function trapFocus(element) {
  focusTrapElement = element;
  const focusableElements = element.querySelectorAll(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
  );
  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];

  focusTrapHandler = (e) => {
    if (e.key !== 'Tab') return;

    if (e.shiftKey) {
      if (document.activeElement === firstElement) {
        e.preventDefault();
        lastElement.focus();
      }
    } else {
      if (document.activeElement === lastElement) {
        e.preventDefault();
        firstElement.focus();
      }
    }
  };

  element.addEventListener('keydown', focusTrapHandler);
  firstElement?.focus();
}

function releaseFocusTrap() {
  if (focusTrapElement && focusTrapHandler) {
    try {
      focusTrapElement.removeEventListener('keydown', focusTrapHandler);
    } catch { /* ignore */ }
    focusTrapElement = null;
    focusTrapHandler = null;
  }
  // No enfocar ningún elemento al cerrar el modal para evitar efectos
  // secundarios que puedan borrar datos o cambiar el estado de la app
  lastFocusedElement = null;
}

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;

  lastFocusedElement = document.activeElement;
  modal.showModal();
  modal.classList.add('modal--open');
  modal.querySelector('.modal-backdrop')?.classList.add('modal-backdrop--open');

  // Prevent native dialog close on backdrop click (we handle it via our custom backdrop)
  const handleNativeClose = (e) => {
    if (e.target === modal) {
      e.preventDefault();
    }
  };
  modal.addEventListener('click', handleNativeClose);

  // Trap focus
  setTimeout(() => trapFocus(modal), 0);

  // Close on custom backdrop click
  modal.querySelector('.modal-backdrop')?.addEventListener('click', () => {
    modal.removeEventListener('click', handleNativeClose);
    closeModal(modalId);
  }, { once: true });
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;

  modal.classList.remove('modal--open');
  modal.querySelector('.modal-backdrop')?.classList.remove('modal-backdrop--open');

  try { modal.close(); } catch { /* ignore */ }

  // Redibujar datos después de cerrar el modal para que no desaparezcan
  render();
  renderGoals();
}

function showConfirm(message, onConfirm, onCancel) {
  console.log('[confirm] showConfirm called:', message);
  const modal = document.getElementById('confirm-modal');
  if (!modal) {
    console.error('[confirm] Confirm modal not found in DOM');
    return;
  }
  document.getElementById('confirm-message').textContent = message;

  let confirmed = false;

  const handleConfirm = (e) => {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    confirmed = true;
    console.log('[confirm] Confirm clicked');
    onConfirm?.();
    cleanup();
  };
  const handleCancel = (e) => {
    if (e) { e.stopPropagation(); e.preventDefault(); }
    console.log('[confirm] Cancel clicked');
    onCancel?.();
    cleanup();
  };

  function cleanup() {
    const okBtn = document.getElementById('confirm-ok');
    const cancelBtn = document.getElementById('confirm-cancel');
    okBtn?.removeEventListener('click', handleConfirm);
    cancelBtn?.removeEventListener('click', handleCancel);
    closeModal('confirm-modal');
  }

  const okBtn = document.getElementById('confirm-ok');
  const cancelBtn = document.getElementById('confirm-cancel');
  okBtn?.addEventListener('click', handleConfirm, { once: true });
  cancelBtn?.addEventListener('click', handleCancel, { once: true });

  openModal('confirm-modal');
}

// =========================================
// FORM VALIDATION
// =========================================
function showFieldError(input, message) {
  const errorEl = input.nextElementSibling;
  if (errorEl && errorEl.classList.contains('field-error')) {
    errorEl.textContent = message;
    errorEl.setAttribute('role', 'alert');
    errorEl.setAttribute('aria-live', 'polite');
    input.closest('.form-field')?.classList.add('form-field--error');
  }
}

function clearFieldError(input) {
  const errorEl = input.nextElementSibling;
  if (errorEl && errorEl.classList.contains('field-error')) {
    errorEl.textContent = '';
    input.closest('.form-field')?.classList.remove('form-field--error');
  }
}

function validateExpenseForm() {
  const name = elements.expenseName.value.trim();
  const amount = elements.expenseAmount.value;
  const category = elements.expenseCategory.value;
  const date = elements.expenseDate.value;

  [elements.expenseName, elements.expenseAmount, elements.expenseCategory, elements.expenseDate]
    .forEach(input => clearFieldError(input));

  if (!name) {
    showFieldError(elements.expenseName, 'El nombre es obligatorio');
    return false;
  }

  const parsedAmount = parseAmount(amount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    showFieldError(elements.expenseAmount, 'Monto inválido debe ser > 0');
    return false;
  }

  if (!category) {
    showFieldError(elements.expenseCategory, 'La categoría es obligatoria');
    return false;
  }

  if (!date) {
    showFieldError(elements.expenseDate, 'La fecha es obligatoria');
    return false;
  }

  return true;
}

// =========================================
// CATEGORY SELECTORS
// =========================================
function updateCategoryOptions() {
  const type = elements.expenseType.value;
  const categories = getCategoriesForType(type);
  elements.expenseCategory.innerHTML = '<option value="">Categoría</option>' +
    Object.entries(categories).map(([value, label]) => `<option value="${value}">${label}</option>`).join('');

  elements.submitBtn.querySelector('.btn__text').textContent = type === 'income' ? 'Agregar ingreso' : 'Agregar gasto';
}

function updateFilterCategories() {
  const type = elements.filterType.value;
  let categories = {};
  if (type === 'income') categories = getAllCategoriesForType('income');
  else if (type === 'expense') categories = getAllCategoriesForType('expense');
  else categories = { ...ALL_CATEGORIES, ...getCustomCategoriesByType('expense').reduce((acc, c) => { acc[c.id] = `${c.emoji} ${c.name}`; return acc; }, {}), ...getCustomCategoriesByType('income').reduce((acc, c) => { acc[c.id] = `${c.emoji} ${c.name}`; return acc; }, {}) };

  elements.filterCategory.innerHTML = '<option value="">Todas las categorías</option>' +
    Object.entries(categories).map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
}

function updateGoalCategories() {
  const cats = getAllCategoriesForType('expense');
  elements.goalCategory.innerHTML = '<option value="">Categoría (para límite de gasto)</option>' +
    Object.entries(cats).map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
}

function populateFilterMonths() {
  const months = getMonthlyData(12);
  elements.filterMonth.innerHTML = '<option value="">📅 Todos los meses</option>' +
    months.map(m => `<option value="${m.month}">${m.label}</option>`).join('');
}

// =========================================
// RENDER MAIN
// =========================================
function render() {
  const filtered = getFilteredTransactions();

  // Update stats
  const totals = calculateTotals(transactions);
  elements.totalIncome.textContent = formatCurrency(totals.income);
  elements.totalExpenses.textContent = formatCurrency(totals.expenses);
  elements.balance.textContent = formatCurrency(totals.balance);
  elements.balance.className = 'stat-value ' + (totals.balance >= 0 ? 'stat-value--positive' : 'stat-value--negative');

  // Transactions list
  if (filtered.length === 0) {
    elements.transactionsList.innerHTML = '';
    elements.emptyState.hidden = false;
  } else {
    elements.emptyState.hidden = true;
    elements.transactionsList.innerHTML = filtered.map(tx => renderTransactionItem(tx)).join('');

    // Attach swipe listeners
    attachSwipeListeners();
  }

  // Update filter results count
  elements.filterResults.textContent = `${filtered.length} movimiento${filtered.length !== 1 ? 's' : ''}`;
  elements.clearFilters.hidden = !(currentTypeFilter || currentCategoryFilter || currentMonthFilter);

  // Announce filter results to screen readers
  if (currentTypeFilter || currentCategoryFilter || currentMonthFilter) {
    announceFilterApplied(filtered.length);
  }

  // Update movements badge
  elements.movementsBadge.textContent = transactions.length;
  elements.movementsBadge.hidden = transactions.length === 0;

  // Render charts if visible
  if (currentTab === 'charts') renderAllCharts();
  if (currentTab === 'insights') renderInsights();
  if (currentTab === 'calendar') renderCalendarHeatmap();
}

function renderTransactionItem(tx) {
  const categoryLabel = getCategoryLabel(tx.category);
  const formattedDate = formatDate(tx.date);
  const amountClass = tx.type === 'income' ? 'transaction-amount--income' : 'transaction-amount--expense';
  const amountPrefix = tx.type === 'income' ? '+' : '-';

  return `
    <li class="transaction-item" data-id="${tx.id}">
      <div class="swipe-actions" data-id="${tx.id}">
        <button class="swipe-btn swipe-btn--delete" data-id="${tx.id}" aria-label="Eliminar ${escapeHtml(tx.name)}">🗑️ Eliminar</button>
      </div>
      <div class="transaction-info">
        <div class="transaction-name">
          ${escapeHtml(tx.name)}
          <span class="badge badge--${tx.type}">${tx.type === 'income' ? 'Ingreso' : 'Gasto'}</span>
        </div>
        <div class="transaction-meta">
          <span class="transaction-category">${categoryLabel}</span>
          <span class="transaction-date">${formattedDate}</span>
        </div>
      </div>
      <div class="transaction-amount-col">
        <span class="transaction-amount ${amountClass}">${amountPrefix}${formatCurrency(tx.amount)}</span>
        <div class="transaction-actions">
          <button class="transaction-btn btn-delete" data-id="${tx.id}" aria-label="Eliminar ${escapeHtml(tx.name)}" title="Eliminar">🗑️</button>
        </div>
      </div>
    </li>
  `;
}

function attachSwipeListeners() {
  document.querySelectorAll('.transaction-item').forEach(item => {
    const swipeActions = item.querySelector('.swipe-actions');
    const deleteBtn = item.querySelector('.btn-delete');
    const swipeDeleteBtn = swipeActions?.querySelector('.swipe-btn--delete');
    const id = item.dataset.id;

    // Touch events for swipe
    item.addEventListener('touchstart', handleTouchStart, { passive: true });
    item.addEventListener('touchmove', handleTouchMove, { passive: false });
    item.addEventListener('touchend', handleTouchEnd);

    // Click delete buttons
    deleteBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      console.log('[delete] Click delete btn for:', id);
      deleteTransaction(id);
    });
    swipeDeleteBtn?.addEventListener('click', () => {
      console.log('[delete] Click swipe delete for:', id);
      deleteTransaction(id);
    });
  });
  console.log('[delete] Attached listeners to', document.querySelectorAll('.transaction-item').length, 'items');
}

function handleTouchStart(e) {
  if (swipingItem) return;
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}

function handleTouchMove(e) {
  if (swipingItem) return;
  const deltaX = e.touches[0].clientX - touchStartX;
  const deltaY = Math.abs(e.touches[0].clientY - touchStartY);

  // Only swipe horizontally
  if (Math.abs(deltaX) > deltaY && deltaX < -30) {
    e.preventDefault();
    const item = e.currentTarget;
    const swipeActions = item.querySelector('.swipe-actions');
    const maxSwipe = 100;
    const swipeDistance = Math.min(Math.abs(deltaX), maxSwipe);
    item.style.transform = `translateX(-${swipeDistance}px)`;
    item.classList.add('transaction-item--swiping');
  }
}

function handleTouchEnd(e) {
  const item = e.currentTarget;
  const deltaX = e.changedTouches[0].clientX - touchStartX;

  if (deltaX < -80) {
    // Open swipe actions
    item.style.transform = 'translateX(-100px)';
    item.classList.add('transaction-item--swiping');
    swipingItem = item;
  } else {
    // Close
    item.style.transform = '';
    item.classList.remove('transaction-item--swiping');
  }
}

// Close swipe on click elsewhere
document.addEventListener('click', (e) => {
  if (swipingItem && !swipingItem.contains(e.target)) {
    swipingItem.style.transform = '';
    swipingItem.classList.remove('transaction-item--swiping');
    swipingItem = null;
  }
});

function deleteTransaction(id) {
  console.log('[delete] deleteTransaction called for:', id);
  const idStr = String(id);
  const idx = transactions.findIndex(t => String(t.id) === idStr);
  const tx = transactions[idx];
  console.log('[delete] Found transaction:', tx);
  if (!tx) {
    console.error('[delete] Transaction not found for id:', id);
    showToast('Error: movimiento no encontrado', 'error');
    return;
  }

  // Guardar para posible deshacer
  undoneTransaction = { ...tx, _originalIndex: idx };
  undoneTransactionIndex = idx;

  // Eliminar optimísticamente
  transactions = transactions.filter(t => String(t.id) !== idStr);
  saveTransactions();
  render();
  renderGoals();
  showToast('Movimiento eliminado', 'success', 5000, {
    label: 'Deshacer',
    handler: () => {
      if (undoneTransaction) {
        const { _originalIndex, ...txData } = undoneTransaction;
        transactions.splice(_originalIndex, 0, txData);
        saveTransactions();
        render();
        renderGoals();
        showToast('Movimiento restaurado', 'info');
        undoneTransaction = null;
        undoneTransactionIndex = null;
      }
    }
  });
  hapticFeedback('medium');

  if (swipingItem) {
    swipingItem.classList.add('transaction-item--deleted');
    setTimeout(() => { swipingItem = null; }, 300);
  }
}

// =========================================
// TABS
// =========================================
function switchTab(tabName) {
  console.log('[switchTab] Intentando cambiar a:', tabName);

  if (debounceClick()) {
    console.log('[switchTab] Bloqueado por debounceClick');
    return;
  }
  if (currentTab === tabName) {
    console.log('[switchTab] Ya está en:', tabName);
    return;
  }

  try {
    // Close any open modals and dropdowns before switching
    closeAllModals();
    closeDropdowns();
  } catch (e) {
    console.error('[switchTab] Error cerrando modals/dropdowns:', e);
  }

  currentTab = tabName;

  try {
    elements.tabBtns.forEach(btn => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive);
      btn.setAttribute('tabindex', isActive ? '0' : '-1');
    });
  } catch (e) {
    console.error('[switchTab] Error actualizando tabBtns:', e);
  }

  try {
    elements.tabPanels.forEach(panel => {
      const isActive = panel.id === `panel-${tabName}`;
      panel.classList.toggle('active', isActive);
      panel.hidden = !isActive;
      panel.setAttribute('aria-hidden', !isActive);
    });
  } catch (e) {
    console.error('[switchTab] Error actualizando tabPanels:', e);
  }

  // Load charts on first visit
  if (tabName === 'charts' && !chartJsLoaded && typeof Chart === 'undefined') {
    loadChartJS().then(() => setTimeout(renderAllCharts, 50)).catch(showChartErrors);
  } else if (tabName === 'charts' || tabName === 'insights' || tabName === 'calendar') {
    setTimeout(() => {
      if (tabName === 'charts') renderAllCharts();
      else if (tabName === 'insights') renderInsights();
      else if (tabName === 'calendar') renderCalendarHeatmap();
    }, 50);
  }

  console.log('[switchTab] Cambiado exitosamente a:', tabName);
}

// =========================================
// PULL TO REFRESH
// =========================================
function initPullToRefresh() {
  const pullEl = document.getElementById('pull-to-refresh');
  let startY = 0;
  let currentY = 0;
  let pulling = false;

  document.addEventListener('touchstart', (e) => {
    if (window.scrollY === 0 && !pulling) {
      startY = e.touches[0].clientY;
      pulling = true;
    }
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!pulling) return;
    currentY = e.touches[0].clientY;
    const delta = currentY - startY;

    if (delta > 0 && window.scrollY === 0) {
      e.preventDefault();
      const progress = Math.min(delta / 120, 1);
      pullEl.style.transform = `translateY(${-60 + 60 * progress}px)`;
      pullEl.hidden = false;

      if (progress >= 1) {
        pullEl.querySelector('span').textContent = 'Suelta para actualizar';
      }
    }
  }, { passive: false });

  document.addEventListener('touchend', () => {
    if (!pulling) return;
    pulling = false;

    const delta = currentY - startY;
    if (delta > 100) {
      // Trigger refresh
      pullEl.querySelector('span').textContent = 'Actualizando...';
      setTimeout(() => {
        render();
        renderGoals();
        pullEl.style.transform = 'translateY(-60px)';
        setTimeout(() => pullEl.hidden = true, 300);
      }, 500);
    } else {
      pullEl.style.transform = 'translateY(-60px)';
      setTimeout(() => pullEl.hidden = true, 300);
    }
  });
}

// =========================================
// OFFLINE INDICATOR
// =========================================
function initOfflineIndicator() {
  const indicator = document.getElementById('offline-indicator');

  function updateOnlineStatus() {
    if (navigator.onLine) {
      indicator.classList.remove('offline-indicator--visible');
      indicator.hidden = true;
    } else {
      indicator.hidden = false;
      requestAnimationFrame(() => indicator.classList.add('offline-indicator--visible'));
    }
  }

  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();
}

// =========================================
// KEYBOARD SHORTCUTS
// =========================================
function initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Cmd/Ctrl + K: Focus expense name input
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      if (currentTab === 'movements') {
        elements.expenseName.focus();
      }
    }

    // ?: Show shortcuts help
    if (e.key === '?' && e.shiftKey && !e.target.matches('input, select, textarea')) {
      e.preventDefault();
      showToast('Atajos: Cmd+K = Nuevo movimiento, ? = Ayuda', 'info', 5000);
    }

    // Escape: Close modals/dropdowns
    if (e.key === 'Escape') {
      closeAllModals();
      closeDropdowns();
    }

    // Tab navigation with numbers (1-4)
    if (e.altKey && e.key >= '1' && e.key <= '4') {
      e.preventDefault();
      const tabs = ['movements', 'insights', 'charts', 'goals'];
      switchTab(tabs[parseInt(e.key) - 1]);
    }
  });
}

function closeAllModals() {
  document.querySelectorAll('dialog[open]').forEach(dialog => {
    try {
      dialog.close();
    } catch { /* ignore */ }
    releaseFocusTrap();
  });
  // Redibujar los datos después de cerrar modales para que no desaparezcan
  render();
  renderGoals();
}

function closeDropdowns() {
  document.querySelectorAll('.dropdown__menu--open').forEach(menu => {
    menu.classList.remove('dropdown__menu--open');
    menu.hidden = true;
  });
  document.querySelectorAll('[aria-expanded="true"]').forEach(btn => {
    btn.setAttribute('aria-expanded', 'false');
  });
}

// =========================================
// STAGGERED ANIMATIONS (IntersectionObserver)
// =========================================
function initStaggeredAnimations() {
  if (prefersReducedMotion()) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('stagger-in');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '50px' });

  // Observe list containers
  document.querySelectorAll('.transactions-list, .goals-list, .insights-grid, .charts-grid').forEach(el => {
    observer.observe(el);
  });
}

// =========================================
// SETTINGS
// =========================================
function loadSettings() {
  elements.settingAnimations.checked = settings.animations;
  elements.settingCurrency.value = settings.currency;
  elements.settingDateFormat.value = settings.dateFormat;

  // Apply saved theme if not system
  if (settings.darkMode !== 'system') {
    applyTheme(settings.darkMode);
  }
}

function saveSettingsFromForm() {
  settings.animations = elements.settingAnimations.checked;
  settings.currency = elements.settingCurrency.value;
  settings.dateFormat = elements.settingDateFormat.value;
  saveSettings();
  applyTheme(settings.darkMode);
  applyAnimations();
  render();
  renderGoals();
  showToast('Configuración guardada', 'success');
}

// =========================================
// IMPORT/EXPORT
// =========================================

// Generar CSV de movimientos y metas
function generateCSV() {
  const includeTx = document.getElementById('export-transactions').checked;
  const includeGoals = document.getElementById('export-goals').checked;
  const lines = [];

  if (includeTx && transactions.length > 0) {
    lines.push('=== MOVIMIENTOS ===');
    lines.push('id,tipo,nombre,monto,categoria,fecha,recurrente,fecha_creacion');
    transactions.forEach(t => {
      lines.push(`${t.id},${t.type},"${t.name.replace(/"/g, '""')}",${t.amount},${t.category},${t.date},${t.recurring},${t.createdAt}`);
    });
    lines.push('');
  }

  if (includeGoals && goals.length > 0) {
    lines.push('=== METAS ===');
    lines.push('id,nombre,objetivo,actual,fecha_limite,tipo,categoria,fecha_creacion');
    goals.forEach(g => {
      lines.push(`${g.id},"${g.name.replace(/"/g, '""')}",${g.target},${g.current || 0},${g.deadline},${g.type},${g.category || ''},${g.createdAt}`);
    });
  }

  return lines.join('\n');
}

// Descargar blob como archivo
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Exportar datos en el formato seleccionado
function exportData() {
  const format = document.getElementById('export-format').value;
  const includeTx = document.getElementById('export-transactions').checked;
  const includeGoals = document.getElementById('export-goals').checked;
  const includeSettings = document.getElementById('export-settings').checked;
  const dateStr = new Date().toISOString().split('T')[0];

  if (!includeTx && !includeGoals && !includeSettings) {
    showToast('Selecciona al menos una opción para exportar', 'error');
    return;
  }

  try {
    if (format === 'json') {
      const data = {
        transactions: includeTx ? transactions : [],
        goals: includeGoals ? goals : [],
        settings: includeSettings ? settings : {},
        exportedAt: new Date().toISOString(),
        version: '2.0'
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      downloadBlob(blob, `gastos-backup-${dateStr}.json`);
    }

    if (format === 'csv') {
      const csv = generateCSV();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      downloadBlob(blob, `gastos-backup-${dateStr}.csv`);
    }

    if (format === 'pdf') {
      if (typeof window.jspdf === 'undefined' && typeof window.jspdf === 'undefined') {
        showToast('PDF no disponible. Intenta recargar la página.', 'error');
        return;
      }
      const { jsPDF } = window.jspdf || {};
      if (!jsPDF) {
        showToast('PDF no disponible. Intenta recargar la página.', 'error');
        return;
      }
      const doc = new jsPDF();
      doc.setFontSize(16);
      doc.text('Gastos & Ingresos - Resumen', 20, 20);
      doc.setFontSize(12);
      let y = 35;

      if (includeTx && transactions.length > 0) {
        doc.text('Movimientos', 20, y);
        y += 10;
        transactions.forEach(t => {
          const typeLabel = t.type === 'income' ? 'Ingreso' : 'Gasto';
          const color = t.type === 'income' ? '#10b981' : '#ef4444';
          doc.setTextColor(color);
          doc.text(`${t.date} | ${typeLabel} | ${t.name} | ${t.amount} COP | ${t.category}`, 20, y);
          doc.setTextColor(0, 0, 0);
          y += 7;
        });
        y += 5;
      }

      if (includeGoals && goals.length > 0) {
        doc.text('Metas', 20, y);
        y += 10;
        goals.forEach(g => {
          doc.text(`${g.name} | ${g.current || 0} / ${g.target} | ${g.deadline}`, 20, y);
          y += 7;
        });
      }

      const pdfBlob = doc.output('blob');
      downloadBlob(pdfBlob, `gastos-backup-${dateStr}.pdf`);
    }

    if (format === 'xlsx') {
      if (typeof XLSX === 'undefined') {
        showToast('Excel (XLSX) no disponible. Intenta recargar la página.', 'error');
        return;
      }
      const wb = XLSX.utils.book_new();

      if (includeTx && transactions.length > 0) {
        const wsTx = XLSX.utils.json_to_sheet(transactions.map(t => ({
          ID: t.id,
          Tipo: t.type === 'income' ? 'Ingreso' : 'Gasto',
          Nombre: t.name,
          Monto: t.amount,
          Categoría: t.category,
          Fecha: t.date,
          Recurrente: t.recurring ? 'Sí' : 'No',
          Fecha_Creación: t.createdAt
        })));
        XLSX.utils.book_append_sheet(wb, wsTx, 'Movimientos');
      }

      if (includeGoals && goals.length > 0) {
        const wsGoals = XLSX.utils.json_to_sheet(goals.map(g => ({
          ID: g.id,
          Nombre: g.name,
          Objetivo: g.target,
          Actual: g.current || 0,
          Fecha_Límite: g.deadline,
          Tipo: g.type === 'savings' ? 'Ahorro' : 'Límite gasto',
          Categoría: g.category || '-',
          Fecha_Creación: g.createdAt
        })));
        XLSX.utils.book_append_sheet(wb, wsGoals, 'Metas');
      }

      XLSX.writeFile(wb, `gastos-backup-${dateStr}.xlsx`);
    }

    showToast('Datos exportados', 'success');
    hapticFeedback('light');
  } catch (err) {
    console.error('Export error:', err);
    showToast('Error al exportar datos', 'error');
    hapticFeedback('error');
  }
}

// Importar desde JSON o CSV
function enableImportButton(file) {
  const btn = document.getElementById('do-import');
  const preview = document.getElementById('import-preview');
  if (btn) btn.disabled = false;
  if (preview) {
    preview.hidden = false;
    const kb = (file.size / 1024).toFixed(1);
    preview.textContent = `Archivo seleccionado: ${file.name} (${kb} KB)`;
  }
}

// Emoji por defecto para una categoría nueva
function getDefaultEmoji(category, type) {
  const lower = String(category).toLowerCase();
  if (type === 'income') {
    if (lower.includes('salar') || lower.includes('trabajo') || lower.includes('nomina')) return '💼';
    if (lower.includes('freelan')) return '💻';
    if (lower.includes('inversion') || lower.includes('invest')) return '📈';
    if (lower.includes('regalo')) return '🎁';
    return '📦';
  }
  if (lower.includes('comida') || lower.includes('food') || lower.includes('super') || lower.includes('restaur')) return '🍔';
  if (lower.includes('transpor') || lower.includes('uber') || lower.includes('taxi') || lower.includes('bus') || lower.includes('combustible') || lower.includes('gasolina')) return '🚌';
  if (lower.includes('compra') || lower.includes('shop') || lower.includes('mall') || lower.includes('amazon')) return '🛍️';
  if (lower.includes('entreten') || lower.includes('cine') || lower.includes('juego') || lower.includes('netflix') || lower.includes('spotify')) return '🎮';
  if (lower.includes('salud') || lower.includes('medic') || lower.includes('doctor') || lower.includes('farmacia') || lower.includes('dentist')) return '💊';
  if (lower.includes('servicio') || lower.includes('luz') || lower.includes('agua') || lower.includes('internet') || lower.includes('telefono') || lower.includes('telefono')) return '⚡';
  return '📦';
}

// Crea automáticamente categorías personalizadas para las que falten en los movimientos importados
function registerMissingCategoriesFromTransactions(newTransactions) {
  if (!newTransactions || newTransactions.length === 0) return;

  const existing = new Set();
  Object.keys(EXPENSE_CATEGORIES).forEach(k => existing.add(k));
  Object.keys(INCOME_CATEGORIES).forEach(k => existing.add(k));
  customCategories.forEach(c => {
    existing.add(c.id);
    existing.add(c.name);
  });

  const missing = [];
  const seen = new Set();

  newTransactions.forEach(t => {
    const cat = t.category;
    if (!cat || existing.has(cat) || seen.has(cat)) return;
    seen.add(cat);
    missing.push({ name: cat, type: t.type, emoji: getDefaultEmoji(cat, t.type) });
  });

  if (missing.length === 0) return;

  missing.forEach(m => {
    const id = 'custom_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4);
    customCategories.push({ id, name: m.name, emoji: m.emoji, type: m.type });
  });

  saveCustomCategories();
  renderCustomCategoriesUI();
}

// Parsear una línea CSV respetando comillas dobles (ej: "texto, con comas")
function parseCSVLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

// Convertir fecha DD/MM/YYYY a YYYY-MM-DD (o dejarla si ya está en ISO)
function toISODate(dateStr) {
  if (!dateStr) return '';
  const m = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return dateStr;
}

// Mapear tipo de transacción desde texto externo (INGRESO/GASTO -> income/expense)
function mapTransactionType(typeStr) {
  const t = String(typeStr || '').trim().toUpperCase();
  if (t === 'INGRESO' || t === 'INCOME') return 'income';
  if (t === 'GASTO' || t === 'EXPENSE') return 'expense';
  return null;
}

function handleImport(file) {
  const reader = new FileReader();

  reader.onload = (e) => {
    try {
      const text = e.target.result;

      // Detectar automáticamente si es JSON o CSV
      const trimmed = text.trim();
      let data = null;

      try {
        data = JSON.parse(trimmed);
      } catch {
        data = null;
      }

      if (data) {
        // Es JSON
        if (!data.transactions && !data.goals) {
          throw new Error('Archivo inválido');
        }

        const merge = document.getElementById('import-merge').checked;

        if (data.transactions) {
          let newTx;
          if (merge) {
            const existingIds = new Set(transactions.map(t => t.id));
            newTx = data.transactions.filter(t => !existingIds.has(t.id));
            transactions = [...newTx, ...transactions];
          } else {
            newTx = data.transactions;
            transactions = data.transactions;
          }
          saveTransactions();
          registerMissingCategoriesFromTransactions(newTx);
        }

        if (data.goals) {
          if (merge) {
            const existingIds = new Set(goals.map(g => g.id));
            const newGoals = data.goals.filter(g => !existingIds.has(g.id));
            goals = [...newGoals, ...goals];
          } else {
            goals = data.goals;
          }
          saveGoals();
        }

        if (data.settings && document.getElementById('export-settings').checked) {
          settings = { ...settings, ...data.settings };
          saveSettings();
          loadSettings();
        }
      } else {
        // Es CSV
        const lines = trimmed.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        const importedTx = [];

        // Detectar si es el formato propio de la app (con secciones === MOVIMIENTOS ===)
        // o un CSV genérico con encabezado (ej. de otros sistemas)
        const isAppFormat = lines.some(l => l === '=== MOVIMIENTOS ===');

        if (isAppFormat) {
          let section = null;
          for (const line of lines) {
            if (line === '=== MOVIMIENTOS ===') { section = 'tx'; continue; }
            if (line === '=== METAS ===') { section = 'goals'; continue; }

            if (section === 'tx' && !line.startsWith('id,')) {
              const parts = parseCSVLine(line);
              if (parts.length >= 7) {
                const tx = {
                  id: parts[0],
                  type: parts[1],
                  name: parts[2].replace(/""/g, '"'),
                  amount: parseFloat(parts[3]),
                  category: parts[4],
                  date: parts[5],
                  recurring: parts[6] === 'true',
                  createdAt: parts[7]
                };
                transactions.push(tx);
                importedTx.push(tx);
              }
            }

            if (section === 'goals' && !line.startsWith('id,')) {
              const parts = parseCSVLine(line);
              if (parts.length >= 8) {
                goals.push({
                  id: parts[0],
                  name: parts[1].replace(/""/g, '"'),
                  target: parseFloat(parts[2]),
                  current: parseFloat(parts[3]),
                  deadline: parts[4],
                  type: parts[5],
                  category: parts[6] || undefined,
                  createdAt: parts[7]
                });
              }
            }
          }
        } else {
          // CSV genérico con encabezado (primer línea = nombres de columnas)
          const headers = parseCSVLine(lines[0]).map(h => h.trim().toLowerCase());
          const idx = {};
          headers.forEach((h, i) => { idx[h] = i; });

          const get = (name, fields) => {
            const j = idx[name];
            return j !== undefined && j < fields.length ? fields[j] : '';
          };

          for (let i = 1; i < lines.length; i++) {
            const fields = parseCSVLine(lines[i]);
            if (fields.length < 3) continue;

            const id = get('id', fields) || generateId();
            const title = get('title', fields) || get('name', fields) || '';
            const amountRaw = get('amount', fields);
            const dateRaw = get('date', fields);
            const category = get('category', fields) || 'Otros';
            const typeRaw = get('type', fields);

            let type = mapTransactionType(typeRaw);
            let amount = parseFloat(amountRaw) || 0;

            // Si no se pudo determinar por texto, inferir por el signo del monto
            if (!type) {
              type = amount < 0 ? 'expense' : 'income';
            }

            // Guardar valor absoluto; el tipo ya define si es gasto o ingreso
            amount = Math.abs(amount);
            const date = toISODate(dateRaw);

            const tx = {
              id,
              type,
              name: title,
              amount,
              category,
              date,
              recurring: false,
              createdAt: date
            };
            transactions.push(tx);
            importedTx.push(tx);
          }
        }

        saveTransactions();
        saveGoals();
        registerMissingCategoriesFromTransactions(importedTx);
      }

      render();
      renderGoals();
      renderCustomCategoriesUI();
      updateCategoryOptions();
      updateFilterCategories();
      closeModal('import-export-modal');
      showToast('Datos importados correctamente', 'success');
      hapticFeedback('success');
    } catch (err) {
      console.error('Import error:', err);
      showToast('Error al importar: archivo inválido', 'error');
      hapticFeedback('error');
    }
  };

  reader.readAsText(file);
}

// =========================================
// EVENT LISTENERS SETUP
// =========================================
function setupEventListeners() {
  // Theme toggle
  elements.themeToggle.addEventListener('click', toggleTheme);

  // Dropdown menu
  elements.moreMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const menu = elements.moreMenu;
    const isOpen = menu.classList.toggle('dropdown__menu--open');
    menu.hidden = !isOpen;
    elements.moreMenuBtn.setAttribute('aria-expanded', isOpen);
  });

  document.addEventListener('click', (e) => {
    if (
      !elements.moreMenu.contains(e.target) &&
      !elements.moreMenuBtn.contains(e.target)
    ) {
      closeDropdowns();
    }
  });

  // Dropdown items
  elements.importExportBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeDropdowns();
    // Reset estado de importación al abrir el modal
    const importBtn = document.getElementById('do-import');
    const importPreview = document.getElementById('import-preview');
    const importFile = document.getElementById('import-file');
    if (importBtn) importBtn.disabled = true;
    if (importPreview) { importPreview.hidden = true; importPreview.textContent = ''; }
    if (importFile) importFile.value = '';
    openModal('import-export-modal');
    // Default to export tab
    document.querySelector('[data-ie-tab="export"]').click();
  });
  elements.clearAllBtn.addEventListener('click', () => {
    closeDropdowns();
    if (transactions.length === 0) return showToast('No hay datos para limpiar', 'info');
    showConfirm('¿Eliminar TODOS los movimientos y metas? Esta acción no se puede deshacer.', () => {
      transactions = [];
      goals = [];
      saveTransactions();
      saveGoals();
      render();
      renderGoals();
      showToast('Todos los datos eliminados', 'success');
      hapticFeedback('heavy');
    });
  });
  elements.settingsBtn.addEventListener('click', () => {
    closeDropdowns();
    loadSettings();
    openModal('settings-modal');
  });

  // Login / Register tabs
  document.querySelectorAll('.login-tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelectorAll('.login-tab-btn').forEach(b => {
        b.classList.remove('active');
      });
      btn.classList.add('active');

      document.querySelectorAll('.login-form').forEach(f => f.classList.add('login-form--hidden'));
      const tab = btn.dataset.loginTab;
      const form = document.getElementById(`${tab}-form`);
      if (form) form.classList.remove('login-form--hidden');
    });
  });

  // Login form submit - listener directo en botón
  const btnLoginSubmit = document.getElementById('btn-login-submit');
  if (btnLoginSubmit) {
    console.log('[login] Botón Iniciar sesión encontrado, vinculando click');
    btnLoginSubmit.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      console.log('[login] Click en Iniciar sesión');
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;

      if (!email) {
        console.log('[login] Error: correo vacío');
        showToast('Ingresa tu correo electrónico', 'error', 5000);
        return;
      }

      const emailCheck = validateEmail(email);
      console.log('[login] Resultado validación email:', emailCheck);
      if (!emailCheck.valid) {
        console.log('[login] Mostrando toast de error:', emailCheck.message);
        showToast(emailCheck.message, 'error', 5000);
        return;
      }
      if (!password) {
        console.log('[login] Error: contraseña vacía');
        showToast('Ingresa tu contraseña', 'error', 5000);
        return;
      }

      await doLogin(email, password);
    });
  } else {
    console.error('[login] Botón Iniciar sesión NO encontrado');
  }

  // Register form submit - listener directo en botón
  const btnRegisterSubmit = document.getElementById('btn-register-submit');
  if (btnRegisterSubmit) {
    console.log('[register] Botón Crear cuenta encontrado, vinculando click');
    btnRegisterSubmit.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      console.log('[register] Click en Crear cuenta');
      const name = document.getElementById('register-name').value.trim();
      const email = document.getElementById('register-email').value.trim();
      const password = document.getElementById('register-password').value;

      console.log('[register] Valores:', { name, email, password: password ? '***' : '' });

      if (!name) {
        console.log('[register] Error: nombre vacío');
        showToast('Ingresa tu nombre completo', 'error');
        return;
      }

      const emailCheck = validateEmail(email);
      console.log('[register] Resultado validación email:', emailCheck);
      if (!emailCheck.valid) {
        console.log('[register] Mostrando toast de error:', emailCheck.message);
        showToast(emailCheck.message, 'error', 5000);
        return;
      }
      if (!password) {
        console.log('[register] Error: contraseña vacía');
        showToast('Ingresa tu contraseña', 'error', 5000);
        return;
      }

      await doRegister(name, email, password);
    });
  } else {
    console.error('[register] Botón Crear cuenta NO encontrado');
  }

  // Expense form
  elements.expenseType.addEventListener('change', updateCategoryOptions);
  elements.expenseName.addEventListener('input', () => clearFieldError(elements.expenseName));
  elements.expenseAmount.addEventListener('input', () => clearFieldError(elements.expenseAmount));
  elements.expenseCategory.addEventListener('change', () => clearFieldError(elements.expenseCategory));
  elements.expenseDate.addEventListener('change', () => clearFieldError(elements.expenseDate));

  elements.expenseForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    console.log('[expense-form] Submit capturado');

    if (debounceClick()) {
      console.log('[expense-form] Bloqueado por debounceClick');
      return;
    }

    console.log('[expense-form] Validando formulario...');
    if (!validateExpenseForm()) {
      console.log('[expense-form] Validación falló');
      elements.expenseName.focus();
      return;
    }
    console.log('[expense-form] Validación OK');

    const type = elements.expenseType.value;
    const name = elements.expenseName.value.trim();
    const amount = parseAmount(elements.expenseAmount.value);
    const category = elements.expenseCategory.value;
    const date = elements.expenseDate.value;
    const recurring = elements.expenseRecurring.checked;

    console.log('[expense-form] Datos:', { type, name, amount, category, date, recurring });

    // Optimistic UI
    elements.submitBtn.disabled = true;
    elements.submitBtn.classList.add('btn--loading');

    const transaction = {
      id: generateId(),
      type,
      name,
      amount,
      category,
      date,
      recurring,
      createdAt: getLocalDateString()
    };

    transactions.unshift(transaction);
    console.log('[expense-form] Transacción agregada, total:', transactions.length);

    saveTransactions();
    console.log('[expense-form] Guardado en localStorage');
    render();
    console.log('[expense-form] Render llamado');
    renderGoals();
    console.log('[expense-form] renderGoals llamado');

    // Reset form after short delay
    setTimeout(() => {
      elements.expenseForm.reset();
      elements.expenseDate.valueAsDate = new Date();
      elements.expenseType.value = 'income';
      updateCategoryOptions();
      elements.submitBtn.disabled = false;
      elements.submitBtn.classList.remove('btn--loading');
      elements.expenseName.focus();
      hapticFeedback('success');
    }, 300);
  });

  // Filters
  elements.filterType.addEventListener('change', (e) => {
    currentTypeFilter = e.target.value;
    updateFilterCategories();
    currentCategoryFilter = '';
    elements.filterCategory.value = '';
    render();
  });

  elements.filterCategory.addEventListener('change', (e) => {
    currentCategoryFilter = e.target.value;
    render();
  });

  elements.filterMonth.addEventListener('change', (e) => {
    currentMonthFilter = e.target.value;
    render();
  });

  elements.clearFilters.addEventListener('click', () => {
    currentTypeFilter = '';
    currentCategoryFilter = '';
    currentMonthFilter = '';
    elements.filterType.value = '';
    elements.filterCategory.value = '';
    elements.filterMonth.value = '';
    updateFilterCategories();
    render();
  });

  // Tabs
  elements.tabBtns.forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const index = Array.from(elements.tabBtns).indexOf(btn);
        const nextIndex = e.key === 'ArrowRight' ? (index + 1) % elements.tabBtns.length :
                          (index - 1 + elements.tabBtns.length) % elements.tabBtns.length;
        elements.tabBtns[nextIndex].focus();
        elements.tabBtns[nextIndex].click();
      }
    });
  });

  // Goals
  elements.addGoalBtn.addEventListener('click', () => {
    elements.goalForm.reset();
    delete elements.goalForm.dataset.editingId;
    elements.goalForm.hidden = false;
    elements.addGoalBtn.hidden = true;
    elements.goalType.value = 'savings';
    toggleGoalCategoryField('savings');
    elements.goalName.focus();
  });

  elements.firstGoalBtn.addEventListener('click', () => elements.addGoalBtn.click());

  elements.cancelGoalBtn.addEventListener('click', () => {
    elements.goalForm.hidden = true;
    elements.addGoalBtn.hidden = false;
    delete elements.goalForm.dataset.editingId;
  });

  elements.goalType.addEventListener('change', (e) => toggleGoalCategoryField(e.target.value));

  elements.goalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (debounceClick()) return;

    const name = elements.goalName.value.trim();
    const target = parseAmount(elements.goalTarget.value);
    const deadline = elements.goalDeadline.value;
    const type = elements.goalType.value;
    const category = type === 'expense_limit' ? elements.goalCategory.value : '';

    if (type === 'expense_limit' && !category) {
      showToast('Selecciona una categoría para el límite de gasto', 'error');
      return;
    }
    if (!name || isNaN(target) || target <= 0 || !deadline) return;

    const editingId = elements.goalForm.dataset.editingId;

    if (editingId) {
      const idx = goals.findIndex(g => g.id === editingId);
      if (idx !== -1) {
        goals[idx] = { ...goals[idx], name, target, deadline, type, category };
      }
    } else {
      const goal = {
        id: generateId(),
        name,
        target,
        deadline,
        type,
        category,
        current: 0,
        createdAt: getLocalDateString()
      };
      goals.unshift(goal);
    }

    saveGoals();
    renderGoals();
    elements.goalForm.hidden = true;
    elements.addGoalBtn.hidden = false;
    delete elements.goalForm.dataset.editingId;
    showToast(editingId ? 'Meta actualizada' : 'Meta creada', 'success');
    hapticFeedback('success');
  });

  // Goal categories
  updateGoalCategories();

  // Settings modal
  elements.settingsModal.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveSettingsFromForm();
    closeModal('settings-modal');
  });

  elements.resetAllDataBtn.addEventListener('click', () => {
    showConfirm('¿Restablecer TODOS los datos (movimientos, metas, configuración)?', async () => {
      // Guardar sesión para no cerrarla
      const session = localStorage.getItem(SESSION_KEY);
      const user = localStorage.getItem(USER_KEY);
      const userName = localStorage.getItem(USER_NAME_KEY);

      // Borrar solo datos de la app, no la sesión
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(GOALS_KEY);
      localStorage.removeItem(SETTINGS_KEY);

      // Borrar datos de Supabase
      await resetSupabaseData();

      // Restaurar sesión
      if (session) localStorage.setItem(SESSION_KEY, session);
      if (user) localStorage.setItem(USER_KEY, user);
      if (userName) localStorage.setItem(USER_NAME_KEY, userName);

      // Redibujar con datos vacíos pero sesión activa
      transactions = [];
      goals = [];
      render();
      renderGoals();
      showToast('Datos restablecidos', 'success');
    });
  });

  // Add custom category
  const addCategoryBtn = document.getElementById('add-category-btn');
  if (addCategoryBtn) {
    addCategoryBtn.addEventListener('click', () => {
      const nameInput = document.getElementById('new-category-name');
      const emojiInput = document.getElementById('new-category-emoji');
      const typeSelect = document.getElementById('new-category-type');

      const name = nameInput.value.trim();
      const emoji = emojiInput.value;
      const type = typeSelect.value;

      if (!name) {
        showToast('Ingresa un nombre para la categoría', 'error');
        nameInput.focus();
        return;
      }

      addCustomCategory(name, emoji, type);
      nameInput.value = '';
      emojiInput.value = '';
      showToast('Categoría creada', 'success');
    });
  }

  // Al hacer click en el input de emoji, seleccionar todo el texto para reemplazarlo fácilmente
  const emojiInput = document.getElementById('new-category-emoji');
  if (emojiInput) {
    emojiInput.addEventListener('focus', () => {
      emojiInput.select();
    });
  }

  // Emoji picker nativo del dispositivo
  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showConfirm('¿Cerrar sesión? Se perderá el acceso a tus datos hasta que vuelvas a iniciar sesión.', () => {
        logout();
      });
    });
  }

  // Manejar cambios en la URL (navegar a /login o volver a la app)
  window.addEventListener('hashchange', () => {
    if (getRoute() === 'login' && isLoggedIn) {
      setRoute('app');
    } else if (getRoute() !== 'login' && !isLoggedIn) {
      setRoute('login');
    }
  });

  // Settings form inputs
  elements.settingAnimations.addEventListener('change', (e) => {
    settings.animations = e.target.checked;
    saveSettings();
    applyAnimations();
    document.body.style.setProperty('--duration-fast', settings.animations ? '120ms' : '0ms');
    document.body.style.setProperty('--duration-normal', settings.animations ? '200ms' : '0ms');
    document.body.style.setProperty('--duration-slow', settings.animations ? '300ms' : '0ms');
  });

  // Import/Export modal tabs
  document.querySelectorAll('[data-ie-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-ie-tab]').forEach(b => {
        b.setAttribute('aria-selected', 'false');
        b.setAttribute('tabindex', '-1');
      });
      document.querySelectorAll('.ie-panel').forEach(p => p.hidden = true);

      btn.setAttribute('aria-selected', 'true');
      btn.setAttribute('tabindex', '0');
      document.getElementById(`ie-${btn.dataset.ieTab}`).hidden = false;
    });
  });

  elements.downloadExport.addEventListener('click', exportData);

  // Cambiar texto del botón de descarga según formato
  elements.exportFormat.addEventListener('change', (e) => {
    const format = e.target.value;
    const labels = {
      json: '📥 Descargar JSON',
      csv: '📥 Descargar CSV',
      pdf: '📥 Descargar PDF',
      xlsx: '📥 Descargar Excel'
    };
    elements.downloadExport.innerHTML = labels[format];
  });

  // File drop area
  const dropArea = elements.fileDropArea;
  const fileInput = elements.importFile;

  ['dragenter', 'dragover'].forEach(event => {
    dropArea.addEventListener(event, (e) => {
      e.preventDefault();
      dropArea.classList.add('file-drop-area--over');
    });
  });

  ['dragleave', 'drop'].forEach(event => {
    dropArea.addEventListener(event, (e) => {
      e.preventDefault();
      dropArea.classList.remove('file-drop-area--over');
    });
  });

  dropArea.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files[0];
    if (file) {
      enableImportButton(file);
      handleImport(file);
    }
  });

  dropArea.addEventListener('click', () => fileInput.click());
  dropArea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    enableImportButton(file);
    handleImport(file);
  });

  elements.doImport.addEventListener('click', () => {
    if (fileInput.files[0]) handleImport(fileInput.files[0]);
  });

  // Cerrar modales al hacer click en X o botón "Cerrar" (value="cancel")
  document.querySelectorAll('.modal__close, [value="cancel"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const modal = btn.closest('dialog');
      if (modal) closeModal(modal.id);
    });
  });

  // Chart detail buttons
  document.querySelectorAll('[data-chart]').forEach(btn => {
    btn.addEventListener('click', () => openChartModal(btn.dataset.chart));
  });

  // Chart period buttons
  document.querySelectorAll('.chart-period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (debounceClick()) return;
      document.querySelectorAll('.chart-period-btn').forEach(b => {
        b.setAttribute('aria-pressed', 'false');
      });
      btn.setAttribute('aria-pressed', 'true');
      renderMonthlyFlowChart();
    });
  });

  // Trend category select
  elements.trendCategorySelect.addEventListener('change', (e) => {
    currentTrendCategory = e.target.value;
    renderCategoryTrendChart();
  });

  // Close modals on Escape
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeModal(dialog.id);
    });
  });

  // Initialize Calendar
  initCalendar();
}

// =========================================
// CHART MODAL
// =========================================
function openChartModal(chartType) {
  if (debounceClick()) return;

  const modal = document.getElementById('chart-modal');
  const canvas = document.getElementById('chart-modal-canvas');
  const table = document.getElementById('chart-modal-table');
  const title = document.getElementById('chart-modal-title');

  let chartConfig = null;
  let chartData = [];

  switch (chartType) {
    case 'expenses-category':
      title.textContent = 'Gastos por Categoría - Detalle';
      chartData = getCategoryBreakdown('expense');
      chartConfig = {
        type: 'pie',
        data: {
          labels: chartData.map(d => d.label),
          datasets: [{ data: chartData.map(d => d.amount), backgroundColor: CHART_COLORS }]
        }
      };
      break;
    case 'income-category':
      title.textContent = 'Ingresos por Categoría - Detalle';
      chartData = getCategoryBreakdown('income');
      chartConfig = {
        type: 'pie',
        data: {
          labels: chartData.map(d => d.label),
          datasets: [{ data: chartData.map(d => d.amount), backgroundColor: ['#22c55e', '#16a34a', '#15803d', '#166534', '#14532d'] }]
        }
      };
      break;
    case 'balance':
      title.textContent = 'Balance Acumulado - Detalle';
      const history = getBalanceHistory();
      const byDate = {};
      history.forEach(h => { if (!byDate[h.date] || h.balance > byDate[h.date].balance) byDate[h.date] = h; });
      const points = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
      chartConfig = {
        type: 'line',
        data: {
          labels: points.map(p => formatDate(p.date)),
          datasets: [{ label: 'Balance', data: points.map(p => p.balance), borderColor: '#2563eb', fill: false }]
        }
      };
      chartData = points.map(p => ({ label: formatDate(p.date), value: p.balance }));
      break;
  }

  if (chartConfig) {
    const theme = getChartTheme();
    chartConfig.options = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: theme.legendColor } },
        tooltip: { backgroundColor: theme.tooltipBg, titleColor: theme.tooltipColor, bodyColor: theme.tooltipColor }
      }
    };

    // Destroy existing chart on this canvas
    if (canvas.chart) canvas.chart.destroy();
    canvas.chart = new Chart(canvas, chartConfig);
  }

  // Data table
  if (chartData.length) {
    table.innerHTML = `
      <table style="width: 100%; border-collapse: collapse; font-size: var(--text-sm);">
        <thead>
          <tr style="border-bottom: 1px solid var(--color-border); text-align: left;">
            <th style="padding: var(--space-2);">Categoría</th>
            <th style="padding: var(--space-2);">Monto</th>
            <th style="padding: var(--space-2);">%</th>
          </tr>
        </thead>
        <tbody>
          ${chartData.map(d => {
            const total = chartData.reduce((s, i) => s + (i.amount || i.value || 0), 0);
            const pct = total > 0 ? ((d.amount || d.value || 0) / total * 100).toFixed(1) : 0;
            return `<tr style="border-bottom: 1px solid var(--color-border);">
              <td style="padding: var(--space-2);">${escapeHtml(d.label)}</td>
              <td style="padding: var(--space-2);">${formatCurrency(d.amount || d.value || 0)}</td>
              <td style="padding: var(--space-2);">${pct}%</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    `;
  } else {
    table.innerHTML = '<p style="text-align: center; color: var(--color-text-muted);">No hay datos</p>';
  }

  openModal('chart-modal');
}

// =========================================
// INITIALIZATION
// =========================================
function initElements() {
  elements = {
    // Header
    themeToggle: document.getElementById('theme-toggle'),
    moreMenuBtn: document.getElementById('more-menu-btn'),
    moreMenu: document.getElementById('more-menu'),
    importExportBtn: document.getElementById('import-export-btn'),
    clearAllBtn: document.getElementById('clear-all-btn'),
    settingsBtn: document.getElementById('settings-btn'),

    // Stats
    totalIncome: document.getElementById('total-income'),
    totalExpenses: document.getElementById('total-expenses'),
    balance: document.getElementById('balance'),

    // Form
    expenseForm: document.getElementById('expense-form'),
    expenseType: document.getElementById('expense-type'),
    expenseName: document.getElementById('expense-name'),
    expenseAmount: document.getElementById('expense-amount'),
    expenseCategory: document.getElementById('expense-category'),
    expenseDate: document.getElementById('expense-date'),
    expenseRecurring: document.getElementById('expense-recurring'),
    submitBtn: document.getElementById('submit-btn'),

    // Filters
    filterType: document.getElementById('filter-type'),
    filterCategory: document.getElementById('filter-category'),
    filterMonth: document.getElementById('filter-month'),
    filterResults: document.getElementById('filter-results'),
    clearFilters: document.getElementById('clear-filters'),

    // List
    transactionsList: document.getElementById('transactions-list'),
    emptyState: document.getElementById('empty-state'),
    loadingState: document.getElementById('loading-state'),

    // Tabs
    tabBtns: document.querySelectorAll('nav.tabs .tab-btn'),
    tabPanels: document.querySelectorAll('.tab-panel'),
    movementsBadge: document.getElementById('movements-badge'),
    goalsBadge: document.getElementById('goals-badge'),

    // Goals
    addGoalBtn: document.getElementById('add-goal-btn'),
    goalForm: document.getElementById('goal-form'),
    goalName: document.getElementById('goal-name'),
    goalTarget: document.getElementById('goal-target'),
    goalDeadline: document.getElementById('goal-deadline'),
    goalType: document.getElementById('goal-type'),
    goalCategory: document.getElementById('goal-category'),
    goalCurrent: document.getElementById('goal-current'),
    cancelGoalBtn: document.getElementById('cancel-goal'),
    saveGoalBtn: document.getElementById('save-goal-btn'),
    goalsList: document.getElementById('goals-list'),
    goalsEmpty: document.getElementById('goals-empty'),
    firstGoalBtn: document.getElementById('first-goal-btn'),

    // Settings
    settingsModal: document.getElementById('settings-modal'),
    settingAnimations: document.getElementById('setting-animations'),
    settingCurrency: document.getElementById('setting-currency'),
    settingDateFormat: document.getElementById('setting-date-format'),
    resetAllDataBtn: document.getElementById('reset-all-data'),

    // Custom Categories
    newCategoryName: document.getElementById('new-category-name'),
    newCategoryEmoji: document.getElementById('new-category-emoji'),
    newCategoryType: document.getElementById('new-category-type'),
    addCategoryBtn: document.getElementById('add-category-btn'),

    // Import/Export
    fileDropArea: document.getElementById('file-drop-area'),
    importFile: document.getElementById('import-file'),
    downloadExport: document.getElementById('download-export'),
    doImport: document.getElementById('do-import'),
    exportFormat: document.getElementById('export-format'),

    // Charts
    trendCategorySelect: document.getElementById('trend-category-select'),
  };
}

async function init() {
  console.log('[app.js] Initializing...');

  initElements();
  checkSession();
  await loadData();
  loadCustomCategories();
  renderCustomCategoriesUI();
  loadTheme();
  loadSettings();

  // Apply theme
  applyTheme(settings.darkMode === 'system' ? getSystemTheme() : settings.darkMode);

  // Apply animations setting
  applyAnimations();

  // Setup event listeners
  setupEventListeners();

  // Initialize features
  initToast();
  initPullToRefresh();
  initOfflineIndicator();
  initKeyboardShortcuts();
  initStaggeredAnimations();
  initExchangeRates();

  // Populate initial data
  populateFilterMonths();
  updateCategoryOptions();
  updateFilterCategories();

  // Set default date
  elements.expenseDate.valueAsDate = new Date();
  elements.goalDeadline.min = getLocalDateString();

  // Initial render
  render();
  renderGoals();

  console.log('[app.js] Initialized successfully');
}

// Start app
document.addEventListener('DOMContentLoaded', init);

// Handle visibility change for pull-to-refresh reset
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    // App came to foreground
  }
});