import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'vastrakart.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export const ORDER_LIFECYCLE = [
  'New Request',
  'Accepted',
  'Fabric Pickup',
  'Measurements Confirmed',
  'Stitching in Progress',
  'Quality Check',
  'Ready for Delivery',
  'Delivered',
  'Completed',
] as const;

const DEFAULT_CATEGORIES = [
  {
    name: 'Blouse',
    slug: 'blouse',
    description: 'Aari-embroidered silk saree cholis, princess-cut fits & hand-piped dori backs',
    image_url: '/images/saree-blouse.jpg',
    sort_order: 1,
  },
  {
    name: 'Ethnic Wear',
    slug: 'ethnic-wear',
    description: 'Handloom cotton kurtis, festive anarkalis & tailored salwar sets',
    image_url: '/images/kurti-ethnic.jpg',
    sort_order: 2,
  },
  {
    name: 'Western Wear',
    slug: 'western-wear',
    description: 'Sculpted linen midi dresses, structured jackets & bespoke workwear',
    image_url: '/images/western-dress.jpg',
    sort_order: 3,
  },
  {
    name: 'Wedding Wear',
    slug: 'wedding-wear',
    description: 'Kalidar bridal lehengas, zardozi trousseaus & hand-canvassed sherwanis',
    image_url: '/images/bridal-lehenga.jpg',
    sort_order: 4,
  },
  {
    name: "Men's Wear",
    slug: 'mens-wear',
    description: 'Bespoke bandhgalas, hand-basted wool suits & pleated trousers',
    image_url: '/images/mens-tailoring.jpg',
    sort_order: 5,
  },
  {
    name: 'Own Fabric',
    slug: 'own-fabric',
    description: 'Send your unstitched saree, silk, or handloom cloth for custom tailoring',
    image_url: '/images/own-fabric.jpg',
    sort_order: 6,
  },
  {
    name: 'Custom Designs',
    slug: 'custom-designs',
    description: 'Bring your moodboard, 3D swatch, or sketch to life with master cutters',
    image_url: '/images/custom-design.jpg',
    sort_order: 7,
  },
];

const DEFAULT_SETTINGS: Record<string, string> = {
  commission_percent: '12',
  pickup_fee: '99',
  express_fee: '350',
  support_email: 'concierge@vastrakart.in',
  support_phone: '+91 22 4890 2210',
  min_payout_amount: '500',
  platform_notice: '',
};

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer', 'tailor', 'admin')) DEFAULT 'customer',
      city TEXT NOT NULL DEFAULT 'Mumbai',
      is_verified INTEGER NOT NULL DEFAULT 1,
      email_verified INTEGER NOT NULL DEFAULT 0,
      phone_verified INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('active', 'suspended')) DEFAULT 'active',
      preferred_language TEXT NOT NULL DEFAULT 'en',
      preferred_theme TEXT NOT NULL DEFAULT 'system',
      otp_code TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS otp_challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      challenge_token TEXT NOT NULL UNIQUE,
      channel TEXT NOT NULL CHECK(channel IN ('email', 'phone')),
      target TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK(purpose IN ('register', 'login', 'reset', 'verify_contact')),
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      otp_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      verified_at TEXT,
      consumed_at TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tailors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      experience_years INTEGER NOT NULL DEFAULT 1,
      specialty TEXT NOT NULL,
      bio TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1,
      verification_status TEXT NOT NULL CHECK(verification_status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
      bank_details TEXT NOT NULL DEFAULT '{}',
      verification_docs TEXT NOT NULL DEFAULT '[]',
      rejection_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tailor_id INTEGER NOT NULL UNIQUE REFERENCES tailors(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT 'Maharashtra',
      city TEXT NOT NULL,
      neighborhood TEXT NOT NULL,
      pincode TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      working_hours TEXT NOT NULL DEFAULT '10:30 AM – 8:30 PM',
      phone TEXT NOT NULL,
      banner_variant TEXT NOT NULL DEFAULT 'craft',
      cover_image TEXT NOT NULL DEFAULT '',
      rating_avg REAL NOT NULL DEFAULT 0,
      review_count INTEGER NOT NULL DEFAULT 0,
      starting_price INTEGER NOT NULL DEFAULT 1200,
      turnaround_days INTEGER NOT NULL DEFAULT 7,
      portfolio_images TEXT NOT NULL DEFAULT '[]',
      occasions TEXT NOT NULL DEFAULT '["Ethnic Wear","Wedding Wear","Blouse","Own Fabric"]',
      is_featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      garment_category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      base_price INTEGER NOT NULL,
      estimated_days INTEGER NOT NULL DEFAULT 7,
      image_url TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS measurements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      garment_type TEXT NOT NULL,
      chest REAL,
      waist REAL,
      hips REAL,
      shoulder REAL,
      sleeve_length REAL,
      garment_length REAL,
      neck_depth REAL,
      inseam REAL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      line1 TEXT NOT NULL,
      line2 TEXT DEFAULT '',
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      pincode TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS saved_designs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      config_json TEXT NOT NULL DEFAULT '{}',
      reference_images TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      snapshot_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      shop_id INTEGER REFERENCES shops(id) ON DELETE SET NULL,
      concierge_place_id TEXT NOT NULL DEFAULT '',
      concierge_atelier_name TEXT NOT NULL DEFAULT '',
      service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
      garment_category TEXT NOT NULL,
      reference_images TEXT NOT NULL DEFAULT '[]',
      design_notes TEXT NOT NULL DEFAULT '',
      measurement_mode TEXT NOT NULL CHECK(measurement_mode IN ('manual', 'home_visit')),
      measurement_id INTEGER REFERENCES measurements(id) ON DELETE SET NULL,
      measurement_snapshot TEXT NOT NULL DEFAULT '{}',
      pickup_mode TEXT NOT NULL CHECK(pickup_mode IN ('pickup', 'dropoff')),
      address_id INTEGER REFERENCES addresses(id) ON DELETE SET NULL,
      address_snapshot TEXT NOT NULL DEFAULT '{}',
      preferred_date TEXT NOT NULL,
      estimated_completion_date TEXT NOT NULL DEFAULT '',
      pickup_slot TEXT NOT NULL DEFAULT '11:00 AM – 2:00 PM',
      base_price INTEGER NOT NULL,
      pickup_fee INTEGER NOT NULL DEFAULT 0,
      express_fee INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'New Request',
      status_history TEXT NOT NULL DEFAULT '[]',
      progress_photos TEXT NOT NULL DEFAULT '[]',
      cancellation_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL CHECK(sender_role IN ('customer', 'tailor', 'admin')),
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      method TEXT NOT NULL CHECK(method IN ('UPI', 'Card', 'NetBanking', 'COD', 'Razorpay')),
      razorpay_order_id TEXT DEFAULT '',
      razorpay_payment_id TEXT DEFAULT '',
      razorpay_signature TEXT DEFAULT '',
      transaction_ref TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'paid', 'failed', 'refunded')) DEFAULT 'paid',
      paid_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tailor_id INTEGER NOT NULL REFERENCES tailors(id) ON DELETE CASCADE,
      shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('requested', 'processing', 'paid', 'rejected')) DEFAULT 'requested',
      bank_snapshot TEXT NOT NULL DEFAULT '{}',
      reference TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      requested_at TEXT NOT NULL DEFAULT (datetime('now')),
      processed_at TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      customer_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('open', 'investigating', 'resolved')) DEFAULT 'open',
      admin_note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shop_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('open', 'reviewed', 'resolved')) DEFAULT 'open',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      cta_text TEXT NOT NULL DEFAULT 'Explore',
      cta_link TEXT NOT NULL DEFAULT '/explore',
      image_url TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  runSafeMigrations();

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_shops_state ON shops(state);
    CREATE INDEX IF NOT EXISTS idx_shops_city ON shops(city);
    CREATE INDEX IF NOT EXISTS idx_shops_coords ON shops(lat, lng);
    CREATE INDEX IF NOT EXISTS idx_shops_pincode ON shops(pincode);
    CREATE INDEX IF NOT EXISTS idx_services_shop ON services(shop_id);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_shop ON orders(shop_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_reviews_shop ON reviews(shop_id);
    CREATE INDEX IF NOT EXISTS idx_order_messages_order ON order_messages(order_id);
    CREATE INDEX IF NOT EXISTS idx_saved_designs_user ON saved_designs(user_id);
    CREATE INDEX IF NOT EXISTS idx_payouts_tailor ON payouts(tailor_id);
    CREATE INDEX IF NOT EXISTS idx_otp_target_purpose ON otp_challenges(target, purpose, created_at);
  `);

  purgeLegacyDemoData();
  ensureStructuralDefaults();
  bootstrapConfiguredAdmin();
}

function runSafeMigrations() {
  const userCols = db.prepare("PRAGMA table_info('users')").all() as Array<{ name: string }>;
  const userColNames = new Set(userCols.map((c) => c.name));
  if (!userColNames.has('status')) {
    db.exec("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'");
  }
  if (!userColNames.has('preferred_language')) {
    db.exec("ALTER TABLE users ADD COLUMN preferred_language TEXT NOT NULL DEFAULT 'en'");
  }
  if (!userColNames.has('preferred_theme')) {
    db.exec("ALTER TABLE users ADD COLUMN preferred_theme TEXT NOT NULL DEFAULT 'system'");
  }
  if (!userColNames.has('email_verified')) {
    db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
  }
  if (!userColNames.has('phone_verified')) {
    db.exec('ALTER TABLE users ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 0');
  }

  const tailorCols = db.prepare("PRAGMA table_info('tailors')").all() as Array<{ name: string }>;
  const tailorColNames = new Set(tailorCols.map((c) => c.name));
  if (!tailorColNames.has('is_available')) {
    db.exec('ALTER TABLE tailors ADD COLUMN is_available INTEGER NOT NULL DEFAULT 1');
  }
  if (!tailorColNames.has('bank_details')) {
    db.exec("ALTER TABLE tailors ADD COLUMN bank_details TEXT NOT NULL DEFAULT '{}'");
  }
  if (!tailorColNames.has('verification_docs')) {
    db.exec("ALTER TABLE tailors ADD COLUMN verification_docs TEXT NOT NULL DEFAULT '[]'");
  }
  if (!tailorColNames.has('rejection_reason')) {
    db.exec("ALTER TABLE tailors ADD COLUMN rejection_reason TEXT NOT NULL DEFAULT ''");
  }

  const shopCols = db.prepare("PRAGMA table_info('shops')").all() as Array<{ name: string }>;
  const shopColNames = new Set(shopCols.map((c) => c.name));
  if (!shopColNames.has('state')) {
    db.exec("ALTER TABLE shops ADD COLUMN state TEXT NOT NULL DEFAULT 'Maharashtra'");
  }
  if (!shopColNames.has('pincode')) {
    db.exec("ALTER TABLE shops ADD COLUMN pincode TEXT NOT NULL DEFAULT ''");
  }
  if (!shopColNames.has('cover_image')) {
    db.exec("ALTER TABLE shops ADD COLUMN cover_image TEXT NOT NULL DEFAULT ''");
  }
  if (!shopColNames.has('is_featured')) {
    db.exec('ALTER TABLE shops ADD COLUMN is_featured INTEGER NOT NULL DEFAULT 0');
  }

  const serviceCols = db.prepare("PRAGMA table_info('services')").all() as Array<{ name: string }>;
  const serviceColNames = new Set(serviceCols.map((c) => c.name));
  if (!serviceColNames.has('image_url')) {
    db.exec("ALTER TABLE services ADD COLUMN image_url TEXT NOT NULL DEFAULT ''");
  }

  const ordersSqlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'orders'")
    .get() as { sql?: string } | undefined;

  if (ordersSqlRow?.sql && /shop_id\s+INTEGER\s+NOT\s+NULL/i.test(ordersSqlRow.sql)) {
    const curOrderCols = db.prepare("PRAGMA table_info('orders')").all() as Array<{ name: string }>;
    const curColSet = new Set(curOrderCols.map((c) => c.name));
    db.exec('PRAGMA foreign_keys = OFF;');
    const migrateOrders = db.transaction(() => {
      db.exec(`
        CREATE TABLE orders_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_code TEXT NOT NULL UNIQUE,
          customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          shop_id INTEGER REFERENCES shops(id) ON DELETE SET NULL,
          concierge_place_id TEXT NOT NULL DEFAULT '',
          concierge_atelier_name TEXT NOT NULL DEFAULT '',
          service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
          garment_category TEXT NOT NULL,
          reference_images TEXT NOT NULL DEFAULT '[]',
          design_notes TEXT NOT NULL DEFAULT '',
          measurement_mode TEXT NOT NULL CHECK(measurement_mode IN ('manual', 'home_visit')),
          measurement_id INTEGER REFERENCES measurements(id) ON DELETE SET NULL,
          measurement_snapshot TEXT NOT NULL DEFAULT '{}',
          pickup_mode TEXT NOT NULL CHECK(pickup_mode IN ('pickup', 'dropoff')),
          address_id INTEGER REFERENCES addresses(id) ON DELETE SET NULL,
          address_snapshot TEXT NOT NULL DEFAULT '{}',
          preferred_date TEXT NOT NULL,
          estimated_completion_date TEXT NOT NULL DEFAULT '',
          pickup_slot TEXT NOT NULL DEFAULT '11:00 AM – 2:00 PM',
          base_price INTEGER NOT NULL,
          pickup_fee INTEGER NOT NULL DEFAULT 0,
          express_fee INTEGER NOT NULL DEFAULT 0,
          total_amount INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'New Request',
          status_history TEXT NOT NULL DEFAULT '[]',
          progress_photos TEXT NOT NULL DEFAULT '[]',
          cancellation_reason TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO orders_new (
          id, order_code, customer_id, shop_id, concierge_place_id, concierge_atelier_name,
          service_id, garment_category, reference_images, design_notes, measurement_mode,
          measurement_id, measurement_snapshot, pickup_mode, address_id, address_snapshot,
          preferred_date, estimated_completion_date, pickup_slot, base_price, pickup_fee,
          express_fee, total_amount, status, status_history, progress_photos,
          cancellation_reason, created_at, updated_at
        )
        SELECT
          id, order_code, customer_id, shop_id,
          ${curColSet.has('concierge_place_id') ? 'concierge_place_id' : "''"},
          ${curColSet.has('concierge_atelier_name') ? 'concierge_atelier_name' : "''"},
          service_id, garment_category, reference_images, design_notes, measurement_mode,
          measurement_id, measurement_snapshot, pickup_mode, address_id, address_snapshot,
          preferred_date,
          ${curColSet.has('estimated_completion_date') ? 'estimated_completion_date' : "''"},
          pickup_slot, base_price, pickup_fee, express_fee, total_amount, status,
          status_history,
          ${curColSet.has('progress_photos') ? 'progress_photos' : "'[]'"},
          ${curColSet.has('cancellation_reason') ? 'cancellation_reason' : "''"},
          created_at, updated_at
        FROM orders;
        DROP TABLE orders;
        ALTER TABLE orders_new RENAME TO orders;
      `);
    });
    migrateOrders();
    db.exec('PRAGMA foreign_keys = ON;');
  } else {
    const orderCols = db.prepare("PRAGMA table_info('orders')").all() as Array<{ name: string }>;
    const orderColNames = new Set(orderCols.map((c) => c.name));
    if (!orderColNames.has('estimated_completion_date')) {
      db.exec("ALTER TABLE orders ADD COLUMN estimated_completion_date TEXT NOT NULL DEFAULT ''");
    }
    if (!orderColNames.has('progress_photos')) {
      db.exec("ALTER TABLE orders ADD COLUMN progress_photos TEXT NOT NULL DEFAULT '[]'");
    }
    if (!orderColNames.has('cancellation_reason')) {
      db.exec("ALTER TABLE orders ADD COLUMN cancellation_reason TEXT NOT NULL DEFAULT ''");
    }
    if (!orderColNames.has('concierge_place_id')) {
      db.exec("ALTER TABLE orders ADD COLUMN concierge_place_id TEXT NOT NULL DEFAULT ''");
    }
    if (!orderColNames.has('concierge_atelier_name')) {
      db.exec("ALTER TABLE orders ADD COLUMN concierge_atelier_name TEXT NOT NULL DEFAULT ''");
    }
  }

  // Migrate any legacy order statuses if existing rows exist
  db.exec(`
    UPDATE orders SET status = 'New Request' WHERE status IN ('Order Placed', 'Waiting for Tailor Confirmation');
    UPDATE orders SET status = 'Accepted' WHERE status = 'Accepted by Tailor';
    UPDATE orders SET status = 'Fabric Pickup' WHERE status IN ('Fabric Pickup Scheduled', 'Fabric Received');
    UPDATE orders SET status = 'Stitching in Progress' WHERE status = 'Stitching Started';
    UPDATE orders SET status = 'Ready for Delivery' WHERE status = 'Out for Delivery';
  `);

  const paymentCols = db.prepare("PRAGMA table_info('payments')").all() as Array<{ name: string }>;
  const paymentColNames = new Set(paymentCols.map((c) => c.name));
  const paymentsSqlRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'payments'")
    .get() as { sql?: string } | undefined;

  if (paymentsSqlRow?.sql && !paymentsSqlRow.sql.includes("'Razorpay'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    const migratePayments = db.transaction(() => {
      db.exec(`
        CREATE TABLE payments_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          amount INTEGER NOT NULL,
          currency TEXT NOT NULL DEFAULT 'INR',
          method TEXT NOT NULL CHECK(method IN ('UPI', 'Card', 'NetBanking', 'COD', 'Razorpay')),
          razorpay_order_id TEXT DEFAULT '',
          razorpay_payment_id TEXT DEFAULT '',
          razorpay_signature TEXT DEFAULT '',
          transaction_ref TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('pending', 'paid', 'failed', 'refunded')) DEFAULT 'paid',
          paid_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO payments_new (id, order_id, user_id, amount, currency, method, transaction_ref, status, paid_at)
        SELECT id, order_id, user_id, amount, currency, method, transaction_ref, status, paid_at FROM payments;
        DROP TABLE payments;
        ALTER TABLE payments_new RENAME TO payments;
      `);
    });
    migratePayments();
    db.exec('PRAGMA foreign_keys = ON;');
  } else {
    if (!paymentColNames.has('razorpay_order_id')) {
      db.exec("ALTER TABLE payments ADD COLUMN razorpay_order_id TEXT DEFAULT ''");
    }
    if (!paymentColNames.has('razorpay_payment_id')) {
      db.exec("ALTER TABLE payments ADD COLUMN razorpay_payment_id TEXT DEFAULT ''");
    }
    if (!paymentColNames.has('razorpay_signature')) {
      db.exec("ALTER TABLE payments ADD COLUMN razorpay_signature TEXT DEFAULT ''");
    }
  }
}

function purgeLegacyDemoData() {
  db.exec(`
    DELETE FROM orders WHERE order_code IN ('VK-2026-8412', 'VK-2026-7904');
    DELETE FROM users WHERE LOWER(email) LIKE '%@vastrakart.in';
    UPDATE shops
    SET rating_avg = 0, review_count = 0
    WHERE id NOT IN (SELECT DISTINCT shop_id FROM reviews);
  `);
}

function ensureStructuralDefaults() {
  const catCount = (db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number }).cnt;
  if (catCount === 0) {
    const insertCat = db.prepare(`
      INSERT INTO categories (name, slug, description, image_url, is_active, sort_order)
      VALUES (?, ?, ?, ?, 1, ?)
    `);
    for (const c of DEFAULT_CATEGORIES) {
      insertCat.run(c.name, c.slug, c.description, c.image_url, c.sort_order);
    }
  }

  const upsertSetting = db.prepare(`
    INSERT OR IGNORE INTO platform_settings (key, value) VALUES (?, ?)
  `);
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    upsertSetting.run(k, v);
  }
}

function bootstrapConfiguredAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  if (!adminEmail || !adminPassword) return;

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);
  if (!existing) {
    const hash = bcrypt.hashSync(adminPassword, 10);
    db.prepare(`
      INSERT INTO users (name, email, password_hash, phone, role, city, is_verified, status)
      VALUES (?, ?, ?, ?, 'admin', 'Mumbai', 1, 'active')
    `).run(process.env.ADMIN_NAME?.trim() || 'Platform Administrator', adminEmail, hash, '');
  }
}

export function getPlatformSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM platform_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? fallback;
}

export function getAllPlatformSettings(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM platform_settings').all() as Array<{ key: string; value: string }>;
  const out: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    out[r.key] = r.value;
  }
  return out;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}
