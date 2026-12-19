import { INDIA_CITIES_RAW, INDIA_STATES_RAW } from './indiaCitiesData';

export interface IndiaStateMeta {
  code: string;
  name: string;
  lat: number;
  lng: number;
  cityCount: number;
}

export interface IndiaCityMeta {
  name: string;
  state: string;
  stateCode: string;
  lat: number;
  lng: number;
  isMajorHub: boolean;
}

export const MAJOR_HUB_NAMES: readonly string[] = [
  'Mumbai',
  'Delhi',
  'Bengaluru',
  'Hyderabad',
  'Chennai',
  'Kolkata',
  'Pune',
  'Jaipur',
  'Ahmedabad',
  'Surat',
  'Lucknow',
  'Varanasi',
  'Kochi',
  'Chandigarh',
  'Guwahati',
  'Bhubaneswar',
  'Indore',
  'Mysuru',
  'Mangaluru',
  'Hubballi',
  'Belagavi',
  'Coimbatore',
  'Madurai',
  'Visakhapatnam',
  'Vijayawada',
  'Thiruvananthapuram',
  'Kozhikode',
  'Nagpur',
  'Nashik',
  'Vadodara',
  'Rajkot',
  'Udaipur',
  'Jodhpur',
  'Kanpur',
  'Agra',
  'Amritsar',
  'Ludhiana',
  'Patna',
  'Ranchi',
  'Raipur',
  'Bhopal',
  'Dehradun',
  'Shimla',
  'Srinagar',
  'Jammu',
  'Panaji',
  'Puducherry',
  'Shillong',
  'Imphal',
  'Agartala',
  'Aizawl',
  'Kohima',
  'Itanagar',
  'Gangtok',
  'Port Blair',
  'Leh',
  'Kavaratti',
  'Noida',
  'Gurugram',
];

const CITY_NAME_ALIASES: Record<string, string> = {
  bangalore: 'Bengaluru',
  'bangalore urban': 'Bengaluru',
  mysore: 'Mysuru',
  mangalore: 'Mangaluru',
  hubli: 'Hubballi',
  belgaum: 'Belagavi',
  cochin: 'Kochi',
  ernakulam: 'Kochi',
  trivandrum: 'Thiruvananthapuram',
  calicut: 'Kozhikode',
  bombay: 'Mumbai',
  poona: 'Pune',
  madras: 'Chennai',
  calcutta: 'Kolkata',
  banaras: 'Varanasi',
  benares: 'Varanasi',
  'new delhi': 'Delhi',
  gurgaon: 'Gurugram',
  pondicherry: 'Puducherry',
  baroda: 'Vadodara',
  alleppey: 'Alappuzha',
  cawnpore: 'Kanpur',
  panjim: 'Panaji',
  trichy: 'Tiruchirappalli',
  vizag: 'Visakhapatnam',
  gauhati: 'Guwahati',
};

const STATE_NAME_ALIASES: Record<string, string> = {
  'delhi ncr': 'Delhi',
  'nct of delhi': 'Delhi',
  'punjab & chandigarh': 'Chandigarh',
  orissa: 'Odisha',
  uttaranchal: 'Uttarakhand',
  pondicherry: 'Puducherry',
};

const MAJOR_HUB_SET = new Set(MAJOR_HUB_NAMES.map((n) => n.toLowerCase()));

const STATE_BY_CODE = new Map<string, { code: string; name: string; lat: number; lng: number }>();
INDIA_STATES_RAW.forEach((s) => {
  STATE_BY_CODE.set(s.code, s);
});

export const ALL_INDIA_CITIES: readonly IndiaCityMeta[] = INDIA_CITIES_RAW.map(
  ([name, stateCode, lat, lng]) => {
    const stateObj = STATE_BY_CODE.get(stateCode);
    const state = stateObj?.name || stateCode;
    return {
      name,
      state,
      stateCode,
      lat,
      lng,
      isMajorHub: MAJOR_HUB_SET.has(name.toLowerCase()),
    };
  }
);

const STATE_COUNT_MAP = new Map<string, number>();
export const INDIA_STATE_CITIES_MAP: Record<string, string[]> = {};
INDIA_STATES_RAW.forEach((s) => {
  INDIA_STATE_CITIES_MAP[s.name] = [];
  STATE_COUNT_MAP.set(s.name, 0);
});

export const CITY_TO_STATE_MAP: Record<string, string> = {};
const CITY_BY_LOWER_NAME = new Map<string, IndiaCityMeta[]>();

ALL_INDIA_CITIES.forEach((city) => {
  if (!INDIA_STATE_CITIES_MAP[city.state]) {
    INDIA_STATE_CITIES_MAP[city.state] = [];
  }
  INDIA_STATE_CITIES_MAP[city.state].push(city.name);
  STATE_COUNT_MAP.set(city.state, (STATE_COUNT_MAP.get(city.state) || 0) + 1);
  if (!CITY_TO_STATE_MAP[city.name]) {
    CITY_TO_STATE_MAP[city.name] = city.state;
  }
  const key = city.name.toLowerCase();
  const bucket = CITY_BY_LOWER_NAME.get(key) || [];
  bucket.push(city);
  CITY_BY_LOWER_NAME.set(key, bucket);
});

// Guarantee Kannada-state / South / North spelling aliases resolve immediately too
Object.entries(CITY_NAME_ALIASES).forEach(([aliasKey, targetName]) => {
  const targetMatches = CITY_BY_LOWER_NAME.get(targetName.toLowerCase());
  if (targetMatches && targetMatches.length > 0 && !CITY_BY_LOWER_NAME.has(aliasKey)) {
    CITY_BY_LOWER_NAME.set(aliasKey, targetMatches);
    if (!CITY_TO_STATE_MAP[aliasKey]) {
      CITY_TO_STATE_MAP[aliasKey] = targetMatches[0].state;
    }
  }
});

export const INDIA_STATES_META: readonly IndiaStateMeta[] = [...INDIA_STATES_RAW]
  .map((s) => ({
    code: s.code,
    name: s.name,
    lat: s.lat,
    lng: s.lng,
    cityCount: STATE_COUNT_MAP.get(s.name) || 0,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const MAJOR_INDIA_HUB_LOCATIONS: readonly IndiaCityMeta[] = MAJOR_HUB_NAMES.map((hubName) => {
  const found = findIndiaCity(hubName);
  return found;
}).filter((x): x is IndiaCityMeta => x !== null);

export function normalizeIndiaStateName(stateName?: string | null): string {
  if (!stateName) return '';
  const trimmed = stateName.trim();
  if (!trimmed || trimmed === 'All') return trimmed;
  const alias = STATE_NAME_ALIASES[trimmed.toLowerCase()];
  if (alias) return alias;
  const exact = INDIA_STATES_META.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
  return exact ? exact.name : trimmed;
}

export function getStateMatchAliases(stateName?: string | null): string[] {
  const norm = normalizeIndiaStateName(stateName);
  if (!norm || norm === 'All') return [];
  const lower = norm.toLowerCase();
  const aliases = new Set<string>([lower]);
  if (lower === 'delhi') aliases.add('delhi ncr');
  if (lower === 'chandigarh' || lower === 'punjab') aliases.add('punjab & chandigarh');
  if (lower === 'odisha') aliases.add('orissa');
  if (lower === 'puducherry') aliases.add('pondicherry');
  return Array.from(aliases);
}

export function findIndiaCity(cityName?: string | null, stateHint?: string | null): IndiaCityMeta | null {
  if (!cityName) return null;
  const trimmed = cityName.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return null;

  const normalizedHint = normalizeIndiaStateName(stateHint);
  const lower = trimmed.toLowerCase();
  const canonicalLower = (CITY_NAME_ALIASES[lower] || trimmed).toLowerCase();

  const candidates = CITY_BY_LOWER_NAME.get(canonicalLower) || CITY_BY_LOWER_NAME.get(lower);
  if (candidates && candidates.length > 0) {
    if (normalizedHint && normalizedHint !== 'All') {
      const hintMatch = candidates.find(
        (c) => c.state.toLowerCase() === normalizedHint.toLowerCase()
      );
      if (hintMatch) return hintMatch;
    }
    return candidates[0];
  }

  // Fallback partial prefix check (helpful for "Bangalore South" or compound strings)
  const firstWord = canonicalLower.split(/[\s,]+/)[0];
  if (firstWord && firstWord.length >= 3) {
    const partialAlias = CITY_NAME_ALIASES[firstWord] || firstWord;
    const partialMatches = CITY_BY_LOWER_NAME.get(partialAlias.toLowerCase());
    if (partialMatches && partialMatches.length > 0) {
      if (normalizedHint && normalizedHint !== 'All') {
        const hintMatch = partialMatches.find(
          (c) => c.state.toLowerCase() === normalizedHint.toLowerCase()
        );
        if (hintMatch) return hintMatch;
      }
      return partialMatches[0];
    }
  }

  return null;
}

export function getCityCoordinates(
  cityName?: string | null,
  stateHint?: string | null
): { lat: number; lng: number } | null {
  const city = findIndiaCity(cityName, stateHint);
  if (city) return { lat: city.lat, lng: city.lng };

  const normalizedState = normalizeIndiaStateName(stateHint || cityName);
  if (normalizedState && normalizedState !== 'All') {
    const stateObj = INDIA_STATES_META.find(
      (s) => s.name.toLowerCase() === normalizedState.toLowerCase()
    );
    if (stateObj) return { lat: stateObj.lat, lng: stateObj.lng };
  }
  return null;
}

export function searchIndiaCities(
  query: string,
  stateFilter?: string | null,
  limit = 60
): IndiaCityMeta[] {
  const normState = normalizeIndiaStateName(stateFilter);
  const hasState = Boolean(normState && normState !== 'All');
  const qRaw = query.trim().toLowerCase();
  const qAlias = (CITY_NAME_ALIASES[qRaw] || qRaw).toLowerCase();

  const pool = hasState
    ? ALL_INDIA_CITIES.filter((c) => c.state.toLowerCase() === normState.toLowerCase())
    : ALL_INDIA_CITIES;

  if (!qRaw) {
    const hubs = pool.filter((c) => c.isMajorHub);
    const rest = pool.filter((c) => !c.isMajorHub);
    return [...hubs, ...rest].slice(0, limit);
  }

  const exactMatches: IndiaCityMeta[] = [];
  const prefixHubs: IndiaCityMeta[] = [];
  const prefixOther: IndiaCityMeta[] = [];
  const containsMatches: IndiaCityMeta[] = [];

  for (const c of pool) {
    const cName = c.name.toLowerCase();
    const cState = c.state.toLowerCase();
    if (cName === qRaw || cName === qAlias) {
      exactMatches.push(c);
    } else if (cName.startsWith(qRaw) || (qAlias !== qRaw && cName.startsWith(qAlias))) {
      if (c.isMajorHub) prefixHubs.push(c);
      else prefixOther.push(c);
    } else if (
      cName.includes(qRaw) ||
      (qAlias !== qRaw && cName.includes(qAlias)) ||
      cState.includes(qRaw)
    ) {
      containsMatches.push(c);
    }
  }

  return [...exactMatches, ...prefixHubs, ...prefixOther, ...containsMatches].slice(0, limit);
}
