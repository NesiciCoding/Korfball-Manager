import type { ClubIdentity } from '../types';

export interface ClubTemplate {
  name: string;
  identity: ClubIdentity;
  tier: number;
}

/**
 * Fictional Dutch/Belgian-inspired korfball clubs (24 total across tiers 1–5).
 * Original names honoring classic Low Countries club conventions (KV, DKC, SK, VV, HKV, CKV).
 * Top 10 form the default Premier League; the remaining 14 are ready for Division 2,
 * National Cup brackets, promotion/relegation, or custom league draws.
 */
export const CLUB_TEMPLATES: readonly ClubTemplate[] = [
  // --- Tier 5 (Title Contenders) ---
  {
    name: 'KV Noorderlicht',
    tier: 5,
    identity: { city: 'Zwolle', arena: 'Noorderhal', code: 'NRD', primaryColor: '#0ea5e9', secondaryColor: '#f8fafc', founded: 1931 },
  },
  {
    name: 'SK Scheldekracht',
    tier: 5,
    identity: { city: 'Antwerpen', arena: 'Schelde Arena', code: 'SCH', primaryColor: '#e11d48', secondaryColor: '#fef2f2', founded: 1928 },
  },
  // --- Tier 4 (Playoff Challengers) ---
  {
    name: 'VV IJsselstroom',
    tier: 4,
    identity: { city: 'Deventer', arena: 'De Stroomhal', code: 'IJS', primaryColor: '#16a34a', secondaryColor: '#f0fdf4', founded: 1946 },
  },
  {
    name: 'DKC Veluwe',
    tier: 4,
    identity: { city: 'Ede', arena: 'Boszichthal', code: 'VEL', primaryColor: '#d97706', secondaryColor: '#1f2937', founded: 1952 },
  },
  // --- Tier 3 (Mid-Table Established) ---
  {
    name: 'KV Maasland',
    tier: 3,
    identity: { city: 'Maastricht', arena: 'Maashal Zuid', code: 'MAA', primaryColor: '#7c3aed', secondaryColor: '#f5f3ff', founded: 1958 },
  },
  {
    name: 'KV Gentse Torens',
    tier: 3,
    identity: { city: 'Gent', arena: 'Torensporthal', code: 'GNT', primaryColor: '#2563eb', secondaryColor: '#facc15', founded: 1939 },
  },
  {
    name: 'OVV Amstelzicht',
    tier: 3,
    identity: { city: 'Amstelveen', arena: 'AmstelDome', code: 'AMS', primaryColor: '#dc2626', secondaryColor: '#ffffff', founded: 1924 },
  },
  // --- Tier 2 (Outsiders) ---
  {
    name: 'HKV De Polder',
    tier: 2,
    identity: { city: 'Almere', arena: 'Polderkwartier', code: 'PLD', primaryColor: '#059669', secondaryColor: '#ecfdf5', founded: 1979 },
  },
  {
    name: 'SK Kempenland',
    tier: 2,
    identity: { city: 'Turnhout', arena: 'Kempense Hal', code: 'KMP', primaryColor: '#0891b2', secondaryColor: '#0f172a', founded: 1964 },
  },
  // --- Tier 1 (Newly Promoted / Underdogs) ---
  {
    name: 'KV Duinstorm',
    tier: 1,
    identity: { city: 'Alkmaar', arena: 'Duinsporthal', code: 'DUI', primaryColor: '#f97316', secondaryColor: '#0f172a', founded: 1969 },
  },

  // --- Extended Pool (14 more clubs for Division 2 / Cup / Custom Leagues) ---
  {
    name: 'CKV Domstad',
    tier: 4,
    identity: { city: 'Utrecht', arena: 'Singelhal', code: 'DOM', primaryColor: '#b91c1c', secondaryColor: '#fef3c7', founded: 1926 },
  },
  {
    name: 'KV Havenkwartier',
    tier: 4,
    identity: { city: 'Rotterdam', arena: 'Maashavenhal', code: 'HAV', primaryColor: '#15803d', secondaryColor: '#ffffff', founded: 1933 },
  },
  {
    name: 'SK Dijlestroom',
    tier: 3,
    identity: { city: 'Leuven', arena: 'Dijle Arena', code: 'DIJ', primaryColor: '#1d4ed8', secondaryColor: '#e0f2fe', founded: 1948 },
  },
  {
    name: 'KV Friese Vlag',
    tier: 3,
    identity: { city: 'Leeuwarden', arena: 'Elfstedenhal', code: 'FRV', primaryColor: '#0284c7', secondaryColor: '#f43f5e', founded: 1937 },
  },
  {
    name: 'HKV Hofstad',
    tier: 3,
    identity: { city: 'Den Haag', arena: 'Zuiderparkhal', code: 'HOF', primaryColor: '#eab308', secondaryColor: '#166534', founded: 1929 },
  },
  {
    name: 'VV Brabantia',
    tier: 3,
    identity: { city: 'Tilburg', arena: 'Reeshofhal', code: 'BRB', primaryColor: '#be123c', secondaryColor: '#ffffff', founded: 1955 },
  },
  {
    name: 'SK Brugse Gracht',
    tier: 2,
    identity: { city: 'Brugge', arena: 'Belforthal', code: 'BRG', primaryColor: '#0f172a', secondaryColor: '#38bdf8', founded: 1961 },
  },
  {
    name: 'CKV Rijnland',
    tier: 2,
    identity: { city: 'Leiden', arena: 'Rijnhal Noord', code: 'RIJ', primaryColor: '#dc2626', secondaryColor: '#1e293b', founded: 1944 },
  },
  {
    name: 'KV Noorderkwartier',
    tier: 2,
    identity: { city: 'Groningen', arena: 'Martini Sporthal', code: 'NKW', primaryColor: '#22c55e', secondaryColor: '#0f172a', founded: 1951 },
  },
  {
    name: 'VV Twentse Valk',
    tier: 2,
    identity: { city: 'Enschede', arena: 'Valkenhal', code: 'TWN', primaryColor: '#ea580c', secondaryColor: '#fafafa', founded: 1963 },
  },
  {
    name: 'SK Vlaamse Leeuw',
    tier: 2,
    identity: { city: 'Mechelen', arena: 'Korenmarkthal', code: 'VLL', primaryColor: '#f59e0b', secondaryColor: '#111827', founded: 1957 },
  },
  {
    name: 'HKV Zeeuwse Dijk',
    tier: 1,
    identity: { city: 'Middelburg', arena: 'Dijksporthal', code: 'ZWD', primaryColor: '#0d9488', secondaryColor: '#f0fdfa', founded: 1967 },
  },
  {
    name: 'KV Betuwe Groen',
    tier: 1,
    identity: { city: 'Tiel', arena: 'Blossomhal', code: 'BTW', primaryColor: '#65a30d', secondaryColor: '#1e293b', founded: 1974 },
  },
  {
    name: 'CKV Haspengouw',
    tier: 1,
    identity: { city: 'Hasselt', arena: 'Boomgaardhal', code: 'HSP', primaryColor: '#9333ea', secondaryColor: '#fef9c3', founded: 1971 },
  },
];

export const MALE_FIRST_NAMES: readonly string[] = [
  'Bram', 'Daan', 'Finn', 'Gijs', 'Hugo', 'Jens', 'Koen', 'Lars', 'Luuk', 'Mats',
  'Mees', 'Niels', 'Owen', 'Pieter', 'Ruben', 'Sam', 'Sander', 'Sem', 'Stijn', 'Thijs',
  'Thomas', 'Ties', 'Tim', 'Tobias', 'Vince', 'Wout', 'Arne', 'Bart', 'Brecht', 'Cedric',
  'Dieter', 'Elias', 'Floris', 'Giel', 'Henrik', 'Jelle', 'Joren', 'Kasper', 'Kobe', 'Lander',
  'Maarten', 'Michiel', 'Nathan', 'Olivier', 'Quinten', 'Rik', 'Senne', 'Seppe', 'Ward', 'Yorick',
];

export const FEMALE_FIRST_NAMES: readonly string[] = [
  'Anouk', 'Britt', 'Charlotte', 'Daphne', 'Eline', 'Emma', 'Eva', 'Femke', 'Fleur', 'Hanna',
  'Ilse', 'Iris', 'Jasmijn', 'Julia', 'Karlijn', 'Kim', 'Laura', 'Lieke', 'Lisa', 'Lotte',
  'Lynn', 'Maud', 'Merel', 'Nienke', 'Noa', 'Pien', 'Rianne', 'Roos', 'Sanne', 'Sara',
  'Sofie', 'Tess', 'Tessa', 'Vera', 'Yara', 'Amber', 'Axelle', 'Bieke', 'Celine', 'Elien',
  'Fien', 'Gitte', 'Hanne', 'Jolien', 'Katrien', 'Linde', 'Manon', 'Noor', 'Silke', 'Zoë',
];

export const LAST_NAMES: readonly string[] = [
  'Bakker', 'Bos', 'Brouwer', 'Claes', 'De Boer', 'De Bruin', 'De Groot', 'De Jong',
  'De Vries', 'De Wit', 'Dekker', 'Dijkstra', 'Drees', 'Evers', 'Gerritsen', 'Hendriks',
  'Hermans', 'Hoekstra', 'Jacobs', 'Jansen', 'Janssens', 'Koning', 'Koster', 'Kuipers',
  'Lambert', 'Maes', 'Meijer', 'Mertens', 'Mulder', 'Peeters', 'Peters', 'Postma',
  'Prins', 'Smit', 'Smits', 'Timmermans', 'Van Dam', 'Van Dijk', 'Van Leeuwen', 'Van Loon',
  'Van Vliet', 'Verbeek', 'Verhoeven', 'Vermeer', 'Vermeulen', 'Visser', 'Vos', 'Willems',
  'Wouters', 'Zomer', 'Aerts', 'Boes', 'Coppens', 'Geurts', 'Huygens', 'Keizers',
];
