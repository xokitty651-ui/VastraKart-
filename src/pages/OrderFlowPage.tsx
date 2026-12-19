import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Upload,
  X,
  Ruler,
  Home,
  Truck,
  Store,
  Calendar,
  CreditCard,
  ArrowRight,
  ArrowLeft,
  Star,
  CheckCircle2,
  ShieldCheck,
  RotateCcw,
  Lock,
  Box,
  Scissors,
  LocateFixed,
  Loader2,
  MapPin,
} from 'lucide-react';
import { OrderListSkeleton } from '../components/TailoringSkeletons';
import { AIStitchingBriefAssistant } from '../components/AIStitchingBriefAssistant';
import { useAuth } from '../context/AuthContext';
import { useRealTailors } from '../hooks/useRealTailors';
import { translateCategory } from '../i18n';
import {
  FABRIC_TEXTURES,
  GARMENT_CATEGORIES,
  INDIAN_SHADE_SWATCHES,
  ORDER_STATUS_STEPS,
  type CategoryItem,
  type FabricTextureType,
  type FabricWeaveType,
  type Garment3DConfig,
  type SavedDesign,
  type ZariTrimType,
  type Shop,
  type Measurement,
  type Address,
  type RealTailorPlace,
} from '../types';
import { MediaFrame } from '../components/AtelierVisual';
import { IndianAtelier3DViewer } from '../components/atelier3d/IndianAtelier3DViewer';
import { StudioFilters } from '../components/atelier3d/StudioFilters';
import { IndiaCityCombobox } from '../components/IndiaCityCombobox';

const STEP_KEYS = ['s1', 's2', 's3', 's4', 's5'] as const;

const DRAFT_KEY = 'vastrakart_order_draft_v2';

const CONCIERGE_RATE_MAP: Record<string, number> = {
  Blouse: 950,
  'Ethnic Wear': 2200,
  'Western Wear': 2600,
  'Wedding Wear': 4800,
  "Men's Wear": 3200,
  'Own Fabric': 1400,
  'Custom Designs': 1800,
};

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (resp: { error?: { description?: string } }) => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

function loadRazorpayCheckoutScript(): Promise<RazorpayConstructor> {
  return new Promise((resolve, reject) => {
    const win = window as unknown as { Razorpay?: RazorpayConstructor };
    if (win.Razorpay) {
      resolve(win.Razorpay);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => {
        if (win.Razorpay) resolve(win.Razorpay);
        else reject(new Error('Razorpay SDK unavailable.'));
      });
      existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay Checkout SDK.')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (win.Razorpay) resolve(win.Razorpay);
      else reject(new Error('Razorpay Checkout failed to initialize.'));
    };
    script.onerror = () => reject(new Error('Failed to load Razorpay Checkout SDK.'));
    document.body.appendChild(script);
  });
}

export function OrderFlowPage() {
  const { t, i18n } = useTranslation();
  const {
    user,
    loading: authLoading,
    token,
    selectedCity,
    userCoords,
    detectedLocation,
    detectingLocation,
    detectLiveLocation,
    mapsApiKey,
    publicConfig,
    refreshCartCount,
    apiFetch,
    pushToast,
    subscribeShopUpdates,
  } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  const steps = STEP_KEYS.map((k) => t(`order.steps.${k}`));

  const savedDraft = (() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const [step, setStep] = useState<number>(() => {
    const rawStep = Number(savedDraft?.step) || 1;
    return Math.min(5, Math.max(1, rawStep));
  });
  const [shops, setShops] = useState<Shop[]>([]);
  const [dbCategories, setDbCategories] = useState<CategoryItem[]>([]);
  const [loadingShops, setLoadingShops] = useState(true);
  const [draftSavedAt, setDraftSavedAt] = useState<string>('');

  // Query parameters passed from Studio 3D, Saved Designs, or Explore
  const paramSavedDesignId = searchParams.get('savedDesignId');
  const paramCategory = searchParams.get('category');
  const paramShade = searchParams.get('shade');
  const paramWeave = searchParams.get('weave') as FabricWeaveType | null;
  const paramTexture = searchParams.get('texture') as FabricTextureType | null;
  const paramZari = searchParams.get('zari') as ZariTrimType | null;
  const paramChest = searchParams.get('chest');
  const paramWaist = searchParams.get('waist');
  const paramSnapshot = searchParams.get('snapshot');
  const paramShopId = searchParams.get('shopId');
  const paramPlaceId = searchParams.get('placeId');
  const paramPlaceName = searchParams.get('placeName');

  // Step 1: Category & Atelier / Live Real Shop
  const [garmentCategory, setGarmentCategory] = useState<string>(
    paramCategory || savedDraft?.garmentCategory || 'Blouse'
  );
  const [selectedShopId, setSelectedShopId] = useState<number | null>(() => {
    if (paramShopId) return Number(paramShopId);
    if (paramPlaceId) return null;
    return savedDraft?.selectedShopId || null;
  });
  const [selectedServiceId, setSelectedServiceId] = useState<number | null>(
    searchParams.get('serviceId')
      ? Number(searchParams.get('serviceId'))
      : savedDraft?.selectedServiceId || null
  );
  const [conciergePlaceId, setConciergePlaceId] = useState<string>(() => {
    if (paramPlaceId) return paramPlaceId;
    if (paramShopId) return '';
    return savedDraft?.conciergePlaceId || '';
  });
  const [conciergeAtelierName, setConciergeAtelierName] = useState<string>(() => {
    if (paramPlaceName) return paramPlaceName;
    if (paramShopId) return '';
    return savedDraft?.conciergeAtelierName || '';
  });

  // Live Real Tailoring Shops from Google Places
  const { realPlaces, loadingReal } = useRealTailors({
    city: selectedCity,
    userCoords,
    lang: (i18n.language || 'en').slice(0, 2),
    mapsApiKey,
    enabled: true,
  });

  // Own Fabric metadata
  const [ownFabricType, setOwnFabricType] = useState<string>('Unstitched Silk Saree / Blouse Piece');
  const [ownFabricMeters, setOwnFabricMeters] = useState<string>('2.5 meters');

  // Step 2: Design & 3D Brief
  const [referenceImages, setReferenceImages] = useState<string[]>(() => {
    const base: string[] = savedDraft?.referenceImages || [];
    if (paramSnapshot && !base.includes(paramSnapshot)) {
      return [paramSnapshot, ...base];
    }
    return base;
  });
  const [uploading, setUploading] = useState(false);
  const [show3DPreview, setShow3DPreview] = useState(false);
  const [designNotes, setDesignNotes] = useState<string>(() => {
    if (savedDraft?.designNotes) return savedDraft.designNotes;
    if (paramShade || paramWeave || paramZari) {
      return `3D Studio Specification: ${paramShade || 'Sindoor Maroon'} · ${paramWeave || 'banarasi'} · ${paramZari || 'gold'}.`;
    }
    return '';
  });

  // 3D Viewer Config synced to category
  const [preview3DConfig, setPreview3DConfig] = useState<Garment3DConfig>(() => {
    const matchedSwatch = INDIAN_SHADE_SWATCHES.find((s) => s.name === paramShade) || INDIAN_SHADE_SWATCHES[0];
    const resolvedTexture: FabricTextureType =
      paramTexture && (FABRIC_TEXTURES as readonly string[]).includes(paramTexture)
        ? paramTexture
        : 'silk';
    return {
      category: paramCategory || savedDraft?.garmentCategory || 'Blouse',
      primaryColor: matchedSwatch.hex,
      colorName: matchedSwatch.name,
      fabricWeave: paramWeave || 'banarasi',
      fabricTexture: resolvedTexture,
      zariTrim: paramZari || 'gold',
      chestInches: Number(paramChest || savedDraft?.measValues?.chest || 36),
      waistInches: Number(paramWaist || savedDraft?.measValues?.waist || 30),
      lengthFactor: 1,
    };
  });

  // Step 3: Fit & Measurements (combined method + inches)
  const [measurementMode, setMeasurementMode] = useState<'manual' | 'home_visit'>(
    searchParams.get('measurement') === 'home_visit'
      ? 'home_visit'
      : savedDraft?.measurementMode || 'manual'
  );
  const [savedMeasurements, setSavedMeasurements] = useState<Measurement[]>([]);
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<number | null>(null);
  const [saveNewProfile, setSaveNewProfile] = useState(false);
  const [profileLabel, setProfileLabel] = useState('My Custom Fit');
  const [measValues, setMeasValues] = useState(
    savedDraft?.measValues || {
      chest: paramChest || '34.5',
      waist: paramWaist || '28.5',
      hips: '37.5',
      shoulder: '14.2',
      sleeve_length: '11.0',
      garment_length: '15.0',
      neck_depth: '7.5',
      inseam: '',
    }
  );

  // Step 4: Pickup, Address & Delivery (combined pickup + address + date)
  const [pickupMode, setPickupMode] = useState<'pickup' | 'dropoff'>(savedDraft?.pickupMode || 'pickup');
  const [pickupSlot, setPickupSlot] = useState<string>(savedDraft?.pickupSlot || '11:00 AM – 2:00 PM');
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [newAddr, setNewAddr] = useState(
    savedDraft?.newAddr || {
      label: 'Home',
      full_name: user?.name || '',
      phone: user?.phone || '',
      line1: '',
      line2: '',
      city: selectedCity !== 'All' ? selectedCity : 'Mumbai',
      state: 'Maharashtra',
      pincode: '',
    }
  );
  const [preferredDate, setPreferredDate] = useState<string>(() => {
    if (savedDraft?.preferredDate) return savedDraft.preferredDate;
    const d = new Date(Date.now() + 8 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [express, setExpress] = useState<boolean>(Boolean(savedDraft?.express));

  // Step 5: Review & Pay (combined review + payment)
  const [paymentMethod, setPaymentMethod] = useState<'Razorpay' | 'UPI' | 'Card' | 'NetBanking' | 'COD'>(() =>
    publicConfig.onlinePaymentsEnabled ? 'Razorpay' : 'COD'
  );
  const [upiId, setUpiId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [paymentStage, setPaymentStage] = useState<'idle' | 'creating_order' | 'awaiting_checkout' | 'verifying'>('idle');
  const [error, setError] = useState('');
  const [confirmedOrderCode, setConfirmedOrderCode] = useState('');

  useEffect(() => {
    if (!publicConfig.onlinePaymentsEnabled && paymentMethod !== 'COD') {
      setPaymentMethod('COD');
    }
  }, [publicConfig.onlinePaymentsEnabled]);

  // Sync 3D config with category & body measurements
  useEffect(() => {
    setPreview3DConfig((prev) => ({
      ...prev,
      category: garmentCategory,
      chestInches: Number(measValues.chest) || prev.chestInches,
      waistInches: Number(measValues.waist) || prev.waistInches,
    }));
  }, [garmentCategory, measValues.chest, measValues.waist]);

  // Auto-save draft
  useEffect(() => {
    if (confirmedOrderCode) return;
    try {
      const payload = {
        step,
        garmentCategory,
        selectedShopId: conciergePlaceId ? null : selectedShopId,
        selectedServiceId: conciergePlaceId ? null : selectedServiceId,
        conciergePlaceId,
        conciergeAtelierName,
        referenceImages,
        designNotes,
        measurementMode,
        measValues,
        pickupMode,
        pickupSlot,
        newAddr,
        preferredDate,
        express,
      };
      localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
      refreshCartCount();
      setDraftSavedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
    } catch {
      // ignore storage limits
    }
  }, [
    confirmedOrderCode,
    step,
    garmentCategory,
    selectedShopId,
    selectedServiceId,
    conciergePlaceId,
    conciergeAtelierName,
    referenceImages,
    designNotes,
    measurementMode,
    measValues,
    pickupMode,
    pickupSlot,
    newAddr,
    preferredDate,
    express,
    refreshCartCount,
  ]);

  const loadShops = () => {
    setLoadingShops(true);
    fetch('/api/shops?city=All&sort=rating')
      .then((r) => r.json())
      .then((data) => {
        const list = (data.shops || []) as Shop[];
        setShops(list);
        if (!conciergePlaceId && !selectedShopId && list.length > 0) {
          const match = list.find((s) =>
            s.services.some((sv) => sv.garment_category.toLowerCase() === garmentCategory.toLowerCase())
          );
          setSelectedShopId((match || list[0]).id);
        }
      })
      .finally(() => setLoadingShops(false));
  };

  useEffect(() => {
    loadShops();
    return subscribeShopUpdates(() => loadShops());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribeShopUpdates]);

  useEffect(() => {
    if (!user) return;
    setNewAddr((prev: typeof newAddr) => ({
      ...prev,
      full_name: prev.full_name || user.name,
      phone: prev.phone || user.phone,
    }));
    apiFetch<{ measurements: Measurement[] }>('/api/measurements')
      .then((d) => {
        setSavedMeasurements(d.measurements || []);
        if (d.measurements?.length > 0 && !savedDraft?.measValues && !paramChest) {
          const m = d.measurements[0];
          setSelectedMeasurementId(m.id);
          setMeasValues({
            chest: m.chest ? String(m.chest) : '',
            waist: m.waist ? String(m.waist) : '',
            hips: m.hips ? String(m.hips) : '',
            shoulder: m.shoulder ? String(m.shoulder) : '',
            sleeve_length: m.sleeve_length ? String(m.sleeve_length) : '',
            garment_length: m.garment_length ? String(m.garment_length) : '',
            neck_depth: m.neck_depth ? String(m.neck_depth) : '',
            inseam: m.inseam ? String(m.inseam) : '',
          });
        }
      })
      .catch(() => {});

    apiFetch<{ addresses: Address[] }>('/api/addresses')
      .then((d) => {
        setSavedAddresses(d.addresses || []);
        if (d.addresses?.length > 0) {
          setSelectedAddressId(d.addresses[0].id);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, apiFetch]);

  useEffect(() => {
    fetch('/api/categories?activeOnly=true')
      .then((r) => r.json())
      .then((d) => setDbCategories(d.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user || !paramSavedDesignId) return;
    apiFetch<{ designs: SavedDesign[] }>('/api/saved-designs')
      .then((d) => {
        const found = (d.designs || []).find((item) => String(item.id) === String(paramSavedDesignId));
        if (!found) return;
        setGarmentCategory(found.category || 'Custom Designs');
        if (found.notes) setDesignNotes(found.notes);
        if (found.snapshot_url) {
          setReferenceImages((prev) =>
            prev.includes(found.snapshot_url) ? prev : [found.snapshot_url, ...prev]
          );
        }
        const cfg = found.config_json || {};
        setPreview3DConfig((prev) => ({
          ...prev,
          category: found.category || prev.category,
          primaryColor: typeof cfg.primaryColor === 'string' ? cfg.primaryColor : prev.primaryColor,
          colorName: typeof cfg.colorName === 'string' ? cfg.colorName : prev.colorName,
          fabricWeave: (cfg.fabricWeave as FabricWeaveType) || prev.fabricWeave,
          fabricTexture: (cfg.fabricTexture as FabricTextureType) || prev.fabricTexture || 'silk',
          zariTrim: (cfg.zariTrim as ZariTrimType) || prev.zariTrim,
          chestInches: Number(cfg.chestInches) || prev.chestInches,
          waistInches: Number(cfg.waistInches) || prev.waistInches,
        }));
        if (cfg.chestInches || cfg.waistInches) {
          setMeasValues((prev: typeof measValues) => ({
            ...prev,
            chest: cfg.chestInches ? String(cfg.chestInches) : prev.chest,
            waist: cfg.waistInches ? String(cfg.waistInches) : prev.waist,
          }));
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, paramSavedDesignId]);

  const categoryOptions =
    dbCategories.length > 0 ? dbCategories.map((c) => c.name) : [...GARMENT_CATEGORIES];

  const isConciergeOrder = Boolean(conciergePlaceId);
  const selectedRealPlace: RealTailorPlace | null =
    realPlaces.find((p) => p.placeId === conciergePlaceId) || null;
  const activeShop = !isConciergeOrder
    ? shops.find((s) => s.id === selectedShopId) || shops[0]
    : undefined;
  const matchingServices = activeShop?.services || [];
  const activeService =
    matchingServices.find((sv) => sv.id === selectedServiceId) ||
    matchingServices.find((sv) => sv.garment_category === garmentCategory) ||
    matchingServices[0];

  const displayAtelierName = isConciergeOrder
    ? conciergeAtelierName || selectedRealPlace?.name || t('explore.liveShopBadge')
    : activeShop?.name || t('order.selectAtelierOption');

  const displayAtelierLocation = isConciergeOrder
    ? selectedRealPlace?.shortAddress || selectedRealPlace?.city || selectedCity
    : activeShop?.neighborhood || '';

  const basePrice = isConciergeOrder
    ? CONCIERGE_RATE_MAP[garmentCategory] || 1800
    : activeService?.base_price || activeShop?.starting_price || 1500;
  const pickupFee = pickupMode === 'pickup' ? publicConfig.pickupFee : 0;
  const expressFee = express ? publicConfig.expressFee : 0;
  const totalAmount = basePrice + pickupFee + expressFee;

  const handleSelectPartnerShop = (s: Shop) => {
    const srv =
      s.services.find((sv) => sv.garment_category === garmentCategory) || s.services[0];
    setConciergePlaceId('');
    setConciergeAtelierName('');
    setSelectedShopId(s.id);
    setSelectedServiceId(srv?.id || null);
  };

  const handleSelectRealPlace = (place: RealTailorPlace) => {
    setSelectedShopId(null);
    setSelectedServiceId(null);
    setConciergePlaceId(place.placeId);
    setConciergeAtelierName(place.name);
  };

  const handleUseLiveGpsAddress = async () => {
    const geo = await detectLiveLocation();
    if (!geo) return;
    setSelectedAddressId(null);
    setNewAddr((p: typeof newAddr) => ({
      ...p,
      line1: geo.formattedAddress || (geo.locality ? `${geo.locality}, ${geo.city}` : p.line1),
      city: geo.city || p.city,
      state: geo.state || p.state,
      pincode: geo.pincode || p.pincode,
    }));
  };

  const handleResetDraft = () => {
    localStorage.removeItem(DRAFT_KEY);
    refreshCartCount();
    setStep(1);
    setConciergePlaceId('');
    setConciergeAtelierName('');
    setReferenceImages([]);
    setDesignNotes('');
    setExpress(false);
    setPickupMode('pickup');
    setMeasurementMode('manual');
    pushToast(t('common.clear'), t('order.subtitle'), 'info');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append('files', f));
      const res = await fetch('/api/uploads', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t('errors.generic'));
      setReferenceImages((prev) => [...prev, ...(data.urls || [])]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setUploading(false);
    }
  };

  const handleCapture3DSnapshot = async (pngDataUrl: string) => {
    try {
      const res = await apiFetch<{ url: string }>('/api/uploads/snapshot', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: pngDataUrl }),
      });
      setReferenceImages((prev) => [res.url, ...prev]);
      if (!designNotes.includes('3D Studio')) {
        setDesignNotes((prev) =>
          `${prev ? prev + '\n' : ''}3D Garment Render: ${preview3DConfig.category} · ${preview3DConfig.colorName} (${preview3DConfig.fabricWeave}, ${preview3DConfig.zariTrim}).`
        );
      }
      pushToast(t('studio.snapshotAttached'), t('studio.snapshotReady'), 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const applySavedMeasurement = (m: Measurement) => {
    setSelectedMeasurementId(m.id);
    setMeasValues({
      chest: m.chest ? String(m.chest) : '',
      waist: m.waist ? String(m.waist) : '',
      hips: m.hips ? String(m.hips) : '',
      shoulder: m.shoulder ? String(m.shoulder) : '',
      sleeve_length: m.sleeve_length ? String(m.sleeve_length) : '',
      garment_length: m.garment_length ? String(m.garment_length) : '',
      neck_depth: m.neck_depth ? String(m.neck_depth) : '',
      inseam: m.inseam ? String(m.inseam) : '',
    });
  };

  const validateAndNext = () => {
    setError('');
    if (step === 1 && !activeShop && !conciergePlaceId) {
      setError(t('errors.missingFields'));
      return;
    }
    if (step === 3 && measurementMode === 'manual' && !measValues.chest && !measValues.waist) {
      setError(t('errors.missingFields'));
      return;
    }
    if (step === 4) {
      const hasSaved = savedAddresses.some((a) => a.id === selectedAddressId);
      if (!hasSaved && (!newAddr.full_name.trim() || !newAddr.line1.trim() || !newAddr.pincode.trim())) {
        setError(t('errors.missingFields'));
        return;
      }
      if (!preferredDate) {
        setError(t('errors.missingFields'));
        return;
      }
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const handlePlaceOrder = async () => {
    if (!user) {
      navigate(`/auth?redirect=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    if (!activeShop && !conciergePlaceId) return;
    setError('');
    setSubmitting(true);

    try {
      let measurementIdToUse = selectedMeasurementId;
      if (measurementMode === 'manual' && saveNewProfile && profileLabel.trim()) {
        const saved = await apiFetch<{ measurement: Measurement }>('/api/measurements', {
          method: 'POST',
          body: JSON.stringify({
            label: profileLabel.trim(),
            garment_type: garmentCategory,
            chest: measValues.chest ? Number(measValues.chest) : null,
            waist: measValues.waist ? Number(measValues.waist) : null,
            hips: measValues.hips ? Number(measValues.hips) : null,
            shoulder: measValues.shoulder ? Number(measValues.shoulder) : null,
            sleeve_length: measValues.sleeve_length ? Number(measValues.sleeve_length) : null,
            garment_length: measValues.garment_length ? Number(measValues.garment_length) : null,
            neck_depth: measValues.neck_depth ? Number(measValues.neck_depth) : null,
            inseam: measValues.inseam ? Number(measValues.inseam) : null,
          }),
        });
        measurementIdToUse = saved.measurement.id;
      }

      let addressIdToUse = selectedAddressId;
      let addressSnapshot: Record<string, unknown> = {};
      const existingAddr = savedAddresses.find((a) => a.id === selectedAddressId);
      if (existingAddr) {
        addressSnapshot = {
          full_name: existingAddr.full_name,
          phone: existingAddr.phone,
          line1: existingAddr.line1,
          line2: existingAddr.line2,
          city: existingAddr.city,
          pincode: existingAddr.pincode,
        };
      } else {
        const createdAddr = await apiFetch<{ address: Address }>('/api/addresses', {
          method: 'POST',
          body: JSON.stringify({ ...newAddr, is_default: savedAddresses.length === 0 }),
        });
        addressIdToUse = createdAddr.address.id;
        addressSnapshot = newAddr;
      }

      let razorpayOrderId = '';
      let razorpayPaymentId = '';
      let razorpaySignature = '';

      if (paymentMethod !== 'COD') {
        if (!publicConfig.onlinePaymentsEnabled) {
          throw new Error(t('order.razorpayNotConfigured'));
        }
        setPaymentStage('creating_order');
        const payOrder = await apiFetch<{
          razorpayOrderId: string;
          amountInPaise: number;
          amount: number;
          currency: string;
          keyId: string;
        }>('/api/payments/create-order', {
          method: 'POST',
          body: JSON.stringify({
            shop_id: isConciergeOrder ? null : activeShop!.id,
            service_id: isConciergeOrder ? null : activeService?.id || null,
            concierge_place_id: isConciergeOrder ? conciergePlaceId : undefined,
            garment_category: garmentCategory,
            pickup_mode: pickupMode,
            express,
          }),
        });

        setPaymentStage('awaiting_checkout');
        const RazorpaySDK = await loadRazorpayCheckoutScript();
        const paymentResult = await new Promise<RazorpaySuccessResponse>((resolve, reject) => {
          const methodKey =
            paymentMethod === 'UPI'
              ? 'upi'
              : paymentMethod === 'Card'
              ? 'card'
              : paymentMethod === 'NetBanking'
              ? 'netbanking'
              : undefined;
          const rzp = new RazorpaySDK({
            key: payOrder.keyId,
            amount: payOrder.amountInPaise,
            currency: payOrder.currency || 'INR',
            name: 'VastraKart',
            description: `${garmentCategory} · ${displayAtelierName}`,
            order_id: payOrder.razorpayOrderId,
            prefill: {
              name: user.name,
              email: user.email,
              contact: user.phone,
              ...(paymentMethod === 'UPI' && upiId.trim() ? { vpa: upiId.trim() } : {}),
            },
            ...(methodKey ? { method: methodKey } : {}),
            theme: { color: '#4A2C22' },
            handler: (resp: RazorpaySuccessResponse) => {
              resolve(resp);
            },
            modal: {
              ondismiss: () => {
                reject(new Error(t('order.paymentCancelled')));
              },
            },
          });
          rzp.on('payment.failed', (failure: { error?: { description?: string } }) => {
            reject(new Error(failure.error?.description || t('order.paymentFailed')));
          });
          rzp.open();
        });

        razorpayOrderId = paymentResult.razorpay_order_id;
        razorpayPaymentId = paymentResult.razorpay_payment_id;
        razorpaySignature = paymentResult.razorpay_signature;
        setPaymentStage('verifying');
      }

      const finalNotes =
        garmentCategory === 'Own Fabric'
          ? `[Own Fabric: ${ownFabricType} · ${ownFabricMeters}]\n${designNotes}`.trim()
          : designNotes;

      const res = await apiFetch<{ orderCode: string }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          shop_id: isConciergeOrder ? null : activeShop!.id,
          service_id: isConciergeOrder ? null : activeService?.id || null,
          concierge_place_id: isConciergeOrder ? conciergePlaceId : '',
          concierge_atelier_name: isConciergeOrder ? displayAtelierName : '',
          garment_category: garmentCategory,
          reference_images: referenceImages,
          design_notes: finalNotes,
          measurement_mode: measurementMode,
          measurement_id: measurementIdToUse,
          measurement_snapshot: measurementMode === 'manual' ? measValues : { mode: 'Doorstep stylist visit' },
          pickup_mode: pickupMode,
          address_id: addressIdToUse,
          address_snapshot: addressSnapshot,
          preferred_date: preferredDate,
          pickup_slot: pickupSlot,
          express,
          payment_method: paymentMethod,
          upi_id: upiId || undefined,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: razorpaySignature,
        }),
      });

      localStorage.removeItem(DRAFT_KEY);
      refreshCartCount();
      setConfirmedOrderCode(res.orderCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setPaymentStage('idle');
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="bg-[var(--vk-bg)] min-h-screen py-16 px-6">
        <div className="max-w-3xl mx-auto">
          <OrderListSkeleton rows={2} label={t('common.loading')} />
        </div>
      </div>
    );
  }

  // MANDATORY LOGIN TO ORDER GATE
  if (!user) {
    const redirectTarget = `${location.pathname}${location.search}`;
    return (
      <div className="bg-[var(--vk-bg)] min-h-screen py-20 text-[var(--vk-ink)]">
        <div className="max-w-2xl mx-auto px-6">
          <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-10 md:p-12 text-center space-y-6">
            <div className="w-14 h-14 mx-auto rounded-lg bg-[var(--vk-beige)] border border-[var(--vk-border)] flex items-center justify-center text-[var(--vk-gold)]">
              <Lock className="w-6 h-6" />
            </div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[var(--vk-gold)]">
              {t('auth.eyebrow')}
            </p>
            <h1 className="font-serif text-4xl font-medium text-[var(--vk-ink)]">
              {t('order.authGateTitle')}
            </h1>
            <p className="text-sm text-[var(--vk-muted)] leading-relaxed max-w-lg mx-auto">
              {t('order.authGateDesc')} (<span className="tabular-nums">{ORDER_STATUS_STEPS.length}</span>)
            </p>
            {error && (
              <div className="p-3 rounded bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 text-xs text-red-800 dark:text-red-200">
                {error}
              </div>
            )}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
              <Link
                to={`/auth?redirect=${encodeURIComponent(redirectTarget)}`}
                className="inline-flex items-center gap-2 px-7 py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors whitespace-nowrap"
              >
                {t('order.authGateBtn')} <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (user.role === 'tailor') {
    return (
      <div className="bg-[var(--vk-bg)] min-h-screen py-20 text-[var(--vk-ink)]">
        <div className="max-w-xl mx-auto px-6">
          <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-10 text-center space-y-5">
            <h1 className="font-serif text-3xl font-medium text-[var(--vk-ink)]">
              {t('order.tailorGateTitle')}
            </h1>
            <p className="text-sm text-[var(--vk-muted)]">
              {t('order.tailorGateDesc')} ({user.name})
            </p>
            <Link
              to="/tailor-dashboard"
              className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] hover:bg-[var(--vk-primary-hover)] text-xs font-medium rounded-md transition-colors whitespace-nowrap"
            >
              {t('nav.tailorStudio')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (confirmedOrderCode) {
    return (
      <div className="bg-[var(--vk-bg)] min-h-screen py-20 text-[var(--vk-ink)]">
        <div className="max-w-2xl mx-auto px-6">
          <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-10 md:p-14 text-center space-y-6">
            <div className="w-14 h-14 mx-auto rounded-lg bg-[var(--vk-beige)] flex items-center justify-center text-[var(--vk-emerald)]">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[var(--vk-gold)]">
              {confirmedOrderCode}
            </p>
            <h1 className="font-serif text-4xl font-medium text-[var(--vk-ink)]">
              {t('order.placeSuccess', { code: confirmedOrderCode })}
            </h1>
            <p className="text-sm text-[var(--vk-muted)] leading-relaxed">
              {translateCategory(garmentCategory, t)} · <strong className="text-[var(--vk-ink)]">{displayAtelierName}</strong>
            </p>
            <div className="pt-4 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="px-7 py-3.5 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                {t('nav.myOrders')}
              </button>
              <Link
                to="/explore"
                className="px-6 py-3.5 border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-md hover:border-[var(--vk-gold)] transition-colors whitespace-nowrap"
              >
                {t('nav.exploreTailors')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--vk-bg)] min-h-screen py-8 sm:py-12 md:py-16 text-[var(--vk-ink)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 space-y-8 sm:space-y-10">
        {/* Header & 5-Step Progress Bar */}
        <div className="space-y-5 sm:space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[var(--vk-gold)] mb-2">
                {t('order.subtitle')} · {user.name}
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[var(--vk-ink)]">
                {t('order.title')}
              </h1>
            </div>
            <div className="flex items-center gap-4 text-xs text-[var(--vk-muted)]">
              {draftSavedAt && <span className="tabular-nums">{t('common.saved')} · {draftSavedAt}</span>}
              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex items-center gap-1 min-h-[36px] text-[var(--vk-ink)] hover:text-[var(--vk-gold)] cursor-pointer transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" /> {t('common.reset')}
              </button>
            </div>
          </div>

          {/* Mobile current step summary */}
          <div className="sm:hidden flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[var(--vk-beige)] border border-[var(--vk-border)] text-xs">
            <span className="font-semibold text-[var(--vk-gold)] tabular-nums">
              {t('status.stageOf', { current: step, total: steps.length })}
            </span>
            <span className="font-medium text-[var(--vk-ink)] truncate ml-3">{steps[step - 1]}</span>
          </div>

          <div className="bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-lg p-3 sm:p-4 overflow-x-auto touch-pan-x">
            <div className="flex items-center justify-between min-w-[560px] gap-3">
              {steps.map((label, idx) => {
                const sNum = idx + 1;
                const done = step > sNum;
                const current = step === sNum;
                return (
                  <button
                    key={STEP_KEYS[idx]}
                    type="button"
                    onClick={() => {
                      if (sNum <= step) setStep(sNum);
                    }}
                    className={`flex items-center gap-2 min-h-[40px] px-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      current
                        ? 'text-[var(--vk-ink)]'
                        : done
                        ? 'text-[var(--vk-gold)]'
                        : 'text-[var(--vk-muted)] opacity-60'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded flex items-center justify-center text-[11px] tabular-nums border ${
                        current
                          ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                          : done
                          ? 'bg-[var(--vk-gold)] text-[#0E1015] border-[var(--vk-gold)]'
                          : 'bg-[var(--vk-bg)] text-[var(--vk-muted)] border-[var(--vk-border)]'
                      }`}
                    >
                      {done ? <Check className="w-3 h-3" /> : sNum}
                    </span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-900/50 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {/* Main Step Canvas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-8 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded-xl p-5 sm:p-7 md:p-10">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="space-y-8"
              >
                {/* STEP 1: CATEGORY, VERIFIED ATELIERS & LIVE NEARBY TAILORING SHOPS */}
                {step === 1 && (
                  <div className="space-y-8">
                    <div>
                      <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)] mb-2">
                        {t('order.step1Heading')}
                      </h2>
                      <p className="text-xs text-[var(--vk-muted)] mb-5">
                        {t('order.categoryLabel')}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {categoryOptions.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setGarmentCategory(cat)}
                            className={`px-4 py-3 text-left text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                              garmentCategory === cat
                                ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                                : 'bg-[var(--vk-bg)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                            }`}
                          >
                            {translateCategory(cat, t)}
                          </button>
                        ))}
                      </div>
                    </div>

                    {garmentCategory === 'Own Fabric' && (
                      <div className="p-5 rounded-lg bg-[var(--vk-beige)] border border-[var(--vk-border)] space-y-4">
                        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[var(--vk-gold)]">
                          <Scissors className="w-4 h-4 text-[var(--vk-gold)]" />
                          <span>{translateCategory('Own Fabric', t)}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-[11px] font-medium text-[var(--vk-ink)] mb-1">
                              {t('order.ownFabricTypeLabel')}
                            </label>
                            <input
                              type="text"
                              value={ownFabricType}
                              onChange={(e) => setOwnFabricType(e.target.value)}
                              placeholder={t('order.ownFabricTypePlaceholder')}
                              className="w-full px-3.5 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[var(--vk-ink)] mb-1">
                              {t('order.ownFabricMetersLabel')}
                            </label>
                            <input
                              type="text"
                              value={ownFabricMeters}
                              onChange={(e) => setOwnFabricMeters(e.target.value)}
                              placeholder={t('order.ownFabricMetersPlaceholder')}
                              className="w-full px-3.5 py-2 bg-[var(--vk-surface)] border border-[var(--vk-border)] rounded text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Verified VastraKart Ateliers */}
                    <div className="pt-6 border-t border-[var(--vk-border)]">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                        <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">
                          {t('order.atelierLabel')}
                        </h3>
                        <button
                          type="button"
                          onClick={() => void detectLiveLocation()}
                          disabled={detectingLocation}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--vk-border)] bg-[var(--vk-bg)] text-[11px] font-medium text-[var(--vk-ink)] hover:border-[var(--vk-gold)] cursor-pointer disabled:opacity-60"
                        >
                          {detectingLocation ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--vk-gold)]" />
                          ) : (
                            <LocateFixed className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          )}
                          <span>{detectedLocation?.city || t('explore.useGps')}</span>
                        </button>
                      </div>

                      {loadingShops ? (
                        <div className="mt-4">
                          <OrderListSkeleton rows={2} label={t('common.loading')} />
                        </div>
                      ) : shops.length === 0 ? (
                        <div className="mt-4 p-6 rounded-lg bg-[var(--vk-bg)] border border-[var(--vk-border)] text-center space-y-3">
                          <p className="font-serif text-xl text-[var(--vk-ink)]">{t('explore.emptyTitle')}</p>
                          <p className="text-xs text-[var(--vk-muted)] max-w-md mx-auto">
                            {t('explore.emptyDesc')}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3 mt-4">
                          {shops.map((s) => {
                            const selected = !isConciergeOrder && activeShop?.id === s.id;
                            const srv =
                              s.services.find((sv) => sv.garment_category === garmentCategory) ||
                              s.services[0];
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => handleSelectPartnerShop(s)}
                                className={`w-full text-left p-4 rounded-lg border transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                                  selected
                                    ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)]'
                                    : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                                }`}
                              >
                                <div className="flex items-center gap-4">
                                  <div className="w-16 h-12 rounded overflow-hidden shrink-0 hidden sm:block">
                                    <MediaFrame src={s.cover_image} variant={s.banner_variant} alt={s.name} className="w-full h-full" />
                                  </div>
                                  <div>
                                    <p className="font-serif text-lg font-medium text-[var(--vk-ink)]">{s.name}</p>
                                    <p className="text-xs text-[var(--vk-muted)]">
                                      {s.neighborhood}, {s.city} ·{' '}
                                      <span className="inline-flex items-center gap-0.5 text-[var(--vk-ink)] tabular-nums">
                                        <Star className="w-3 h-3 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                                        {s.review_count > 0 ? s.rating_avg.toFixed(1) : t('explore.newAtelier')}
                                      </span>
                                      {s.is_available === 0 && (
                                        <span className="text-[var(--vk-couture)] ml-2">· {t('shop.unavailableBadge')}</span>
                                      )}
                                    </p>
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="text-sm font-semibold text-[var(--vk-ink)] tabular-nums">
                                    ₹{srv?.base_price || s.starting_price}
                                  </p>
                                  <p className="text-[11px] text-[var(--vk-muted)] tabular-nums">
                                    {t('common.perDayAvg', { days: srv?.estimated_days || s.turnaround_days })}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Live Nearby Real Tailoring Shops (Google Places) */}
                    {(loadingReal || realPlaces.length > 0 || conciergePlaceId) && (
                      <div className="pt-6 border-t border-[var(--vk-border)] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-serif text-xl font-medium text-[var(--vk-ink)] inline-flex items-center gap-2">
                              <MapPin className="w-4 h-4 text-[var(--vk-gold)]" />
                              {t('order.liveShopsTitle', 'Live Nearby Tailoring Shops')}
                            </h3>
                            <p className="text-[11px] text-[var(--vk-muted)] mt-0.5">
                              {t(
                                'order.conciergeCommissionNote',
                                'Commission any live local boutique — VastraKart Concierge handles pickup, measurements, and delivery.'
                              )}
                            </p>
                          </div>
                          <span className="text-[10px] font-medium text-[var(--vk-muted)]">Powered by Google</span>
                        </div>

                        {conciergePlaceId && !selectedRealPlace && (
                          <div className="p-4 rounded-lg border bg-[var(--vk-beige)] border-[var(--vk-gold)] flex items-center justify-between gap-4">
                            <div>
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                                {t('explore.liveShopBadge')}
                              </span>
                              <p className="font-serif text-lg font-medium text-[var(--vk-ink)]">
                                {conciergeAtelierName || conciergePlaceId}
                              </p>
                            </div>
                            <span className="text-sm font-semibold tabular-nums">
                              ₹{CONCIERGE_RATE_MAP[garmentCategory] || 1800}
                            </span>
                          </div>
                        )}

                        {loadingReal && realPlaces.length === 0 ? (
                          <OrderListSkeleton rows={1} label={t('common.loading')} />
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {realPlaces.slice(0, 6).map((place) => {
                              const selected = conciergePlaceId === place.placeId;
                              return (
                                <button
                                  key={place.placeId}
                                  type="button"
                                  onClick={() => handleSelectRealPlace(place)}
                                  className={`text-left p-4 rounded-lg border transition-colors cursor-pointer space-y-1.5 ${
                                    selected
                                      ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)]'
                                      : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--vk-gold)]">
                                      {t('explore.liveShopBadge')}
                                    </span>
                                    <span className="text-xs font-semibold tabular-nums text-[var(--vk-ink)]">
                                      ₹{CONCIERGE_RATE_MAP[garmentCategory] || 1800}
                                    </span>
                                  </div>
                                  <p className="font-serif text-base font-medium text-[var(--vk-ink)] line-clamp-1">
                                    {place.name}
                                  </p>
                                  <p className="text-[11px] text-[var(--vk-muted)] line-clamp-1">
                                    {place.shortAddress || place.address}
                                  </p>
                                  <div className="flex items-center justify-between text-[11px] text-[var(--vk-muted)] pt-0.5">
                                    <span className="inline-flex items-center gap-1 tabular-nums">
                                      {place.rating ? (
                                        <>
                                          <Star className="w-3 h-3 fill-[var(--vk-gold)] text-[var(--vk-gold)]" />
                                          {place.rating.toFixed(1)} ({place.userRatingCount})
                                        </>
                                      ) : (
                                        place.primaryType
                                      )}
                                    </span>
                                    {place.distance_km != null && (
                                      <span className="tabular-nums">{place.distance_km} {t('common.kmAway')}</span>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 2: DESIGN, 3D BRIEF & REFERENCE IMAGES */}
                {step === 2 && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)] mb-2">
                          {t('order.step2Heading')}
                        </h2>
                        <p className="text-xs text-[var(--vk-muted)]">
                          {t('order.refHelper')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShow3DPreview((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--vk-beige)] border border-[var(--vk-border)] text-[var(--vk-ink)] text-xs font-medium rounded-md hover:border-[var(--vk-gold)] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Box className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                        {show3DPreview ? t('studio.hideControls') : t('studio.showControls')}
                      </button>
                    </div>

                    {show3DPreview && (
                      <div className="space-y-3">
                        <div className="h-[420px] rounded-xl overflow-hidden border border-[var(--vk-border)]">
                          <IndianAtelier3DViewer
                            config={preview3DConfig}
                            onChangeConfig={setPreview3DConfig}
                            onCaptureSnapshot={handleCapture3DSnapshot}
                            captureLabel={t('studio.captureSnapshot')}
                          />
                        </div>
                        <StudioFilters
                          compact
                          value={preview3DConfig.fabricTexture || 'silk'}
                          primaryColor={preview3DConfig.primaryColor}
                          onChange={(fabricTexture) =>
                            setPreview3DConfig((prev) => ({ ...prev, fabricTexture }))
                          }
                        />
                      </div>
                    )}

                    <label className="block border border-dashed border-[var(--vk-border)] bg-[var(--vk-bg)] rounded-lg p-8 text-center cursor-pointer hover:border-[var(--vk-gold)] transition-colors">
                      <Upload className="w-6 h-6 text-[var(--vk-gold)] mx-auto mb-2" />
                      <p className="text-sm font-medium text-[var(--vk-ink)]">
                        {uploading ? t('order.uploadingRef') : t('order.uploadRefLabel')}
                      </p>
                      <p className="text-xs text-[var(--vk-muted)] mt-1">{t('order.refHelper')}</p>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>

                    {referenceImages.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        {referenceImages.map((url) => (
                          <div key={url} className="relative aspect-square rounded-md overflow-hidden border border-[var(--vk-border)] bg-[var(--vk-beige)]">
                            <img src={url} alt="Reference design" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setReferenceImages((prev) => prev.filter((u) => u !== url))}
                              aria-label={t('common.remove')}
                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Real Gemini AI Stitching Brief Assistant */}
                    <AIStitchingBriefAssistant
                      category={garmentCategory}
                      fabricWeave={preview3DConfig.fabricWeave}
                      shadeName={preview3DConfig.colorName}
                      notes={designNotes}
                      onApplyNotes={(refined) => {
                        setDesignNotes(refined);
                        pushToast(t('common.saved'), t('ai.briefAppliedToast'), 'success');
                      }}
                    />

                    <div>
                      <label className="block text-xs font-medium text-[var(--vk-ink)] mb-2">
                        {t('order.stitchingNotesLabel')}
                      </label>
                      <textarea
                        rows={4}
                        value={designNotes}
                        onChange={(e) => setDesignNotes(e.target.value)}
                        placeholder={t('order.stitchingNotesPlaceholder')}
                        className="w-full px-4 py-3 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                      />
                    </div>
                  </div>
                )}

                {/* STEP 3: FIT & MEASUREMENTS (CONSOLIDATED METHOD + INCHES) */}
                {step === 3 && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)] mb-2">
                        {t('order.step3Heading')}
                      </h2>
                      <p className="text-xs text-[var(--vk-muted)]">
                        {t('order.measurementMethodHint')}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => setMeasurementMode('manual')}
                        className={`p-5 rounded-lg border text-left transition-colors cursor-pointer ${
                          measurementMode === 'manual'
                            ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)]'
                            : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                        }`}
                      >
                        <Ruler className="w-5 h-5 text-[var(--vk-gold)] mb-2" />
                        <p className="font-medium text-sm text-[var(--vk-ink)]">{t('order.manualMeas')}</p>
                        <p className="text-xs text-[var(--vk-muted)] mt-1 tabular-nums">
                          {t('order.manualDesc', { chest: measValues.chest || '—', waist: measValues.waist || '—' })}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMeasurementMode('home_visit')}
                        className={`p-5 rounded-lg border text-left transition-colors cursor-pointer ${
                          measurementMode === 'home_visit'
                            ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)]'
                            : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                        }`}
                      >
                        <Home className="w-5 h-5 text-[var(--vk-gold)] mb-2" />
                        <p className="font-medium text-sm text-[var(--vk-ink)]">{t('order.homeVisitMeas')}</p>
                        <p className="text-xs text-[var(--vk-muted)] mt-1">
                          {t('order.homeVisitDesc')}
                        </p>
                      </button>
                    </div>

                    {measurementMode === 'manual' && (
                      <div className="space-y-5 pt-4 border-t border-[var(--vk-border)]">
                        {savedMeasurements.length > 0 && (
                          <div>
                            <p className="text-xs font-medium text-[var(--vk-ink)] mb-2">
                              {t('order.savedProfileLabel')}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {savedMeasurements.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => applySavedMeasurement(m)}
                                  className={`px-3.5 py-2 text-xs rounded-md border cursor-pointer transition-colors ${
                                    selectedMeasurementId === m.id
                                      ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                                      : 'bg-[var(--vk-bg)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                                  }`}
                                >
                                  {m.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                          {(
                            [
                              'chest',
                              'waist',
                              'hips',
                              'shoulder',
                              'sleeve_length',
                              'garment_length',
                              'neck_depth',
                              'inseam',
                            ] as const
                          ).map((fieldKey) => (
                            <div key={fieldKey}>
                              <label className="block text-[11px] font-medium text-[var(--vk-muted)] mb-1">
                                {t(`order.fields.${fieldKey}`)}
                              </label>
                              <input
                                type="number"
                                step="0.25"
                                value={measValues[fieldKey]}
                                onChange={(e) =>
                                  setMeasValues((prev: typeof measValues) => ({
                                    ...prev,
                                    [fieldKey]: e.target.value,
                                  }))
                                }
                                className="w-full px-3 py-2 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md text-sm text-[var(--vk-ink)] font-mono tabular-nums focus:outline-none focus:border-[var(--vk-gold)]"
                              />
                            </div>
                          ))}
                        </div>

                        <div className="pt-1 flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-2 text-xs text-[var(--vk-ink)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={saveNewProfile}
                              onChange={(e) => setSaveNewProfile(e.target.checked)}
                              className="accent-[var(--vk-primary)]"
                            />
                            {t('order.saveProfileCheckbox')}
                          </label>
                          {saveNewProfile && (
                            <input
                              type="text"
                              value={profileLabel}
                              onChange={(e) => setProfileLabel(e.target.value)}
                              placeholder={t('order.profileLabelPlaceholder')}
                              className="px-3 py-1.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded text-xs text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* STEP 4: PICKUP, ADDRESS & DELIVERY SCHEDULE */}
                {step === 4 && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)] mb-2">
                        {t('order.step4Heading')}
                      </h2>
                      <p className="text-xs text-[var(--vk-muted)]">{displayAtelierName}</p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => setPickupMode('pickup')}
                        className={`p-5 rounded-lg border text-left cursor-pointer transition-colors ${
                          pickupMode === 'pickup'
                            ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)]'
                            : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                        }`}
                      >
                        <Truck className="w-5 h-5 text-[var(--vk-gold)] mb-2" />
                        <div className="flex items-center justify-between">
                          <p className="font-medium text-sm text-[var(--vk-ink)]">{t('order.doorstepPickup')}</p>
                          <span className="text-xs font-semibold text-[var(--vk-gold)] tabular-nums">
                            ₹{publicConfig.pickupFee}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--vk-muted)] mt-1">{t('order.pickupDesc')}</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPickupMode('dropoff')}
                        className={`p-5 rounded-lg border text-left cursor-pointer transition-colors ${
                          pickupMode === 'dropoff'
                            ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)]'
                            : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                        }`}
                      >
                        <Store className="w-5 h-5 text-[var(--vk-gold)] mb-2" />
                        <div className="flex items-center justify-between">
                          <p className="font-medium text-sm text-[var(--vk-ink)]">{t('order.boutiqueDropoff')}</p>
                          <span className="text-xs font-semibold text-[var(--vk-emerald)]">{t('common.free')}</span>
                        </div>
                        <p className="text-xs text-[var(--vk-muted)] mt-1">
                          {t('order.dropoffDesc')} ({displayAtelierLocation})
                        </p>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[var(--vk-ink)] mb-2">
                        {t('order.timeSlotLabel')}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {['11:00 AM – 2:00 PM', '2:00 PM – 5:00 PM', '5:00 PM – 8:00 PM'].map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setPickupSlot(slot)}
                            className={`py-2.5 px-3 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                              pickupSlot === slot
                                ? 'bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                                : 'bg-[var(--vk-bg)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                            }`}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Delivery Address + Live GPS Autofill */}
                    <div className="pt-4 border-t border-[var(--vk-border)] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-medium text-[var(--vk-ink)]">
                          {savedAddresses.length > 0 ? t('order.savedAddressesLabel') : t('order.deliverySummary')}
                        </p>
                        <button
                          type="button"
                          onClick={handleUseLiveGpsAddress}
                          disabled={detectingLocation}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--vk-border)] bg-[var(--vk-beige)] text-[11px] font-medium text-[var(--vk-ink)] hover:border-[var(--vk-gold)] cursor-pointer disabled:opacity-60"
                        >
                          {detectingLocation ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--vk-gold)]" />
                          ) : (
                            <LocateFixed className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          )}
                          <span>{t('order.useGpsAddressBtn', 'Autofill via Live GPS')}</span>
                        </button>
                      </div>

                      {savedAddresses.length > 0 && (
                        <div className="space-y-2.5">
                          {savedAddresses.map((addr) => (
                            <button
                              key={addr.id}
                              type="button"
                              onClick={() => setSelectedAddressId(addr.id)}
                              className={`w-full text-left p-4 rounded-lg border cursor-pointer transition-colors ${
                                selectedAddressId === addr.id
                                  ? 'bg-[var(--vk-beige)] border-[var(--vk-gold)]'
                                  : 'bg-[var(--vk-bg)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                              }`}
                            >
                              <p className="text-xs font-semibold text-[var(--vk-ink)]">
                                {addr.label} — {addr.full_name}
                              </p>
                              <p className="text-xs text-[var(--vk-muted)] mt-0.5 tabular-nums">
                                {addr.line1}, {addr.city} {addr.pincode} · {addr.phone}
                              </p>
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setSelectedAddressId(null)}
                            className="text-xs font-medium text-[var(--vk-gold)] hover:underline cursor-pointer"
                          >
                            {t('order.useNewAddressBtn')}
                          </button>
                        </div>
                      )}

                      {!selectedAddressId && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <input
                            type="text"
                            placeholder={t('order.addrName')}
                            value={newAddr.full_name}
                            onChange={(e) => setNewAddr((p: typeof newAddr) => ({ ...p, full_name: e.target.value }))}
                            className="px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                          />
                          <input
                            type="tel"
                            placeholder={t('order.addrPhone')}
                            value={newAddr.phone}
                            onChange={(e) => setNewAddr((p: typeof newAddr) => ({ ...p, phone: e.target.value }))}
                            className="px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                          />
                          <input
                            type="text"
                            placeholder={t('order.addrLine1')}
                            value={newAddr.line1}
                            onChange={(e) => setNewAddr((p: typeof newAddr) => ({ ...p, line1: e.target.value }))}
                            className="sm:col-span-2 px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                          />
                          <IndiaCityCombobox
                            value={newAddr.city}
                            onSelect={(nextCity, cityMeta) =>
                              setNewAddr((p: typeof newAddr) => ({
                                ...p,
                                city: nextCity,
                                state: cityMeta?.state || p.state,
                              }))
                            }
                            ariaLabel={t('order.addrCity')}
                          />
                          <input
                            type="text"
                            placeholder={t('order.addrPincode')}
                            value={newAddr.pincode}
                            onChange={(e) => setNewAddr((p: typeof newAddr) => ({ ...p, pincode: e.target.value }))}
                            className="px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md text-sm text-[var(--vk-ink)] font-mono focus:outline-none focus:border-[var(--vk-gold)]"
                          />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-[var(--vk-border)]">
                      <div>
                        <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--vk-ink)] mb-2">
                          <Calendar className="w-3.5 h-3.5 text-[var(--vk-gold)]" />
                          {t('order.deliveryDateLabel')}
                        </label>
                        <input
                          type="date"
                          value={preferredDate}
                          min={new Date().toISOString().slice(0, 10)}
                          onChange={(e) => setPreferredDate(e.target.value)}
                          className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                        />
                      </div>

                      <div className="flex items-end">
                        <label className="w-full p-3.5 rounded-md border border-[var(--vk-border)] bg-[var(--vk-bg)] flex items-center justify-between cursor-pointer">
                          <div>
                            <p className="text-xs font-medium text-[var(--vk-ink)]">{t('order.expressPriority')}</p>
                            <p className="text-[11px] text-[var(--vk-muted)]">{t('order.expressDesc')}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--vk-gold)] tabular-nums">
                              +₹{publicConfig.expressFee}
                            </span>
                            <input
                              type="checkbox"
                              checked={express}
                              onChange={(e) => setExpress(e.target.checked)}
                              className="accent-[var(--vk-primary)]"
                            />
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 5: REVIEW ESTIMATE & CONFIRM PAYMENT */}
                {step === 5 && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="font-serif text-2xl font-medium text-[var(--vk-ink)] mb-2">
                        {t('order.step5Heading')}
                      </h2>
                      <p className="text-xs text-[var(--vk-muted)]">{t('order.reviewSubtitle')}</p>
                    </div>

                    <div className="divide-y divide-[var(--vk-border)] border border-[var(--vk-border)] rounded-lg bg-[var(--vk-bg)] text-sm">
                      <div className="p-4 flex justify-between items-center gap-4">
                        <div>
                          <p className="text-xs text-[var(--vk-muted)]">{t('order.atelierCategorySummary')}</p>
                          <p className="font-medium text-[var(--vk-ink)]">
                            {displayAtelierName} · {translateCategory(garmentCategory, t)} (
                            {isConciergeOrder
                              ? t('explore.liveShopBadge')
                              : activeService?.title || t('order.noServicesOption')}
                            )
                          </p>
                          {garmentCategory === 'Own Fabric' && (
                            <p className="text-xs text-[var(--vk-gold)] mt-0.5">
                              {ownFabricType} · {ownFabricMeters}
                            </p>
                          )}
                        </div>
                        <button type="button" onClick={() => setStep(1)} className="text-xs text-[var(--vk-gold)] hover:underline cursor-pointer">
                          {t('order.editBtn')}
                        </button>
                      </div>

                      <div className="p-4 flex justify-between items-center gap-4">
                        <div>
                          <p className="text-xs text-[var(--vk-muted)]">{t('order.fitMeasSummary')}</p>
                          <p className="font-medium text-[var(--vk-ink)] tabular-nums">
                            {measurementMode === 'home_visit'
                              ? t('order.homeVisitMeas')
                              : `${t('order.manualMeas')} (${measValues.chest || '—'}" · ${measValues.waist || '—'}")`}
                          </p>
                        </div>
                        <button type="button" onClick={() => setStep(3)} className="text-xs text-[var(--vk-gold)] hover:underline cursor-pointer">
                          {t('order.editBtn')}
                        </button>
                      </div>

                      <div className="p-4 flex justify-between items-center gap-4">
                        <div>
                          <p className="text-xs text-[var(--vk-muted)]">{t('order.logisticsSummary')}</p>
                          <p className="font-medium text-[var(--vk-ink)] tabular-nums">
                            {pickupMode === 'pickup' ? `${t('order.doorstepPickup')} (${pickupSlot})` : `${t('order.boutiqueDropoff')} (${pickupSlot})`} · {preferredDate} {express ? `· ${t('order.expressPriority')}` : ''}
                          </p>
                        </div>
                        <button type="button" onClick={() => setStep(4)} className="text-xs text-[var(--vk-gold)] hover:underline cursor-pointer">
                          {t('order.editBtn')}
                        </button>
                      </div>

                      {designNotes && (
                        <div className="p-4 flex justify-between items-start gap-4">
                          <div>
                            <p className="text-xs text-[var(--vk-muted)] mb-1">{t('order.stylingNotesLabel')}</p>
                            <p className="text-xs text-[var(--vk-ink)] whitespace-pre-line">{designNotes}</p>
                          </div>
                          <button type="button" onClick={() => setStep(2)} className="text-xs text-[var(--vk-gold)] hover:underline cursor-pointer shrink-0">
                            {t('order.editBtn')}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 space-y-4">
                      <p className="text-xs text-[var(--vk-muted)]">{t('order.paymentInstructions')}</p>

                      {!publicConfig.onlinePaymentsEnabled && (
                        <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200">
                          {t('order.razorpayNotConfigured')}
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        {(['Razorpay', 'UPI', 'Card', 'NetBanking', 'COD'] as const).map((m) => {
                          const onlineDisabled = m !== 'COD' && !publicConfig.onlinePaymentsEnabled;
                          return (
                            <button
                              key={m}
                              type="button"
                              disabled={onlineDisabled}
                              onClick={() => setPaymentMethod(m)}
                              className={`py-3 px-3 rounded-md border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                                onlineDisabled
                                  ? 'opacity-45 cursor-not-allowed bg-[var(--vk-bg)] text-[var(--vk-muted)] border-[var(--vk-border)]'
                                  : paymentMethod === m
                                  ? 'cursor-pointer bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] border-[var(--vk-primary)]'
                                  : 'cursor-pointer bg-[var(--vk-bg)] text-[var(--vk-ink)] border-[var(--vk-border)] hover:border-[var(--vk-gold)]'
                              }`}
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>{m === 'COD' ? t('order.codLabel') : m}</span>
                            </button>
                          );
                        })}
                      </div>

                      {paymentMethod === 'UPI' && (
                        <div>
                          <label className="block text-xs font-medium text-[var(--vk-ink)] mb-1.5">
                            {t('order.upiOptionalLabel')}
                          </label>
                          <input
                            type="text"
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder={t('order.upiPlaceholder')}
                            className="w-full px-4 py-2.5 bg-[var(--vk-bg)] border border-[var(--vk-border)] rounded-md text-sm text-[var(--vk-ink)] focus:outline-none focus:border-[var(--vk-gold)]"
                          />
                        </div>
                      )}

                      {paymentMethod !== 'COD' && (
                        <div className="p-4 rounded-lg bg-[var(--vk-bg)] border border-[var(--vk-border)] flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--vk-emerald)]">
                            <ShieldCheck className="w-4 h-4 text-[var(--vk-emerald)]" />
                            {t('order.verifiedCheckout')}
                          </span>
                          <span className="font-mono text-[var(--vk-ink)] tabular-nums">₹{totalAmount} INR</span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handlePlaceOrder}
                        className="w-full py-4 bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-sm font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {submitting
                          ? paymentStage === 'creating_order'
                            ? t('order.processingCreating')
                            : paymentStage === 'awaiting_checkout'
                            ? t('order.openingCheckout')
                            : paymentStage === 'verifying'
                            ? t('order.processingVerifying')
                            : t('order.processingConfirming')
                          : paymentMethod === 'COD'
                          ? t('order.codBtn', { amount: totalAmount })
                          : t('order.payBtn', { amount: totalAmount })}
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Step Footer Controls */}
            <div className="mt-8 sm:mt-10 pt-6 border-t border-[var(--vk-border)] flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium text-[var(--vk-muted)] hover:text-[var(--vk-ink)] disabled:opacity-30 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> {t('order.previousStep')}
              </button>

              {step < 5 && (
                <button
                  type="button"
                  onClick={validateAndNext}
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] bg-[var(--vk-primary)] text-[var(--vk-btn-fg)] text-xs font-medium rounded-md hover:bg-[var(--vk-primary-hover)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('order.continueBtn')} <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Right: Live Price & Summary Sidebar */}
          <aside className="lg:col-span-4 bg-[var(--vk-beige)] border border-[var(--vk-border)] rounded-xl p-7 space-y-6 lg:sticky lg:top-24">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-[var(--vk-gold)] mb-1">
                {t('order.liveBreakdown')}
              </p>
              <h3 className="font-serif text-2xl font-medium text-[var(--vk-ink)]">
                {displayAtelierName}
              </h3>
              <p className="text-xs text-[var(--vk-muted)] mt-0.5">
                {translateCategory(garmentCategory, t)} {displayAtelierLocation ? `· ${displayAtelierLocation}` : ''}
              </p>
            </div>

            <div className="space-y-3 text-xs pt-4 border-t border-[var(--vk-border)]">
              <div className="flex justify-between">
                <span className="text-[var(--vk-muted)]">{t('order.tailoringFee')}</span>
                <span className="font-medium text-[var(--vk-ink)] tabular-nums">₹{basePrice}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--vk-muted)]">
                  {pickupMode === 'pickup' ? t('order.pickupFeeLabel') : t('order.dropoffFreeLabel')}
                </span>
                <span className="font-medium text-[var(--vk-ink)] tabular-nums">
                  {pickupFee > 0 ? `₹${pickupFee}` : t('common.free')}
                </span>
              </div>
              {express && (
                <div className="flex justify-between">
                  <span className="text-[var(--vk-muted)]">{t('order.expressPriority')}</span>
                  <span className="font-medium text-[var(--vk-ink)] tabular-nums">₹{expressFee}</span>
                </div>
              )}
              <div className="pt-3 border-t border-[var(--vk-border)] flex justify-between text-sm font-semibold text-[var(--vk-ink)]">
                <span>{t('order.totalPayable')}</span>
                <span className="tabular-nums text-[var(--vk-gold)]">₹{totalAmount}</span>
              </div>
            </div>

            <p className="text-[11px] text-[var(--vk-muted)] leading-relaxed">
              {t('order.warrantyNote')}
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
