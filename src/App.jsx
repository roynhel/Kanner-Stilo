import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';

const APP_VERSION = 'v1.2.1';
const STORAGE_KEY = 'kanner_stilo_persistent_data_v1';
const SYNC_ROW_ID = 'kanner_stilo_main_state';
const SYNC_TABLE = 'kanner_stilo_sync';
const ROLE_PREF_KEY = 'kanner_stilo_selected_role_v1';
const SESSION_USER_KEY = 'kanner_stilo_pin_session_v1';
const DEVICE_THEME_KEY = 'kanner_stilo_device_theme_v1';

const SUPABASE_URL = 'https://vvmggofxxdwmdlwajriy.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ2bWdnb2Z4eGR3bWRsd2Fqcml5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMjIyODQsImV4cCI6MjExMjU5ODI4NH0.gCWNfcnTxZA2rLmHNBczUR0OoADBeOzBF7qGdeT7cL0';

const getActiveSupabaseKey = () => {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlKey = params.get('key') || params.get('anon_key');
      if (urlKey && urlKey.trim()) {
        localStorage.setItem('kanner_stilo_custom_anon_key_v1', urlKey.trim());
        return urlKey.trim();
      }
    }
    const savedKey = localStorage.getItem('kanner_stilo_custom_anon_key_v1');
    if (savedKey && savedKey.trim().startsWith('eyJ')) return savedKey.trim();
  } catch {
    // Ignorar
  }
  return SUPABASE_PUBLISHABLE_KEY;
};

const supabase = createClient(SUPABASE_URL, getActiveSupabaseKey(), {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
  global: {
    headers: {
      apikey: getActiveSupabaseKey(),
    },
  },
});

const INITIAL_APP_USERS = [
  {
    id: 'usr-admin-1',
    username: 'admin1',
    displayName: 'Administrador Principal',
    pin: '111111',
    role: 'dueno',
    commissionPct: 0,
    ownerSplitPct: 50,
    active: true,
    createdAt: '2026-12-11T00:00:00.000Z',
  },
  {
    id: 'usr-admin-2',
    username: 'admin2',
    displayName: 'Administrador Turno',
    pin: '222222',
    role: 'dueno',
    commissionPct: 0,
    ownerSplitPct: 50,
    active: true,
    createdAt: '2026-12-11T00:00:00.000Z',
  },
  {
    id: 'usr-barbero-1',
    username: 'barbero1',
    displayName: 'Barbero 1',
    pin: '333333',
    role: 'trabajador',
    commissionPct: 60,
    ownerSplitPct: 0,
    active: true,
    createdAt: '2026-12-11T00:00:00.000Z',
  },
  {
    id: 'usr-barbero-2',
    username: 'barbero2',
    displayName: 'Barbero 2',
    pin: '444444',
    role: 'trabajador',
    commissionPct: 60,
    ownerSplitPct: 0,
    active: true,
    createdAt: '2026-12-11T00:00:00.000Z',
  },
];

const INITIAL_SERVICE_PRESETS = [
  'Corte Normal',
  'Corte + Barba',
  'Corte y Raya',
  'Cerquillo',
];

const INITIAL_EXPENSE_TYPES = [
  'Arriendo',
  'Luz / Energía',
  'Agua / Internet',
  'Gel / Cera / Pomada',
  'Cuchillas / Navajas',
  'Toallas / Aseo / Insumos',
  'Otros gastos',
];

const WEEKDAY_NAMES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

const DEFAULT_DATA = {
  shopName: 'Kanner Stilo',
  subtitle: 'Barbería & Estilo',
  defaultCutPrice: 20000,
  heroTotalDays: 30,
  weeklyPayDay: 1, // 0=Dom, 1=Lun, ..., 6=Sab
  weeklyPaidByCycle: {}, // { [cycleKey]: { [barberUsername]: true } }
  activeSessionsByUser: {}, // { [username]: { deviceId: string, loggedAt: string } }
  services: [],
  expenses: [],
  servicePresets: INITIAL_SERVICE_PRESETS,
  servicePresetPrices: {
    'Corte Normal': 0,
    'Corte + Barba': 0,
    'Corte y Raya': 0,
    'Cerquillo': 0,
  },
  expenseTypes: INITIAL_EXPENSE_TYPES,
  paymentMethods: ['Efectivo', 'Transferencia', 'Fiado'],
  savedClients: [],
  appUsers: INITIAL_APP_USERS,
  nextTicketNumber: 101,
  firstOpenedAt: null,
  lastBackupAt: null,
  updatedAt: null,
};

const sanitizeUsernameInput = (val) =>
  String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 24);

const sanitizeSixDigitPin = (val) =>
  String(val || '')
    .replace(/[^0-9]/g, '')
    .slice(0, 6);

const sanitizePctInput = (val) => {
  const cleaned = String(val || '').replace(/[^0-9.]/g, '');
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, num));
};

const resolveUserRole = (userObj, preferredRole = 'dueno') => {
  if (userObj && typeof userObj === 'object') {
    if (userObj.role === 'trabajador') return 'trabajador';
    if (userObj.role === 'dueno') return 'dueno';
  }
  return preferredRole === 'trabajador' ? 'trabajador' : 'dueno';
};

const getActorLabel = (userObj, preferredRole = 'dueno') => {
  const role = resolveUserRole(userObj, preferredRole);
  const labelName = userObj?.displayName || userObj?.username || '';
  if (role === 'trabajador') {
    return labelName ? `Barbero (${labelName})` : 'Barbero';
  }
  return labelName ? `Administrador (${labelName})` : 'Administrador';
};

const formatMoney = (value) => {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(num);
};

const getPresetPrice = (presetName, presetPricesMap) => {
  if (presetName && presetPricesMap && Object.prototype.hasOwnProperty.call(presetPricesMap, presetName)) {
    const val = Number(presetPricesMap[presetName]);
    if (Number.isFinite(val) && val > 0) return val;
  }
  return 0;
};

const parseMoneyInput = (str) => {
  const cleaned = String(str || '').replace(/[^\d]/g, '');
  return cleaned ? Number(cleaned) : 0;
};

const formatMoneyInput = (str) => {
  const cleaned = String(str || '').replace(/[^\d]/g, '');
  if (!cleaned) return '';
  return Number(cleaned).toLocaleString('es-CO');
};

const getLocalDayKey = (dateObj = new Date()) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getWeekCycleStart = (dateObj = new Date(), payDay = 1) => {
  const safePayDay = Number.isInteger(payDay) && payDay >= 0 && payDay <= 6 ? payDay : 1;
  const startToday = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const diff = (startToday.getDay() - safePayDay + 7) % 7;
  startToday.setDate(startToday.getDate() - diff);
  return startToday;
};

const getStampFilePart = (dateObj = new Date()) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}_${hh}-${mm}`;
};

const formatDateTimeLabel = (isoStr) => {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  const datePart = dt.toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = dt.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} • ${timePart}`;
};

const formatWeekdayFullLabel = (dateObj = new Date()) => {
  const wd = dateObj.toLocaleDateString('es-CO', { weekday: 'long' });
  const rest = dateObj.toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return `${wd.charAt(0).toUpperCase() + wd.slice(1)} • ${rest}`;
};

const formatDateDividerLabel = (isoStr) => {
  if (!isoStr) return 'Sin fecha';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return 'Sin fecha';
  const todayKey = getLocalDayKey(new Date());
  const itemKey = getLocalDayKey(dt);
  const yesterdayObj = new Date();
  yesterdayObj.setDate(yesterdayObj.getDate() - 1);
  const yesterdayKey = getLocalDayKey(yesterdayObj);

  const longDate = dt.toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  if (itemKey === todayKey) return `Hoy • ${longDate}`;
  if (itemKey === yesterdayKey) return `Ayer • ${longDate}`;
  return longDate.charAt(0).toUpperCase() + longDate.slice(1);
};

const normalizeStoredData = (parsed) => {
  const rawUsers =
    Array.isArray(parsed?.appUsers) && parsed.appUsers.length > 0
      ? parsed.appUsers
      : INITIAL_APP_USERS;

  const admins = rawUsers.filter((u) => u.role === 'dueno');
  const users = rawUsers.map((u) => {
    if (u.role === 'trabajador') {
      return {
        ...u,
        commissionPct:
          u.commissionPct !== undefined ? sanitizePctInput(u.commissionPct) : 50,
        ownerSplitPct: 0,
      };
    }
    const fallbackSplit =
      admins.length > 0 ? Math.round((100 / admins.length) * 10) / 10 : 50;
    return {
      ...u,
      commissionPct: 0,
      ownerSplitPct:
        u.ownerSplitPct !== undefined ? sanitizePctInput(u.ownerSplitPct) : fallbackSplit,
    };
  });

  const parsedDefaultCut = Number(parsed?.defaultCutPrice);
  const resolvedDefaultCut =
    Number.isFinite(parsedDefaultCut) && parsedDefaultCut >= 0
      ? parsedDefaultCut
      : DEFAULT_DATA.defaultCutPrice;

  const parsedHeroDays = Number(parsed?.heroTotalDays);
  const resolvedHeroDays =
    Number.isFinite(parsedHeroDays) && parsedHeroDays >= 0
      ? Math.round(parsedHeroDays)
      : DEFAULT_DATA.heroTotalDays;

  const parsedPayDay = Number(parsed?.weeklyPayDay);
  const resolvedPayDay =
    Number.isInteger(parsedPayDay) && parsedPayDay >= 0 && parsedPayDay <= 6
      ? parsedPayDay
      : DEFAULT_DATA.weeklyPayDay;

  return {
    ...DEFAULT_DATA,
    ...parsed,
    shopName: parsed?.shopName || DEFAULT_DATA.shopName,
    subtitle: parsed?.subtitle || DEFAULT_DATA.subtitle,
    defaultCutPrice: resolvedDefaultCut,
    heroTotalDays: resolvedHeroDays,
    weeklyPayDay: resolvedPayDay,
    weeklyPaidByCycle:
      parsed?.weeklyPaidByCycle && typeof parsed.weeklyPaidByCycle === 'object'
        ? parsed.weeklyPaidByCycle
        : {},
    activeSessionsByUser:
      parsed?.activeSessionsByUser && typeof parsed.activeSessionsByUser === 'object'
        ? parsed.activeSessionsByUser
        : {},
    services: Array.isArray(parsed?.services) ? parsed.services : [],
    expenses: Array.isArray(parsed?.expenses) ? parsed.expenses : [],
    servicePresets:
      Array.isArray(parsed?.servicePresets) && parsed.servicePresets.length > 0
        ? parsed.servicePresets
        : INITIAL_SERVICE_PRESETS,
    servicePresetPrices:
      parsed?.servicePresetPrices && typeof parsed.servicePresetPrices === 'object'
        ? parsed.servicePresetPrices
        : {
            'Corte Normal': 0,
            'Corte + Barba': 0,
            'Corte y Raya': 0,
            'Cerquillo': 0,
          },
    expenseTypes:
      Array.isArray(parsed?.expenseTypes) && parsed.expenseTypes.length > 0
        ? parsed.expenseTypes
        : INITIAL_EXPENSE_TYPES,
    paymentMethods:
      Array.isArray(parsed?.paymentMethods) && parsed.paymentMethods.length > 0
        ? parsed.paymentMethods
        : ['Efectivo', 'Transferencia', 'Fiado'],
    savedClients: Array.isArray(parsed?.savedClients) ? parsed.savedClients : [],
    appUsers: users,
    nextTicketNumber: Number(parsed?.nextTicketNumber) || 101,
    firstOpenedAt: parsed?.firstOpenedAt || new Date().toISOString(),
    lastBackupAt: parsed?.lastBackupAt || null,
    updatedAt: parsed?.updatedAt || null,
  };
};

const LOGO_SRC = '/logo%20kanner%20stilo.png';

const SilverEmblem = ({ size = 38, radius = '11px', theme }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: radius,
          background: theme.silverBadgeBg,
          border: `1px solid ${theme.silverBorder}`,
          color: theme.silverBadgeText,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 900,
          fontSize: `${Math.round(size * 0.36)}px`,
          letterSpacing: '-0.5px',
          flexShrink: 0,
          boxShadow: theme.cardShadow,
        }}
      >
        KS
      </div>
    );
  }

  return (
    <img
      src={LOGO_SRC}
      alt="Logo Kanner Stilo"
      onError={() => setImgFailed(true)}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: radius,
        objectFit: 'cover',
        border: `1px solid ${theme.silverBorder}`,
        flexShrink: 0,
        boxShadow: theme.cardShadow,
        backgroundColor: theme.cardSolid,
      }}
    />
  );
};

const CollapsibleSection = ({ title, subtitle, isOpen, onToggle, theme, children }) => (
  <section
    style={{
      background: theme.card,
      border: `1px solid ${isOpen ? theme.borderStrong : theme.border}`,
      borderRadius: '18px',
      overflow: 'hidden',
      boxShadow: theme.cardShadow,
      transition: 'border-color 0.28s ease, box-shadow 0.28s ease',
    }}
  >
    <button
      type="button"
      onClick={onToggle}
      style={{
        width: '100%',
        padding: '15px 16px',
        background: 'none',
        border: 'none',
        color: theme.textPrimary,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '10px',
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <div>
        <div
          style={{
            fontSize: '14.5px',
            fontWeight: 800,
            color: isOpen ? theme.silverText : theme.textPrimary,
          }}
        >
          {title}
        </div>
        {subtitle && (
          <div style={{ fontSize: '11px', color: theme.textSecondary, marginTop: '2px' }}>
            {subtitle}
          </div>
        )}
      </div>
      <span
        style={{
          fontSize: '16px',
          fontWeight: 800,
          color: theme.silverText,
          width: '24px',
          height: '24px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
          transition: 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {isOpen ? '−' : '+'}
      </span>
    </button>

    <div
      style={{
        display: 'grid',
        gridTemplateRows: isOpen ? '1fr' : '0fr',
        opacity: isOpen ? 1 : 0,
        transition:
          'grid-template-rows 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <div style={{ overflow: 'hidden' }}>
        <div
          style={{
            padding: '12px 16px 16px',
            borderTop: `1px solid ${theme.border}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  </section>
);

const formatCompactBarMoney = (value, hideAmounts) => {
  if (hideAmounts) return '••';
  const num = Number(value) || 0;
  if (num <= 0) return '$0';
  if (num >= 1000000) {
    const m = (num / 1000000).toFixed(1).replace(/\.0$/, '');
    return `$${m}M`;
  }
  if (num >= 1000) {
    const k = Math.round(num / 1000);
    return `$${k}k`;
  }
  return formatMoney(num);
};

function getMonthIndexFromYM(ymStr, fallbackIdx) {
  if (!ymStr || typeof ymStr !== 'string') return fallbackIdx;
  const parts = ymStr.split('-');
  const m = Number(parts[1]);
  if (Number.isInteger(m) && m >= 1 && m <= 12) return m - 1;
  return fallbackIdx;
}

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, errorMsg: String(error?.message || error || 'Error de renderizado') };
  }
  componentDidCatch(error, info) {
    console.error('Kanner Stilo ErrorBoundary:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            backgroundColor: '#07080A',
            color: '#FFFFFF',
            fontFamily: 'sans-serif',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            textAlign: 'center',
            gap: '12px',
          }}
        >
          <div style={{ fontSize: '18px', fontWeight: 900 }}>Kanner Stilo</div>
          <div style={{ fontSize: '13px', color: '#CBD5E1', maxWidth: '340px' }}>
            Ocurrió un problema al cargar la vista: {this.state.errorMsg}
          </div>
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.removeItem('kanner_stilo_last_seen_version_v1');
              } catch {}
              this.setState({ hasError: false, errorMsg: '' });
              window.location.reload();
            }}
            style={{
              padding: '11px 18px',
              borderRadius: '12px',
              border: '1px solid #E2E8F0',
              backgroundColor: '#FFFFFF',
              color: '#090B0E',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Recargar aplicación
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function KannerStiloApp() {
  const [sessionUser, setSessionUser] = useState(() => {
    try {
      const raw = localStorage.getItem(SESSION_USER_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const lastAct = parsed?.lastActivityAt ? new Date(parsed.lastActivityAt).getTime() : 0;
      if (!lastAct || Number.isNaN(lastAct) || Date.now() - lastAct >= 12 * 60 * 60 * 1000) {
        localStorage.removeItem(SESSION_USER_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [selectedRoleMode, setSelectedRoleMode] = useState(() => {
    try {
      const saved = localStorage.getItem(ROLE_PREF_KEY);
      return saved === 'trabajador' ? 'trabajador' : 'dueno';
    } catch {
      return 'dueno';
    }
  });

  const [loginUsername, setLoginUsername] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [syncStatus, setSyncStatus] = useState('syncing');

  const [data, setData] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return normalizeStoredData(JSON.parse(saved));
    } catch (err) {
      console.error(err);
    }
    return { ...DEFAULT_DATA, firstOpenedAt: new Date().toISOString() };
  });

  const [deviceTheme, setDeviceTheme] = useState(() => {
    try {
      const savedLocal = localStorage.getItem(DEVICE_THEME_KEY);
      if (savedLocal === 'dark' || savedLocal === 'light' || savedLocal === 'system') {
        return savedLocal;
      }
    } catch {
      // Ignorar
    }
    return 'dark';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  useEffect(() => {
    try {
      localStorage.setItem(DEVICE_THEME_KEY, deviceTheme);
    } catch {
      // Ignorar
    }
  }, [deviceTheme]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemPrefersDark(e.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const isDark = deviceTheme === 'system' ? systemPrefersDark : deviceTheme === 'dark';

  useEffect(() => {
    const bgHex = isDark ? '#07080A' : '#F4F5F7';
    document.documentElement.style.backgroundColor = bgHex;
    document.body.style.backgroundColor = bgHex;
    document.body.style.margin = '0';
  }, [isDark]);

  useEffect(() => {
    try {
      document.title = `${data.shopName || 'Kanner Stilo'} • ${APP_VERSION}`;
      const iconHref = '/logo%20kanner%20stilo.png';

      let iconLink = document.querySelector('link[rel="icon"]');
      if (!iconLink) {
        iconLink = document.createElement('link');
        iconLink.setAttribute('rel', 'icon');
        document.head.appendChild(iconLink);
      }
      iconLink.setAttribute('type', 'image/png');
      iconLink.setAttribute('href', iconHref);

      let appleLink = document.querySelector('link[rel="apple-touch-icon"]');
      if (!appleLink) {
        appleLink = document.createElement('link');
        appleLink.setAttribute('rel', 'apple-touch-icon');
        document.head.appendChild(appleLink);
      }
      appleLink.setAttribute('href', iconHref);

      let meta = document.querySelector('meta[name="viewport"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'viewport';
        document.head.appendChild(meta);
      }
      meta.setAttribute(
        'content',
        'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover'
      );
    } catch {
      // Ignorar
    }

    const preventGesture = (e) => {
      e.preventDefault();
    };
    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });
    document.addEventListener('gestureend', preventGesture, { passive: false });

    return () => {
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
    };
  }, []);


  const isOwner = useMemo(
    () => resolveUserRole(sessionUser, selectedRoleMode) === 'dueno',
    [sessionUser, selectedRoleMode]
  );

  const actorLabel = useMemo(
    () => getActorLabel(sessionUser, selectedRoleMode),
    [sessionUser, selectedRoleMode]
  );

  const canModifyRecord = useCallback(
    (record) => {
      if (isOwner) return true;
      if (!record || !sessionUser) return false;
      const currentUsername = sanitizeUsernameInput(sessionUser.username);
      if (
        record.barberUsername &&
        sanitizeUsernameInput(record.barberUsername) === currentUsername
      ) {
        return true;
      }
      if (
        record.createdByUsername &&
        sanitizeUsernameInput(record.createdByUsername) === currentUsername
      ) {
        return true;
      }
      return false;
    },
    [isOwner, sessionUser]
  );

  const deviceIdRef = useRef((() => {
    try {
      let existing = localStorage.getItem('kanner_stilo_device_id_v1');
      if (!existing) {
        existing = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        localStorage.setItem('kanner_stilo_device_id_v1', existing);
      }
      return existing;
    } catch {
      return `dev-${Math.random().toString(36).slice(2, 8)}`;
    }
  })());
  const dataRef = useRef(data);
  dataRef.current = data;
  const skipNextCloudPushRef = useRef(false);
  const lastCloudUpdatedAtRef = useRef(data.updatedAt || null);
  const isInitialMountRef = useRef(true);

  const getStateFingerprint = (d) =>
    JSON.stringify({
      s: (d.services || []).map((x) => [x.id, x.price, x.serviceName, x.barberUsername]),
      e: (d.expenses || []).map((x) => [x.id, x.amount, x.type]),
      u: (d.appUsers || []).map((x) => [x.id, x.username, x.pin, x.role, x.commissionPct, x.active]),
      w: d.weeklyPaidByCycle || {},
      a: d.activeSessionsByUser || {},
      t: d.nextTicketNumber || 101,
      p: d.defaultCutPrice || 20000,
      sp: d.servicePresets || [],
      spp: d.servicePresetPrices || {},
      pm: d.paymentMethods || ['Efectivo', 'Transferencia', 'Fiado'],
      cl: d.savedClients || [],
      h: d.heroTotalDays ?? 30,
      pd: d.weeklyPayDay ?? 1,
    });

  const applyRemoteRowIfNewer = useCallback((row, forceAccept = false) => {
    if (!row || !row.data || typeof row.data !== 'object') return false;
    if (Object.keys(row.data).length === 0) return false;

    const remoteNorm = normalizeStoredData(row.data);
    const remoteStamp = remoteNorm.updatedAt || row.updated_at || '';
    const prevLocal = dataRef.current;

    if (!forceAccept && remoteStamp && remoteStamp === lastCloudUpdatedAtRef.current) {
      return false;
    }

    const mergedServicesMap = new Map();
    (prevLocal.services || []).forEach((s) => {
      if (s && s.id) mergedServicesMap.set(s.id, s);
    });
    (remoteNorm.services || []).forEach((s) => {
      if (s && s.id) mergedServicesMap.set(s.id, s);
    });

    const mergedExpensesMap = new Map();
    (prevLocal.expenses || []).forEach((e) => {
      if (e && e.id) mergedExpensesMap.set(e.id, e);
    });
    (remoteNorm.expenses || []).forEach((e) => {
      if (e && e.id) mergedExpensesMap.set(e.id, e);
    });

    const mergedActiveSessions = {
      ...(remoteNorm.activeSessionsByUser || {}),
      ...(prevLocal.activeSessionsByUser || {}),
    };

    const nextMerged = normalizeStoredData({
      ...remoteNorm,
      services: Array.from(mergedServicesMap.values()).sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      ),
      expenses: Array.from(mergedExpensesMap.values()).sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      ),
      activeSessionsByUser: mergedActiveSessions,
      nextTicketNumber: Math.max(
        Number(remoteNorm.nextTicketNumber) || 101,
        Number(prevLocal.nextTicketNumber) || 101
      ),
      updatedAt: remoteStamp || new Date().toISOString(),
    });

    lastCloudUpdatedAtRef.current = nextMerged.updatedAt;

    if (getStateFingerprint(nextMerged) !== getStateFingerprint(prevLocal)) {
      skipNextCloudPushRef.current = true;
      setData(nextMerged);
      return true;
    }
    return false;
  }, []);

  const cloudBlockedRef = useRef(false);

  // Sincronización instantánea entre pestañas / cambios de sesión vía localStorage + BroadcastChannel (fusionando sin perder cortes)
  useEffect(() => {
    const mergeIncomingSnapshot = (incomingRaw) => {
      const incoming = normalizeStoredData(incomingRaw);
      const nextStamp = incoming.updatedAt || new Date().toISOString();
      if (nextStamp === lastCloudUpdatedAtRef.current) return;
      lastCloudUpdatedAtRef.current = nextStamp;

      setData((prevLocal) => {
        const svcMap = new Map();
        (prevLocal.services || []).forEach((s) => {
          if (s && s.id) svcMap.set(s.id, s);
        });
        (incoming.services || []).forEach((s) => {
          if (s && s.id) svcMap.set(s.id, s);
        });

        const expMap = new Map();
        (prevLocal.expenses || []).forEach((e) => {
          if (e && e.id) expMap.set(e.id, e);
        });
        (incoming.expenses || []).forEach((e) => {
          if (e && e.id) expMap.set(e.id, e);
        });

        const merged = normalizeStoredData({
          ...incoming,
          services: Array.from(svcMap.values()).sort(
            (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          ),
          expenses: Array.from(expMap.values()).sort(
            (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          ),
          nextTicketNumber: Math.max(
            Number(incoming.nextTicketNumber) || 101,
            Number(prevLocal.nextTicketNumber) || 101
          ),
          updatedAt: nextStamp,
        });

        if (getStateFingerprint(merged) !== getStateFingerprint(prevLocal)) {
          skipNextCloudPushRef.current = true;
          return merged;
        }
        return prevLocal;
      });
    };

    const syncFromStorage = () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        mergeIncomingSnapshot(JSON.parse(raw));
      } catch {
        // Ignorar
      }
    };

    const onStorageEvent = (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        syncFromStorage();
      }
    };
    window.addEventListener('storage', onStorageEvent);

    let bc = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('kanner_stilo_sync_channel');
        bc.onmessage = (ev) => {
          if (ev?.data?.type === 'DATA_UPDATED' && ev?.data?.payload) {
            mergeIncomingSnapshot(ev.data.payload);
          }
        };
      }
    } catch {
      // Ignorar
    }

    return () => {
      window.removeEventListener('storage', onStorageEvent);
      if (bc) {
        try {
          bc.close();
        } catch {
          // Ignorar
        }
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const pullCloud = async (firstLoad = false) => {
      if (firstLoad) setSyncStatus('syncing');
      try {
        const { data: row, error } = await supabase
          .from(SYNC_TABLE)
          .select('id, data, updated_at')
          .eq('id', SYNC_ROW_ID)
          .maybeSingle();

        if (cancelled) return;
        if (error) {
          const errText = `${error.status || ''} ${error.code || ''} ${error.message || ''}`.trim();
          cloudBlockedRef.current = true;
          setCloudAuthError(
            `Error de nube (${errText}). Pega tu clave anon (eyJ...) de Supabase en Configuración o ejecuta el SQL de permisos.`
          );
          setSyncStatus('offline');
          return;
        }

        cloudBlockedRef.current = false;
        setCloudAuthError('');
        if (row && row.data && typeof row.data === 'object' && Object.keys(row.data).length > 0) {
          applyRemoteRowIfNewer(row, firstLoad);
          setSyncStatus('synced');
        } else if (sessionUser) {
          const initialPayload = {
            ...data,
            updatedAt: data.updatedAt || new Date().toISOString(),
          };
          lastCloudUpdatedAtRef.current = initialPayload.updatedAt;
          const { error: upErr } = await supabase.from(SYNC_TABLE).upsert({
            id: SYNC_ROW_ID,
            data: initialPayload,
            updated_at: initialPayload.updatedAt,
          });
          if (upErr) {
            const upText = `${upErr.status || ''} ${upErr.code || ''} ${upErr.message || ''}`.trim();
            cloudBlockedRef.current = true;
            setCloudAuthError(`Error al subir a la nube (${upText}).`);
            setSyncStatus('offline');
          } else {
            setSyncStatus('synced');
          }
        } else {
          setSyncStatus('synced');
        }
      } catch (e) {
        if (!cancelled) {
          setSyncStatus('offline');
        }
      }
    };

    pullCloud(true);

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) {
            const parsed = normalizeStoredData(JSON.parse(raw));
            if (parsed.updatedAt && parsed.updatedAt !== lastCloudUpdatedAtRef.current) {
              skipNextCloudPushRef.current = true;
              lastCloudUpdatedAtRef.current = parsed.updatedAt;
              setData(parsed);
            }
          }
        } catch {
          // Ignorar
        }
        pullCloud(false);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') pullCloud(false);
    }, 4000);

    let rtChannel = null;
    try {
      rtChannel = supabase.channel('kanner-stilo-live-sync');
      rtChannel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: SYNC_TABLE,
          filter: `id=eq.${SYNC_ROW_ID}`,
        },
        (payload) => {
          if (cancelled) return;
          if (payload?.new) {
            cloudBlockedRef.current = false;
            setCloudAuthError('');
            applyRemoteRowIfNewer(payload.new, false);
            setSyncStatus('synced');
          }
        }
      );
      rtChannel.subscribe();
    } catch {
      rtChannel = null;
    }

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (rtChannel) {
        try {
          supabase.removeChannel(rtChannel);
        } catch {
          // Ignorar
        }
      }
    };
  }, [applyRemoteRowIfNewer, sessionUser]);

  useEffect(() => {
    const nowIso = data.updatedAt || new Date().toISOString();
    const stampedData = { ...data, updatedAt: nowIso };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stampedData));
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('kanner_stilo_sync_channel');
        bc.postMessage({ type: 'DATA_UPDATED', payload: stampedData });
        bc.close();
      }
    } catch (err) {
      console.error(err);
    }

    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    if (!sessionUser) return;

    if (skipNextCloudPushRef.current) {
      skipNextCloudPushRef.current = false;
      return;
    }

    const pushTimer = setTimeout(async () => {
      lastCloudUpdatedAtRef.current = stampedData.updatedAt;
      try {
        const { error } = await supabase.from(SYNC_TABLE).upsert({
          id: SYNC_ROW_ID,
          data: stampedData,
          updated_at: stampedData.updatedAt,
        });
        if (error) {
          const errText = `${error.status || ''} ${error.code || ''} ${error.message || ''}`.trim();
          cloudBlockedRef.current = true;
          setCloudAuthError(`No se pudo subir a Supabase (${errText}).`);
          setSyncStatus('offline');
        } else {
          cloudBlockedRef.current = false;
          setCloudAuthError('');
          setSyncStatus('synced');
        }
      } catch {
        setSyncStatus('offline');
      }
    }, 100);

    return () => clearTimeout(pushTimer);
  }, [data, sessionUser]);

  const [currentDayKey, setCurrentDayKey] = useState(() => getLocalDayKey(new Date()));
  useEffect(() => {
    const t = setInterval(() => {
      const k = getLocalDayKey(new Date());
      setCurrentDayKey((prev) => (prev !== k ? k : prev));
    }, 30000);
    return () => clearInterval(t);
  }, []);

  const theme = useMemo(
    () =>
      isDark
        ? {
            bg: '#07080A',
            headerBg: 'rgba(10, 12, 16, 0.94)',
            navBg: '#0B0D11',
            card: 'linear-gradient(165deg, #171A20 0%, #101216 65%, #0B0D10 100%)',
            cardSolid: '#111419',
            cardSubtle: '#1A1E26',
            heroCard:
              'linear-gradient(140deg, #3F4756 0%, #1C2028 48%, #090B0E 100%)',
            heroBorder: 'rgba(241, 245, 249, 0.58)',
            heroShadow: '0 18px 40px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(226, 232, 240, 0.25)',
            heroTitleColor: '#FFFFFF',
            heroAmountColor: '#FFFFFF',
            heroLabel: '#E2E8F0',
            heroPillBg: 'linear-gradient(135deg, rgba(255,255,255,0.24) 0%, rgba(148,163,184,0.14) 100%)',
            heroPillBorder: 'rgba(241, 245, 249, 0.38)',
            heroPillText: '#FFFFFF',
            heroSubCard:
              'linear-gradient(180deg, rgba(255, 255, 255, 0.09) 0%, rgba(15, 23, 42, 0.36) 100%)',
            heroSubBorder: 'rgba(226, 232, 240, 0.3)',
            heroMuted: '#CBD5E1',
            heroSubValue: '#FFFFFF',
            silverBadgeBg: 'linear-gradient(145deg, #FFFFFF 0%, #D4DCE6 48%, #738296 100%)',
            silverBadgeText: '#090B0E',
            silverBorder: 'rgba(248, 250, 252, 0.78)',
            silverText: '#E2E8F0',
            silverSoft: 'linear-gradient(135deg, rgba(241, 245, 249, 0.16) 0%, rgba(148, 163, 184, 0.09) 100%)',
            border: 'rgba(203, 213, 225, 0.14)',
            borderStrong: 'rgba(226, 232, 240, 0.38)',
            textPrimary: '#FFFFFF',
            textSecondary: '#CBD5E1',
            textMuted: '#8492A6',
            inputBg: '#0B0D11',
            cardShadow: '0 8px 24px rgba(0, 0, 0, 0.44)',
            danger: '#FF5A67',
            dangerBg: 'rgba(255, 90, 103, 0.15)',
            success: '#34D399',
            successBg: 'rgba(52, 211, 153, 0.15)',
            warning: '#CBD5E1',
            warningBg: 'rgba(203, 213, 225, 0.14)',
          }
        : {
            bg: '#F3F4F6',
            headerBg: 'rgba(255, 255, 255, 0.95)',
            navBg: '#FFFFFF',
            card: 'linear-gradient(165deg, #FFFFFF 0%, #F8FAFC 70%, #EEF2F6 100%)',
            cardSolid: '#FFFFFF',
            cardSubtle: '#ECEFF4',
            heroCard:
              'linear-gradient(138deg, #050608 0%, #151820 44%, #4B5565 82%, #94A3B8 100%)',
            heroBorder: 'rgba(148, 163, 184, 0.72)',
            heroShadow: '0 18px 38px rgba(5, 6, 8, 0.32), 0 0 0 1px rgba(203, 213, 225, 0.45)',
            heroTitleColor: '#FFFFFF',
            heroAmountColor: '#FFFFFF',
            heroLabel: '#E2E8F0',
            heroPillBg: 'linear-gradient(135deg, rgba(255, 255, 255, 0.22) 0%, rgba(203, 213, 225, 0.12) 100%)',
            heroPillBorder: 'rgba(241, 245, 249, 0.45)',
            heroPillText: '#FFFFFF',
            heroSubCard:
              'linear-gradient(180deg, rgba(5, 6, 8, 0.56) 0%, rgba(15, 23, 42, 0.44) 100%)',
            heroSubBorder: 'rgba(226, 232, 240, 0.3)',
            heroMuted: '#E2E8F0',
            heroSubValue: '#FFFFFF',
            silverBadgeBg: 'linear-gradient(138deg, #050608 0%, #1A1E26 52%, #64748B 100%)',
            silverBadgeText: '#FFFFFF',
            silverBorder: 'rgba(148, 163, 184, 0.65)',
            silverText: '#1E293B',
            silverSoft: 'linear-gradient(135deg, rgba(15, 23, 42, 0.09) 0%, rgba(100, 116, 139, 0.06) 100%)',
            border: 'rgba(15, 23, 42, 0.12)',
            borderStrong: 'rgba(51, 65, 85, 0.34)',
            textPrimary: '#090B0E',
            textSecondary: '#334155',
            textMuted: '#64748B',
            inputBg: '#FFFFFF',
            cardShadow: '0 6px 20px rgba(15, 23, 42, 0.07)',
            danger: '#DC2626',
            dangerBg: 'rgba(220, 38, 38, 0.11)',
            success: '#059669',
            successBg: 'rgba(5, 150, 105, 0.12)',
            warning: '#334155',
            warningBg: 'rgba(51, 65, 85, 0.1)',
          },
    [isDark]
  );

  const fontStack =
    "'UberMoveCustom', -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, sans-serif";

  const baseInputStyle = {
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    backgroundColor: theme.inputBg,
    border: `1px solid ${theme.border}`,
    borderRadius: '11px',
    padding: '10px 12px',
    color: theme.textPrimary,
    fontSize: '16px',
    fontFamily: fontStack,
    outline: 'none',
  };

  // Navegación direccional (izquierda/derecha según posición de pestaña)
  const [activeTab, setActiveTab] = useState('inicio');
  const [slideDir, setSlideDir] = useState('right');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hideAmounts, setHideAmounts] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [userToDelete, setUserToDelete] = useState(null);
  const [presetPriceDrafts, setPresetPriceDrafts] = useState({});
  const [actionAnim, setActionAnim] = useState(null);
  const [homeSearchOpen, setHomeSearchOpen] = useState(false);
  const [homeSearchQuery, setHomeSearchQuery] = useState('');

  // Paginación en Todos los cortes, Todos los gastos y Todos los movimientos combinados
  const [adminMovLimit, setAdminMovLimit] = useState(12);
  const [allExpensesLimit, setAllExpensesLimit] = useState(12);
  const [allCombinedLimit, setAllCombinedLimit] = useState(15);
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseTypeFilter, setExpenseTypeFilter] = useState('todos');
  const [combinedSearch, setCombinedSearch] = useState('');
  const [combinedKindFilter, setCombinedKindFilter] = useState('todos');
  const [combinedDateFilter, setCombinedDateFilter] = useState('todos');

  const navigateTab = useCallback(
    (nextTab, cfgKeyToOpen = null) => {
      if (cfgKeyToOpen) {
        setOpenCfg({
          apariencia: false,
          usuarios: false,
          barberosPct: false,
          cobroSemanal: false,
          precioCorte: false,
          totalDiasHero: false,
          gastosTipos: false,
          servicios: false,
          respaldo: false,
          [cfgKeyToOpen]: true,
        });
      }
      if (nextTab === activeTab) return;
      const order = isOwner
        ? ['inicio', 'movimientos', 'fiados', 'clientes', 'estadisticas', 'cobro_semanal', 'gastos', 'todos_movimientos', 'config']
        : ['inicio', 'movimientos', 'fiados', 'clientes', 'estadisticas', 'config'];
      const curIdx = order.indexOf(activeTab);
      const nextIdx = order.indexOf(nextTab);
      setSlideDir(nextIdx >= curIdx ? 'right' : 'left');
      if (nextTab === 'movimientos') setAdminMovLimit(12);
      if (nextTab === 'gastos') setAllExpensesLimit(12);
      if (nextTab === 'todos_movimientos') setAllCombinedLimit(15);
      setActiveTab(nextTab);
    },
    [activeTab, isOwner]
  );

  // Filtros en Todos los cortes
  const [movSearch, setMovSearch] = useState('');
  const [movBarberFilter, setMovBarberFilter] = useState('todos');
  const [movClientFilter, setMovClientFilter] = useState('todos');
  const [movPaymentFilter, setMovPaymentFilter] = useState('todos');
  const [movDateFilter, setMovDateFilter] = useState('todos');

  // Modal Registrar / Editar Corte
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [svcBarberUsername, setSvcBarberUsername] = useState('');
  const [svcName, setSvcName] = useState('');
  const [svcClientName, setSvcClientName] = useState('');
  const [svcPaymentMethod, setSvcPaymentMethod] = useState('Efectivo');
  const [svcPriceInput, setSvcPriceInput] = useState('');
  const [svcError, setSvcError] = useState('');
  const [serviceToDelete, setServiceToDelete] = useState(null);
  const [confirmFiadoTarget, setConfirmFiadoTarget] = useState(null);
  const [selectedServiceDetail, setSelectedServiceDetail] = useState(null);

  // Modal Registrar Gasto (solo Administrador)
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [expType, setExpType] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expError, setExpError] = useState('');
  const [expenseToDelete, setExpenseToDelete] = useState(null);
  const [selectedExpenseDetail, setSelectedExpenseDetail] = useState(null);

  // Estadísticas y Gráfico Ingresos vs Gastos
  const [statsPeriod, setStatsPeriod] = useState('semana');
  const [chartPeriod, setChartPeriod] = useState('semana');
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [selectedStatsMonth, setSelectedStatsMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [selectedChartMonth, setSelectedChartMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [openStatsBlocks, setOpenStatsBlocks] = useState({
    cierreCaja: false,
    repartoWeekly: false,
    barberosDetalle: false,
  });

  // Configuración
  const [newUserUsername, setNewUserUsername] = useState('');
  const [newUserDisplayName, setNewUserDisplayName] = useState('');
  const [newUserPin, setNewUserPin] = useState('');
  const [newUserRole, setNewUserRole] = useState('trabajador');
  const [expandedUserId, setExpandedUserId] = useState(null);
  const [editingPinUserId, setEditingPinUserId] = useState(null);
  const [editingPinValue, setEditingPinValue] = useState('');
  const [defaultCutInput, setDefaultCutInput] = useState(() =>
    Number(data.defaultCutPrice || 20000).toLocaleString('es-CO')
  );
  const [heroDaysInput, setHeroDaysInput] = useState(() =>
    String(data.heroTotalDays !== undefined ? data.heroTotalDays : 30)
  );
  const [newServicePreset, setNewServicePreset] = useState('');
  const [newPaymentMethodInput, setNewPaymentMethodInput] = useState('');
  const [newExpenseTypeInput, setNewExpenseTypeInput] = useState('');
  const [resetStep, setResetStep] = useState(0);
  const [draggingPresetIdx, setDraggingPresetIdx] = useState(null);
  const [dragOverPresetIdx, setDragOverPresetIdx] = useState(null);
  const [dragPresetOffsetY, setDragPresetOffsetY] = useState(0);
  const dragPresetStartYRef = useRef(0);
  const dragOverPresetIdxRef = useRef(null);
  const presetListRef = useRef(null);
  const [presetToDelete, setPresetToDelete] = useState(null);
  const [paymentMethodToDelete, setPaymentMethodToDelete] = useState(null);
  const [showClientPickerDropdown, setShowClientPickerDropdown] = useState(false);
  const [newClientInput, setNewClientInput] = useState('');
  const [clientSearchQuery, setClientSearchQuery] = useState('');
  const [clientToDelete, setClientToDelete] = useState(null);
  const [customAnonKey, setCustomAnonKey] = useState(() => {
    try {
      return localStorage.getItem('kanner_stilo_custom_anon_key_v1') || '';
    } catch {
      return '';
    }
  });
  const [cloudAuthError, setCloudAuthError] = useState('');
  const importInputRef = useRef(null);

  useEffect(() => {
    setDefaultCutInput(Number(data.defaultCutPrice || 0).toLocaleString('es-CO'));
  }, [data.defaultCutPrice]);

  useEffect(() => {
    setHeroDaysInput(String(data.heroTotalDays !== undefined ? data.heroTotalDays : 30));
  }, [data.heroTotalDays]);

  const [barberHomePrefs, setBarberHomePrefs] = useState(() => {
    try {
      const raw = localStorage.getItem('kanner_stilo_barber_home_prefs_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const activeBarberPrefs = useMemo(() => {
    const uKey = sanitizeUsernameInput(sessionUser?.username) || 'default';
    const saved = barberHomePrefs?.[uKey] || {};
    return {
      heroMainMode: saved.heroMainMode || 'hoy', // 'hoy' | 'semana' | 'mes' | 'tu_ganancia_hoy'
      card1Mode: saved.card1Mode || 'cortes_semana', // 'cortes_semana' | 'cortes_hoy' | 'generado_mes'
      card2Mode: saved.card2Mode || 'tu_pct_7d', // 'tu_pct_7d' | 'generado_hoy' | 'generado_mes'
      card3Mode: saved.card3Mode || 'fiados', // 'fiados' | 'cortes_hoy' | 'tu_pct_mes'
    };
  }, [barberHomePrefs, sessionUser]);

  const updateActiveBarberPref = (patchObj) => {
    const uKey = sanitizeUsernameInput(sessionUser?.username) || 'default';
    setBarberHomePrefs((prev) => {
      const next = {
        ...(prev || {}),
        [uKey]: {
          ...((prev && prev[uKey]) || {}),
          ...patchObj,
        },
      };
      try {
        localStorage.setItem('kanner_stilo_barber_home_prefs_v1', JSON.stringify(next));
      } catch {
        // Ignorar
      }
      return next;
    });
  };

  const [openCfg, setOpenCfg] = useState({
    apariencia: true,
    usuarios: false,
    barberosPct: false,
    cobroSemanal: false,
    precioCorte: false,
    totalDiasHero: false,
    gastosTipos: false,
    metodosPago: false,
    servicios: false,
    respaldo: false,
  });

  const toggleCfg = (k) => setOpenCfg((prev) => ({ ...prev, [k]: !prev[k] }));

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 1800);
  }, []);

  const triggerActionAnim = useCallback((kind, badge, title, amount) => {
    const id = Date.now() + Math.random();
    setActionAnim({ id, kind, badge, title, amount });
    setTimeout(() => {
      setActionAnim((prev) => (prev && prev.id === id ? null : prev));
    }, 900);
  }, []);

  // Animación limpia al entrar o actualizar a una nueva versión (sin lista de novedades)
  useEffect(() => {
    const VERSION_SEEN_KEY = 'kanner_stilo_last_seen_version_v1';
    try {
      const lastSeen = localStorage.getItem(VERSION_SEEN_KEY);
      if (lastSeen !== APP_VERSION) {
        localStorage.setItem(VERSION_SEEN_KEY, APP_VERSION);
        const verLabel = APP_VERSION.replace(/^v/i, '');
        const timer = setTimeout(() => {
          triggerActionAnim('version', 'Actualizado', `Nueva versión ${verLabel}`, '');
        }, 120);
        return () => clearTimeout(timer);
      }
    } catch {
      // Ignorar
    }
  }, [triggerActionAnim]);

  // Reiniciar contador de 12 horas ante cualquier interacción del usuario y cerrar sesión si pasan 12h sin uso
  useEffect(() => {
    if (!sessionUser) return;
    const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

    const getStoredSession = () => {
      try {
        const raw = localStorage.getItem(SESSION_USER_KEY);
        return raw ? JSON.parse(raw) : sessionUser;
      } catch {
        return sessionUser;
      }
    };

    const expireSessionIfIdle = () => {
      const cur = getStoredSession();
      const lastTs = cur?.lastActivityAt ? new Date(cur.lastActivityAt).getTime() : 0;
      if (!lastTs || Number.isNaN(lastTs) || Date.now() - lastTs >= TWELVE_HOURS_MS) {
        const activeU = sanitizeUsernameInput(cur?.username || sessionUser?.username);
        if (activeU) {
          setData((prev) => {
            const nextMap = { ...(prev.activeSessionsByUser || {}) };
            delete nextMap[activeU];
            return {
              ...prev,
              activeSessionsByUser: nextMap,
              updatedAt: new Date().toISOString(),
            };
          });
        }
        try {
          localStorage.removeItem(SESSION_USER_KEY);
        } catch {
          // Ignorar
        }
        setSessionUser(null);
        setToastMsg('Sesión cerrada por 12 horas sin actividad');
        setTimeout(() => setToastMsg(''), 2400);
        return true;
      }
      return false;
    };

    if (expireSessionIfIdle()) return;

    let lastTouchWrite = 0;
    const touchActivity = () => {
      if (expireSessionIfIdle()) return;
      const nowMs = Date.now();
      if (nowMs - lastTouchWrite < 15000) return;
      lastTouchWrite = nowMs;
      const cur = getStoredSession();
      if (cur && typeof cur === 'object') {
        try {
          localStorage.setItem(
            SESSION_USER_KEY,
            JSON.stringify({ ...cur, lastActivityAt: new Date(nowMs).toISOString() })
          );
        } catch {
          // Ignorar
        }
      }
    };

    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'click'];
    events.forEach((ev) => window.addEventListener(ev, touchActivity, { passive: true }));
    const checkTimer = setInterval(expireSessionIfIdle, 30000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, touchActivity));
      clearInterval(checkTimer);
    };
  }, [sessionUser]);

  const renderMoney = (val) => (hideAmounts ? '••••••' : formatMoney(val));

  // Gestos de deslizamiento lateral
  const swipeStartX = useRef(null);
  const swipeStartY = useRef(null);
  const onTouchStart = (e) => {
    const t = e.touches[0];
    swipeStartX.current = t.clientX;
    swipeStartY.current = t.clientY;
  };
  const onTouchEnd = (e) => {
    if (swipeStartX.current === null || swipeStartY.current === null) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipeStartX.current;
    const dy = Math.abs(t.clientY - swipeStartY.current);
    const startX = swipeStartX.current;
    swipeStartX.current = null;
    swipeStartY.current = null;
    if (dy < 60) {
      if (!drawerOpen && dx > 75 && startX < 65) setDrawerOpen(true);
      else if (drawerOpen && dx < -70) setDrawerOpen(false);
    }
  };

  // --- Login con Usuario + PIN de 6 dígitos ---
  const handleSelectRoleMode = (role) => {
    setSelectedRoleMode(role);
    setLoginError('');
    try {
      localStorage.setItem(ROLE_PREF_KEY, role);
    } catch {
      // Ignorar
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');
    const cleanUser = sanitizeUsernameInput(loginUsername);
    const cleanPin = sanitizeSixDigitPin(loginPin);

    if (!cleanUser) {
      setLoginError('Escribe tu usuario.');
      return;
    }
    if (cleanPin.length !== 6) {
      setLoginError('El PIN debe tener exactamente 6 dígitos numéricos.');
      return;
    }

    setLoginSubmitting(true);
    try {
      let latestLocal = data;
      try {
        const savedRaw = localStorage.getItem(STORAGE_KEY);
        if (savedRaw) {
          latestLocal = normalizeStoredData(JSON.parse(savedRaw));
          skipNextCloudPushRef.current = true;
          lastCloudUpdatedAtRef.current = latestLocal.updatedAt || new Date().toISOString();
          setData(latestLocal);
        }
      } catch {
        // Ignorar
      }

      let candidates =
        Array.isArray(latestLocal.appUsers) && latestLocal.appUsers.length > 0
          ? latestLocal.appUsers
          : INITIAL_APP_USERS;

      if (!cloudBlockedRef.current) {
        try {
          const { data: row, error } = await supabase
            .from(SYNC_TABLE)
            .select('id, data, updated_at')
            .eq('id', SYNC_ROW_ID)
            .maybeSingle();

          if (!error && row && row.data && typeof row.data === 'object') {
            const remoteNorm = normalizeStoredData(row.data);
            const remoteTs = new Date(remoteNorm.updatedAt || row.updated_at || 0).getTime();
            const localTs = new Date(latestLocal.updatedAt || 0).getTime();
            if (remoteTs >= localTs) {
              if (Array.isArray(remoteNorm.appUsers) && remoteNorm.appUsers.length > 0) {
                candidates = remoteNorm.appUsers;
              }
              skipNextCloudPushRef.current = true;
              lastCloudUpdatedAtRef.current =
                remoteNorm.updatedAt || row.updated_at || new Date().toISOString();
              setData(remoteNorm);
            }
            setSyncStatus('synced');
          } else if (error && (error.status === 401 || String(error.message || '').toLowerCase().includes('unauthorized'))) {
            cloudBlockedRef.current = true;
            setSyncStatus('synced');
          }
        } catch {
          // Mantener datos locales
        }
      }

      const matched = candidates.find(
        (u) =>
          u.active !== false &&
          sanitizeUsernameInput(u.username) === cleanUser &&
          sanitizeSixDigitPin(u.pin) === cleanPin
      );

      if (matched) {
        const activeSessions =
          (dataRef.current.activeSessionsByUser && typeof dataRef.current.activeSessionsByUser === 'object')
            ? dataRef.current.activeSessionsByUser
            : {};
        const existingLock = activeSessions[cleanUser];
        const lockAgeMs = existingLock?.loggedAt
          ? Date.now() - new Date(existingLock.loggedAt).getTime()
          : Infinity;
        const isLockedOnAnotherDevice =
          existingLock &&
          existingLock.deviceId &&
          existingLock.deviceId !== deviceIdRef.current &&
          Number.isFinite(lockAgeMs) &&
          lockAgeMs >= 0 &&
          lockAgeMs < 12 * 60 * 60 * 1000;

        if (isLockedOnAnotherDevice) {
          setLoginError(
            `El perfil @${cleanUser} ya está abierto en otro dispositivo. Entra con otro perfil (ej: barbero2 o admin2) o cierra sesión allá primero.`
          );
          return;
        }
      }

      if (!matched) {
        setLoginError('Usuario o PIN de 6 dígitos incorrecto (o usuario inactivo).');
        return;
      }

      const matchedRole = matched.role === 'trabajador' ? 'trabajador' : 'dueno';
      if (matchedRole !== selectedRoleMode) {
        setLoginError(
          selectedRoleMode === 'dueno'
            ? 'Este usuario es de perfil Barbero. Cambia a "Barbero" para entrar.'
            : 'Este usuario es de perfil Administrador. Cambia a "Administrador" para entrar.'
        );
        return;
      }

      const resolvedRole = matchedRole;
      setSelectedRoleMode(resolvedRole);
      try {
        localStorage.setItem(ROLE_PREF_KEY, resolvedRole);
      } catch {
        // Ignorar
      }

      const nowIsoAct = new Date().toISOString();
      const sessionObj = {
        id: matched.id,
        username: matched.username,
        displayName: matched.displayName || matched.username,
        role: resolvedRole,
        loggedAt: nowIsoAct,
        lastActivityAt: nowIsoAct,
      };

      try {
        localStorage.setItem(SESSION_USER_KEY, JSON.stringify(sessionObj));
      } catch {
        // Ignorar
      }

      setData((prev) => ({
        ...prev,
        activeSessionsByUser: {
          ...(prev.activeSessionsByUser || {}),
          [cleanUser]: {
            deviceId: deviceIdRef.current,
            loggedAt: new Date().toISOString(),
          },
        },
        updatedAt: new Date().toISOString(),
      }));
      setSessionUser(sessionObj);
      setLoginPin('');
      setActiveTab('inicio');
      triggerActionAnim(
        'login',
        'Sesión abierta',
        getActorLabel(sessionObj, resolvedRole),
        '¡Listo!'
      );
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleLogout = async () => {
    const activeU = sanitizeUsernameInput(sessionUser?.username);
    setDrawerOpen(false);
    const nextStamp = new Date().toISOString();
    const updatedData = {
      ...dataRef.current,
      activeSessionsByUser: (() => {
        const nextMap = { ...(dataRef.current.activeSessionsByUser || {}) };
        if (activeU) delete nextMap[activeU];
        return nextMap;
      })(),
      updatedAt: nextStamp,
    };
    lastCloudUpdatedAtRef.current = nextStamp;
    skipNextCloudPushRef.current = true;
    setData(updatedData);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedData));
      localStorage.removeItem(SESSION_USER_KEY);
    } catch {
      // Ignorar
    }
    if (activeU && !cloudBlockedRef.current) {
      try {
        await supabase.from(SYNC_TABLE).upsert({
          id: SYNC_ROW_ID,
          data: updatedData,
          updated_at: nextStamp,
        });
      } catch {
        // Ignorar
      }
    }
    const closingLabel = getActorLabel(sessionUser, selectedRoleMode);
    triggerActionAnim('logout', 'Sesión cerrada', closingLabel, 'Hasta pronto');
    setTimeout(() => {
      setSessionUser(null);
    }, 420);
  };

  // --- Barberos, Administradores (50/50) y Porcentajes ---
  const barberUsers = useMemo(
    () => (data.appUsers || []).filter((u) => u.role === 'trabajador' && u.active !== false),
    [data.appUsers]
  );

  const adminUsers = useMemo(
    () => (data.appUsers || []).filter((u) => u.role === 'dueno' && u.active !== false),
    [data.appUsers]
  );

  const getBarberPctByUsername = useCallback(
    (username) => {
      const cleanU = sanitizeUsernameInput(username);
      const found = (data.appUsers || []).find(
        (u) => sanitizeUsernameInput(u.username) === cleanU
      );
      if (!found || found.role !== 'trabajador') return 0;
      return found.commissionPct !== undefined ? sanitizePctInput(found.commissionPct) : 50;
    },
    [data.appUsers]
  );

  const handleUpdateBarberPct = (userId, rawPct) => {
    if (!isOwner) return;
    const pct = sanitizePctInput(rawPct);
    setData((prev) => ({
      ...prev,
      appUsers: (prev.appUsers || []).map((u) =>
        u.id === userId ? { ...u, commissionPct: pct } : u
      ),
    }));
  };

  // Ciclo semanal configurable (ej: todos los lunes)
  const weeklyCycleInfo = useMemo(() => {
    const now = new Date();
    const payDay = Number.isInteger(data.weeklyPayDay) ? data.weeklyPayDay : 1;
    const cycleStart = getWeekCycleStart(now, payDay);
    const cycleEnd = new Date(cycleStart.getFullYear(), cycleStart.getMonth(), cycleStart.getDate() + 6);
    const cycleKey = getLocalDayKey(cycleStart);
    const fmt = (d) =>
      d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
    return {
      payDay,
      payDayName: WEEKDAY_NAMES[payDay] || 'Lunes',
      cycleKey,
      cycleStartMs: cycleStart.getTime(),
      label: `Semana (${WEEKDAY_NAMES[payDay]}): ${fmt(cycleStart)} al ${fmt(cycleEnd)}`,
    };
  }, [data.weeklyPayDay, currentDayKey]);

  const handleToggleBarberWeeklyPaid = (barberUsername) => {
    if (!isOwner) return;
    const cleanU = sanitizeUsernameInput(barberUsername);
    const cKey = weeklyCycleInfo.cycleKey;
    const currentlyPaid = Boolean(data.weeklyPaidByCycle?.[cKey]?.[cleanU]);

    setData((prev) => {
      const prevMap = prev.weeklyPaidByCycle?.[cKey] || {};
      return {
        ...prev,
        weeklyPaidByCycle: {
          ...(prev.weeklyPaidByCycle || {}),
          [cKey]: {
            ...prevMap,
            [cleanU]: !currentlyPaid,
          },
        },
      };
    });

    const barberObj = (data.appUsers || []).find(
      (u) => sanitizeUsernameInput(u.username) === cleanU
    );
    const barberLabel = barberObj?.displayName || `@${cleanU}`;
    const pct = sanitizePctInput(barberObj?.commissionPct ?? 50);
    let weekGen = 0;
    data.services.forEach((s) => {
      const sUser = sanitizeUsernameInput(s.barberUsername || s.createdByUsername);
      if (sUser !== cleanU) return;
      const t = new Date(s.createdAt || 0).getTime();
      if (!Number.isNaN(t) && t >= weeklyCycleInfo.cycleStartMs) {
        weekGen += Number(s.price) || 0;
      }
    });
    const weekPay = Math.round((weekGen * pct) / 100);

    if (!currentlyPaid) {
      triggerActionAnim('payout', 'Pago semanal entregado', barberLabel, formatMoney(weekPay));
    } else {
      showToast(`Pago semanal de ${barberLabel} marcado como pendiente`);
    }
  };

  // --- Administración de Usuarios y Contraseñas ---
  const handleAddUser = (e) => {
    e.preventDefault();
    if (!isOwner) return;
    const cleanU = sanitizeUsernameInput(newUserUsername);
    const cleanPin = sanitizeSixDigitPin(newUserPin);
    const cleanName = newUserDisplayName.trim() || cleanU;

    if (!cleanU || cleanU.length < 2) {
      showToast('Escribe un usuario válido (mínimo 2 caracteres)');
      return;
    }
    if (cleanPin.length !== 6) {
      showToast('El PIN debe tener exactamente 6 dígitos');
      return;
    }
    const existing = data.appUsers || [];
    if (existing.some((u) => sanitizeUsernameInput(u.username) === cleanU)) {
      showToast('Ese usuario ya existe');
      return;
    }

    const created = {
      id: `usr-${Date.now()}`,
      username: cleanU,
      displayName: cleanName,
      pin: cleanPin,
      role: newUserRole === 'dueno' ? 'dueno' : 'trabajador',
      commissionPct: newUserRole === 'trabajador' ? 50 : 0,
      ownerSplitPct: newUserRole === 'dueno' ? 50 : 0,
      active: true,
      createdAt: new Date().toISOString(),
    };

    setData((prev) => ({
      ...prev,
      appUsers: [...(prev.appUsers || []), created],
    }));
    setNewUserUsername('');
    setNewUserDisplayName('');
    setNewUserPin('');
    setNewUserRole('trabajador');
    showToast(`Usuario @${created.username} creado`);
  };

  const handleSaveUserPin = (userId) => {
    if (!isOwner) return;
    const cleanPin = sanitizeSixDigitPin(editingPinValue);
    if (cleanPin.length !== 6) {
      showToast('El PIN debe tener 6 números');
      return;
    }
    setData((prev) => ({
      ...prev,
      appUsers: (prev.appUsers || []).map((u) =>
        u.id === userId ? { ...u, pin: cleanPin } : u
      ),
    }));
    setEditingPinUserId(null);
    setEditingPinValue('');
    showToast('Contraseña / PIN actualizado');
  };

  const handleToggleUserActive = (userId) => {
    if (!isOwner) return;
    const list = data.appUsers || [];
    const target = list.find((u) => u.id === userId);
    if (!target) return;
    const activeAdmins = list.filter((u) => u.role === 'dueno' && u.active !== false);
    if (target.role === 'dueno' && target.active !== false && activeAdmins.length <= 1) {
      showToast('Debe quedar al menos un Administrador activo');
      return;
    }
    setData((prev) => ({
      ...prev,
      appUsers: (prev.appUsers || []).map((u) =>
        u.id === userId ? { ...u, active: u.active === false ? true : false } : u
      ),
    }));
  };

  const handleRequestDeleteUser = (userId) => {
    if (!isOwner) return;
    const list = data.appUsers || [];
    const target = list.find((u) => u.id === userId);
    if (!target) return;

    const currentU = sanitizeUsernameInput(sessionUser?.username);
    const targetU = sanitizeUsernameInput(target.username);
    if (currentU && targetU && currentU === targetU) {
      showToast('No puedes eliminar tu propio usuario mientras estás conectado; cierra sesión primero.');
      return;
    }

    const activeAdmins = list.filter((u) => u.role === 'dueno' && u.active !== false);
    if (target.role === 'dueno' && activeAdmins.length <= 1) {
      showToast('No puedes eliminar el único Administrador');
      return;
    }

    setUserToDelete(target);
  };

  const confirmDeleteUser = () => {
    if (!isOwner || !userToDelete) return;
    const targetId = userToDelete.id;
    const targetLabel = `@${userToDelete.username}`;
    setUserToDelete(null);
    setData((prev) => ({
      ...prev,
      appUsers: (prev.appUsers || []).filter((u) => u.id !== targetId),
      updatedAt: new Date().toISOString(),
    }));
    showToast(`Usuario ${targetLabel} eliminado`);
  };

  // --- Registro / Edición de Corte ---
  const openNewServiceModal = () => {
    const defaultBarber = isOwner
      ? barberUsers[0]?.username || sessionUser?.username || 'barbero1'
      : sessionUser?.username || 'barbero1';
    const basePreset = (data.servicePresets && data.servicePresets[0]) || 'Corte Normal';
    const basePrice = getPresetPrice(basePreset, data.servicePresetPrices);
    setEditingServiceId(null);
    setSvcBarberUsername(defaultBarber);
    const firstPm = (data.paymentMethods && data.paymentMethods[0]) || 'Efectivo';
    setSvcName(basePreset);
    setSvcClientName('');
    setSvcPaymentMethod(firstPm);
    setSvcPriceInput(basePrice > 0 ? basePrice.toLocaleString('es-CO') : '');
    setSvcError('');
    setShowClientPickerDropdown(false);
    setShowServiceModal(true);
  };

  const openEditServiceModal = (svc) => {
    const basePrice = Number(svc.price) || Number(data.defaultCutPrice) || 20000;
    setEditingServiceId(svc.id);
    setSvcBarberUsername(svc.barberUsername || sessionUser?.username || 'barbero1');
    setSvcName(svc.serviceName || '');
    setSvcClientName(svc.clientName || '');
    setSvcPaymentMethod(svc.paymentMethod || 'Efectivo');
    setSvcPriceInput(basePrice.toLocaleString('es-CO'));
    setSvcError('');
    setShowServiceModal(true);
  };

  const handleSaveService = (e) => {
    e.preventDefault();
    setSvcError('');

    const cleanService = svcName.trim();
    const chosenPaymentMethod = (svcPaymentMethod || 'Efectivo').trim();
    const cleanClient = svcClientName.trim();
    if (!cleanService) {
      setSvcError('Escribe o elige el corte.');
      return;
    }
    if (chosenPaymentMethod.toLowerCase() === 'fiado' && !cleanClient) {
      setSvcError('Cuando el corte es fiado debes indicar de qué cliente es.');
      return;
    }

    const parsedPrice = parseMoneyInput(svcPriceInput);
    const presetFallback = getPresetPrice(cleanService, data.servicePresetPrices);
    const amount = parsedPrice > 0 ? parsedPrice : presetFallback;
    if (!amount || amount <= 0) {
      setSvcError('Escribe el valor del corte o configúralo en Cortes rápidos.');
      return;
    }

    const chosenBarberUser = isOwner
      ? sanitizeUsernameInput(svcBarberUsername) || sessionUser?.username || 'barbero1'
      : sanitizeUsernameInput(sessionUser?.username) || 'barbero1';

    const barberProfile = (data.appUsers || []).find(
      (u) => sanitizeUsernameInput(u.username) === chosenBarberUser
    );
    const barberDisplay =
      barberProfile?.displayName || barberProfile?.username || chosenBarberUser;
    const pctApplied =
      barberProfile?.role === 'trabajador'
        ? sanitizePctInput(barberProfile.commissionPct ?? 50)
        : 0;
    const barberShare = Math.round((amount * pctApplied) / 100);
    const shopShare = Math.max(0, amount - barberShare);

    if (editingServiceId) {
      const target = data.services.find((s) => s.id === editingServiceId);
      if (!target || !canModifyRecord(target)) return;

      setData((prev) => ({
        ...prev,
        services: prev.services.map((s) =>
          s.id === editingServiceId
            ? {
                ...s,
                barberUsername: chosenBarberUser,
                barberName: barberDisplay,
                barberPct: pctApplied,
                barberShare,
                shopShare,
                serviceName: cleanService,
                paymentMethod: chosenPaymentMethod,
                price: amount,
                clientName: cleanClient,
                updatedBy: actorLabel,
              }
            : s
        ),
        updatedAt: new Date().toISOString(),
      }));
      triggerActionAnim('edit', 'Corte actualizado', cleanService, formatMoney(amount));
    } else {
      const ticket = data.nextTicketNumber || 101;
      const newSvc = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ticketNumber: ticket,
        barberUsername: chosenBarberUser,
        barberName: barberDisplay,
        barberPct: pctApplied,
        barberShare,
        shopShare,
        serviceName: cleanService,
        paymentMethod: chosenPaymentMethod,
        price: amount,
        clientName: cleanClient,
        createdAt: new Date().toISOString(),
        createdBy: actorLabel,
        createdByUsername: sanitizeUsernameInput(sessionUser?.username),
      };

      setShowServiceModal(false);
      triggerActionAnim('cut', `Corte #${ticket} registrado`, cleanService, `+${formatMoney(amount)}`);
      setData((prev) => {
        const existingClients = Array.isArray(prev.savedClients) ? prev.savedClients : [];
        const hasClient =
          cleanClient &&
          existingClients.some((c) => c.trim().toLowerCase() === cleanClient.toLowerCase());
        return {
          ...prev,
          nextTicketNumber: ticket + 1,
          services: [newSvc, ...prev.services],
          savedClients: cleanClient && !hasClient ? [...existingClients, cleanClient] : existingClients,
          updatedAt: new Date().toISOString(),
        };
      });
      return;
    }

    setShowServiceModal(false);
  };

  const confirmDeleteService = () => {
    if (!serviceToDelete || !canModifyRecord(serviceToDelete)) return;
    setData((prev) => ({
      ...prev,
      services: prev.services.filter((s) => s.id !== serviceToDelete.id),
      updatedAt: new Date().toISOString(),
    }));
    if (selectedServiceDetail?.id === serviceToDelete.id) setSelectedServiceDetail(null);
    const deletedSvc = serviceToDelete;
    setServiceToDelete(null);
    triggerActionAnim('delete', `Corte #${deletedSvc.ticketNumber} eliminado`, deletedSvc.serviceName, `-${formatMoney(deletedSvc.price)}`);
  };

  // --- Registro de Gastos (solo Administrador) ---
  const openNewExpenseModal = () => {
    if (!isOwner) return;
    setEditingExpenseId(null);
    setExpType((data.expenseTypes && data.expenseTypes[0]) || 'Otros gastos');
    setExpAmount('');
    setExpDesc('');
    setExpError('');
    setShowExpenseModal(true);
  };

  const openEditExpenseModal = (exp) => {
    if (!isOwner || !exp) return;
    setEditingExpenseId(exp.id);
    setExpType(exp.type || 'Otros gastos');
    setExpAmount(Number(exp.amount || 0).toLocaleString('es-CO'));
    setExpDesc(exp.description || '');
    setExpError('');
    setShowExpenseModal(true);
  };

  const handleAddExpense = (e) => {
    e.preventDefault();
    if (!isOwner) return;
    setExpError('');

    const chosenType = (expType || data.expenseTypes?.[0] || 'Otros gastos').trim();
    const amount = parseMoneyInput(expAmount);

    if (!amount || amount <= 0) {
      setExpError('Escribe el valor del gasto.');
      return;
    }

    if (editingExpenseId) {
      setData((prev) => ({
        ...prev,
        expenses: prev.expenses.map((item) =>
          item.id === editingExpenseId
            ? {
                ...item,
                type: chosenType,
                amount,
                description: expDesc.trim(),
                updatedBy: actorLabel,
              }
            : item
        ),
        updatedAt: new Date().toISOString(),
      }));
      setEditingExpenseId(null);
      setExpAmount('');
      setExpDesc('');
      setShowExpenseModal(false);
      triggerActionAnim('edit', 'Gasto actualizado', chosenType, `-${formatMoney(amount)}`);
      return;
    }

    const newExp = {
      id: `${Date.now()}-exp`,
      type: chosenType,
      amount,
      description: expDesc.trim(),
      createdAt: new Date().toISOString(),
      createdBy: actorLabel,
      createdByUsername: sanitizeUsernameInput(sessionUser?.username),
    };

    setData((prev) => ({
      ...prev,
      expenses: [newExp, ...prev.expenses],
      updatedAt: new Date().toISOString(),
    }));
    setExpAmount('');
    setExpDesc('');
    setShowExpenseModal(false);
    triggerActionAnim('expense', 'Gasto registrado', chosenType, `-${formatMoney(amount)}`);
  };

  const confirmDeleteExpense = () => {
    if (!isOwner || !expenseToDelete) return;
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== expenseToDelete.id),
      updatedAt: new Date().toISOString(),
    }));
    const deletedExp = expenseToDelete;
    setExpenseToDelete(null);
    triggerActionAnim('delete', 'Gasto eliminado', deletedExp.type, `-${formatMoney(deletedExp.amount)}`);
  };

  const sevenDaysCutoffMs = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return startOfToday - 6 * 24 * 60 * 60 * 1000;
  }, [currentDayKey]);

  const thirtyDaysCutoffMs = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return startOfToday - 29 * 24 * 60 * 60 * 1000;
  }, [currentDayKey]);

  // Cortes visibles:
  // - Administrador: cortes de los ÚLTIMOS 30 DÍAS
  // - Barbero: solo sus propios cortes de los últimos 7 días
  const visibleServices = useMemo(() => {
    const sorted = [...data.services].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
    if (isOwner) {
      return sorted.filter((s) => {
        const t = new Date(s.createdAt || 0).getTime();
        return !Number.isNaN(t) && t >= thirtyDaysCutoffMs;
      });
    }
    const myUser = sanitizeUsernameInput(sessionUser?.username);
    return sorted.filter((s) => {
      const belongsToMe =
        sanitizeUsernameInput(s.barberUsername) === myUser ||
        sanitizeUsernameInput(s.createdByUsername) === myUser;
      if (!belongsToMe) return false;
      const t = new Date(s.createdAt || 0).getTime();
      return !Number.isNaN(t) && t >= sevenDaysCutoffMs;
    });
  }, [data.services, isOwner, sessionUser, sevenDaysCutoffMs, thirtyDaysCutoffMs]);

  const todayServices = useMemo(
    () =>
      visibleServices.filter(
        (s) => s.createdAt && getLocalDayKey(new Date(s.createdAt)) === currentDayKey
      ),
    [visibleServices, currentDayKey]
  );

  // Lista única y ordenada alfabéticamente (A-Z) de clientes registrados
  const allRegisteredClients = useMemo(() => {
    const map = new Map();
    (data.savedClients || []).forEach((rawName) => {
      const clean = String(rawName || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    });
    (data.services || []).forEach((s) => {
      const clean = String(s.clientName || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'es'));
  }, [data.savedClients, data.services]);

  // --- Métricas ---
  const summaryMetrics = useMemo(() => {
    let todayTotal = 0;
    let weekOrWindowTotal = 0;
    let todayCount = 0;
    let fiadoTotal = 0;
    let fiadoCount = 0;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const heroDays = Number(data.heroTotalDays);
    const hasWindow = Number.isFinite(heroDays) && heroDays > 0;
    const windowStartMs = hasWindow ? startOfToday - (heroDays - 1) * 24 * 60 * 60 * 1000 : 0;

    if (isOwner) {
      data.services.forEach((svc) => {
        const isFiado = String(svc.paymentMethod || '').trim().toLowerCase() === 'fiado';
        const val = Number(svc.price) || 0;
        if (isFiado) {
          fiadoTotal += val;
          fiadoCount += 1;
          return;
        }
        const t = new Date(svc.createdAt || 0).getTime();
        if (svc.createdAt && getLocalDayKey(new Date(svc.createdAt)) === currentDayKey) {
          todayTotal += val;
          todayCount += 1;
        }
        if (!hasWindow || (!Number.isNaN(t) && t >= windowStartMs)) {
          weekOrWindowTotal += val;
        }
      });
    } else {
      const myUser = sanitizeUsernameInput(sessionUser?.username);
      data.services.forEach((svc) => {
        const belongsToMe =
          sanitizeUsernameInput(svc.barberUsername) === myUser ||
          sanitizeUsernameInput(svc.createdByUsername) === myUser;
        if (!belongsToMe) return;
        const isFiado = String(svc.paymentMethod || '').trim().toLowerCase() === 'fiado';
        const val = Number(svc.price) || 0;
        if (isFiado) {
          fiadoTotal += val;
          fiadoCount += 1;
        }
      });

      visibleServices.forEach((svc) => {
        const isFiado = String(svc.paymentMethod || '').trim().toLowerCase() === 'fiado';
        const val = Number(svc.price) || 0;
        if (!isFiado) {
          weekOrWindowTotal += val;
        }
        if (svc.createdAt && getLocalDayKey(new Date(svc.createdAt)) === currentDayKey) {
          if (!isFiado) todayTotal += val;
          todayCount += 1;
        }
      });
    }

    const myPct = !isOwner ? getBarberPctByUsername(sessionUser?.username) : 0;
    const myLast7Earned = !isOwner ? Math.round((weekOrWindowTotal * myPct) / 100) : 0;

    let monthTotal = 0;
    let monthCuts = 0;
    const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const myUserCheck = sanitizeUsernameInput(sessionUser?.username);

    data.services.forEach((svc) => {
      if (!isOwner) {
        const belongs =
          sanitizeUsernameInput(svc.barberUsername) === myUserCheck ||
          sanitizeUsernameInput(svc.createdByUsername) === myUserCheck;
        if (!belongs) return;
      }
      if (!svc.createdAt) return;
      const dt = new Date(svc.createdAt);
      if (Number.isNaN(dt.getTime())) return;
      const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (ym === curYm) {
        monthCuts += 1;
        if (String(svc.paymentMethod || '').trim().toLowerCase() !== 'fiado') {
          monthTotal += Number(svc.price) || 0;
        }
      }
    });

    const myTodayEarned = !isOwner ? Math.round((todayTotal * myPct) / 100) : 0;
    const myMonthEarned = !isOwner ? Math.round((monthTotal * myPct) / 100) : 0;

    return {
      todayTotal,
      allTotal: weekOrWindowTotal,
      todayCount,
      allCount: visibleServices.length,
      fiadoTotal,
      fiadoCount,
      myPct,
      myLast7Earned,
      monthTotal,
      monthCuts,
      myTodayEarned,
      myMonthEarned,
    };
  }, [data.services, data.heroTotalDays, visibleServices, currentDayKey, isOwner, getBarberPctByUsername, sessionUser]);

  // --- Estadísticas avanzadas (Hoy, 7 días, 15 días/Quincena, Mes, Todo — en Administrador y Barbero) ---
  const periodStats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfFortnight = startOfToday - 14 * 24 * 60 * 60 * 1000;
    const startOfQuarter = startOfToday - 89 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const activeStatsPeriod = statsPeriod;
    const inPeriod = (isoStr) => {
      if (activeStatsPeriod === 'todo') return true;
      if (!isoStr) return false;
      const dt = new Date(isoStr);
      const t = dt.getTime();
      if (Number.isNaN(t)) return false;
      if (activeStatsPeriod === 'hoy') return getLocalDayKey(dt) === currentDayKey;
      if (activeStatsPeriod === 'semana') return t >= startOfWeek;
      if (activeStatsPeriod === 'quincena') return t >= startOfFortnight;
      if (activeStatsPeriod === 'trimestre') return t >= startOfQuarter;
      if (selectedStatsMonth) {
        const mKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        return mKey === selectedStatsMonth;
      }
      return t >= startOfMonth;
    };

    const rawSvcPool = isOwner
      ? data.services
      : data.services.filter((s) => {
          const myUser = sanitizeUsernameInput(sessionUser?.username);
          return (
            sanitizeUsernameInput(s.barberUsername) === myUser ||
            sanitizeUsernameInput(s.createdByUsername) === myUser
          );
        });

    const sourceServices = rawSvcPool.filter((s) => inPeriod(s.createdAt));
    const periodExpenses = isOwner
      ? data.expenses.filter((e) => inPeriod(e.createdAt))
      : [];

    let grossIncome = 0;
    let totalBarberPayout = 0;
    let totalShopShare = 0;
    const barberMap = {};

    sourceServices.forEach((s) => {
      if (String(s.paymentMethod || '').trim().toLowerCase() === 'fiado') return;
      const price = Number(s.price) || 0;
      const bUser = sanitizeUsernameInput(s.barberUsername || s.createdByUsername || 'barbero');
      const bName = s.barberName || bUser || 'Barbero';
      const pct =
        s.barberPct !== undefined ? sanitizePctInput(s.barberPct) : getBarberPctByUsername(bUser);
      const bShare =
        s.barberShare !== undefined ? Number(s.barberShare) : Math.round((price * pct) / 100);
      const sShare =
        s.shopShare !== undefined ? Number(s.shopShare) : Math.max(0, price - bShare);

      grossIncome += price;
      totalBarberPayout += bShare;
      totalShopShare += sShare;

      if (!barberMap[bUser]) {
        barberMap[bUser] = {
          username: bUser,
          name: bName,
          pct,
          cutsCount: 0,
          generated: 0,
          barberEarned: 0,
          shopEarned: 0,
        };
      }
      barberMap[bUser].cutsCount += 1;
      barberMap[bUser].generated += price;
      barberMap[bUser].barberEarned += bShare;
      barberMap[bUser].shopEarned += sShare;
      barberMap[bUser].pct = pct;
    });

    if (isOwner) {
      barberUsers.forEach((bu) => {
        const uKey = sanitizeUsernameInput(bu.username);
        if (!barberMap[uKey]) {
          barberMap[uKey] = {
            username: uKey,
            name: bu.displayName || bu.username,
            pct: sanitizePctInput(bu.commissionPct ?? 50),
            cutsCount: 0,
            generated: 0,
            barberEarned: 0,
            shopEarned: 0,
          };
        }
      });
    }

    // Cálculo semanal específico por barbero según el día de cobro configurado (ej: lunes)
    const weeklyPayoutRows = barberUsers.map((bu) => {
      const uKey = sanitizeUsernameInput(bu.username);
      const pct = sanitizePctInput(bu.commissionPct ?? 50);
      let weekGen = 0;
      let weekCuts = 0;
      data.services.forEach((s) => {
        const sUser = sanitizeUsernameInput(s.barberUsername || s.createdByUsername);
        if (sUser !== uKey) return;
        const t = new Date(s.createdAt || 0).getTime();
        if (!Number.isNaN(t) && t >= weeklyCycleInfo.cycleStartMs) {
          weekGen += Number(s.price) || 0;
          weekCuts += 1;
        }
      });
      const weekPay = Math.round((weekGen * pct) / 100);
      const isPaid = Boolean(data.weeklyPaidByCycle?.[weeklyCycleInfo.cycleKey]?.[uKey]);
      return {
        username: uKey,
        name: bu.displayName || bu.username,
        pct,
        weekCuts,
        weekGen,
        weekPay,
        isPaid,
      };
    });

    let totalExpenses = 0;
    const expenseByType = {};
    periodExpenses.forEach((exp) => {
      const amt = Number(exp.amount) || 0;
      const tp = (exp.type || 'Otros gastos').trim();
      totalExpenses += amt;
      expenseByType[tp] = (expenseByType[tp] || 0) + amt;
    });

    const expenseBreakdown = Object.entries(expenseByType).sort((a, b) => b[1] - a[1]);
    const barberRows = Object.values(barberMap).sort((a, b) => b.generated - a.generated);
    const netBalance = totalShopShare - totalExpenses;

    const activeAdmins =
      adminUsers.length > 0
        ? adminUsers
        : INITIAL_APP_USERS.filter((u) => u.role === 'dueno');
    const splitPctEach =
      activeAdmins.length === 2
        ? 50
        : activeAdmins.length > 0
        ? Math.round((100 / activeAdmins.length) * 10) / 10
        : 50;

    const ownerShares = activeAdmins.slice(0, 2).map((adm, idx) => {
      const shareRatio = idx === 0 ? 0.5 : 1 - 0.5;
      return {
        id: adm.id,
        username: adm.username,
        name: adm.displayName || adm.username,
        pct: splitPctEach,
        amount: Math.round(netBalance * shareRatio),
      };
    });

    const effectiveChartMode = isOwner ? chartPeriod : 'semana';
    const targetChartMonthIdx = getMonthIndexFromYM(selectedChartMonth, now.getMonth());
    const inChartPeriod = (isoStr) => {
      if (effectiveChartMode === 'todo') return true;
      if (!isoStr) return false;
      const dt = new Date(isoStr);
      const t = dt.getTime();
      if (Number.isNaN(t)) return false;
      if (effectiveChartMode === 'hoy') return getLocalDayKey(dt) === currentDayKey;
      if (effectiveChartMode === 'semana') return t >= startOfWeek;
      if (effectiveChartMode === 'quincena') return t >= startOfFortnight;
      return dt.getFullYear() === 2026 && dt.getMonth() === targetChartMonthIdx;
    };

    const chartBars = [];
    if (effectiveChartMode === 'hoy') {
      let dInc = 0;
      let dExp = 0;
      rawSvcPool.forEach((s) => {
        if (String(s.paymentMethod || '').trim().toLowerCase() === 'fiado') return;
        if (s.createdAt && getLocalDayKey(new Date(s.createdAt)) === currentDayKey) {
          dInc += Number(s.price) || 0;
        }
      });
      if (isOwner) {
        data.expenses.forEach((e) => {
          if (e.createdAt && getLocalDayKey(new Date(e.createdAt)) === currentDayKey) {
            dExp += Number(e.amount) || 0;
          }
        });
      }
      chartBars.push({
        key: currentDayKey,
        label: 'Hoy',
        income: dInc,
        expense: dExp,
        maxVal: Math.max(dInc, dExp),
      });
    } else if (effectiveChartMode === 'semana' || effectiveChartMode === 'quincena') {
      const spanDays = effectiveChartMode === 'quincena' ? 15 : 7;
      for (let i = spanDays - 1; i >= 0; i -= 1) {
        const dObj = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const dKey = getLocalDayKey(dObj);
        let dayIncome = 0;
        let dayExp = 0;
        rawSvcPool.forEach((s) => {
          if (String(s.paymentMethod || '').trim().toLowerCase() === 'fiado') return;
          if (s.createdAt && getLocalDayKey(new Date(s.createdAt)) === dKey) {
            dayIncome += Number(s.price) || 0;
          }
        });
        if (isOwner) {
          data.expenses.forEach((e) => {
            if (e.createdAt && getLocalDayKey(new Date(e.createdAt)) === dKey) {
              dayExp += Number(e.amount) || 0;
            }
          });
        }
        chartBars.push({
          key: dKey,
          label: dObj.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }),
          income: dayIncome,
          expense: dayExp,
          maxVal: Math.max(dayIncome, dayExp),
        });
      }
    } else if (effectiveChartMode === 'mes') {
      const mLabel = new Date(2026, targetChartMonthIdx, 1).toLocaleDateString('es-CO', { month: 'short' });
      let mInc = 0;
      let mExp = 0;
      rawSvcPool.forEach((s) => {
        if (!s.createdAt) return;
        const dt = new Date(s.createdAt);
        if (dt.getFullYear() === 2026 && dt.getMonth() === targetChartMonthIdx) {
          mInc += Number(s.price) || 0;
        }
      });
      if (isOwner) {
        data.expenses.forEach((e) => {
          if (!e.createdAt) return;
          const dt = new Date(e.createdAt);
          if (dt.getFullYear() === 2026 && dt.getMonth() === targetChartMonthIdx) {
            mExp += Number(e.amount) || 0;
          }
        });
      }
      chartBars.push({
        key: `2026-${targetChartMonthIdx + 1}`,
        label: mLabel,
        income: mInc,
        expense: mExp,
        maxVal: Math.max(mInc, mExp),
      });
    } else {
      for (let mIdx = 0; mIdx <= 11; mIdx += 1) {
        const mLabel = new Date(2026, mIdx, 1).toLocaleDateString('es-CO', { month: 'short' });
        let mInc = 0;
        let mExp = 0;
        rawSvcPool.forEach((s) => {
          if (!s.createdAt) return;
          const dt = new Date(s.createdAt);
          if (dt.getFullYear() === 2026 && dt.getMonth() === mIdx) {
            mInc += Number(s.price) || 0;
          }
        });
        if (isOwner) {
          data.expenses.forEach((e) => {
            if (!e.createdAt) return;
            const dt = new Date(e.createdAt);
            if (dt.getFullYear() === 2026 && dt.getMonth() === mIdx) {
              mExp += Number(e.amount) || 0;
            }
          });
        }
        if (mInc > 0 || mExp > 0) {
          chartBars.push({
            key: `2026-${mIdx + 1}`,
            label: mLabel,
            income: mInc,
            expense: mExp,
            maxVal: Math.max(mInc, mExp),
          });
        }
      }
      if (chartBars.length === 0) {
        chartBars.push({ key: 'empty', label: 'Sin datos', income: 0, expense: 0, maxVal: 0 });
      }
    }

    let chartTotalIncome = 0;
    let chartTotalExpense = 0;
    rawSvcPool.forEach((s) => {
      if (inChartPeriod(s.createdAt)) chartTotalIncome += Number(s.price) || 0;
    });
    if (isOwner) {
      data.expenses.forEach((e) => {
        if (inChartPeriod(e.createdAt)) chartTotalExpense += Number(e.amount) || 0;
      });
    }

    const maxChartScale = Math.max(1, ...chartBars.map((b) => b.maxVal));

    const fmtShort = (dObj) =>
      dObj.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
    let rangeLabel = `Hoy • ${fmtShort(now)}`;
    if (activeStatsPeriod === 'semana') {
      rangeLabel = `Últimos 7 días • ${fmtShort(new Date(startOfWeek))} al ${fmtShort(now)}`;
    } else if (activeStatsPeriod === 'quincena') {
      rangeLabel = `Últimos 15 días • ${fmtShort(new Date(startOfFortnight))} al ${fmtShort(now)}`;
    } else if (activeStatsPeriod === 'trimestre') {
      rangeLabel = `Últimos 3 meses • ${fmtShort(new Date(startOfQuarter))} al ${fmtShort(now)}`;
    } else if (activeStatsPeriod === 'mes') {
      if (selectedStatsMonth) {
        const [yr, mo] = selectedStatsMonth.split('-').map(Number);
        const mName = new Date(yr || now.getFullYear(), (mo || 1) - 1, 1).toLocaleDateString('es-CO', {
          month: 'long',
          year: 'numeric',
        });
        rangeLabel = `Mes: ${mName.charAt(0).toUpperCase() + mName.slice(1)}`;
      } else {
        rangeLabel = `Mes actual • ${fmtShort(new Date(now.getFullYear(), now.getMonth(), 1))} al ${fmtShort(now)}`;
      }
    } else if (activeStatsPeriod === 'todo') {
      const allDates = rawSvcPool
        .map((s) => new Date(s.createdAt || 0).getTime())
        .filter((t) => !Number.isNaN(t) && t > 0);
      if (allDates.length > 0) {
        const minD = new Date(Math.min(...allDates));
        const maxD = new Date(Math.max(...allDates));
        rangeLabel = `Todo • Del ${fmtShort(minD)} al ${fmtShort(maxD)}`;
      } else {
        rangeLabel = `Todo • Hasta ${fmtShort(now)}`;
      }
    }



    return {
      grossIncome,
      totalBarberPayout,
      totalShopShare,
      totalExpenses,
      netBalance,
      ownerShares,
      weeklyPayoutRows,
      cutsCount: sourceServices.length,
      barberRows,
      expenseBreakdown,
      chartBars,
      chartTotalIncome,
      chartTotalExpense,
      maxChartScale,
      rangeLabel,
    };
  }, [
    data.services,
    data.expenses,
    data.weeklyPaidByCycle,
    visibleServices,
    statsPeriod,
    chartPeriod,
    currentDayKey,
    getBarberPctByUsername,
    barberUsers,
    adminUsers,
    isOwner,
    sessionUser,
    weeklyCycleInfo,
    selectedStatsMonth,
    selectedChartMonth,
  ]);

  // --- Movimientos combinados (Cortes + Gastos) para el menú de tres rayitas del Administrador ---
  const allCombinedMovements = useMemo(() => {
    const svcItems = data.services.map((s) => ({
      id: `comb-svc-${s.id}`,
      kind: 'ingreso',
      title: `#${s.ticketNumber} • ${s.serviceName}`,
      subtitle: `${s.barberName || s.barberUsername}${s.clientName ? ` • ${s.clientName}` : ''}`,
      amount: Number(s.price) || 0,
      createdAt: s.createdAt,
    }));

    const expItems = data.expenses.map((e) => ({
      id: `comb-exp-${e.id}`,
      kind: 'gasto',
      title: e.type || 'Gasto',
      subtitle: e.description || 'Gasto de barbería',
      amount: Number(e.amount) || 0,
      createdAt: e.createdAt,
    }));

    return [...svcItems, ...expItems].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [data.services, data.expenses]);

  const filteredCombinedMovements = useMemo(() => {
    const q = combinedSearch.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = startOfToday - 29 * 24 * 60 * 60 * 1000;

    return allCombinedMovements.filter((m) => {
      if (combinedKindFilter !== 'todos' && m.kind !== combinedKindFilter) return false;
      if (combinedDateFilter !== 'todos') {
        const t = new Date(m.createdAt || 0).getTime();
        if (Number.isNaN(t)) return false;
        if (combinedDateFilter === 'hoy' && getLocalDayKey(new Date(m.createdAt)) !== currentDayKey) {
          return false;
        }
        if (combinedDateFilter === '7d' && t < sevenDaysAgo) return false;
        if (combinedDateFilter === '30d' && t < thirtyDaysAgo) return false;
      }
      if (!q) return true;
      return `${m.title || ''} ${m.subtitle || ''} ${m.kind}`.toLowerCase().includes(q);
    });
  }, [allCombinedMovements, combinedSearch, combinedKindFilter, combinedDateFilter, currentDayKey]);

  // --- Exportar PDF de Estadísticas (solo Administrador) ---
  const handleDownloadStatsPDF = async () => {
    if (!isOwner) return;
    const asc = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\x20-\x7E]/g, ' ')
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)');

    const ops = [];
    ops.push('0.05 0.06 0.08 rg 0 742 595 100 re f');
    ops.push(`1 1 1 rg BT /F2 20 Tf 38 796 Td (${asc((data.shopName || 'KANNER STILO').toUpperCase())}) Tj ET`);
    ops.push('0.82 0.85 0.9 rg BT /F2 10 Tf 38 776 Td (REPORTE DE ESTADISTICAS, BARBEROS, DUENOS Y GASTOS) Tj ET');
    ops.push(`0.72 0.76 0.82 rg BT /F1 8.5 Tf 38 760 Td (Periodo: ${asc(periodStats.rangeLabel)}) Tj ET`);
    ops.push(`0.65 0.7 0.76 rg BT /F1 7.8 Tf 38 748 Td (Generado: ${asc(formatDateTimeLabel(new Date().toISOString()))}) Tj ET`);

    let y = 716;
    ops.push('0.05 0.06 0.08 rg BT /F2 10.5 Tf 38 716 Td (RESUMEN FINANCIERO) Tj ET');
    y -= 17;

    const summaryLines = [
      ['Total generado por cortes:', formatMoney(periodStats.grossIncome)],
      ['Total a barberos (por %):', formatMoney(periodStats.totalBarberPayout)],
      ['Parte de la barberia:', formatMoney(periodStats.totalShopShare)],
      ['Total gastos registrados:', formatMoney(periodStats.totalExpenses)],
      ['Balance neto barberia:', formatMoney(periodStats.netBalance)],
      ['Cortes realizados:', `${periodStats.cutsCount}`],
    ];

    summaryLines.forEach(([k, v]) => {
      ops.push(`0.1 0.12 0.16 rg BT /F2 9 Tf 42 ${y} Td (${asc(k)}) Tj /F1 9 Tf 255 ${y} Td (${asc(v)}) Tj ET`);
      ops.push(`0.84 0.87 0.9 RG 0.5 w 38 ${y - 4} m 557 ${y - 4} l S`);
      y -= 16;
    });

    y -= 8;
    ops.push('0.05 0.06 0.08 rg BT /F2 10.5 Tf 38 ' + y + ' Td (REPARTO 50/50 ENTRE ADMINISTRADORES / DUENOS) Tj ET');
    y -= 15;
    periodStats.ownerShares.forEach((ow) => {
      ops.push(`0.12 0.14 0.18 rg BT /F2 8.8 Tf 42 ${y} Td (- ${asc(ow.name)} (${ow.pct}%):) Tj /F1 8.8 Tf 255 ${y} Td (${asc(formatMoney(ow.amount))}) Tj ET`);
      y -= 14;
    });

    y -= 8;
    ops.push(`0.05 0.06 0.08 rg BT /F2 10.5 Tf 38 ${y} Td (DESGLOSE POR BARBERO) Tj ET`);
    y -= 15;
    periodStats.barberRows.forEach((b) => {
      if (y < 90) return;
      const line = `${b.name}: ${b.cutsCount} cortes | Gen: ${formatMoney(b.generated)} | Pago: ${formatMoney(b.barberEarned)} | Local: ${formatMoney(b.shopEarned)}`;
      ops.push(`0.12 0.14 0.18 rg BT /F1 8 Tf 42 ${y} Td (${asc(line).slice(0, 96)}) Tj ET`);
      y -= 14;
    });

    y -= 8;
    ops.push(`0.05 0.06 0.08 rg BT /F2 10.5 Tf 38 ${y} Td (DESGLOSE DE GASTOS) Tj ET`);
    y -= 15;
    if (periodStats.expenseBreakdown.length === 0) {
      ops.push(`0.35 0.4 0.46 rg BT /F1 8.5 Tf 42 ${y} Td (Sin gastos registrados en este periodo.) Tj ET`);
      y -= 14;
    } else {
      periodStats.expenseBreakdown.forEach(([tp, amt]) => {
        if (y < 45) return;
        ops.push(`0.12 0.14 0.18 rg BT /F1 8.5 Tf 42 ${y} Td (- ${asc(tp)}) Tj /F2 8.5 Tf 430 ${y} Td (${asc(formatMoney(amt))}) Tj ET`);
        y -= 14;
      });
    }

    const streamData = ops.join('\n');
    const enc = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let cursor = 0;
    const pushS = (s) => {
      const b = enc.encode(s);
      chunks.push(b);
      cursor += b.length;
    };

    pushS('%PDF-1.4\n');
    offsets[1] = cursor;
    pushS('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offsets[2] = cursor;
    pushS('2 0 obj\n<< /Type /Pages /Kids [5 0 R] /Count 1 >>\nendobj\n');
    offsets[3] = cursor;
    pushS('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
    offsets[4] = cursor;
    pushS('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');
    offsets[5] = cursor;
    pushS('5 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>\nendobj\n');
    offsets[6] = cursor;
    pushS(`6 0 obj\n<< /Length ${streamData.length} >>\nstream\n${streamData}\nendstream\nendobj\n`);
    const xrefPos = cursor;
    pushS('xref\n0 7\n0000000000 65535 f \n');
    for (let i = 1; i < 7; i += 1) {
      pushS(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    pushS(`trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

    const outBytes = new Uint8Array(cursor);
    let pos = 0;
    chunks.forEach((c) => {
      outBytes.set(c, pos);
      pos += c.length;
    });

    const fileName = `KannerStilo-Estadisticas-${getStampFilePart(new Date())}.pdf`;
    const blob = new Blob([outBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('PDF de estadísticas generado');
  };

  // --- Respaldo JSON ---
  const handleExportBackup = () => {
    const nowIso = new Date().toISOString();
    const payload = { ...data, lastBackupAt: nowIso };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kanner-stilo-respaldo-${getStampFilePart(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setData((prev) => ({ ...prev, lastBackupAt: nowIso }));
    showToast('Respaldo JSON exportado');
  };

  const handleImportBackup = (e) => {
    if (!isOwner) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        setData((prev) => normalizeStoredData({ ...prev, ...parsed }));
        showToast('Respaldo restaurado y sincronizado');
      } catch {
        showToast('Archivo JSON no válido');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // --- Búsqueda y Filtros ---
  const homeTodayFilteredServices = useMemo(() => {
    const q = homeSearchQuery.trim().toLowerCase();
    if (!q) return todayServices;
    return todayServices.filter((s) =>
      `${s.serviceName || ''} ${s.barberName || ''} ${s.clientName || ''} #${s.ticketNumber || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [todayServices, homeSearchQuery]);

  const filteredMovements = useMemo(() => {
    const q = movSearch.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = startOfToday - 29 * 24 * 60 * 60 * 1000;

    return visibleServices.filter((s) => {
      if (isOwner && movBarberFilter !== 'todos') {
        if (sanitizeUsernameInput(s.barberUsername) !== sanitizeUsernameInput(movBarberFilter)) {
          return false;
        }
      }
      if (movClientFilter !== 'todos') {
        const cName = String(s.clientName || '').trim();
        if (movClientFilter === 'sin_cliente') {
          if (cName !== '') return false;
        } else if (cName.toLowerCase() !== movClientFilter.toLowerCase()) {
          return false;
        }
      }
      if (movPaymentFilter !== 'todos') {
        const pmVal = String(s.paymentMethod || 'Efectivo').trim().toLowerCase();
        if (pmVal !== movPaymentFilter.toLowerCase()) return false;
      }
      if (movDateFilter !== 'todos') {
        const t = new Date(s.createdAt || 0).getTime();
        if (Number.isNaN(t)) return false;
        if (movDateFilter === 'hoy' && getLocalDayKey(new Date(s.createdAt)) !== currentDayKey) {
          return false;
        }
        if (movDateFilter === '7d' && t < sevenDaysAgo) return false;
        if (movDateFilter === '30d' && t < thirtyDaysAgo) return false;
      }
      if (!q) return true;
      return `${s.serviceName || ''} ${s.barberName || ''} ${s.clientName || ''} ${s.paymentMethod || ''} #${s.ticketNumber || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [visibleServices, movSearch, movBarberFilter, movClientFilter, movPaymentFilter, movDateFilter, isOwner, currentDayKey]);

  const sortedAllExpenses = useMemo(
    () =>
      [...data.expenses].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      ),
    [data.expenses]
  );

  const filteredAllExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase();
    return sortedAllExpenses.filter((exp) => {
      if (expenseTypeFilter !== 'todos' && exp.type !== expenseTypeFilter) return false;
      if (!q) return true;
      return `${exp.type || ''} ${exp.description || ''}`.toLowerCase().includes(q);
    });
  }, [sortedAllExpenses, expenseSearch, expenseTypeFilter]);

  const heroTotalPeriodLabel = useMemo(() => {
    const d = Number(data.heroTotalDays);
    if (!Number.isFinite(d) || d <= 0) return 'Total generado (histórico)';
    if (d === 1) return 'Total generado (hoy)';
    return `Total generado (${d} días)`;
  }, [data.heroTotalDays]);

  // --- Pantalla de Inicio de Sesión ---
  if (!sessionUser) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          backgroundColor: theme.bg,
          color: theme.textPrimary,
          fontFamily: fontStack,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          boxSizing: 'border-box',
        }}
      >
        <form
          onSubmit={handleLoginSubmit}
          style={{
            width: '100%',
            maxWidth: '390px',
            background: theme.card,
            border: `1.5px solid ${theme.borderStrong}`,
            borderRadius: '24px',
            padding: '22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            boxShadow: theme.heroShadow,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
              <SilverEmblem size={46} radius="13px" theme={theme} />
              <div>
                <div style={{ fontSize: '18px', fontWeight: 900, letterSpacing: '-0.3px' }}>
                  {data.shopName || 'Kanner Stilo'}
                </div>
                <div style={{ fontSize: '11.5px', color: theme.silverText, fontWeight: 700 }}>
                  {data.subtitle} • {APP_VERSION}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setDeviceTheme((prev) =>
                  prev === 'dark' ? 'light' : prev === 'light' ? 'system' : 'dark'
                )
              }
              style={{
                padding: '6px 9px',
                borderRadius: '9px',
                border: `1px solid ${theme.border}`,
                backgroundColor: theme.cardSubtle,
                color: theme.textSecondary,
                fontSize: '10.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {deviceTheme === 'dark' ? 'Oscuro' : deviceTheme === 'light' ? 'Claro' : 'Sistema'}
            </button>
          </div>

          <div style={{ fontSize: '12px', color: theme.textSecondary, lineHeight: 1.45 }}>
            Selecciona tu perfil e ingresa tu usuario y PIN numérico de 6 dígitos.
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button
              type="button"
              onClick={() => handleSelectRoleMode('dueno')}
              style={{
                padding: '11px 8px',
                borderRadius: '12px',
                border:
                  selectedRoleMode === 'dueno'
                    ? `1.5px solid ${theme.borderStrong}`
                    : `1px solid ${theme.border}`,
                background: selectedRoleMode === 'dueno' ? theme.silverBadgeBg : theme.cardSubtle,
                color: selectedRoleMode === 'dueno' ? theme.silverBadgeText : theme.textSecondary,
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Administrador
            </button>

            <button
              type="button"
              onClick={() => handleSelectRoleMode('trabajador')}
              style={{
                padding: '11px 8px',
                borderRadius: '12px',
                border:
                  selectedRoleMode === 'trabajador'
                    ? `1.5px solid ${theme.borderStrong}`
                    : `1px solid ${theme.border}`,
                background: selectedRoleMode === 'trabajador' ? theme.silverBadgeBg : theme.cardSubtle,
                color: selectedRoleMode === 'trabajador' ? theme.silverBadgeText : theme.textSecondary,
                fontSize: '13px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Barbero
            </button>
          </div>

          {loginError && (
            <div
              style={{
                backgroundColor: theme.dangerBg,
                border: `1px solid ${theme.danger}`,
                color: theme.danger,
                borderRadius: '11px',
                padding: '9px 11px',
                fontSize: '11.5px',
                fontWeight: 700,
              }}
            >
              {loginError}
            </div>
          )}

          <div>
            <label style={{ fontSize: '11px', color: theme.textSecondary, display: 'block', marginBottom: '4px' }}>
              Usuario
            </label>
            <input
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder={selectedRoleMode === 'dueno' ? 'Ej: admin1' : 'Ej: barbero1'}
              value={loginUsername}
              onChange={(e) => {
                setLoginUsername(sanitizeUsernameInput(e.target.value));
                if (loginError) setLoginError('');
              }}
              style={baseInputStyle}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <label style={{ fontSize: '11px', color: theme.textSecondary }}>
                PIN de 6 números
              </label>
              <span style={{ fontSize: '10.5px', color: theme.silverText, fontWeight: 700 }}>
                {loginPin.length}/6
              </span>
            </div>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showLoginPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                autoComplete="current-password"
                placeholder="••••••"
                value={loginPin}
                onChange={(e) => {
                  setLoginPin(sanitizeSixDigitPin(e.target.value));
                  if (loginError) setLoginError('');
                }}
                style={{
                  ...baseInputStyle,
                  paddingRight: '60px',
                  fontSize: '17px',
                  letterSpacing: '5px',
                  fontWeight: 800,
                }}
              />
              <button
                type="button"
                onClick={() => setShowLoginPin((v) => !v)}
                style={{
                  position: 'absolute',
                  right: '8px',
                  background: 'none',
                  border: 'none',
                  color: theme.silverText,
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: '4px 6px',
                }}
              >
                {showLoginPin ? 'Ocultar' : 'Ver'}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loginSubmitting}
            style={{
              width: '100%',
              padding: '13px',
              borderRadius: '13px',
              border: `1px solid ${theme.silverBorder}`,
              background: theme.silverBadgeBg,
              color: theme.silverBadgeText,
              fontSize: '14px',
              fontWeight: 800,
              cursor: loginSubmitting ? 'wait' : 'pointer',
              marginTop: '4px',
            }}
          >
            {loginSubmitting ? 'Verificando...' : 'Entrar a Kanner Stilo'}
          </button>
        </form>
      </div>
    );
  }

  const displayedTodayServices = homeTodayFilteredServices.slice(0, 3);
  const displayedAdminMovements = filteredMovements.slice(0, adminMovLimit);
  const displayedAllExpenses = filteredAllExpenses.slice(0, allExpensesLimit);
  const displayedCombinedMovements = filteredCombinedMovements.slice(0, allCombinedLimit);

  return (
    <div
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      style={{
        minHeight: '100dvh',
        backgroundColor: theme.bg,
        color: theme.textPrimary,
        fontFamily: fontStack,
        paddingBottom: '124px',
        overflowX: 'hidden',
        transition: 'background-color 0.3s ease, color 0.3s ease',
      }}
    >
      <style>{`
        @font-face {
          font-family: 'UberMoveCustom';
          src: url('/fonts/UberMoveMedium.woff') format('woff'),
               url('/fonts/UberMoveMedium.ttf') format('truetype'),
               url('/fonts/UberMoveMedium.otf') format('opentype');
          font-weight: 400 600;
          font-style: normal;
          font-display: swap;
        }
        @font-face {
          font-family: 'UberMoveCustom';
          src: url('/fonts/UberMoveBold.woff') format('woff'),
               url('/fonts/UberMoveBold.ttf') format('truetype'),
               url('/fonts/UberMoveBold.otf') format('opentype');
          font-weight: 700 800;
          font-style: normal;
          font-display: swap;
        }
        html, body, * { font-family: ${fontStack}; }
        input, select, textarea { font-size: 16px !important; }
        button { transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.24s ease, border-color 0.24s ease, box-shadow 0.24s ease; }
        button:active { transform: scale(0.95); }
        @keyframes slideFromRight {
          from { opacity: 0; transform: translateX(36px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes slideFromLeft {
          from { opacity: 0; transform: translateX(-36px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes cardSpringIn {
          from { opacity: 0; transform: translateY(10px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes modalPopIn {
          from { opacity: 0; transform: scale(0.92) translateY(12px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes centerCelebPop {
          0% { opacity: 0; transform: translate3d(0, 10px, 0); }
          20% { opacity: 1; transform: translate3d(0, 0, 0); }
          80% { opacity: 1; transform: translate3d(0, 0, 0); }
          100% { opacity: 0; transform: translate3d(0, -6px, 0); }
        }
        @keyframes backdropFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes drawerSlideIn {
          from { transform: translateX(-100%); }
          to { transform: translateX(0); }
        }
        .slide-from-right { animation: slideFromRight 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
        .slide-from-left { animation: slideFromLeft 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
        .card-spring-in { animation: cardSpringIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .modal-pop-in { animation: modalPopIn 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
        .center-celeb-pop { animation: centerCelebPop 0.9s cubic-bezier(0.25, 0.8, 0.25, 1) forwards; will-change: opacity, transform; backface-visibility: hidden; }
        .backdrop-fade-in { animation: backdropFadeIn 0.22s ease; }
        .drawer-slide-in { animation: drawerSlideIn 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
      `}</style>

      {/* Animación central limpia y estable al registrar cortes, gastos, pagos o cambios */}
      {actionAnim && (() => {
        const isNegative = actionAnim.kind === 'expense' || actionAnim.kind === 'delete';
        const isPayout = actionAnim.kind === 'payout';
        const isVersion = actionAnim.kind === 'version';
        const isAuth = actionAnim.kind === 'login' || actionAnim.kind === 'logout';
        const accentColor = isNegative
          ? theme.danger
          : isVersion || isAuth
          ? theme.silverText
          : theme.success;
        const accentBg = isNegative
          ? theme.dangerBg
          : isVersion || isAuth
          ? theme.silverSoft
          : theme.successBg;
        const iconChar = isNegative
          ? '−'
          : isPayout
          ? '$'
          : isVersion
          ? '★'
          : actionAnim.kind === 'login'
          ? '▶'
          : actionAnim.kind === 'logout'
          ? '■'
          : '✓';

        return (
          <div
            key={actionAnim.id}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 110,
              pointerEvents: 'none',
              backgroundColor: 'rgba(0, 0, 0, 0.28)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '24px',
            }}
          >
            <div
              className="center-celeb-pop"
              style={{
                background: theme.cardSolid,
                border: `2px solid ${isNegative ? theme.danger : theme.borderStrong}`,
                borderRadius: '24px',
                padding: '22px 26px',
                boxShadow: theme.heroShadow,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                gap: '8px',
                minWidth: '240px',
                maxWidth: '88vw',
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  backgroundColor: accentBg,
                  border: `2px solid ${accentColor}`,
                  color: accentColor,
                  fontSize: '22px',
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {iconChar}
              </div>

              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  letterSpacing: '0.8px',
                  textTransform: 'uppercase',
                  color: isNegative ? theme.danger : theme.textSecondary,
                }}
              >
                {actionAnim.badge}
              </span>

              <span style={{ fontSize: '15.5px', fontWeight: 800, color: theme.textPrimary }}>
                {actionAnim.title}
              </span>

              {actionAnim.amount && (
                <span
                  style={{
                    fontSize: '26px',
                    fontWeight: 900,
                    letterSpacing: '-0.5px',
                    color: accentColor,
                  }}
                >
                  {actionAnim.amount}
                </span>
              )}
            </div>
          </div>
        );
      })()}

      {/* Toast */}
      {toastMsg && (
        <div
          className="modal-pop-in"
          style={{
            position: 'fixed',
            top: 'calc(18px + env(safe-area-inset-top))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 95,
            background: theme.silverBadgeBg,
            color: theme.silverBadgeText,
            border: `1px solid ${theme.silverBorder}`,
            padding: '10px 16px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 800,
            boxShadow: theme.heroShadow,
            whiteSpace: 'nowrap',
            maxWidth: '90vw',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* Menú lateral de las 3 rayitas */}
      {drawerOpen && (
        <div
          className="backdrop-fade-in"
          onClick={() => setDrawerOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            backgroundColor: 'rgba(0, 0, 0, 0.72)',
            display: 'flex',
          }}
        >
          <aside
            className="drawer-slide-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '274px',
              maxWidth: '84vw',
              height: '100%',
              backgroundColor: theme.cardSolid,
              borderRight: `1px solid ${theme.borderStrong}`,
              paddingTop: 'calc(30px + env(safe-area-inset-top))',
              paddingRight: '18px',
              paddingBottom: '24px',
              paddingLeft: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              boxSizing: 'border-box',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <SilverEmblem size={38} radius="11px" theme={theme} />
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 900 }}>{data.shopName}</div>
                  <div style={{ fontSize: '11px', color: theme.silverText, fontWeight: 700 }}>
                    {actorLabel}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: theme.textSecondary,
                  fontSize: '18px',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                fontSize: '11px',
                color: theme.textSecondary,
                backgroundColor: theme.cardSubtle,
                border: `1px solid ${theme.border}`,
                borderRadius: '10px',
                padding: '7px 10px',
                marginBottom: '4px',
              }}
            >
              @{sessionUser?.username} •{' '}
              <span style={{ fontWeight: 800, color: theme.textPrimary }}>
                {syncStatus === 'synced'
                  ? 'Tiempo real activo'
                  : syncStatus === 'syncing'
                  ? 'Sincronizando...'
                  : 'Modo local'}
              </span>
            </div>

            {[
              { id: 'inicio', label: 'Inicio', ownerOnly: false },
              { id: 'fiados', label: 'Cortes fiados', ownerOnly: false },
              { id: 'clientes', label: 'Clientes', ownerOnly: false },
              ...(isOwner
                ? [
                    { id: 'movimientos', label: 'Todos los cortes (Últimos 30 días)', ownerOnly: true },
                    { id: 'cobro_semanal', label: 'Cobro semanal a barberos', ownerOnly: true },
                    { id: 'todos_movimientos', label: 'Todos los movimientos (Ingresos y Gastos)', ownerOnly: true },
                  ]
                : []),
              {
                id: 'estadisticas',
                label: isOwner ? 'Estadísticas y Gastos' : 'Estadísticas',
                ownerOnly: false,
              },
              ...(isOwner
                ? [{ id: 'gastos', label: `Gastos de la barbería (${data.expenses.length})`, ownerOnly: true }]
                : []),
              {
                id: 'config',
                label: 'Configuración',
                ownerOnly: false,
              },
            ].map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigateTab(item.id);
                    setDrawerOpen(false);
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '11px 13px',
                    borderRadius: '12px',
                    border: active ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                    background: active ? theme.silverBadgeBg : theme.cardSubtle,
                    color: active ? theme.silverBadgeText : theme.textPrimary,
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {item.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleLogout}
              style={{
                width: '100%',
                marginTop: '10px',
                padding: '11px 13px',
                borderRadius: '12px',
                border: `1px solid ${theme.danger}`,
                backgroundColor: theme.dangerBg,
                color: theme.danger,
                fontSize: '13px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Cerrar sesión
            </button>
          </aside>
        </div>
      )}

      {/* Header superior */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          backgroundColor: theme.headerBg,
          borderBottom: `1px solid ${theme.border}`,
          paddingTop: 'calc(24px + env(safe-area-inset-top))',
          paddingRight: '18px',
          paddingBottom: '13px',
          paddingLeft: '18px',
        }}
      >
        <div
          style={{
            maxWidth: '480px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              title="Abrir menú"
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                border: `1px solid ${theme.borderStrong}`,
                backgroundColor: theme.cardSubtle,
                color: theme.textPrimary,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            </button>

            <SilverEmblem size={36} radius="10px" theme={theme} />
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                <span style={{ fontSize: '16.5px', fontWeight: 900, letterSpacing: '-0.3px' }}>
                  {data.shopName || 'Kanner Stilo'}
                </span>
                <span style={{ fontSize: '10px', color: theme.textMuted }}>{APP_VERSION}</span>
              </div>
              <div style={{ fontSize: '11px', color: theme.textSecondary, display: 'flex', alignItems: 'center', gap: '5px' }}>
                <span>{actorLabel}</span>
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    backgroundColor:
                      syncStatus === 'synced' ? '#E2E8F0' : syncStatus === 'syncing' ? '#94A3B8' : '#64748B',
                    display: 'inline-block',
                  }}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setHideAmounts((h) => !h)}
            title={hideAmounts ? 'Mostrar valores' : 'Ocultar valores'}
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              backgroundColor: theme.cardSubtle,
              border: `1px solid ${theme.border}`,
              color: theme.textPrimary,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            {hideAmounts ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>
      </header>

      {/* Contenido Principal */}
      <main
        key={activeTab}
        className={slideDir === 'right' ? 'slide-from-right' : 'slide-from-left'}
        style={{ maxWidth: '480px', margin: '0 auto', padding: '16px' }}
      >
        {cloudAuthError && activeTab !== 'config' && (
          <div
            onClick={() => navigateTab('config')}
            style={{
              backgroundColor: theme.dangerBg,
              border: `1.5px solid ${theme.danger}`,
              color: theme.danger,
              borderRadius: '14px',
              padding: '10px 12px',
              fontSize: '11.5px',
              fontWeight: 800,
              marginBottom: '12px',
              cursor: 'pointer',
            }}
          >
            Sin sincronización en la nube • Toca aquí para conectar Supabase
          </div>
        )}
        {/* ================= PANTALLA INICIO ================= */}
        {activeTab === 'inicio' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Cuadro Principal con día chiquito arriba */}
            <section
              className="card-spring-in"
              style={{
                background: theme.heroCard,
                border: `1.5px solid ${theme.heroBorder}`,
                borderRadius: '22px',
                padding: '18px',
                boxShadow: theme.heroShadow,
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 600, color: theme.heroMuted, marginBottom: '2px', textAlign: 'left' }}>
                {formatWeekdayFullLabel(new Date())}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 800,
                    letterSpacing: '0.8px',
                    color: theme.heroLabel,
                    textTransform: 'uppercase',
                  }}
                >
                  {isOwner
                    ? 'Generado hoy'
                    : activeBarberPrefs.heroMainMode === 'semana'
                    ? 'Generado por ti (7 días)'
                    : activeBarberPrefs.heroMainMode === 'mes'
                    ? 'Generado por ti en el mes'
                    : activeBarberPrefs.heroMainMode === 'tu_ganancia_hoy'
                    ? `Tu ganancia hoy (${summaryMetrics.myPct}%)`
                    : 'Generado por ti hoy'}
                </span>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: theme.heroPillText,
                    background: theme.heroPillBg,
                    border: `1px solid ${theme.heroPillBorder}`,
                    padding: '3px 10px',
                    borderRadius: '999px',
                  }}
                >
                  {summaryMetrics.todayCount} {summaryMetrics.todayCount === 1 ? 'corte hoy' : 'cortes hoy'}
                </span>
              </div>

              <div
                style={{
                  fontSize: '27px',
                  fontWeight: 900,
                  letterSpacing: '-0.8px',
                  marginBottom: '14px',
                  color: theme.heroAmountColor,
                }}
              >
                {hideAmounts
                  ? '••••••'
                  : isOwner
                  ? formatMoney(summaryMetrics.todayTotal)
                  : activeBarberPrefs.heroMainMode === 'semana'
                  ? formatMoney(summaryMetrics.allTotal)
                  : activeBarberPrefs.heroMainMode === 'mes'
                  ? formatMoney(summaryMetrics.monthTotal)
                  : activeBarberPrefs.heroMainMode === 'tu_ganancia_hoy'
                  ? formatMoney(summaryMetrics.myTodayEarned)
                  : formatMoney(summaryMetrics.todayTotal)}
              </div>

              {isOwner ? (
                <div
                  style={{
                    background: theme.heroSubCard,
                    border: `1px solid ${theme.heroSubBorder}`,
                    borderRadius: '14px',
                    padding: '12px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '11px', color: theme.heroMuted, fontWeight: 700 }}>
                      {heroTotalPeriodLabel}
                    </div>
                    <div style={{ fontSize: '17px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                      {renderMoney(summaryMetrics.allTotal)}
                    </div>
                  </div>
                  <div
                    onClick={() => navigateTab('fiados')}
                    style={{
                      textAlign: 'right',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: '3px',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '11px', color: summaryMetrics.fiadoCount > 0 ? '#FF6B77' : theme.heroMuted, fontWeight: 800 }}>
                      Fiados ({summaryMetrics.fiadoCount})
                    </div>
                    <div
                      style={{
                        fontSize: '15px',
                        fontWeight: 900,
                        color: summaryMetrics.fiadoCount > 0 ? '#FF6B77' : theme.heroSubValue,
                      }}
                    >
                      {renderMoney(summaryMetrics.fiadoTotal)}
                    </div>
                    <span
                      style={{
                        background: theme.heroPillBg,
                        border: `1px solid ${theme.heroPillBorder}`,
                        color: theme.heroPillText,
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: '999px',
                      }}
                    >
                      Ver fiados →
                    </span>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                  {[activeBarberPrefs.card1Mode, activeBarberPrefs.card2Mode, activeBarberPrefs.card3Mode].map((mode, slotIdx) => {
                    if (mode === 'cortes_hoy') {
                      return (
                        <div
                          key={slotIdx}
                          style={{
                            background: theme.heroSubCard,
                            border: `1px solid ${theme.heroSubBorder}`,
                            borderRadius: '12px',
                            padding: '8px 8px',
                          }}
                        >
                          <div style={{ fontSize: '9.5px', color: theme.heroMuted, fontWeight: 700 }}>
                            Cortes hoy
                          </div>
                          <div style={{ fontSize: '13.5px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                            {summaryMetrics.todayCount} {summaryMetrics.todayCount === 1 ? 'corte' : 'cortes'}
                          </div>
                        </div>
                      );
                    }
                    if (mode === 'generado_hoy') {
                      return (
                        <div
                          key={slotIdx}
                          style={{
                            background: theme.heroSubCard,
                            border: `1px solid ${theme.heroSubBorder}`,
                            borderRadius: '12px',
                            padding: '8px 8px',
                          }}
                        >
                          <div style={{ fontSize: '9.5px', color: theme.heroMuted, fontWeight: 700 }}>
                            Generado hoy
                          </div>
                          <div style={{ fontSize: '13.5px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                            {renderMoney(summaryMetrics.todayTotal)}
                          </div>
                        </div>
                      );
                    }
                    if (mode === 'generado_mes') {
                      return (
                        <div
                          key={slotIdx}
                          style={{
                            background: theme.heroSubCard,
                            border: `1px solid ${theme.heroSubBorder}`,
                            borderRadius: '12px',
                            padding: '8px 8px',
                          }}
                        >
                          <div style={{ fontSize: '9.5px', color: theme.heroMuted, fontWeight: 700 }}>
                            Generado mes
                          </div>
                          <div style={{ fontSize: '13.5px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                            {renderMoney(summaryMetrics.monthTotal)}
                          </div>
                        </div>
                      );
                    }
                    if (mode === 'tu_pct_mes') {
                      return (
                        <div
                          key={slotIdx}
                          style={{
                            background: theme.heroSubCard,
                            border: `1px solid ${theme.heroSubBorder}`,
                            borderRadius: '12px',
                            padding: '8px 8px',
                          }}
                        >
                          <div style={{ fontSize: '9.5px', color: theme.heroMuted, fontWeight: 700 }}>
                            Tu {summaryMetrics.myPct}% (mes)
                          </div>
                          <div style={{ fontSize: '13.5px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                            {renderMoney(summaryMetrics.myMonthEarned)}
                          </div>
                        </div>
                      );
                    }
                    if (mode === 'fiados') {
                      return (
                        <button
                          key={slotIdx}
                          type="button"
                          onClick={() => navigateTab('fiados')}
                          style={{
                            background: summaryMetrics.fiadoCount > 0 ? 'rgba(255, 90, 103, 0.24)' : theme.heroSubCard,
                            border: summaryMetrics.fiadoCount > 0 ? '1.5px solid #FF5A67' : `1px solid ${theme.heroSubBorder}`,
                            borderRadius: '12px',
                            padding: '8px 8px',
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '9.5px',
                              color: summaryMetrics.fiadoCount > 0 ? '#FF8A94' : theme.heroMuted,
                              fontWeight: 800,
                            }}
                          >
                            Fiados ({summaryMetrics.fiadoCount})
                          </div>
                          <div
                            style={{
                              fontSize: '13.5px',
                              fontWeight: 900,
                              color: summaryMetrics.fiadoCount > 0 ? '#FF5A67' : theme.heroSubValue,
                              marginTop: '2px',
                            }}
                          >
                            {renderMoney(summaryMetrics.fiadoTotal)}
                          </div>
                        </button>
                      );
                    }
                    if (mode === 'tu_pct_7d') {
                      return (
                        <div
                          key={slotIdx}
                          style={{
                            background: theme.heroSubCard,
                            border: `1px solid ${theme.heroSubBorder}`,
                            borderRadius: '12px',
                            padding: '8px 8px',
                          }}
                        >
                          <div style={{ fontSize: '9.5px', color: theme.heroMuted, fontWeight: 700 }}>
                            Tu {summaryMetrics.myPct}% (7d)
                          </div>
                          <div style={{ fontSize: '13.5px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                            {renderMoney(summaryMetrics.myLast7Earned)}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={slotIdx}
                        style={{
                          background: theme.heroSubCard,
                          border: `1px solid ${theme.heroSubBorder}`,
                          borderRadius: '12px',
                          padding: '8px 8px',
                        }}
                      >
                        <div style={{ fontSize: '9.5px', color: theme.heroMuted, fontWeight: 700 }}>
                          Cortes semana
                        </div>
                        <div style={{ fontSize: '13.5px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                          {summaryMetrics.allCount} {summaryMetrics.allCount === 1 ? 'corte' : 'cortes'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Botones rápidos plateados */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isOwner ? '1fr 1.35fr' : '1fr',
                gap: '8px',
              }}
            >
              {isOwner && (
                <button
                  type="button"
                  onClick={openNewExpenseModal}
                  style={{
                    padding: '13px 10px',
                    borderRadius: '15px',
                    border: `1.5px solid ${theme.borderStrong}`,
                    background: theme.silverSoft,
                    color: theme.textPrimary,
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  + Registrar gastos
                </button>
              )}

              <button
                type="button"
                onClick={openNewServiceModal}
                style={{
                  padding: '13px 12px',
                  borderRadius: '15px',
                  border: `1px solid ${theme.silverBorder}`,
                  background: theme.silverBadgeBg,
                  color: theme.silverBadgeText,
                  fontSize: '14px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  boxShadow: theme.cardShadow,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <span style={{ fontSize: '18px', lineHeight: 1 }}>+</span> Registrar corte
              </button>
            </div>

            {/* Movimientos de HOY: barra de fecha ARRIBA del cuadro, nunca adentro */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '15.5px', fontWeight: 800 }}>
                    {isOwner ? 'Movimientos de hoy' : 'Mis cortes de hoy'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setHomeSearchOpen((prev) => {
                        if (prev) setHomeSearchQuery('');
                        return !prev;
                      });
                    }}
                    title="Buscar"
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '10px',
                      border: `1px solid ${homeSearchOpen || homeSearchQuery ? theme.borderStrong : theme.border}`,
                      background: homeSearchOpen || homeSearchQuery ? theme.silverSoft : theme.cardSubtle,
                      color: theme.textPrimary,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </button>
                </div>

                <span style={{ fontSize: '11px', color: theme.textMuted }}>
                  {homeTodayFilteredServices.length > 3
                    ? `3 de ${homeTodayFilteredServices.length} hoy`
                    : `${homeTodayFilteredServices.length} hoy`}
                </span>
              </div>

              {(homeSearchOpen || homeSearchQuery) && (
                <div className="modal-pop-in" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Buscar corte de hoy, barbero, cliente o #..."
                    value={homeSearchQuery}
                    onChange={(e) => setHomeSearchQuery(e.target.value)}
                    style={{ ...baseInputStyle, paddingRight: '34px' }}
                  />
                  {homeSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setHomeSearchQuery('')}
                      style={{
                        position: 'absolute',
                        right: '8px',
                        background: 'none',
                        border: 'none',
                        color: theme.textMuted,
                        fontSize: '14px',
                        cursor: 'pointer',
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              )}
            </div>

            {displayedTodayServices.length === 0 ? (
              <div
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.border}`,
                  borderRadius: '18px',
                  padding: '22px 16px',
                  textAlign: 'center',
                  color: theme.textMuted,
                  fontSize: '13px',
                  boxShadow: theme.cardShadow,
                }}
              >
                {homeSearchQuery.trim()
                  ? `Sin resultados hoy para "${homeSearchQuery}".`
                  : 'Aún no hay movimientos registrados hoy. Toca el "+" para registrar un corte.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      color: theme.silverText,
                      background: theme.silverSoft,
                      border: `1px solid ${theme.borderStrong}`,
                      padding: '3px 10px',
                      borderRadius: '999px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatDateDividerLabel(displayedTodayServices[0].createdAt)}
                  </span>
                  <div style={{ flex: 1, height: '1px', backgroundColor: theme.border }} />
                </div>

                {displayedTodayServices.map((svc, idx) => {
                  const editable = canModifyRecord(svc);
                  return (
                    <div
                      key={svc.id}
                      onClick={() => setSelectedServiceDetail(svc)}
                      className="card-spring-in"
                      style={{
                        animationDelay: `${idx * 0.05}s`,
                        background: theme.card,
                        border: `1px solid ${theme.border}`,
                        borderRadius: '18px',
                        padding: '13px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        boxShadow: theme.cardShadow,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', fontWeight: 800, color: theme.silverText }}>
                            #{svc.ticketNumber}
                          </span>
                          <span style={{ fontSize: '15px', fontWeight: 800 }}>{svc.serviceName}</span>
                        </div>
                        <div style={{ fontSize: '12px', color: theme.textSecondary, marginTop: '2px' }}>
                          {svc.barberName || svc.barberUsername}
                          {` • ${svc.paymentMethod || 'Efectivo'}`}
                          {svc.clientName ? ` • Cliente: ${svc.clientName}` : ''}
                        </div>
                        <div style={{ fontSize: '10.5px', color: theme.textMuted, marginTop: '2px' }}>
                          {formatDateTimeLabel(svc.createdAt)} • Toca para ver detalle
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <div style={{ fontSize: '16px', fontWeight: 900, color: theme.textPrimary, whiteSpace: 'nowrap' }}>
                          {renderMoney(svc.price)}
                        </div>
                        {editable && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setServiceToDelete(svc);
                            }}
                            title="Eliminar corte"
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '7px',
                              border: `1px solid ${theme.border}`,
                              backgroundColor: theme.cardSubtle,
                              color: theme.textMuted,
                              fontSize: '11px',
                              fontWeight: 800,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                            }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Botón "Ver todos los cortes" */}
            {visibleServices.length > 0 && (
              <button
                type="button"
                onClick={() => navigateTab('movimientos')}
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '14px',
                  border: `1.5px solid ${theme.borderStrong}`,
                  background: theme.silverSoft,
                  color: theme.textPrimary,
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Ver todos los cortes ({visibleServices.length})
              </button>
            )}
          </div>
        )}

        {/* ================= PANTALLA CORTES (ÚLTIMOS 30 DÍAS EN ADMIN / 7 DÍAS EN BARBERO) ================= */}
        {activeTab === 'movimientos' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0 }}>
                  {isOwner ? 'Cortes (Últimos 30 días)' : 'Mis cortes (7 días)'}
                </h2>
                <p style={{ fontSize: '12px', color: theme.textSecondary, margin: '3px 0 0' }}>
                  Mostrando {displayedAdminMovements.length} de {filteredMovements.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTab('inicio')}
                style={{
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.borderStrong}`,
                  backgroundColor: theme.cardSolid,
                  color: theme.textPrimary,
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ← Inicio
              </button>
            </div>

            <div
              style={{
                background: theme.card,
                border: `1px solid ${theme.border}`,
                borderRadius: '16px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                boxShadow: theme.cardShadow,
              }}
            >
              <input
                type="text"
                placeholder="Buscar corte, barbero, cliente o #..."
                value={movSearch}
                onChange={(e) => {
                  setMovSearch(e.target.value);
                  setAdminMovLimit(12);
                }}
                style={baseInputStyle}
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '6px',
                }}
              >
                {isOwner && (
                  <select
                    value={movBarberFilter}
                    onChange={(e) => {
                      setMovBarberFilter(e.target.value);
                      setAdminMovLimit(12);
                    }}
                    style={baseInputStyle}
                  >
                    <option value="todos">Todos los barberos</option>
                    {barberUsers.map((b) => (
                      <option key={b.id} value={b.username}>
                        {b.displayName || b.username}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={movClientFilter}
                  onChange={(e) => {
                    setMovClientFilter(e.target.value);
                    setAdminMovLimit(12);
                  }}
                  style={baseInputStyle}
                >
                  <option value="todos">Todos los clientes</option>
                  <option value="sin_cliente">Sin cliente anotado</option>
                  {allRegisteredClients.map((cl) => (
                    <option key={cl} value={cl}>
                      {cl}
                    </option>
                  ))}
                </select>

                <select
                  value={movPaymentFilter}
                  onChange={(e) => {
                    setMovPaymentFilter(e.target.value);
                    setAdminMovLimit(12);
                  }}
                  style={baseInputStyle}
                >
                  <option value="todos">Todos los pagos</option>
                  {(data.paymentMethods || ['Efectivo', 'Transferencia', 'Fiado']).map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>

                <select
                  value={movDateFilter}
                  onChange={(e) => {
                    setMovDateFilter(e.target.value);
                    setAdminMovLimit(12);
                  }}
                  style={baseInputStyle}
                >
                  <option value="todos">{isOwner ? 'Últimos 30 días' : 'Últimos 7 días'}</option>
                  <option value="hoy">Solo hoy</option>
                  {isOwner && <option value="7d">Últimos 7 días</option>}
                </select>
              </div>
            </div>

            {displayedAdminMovements.length === 0 ? (
              <div
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.border}`,
                  borderRadius: '16px',
                  padding: '22px',
                  textAlign: 'center',
                  color: theme.textMuted,
                  fontSize: '13px',
                }}
              >
                No hay cortes en este rango con estos filtros.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {displayedAdminMovements.map((svc, idx, arr) => {
                  const curDay = getLocalDayKey(new Date(svc.createdAt || Date.now()));
                  const prevDay =
                    idx > 0 ? getLocalDayKey(new Date(arr[idx - 1].createdAt || Date.now())) : null;
                  const showDiv = idx === 0 || curDay !== prevDay;
                  const editable = canModifyRecord(svc);

                  return (
                    <React.Fragment key={svc.id}>
                      {showDiv && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: idx === 0 ? '2px' : '4px' }}>
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 800,
                              color: theme.silverText,
                              background: theme.silverSoft,
                              border: `1px solid ${theme.borderStrong}`,
                              padding: '3px 10px',
                              borderRadius: '999px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {formatDateDividerLabel(svc.createdAt)}
                          </span>
                          <div style={{ flex: 1, height: '1px', backgroundColor: theme.border }} />
                        </div>
                      )}

                      <div
                        onClick={() => setSelectedServiceDetail(svc)}
                        className="card-spring-in"
                        style={{
                          animationDelay: `${Math.min(idx, 6) * 0.035}s`,
                          background: theme.card,
                          border: `1px solid ${theme.border}`,
                          borderRadius: '16px',
                          padding: '13px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          boxShadow: theme.cardShadow,
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '14px', fontWeight: 800 }}>
                            #{svc.ticketNumber} • {svc.serviceName}
                          </div>
                          <div style={{ fontSize: '12px', color: theme.textSecondary, marginTop: '2px' }}>
                            {svc.barberName || svc.barberUsername}
                            {svc.clientName ? ` • ${svc.clientName}` : ''}
                          </div>
                          <div style={{ fontSize: '11px', color: theme.textMuted, marginTop: '2px' }}>
                            {formatDateTimeLabel(svc.createdAt)}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                          <div style={{ fontSize: '15px', fontWeight: 900, color: theme.textPrimary }}>
                            {renderMoney(svc.price)}
                          </div>
                          {editable && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setServiceToDelete(svc);
                              }}
                              title="Eliminar corte"
                              style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '7px',
                                border: `1px solid ${theme.border}`,
                                backgroundColor: theme.cardSubtle,
                                color: theme.textMuted,
                                fontSize: '11px',
                                fontWeight: 800,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                              }}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}

                {filteredMovements.length > displayedAdminMovements.length && (
                  <button
                    type="button"
                    onClick={() => setAdminMovLimit((prev) => prev + 15)}
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '14px',
                      border: `1.5px solid ${theme.borderStrong}`,
                      background: theme.silverSoft,
                      color: theme.textPrimary,
                      fontSize: '13px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Ver más ({filteredMovements.length - displayedAdminMovements.length} cortes más)
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= PANTALLA TODOS LOS MOVIMIENTOS (INGRESOS Y GASTOS — ADMINISTRADOR) ================= */}
        {activeTab === 'todos_movimientos' && isOwner && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0 }}>Todos los movimientos</h2>
                <p style={{ fontSize: '12px', color: theme.textSecondary, margin: '3px 0 0' }}>
                  Mostrando {displayedCombinedMovements.length} de {filteredCombinedMovements.length} (ingresos y gastos)
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTab('inicio')}
                style={{
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.borderStrong}`,
                  backgroundColor: theme.cardSolid,
                  color: theme.textPrimary,
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ← Inicio
              </button>
            </div>

            <div
              style={{
                background: theme.card,
                border: `1px solid ${theme.border}`,
                borderRadius: '16px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                boxShadow: theme.cardShadow,
              }}
            >
              <input
                type="text"
                placeholder="Buscar corte, gasto, barbero o cliente..."
                value={combinedSearch}
                onChange={(e) => {
                  setCombinedSearch(e.target.value);
                  setAllCombinedLimit(15);
                }}
                style={baseInputStyle}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <select
                  value={combinedKindFilter}
                  onChange={(e) => {
                    setCombinedKindFilter(e.target.value);
                    setAllCombinedLimit(15);
                  }}
                  style={baseInputStyle}
                >
                  <option value="todos">Ingresos y gastos</option>
                  <option value="ingreso">Solo ingresos (cortes)</option>
                  <option value="gasto">Solo gastos</option>
                </select>

                <select
                  value={combinedDateFilter}
                  onChange={(e) => {
                    setCombinedDateFilter(e.target.value);
                    setAllCombinedLimit(15);
                  }}
                  style={baseInputStyle}
                >
                  <option value="todos">Todas las fechas</option>
                  <option value="hoy">Solo hoy</option>
                  <option value="7d">Últimos 7 días</option>
                  <option value="30d">Últimos 30 días</option>
                </select>
              </div>
            </div>

            {displayedCombinedMovements.length === 0 ? (
              <div
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.border}`,
                  borderRadius: '16px',
                  padding: '22px',
                  textAlign: 'center',
                  color: theme.textMuted,
                  fontSize: '13px',
                }}
              >
                Sin movimientos registrados.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {displayedCombinedMovements.map((item, idx, arr) => {
                  const curDay = getLocalDayKey(new Date(item.createdAt || Date.now()));
                  const prevDay =
                    idx > 0 ? getLocalDayKey(new Date(arr[idx - 1].createdAt || Date.now())) : null;
                  const showDiv = idx === 0 || curDay !== prevDay;
                  const isInc = item.kind === 'ingreso';

                  return (
                    <React.Fragment key={item.id}>
                      {showDiv && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: idx === 0 ? '2px' : '4px' }}>
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 800,
                              color: theme.silverText,
                              background: theme.silverSoft,
                              border: `1px solid ${theme.borderStrong}`,
                              padding: '3px 10px',
                              borderRadius: '999px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {formatDateDividerLabel(item.createdAt)}
                          </span>
                          <div style={{ flex: 1, height: '1px', backgroundColor: theme.border }} />
                        </div>
                      )}

                      <div
                        className="card-spring-in"
                        style={{
                          animationDelay: `${Math.min(idx, 6) * 0.03}s`,
                          background: theme.card,
                          border: `1px solid ${theme.border}`,
                          borderRadius: '16px',
                          padding: '13px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          boxShadow: theme.cardShadow,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '14px', fontWeight: 800 }}>
                            {item.title}
                          </div>
                          <div style={{ fontSize: '12px', color: theme.textSecondary, marginTop: '2px' }}>
                            {item.subtitle}
                          </div>
                          <div style={{ fontSize: '11px', color: theme.textMuted, marginTop: '2px' }}>
                            {formatDateTimeLabel(item.createdAt)}
                          </div>
                        </div>

                        <strong
                          style={{
                            fontSize: '15px',
                            fontWeight: 900,
                            color: isInc ? theme.success : theme.danger,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {isInc ? `+${renderMoney(item.amount)}` : `-${renderMoney(item.amount)}`}
                        </strong>
                      </div>
                    </React.Fragment>
                  );
                })}

                {filteredCombinedMovements.length > displayedCombinedMovements.length && (
                  <button
                    type="button"
                    onClick={() => setAllCombinedLimit((prev) => prev + 20)}
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '14px',
                      border: `1.5px solid ${theme.borderStrong}`,
                      background: theme.silverSoft,
                      color: theme.textPrimary,
                      fontSize: '13px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Ver más ({filteredCombinedMovements.length - displayedCombinedMovements.length} movimientos más)
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= PANTALLA CLIENTES REGISTRADOS (ADMINISTRADOR Y BARBERO) ================= */}
        {activeTab === 'clientes' && (() => {
          const q = clientSearchQuery.trim().toLowerCase();
          const filteredClients = q
            ? allRegisteredClients.filter((c) => c.toLowerCase().includes(q))
            : allRegisteredClients;

          const handleAddNewClient = (e) => {
            e.preventDefault();
            const clean = newClientInput.trim();
            if (!clean) return;
            if (allRegisteredClients.some((c) => c.toLowerCase() === clean.toLowerCase())) {
              showToast(`El cliente "${clean}" ya está registrado`);
              setNewClientInput('');
              return;
            }
            setData((prev) => ({
              ...prev,
              savedClients: [...(prev.savedClients || []), clean],
              updatedAt: new Date().toISOString(),
            }));
            setNewClientInput('');
            showToast(`Cliente "${clean}" guardado`);
          };

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0 }}>Clientes</h2>
                  <p style={{ fontSize: '11.5px', color: theme.textSecondary, margin: '3px 0 0' }}>
                    {allRegisteredClients.length} {allRegisteredClients.length === 1 ? 'cliente registrado' : 'clientes registrados'} (A-Z)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTab('inicio')}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: `1px solid ${theme.borderStrong}`,
                    backgroundColor: theme.cardSolid,
                    color: theme.textPrimary,
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ← Inicio
                </button>
              </div>

              {/* Agregar nuevo cliente */}
              <form
                onSubmit={handleAddNewClient}
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.borderStrong}`,
                  borderRadius: '16px',
                  padding: '12px',
                  display: 'flex',
                  gap: '7px',
                  boxShadow: theme.cardShadow,
                }}
              >
                <input
                  type="text"
                  placeholder="Nombre del nuevo cliente..."
                  value={newClientInput}
                  onChange={(e) => setNewClientInput(e.target.value)}
                  style={{ ...baseInputStyle, flex: 1 }}
                />
                <button
                  type="submit"
                  style={{
                    padding: '10px 14px',
                    borderRadius: '11px',
                    border: `1px solid ${theme.silverBorder}`,
                    background: theme.silverBadgeBg,
                    color: theme.silverBadgeText,
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  + Agregar
                </button>
              </form>

              {/* Buscar cliente */}
              {allRegisteredClients.length > 0 && (
                <input
                  type="text"
                  placeholder="Buscar cliente registrado..."
                  value={clientSearchQuery}
                  onChange={(e) => setClientSearchQuery(e.target.value)}
                  style={baseInputStyle}
                />
              )}

              {/* Lista alfabética de clientes */}
              {filteredClients.length === 0 ? (
                <div
                  style={{
                    background: theme.card,
                    border: `1px solid ${theme.border}`,
                    borderRadius: '16px',
                    padding: '22px',
                    textAlign: 'center',
                    color: theme.textMuted,
                    fontSize: '13px',
                  }}
                >
                  {q ? `No hay clientes que coincidan con "${clientSearchQuery}".` : 'Aún no hay clientes registrados.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {filteredClients.map((cl) => {
                    const clientCuts = (data.services || []).filter(
                      (s) => String(s.clientName || '').trim().toLowerCase() === cl.toLowerCase()
                    );
                    const fiadoOwed = clientCuts
                      .filter((s) => String(s.paymentMethod || '').trim().toLowerCase() === 'fiado')
                      .reduce((acc, s) => acc + (Number(s.price) || 0), 0);

                    return (
                      <div
                        key={cl}
                        className="card-spring-in"
                        style={{
                          background: theme.card,
                          border: `1px solid ${theme.border}`,
                          borderRadius: '14px',
                          padding: '11px 13px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          boxShadow: theme.cardShadow,
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: 800 }}>{cl}</div>
                          <div style={{ fontSize: '11px', color: theme.textSecondary, marginTop: '2px' }}>
                            {clientCuts.length} {clientCuts.length === 1 ? 'corte' : 'cortes'}
                            {fiadoOwed > 0 && (
                              <span style={{ color: theme.danger, fontWeight: 800 }}>
                                {' '}• Debe fiado: {renderMoney(fiadoOwed)}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setClientToDelete(cl)}
                          title={`Eliminar a ${cl}`}
                          style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '8px',
                            border: `1px solid ${theme.danger}`,
                            backgroundColor: theme.dangerBg,
                            color: theme.danger,
                            fontSize: '12px',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* ================= PANTALLA CORTES FIADOS (ADMINISTRADOR Y BARBERO) ================= */}
        {activeTab === 'fiados' && (() => {
          const basePool = isOwner
            ? data.services
            : data.services.filter((s) => {
                const myUser = sanitizeUsernameInput(sessionUser?.username);
                return (
                  sanitizeUsernameInput(s.barberUsername) === myUser ||
                  sanitizeUsernameInput(s.createdByUsername) === myUser
                );
              });

          let totalEfectivo = 0;
          let totalTransferencia = 0;
          let totalFiado = 0;
          const fiadoList = [];
          const debtorsMap = {};

          basePool.forEach((s) => {
            const pm = (s.paymentMethod || 'Efectivo').trim();
            const pmLower = pm.toLowerCase();
            const amt = Number(s.price) || 0;
            if (pmLower === 'fiado') {
              totalFiado += amt;
              fiadoList.push(s);
              const clientKey = (s.clientName || 'Cliente sin nombre').trim();
              if (!debtorsMap[clientKey]) {
                debtorsMap[clientKey] = {
                  clientName: clientKey,
                  totalOwed: 0,
                  cutsCount: 0,
                };
              }
              debtorsMap[clientKey].totalOwed += amt;
              debtorsMap[clientKey].cutsCount += 1;
            } else if (pmLower.includes('transf')) {
              totalTransferencia += amt;
            } else {
              totalEfectivo += amt;
            }
          });

          const debtorsList = Object.values(debtorsMap).sort((a, b) => b.totalOwed - a.totalOwed);

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0 }}>Cortes fiados</h2>
                  <p style={{ fontSize: '11.5px', color: theme.textSecondary, margin: '3px 0 0' }}>
                    {isOwner ? 'Todos los fiados y métodos de pago' : 'Tus cortes fiados por cobrar'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTab('inicio')}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: `1px solid ${theme.borderStrong}`,
                    backgroundColor: theme.cardSolid,
                    color: theme.textPrimary,
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ← Inicio
                </button>
              </div>

              {/* Resumen de Efectivo, Transferencia y Fiado */}
              <section
                className="card-spring-in"
                style={{
                  background: theme.heroCard,
                  border: `1.5px solid ${theme.heroBorder}`,
                  borderRadius: '20px',
                  padding: '16px',
                  boxShadow: theme.heroShadow,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11.5px', fontWeight: 800, color: theme.heroLabel, textTransform: 'uppercase' }}>
                    Total fiado por cobrar
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      color: theme.heroPillText,
                      background: theme.heroPillBg,
                      border: `1px solid ${theme.heroPillBorder}`,
                      padding: '3px 9px',
                      borderRadius: '999px',
                    }}
                  >
                    {fiadoList.length} {fiadoList.length === 1 ? 'corte fiado' : 'cortes fiados'}
                  </span>
                </div>

                <div style={{ fontSize: '26px', fontWeight: 900, color: theme.heroAmountColor }}>
                  {renderMoney(totalFiado)}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                  <div style={{ background: theme.heroSubCard, border: `1px solid ${theme.heroSubBorder}`, borderRadius: '11px', padding: '8px' }}>
                    <div style={{ fontSize: '10px', color: theme.heroMuted, fontWeight: 700 }}>Efectivo</div>
                    <div style={{ fontSize: '12.5px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                      {renderMoney(totalEfectivo)}
                    </div>
                  </div>
                  <div style={{ background: theme.heroSubCard, border: `1px solid ${theme.heroSubBorder}`, borderRadius: '11px', padding: '8px' }}>
                    <div style={{ fontSize: '10px', color: theme.heroMuted, fontWeight: 700 }}>Transferencia</div>
                    <div style={{ fontSize: '12.5px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                      {renderMoney(totalTransferencia)}
                    </div>
                  </div>
                  <div style={{ background: theme.heroSubCard, border: `1px solid ${theme.heroSubBorder}`, borderRadius: '11px', padding: '8px' }}>
                    <div style={{ fontSize: '10px', color: theme.heroMuted, fontWeight: 700 }}>Fiado</div>
                    <div style={{ fontSize: '12.5px', fontWeight: 900, color: theme.heroSubValue, marginTop: '2px' }}>
                      {renderMoney(totalFiado)}
                    </div>
                  </div>
                </div>
              </section>

              {/* A quiénes se les debe cobrar y cuánto en total */}
              <section
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.borderStrong}`,
                  borderRadius: '18px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  boxShadow: theme.cardShadow,
                }}
              >
                <div style={{ fontSize: '14px', fontWeight: 800 }}>
                  Clientes que deben cobrar ({debtorsList.length})
                </div>
                {debtorsList.length === 0 ? (
                  <div style={{ fontSize: '12px', color: theme.textMuted }}>
                    No hay clientes con cortes fiados pendientes.
                  </div>
                ) : (
                  debtorsList.map((d) => (
                    <div
                      key={d.clientName}
                      style={{
                        backgroundColor: theme.cardSubtle,
                        border: `1px solid ${theme.border}`,
                        borderRadius: '12px',
                        padding: '10px 12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: 800 }}>{d.clientName}</div>
                        <div style={{ fontSize: '11px', color: theme.textSecondary }}>
                          {d.cutsCount} {d.cutsCount === 1 ? 'corte fiado' : 'cortes fiados'}
                        </div>
                      </div>
                      <strong style={{ fontSize: '15px', fontWeight: 900, color: theme.danger }}>
                        {renderMoney(d.totalOwed)}
                      </strong>
                    </div>
                  ))
                )}
              </section>

              {/* Detalle de cada corte fiado */}
              {fiadoList.map((svc) => (
                <div
                  key={svc.id}
                  style={{
                    background: theme.card,
                    border: `1px solid ${theme.border}`,
                    borderRadius: '16px',
                    padding: '13px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    boxShadow: theme.cardShadow,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 800 }}>
                        #{svc.ticketNumber} • {svc.serviceName}
                      </div>
                      <div style={{ fontSize: '12px', color: theme.danger, fontWeight: 800, marginTop: '2px' }}>
                        Cliente: {svc.clientName || 'Sin nombre'}
                      </div>
                      <div style={{ fontSize: '11px', color: theme.textSecondary, marginTop: '2px' }}>
                        {svc.barberName || svc.barberUsername} • {formatDateTimeLabel(svc.createdAt)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <strong style={{ fontSize: '15px', fontWeight: 900, color: theme.danger }}>
                        {renderMoney(svc.price)}
                      </strong>
                      {canModifyRecord(svc) && (
                        <button
                          type="button"
                          onClick={() => setServiceToDelete(svc)}
                          title="Eliminar corte fiado"
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '8px',
                            border: `1px solid ${theme.danger}`,
                            backgroundColor: theme.dangerBg,
                            color: theme.danger,
                            fontSize: '12px',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>

                  {canModifyRecord(svc) && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmFiadoTarget({
                            svcId: svc.id,
                            payMethod: 'Efectivo',
                            label: `#${svc.ticketNumber} • ${svc.clientName || svc.serviceName} (${formatMoney(svc.price)})`,
                          })
                        }
                        style={{
                          padding: '8px',
                          borderRadius: '10px',
                          border: `1px solid ${theme.success}`,
                          backgroundColor: theme.successBg,
                          color: theme.success,
                          fontSize: '11.5px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Cobrado en Efectivo
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmFiadoTarget({
                            svcId: svc.id,
                            payMethod: 'Transferencia',
                            label: `#${svc.ticketNumber} • ${svc.clientName || svc.serviceName} (${formatMoney(svc.price)})`,
                          })
                        }
                        style={{
                          padding: '8px',
                          borderRadius: '10px',
                          border: `1px solid ${theme.borderStrong}`,
                          background: theme.silverSoft,
                          color: theme.textPrimary,
                          fontSize: '11.5px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Cobrado en Transferencia
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })()}

        {/* ================= PANTALLA ESTADÍSTICAS (ADMINISTRADOR Y BARBERO) ================= */}
        {activeTab === 'estadisticas' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0 }}>
                    {isOwner ? 'Estadísticas' : 'Tus ingresos'}
                  </h2>

                </div>
                <div style={{ fontSize: '11.5px', color: theme.silverText, fontWeight: 700, marginTop: '2px' }}>
                  {periodStats.rangeLabel}
                </div>
              </div>

              {isOwner && (
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={openNewExpenseModal}
                    style={{
                      padding: '8px 11px',
                      borderRadius: '11px',
                      border: `1px solid ${theme.danger}`,
                      background: theme.dangerBg,
                      color: theme.danger,
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    + Gasto
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadStatsPDF}
                    style={{
                      padding: '8px 11px',
                      borderRadius: '11px',
                      border: `1px solid ${theme.silverBorder}`,
                      background: theme.silverBadgeBg,
                      color: theme.silverBadgeText,
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    PDF
                  </button>
                </div>
              )}
            </div>

            {/* Selectores de período para Admin y Barbero: Hoy, 7d, 15d, Mes, Todo */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '4px' }}>
              {[
                { id: 'hoy', label: 'Hoy' },
                { id: 'semana', label: '7 días' },
                { id: 'quincena', label: '15 días' },
                { id: 'mes', label: 'Mes' },
                { id: 'todo', label: 'Todo' },
              ].map((p) => {
                const active = statsPeriod === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setStatsPeriod(p.id);
                      if (p.id !== 'mes') setShowMonthPicker(false);
                    }}
                    style={{
                      padding: '8px 3px',
                      borderRadius: '10px',
                      border: active ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                      background: active ? theme.silverBadgeBg : theme.cardSubtle,
                      color: active ? theme.silverBadgeText : theme.textSecondary,
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {statsPeriod === 'mes' && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowMonthPicker((v) => !v)}
                  style={{
                    padding: '4px 9px',
                    borderRadius: '8px',
                    border: `1px solid ${theme.borderStrong}`,
                    background: theme.silverSoft,
                    color: theme.textPrimary,
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Elegir mes
                </button>

                {showMonthPicker ? (
                  <select
                    value={selectedStatsMonth}
                    onChange={(e) => {
                      setSelectedStatsMonth(e.target.value);
                      setShowMonthPicker(false);
                    }}
                    style={{
                      ...baseInputStyle,
                      width: 'auto',
                      padding: '4px 8px',
                      fontSize: '11px',
                      fontWeight: 700,
                      borderRadius: '8px',
                    }}
                  >
                    {Array.from({ length: 12 }, (_, i) => {
                      const mNum = String(i + 1).padStart(2, '0');
                      const val = `2026-${mNum}`;
                      const lbl = new Date(2026, i, 1).toLocaleDateString('es-CO', {
                        month: 'long',
                        year: 'numeric',
                      });
                      return (
                        <option key={val} value={val}>
                          {lbl.charAt(0).toUpperCase() + lbl.slice(1)}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <span style={{ fontSize: '11.5px', fontWeight: 800, color: theme.textSecondary }}>
                    {(() => {
                      const [yr, mo] = String(selectedStatsMonth || '2026-12').split('-').map(Number);
                      const mLbl = new Date(yr || 2026, (mo || 12) - 1, 1).toLocaleDateString('es-CO', {
                        month: 'long',
                        year: 'numeric',
                      });
                      return mLbl.charAt(0).toUpperCase() + mLbl.slice(1);
                    })()}
                  </span>
                )}
              </div>
            )}

            {/* Tarjetas financieras */}
            {isOwner ? (
              <section
                className="card-spring-in"
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.border}`,
                  borderRadius: '18px',
                  padding: '14px',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  boxShadow: theme.cardShadow,
                }}
              >
                <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.border}`, borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: theme.textSecondary }}>Ingresos generados</div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '3px', color: theme.success }}>
                    {renderMoney(periodStats.grossIncome)}
                  </div>
                </div>

                <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.border}`, borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: theme.textSecondary }}>Pago a barberos (%)</div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '3px', color: theme.danger }}>
                    -{renderMoney(periodStats.totalBarberPayout)}
                  </div>
                </div>

                <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.border}`, borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: theme.textSecondary }}>Gastos barbería</div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '3px', color: theme.danger }}>
                    -{renderMoney(periodStats.totalExpenses)}
                  </div>
                </div>

                <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.borderStrong}`, borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: theme.textSecondary }}>Balance neto local</div>
                  <div
                    style={{
                      fontSize: '17px',
                      fontWeight: 900,
                      marginTop: '3px',
                      color: periodStats.netBalance >= 0 ? theme.success : theme.danger,
                    }}
                  >
                    {renderMoney(periodStats.netBalance)}
                  </div>
                </div>
              </section>
            ) : (
              <section
                className="card-spring-in"
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.border}`,
                  borderRadius: '18px',
                  padding: '14px',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  boxShadow: theme.cardShadow,
                }}
              >
                <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.border}`, borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: theme.textSecondary }}>Generado en período</div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '3px', color: theme.success }}>
                    {renderMoney(periodStats.grossIncome)}
                  </div>
                </div>

                <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.borderStrong}`, borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: theme.textSecondary }}>
                    Tu ganancia ({summaryMetrics.myPct}%)
                  </div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '3px', color: theme.success }}>
                    {renderMoney(periodStats.totalBarberPayout)}
                  </div>
                </div>

                <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.border}`, borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: theme.textSecondary }}>Tus cortes</div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '3px' }}>
                    {periodStats.cutsCount}
                  </div>
                </div>

                <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.border}`, borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '11px', color: theme.textSecondary }}>Tu comisión</div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '3px' }}>
                    {summaryMetrics.myPct}%
                  </div>
                </div>
              </section>
            )}

            {/* Cierre de caja hoy (debajo de las 4 métricas y arriba de Reparto 50/50 — sin gastos) */}
            {isOwner && (() => {
              let hoyEfec = 0;
              let hoyTransf = 0;
              let hoyFiado = 0;
              data.services.forEach((s) => {
                if (!s.createdAt || getLocalDayKey(new Date(s.createdAt)) !== currentDayKey) return;
                const pmL = String(s.paymentMethod || 'Efectivo').trim().toLowerCase();
                const val = Number(s.price) || 0;
                if (pmL === 'fiado') hoyFiado += val;
                else if (pmL.includes('transf')) hoyTransf += val;
                else hoyEfec += val;
              });
              const totalAEntregarHoy = hoyEfec + hoyTransf;

              return (
                <CollapsibleSection
                  title="Cierre de caja hoy"
                  subtitle={`A entregar hoy: ${renderMoney(totalAEntregarHoy)} • Toca para abrir`}
                  isOpen={openStatsBlocks.cierreCaja}
                  onToggle={() =>
                    setOpenStatsBlocks((prev) => ({ ...prev, cierreCaja: !prev.cierreCaja }))
                  }
                  theme={theme}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px' }}>
                    <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.borderStrong}`, borderRadius: '10px', padding: '7px' }}>
                      <div style={{ fontSize: '9.5px', color: theme.textMuted }}>A entregar</div>
                      <div style={{ fontSize: '12px', fontWeight: 900, color: theme.success, marginTop: '2px' }}>
                        {renderMoney(totalAEntregarHoy)}
                      </div>
                    </div>
                    <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.border}`, borderRadius: '10px', padding: '7px' }}>
                      <div style={{ fontSize: '9.5px', color: theme.textMuted }}>Efectivo</div>
                      <div style={{ fontSize: '12px', fontWeight: 900, color: theme.success, marginTop: '2px' }}>
                        {renderMoney(hoyEfec)}
                      </div>
                    </div>
                    <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.border}`, borderRadius: '10px', padding: '7px' }}>
                      <div style={{ fontSize: '9.5px', color: theme.textMuted }}>Transf.</div>
                      <div style={{ fontSize: '12px', fontWeight: 900, color: theme.textPrimary, marginTop: '2px' }}>
                        {renderMoney(hoyTransf)}
                      </div>
                    </div>
                    <div style={{ backgroundColor: theme.cardSubtle, border: `1px solid ${theme.border}`, borderRadius: '10px', padding: '7px' }}>
                      <div style={{ fontSize: '9.5px', color: theme.textMuted }}>Fiado hoy</div>
                      <div style={{ fontSize: '12px', fontWeight: 900, color: theme.danger, marginTop: '2px' }}>
                        {renderMoney(hoyFiado)}
                      </div>
                    </div>
                  </div>
                </CollapsibleSection>
              );
            })()}

            {/* Reparto 50/50 entre los 2 Administradores / Dueños */}
            {isOwner && (
              <section
                className="card-spring-in"
                style={{
                  background: theme.heroCard,
                  border: `1.5px solid ${theme.heroBorder}`,
                  borderRadius: '18px',
                  padding: '15px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  boxShadow: theme.heroShadow,
                }}
              >
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 900, color: theme.heroTitleColor }}>
                    Reparto 50% / 50% entre dueños
                  </div>
                  <div style={{ fontSize: '11px', color: theme.heroMuted }}>
                    Sobre el balance neto del local ({renderMoney(periodStats.netBalance)})
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {periodStats.ownerShares.map((ow) => (
                    <div
                      key={ow.id}
                      style={{
                        background: theme.heroSubCard,
                        border: `1px solid ${theme.heroSubBorder}`,
                        borderRadius: '14px',
                        padding: '11px 12px',
                      }}
                    >
                      <div style={{ fontSize: '11px', color: theme.heroMuted, fontWeight: 700 }}>
                        {ow.name} ({ow.pct}%)
                      </div>
                      <div
                        style={{
                          fontSize: '16px',
                          fontWeight: 900,
                          color: ow.amount >= 0 ? theme.success : theme.danger,
                          marginTop: '3px',
                        }}
                      >
                        {renderMoney(ow.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Cobro semanal a barberos (minimizable, debajo de Reparto 50/50) */}
            {isOwner && (
              <CollapsibleSection
                title="Cobro semanal a barberos"
                subtitle={`${weeklyCycleInfo.payDayName} • Toca para abrir`}
                isOpen={openStatsBlocks.repartoWeekly}
                onToggle={() =>
                  setOpenStatsBlocks((prev) => ({ ...prev, repartoWeekly: !prev.repartoWeekly }))
                }
                theme={theme}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '11px', color: theme.textSecondary }}>
                    {weeklyCycleInfo.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigateTab('config', 'cobroSemanal')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: theme.silverText,
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Cambiar día
                  </button>
                </div>

                {periodStats.weeklyPayoutRows.map((row) => (
                  <div
                    key={row.username}
                    style={{
                      backgroundColor: theme.cardSubtle,
                      border: `1px solid ${row.isPaid ? theme.success : theme.border}`,
                      borderRadius: '13px',
                      padding: '11px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: 800 }}>
                          {row.name}
                        </div>
                        <div style={{ fontSize: '11px', color: theme.textSecondary }}>
                          {row.weekCuts} {row.weekCuts === 1 ? 'corte' : 'cortes'} • Generó:{' '}
                          <strong style={{ color: theme.success }}>{renderMoney(row.weekGen)}</strong>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleBarberWeeklyPaid(row.username)}
                        style={{
                          padding: '7px 11px',
                          borderRadius: '10px',
                          border: row.isPaid ? `1px solid ${theme.success}` : `1px solid ${theme.silverBorder}`,
                          background: row.isPaid ? theme.successBg : theme.silverBadgeBg,
                          color: row.isPaid ? theme.success : theme.silverBadgeText,
                          fontSize: '11.5px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {row.isPaid ? 'Ya pagado ✓' : 'Marcar pagado'}
                      </button>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px' }}>
                      <span style={{ color: theme.textSecondary }}>A pagar esta semana ({row.pct}%):</span>
                      <strong style={{ fontSize: '14.5px', fontWeight: 900, color: row.isPaid ? theme.textMuted : theme.danger }}>
                        {renderMoney(row.weekPay)}
                      </strong>
                    </div>
                  </div>
                ))}
              </CollapsibleSection>
            )}

            {/* Resumen por barbero (minimizable) */}
            <CollapsibleSection
              title={isOwner ? 'Barberos en período' : 'Tu resumen en período'}
              subtitle="Minimizado • Toca para abrir"
              isOpen={openStatsBlocks.barberosDetalle}
              onToggle={() =>
                setOpenStatsBlocks((prev) => ({ ...prev, barberosDetalle: !prev.barberosDetalle }))
              }
              theme={theme}
            >
              {isOwner && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => navigateTab('config', 'barberosPct')}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: theme.silverText,
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    Ajustar %
                  </button>
                </div>
              )}

              {periodStats.barberRows.length === 0 ? (
                <div style={{ fontSize: '12px', color: theme.textMuted }}>
                  Sin cortes registrados en este período.
                </div>
              ) : (
                periodStats.barberRows.map((b) => {
                  const shareWidth =
                    periodStats.grossIncome > 0
                      ? Math.min(100, Math.round((b.generated / periodStats.grossIncome) * 100))
                      : 0;
                  return (
                    <div
                      key={b.username}
                      style={{
                        backgroundColor: theme.cardSubtle,
                        border: `1px solid ${theme.border}`,
                        borderRadius: '12px',
                        padding: '10px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '13px', fontWeight: 800 }}>
                          {b.name}
                        </span>
                        <span style={{ fontSize: '11.5px', color: theme.textSecondary, fontWeight: 700 }}>
                          {b.cutsCount} {b.cutsCount === 1 ? 'corte' : 'cortes'}
                        </span>
                      </div>

                      <div
                        style={{
                          width: '100%',
                          height: '6px',
                          borderRadius: '999px',
                          backgroundColor: theme.inputBg,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${shareWidth}%`,
                            height: '100%',
                            background: theme.success,
                            borderRadius: '999px',
                            transition: 'width 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                          }}
                        />
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: theme.textSecondary }}>
                        <span>
                          Generado: <strong style={{ color: theme.success }}>{renderMoney(b.generated)}</strong>
                        </span>
                        <span>
                          Ganancia: <strong style={{ color: theme.success }}>{renderMoney(b.barberEarned)}</strong>
                        </span>
                        {isOwner && (
                          <span>
                            Local: <strong>{renderMoney(b.shopEarned)}</strong>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </CollapsibleSection>



            {/* Diagrama de barras Ingresos vs Gastos con selector de período propio (Hoy, 7 días, Mes, Todo) */}
            <section
              className="card-spring-in"
              style={{
                background: theme.card,
                border: `1px solid ${theme.borderStrong}`,
                borderRadius: '18px',
                padding: '15px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                boxShadow: theme.cardShadow,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800 }}>
                    {isOwner ? 'Ingresos vs gastos' : 'Tus ingresos'}
                  </div>
                  <div style={{ fontSize: '11px', color: theme.textSecondary }}>
                    Ingresos: <strong style={{ color: theme.success }}>{renderMoney(periodStats.chartTotalIncome)}</strong>
                    {isOwner && (
                      <>
                        {' '}• Gastos: <strong style={{ color: theme.danger }}>{renderMoney(periodStats.chartTotalExpense)}</strong>
                      </>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '10px', fontSize: '10.5px', fontWeight: 700 }}>
                  <span style={{ color: theme.success }}>■ Ingresos</span>
                  {isOwner && <span style={{ color: theme.danger }}>■ Gastos</span>}
                </div>
              </div>

              {isOwner ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px' }}>
                  {[
                    { id: 'hoy', label: 'Hoy' },
                    { id: 'semana', label: '7 días' },
                    { id: 'todo', label: 'Todo' },
                  ].map((cp) => {
                    const active = chartPeriod === cp.id;
                    return (
                      <button
                        key={cp.id}
                        type="button"
                        onClick={() => setChartPeriod(cp.id)}
                        style={{
                          padding: '6px 4px',
                          borderRadius: '8px',
                          border: active ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                          background: active ? theme.silverBadgeBg : theme.cardSubtle,
                          color: active ? theme.silverBadgeText : theme.textSecondary,
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {cp.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                  <span
                    style={{
                      padding: '5px 10px',
                      borderRadius: '8px',
                      border: `1.5px solid ${theme.borderStrong}`,
                      background: theme.silverBadgeBg,
                      color: theme.silverBadgeText,
                      fontSize: '11px',
                      fontWeight: 800,
                    }}
                  >
                    7 días
                  </span>
                </div>
              )}

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${Math.max(1, periodStats.chartBars.length)}, 1fr)`,
                  gap: '6px',
                  alignItems: 'end',
                  height: '132px',
                  paddingTop: '14px',
                  borderBottom: `1px solid ${theme.border}`,
                }}
              >
                {periodStats.chartBars.map((bar) => {
                  const incPct = Math.round((bar.income / periodStats.maxChartScale) * 100);
                  const expPct = Math.round((bar.expense / periodStats.maxChartScale) * 100);
                  return (
                    <div
                      key={bar.key}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        height: '100%',
                        gap: '4px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '9px',
                          fontWeight: 800,
                          color: bar.income > 0 ? theme.success : theme.textMuted,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatCompactBarMoney(bar.income, hideAmounts)}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '76px' }}>
                        <div
                          style={{
                            width: isOwner ? '10px' : '16px',
                            height: `${bar.income > 0 ? Math.max(8, incPct) : 2}%`,
                            backgroundColor: theme.success,
                            borderRadius: '4px 4px 0 0',
                            transition: 'height 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                          }}
                        />
                        {isOwner && (
                          <div
                            style={{
                              width: '10px',
                              height: `${bar.expense > 0 ? Math.max(8, expPct) : 2}%`,
                              backgroundColor: theme.danger,
                              borderRadius: '4px 4px 0 0',
                              transition: 'height 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                            }}
                          />
                        )}
                      </div>
                      <span style={{ fontSize: '10px', color: theme.textMuted, whiteSpace: 'nowrap' }}>
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Gastos de la barbería (Muestra solo los primeros 5 y luego botón "Ver todos los gastos") */}
            {isOwner && (
              <section
                className="card-spring-in"
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.border}`,
                  borderRadius: '18px',
                  padding: '15px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  boxShadow: theme.cardShadow,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 800 }}>Gastos de la barbería</div>
                    <div style={{ fontSize: '11px', color: theme.textSecondary }}>
                      {sortedAllExpenses.length > 5
                        ? `Últimos 5 de ${sortedAllExpenses.length}`
                        : `${sortedAllExpenses.length} registrados`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openNewExpenseModal}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '9px',
                      border: `1px solid ${theme.danger}`,
                      background: theme.dangerBg,
                      color: theme.danger,
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    + Registrar gasto
                  </button>
                </div>

                {periodStats.expenseBreakdown.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: theme.textSecondary }}>
                      Resumen por categoría:
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {periodStats.expenseBreakdown.map(([tp, amt]) => (
                        <div
                          key={tp}
                          style={{
                            backgroundColor: theme.cardSubtle,
                            border: `1px solid ${theme.border}`,
                            borderRadius: '10px',
                            padding: '6px 10px',
                            fontSize: '11.5px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                        >
                          <span style={{ fontWeight: 700 }}>{tp}:</span>
                          <strong style={{ color: theme.danger }}>-{renderMoney(amt)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {sortedAllExpenses.length === 0 ? (
                  <div style={{ fontSize: '12px', color: theme.textMuted }}>
                    Sin gastos registrados aún.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {sortedAllExpenses.slice(0, 5).map((exp) => (
                      <div
                        key={exp.id}
                        onClick={() => setSelectedExpenseDetail(exp)}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px',
                          backgroundColor: theme.cardSubtle,
                          border: `1px solid ${theme.border}`,
                          borderRadius: '11px',
                          padding: '9px 11px',
                          cursor: 'pointer',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 800 }}>
                            {exp.type} {exp.description ? `• ${exp.description}` : ''}
                          </div>
                          <div style={{ fontSize: '11px', color: theme.textMuted }}>
                            {formatDateTimeLabel(exp.createdAt)} • Toca para ver detalle
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <strong style={{ fontSize: '13px', color: theme.danger }}>
                            -{renderMoney(exp.amount)}
                          </strong>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpenseToDelete(exp);
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: theme.danger,
                              fontSize: '14px',
                              cursor: 'pointer',
                            }}
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}

                    {sortedAllExpenses.length > 5 && (
                      <button
                        type="button"
                        onClick={() => navigateTab('gastos')}
                        style={{
                          width: '100%',
                          marginTop: '4px',
                          padding: '11px',
                          borderRadius: '12px',
                          border: `1.5px solid ${theme.borderStrong}`,
                          background: theme.silverSoft,
                          color: theme.textPrimary,
                          fontSize: '12.5px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Ver todos los gastos ({sortedAllExpenses.length})
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* ================= PANTALLA TODOS LOS GASTOS DE LA BARBERÍA (SOLO ADMINISTRADOR) ================= */}
        {activeTab === 'gastos' && isOwner && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0 }}>Gastos de la barbería</h2>
                <p style={{ fontSize: '12px', color: theme.textSecondary, margin: '3px 0 0' }}>
                  Mostrando {displayedAllExpenses.length} de {filteredAllExpenses.length} gastos
                </p>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={openNewExpenseModal}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '10px',
                    border: `1px solid ${theme.danger}`,
                    backgroundColor: theme.dangerBg,
                    color: theme.danger,
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  + Gasto
                </button>
                <button
                  type="button"
                  onClick={() => navigateTab('estadisticas')}
                  style={{
                    padding: '8px 11px',
                    borderRadius: '10px',
                    border: `1px solid ${theme.borderStrong}`,
                    backgroundColor: theme.cardSolid,
                    color: theme.textPrimary,
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  ← Volver
                </button>
              </div>
            </div>

            <div
              style={{
                background: theme.card,
                border: `1px solid ${theme.border}`,
                borderRadius: '16px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                boxShadow: theme.cardShadow,
              }}
            >
              <input
                type="text"
                placeholder="Buscar gasto o detalle..."
                value={expenseSearch}
                onChange={(e) => {
                  setExpenseSearch(e.target.value);
                  setAllExpensesLimit(12);
                }}
                style={baseInputStyle}
              />

              <select
                value={expenseTypeFilter}
                onChange={(e) => {
                  setExpenseTypeFilter(e.target.value);
                  setAllExpensesLimit(12);
                }}
                style={baseInputStyle}
              >
                <option value="todos">Todas las categorías</option>
                {(data.expenseTypes || INITIAL_EXPENSE_TYPES).map((tp) => (
                  <option key={tp} value={tp}>
                    {tp}
                  </option>
                ))}
              </select>
            </div>

            {displayedAllExpenses.length === 0 ? (
              <div
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.border}`,
                  borderRadius: '16px',
                  padding: '22px',
                  textAlign: 'center',
                  color: theme.textMuted,
                  fontSize: '13px',
                }}
              >
                No hay gastos con estos filtros.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {displayedAllExpenses.map((exp, idx, arr) => {
                  const curDay = getLocalDayKey(new Date(exp.createdAt || Date.now()));
                  const prevDay =
                    idx > 0 ? getLocalDayKey(new Date(arr[idx - 1].createdAt || Date.now())) : null;
                  const showDiv = idx === 0 || curDay !== prevDay;

                  return (
                    <React.Fragment key={exp.id}>
                      {showDiv && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: idx === 0 ? '2px' : '4px' }}>
                          <span
                            style={{
                              fontSize: '11px',
                              fontWeight: 800,
                              color: theme.silverText,
                              background: theme.silverSoft,
                              border: `1px solid ${theme.borderStrong}`,
                              padding: '3px 10px',
                              borderRadius: '999px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {formatDateDividerLabel(exp.createdAt)}
                          </span>
                          <div style={{ flex: 1, height: '1px', backgroundColor: theme.border }} />
                        </div>
                      )}

                      <div
                        onClick={() => setSelectedExpenseDetail(exp)}
                        className="card-spring-in"
                        style={{
                          animationDelay: `${Math.min(idx, 6) * 0.035}s`,
                          background: theme.card,
                          border: `1px solid ${theme.border}`,
                          borderRadius: '16px',
                          padding: '13px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          boxShadow: theme.cardShadow,
                          cursor: 'pointer',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '14px', fontWeight: 800 }}>
                            {exp.type}
                          </div>
                          {exp.description && (
                            <div style={{ fontSize: '12px', color: theme.textSecondary, marginTop: '2px' }}>
                              {exp.description}
                            </div>
                          )}
                          <div style={{ fontSize: '11px', color: theme.textMuted, marginTop: '2px' }}>
                            {formatDateTimeLabel(exp.createdAt)} • Toca para ver detalle
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <strong style={{ fontSize: '15px', color: theme.danger }}>
                            -{renderMoney(exp.amount)}
                          </strong>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpenseToDelete(exp);
                            }}
                            style={{
                              padding: '6px 9px',
                              borderRadius: '8px',
                              border: `1px solid ${theme.danger}`,
                              backgroundColor: theme.dangerBg,
                              color: theme.danger,
                              fontSize: '11.5px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}

                {filteredAllExpenses.length > displayedAllExpenses.length && (
                  <button
                    type="button"
                    onClick={() => setAllExpensesLimit((prev) => prev + 15)}
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '14px',
                      border: `1.5px solid ${theme.borderStrong}`,
                      background: theme.silverSoft,
                      color: theme.textPrimary,
                      fontSize: '13px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Ver más ({filteredAllExpenses.length - displayedAllExpenses.length} gastos más)
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= PANTALLA COBRO SEMANAL A BARBEROS (DESDE 3 RAYITAS) ================= */}
        {activeTab === 'cobro_semanal' && isOwner && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0 }}>Cobro semanal a barberos</h2>
                <p style={{ fontSize: '11.5px', color: theme.textSecondary, margin: '3px 0 0' }}>
                  {weeklyCycleInfo.label} • Día de cobro: {weeklyCycleInfo.payDayName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTab('inicio')}
                style={{
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.borderStrong}`,
                  backgroundColor: theme.cardSolid,
                  color: theme.textPrimary,
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ← Inicio
              </button>
            </div>

            {periodStats.weeklyPayoutRows.map((row) => (
              <div
                key={row.username}
                className="card-spring-in"
                style={{
                  background: theme.card,
                  border: `1px solid ${row.isPaid ? theme.success : theme.borderStrong}`,
                  borderRadius: '16px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  boxShadow: theme.cardShadow,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '14.5px', fontWeight: 800 }}>{row.name}</div>
                    <div style={{ fontSize: '11.5px', color: theme.textSecondary }}>
                      {row.weekCuts} {row.weekCuts === 1 ? 'corte' : 'cortes'} • Generó:{' '}
                      <strong style={{ color: theme.success }}>{renderMoney(row.weekGen)}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleBarberWeeklyPaid(row.username)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '10px',
                      border: row.isPaid ? `1px solid ${theme.success}` : `1px solid ${theme.silverBorder}`,
                      background: row.isPaid ? theme.successBg : theme.silverBadgeBg,
                      color: row.isPaid ? theme.success : theme.silverBadgeText,
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {row.isPaid ? 'Ya pagado ✓' : 'Marcar pagado'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                  <span style={{ color: theme.textSecondary }}>A pagar esta semana ({row.pct}%):</span>
                  <strong style={{ fontSize: '15.5px', fontWeight: 900, color: row.isPaid ? theme.textMuted : theme.danger }}>
                    {renderMoney(row.weekPay)}
                  </strong>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ================= PANTALLA CONFIGURACIÓN ================= */}
        {activeTab === 'config' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0 }}>
                {isOwner ? 'Configuración' : 'Apariencia y sesión'}
              </h2>
              <button
                type="button"
                onClick={() => navigateTab('inicio')}
                style={{
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.borderStrong}`,
                  backgroundColor: theme.cardSolid,
                  color: theme.textPrimary,
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ← Inicio
              </button>
            </div>

            {cloudAuthError && (
              <div
                style={{
                  background: theme.card,
                  border: `1.5px solid ${theme.danger}`,
                  borderRadius: '18px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  boxShadow: theme.cardShadow,
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 900, color: theme.danger }}>
                  Conexión entre celulares bloqueada (401)
                </div>
                <div style={{ fontSize: '11.5px', color: theme.textSecondary, lineHeight: 1.4 }}>
                  Para que el barbero registre en un celular y el administrador lo vea en otro celular, Supabase debe permitir acceso a <strong>kanner_stilo_sync</strong>. Puedes pegar aquí tu clave <strong>anon</strong> pública (JWT <code>eyJ...</code>) o habilitar políticas RLS en Supabase:
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    placeholder="Pega clave anon de Supabase (eyJ...)"
                    value={customAnonKey}
                    onChange={(e) => setCustomAnonKey(e.target.value)}
                    style={{ ...baseInputStyle, flex: 1, fontSize: '12px', padding: '8px 10px' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        localStorage.setItem('kanner_stilo_custom_anon_key_v1', customAnonKey.trim());
                      } catch {
                        // Ignorar
                      }
                      window.location.reload();
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '10px',
                      border: `1px solid ${theme.silverBorder}`,
                      background: theme.silverBadgeBg,
                      color: theme.silverBadgeText,
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Aplicar
                  </button>
                </div>
                <div
                  style={{
                    backgroundColor: theme.cardSubtle,
                    border: `1px solid ${theme.border}`,
                    borderRadius: '10px',
                    padding: '8px 10px',
                    fontSize: '10.5px',
                    color: theme.textSecondary,
                    fontFamily: 'monospace',
                    wordBreak: 'break-word',
                  }}
                >
                  alter table public.kanner_stilo_sync enable row level security; create policy "public_all" on public.kanner_stilo_sync for all using (true) with check (true);
                </div>
              </div>
            )}

            <CollapsibleSection
              title="Apariencia en este teléfono"
              subtitle="Solo cambia en este dispositivo (Oscuro, Claro o Sistema)"
              isOpen={openCfg.apariencia}
              onToggle={() => toggleCfg('apariencia')}
              theme={theme}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                {[
                  { id: 'dark', label: 'Oscuro' },
                  { id: 'light', label: 'Claro' },
                  { id: 'system', label: 'Sistema' },
                ].map((opt) => {
                  const selected = deviceTheme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDeviceTheme(opt.id)}
                      style={{
                        padding: '10px 8px',
                        borderRadius: '12px',
                        border: selected ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                        background: selected ? theme.silverBadgeBg : theme.cardSubtle,
                        color: selected ? theme.silverBadgeText : theme.textPrimary,
                        fontWeight: 800,
                        fontSize: '13px',
                        cursor: 'pointer',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              title={isOwner ? 'Usuarios y contraseñas' : 'Mi sesión'}
              subtitle={
                isOwner
                  ? 'Crea usuarios y toca cada uno para ver o cambiar su PIN'
                  : `Activo: ${actorLabel}`
              }
              isOpen={openCfg.usuarios}
              onToggle={() => toggleCfg('usuarios')}
              theme={theme}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800 }}>{actorLabel}</div>
                  <div style={{ fontSize: '11.5px', color: theme.textSecondary }}>
                    Usuario: @{sessionUser?.username}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    padding: '9px 13px',
                    borderRadius: '10px',
                    border: `1px solid ${theme.danger}`,
                    backgroundColor: theme.dangerBg,
                    color: theme.danger,
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cerrar sesión
                </button>
              </div>

              {isOwner && (
                <>
                  <form
                    onSubmit={handleAddUser}
                    style={{
                      borderTop: `1px solid ${theme.border}`,
                      paddingTop: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                    }}
                  >
                    <div style={{ fontSize: '12px', fontWeight: 800 }}>
                      Agregar usuario y contraseña (PIN 6 dígitos):
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '7px' }}>
                      <input
                        type="text"
                        autoCapitalize="none"
                        placeholder="Usuario (ej: barbero3)"
                        value={newUserUsername}
                        onChange={(e) => setNewUserUsername(sanitizeUsernameInput(e.target.value))}
                        style={baseInputStyle}
                      />
                      <input
                        type="text"
                        placeholder="Nombre visible"
                        value={newUserDisplayName}
                        onChange={(e) => setNewUserDisplayName(e.target.value)}
                        style={baseInputStyle}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '7px' }}>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={6}
                        placeholder="PIN (6 números)"
                        value={newUserPin}
                        onChange={(e) => setNewUserPin(sanitizeSixDigitPin(e.target.value))}
                        style={{ ...baseInputStyle, fontWeight: 800, letterSpacing: '3px' }}
                      />
                      <select
                        value={newUserRole}
                        onChange={(e) => setNewUserRole(e.target.value)}
                        style={baseInputStyle}
                      >
                        <option value="trabajador">Barbero</option>
                        <option value="dueno">Administrador</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      style={{
                        width: '100%',
                        padding: '10px',
                        borderRadius: '10px',
                        border: `1px solid ${theme.silverBorder}`,
                        background: theme.silverBadgeBg,
                        color: theme.silverBadgeText,
                        fontSize: '12.5px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      + Guardar usuario
                    </button>
                  </form>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: theme.textSecondary }}>
                      Usuarios guardados (toca para abrir):
                    </div>
                    {(data.appUsers || []).map((u) => {
                      const isOpenUser = expandedUserId === u.id;
                      return (
                        <div
                          key={u.id}
                          style={{
                            backgroundColor: theme.cardSubtle,
                            border: `1px solid ${isOpenUser ? theme.borderStrong : theme.border}`,
                            borderRadius: '12px',
                            overflow: 'hidden',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedUserId(isOpenUser ? null : u.id)}
                            style={{
                              width: '100%',
                              padding: '9px 11px',
                              background: 'none',
                              border: 'none',
                              color: theme.textPrimary,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '8px',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <div>
                              <span style={{ fontSize: '12.5px', fontWeight: 800 }}>
                                @{u.username}
                              </span>
                              <span style={{ fontSize: '11px', color: theme.textSecondary, marginLeft: '6px' }}>
                                ({u.role === 'dueno' ? 'Administrador' : `Barbero ${u.commissionPct ?? 50}%`})
                                {u.active === false ? ' • Pausado' : ''}
                              </span>
                            </div>
                            <span style={{ fontSize: '12px', fontWeight: 800, color: theme.silverText }}>
                              {isOpenUser ? '−' : '+'}
                            </span>
                          </button>

                          {isOpenUser && (
                            <div
                              className="modal-pop-in"
                              style={{
                                padding: '0 11px 11px',
                                borderTop: `1px solid ${theme.border}`,
                                paddingTop: '9px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '7px',
                              }}
                            >
                              <div style={{ fontSize: '11.5px', color: theme.textSecondary }}>
                                Nombre: <strong>{u.displayName}</strong> • Contraseña / PIN: <strong>{u.pin}</strong>
                              </div>

                              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingPinUserId === u.id) {
                                      setEditingPinUserId(null);
                                      setEditingPinValue('');
                                    } else {
                                      setEditingPinUserId(u.id);
                                      setEditingPinValue(u.pin || '');
                                    }
                                  }}
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    border: `1px solid ${theme.borderStrong}`,
                                    backgroundColor: theme.inputBg,
                                    color: theme.textPrimary,
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Cambiar PIN
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserActive(u.id)}
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    border: `1px solid ${theme.border}`,
                                    backgroundColor: theme.inputBg,
                                    color: theme.textSecondary,
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  {u.active === false ? 'Activar' : 'Pausar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRequestDeleteUser(u.id)}
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    border: 'none',
                                    backgroundColor: theme.dangerBg,
                                    color: theme.danger,
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Eliminar
                                </button>
                              </div>

                              {editingPinUserId === u.id && (
                                <div style={{ display: 'flex', gap: '6px' }}>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    maxLength={6}
                                    placeholder="Nuevo PIN 6 dígitos"
                                    value={editingPinValue}
                                    onChange={(e) => setEditingPinValue(sanitizeSixDigitPin(e.target.value))}
                                    style={{ ...baseInputStyle, padding: '7px 9px', letterSpacing: '3px', fontWeight: 800 }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveUserPin(u.id)}
                                    style={{
                                      padding: '7px 11px',
                                      borderRadius: '9px',
                                      border: `1px solid ${theme.silverBorder}`,
                                      background: theme.silverBadgeBg,
                                      color: theme.silverBadgeText,
                                      fontSize: '11px',
                                      fontWeight: 800,
                                      cursor: 'pointer',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    Guardar
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </CollapsibleSection>

            {!isOwner && (
              <CollapsibleSection
                title="Qué mostrar en mi inicio"
                subtitle="Elige qué ves arriba y en los 3 cuadros de tu tarjeta"
                isOpen={true}
                onToggle={() => {}}
                theme={theme}
              >
                <div>
                  <label style={{ fontSize: '11px', color: theme.textSecondary, display: 'block', marginBottom: '4px' }}>
                    Monto principal arriba ("Generado por ti...")
                  </label>
                  <select
                    value={activeBarberPrefs.heroMainMode}
                    onChange={(e) => updateActiveBarberPref({ heroMainMode: e.target.value })}
                    style={baseInputStyle}
                  >
                    <option value="hoy">Todo lo generado hoy</option>
                    <option value="semana">Todo lo generado en la semana (7 días)</option>
                    <option value="mes">Todo lo generado en el mes</option>
                    <option value="tu_ganancia_hoy">Tu ganancia de hoy ({summaryMetrics.myPct}%)</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                  <div>
                    <label style={{ fontSize: '10px', color: theme.textSecondary, display: 'block', marginBottom: '3px' }}>
                      Cuadro 1
                    </label>
                    <select
                      value={activeBarberPrefs.card1Mode}
                      onChange={(e) => updateActiveBarberPref({ card1Mode: e.target.value })}
                      style={{ ...baseInputStyle, padding: '7px 6px', fontSize: '11.5px' }}
                    >
                      <option value="cortes_semana">Cortes semana</option>
                      <option value="cortes_hoy">Cortes hoy</option>
                      <option value="generado_mes">Generado mes</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '10px', color: theme.textSecondary, display: 'block', marginBottom: '3px' }}>
                      Cuadro 2
                    </label>
                    <select
                      value={activeBarberPrefs.card2Mode}
                      onChange={(e) => updateActiveBarberPref({ card2Mode: e.target.value })}
                      style={{ ...baseInputStyle, padding: '7px 6px', fontSize: '11.5px' }}
                    >
                      <option value="tu_pct_7d">Tu % (7d)</option>
                      <option value="generado_hoy">Generado hoy</option>
                      <option value="generado_mes">Generado mes</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '10px', color: theme.textSecondary, display: 'block', marginBottom: '3px' }}>
                      Cuadro 3
                    </label>
                    <select
                      value={activeBarberPrefs.card3Mode}
                      onChange={(e) => updateActiveBarberPref({ card3Mode: e.target.value })}
                      style={{ ...baseInputStyle, padding: '7px 6px', fontSize: '11.5px' }}
                    >
                      <option value="fiados">Fiados</option>
                      <option value="cortes_hoy">Cortes hoy</option>
                      <option value="tu_pct_mes">Tu % (mes)</option>
                    </select>
                  </div>
                </div>
              </CollapsibleSection>
            )}

            {isOwner && (
              <>
                <CollapsibleSection
                  title="Porcentaje de barberos"
                  subtitle="Minimizado • Toca para abrir y ajustar %"
                  isOpen={openCfg.barberosPct}
                  onToggle={() => toggleCfg('barberosPct')}
                  theme={theme}
                >
                  {(data.appUsers || [])
                    .filter((u) => u.role === 'trabajador')
                    .map((b) => (
                      <div
                        key={b.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          backgroundColor: theme.cardSubtle,
                          border: `1px solid ${theme.border}`,
                          borderRadius: '11px',
                          padding: '9px 11px',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 800 }}>{b.displayName || b.username}</div>
                          <div style={{ fontSize: '11px', color: theme.textSecondary }}>
                            @{b.username} • Local: {100 - (b.commissionPct ?? 50)}%
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', width: '92px' }}>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={3}
                            value={String(b.commissionPct ?? 0)}
                            onFocus={(e) => {
                              if (String(e.target.value) === '0') {
                                handleUpdateBarberPct(b.id, '');
                              }
                            }}
                            onChange={(e) => {
                              const digitsOnly = String(e.target.value || '').replace(/[^0-9]/g, '');
                              if (digitsOnly === '') {
                                handleUpdateBarberPct(b.id, 0);
                                return;
                              }
                              const stripped = digitsOnly.replace(/^0+(?=\d)/, '');
                              const clamped = Math.max(0, Math.min(100, Number(stripped)));
                              handleUpdateBarberPct(b.id, clamped);
                            }}
                            style={{ ...baseInputStyle, padding: '6px 8px', textAlign: 'right', fontWeight: 800 }}
                          />
                          <span style={{ fontWeight: 800, fontSize: '13px' }}>%</span>
                        </div>
                      </div>
                    ))}
                </CollapsibleSection>

                {/* Día de cobro semanal a barberos */}
                <CollapsibleSection
                  title="Día de cobro semanal"
                  subtitle={`Actual: Cada ${weeklyCycleInfo.payDayName}`}
                  isOpen={openCfg.cobroSemanal}
                  onToggle={() => toggleCfg('cobroSemanal')}
                  theme={theme}
                >
                  <div style={{ fontSize: '11.5px', color: theme.textSecondary }}>
                    Elige qué día inicia/se cobra el ciclo semanal de los barberos (por ejemplo, todos los lunes):
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {WEEKDAY_NAMES.map((dayName, idx) => {
                      const active = Number(data.weeklyPayDay) === idx;
                      return (
                        <button
                          key={dayName}
                          type="button"
                          onClick={() => {
                            setData((prev) => ({ ...prev, weeklyPayDay: idx }));
                            showToast(`Cobro semanal configurado: ${dayName}`);
                          }}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '999px',
                            border: active ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                            background: active ? theme.silverBadgeBg : theme.cardSubtle,
                            color: active ? theme.silverBadgeText : theme.textSecondary,
                            fontSize: '11.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {dayName}
                        </button>
                      );
                    })}
                  </div>
                </CollapsibleSection>

                <CollapsibleSection
                  title="Total generado (rango de días)"
                  subtitle={`Actual: ${heroTotalPeriodLabel}`}
                  isOpen={openCfg.totalDiasHero}
                  onToggle={() => toggleCfg('totalDiasHero')}
                  theme={theme}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {[
                      { days: 7, label: '7 días' },
                      { days: 15, label: '15 días' },
                      { days: 30, label: '30 días' },
                      { days: 90, label: '90 días' },
                      { days: 0, label: 'Todo el año / Histórico' },
                    ].map((opt) => {
                      const active = Number(data.heroTotalDays) === opt.days;
                      return (
                        <button
                          key={opt.days}
                          type="button"
                          onClick={() => {
                            setData((prev) => ({ ...prev, heroTotalDays: opt.days }));
                            showToast(`Total generado ajustado: ${opt.label}`);
                          }}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '999px',
                            border: active ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                            background: active ? theme.silverBadgeBg : theme.cardSubtle,
                            color: active ? theme.silverBadgeText : theme.textSecondary,
                            fontSize: '11.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', gap: '7px', alignItems: 'center' }}>
                    <input
                      type="number"
                      min="0"
                      max="3650"
                      placeholder="Cantidad de días (0 = todo)"
                      value={heroDaysInput}
                      onChange={(e) => setHeroDaysInput(e.target.value)}
                      style={{ ...baseInputStyle, flex: 1, fontWeight: 800 }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = Math.max(0, Math.round(Number(heroDaysInput) || 0));
                        setData((prev) => ({ ...prev, heroTotalDays: parsed }));
                        showToast(
                          parsed === 0
                            ? 'Total generado: Histórico completo'
                            : `Total generado: últimos ${parsed} días`
                        );
                      }}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: `1px solid ${theme.silverBorder}`,
                        background: theme.silverBadgeBg,
                        color: theme.silverBadgeText,
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Aplicar
                    </button>
                  </div>
                </CollapsibleSection>

                <CollapsibleSection
                  title="Métodos de pago (Efectivo, Transferencia, Fiado)"
                  subtitle={`${(data.paymentMethods || ['Efectivo', 'Transferencia', 'Fiado']).join(' • ')}`}
                  isOpen={openCfg.metodosPago}
                  onToggle={() => toggleCfg('metodosPago')}
                  theme={theme}
                >
                  <div style={{ fontSize: '11.5px', color: theme.textSecondary }}>
                    Configura las opciones disponibles al registrar un corte para administrador y barbero:
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {(data.paymentMethods || ['Efectivo', 'Transferencia', 'Fiado']).map((pm) => {
                      const totalPm = (data.paymentMethods || []).length;
                      return (
                        <span
                          key={pm}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 11px',
                            borderRadius: '999px',
                            background: theme.silverSoft,
                            border: `1px solid ${theme.borderStrong}`,
                            fontSize: '12px',
                            fontWeight: 800,
                          }}
                        >
                          <span>{pm}</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (totalPm <= 1) {
                                showToast('Debe quedar al menos un método de pago');
                                return;
                              }
                              setPaymentMethodToDelete(pm);
                            }}
                            title={`Eliminar ${pm}`}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: theme.danger,
                              cursor: 'pointer',
                              fontSize: '12px',
                              fontWeight: 900,
                              padding: '0 2px',
                            }}
                          >
                            ✕
                          </button>
                        </span>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = newPaymentMethodInput.trim();
                      if (!clean) return;
                      const existing = data.paymentMethods || ['Efectivo', 'Transferencia', 'Fiado'];
                      if (existing.some((x) => x.toLowerCase() === clean.toLowerCase())) {
                        setNewPaymentMethodInput('');
                        return;
                      }
                      setData((prev) => ({
                        ...prev,
                        paymentMethods: [...existing, clean],
                        updatedAt: new Date().toISOString(),
                      }));
                      setNewPaymentMethodInput('');
                      showToast(`Método de pago "${clean}" agregado`);
                    }}
                    style={{ display: 'flex', gap: '7px' }}
                  >
                    <input
                      type="text"
                      placeholder="Ej: Nequi / Daviplata..."
                      value={newPaymentMethodInput}
                      onChange={(e) => setNewPaymentMethodInput(e.target.value)}
                      style={{ ...baseInputStyle, flex: 1 }}
                    />
                    <button
                      type="submit"
                      style={{
                        padding: '9px 12px',
                        borderRadius: '10px',
                        border: `1px solid ${theme.silverBorder}`,
                        background: theme.silverBadgeBg,
                        color: theme.silverBadgeText,
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      + Agregar
                    </button>
                  </form>
                </CollapsibleSection>

                <CollapsibleSection
                  title="Tipos de gastos"
                  subtitle={`${(data.expenseTypes || []).length} categorías (arriendo, luz, gel...)`}
                  isOpen={openCfg.gastosTipos}
                  onToggle={() => toggleCfg('gastosTipos')}
                  theme={theme}
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = newExpenseTypeInput.trim();
                      if (!clean) return;
                      if ((data.expenseTypes || []).some((x) => x.toLowerCase() === clean.toLowerCase())) {
                        setNewExpenseTypeInput('');
                        return;
                      }
                      setData((prev) => ({
                        ...prev,
                        expenseTypes: [...(prev.expenseTypes || []), clean],
                      }));
                      setNewExpenseTypeInput('');
                      showToast(`Tipo de gasto "${clean}" agregado`);
                    }}
                    style={{ display: 'flex', gap: '7px' }}
                  >
                    <input
                      type="text"
                      placeholder="Ej: Cera / Limpieza / Gas..."
                      value={newExpenseTypeInput}
                      onChange={(e) => setNewExpenseTypeInput(e.target.value)}
                      style={{ ...baseInputStyle, flex: 1 }}
                    />
                    <button
                      type="submit"
                      style={{
                        padding: '9px 12px',
                        borderRadius: '10px',
                        border: `1px solid ${theme.silverBorder}`,
                        background: theme.silverBadgeBg,
                        color: theme.silverBadgeText,
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      + Agregar
                    </button>
                  </form>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {(data.expenseTypes || []).map((tp) => (
                      <span
                        key={tp}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 9px',
                          borderRadius: '999px',
                          background: theme.silverSoft,
                          border: `1px solid ${theme.border}`,
                          fontSize: '11.5px',
                          fontWeight: 700,
                        }}
                      >
                        <span>{tp}</span>
                        <button
                          type="button"
                          onClick={() => {
                            if ((data.expenseTypes || []).length <= 1) return;
                            setData((prev) => ({
                              ...prev,
                              expenseTypes: (prev.expenseTypes || []).filter((item) => item !== tp),
                            }));
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: theme.textSecondary,
                            cursor: 'pointer',
                            fontSize: '11px',
                            padding: 0,
                          }}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                </CollapsibleSection>

                <CollapsibleSection
                  title="Cortes rápidos"
                  subtitle={`${(data.servicePresets || []).length} accesos rápidos`}
                  isOpen={openCfg.servicios}
                  onToggle={() => toggleCfg('servicios')}
                  theme={theme}
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = newServicePreset.trim();
                      if (!clean) return;
                      if ((data.servicePresets || []).some((x) => x.toLowerCase() === clean.toLowerCase())) {
                        setNewServicePreset('');
                        return;
                      }
                      setData((prev) => ({
                        ...prev,
                        servicePresets: [...(prev.servicePresets || []), clean],
                        servicePresetPrices: {
                          ...(prev.servicePresetPrices || {}),
                          [clean]: (prev.servicePresetPrices && prev.servicePresetPrices[clean]) || 0,
                        },
                        updatedAt: new Date().toISOString(),
                      }));
                      setNewServicePreset('');
                      showToast(`Corte "${clean}" añadido`);
                    }}
                    style={{ display: 'flex', gap: '7px' }}
                  >
                    <input
                      type="text"
                      placeholder="Ej: Taper fade / Diseño..."
                      value={newServicePreset}
                      onChange={(e) => setNewServicePreset(e.target.value)}
                      style={{ ...baseInputStyle, flex: 1 }}
                    />
                    <button
                      type="submit"
                      style={{
                        padding: '9px 12px',
                        borderRadius: '10px',
                        border: `1px solid ${theme.silverBorder}`,
                        background: theme.silverBadgeBg,
                        color: theme.silverBadgeText,
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      + Agregar
                    </button>
                  </form>

                  <div
                    ref={presetListRef}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                      position: 'relative',
                      overflow: 'hidden',
                      padding: '2px 0',
                    }}
                  >
                    {(data.servicePresets || []).map((sp, spIdx) => {
                      const currentSpPrice = getPresetPrice(sp, data.servicePresetPrices);
                      const isDraggingThis = draggingPresetIdx === spIdx;
                      const rowStepPx = 53;

                      let passiveShiftY = 0;
                      if (draggingPresetIdx !== null && dragOverPresetIdx !== null && !isDraggingThis) {
                        if (draggingPresetIdx < dragOverPresetIdx && spIdx > draggingPresetIdx && spIdx <= dragOverPresetIdx) {
                          passiveShiftY = -rowStepPx;
                        } else if (draggingPresetIdx > dragOverPresetIdx && spIdx >= dragOverPresetIdx && spIdx < draggingPresetIdx) {
                          passiveShiftY = rowStepPx;
                        }
                      }

                      const commitReorder = (fromIdx, toIdx) => {
                        setData((prev) => {
                          const arr = [...(prev.servicePresets || [])];
                          if (
                            fromIdx === null ||
                            toIdx === null ||
                            fromIdx < 0 ||
                            toIdx < 0 ||
                            fromIdx >= arr.length ||
                            toIdx >= arr.length ||
                            fromIdx === toIdx
                          ) {
                            return prev;
                          }
                          const [moved] = arr.splice(fromIdx, 1);
                          arr.splice(toIdx, 0, moved);
                          return {
                            ...prev,
                            servicePresets: arr,
                            updatedAt: new Date().toISOString(),
                          };
                        });
                      };

                      const handleGripPointerDown = (e) => {
                        e.stopPropagation();
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // Ignorar
                        }
                        dragPresetStartYRef.current = e.clientY;
                        dragOverPresetIdxRef.current = spIdx;
                        setDraggingPresetIdx(spIdx);
                        setDragOverPresetIdx(spIdx);
                        setDragPresetOffsetY(0);
                      };

                      const handleGripPointerMove = (e) => {
                        if (draggingPresetIdx !== spIdx) return;
                        e.preventDefault();
                        const totalCount = (data.servicePresets || []).length;
                        const minDy = -spIdx * rowStepPx;
                        const maxDy = (totalCount - 1 - spIdx) * rowStepPx;
                        const rawDy = e.clientY - dragPresetStartYRef.current;
                        const clampedDy = Math.max(minDy, Math.min(maxDy, rawDy));
                        setDragPresetOffsetY(clampedDy);

                        const slotOffset = Math.round(clampedDy / rowStepPx);
                        const nextTargetIdx = Math.max(0, Math.min(totalCount - 1, spIdx + slotOffset));
                        if (nextTargetIdx !== dragOverPresetIdxRef.current) {
                          dragOverPresetIdxRef.current = nextTargetIdx;
                          setDragOverPresetIdx(nextTargetIdx);
                        }
                      };

                      const handleGripPointerUp = (e) => {
                        if (draggingPresetIdx !== spIdx) return;
                        try {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        } catch {
                          // Ignorar
                        }
                        const targetIdx = dragOverPresetIdxRef.current;
                        dragOverPresetIdxRef.current = null;
                        setDraggingPresetIdx(null);
                        setDragOverPresetIdx(null);
                        setDragPresetOffsetY(0);
                        if (targetIdx !== null && targetIdx !== spIdx) {
                          commitReorder(spIdx, targetIdx);
                        }
                      };

                      return (
                        <div
                          key={sp}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '8px',
                            backgroundColor: theme.cardSubtle,
                            border: isDraggingThis
                              ? `1.5px solid ${theme.silverText}`
                              : `1px solid ${theme.borderStrong}`,
                            borderRadius: '12px',
                            padding: '8px 10px',
                            transform: isDraggingThis
                              ? `translateY(${dragPresetOffsetY}px) scale(1.02)`
                              : `translateY(${passiveShiftY}px) scale(1)`,
                            zIndex: isDraggingThis ? 20 : 1,
                            boxShadow: isDraggingThis ? theme.heroShadow : 'none',
                            transition: isDraggingThis
                              ? 'box-shadow 0.15s ease'
                              : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                            <span
                              onPointerDown={handleGripPointerDown}
                              onPointerMove={handleGripPointerMove}
                              onPointerUp={handleGripPointerUp}
                              onPointerCancel={handleGripPointerUp}
                              title="Mantén y desliza para mover"
                              style={{
                                touchAction: 'none',
                                userSelect: 'none',
                                WebkitUserSelect: 'none',
                                cursor: isDraggingThis ? 'grabbing' : 'grab',
                                padding: '6px 6px',
                                borderRadius: '8px',
                                backgroundColor: theme.inputBg,
                                border: `1px solid ${theme.border}`,
                                fontSize: '14px',
                                lineHeight: 1,
                                color: theme.silverText,
                                fontWeight: 900,
                                flexShrink: 0,
                              }}
                            >
                              ⋮⋮
                            </span>
                            <span style={{ fontSize: '13px', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {sp}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={
                                presetPriceDrafts[sp] !== undefined
                                  ? presetPriceDrafts[sp]
                                  : currentSpPrice > 0
                                  ? Number(currentSpPrice).toLocaleString('es-CO')
                                  : '0'
                              }
                              onFocus={() => {
                                setPresetPriceDrafts((prev) => ({
                                  ...prev,
                                  [sp]: currentSpPrice > 0 ? String(currentSpPrice) : '',
                                }));
                              }}
                              onChange={(e) => {
                                const rawDigits = String(e.target.value || '').replace(/[^0-9]/g, '');
                                setPresetPriceDrafts((prev) => ({
                                  ...prev,
                                  [sp]: rawDigits,
                                }));
                                const numVal = rawDigits ? Number(rawDigits) : 0;
                                setData((prev) => ({
                                  ...prev,
                                  servicePresetPrices: {
                                    ...(prev.servicePresetPrices || {}),
                                    [sp]: numVal,
                                  },
                                  updatedAt: new Date().toISOString(),
                                }));
                              }}
                              onBlur={() => {
                                setPresetPriceDrafts((prev) => {
                                  const copy = { ...prev };
                                  delete copy[sp];
                                  return copy;
                                });
                              }}
                              style={{
                                ...baseInputStyle,
                                width: '100px',
                                padding: '5px 8px',
                                textAlign: 'right',
                                fontWeight: 800,
                                fontSize: '13px',
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if ((data.servicePresets || []).length <= 1) {
                                  showToast('Debe quedar al menos un corte rápido');
                                  return;
                                }
                                setPresetToDelete(sp);
                              }}
                              title="Eliminar corte"
                              style={{
                                width: '26px',
                                height: '26px',
                                borderRadius: '8px',
                                border: `1px solid ${theme.danger}`,
                                backgroundColor: theme.dangerBg,
                                color: theme.danger,
                                cursor: 'pointer',
                                fontSize: '12px',
                                fontWeight: 800,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CollapsibleSection>

                <CollapsibleSection
                  title="Copia de seguridad"
                  subtitle={
                    data.lastBackupAt
                      ? `Último: ${formatDateTimeLabel(data.lastBackupAt)}`
                      : 'Exportar o importar JSON'
                  }
                  isOpen={openCfg.respaldo}
                  onToggle={() => toggleCfg('respaldo')}
                  theme={theme}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={handleExportBackup}
                      style={{
                        padding: '10px',
                        borderRadius: '10px',
                        border: `1px solid ${theme.borderStrong}`,
                        background: theme.silverSoft,
                        color: theme.textPrimary,
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Exportar respaldo
                    </button>
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      style={{
                        padding: '10px',
                        borderRadius: '10px',
                        border: `1px solid ${theme.borderStrong}`,
                        background: theme.silverSoft,
                        color: theme.textPrimary,
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Importar respaldo
                    </button>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept="application/json"
                      onChange={handleImportBackup}
                      style={{ display: 'none' }}
                    />
                  </div>
                </CollapsibleSection>

                <div style={{ textAlign: 'center', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setResetStep(1)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: theme.textMuted,
                      fontSize: '11px',
                      textDecoration: 'underline',
                      cursor: 'pointer',
                    }}
                  >
                    Reiniciar datos de la barbería
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </main>

      {/* ================= MODAL DETALLE AL TOCAR UN GASTO ================= */}
      {selectedExpenseDetail && isOwner && (
        <div
          className="backdrop-fade-in"
          onClick={() => setSelectedExpenseDetail(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 74,
            backgroundColor: 'rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '18px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '375px',
              backgroundColor: theme.cardSolid,
              border: `1.5px solid ${theme.borderStrong}`,
              borderRadius: '22px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              boxShadow: theme.heroShadow,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, color: theme.danger, letterSpacing: '0.6px' }}>
                  DETALLE DEL GASTO
                </div>
                <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '2px' }}>
                  {selectedExpenseDetail.type}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExpenseDetail(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: theme.textSecondary,
                  fontSize: '18px',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                backgroundColor: theme.cardSubtle,
                border: `1px solid ${theme.border}`,
                borderRadius: '14px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
                fontSize: '13px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textSecondary }}>Valor del gasto:</span>
                <strong style={{ fontSize: '15px', fontWeight: 900, color: theme.danger }}>
                  -{renderMoney(selectedExpenseDetail.amount)}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                <span style={{ color: theme.textSecondary }}>Detalle / nota:</span>
                <strong style={{ textAlign: 'right' }}>
                  {selectedExpenseDetail.description || 'Sin nota adicional'}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textSecondary }}>Fecha y hora:</span>
                <strong>{formatDateTimeLabel(selectedExpenseDetail.createdAt)}</strong>
              </div>
              {selectedExpenseDetail.createdBy && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: theme.textSecondary }}>Registrado por:</span>
                  <strong>{selectedExpenseDetail.createdBy}</strong>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '2px' }}>
              <button
                type="button"
                onClick={() => {
                  const target = selectedExpenseDetail;
                  setSelectedExpenseDetail(null);
                  openEditExpenseModal(target);
                }}
                style={{
                  padding: '11px',
                  borderRadius: '12px',
                  border: `1.5px solid ${theme.borderStrong}`,
                  background: theme.silverSoft,
                  color: theme.textPrimary,
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Editar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedExpenseDetail;
                  setSelectedExpenseDetail(null);
                  setExpenseToDelete(target);
                }}
                style={{
                  padding: '11px',
                  borderRadius: '12px',
                  border: `1px solid ${theme.danger}`,
                  backgroundColor: theme.dangerBg,
                  color: theme.danger,
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Borrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL DETALLE AL TOCAR UN CORTE ================= */}
      {selectedServiceDetail && (
        <div
          className="backdrop-fade-in"
          onClick={() => setSelectedServiceDetail(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 74,
            backgroundColor: 'rgba(0, 0, 0, 0.78)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '18px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '375px',
              backgroundColor: theme.cardSolid,
              border: `1.5px solid ${theme.borderStrong}`,
              borderRadius: '22px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              boxShadow: theme.heroShadow,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, color: theme.silverText, letterSpacing: '0.6px' }}>
                  DETALLE DEL CORTE #{selectedServiceDetail.ticketNumber}
                </div>
                <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '2px' }}>
                  {selectedServiceDetail.serviceName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedServiceDetail(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: theme.textSecondary,
                  fontSize: '18px',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                backgroundColor: theme.cardSubtle,
                border: `1px solid ${theme.border}`,
                borderRadius: '14px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
                fontSize: '13px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textSecondary }}>Valor cobrado:</span>
                <strong style={{ fontSize: '15px', fontWeight: 900 }}>
                  {renderMoney(selectedServiceDetail.price)}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textSecondary }}>Barbero:</span>
                <strong>{selectedServiceDetail.barberName || selectedServiceDetail.barberUsername}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textSecondary }}>Método de pago:</span>
                <strong>{selectedServiceDetail.paymentMethod || 'Efectivo'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textSecondary }}>Cliente:</span>
                <strong>{selectedServiceDetail.clientName || 'Sin nombre'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textSecondary }}>Fecha y hora:</span>
                <strong>{formatDateTimeLabel(selectedServiceDetail.createdAt)}</strong>
              </div>
              {Number(selectedServiceDetail.barberPct) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: `1px solid ${theme.border}`, paddingTop: '6px' }}>
                  <span style={{ color: theme.textSecondary }}>
                    Ganancia barbero ({selectedServiceDetail.barberPct}%):
                  </span>
                  <strong style={{ color: theme.success }}>
                    {renderMoney(
                      selectedServiceDetail.barberShare ??
                        Math.round((Number(selectedServiceDetail.price) * Number(selectedServiceDetail.barberPct)) / 100)
                    )}
                  </strong>
                </div>
              )}
            </div>

            {canModifyRecord(selectedServiceDetail) && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '2px' }}>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedServiceDetail;
                    setSelectedServiceDetail(null);
                    openEditServiceModal(target);
                  }}
                  style={{
                    padding: '11px',
                    borderRadius: '12px',
                    border: `1.5px solid ${theme.borderStrong}`,
                    background: theme.silverSoft,
                    color: theme.textPrimary,
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedServiceDetail;
                    setSelectedServiceDetail(null);
                    setServiceToDelete(target);
                  }}
                  style={{
                    padding: '11px',
                    borderRadius: '12px',
                    border: `1px solid ${theme.danger}`,
                    backgroundColor: theme.dangerBg,
                    color: theme.danger,
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Borrar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= MODAL CORTE ================= */}
      {showServiceModal && (
        <div
          className="backdrop-fade-in"
          onClick={() => setShowServiceModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 75,
            backgroundColor: 'rgba(0, 0, 0, 0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <form
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveService}
            style={{
              width: '100%',
              maxWidth: '395px',
              backgroundColor: theme.cardSolid,
              border: `1.5px solid ${theme.borderStrong}`,
              borderRadius: '22px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              maxHeight: '90dvh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '17px', fontWeight: 900 }}>
                  {editingServiceId ? 'Editar corte' : 'Registrar corte'}
                </span>
                {isOwner && !editingServiceId && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowServiceModal(false);
                      openNewExpenseModal();
                    }}
                    style={{
                      padding: '4px 9px',
                      borderRadius: '999px',
                      border: `1px solid ${theme.danger}`,
                      backgroundColor: theme.dangerBg,
                      color: theme.danger,
                      fontSize: '10.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    + Registrar gasto
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowServiceModal(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: theme.textSecondary,
                  fontSize: '18px',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            {svcError && (
              <div
                style={{
                  backgroundColor: theme.dangerBg,
                  border: `1px solid ${theme.danger}`,
                  color: theme.danger,
                  borderRadius: '10px',
                  padding: '8px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {svcError}
              </div>
            )}

            {/* 1. Elegir corte rápido */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              {(data.servicePresets || INITIAL_SERVICE_PRESETS).map((sp) => {
                const selected = svcName === sp;
                const spPrice = getPresetPrice(sp, data.servicePresetPrices);
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => {
                      setSvcName(sp);
                      setSvcPriceInput(spPrice > 0 ? Number(spPrice).toLocaleString('es-CO') : '');
                      if (svcError) setSvcError('');
                    }}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '11px',
                      border: selected ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                      background: selected ? theme.silverBadgeBg : theme.cardSubtle,
                      color: selected ? theme.silverBadgeText : theme.textPrimary,
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sp}</span>
                    {spPrice > 0 && (
                      <span style={{ fontSize: '10.5px', opacity: 0.85, flexShrink: 0 }}>
                        ${Math.round(spPrice / 1000)}k
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* 2. Nombre del corte y valor */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: '7px' }}>
              <input
                type="text"
                placeholder="Tipo de corte *"
                value={svcName}
                onChange={(e) => {
                  setSvcName(e.target.value);
                  if (svcError) setSvcError('');
                }}
                style={{ ...baseInputStyle, fontWeight: 800 }}
              />
              <input
                type="text"
                inputMode="numeric"
                placeholder="Valor *"
                value={svcPriceInput}
                onChange={(e) => {
                  setSvcPriceInput(formatMoneyInput(e.target.value));
                  if (svcError) setSvcError('');
                }}
                style={{ ...baseInputStyle, fontWeight: 900, textAlign: 'right' }}
              />
            </div>

            {/* 3. Quién hizo el corte (solo Administrador, compacto) */}
            {isOwner && (
              <select
                value={svcBarberUsername}
                onChange={(e) => setSvcBarberUsername(e.target.value)}
                style={{ ...baseInputStyle, fontWeight: 700 }}
              >
                {(data.appUsers || [])
                  .filter((u) => u.active !== false)
                  .map((u) => (
                    <option key={u.id} value={u.username}>
                      Barbero: {u.displayName || u.username}
                    </option>
                  ))}
              </select>
            )}

            <div>
              <label style={{ fontSize: '11px', color: theme.textSecondary, display: 'block', marginBottom: '5px' }}>
                Método de pago
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                {(data.paymentMethods || ['Efectivo', 'Transferencia', 'Fiado']).map((pm) => {
                  const selected = svcPaymentMethod === pm;
                  return (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => {
                        setSvcPaymentMethod(pm);
                        if (svcError) setSvcError('');
                      }}
                      style={{
                        padding: '8px 6px',
                        borderRadius: '10px',
                        border: selected ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                        background: selected ? theme.silverBadgeBg : theme.cardSubtle,
                        color: selected ? theme.silverBadgeText : theme.textSecondary,
                        fontSize: '11.5px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {pm}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                style={{
                  fontSize: '11px',
                  color: svcPaymentMethod.toLowerCase() === 'fiado' ? theme.danger : theme.textSecondary,
                  fontWeight: svcPaymentMethod.toLowerCase() === 'fiado' ? 800 : 400,
                  display: 'block',
                  marginBottom: '4px',
                }}
              >
                {svcPaymentMethod.toLowerCase() === 'fiado'
                  ? '¿De qué cliente es el corte fiado? *'
                  : 'Nombre del cliente (opcional)'}
              </label>
              <input
                type="text"
                placeholder={
                  svcPaymentMethod.toLowerCase() === 'fiado'
                    ? 'Escribe el nombre del cliente que queda debiendo *'
                    : 'Nombre del cliente (opcional)'
                }
                value={svcClientName}
                onChange={(e) => {
                  setSvcClientName(e.target.value);
                  if (svcError) setSvcError('');
                }}
                style={{
                  ...baseInputStyle,
                  border:
                    svcPaymentMethod.toLowerCase() === 'fiado' && !svcClientName.trim()
                      ? `1.5px solid ${theme.danger}`
                      : `1px solid ${theme.border}`,
                }}
              />
              {allRegisteredClients.length > 0 && (
                <div style={{ marginTop: '6px', position: 'relative' }}>
                  <button
                    type="button"
                    onClick={() => setShowClientPickerDropdown((prev) => !prev)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      border: `1px solid ${theme.borderStrong}`,
                      backgroundColor: theme.cardSubtle,
                      color: theme.textSecondary,
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <span>Seleccionar cliente ({allRegisteredClients.length})</span>
                    <span style={{ fontSize: '9px' }}>{showClientPickerDropdown ? '▲' : '▼'}</span>
                  </button>

                  {showClientPickerDropdown && (
                    <div
                      className="modal-pop-in"
                      style={{
                        marginTop: '6px',
                        maxHeight: '148px',
                        overflowY: 'auto',
                        WebkitOverflowScrolling: 'touch',
                        backgroundColor: theme.inputBg,
                        border: `1px solid ${theme.borderStrong}`,
                        borderRadius: '12px',
                        padding: '4px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px',
                        boxShadow: theme.cardShadow,
                      }}
                    >
                      {allRegisteredClients.map((cl) => {
                        const isChosen = svcClientName.trim().toLowerCase() === cl.toLowerCase();
                        return (
                          <button
                            key={cl}
                            type="button"
                            onClick={() => {
                              setSvcClientName(cl);
                              setShowClientPickerDropdown(false);
                              if (svcError) setSvcError('');
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '7px 10px',
                              borderRadius: '8px',
                              border: 'none',
                              background: isChosen ? theme.silverBadgeBg : 'transparent',
                              color: isChosen ? theme.silverBadgeText : theme.textPrimary,
                              fontSize: '12.5px',
                              fontWeight: isChosen ? 800 : 600,
                              cursor: 'pointer',
                            }}
                          >
                            {cl}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="submit"
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '12px',
                border: `1px solid ${theme.silverBorder}`,
                background: theme.silverBadgeBg,
                color: theme.silverBadgeText,
                fontSize: '14px',
                fontWeight: 900,
                cursor: 'pointer',
                marginTop: '4px',
              }}
            >
              {editingServiceId ? 'Guardar cambios' : 'Guardar corte'}
            </button>
          </form>
        </div>
      )}

      {/* ================= MODAL REGISTRAR GASTO (ADMINISTRADOR) ================= */}
      {showExpenseModal && isOwner && (
        <div
          className="backdrop-fade-in"
          onClick={() => setShowExpenseModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 76,
            backgroundColor: 'rgba(0, 0, 0, 0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <form
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddExpense}
            style={{
              width: '100%',
              maxWidth: '395px',
              backgroundColor: theme.cardSolid,
              border: `1.5px solid ${theme.borderStrong}`,
              borderRadius: '22px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '16px', fontWeight: 900 }}>
                {editingExpenseId ? 'Editar gasto' : 'Registrar gasto'}
              </span>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: theme.textSecondary,
                  fontSize: '18px',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            {expError && (
              <div
                style={{
                  backgroundColor: theme.dangerBg,
                  border: `1px solid ${theme.danger}`,
                  color: theme.danger,
                  borderRadius: '10px',
                  padding: '8px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {expError}
              </div>
            )}

            <div>
              <label style={{ fontSize: '11px', color: theme.textSecondary, display: 'block', marginBottom: '4px' }}>
                Tipo de gasto (elige uno o escribe el que quieras)
              </label>
              <input
                type="text"
                placeholder="Escribe el tipo de gasto..."
                value={expType}
                onChange={(e) => {
                  setExpType(e.target.value);
                  if (expError) setExpError('');
                }}
                style={{ ...baseInputStyle, fontWeight: 800, marginBottom: '6px' }}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                {(data.expenseTypes || INITIAL_EXPENSE_TYPES).map((tp) => {
                  const selected = expType === tp;
                  return (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => {
                        setExpType(tp);
                        if (expError) setExpError('');
                      }}
                      style={{
                        padding: '5px 9px',
                        borderRadius: '999px',
                        border: selected ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                        background: selected ? theme.silverBadgeBg : theme.cardSubtle,
                        color: selected ? theme.silverBadgeText : theme.textSecondary,
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {tp}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setExpType('');
                    if (expError) setExpError('');
                  }}
                  style={{
                    padding: '5px 9px',
                    borderRadius: '999px',
                    border: !expType ? `1.5px solid ${theme.borderStrong}` : `1px solid ${theme.border}`,
                    background: !expType ? theme.silverBadgeBg : theme.cardSubtle,
                    color: !expType ? theme.silverBadgeText : theme.textSecondary,
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Otro (escribir)
                </button>
              </div>
            </div>

            <input
              type="text"
              inputMode="numeric"
              placeholder="Valor del gasto *"
              value={expAmount}
              onChange={(e) => {
                setExpAmount(formatMoneyInput(e.target.value));
                if (expError) setExpError('');
              }}
              style={{ ...baseInputStyle, fontWeight: 800, color: theme.danger }}
            />

            <input
              type="text"
              placeholder="Detalle / nota (opcional)"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              style={baseInputStyle}
            />

            <button
              type="submit"
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '12px',
                border: `1px solid ${theme.silverBorder}`,
                background: theme.silverBadgeBg,
                color: theme.silverBadgeText,
                fontSize: '14px',
                fontWeight: 900,
                cursor: 'pointer',
              }}
            >
              Guardar gasto
            </button>
          </form>
        </div>
      )}

      {/* Confirmar cobro de corte fiado */}
      {confirmFiadoTarget && (
        <div
          className="backdrop-fade-in"
          onClick={() => setConfirmFiadoTarget(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 83,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: theme.cardSolid,
              border: `1.5px solid ${theme.borderStrong}`,
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 900 }}>
              Confirmar pago en {confirmFiadoTarget.payMethod}
            </div>
            <div style={{ fontSize: '12.5px', color: theme.textSecondary }}>
              ¿Confirmas que ya te pagaron {confirmFiadoTarget.label}?
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setConfirmFiadoTarget(null)}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.cardSubtle,
                  color: theme.textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmFiadoTarget;
                  setConfirmFiadoTarget(null);
                  setData((prev) => ({
                    ...prev,
                    services: (prev.services || []).map((item) =>
                      item.id === target.svcId
                        ? {
                            ...item,
                            paymentMethod: target.payMethod,
                            paidAt: new Date().toISOString(),
                            updatedBy: actorLabel,
                          }
                        : item
                    ),
                    updatedAt: new Date().toISOString(),
                  }));
                  showToast(`Corte fiado cobrado (${target.payMethod})`);
                }}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.success}`,
                  backgroundColor: theme.successBg,
                  color: theme.success,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar borrar corte */}
      {serviceToDelete && (
        <div
          className="backdrop-fade-in"
          onClick={() => setServiceToDelete(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 82,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: theme.cardSolid,
              border: `1px solid ${theme.danger}`,
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 800 }}>¿Eliminar este corte?</div>
            <div style={{ fontSize: '12.5px', color: theme.textSecondary }}>
              #{serviceToDelete.ticketNumber} • {serviceToDelete.serviceName} ({formatMoney(serviceToDelete.price)})
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setServiceToDelete(null)}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.cardSubtle,
                  color: theme.textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteService}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: theme.danger,
                  color: '#FFFFFF',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar borrar gasto */}
      {expenseToDelete && (
        <div
          className="backdrop-fade-in"
          onClick={() => setExpenseToDelete(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 82,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: theme.cardSolid,
              border: `1px solid ${theme.danger}`,
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 800 }}>¿Eliminar este gasto?</div>
            <div style={{ fontSize: '12.5px', color: theme.textSecondary }}>
              {expenseToDelete.type} ({formatMoney(expenseToDelete.amount)})
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setExpenseToDelete(null)}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.cardSubtle,
                  color: theme.textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteExpense}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: theme.danger,
                  color: '#FFFFFF',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar eliminar usuario */}
      {userToDelete && isOwner && (
        <div
          className="backdrop-fade-in"
          onClick={() => setUserToDelete(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 85,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: theme.cardSolid,
              border: `1px solid ${theme.danger}`,
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 800 }}>¿Seguro que quieres eliminar este usuario?</div>
            <div style={{ fontSize: '12.5px', color: theme.textSecondary }}>
              Se eliminará a <strong>{userToDelete.displayName || userToDelete.username}</strong> (@{userToDelete.username}).
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.cardSubtle,
                  color: theme.textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteUser}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: theme.danger,
                  color: '#FFFFFF',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar eliminar cliente */}
      {clientToDelete && (
        <div
          className="backdrop-fade-in"
          onClick={() => setClientToDelete(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 85,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: theme.cardSolid,
              border: `1px solid ${theme.danger}`,
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 800 }}>¿Eliminar cliente?</div>
            <div style={{ fontSize: '12.5px', color: theme.textSecondary }}>
              Se quitará a <strong>{clientToDelete}</strong> de la lista de clientes registrados.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setClientToDelete(null)}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.cardSubtle,
                  color: theme.textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = clientToDelete;
                  setClientToDelete(null);
                  setData((prev) => ({
                    ...prev,
                    savedClients: (prev.savedClients || []).filter(
                      (c) => String(c || '').trim().toLowerCase() !== target.toLowerCase()
                    ),
                    services: (prev.services || []).map((s) =>
                      String(s.clientName || '').trim().toLowerCase() === target.toLowerCase() &&
                      String(s.paymentMethod || '').trim().toLowerCase() !== 'fiado'
                        ? { ...s, clientName: '' }
                        : s
                    ),
                    updatedAt: new Date().toISOString(),
                  }));
                  showToast(`Cliente "${target}" eliminado`);
                }}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: theme.danger,
                  color: '#FFFFFF',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar eliminar corte rápido */}
      {presetToDelete && isOwner && (
        <div
          className="backdrop-fade-in"
          onClick={() => setPresetToDelete(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 85,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: theme.cardSolid,
              border: `1px solid ${theme.danger}`,
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 800 }}>¿Eliminar corte rápido?</div>
            <div style={{ fontSize: '12.5px', color: theme.textSecondary }}>
              Se quitará <strong>{presetToDelete}</strong> de la lista de cortes rápidos.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setPresetToDelete(null)}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.cardSubtle,
                  color: theme.textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = presetToDelete;
                  setPresetToDelete(null);
                  setData((prev) => ({
                    ...prev,
                    servicePresets: (prev.servicePresets || []).filter((item) => item !== target),
                    updatedAt: new Date().toISOString(),
                  }));
                  showToast(`Corte "${target}" eliminado`);
                }}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: theme.danger,
                  color: '#FFFFFF',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar eliminar método de pago */}
      {paymentMethodToDelete && isOwner && (
        <div
          className="backdrop-fade-in"
          onClick={() => setPaymentMethodToDelete(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 85,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: theme.cardSolid,
              border: `1px solid ${theme.danger}`,
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 800 }}>¿Eliminar método de pago?</div>
            <div style={{ fontSize: '12.5px', color: theme.textSecondary }}>
              Se quitará <strong>{paymentMethodToDelete}</strong> de los métodos de pago disponibles.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setPaymentMethodToDelete(null)}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.cardSubtle,
                  color: theme.textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = paymentMethodToDelete;
                  setPaymentMethodToDelete(null);
                  setData((prev) => ({
                    ...prev,
                    paymentMethods: (prev.paymentMethods || []).filter((item) => item !== target),
                    updatedAt: new Date().toISOString(),
                  }));
                  showToast(`Método "${target}" eliminado`);
                }}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: theme.danger,
                  color: '#FFFFFF',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar reinicio */}
      {resetStep === 1 && isOwner && (
        <div
          className="backdrop-fade-in"
          onClick={() => setResetStep(0)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 84,
            backgroundColor: 'rgba(0, 0, 0, 0.82)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            className="modal-pop-in"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '340px',
              backgroundColor: theme.cardSolid,
              border: `1px solid ${theme.danger}`,
              borderRadius: '20px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 800, color: theme.danger }}>
              ¿Reiniciar todos los datos?
            </div>
            <div style={{ fontSize: '12px', color: theme.textSecondary }}>
              Se borrarán los cortes y gastos registrados y volverán los usuarios y ajustes base.
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setResetStep(0)}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.cardSubtle,
                  color: theme.textPrimary,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const cleanInit = {
                    ...DEFAULT_DATA,
                    appUsers: Array.isArray(data.appUsers) && data.appUsers.length > 0
                      ? data.appUsers
                      : INITIAL_APP_USERS,
                    servicePresets: Array.isArray(data.servicePresets) && data.servicePresets.length > 0
                      ? data.servicePresets
                      : INITIAL_SERVICE_PRESETS,
                    servicePresetPrices: {
                      'Corte Normal': 0,
                      'Corte + Barba': 0,
                      'Corte y Raya': 0,
                      'Cerquillo': 0,
                    },
                    firstOpenedAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  };
                  setData(cleanInit);
                  setResetStep(0);
                  showToast('Datos reiniciados');
                }}
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: theme.danger,
                  color: '#FFFFFF',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Sí, reiniciar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barra inferior estática de lado a lado, color sólido puro */}
      <nav
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 30,
          backgroundColor: theme.navBg,
          borderTop: `1px solid ${theme.borderStrong}`,
          borderRadius: 0,
          padding: '8px 14px calc(10px + env(safe-area-inset-bottom))',
          boxShadow: theme.cardShadow,
        }}
      >
        <div
          style={{
            maxWidth: '480px',
            margin: '0 auto',
            display: 'grid',
            gridTemplateColumns: isOwner ? '1fr 1fr 1fr 1fr auto' : '1fr 1fr 1fr auto',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <button
            type="button"
            onClick={() => navigateTab('inicio')}
            style={{
              background: activeTab === 'inicio' ? theme.cardSubtle : 'none',
              border: activeTab === 'inicio' ? `1px solid ${theme.border}` : '1px solid transparent',
              borderRadius: '12px',
              color: activeTab === 'inicio' ? theme.textPrimary : theme.textMuted,
              fontSize: '11.5px',
              fontWeight: activeTab === 'inicio' ? 900 : 700,
              cursor: 'pointer',
              padding: '8px 4px',
            }}
          >
            Inicio
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={() => navigateTab('movimientos')}
              style={{
                background: activeTab === 'movimientos' ? theme.cardSubtle : 'none',
                border: activeTab === 'movimientos' ? `1px solid ${theme.border}` : '1px solid transparent',
                borderRadius: '12px',
                color: activeTab === 'movimientos' ? theme.textPrimary : theme.textMuted,
                fontSize: '11.5px',
                fontWeight: activeTab === 'movimientos' ? 900 : 700,
                cursor: 'pointer',
                padding: '8px 4px',
              }}
            >
              Cortes
            </button>
          )}

          <button
            type="button"
            onClick={() => navigateTab('estadisticas')}
            style={{
              background: activeTab === 'estadisticas' ? theme.cardSubtle : 'none',
              border: activeTab === 'estadisticas' ? `1px solid ${theme.border}` : '1px solid transparent',
              borderRadius: '12px',
              color: activeTab === 'estadisticas' ? theme.textPrimary : theme.textMuted,
              fontSize: '11.5px',
              fontWeight: activeTab === 'estadisticas' ? 900 : 700,
              cursor: 'pointer',
              padding: '8px 4px',
            }}
          >
            Estadísticas
          </button>

          <button
            type="button"
            onClick={() => navigateTab('config')}
            style={{
              background: activeTab === 'config' ? theme.cardSubtle : 'none',
              border: activeTab === 'config' ? `1px solid ${theme.border}` : '1px solid transparent',
              borderRadius: '12px',
              color: activeTab === 'config' ? theme.textPrimary : theme.textMuted,
              fontSize: '11.5px',
              fontWeight: activeTab === 'config' ? 900 : 700,
              cursor: 'pointer',
              padding: '8px 4px',
            }}
          >
            Config
          </button>

          <button
            type="button"
            onClick={openNewServiceModal}
            title="Registrar corte"
            style={{
              width: '55px',
              height: '55px',
              borderRadius: '18px',
              border: `1.5px solid ${theme.silverBorder}`,
              background: theme.silverBadgeBg,
              color: theme.silverBadgeText,
              fontSize: '29px',
              fontWeight: 900,
              lineHeight: 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: theme.heroShadow,
              marginLeft: '4px',
            }}
          >
            +
          </button>
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <KannerStiloApp />
    </AppErrorBoundary>
  );
}
