import type { ClubTemplate } from './types';

/**
 * Fictional korfball clubs across tiers 1–5, built from Dutch, Flemish, English
 * and German naming traditions. The first 20 templates form the default two
 * divisions (10 per division). The rest form the extended pool: 14 original
 * Dutch/Flemish clubs plus 28 newer clubs for future divisions, cup brackets
 * and custom league draws.
 */
export const CLUB_TEMPLATES: readonly ClubTemplate[] = [
  // --- Tier 5 (Title Contenders) ---
  {
    name: 'KV Noorderlicht',
    tier: 5,
    culture: 'dutch',
    identity: { city: 'Zwolle', arena: 'Noorderhal', code: 'NRD', primaryColor: '#0ea5e9', secondaryColor: '#f8fafc', founded: 1931 },
  },
  {
    name: 'SK Scheldekracht',
    tier: 5,
    culture: 'flemish',
    identity: { city: 'Antwerpen', arena: 'Schelde Arena', code: 'SCH', primaryColor: '#e11d48', secondaryColor: '#fef2f2', founded: 1928 },
  },
  // --- Tier 4 (Playoff Challengers) ---
  {
    name: 'VV IJsselstroom',
    tier: 4,
    culture: 'dutch',
    identity: { city: 'Deventer', arena: 'De Stroomhal', code: 'IJS', primaryColor: '#16a34a', secondaryColor: '#f0fdf4', founded: 1946 },
  },
  {
    name: 'DKC Veluwe',
    tier: 4,
    culture: 'dutch',
    identity: { city: 'Ede', arena: 'Boszichthal', code: 'VEL', primaryColor: '#d97706', secondaryColor: '#1f2937', founded: 1952 },
  },
  // --- Tier 3 (Mid-Table Established) ---
  {
    name: 'KV Maasland',
    tier: 3,
    culture: 'dutch',
    identity: { city: 'Maastricht', arena: 'Maashal Zuid', code: 'MAA', primaryColor: '#7c3aed', secondaryColor: '#f5f3ff', founded: 1958 },
  },
  {
    name: 'KV Gentse Torens',
    tier: 3,
    culture: 'flemish',
    identity: { city: 'Gent', arena: 'Torensporthal', code: 'GNT', primaryColor: '#2563eb', secondaryColor: '#facc15', founded: 1939 },
  },
  {
    name: 'OVV Amstelzicht',
    tier: 3,
    culture: 'dutch',
    identity: { city: 'Amstelveen', arena: 'AmstelDome', code: 'AMS', primaryColor: '#dc2626', secondaryColor: '#ffffff', founded: 1924 },
  },
  // --- Tier 2 (Outsiders) ---
  {
    name: 'HKV De Polder',
    tier: 2,
    culture: 'dutch',
    identity: { city: 'Almere', arena: 'Polderkwartier', code: 'PLD', primaryColor: '#059669', secondaryColor: '#ecfdf5', founded: 1979 },
  },
  {
    name: 'SK Kempenland',
    tier: 2,
    culture: 'flemish',
    identity: { city: 'Turnhout', arena: 'Kempense Hal', code: 'KMP', primaryColor: '#0891b2', secondaryColor: '#0f172a', founded: 1964 },
  },
  // --- Tier 1 (Newly Promoted / Underdogs) ---
  {
    name: 'KV Duinstorm',
    tier: 1,
    culture: 'dutch',
    identity: { city: 'Alkmaar', arena: 'Duinsporthal', code: 'DUI', primaryColor: '#f97316', secondaryColor: '#0f172a', founded: 1969 },
  },

  // --- Extended Pool (14 original clubs for Division 2 / Cup / Custom Leagues) ---
  {
    name: 'CKV Domstad',
    tier: 4,
    culture: 'dutch',
    identity: { city: 'Utrecht', arena: 'Singelhal', code: 'DOM', primaryColor: '#b91c1c', secondaryColor: '#fef3c7', founded: 1926 },
  },
  {
    name: 'KV Havenkwartier',
    tier: 4,
    culture: 'dutch',
    identity: { city: 'Rotterdam', arena: 'Maashavenhal', code: 'HAV', primaryColor: '#15803d', secondaryColor: '#ffffff', founded: 1933 },
  },
  {
    name: 'SK Dijlestroom',
    tier: 3,
    culture: 'flemish',
    identity: { city: 'Leuven', arena: 'Dijle Arena', code: 'DIJ', primaryColor: '#1d4ed8', secondaryColor: '#e0f2fe', founded: 1948 },
  },
  {
    name: 'KV Friese Vlag',
    tier: 3,
    culture: 'dutch',
    identity: { city: 'Leeuwarden', arena: 'Elfstedenhal', code: 'FRV', primaryColor: '#0284c7', secondaryColor: '#f43f5e', founded: 1937 },
  },
  {
    name: 'HKV Hofstad',
    tier: 3,
    culture: 'dutch',
    identity: { city: 'Den Haag', arena: 'Zuiderparkhal', code: 'HOF', primaryColor: '#eab308', secondaryColor: '#166534', founded: 1929 },
  },
  {
    name: 'VV Brabantia',
    tier: 3,
    culture: 'dutch',
    identity: { city: 'Tilburg', arena: 'Reeshofhal', code: 'BRB', primaryColor: '#be123c', secondaryColor: '#ffffff', founded: 1955 },
  },
  {
    name: 'SK Brugse Gracht',
    tier: 2,
    culture: 'flemish',
    identity: { city: 'Brugge', arena: 'Belforthal', code: 'BRG', primaryColor: '#0f172a', secondaryColor: '#38bdf8', founded: 1961 },
  },
  {
    name: 'CKV Rijnland',
    tier: 2,
    culture: 'dutch',
    identity: { city: 'Leiden', arena: 'Rijnhal Noord', code: 'RIJ', primaryColor: '#dc2626', secondaryColor: '#1e293b', founded: 1944 },
  },
  {
    name: 'KV Noorderkwartier',
    tier: 2,
    culture: 'dutch',
    identity: { city: 'Groningen', arena: 'Martini Sporthal', code: 'NKW', primaryColor: '#22c55e', secondaryColor: '#0f172a', founded: 1951 },
  },
  {
    name: 'VV Twentse Valk',
    tier: 2,
    culture: 'dutch',
    identity: { city: 'Enschede', arena: 'Valkenhal', code: 'TWN', primaryColor: '#ea580c', secondaryColor: '#fafafa', founded: 1963 },
  },
  {
    name: 'SK Vlaamse Leeuw',
    tier: 2,
    culture: 'flemish',
    identity: { city: 'Mechelen', arena: 'Korenmarkthal', code: 'VLL', primaryColor: '#f59e0b', secondaryColor: '#111827', founded: 1957 },
  },
  {
    name: 'HKV Zeeuwse Dijk',
    tier: 1,
    culture: 'dutch',
    identity: { city: 'Middelburg', arena: 'Dijksporthal', code: 'ZWD', primaryColor: '#0d9488', secondaryColor: '#f0fdfa', founded: 1967 },
  },
  {
    name: 'KV Betuwe Groen',
    tier: 1,
    culture: 'dutch',
    identity: { city: 'Tiel', arena: 'Blossomhal', code: 'BTW', primaryColor: '#65a30d', secondaryColor: '#1e293b', founded: 1974 },
  },
  {
    name: 'CKV Haspengouw',
    tier: 1,
    culture: 'flemish',
    identity: { city: 'Hasselt', arena: 'Boomgaardhal', code: 'HSP', primaryColor: '#9333ea', secondaryColor: '#fef9c3', founded: 1971 },
  },

  // --- Expansion Pool (Dutch) ---
  {
    name: 'KV Zaanstreek',
    tier: 2,
    culture: 'dutch',
    identity: { city: 'Zaandam', arena: 'Zaanhal', code: 'ZAA', primaryColor: '#0b6e4f', secondaryColor: '#f4f1de', founded: 1950 },
  },
  {
    name: 'VV Drentse Heide',
    tier: 1,
    culture: 'dutch',
    identity: { city: 'Assen', arena: 'Heidehal', code: 'DRE', primaryColor: '#7c2d12', secondaryColor: '#fef3c7', founded: 1972 },
  },

  // --- Expansion Pool (Flemish) ---
  {
    name: 'SK Meetjesland',
    tier: 3,
    culture: 'flemish',
    identity: { city: 'Eeklo', arena: 'Meetjeshal', code: 'MEE', primaryColor: '#1e40af', secondaryColor: '#fde68a', founded: 1945 },
  },
  {
    name: 'KV Leiestad',
    tier: 2,
    culture: 'flemish',
    identity: { city: 'Kortrijk', arena: 'Leiehal', code: 'LEI', primaryColor: '#0f766e', secondaryColor: '#ccfbf1', founded: 1959 },
  },

  // --- Expansion Pool (English) ---
  {
    name: 'TKC Thames Valley',
    tier: 4,
    culture: 'english',
    identity: { city: 'London', arena: 'Docklands Hall', code: 'THA', primaryColor: '#1d4ed8', secondaryColor: '#f8fafc', founded: 1925 },
  },
  {
    name: 'MKC Northern Stars',
    tier: 3,
    culture: 'english',
    identity: { city: 'Manchester', arena: 'Pennine Arena', code: 'NST', primaryColor: '#111827', secondaryColor: '#facc15', founded: 1947 },
  },
  {
    name: 'BKC Bristol Harriers',
    tier: 2,
    culture: 'english',
    identity: { city: 'Bristol', arena: 'Avon Arena', code: 'BRS', primaryColor: '#b91c1c', secondaryColor: '#ffffff', founded: 1953 },
  },
  {
    name: 'EKC East London',
    tier: 1,
    culture: 'english',
    identity: { city: 'London', arena: 'Eastside Hall', code: 'ELN', primaryColor: '#16a34a', secondaryColor: '#0f172a', founded: 1975 },
  },

  // --- Expansion Pool (German) ---
  {
    name: 'TSV Rheinblick',
    tier: 4,
    culture: 'german',
    identity: { city: 'Köln', arena: 'Rheinsporthalle', code: 'RHB', primaryColor: '#dc2626', secondaryColor: '#fef2f2', founded: 1927 },
  },
  {
    name: 'KTV Berliner Korb',
    tier: 5,
    culture: 'german',
    identity: { city: 'Berlin', arena: 'Spreehalle', code: 'BKB', primaryColor: '#1e293b', secondaryColor: '#f59e0b', founded: 1930 },
  },
  {
    name: 'SSV Isar München',
    tier: 3,
    culture: 'german',
    identity: { city: 'München', arena: 'Isarhalle', code: 'ISM', primaryColor: '#0ea5e9', secondaryColor: '#ffffff', founded: 1949 },
  },
  {
    name: 'HCV Hanse',
    tier: 2,
    culture: 'german',
    identity: { city: 'Hamburg', arena: 'Elbarena', code: 'HAN', primaryColor: '#991b1b', secondaryColor: '#fef9c3', founded: 1962 },
  },

  // --- Expansion Pool (Dutch, second wave) ---
  {
    name: 'KV Veluwezoom',
    tier: 3,
    culture: 'dutch',
    identity: { city: 'Arnhem', arena: 'Gelrehal', code: 'VZM', primaryColor: '#166534', secondaryColor: '#fefce8', founded: 1936 },
  },
  {
    name: 'VV Kennemerland',
    tier: 4,
    culture: 'dutch',
    identity: { city: 'Haarlem', arena: 'Kennemerhal', code: 'KEN', primaryColor: '#1e3a8a', secondaryColor: '#f8fafc', founded: 1922 },
  },
  {
    name: 'SK Waterland',
    tier: 1,
    culture: 'dutch',
    identity: { city: 'Purmerend', arena: 'Waterlandhal', code: 'WLD', primaryColor: '#0891b2', secondaryColor: '#ecfeff', founded: 1978 },
  },
  {
    name: 'KV Achterhoek',
    tier: 2,
    culture: 'dutch',
    identity: { city: 'Doetinchem', arena: 'Graafschaphal', code: 'ACH', primaryColor: '#b45309', secondaryColor: '#fffbeb', founded: 1960 },
  },

  // --- Expansion Pool (Flemish, second wave) ---
  {
    name: 'SK Westhoek',
    tier: 2,
    culture: 'flemish',
    identity: { city: 'Ieper', arena: 'Westhoekhal', code: 'WST', primaryColor: '#7f1d1d', secondaryColor: '#fef2f2', founded: 1954 },
  },
  {
    name: 'KV Scheldemond',
    tier: 3,
    culture: 'flemish',
    identity: { city: 'Dendermonde', arena: 'Scheldehal Zuid', code: 'SDM', primaryColor: '#0e7490', secondaryColor: '#cffafe', founded: 1942 },
  },
  {
    name: 'SK Hageland',
    tier: 1,
    culture: 'flemish',
    identity: { city: 'Aarschot', arena: 'Hagelandhal', code: 'HGL', primaryColor: '#65a30d', secondaryColor: '#f7fee7', founded: 1973 },
  },
  {
    name: 'KV Middenkust',
    tier: 4,
    culture: 'flemish',
    identity: { city: 'Oostende', arena: 'Vuurtorenhal', code: 'MDK', primaryColor: '#0369a1', secondaryColor: '#e0f2fe', founded: 1934 },
  },

  // --- Expansion Pool (English, second wave) ---
  {
    name: 'LKC London Kestrels',
    tier: 3,
    culture: 'english',
    identity: { city: 'London', arena: 'Kestrel Court', code: 'KES', primaryColor: '#7c3aed', secondaryColor: '#f5f3ff', founded: 1941 },
  },
  {
    name: 'YKC Yorkshire Owls',
    tier: 2,
    culture: 'english',
    identity: { city: 'Leeds', arena: 'White Rose Hall', code: 'YOR', primaryColor: '#0f172a', secondaryColor: '#ffffff', founded: 1956 },
  },
  {
    name: 'SKC Sussex Seagulls',
    tier: 1,
    culture: 'english',
    identity: { city: 'Brighton', arena: 'Seafront Hall', code: 'SSX', primaryColor: '#0284c7', secondaryColor: '#f0f9ff', founded: 1981 },
  },
  {
    name: 'BKC Birmingham Beacons',
    tier: 5,
    culture: 'english',
    identity: { city: 'Birmingham', arena: 'Midland Arena', code: 'BIR', primaryColor: '#991b1b', secondaryColor: '#fde68a', founded: 1923 },
  },

  // --- Expansion Pool (German, second wave) ---
  {
    name: 'TSV Leine Hannover',
    tier: 3,
    culture: 'german',
    identity: { city: 'Hannover', arena: 'Leinehalle', code: 'HNV', primaryColor: '#15803d', secondaryColor: '#f0fdf4', founded: 1938 },
  },
  {
    name: 'KTV Schwarzwald',
    tier: 2,
    culture: 'german',
    identity: { city: 'Freiburg', arena: 'Schwarzwaldhalle', code: 'SWZ', primaryColor: '#166534', secondaryColor: '#ecfdf5', founded: 1966 },
  },
  {
    name: 'SSV Elbflorenz',
    tier: 4,
    culture: 'german',
    identity: { city: 'Dresden', arena: 'Elbhalle', code: 'ELB', primaryColor: '#1e293b', secondaryColor: '#fbbf24', founded: 1921 },
  },
  {
    name: 'HCV Ruhrpott',
    tier: 1,
    culture: 'german',
    identity: { city: 'Bochum', arena: 'Ruhrsporthalle', code: 'RHR', primaryColor: '#b91c1c', secondaryColor: '#fef3c7', founded: 1977 },
  },
];
