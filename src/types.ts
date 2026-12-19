import {
  ALL_INDIA_CITIES,
  CITY_TO_STATE_MAP,
  INDIA_STATES_META,
  INDIA_STATE_CITIES_MAP,
  MAJOR_HUB_NAMES,
} from './data/indiaLocations';

export type UserRole = 'customer' | 'tailor' | 'admin';
export type AppLanguage = 'en' | 'kn' | 'hi' | 'te' | 'ta' | 'ml';
export type AppTheme = 'light' | 'dark' | 'system';

export interface LanguageOption {
  code: AppLanguage;
  nativeName: string;
  englishName: string;
  scriptSample: string;
  priority?: boolean;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', scriptSample: 'Aa' },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', scriptSample: 'ಅ', priority: true },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', scriptSample: 'अ' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', scriptSample: 'అ' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', scriptSample: 'அ' },
  { code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', scriptSample: 'അ' },
] as const;

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  city: string;
  is_verified: boolean;
  email_verified?: boolean;
  phone_verified?: boolean;
  status?: 'active' | 'suspended';
  preferred_language?: AppLanguage;
  preferred_theme?: AppTheme;
  created_at?: string;
}

export interface PortfolioItem {
  title: string;
  category: string;
  variant?: AtelierVariant;
  image_url?: string;
  note?: string;
}

export interface Service {
  id: number;
  shop_id: number;
  garment_category: string;
  title: string;
  description: string;
  base_price: number;
  estimated_days: number;
  image_url?: string;
  active: number;
}

export interface Review {
  id: number;
  shop_id: number;
  shop_name?: string;
  shop_city?: string;
  order_id?: number | null;
  customer_id: number;
  customer_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface OrderMessage {
  id: number;
  order_id: number;
  sender_id: number;
  sender_name: string;
  sender_role: UserRole;
  message: string;
  created_at: string;
}

export interface BankDetails {
  accountName?: string;
  accountNumber?: string;
  ifsc?: string;
  upiId?: string;
  bankName?: string;
}

export interface VerificationDoc {
  name: string;
  url: string;
  type?: string;
}

export interface Shop {
  id: number;
  tailor_id: number;
  name: string;
  tagline: string;
  state?: string;
  city: string;
  neighborhood: string;
  pincode?: string;
  address: string;
  lat: number;
  lng: number;
  working_hours: string;
  phone: string;
  banner_variant: AtelierVariant;
  cover_image?: string;
  rating_avg: number;
  review_count: number;
  starting_price: number;
  turnaround_days: number;
  portfolio_images: PortfolioItem[];
  occasions: string[];
  experience_years: number;
  specialty: string;
  bio: string;
  is_available?: number;
  is_featured?: number;
  verification_status: 'pending' | 'approved' | 'rejected' | string;
  owner_name: string;
  distance_km?: number;
  services: Service[];
  reviews?: Review[];
}

export interface Measurement {
  id: number;
  user_id: number;
  label: string;
  garment_type: string;
  chest?: number | null;
  waist?: number | null;
  hips?: number | null;
  shoulder?: number | null;
  sleeve_length?: number | null;
  garment_length?: number | null;
  neck_depth?: number | null;
  inseam?: number | null;
  notes?: string;
  created_at: string;
}

export interface Address {
  id: number;
  user_id: number;
  label: string;
  full_name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  is_default: number;
}

export interface SavedDesign {
  id: number;
  user_id: number;
  title: string;
  category: string;
  config_json: Partial<Garment3DConfig> & Record<string, unknown>;
  reference_images: string[];
  notes: string;
  snapshot_url: string;
  created_at: string;
}

export interface OrderHistoryEntry {
  status: string;
  timestamp: string;
  note: string;
}

export interface RealTailorPlace {
  placeId: string;
  name: string;
  address: string;
  shortAddress: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  rating: number | null;
  userRatingCount: number;
  phone?: string;
  openNow?: boolean | null;
  businessStatus?: string;
  primaryType?: string;
  googleMapsUri?: string;
  directionsUri?: string;
  distance_km?: number | null;
  source: 'google_places';
}

export interface DetectedLocation {
  lat: number;
  lng: number;
  city: string;
  state: string;
  locality?: string;
  formattedAddress?: string;
  pincode?: string;
  countryCode?: string;
  approximate?: boolean;
  source: 'google_geocoding' | 'nominatim' | 'geonames_fallback' | 'ip_fallback' | 'google_geolocation';
}

export interface Order {
  id: number;
  order_code: string;
  customer_id: number;
  customer_name?: string;
  customer_phone?: string;
  shop_id: number | null;
  concierge_place_id?: string;
  concierge_atelier_name?: string;
  shop_name?: string;
  shop_city?: string;
  shop_neighborhood?: string;
  service_id?: number | null;
  garment_category: string;
  reference_images: string[];
  design_notes: string;
  measurement_mode: 'manual' | 'home_visit';
  measurement_snapshot: Record<string, unknown>;
  pickup_mode: 'pickup' | 'dropoff';
  address_snapshot: Record<string, unknown>;
  preferred_date: string;
  estimated_completion_date?: string;
  pickup_slot: string;
  base_price: number;
  pickup_fee: number;
  express_fee: number;
  total_amount: number;
  status: string;
  status_history: OrderHistoryEntry[];
  progress_photos?: string[];
  cancellation_reason?: string;
  payment_method?: string;
  payment_status?: string;
  transaction_ref?: string;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: number;
  user_id: number;
  title: string;
  message: string;
  order_id?: number | null;
  is_read: number;
  created_at: string;
}

export interface Complaint {
  id: number;
  order_id: number;
  order_code?: string;
  user_id: number;
  customer_name?: string;
  subject: string;
  description: string;
  status: 'open' | 'investigating' | 'resolved';
  admin_note: string;
  created_at: string;
}

export interface ShopReportItem {
  id: number;
  shop_id: number;
  shop_name?: string;
  reporter_id: number;
  reporter_name?: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved';
  admin_note: string;
  created_at: string;
}

export interface CategoryItem {
  id: number;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  is_active: number;
  sort_order: number;
  created_at?: string;
}

export interface BannerItem {
  id: number;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_link: string;
  image_url: string;
  is_active: number;
  sort_order: number;
  created_at?: string;
}

export interface PayoutItem {
  id: number;
  tailor_id: number;
  shop_id: number;
  shop_name?: string;
  owner_name?: string;
  amount: number;
  status: 'requested' | 'processing' | 'paid' | 'rejected';
  bank_snapshot: BankDetails;
  reference: string;
  notes: string;
  requested_at: string;
  processed_at?: string;
}

export interface CoverageCity {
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

export interface CoverageState {
  state: string;
  shopCount: number;
  cities: string[];
  minPrice: number;
}

export interface CoverageResponse {
  totalAteliers: number;
  statesCovered: number;
  citiesCovered: number;
  states: CoverageState[];
  cities: CoverageCity[];
}

export type AtelierVariant = 'hero' | 'bridal' | 'blouse' | 'menswear' | 'kurti' | 'craft' | 'measurement' | 'own_fabric';

export const GARMENT_CATEGORIES = [
  'Blouse',
  'Ethnic Wear',
  'Western Wear',
  'Wedding Wear',
  "Men's Wear",
  'Own Fabric',
  'Custom Designs',
] as const;

export type GarmentCategory = (typeof GARMENT_CATEGORIES)[number];

export type FabricWeaveType = 'banarasi' | 'kanjeevaram' | 'khadi' | 'chanderi' | 'velvet';
export type FabricTextureType = 'silk' | 'cotton' | 'linen' | 'wool';
export const FABRIC_TEXTURES: readonly FabricTextureType[] = ['silk', 'cotton', 'linen', 'wool'];
export type ZariTrimType = 'gold' | 'silver' | 'tonal';

export interface Garment3DConfig {
  category: string;
  primaryColor: string;
  colorName: string;
  fabricWeave: FabricWeaveType;
  fabricTexture?: FabricTextureType;
  zariTrim: ZariTrimType;
  chestInches: number;
  waistInches: number;
  lengthFactor: number;
}

export const SHADE_FAMILIES = [
  'All',
  'Reds & Maroons',
  'Greens & Blues',
  'Golds & Earth',
  'Ivory & Pastels',
  'Jewel & Dark',
] as const;

export type ShadeFamily = (typeof SHADE_FAMILIES)[number];

export interface IndianShadeSwatch {
  name: string;
  hex: string;
  family: Exclude<ShadeFamily, 'All'>;
}

export const INDIAN_SHADE_SWATCHES: readonly IndianShadeSwatch[] = [
  { name: 'Sindoor Maroon', hex: '#6D1B2D', family: 'Reds & Maroons' },
  { name: 'Banarasi Crimson', hex: '#9E1F32', family: 'Reds & Maroons' },
  { name: 'Rani Magenta', hex: '#A6264C', family: 'Reds & Maroons' },
  { name: 'Gulabi Rose', hex: '#C2526B', family: 'Reds & Maroons' },
  { name: 'Mehendi Emerald', hex: '#1E4D3B', family: 'Greens & Blues' },
  { name: 'Peacock Teal', hex: '#155B5D', family: 'Greens & Blues' },
  { name: 'Pista Sage', hex: '#6E8568', family: 'Greens & Blues' },
  { name: 'Neel Indigo', hex: '#1F3552', family: 'Greens & Blues' },
  { name: 'Royal Sapphire', hex: '#243E6B', family: 'Greens & Blues' },
  { name: 'Haldi Gold', hex: '#C4882A', family: 'Golds & Earth' },
  { name: 'Kesar Saffron', hex: '#C96D24', family: 'Golds & Earth' },
  { name: 'Gerua Terracotta', hex: '#B85335', family: 'Golds & Earth' },
  { name: 'Sarson Mustard', hex: '#B58D2D', family: 'Golds & Earth' },
  { name: 'Kora Silk Ivory', hex: '#EFE5D1', family: 'Ivory & Pastels' },
  { name: 'Chandan Cream', hex: '#E4CFA9', family: 'Ivory & Pastels' },
  { name: 'Blush Organza', hex: '#DFB4B1', family: 'Ivory & Pastels' },
  { name: 'Jamun Plum', hex: '#4A1C40', family: 'Jewel & Dark' },
  { name: 'Charcoal Velvet', hex: '#2B292A', family: 'Jewel & Dark' },
];

export const ORDER_STATUS_STEPS = [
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

export const CANCELLABLE_ORDER_STATUSES = [
  'New Request',
  'Accepted',
  'Fabric Pickup',
] as const;

export const INDIA_STATE_CITIES: Record<string, string[]> = INDIA_STATE_CITIES_MAP;

export const INDIAN_STATES: readonly string[] = [
  'All',
  ...INDIA_STATES_META.map((s) => s.name),
];

export const CITY_TO_STATE: Record<string, string> = CITY_TO_STATE_MAP;

export const MAJOR_CITIES: readonly string[] = ['All', ...MAJOR_HUB_NAMES];

export const CITIES: readonly string[] = [
  'All',
  ...Array.from(new Set(ALL_INDIA_CITIES.map((c) => c.name))),
];

export interface AIRecommendationItem {
  title: string;
  category: GarmentCategory | string;
  fabricWeave: FabricWeaveType;
  zariTrim: ZariTrimType;
  shadeName: string;
  shadeHex: string;
  silhouetteNote: string;
  tailoringTips: string;
  estimatedPriceInr: number;
  matchedShopId: number | null;
  matchedShopName: string;
  rationale: string;
}

export interface AIRecommendationRequest {
  occasion: string;
  city?: string;
  budget?: number | string;
  category?: string;
  weave?: string;
  prompt?: string;
  language?: AppLanguage;
}

export interface AIRecommendationResponse {
  stylistSummary: string;
  recommendations: AIRecommendationItem[];
  language: AppLanguage;
}

export interface AIStitchingNotesResponse {
  refinedNotes: string;
  checklist: string[];
  estimatedFabricMeters: string;
  language: AppLanguage;
}

