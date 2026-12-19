console.log('[app.js] Script cargado, protocol:', location.protocol);

const STORAGE_KEY = 'gastos-pwa-transactions';
const GOALS_KEY = 'gastos-pwa-goals';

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

let transactions = [];
let goals = [];
let currentTypeFilter = '';
let currentCategoryFilter = '';
let currentTab = 'movements';

// Chart instances
let chartExpensesCategory = null;
let chartIncomeCategory = null;
let chartMonthlyFlow = null;
let chartBalance = null;

// Chart.js loading state
let chartJsLoaded = false;
let chartJsLoading = false;

// ===== DOM Elements (will be initialized in init) =====
let form, list, emptyState, totalIncomeEl, totalExpensesEl, balanceEl, countEl;
let filterTypeSelect, filterCategorySelect, clearBtn;
let typeSelect, categorySelect, submitBtn;
let tabBtns, tabPanels;
let addGoalBtn, goalForm, cancelGoalBtn, goalsList, goalsEmpty, goalCategorySelect;
let themeToggleBtn;

// ===== Theme =====
const THEME_KEY = 'gastos-pwa-theme';

function applyTheme(theme) {
  if (theme === 'dark') {
    document.documentElement.classList.remove('light');
    document.documentElement.classList.add('dark');
    if (themeToggleBtn) themeToggleBtn.textContent = '☀️';
  } else {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    if (themeToggleBtn) themeToggleBtn.textContent = '🌙';
  }
}

function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) {
      return saved;
    }
    // Default to system preference
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (e) {
    console.warn('[saveTheme] Error:', e);
  }
}

function toggleTheme() {
  const current = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  const newTheme = current === 'dark' ? 'light' : 'dark';
  applyTheme(newTheme);
  saveTheme(newTheme);

  // Re-render charts if on charts tab
  if (currentTab === 'charts') {
    setTimeout(renderCharts, 50);
  }
}

// ===== Init =====
function init() {
  console.log('[init] Iniciando...');
  // Initialize DOM elements
  form = document.getElementById('expense-form');
  list = document.getElementById('transactions-list');
  emptyState = document.getElementById('empty-state');
  totalIncomeEl = document.getElementById('total-income');
  totalExpensesEl = document.getElementById('total-expenses');
  balanceEl = document.getElementById('balance');
  countEl = document.getElementById('expense-count');
  filterTypeSelect = document.getElementById('filter-type');
  filterCategorySelect = document.getElementById('filter-category');
  clearBtn = document.getElementById('clear-all');
  typeSelect = document.getElementById('expense-type');
  categorySelect = document.getElementById('expense-category');
  submitBtn = document.getElementById('submit-btn');

  tabBtns = document.querySelectorAll('.tab-btn');
  tabPanels = document.querySelectorAll('.tab-panel');

  addGoalBtn = document.getElementById('add-goal-btn');
  goalForm = document.getElementById('goal-form');
  cancelGoalBtn = document.getElementById('cancel-goal');
  goalsList = document.getElementById('goals-list');
  goalsEmpty = document.getElementById('goals-empty');
  goalCategorySelect = document.getElementById('goal-category');
  themeToggleBtn = document.getElementById('theme-toggle');

  console.log('[init] DOM elements:', {
    form: !!form, list: !!list, typeSelect: !!typeSelect, categorySelect: !!categorySelect,
    tabBtns: tabBtns.length, tabPanels: tabPanels.length,
    goalsList: !!goalsList, goalsEmpty: !!goalsEmpty, themeToggleBtn: !!themeToggleBtn
  });

  // Apply saved theme
  const savedTheme = loadTheme();
  applyTheme(savedTheme);

  loadData();
  console.log('[init] After loadData, transactions:', transactions.length, 'goals:', goals.length);
  setupTabs();
  setupEventListeners();
  updateCategoryOptions();
  updateFilterCategories();
  updateGoalCategories();
  render();
  renderGoals();
}

function loadData() {
  console.log('[loadData] Starting, protocol:', location.protocol);
  try {
    // Check if localStorage is available
    let storageAvailable = false;
    try {
      const test = '__storage_test__';
      localStorage.setItem(test, test);
      localStorage.removeItem(test);
      storageAvailable = true;
    } catch (e) {
      console.warn('[loadData] localStorage NO disponible en este protocolo:', location.protocol);
    }

    if (storageAvailable) {
      const storedTx = localStorage.getItem(STORAGE_KEY);
      transactions = storedTx ? JSON.parse(storedTx) : [];

      const storedGoals = localStorage.getItem(GOALS_KEY);
      goals = storedGoals ? JSON.parse(storedGoals) : [];
      console.log('[loadData] loaded - transactions:', transactions.length, 'goals:', goals.length);
    } else {
      console.warn('[loadData] Usando arrays vacíos (localStorage no disponible)');
      transactions = [];
      goals = [];
    }
  } catch (e) {
    console.error('[loadData] error:', e);
    transactions = [];
    goals = [];
  }
}

function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  } catch (e) {
    console.error('[saveTransactions] Error:', e);
  }
}

function saveGoals() {
  console.log('[saveGoals] saving:', goals.length, goals);
  try {
    localStorage.setItem(GOALS_KEY, JSON.stringify(goals));
  } catch (e) {
    console.error('[saveGoals] Error:', e);
  }
}

// ===== Currency & Formatting =====
function formatCurrency(amount) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0
  }).format(amount);
}

function formatCurrencyShort(amount) {
  if (amount >= 1000000000) return '$' + (amount / 1000000000).toFixed(1) + 'B';
  if (amount >= 1000000) return '$' + (amount / 1000000).toFixed(1) + 'M';
  if (amount >= 1000) return '$' + (amount / 1000).toFixed(1) + 'K';
  return '$' + amount;
}

// Parse amount accepting Colombian format: "1.000.000" or "1000000"
function parseAmount(str) {
  if (!str) return NaN;
  const cleaned = String(str).replace(/[.,]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? NaN : num;
}

// Format number for input fields (with dots as thousand separators)
function formatAmountInput(amount) {
  return new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0 }).format(amount);
}

function getCategoryLabel(cat) {
  return ALL_CATEGORIES[cat] || cat;
}

function getCategoriesForType(type) {
  return type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

// ===== Category Selectors =====
function updateCategoryOptions() {
  console.log('[updateCategoryOptions] called, typeSelect:', typeSelect?.value);
  const type = typeSelect.value;
  const categories = getCategoriesForType(type);
  categorySelect.innerHTML = '<option value="">Categoría</option>' +
    Object.entries(categories).map(([value, label]) => `<option value="${value}">${label}</option>`).join('');

  submitBtn.textContent = type === 'income' ? 'Agregar ingreso' : 'Agregar gasto';
}

function updateFilterCategories() {
  const type = filterTypeSelect.value;
  let categories = {};
  if (type === 'income') {
    categories = INCOME_CATEGORIES;
  } else if (type === 'expense') {
    categories = EXPENSE_CATEGORIES;
  } else {
    categories = ALL_CATEGORIES;
  }
  filterCategorySelect.innerHTML = '<option value="">Todas las categorías</option>' +
    Object.entries(categories).map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
}

function updateGoalCategories() {
  goalCategorySelect.innerHTML = '<option value="">Categoría (para límite de gasto)</option>' +
    Object.entries(EXPENSE_CATEGORIES).map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
}

// ===== Calculations =====
function calculateTotals(filteredTransactions) {
  const income = filteredTransactions
    .filter(t => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const expenses = filteredTransactions
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  return { income, expenses, balance: income - expenses };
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

// ===== Render Main =====
function render() {
  console.log('[render] called, transactions:', transactions.length);
  let filtered = transactions;

  if (currentTypeFilter) {
    filtered = filtered.filter(t => t.type === currentTypeFilter);
  }
  if (currentCategoryFilter) {
    filtered = filtered.filter(t => t.category === currentCategoryFilter);
  }

  // List
  if (filtered.length === 0) {
    list.innerHTML = '';
    emptyState.classList.remove('hidden');
  } else {
    emptyState.classList.add('hidden');
    list.innerHTML = filtered.map((tx) => {
      return `
        <li class="expense-item" data-id="${tx.id}">
          <div class="expense-info">
            <div class="expense-name">
              ${escapeHtml(tx.name)}
              <span class="expense-type ${tx.type}">${tx.type === 'income' ? 'Ingreso' : 'Gasto'}</span>
            </div>
            <div class="expense-meta">
              <span class="expense-category">${getCategoryLabel(tx.category)}</span>
              <span class="expense-date">${formatDate(tx.date)}</span>
            </div>
          </div>
          <span class="expense-amount ${tx.type}">${tx.type === 'income' ? '+' : '-'}${formatCurrency(tx.amount)}</span>
        </li>
      `;
    }).join('');
  }

  // Totals (always show all, not filtered)
  const totals = calculateTotals(transactions);
  if (totalIncomeEl) totalIncomeEl.textContent = '+' + formatCurrency(totals.income);
  if (totalExpensesEl) totalExpensesEl.textContent = '-' + formatCurrency(totals.expenses);
  if (balanceEl) {
    balanceEl.textContent = formatCurrency(totals.balance);
    balanceEl.style.background = totals.balance >= 0 ? 'rgba(22, 163, 74, 0.2)' : 'rgba(220, 38, 38, 0.2)';
    balanceEl.style.color = totals.balance >= 0 ? '#86efac' : '#fca5a5';
  }
  if (countEl) countEl.textContent = `${filtered.length} movimiento${filtered.length !== 1 ? 's' : ''}`;

  // Update charts if visible
  if (currentTab === 'charts') {
    renderCharts();
  }
}

// ===== Charts =====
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

function renderCharts() {
  if (!chartJsLoaded) {
    if (typeof Chart !== 'undefined') {
      chartJsLoaded = true;
    } else {
      console.warn('Chart.js no cargado aún');
      showChartErrors();
      return;
    }
  }
  renderExpensesCategoryChart();
  renderIncomeCategoryChart();
  renderMonthlyFlowChart();
  renderBalanceChart();
}

function showChartErrors() {
  ['chart-expenses-empty', 'chart-income-empty', 'chart-monthly-empty', 'chart-balance-empty'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = 'Gráficos no disponibles en modo archivo local.\nUsa Live Server (VS Code) o `npx serve` para verlos.';
      el.classList.remove('hidden');
    }
  });
  ['chart-expenses-category', 'chart-income-category', 'chart-monthly-flow', 'chart-balance'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
}

// ===== Chart Theme Helper =====
function getChartTheme() {
  const isDark = document.documentElement.classList.contains('dark');
  return {
    isDark,
    gridColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)',
    tickColor: isDark ? '#9ca3af' : '#6b7280',
    legendColor: isDark ? '#d1d5db' : '#374151',
    tooltipBg: isDark ? 'rgba(17, 24, 39, 0.9)' : 'rgba(255, 255, 255, 0.95)',
    tooltipColor: isDark ? '#f9fafb' : '#111827',
    tooltipBorder: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
  };
}

function destroyChart(chart) {
  if (chart) {
    try { chart.destroy(); } catch {}
  }
}

function renderExpensesCategoryChart() {
  const ctx = document.getElementById('chart-expenses-category');
  const emptyEl = document.getElementById('chart-expenses-empty');
  const data = getCategoryBreakdown('expense');
  const theme = getChartTheme();

  destroyChart(chartExpensesCategory);

  if (data.length === 0) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('hidden');
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('hidden');

  const colors = [
    '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e',
    '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1',
    '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e'
  ];

  try {
    chartExpensesCategory = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: data.map(d => d.label),
        datasets: [{
          data: data.map(d => d.amount),
          backgroundColor: colors.slice(0, data.length),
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
            labels: {
              font: { size: 10, family: '-apple-system, BlinkMacSystemFont, Segoe UI, Roboto' },
              padding: 12,
              usePointStyle: true,
              pointStyle: 'circle',
              color: theme.legendColor
            }
          },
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
  } catch (e) {
    console.error('Error renderExpensesCategoryChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

function renderIncomeCategoryChart() {
  const ctx = document.getElementById('chart-income-category');
  const emptyEl = document.getElementById('chart-income-empty');
  const data = getCategoryBreakdown('income');
  const theme = getChartTheme();

  destroyChart(chartIncomeCategory);

  if (data.length === 0) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('hidden');
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('hidden');

  const colors = [
    '#22c55e', '#16a34a', '#15803d', '#166534', '#14532d',
    '#059669', '#047857', '#065f46', '#064e3b'
  ];

  try {
    chartIncomeCategory = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: data.map(d => d.label),
        datasets: [{
          data: data.map(d => d.amount),
          backgroundColor: colors.slice(0, data.length),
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
            labels: {
              font: { size: 10, family: '-apple-system, BlinkMacSystemFont, Segoe UI, Roboto' },
              padding: 12,
              usePointStyle: true,
              pointStyle: 'circle',
              color: theme.legendColor
            }
          },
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
  } catch (e) {
    console.error('Error renderIncomeCategoryChart:', e);
    ctx.style.display = 'none';
    emptyEl.classList.remove('hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

function renderMonthlyFlowChart() {
  const ctx = document.getElementById('chart-monthly-flow');
  const emptyEl = document.getElementById('chart-monthly-empty');
  const monthlyData = getMonthlyData(6);
  const theme = getChartTheme();

  destroyChart(chartMonthlyFlow);

  const hasData = monthlyData.some(m => m.income > 0 || m.expenses > 0);

  if (!hasData) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('hidden');
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('hidden');

  try {
    chartMonthlyFlow = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: monthlyData.map(m => m.label),
        datasets: [
          {
            label: 'Ingresos',
            data: monthlyData.map(m => m.income),
            backgroundColor: 'rgba(22, 163, 74, 0.8)',
            borderColor: '#16a34a',
            borderWidth: 1,
            borderRadius: 6,
            borderSkipped: false
          },
          {
            label: 'Gastos',
            data: monthlyData.map(m => m.expenses),
            backgroundColor: 'rgba(220, 38, 38, 0.8)',
            borderColor: '#dc2626',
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
    emptyEl.classList.remove('hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

function renderBalanceChart() {
  const ctx = document.getElementById('chart-balance');
  const emptyEl = document.getElementById('chart-balance-empty');
  const history = getBalanceHistory();
  const theme = getChartTheme();

  destroyChart(chartBalance);

  if (history.length === 0) {
    ctx.style.display = 'none';
    emptyEl.classList.remove('hidden');
    return;
  }

  ctx.style.display = 'block';
  emptyEl.classList.add('hidden');

  // Group by date for cleaner line
  const byDate = {};
  history.forEach(h => {
    if (!byDate[h.date] || h.balance > byDate[h.date].balance) {
      byDate[h.date] = h;
    }
  });
  const points = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));

  try {
    chartBalance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: points.map(p => formatDate(p.date)),
        datasets: [{
          label: 'Balance',
          data: points.map(p => p.balance),
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.1)',
          borderWidth: 2,
          fill: true,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#2563eb'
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
    emptyEl.classList.remove('hidden');
    emptyEl.textContent = 'Error al cargar gráfico';
  }
}

// ===== Tabs =====
function setupTabs() {
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

function switchTab(tabName) {
  currentTab = tabName;

  tabBtns.forEach(btn => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive);
    btn.setAttribute('tabindex', isActive ? '0' : '-1');
  });

  tabPanels.forEach(panel => {
    const isActive = panel.id === `panel-${tabName}`;
    panel.classList.toggle('active', isActive);
    panel.hidden = !isActive;
  });

  if (tabName === 'charts') {
    // Load Chart.js dynamically on first visit to charts tab
    if (!chartJsLoaded && typeof Chart === 'undefined') {
      loadChartJS()
        .then(() => {
          setTimeout(renderCharts, 50);
        })
        .catch(() => {
          showChartErrors();
        });
    } else {
      setTimeout(renderCharts, 50);
    }
  }
}

// ===== Goals =====
function renderGoals() {
  console.log('[renderGoals] goals:', goals.length, goals);
  console.log('[renderGoals] goalsList:', goalsList);
  console.log('[renderGoals] goalsEmpty:', goalsEmpty);

  if (!goalsList || !goalsEmpty) {
    console.error('[renderGoals] DOM elements not found!');
    return;
  }

  if (goals.length === 0) {
    goalsList.innerHTML = '';
    goalsEmpty.classList.remove('hidden');
    return;
  }

  goalsEmpty.classList.add('hidden');
  goalsList.innerHTML = goals.map(goal => renderGoalCard(goal)).join('');

  // Attach event listeners to goal action buttons
  goals.forEach(goal => {
    const card = document.querySelector(`[data-goal-id="${goal.id}"]`);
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

  const progressClass = isOver ? 'over' : (isComplete ? 'savings' : goal.type);
  const statusText = isComplete ? '✅ Completada' : (isOver ? '⚠️ Excedido' : `${pct}%`);

  return `
    <div class="goal-card" data-goal-id="${goal.id}">
      <div class="goal-header">
        <div>
          <div class="goal-title">${escapeHtml(goal.name)}</div>
          <span class="goal-badge ${goal.type}">${goal.type === 'savings' ? 'Ahorro' : 'Límite gasto'}</span>
        </div>
        <div style="text-align: right;">
          <div style="font-weight: 700; color: ${isOver ? 'var(--danger)' : (isComplete ? 'var(--success)' : 'var(--primary)')}; font-size: 0.85rem;">${statusText}</div>
        </div>
      </div>

      <div class="goal-progress">
        <div class="goal-progress-bar ${progressClass}" style="width: ${Math.min(100, pct)}%"></div>
      </div>

      <div class="goal-stats">
        <span class="current">${goal.type === 'savings' ? 'Ahorrado' : 'Gastado'}: ${formatCurrency(progress.current)}</span>
        <span class="target">Meta: ${formatCurrency(goal.target)}</span>
      </div>

      <div class="goal-deadline ${isDeadlinePassed(goal) && !isComplete ? 'overdue' : ''}">
        📅 ${goal.type === 'savings' ? 'Meta' : 'Límite'} al ${formatDate(goal.deadline)}
      </div>

      ${goal.type === 'savings' ? `
        <div class="goal-actions">
          <button class="btn-icon btn-add-progress">+ Aportar</button>
          <button class="btn-icon btn-edit-goal">✏️ Editar</button>
          <button class="btn-icon btn-delete-goal delete">🗑️ Eliminar</button>
        </div>
      ` : `
        <div class="goal-actions">
          <button class="btn-icon btn-edit-goal">✏️ Editar</button>
          <button class="btn-icon btn-delete-goal delete">🗑️ Eliminar</button>
        </div>
      `}
    </div>
  `;
}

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

function addProgressToGoal(goalId) {
  const goal = goals.find(g => g.id === goalId);
  if (!goal || goal.type !== 'savings') return;

  const amount = prompt(`¿Cuánto quieres aportar a "${goal.name}"?\n\nActual: ${formatCurrency(goal.current || 0)}\nMeta: ${formatCurrency(goal.target)}`, '');
  if (!amount) return;

  const value = parseAmount(amount);
  if (isNaN(value) || value <= 0) return alert('Monto inválido');

  goal.current = (goal.current || 0) + value;
  saveGoals();
  renderGoals();
  render();
}

function editGoal(goalId) {
  const goal = goals.find(g => g.id === goalId);
  if (!goal) return;

  document.getElementById('goal-name').value = goal.name;
  document.getElementById('goal-target').value = formatAmountInput(goal.target);
  document.getElementById('goal-deadline').value = goal.deadline;
  document.getElementById('goal-type').value = goal.type;
  document.getElementById('goal-category').value = goal.category || '';

  toggleGoalCategoryField(goal.type);

  goalForm.dataset.editingId = goalId;
  goalForm.classList.remove('hidden');
  addGoalBtn.classList.add('hidden');
  document.getElementById('goal-name').focus();
}

function deleteGoal(goalId) {
  if (!confirm('¿Eliminar esta meta? No se puede deshacer.')) return;
  goals = goals.filter(g => g.id !== goalId);
  saveGoals();
  renderGoals();
}

function toggleGoalCategoryField(type) {
  const categoryRow = document.getElementById('goal-category').parentElement;
  categoryRow.style.display = type === 'expense_limit' ? 'flex' : 'none';
}

// ===== Event Listeners =====
function setupEventListeners() {
  // Theme toggle
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', toggleTheme);
  }

  // Form: add transaction
  typeSelect.addEventListener('change', updateCategoryOptions);

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    const type = typeSelect.value;
    const name = document.getElementById('expense-name').value.trim();
    const amount = parseAmount(document.getElementById('expense-amount').value);
    const category = categorySelect.value;
    const date = document.getElementById('expense-date').value;

    if (!name || isNaN(amount) || !category || !date) return;

    const transaction = {
      id: generateId(),
      type,
      name,
      amount,
      category,
      date,
      createdAt: new Date().toISOString()
    };

    transactions.unshift(transaction);
    saveTransactions();
    render();
    renderGoals();
    form.reset();
    document.getElementById('expense-date').valueAsDate = new Date();
    typeSelect.value = 'expense';
    updateCategoryOptions();
  });

  // Filters
  filterTypeSelect.addEventListener('change', (e) => {
    currentTypeFilter = e.target.value;
    updateFilterCategories();
    currentCategoryFilter = '';
    filterCategorySelect.value = '';
    render();
  });

  filterCategorySelect.addEventListener('change', (e) => {
    currentCategoryFilter = e.target.value;
    render();
  });

  clearBtn.addEventListener('click', () => {
    if (transactions.length === 0) return;
    if (confirm('¿Eliminar todos los movimientos? Esta acción no se puede deshacer.')) {
      transactions = [];
      saveTransactions();
      render();
      renderGoals();
    }
  });

  // Goals form
  addGoalBtn.addEventListener('click', () => {
    goalForm.reset();
    delete goalForm.dataset.editingId;
    goalForm.classList.remove('hidden');
    addGoalBtn.classList.add('hidden');
    document.getElementById('goal-type').value = 'savings';
    toggleGoalCategoryField('savings');
    document.getElementById('goal-name').focus();
  });

  cancelGoalBtn.addEventListener('click', () => {
    goalForm.classList.add('hidden');
    addGoalBtn.classList.remove('hidden');
    delete goalForm.dataset.editingId;
  });

  document.getElementById('goal-type').addEventListener('change', (e) => {
    toggleGoalCategoryField(e.target.value);
  });

  goalForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const name = document.getElementById('goal-name').value.trim();
    const target = parseAmount(document.getElementById('goal-target').value);
    const deadline = document.getElementById('goal-deadline').value;
    const type = document.getElementById('goal-type').value;
    const category = type === 'expense_limit' ? document.getElementById('goal-category').value : '';

    if (type === 'expense_limit' && !category) {
      alert('Selecciona una categoría para el límite de gasto');
      return;
    }
    if (!name || isNaN(target) || target <= 0 || !deadline) return;

    const editingId = goalForm.dataset.editingId;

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
        createdAt: new Date().toISOString()
      };
      goals.unshift(goal);
    }

    saveGoals();
    renderGoals();
    goalForm.classList.add('hidden');
    addGoalBtn.classList.remove('hidden');
    delete goalForm.dataset.editingId;
  });

  // Date defaults
  console.log('[setupEventListeners] Setting date defaults');
  document.getElementById('expense-date').valueAsDate = new Date();
  document.getElementById('goal-deadline').min = new Date().toISOString().split('T')[0];
  console.log('[setupEventListeners] Done');
}

// ===== Utils =====
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatDate(dateStr) {
  const date = new Date(dateStr + 'T00:00:00');
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// ===== Start =====
document.addEventListener('DOMContentLoaded', init);