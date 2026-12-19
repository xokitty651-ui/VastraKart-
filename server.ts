import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import net from 'net';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import {
  db,
  initDatabase,
  haversineKm,
  ORDER_LIFECYCLE,
  getPlatformSetting,
  getAllPlatformSettings,
} from './server/db.ts';
import {
  ALL_INDIA_CITIES,
  findIndiaCity,
  getCityCoordinates,
  getStateMatchAliases,
  INDIA_STATES_META,
  MAJOR_INDIA_HUB_LOCATIONS,
  normalizeIndiaStateName,
  searchIndiaCities,
} from './src/data/indiaLocations.ts';
import {
  detectIdentifierType,
  getPasswordValidationError,
  getPhoneLookupCandidates,
  isValidEmailFormat,
  maskContactTarget,
  normalizeIndianPhone,
} from './src/utils/passwordPolicy.ts';

initDatabase();

const ALLOWED_LANGUAGES = new Set(['en', 'kn', 'hi', 'te', 'ta', 'ml']);
const ALLOWED_THEMES = new Set(['light', 'dark', 'system']);

function sanitizeLanguage(val: unknown): 'en' | 'kn' | 'hi' | 'te' | 'ta' | 'ml' {
  const s = typeof val === 'string' ? val.trim().toLowerCase() : 'en';
  return (ALLOWED_LANGUAGES.has(s) ? s : 'en') as 'en' | 'kn' | 'hi' | 'te' | 'ta' | 'ml';
}

function sanitizeTheme(val: unknown): 'light' | 'dark' | 'system' {
  const s = typeof val === 'string' ? val.trim().toLowerCase() : 'system';
  return (ALLOWED_THEMES.has(s) ? s : 'system') as 'light' | 'dark' | 'system';
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  kn: 'Kannada (ಕನ್ನಡ)',
  hi: 'Hindi (हिन्दी)',
  te: 'Telugu (తెలుగు)',
  ta: 'Tamil (தமிழ்)',
  ml: 'Malayalam (മലയാളം)',
};

const JWT_SECRET = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const PORT = 3000;

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

function getTwilioConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim() || '';
  const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim() || '';
  const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim() || '';
  return {
    accountSid,
    authToken,
    fromNumber,
    messagingServiceSid,
    verifyServiceSid,
    hasMessaging: Boolean(accountSid && authToken && (fromNumber || messagingServiceSid)),
    hasVerify: Boolean(accountSid && authToken && verifyServiceSid),
  };
}

function getActiveSmsProvider(): string | null {
  const tw = getTwilioConfig();
  if (process.env.OTP_WEBHOOK_URL?.trim()) return 'webhook';
  if (tw.hasVerify) return 'twilio_verify';
  if (tw.hasMessaging) return 'twilio';
  if (process.env.FAST2SMS_API_KEY?.trim()) return 'fast2sms';
  if (process.env.MSG91_AUTH_KEY?.trim() && process.env.MSG91_TEMPLATE_ID?.trim()) return 'msg91';
  if (process.env.TWOFACTOR_API_KEY?.trim()) return 'twofactor';
  return null;
}

function hasAnySmsGatewayConfigured(): boolean {
  return Boolean(getActiveSmsProvider());
}

const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeBase =
      path
        .basename(file.originalname, ext)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 24) || 'design';
    cb(null, `${safeBase}_${Date.now()}_${Math.round(Math.random() * 1e4)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only image or PDF files are permitted'));
    }
  },
});

interface AuthPayload {
  id: number;
  email: string;
  role: 'customer' | 'tailor' | 'admin';
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

function signToken(user: AuthPayload): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    const dbUser = db.prepare('SELECT id, role, name, email, status FROM users WHERE id = ?').get(decoded.id) as
      | { id: number; role: 'customer' | 'tailor' | 'admin'; name: string; email: string; status: string }
      | undefined;
    if (!dbUser) {
      res.status(401).json({ error: 'Account no longer exists' });
      return;
    }
    if (dbUser.status === 'suspended') {
      res.status(403).json({ error: 'Your account has been suspended by VastraKart Administration.' });
      return;
    }
    req.user = { id: dbUser.id, role: dbUser.role, name: dbUser.name, email: dbUser.email };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

function requireRole(...roles: Array<'customer' | 'tailor' | 'admin'>) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this workspace' });
      return;
    }
    next();
  };
}

function computeHmacSignature(orderId: string, paymentId: string, keySecret: string): string {
  return crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
}

function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  const expectedHex = computeHmacSignature(orderId, paymentId, keySecret);
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(String(signature || '').trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  try {
    if (!raw || typeof raw !== 'string') return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'] },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      next(new Error('Unauthorized'));
      return;
    }
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
      const dbUser = db.prepare('SELECT id, role, status FROM users WHERE id = ?').get(decoded.id) as
        | { id: number; role: string; status: string }
        | undefined;
      if (!dbUser || dbUser.status === 'suspended') {
        next(new Error('Account suspended or missing'));
        return;
      }
      (socket.data as { user: AuthPayload }).user = decoded;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const user = (socket.data as { user: AuthPayload }).user;
    socket.join(`user:${user.id}`);
    if (user.role === 'admin') {
      socket.join('role:admin');
    }
    if (user.role === 'tailor') {
      const shop = db
        .prepare('SELECT s.id FROM shops s JOIN tailors t ON s.tailor_id = t.id WHERE t.user_id = ?')
        .get(user.id) as { id: number } | undefined;
      if (shop) {
        socket.join(`shop:${shop.id}`);
      }
    }
  });

  app.use(express.json({ limit: '6mb' }));
  app.use('/uploads', express.static(uploadsDir));
  app.use('/images', express.static(path.resolve(process.cwd(), 'public/images')));

  const getClientIpKey = (req: express.Request): string => {
    const forwarded = req.headers.forwarded;
    if (typeof forwarded === 'string') {
      const match = forwarded.match(/for=(?:"([^"]+)"|([^;,\s]+))/i);
      const raw = (match?.[1] || match?.[2] || '').trim();
      if (raw) {
        let candidate = raw;
        const bracketed = raw.match(/^\[([^\]]+)\](?::\d+)?$/);
        if (bracketed?.[1]) {
          candidate = bracketed[1];
        } else if ((raw.match(/:/g) || []).length === 1) {
          candidate = raw.replace(/:\d+$/, '');
        }
        if (net.isIP(candidate) !== 0) {
          return ipKeyGenerator(candidate);
        }
      }
    }
    const fallbackIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
    return ipKeyGenerator(fallbackIp);
  };

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getClientIpKey,
    message: { error: 'Too many authentication attempts. Please try again shortly.' },
  });
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 400,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getClientIpKey,
  });

  app.use('/api/auth', authLimiter);
  app.use('/api', apiLimiter);

  function notifyAdmins(title: string, message: string, orderId: number | null = null) {
    const admins = db.prepare("SELECT id FROM users WHERE role = 'admin' AND status = 'active'").all() as Array<{
      id: number;
    }>;
    const nowIso = new Date().toISOString();
    const stmt = db.prepare(
      'INSERT INTO notifications (user_id, title, message, order_id, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    for (const adm of admins) {
      const id = stmt.run(adm.id, title, message, orderId, nowIso).lastInsertRowid;
      io.to(`user:${adm.id}`).emit('notification:new', {
        id,
        title,
        message,
        order_id: orderId,
        created_at: nowIso,
      });
    }
  }

  // --- PUBLIC CONFIG, SETTINGS, CATEGORIES, BANNERS, STATS, COVERAGE ---
  app.get('/api/config/public', (_req, res) => {
    const settings = getAllPlatformSettings();
    const rzpCreds = getRazorpayCredentials();
    res.json({
      mapsApiKey: process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '',
      razorpayKeyId: rzpCreds?.keyId || '',
      onlinePaymentsEnabled: Boolean(rzpCreds),
      smsGatewayConfigured: hasAnySmsGatewayConfigured(),
      smsGatewayProvider: getActiveSmsProvider(),
      pickupFee: Number(settings.pickup_fee || 99),
      expressFee: Number(settings.express_fee || 350),
      commissionPercent: Number(settings.commission_percent || 12),
      supportEmail: settings.support_email || 'concierge@vastrakart.in',
      supportPhone: settings.support_phone || '+91 22 4890 2210',
      appUrl: process.env.CANONICAL_APP_URL?.trim() || 'https://www.vastraKart.in',
      platformNotice: settings.platform_notice || '',
    });
  });

  app.get('/api/categories', (req, res) => {
    const includeInactive = req.query.all === '1';
    const rows = includeInactive
      ? db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all()
      : db.prepare('SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all();
    res.json({ categories: rows });
  });

  app.get('/api/banners', (req, res) => {
    const includeInactive = req.query.all === '1';
    const rows = includeInactive
      ? db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id DESC').all()
      : db.prepare('SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id DESC').all();
    res.json({ banners: rows });
  });

  app.get('/api/stats/public', (_req, res) => {
    const shopRow = db
      .prepare(
        `
      SELECT COUNT(*) as approvedAteliers,
             COUNT(DISTINCT s.city) as citiesCovered,
             COUNT(DISTINCT s.state) as statesCovered
      FROM shops s
      JOIN tailors t ON s.tailor_id = t.id
      JOIN users u ON t.user_id = u.id
      WHERE t.verification_status = 'approved' AND u.status = 'active'
    `
      )
      .get() as { approvedAteliers: number; citiesCovered: number; statesCovered: number };

    const orderRow = db
      .prepare(`SELECT COUNT(*) as completedOrders FROM orders WHERE status NOT IN ('Rejected', 'Cancelled')`)
      .get() as { completedOrders: number };

    const reviewRow = db
      .prepare(`SELECT COUNT(*) as verifiedReviews, AVG(rating) as avgRating FROM reviews`)
      .get() as { verifiedReviews: number; avgRating: number | null };

    res.json({
      approvedAteliers: shopRow?.approvedAteliers || 0,
      citiesCovered: shopRow?.citiesCovered || 0,
      statesCovered: shopRow?.statesCovered || 0,
      completedOrders: orderRow?.completedOrders || 0,
      verifiedReviews: reviewRow?.verifiedReviews || 0,
      avgRating: reviewRow?.verifiedReviews ? Math.round((reviewRow.avgRating || 0) * 10) / 10 : 0,
    });
  });

  app.get('/api/coverage', (_req, res) => {
    const rows = db
      .prepare(
        `
      SELECT s.id, s.name, s.state, s.city, s.neighborhood, s.lat, s.lng, s.starting_price, s.rating_avg, s.review_count
      FROM shops s
      JOIN tailors t ON s.tailor_id = t.id
      JOIN users u ON t.user_id = u.id
      WHERE t.verification_status = 'approved' AND u.status = 'active'
      ORDER BY s.rating_avg DESC, s.id ASC
    `
      )
      .all() as Array<{
      id: number;
      name: string;
      state: string;
      city: string;
      neighborhood: string;
      lat: number;
      lng: number;
      starting_price: number;
      rating_avg: number;
      review_count: number;
    }>;

    const cityMap: Record<
      string,
      {
        city: string;
        state: string;
        lat: number;
        lng: number;
        shopCount: number;
        minPrice: number;
        shops: Array<{
          id: number;
          name: string;
          neighborhood: string;
          starting_price: number;
          rating_avg: number;
          review_count: number;
        }>;
      }
    > = {};

    const stateMap: Record<
      string,
      { state: string; shopCount: number; citiesSet: Set<string>; minPrice: number }
    > = {};

    for (const r of rows) {
      const matchedCity = findIndiaCity(r.city, r.state);
      const stateName = normalizeIndiaStateName(r.state) || matchedCity?.state || 'India';
      const cityKey = `${stateName}::${r.city}`;
      if (!cityMap[cityKey]) {
        const coords = matchedCity || getCityCoordinates(r.city, stateName);
        cityMap[cityKey] = {
          city: r.city,
          state: stateName,
          lat: Number(r.lat) || coords?.lat || 21.8,
          lng: Number(r.lng) || coords?.lng || 79.0,
          shopCount: 0,
          minPrice: r.starting_price,
          shops: [],
        };
      }
      cityMap[cityKey].shopCount += 1;
      cityMap[cityKey].minPrice = Math.min(cityMap[cityKey].minPrice, r.starting_price);
      cityMap[cityKey].shops.push({
        id: r.id,
        name: r.name,
        neighborhood: r.neighborhood,
        starting_price: r.starting_price,
        rating_avg: r.rating_avg,
        review_count: r.review_count,
      });

      if (!stateMap[stateName]) {
        stateMap[stateName] = { state: stateName, shopCount: 0, citiesSet: new Set(), minPrice: r.starting_price };
      }
      stateMap[stateName].shopCount += 1;
      stateMap[stateName].citiesSet.add(r.city);
      stateMap[stateName].minPrice = Math.min(stateMap[stateName].minPrice, r.starting_price);
    }

    const cities = Object.values(cityMap).sort((a, b) => b.shopCount - a.shopCount);
    const states = Object.values(stateMap)
      .map((st) => ({
        state: st.state,
        shopCount: st.shopCount,
        cities: Array.from(st.citiesSet),
        minPrice: st.minPrice,
      }))
      .sort((a, b) => b.shopCount - a.shopCount);

    res.json({
      totalAteliers: rows.length,
      statesCovered: states.length,
      citiesCovered: cities.length,
      states,
      cities,
    });
  });

  // --- ADMIN SECURE BOOTSTRAP CHECK ---
  app.get('/api/admin/bootstrap-status', (_req, res) => {
    const count = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number }).cnt;
    res.json({ hasAdmin: count > 0 });
  });

  app.post('/api/admin/setup', (req, res) => {
    const { name, email, password, phone = '' } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      phone?: string;
    };
    const existingAdminCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number }
    ).cnt;

    const envKey = process.env.ADMIN_SETUP_KEY?.trim();
    const headerKey = String(req.headers['x-admin-setup-secret'] || '').trim();
    if (existingAdminCount > 0 && (!envKey || headerKey !== envKey)) {
      res.status(403).json({
        error: 'An administrator account already exists. Sign in on the Admin Console.',
      });
      return;
    }
    if (!name || !email || !password) {
      res.status(400).json({ error: 'Admin name, valid email, and password are required.' });
      return;
    }
    if (!isValidEmailFormat(String(email))) {
      res.status(400).json({ error: 'Please enter a valid administrator email address.' });
      return;
    }
    const rawAdminPhone = String(phone || '').trim();
    const normalizedAdminPhone = rawAdminPhone ? normalizeIndianPhone(rawAdminPhone) : '';
    if (rawAdminPhone && !normalizedAdminPhone) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number or leave it blank.' });
      return;
    }
    const pwdErr = getPasswordValidationError(String(password));
    if (pwdErr) {
      res.status(400).json({ error: pwdErr });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(normalizedEmail);
    if (existingUser) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (normalizedAdminPhone && findUserByPhone(normalizedAdminPhone)) {
      res.status(409).json({ error: 'An account with this mobile number already exists.' });
      return;
    }

    const prefLang = sanitizeLanguage(req.body.preferred_language || req.body.preferredLanguage);
    const prefTheme = sanitizeTheme(req.body.preferred_theme || req.body.preferredTheme);
    const hash = bcrypt.hashSync(password, 10);
    const userId = db
      .prepare(
        `
      INSERT INTO users (name, email, password_hash, phone, role, city, is_verified, email_verified, phone_verified, status, preferred_language, preferred_theme)
      VALUES (?, ?, ?, ?, 'admin', 'Mumbai', 1, 1, ?, 'active', ?, ?)
    `
      )
      .run(name.trim(), normalizedEmail, hash, normalizedAdminPhone, normalizedAdminPhone ? 1 : 0, prefLang, prefTheme).lastInsertRowid as number;

    const payload: AuthPayload = { id: userId, email: normalizedEmail, role: 'admin', name: name.trim() };
    const token = signToken(payload);
    res.status(201).json({
      token,
      user: {
        ...payload,
        phone: normalizedAdminPhone,
        city: 'Mumbai',
        is_verified: true,
        email_verified: true,
        phone_verified: Boolean(normalizedAdminPhone),
        status: 'active',
        preferred_language: prefLang,
        preferred_theme: prefTheme,
      },
    });
  });

  // --- AUTHENTICATION HELPERS (CSPRNG OTP, CONTACT LOOKUP, GATEWAY DISPATCH) ---
  const findUserByPhone = (rawPhone: string) => {
    const candidates = getPhoneLookupCandidates(rawPhone);
    if (candidates.length === 0) return undefined;
    const placeholders = candidates.map(() => '?').join(',');
    return db
      .prepare(`SELECT * FROM users WHERE phone IN (${placeholders}) LIMIT 1`)
      .get(...candidates) as Record<string, unknown> | undefined;
  };

  const findUserByIdentifier = (rawIdentifier: string) => {
    const type = detectIdentifierType(rawIdentifier);
    if (type === 'email') {
      return db
        .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
        .get(String(rawIdentifier).trim().toLowerCase()) as Record<string, unknown> | undefined;
    }
    if (type === 'phone') {
      return findUserByPhone(rawIdentifier);
    }
    return undefined;
  };

  function formatTwilioError(status: number, errJson: { code?: number; message?: string } | null): string {
    const code = errJson?.code;
    const baseMsg = errJson?.message || `Twilio HTTP ${status}`;
    if (code === 21608) {
      return `Twilio (21608): Trial account cannot SMS unverified number. Verify the recipient number in Twilio Console or upgrade your Twilio account.`;
    }
    if (code === 21408) {
      return `Twilio (21408): International SMS permission for India (+91) is disabled. Enable India in Twilio Messaging Geo Permissions.`;
    }
    if (code === 20003) {
      return `Twilio (20003): Invalid TWILIO_ACCOUNT_SID or TWILIO_AUTH_TOKEN.`;
    }
    if (code === 21212 || code === 21659) {
      return `Twilio (${code}): Invalid TWILIO_FROM_NUMBER. Use an SMS-capable Twilio number in E.164 format.`;
    }
    return code ? `Twilio (${code}): ${baseMsg}` : baseMsg;
  }

  async function dispatchOtpNotification(
    channel: 'email' | 'phone',
    target: string,
    otp: string,
    purpose: string
  ): Promise<{
    delivered: boolean;
    deliveryMode: 'gateway' | 'sandbox_preview';
    deliveryProvider:
      | 'twilio'
      | 'twilio_verify'
      | 'fast2sms'
      | 'msg91'
      | 'twofactor'
      | 'webhook'
      | 'resend'
      | 'sandbox_preview'
      | 'none';
    smsGatewayConfigured: boolean;
    managedByVerify?: boolean;
    previewOtp?: string;
    gatewayError?: string;
  }> {
    const webhookUrl = process.env.OTP_WEBHOOK_URL?.trim();
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const tw = getTwilioConfig();
    const twilioSid = tw.accountSid;
    const twilioToken = tw.authToken;
    const twilioFrom = tw.fromNumber;
    const twilioMsgSid = tw.messagingServiceSid;
    const twilioVerifySid = tw.verifyServiceSid;
    const fast2smsKey = process.env.FAST2SMS_API_KEY?.trim();
    const fast2smsRoute = process.env.FAST2SMS_ROUTE?.trim() || 'otp';
    const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
    const msg91TemplateId = process.env.MSG91_TEMPLATE_ID?.trim();
    const twoFactorKey = process.env.TWOFACTOR_API_KEY?.trim();

    const smsGatewayConfigured = hasAnySmsGatewayConfigured();

    let lastGatewayError = '';

    if (webhookUrl) {
      try {
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brand: 'VastraKart',
            channel,
            target,
            otp,
            purpose,
            expiresInMinutes: 5,
          }),
        });
        if (resp.ok) {
          return {
            delivered: true,
            deliveryMode: 'gateway',
            deliveryProvider: 'webhook',
            smsGatewayConfigured,
          };
        }
        lastGatewayError = `Webhook returned HTTP ${resp.status}`;
      } catch {
        lastGatewayError = 'Webhook request failed';
      }
    }

    if (channel === 'phone' && tw.hasVerify) {
      try {
        const params = new URLSearchParams({
          To: target,
          Channel: 'sms',
        });
        const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
        const resp = await fetch(
          `https://verify.twilio.com/v2/Services/${encodeURIComponent(twilioVerifySid)}/Verifications`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authHeader}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
          }
        );
        if (resp.ok) {
          return {
            delivered: true,
            deliveryMode: 'gateway',
            deliveryProvider: 'twilio_verify',
            smsGatewayConfigured: true,
            managedByVerify: true,
          };
        }
        const errJson = (await resp.json().catch(() => null)) as { code?: number; message?: string } | null;
        lastGatewayError = formatTwilioError(resp.status, errJson);
      } catch {
        lastGatewayError = 'Twilio Verify request failed';
      }
    }

    if (channel === 'phone' && tw.hasMessaging) {
      try {
        const paramsObj: Record<string, string> = {
          To: target,
          Body: `VastraKart verification code: ${otp}. Valid for 5 minutes. Do not share this code.`,
        };
        if (twilioMsgSid) {
          paramsObj.MessagingServiceSid = twilioMsgSid;
        } else if (twilioFrom) {
          paramsObj.From = twilioFrom;
        }
        const params = new URLSearchParams(paramsObj);
        const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
        const resp = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authHeader}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
          }
        );
        if (resp.ok) {
          return {
            delivered: true,
            deliveryMode: 'gateway',
            deliveryProvider: 'twilio',
            smsGatewayConfigured: true,
          };
        }
        const errJson = (await resp.json().catch(() => null)) as { code?: number; message?: string } | null;
        lastGatewayError = formatTwilioError(resp.status, errJson);
      } catch {
        lastGatewayError = 'Twilio SMS request failed';
      }
    }

    if (channel === 'phone' && fast2smsKey) {
      try {
        const local10 = target.replace(/\D/g, '').slice(-10);
        const payload =
          fast2smsRoute === 'q'
            ? {
                route: 'q',
                message: `Your VastraKart OTP is ${otp}. Valid for 5 minutes.`,
                numbers: local10,
              }
            : {
                route: 'otp',
                variables_values: otp,
                numbers: local10,
              };
        const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
          method: 'POST',
          headers: {
            authorization: fast2smsKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });
        const fData = (await resp.json().catch(() => ({}))) as { return?: boolean; message?: string | string[] };
        if (resp.ok && fData.return !== false) {
          return {
            delivered: true,
            deliveryMode: 'gateway',
            deliveryProvider: 'fast2sms',
            smsGatewayConfigured: true,
          };
        }
        lastGatewayError = Array.isArray(fData.message)
          ? fData.message.join(', ')
          : fData.message || `Fast2SMS HTTP ${resp.status}`;
      } catch {
        lastGatewayError = 'Fast2SMS request failed';
      }
    }

    if (channel === 'phone' && msg91Key && msg91TemplateId) {
      try {
        const digitsWithCc = target.replace(/\D/g, '');
        const mobile = digitsWithCc.length === 10 ? `91${digitsWithCc}` : digitsWithCc;
        const resp = await fetch('https://control.msg91.com/api/v5/otp', {
          method: 'POST',
          headers: {
            authkey: msg91Key,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            template_id: msg91TemplateId,
            mobile,
            otp,
            otp_expiry: 5,
          }),
        });
        if (resp.ok) {
          return {
            delivered: true,
            deliveryMode: 'gateway',
            deliveryProvider: 'msg91',
            smsGatewayConfigured: true,
          };
        }
        lastGatewayError = `MSG91 HTTP ${resp.status}`;
      } catch {
        lastGatewayError = 'MSG91 request failed';
      }
    }

    if (channel === 'phone' && twoFactorKey) {
      try {
        const cleanTarget = target.replace(/\s+/g, '');
        const resp = await fetch(
          `https://2factor.in/API/V1/${encodeURIComponent(twoFactorKey)}/SMS/${encodeURIComponent(cleanTarget)}/${encodeURIComponent(otp)}`
        );
        const tfData = (await resp.json().catch(() => ({}))) as { Status?: string; Details?: string };
        if (resp.ok && tfData.Status === 'Success') {
          return {
            delivered: true,
            deliveryMode: 'gateway',
            deliveryProvider: 'twofactor',
            smsGatewayConfigured: true,
          };
        }
        lastGatewayError = tfData.Details || `2Factor HTTP ${resp.status}`;
      } catch {
        lastGatewayError = '2Factor SMS request failed';
      }
    }

    if (channel === 'email' && resendKey) {
      try {
        const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || 'VastraKart Security <onboarding@resend.dev>';
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [target],
            subject: `Your VastraKart Verification Code: ${otp}`,
            text: `Your VastraKart ${purpose} verification code is ${otp}. It expires in 5 minutes. Do not share this code with anyone.`,
          }),
        });
        if (resp.ok) {
          return {
            delivered: true,
            deliveryMode: 'gateway',
            deliveryProvider: 'resend',
            smsGatewayConfigured,
          };
        }
        lastGatewayError = `Email gateway HTTP ${resp.status}`;
      } catch {
        lastGatewayError = 'Email gateway request failed';
      }
    }

    const requireLiveGateway = process.env.OTP_REQUIRE_LIVE_GATEWAY?.trim().toLowerCase() === 'true';

    if (!requireLiveGateway) {
      if (lastGatewayError) {
        console.warn(`[VastraKart Demo OTP Fallback][${purpose}][${channel}:${target}] Gateway note: ${lastGatewayError}`);
      } else {
        console.log(`[VastraKart Demo OTP][${purpose}][${channel}:${target}] Code: ${otp}`);
      }
      return {
        delivered: true,
        deliveryMode: 'sandbox_preview',
        deliveryProvider: 'sandbox_preview',
        smsGatewayConfigured,
        previewOtp: otp,
      };
    }

    return {
      delivered: false,
      deliveryMode: 'gateway',
      deliveryProvider: 'none',
      smsGatewayConfigured,
      ...(lastGatewayError ? { gatewayError: lastGatewayError } : {}),
    };
  }

  async function issueOtpChallenge(opts: {
    channel: 'email' | 'phone';
    target: string;
    purpose: 'register' | 'login' | 'reset' | 'verify_contact';
    userId?: number | null;
  }) {
    const recent = db
      .prepare(
        `
      SELECT id, created_at FROM otp_challenges
      WHERE target = ? AND purpose = ? AND consumed_at IS NULL
        AND created_at >= datetime('now', '-20 seconds')
      ORDER BY id DESC LIMIT 1
    `
      )
      .get(opts.target, opts.purpose) as { id: number } | undefined;

    if (recent) {
      return { cooldown: true as const };
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = bcrypt.hashSync(otp, 8);
    const challengeToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    db.prepare(
      `
      INSERT INTO otp_challenges (challenge_token, channel, target, purpose, user_id, otp_hash, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
    ).run(challengeToken, opts.channel, opts.target, opts.purpose, opts.userId ?? null, otpHash, expiresAt);

    const dispatch = await dispatchOtpNotification(opts.channel, opts.target, otp, opts.purpose);

    if (!dispatch.delivered) {
      db.prepare('DELETE FROM otp_challenges WHERE challenge_token = ?').run(challengeToken);
    } else if (dispatch.managedByVerify) {
      db.prepare('UPDATE otp_challenges SET otp_hash = ? WHERE challenge_token = ?').run(
        'TWILIO_VERIFY',
        challengeToken
      );
    }

    return {
      cooldown: false as const,
      delivered: dispatch.delivered,
      challengeToken,
      channel: opts.channel,
      maskedTarget: maskContactTarget(opts.channel, opts.target),
      expiresInSeconds: 300,
      deliveryMode: dispatch.deliveryMode,
      deliveryProvider: dispatch.deliveryProvider,
      smsGatewayConfigured: dispatch.smsGatewayConfigured,
      ...(dispatch.gatewayError ? { gatewayError: dispatch.gatewayError } : {}),
      ...(dispatch.previewOtp ? { devPreviewCode: dispatch.previewOtp } : {}),
    };
  }

  async function verifyChallengeCode(challengeToken: string, otp: string, expectedPurpose?: string) {
    const row = db
      .prepare('SELECT * FROM otp_challenges WHERE challenge_token = ?')
      .get(String(challengeToken || '').trim()) as
      | {
          id: number;
          challenge_token: string;
          channel: 'email' | 'phone';
          target: string;
          purpose: string;
          user_id: number | null;
          otp_hash: string;
          attempts: number;
          max_attempts: number;
          verified_at: string | null;
          consumed_at: string | null;
          expires_at: string;
        }
      | undefined;

    if (!row) {
      return { ok: false as const, status: 400, error: 'Invalid OTP session. Please request a new code.' };
    }
    if (expectedPurpose && row.purpose !== expectedPurpose) {
      return { ok: false as const, status: 400, error: 'OTP challenge purpose mismatch.' };
    }
    if (row.consumed_at) {
      return { ok: false as const, status: 400, error: 'This OTP has already been used. Request a fresh code.' };
    }
    if (new Date(row.expires_at).getTime() <= Date.now()) {
      return { ok: false as const, status: 400, error: 'OTP has expired. Please request a new verification code.' };
    }
    if (row.attempts >= row.max_attempts) {
      return { ok: false as const, status: 429, error: 'Maximum verification attempts exceeded. Request a new OTP.' };
    }

    const cleanOtp = String(otp || '').trim();
    let codeMatched = false;

    if (row.otp_hash === 'TWILIO_VERIFY') {
      const tw = getTwilioConfig();
      if (!tw.hasVerify) {
        return {
          ok: false as const,
          status: 503,
          error: 'Twilio Verify service credentials are not configured on the server.',
        };
      }
      if (/^\d{4,8}$/.test(cleanOtp)) {
        try {
          const authHeader = Buffer.from(`${tw.accountSid}:${tw.authToken}`).toString('base64');
          const params = new URLSearchParams({
            To: row.target,
            Code: cleanOtp,
          });
          const resp = await fetch(
            `https://verify.twilio.com/v2/Services/${encodeURIComponent(tw.verifyServiceSid)}/VerificationCheck`,
            {
              method: 'POST',
              headers: {
                Authorization: `Basic ${authHeader}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: params.toString(),
            }
          );
          const vData = (await resp.json().catch(() => null)) as { status?: string } | null;
          codeMatched = Boolean(resp.ok && vData?.status === 'approved');
        } catch {
          return {
            ok: false as const,
            status: 502,
            error: 'Unable to reach Twilio Verify to confirm OTP. Please retry.',
          };
        }
      }
    } else {
      codeMatched = Boolean(/^\d{6}$/.test(cleanOtp) && bcrypt.compareSync(cleanOtp, row.otp_hash));
    }

    if (!codeMatched) {
      db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(row.id);
      const remaining = Math.max(0, row.max_attempts - (row.attempts + 1));
      return {
        ok: false as const,
        status: 400,
        error: remaining > 0 ? `Incorrect OTP. ${remaining} attempt(s) remaining.` : 'Incorrect OTP. Request a new code.',
      };
    }

    const nowIso = new Date().toISOString();
    db.prepare('UPDATE otp_challenges SET verified_at = ? WHERE id = ?').run(nowIso, row.id);
    return { ok: true as const, row };
  }

  function formatAuthUser(u: Record<string, unknown>) {
    return {
      id: Number(u.id),
      name: String(u.name || ''),
      email: String(u.email || ''),
      phone: String(u.phone || ''),
      role: String(u.role || 'customer') as 'customer' | 'tailor' | 'admin',
      city: String(u.city || 'Mumbai'),
      is_verified: Boolean(u.is_verified),
      email_verified: Boolean(u.email_verified),
      phone_verified: Boolean(u.phone_verified),
      status: String(u.status || 'active') as 'active' | 'suspended',
      preferred_language: sanitizeLanguage(u.preferred_language),
      preferred_theme: sanitizeTheme(u.preferred_theme),
      created_at: u.created_at ? String(u.created_at) : undefined,
    };
  }

  // --- AUTH & REAL-TIME OTP VERIFICATION ROUTES ---
  app.post('/api/auth/send-otp', async (req, res) => {
    try {
      const { channel, target, purpose = 'register' } = req.body as {
        channel?: 'email' | 'phone';
        target?: string;
        purpose?: 'register' | 'verify_contact' | 'reset';
      };

      const rawTarget = String(target || '').trim();
      const inferred = detectIdentifierType(rawTarget);
      const resolvedChannel: 'email' | 'phone' | null =
        channel === 'email'
          ? isValidEmailFormat(rawTarget)
            ? 'email'
            : null
          : channel === 'phone'
          ? normalizeIndianPhone(rawTarget)
            ? 'phone'
            : null
          : inferred === 'invalid'
          ? null
          : inferred;

      if (!resolvedChannel) {
        res.status(400).json({ error: 'Enter a valid email address or 10-digit Indian mobile number.' });
        return;
      }

      const normalizedTarget =
        resolvedChannel === 'email' ? rawTarget.toLowerCase() : normalizeIndianPhone(rawTarget);

      if (purpose === 'register') {
        const existing =
          resolvedChannel === 'email'
            ? db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(normalizedTarget)
            : findUserByPhone(normalizedTarget);
        if (existing) {
          res.status(409).json({
            error:
              resolvedChannel === 'email'
                ? 'An account with this email already exists. Please Sign In instead.'
                : 'An account with this mobile number already exists. Please Sign In instead.',
          });
          return;
        }
      }

      let matchedUserId: number | null = null;
      if (purpose === 'reset') {
        const u = findUserByIdentifier(normalizedTarget);
        if (!u) {
          res.status(404).json({ error: 'No registered account found for that email or mobile number.' });
          return;
        }
        matchedUserId = Number(u.id);
      }

      const issued = await issueOtpChallenge({
        channel: resolvedChannel,
        target: normalizedTarget,
        purpose: purpose === 'verify_contact' || purpose === 'reset' ? purpose : 'register',
        userId: matchedUserId,
      });

      if (issued.cooldown) {
        res.status(429).json({ error: 'Please wait 20 seconds before requesting another OTP.' });
        return;
      }
      if (!issued.delivered) {
        const statusCode = issued.gatewayError ? 502 : 503;
        res.status(statusCode).json({
          error:
            resolvedChannel === 'phone'
              ? issued.gatewayError
                ? `SMS delivery failed: ${issued.gatewayError}`
                : 'SMS delivery gateway is not configured. Set Twilio, Fast2SMS, MSG91, 2Factor, or OTP_WEBHOOK_URL in server Secrets.'
              : issued.gatewayError
              ? `Email OTP delivery failed: ${issued.gatewayError}`
              : 'Email OTP delivery gateway is not configured.',
        });
        return;
      }

      res.json({
        challengeToken: issued.challengeToken,
        channel: issued.channel,
        maskedTarget: issued.maskedTarget,
        expiresInSeconds: issued.expiresInSeconds,
        deliveryMode: issued.deliveryMode,
        deliveryProvider: issued.deliveryProvider,
        smsGatewayConfigured: issued.smsGatewayConfigured,
        ...(issued.gatewayError ? { gatewayError: issued.gatewayError } : {}),
        ...(issued.devPreviewCode ? { devPreviewCode: issued.devPreviewCode } : {}),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to send OTP.' });
    }
  });

  app.post('/api/auth/verify-otp-challenge', async (req, res) => {
    const { challengeToken, otp } = req.body as { challengeToken?: string; otp?: string };
    if (!challengeToken || !otp) {
      res.status(400).json({ error: 'Verification token and 6-digit OTP are required.' });
      return;
    }
    const result = await verifyChallengeCode(challengeToken, otp);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      verified: true,
      challengeToken: result.row.challenge_token,
      channel: result.row.channel,
      target: result.row.target,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    try {
      const {
        name,
        email,
        password,
        phone,
        role = 'customer',
        city = 'Mumbai',
        otpChallengeToken,
        shopName,
        specialty,
        neighborhood,
        pincode,
        address,
        workingHours,
        occasions,
        bankDetails,
        verificationDocs,
        portfolioImages,
        lat,
        lng,
        initialServices,
      } = req.body;

      if (role === 'admin') {
        res.status(403).json({ error: 'Administrator accounts cannot be created via public registration.' });
        return;
      }

      if (!name || !email || !password || !phone) {
        res.status(400).json({ error: 'Name, email, phone, and password are required.' });
        return;
      }
      if (!isValidEmailFormat(String(email))) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      const normalizedPhone = normalizeIndianPhone(String(phone));
      if (!normalizedPhone) {
        res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
        return;
      }

      const pwdError = getPasswordValidationError(String(password));
      if (pwdError) {
        res.status(400).json({ error: pwdError });
        return;
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const existingEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(normalizedEmail);
      if (existingEmail) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      const existingPhone = findUserByPhone(normalizedPhone);
      if (existingPhone) {
        res.status(409).json({ error: 'An account with this mobile number already exists.' });
        return;
      }

      // Enforce verified OTP on registration contact (email OR mobile number)
      if (!otpChallengeToken || typeof otpChallengeToken !== 'string') {
        res.status(400).json({ error: 'Verify your mobile number or email via OTP before completing registration.' });
        return;
      }
      const challenge = db
        .prepare('SELECT * FROM otp_challenges WHERE challenge_token = ? AND purpose IN (?, ?)')
        .get(otpChallengeToken.trim(), 'register', 'verify_contact') as
        | {
            id: number;
            channel: 'email' | 'phone';
            target: string;
            verified_at: string | null;
            consumed_at: string | null;
            expires_at: string;
          }
        | undefined;

      if (!challenge || !challenge.verified_at || challenge.consumed_at) {
        res.status(400).json({ error: 'Contact OTP verification is incomplete or already used. Please verify OTP first.' });
        return;
      }
      if (Date.now() - new Date(challenge.verified_at).getTime() > 30 * 60 * 1000) {
        res.status(400).json({ error: 'Contact OTP verification expired. Please verify your mobile number again.' });
        return;
      }
      const targetMatches =
        (challenge.channel === 'email' && challenge.target.toLowerCase() === normalizedEmail) ||
        (challenge.channel === 'phone' && getPhoneLookupCandidates(normalizedPhone).includes(challenge.target));
      if (!targetMatches) {
        res.status(400).json({ error: 'Verified OTP contact does not match the entered email or mobile number.' });
        return;
      }

      const assignedRole = role === 'tailor' ? 'tailor' : 'customer';
      const passwordHash = bcrypt.hashSync(password, 10);
      const prefLang = sanitizeLanguage(req.body.preferred_language || req.body.preferredLanguage);
      const prefTheme = sanitizeTheme(req.body.preferred_theme || req.body.preferredTheme);
      const emailVerifiedFlag = challenge.channel === 'email' ? 1 : 0;
      const phoneVerifiedFlag = challenge.channel === 'phone' ? 1 : 0;
      const nowIso = new Date().toISOString();

      const tx = db.transaction(() => {
        db.prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?').run(nowIso, challenge.id);

        const userId = db
          .prepare(
            `
          INSERT INTO users (name, email, password_hash, phone, role, city, is_verified, email_verified, phone_verified, status, preferred_language, preferred_theme, otp_code)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 'active', ?, ?, NULL)
        `
          )
          .run(
            String(name).trim(),
            normalizedEmail,
            passwordHash,
            normalizedPhone,
            assignedRole,
            city,
            emailVerifiedFlag,
            phoneVerifiedFlag,
            prefLang,
            prefTheme
          )
          .lastInsertRowid as number;

        let createdShopName = '';
        if (assignedRole === 'tailor') {
          const matchedCity = findIndiaCity(String(city), req.body.state ? String(req.body.state) : undefined);
          const shopState = req.body.state
            ? normalizeIndiaStateName(String(req.body.state))
            : matchedCity?.state || 'India';
          const expYears = Math.max(1, Number(req.body.experienceYears) || 1);
          const startPrice = Math.max(200, Number(req.body.startingPrice) || 1200);
          const parsedLat = Number(lat) || matchedCity?.lat || 21.8;
          const parsedLng = Number(lng) || matchedCity?.lng || 79.0;
          const cleanBank = bankDetails && typeof bankDetails === 'object' ? bankDetails : {};
          const cleanDocs = Array.isArray(verificationDocs) ? verificationDocs : [];
          const cleanPortfolio = Array.isArray(portfolioImages) ? portfolioImages : [];
          const cleanOccasions =
            Array.isArray(occasions) && occasions.length > 0
              ? occasions
              : ['Ethnic Wear', 'Casual', 'Wedding Wear', 'Own Fabric'];

          const tailorId = db
            .prepare(
              `
            INSERT INTO tailors (user_id, experience_years, specialty, bio, is_available, verification_status, bank_details, verification_docs)
            VALUES (?, ?, ?, ?, 1, 'pending', ?, ?)
          `
            )
            .run(
              userId,
              expYears,
              specialty || 'Custom Tailoring & Alterations',
              req.body.bio ||
                'Independent tailoring boutique committed to refined fit and hand-finished craftsmanship.',
              JSON.stringify(cleanBank),
              JSON.stringify(cleanDocs)
            ).lastInsertRowid as number;

          createdShopName = shopName ? String(shopName).trim() : `${String(name).trim()} Atelier`;
          const shopId = db
            .prepare(
              `
            INSERT INTO shops (tailor_id, name, tagline, state, city, neighborhood, pincode, address, lat, lng, working_hours, phone, banner_variant, cover_image, rating_avg, review_count, starting_price, turnaround_days, portfolio_images, occasions)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'craft', ?, 0, 0, ?, ?, ?, ?)
          `
            )
            .run(
              tailorId,
              createdShopName,
              req.body.tagline || 'Bespoke tailoring crafted with care.',
              shopState,
              city,
              neighborhood ? String(neighborhood).trim() : city,
              pincode ? String(pincode).trim() : '',
              address ? String(address).trim() : `${city}`,
              parsedLat,
              parsedLng,
              workingHours ? String(workingHours).trim() : '10:30 AM – 8:30 PM',
              normalizedPhone,
              cleanPortfolio[0]?.image_url || '',
              startPrice,
              Math.max(2, Number(req.body.turnaroundDays) || 7),
              JSON.stringify(cleanPortfolio),
              JSON.stringify(cleanOccasions)
            ).lastInsertRowid as number;

          if (Array.isArray(initialServices) && initialServices.length > 0) {
            const insertSrv = db.prepare(
              `INSERT INTO services (shop_id, garment_category, title, description, base_price, estimated_days) VALUES (?, ?, ?, ?, ?, ?)`
            );
            for (const sv of initialServices) {
              if (sv?.title && sv?.base_price) {
                insertSrv.run(
                  shopId,
                  sv.garment_category || 'Custom Designs',
                  String(sv.title).trim(),
                  sv.description || '',
                  Number(sv.base_price),
                  Number(sv.estimated_days) || 7
                );
              }
            }
          } else {
            db.prepare(
              `
              INSERT INTO services (shop_id, garment_category, title, description, base_price, estimated_days)
              VALUES (?, 'Custom Designs', 'Bespoke Tailored Garment', 'Custom pattern drafting and hand-finished stitching.', ?, 7)
            `
            ).run(shopId, startPrice);
          }
        }

        return { userId, createdShopName };
      });

      const { userId, createdShopName } = tx();
      const userPayload: AuthPayload = {
        id: userId,
        email: normalizedEmail,
        role: assignedRole,
        name: String(name).trim(),
      };
      const token = signToken(userPayload);

      if (assignedRole === 'tailor') {
        notifyAdmins(
          'New Tailor Application',
          `${createdShopName} (${city}) applied for atelier verification.`
        );
      }
      io.to('role:admin').emit('admin:updated', { type: 'user:registered', role: assignedRole });

      res.status(201).json({
        token,
        user: {
          ...userPayload,
          phone: normalizedPhone,
          city,
          is_verified: true,
          email_verified: Boolean(emailVerifiedFlag),
          phone_verified: Boolean(phoneVerifiedFlag),
          status: 'active',
          preferred_language: prefLang,
          preferred_theme: prefTheme,
        },
      });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Registration failed' });
    }
  });

  app.post('/api/auth/verify-otp', requireAuth, async (req, res) => {
    const { otp, challengeToken } = req.body as { otp?: string; challengeToken?: string };
    if (challengeToken && otp) {
      const result = await verifyChallengeCode(challengeToken, otp);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      const nowIso = new Date().toISOString();
      db.prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?').run(nowIso, result.row.id);
      const col = result.row.channel === 'phone' ? 'phone_verified' : 'email_verified';
      db.prepare(`UPDATE users SET is_verified = 1, ${col} = 1 WHERE id = ?`).run(req.user!.id);
      res.json({ verified: true, channel: result.row.channel });
      return;
    }
    const user = db.prepare('SELECT id, otp_code FROM users WHERE id = ?').get(req.user!.id) as
      | { id: number; otp_code: string | null }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (user.otp_code && user.otp_code !== String(otp || '').trim()) {
      res.status(400).json({ error: 'Invalid verification code.' });
      return;
    }
    db.prepare('UPDATE users SET is_verified = 1, otp_code = NULL WHERE id = ?').run(user.id);
    res.json({ verified: true });
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { identifier, email, password, otpChannel, challengeToken, otp, portal } = req.body as {
        identifier?: string;
        email?: string;
        password?: string;
        otpChannel?: 'email' | 'phone';
        challengeToken?: string;
        otp?: string;
        portal?: 'admin' | 'storefront';
      };

      const rawId = String(identifier || email || '').trim();
      if (!rawId || !password) {
        res.status(400).json({ error: 'Email or mobile number and password are required.' });
        return;
      }

      const user = findUserByIdentifier(rawId);
      if (!user || !bcrypt.compareSync(password, String(user.password_hash))) {
        res.status(401).json({ error: 'Invalid email/mobile number or password.' });
        return;
      }

      if (user.status === 'suspended') {
        res.status(403).json({
          error: 'This account has been suspended by VastraKart Administration. Contact concierge@vastrakart.in.',
        });
        return;
      }

      if (portal === 'admin' && user.role !== 'admin') {
        res.status(403).json({
          error: 'This portal is restricted strictly to Administrator accounts.',
        });
        return;
      }

      // If OTP verification step is submitted alongside credentials, verify & issue JWT
      if (challengeToken && otp) {
        const verifyRes = await verifyChallengeCode(challengeToken, otp, 'login');
        if (!verifyRes.ok) {
          res.status(verifyRes.status).json({ error: verifyRes.error });
          return;
        }
        if (verifyRes.row.user_id && Number(verifyRes.row.user_id) !== Number(user.id)) {
          res.status(403).json({ error: 'OTP session does not belong to this account.' });
          return;
        }
        const nowIso = new Date().toISOString();
        const verifiedCol = verifyRes.row.channel === 'phone' ? 'phone_verified' : 'email_verified';
        db.prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?').run(nowIso, verifyRes.row.id);
        db.prepare(`UPDATE users SET is_verified = 1, ${verifiedCol} = 1 WHERE id = ?`).run(user.id);

        const refreshed = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown>;
        const payload: AuthPayload = {
          id: Number(refreshed.id),
          email: String(refreshed.email),
          role: refreshed.role as 'customer' | 'tailor' | 'admin',
          name: String(refreshed.name),
        };
        const token = signToken(payload);
        res.json({ token, user: formatAuthUser(refreshed) });
        return;
      }

      // Step 1: Always route OTP to the user's registered mobile number first (unless explicitly switched to email or phone missing)
      const userPhone = normalizeIndianPhone(String(user.phone || ''));
      const chosenChannel: 'email' | 'phone' =
        otpChannel === 'email'
          ? 'email'
          : userPhone
          ? 'phone'
          : 'email';

      const targetContact = chosenChannel === 'phone' ? userPhone : String(user.email).toLowerCase();
      const issued = await issueOtpChallenge({
        channel: chosenChannel,
        target: targetContact,
        purpose: 'login',
        userId: Number(user.id),
      });

      if (issued.cooldown) {
        res.status(429).json({ error: 'An OTP was just sent. Please check your code or wait 20 seconds.' });
        return;
      }
      if (!issued.delivered) {
        const statusCode = issued.gatewayError ? 502 : 503;
        res.status(statusCode).json({
          error:
            chosenChannel === 'phone'
              ? issued.gatewayError
                ? `SMS delivery failed: ${issued.gatewayError}`
                : 'SMS OTP gateway is not configured on the server. Set Twilio, Fast2SMS, MSG91, 2Factor, or OTP_WEBHOOK_URL in Secrets.'
              : issued.gatewayError
              ? `Email OTP delivery failed: ${issued.gatewayError}`
              : 'Email OTP gateway is not configured.',
        });
        return;
      }

      res.json({
        otpRequired: true,
        challengeToken: issued.challengeToken,
        channel: issued.channel,
        maskedTarget: issued.maskedTarget,
        hasPhone: Boolean(userPhone),
        hasEmail: Boolean(user.email),
        expiresInSeconds: issued.expiresInSeconds,
        deliveryMode: issued.deliveryMode,
        deliveryProvider: issued.deliveryProvider,
        smsGatewayConfigured: issued.smsGatewayConfigured,
        ...(issued.gatewayError ? { gatewayError: issued.gatewayError } : {}),
        ...(issued.devPreviewCode ? { devPreviewCode: issued.devPreviewCode } : {}),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Login failed.' });
    }
  });

  app.post('/api/auth/verify-login-otp', async (req, res) => {
    const { challengeToken, otp } = req.body as { challengeToken?: string; otp?: string };
    if (!challengeToken || !otp) {
      res.status(400).json({ error: 'Challenge token and 6-digit OTP are required.' });
      return;
    }
    const verifyRes = await verifyChallengeCode(challengeToken, otp, 'login');
    if (!verifyRes.ok) {
      res.status(verifyRes.status).json({ error: verifyRes.error });
      return;
    }
    const userId = verifyRes.row.user_id;
    if (!userId) {
      res.status(400).json({ error: 'Invalid login verification session.' });
      return;
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
    if (!user || user.status === 'suspended') {
      res.status(403).json({ error: 'Account unavailable or suspended.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const verifiedCol = verifyRes.row.channel === 'phone' ? 'phone_verified' : 'email_verified';
    db.prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?').run(nowIso, verifyRes.row.id);
    db.prepare(`UPDATE users SET is_verified = 1, ${verifiedCol} = 1 WHERE id = ?`).run(userId);

    const refreshed = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
    const payload: AuthPayload = {
      id: Number(refreshed.id),
      email: String(refreshed.email),
      role: refreshed.role as 'customer' | 'tailor' | 'admin',
      name: String(refreshed.name),
    };
    const token = signToken(payload);
    res.json({ token, user: formatAuthUser(refreshed) });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const { identifier, email, channel: requestedChannel } = req.body as {
        identifier?: string;
        email?: string;
        channel?: 'email' | 'phone';
      };
      const rawId = String(identifier || email || '').trim();
      const user = findUserByIdentifier(rawId);
      if (!user) {
        res.status(404).json({ error: 'No account found with that email or mobile number.' });
        return;
      }
      if (user.status === 'suspended') {
        res.status(403).json({
          error: 'This account has been suspended by VastraKart Administration. Contact concierge@vastrakart.in.',
        });
        return;
      }

      const userPhone = normalizeIndianPhone(String(user.phone || ''));
      const channel: 'email' | 'phone' =
        requestedChannel === 'email'
          ? 'email'
          : userPhone
          ? 'phone'
          : 'email';
      const target = channel === 'phone' ? userPhone : String(user.email).toLowerCase();

      const issued = await issueOtpChallenge({
        channel,
        target,
        purpose: 'reset',
        userId: Number(user.id),
      });

      if (issued.cooldown) {
        res.status(429).json({ error: 'Please wait 20 seconds before requesting another reset OTP.' });
        return;
      }
      if (!issued.delivered) {
        const statusCode = issued.gatewayError ? 502 : 503;
        res.status(statusCode).json({
          error:
            channel === 'phone'
              ? issued.gatewayError
                ? `SMS delivery failed: ${issued.gatewayError}`
                : 'SMS OTP gateway is not configured on the server. Set Twilio, Fast2SMS, MSG91, 2Factor, or OTP_WEBHOOK_URL in Secrets.'
              : issued.gatewayError
              ? `Email OTP delivery failed: ${issued.gatewayError}`
              : 'Email OTP gateway is not configured.',
        });
        return;
      }

      res.json({
        challengeToken: issued.challengeToken,
        channel: issued.channel,
        maskedTarget: issued.maskedTarget,
        hasPhone: Boolean(userPhone),
        hasEmail: Boolean(user.email),
        expiresInSeconds: issued.expiresInSeconds,
        deliveryMode: issued.deliveryMode,
        deliveryProvider: issued.deliveryProvider,
        smsGatewayConfigured: issued.smsGatewayConfigured,
        ...(issued.gatewayError ? { gatewayError: issued.gatewayError } : {}),
        ...(issued.devPreviewCode ? { devPreviewCode: issued.devPreviewCode } : {}),
        message:
          channel === 'phone'
            ? `A 6-digit reset OTP has been sent to your registered mobile number ${issued.maskedTarget}.`
            : `A 6-digit reset OTP has been sent to ${issued.maskedTarget}.`,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to process reset request.' });
    }
  });

  app.post('/api/auth/change-password', requireAuth, (req, res) => {
    const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current password and new password are required.' });
      return;
    }
    const pwdErr = getPasswordValidationError(String(newPassword));
    if (pwdErr) {
      res.status(400).json({ error: pwdErr });
      return;
    }
    const user = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.user!.id) as
      | { id: number; password_hash: string }
      | undefined;
    if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const hash = bcrypt.hashSync(newPassword, 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
    res.json({ message: 'Password updated successfully.' });
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    const { identifier, email, challengeToken, otp, newPassword } = req.body as {
      identifier?: string;
      email?: string;
      challengeToken?: string;
      otp?: string;
      newPassword?: string;
    };
    const rawId = String(identifier || email || '').trim();
    if (!otp || !newPassword) {
      res.status(400).json({ error: 'OTP and new password are required.' });
      return;
    }
    const pwdErr = getPasswordValidationError(String(newPassword));
    if (pwdErr) {
      res.status(400).json({ error: pwdErr });
      return;
    }

    if (challengeToken) {
      const verifyRes = await verifyChallengeCode(challengeToken, otp, 'reset');
      if (!verifyRes.ok) {
        res.status(verifyRes.status).json({ error: verifyRes.error });
        return;
      }
      const userId = verifyRes.row.user_id;
      if (!userId) {
        res.status(400).json({ error: 'Unable to locate account for this OTP session.' });
        return;
      }
      const nowIso = new Date().toISOString();
      const hash = bcrypt.hashSync(newPassword, 10);
      db.prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?').run(nowIso, verifyRes.row.id);
      db.prepare('UPDATE users SET password_hash = ?, otp_code = NULL WHERE id = ?').run(hash, userId);
      res.json({ message: 'Password updated successfully.' });
      return;
    }

    const user = findUserByIdentifier(rawId);
    if (!user || !user.otp_code || String(user.otp_code) !== String(otp).trim()) {
      res.status(400).json({ error: 'Invalid or expired OTP.' });
      return;
    }
    const hash = bcrypt.hashSync(newPassword, 10);
    db.prepare('UPDATE users SET password_hash = ?, otp_code = NULL WHERE id = ?').run(hash, Number(user.id));
    res.json({ message: 'Password updated successfully.' });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const user = db
      .prepare(
        'SELECT id, name, email, phone, role, city, is_verified, email_verified, phone_verified, status, preferred_language, preferred_theme, created_at FROM users WHERE id = ?'
      )
      .get(req.user!.id) as Record<string, unknown> | undefined;
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: formatAuthUser(user) });
  });

  app.put('/api/auth/profile', requireAuth, (req, res) => {
    const { name, phone, city, preferred_language, preferred_theme } = req.body;
    if (!name || !phone || !city) {
      res.status(400).json({ error: 'Name, phone, and city are required.' });
      return;
    }
    const normalizedPhone = normalizeIndianPhone(String(phone)) || String(phone).trim();
    const existing = db
      .prepare('SELECT preferred_language, preferred_theme, phone FROM users WHERE id = ?')
      .get(req.user!.id) as { preferred_language?: string; preferred_theme?: string; phone?: string } | undefined;
    const nextLang = preferred_language ? sanitizeLanguage(preferred_language) : sanitizeLanguage(existing?.preferred_language);
    const nextTheme = preferred_theme ? sanitizeTheme(preferred_theme) : sanitizeTheme(existing?.preferred_theme);

    const phoneChanged = existing?.phone && existing.phone !== normalizedPhone;
    db.prepare(
      'UPDATE users SET name = ?, phone = ?, city = ?, preferred_language = ?, preferred_theme = ?, phone_verified = CASE WHEN ? THEN 0 ELSE phone_verified END WHERE id = ?'
    ).run(
      String(name).trim(),
      normalizedPhone,
      String(city).trim(),
      nextLang,
      nextTheme,
      phoneChanged ? 1 : 0,
      req.user!.id
    );
    const updated = db
      .prepare(
        'SELECT id, name, email, phone, role, city, is_verified, email_verified, phone_verified, status, preferred_language, preferred_theme, created_at FROM users WHERE id = ?'
      )
      .get(req.user!.id) as Record<string, unknown>;
    res.json({ user: formatAuthUser(updated) });
  });

  app.patch('/api/auth/preferences', requireAuth, (req, res) => {
    const existing = db
      .prepare('SELECT preferred_language, preferred_theme FROM users WHERE id = ?')
      .get(req.user!.id) as { preferred_language?: string; preferred_theme?: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const nextLang =
      req.body.preferred_language !== undefined
        ? sanitizeLanguage(req.body.preferred_language)
        : sanitizeLanguage(existing.preferred_language);
    const nextTheme =
      req.body.preferred_theme !== undefined
        ? sanitizeTheme(req.body.preferred_theme)
        : sanitizeTheme(existing.preferred_theme);

    db.prepare('UPDATE users SET preferred_language = ?, preferred_theme = ? WHERE id = ?').run(
      nextLang,
      nextTheme,
      req.user!.id
    );
    const updated = db
      .prepare(
        'SELECT id, name, email, phone, role, city, is_verified, email_verified, phone_verified, status, preferred_language, preferred_theme, created_at FROM users WHERE id = ?'
      )
      .get(req.user!.id) as Record<string, unknown>;
    res.json({ user: formatAuthUser(updated) });
  });

  // Optional on-demand user-generated content translation (preserves numbers, measurements, prices)
  app.post('/api/translate', async (req, res) => {
    try {
      const { text, targetLanguage } = req.body as { text?: string; targetLanguage?: string };
      const cleanText = typeof text === 'string' ? text.trim() : '';
      if (!cleanText || cleanText.length > 2000) {
        res.status(400).json({ error: 'Text between 1 and 2000 characters is required.' });
        return;
      }
      const target = sanitizeLanguage(targetLanguage);
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(503).json({
          available: false,
          error: 'On-demand UGC translation requires GEMINI_API_KEY in environment secrets.',
        });
        return;
      }
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const targetLabel = LANGUAGE_NAMES[target] || 'English';
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: cleanText,
        config: {
          systemInstruction: `Translate the user's bespoke tailoring message, service description, stitching instruction, or notification naturally into ${targetLabel}. Preserve ALL numbers, prices (₹), order codes (VK-...), dates, and garment measurement figures verbatim. Output ONLY the translated text with no extra commentary.`,
        },
      });
      const translated = (response.text || '').trim();
      if (!translated) {
        res.status(502).json({ error: 'Translation service returned an empty result.' });
        return;
      }
      res.json({ translatedText: translated, targetLanguage: target });
    } catch (err: unknown) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to translate dynamic content right now.',
      });
    }
  });

  // --- AI ATELIER RECOMMENDATIONS & STITCHING BRIEF (GEMINI 4 HYDROGEN) ---
  app.post('/api/ai/recommendations', async (req, res) => {
    try {
      const {
        occasion = '',
        city = 'All',
        budget = '',
        category = '',
        weave = '',
        prompt = '',
        language = 'en',
      } = req.body as {
        occasion?: string;
        city?: string;
        budget?: string | number;
        category?: string;
        weave?: string;
        prompt?: string;
        language?: string;
      };

      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(503).json({
          available: false,
          error: 'AI Stylist recommendations require GEMINI_API_KEY in environment secrets.',
        });
        return;
      }

      const targetLang = sanitizeLanguage(language);
      const targetLangLabel = LANGUAGE_NAMES[targetLang] || 'English';

      const shopRows = db
        .prepare(
          `
        SELECT s.id, s.name, s.city, s.state, s.neighborhood, s.starting_price, s.turnaround_days, s.rating_avg, t.specialty
        FROM shops s
        JOIN tailors t ON s.tailor_id = t.id
        JOIN users u ON t.user_id = u.id
        WHERE t.verification_status = 'approved' AND u.status = 'active' AND t.is_available = 1
        ${city && city !== 'All' ? 'AND LOWER(s.city) = LOWER(?)' : ''}
        ORDER BY s.is_featured DESC, s.rating_avg DESC
        LIMIT 12
      `
        )
        .all(...(city && city !== 'All' ? [city] : [])) as Array<{
        id: number;
        name: string;
        city: string;
        state: string;
        neighborhood: string;
        starting_price: number;
        turnaround_days: number;
        rating_avg: number;
        specialty: string;
      }>;

      const fallbackShops =
        shopRows.length > 0
          ? shopRows
          : (db
              .prepare(
                `
          SELECT s.id, s.name, s.city, s.state, s.neighborhood, s.starting_price, s.turnaround_days, s.rating_avg, t.specialty
          FROM shops s
          JOIN tailors t ON s.tailor_id = t.id
          JOIN users u ON t.user_id = u.id
          WHERE t.verification_status = 'approved' AND u.status = 'active'
          ORDER BY s.is_featured DESC, s.rating_avg DESC
          LIMIT 10
        `
              )
              .all() as typeof shopRows);

      const servicesByShop = db
        .prepare(
          'SELECT shop_id, garment_category, title, base_price FROM services WHERE active = 1 ORDER BY base_price ASC LIMIT 60'
        )
        .all() as Array<{ shop_id: number; garment_category: string; title: string; base_price: number }>;

      const shopContext = fallbackShops.map((sh) => ({
        shopId: sh.id,
        shopName: sh.name,
        city: sh.city,
        neighborhood: sh.neighborhood,
        startingPriceInr: sh.starting_price,
        turnaroundDays: sh.turnaround_days,
        specialty: sh.specialty,
        sampleServices: servicesByShop.filter((sv) => sv.shop_id === sh.id).slice(0, 4),
      }));

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const generateWithModelFallback = async (
        callParams: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>
      ) => {
        try {
          return await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            ...callParams,
          });
        } catch (primaryErr: unknown) {
          const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
          const isTransient = /503|UNAVAILABLE|high demand|overloaded|429/i.test(msg);
          if (!isTransient) throw primaryErr;
          return await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            ...callParams,
          });
        }
      };

      const extractReadableAiError = (err: unknown, fallbackMsg: string): string => {
        const rawMsg = err instanceof Error ? err.message : String(err || '');
        if (!rawMsg) return fallbackMsg;
        try {
          const parsedErr = JSON.parse(rawMsg) as { error?: { message?: string }; message?: string };
          if (parsedErr?.error?.message) return parsedErr.error.message;
          if (parsedErr?.message) return parsedErr.message;
        } catch {
          // Not nested JSON string
        }
        return rawMsg;
      };

      const userBrief = [
        occasion ? `Occasion: ${occasion}` : '',
        city && city !== 'All' ? `City: ${city}` : 'City: Any across India',
        budget ? `Target Budget (INR): ₹${budget}` : '',
        category && category !== 'All' ? `Preferred Category: ${category}` : '',
        weave && weave !== 'All' ? `Preferred Fabric Weave: ${weave}` : '',
        prompt ? `Custom Style Notes: ${prompt}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      let response;
      try {
        response = await generateWithModelFallback({
          contents: `Customer brief:\n${userBrief || 'Festive Indian bespoke garment recommendation'}\n\nAvailable verified VastraKart ateliers in database:\n${JSON.stringify(
            shopContext
          )}`,
          config: {
            systemInstruction: `You are VastraKart's Master Bespoke Stylist & Karigar Advisor.
Recommend exactly 3 distinct bespoke Indian tailoring looks tailored to the user's brief and matched to the real VastraKart ateliers provided in the context.
IMPORTANT CONSTRAINTS:
1. "category" MUST strictly be one of: "Blouse", "Ethnic Wear", "Western Wear", "Wedding Wear", "Men's Wear", "Own Fabric", "Custom Designs".
2. "fabricWeave" MUST strictly be one of: "banarasi", "kanjeevaram", "khadi", "chanderi", "velvet".
3. "zariTrim" MUST strictly be one of: "gold", "silver", "tonal".
4. "shadeHex" MUST be a valid 6-digit hex color like "#6D1B2D".
5. "matchedShopId" and "matchedShopName" MUST come from the provided ateliers list (or null / "" only if the list is empty).
6. Write "stylistSummary", "title", "shadeName", "silhouetteNote", "tailoringTips", and "rationale" naturally in ${targetLangLabel}. Keep INR numbers clear.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                stylistSummary: { type: Type.STRING },
                recommendations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      category: { type: Type.STRING },
                      fabricWeave: { type: Type.STRING },
                      zariTrim: { type: Type.STRING },
                      shadeName: { type: Type.STRING },
                      shadeHex: { type: Type.STRING },
                      silhouetteNote: { type: Type.STRING },
                      tailoringTips: { type: Type.STRING },
                      estimatedPriceInr: { type: Type.NUMBER },
                      matchedShopId: { type: Type.NUMBER, nullable: true },
                      matchedShopName: { type: Type.STRING },
                      rationale: { type: Type.STRING },
                    },
                    required: [
                      'title',
                      'category',
                      'fabricWeave',
                      'zariTrim',
                      'shadeName',
                      'shadeHex',
                      'silhouetteNote',
                      'tailoringTips',
                      'estimatedPriceInr',
                      'matchedShopName',
                      'rationale',
                    ],
                  },
                },
              },
              required: ['stylistSummary', 'recommendations'],
            },
          },
        });
      } catch (aiErr: unknown) {
        res.status(502).json({
          error: extractReadableAiError(aiErr, 'Unable to generate AI recommendations right now.'),
        });
        return;
      }

      const raw = (response.text || '').trim();
      if (!raw) {
        res.status(502).json({ error: 'AI Stylist returned an empty recommendation response.' });
        return;
      }

      const parsed = JSON.parse(raw) as {
        stylistSummary?: string;
        recommendations?: Array<Record<string, unknown>>;
      };

      const validCategories = new Set([
        'Blouse',
        'Ethnic Wear',
        'Western Wear',
        'Wedding Wear',
        "Men's Wear",
        'Own Fabric',
        'Custom Designs',
      ]);
      const validWeaves = new Set(['banarasi', 'kanjeevaram', 'khadi', 'chanderi', 'velvet']);
      const validZari = new Set(['gold', 'silver', 'tonal']);

      const cleanRecs = (parsed.recommendations || []).slice(0, 3).map((rec) => {
        const matched = fallbackShops.find((s) => s.id === Number(rec.matchedShopId)) || fallbackShops[0];
        const rawCat = String(rec.category || 'Blouse');
        const rawWeave = String(rec.fabricWeave || 'banarasi').toLowerCase();
        const rawZari = String(rec.zariTrim || 'gold').toLowerCase();
        const hexMatch = String(rec.shadeHex || '').match(/^#[0-9a-fA-F]{6}$/);

        return {
          title: String(rec.title || 'Bespoke Silhouette'),
          category: validCategories.has(rawCat) ? rawCat : 'Blouse',
          fabricWeave: validWeaves.has(rawWeave) ? rawWeave : 'banarasi',
          zariTrim: validZari.has(rawZari) ? rawZari : 'gold',
          shadeName: String(rec.shadeName || 'Sindoor Maroon'),
          shadeHex: hexMatch ? hexMatch[0] : '#6D1B2D',
          silhouetteNote: String(rec.silhouetteNote || ''),
          tailoringTips: String(rec.tailoringTips || ''),
          estimatedPriceInr: Math.max(400, Math.round(Number(rec.estimatedPriceInr) || matched?.starting_price || 1800)),
          matchedShopId: matched ? matched.id : null,
          matchedShopName: matched ? matched.name : String(rec.matchedShopName || ''),
          rationale: String(rec.rationale || ''),
        };
      });

      res.json({
        stylistSummary: String(parsed.stylistSummary || ''),
        recommendations: cleanRecs,
        language: targetLang,
      });
    } catch (err: unknown) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to generate AI recommendations right now.',
      });
    }
  });

  app.post('/api/ai/stitching-notes', async (req, res) => {
    try {
      const { category = 'Blouse', fabricWeave = 'banarasi', shadeName = '', notes = '', language = 'en' } =
        req.body as {
          category?: string;
          fabricWeave?: string;
          shadeName?: string;
          notes?: string;
          language?: string;
        };

      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(503).json({
          available: false,
          error: 'AI Stitching Brief assistant requires GEMINI_API_KEY in environment secrets.',
        });
        return;
      }

      const targetLang = sanitizeLanguage(language);
      const targetLangLabel = LANGUAGE_NAMES[targetLang] || 'English';

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const params = {
        contents: `Garment category: ${category}\nFabric weave: ${fabricWeave}\nShade: ${shadeName || 'Signature dye'}\nCustomer notes: ${notes || 'Standard custom fit with clean finish'}`,
        config: {
          systemInstruction: `You are VastraKart's Master Pattern Cutter. Convert the customer's brief into clear, structured tailoring workshop instructions written in ${targetLangLabel}. Include a concise refined workshop brief, 3 to 4 practical stitching checklist bullets (lining, seam allowance, piping/zari placement, closure/fit), and realistic fabric yardage requirement (e.g. "2.5 meters (44\\" width)").`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              refinedNotes: { type: Type.STRING },
              checklist: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              estimatedFabricMeters: { type: Type.STRING },
            },
            required: ['refinedNotes', 'checklist', 'estimatedFabricMeters'],
          },
        },
      };

      let response;
      try {
        response = await ai.models.generateContent({ model: 'gemini-4-hydrogen', ...params });
      } catch (primaryErr: unknown) {
        const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        if (!/503|UNAVAILABLE|high demand|overloaded|429/i.test(msg)) throw primaryErr;
        response = await ai.models.generateContent({ model: 'gemini-3.1-flash-lite', ...params });
      }

      const raw = (response.text || '').trim();
      if (!raw) {
        res.status(502).json({ error: 'AI Stitching Brief returned an empty response.' });
        return;
      }
      const parsed = JSON.parse(raw) as {
        refinedNotes?: string;
        checklist?: string[];
        estimatedFabricMeters?: string;
      };

      res.json({
        refinedNotes: String(parsed.refinedNotes || notes || ''),
        checklist: Array.isArray(parsed.checklist) ? parsed.checklist.map(String).slice(0, 5) : [],
        estimatedFabricMeters: String(parsed.estimatedFabricMeters || '2.5 m'),
        language: targetLang,
      });
    } catch (err: unknown) {
      let friendly = 'Unable to refine stitching brief right now.';
      if (err instanceof Error && err.message) {
        try {
          const parsedErr = JSON.parse(err.message) as { error?: { message?: string }; message?: string };
          friendly = parsedErr?.error?.message || parsedErr?.message || err.message;
        } catch {
          friendly = err.message;
        }
      }
      res.status(502).json({ error: friendly });
    }
  });

  // --- UPLOADS (PUBLIC FOR PARTNER DOCS ON SIGNUP + AUTHENTICATED) ---
  app.post('/api/uploads', requireAuth, upload.array('files', 6), (req, res) => {
    const files = (req.files as Express.Multer.File[]) || [];
    const urls = files.map((f) => `/uploads/${f.filename}`);
    res.json({ urls });
  });

  app.post('/api/uploads/partner-doc', upload.array('files', 4), (req, res) => {
    const files = (req.files as Express.Multer.File[]) || [];
    const docs = files.map((f) => ({ name: f.originalname, url: `/uploads/${f.filename}`, type: f.mimetype }));
    res.json({ docs, urls: docs.map((d) => d.url) });
  });

  app.post('/api/uploads/snapshot', requireAuth, (req, res) => {
    const { dataUrl } = req.body as { dataUrl?: string };
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
      res.status(400).json({ error: 'Valid PNG dataUrl is required.' });
      return;
    }
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
    if (base64.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Snapshot image too large.' });
      return;
    }
    const filename = `studio3d_${Date.now()}_${Math.round(Math.random() * 1e4)}.png`;
    fs.writeFileSync(path.join(uploadsDir, filename), Buffer.from(base64, 'base64'));
    res.json({ url: `/uploads/${filename}` });
  });

  // --- CITIES & GEOSPATIAL SHOP DISCOVERY ---
  app.get('/api/cities', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const stateFilter = typeof req.query.state === 'string' ? req.query.state : '';
    const limit = Math.min(250, Math.max(10, Number(req.query.limit) || 100));

    const matchedCities =
      q || (stateFilter && stateFilter !== 'All')
        ? searchIndiaCities(q, stateFilter, limit)
        : MAJOR_INDIA_HUB_LOCATIONS.slice(0, limit);

    res.json({
      totalCities: ALL_INDIA_CITIES.length,
      totalStates: INDIA_STATES_META.length,
      cities: matchedCities.map((c) => ({
        name: c.name,
        lat: c.lat,
        lng: c.lng,
        state: c.state,
        stateCode: c.stateCode,
        isMajorHub: c.isMajorHub,
      })),
      states: INDIA_STATES_META.map((s) => ({
        code: s.code,
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        cityCount: s.cityCount,
      })),
    });
  });

  function findNearestIndiaCity(lat: number, lng: number) {
    let best = ALL_INDIA_CITIES[0];
    let bestDist = Number.POSITIVE_INFINITY;
    for (const c of ALL_INDIA_CITIES) {
      const d = haversineKm(lat, lng, c.lat, c.lng);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return { city: best, distanceKm: bestDist };
  }

  function getCategoryConciergeBasePrice(category: string): number {
    const map: Record<string, number> = {
      Blouse: 950,
      'Ethnic Wear': 2200,
      'Western Wear': 2600,
      'Wedding Wear': 4800,
      "Men's Wear": 3200,
      'Own Fabric': 1400,
      'Custom Designs': 1800,
    };
    return map[category] || 1800;
  }

  async function reverseGeocodeCoordinates(lat: number, lng: number, lang: string) {
    const nearest = findNearestIndiaCity(lat, lng);
    const fallbackCity = nearest.city?.name || 'Mumbai';
    const fallbackState = nearest.city?.state || 'Maharashtra';
    const apiKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
    let quotaExceeded = false;

    if (apiKey) {
      // 1A: Google Geocoding API v4
      try {
        const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
        url.searchParams.set('location.latitude', String(lat));
        url.searchParams.set('location.longitude', String(lng));
        url.searchParams.set('languageCode', lang);
        url.searchParams.set('regionCode', 'IN');

        const gRes = await fetch(url.toString(), {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.addressComponents',
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          },
        });

        if (gRes.status === 429) quotaExceeded = true;
        if (gRes.ok) {
          const gData = (await gRes.json()) as {
            results?: Array<{
              formattedAddress?: string;
              addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
            }>;
          };
          const first = gData.results?.[0];
          if (first) {
            const comps = first.addressComponents || [];
            const findComp = (typeName: string) =>
              comps.find((c) => Array.isArray(c.types) && c.types.includes(typeName));

            const rawCity =
              findComp('locality')?.longText ||
              findComp('administrative_area_level_2')?.longText ||
              findComp('sublocality_level_1')?.longText ||
              fallbackCity;
            const rawLocality =
              findComp('sublocality_level_1')?.longText ||
              findComp('neighborhood')?.longText ||
              findComp('sublocality')?.longText ||
              rawCity;
            const rawState = findComp('administrative_area_level_1')?.longText || fallbackState;
            const pincode = findComp('postal_code')?.longText || '';
            const countryCode = findComp('country')?.shortText || 'IN';

            const matchedIndiaCity = findIndiaCity(rawCity, rawState);
            return {
              lat,
              lng,
              city: matchedIndiaCity?.name || rawCity,
              state: matchedIndiaCity?.state || normalizeIndiaStateName(rawState) || rawState || fallbackState,
              locality: rawLocality,
              formattedAddress: first.formattedAddress || `${rawLocality}, ${rawCity}`,
              pincode,
              countryCode,
              source: 'google_geocoding' as const,
            };
          }
        }
      } catch {
        // Fall through to Geocoding REST v3 / Nominatim
      }

      // 1B: Google Geocoding REST API fallback (works on keys where v3 Geocoding API is active)
      try {
        const gUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
        gUrl.searchParams.set('latlng', `${lat},${lng}`);
        gUrl.searchParams.set('language', lang);
        gUrl.searchParams.set('key', apiKey);
        const gRes3 = await fetch(gUrl.toString());
        if (gRes3.status === 429) quotaExceeded = true;
        if (gRes3.ok) {
          const gData3 = (await gRes3.json()) as {
            status?: string;
            results?: Array<{
              formatted_address?: string;
              address_components?: Array<{ long_name?: string; short_name?: string; types?: string[] }>;
            }>;
          };
          if (gData3.status === 'OVER_QUERY_LIMIT') quotaExceeded = true;
          const first = gData3.results?.[0];
          if (gData3.status === 'OK' && first) {
            const comps = first.address_components || [];
            const findComp = (typeName: string) =>
              comps.find((c) => Array.isArray(c.types) && c.types.includes(typeName));
            const rawCity =
              findComp('locality')?.long_name ||
              findComp('administrative_area_level_2')?.long_name ||
              findComp('sublocality_level_1')?.long_name ||
              fallbackCity;
            const rawLocality =
              findComp('sublocality_level_1')?.long_name ||
              findComp('neighborhood')?.long_name ||
              findComp('sublocality')?.long_name ||
              rawCity;
            const rawState = findComp('administrative_area_level_1')?.long_name || fallbackState;
            const pincode = findComp('postal_code')?.long_name || '';
            const countryCode = findComp('country')?.short_name || 'IN';
            const matchedIndiaCity = findIndiaCity(rawCity, rawState);
            return {
              lat,
              lng,
              city: matchedIndiaCity?.name || rawCity,
              state: matchedIndiaCity?.state || normalizeIndiaStateName(rawState) || rawState || fallbackState,
              locality: rawLocality,
              formattedAddress: first.formatted_address || `${rawLocality}, ${rawCity}`,
              pincode,
              countryCode,
              source: 'google_geocoding' as const,
            };
          }
        }
      } catch {
        // Fall through to Nominatim
      }
    }

    // 2: OpenStreetMap Nominatim real-world reverse geocoding fallback
    try {
      const nUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}&accept-language=${encodeURIComponent(lang)}`;
      const nRes = await fetch(nUrl, {
        headers: {
          'User-Agent': 'VastraKart-Marketplace/1.0 (+https://www.vastraKart.in)',
          Accept: 'application/json',
        },
      });
      if (nRes.ok) {
        const nData = (await nRes.json()) as {
          display_name?: string;
          address?: {
            suburb?: string;
            neighbourhood?: string;
            city_district?: string;
            city?: string;
            town?: string;
            village?: string;
            county?: string;
            state_district?: string;
            state?: string;
            postcode?: string;
            country_code?: string;
          };
        };
        const a = nData.address;
        if (a) {
          const rawCity = a.city || a.town || a.village || a.state_district || a.county || fallbackCity;
          const rawLocality = a.neighbourhood || a.suburb || a.city_district || rawCity;
          const rawState = a.state || fallbackState;
          const matchedIndiaCity = findIndiaCity(rawCity, rawState);
          return {
            lat,
            lng,
            city: matchedIndiaCity?.name || rawCity,
            state: matchedIndiaCity?.state || normalizeIndiaStateName(rawState) || rawState || fallbackState,
            locality: rawLocality,
            formattedAddress: nData.display_name || `${rawLocality}, ${rawCity}`,
            pincode: a.postcode || '',
            countryCode: (a.country_code || 'in').toUpperCase(),
            quotaExceeded,
            source: 'nominatim' as const,
          };
        }
      }
    } catch {
      // Fall through to local GeoNames nearest India city
    }

    return {
      lat,
      lng,
      city: fallbackCity,
      state: fallbackState,
      locality: fallbackCity,
      formattedAddress: `${fallbackCity}, ${fallbackState}`,
      pincode: '',
      countryCode: 'IN',
      quotaExceeded,
      source: 'geonames_fallback' as const,
    };
  }

  app.get('/api/location/reverse-geocode', async (req, res) => {
    try {
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      const lang = sanitizeLanguage(req.query.lang);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
        return;
      }

      const geo = await reverseGeocodeCoordinates(lat, lng, lang);
      if (geo.quotaExceeded) {
        res.setHeader('X-GMP-Quota-Exceeded', '1');
      }
      res.json(geo);
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to resolve location.' });
    }
  });

  app.get('/api/location/ip-locate', async (req, res) => {
    try {
      const lang = sanitizeLanguage(req.query.lang);
      const forwarded = req.headers['x-forwarded-for'];
      const rawIp = Array.isArray(forwarded)
        ? forwarded[0]
        : typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.socket.remoteAddress || '';
      const cleanIp = rawIp.replace(/^::ffff:/, '').trim();
      const isPrivateIp =
        !cleanIp ||
        cleanIp === '127.0.0.1' ||
        cleanIp === '::1' ||
        cleanIp.startsWith('10.') ||
        cleanIp.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(cleanIp);

      // Try client IP lookup first when a public client IP is present
      if (!isPrivateIp) {
        try {
          const ipRes = await fetch(`https://ipwho.is/${encodeURIComponent(cleanIp)}`);
          if (ipRes.ok) {
            const ipData = (await ipRes.json()) as {
              success?: boolean;
              latitude?: number;
              longitude?: number;
              city?: string;
              region?: string;
              postal?: string;
              country_code?: string;
            };
            if (
              ipData.success !== false &&
              Number.isFinite(ipData.latitude) &&
              Number.isFinite(ipData.longitude)
            ) {
              const geo = await reverseGeocodeCoordinates(Number(ipData.latitude), Number(ipData.longitude), lang);
              res.json({
                ...geo,
                city: geo.city || ipData.city || 'Mumbai',
                state: geo.state || ipData.region || '',
                pincode: geo.pincode || ipData.postal || '',
                countryCode: geo.countryCode || ipData.country_code || '',
                approximate: true,
                source: 'ip_fallback',
              });
              return;
            }
          }
        } catch {
          // Fall through to Google Geolocation API
        }
      }

      // Google Maps Platform Geolocation API fallback
      const apiKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
      if (apiKey) {
        try {
          const gRes = await fetch(`https://www.googleapis.com/geolocation/v1/geolocate?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
            },
            body: JSON.stringify({ considerIp: true }),
          });
          if (gRes.status === 429) {
            res.status(429).json({ error: 'Google Maps Geolocation quota exceeded.' });
            return;
          }
          if (gRes.ok) {
            const gData = (await gRes.json()) as { location?: { lat?: number; lng?: number } };
            if (Number.isFinite(gData.location?.lat) && Number.isFinite(gData.location?.lng)) {
              const geo = await reverseGeocodeCoordinates(
                Number(gData.location!.lat),
                Number(gData.location!.lng),
                lang
              );
              res.json({
                ...geo,
                approximate: true,
                source: 'google_geolocation',
              });
              return;
            }
          }
        } catch {
          // Unable to locate via Google Geolocation API
        }
      }

      res.status(503).json({ error: 'Automatic IP location unavailable on local network.' });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to determine approximate location.' });
    }
  });

  app.get('/api/shops/nearby-real', async (req, res) => {
    try {
      const latParam = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
      const lngParam = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
      const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
      const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
      const queryText = typeof req.query.query === 'string' ? req.query.query.trim() : '';
      const openNowOnly = req.query.openNow === '1' || req.query.openNow === 'true';
      const lang = sanitizeLanguage(req.query.lang);

      let center: { lat: number; lng: number } | null =
        latParam !== null && lngParam !== null && Number.isFinite(latParam) && Number.isFinite(lngParam)
          ? { lat: latParam, lng: lngParam }
          : null;

      if (!center && city && city !== 'All') {
        center = getCityCoordinates(city, state && state !== 'All' ? state : undefined);
      }
      if (!center && state && state !== 'All') {
        center = getCityCoordinates(undefined, state);
      }
      if (!center) {
        center = { lat: 19.076, lng: 72.8777 };
      }

      const cityLabel =
        city && city !== 'All'
          ? city
          : findNearestIndiaCity(center.lat, center.lng).city?.name || 'India';
      const stateLabel =
        state && state !== 'All'
          ? normalizeIndiaStateName(state)
          : findNearestIndiaCity(center.lat, center.lng).city?.state || 'India';

      const textQuery = queryText
        ? `${queryText} tailor boutique ${city && city !== 'All' ? `in ${city}` : ''}`.trim()
        : `tailor bespoke boutique alterations ${city && city !== 'All' ? `in ${city}` : `near ${cityLabel}`}`.trim();

      const apiKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
      if (!apiKey) {
        res.json({
          places: [],
          source: 'unconfigured',
          center,
          city: cityLabel,
          state: stateLabel,
          query: textQuery,
        });
        return;
      }

      const placesBody: Record<string, unknown> = {
        textQuery,
        locationBias: {
          circle: {
            center: { latitude: center.lat, longitude: center.lng },
            radius: 25000.0,
          },
        },
        languageCode: lang,
        regionCode: 'IN',
        pageSize: 12,
      };
      if (openNowOnly) {
        placesBody.openNow = true;
      }

      const pRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location,places.rating,places.userRatingCount,places.googleMapsUri,places.googleMapsLinks,places.nationalPhoneNumber,places.regularOpeningHours.openNow,places.businessStatus,places.primaryTypeDisplayName',
        },
        body: JSON.stringify(placesBody),
      });

      if (pRes.status === 401 || pRes.status === 403) {
        res.json({
          places: [],
          source: 'client_fallback_needed',
          center,
          city: cityLabel,
          state: stateLabel,
          query: textQuery,
        });
        return;
      }

      if (!pRes.ok) {
        const errPayload = await pRes.json().catch(() => ({}));
        const statusCode = pRes.status === 429 ? 429 : 502;
        res.status(statusCode).json({
          places: [],
          source: 'error',
          error: (errPayload as { error?: { message?: string } })?.error?.message || `Places lookup failed (${pRes.status})`,
        });
        return;
      }

      const data = (await pRes.json()) as {
        places?: Array<{
          id?: string;
          displayName?: { text?: string };
          formattedAddress?: string;
          shortFormattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          rating?: number;
          userRatingCount?: number;
          googleMapsUri?: string;
          googleMapsLinks?: { directionsUri?: string; placeUri?: string };
          nationalPhoneNumber?: string;
          regularOpeningHours?: { openNow?: boolean };
          businessStatus?: string;
          primaryTypeDisplayName?: { text?: string };
        }>;
      };

      const places = (data.places || [])
        .filter((p) => p.id && p.displayName?.text && p.location?.latitude !== undefined && p.location?.longitude !== undefined)
        .map((p) => {
          const pLat = Number(p.location!.latitude);
          const pLng = Number(p.location!.longitude);
          return {
            placeId: String(p.id),
            name: String(p.displayName!.text),
            address: String(p.formattedAddress || p.shortFormattedAddress || ''),
            shortAddress: String(p.shortFormattedAddress || p.formattedAddress || ''),
            city: cityLabel,
            state: stateLabel,
            lat: pLat,
            lng: pLng,
            rating: typeof p.rating === 'number' ? p.rating : null,
            userRatingCount: Number(p.userRatingCount || 0),
            phone: p.nationalPhoneNumber || '',
            openNow: typeof p.regularOpeningHours?.openNow === 'boolean' ? p.regularOpeningHours.openNow : null,
            businessStatus: p.businessStatus || 'OPERATIONAL',
            primaryType: p.primaryTypeDisplayName?.text || 'Tailor Shop',
            googleMapsUri: p.googleMapsUri || p.googleMapsLinks?.placeUri || `https://www.google.com/maps/place/?q=place_id:${p.id}`,
            directionsUri:
              p.googleMapsLinks?.directionsUri ||
              `https://www.google.com/maps/dir/?api=1&destination=${pLat},${pLng}&destination_place_id=${p.id}`,
            distance_km: haversineKm(center!.lat, center!.lng, pLat, pLng),
            source: 'google_places' as const,
          };
        })
        .sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999));

      res.json({
        places,
        source: 'google_places_new',
        center,
        city: cityLabel,
        state: stateLabel,
        query: textQuery,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to fetch nearby tailoring shops.' });
    }
  });

  app.get('/api/shops', (req, res) => {
    const {
      state,
      city,
      search,
      pincode,
      category,
      occasion,
      maxPrice,
      minRating,
      maxDistance,
      featured,
      lat,
      lng,
      sort = 'rating',
      page = '1',
      limit = '24',
    } = req.query;

    const rows = db
      .prepare(
        `
      SELECT
        s.*,
        t.experience_years,
        t.specialty,
        t.bio,
        t.is_available,
        t.verification_status,
        u.name as owner_name
      FROM shops s
      JOIN tailors t ON s.tailor_id = t.id
      JOIN users u ON t.user_id = u.id
      WHERE t.verification_status = 'approved' AND u.status = 'active'
    `
      )
      .all() as Array<Record<string, unknown>>;

    const servicesRows = db.prepare('SELECT * FROM services WHERE active = 1').all() as Array<{
      id: number;
      shop_id: number;
      garment_category: string;
      title: string;
      description: string;
      base_price: number;
      estimated_days: number;
      image_url: string;
      active: number;
    }>;

    const requestedCityCoords =
      city && String(city) !== 'All'
        ? getCityCoordinates(String(city), state ? String(state) : undefined)
        : null;
    const requestedStateCoords =
      state && String(state) !== 'All' ? getCityCoordinates(undefined, String(state)) : null;

    const userLat = lat
      ? Number(lat)
      : requestedCityCoords
      ? requestedCityCoords.lat
      : requestedStateCoords
      ? requestedStateCoords.lat
      : 21.8;
    const userLng = lng
      ? Number(lng)
      : requestedCityCoords
      ? requestedCityCoords.lng
      : requestedStateCoords
      ? requestedStateCoords.lng
      : 79.0;

    let shops = rows.map((r) => {
      const shopServices = servicesRows.filter((sv) => sv.shop_id === r.id);
      const distanceKm = haversineKm(userLat, userLng, Number(r.lat), Number(r.lng));
      const matched = findIndiaCity(String(r.city), String(r.state || ''));
      const fallbackState = normalizeIndiaStateName(String(r.state || '')) || matched?.state || 'India';
      return {
        ...r,
        state: fallbackState,
        portfolio_images: safeJsonParse(r.portfolio_images, []),
        occasions: safeJsonParse(r.occasions, []),
        services: shopServices,
        distance_km: distanceKm,
      };
    });

    if (featured === '1') {
      const featuredOnly = shops.filter((s) => Number((s as Record<string, unknown>).is_featured) === 1);
      if (featuredOnly.length > 0) {
        shops = featuredOnly;
      }
    }
    if (state && String(state) !== 'All') {
      const targetAliases = new Set(getStateMatchAliases(String(state)));
      targetAliases.add(String(state).trim().toLowerCase());
      shops = shops.filter((s) => {
        const rec = s as Record<string, unknown>;
        const shopStateLower = String(rec.state || '').trim().toLowerCase();
        const shopStateNorm = normalizeIndiaStateName(String(rec.state || '')).toLowerCase();
        return targetAliases.has(shopStateLower) || targetAliases.has(shopStateNorm);
      });
    }
    if (city && String(city) !== 'All') {
      const requestedCanonical = (findIndiaCity(String(city), state ? String(state) : undefined)?.name || String(city)).toLowerCase();
      shops = shops.filter((s) => {
        const sc = String((s as Record<string, unknown>).city || '').trim().toLowerCase();
        const scCanonical = (findIndiaCity(sc)?.name || sc).toLowerCase();
        return sc === String(city).trim().toLowerCase() || scCanonical === requestedCanonical;
      });
    }
    if (pincode && String(pincode).trim()) {
      const pin = String(pincode).trim();
      shops = shops.filter((s) => String((s as Record<string, unknown>).pincode || '').includes(pin));
    }
    if (search) {
      const q = String(search).toLowerCase();
      shops = shops.filter((s) => {
        const record = s as Record<string, unknown>;
        return (
          String(record.name).toLowerCase().includes(q) ||
          String(record.neighborhood).toLowerCase().includes(q) ||
          String(record.city).toLowerCase().includes(q) ||
          String(record.state || '').toLowerCase().includes(q) ||
          String(record.pincode || '').toLowerCase().includes(q) ||
          String(record.specialty).toLowerCase().includes(q) ||
          String(record.tagline).toLowerCase().includes(q)
        );
      });
    }
    if (category && String(category) !== 'All') {
      const cat = String(category).toLowerCase();
      shops = shops.filter(
        (s) =>
          s.services.some((sv) => sv.garment_category.toLowerCase() === cat) ||
          (s.occasions as string[]).some((o) => o.toLowerCase() === cat)
      );
    }
    if (occasion && String(occasion) !== 'All') {
      const occ = String(occasion).toLowerCase();
      shops = shops.filter((s) => (s.occasions as string[]).some((o) => o.toLowerCase() === occ));
    }
    if (maxPrice) {
      const mp = Number(maxPrice);
      shops = shops.filter((s) => Number((s as Record<string, unknown>).starting_price) <= mp);
    }
    if (minRating) {
      const mr = Number(minRating);
      shops = shops.filter((s) => Number((s as Record<string, unknown>).rating_avg) >= mr);
    }
    if (maxDistance) {
      const md = Number(maxDistance);
      shops = shops.filter((s) => s.distance_km <= md);
    }

    if (sort === 'distance') {
      shops.sort((a, b) => a.distance_km - b.distance_km);
    } else if (sort === 'price_low') {
      shops.sort(
        (a, b) =>
          Number((a as Record<string, unknown>).starting_price) -
          Number((b as Record<string, unknown>).starting_price)
      );
    } else {
      shops.sort((a, b) => {
        const fDiff =
          Number((b as Record<string, unknown>).is_featured || 0) -
          Number((a as Record<string, unknown>).is_featured || 0);
        if (fDiff !== 0) return fDiff;
        return (
          Number((b as Record<string, unknown>).rating_avg) -
          Number((a as Record<string, unknown>).rating_avg)
        );
      });
    }

    const total = shops.length;
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(50, Math.max(1, Number(limit) || 24));
    const paginated = shops.slice((p - 1) * l, p * l);

    res.json({
      shops: paginated,
      total,
      page: p,
      totalPages: Math.max(1, Math.ceil(total / l)),
    });
  });

  app.get('/api/shops/:id', (req, res) => {
    const shopId = Number(req.params.id);
    const shop = db
      .prepare(
        `
      SELECT s.*, t.user_id as owner_user_id, t.experience_years, t.specialty, t.bio, t.is_available, t.verification_status, u.name as owner_name, u.status as user_status
      FROM shops s
      JOIN tailors t ON s.tailor_id = t.id
      JOIN users u ON t.user_id = u.id
      WHERE s.id = ?
    `
      )
      .get(shopId) as Record<string, unknown> | undefined;

    if (!shop || shop.user_status === 'suspended') {
      res.status(404).json({ error: 'Tailoring atelier not found' });
      return;
    }

    // Check optional bearer token if shop is pending/rejected
    if (shop.verification_status !== 'approved') {
      let allowed = false;
      const header = req.headers.authorization;
      if (header?.startsWith('Bearer ')) {
        try {
          const decoded = jwt.verify(header.slice(7), JWT_SECRET) as AuthPayload;
          if (decoded.role === 'admin' || decoded.id === Number(shop.owner_user_id)) {
            allowed = true;
          }
        } catch {
          allowed = false;
        }
      }
      if (!allowed) {
        res.status(404).json({ error: 'Tailoring atelier is pending verification.' });
        return;
      }
    }

    const services = db.prepare('SELECT * FROM services WHERE shop_id = ? AND active = 1').all(shopId);
    const reviews = db.prepare('SELECT * FROM reviews WHERE shop_id = ? ORDER BY created_at DESC').all(shopId);

    res.json({
      shop: {
        ...shop,
        portfolio_images: safeJsonParse(shop.portfolio_images, []),
        occasions: safeJsonParse(shop.occasions, []),
        services,
        reviews,
      },
    });
  });

  app.get('/api/reviews/featured', (_req, res) => {
    const reviews = db
      .prepare(
        `
      SELECT r.*, s.name as shop_name, s.city as shop_city
      FROM reviews r
      JOIN shops s ON r.shop_id = s.id
      JOIN tailors t ON s.tailor_id = t.id
      JOIN users u ON t.user_id = u.id
      WHERE t.verification_status = 'approved' AND u.status = 'active'
      ORDER BY r.rating DESC, r.created_at DESC
      LIMIT 6
    `
      )
      .all();
    res.json({ reviews });
  });

  // --- SHOP REPORTS ---
  app.post('/api/shops/:id/report', requireAuth, (req, res) => {
    const shopId = Number(req.params.id);
    const { reason } = req.body as { reason?: string };
    if (!reason || !String(reason).trim()) {
      res.status(400).json({ error: 'Please specify a reason for reporting.' });
      return;
    }
    const shop = db.prepare('SELECT id, name FROM shops WHERE id = ?').get(shopId) as
      | { id: number; name: string }
      | undefined;
    if (!shop) {
      res.status(404).json({ error: 'Shop not found.' });
      return;
    }
    const id = db
      .prepare('INSERT INTO shop_reports (shop_id, reporter_id, reason) VALUES (?, ?, ?)')
      .run(shopId, req.user!.id, String(reason).trim()).lastInsertRowid;

    notifyAdmins('Atelier Reported', `${req.user!.name} reported ${shop.name}: ${String(reason).trim().slice(0, 80)}`);
    io.to('role:admin').emit('admin:updated', { type: 'shop_report:created' });
    res.status(201).json({ id, ok: true });
  });

  // --- CUSTOMER SAVED DESIGNS ---
  app.get('/api/saved-designs', requireAuth, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM saved_designs WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.user!.id) as Array<Record<string, unknown>>;
    const formatted = rows.map((r) => ({
      ...r,
      config_json: safeJsonParse(r.config_json, {}),
      reference_images: safeJsonParse(r.reference_images, []),
    }));
    res.json({ designs: formatted });
  });

  app.post('/api/saved-designs', requireAuth, (req, res) => {
    const { title, category, config_json = {}, reference_images = [], notes = '', snapshot_url = '' } = req.body;
    if (!title || !category) {
      res.status(400).json({ error: 'Design title and garment category are required.' });
      return;
    }
    const id = db
      .prepare(
        `
      INSERT INTO saved_designs (user_id, title, category, config_json, reference_images, notes, snapshot_url)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        req.user!.id,
        String(title).trim(),
        String(category).trim(),
        JSON.stringify(config_json),
        JSON.stringify(reference_images),
        String(notes),
        String(snapshot_url)
      ).lastInsertRowid;

    const created = db.prepare('SELECT * FROM saved_designs WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({
      design: {
        ...created,
        config_json: safeJsonParse(created.config_json, {}),
        reference_images: safeJsonParse(created.reference_images, []),
      },
    });
  });

  app.delete('/api/saved-designs/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM saved_designs WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user!.id);
    res.json({ deleted: true });
  });

  // --- CUSTOMER MEASUREMENTS & ADDRESSES ---
  app.get('/api/measurements', requireAuth, (req, res) => {
    const rows = db.prepare('SELECT * FROM measurements WHERE user_id = ? ORDER BY created_at DESC').all(req.user!.id);
    res.json({ measurements: rows });
  });

  app.post('/api/measurements', requireAuth, (req, res) => {
    const { label, garment_type, chest, waist, hips, shoulder, sleeve_length, garment_length, neck_depth, inseam, notes } =
      req.body;
    if (!label || !garment_type) {
      res.status(400).json({ error: 'Profile label and garment type are required.' });
      return;
    }
    const id = db
      .prepare(
        `
      INSERT INTO measurements (user_id, label, garment_type, chest, waist, hips, shoulder, sleeve_length, garment_length, neck_depth, inseam, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        req.user!.id,
        label,
        garment_type,
        chest || null,
        waist || null,
        hips || null,
        shoulder || null,
        sleeve_length || null,
        garment_length || null,
        neck_depth || null,
        inseam || null,
        notes || ''
      ).lastInsertRowid;
    const measurement = db.prepare('SELECT * FROM measurements WHERE id = ?').get(id);
    res.status(201).json({ measurement });
  });

  app.delete('/api/measurements/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM measurements WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user!.id);
    res.json({ deleted: true });
  });

  app.get('/api/addresses', requireAuth, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
      .all(req.user!.id);
    res.json({ addresses: rows });
  });

  app.post('/api/addresses', requireAuth, (req, res) => {
    const { label, full_name, phone, line1, line2, city, state, pincode, is_default } = req.body;
    if (!label || !full_name || !phone || !line1 || !city || !pincode) {
      res.status(400).json({ error: 'Please complete all required address fields.' });
      return;
    }
    if (is_default) {
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
    }
    const id = db
      .prepare(
        `
      INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, pincode, is_default)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        req.user!.id,
        label,
        full_name,
        phone,
        line1,
        line2 || '',
        city,
        state ? normalizeIndiaStateName(String(state)) : findIndiaCity(String(city))?.state || 'India',
        pincode,
        is_default ? 1 : 0
      ).lastInsertRowid;
    const address = db.prepare('SELECT * FROM addresses WHERE id = ?').get(id);
    res.status(201).json({ address });
  });

  app.delete('/api/addresses/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user!.id);
    res.json({ deleted: true });
  });

  app.get('/api/notifications', requireAuth, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
      .all(req.user!.id);
    res.json({ notifications: rows });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
      Number(req.params.id),
      req.user!.id
    );
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
    res.json({ ok: true });
  });

  app.delete('/api/notifications/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM notifications WHERE id = ? AND user_id = ?').run(
      Number(req.params.id),
      req.user!.id
    );
    res.json({ deleted: true });
  });

  app.delete('/api/notifications', requireAuth, (req, res) => {
    db.prepare('DELETE FROM notifications WHERE user_id = ? AND is_read = 1').run(req.user!.id);
    res.json({ cleared: true });
  });

  // --- RAZORPAY PAYMENT ORDER & BACKEND VERIFICATION ---
  app.post('/api/payments/create-order', requireAuth, async (req, res) => {
    try {
      const rzpCreds = getRazorpayCredentials();
      if (!rzpCreds) {
        res.status(503).json({
          error:
            'Online Razorpay payments require RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server Secrets. Select Pay on Delivery (COD) or configure Razorpay.',
        });
        return;
      }

      const {
        shop_id,
        service_id,
        concierge_place_id,
        garment_category = 'Custom Designs',
        pickup_mode = 'pickup',
        express = false,
      } = req.body as {
        shop_id?: number | null;
        service_id?: number | null;
        concierge_place_id?: string;
        garment_category?: string;
        pickup_mode?: string;
        express?: boolean;
      };

      let basePrice = 0;
      if (shop_id) {
        const shop = db
          .prepare(
            `
          SELECT s.id, s.starting_price
          FROM shops s
          JOIN tailors t ON s.tailor_id = t.id
          JOIN users u ON t.user_id = u.id
          WHERE s.id = ? AND t.verification_status = 'approved' AND u.status = 'active'
        `
          )
          .get(Number(shop_id)) as { id: number; starting_price: number } | undefined;
        if (!shop) {
          res.status(404).json({ error: 'Selected tailoring boutique is unavailable.' });
          return;
        }
        basePrice = shop.starting_price;
        if (service_id) {
          const srv = db
            .prepare('SELECT base_price FROM services WHERE id = ? AND shop_id = ?')
            .get(Number(service_id), shop.id) as { base_price: number } | undefined;
          if (srv) basePrice = srv.base_price;
        }
      } else if (concierge_place_id && String(concierge_place_id).trim()) {
        basePrice = getCategoryConciergeBasePrice(String(garment_category || 'Custom Designs'));
      } else {
        res.status(400).json({ error: 'Please select a verified VastraKart atelier or nearby tailoring shop.' });
        return;
      }

      const configuredPickup = Number(getPlatformSetting('pickup_fee', '99')) || 99;
      const configuredExpress = Number(getPlatformSetting('express_fee', '350')) || 350;
      const pickupFee = pickup_mode === 'pickup' ? configuredPickup : 0;
      const expressFee = express ? configuredExpress : 0;
      const totalAmount = basePrice + pickupFee + expressFee;
      const amountInPaise = Math.round(totalAmount * 100);

      const authHeader = Buffer.from(`${rzpCreds.keyId}:${rzpCreds.keySecret}`).toString('base64');
      const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountInPaise,
          currency: 'INR',
          receipt: `vk_${req.user!.id}_${Date.now()}`.slice(0, 40),
          notes: {
            customer_id: String(req.user!.id),
            garment_category: String(garment_category || 'Custom Designs'),
          },
        }),
      });

      const rzpBody = (await rzpResponse.json().catch(() => null)) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string; reason?: string };
      } | null;

      if (!rzpResponse.ok || !rzpBody?.id) {
        res.status(502).json({
          error: rzpBody?.error?.description || `Razorpay order creation failed (HTTP ${rzpResponse.status}).`,
        });
        return;
      }

      res.json({
        razorpayOrderId: rzpBody.id,
        amountInPaise: rzpBody.amount ?? amountInPaise,
        amount: totalAmount,
        currency: rzpBody.currency || 'INR',
        keyId: rzpCreds.keyId,
      });
    } catch (err: unknown) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to reach Razorpay payment gateway.',
      });
    }
  });

  // --- ORDERS ---
  app.post('/api/orders', requireAuth, requireRole('customer', 'admin'), async (req, res) => {
    try {
      const {
        shop_id = null,
        service_id = null,
        concierge_place_id = '',
        concierge_atelier_name = '',
        garment_category,
        reference_images = [],
        design_notes = '',
        measurement_mode,
        measurement_id = null,
        measurement_snapshot = {},
        pickup_mode,
        address_id = null,
        address_snapshot = {},
        preferred_date,
        pickup_slot = '11:00 AM – 2:00 PM',
        express = false,
        payment_method = 'Razorpay',
        razorpay_order_id = '',
        razorpay_payment_id = '',
        razorpay_signature = '',
      } = req.body;

      const hasShopId = Boolean(shop_id);
      const cleanPlaceId = typeof concierge_place_id === 'string' ? concierge_place_id.trim() : '';
      const cleanConciergeName = typeof concierge_atelier_name === 'string' ? concierge_atelier_name.trim() : '';

      if ((!hasShopId && !cleanPlaceId) || !garment_category || !measurement_mode || !pickup_mode || !preferred_date) {
        res.status(400).json({ error: 'Missing required stitching order fields.' });
        return;
      }

      let shop:
        | { id: number; name: string; starting_price: number; tailor_user_id: number }
        | undefined;
      if (hasShopId) {
        shop = db
          .prepare(
            `
          SELECT s.*, t.user_id as tailor_user_id, t.verification_status, u.status as tailor_status
          FROM shops s
          JOIN tailors t ON s.tailor_id = t.id
          JOIN users u ON t.user_id = u.id
          WHERE s.id = ? AND t.verification_status = 'approved' AND u.status = 'active'
        `
          )
          .get(Number(shop_id)) as
          | { id: number; name: string; starting_price: number; tailor_user_id: number }
          | undefined;

        if (!shop) {
          res.status(404).json({ error: 'Selected tailoring boutique is not available or pending approval.' });
          return;
        }
      }

      let basePrice = shop
        ? shop.starting_price
        : getCategoryConciergeBasePrice(String(garment_category));
      if (shop && service_id) {
        const srv = db
          .prepare('SELECT base_price FROM services WHERE id = ? AND shop_id = ?')
          .get(Number(service_id), shop.id) as { base_price: number } | undefined;
        if (srv) basePrice = srv.base_price;
      }

      const displayAtelierName = shop?.name || cleanConciergeName || 'VastraKart Concierge Tailor';
      const configuredPickup = Number(getPlatformSetting('pickup_fee', '99')) || 99;
      const configuredExpress = Number(getPlatformSetting('express_fee', '350')) || 350;
      const pickupFee = pickup_mode === 'pickup' ? configuredPickup : 0;
      const expressFee = express ? configuredExpress : 0;
      const totalAmount = basePrice + pickupFee + expressFee;

      if (payment_method !== 'COD') {
        const rzpCreds = getRazorpayCredentials();
        if (!rzpCreds) {
          res.status(503).json({
            error:
              'Online Razorpay payments require RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server Secrets. Select Pay on Delivery (COD) instead.',
          });
          return;
        }
        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
          res.status(400).json({ error: 'Missing payment verification tokens. Complete Razorpay checkout first.' });
          return;
        }
        if (
          !verifyRazorpaySignature(
            String(razorpay_order_id),
            String(razorpay_payment_id),
            String(razorpay_signature),
            rzpCreds.keySecret
          )
        ) {
          res.status(400).json({ error: 'Invalid payment signature. Order payment could not be verified.' });
          return;
        }

        // Verify payment status & amount directly against Razorpay Payments API
        const authHeader = Buffer.from(`${rzpCreds.keyId}:${rzpCreds.keySecret}`).toString('base64');
        const verifyResp = await fetch(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(String(razorpay_payment_id))}`,
          { headers: { Authorization: `Basic ${authHeader}` } }
        );
        const paymentObj = (await verifyResp.json().catch(() => null)) as {
          id?: string;
          order_id?: string;
          amount?: number;
          status?: string;
          error?: { description?: string };
        } | null;

        if (!verifyResp.ok || !paymentObj) {
          res.status(502).json({
            error: paymentObj?.error?.description || 'Could not verify payment with Razorpay API.',
          });
          return;
        }
        if (
          paymentObj.order_id !== String(razorpay_order_id) ||
          paymentObj.amount !== Math.round(totalAmount * 100) ||
          !['captured', 'authorized'].includes(String(paymentObj.status || ''))
        ) {
          res.status(400).json({
            error: 'Razorpay payment status or amount mismatch. Please complete payment again.',
          });
          return;
        }
      }

      const orderCode = `VK-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const nowIso = new Date().toISOString();

      const initialHistory = [
        {
          status: 'New Request',
          timestamp: nowIso,
          note:
            payment_method === 'COD'
              ? `Order submitted to ${displayAtelierName} (Pay on Delivery).`
              : `Order submitted to ${displayAtelierName} & payment verified (${payment_method}).`,
        },
      ];

      const tx = db.transaction(() => {
        const orderId = db
          .prepare(
            `
          INSERT INTO orders (
            order_code, customer_id, shop_id, service_id, concierge_place_id, concierge_atelier_name, garment_category, reference_images,
            design_notes, measurement_mode, measurement_id, measurement_snapshot, pickup_mode,
            address_id, address_snapshot, preferred_date, estimated_completion_date, pickup_slot, base_price, pickup_fee,
            express_fee, total_amount, status, status_history, progress_photos, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New Request', ?, '[]', ?, ?)
        `
          )
          .run(
            orderCode,
            req.user!.id,
            shop ? shop.id : null,
            shop ? service_id || null : null,
            cleanPlaceId,
            cleanConciergeName || displayAtelierName,
            garment_category,
            JSON.stringify(reference_images),
            design_notes,
            measurement_mode,
            measurement_id,
            JSON.stringify(measurement_snapshot),
            pickup_mode,
            address_id,
            JSON.stringify(address_snapshot),
            preferred_date,
            preferred_date,
            pickup_slot,
            basePrice,
            pickupFee,
            expressFee,
            totalAmount,
            JSON.stringify(initialHistory),
            nowIso,
            nowIso
          ).lastInsertRowid as number;

        const txRef = razorpay_payment_id || `COD_${orderCode.replace(/-/g, '_')}`;
        db.prepare(
          `
          INSERT INTO payments (order_id, user_id, amount, method, razorpay_order_id, razorpay_payment_id, razorpay_signature, transaction_ref, status, paid_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
        ).run(
          orderId,
          req.user!.id,
          totalAmount,
          payment_method,
          razorpay_order_id,
          razorpay_payment_id,
          razorpay_signature,
          txRef,
          payment_method === 'COD' ? 'pending' : 'paid',
          nowIso
        );

        const notifTitle = `New Custom Order ${orderCode}`;
        const notifMsg = `${req.user!.name} placed a ${garment_category} stitching brief (${
          measurement_mode === 'home_visit' ? 'Doorstep Measurement' : 'Manual Measurements'
        }) for ${displayAtelierName}.`;

        let notifId: number | null = null;
        if (shop?.tailor_user_id) {
          notifId = db
            .prepare(
              `
            INSERT INTO notifications (user_id, title, message, order_id, created_at)
            VALUES (?, ?, ?, ?, ?)
          `
            )
            .run(shop.tailor_user_id, notifTitle, notifMsg, orderId, nowIso).lastInsertRowid as number;
        }

        return { orderId, notifId, notifTitle, notifMsg };
      });

      const { orderId, notifId, notifTitle, notifMsg } = tx();
      const created = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;

      const formattedOrder = {
        ...created,
        reference_images: safeJsonParse(created.reference_images, []),
        measurement_snapshot: safeJsonParse(created.measurement_snapshot, {}),
        address_snapshot: safeJsonParse(created.address_snapshot, {}),
        status_history: safeJsonParse(created.status_history, []),
        progress_photos: safeJsonParse(created.progress_photos, []),
        shop_name: displayAtelierName,
        customer_name: req.user!.name,
      };

      if (shop) {
        io.to(`shop:${shop.id}`).to('role:admin').emit('order:created', formattedOrder);
        if (notifId) {
          io.to(`user:${shop.tailor_user_id}`).emit('notification:new', {
            id: notifId,
            title: notifTitle,
            message: notifMsg,
            order_id: orderId,
            created_at: nowIso,
          });
        }
      } else {
        io.to('role:admin').emit('order:created', formattedOrder);
        notifyAdmins(notifTitle, notifMsg, orderId);
      }
      io.to('role:admin').emit('admin:updated', { type: 'order:created', orderId });

      res.status(201).json({ order: formattedOrder, orderCode });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Order creation failed' });
    }
  });

  app.get('/api/orders', requireAuth, (req, res) => {
    let rows: Array<Record<string, unknown>> = [];
    if (req.user!.role === 'customer') {
      rows = db
        .prepare(
          `
        SELECT o.*,
               COALESCE(NULLIF(s.name, ''), NULLIF(o.concierge_atelier_name, ''), 'VastraKart Concierge') as shop_name,
               COALESCE(NULLIF(s.city, ''), '') as shop_city,
               COALESCE(NULLIF(s.neighborhood, ''), '') as shop_neighborhood,
               p.method as payment_method, p.status as payment_status, p.transaction_ref
        FROM orders o
        LEFT JOIN shops s ON o.shop_id = s.id
        LEFT JOIN payments p ON p.order_id = o.id
        WHERE o.customer_id = ?
        ORDER BY o.created_at DESC
      `
        )
        .all(req.user!.id) as Array<Record<string, unknown>>;
    } else if (req.user!.role === 'tailor') {
      rows = db
        .prepare(
          `
        SELECT o.*, u.name as customer_name, u.phone as customer_phone, s.name as shop_name, p.method as payment_method, p.status as payment_status
        FROM orders o
        JOIN shops s ON o.shop_id = s.id
        JOIN tailors t ON s.tailor_id = t.id
        JOIN users u ON o.customer_id = u.id
        LEFT JOIN payments p ON p.order_id = o.id
        WHERE t.user_id = ?
        ORDER BY o.created_at DESC
      `
        )
        .all(req.user!.id) as Array<Record<string, unknown>>;
    } else {
      rows = db
        .prepare(
          `
        SELECT o.*, u.name as customer_name,
               COALESCE(NULLIF(s.name, ''), NULLIF(o.concierge_atelier_name, ''), 'VastraKart Concierge') as shop_name,
               p.method as payment_method, p.status as payment_status
        FROM orders o
        LEFT JOIN shops s ON o.shop_id = s.id
        JOIN users u ON o.customer_id = u.id
        LEFT JOIN payments p ON p.order_id = o.id
        ORDER BY o.created_at DESC
      `
        )
        .all() as Array<Record<string, unknown>>;
    }

    const formatted = rows.map((r) => ({
      ...r,
      reference_images: safeJsonParse(r.reference_images, []),
      measurement_snapshot: safeJsonParse(r.measurement_snapshot, {}),
      address_snapshot: safeJsonParse(r.address_snapshot, {}),
      status_history: safeJsonParse(r.status_history, []),
      progress_photos: safeJsonParse(r.progress_photos, []),
    }));

    res.json({ orders: formatted, statusFlow: ORDER_LIFECYCLE });
  });

  app.post('/api/orders/:id/cancel', requireAuth, (req, res) => {
    const orderId = Number(req.params.id);
    const { reason } = req.body;
    const order = db
      .prepare(
        `
      SELECT o.*, t.user_id as tailor_user_id FROM orders o
      LEFT JOIN shops s ON o.shop_id = s.id
      LEFT JOIN tailors t ON s.tailor_id = t.id
      WHERE o.id = ?
    `
      )
      .get(orderId) as
      | {
          id: number;
          order_code: string;
          customer_id: number;
          shop_id: number | null;
          tailor_user_id: number | null;
          status: string;
          status_history: string;
        }
      | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.customer_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to cancel this order.' });
      return;
    }

    const cancellable = ['New Request', 'Accepted', 'Fabric Pickup'];
    if (req.user!.role !== 'admin' && !cancellable.includes(order.status)) {
      res.status(400).json({ error: `Cannot cancel order once it has reached "${order.status}".` });
      return;
    }

    const history = safeJsonParse<Array<{ status: string; timestamp: string; note: string }>>(order.status_history, []);
    const nowIso = new Date().toISOString();
    const cleanReason = reason ? String(reason).trim() : 'Cancelled prior to stitching.';
    history.push({
      status: 'Cancelled',
      timestamp: nowIso,
      note:
        req.user!.role === 'admin'
          ? `Cancelled by Administration: ${cleanReason}`
          : `Cancelled by customer: ${cleanReason}`,
    });

    db.prepare('UPDATE orders SET status = ?, status_history = ?, cancellation_reason = ?, updated_at = ? WHERE id = ?').run(
      'Cancelled',
      JSON.stringify(history),
      cleanReason,
      nowIso,
      orderId
    );
    db.prepare("UPDATE payments SET status = 'refunded' WHERE order_id = ? AND status = 'paid'").run(orderId);

    if (order.tailor_user_id) {
      const tailorNotifId = db
        .prepare(
          `
        INSERT INTO notifications (user_id, title, message, order_id, created_at)
        VALUES (?, ?, ?, ?, ?)
      `
        )
        .run(order.tailor_user_id, `${order.order_code} Cancelled`, cleanReason, orderId, nowIso)
        .lastInsertRowid as number;

      io.to(`user:${order.tailor_user_id}`).emit('notification:new', {
        id: tailorNotifId,
        user_id: order.tailor_user_id,
        title: `${order.order_code} Cancelled`,
        message: cleanReason,
        order_id: orderId,
        is_read: 0,
        created_at: nowIso,
      });
    } else {
      notifyAdmins(`${order.order_code} Cancelled`, cleanReason, orderId);
    }

    if (req.user!.role === 'admin') {
      const custNotifId = db
        .prepare(
          `INSERT INTO notifications (user_id, title, message, order_id, created_at) VALUES (?, ?, ?, ?, ?)`
        )
        .run(order.customer_id, `${order.order_code} Cancelled`, cleanReason, orderId, nowIso)
        .lastInsertRowid as number;

      io.to(`user:${order.customer_id}`).emit('notification:new', {
        id: custNotifId,
        user_id: order.customer_id,
        title: `${order.order_code} Cancelled`,
        message: cleanReason,
        order_id: orderId,
        is_read: 0,
        created_at: nowIso,
      });
    }

    const roomEmit = order.shop_id
      ? io.to(`user:${order.customer_id}`).to(`shop:${order.shop_id}`).to('role:admin')
      : io.to(`user:${order.customer_id}`).to('role:admin');
    roomEmit.emit('order:status_updated', {
      orderId,
      orderCode: order.order_code,
      status: 'Cancelled',
      status_history: history,
    });
    io.to('role:admin').emit('admin:updated', { type: 'order:cancelled', orderId });

    res.json({ status: 'Cancelled', status_history: history });
  });

  app.post('/api/orders/:id/confirm-completed', requireAuth, (req, res) => {
    const orderId = Number(req.params.id);
    const order = db
      .prepare(
        `
      SELECT o.*, t.user_id as tailor_user_id
      FROM orders o
      LEFT JOIN shops s ON o.shop_id = s.id
      LEFT JOIN tailors t ON s.tailor_id = t.id
      WHERE o.id = ?
    `
      )
      .get(orderId) as
      | {
          id: number;
          order_code: string;
          customer_id: number;
          shop_id: number | null;
          tailor_user_id: number | null;
          status: string;
          status_history: string;
        }
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.customer_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to confirm completion.' });
      return;
    }
    if (order.status !== 'Delivered') {
      res.status(400).json({ error: 'Only delivered orders can be confirmed as Completed.' });
      return;
    }
    const history = safeJsonParse<Array<{ status: string; timestamp: string; note: string }>>(order.status_history, []);
    const nowIso = new Date().toISOString();
    history.push({ status: 'Completed', timestamp: nowIso, note: 'Customer confirmed garment fit & delivery.' });

    db.prepare('UPDATE orders SET status = ?, status_history = ?, updated_at = ? WHERE id = ?').run(
      'Completed',
      JSON.stringify(history),
      nowIso,
      orderId
    );

    const completedTitle = `${order.order_code}: Fit Confirmed`;
    const completedMsg = 'Customer confirmed garment fit and final delivery.';
    if (order.tailor_user_id) {
      const completedNotifId = db
        .prepare('INSERT INTO notifications (user_id, title, message, order_id, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(order.tailor_user_id, completedTitle, completedMsg, orderId, nowIso).lastInsertRowid as number;

      io.to(`user:${order.tailor_user_id}`).emit('notification:new', {
        id: completedNotifId,
        user_id: order.tailor_user_id,
        title: completedTitle,
        message: completedMsg,
        order_id: orderId,
        is_read: 0,
        created_at: nowIso,
      });
    } else {
      notifyAdmins(completedTitle, completedMsg, orderId);
    }

    const completeEmit = order.shop_id
      ? io.to(`user:${order.customer_id}`).to(`shop:${order.shop_id}`).to('role:admin')
      : io.to(`user:${order.customer_id}`).to('role:admin');
    completeEmit.emit('order:status_updated', {
      orderId,
      orderCode: order.order_code,
      status: 'Completed',
      status_history: history,
    });
    io.to('role:admin').emit('admin:updated', { type: 'order:completed', orderId });
    res.json({ status: 'Completed', status_history: history });
  });

  app.patch('/api/orders/:id/status', requireAuth, requireRole('tailor', 'admin'), (req, res) => {
    const orderId = Number(req.params.id);
    const { status, note, estimated_completion_date, progress_photo } = req.body as {
      status?: string;
      note?: string;
      estimated_completion_date?: string;
      progress_photo?: string;
    };
    const allowed = [...ORDER_LIFECYCLE, 'Rejected'];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid order status value.' });
      return;
    }

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
      | {
          id: number;
          order_code: string;
          customer_id: number;
          status: string;
          status_history: string;
          progress_photos: string;
          estimated_completion_date: string;
          shop_id: number;
        }
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    if (req.user!.role === 'tailor') {
      const ownsShop = db
        .prepare(`SELECT s.id FROM shops s JOIN tailors t ON s.tailor_id = t.id WHERE s.id = ? AND t.user_id = ?`)
        .get(order.shop_id, req.user!.id);
      if (!ownsShop) {
        res.status(403).json({ error: 'You do not manage this atelier order.' });
        return;
      }
    }

    if (['Completed', 'Cancelled', 'Rejected'].includes(order.status)) {
      res.status(400).json({ error: `Order is already finalized as "${order.status}".` });
      return;
    }

    const currentIdx = ORDER_LIFECYCLE.indexOf(order.status as (typeof ORDER_LIFECYCLE)[number]);
    const nextIdx = ORDER_LIFECYCLE.indexOf(status as (typeof ORDER_LIFECYCLE)[number]);

    if (status === 'Rejected') {
      if (order.status !== 'New Request') {
        res.status(400).json({ error: 'Orders can only be rejected while in New Request state.' });
        return;
      }
    } else if (nextIdx <= currentIdx || (req.user!.role === 'tailor' && nextIdx > currentIdx + 1)) {
      res.status(400).json({
        error: `Invalid transition from "${order.status}" to "${status}". Follow sequential milestones.`,
      });
      return;
    }

    const history = safeJsonParse<Array<{ status: string; timestamp: string; note: string }>>(order.status_history, []);
    const photos = safeJsonParse<string[]>(order.progress_photos, []);
    if (progress_photo && typeof progress_photo === 'string') {
      photos.push(progress_photo);
    }

    const nowIso = new Date().toISOString();
    history.push({
      status,
      timestamp: nowIso,
      note: note || `Order updated to ${status}.`,
    });

    const nextEstDate =
      estimated_completion_date !== undefined && estimated_completion_date.trim()
        ? estimated_completion_date.trim()
        : order.estimated_completion_date;

    db.prepare(
      `
      UPDATE orders
      SET status = ?, status_history = ?, estimated_completion_date = ?, progress_photos = ?, updated_at = ?
      WHERE id = ?
    `
    ).run(status, JSON.stringify(history), nextEstDate, JSON.stringify(photos), nowIso, orderId);

    if (status === 'Delivered' || status === 'Completed') {
      db.prepare("UPDATE payments SET status = 'paid' WHERE order_id = ? AND status = 'pending'").run(orderId);
    } else if (status === 'Rejected') {
      db.prepare("UPDATE payments SET status = 'refunded' WHERE order_id = ? AND status = 'paid'").run(orderId);
    }

    const notifTitle = `${order.order_code}: ${status}`;
    const notifMsg = note || `Your garment status is now ${status}.`;
    const notifId = db
      .prepare(
        `
      INSERT INTO notifications (user_id, title, message, order_id, created_at)
      VALUES (?, ?, ?, ?, ?)
    `
      )
      .run(order.customer_id, notifTitle, notifMsg, orderId, nowIso).lastInsertRowid as number;

    io.to(`user:${order.customer_id}`).to(`shop:${order.shop_id}`).to('role:admin').emit('order:status_updated', {
      orderId,
      orderCode: order.order_code,
      status,
      status_history: history,
    });
    io.to('role:admin').emit('admin:updated', { type: 'order:status_updated', orderId, status });
    io.to(`user:${order.customer_id}`).emit('notification:new', {
      id: notifId,
      title: notifTitle,
      message: notifMsg,
      order_id: orderId,
      created_at: nowIso,
    });

    res.json({
      status,
      status_history: history,
      estimated_completion_date: nextEstDate,
      progress_photos: photos,
    });
  });

  // Upload optional progress photo on an active order
  app.post('/api/orders/:id/progress-photo', requireAuth, requireRole('tailor', 'admin'), (req, res) => {
    const orderId = Number(req.params.id);
    const { photo_url, note } = req.body as { photo_url?: string; note?: string };
    if (!photo_url) {
      res.status(400).json({ error: 'Photo URL is required.' });
      return;
    }
    const order = db.prepare('SELECT id, order_code, customer_id, shop_id, progress_photos FROM orders WHERE id = ?').get(orderId) as
      | { id: number; order_code: string; customer_id: number; shop_id: number; progress_photos: string }
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const photos = safeJsonParse<string[]>(order.progress_photos, []);
    photos.push(photo_url);
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE orders SET progress_photos = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(photos),
      nowIso,
      orderId
    );
    const photoTitle = `${order.order_code}: Stitching Progress Photo`;
    const photoMsg = note || 'Your tailor uploaded a new work-in-progress garment photo.';
    const photoNotifId = db
      .prepare('INSERT INTO notifications (user_id, title, message, order_id, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(order.customer_id, photoTitle, photoMsg, orderId, nowIso).lastInsertRowid as number;

    io.to(`user:${order.customer_id}`).emit('notification:new', {
      id: photoNotifId,
      user_id: order.customer_id,
      title: photoTitle,
      message: photoMsg,
      order_id: orderId,
      is_read: 0,
      created_at: nowIso,
    });
    io.to(`user:${order.customer_id}`).to(`shop:${order.shop_id}`).emit('order:status_updated', {
      orderId,
      orderCode: order.order_code,
      status: 'Progress Photo Added',
    });
    res.json({ progress_photos: photos });
  });

  // --- REAL-TIME ORDER CHAT MESSAGES ---
  app.get('/api/orders/:id/messages', requireAuth, (req, res) => {
    const orderId = Number(req.params.id);
    const order = db
      .prepare(
        `
      SELECT o.id, o.customer_id, t.user_id as tailor_user_id
      FROM orders o
      LEFT JOIN shops s ON o.shop_id = s.id
      LEFT JOIN tailors t ON s.tailor_id = t.id
      WHERE o.id = ?
    `
      )
      .get(orderId) as { id: number; customer_id: number; tailor_user_id: number | null } | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (
      req.user!.role !== 'admin' &&
      req.user!.id !== order.customer_id &&
      (!order.tailor_user_id || req.user!.id !== order.tailor_user_id)
    ) {
      res.status(403).json({ error: 'Not authorized to view messages for this order.' });
      return;
    }

    const messages = db
      .prepare('SELECT * FROM order_messages WHERE order_id = ? ORDER BY created_at ASC, id ASC')
      .all(orderId);
    res.json({ messages });
  });

  app.post('/api/orders/:id/messages', requireAuth, (req, res) => {
    const orderId = Number(req.params.id);
    const { message } = req.body as { message?: string };
    if (!message || !String(message).trim()) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const order = db
      .prepare(
        `
      SELECT o.id, o.order_code, o.customer_id, o.shop_id, t.user_id as tailor_user_id
      FROM orders o
      LEFT JOIN shops s ON o.shop_id = s.id
      LEFT JOIN tailors t ON s.tailor_id = t.id
      WHERE o.id = ?
    `
      )
      .get(orderId) as
      | { id: number; order_code: string; customer_id: number; shop_id: number | null; tailor_user_id: number | null }
      | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (
      req.user!.role !== 'admin' &&
      req.user!.id !== order.customer_id &&
      (!order.tailor_user_id || req.user!.id !== order.tailor_user_id)
    ) {
      res.status(403).json({ error: 'Not authorized to message on this order.' });
      return;
    }

    const cleanMsg = String(message).trim();
    const nowIso = new Date().toISOString();
    const msgId = db
      .prepare(
        `
      INSERT INTO order_messages (order_id, sender_id, sender_name, sender_role, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `
      )
      .run(orderId, req.user!.id, req.user!.name, req.user!.role, cleanMsg, nowIso).lastInsertRowid;

    const createdMsg = db.prepare('SELECT * FROM order_messages WHERE id = ?').get(msgId);
    const recipientUserId = req.user!.id === order.customer_id ? order.tailor_user_id : order.customer_id;

    if (recipientUserId) {
      db.prepare(
        `
        INSERT INTO notifications (user_id, title, message, order_id, created_at)
        VALUES (?, ?, ?, ?, ?)
      `
      ).run(recipientUserId, `Message on ${order.order_code}`, `${req.user!.name}: ${cleanMsg.slice(0, 90)}`, orderId, nowIso);

      io.to(`user:${recipientUserId}`).emit('notification:new', {
        id: Date.now(),
        title: `Message on ${order.order_code}`,
        message: `${req.user!.name}: ${cleanMsg.slice(0, 90)}`,
        order_id: orderId,
        created_at: nowIso,
      });
    } else {
      notifyAdmins(`Message on ${order.order_code}`, `${req.user!.name}: ${cleanMsg.slice(0, 90)}`, orderId);
    }

    const msgRoom = order.shop_id
      ? io.to(`user:${order.customer_id}`).to(`shop:${order.shop_id}`)
      : io.to(`user:${order.customer_id}`).to('role:admin');
    msgRoom.emit('order:message_new', {
      orderId,
      message: createdMsg,
    });

    res.status(201).json({ message: createdMsg });
  });

  // --- REVIEWS ---
  app.post('/api/reviews', requireAuth, (req, res) => {
    const { shop_id, order_id, rating, comment } = req.body;
    if (!shop_id || !rating || !comment) {
      res.status(400).json({ error: 'Rating and comment are required.' });
      return;
    }
    const rVal = Math.min(5, Math.max(1, Number(rating)));
    db.prepare(
      `
      INSERT INTO reviews (shop_id, order_id, customer_id, customer_name, rating, comment)
      VALUES (?, ?, ?, ?, ?, ?)
    `
    ).run(Number(shop_id), order_id || null, req.user!.id, req.user!.name, rVal, String(comment).trim());

    const stats = db
      .prepare('SELECT AVG(rating) as avg_rating, COUNT(*) as cnt FROM reviews WHERE shop_id = ?')
      .get(Number(shop_id)) as { avg_rating: number | null; cnt: number };
    db.prepare('UPDATE shops SET rating_avg = ?, review_count = ? WHERE id = ?').run(
      stats.cnt > 0 ? Math.round((stats.avg_rating || 0) * 10) / 10 : 0,
      stats.cnt,
      Number(shop_id)
    );
    io.emit('shop:updated', { shopId: Number(shop_id) });
    io.to('role:admin').emit('admin:updated', { type: 'review:created', shopId: Number(shop_id) });
    res.status(201).json({ ok: true });
  });

  // --- COMPLAINTS / DISPUTES ---
  app.get('/api/complaints', requireAuth, (req, res) => {
    if (req.user!.role === 'admin') {
      const rows = db
        .prepare(
          `
        SELECT c.*, o.order_code, u.name as customer_name
        FROM complaints c
        JOIN orders o ON c.order_id = o.id
        JOIN users u ON c.user_id = u.id
        ORDER BY c.created_at DESC
      `
        )
        .all();
      res.json({ complaints: rows });
      return;
    }
    const rows = db
      .prepare(
        `
      SELECT c.*, o.order_code FROM complaints c JOIN orders o ON c.order_id = o.id WHERE c.user_id = ? ORDER BY c.created_at DESC
    `
      )
      .all(req.user!.id);
    res.json({ complaints: rows });
  });

  app.post('/api/complaints', requireAuth, (req, res) => {
    const { order_id, subject, description } = req.body;
    if (!order_id || !subject || !description) {
      res.status(400).json({ error: 'Order, subject, and description are required.' });
      return;
    }
    const id = db
      .prepare(
        `
      INSERT INTO complaints (order_id, user_id, subject, description)
      VALUES (?, ?, ?, ?)
    `
      )
      .run(Number(order_id), req.user!.id, String(subject).trim(), String(description).trim()).lastInsertRowid;
    const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
    notifyAdmins('New Order Support Ticket', `${req.user!.name}: ${String(subject).trim()}`, Number(order_id));
    io.to('role:admin').emit('admin:updated', { type: 'complaint:created', orderId: Number(order_id) });
    res.status(201).json({ complaint });
  });

  app.patch('/api/complaints/:id', requireAuth, requireRole('admin'), (req, res) => {
    const { status, admin_note } = req.body;
    db.prepare('UPDATE complaints SET status = ?, admin_note = ? WHERE id = ?').run(
      status || 'resolved',
      admin_note || '',
      Number(req.params.id)
    );
    io.to('role:admin').emit('admin:updated', { type: 'complaint:updated' });
    res.json({ ok: true });
  });

  // --- TAILOR PARTNER DASHBOARD ---
  app.get('/api/tailor/dashboard', requireAuth, requireRole('tailor'), (req, res) => {
    const tailor = db.prepare('SELECT * FROM tailors WHERE user_id = ?').get(req.user!.id) as
      | Record<string, unknown>
      | undefined;
    if (!tailor) {
      res.status(404).json({ error: 'Tailor profile not found.' });
      return;
    }
    const shop = db.prepare('SELECT * FROM shops WHERE tailor_id = ?').get(tailor.id) as
      | Record<string, unknown>
      | undefined;
    if (!shop) {
      res.status(404).json({ error: 'Shop profile not found.' });
      return;
    }

    const services = db.prepare('SELECT * FROM services WHERE shop_id = ? ORDER BY id DESC').all(shop.id);
    const reviews = db.prepare('SELECT * FROM reviews WHERE shop_id = ? ORDER BY created_at DESC').all(shop.id);
    const payoutsRaw = db
      .prepare('SELECT * FROM payouts WHERE tailor_id = ? ORDER BY requested_at DESC')
      .all(tailor.id) as Array<Record<string, unknown>>;
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(req.user!.id);

    const orders = db
      .prepare(
        `
      SELECT o.*, u.name as customer_name, u.phone as customer_phone, p.status as payment_status, p.method as payment_method
      FROM orders o
      JOIN users u ON o.customer_id = u.id
      LEFT JOIN payments p ON p.order_id = o.id
      WHERE o.shop_id = ?
      ORDER BY o.created_at DESC
    `
      )
      .all(shop.id) as Array<Record<string, unknown>>;

    const formattedOrders: Array<Record<string, unknown>> = orders.map(
      (o): Record<string, unknown> => ({
        ...o,
        reference_images: safeJsonParse(o.reference_images, []),
        measurement_snapshot: safeJsonParse(o.measurement_snapshot, {}),
        address_snapshot: safeJsonParse(o.address_snapshot, {}),
        status_history: safeJsonParse(o.status_history, []),
        progress_photos: safeJsonParse(o.progress_photos, []),
      })
    );

    const commissionRate = Number(getPlatformSetting('commission_percent', '12')) / 100;
    const validOrders = formattedOrders.filter((o) => !['Rejected', 'Cancelled'].includes(String(o.status)));
    const grossEarnings = validOrders.reduce((acc, o) => acc + Number(o.total_amount || 0), 0);
    const netEarnings = Math.round(grossEarnings * (1 - commissionRate));

    const settledEarningsGross = validOrders
      .filter((o) => ['Delivered', 'Completed'].includes(String(o.status)))
      .reduce((acc, o) => acc + Number(o.total_amount || 0), 0);
    const settledNetEarnings = Math.round(settledEarningsGross * (1 - commissionRate));

    const pendingOrdersGross = validOrders
      .filter((o) => !['Delivered', 'Completed'].includes(String(o.status)))
      .reduce((acc, o) => acc + Number(o.total_amount || 0), 0);
    const pendingPayments = Math.round(pendingOrdersGross * (1 - commissionRate));

    const payoutsPaidOrPending = payoutsRaw
      .filter((p) => p.status !== 'rejected')
      .reduce((acc, p) => acc + Number(p.amount || 0), 0);
    const availablePayoutBalance = Math.max(0, settledNetEarnings - payoutsPaidOrPending);

    // 7-day order & revenue chart series from real orders
    const dayMap: Record<string, { label: string; orders: number; revenue: number }> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      dayMap[key] = {
        label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        orders: 0,
        revenue: 0,
      };
    }
    for (const o of validOrders) {
      const key = String(o.created_at || '').slice(0, 10);
      if (dayMap[key]) {
        dayMap[key].orders += 1;
        dayMap[key].revenue += Number(o.total_amount || 0);
      }
    }

    res.json({
      tailor: {
        ...tailor,
        bank_details: safeJsonParse(tailor.bank_details, {}),
        verification_docs: safeJsonParse(tailor.verification_docs, []),
      },
      shop: {
        ...shop,
        portfolio_images: safeJsonParse(shop.portfolio_images, []),
        occasions: safeJsonParse(shop.occasions, []),
      },
      services,
      reviews,
      orders: formattedOrders,
      payouts: payoutsRaw.map((p) => ({
        ...p,
        bank_snapshot: safeJsonParse(p.bank_snapshot, {}),
      })),
      notifications,
      chartSeries: Object.values(dayMap),
      metrics: {
        totalOrders: formattedOrders.length,
        newRequests: formattedOrders.filter((o) => String(o.status) === 'New Request').length,
        acceptedOrders: formattedOrders.filter((o) => String(o.status) === 'Accepted').length,
        activeStitchingOrders: formattedOrders.filter((o) =>
          ['Fabric Pickup', 'Measurements Confirmed', 'Stitching in Progress', 'Quality Check', 'Ready for Delivery'].includes(
            String(o.status)
          )
        ).length,
        completedOrders: formattedOrders.filter((o) => ['Delivered', 'Completed'].includes(String(o.status))).length,
        totalEarnings: netEarnings,
        grossRevenue: grossEarnings,
        pendingPayments,
        availablePayoutBalance,
        commissionPercent: Math.round(commissionRate * 100),
        ratingAvg: shop.rating_avg,
      },
    });
  });

  app.post('/api/tailor/payouts', requireAuth, requireRole('tailor'), (req, res) => {
    const tailor = db.prepare('SELECT id, bank_details FROM tailors WHERE user_id = ?').get(req.user!.id) as
      | { id: number; bank_details: string }
      | undefined;
    if (!tailor) {
      res.status(404).json({ error: 'Tailor profile not found.' });
      return;
    }
    const shop = db.prepare('SELECT id, name FROM shops WHERE tailor_id = ?').get(tailor.id) as
      | { id: number; name: string }
      | undefined;
    if (!shop) {
      res.status(404).json({ error: 'Shop profile not found.' });
      return;
    }
    const requestedAmount = Number(req.body.amount);
    const minPayout = Number(getPlatformSetting('min_payout_amount', '500')) || 500;
    if (!requestedAmount || requestedAmount < minPayout) {
      res.status(400).json({ error: `Minimum payout withdrawal is ₹${minPayout}.` });
      return;
    }

    const commissionRate = Number(getPlatformSetting('commission_percent', '12')) / 100;
    const settledGross = (
      db
        .prepare("SELECT COALESCE(SUM(total_amount), 0) as total FROM orders WHERE shop_id = ? AND status IN ('Delivered', 'Completed')")
        .get(shop.id) as { total: number }
    ).total;
    const settledNet = Math.round(settledGross * (1 - commissionRate));
    const alreadyRequested = (
      db
        .prepare("SELECT COALESCE(SUM(amount), 0) as total FROM payouts WHERE tailor_id = ? AND status != 'rejected'")
        .get(tailor.id) as { total: number }
    ).total;
    const available = Math.max(0, settledNet - alreadyRequested);

    if (requestedAmount > available) {
      res.status(400).json({ error: `Requested amount exceeds available settled balance (₹${available}).` });
      return;
    }

    const bank = safeJsonParse<Record<string, string>>(tailor.bank_details, {});
    if (!bank.upiId && (!bank.accountNumber || !bank.ifsc)) {
      res.status(400).json({ error: 'Please save your bank account or UPI payout details in Shop Profile first.' });
      return;
    }

    const id = db
      .prepare(
        `
      INSERT INTO payouts (tailor_id, shop_id, amount, status, bank_snapshot, notes)
      VALUES (?, ?, ?, 'requested', ?, ?)
    `
      )
      .run(tailor.id, shop.id, requestedAmount, tailor.bank_details, req.body.notes || '');

    notifyAdmins('Tailor Payout Requested', `${shop.name} requested ₹${requestedAmount.toLocaleString('en-IN')} payout.`);
    io.to('role:admin').emit('admin:updated', { type: 'payout:requested', tailorId: tailor.id });
    res.status(201).json({ id: id.lastInsertRowid, ok: true });
  });

  app.patch('/api/tailor/availability', requireAuth, requireRole('tailor'), (req, res) => {
    const { is_available } = req.body;
    db.prepare('UPDATE tailors SET is_available = ? WHERE user_id = ?').run(is_available ? 1 : 0, req.user!.id);
    const shop = db
      .prepare('SELECT s.id FROM shops s JOIN tailors t ON s.tailor_id = t.id WHERE t.user_id = ?')
      .get(req.user!.id) as { id: number } | undefined;
    if (shop) {
      io.emit('shop:updated', { shopId: shop.id, is_available: Boolean(is_available) });
    }
    res.json({ is_available: Boolean(is_available) });
  });

  app.put('/api/tailor/shop', requireAuth, requireRole('tailor'), (req, res) => {
    const tailor = db.prepare('SELECT id FROM tailors WHERE user_id = ?').get(req.user!.id) as { id: number } | undefined;
    if (!tailor) {
      res.status(404).json({ error: 'Tailor profile not found.' });
      return;
    }
    const {
      name,
      tagline,
      city,
      neighborhood,
      pincode,
      address,
      lat,
      lng,
      working_hours,
      phone,
      turnaround_days,
      starting_price,
      specialty,
      bio,
      portfolio_images,
      cover_image,
      occasions,
      bank_details,
      verification_docs,
    } = req.body;

    if (specialty || bio || bank_details || verification_docs) {
      db.prepare(
        `
        UPDATE tailors SET
          specialty = COALESCE(?, specialty),
          bio = COALESCE(?, bio),
          bank_details = COALESCE(?, bank_details),
          verification_docs = COALESCE(?, verification_docs)
        WHERE id = ?
      `
      ).run(
        specialty || null,
        bio || null,
        bank_details ? JSON.stringify(bank_details) : null,
        verification_docs ? JSON.stringify(verification_docs) : null,
        tailor.id
      );
    }

    const matchedCity = city ? findIndiaCity(String(city), req.body.state ? String(req.body.state) : undefined) : null;
    const derivedState =
      (req.body.state ? normalizeIndiaStateName(String(req.body.state)) : null) ||
      (matchedCity ? matchedCity.state : null);

    const parsedLat =
      lat !== undefined && lat !== ''
        ? Number(lat)
        : matchedCity
        ? matchedCity.lat
        : null;
    const parsedLng =
      lng !== undefined && lng !== ''
        ? Number(lng)
        : matchedCity
        ? matchedCity.lng
        : null;

    db.prepare(
      `
      UPDATE shops SET
        name = COALESCE(?, name),
        tagline = COALESCE(?, tagline),
        state = COALESCE(?, state),
        city = COALESCE(?, city),
        neighborhood = COALESCE(?, neighborhood),
        pincode = COALESCE(?, pincode),
        address = COALESCE(?, address),
        lat = COALESCE(?, lat),
        lng = COALESCE(?, lng),
        working_hours = COALESCE(?, working_hours),
        phone = COALESCE(?, phone),
        turnaround_days = COALESCE(?, turnaround_days),
        starting_price = COALESCE(?, starting_price),
        portfolio_images = COALESCE(?, portfolio_images),
        cover_image = COALESCE(?, cover_image),
        occasions = COALESCE(?, occasions)
      WHERE tailor_id = ?
    `
    ).run(
      name || null,
      tagline || null,
      derivedState,
      city || null,
      neighborhood || null,
      pincode || null,
      address || null,
      parsedLat,
      parsedLng,
      working_hours || null,
      phone || null,
      turnaround_days ? Number(turnaround_days) : null,
      starting_price ? Number(starting_price) : null,
      portfolio_images ? JSON.stringify(portfolio_images) : null,
      cover_image !== undefined ? cover_image : null,
      occasions ? JSON.stringify(occasions) : null,
      tailor.id
    );

    const shop = db.prepare('SELECT id FROM shops WHERE tailor_id = ?').get(tailor.id) as { id: number } | undefined;
    if (shop) io.emit('shop:updated', { shopId: shop.id });
    io.to('role:admin').emit('admin:updated', { type: 'shop:updated', shopId: shop?.id });
    res.json({ ok: true });
  });

  app.post('/api/tailor/services', requireAuth, requireRole('tailor'), (req, res) => {
    const shop = db
      .prepare(`SELECT s.id FROM shops s JOIN tailors t ON s.tailor_id = t.id WHERE t.user_id = ?`)
      .get(req.user!.id) as { id: number } | undefined;
    if (!shop) {
      res.status(404).json({ error: 'Shop not found.' });
      return;
    }
    const { garment_category, title, description, base_price, estimated_days, image_url } = req.body;
    if (!garment_category || !title || !base_price) {
      res.status(400).json({ error: 'Category, title, and base price are required.' });
      return;
    }
    const existing = db
      .prepare('SELECT id FROM services WHERE shop_id = ? AND LOWER(TRIM(title)) = LOWER(TRIM(?))')
      .get(shop.id, title) as { id: number } | undefined;
    if (existing) {
      res.status(409).json({ error: 'A service with this title already exists in your rate card.' });
      return;
    }

    const id = db
      .prepare(
        `
      INSERT INTO services (shop_id, garment_category, title, description, base_price, estimated_days, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        shop.id,
        garment_category,
        String(title).trim(),
        description || '',
        Number(base_price),
        Number(estimated_days) || 6,
        image_url || ''
      ).lastInsertRowid;

    const service = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
    io.emit('shop:updated', { shopId: shop.id });
    res.status(201).json({ service });
  });

  app.put('/api/tailor/services/:id', requireAuth, requireRole('tailor'), (req, res) => {
    const shop = db
      .prepare(`SELECT s.id FROM shops s JOIN tailors t ON s.tailor_id = t.id WHERE t.user_id = ?`)
      .get(req.user!.id) as { id: number } | undefined;
    if (!shop) {
      res.status(404).json({ error: 'Shop not found' });
      return;
    }
    const { garment_category, title, description, base_price, estimated_days, image_url, active } = req.body;
    db.prepare(
      `
      UPDATE services SET
        garment_category = COALESCE(?, garment_category),
        title = COALESCE(?, title),
        description = COALESCE(?, description),
        base_price = COALESCE(?, base_price),
        estimated_days = COALESCE(?, estimated_days),
        image_url = COALESCE(?, image_url),
        active = COALESCE(?, active)
      WHERE id = ? AND shop_id = ?
    `
    ).run(
      garment_category || null,
      title ? String(title).trim() : null,
      description !== undefined ? description : null,
      base_price !== undefined ? Number(base_price) : null,
      estimated_days !== undefined ? Number(estimated_days) : null,
      image_url !== undefined ? image_url : null,
      active !== undefined ? (active ? 1 : 0) : null,
      Number(req.params.id),
      shop.id
    );

    const updated = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(req.params.id));
    io.emit('shop:updated', { shopId: shop.id });
    res.json({ service: updated });
  });

  app.delete('/api/tailor/services/:id', requireAuth, requireRole('tailor'), (req, res) => {
    const shop = db
      .prepare(`SELECT s.id FROM shops s JOIN tailors t ON s.tailor_id = t.id WHERE t.user_id = ?`)
      .get(req.user!.id) as { id: number } | undefined;
    if (!shop) {
      res.status(404).json({ error: 'Shop not found' });
      return;
    }
    db.prepare('DELETE FROM services WHERE id = ? AND shop_id = ?').run(Number(req.params.id), shop.id);
    io.emit('shop:updated', { shopId: shop.id });
    res.json({ deleted: true });
  });

  // --- ADMIN DASHBOARD & PLATFORM MANAGEMENT ---
  app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
    const users = db
      .prepare('SELECT id, name, email, phone, role, city, is_verified, status, created_at FROM users ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;

    const tailorsRaw = db
      .prepare(
        `
      SELECT t.*, u.name as owner_name, u.email, u.phone, u.status as user_status,
             s.id as shop_id, s.name as shop_name, s.state, s.city, s.neighborhood, s.pincode,
             s.address, s.working_hours, s.starting_price, s.rating_avg, s.review_count, s.is_featured
      FROM tailors t
      JOIN users u ON t.user_id = u.id
      JOIN shops s ON s.tailor_id = t.id
      ORDER BY t.created_at DESC
    `
      )
      .all() as Array<Record<string, unknown>>;

    const tailors: Array<Record<string, unknown>> = tailorsRaw.map(
      (t): Record<string, unknown> => ({
        ...t,
        bank_details: safeJsonParse(t.bank_details, {}),
        verification_docs: safeJsonParse(t.verification_docs, []),
      })
    );

    const ordersRaw = db
      .prepare(
        `
      SELECT o.*, u.name as customer_name, u.email as customer_email,
             COALESCE(NULLIF(s.name, ''), NULLIF(o.concierge_atelier_name, ''), 'VastraKart Concierge') as shop_name,
             COALESCE(NULLIF(s.city, ''), '') as shop_city,
             p.method as payment_method, p.status as payment_status, p.transaction_ref
      FROM orders o
      JOIN users u ON o.customer_id = u.id
      LEFT JOIN shops s ON o.shop_id = s.id
      LEFT JOIN payments p ON p.order_id = o.id
      ORDER BY o.created_at DESC
    `
      )
      .all() as Array<Record<string, unknown>>;

    const todayStr = new Date().toISOString().slice(0, 10);
    const orders: Array<Record<string, unknown>> = ordersRaw.map((o): Record<string, unknown> => {
      const target = String(o.estimated_completion_date || o.preferred_date || '');
      const isDelayed =
        Boolean(target) &&
        target < todayStr &&
        !['Delivered', 'Completed', 'Cancelled', 'Rejected'].includes(String(o.status));
      return {
        ...o,
        is_delayed: isDelayed,
        reference_images: safeJsonParse(o.reference_images, []),
        measurement_snapshot: safeJsonParse(o.measurement_snapshot, {}),
        address_snapshot: safeJsonParse(o.address_snapshot, {}),
        status_history: safeJsonParse(o.status_history, []),
        progress_photos: safeJsonParse(o.progress_photos, []),
      };
    });

    const payments = db
      .prepare(
        `
      SELECT p.*, o.order_code, o.garment_category, u.name as customer_name,
             COALESCE(NULLIF(s.name, ''), NULLIF(o.concierge_atelier_name, ''), 'VastraKart Concierge') as shop_name
      FROM payments p
      JOIN orders o ON p.order_id = o.id
      JOIN users u ON p.user_id = u.id
      LEFT JOIN shops s ON o.shop_id = s.id
      ORDER BY p.paid_at DESC
    `
      )
      .all();

    const payoutsRaw = db
      .prepare(
        `
      SELECT py.*, s.name as shop_name, u.name as owner_name
      FROM payouts py
      JOIN shops s ON py.shop_id = s.id
      JOIN tailors t ON py.tailor_id = t.id
      JOIN users u ON t.user_id = u.id
      ORDER BY py.requested_at DESC
    `
      )
      .all() as Array<Record<string, unknown>>;

    const payouts = payoutsRaw.map((p) => ({
      ...p,
      bank_snapshot: safeJsonParse(p.bank_snapshot, {}),
    }));

    const complaints = db
      .prepare(
        `
      SELECT c.*, o.order_code, u.name as customer_name
      FROM complaints c
      JOIN orders o ON c.order_id = o.id
      JOIN users u ON c.user_id = u.id
      ORDER BY c.created_at DESC
    `
      )
      .all() as Array<Record<string, unknown>>;

    const shopReports = db
      .prepare(
        `
      SELECT sr.*, s.name as shop_name, u.name as reporter_name
      FROM shop_reports sr
      JOIN shops s ON sr.shop_id = s.id
      JOIN users u ON sr.reporter_id = u.id
      ORDER BY sr.created_at DESC
    `
      )
      .all() as Array<Record<string, unknown>>;

    const reviews = db
      .prepare(
        `
      SELECT r.*, s.name as shop_name, s.city as shop_city
      FROM reviews r
      JOIN shops s ON r.shop_id = s.id
      ORDER BY r.created_at DESC
    `
      )
      .all();

    const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all();
    const banners = db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id DESC').all();
    const settings = getAllPlatformSettings();

    const commissionRate = Number(settings.commission_percent || 12) / 100;
    const validOrders = orders.filter((o) => !['Rejected', 'Cancelled'].includes(String(o.status)));
    const totalRevenue = validOrders.reduce((acc, o) => acc + Number((o as Record<string, unknown>).total_amount || 0), 0);
    const platformCommission = Math.round(totalRevenue * commissionRate);

    const activeOrdersCount = orders.filter(
      (o) => !['Delivered', 'Completed', 'Rejected', 'Cancelled'].includes(String((o as Record<string, unknown>).status))
    ).length;
    const completedOrdersCount = orders.filter((o) =>
      ['Delivered', 'Completed'].includes(String((o as Record<string, unknown>).status))
    ).length;
    const cancelledOrdersCount = orders.filter((o) =>
      ['Rejected', 'Cancelled'].includes(String((o as Record<string, unknown>).status))
    ).length;

    const pendingDisputes =
      complaints.filter((c) => c.status !== 'resolved').length +
      shopReports.filter((r) => r.status !== 'resolved').length;

    // 7-day GMV/order chart series
    const dayMap: Record<string, { label: string; orders: number; revenue: number }> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      dayMap[key] = {
        label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        orders: 0,
        revenue: 0,
      };
    }
    for (const o of validOrders) {
      const key = String((o as Record<string, unknown>).created_at || '').slice(0, 10);
      if (dayMap[key]) {
        dayMap[key].orders += 1;
        dayMap[key].revenue += Number((o as Record<string, unknown>).total_amount || 0);
      }
    }

    // Status breakdown
    const statusCounts: Record<string, number> = {};
    for (const o of orders) {
      const st = String((o as Record<string, unknown>).status);
      statusCounts[st] = (statusCounts[st] || 0) + 1;
    }

    res.json({
      analytics: {
        totalUsers: users.length,
        totalCustomers: users.filter((u) => u.role === 'customer').length,
        totalTailors: tailors.length,
        approvedTailors: tailors.filter((t) => t.verification_status === 'approved').length,
        pendingTailors: tailors.filter((t) => t.verification_status === 'pending').length,
        totalOrders: orders.length,
        activeOrders: activeOrdersCount,
        completedOrders: completedOrdersCount,
        cancelledOrders: cancelledOrdersCount,
        delayedOrders: orders.filter((o) => o.is_delayed).length,
        totalRevenue,
        totalGMV: totalRevenue,
        platformCommission,
        pendingDisputes,
        openComplaints: complaints.filter((c) => c.status !== 'resolved').length,
      },
      chartSeries: Object.values(dayMap),
      statusBreakdown: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
      users,
      tailors,
      orders,
      payments,
      payouts,
      complaints,
      shopReports,
      reviews,
      categories,
      banners,
      settings,
    });
  });

  app.patch('/api/admin/tailors/:id/verify', requireAuth, requireRole('admin'), (req, res) => {
    const { status, rejection_reason = '' } = req.body as { status?: string; rejection_reason?: string };
    if (!status || !['approved', 'rejected', 'pending'].includes(status)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    const tailor = db
      .prepare('SELECT t.id, t.user_id, s.id as shop_id, s.name as shop_name FROM tailors t JOIN shops s ON s.tailor_id = t.id WHERE t.id = ?')
      .get(Number(req.params.id)) as { id: number; user_id: number; shop_id: number; shop_name: string } | undefined;
    if (!tailor) {
      res.status(404).json({ error: 'Tailor record not found.' });
      return;
    }

    db.prepare('UPDATE tailors SET verification_status = ?, rejection_reason = ? WHERE id = ?').run(
      status,
      status === 'rejected' ? String(rejection_reason) : '',
      tailor.id
    );

    const nowIso = new Date().toISOString();
    const title = `Atelier Application ${status === 'approved' ? 'Approved' : status === 'rejected' ? 'Rejected' : 'Updated'}`;
    const msg =
      status === 'approved'
        ? `${tailor.shop_name} is now live on VastraKart Customer Marketplace.`
        : status === 'rejected'
        ? `${tailor.shop_name} application was rejected${rejection_reason ? `: ${rejection_reason}` : '.'}`
        : `${tailor.shop_name} verification status updated to pending.`;

    const notifId = db
      .prepare('INSERT INTO notifications (user_id, title, message, created_at) VALUES (?, ?, ?, ?)')
      .run(tailor.user_id, title, msg, nowIso).lastInsertRowid;

    io.to(`user:${tailor.user_id}`).emit('notification:new', { id: notifId, title, message: msg, created_at: nowIso });
    io.emit('shop:updated', { shopId: tailor.shop_id });
    io.to('role:admin').emit('admin:updated', { type: 'tailor:verified', tailorId: tailor.id, status });
    res.json({ ok: true, status });
  });

  app.patch('/api/admin/tailors/:id/feature', requireAuth, requireRole('admin'), (req, res) => {
    const { is_featured } = req.body as { is_featured?: boolean };
    const shop = db.prepare('SELECT id FROM shops WHERE tailor_id = ?').get(Number(req.params.id)) as
      | { id: number }
      | undefined;
    if (!shop) {
      res.status(404).json({ error: 'Shop not found.' });
      return;
    }
    db.prepare('UPDATE shops SET is_featured = ? WHERE id = ?').run(is_featured ? 1 : 0, shop.id);
    io.emit('shop:updated', { shopId: shop.id });
    io.to('role:admin').emit('admin:updated', { type: 'shop:featured' });
    res.json({ ok: true, is_featured: Boolean(is_featured) });
  });

  app.patch('/api/admin/users/:id/verify', requireAuth, requireRole('admin'), (req, res) => {
    const { is_verified } = req.body;
    db.prepare('UPDATE users SET is_verified = ? WHERE id = ?').run(is_verified ? 1 : 0, Number(req.params.id));
    io.to('role:admin').emit('admin:updated', { type: 'user:verified' });
    res.json({ ok: true });
  });

  app.patch('/api/admin/users/:id/status', requireAuth, requireRole('admin'), (req, res) => {
    const targetId = Number(req.params.id);
    const { status } = req.body as { status?: string };
    if (!status || !['active', 'suspended'].includes(status)) {
      res.status(400).json({ error: 'Status must be active or suspended.' });
      return;
    }
    if (targetId === req.user!.id) {
      res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
      return;
    }
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, targetId);
    io.emit('shop:updated', {});
    io.to('role:admin').emit('admin:updated', { type: 'user:status', userId: targetId, status });
    res.json({ ok: true, status });
  });

  // Categories CRUD
  app.post('/api/admin/categories', requireAuth, requireRole('admin'), (req, res) => {
    const { name, description = '', image_url = '', is_active = true, sort_order = 10 } = req.body;
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const cleanName = String(name).trim();
    const slug = slugify(cleanName);
    const id = db
      .prepare(
        'INSERT INTO categories (name, slug, description, image_url, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(cleanName, slug, String(description), String(image_url), is_active ? 1 : 0, Number(sort_order) || 10)
      .lastInsertRowid;
    const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    io.emit('platform:updated', { type: 'categories' });
    io.to('role:admin').emit('admin:updated', { type: 'categories' });
    res.status(201).json({ category });
  });

  app.put('/api/admin/categories/:id', requireAuth, requireRole('admin'), (req, res) => {
    const { name, description, image_url, is_active, sort_order } = req.body;
    db.prepare(
      `
      UPDATE categories SET
        name = COALESCE(?, name),
        description = COALESCE(?, description),
        image_url = COALESCE(?, image_url),
        is_active = COALESCE(?, is_active),
        sort_order = COALESCE(?, sort_order)
      WHERE id = ?
    `
    ).run(
      name ? String(name).trim() : null,
      description !== undefined ? String(description) : null,
      image_url !== undefined ? String(image_url) : null,
      is_active !== undefined ? (is_active ? 1 : 0) : null,
      sort_order !== undefined ? Number(sort_order) : null,
      Number(req.params.id)
    );
    io.emit('platform:updated', { type: 'categories' });
    io.to('role:admin').emit('admin:updated', { type: 'categories' });
    res.json({ ok: true });
  });

  app.delete('/api/admin/categories/:id', requireAuth, requireRole('admin'), (req, res) => {
    db.prepare('DELETE FROM categories WHERE id = ?').run(Number(req.params.id));
    io.emit('platform:updated', { type: 'categories' });
    io.to('role:admin').emit('admin:updated', { type: 'categories' });
    res.json({ deleted: true });
  });

  // Banners CRUD
  app.post('/api/admin/banners', requireAuth, requireRole('admin'), (req, res) => {
    const { title, subtitle = '', cta_text = 'Explore', cta_link = '/explore', image_url = '', is_active = true, sort_order = 1 } =
      req.body;
    if (!title || !String(title).trim()) {
      res.status(400).json({ error: 'Banner title is required.' });
      return;
    }
    const id = db
      .prepare(
        'INSERT INTO banners (title, subtitle, cta_text, cta_link, image_url, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(String(title).trim(), String(subtitle), String(cta_text), String(cta_link), String(image_url), is_active ? 1 : 0, Number(sort_order) || 1)
      .lastInsertRowid;
    const banner = db.prepare('SELECT * FROM banners WHERE id = ?').get(id);
    io.emit('platform:updated', { type: 'banners' });
    io.to('role:admin').emit('admin:updated', { type: 'banners' });
    res.status(201).json({ banner });
  });

  app.put('/api/admin/banners/:id', requireAuth, requireRole('admin'), (req, res) => {
    const { title, subtitle, cta_text, cta_link, image_url, is_active } = req.body;
    db.prepare(
      `
      UPDATE banners SET
        title = COALESCE(?, title),
        subtitle = COALESCE(?, subtitle),
        cta_text = COALESCE(?, cta_text),
        cta_link = COALESCE(?, cta_link),
        image_url = COALESCE(?, image_url),
        is_active = COALESCE(?, is_active)
      WHERE id = ?
    `
    ).run(
      title || null,
      subtitle !== undefined ? subtitle : null,
      cta_text || null,
      cta_link || null,
      image_url !== undefined ? image_url : null,
      is_active !== undefined ? (is_active ? 1 : 0) : null,
      Number(req.params.id)
    );
    io.emit('platform:updated', { type: 'banners' });
    io.to('role:admin').emit('admin:updated', { type: 'banners' });
    res.json({ ok: true });
  });

  app.delete('/api/admin/banners/:id', requireAuth, requireRole('admin'), (req, res) => {
    db.prepare('DELETE FROM banners WHERE id = ?').run(Number(req.params.id));
    io.emit('platform:updated', { type: 'banners' });
    io.to('role:admin').emit('admin:updated', { type: 'banners' });
    res.json({ deleted: true });
  });

  // Reviews moderation
  app.delete('/api/admin/reviews/:id', requireAuth, requireRole('admin'), (req, res) => {
    const rev = db.prepare('SELECT id, shop_id FROM reviews WHERE id = ?').get(Number(req.params.id)) as
      | { id: number; shop_id: number }
      | undefined;
    if (!rev) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    db.prepare('DELETE FROM reviews WHERE id = ?').run(rev.id);
    const stats = db
      .prepare('SELECT AVG(rating) as avg_rating, COUNT(*) as cnt FROM reviews WHERE shop_id = ?')
      .get(rev.shop_id) as { avg_rating: number | null; cnt: number };
    db.prepare('UPDATE shops SET rating_avg = ?, review_count = ? WHERE id = ?').run(
      stats.cnt > 0 ? Math.round((stats.avg_rating || 0) * 10) / 10 : 0,
      stats.cnt,
      rev.shop_id
    );
    io.emit('shop:updated', { shopId: rev.shop_id });
    io.to('role:admin').emit('admin:updated', { type: 'review:deleted' });
    res.json({ deleted: true });
  });

  // Shop reports resolution
  app.patch('/api/admin/shop-reports/:id', requireAuth, requireRole('admin'), (req, res) => {
    const { status, admin_note } = req.body;
    db.prepare('UPDATE shop_reports SET status = ?, admin_note = ? WHERE id = ?').run(
      status || 'resolved',
      admin_note || '',
      Number(req.params.id)
    );
    io.to('role:admin').emit('admin:updated', { type: 'shop_report:updated' });
    res.json({ ok: true });
  });

  // Payout management
  app.patch('/api/admin/payouts/:id', requireAuth, requireRole('admin'), (req, res) => {
    const { status, reference = '', notes = '' } = req.body as {
      status?: 'processing' | 'paid' | 'rejected';
      reference?: string;
      notes?: string;
    };
    if (!status || !['processing', 'paid', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid payout status.' });
      return;
    }
    const payout = db
      .prepare('SELECT py.id, py.amount, t.user_id FROM payouts py JOIN tailors t ON py.tailor_id = t.id WHERE py.id = ?')
      .get(Number(req.params.id)) as { id: number; amount: number; user_id: number } | undefined;
    if (!payout) {
      res.status(404).json({ error: 'Payout request not found.' });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE payouts SET status = ?, reference = ?, notes = ?, processed_at = ? WHERE id = ?').run(
      status,
      reference,
      notes,
      status === 'paid' || status === 'rejected' ? nowIso : '',
      payout.id
    );

    db.prepare('INSERT INTO notifications (user_id, title, message, created_at) VALUES (?, ?, ?, ?)').run(
      payout.user_id,
      `Payout ${status.toUpperCase()}`,
      `Your ₹${payout.amount.toLocaleString('en-IN')} payout request is now ${status}${reference ? ` (Ref: ${reference})` : ''}.`,
      nowIso
    );
    io.to(`user:${payout.user_id}`).emit('notification:new', {
      id: Date.now(),
      title: `Payout ${status.toUpperCase()}`,
      message: `₹${payout.amount.toLocaleString('en-IN')} payout marked ${status}.`,
      created_at: nowIso,
    });
    io.to('role:admin').emit('admin:updated', { type: 'payout:updated' });
    res.json({ ok: true });
  });

  // Admin notification broadcast
  app.post('/api/admin/notifications', requireAuth, requireRole('admin'), (req, res) => {
    const { audience = 'all', userId, title, message } = req.body as {
      audience?: 'all' | 'customer' | 'tailor' | 'single';
      userId?: number;
      title?: string;
      message?: string;
    };
    if (!title || !message) {
      res.status(400).json({ error: 'Notification title and message are required.' });
      return;
    }
    let targets: Array<{ id: number }> = [];
    if (audience === 'single' && userId) {
      targets = [{ id: Number(userId) }];
    } else if (audience === 'customer' || audience === 'tailor') {
      targets = db.prepare("SELECT id FROM users WHERE role = ? AND status = 'active'").all(audience) as Array<{ id: number }>;
    } else {
      targets = db.prepare("SELECT id FROM users WHERE status = 'active'").all() as Array<{ id: number }>;
    }

    const nowIso = new Date().toISOString();
    const stmt = db.prepare('INSERT INTO notifications (user_id, title, message, created_at) VALUES (?, ?, ?, ?)');
    for (const t of targets) {
      const id = stmt.run(t.id, String(title).trim(), String(message).trim(), nowIso).lastInsertRowid;
      io.to(`user:${t.id}`).emit('notification:new', {
        id,
        title: String(title).trim(),
        message: String(message).trim(),
        created_at: nowIso,
      });
    }
    res.status(201).json({ sentCount: targets.length });
  });

  // Platform settings
  app.put('/api/admin/settings', requireAuth, requireRole('admin'), (req, res) => {
    const allowedKeys = [
      'commission_percent',
      'pickup_fee',
      'express_fee',
      'support_email',
      'support_phone',
      'min_payout_amount',
      'platform_notice',
    ];
    const nowIso = new Date().toISOString();
    const stmt = db.prepare(
      'INSERT INTO platform_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
    );
    for (const k of allowedKeys) {
      if (req.body[k] !== undefined) {
        stmt.run(k, String(req.body[k]), nowIso);
      }
    }
    io.emit('platform:updated', { type: 'settings' });
    io.to('role:admin').emit('admin:updated', { type: 'settings' });
    res.json({ settings: getAllPlatformSettings() });
  });

  // --- VITE / STATIC SERVING ---
  if (process.env.NODE_ENV !== 'production') {
    app.get('/__source-download/vastrakart-source.zip', (_req, res) => {
      const zipPath = path.resolve(process.cwd(), 'vastrakart-source.zip');
      if (!fs.existsSync(zipPath)) {
        res.status(404).send('Source archive not found.');
        return;
      }
      res.download(zipPath, 'vastrakart-source.zip');
    });
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VastraKart real-time server listening on http://localhost:${PORT}`);
  });
}

startServer();
