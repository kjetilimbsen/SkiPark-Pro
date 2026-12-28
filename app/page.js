'use client';

import { useState, useEffect, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import PreppBod from '../components/PreppBod';
import SkiCatalogPicker from '../components/SkiCatalogPicker';
import AppNav, { resolveActiveTab } from '../components/AppNav';
import LandingPage from '../components/LandingPage';
import {
  PurchaseHistoryFields,
  PurchaseHistorySummary,
  ReceiptVaultAndRedaction,
  ReceiptRegisterPanel,
  uploadPrivateReceiptToStorage
} from '../components/PurchaseReceiptSection';
import {
  createEmptyPurchaseFields,
  normalizePurchaseFields,
  validatePurchaseFields
} from '../lib/purchaseHistory';
import {
  BetaBadge,
  InviteSkierControl,
  FeedbackModal
} from '../components/BetaWidgets';
import {
  SkiPhotoGallery,
  SkiThumbnail,
  clearSkiPhotoUrlCache
} from '../components/SkiPhotosSection';
import SkiPhotoRegisterPanel, {
  uploadPrivatePrimarySkiPhoto
} from '../components/SkiPhotoRegisterPanel';
import {
  normalizeNickname,
  validateNickname,
  buildDuplicateSkiDraft,
  sanitizePagePath
} from '../lib/betaFeatures';
import {
  usePWAState,
  PWASplash,
  PWAInstallTip,
  PWAProfileInstallCard,
  OfflineStatusBanner
} from '../components/PWAControls';
import {
  loadSkisCatalog,
  loadPreppCatalog,
  flattenPrepp,
  searchSkisCatalog,
  searchPreppCatalog,
  CATEGORY_LABELS,
  sanitizeSkiForShare,
  buildSkiCardExport,
  applySkiCardCopyImport,
  mergeTechnicalHistory,
  decodeBarcodeFromSource,
  decodeBarcodeFromFile,
  formatPreppTempBadge
} from '../lib/catalog';
import {
  isUuid,
  isRealCloudUser,
  makeUuid,
  resolveAthleteUuid,
  validateAthleteForm,
  getDefaultActiveMember,
  applySetDefaultMember,
  applyArchiveMember,
  applyRestoreMember,
  buildSafeOfferSnapshot,
  toAthleteRow,
  fromAthleteRow,
  toSkiRow,
  fromSkiRow,
  toWaxRow,
  fromWaxRow,
  getActiveCloudSession,
  loadCloudState,
  syncSaveRow,
  syncSoftDeleteRow,
  conditionalUpdateCloudRow,
  planLocalToCloudMigration,
  executeLocalToCloudMigration,
  rpcOfferSki,
  rpcCancelSki,
  rpcClaimSki
} from '../lib/supabaseSync';
import {
  DISCIPLINES,
  ALPINE_CATEGORIES,
  ALPINE_SURFACES,
  ALPINE_LOG_TYPES,
  getSkiDiscipline,
  isCrossCountrySki,
  getDisciplineLabel,
  parseNumOrNull,
  validateAlpineOrTouringInput,
  getLatestAlpinePrep
} from '../lib/disciplines';
import ExperienceLogSection, {
  ExperienceFormModal,
  ManualLogEditModal,
  InlineDeleteConfirm,
  RatingBadges,
  ConditionChips
} from '../components/ExperienceLogSection';
import {
  getOsloTodayIso,
  decorateLogEntriesWithIds,
  addExperienceEntryToSki,
  updateLogEntryOnSki,
  deleteLogEntryFromSki,
  deleteGrindHistoryEntry,
  isProtectedEntry,
  isStravaSourceEntry,
  isExperienceEntry,
  isEditableLogEntry,
  getHumidityBucketValue
} from '../lib/experienceLog';
import { evaluateSkiExperience } from '../lib/experienceRecommendations';
import ExperienceInsightCard from '../components/ExperienceInsightCard';
import SkiAdvisorModal from '../components/SkiAdvisorModal';
import {
  buildTodaySelectionStorageKey,
  readStoredTodaySkiChoice,
  writeStoredTodaySkiChoice,
  clearStoredTodaySkiChoice,
  formatSkiDisplayName,
  resolveTodayActiveSki,
  buildTodayWaxAdvice
} from '../lib/todaySelection';
import {
  SkiIcon,
  GrindIcon,
  WaxIcon,
  SnowIcon,
  WeatherIcon,
  Wrench,
  Calendar,
  MapPin,
  Search,
  Camera,
  FileText,
  Upload,
  Download,
  Share2,
  Link2,
  Copy,
  Check,
  X,
  Lock,
  MessageSquare,
  Unlock,
  KeyRound,
  AlertTriangle,
  Info,
  Trash2,
  Pencil,
  Eye,
  Plus,
  RefreshCw,
  Clock,
  Activity,
  Compass,
  Droplets,
  Wind,
  HelpCircle,
  ImageIcon,
  ArrowLeft,
  Mountain,
  SlidersHorizontal,
  Users,
  CheckCircle2,
  Ban
} from '../components/Icons';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = (supabaseUrl && supabaseAnonKey) 
  ? createClient(supabaseUrl, supabaseAnonKey) 
  : null;

const DEFAULT_SPOTS = [
  { name: "Sjusjøen", lat: 61.15, lon: 10.70 },
  { name: "Holmenkollen", lat: 59.96, lon: 10.67 },
  { name: "Beitostølen", lat: 61.25, lon: 8.90 },
  { name: "Granåsen (Trondheim)", lat: 63.38, lon: 10.31 },
  { name: "Geilo", lat: 60.53, lon: 8.20 },
  { name: "Norefjell", lat: 60.19, lon: 9.59 },
  { name: "Trysil", lat: 61.31, lon: 12.26 },
  { name: "Natrudstilen (Sjusjøen Arena)", lat: 61.11, lon: 10.74 },
  { name: "Kongeveien / Frognerseteren", lat: 59.98, lon: 10.68 }
];

const RACING_PRESETS = [
  // FISCHER
  {
    brand: "Fischer",
    model: "Speedmax 3D Skate Plus",
    type: "Skate",
    grind: "P5-1",
    lengthCm: 191,
    camber: "1Q / Plus",
    hbw: 1.35,
    fbw: 0.30,
    minW: 75,
    maxW: 88,
    tempMin: -8,
    tempMax: 4,
    tag: "#speedmax",
    notes: "Flaggskipet for allround og varmere skøyteføre. Gliding Sidewall og Cold Base Bonding."
  },
  {
    brand: "Fischer",
    model: "Speedmax 3D Skate Cold",
    type: "Skate",
    grind: "C12-1",
    lengthCm: 191,
    camber: "610 / 115 Cold",
    hbw: 1.25,
    fbw: 0.22,
    minW: 74,
    maxW: 86,
    tempMin: -20,
    tempMax: -2,
    tag: "#speedmax",
    notes: "Ren kaldskøyteski for finkornet kald snø. Lavere spennhøyde og roligere tupp."
  },
  {
    brand: "Fischer",
    model: "Speedmax 3D Helium Skate Plus",
    type: "Skate",
    grind: "P5-1",
    lengthCm: 191,
    camber: "Helium Plus",
    hbw: 1.38,
    fbw: 0.32,
    minW: 75,
    maxW: 88,
    tempMin: -8,
    tempMax: 3,
    tag: "#speedmax",
    notes: "Superlett Helium Core og toveis karbonvev. Ekstrem pendel og akselerasjon."
  },
  {
    brand: "Fischer",
    model: "Speedmax 3D Classic Plus (902)",
    type: "Klassisk",
    grind: "P5-1",
    lengthCm: 207,
    camber: "902 Klister/Universal",
    hbw: 1.32,
    fbw: 0.28,
    minW: 76,
    maxW: 88,
    tempMin: -4,
    tempMax: 5,
    pocketFrontCm: 32,
    pocketRearCm: 14,
    tag: "#speedmax",
    notes: "902-konstruksjon med kortere trykksoner og myk tupp/ende for klister og fuktig tørrvoks."
  },
  {
    brand: "Fischer",
    model: "Speedmax 3D Classic Cold (812)",
    type: "Klassisk",
    grind: "C12-1",
    lengthCm: 207,
    camber: "812 Kald Tørrvoks",
    hbw: 1.15,
    fbw: 0.18,
    minW: 76,
    maxW: 87,
    tempMin: -18,
    tempMax: -2,
    pocketFrontCm: 38,
    pocketRearCm: 16,
    tag: "#speedmax",
    notes: "812-kammer for tørrvoks under kalde forhold. Lang smørelomme og stabilt spenn."
  },
  {
    brand: "Fischer",
    model: "Twin Skin Speedmax 3D",
    type: "Felleski",
    grind: "P5-1",
    lengthCm: 207,
    camber: "Medium Racing",
    hbw: 1.18,
    fbw: 0.24,
    minW: 75,
    maxW: 88,
    pocketFrontCm: 34,
    pocketRearCm: 15,
    tag: "#speedmax",
    notes: "World Cup felleski med todelt 100% mohairfell for overlegen glid og kompromissløst feste."
  },
  {
    brand: "Fischer",
    model: "Carbonlite Skate Plus",
    type: "Skate",
    grind: "P5-1",
    lengthCm: 191,
    camber: "115 Universal",
    hbw: 1.32,
    fbw: 0.28,
    minW: 74,
    maxW: 86,
    tempMin: -10,
    tempMax: 2,
    tag: "#carbonlite",
    notes: "Tidligere toppmodell, fortsatt en av verdens mest populære konkurranse- og treningsski."
  },
  {
    brand: "Fischer",
    model: "Carbonlite Classic Plus",
    type: "Klassisk",
    grind: "P5-1",
    lengthCm: 207,
    camber: "Plus Universal",
    hbw: 1.20,
    fbw: 0.22,
    minW: 75,
    maxW: 87,
    pocketFrontCm: 36,
    pocketRearCm: 15,
    tag: "#carbonlite",
    notes: "Klassisk racer med fantastisk følelse i sporet og jevnt trykkfordelingskammer."
  },

  // MADSHUS
  {
    brand: "Madshus",
    model: "Redline 3.0 Skate F2",
    type: "Skate",
    grind: "M62 Universal",
    lengthCm: 192,
    camber: "F2 Hard Track",
    hbw: 1.42,
    fbw: 0.32,
    minW: 74,
    maxW: 87,
    tempMin: -8,
    tempMax: 3,
    tag: "#redline",
    notes: "F2-kammeret er optimalisert for faste og harde spor med lengre trykksone og enorm returenergi."
  },
  {
    brand: "Madshus",
    model: "Redline 3.0 Skate F3",
    type: "Skate",
    grind: "M61 Cold",
    lengthCm: 192,
    camber: "F3 Soft Track / Cold",
    hbw: 1.28,
    fbw: 0.24,
    minW: 74,
    maxW: 86,
    tempMin: -18,
    tempMax: -3,
    tag: "#redline",
    notes: "F3-kammeret har kortere trykksone og mykere tupp/ende, suverent på mykere og kaldere underlag."
  },
  {
    brand: "Madshus",
    model: "Redline 3.0 Classic Cold",
    type: "Klassisk",
    grind: "M61 Cold",
    lengthCm: 207,
    camber: "Cold Tørrvoks",
    hbw: 1.16,
    fbw: 0.18,
    minW: 75,
    maxW: 88,
    pocketFrontCm: 37,
    pocketRearCm: 16,
    tag: "#redline",
    notes: "Lavt og dynamisk kammer for kald tørrvoks. Lett å tråkke ned for sikkert spikerfeste."
  },
  {
    brand: "Madshus",
    model: "Redline 3.0 Classic Warm",
    type: "Klassisk",
    grind: "M62 Warm",
    lengthCm: 207,
    camber: "Warm / Klister",
    hbw: 1.34,
    fbw: 0.29,
    minW: 76,
    maxW: 88,
    pocketFrontCm: 32,
    pocketRearCm: 14,
    tag: "#redline",
    notes: "Høyere spennkurve spesialtilpasset tykkere klisterlag og grov våt snø."
  },
  {
    brand: "Madshus",
    model: "Redline Skin Classic",
    type: "Felleski",
    grind: "M61 Universal",
    lengthCm: 207,
    camber: "Medium Skin",
    hbw: 1.17,
    fbw: 0.22,
    minW: 75,
    maxW: 88,
    pocketFrontCm: 35,
    pocketRearCm: 15,
    tag: "#redline",
    notes: "Toppmodell felleski med integrert progressiv fell for minimal friksjon i glidfasen."
  },
  {
    brand: "Madshus",
    model: "Race Pro Skate",
    type: "Skate",
    grind: "M5 Universal",
    lengthCm: 192,
    camber: "Universal",
    hbw: 1.34,
    fbw: 0.28,
    minW: 73,
    maxW: 86,
    tempMin: -10,
    tempMax: 2,
    tag: "#racepro",
    notes: "Konkurranse- og treningsski med PR90-kjerne og karbonarmering. Svært lettgått."
  },
  {
    brand: "Madshus",
    model: "Race Pro Classic",
    type: "Klassisk",
    grind: "M5 Universal",
    lengthCm: 207,
    camber: "Universal Classic",
    hbw: 1.18,
    fbw: 0.20,
    minW: 74,
    maxW: 87,
    pocketFrontCm: 36,
    pocketRearCm: 15,
    tag: "#racepro",
    notes: "Klassisk allrounder for aktive skiløpere og Birkebeineren med god stabilitet."
  },
  {
    brand: "Madshus",
    model: "Race Pro Skin",
    type: "Felleski",
    grind: "M5 Universal",
    lengthCm: 207,
    camber: "Universal Skin",
    hbw: 1.15,
    fbw: 0.21,
    minW: 74,
    maxW: 87,
    pocketFrontCm: 35,
    pocketRearCm: 15,
    tag: "#racepro",
    notes: "Populær trenings- og turrennmodell med integrert mohairfell for varierte norske vinterforhold."
  },

  // ATOMIC
  {
    brand: "Atomic",
    model: "Redster S9 Gen S Skate",
    type: "Skate",
    grind: "AM6 Universal",
    lengthCm: 183,
    camber: "Speedline Universal",
    hbw: 1.38,
    fbw: 0.30,
    minW: 73,
    maxW: 88,
    tempMin: -10,
    tempMax: 3,
    tag: "#redster",
    notes: "Revolusjonerende 183 cm universalgeometri med innsving (Speedline) og ekstrem akselerasjon."
  },
  {
    brand: "Atomic",
    model: "Redster S9 Carbon Skate",
    type: "Skate",
    grind: "AM6 Universal",
    lengthCm: 192,
    camber: "Carbon Race Universal",
    hbw: 1.36,
    fbw: 0.29,
    minW: 75,
    maxW: 87,
    tempMin: -8,
    tempMax: 3,
    tag: "#redster",
    notes: "World Cup-skøyteski med Carbon Race Monocoque chassis og BI 6000 racingsåle."
  },
  {
    brand: "Atomic",
    model: "Redster S9 Carbon Skate Cold",
    type: "Skate",
    grind: "AM7 Cold",
    lengthCm: 192,
    camber: "Cold Hard Track",
    hbw: 1.26,
    fbw: 0.22,
    minW: 74,
    maxW: 86,
    tempMin: -18,
    tempMax: -2,
    tag: "#redster",
    notes: "Kaldspesifikk skøyteski med fin AM7-struktur og tilpassede trykkpunkter for knirkeføre."
  },
  {
    brand: "Atomic",
    model: "Redster C9 Carbon Classic Cold",
    type: "Klassisk",
    grind: "AM7 Cold",
    lengthCm: 207,
    camber: "Cold Dry Wax",
    hbw: 1.15,
    fbw: 0.17,
    minW: 76,
    maxW: 88,
    pocketFrontCm: 38,
    pocketRearCm: 16,
    tag: "#redster",
    notes: "Lavt tørrvokskammer for tørt vinterføre. Raskt spenn med maksimalt slipp bakover."
  },
  {
    brand: "Atomic",
    model: "Redster C9 Carbon Classic Plus",
    type: "Klassisk",
    grind: "AM6 Universal",
    lengthCm: 207,
    camber: "Plus Klister/Universal",
    hbw: 1.30,
    fbw: 0.27,
    minW: 76,
    maxW: 88,
    pocketFrontCm: 33,
    pocketRearCm: 14,
    tag: "#redster",
    notes: "Pluss-kammer med hevet smørelomme for klisterdekke og fuktig kunstsnø."
  },
  {
    brand: "Atomic",
    model: "Redster C9 Carbon Skintec",
    type: "Felleski",
    grind: "AM7 Universal",
    lengthCm: 207,
    camber: "Universal Skin",
    hbw: 1.14,
    fbw: 0.23,
    minW: 75,
    maxW: 88,
    pocketFrontCm: 35,
    pocketRearCm: 15,
    tag: "#redster",
    notes: "Atomic sin raskeste felleski med 100% Mohair og utskiftbare feller (Easy Skin Exchange)."
  },
  {
    brand: "Atomic",
    model: "Redster C8 Skintec",
    type: "Felleski",
    grind: "AM6 Universal",
    lengthCm: 205,
    camber: "Sport Universal",
    hbw: 1.12,
    fbw: 0.20,
    minW: 74,
    maxW: 87,
    pocketFrontCm: 34,
    pocketRearCm: 15,
    tag: "#redster",
    notes: "Favoritt til Birkebeineren og lange skiturer, stabilt feste og god slitestyrke."
  },

  // ROSSIGNOL
  {
    brand: "Rossignol",
    model: "X-IUM Premium+ Skate S2",
    type: "Skate",
    grind: "K7 Universal",
    lengthCm: 193,
    camber: "S2 Universal",
    hbw: 1.38,
    fbw: 0.30,
    minW: 74,
    maxW: 87,
    tempMin: -8,
    tempMax: 2,
    tag: "#rossignol",
    notes: "Universalmodellen med fleksibel tupp og bakende for dynamisk glidefase og stabilitet."
  },
  {
    brand: "Rossignol",
    model: "X-IUM Premium+ Skate S1",
    type: "Skate",
    grind: "K6 Cold",
    lengthCm: 193,
    camber: "S1 Cold / Hard",
    hbw: 1.28,
    fbw: 0.22,
    minW: 74,
    maxW: 86,
    tempMin: -18,
    tempMax: -3,
    tag: "#rossignol",
    notes: "Kaldski med stivere tupp/bakski og lengre kontaktflate for harde og kalde løyper."
  },
  {
    brand: "Rossignol",
    model: "X-IUM Premium+ Skate S3",
    type: "Skate",
    grind: "K9 Våt / Kunstsnø",
    lengthCm: 193,
    camber: "S3 White Base / Warm",
    hbw: 1.45,
    fbw: 0.35,
    minW: 76,
    maxW: 89,
    tempMin: -2,
    tempMax: 6,
    tag: "#rossignol",
    notes: "Våt- og vårsnøspesialist med hvit/transparent såle og kort bæreflate for å bryte vannsuget."
  },
  {
    brand: "Rossignol",
    model: "X-IUM Premium+ Classic C2",
    type: "Klassisk",
    grind: "K7 Universal",
    lengthCm: 207,
    camber: "C2 Universal",
    hbw: 1.20,
    fbw: 0.21,
    minW: 76,
    maxW: 88,
    pocketFrontCm: 36,
    pocketRearCm: 15,
    tag: "#rossignol",
    notes: "Allround racingski med fantastisk respons i frasparket og jevnt trykk over lommen."
  },
  {
    brand: "Rossignol",
    model: "X-IUM Premium+ Classic C1",
    type: "Klassisk",
    grind: "K6 Cold",
    lengthCm: 207,
    camber: "C1 Cold Dry Wax",
    hbw: 1.13,
    fbw: 0.17,
    minW: 75,
    maxW: 87,
    pocketFrontCm: 38,
    pocketRearCm: 16,
    tag: "#rossignol",
    notes: "Kaldspenn for tørrvoks, myk profil og enestående spikerslipp i kalde skispor."
  },
  {
    brand: "Rossignol",
    model: "X-IUM Premium+ R-Skin",
    type: "Felleski",
    grind: "K7 Universal",
    lengthCm: 207,
    camber: "Racing R-Skin",
    hbw: 1.16,
    fbw: 0.22,
    minW: 75,
    maxW: 88,
    pocketFrontCm: 35,
    pocketRearCm: 15,
    tag: "#rossignol",
    notes: "Racing felleski med 100% Mohair og Nomex Honeycomb kjerne. Fantastisk følelse."
  },
  {
    brand: "Rossignol",
    model: "X-IUM Skate",
    type: "Skate",
    grind: "K7 Universal",
    lengthCm: 193,
    camber: "Universal",
    hbw: 1.34,
    fbw: 0.27,
    minW: 73,
    maxW: 86,
    tempMin: -10,
    tempMax: 2,
    tag: "#rossignol",
    notes: "Svært populær treningsski som gir mye av World Cup-følelsen til en lavere pris."
  },

  // SALOMON
  {
    brand: "Salomon",
    model: "S/Lab Carbon Skate Yellow",
    type: "Skate",
    grind: "G5 Universal",
    lengthCm: 192,
    camber: "Universal / Allround",
    hbw: 1.38,
    fbw: 0.30,
    minW: 74,
    maxW: 88,
    tempMin: -8,
    tempMax: 3,
    tag: "#salomon",
    notes: "Salomons mest allsidige toppmodell. Karbonoppbygging gir eksplosiv akselerasjon."
  },
  {
    brand: "Salomon",
    model: "S/Lab Carbon Skate Blue",
    type: "Skate",
    grind: "G5 Cold",
    lengthCm: 192,
    camber: "Cold Dry Snow",
    hbw: 1.25,
    fbw: 0.21,
    minW: 73,
    maxW: 86,
    tempMin: -20,
    tempMax: -3,
    tag: "#salomon",
    notes: "Kaldmodell for tørr og finkornet snø med lav spennhøyde og myk tupp."
  },
  {
    brand: "Salomon",
    model: "S/Lab Carbon Skate Red",
    type: "Skate",
    grind: "G5 Warm / Wet",
    lengthCm: 192,
    camber: "Warm / Wet Snow",
    hbw: 1.44,
    fbw: 0.34,
    minW: 75,
    maxW: 89,
    tempMin: -2,
    tempMax: 6,
    tag: "#salomon",
    notes: "Pluss- og våtsnøski med hevet spenn og grov steinslip for å unngå sugeffekt."
  },
  {
    brand: "Salomon",
    model: "S/Lab Carbon Classic Cold",
    type: "Klassisk",
    grind: "G5 Cold",
    lengthCm: 206,
    camber: "Cold Dry Wax",
    hbw: 1.15,
    fbw: 0.18,
    minW: 75,
    maxW: 87,
    pocketFrontCm: 37,
    pocketRearCm: 16,
    tag: "#salomon",
    notes: "Kald tørrvoksski med jevnt lavt kammer for uanstrengt fraspark i kalde spor."
  },
  {
    brand: "Salomon",
    model: "S/Lab Carbon Classic Warm",
    type: "Klassisk",
    grind: "G5 Warm",
    lengthCm: 206,
    camber: "Warm Klister",
    hbw: 1.33,
    fbw: 0.28,
    minW: 76,
    maxW: 88,
    pocketFrontCm: 32,
    pocketRearCm: 14,
    tag: "#salomon",
    notes: "Klassisk klisterski med høyere sluttspenn som holder smøringen fri fra snøen i glid."
  },
  {
    brand: "Salomon",
    model: "S/Lab Carbon eSkin",
    type: "Felleski",
    grind: "G5 Universal",
    lengthCm: 206,
    camber: "Racing eSkin",
    hbw: 1.15,
    fbw: 0.22,
    minW: 75,
    maxW: 88,
    pocketFrontCm: 35,
    pocketRearCm: 15,
    tag: "#salomon",
    notes: "Toppmodell felleski med 100% mohairfell og ultralett karbonkonstruksjon."
  },
  {
    brand: "Salomon",
    model: "S/Max Carbon Skate",
    type: "Skate",
    grind: "G5 Universal",
    lengthCm: 192,
    camber: "Universal",
    hbw: 1.32,
    fbw: 0.27,
    minW: 73,
    maxW: 86,
    tempMin: -10,
    tempMax: 2,
    tag: "#salomon",
    notes: "Høyytelses trenings- og turrennski bygget på samme lest som S/Lab."
  },
  {
    brand: "Salomon",
    model: "S/Max eSkin",
    type: "Felleski",
    grind: "G5 Universal",
    lengthCm: 206,
    camber: "Medium eSkin",
    hbw: 1.12,
    fbw: 0.21,
    minW: 74,
    maxW: 87,
    pocketFrontCm: 34,
    pocketRearCm: 15,
    tag: "#salomon",
    notes: "Klassisk felleski for krevende mosjonister og birkebeinere. Pålitelig feste."
  },

  // KÄSTLE
  {
    brand: "Kästle",
    model: "RX10 2.0 Classic Cold",
    type: "Klassisk",
    grind: "CW1 Cold",
    lengthCm: 206,
    camber: "Cold Tørrvoks",
    hbw: 1.22,
    fbw: 0.20,
    minW: 76,
    maxW: 88,
    tempMin: -16,
    tempMax: -2,
    pocketFrontCm: 36,
    pocketRearCm: 16,
    tag: "#kastle",
    notes: "Hollowtech 2.0 i tuppen for optimal svingvekt. CW1 kaldsteinslip for tørr finkornet snø."
  },
  {
    brand: "Kästle",
    model: "RX10 2.0 Classic Plus",
    type: "Klassisk",
    grind: "CW2 Warm",
    lengthCm: 206,
    camber: "Plus Klister",
    hbw: 1.35,
    fbw: 0.28,
    minW: 78,
    maxW: 90,
    tempMin: -3,
    tempMax: 5,
    pocketFrontCm: 31,
    pocketRearCm: 14,
    tag: "#kastle",
    notes: "Plus-kammer med hevet bæreflate for klisterdekke og fuktige forhold."
  },
  {
    brand: "Kästle",
    model: "RX10 2.0 Skate",
    type: "Skate",
    grind: "UW-1 Universal",
    lengthCm: 192,
    camber: "Universal",
    hbw: 1.40,
    fbw: 0.35,
    minW: 75,
    maxW: 88,
    tempMin: -10,
    tempMax: 2,
    tag: "#kastle",
    notes: "Hollowtech karbonkonstruksjon med fantastisk returenergi og stabilitet på faste spor."
  },
  {
    brand: "Kästle",
    model: "RX10 2.0 Skate Plus",
    type: "Skate",
    grind: "UW-2 Warm",
    lengthCm: 192,
    camber: "Plus / Våt",
    hbw: 1.44,
    fbw: 0.36,
    minW: 76,
    maxW: 89,
    tempMin: -2,
    tempMax: 6,
    tag: "#kastle",
    notes: "Optimalisert for fuktig og grov snø med hevet trykksone og grovere slipestruktur."
  },
  {
    brand: "Kästle",
    model: "RX10 2.0 Skin Classic",
    type: "Felleski",
    grind: "CW1 Universal",
    lengthCm: 206,
    camber: "Universal Skin",
    hbw: 1.18,
    fbw: 0.23,
    minW: 75,
    maxW: 88,
    pocketFrontCm: 35,
    pocketRearCm: 15,
    tag: "#kastle",
    notes: "Toppmodell felleski med 100% mohair og racing honeycombmaterie."
  },
  {
    brand: "Kästle",
    model: "XP20 Skate",
    type: "Skate",
    grind: "Universal",
    lengthCm: 192,
    camber: "Universal",
    hbw: 1.34,
    fbw: 0.28,
    minW: 73,
    maxW: 86,
    tempMin: -10,
    tempMax: 2,
    tag: "#kastle",
    notes: "High-end treningsski med Honeycomb kjerne og karbonforsterkning."
  },
  {
    brand: "Kästle",
    model: "XP20 Classic",
    type: "Klassisk",
    grind: "Universal",
    lengthCm: 206,
    camber: "Universal",
    hbw: 1.18,
    fbw: 0.22,
    minW: 74,
    maxW: 87,
    pocketFrontCm: 35,
    pocketRearCm: 15,
    tag: "#kastle",
    notes: "Klassisk trenings- og turrennmodell for mosjonister og aktive skiløpere."
  },
  {
    brand: "Kästle",
    model: "XP20 Skin Classic",
    type: "Felleski",
    grind: "Universal",
    lengthCm: 206,
    camber: "Universal Skin",
    hbw: 1.14,
    fbw: 0.21,
    minW: 74,
    maxW: 87,
    pocketFrontCm: 34,
    pocketRearCm: 15,
    tag: "#kastle",
    notes: "Pålitelig felleski for lange treningsturer i all slags vær."
  }
];

const INITIAL_MEMBERS = [
  { id: "m-1", name: "Meg", weightKg: 86 },
  { id: "m-2", name: "Junior", weightKg: 54 }
];

const FAQ_ITEMS = [
  {
    category: "skiselector",
    categoryLabel: "Skiselector & Måledata",
    question: "Hva betyr HBW (Half Body Weight)?",
    answer: "HBW er spennhøyden målt i millimeter når skien belastes med halv kroppsvekt (stakestilling med lik vekt på begge ski). Typiske verdier er 1.10–1.25 mm for kald tørrvoks, 1.25–1.45 mm for allround/klister, og 1.30–1.60 mm for skøyteski. En ideell HBW sikrer at smøringen ikke subber og bremser når du staker eller glir flatt."
  },
  {
    category: "skiselector",
    categoryLabel: "Skiselector & Måledata",
    question: "Hva betyr FBW (Full Body Weight / Sluttspenn)?",
    answer: "FBW er spennhøyden i millimeter når du legger 100% av kroppsvekten på én ski (fraspark). For klassiske tørrvoksski bør FBW være lav (0.15–0.25 mm) for at du skal få sikkert spikerfeste uten å måtte tråkke urimelig hardt. For klisterski må FBW være litt høyere (0.25–0.40 mm) for å unngå klistersubbing i sporet."
  },
  {
    category: "skiselector",
    categoryLabel: "Skiselector & Måledata",
    question: "Hva betyr smørelomme foran og bak (cm)?",
    answer: "Smørelommer angir hvor smøresonen skal legges målt i centimeter foran og bak skiens balansepunkt (0-punkt). Typisk er foran 25–40 cm og bak 10–20 cm. Ved kald tørrvoks brukes ofte full lomme, mens ved klister og fuktig snø forkortes lommen foran med 5–10 cm for maksimal glid."
  },
  {
    category: "skiselector",
    categoryLabel: "Skiselector & Måledata",
    question: "Hvordan fungerer Skiselector OCR-skanningen?",
    answer: "Du kan laste opp eller ta bilde av målerapporten eller klistrelappen på skien. SkiPark Pro analyserer bildet direkte i nettleseren og henter automatisk ut HBW, FBW, lengde, anbefalt vektintervall og smørelommer, slik at du slipper å skrive inn tallene manuelt."
  },
  {
    category: "skivelger",
    categoryLabel: "Skivelger & Føre",
    question: "Hvordan kårer Skivelgeren dagens beste skipar?",
    answer: "Skivelgeren henter sanntidsvær fra Yr for valgt sted (temperatur, luftfuktighet, nedbør og snøtype) og sammenligner dette med alle langrennsskiene i stallen din. Den vurderer om løperens vekt passer skiens spenn, om temperaturen matcher skiens kammer, samt spennhøyde (HBW/FBW) og slipestruktur."
  },
  {
    category: "skivelger",
    categoryLabel: "Skivelger & Føre",
    question: "Kan jeg skille mellom klassisk og skøyting?",
    answer: "Ja! I fanen «I dag» finner du stilartknapper: «Alle», «Klassisk / Felleski» og «Skøyting». Hvis du skal ha en skøytetur, filtrerer du på Skøyting for å se hvilket skøytepar i stallen som glir best under dagens forhold."
  },
  {
    category: "skivelger",
    categoryLabel: "Skivelger & Føre",
    question: "Hvordan endrer jeg sted for Yr-vær og smøretips?",
    answer: "I Yr-værlinjen øverst kan du enten velge et lagret sted fra nedtrekksmenyen, trykke «Sted» for å søke opp hvilken som helst skiløype, bygd eller kommune i Norge, eller trykke posisjonsknappen for automatisk GPS-posisjonering."
  },
  {
    category: "bindinger",
    categoryLabel: "Bindinger (Move / Shift)",
    question: "Hva gjør Move/Shift-bindingjustering (+1, 0, -1)?",
    answer: "Flyttbare bindinger lar deg fintune skiens egenskaper underveis:\n• Posisjon +1 eller +2: Flytter vekten forover for enklere og tryggere feste (ideelt på felleski i motbakker eller trå snø).\n• Posisjon -1 eller -2: Flytter vekten bakover for overlegen glid og høyere toppfart i stakepartier og unnabakker.\n• Posisjon 0: Nøytralt balansepunkt satt fra fabrikk."
  },
  {
    category: "smoring",
    categoryLabel: "Smøring & Felleski",
    question: "Hvordan beregnes smøre- og glidertipsene?",
    answer: "Tipsene baserer seg på offisielle smøreprofiler for temperatur og luftfuktighet fra Yr. For felleski gis råd om rens og anti-ice for å hindre kladding ved nullføre. For klassiske ski anbefales tørrvoks eller klisterdekke. Glidertipsene inkluderer hardhet (Swix PS5-PS10 / Marathon) og manuell rilling."
  },
  {
    category: "skikort",
    categoryLabel: "Skikort & Familie",
    question: "Hva er Digitalt Skikort og familieoverføring?",
    answer: "Hvert skipar har et unikt digitalt pass med alle måleverdier, loggførte smøringer, slip og Strava-kilometer. Du kan dele koden ved videresalg på Finn/bruktmarked, eller flytte et skipar internt til et annet familiemedlem (f.eks. junior) med full historikk intakt."
  },
  {
    category: "strava",
    categoryLabel: "Strava-synkronisering",
    question: "Hvordan fungerer Strava-logging med #tag?",
    answer: "Hver ski har en unik emneknagg (f.eks. #speedmax eller #redline). Når du laster opp en økt til Strava, inkluderer du denne taggen i tittelen på økten (f.eks. «Sjusjøen rundt #speedmax»). Når du trykker «Synkroniser Strava», finner SkiPark Pro økten og legger kilometerne direkte inn på det aktuelle paret."
  },
  {
    category: "strava",
    categoryLabel: "Strava-synkronisering",
    question: "Hvordan fungerer Strava-synkroniseringen?",
    answer: "Når du kobler til din personlige Strava-konto, henter SkiPark Pro dine nylige ski- og treningsøkter. Appen leser tittelen på økten, gjenkjenner emneknaggen (#tag) som tilhører skiparet ditt, og legger automatisk til kilometerne og loggfører turen i skiens vedlikeholdslogg."
  }
];

const INITIAL_SKIS = [
  {
    id: "ski-1",
    isDemo: true,
    memberId: "m-1",
    skiNumber: "#01",
    tag: "#speedmax",
    brand: "Fischer",
    model: "Speedmax 3D Skate Plus",
    type: "Skate",
    camberType: "Kald / Fast underlag",
    tempOptimalMin: -8,
    tempOptimalMax: -2,
    bindingShift: "0",
    lengthCm: 191,
    weightKgMin: 72,
    weightKgMax: 88,
    grind: "P5-1 Allround Minus",
    hbw: 1.35,
    fbw: 0.30,
    stravaKm: 142.5,
    thumbnailUrl: null,
    receiptUrl: null,
    notes: "Stabil og god birkenski.",
    maintenanceLog: [
      { date: "2025-01-15", title: "Mettet med Swix Marathon", type: "Glid" }
    ]
  },
  {
    id: "ski-2",
    isDemo: true,
    memberId: "m-1",
    skiNumber: "#02",
    tag: "#redline",
    brand: "Madshus",
    model: "Redline 3.0 Classic Cold",
    type: "Klassisk",
    camberType: "Tørrvoks / Kald",
    tempOptimalMin: -15,
    tempOptimalMax: -2,
    bindingShift: "+1",
    lengthCm: 207,
    weightKgMin: 78,
    weightKgMax: 88,
    grind: "M61 Kald",
    hbw: 1.16,
    fbw: 0.19,
    pocketFrontCm: 38,
    pocketRearCm: 16,
    stravaKm: 88.0,
    thumbnailUrl: null,
    receiptUrl: null,
    notes: "Tørrvoksski med godt slipp.",
    maintenanceLog: [
      { date: "2025-02-02", title: "Rode B17 + Swix VP45", type: "Feste" }
    ]
  }
];

function RacingSkiLogo({ size = 46 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <defs>
        <linearGradient id="skiGrad1" x1="18" y1="84" x2="88" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="60%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#ff5500" />
        </linearGradient>
        <linearGradient id="skiGrad2" x1="28" y1="88" x2="94" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="92" height="92" rx="22" fill="#0f172a" />
      <rect x="4" y="4" width="92" height="92" rx="22" stroke="#334155" strokeWidth="2" />
      <path d="M16 86 L74 24 Q82 15 90 18" stroke="url(#skiGrad1)" strokeWidth="6.5" strokeLinecap="round" />
      <path d="M26 90 L82 28 Q88 21 95 24" stroke="url(#skiGrad2)" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="44" y1="56" x2="55" y2="44" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      <line x1="52" y1="62" x2="63" y2="50" stroke="#f8fafc" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}

function getPossessiveTitle(member, user) {
  if (!member) return "Din skipark";
  if (member.name === "Meg") return "Din skipark";
  const firstName = user?.user_metadata?.full_name?.split(" ")[0];
  if (firstName && member.name.toLowerCase() === firstName.toLowerCase()) return "Din skipark";
  const name = member.name.trim();
  const lastChar = name.slice(-1).toLowerCase();
  if (lastChar === 's' || lastChar === 'z' || lastChar === 'x') return `${name}’ skipark`;
  return `${name}s skipark`;
}

const CONDITION_GROUPS = [
  {
    key: "temp",
    label: "Temperatur",
    options: [
      { id: "veldig_kald", label: "Under -10°C" },
      { id: "kald", label: "-10 til -4°C" },
      { id: "mild", label: "-4 til -1°C" },
      { id: "null", label: "Rundt 0°C" },
      { id: "pluss", label: "Plussgrader" }
    ]
  },
  {
    key: "snow",
    label: "Snøtype",
    options: [
      { id: "nysno", label: "Nysnø" },
      { id: "finkornet", label: "Finkornet / tørr" },
      { id: "omdannet", label: "Omdannet / kornet" },
      { id: "kunstsno", label: "Kunstsnø" },
      { id: "vat", label: "Våt / slaps" },
      { id: "is", label: "Is / skare" }
    ]
  },
  {
    key: "humidity",
    label: "Fuktighet",
    options: [
      { id: "torr", label: "Tørr (<65%)" },
      { id: "normal", label: "Normal (65–85%)" },
      { id: "fuktig", label: "Fuktig (>85%)" }
    ]
  },
  {
    key: "track",
    label: "Spor",
    options: [
      { id: "hardt", label: "Hardt / fast" },
      { id: "los", label: "Løst / mykt" },
      { id: "trikkeskinner", label: "Faste trikkeskinner" },
      { id: "oppkjort", label: "Oppkjørt / sukkersnø" }
    ]
  }
];

function normalizeConditionMap(raw) {
  return {
    temp: Array.isArray(raw?.temp) ? raw.temp : [],
    snow: Array.isArray(raw?.snow) ? raw.snow : [],
    humidity: Array.isArray(raw?.humidity) ? raw.humidity : [],
    track: Array.isArray(raw?.track) ? raw.track : []
  };
}

function createEmptyNewSkiData(discipline = "langrenn") {
  const cleanDisc = discipline === "alpint" ? "alpint" : discipline === "topptur" ? "topptur" : "langrenn";
  return {
    discipline: cleanDisc,
    skiNumber: "",
    nickname: "",
    brand: "",
    model: "",
    type: cleanDisc === "langrenn" ? "Klassisk" : (cleanDisc === "topptur" ? "Topptur" : "Alpint"),
    alpineCategory: cleanDisc === "topptur" ? "Topptur" : "",
    tag: "",
    camberType: "",
    lengthCm: "",
    waistMm: "",
    radiusM: "",
    bindingType: "",
    edgeAngleDeg: "",
    baseAngleDeg: "",
    skiDays: "",
    preferredSurface: "",
    weightKgMin: "",
    weightKgMax: "",
    tempOptimalMin: "",
    tempOptimalMax: "",
    grind: "",
    hbw: "",
    fbw: "",
    pocketFrontCm: "",
    pocketRearCm: "",
    goodOn: normalizeConditionMap(null),
    badOn: normalizeConditionMap(null),
    ...createEmptyPurchaseFields(),
    notes: ""
  };
}

function parseOptionalNumber(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function normalizeHashToken(val) {
  const s = String(val || "").trim();
  if (!s) return "";
  return s.startsWith("#") ? s : `#${s}`;
}

function getTempBucket(temp) {
  if (typeof temp !== "number" || !Number.isFinite(temp)) return null;
  if (temp < -10) return "veldig_kald";
  if (temp < -4) return "kald";
  if (temp < -1) return "mild";
  if (temp <= 1) return "null";
  return "pluss";
}

function getHumidityBucket(humidity) {
  if (typeof humidity !== "number" || !Number.isFinite(humidity)) return null;
  if (humidity < 65) return "torr";
  if (humidity <= 85) return "normal";
  return "fuktig";
}

function getConditionLabel(groupKey, id) {
  const group = CONDITION_GROUPS.find(g => g.key === groupKey);
  const opt = group?.options.find(o => o.id === id);
  return opt?.label || id;
}

function getStorageScope(account) {
  if (!account || !account.id) return null;
  if (account.id === "demo-user") return "demo";
  return `user_${String(account.id).replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

function getScopedKey(scope, name) {
  return `skipark_scope_${scope}_${name}`;
}

function getSpotKey(spot) {
  if (!spot) return "";
  return `${Number(spot.lat).toFixed(4)},${Number(spot.lon).toFixed(4)}`;
}

function getNextSkiNumber(existingSkisForMember) {
  let maxNum = 0;
  existingSkisForMember.forEach(s => {
    const m = String(s.skiNumber || "").match(/(\d+)/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  const next = maxNum + 1;
  return `#${String(next).padStart(2, "0")}`;
}

function validateSkiInput(input, allSkis, memberId, excludeId = null) {
  if (!String(input.brand || "").trim()) return "Merke må fylles ut.";
  if (!String(input.model || "").trim()) return "Modell må fylles ut.";

  const minW = parseOptionalNumber(input.weightKgMin);
  const maxW = parseOptionalNumber(input.weightKgMax);
  if (Number.isNaN(minW) || Number.isNaN(maxW)) return "Vekt må være gyldige tall.";
  if (minW !== null && maxW !== null && minW > maxW) return "Min vekt kan ikke være høyere enn maks vekt.";

  const minT = parseOptionalNumber(input.tempOptimalMin);
  const maxT = parseOptionalNumber(input.tempOptimalMax);
  if (Number.isNaN(minT) || Number.isNaN(maxT)) return "Temperatur må være gyldige tall.";
  if (minT !== null && maxT !== null && minT > maxT) return "Min temperatur kan ikke være høyere enn maks temperatur.";

  const len = parseOptionalNumber(input.lengthCm);
  if (Number.isNaN(len)) return "Lengde må være et gyldig tall.";
  const hbw = parseOptionalNumber(input.hbw);
  const fbw = parseOptionalNumber(input.fbw);
  if (Number.isNaN(hbw) || Number.isNaN(fbw)) return "HBW/FBW må være gyldige tall.";
  const pFront = parseOptionalNumber(input.pocketFrontCm);
  const pRear = parseOptionalNumber(input.pocketRearCm);
  if (Number.isNaN(pFront) || Number.isNaN(pRear)) return "Smørelomme må være gyldige tall.";

  const sameMemberSkis = allSkis.filter(s => s.id !== excludeId && (s.memberId === memberId));
  const rawNum = normalizeHashToken(input.skiNumber);
  if (rawNum) {
    const dupNum = sameMemberSkis.find(s => normalizeHashToken(s.skiNumber).toLowerCase() === rawNum.toLowerCase());
    if (dupNum) return `Parnummer ${rawNum} er allerede i bruk for denne løperen (${dupNum.brand} ${dupNum.model}).`;
  }

  const rawTag = normalizeHashToken(input.tag);
  if (rawTag) {
    const dupTag = sameMemberSkis.find(s => normalizeHashToken(s.tag).toLowerCase() === rawTag.toLowerCase());
    if (dupTag) return `Strava-tag ${rawTag} er allerede i bruk for denne løperen (${dupTag.brand} ${dupTag.model}).`;
  }

  return null;
}

function hasMeasuredData(ski) {
  return ski.hbw !== null && ski.hbw !== undefined && ski.hbw !== "" ||
    ski.fbw !== null && ski.fbw !== undefined && ski.fbw !== "" ||
    ski.pocketFrontCm !== null && ski.pocketFrontCm !== undefined && ski.pocketFrontCm !== "" ||
    ski.pocketRearCm !== null && ski.pocketRearCm !== undefined && ski.pocketRearCm !== "";
}

function formatRange(min, max, unit) {
  const hasMin = min !== null && min !== undefined && min !== "";
  const hasMax = max !== null && max !== undefined && max !== "";
  if (hasMin && hasMax) return `${min}–${max} ${unit}`;
  if (hasMin) return `fra ${min} ${unit}`;
  if (hasMax) return `opptil ${max} ${unit}`;
  return "Ikke oppgitt";
}

function ConditionChipEditor({ title, accentColor, bgActive, borderActive, textActive, value, oppositeValue, onChange }) {
  const current = normalizeConditionMap(value);
  const opposite = normalizeConditionMap(oppositeValue);

  const toggle = (groupKey, optId) => {
    const exists = current[groupKey].includes(optId);
    const nextGroup = exists
      ? current[groupKey].filter(id => id !== optId)
      : [...current[groupKey], optId];
    const nextOppGroup = exists ? opposite[groupKey] : opposite[groupKey].filter(id => id !== optId);
    onChange(
      { ...current, [groupKey]: nextGroup },
      { ...opposite, [groupKey]: nextOppGroup }
    );
  };

  return (
    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
      <div style={{ fontSize: '12px', fontWeight: '800', color: accentColor, marginBottom: '8px' }}>
        {title}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {CONDITION_GROUPS.map(group => (
          <div key={group.key}>
            <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '4px' }}>{group.label}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {group.options.map(opt => {
                const active = current[group.key].includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggle(group.key, opt.id)}
                    style={{
                      background: active ? bgActive : '#ffffff',
                      color: active ? textActive : '#334155',
                      border: `1px solid ${active ? borderActive : '#cbd5e1'}`,
                      borderRadius: '8px',
                      padding: '5px 9px',
                      fontSize: '11px',
                      fontWeight: active ? '800' : '600',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    {active && <Check size={11} strokeWidth={2.6} />}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function getWaxAdvice(temp, humidity, skiType) {
  if (temp === null || temp === undefined) return { kick: "Venter på temperatur fra Yr...", glide: "Allround-glider (Swix PS7)" };
  if (skiType === "Felleski") {
    let fellCare = "Swix Skin Care eller Rode Skin Cleaner.";
    if (temp >= -1) fellCare += " OBS: Bruk anti-ice for å unngå ising i fellen!";
    return { kick: `Integrert fell – ${fellCare}`, glide: temp <= -4 ? "Swix PS6 (Blå) + 0.5mm rill" : "Swix PS8 (Rød) + 1.0mm rill" };
  }
  if (skiType === "Skate") {
    if (temp <= -10) return { kick: "Ingen (Skøyteski)", glide: "Swix PS5 (Turkis). Fin 0.3mm rill/slip." };
    if (temp <= -4) return { kick: "Ingen (Skøyteski)", glide: "Swix PS6 / Marathon. 0.5mm rett rill." };
    if (temp <= 0) return { kick: "Ingen (Skøyteski)", glide: "Swix PS7 / Pure Race Rød. 0.75mm rill." };
    return { kick: "Ingen (Skøyteski)", glide: "Swix PS10 (Gul). 1.0mm til 2.0mm grov rill." };
  }
  if (temp < -12) return { kick: "Swix VG30 / Grønn. Korkes godt.", glide: "Swix PS5 (Kald). Fin rill." };
  if (temp <= -7) return { kick: "Swix VP30 / Blå Super. 4–5 tynne lag.", glide: "Swix PS6 (Blå). 0.5mm rill." };
  if (temp <= -2) return { kick: "Swix VP45 / Rode B17.", glide: "Swix Marathon / Rode R20." };
  if (temp <= 0.5) return { kick: humidity > 85 ? "Swix VP65 / Klisterdekke." : "Swix VP55.", glide: "Swix PS8 / Rød. 1.0mm rill." };
  return { kick: "Klisterføre: Rode Multigrade eller Swix Universal.", glide: "Swix PS10 / Gul. Grov rill." };
}

function parseSkiselectorOcrText(rawText) {
  const text = (rawText || "").replace(/,/g, '.');
  const d = {};

  const weightMatch = text.match(/(?:Skier\s*weight|weight|Vekt)[\s:]*(\d{2,3})\s*[-–]\s*(\d{2,3})\s*kg/i);
  if (weightMatch) {
    d.weightKgMin = Number(weightMatch[1]);
    d.weightKgMax = Number(weightMatch[2]);
  }

  const hojdMatch = text.match(/H[oö]jd\s*=\s*(\d+\.\d{1,2})\s*mm\s*(\d+\.\d{1,2})\s*mm/i);
  if (hojdMatch) {
    d.hbw = hojdMatch[1];
    d.fbw = hojdMatch[2];
  } else {
    const hbwM = text.match(/HBW[\s:=]*([0-2]\.\d{1,2})/i) || text.match(/H[oö]jd[\s:=]*([0-2]\.\d{1,2})/i);
    if (hbwM) d.hbw = hbwM[1];

    const fbwM = text.match(/FBW[\s:=]*(0\.\d{1,2})/i);
    if (fbwM) d.fbw = fbwM[1];
  }

  const lengthMatch = text.match(/\b(18[0-9]|19[0-9]|20[0-9]|21[0])\b/);
  if (lengthMatch) d.lengthCm = Number(lengthMatch[1]);

  const frontM = text.match(/[-–](\d{2})\s*cm/);
  if (frontM) d.pocketFrontCm = frontM[1];

  const rearM = text.match(/\+(\d{2})\s*cm/);
  if (rearM) d.pocketRearCm = rearM[1];

  if (/madshus/i.test(text)) d.brand = "Madshus";
  else if (/kästle|kaestle/i.test(text)) d.brand = "Kästle";
  else if (/fischer/i.test(text)) d.brand = "Fischer";
  else if (/rossignol/i.test(text)) d.brand = "Rossignol";
  else if (/atomic/i.test(text)) d.brand = "Atomic";
  else if (/salomon/i.test(text)) d.brand = "Salomon";

  return d;
}

function parseQRorBarcodeData(input) {
  const text = (input || "").replace(/,/g, '.');
  const d = {};

  try {
    if (text.includes("?") || text.startsWith("http")) {
      const url = new URL(text);
      if (url.searchParams.get("hbw")) d.hbw = url.searchParams.get("hbw");
      if (url.searchParams.get("fbw")) d.fbw = url.searchParams.get("fbw");
      if (url.searchParams.get("front")) d.pocketFrontCm = url.searchParams.get("front");
      if (url.searchParams.get("rear")) d.pocketRearCm = url.searchParams.get("rear");
      if (url.searchParams.get("length")) d.lengthCm = Number(url.searchParams.get("length"));
      if (url.searchParams.get("weight")) {
        const w = Number(url.searchParams.get("weight"));
        d.weightKgMin = w - 5;
        d.weightKgMax = w + 5;
      }
    }
  } catch(e) {}

  const hbwM = text.match(/HBW[:=\s]*([0-1]\.\d{2})/i) || text.match(/\b(1\.\d{2})\b/);
  if (hbwM && !d.hbw) d.hbw = hbwM[1];

  const fbwM = text.match(/FBW[:=\s]*(0\.\d{2})/i) || text.match(/\b(0\.\d{2})\b/);
  if (fbwM && !d.fbw) d.fbw = fbwM[1];

  const lenM = text.match(/\b(18[0-9]|19[0-9]|20[0-9]|21[0])\b/);
  if (lenM && !d.lengthCm) d.lengthCm = Number(lenM[1]);

  const wRange = text.match(/(\d{2,3})\s*[-–/]\s*(\d{2,3})\s*(?:kg)?/i);
  if (wRange && !d.weightKgMin) {
    d.weightKgMin = Number(wRange[1]);
    d.weightKgMax = Number(wRange[2]);
  }

  if (/kästle|kaestle/i.test(text)) d.brand = "Kästle";
  else if (/fischer/i.test(text)) d.brand = "Fischer";
  else if (/madshus/i.test(text)) d.brand = "Madshus";
  else if (/atomic/i.test(text)) d.brand = "Atomic";
  else if (/rossignol/i.test(text)) d.brand = "Rossignol";

  return d;
}

async function runClientOcr(imageFile, onProgress) {
  if (typeof window === 'undefined') return "";

  if (!window.Tesseract) {
    onProgress("Laster OCR-modul i nettleser...");
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  onProgress("Analyserer piksler og måleverdier...");
  const worker = await window.Tesseract.createWorker('eng');
  const ret = await worker.recognize(imageFile);
  await worker.terminate();
  return ret.data.text;
}

function compressImage(file, maxWidth = 1200, maxHeight = 1200, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64Data = dataUrl.split(',')[1];
        resolve({ base64: base64Data, mimeType: 'image/jpeg', previewUrl: dataUrl });
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

function TrackStats({ski}) {
  const log = ski.maintenanceLog || [];
  const days = new Set(log.filter(x=>x.date && ['Økt','Erfaring per tur'].includes(x.type)).map(x=>String(x.date).slice(0,10)));
  const prep = log.filter(x=>x.date && ['Glider / Feste','Håndstruktur','Slip'].includes(x.type)).map(x=>String(x.date)).sort().pop();
  return <p style={{fontSize:13,margin:'8px 0'}}>Loggede skidager: {days.size} · Siste prepp: {prep || 'Ikke registrert'}</p>;
}
function MountainToday({
  pairs,
  discipline,
  open,
  register,
  temp,
  humidity,
  snowType,
  activeMemberId,
  surface: controlledSurface,
  onSurfaceChange,
  isWeatherReady = false,
  storedSkiId = null,
  onSelectSki = null,
  onResetSki = null,
  todayIso = null
}) {
  const [localSurface, setLocalSurface] = useState('');
  const surface = controlledSurface !== undefined ? controlledSurface : localSurface;
  const setSurface = (val) => {
    setLocalSurface(val);
    if (onSurfaceChange) onSurfaceChange(val);
  };
  const date = todayIso || getOsloTodayIso();
  const button = {minHeight:44, borderRadius:12, border:'1px solid #cbd5e1', fontWeight:700, background:'white', color:'#0c2941', padding:'8px 10px', cursor:'pointer'};
  const card = {padding:16, background:'white', borderRadius:18, border:'1px solid #dbe5eb', display:'grid', gap:12, minWidth:0, overflowWrap:'anywhere'};
  const conds = {
    surface,
    airTempC: typeof temp === 'number' && Number.isFinite(temp) ? temp : null,
    humidity: typeof humidity === 'number' && Number.isFinite(humidity) ? getHumidityBucketValue(humidity) : '',
    snowType: snowType || ''
  };
  const ranked = pairs.map((s, origIdx) => {
    const match = surface && (String(s.preferredSurface || '').toLowerCase().includes(surface.toLowerCase()) || (surface==='Løst' && /pudder|løssnø/.test(String(s.preferredSurface).toLowerCase())));
    const category = surface==='Løst' ? /freeride/i : surface==='Preparert' ? /^(SL|GS|allmountain)$/i : surface==='Hardt' ? /^(SL|GS)$/i : null;
    const fit = category?.test(s.alpineCategory || '');
    const baseScore = match ? 2 : fit ? 1 : 0;
    const reason = match ? 'Matcher registrert underlag' : 'Basert på kategori ' + (s.alpineCategory || discipline);
    const experienceInsight = evaluateSkiExperience(s, conds, {
      baseScore,
      todayIso: date,
      activeMemberId,
      expectedDiscipline: getSkiDiscipline(s)
    });
    return {
      s,
      baseScore,
      score: experienceInsight.finalScore ?? baseScore,
      experienceInsight,
      reason,
      origIdx
    };
  }).sort((a,b) => {
    if (Math.abs(b.score - a.score) > 0.001) return b.score - a.score;
    return a.origIdx - b.origIdx;
  });

  const recommendedEntry = ranked[0] || null;
  const resolved = resolveTodayActiveSki({
    rankedSkis: ranked.map((r) => r.s),
    recommendedSki: recommendedEntry?.s || null,
    storedSkiId
  });
  const selectedSki = resolved.activeSki;
  const isManual = resolved.isManualSelection;
  const mountainWax = buildTodayWaxAdvice(selectedSki, {
    temp,
    humidity,
    snowType,
    surface,
    isWeatherReady,
    todayIso: date
  });

  return <>
    <section style={card}>
      <strong>Underlag i dag</strong>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2, minmax(0,1fr))',gap:6}}>{['Preparert','Hardt','Isete','Løst'].map(x=><button key={x} type="button" aria-pressed={surface===x} style={{...button,background:surface===x?'#0c2941':'white',color:surface===x?'white':'#0c2941'}} onClick={()=>setSurface(surface===x?'':x)}>{x}</button>)}</div>
      {isManual && onResetSki && (
        <button type="button" onClick={onResetSki} style={{...button,background:'#f0f9ff',borderColor:'#bae6fd',color:'#0369a1',fontSize:13}}>
          Bruk anbefalt par ({formatSkiDisplayName(resolved.recommendedSki)})
        </button>
      )}
    </section>

    {selectedSki && (
      <section key={mountainWax.selectionStamp} style={{...card,border:'1.5px solid #bae6fd'}}>
        <strong style={{fontSize:15,color:'#0c2941'}}>{mountainWax.title}</strong>
        {mountainWax.hasWeather && mountainWax.glideSection && (
          <div style={{background:'#eff6ff',border:'1px solid #bfdbfe',borderRadius:12,padding:12}}>
            <div style={{fontSize:11,fontWeight:800,color:'#1e40af',marginBottom:4}}>{mountainWax.glideSection.label}</div>
            <div style={{fontSize:14,fontWeight:700,color:'#0f172a'}}>{mountainWax.glideSection.text}</div>
          </div>
        )}
        {mountainWax.pairNotes.length > 0 && (
          <div style={{fontSize:12,color:'#334155',display:'grid',gap:3}}>
            {mountainWax.pairNotes.map((note, idx) => <div key={idx}>{note}</div>)}
          </div>
        )}
        {mountainWax.missingBasis.length > 0 && (
          <div style={{fontSize:12,color:'#475569',background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:10,padding:'8px 10px',display:'grid',gap:2}}>
            <strong style={{fontSize:11,color:'#64748b'}}>Manglende grunnlag</strong>
            {mountainWax.missingBasis.map((msg, idx) => <div key={idx}>{msg}</div>)}
          </div>
        )}
      </section>
    )}

    {ranked.length === 0 ? (
      <section style={card}>
        <div style={{fontSize:14,color:'#475569'}}>Ingen tilgjengelige par i {discipline.toLowerCase()}.</div>
      </section>
    ) : ranked.map(({s,score,reason,experienceInsight}, idx)=>{
      const isBest = idx === 0 && pairs.length > 1;
      const isSelected = selectedSki?.id === s.id;
      const logs=(s.maintenanceLog || []).filter(x=>x.date && x.date<=date).sort((a,b)=>b.date.localeCompare(a.date));
      const days=new Set(logs.filter(x=>x.type==='Skidag / Notat').map(x=>x.date));
      const prep=logs.find(x=>['Gliding','Kantarbeid','Slip'].includes(x.type));
      const since=type=>{const last=logs.find(x=>x.type===type); return last ? [...days].filter(d=>d>last.date).length : 'Ukjent'};
      return <article key={s.id} style={{...card,border:isSelected?'2px solid #0d9488':'1px solid #dbe5eb',background:isSelected?'#f0fdfa':'white'}}>
        <div style={{display:'flex',flexWrap:'wrap',gap:6,alignItems:'center'}}>
          {isSelected && (
            <span style={{display:'inline-flex',alignItems:'center',gap:4,background:'#0d9488',color:'white',padding:'3px 9px',borderRadius:8,fontSize:11,fontWeight:800}}>
              <Check size={12} />
              <span>Valgt i dag</span>
            </span>
          )}
          {isBest && (
            <span style={{display:'inline-flex',alignItems:'center',gap:4,background:'#e0f2fe',color:'#0c2941',border:'1px solid #bae6fd',padding:'3px 9px',borderRadius:8,fontSize:11,fontWeight:800}}>
              <span>Best treff</span>
            </span>
          )}
        </div>
        {isBest && score>0 && <div style={{fontSize:12,fontWeight:700,color:'#0f766e'}}>{reason}{experienceInsight.matchCount > 0 ? ' + erfaring' : ''}</div>}
        <div><small>{discipline} · {s.skiNumber}</small><h3 style={{margin:'4px 0'}}>{s.brand} {s.model}</h3>{s.nickname && <div style={{fontSize:12,fontWeight:700,color:'#0f766e'}}>«{s.nickname}»</div>}</div>
        <ExperienceInsightCard insight={experienceInsight} ski={s} variant="light" />
        <div style={{fontSize:14}}>Siste prepp · {prep ? prep.type+' '+prep.date : 'Ikke registrert'}</div>
        <div style={{display:'grid',gap:6,background:'#f1f5f9',padding:12,borderRadius:12,fontSize:13}}><b>{s.skiDays || 0} skidager</b>{['Gliding','Kantarbeid'].map(type=><div key={type}>Loggede dager siden {type.toLowerCase()} · {since(type)}</div>)}</div>
        {pairs.length > 1 && !isSelected && onSelectSki && (
          <button type="button" style={{...button,background:'#f0f9ff',borderColor:'#bae6fd',color:'#0369a1'}} onClick={() => onSelectSki(s.id)}>
            Velg dette paret
          </button>
        )}
        {pairs.length > 1 && !isSelected && isBest && onResetSki && (
          <button type="button" style={{...button,background:'white',borderColor:'#0d9488',color:'#0f766e'}} onClick={onResetSki}>
            Bruk anbefalt par
          </button>
        )}
        <button type="button" disabled={days.has(date)} style={{...button,background:days.has(date)?'#e0f2f1':'#0c2941',color:days.has(date)?'#115e59':'white'}} onClick={()=>register(s.id,date)}>{days.has(date)?'Skidag registrert i dag':'Registrer dagens skidag'}</button>
        <button type="button" style={button} onClick={()=>open(s.id)}>Se skikort</button>
      </article>;
    })}
  </>;
}

function SkiDisciplinesLine() {
  return <div style={{textAlign:'center',color:'#0f766e',fontSize:14,fontWeight:750,lineHeight:1.6}}>Langrenn · Alpint · Topptur</div>;
}

function SponsorCredit({compact=false}) {
  return <div style={{textAlign:compact?'left':'center',fontSize:compact?10:12,lineHeight:1.4,color:'#64748b',whiteSpace:'nowrap',margin:compact?'2px 0 0':'-4px 0 14px'}}>powered by <strong style={{color:'#475569',fontWeight:650}}>Club7sjøen</strong></div>;
}

function LocalSnow({spot,tour,xc,apply,current}) {
 const [warning,W]=useState(null),[rows,R]=useState(null),[tick,T]=useState(0);
 const lat=+Number(spot.lat).toFixed(3),lon=+Number(spot.lon).toFixed(3);
 const day=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Oslo'});
 useEffect(()=>{
  let live=true;const ctrl=new AbortController();const limit=setTimeout(()=>ctrl.abort(),15000);
  const refresh=()=>{if(!document.hidden)T(n=>n+1)};
  const timer=setInterval(refresh,900000);const midnight=setInterval(()=>{if(new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Oslo'})!==day){W(null);T(n=>n+1)}},30000);document.addEventListener('visibilitychange',refresh);
  async function read(url,opts={}){const res=await fetch(url,{...opts,cache:'no-store',signal:ctrl.signal});if(!res.ok)throw Error();const a=await res.json();if(!Array.isArray(a))throw Error();return a}
  W(null);R(null);
  if(tour)read('https://api01.nve.no/hydrology/forecast/avalanche/v6.3.2/api/AvalancheWarningByCoordinates/Detail/'+[lat,lon,1,day,day].join('/')).then(a=>{if(live)W(a.find(x=>x.ValidFrom?.startsWith(day)&&x.ValidTo?.slice(0,10)>=day&&x.RegionName&&+x.DangerLevel>=1&&+x.DangerLevel<=5)||false)}).catch(()=>live&&W(false));
  const dx=15/(111*Math.cos(lat*Math.PI/180));
  read('https://api.regobs.no/v5/Search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({SelectedGeoHazards:[10],LangKey:1,FromDtObsTime:new Date(Date.now()-48*3600000).toISOString(),NumberOfRecords:40,Extent:{TopLeft:{Latitude:lat+.14,Longitude:lon-dx},BottomRight:{Latitude:lat-.14,Longitude:lon+dx}}})}).then(a=>{
   const data=a.map(x=>{const p=x.ObsLocation||{},s=x.SnowSurfaceObservation||{},time=Date.parse(x.DtObsTime),km=111.2*Math.hypot(lat-p.Latitude,(lon-p.Longitude)*Math.cos(lat*Math.PI/180));
   const surface=[s.SnowSurfaceName,s.SurfaceWaterContentName].filter(v=>v&&v!=='Ikke observert').join(' · ');
   const id=/våt|sørpe|slaps/i.test(surface)?'vat':/skare|islag/i.test(surface)?'is':/nysnø/i.test(surface)?'nysno':/grovkorn|smelteform/i.test(surface)?'omdannet':/finkorn/i.test(surface)?'finkornet':'';
   return {time,km,surface,id,height:p.Height,reg:x.RegId}}).filter(x=>x.surface&&x.km<=15&&x.time<=Date.now()&&Date.now()-x.time<=48*3600000).sort((a,b)=>b.time-a.time).slice(0,3);if(live)R(data)
  }).catch(()=>live&&R(false));
  return ()=>{live=false;ctrl.abort();clearTimeout(limit);clearInterval(midnight);clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
 },[lat,lon,tour,tick,day]);
 const link='https://www.varsom.no/snoskred/'+(warning?'varsling/varsel/'+encodeURIComponent(warning.RegionName)+'/'+day:'');
 const card={background:'#fff',border:'1px solid #dce6eb',borderRadius:16,padding:15,fontSize:14,lineHeight:1.5,color:'#102c42'};
 return <>{tour&&<section style={{...card,borderLeft:'4px solid #b45309'}}><strong>Regionalt snøskredvarsel · {warning?.RegionName||spot.name}</strong>
 {warning?<><h3 style={{margin:'6px 0'}}>Faregrad {warning.DangerLevelName}</h3><small>Gjelder {day} · Publisert {warning.PublishTime?.slice(0,16).replace('T',' ')}</small>
 <p>{warning.MainText}</p>{warning.EmergencyWarning&&<strong>{warning.EmergencyWarning}</strong>}
 {warning.AvalancheProblems?.map((p,i)=><div key={i}>• {p.AvalancheProblemTypeName}</div>)}
 <details><summary>Skredfare og snødekke</summary><p>{warning.AvalancheDanger}</p><p>{warning.SnowSurface}</p></details>
 <p>Utdrag for hele regionen. Les hele varselet og vurder terrenget lokalt før turen.</p></>:<p>{warning===null?'Henter dagens varsel …':'Dagens varsel er utilgjengelig. Skredfaren er ukjent.'}</p>}
 <a href={link} target="_blank" rel="noopener noreferrer">{warning?"Les hele varselet på Varsom ↗":"Sjekk Varsom ↗"}</a><div><small>Varsler fra Snøskredvarslingen i Norge og www.varsom.no</small></div></section>}
 <details style={card}><summary style={{cursor:'pointer',fontWeight:750}}>Snø ved {spot.name} · {rows===null?'Henter …':rows===false?'Utilgjengelig':rows.length?rows.length+(rows.length===1?' observasjon':' observasjoner'):'Ingen ferske data'}</summary>
 <p>Regobs · siste 48 timer innen 15 km. Forhold i fjellet kan avvike fra preparerte spor.</p>
 {rows&&rows.map(x=><div key={x.reg} style={{borderTop:'1px solid #e1eaed',padding:'10px 0'}}><b>{x.surface}</b><div>{x.km.toFixed(1)} km unna {x.height!=null?'· '+x.height+' moh.':''}</div><a target="_blank" rel="noopener noreferrer" href={'https://www.regobs.no/registration/'+x.reg}>{new Date(x.time).toLocaleString('nb-NO',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Oslo'})} ↗</a>
 {xc&&x.id&&x.km<=5&&Date.now()-x.time<12*3600000&&<div><small>Stemmer det med sporet ditt?</small><br/><button type="button" disabled={current===x.id} onClick={()=>{if(Date.now()-x.time<12*3600000)apply(x.id);else T(t=>t+1)}} style={{padding:10,borderRadius:10,background:'#def6ef',border:0,color:'#065f56'}}>{current===x.id?'Valgt':'Bruk for ski og smøring'} · {CONDITION_GROUPS.find(g=>g.key==='snow').options.find(o=>o.id===x.id)?.label}</button></div>}</div>)}
 <a href="https://www.regobs.no/" target="_blank" rel="noopener noreferrer">Varsom Regobs ↗</a> · <button type="button" onClick={()=>T(t=>t+1)}>Oppdater</button></details></>
}

export default function Home() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Auth
  const [authMode, setAuthMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMessage, setAuthMessage] = useState({ text: "", type: "" });
  const [authLoading, setAuthLoading] = useState(false);

  // Strava
  const [stravaConnected, setStravaConnected] = useState(false);
  const [stravaToken, setStravaToken] = useState(null);
  const [stravaAthlete, setStravaAthlete] = useState(null);
  const [stravaSyncing, setStravaSyncing] = useState(false);
  const [showStravaModal, setShowStravaModal] = useState(false);
  const [showStravaConfigModal, setShowStravaConfigModal] = useState(false);
  const [customClientId, setCustomClientId] = useState("");
  const [customClientSecret, setCustomClientSecret] = useState("");
  const [unassignedActivities, setUnassignedActivities] = useState([]);

  // PWA install, offline-status & sikker SW-registrering
  const pwa = usePWAState();

  // Hjelpe-modal
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [faqSearchQuery, setFaqSearchQuery] = useState("");
  const [faqCategory, setFaqCategory] = useState("all");
  const [expandedFaq, setExpandedFaq] = useState(null);

  // Skikort & Eierskifte
  const [passportModalSki, setPassportModalSki] = useState(null);
  const [showImportPassportModal, setShowImportPassportModal] = useState(false);
  const [passportInputText, setPassportInputText] = useState("");
  const [importSkiId, setImportSkiId] = useState("");
  const [importPinCode, setImportPinCode] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [transferTargetMemberId, setTransferTargetMemberId] = useState("");
  const [passportTransferLoading, setPassportTransferLoading] = useState(false);
  const [passportCopiedLink, setPassportCopiedLink] = useState(false);
  const [passportCopiedPin, setPassportCopiedPin] = useState(false);
  const [passportCopiedJson, setPassportCopiedJson] = useState(false);
  const [offerPreviewOpen, setOfferPreviewOpen] = useState(false);
  const [offerPreviewSnapshot, setOfferPreviewSnapshot] = useState(null);
  const [offerUuidCode, setOfferUuidCode] = useState("");
  const [claimCodeUuid, setClaimCodeUuid] = useState("");
  const [claimAthleteId, setClaimAthleteId] = useState("");

  // Supabase sky-synk (kun for ekte innlogget sesjon; demo forblir lokal)
  const [syncStatus, setSyncStatus] = useState("idle"); // idle | syncing | synced | conflict | error | local
  const [syncMessage, setSyncMessage] = useState("");
  const [syncLastAt, setSyncLastAt] = useState("");
  const [syncConflicts, setSyncConflicts] = useState([]);
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [migrationOffer, setMigrationOffer] = useState(null);
  const [migrationSourceData, setMigrationSourceData] = useState(null);
  const [migrationBusy, setMigrationBusy] = useState(false);
  const cloudMetaRef = useRef({ athletes: {}, skis: {}, wax: {} });
  const syncBusyRef = useRef(false);
  const membersRef = useRef([]);
  const skisRef = useRef([]);
  const preppInventoryRef = useRef({});
  const activeMemberIdRef = useRef("");

  // Redigering av eksisterende ski
  const [editingSki, setEditingSki] = useState(null);

  // Kvittering
  const [viewingReceiptUrl, setViewingReceiptUrl] = useState(null);
  const receiptFileInputRef = useRef(null);
  const [showReceiptRegister, setShowReceiptRegister] = useState(false);
  const [pendingReceipt, setPendingReceipt] = useState(null);
  const [receiptRetryState, setReceiptRetryState] = useState(null);
  const [savingNewSki, setSavingNewSki] = useState(false);
  const [receiptUploadStatus, setReceiptUploadStatus] = useState("");
  const [showSkiPhotoRegister, setShowSkiPhotoRegister] = useState(false);
  const [pendingSkiPhoto, setPendingSkiPhoto] = useState(null);
  const [skiPhotoRetryState, setSkiPhotoRetryState] = useState(null);
  const [skiPhotoUploadStatus, setSkiPhotoUploadStatus] = useState("");
  const [purchaseDetailsOpen, setPurchaseDetailsOpen] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [advisorModal, setAdvisorModal] = useState(null);
  const [duplicateNotice, setDuplicateNotice] = useState("");

  // Medlemmer
  const [members, setMembers] = useState([]);
  const [activeMemberId, setActiveMemberId] = useState("");

  useEffect(() => {
    setAdvisorModal(null);
  }, [user?.id, activeMemberId]);
  const [showAddMember, setShowAddMember] = useState(false);
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberWeight, setNewMemberWeight] = useState("");
  const [newMemberHeight, setNewMemberHeight] = useState("");
  const [newMemberBirthYear, setNewMemberBirthYear] = useState("");
  const [newMemberClub, setNewMemberClub] = useState("");
  const [addMemberError, setAddMemberError] = useState("");
  const [editingMember, setEditingMember] = useState(null);
  const [editMemberError, setEditMemberError] = useState("");
  const [showArchivedMembers, setShowArchivedMembers] = useState(false);

  // Skipark
  const [skis, setSkis] = useState([]);
  const [view, setView] = useState("recommender");
  const [prevTabForPrepp, setPrevTabForPrepp] = useState("recommender");
  const [historySkiFilter, setHistorySkiFilter] = useState("all");
  const [selectedSkiId, setSelectedSkiId] = useState(null);
  const [filter, setFilter] = useState("Alle");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("number");
  const [recommenderStyle, setRecommenderStyle] = useState("Alle");
  const [todaySnowType, setTodaySnowType] = useState("");
  const [todayTrack, setTodayTrack] = useState("");
  const [todayMountainSurface, setTodayMountainSurface] = useState("");
  const [todayPrefs,setTodayPrefs]=useState({});
  const [todayOsloIso, setTodayOsloIso] = useState(() => getOsloTodayIso());
  const [todaySkiChoices, setTodaySkiChoices] = useState({});

  useEffect(() => {
    const syncDay = () => {
      const current = getOsloTodayIso();
      setTodayOsloIso((prev) => (prev === current ? prev : current));
    };
    const timer = setInterval(syncDay, 30000);
    document.addEventListener('visibilitychange', syncDay);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', syncDay);
    };
  }, []);

  // Yr Steder
  const [spots, setSpots] = useState(DEFAULT_SPOTS);
  const [selectedSpot, setSelectedSpot] = useState(DEFAULT_SPOTS[0]);
  useEffect(()=>{setTodaySnowType('');setTodayTrack('');setTodayMountainSurface('')},[selectedSpot?.lat,selectedSpot?.lon]);
  const [showSpotModal, setShowSpotModal] = useState(false);
  const [spotSearchQuery, setSpotSearchQuery] = useState("");
  const [spotSearchResults, setSpotSearchResults] = useState([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [weatherData, setWeatherData] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherReady, setWeatherReady] = useState(false);
  const [weatherSpotKey, setWeatherSpotKey] = useState("");
  const weatherReqIdRef = useRef(0);
  const activeScopeRef = useRef(null);

  // Registrering av ny ski (tomme målefelt som standard)
  const [newSkiData, setNewSkiData] = useState(() => createEmptyNewSkiData());
  const [registerMode, setRegisterMode] = useState("search");
  const [registerError, setRegisterError] = useState("");
  const [savedSkiConfirmation, setSavedSkiConfirmation] = useState(null);
  const [editError, setEditError] = useState("");

  // Skanning & OCR
  const [isScanningCamera, setIsScanningCamera] = useState(false);
  const [cameraTarget, setCameraTarget] = useState("new");
  const [scanStatus, setScanStatus] = useState("");
  const [scanError, setScanError] = useState("");
  const [manualBarcodeInput, setManualBarcodeInput] = useState("");
  const [scanLookupCode, setScanLookupCode] = useState("");
  const [scanMatches, setScanMatches] = useState({ skis: [], prepp: [] });
  const [isOcrProcessing, setIsOcrProcessing] = useState(false);
  const [ocrStatus, setOcrStatus] = useState("");
  const videoRef = useRef(null);

  // Kataloger (lastes ved behov fra /skis.json og /prepp.json)
  const [skisCatalog, setSkisCatalog] = useState([]);
  const [skisCatalogLoading, setSkisCatalogLoading] = useState(false);
  const [skisCatalogError, setSkisCatalogError] = useState("");
  const [preppItems, setPreppItems] = useState([]);
  const [preppCatalogLoading, setPreppCatalogLoading] = useState(false);
  const [preppCatalogError, setPreppCatalogError] = useState("");
  const [preppInventory, setPreppInventory] = useState({});
  const [preppInitialQuery, setPreppInitialQuery] = useState("");

  // Detaljvisning: slip & strukturert logg
  const [logEntryType, setLogEntryType] = useState("Glider / Feste");
  const [logEntryText, setLogEntryText] = useState("");
  const [logAirTemp, setLogAirTemp] = useState("");
  const [logSnowTemp, setLogSnowTemp] = useState("");
  const [logPreppSearch, setLogPreppSearch] = useState("");
  const [grindDateInput, setGrindDateInput] = useState(() => getOsloTodayIso());
  const [grindCodeInput, setGrindCodeInput] = useState("");
  const [grindNoteInput, setGrindNoteInput] = useState("");
  const [parkDisciplineFilter, setParkDisciplineFilter] = useState("all");
  const [alpineLogType, setAlpineLogType] = useState("Kantarbeid");
  const [alpineLogDate, setAlpineLogDate] = useState(() => getOsloTodayIso());
  const [alpineLogNote, setAlpineLogNote] = useState("");

  // Erfaringslogg & redigering/sletting av logger (Trinn 1)
  const [experienceModal, setExperienceModal] = useState(null);
  const [manualLogEditModal, setManualLogEditModal] = useState(null);
  const [confirmDeleteLogKey, setConfirmDeleteLogKey] = useState(null);
  const [confirmDeleteGrindIdx, setConfirmDeleteGrindIdx] = useState(null);
  const [logActionFeedback, setLogActionFeedback] = useState("");

  // Forvalgsdatabase (Preset filter & søk)
  const [presetBrandFilter, setPresetBrandFilter] = useState("Alle");
  const [presetTypeFilter, setPresetTypeFilter] = useState("Alle");
  const [presetSearch, setPresetSearch] = useState("");

  const skiselectorFileInputRef = useRef(null);
  const qrFileInputRef = useRef(null);
  const detailSkiselectorFileInputRef = useRef(null);
  const registerBrandInputRef = useRef(null);

  const activeMembers = members.filter(m => !m.archived);
  const archivedMembers = members.filter(m => m.archived);
  const currentMember = activeMembers.find(m => m.id === activeMemberId) || getDefaultActiveMember(members) || { id: "", name: "Meg", weightKg: 75 };
  const isCloudMode = Boolean(supabase && isRealCloudUser(user));
  const [usage,setUsage]=useState(null);
  const [revision,refreshUsage]=useState(0);
  useEffect(()=>{
    if(!isCloudMode){setUsage(null);return;}
    let active=true,seq=0;
    async function record(){
      if(document.hidden)return;
      const n=++seq;
      try{
        const {data,error}=await supabase.rpc('park_usage',{connected:!!stravaConnected});
        if(active && n===seq && !error)setUsage(data?{...data,owner:user.id,time:new Date().toLocaleTimeString('nb-NO')}:null);
      }catch{}
    }
    record();document.addEventListener('visibilitychange',record);
    return ()=>{active=false;document.removeEventListener('visibilitychange',record)};
  },[isCloudMode,user?.id,stravaConnected,revision]);

  useEffect(() => { membersRef.current = members; }, [members]);
  useEffect(() => { skisRef.current = skis; }, [skis]);
  useEffect(() => { preppInventoryRef.current = preppInventory; }, [preppInventory]);
  useEffect(() => { activeMemberIdRef.current = activeMemberId; }, [activeMemberId]);

  // Isoler åpne erfarings-/slettedialoger ved bytte av konto, løper eller skipar
  useEffect(() => {
    setExperienceModal(null);
    setManualLogEditModal(null);
    setConfirmDeleteLogKey(null);
    setConfirmDeleteGrindIdx(null);
    setLogActionFeedback("");
  }, [user?.id, activeMemberId]);

  useEffect(() => {
    setConfirmDeleteLogKey(null);
    setConfirmDeleteGrindIdx(null);
    setLogActionFeedback("");
  }, [selectedSkiId, view]);

  const saveCloudMeta = (scope, meta) => {
    cloudMetaRef.current = meta;
    if (scope && typeof window !== "undefined") {
      try {
        localStorage.setItem(getScopedKey(scope, "cloud_meta"), JSON.stringify(meta));
      } catch (e) {}
    }
  };

  const applyCloudStateToLocal = (cloudState, scope, { preserveEmptyFallback = false } = {}) => {
    const meta = { athletes: {}, skis: {}, wax: {} };
    const nextMembers = [];
    for (const r of cloudState.athletes || []) {
      meta.athletes[r.id] = { updated_at: r.updated_at || null, deleted: Boolean(r.deleted) };
      if (!r.deleted) nextMembers.push(fromAthleteRow(r));
    }
    const nextSkis = [];
    for (const r of cloudState.skis || []) {
      meta.skis[r.id] = { updated_at: r.updated_at || null, deleted: Boolean(r.deleted) };
      if (!r.deleted) nextSkis.push(fromSkiRow(r));
    }
    const nextWax = {};
    for (const r of cloudState.wax || []) {
      const [key, entry] = fromWaxRow(r);
      meta.wax[key] = { id: r.id, updated_at: r.updated_at || null, deleted: Boolean(r.deleted) };
      if (!r.deleted) nextWax[key] = entry;
    }

    saveCloudMeta(scope, meta);

    if (nextMembers.length > 0 || !preserveEmptyFallback) {
      membersRef.current = nextMembers;
      setMembers(nextMembers);
      if (scope) localStorage.setItem(getScopedKey(scope, "members"), JSON.stringify(nextMembers));

      const currentActiveValid = nextMembers.find(m => m.id === activeMemberIdRef.current && !m.archived)?.id;
      const defaultActiveId = getDefaultActiveMember(nextMembers)?.id || "";
      const validActive = currentActiveValid || defaultActiveId;
      activeMemberIdRef.current = validActive;
      setActiveMemberId(validActive);
      if (scope && validActive) localStorage.setItem(getScopedKey(scope, "active_member"), validActive);

      skisRef.current = nextSkis;
      setSkis(nextSkis);
      if (scope) localStorage.setItem(getScopedKey(scope, "skis"), JSON.stringify(nextSkis));

      preppInventoryRef.current = nextWax;
      setPreppInventory(nextWax);
      if (scope) localStorage.setItem(getScopedKey(scope, "prepp_inventory"), JSON.stringify(nextWax));

      setSelectedSkiId(prev => {
        if (prev && nextSkis.some(s => s.id === prev)) return prev;
        return nextSkis.find(s => s.memberId === validActive)?.id || null;
      });
    }
  };

  const recordConflict = (conflictObj) => {
    setSyncConflicts(prev => {
      const rest = prev.filter(c => !(c.table === conflictObj.table && c.id === conflictObj.id));
      return [...rest, conflictObj];
    });
    setSyncStatus("conflict");
    setSyncMessage(conflictObj.error || "Konflikt oppdaget mellom lokal og sky.");
  };

  const refreshFromCloud = async ({ checkMigration = false, localSnapshot = null } = {}) => {
    if (!supabase || !isRealCloudUser(user)) return;
    if (syncBusyRef.current) return;
    syncBusyRef.current = true;
    const scope = activeScopeRef.current;
    setSyncStatus(prev => prev === "conflict" ? "conflict" : "syncing");
    setSyncMessage("Henter fra sky...");
    try {
      const session = await getActiveCloudSession(supabase);
      if (!session) {
        setSyncStatus("error");
        setSyncMessage("Ingen aktiv Supabase-sesjon.");
        return;
      }
      const userId = session.user.id;
      const cloudState = await loadCloudState(supabase, userId);

      // Tilby bekreftet engangsimport også når skydata allerede finnes (aldri automatisk, aldri demodata)
      if (checkMigration && localSnapshot) {
        const plan = planLocalToCloudMigration({
          localMembers: localSnapshot.members,
          localSkis: localSnapshot.skis,
          localWax: localSnapshot.wax,
          cloudState,
          userId
        });
        if (plan.totalToInsert > 0) {
          setMigrationSourceData(localSnapshot);
          setMigrationOffer(plan);
        } else {
          setMigrationSourceData(null);
          setMigrationOffer(null);
        }
      }

      const hasCloudAthletes = (cloudState.athletes || []).some(r => !r.deleted);
      if (hasCloudAthletes) {
        applyCloudStateToLocal(cloudState, scope);
      } else if (!checkMigration) {
        // Beholder eksisterende visning hvis ingen løpere ennå i sky
        saveCloudMeta(scope, { athletes: {}, skis: {}, wax: {} });
      } else {
        // Tom sky: dersom ingen engangsimport venter, vis lokal tomliste eller opprett første løper først ved behov
        const hasPendingImport = localSnapshot && planLocalToCloudMigration({
          localMembers: localSnapshot.members,
          localSkis: localSnapshot.skis,
          localWax: localSnapshot.wax,
          cloudState,
          userId
        }).totalToInsert > 0;
        if (!hasPendingImport) {
          applyCloudStateToLocal(cloudState, scope, { preserveEmptyFallback: true });
        }
      }

      setSyncLastAt(new Date().toISOString());
      setSyncStatus(prev => prev === "conflict" ? "conflict" : "synced");
      setSyncMessage(hasCloudAthletes ? "Synkronisert med sky" : "Sky klar (ingen skydata ennå)");
    } catch (err) {
      setSyncStatus("error");
      setSyncMessage("Skyfeil: " + (err?.message || "ukjent feil"));
    } finally {
      syncBusyRef.current = false;
    }
  };

  const handleConfirmMigration = async () => {
    if (!supabase || !isRealCloudUser(user) || !migrationSourceData) return;
    setMigrationBusy(true);
    setSyncStatus("syncing");
    setSyncMessage("Importerer valgte lokale data til sky...");
    try {
      const session = await getActiveCloudSession(supabase);
      if (!session) throw new Error("Ingen aktiv Supabase-sesjon.");
      const res = await executeLocalToCloudMigration(supabase, session.user.id, {
        localMembers: migrationSourceData.members,
        localSkis: migrationSourceData.skis,
        localWax: migrationSourceData.wax
      });
      if (res.errors.length > 0) {
        setSyncStatus("error");
        setSyncMessage(`Import fullført med ${res.errors.length} feil: ${res.errors[0]}`);
      } else {
        setMigrationOffer(null);
        setMigrationSourceData(null);
        setSyncStatus("synced");
        setSyncMessage(`Engangsimport fullført: ${res.inserted.athletes.length} løpere, ${res.inserted.skis.length} ski, ${res.inserted.wax.length} prepp.`);
      }
      syncBusyRef.current = false;
      await refreshFromCloud({ checkMigration: false });
    } catch (err) {
      setSyncStatus("error");
      setSyncMessage("Importfeil: " + (err?.message || "ukjent feil"));
    } finally {
      setMigrationBusy(false);
    }
  };

  const handleResolveConflict = async (conflict, mode) => {
    if (!supabase || !isRealCloudUser(user)) return;
    const scope = activeScopeRef.current;
    setSyncStatus("syncing");
    try {
      const session = await getActiveCloudSession(supabase);
      if (!session) throw new Error("Ingen aktiv sesjon.");
      const userId = session.user.id;
      if (mode === "remote") {
        // Bruk skyversjon (ingen overskriving)
        const remote = conflict.remoteRow;
        if (conflict.table === "athletes") {
          const nextMeta = { ...cloudMetaRef.current, athletes: { ...cloudMetaRef.current.athletes, [conflict.id]: { updated_at: remote?.updated_at || null, deleted: Boolean(remote?.deleted) } } };
          saveCloudMeta(scope, nextMeta);
          const nextMembers = remote && !remote.deleted
            ? membersRef.current.some(m => m.id === conflict.id)
              ? membersRef.current.map(m => m.id === conflict.id ? fromAthleteRow(remote) : m)
              : [...membersRef.current, fromAthleteRow(remote)]
            : membersRef.current.filter(m => m.id !== conflict.id);
          membersRef.current = nextMembers;
          setMembers(nextMembers);
          if (scope) localStorage.setItem(getScopedKey(scope, "members"), JSON.stringify(nextMembers));
        } else if (conflict.table === "skis") {
          const nextMeta = { ...cloudMetaRef.current, skis: { ...cloudMetaRef.current.skis, [conflict.id]: { updated_at: remote?.updated_at || null, deleted: Boolean(remote?.deleted) } } };
          saveCloudMeta(scope, nextMeta);
          const nextSkis = remote && !remote.deleted
            ? skisRef.current.some(s => s.id === conflict.id)
              ? skisRef.current.map(s => s.id === conflict.id ? fromSkiRow(remote) : s)
              : [fromSkiRow(remote), ...skisRef.current]
            : skisRef.current.filter(s => s.id !== conflict.id);
          skisRef.current = nextSkis;
          setSkis(nextSkis);
          if (scope) localStorage.setItem(getScopedKey(scope, "skis"), JSON.stringify(nextSkis));
        } else if (conflict.table === "wax_inventory") {
          const itemKey = String(remote?.payload?.catalogItemId || conflict.localRow?.payload?.catalogItemId || conflict.id);
          const nextMeta = { ...cloudMetaRef.current, wax: { ...cloudMetaRef.current.wax, [itemKey]: { id: conflict.id, updated_at: remote?.updated_at || null, deleted: Boolean(remote?.deleted) } } };
          saveCloudMeta(scope, nextMeta);
          const nextWax = { ...preppInventoryRef.current };
          if (remote && !remote.deleted) {
            const [, entry] = fromWaxRow(remote);
            nextWax[itemKey] = entry;
          } else {
            delete nextWax[itemKey];
          }
          preppInventoryRef.current = nextWax;
          setPreppInventory(nextWax);
          if (scope) localStorage.setItem(getScopedKey(scope, "prepp_inventory"), JSON.stringify(nextWax));
        }
      } else if (mode === "local") {
        // Betinget overskriving mot hentet server updated_at (brukerens eksplisitte valg)
        const targetUpdatedAt = conflict.remoteRow?.updated_at || null;
        const rowToWrite = { ...conflict.localRow, user_id: userId };
        const res = await conditionalUpdateCloudRow(supabase, conflict.table, rowToWrite, targetUpdatedAt);
        if (res.status !== "ok") {
          if (res.status === "conflict") {
            recordConflict({ ...conflict, remoteRow: res.remoteRow, error: res.error });
            return;
          }
          throw new Error(res.error || "Kunne ikke lagre lokal versjon.");
        }
        const saved = res.row;
        if (conflict.table === "athletes") {
          saveCloudMeta(scope, { ...cloudMetaRef.current, athletes: { ...cloudMetaRef.current.athletes, [saved.id]: { updated_at: saved.updated_at, deleted: Boolean(saved.deleted) } } });
        } else if (conflict.table === "skis") {
          saveCloudMeta(scope, { ...cloudMetaRef.current, skis: { ...cloudMetaRef.current.skis, [saved.id]: { updated_at: saved.updated_at, deleted: Boolean(saved.deleted) } } });
        } else if (conflict.table === "wax_inventory") {
          const itemKey = String(saved.payload?.catalogItemId || conflict.id);
          saveCloudMeta(scope, { ...cloudMetaRef.current, wax: { ...cloudMetaRef.current.wax, [itemKey]: { id: saved.id, updated_at: saved.updated_at, deleted: Boolean(saved.deleted) } } });
        }
      }

      setSyncConflicts(prev => {
        const next = prev.filter(c => !(c.table === conflict.table && c.id === conflict.id));
        if (next.length === 0) {
          setSyncStatus("synced");
          setSyncMessage("Konflikt løst og synkronisert");
          setShowConflictModal(false);
        }
        return next;
      });
    } catch (err) {
      setSyncStatus("error");
      setSyncMessage("Konfliktløsning feilet: " + (err?.message || "ukjent feil"));
    }
  };

  useEffect(() => {
    const handleOAuthMessage = (event) => {
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS' && event.data?.service === 'strava') {
        const token = event.data.token || event.data.accessToken;
        const athlete = event.data.athlete;
        const scope = activeScopeRef.current;
        if (token) {
          if (scope) localStorage.setItem(getScopedKey(scope, "strava_token"), token);
          setStravaToken(token);
          setStravaConnected(true);
          if (scope) localStorage.setItem(getScopedKey(scope, "strava_connected"), "true");
        }
        if (athlete) {
          if (scope) localStorage.setItem(getScopedKey(scope, "strava_athlete"), JSON.stringify(athlete));
          setStravaAthlete(athlete);
        }
        alert(`Ekte Strava tilkoblet for ${athlete?.firstname || 'deg'} ${athlete?.lastname || ''}.\nDu kan nå hente dine faktiske skiøkter med kilometerføring.`);
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR' && event.data?.service === 'strava') {
        alert("Feil under Strava OAuth: " + (event.data.error || "Uventet feil"));
      }
    };
    window.addEventListener('message', handleOAuthMessage);

    if (!supabase) {
      setLoading(false);
      return () => {
        window.removeEventListener('message', handleOAuthMessage);
      };
    }

    async function initUser() {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);
    }
    initUser();

    const { data: authListener } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      window.removeEventListener('message', handleOAuthMessage);
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Isolert lasting per demo/bruker ved innlogging og kontobytte (ingen auto-import av gamle globale nøkler)
  useEffect(() => {
    const scope = getStorageScope(user);
    activeScopeRef.current = scope;

    // Nullstill midlertidige UI-tilstander ved kontobytte
    setEditingSki(null);
    setEditError("");
    setPassportModalSki(null);
    setShowAddMember(false);
    setNewMemberName("");
    setNewMemberWeight("");
    setNewMemberHeight("");
    setNewMemberBirthYear("");
    setNewMemberClub("");
    setAddMemberError("");
    setEditingMember(null);
    setEditMemberError("");
    setShowArchivedMembers(false);
    setShowStravaModal(false);
    setShowStravaConfigModal(false);
    setShowImportPassportModal(false);
    setUnassignedActivities([]);
    setNewSkiData(createEmptyNewSkiData());
    setRegisterError("");
    setSavedSkiConfirmation(null);
    setShowReceiptRegister(false);
    setPendingReceipt(prev => { if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl); return null; });
    setReceiptRetryState(prev => { if (prev?.pendingReceipt?.objectUrl) URL.revokeObjectURL(prev.pendingReceipt.objectUrl); return null; });
    setReceiptUploadStatus("");
    setShowSkiPhotoRegister(false);
    setPendingSkiPhoto(prev => { if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl); return null; });
    setSkiPhotoRetryState(prev => { if (prev?.pendingPhoto?.objectUrl) URL.revokeObjectURL(prev.pendingPhoto.objectUrl); return null; });
    setSkiPhotoUploadStatus("");
    setSavingNewSki(false);
    setPurchaseDetailsOpen(false);
    setShowFeedbackModal(false);
    setDuplicateNotice("");
    clearSkiPhotoUrlCache();
    setTodaySnowType("");
    setTodayTrack("");
    setFilter("Alle");
    setSearchQuery("");
    setHistorySkiFilter("all");
    setView("recommender");

    if (!scope) {
      if (typeof window !== 'undefined') {
        localStorage.removeItem("skipark_current_scope");
      }
      setMembers([]);
      setActiveMemberId("");
      setSkis([]);
      setSelectedSkiId(null);
      setSpots(DEFAULT_SPOTS);
      setSelectedSpot(DEFAULT_SPOTS[0]);
      setStravaConnected(false);
      setStravaToken(null);
      setStravaAthlete(null);
      setCustomClientId("");
      setCustomClientSecret("");
      setPreppInventory({});
      setPreppInitialQuery("");
      return;
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem("skipark_current_scope", scope);
    }

    const isDemo = scope === "demo";

    // Medlemmer
    let loadedMembers = [];
    const savedMembers = localStorage.getItem(getScopedKey(scope, "members"));
    if (savedMembers) {
      try {
        const parsed = JSON.parse(savedMembers);
        if (Array.isArray(parsed)) loadedMembers = parsed;
      } catch (e) {}
    }
    if (loadedMembers.length === 0) {
      if (isDemo) {
        loadedMembers = INITIAL_MEMBERS.map((m, i) => ({ ...m, isDefault: i === 0, archived: false }));
      } else {
        const displayName = user?.user_metadata?.full_name?.split(" ")[0] || user?.email?.split("@")[0] || "Meg";
        const defaultAthleteId = isRealCloudUser(user) ? resolveAthleteUuid("default", user.id) : `m-${scope}`;
        loadedMembers = [{ id: defaultAthleteId, name: displayName, weightKg: 75, heightCm: null, birthYear: null, club: "", isDefault: true, archived: false }];
        localStorage.setItem(getScopedKey(scope, "members"), JSON.stringify(loadedMembers));
      }
    }
    setMembers(loadedMembers);

    // Velg én standardløper per konto ved oppstart (ikke overstyr manuelt bytte under økten)
    const defaultAtStartup = getDefaultActiveMember(loadedMembers);
    const validActiveMember = defaultAtStartup?.id || "";
    activeMemberIdRef.current = validActiveMember;
    setActiveMemberId(validActiveMember);

    // Ski
    let loadedSkis = [];
    const savedSkis = localStorage.getItem(getScopedKey(scope, "skis"));
    if (savedSkis) {
      try {
        const parsed = JSON.parse(savedSkis);
        if (Array.isArray(parsed)) loadedSkis = parsed;
      } catch (e) {}
    } else if (isDemo) {
      loadedSkis = INITIAL_SKIS;
    }
    setSkis(loadedSkis);
    const firstForMember = loadedSkis.find(s => s.memberId === validActiveMember) || null;
    setSelectedSkiId(firstForMember?.id || null);

    // Steder
    let loadedSpots = DEFAULT_SPOTS;
    const savedSpots = localStorage.getItem(getScopedKey(scope, "spots"));
    if (savedSpots) {
      try {
        const parsed = JSON.parse(savedSpots);
        if (Array.isArray(parsed) && parsed.length > 0) loadedSpots = parsed;
      } catch (e) {}
    }
    setSpots(loadedSpots);

    let loadedSelectedSpot = loadedSpots[0];
    const savedSelectedSpot = localStorage.getItem(getScopedKey(scope, "selected_spot"));
    if (savedSelectedSpot) {
      try {
        const parsed = JSON.parse(savedSelectedSpot);
        if (parsed && typeof parsed.lat === "number" && typeof parsed.lon === "number") {
          loadedSelectedSpot = parsed;
        }
      } catch (e) {}
    }
    setSelectedSpot(loadedSelectedSpot);

    // Strava isolert per bruker/demo
    const savedStrava = localStorage.getItem(getScopedKey(scope, "strava_connected"));
    const savedStravaToken = localStorage.getItem(getScopedKey(scope, "strava_token"));
    const savedStravaAthlete = localStorage.getItem(getScopedKey(scope, "strava_athlete"));
    const savedCId = localStorage.getItem(getScopedKey(scope, "strava_client_id"));
    const savedCSecret = localStorage.getItem(getScopedKey(scope, "strava_client_secret"));

    setStravaConnected(savedStrava === "true" && Boolean(savedStravaToken));
    setStravaToken(savedStravaToken || null);
    let parsedAthlete = null;
    if (savedStravaAthlete) {
      try { parsedAthlete = JSON.parse(savedStravaAthlete); } catch (e) {}
    }
    setStravaAthlete(parsedAthlete);
    setCustomClientId(savedCId || "");
    setCustomClientSecret(savedCSecret || "");

    // Privat smørebod-beholdning isolert per konto
    let loadedInv = {};
    const savedInv = localStorage.getItem(getScopedKey(scope, "prepp_inventory"));
    if (savedInv) {
      try {
        const parsed = JSON.parse(savedInv);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) loadedInv = parsed;
      } catch (e) {}
    }
    setPreppInventory(loadedInv);

    // Last lagrede sky-metadata (updated_at per rad) for denne kontoen
    let loadedMeta = { athletes: {}, skis: {}, wax: {} };
    const savedMeta = localStorage.getItem(getScopedKey(scope, "cloud_meta"));
    if (savedMeta) {
      try {
        const parsed = JSON.parse(savedMeta);
        if (parsed && typeof parsed === "object") {
          loadedMeta = {
            athletes: parsed.athletes || {},
            skis: parsed.skis || {},
            wax: parsed.wax || {}
          };
        }
      } catch (e) {}
    }
    cloudMetaRef.current = loadedMeta;
    setSyncConflicts([]);
    setMigrationOffer(null);
    setMigrationSourceData(null);
    setOfferPreviewOpen(false);
    setOfferPreviewSnapshot(null);
    setOfferUuidCode("");

    if (isDemo || !supabase || !isRealCloudUser(user)) {
      setSyncStatus("local");
      setSyncMessage(isDemo ? "Demo (kun lokalt – synkes aldri til sky)" : "Lokal modus");
      return;
    }

    // Ekte innlogget Supabase-sesjon: hent skydata + tilby bekreftet engangsimport ved behov
    const localSnapshot = {
      members: savedMembers ? loadedMembers : [],
      skis: savedSkis ? loadedSkis : [],
      wax: savedInv ? loadedInv : {}
    };
    refreshFromCloud({ checkMigration: true, localSnapshot });
  }, [user?.id]);

  // Oppdater fra sky når brukeren kommer tilbake til fanen (fokus)
  useEffect(() => {
    if (!isCloudMode) return;
    const onFocus = () => refreshFromCloud({ checkMigration: false });
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshFromCloud({ checkMigration: false });
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isCloudMode, user?.id]);

  const ensureSkisCatalogLoaded = async () => {
    if (skisCatalog.length > 0) return skisCatalog;
    setSkisCatalogLoading(true);
    setSkisCatalogError("");
    try {
      const data = await loadSkisCatalog();
      setSkisCatalog(data);
      return data;
    } catch (err) {
      setSkisCatalogError(err?.message || "Kunne ikke laste skikatalog");
      return [];
    } finally {
      setSkisCatalogLoading(false);
    }
  };

  const ensurePreppCatalogLoaded = async () => {
    if (preppItems.length > 0) return preppItems;
    setPreppCatalogLoading(true);
    setPreppCatalogError("");
    try {
      const data = await loadPreppCatalog();
      const flat = flattenPrepp(data);
      setPreppItems(flat);
      return flat;
    } catch (err) {
      setPreppCatalogError(err?.message || "Kunne ikke laste preppdatabase");
      return [];
    } finally {
      setPreppCatalogLoading(false);
    }
  };

  const handleUpdatePreppInventory = (itemId, entry) => {
    const updated = { ...preppInventoryRef.current, [itemId]: entry };
    preppInventoryRef.current = updated;
    setPreppInventory(updated);
    const scope = activeScopeRef.current;
    if (scope) {
      localStorage.setItem(getScopedKey(scope, "prepp_inventory"), JSON.stringify(updated));
    }
    if (supabase && isRealCloudUser(user) && scope && scope !== "demo") {
      (async () => {
        try {
          setSyncStatus("syncing");
          const session = await getActiveCloudSession(supabase);
          if (!session) throw new Error("Ingen aktiv sesjon.");
          const meta = cloudMetaRef.current.wax?.[itemId];
          const row = toWaxRow(itemId, entry, session.user.id, meta?.id || null);
          const res = await syncSaveRow(supabase, "wax_inventory", row, meta?.updated_at || null);
          if (res.status === "ok") {
            saveCloudMeta(scope, {
              ...cloudMetaRef.current,
              wax: { ...cloudMetaRef.current.wax, [itemId]: { id: res.row.id, updated_at: res.row.updated_at, deleted: Boolean(res.row.deleted) } }
            });
            setSyncLastAt(new Date().toISOString());
            setSyncStatus(prev => prev === "conflict" ? "conflict" : "synced");
            setSyncMessage("Smørebod synkronisert");
          } else if (res.status === "conflict") {
            recordConflict({ table: "wax_inventory", id: row.id, label: `Prepp (${itemId})`, expectedUpdatedAt: meta?.updated_at || null, localRow: row, remoteRow: res.remoteRow, error: res.error });
          } else {
            setSyncStatus("error");
            setSyncMessage("Smørebod-synk feilet: " + res.error);
          }
        } catch (err) {
          setSyncStatus("error");
          setSyncMessage("Smørebod-synk feilet: " + (err?.message || "ukjent feil"));
        }
      })();
    }
  };

  useEffect(() => {
    if (view === "manual") ensureSkisCatalogLoaded();
    if (view === "prepp" || view === "detail" || view === "history") ensurePreppCatalogLoaded();
  }, [view]);

  const fetchYrWeather = async (spot) => {
    if (!spot) return;
    const key = getSpotKey(spot);
    const reqId = ++weatherReqIdRef.current;
    setWeatherReady(false);
    setWeatherSpotKey(key);
    setWeatherData(null);
    setWeatherLoading(true);
    try {
      const res = await fetch(`/api/weather?lat=${spot.lat}&lon=${spot.lon}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (reqId !== weatherReqIdRef.current) return;
      setWeatherData({
        temp: data.temp,
        humidity: data.humidity,
        windSpeed: data.windSpeed,
        precipitation: data.precipitation,
        conditionText: data.conditionText,
        conditionIcon: data.conditionIcon,
        isFallback: data.isFallback
      });
      setWeatherReady(true);
    } catch (err) {
      if (reqId !== weatherReqIdRef.current) return;
      setWeatherData(null);
      setWeatherReady(false);
    } finally {
      if (reqId === weatherReqIdRef.current) {
        setWeatherLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!selectedSpot) return;
    fetchYrWeather(selectedSpot);
  }, [selectedSpot?.lat, selectedSpot?.lon]);

  const persistMembers = (updated) => {
    const prevList = membersRef.current;
    membersRef.current = updated;
    setMembers(updated);
    const scope = activeScopeRef.current;
    if (scope) localStorage.setItem(getScopedKey(scope, "members"), JSON.stringify(updated));

    if (supabase && isRealCloudUser(user) && scope && scope !== "demo") {
      const prevById = new Map(prevList.map(m => [m.id, m]));
      const changed = updated.filter(m => !prevById.has(m.id) || prevById.get(m.id) !== m);
      if (changed.length > 0) {
        (async () => {
          try {
            setSyncStatus("syncing");
            const session = await getActiveCloudSession(supabase);
            if (!session) throw new Error("Ingen aktiv sesjon.");
            for (const m of changed) {
              if (!isUuid(m.id)) continue;
              const expectedUpdatedAt = cloudMetaRef.current.athletes?.[m.id]?.updated_at || null;
              const row = toAthleteRow(m, session.user.id, m.id);
              const res = await syncSaveRow(supabase, "athletes", row, expectedUpdatedAt);
              if (res.status === "ok") {
                saveCloudMeta(scope, {
                  ...cloudMetaRef.current,
                  athletes: { ...cloudMetaRef.current.athletes, [res.row.id]: { updated_at: res.row.updated_at, deleted: Boolean(res.row.deleted) } }
                });
                setSyncLastAt(new Date().toISOString());
                setSyncStatus(prev => prev === "conflict" ? "conflict" : "synced");
                setSyncMessage("Løpere synkronisert");
              } else if (res.status === "conflict") {
                recordConflict({ table: "athletes", id: row.id, label: `Løper: ${m.name}`, expectedUpdatedAt, localRow: row, remoteRow: res.remoteRow, error: res.error });
              } else {
                setSyncStatus("error");
                setSyncMessage("Løpersynk feilet: " + res.error);
              }
            }
          } catch (err) {
            setSyncStatus("error");
            setSyncMessage("Løpersynk feilet: " + (err?.message || "ukjent feil"));
          }
        })();
      }
    }
  };

  const persistActiveMember = (memberId) => {
    activeMemberIdRef.current = memberId;
    setActiveMemberId(memberId);
    const scope = activeScopeRef.current;
    if (scope) localStorage.setItem(getScopedKey(scope, "active_member"), memberId);
  };

  const persistSkis = (updatedSkis) => {
    const prevList = skisRef.current;
    skisRef.current = updatedSkis;
    setSkis(updatedSkis);
    const scope = activeScopeRef.current;
    if (scope) localStorage.setItem(getScopedKey(scope, "skis"), JSON.stringify(updatedSkis));

    if (supabase && isRealCloudUser(user) && scope && scope !== "demo") {
      const prevById = new Map(prevList.map(s => [s.id, s]));
      const nextById = new Map(updatedSkis.map(s => [s.id, s]));
      const changed = updatedSkis.filter(s => !prevById.has(s.id) || prevById.get(s.id) !== s);
      const removed = prevList.filter(s => !nextById.has(s.id));

      if (changed.length > 0 || removed.length > 0) {
        (async () => {
          try {
            setSyncStatus("syncing");
            const session = await getActiveCloudSession(supabase);
            if (!session) throw new Error("Ingen aktiv sesjon.");
            const userId = session.user.id;

            for (const s of changed) {
              if (!isUuid(s.id) || !isUuid(s.memberId)) continue;
              // Sikre at referert løperrad finnes i sky før ski settes inn
              if (!cloudMetaRef.current.athletes?.[s.memberId]) {
                const refMember = membersRef.current.find(m => m.id === s.memberId);
                if (refMember) {
                  const athRow = toAthleteRow(refMember, userId, refMember.id);
                  const athRes = await syncSaveRow(supabase, "athletes", athRow, null);
                  if (athRes.status === "ok") {
                    saveCloudMeta(scope, {
                      ...cloudMetaRef.current,
                      athletes: { ...cloudMetaRef.current.athletes, [athRes.row.id]: { updated_at: athRes.row.updated_at, deleted: Boolean(athRes.row.deleted) } }
                    });
                  } else if (athRes.status === "conflict" && athRes.remoteRow) {
                    saveCloudMeta(scope, {
                      ...cloudMetaRef.current,
                      athletes: { ...cloudMetaRef.current.athletes, [athRes.remoteRow.id]: { updated_at: athRes.remoteRow.updated_at, deleted: Boolean(athRes.remoteRow.deleted) } }
                    });
                  }
                }
              }
              const expectedUpdatedAt = cloudMetaRef.current.skis?.[s.id]?.updated_at || null;
              const row = toSkiRow(s, userId, s.memberId, s.id);
              const res = await syncSaveRow(supabase, "skis", row, expectedUpdatedAt);
              if (res.status === "ok") {
                saveCloudMeta(scope, {
                  ...cloudMetaRef.current,
                  skis: { ...cloudMetaRef.current.skis, [res.row.id]: { updated_at: res.row.updated_at, deleted: Boolean(res.row.deleted) } }
                });
                setSyncLastAt(new Date().toISOString());
                setSyncStatus(prev => prev === "conflict" ? "conflict" : "synced");
                setSyncMessage("Skipark synkronisert");
              } else if (res.status === "conflict") {
                recordConflict({ table: "skis", id: row.id, label: `${s.skiNumber || ''} ${s.brand} ${s.model}`.trim(), expectedUpdatedAt, localRow: row, remoteRow: res.remoteRow, error: res.error });
              } else {
                setSyncStatus("error");
                setSyncMessage("Skisynk feilet: " + res.error);
              }
            }

            // Soft delete i skyen (aldri hard delete)
            for (const s of removed) {
              if (!isUuid(s.id) || !isUuid(s.memberId)) continue;
              const expectedUpdatedAt = cloudMetaRef.current.skis?.[s.id]?.updated_at || null;
              const rowBase = toSkiRow(s, userId, s.memberId, s.id);
              const res = await syncSoftDeleteRow(supabase, "skis", rowBase, expectedUpdatedAt);
              if (res.status === "ok") {
                saveCloudMeta(scope, {
                  ...cloudMetaRef.current,
                  skis: { ...cloudMetaRef.current.skis, [res.row.id]: { updated_at: res.row.updated_at, deleted: true } }
                });
                setSyncLastAt(new Date().toISOString());
                setSyncStatus(prev => prev === "conflict" ? "conflict" : "synced");
                setSyncMessage("Skipar arkivert i sky (soft delete)");
              } else if (res.status === "conflict") {
                recordConflict({ table: "skis", id: rowBase.id, label: `Arkivering: ${s.brand} ${s.model}`, expectedUpdatedAt, localRow: { ...rowBase, deleted: true }, remoteRow: res.remoteRow, error: res.error });
              } else {
                setSyncStatus("error");
                setSyncMessage("Arkivering feilet: " + res.error);
              }
            }
          } catch (err) {
            setSyncStatus("error");
            setSyncMessage("Skisynk feilet: " + (err?.message || "ukjent feil"));
          }
        })();
      }
    }
  };

  const persistSpots = (updatedSpots) => {
    setSpots(updatedSpots);
    const scope = activeScopeRef.current;
    if (scope) localStorage.setItem(getScopedKey(scope, "spots"), JSON.stringify(updatedSpots));
  };

  const handleSelectSpot = (spot, alsoSaveToFavorites = false) => {
    setWeatherReady(false);
    setWeatherData(null);
    setWeatherLoading(true);
    setWeatherSpotKey(getSpotKey(spot));
    setSelectedSpot(spot);
    const scope = activeScopeRef.current;
    if (scope) localStorage.setItem(getScopedKey(scope, "selected_spot"), JSON.stringify(spot));

    if (alsoSaveToFavorites) {
      const exists = spots.some(s => 
        s.name.toLowerCase() === spot.name.toLowerCase() || 
        (Math.abs(s.lat - spot.lat) < 0.01 && Math.abs(s.lon - spot.lon) < 0.01)
      );
      if (!exists) {
        const updated = [spot, ...spots];
        persistSpots(updated);
      }
    }
    setShowSpotModal(false);
    setSpotSearchQuery("");
    setSpotSearchResults([]);
  };

  const handleSearchPlaces = async (query) => {
    setSpotSearchQuery(query);
    if (!query || query.trim().length < 2) {
      setSpotSearchResults([]);
      return;
    }
    setIsSearchingPlaces(true);
    try {
      const res = await fetch(`/api/places?q=${encodeURIComponent(query.trim())}`);
      if (res.ok) {
        const data = await res.json();
        setSpotSearchResults(data.results || []);
      }
    } catch (e) {
      // Ignorer søkefeil
    } finally {
      setIsSearchingPlaces(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      alert("Nettleseren din støtter ikke posisjonsinnhenting.");
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const res = await fetch(`/api/places?lat=${lat}&lon=${lon}`);
          let placeName = "Min posisjon (GPS)";
          let detail = "Posisjon";
          if (res.ok) {
            const data = await res.json();
            if (data.place?.name) {
              placeName = `${data.place.name} (Min posisjon)`;
              detail = data.place.detail;
            }
          }
          const userSpot = {
            id: "gps-" + Date.now(),
            name: placeName,
            detail: detail,
            lat: Math.round(lat * 1000) / 1000,
            lon: Math.round(lon * 1000) / 1000,
            isGps: true
          };
          handleSelectSpot(userSpot, false);
        } catch (e) {
          const fallbackSpot = {
            id: "gps-" + Date.now(),
            name: "Min posisjon (GPS)",
            detail: "GPS-posisjon",
            lat: Math.round(pos.coords.latitude * 1000) / 1000,
            lon: Math.round(pos.coords.longitude * 1000) / 1000,
            isGps: true
          };
          handleSelectSpot(fallbackSpot, false);
        } finally {
          setIsLocatingGps(false);
        }
      },
      (err) => {
        setIsLocatingGps(false);
        alert("Kunne ikke hente posisjonen din (" + (err.message || "tillatelse avvist") + "). Tillat posisjonstilgang i nettleseren.");
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleDeleteSpot = (spotToDelete, e) => {
    if (e) e.stopPropagation();
    if (spots.length <= 1) {
      alert("Du må ha minst ett lagret sted i listen.");
      return;
    }
    const updated = spots.filter(s => s.name !== spotToDelete.name);
    persistSpots(updated);
    if (selectedSpot.name === spotToDelete.name) {
      handleSelectSpot(updated[0], false);
    }
  };

  const handleAddMember = () => {
    const check = validateAthleteForm({
      name: newMemberName,
      weightKg: newMemberWeight,
      heightCm: newMemberHeight,
      birthYear: newMemberBirthYear,
      club: newMemberClub
    });
    if (!check.ok) {
      setAddMemberError(check.error);
      return false;
    }
    const hasActiveDefault = members.some(m => !m.archived && m.isDefault === true);
    const newM = {
      id: makeUuid(),
      ...check.normalized,
      isDefault: !hasActiveDefault,
      archived: false,
      archivedAt: null
    };
    const updated = [...members, newM];
    persistMembers(updated);
    persistActiveMember(newM.id);
    setSelectedSkiId(null);
    setNewMemberName("");
    setNewMemberWeight("");
    setNewMemberHeight("");
    setNewMemberBirthYear("");
    setNewMemberClub("");
    setAddMemberError("");
    setShowAddMember(false);
    return true;
  };

  const handleSaveEditedMember = (e) => {
    e.preventDefault();
    if (!editingMember) return false;
    const check = validateAthleteForm(editingMember);
    if (!check.ok) {
      setEditMemberError(check.error);
      return false;
    }
    const updated = members.map(m => m.id === editingMember.id ? {
      ...m,
      ...check.normalized
    } : m);
    persistMembers(updated);
    setEditingMember(null);
    setEditMemberError("");
    return true;
  };

  const handleSetDefaultMember = (targetId) => {
    const res = applySetDefaultMember(members, targetId);
    if (!res.ok) return alert(res.error);
    persistMembers(res.members);
  };

  const handleArchiveMember = (member) => {
    const activeCount = members.filter(m => !m.archived).length;
    if (activeCount <= 1) {
      return alert("Kan ikke arkivere den siste aktive løperen.");
    }
    const msg = member.isDefault
      ? `Arkivere standardløperen «${member.name}»? Ski og historikk beholdes, og en annen aktiv løper blir ny standard.`
      : `Arkivere «${member.name}»? Ski og historikk beholdes, og løperen kan gjenopprettes senere.`;
    if (!window.confirm(msg)) return;
    const res = applyArchiveMember(members, member.id);
    if (!res.ok) return alert(res.error);
    persistMembers(res.members);
    if (activeMemberId === member.id && res.nextDefaultId) {
      persistActiveMember(res.nextDefaultId);
      setSelectedSkiId(null);
      setHistorySkiFilter("all");
    }
  };

  const handleRestoreMember = (targetId) => {
    const res = applyRestoreMember(members, targetId);
    if (!res.ok) return alert(res.error);
    persistMembers(res.members);
  };

  const handleAddCustomSpot = (name, lat, lon) => {
    const latN = parseFloat(lat);
    const lonN = parseFloat(lon);
    if (!name || isNaN(latN) || isNaN(lonN)) return alert("Ugyldig navn eller koordinater.");
    const newSpot = { name, lat: latN, lon: lonN };
    const updated = [newSpot, ...spots];
    persistSpots(updated);
    handleSelectSpot(newSpot, false);
  };

  const handleGoogleLogin = async () => {
    if (!supabase) {
      setUser({ id: "demo-user", email: "skiloper@skipark.pro", user_metadata: { full_name: "Demo Skiløper" } });
      return;
    }
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    });
  };

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    if (!supabase) {
      const normalizedEmail = (email || "deg@skipark.pro").trim().toLowerCase();
      setUser({ id: "local-" + normalizedEmail, email: normalizedEmail, user_metadata: { full_name: normalizedEmail.split('@')[0] || "Skiløper" } });
      return;
    }
    setAuthLoading(true);
    setAuthMessage({ text: "", type: "" });
    try {
      if (authMode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin }
        });
        if (error) throw error;
        setAuthMessage({ text: "Konto opprettet! Sjekk e-post for bekreftelse.", type: "success" });
      }
    } catch (err) {
      setAuthMessage({ text: err.message, type: "error" });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  };

  const setPendingReceiptSafe = (next) => {
    setPendingReceipt(prev => {
      if (prev?.objectUrl && prev.objectUrl !== next?.objectUrl) {
        URL.revokeObjectURL(prev.objectUrl);
      }
      return next;
    });
  };

  const clearPendingReceiptAndPanel = () => {
    setShowReceiptRegister(false);
    setPendingReceiptSafe(null);
  };

  const clearReceiptRetryState = () => {
    setReceiptRetryState(prev => {
      if (prev?.pendingReceipt?.objectUrl) {
        URL.revokeObjectURL(prev.pendingReceipt.objectUrl);
      }
      return null;
    });
    setReceiptUploadStatus("");
  };

  const setPendingSkiPhotoSafe = (next) => {
    setPendingSkiPhoto(prev => {
      if (prev?.objectUrl && prev.objectUrl !== next?.objectUrl) {
        URL.revokeObjectURL(prev.objectUrl);
      }
      return next;
    });
  };

  const clearPendingSkiPhotoAndPanel = () => {
    setShowSkiPhotoRegister(false);
    setPendingSkiPhotoSafe(null);
  };

  const clearSkiPhotoRetryState = () => {
    setSkiPhotoRetryState(prev => {
      if (prev?.pendingPhoto?.objectUrl) {
        URL.revokeObjectURL(prev.pendingPhoto.objectUrl);
      }
      return null;
    });
    setSkiPhotoUploadStatus("");
  };

  const persistSingleSkiToCloud = async (skiToSave) => {
    const scope = activeScopeRef.current;
    if (!supabase || !isRealCloudUser(user) || !scope || scope === "demo") {
      return { ok: false, error: "Ingen aktiv skykonto." };
    }
    try {
      setSyncStatus("syncing");
      const session = await getActiveCloudSession(supabase);
      if (!session) throw new Error("Ingen aktiv sesjon.");
      const userId = session.user.id;

      if (!isUuid(skiToSave.id) || !isUuid(skiToSave.memberId)) {
        throw new Error("Ugyldig skipar- eller løper-ID.");
      }

      // Sikre at referert løperrad finnes i sky før ski settes inn
      if (!cloudMetaRef.current.athletes?.[skiToSave.memberId]) {
        const refMember = membersRef.current.find(m => m.id === skiToSave.memberId);
        if (refMember) {
          const athRow = toAthleteRow(refMember, userId, refMember.id);
          const athRes = await syncSaveRow(supabase, "athletes", athRow, null);
          if (athRes.status === "ok") {
            saveCloudMeta(scope, {
              ...cloudMetaRef.current,
              athletes: { ...cloudMetaRef.current.athletes, [athRes.row.id]: { updated_at: athRes.row.updated_at, deleted: Boolean(athRes.row.deleted) } }
            });
          } else if (athRes.status === "conflict" && athRes.remoteRow) {
            saveCloudMeta(scope, {
              ...cloudMetaRef.current,
              athletes: { ...cloudMetaRef.current.athletes, [athRes.remoteRow.id]: { updated_at: athRes.remoteRow.updated_at, deleted: Boolean(athRes.remoteRow.deleted) } }
            });
          }
        }
      }

      const expectedUpdatedAt = cloudMetaRef.current.skis?.[skiToSave.id]?.updated_at || null;
      const row = toSkiRow(skiToSave, userId, skiToSave.memberId, skiToSave.id);
      const res = await syncSaveRow(supabase, "skis", row, expectedUpdatedAt);
      if (res.status === "ok") {
        saveCloudMeta(scope, {
          ...cloudMetaRef.current,
          skis: { ...cloudMetaRef.current.skis, [res.row.id]: { updated_at: res.row.updated_at, deleted: Boolean(res.row.deleted) } }
        });
        setSyncLastAt(new Date().toISOString());
        setSyncStatus(prev => prev === "conflict" ? "conflict" : "synced");
        setSyncMessage("Skipark synkronisert");
        return { ok: true, row: res.row, userId };
      }
      if (res.status === "conflict") {
        recordConflict({ table: "skis", id: row.id, label: `${skiToSave.skiNumber || ''} ${skiToSave.brand} ${skiToSave.model}`.trim(), expectedUpdatedAt, localRow: row, remoteRow: res.remoteRow, error: res.error });
        return { ok: false, error: res.error || "Konflikt ved synkronisering av skipar." };
      }
      setSyncStatus("error");
      setSyncMessage("Skisynk feilet: " + res.error);
      return { ok: false, error: res.error || "Skisynk feilet." };
    } catch (err) {
      const msg = err?.message || "ukjent feil";
      setSyncStatus("error");
      setSyncMessage("Skisynk feilet: " + msg);
      return { ok: false, error: msg };
    }
  };

  const attachReceiptToSavedSki = async (skiObj, receiptDraft, cloudSkiSaved) => {
    const activeCloud = Boolean(supabase && isRealCloudUser(user) && activeScopeRef.current && activeScopeRef.current !== "demo");
    if (!activeCloud) {
      setReceiptRetryState({ ski: skiObj, pendingReceipt: receiptDraft, cloudSkiSaved: false, error: "Logg inn for å laste opp kvitteringen privat.", busy: false });
      setReceiptUploadStatus("error");
      return false;
    }

    let targetSkiId = skiObj.id;
    let userId = user.id;
    let skiSavedNow = Boolean(cloudSkiSaved);

    if (!skiSavedNow) {
      const cloudRes = await persistSingleSkiToCloud(skiObj);
      if (!cloudRes.ok) {
        setReceiptRetryState({
          ski: skiObj,
          pendingReceipt: receiptDraft,
          cloudSkiSaved: false,
          error: `Skiparet ble lagret lokalt, men skylagringen feilet (${cloudRes.error}). Kvitteringen ble ikke lastet opp ennå.`,
          busy: false
        });
        setReceiptUploadStatus("error");
        return false;
      }
      targetSkiId = cloudRes.row.id;
      userId = cloudRes.userId;
      skiSavedNow = true;
    }

    try {
      const newMeta = await uploadPrivateReceiptToStorage({
        supabase,
        user: { id: userId },
        skiId: targetSkiId,
        file: receiptDraft.file,
        detectedMime: receiptDraft.detectedMime,
        sizeBytes: receiptDraft.sizeBytes
      });

      const currentList = skisRef.current;
      const updatedWithReceipt = currentList.map(s =>
        s.id === targetSkiId
          ? { ...s, receipt: newMeta, receiptUrl: null, updatedAt: new Date().toISOString() }
          : s
      );
      persistSkis(updatedWithReceipt);

      if (receiptDraft?.objectUrl) URL.revokeObjectURL(receiptDraft.objectUrl);
      setReceiptRetryState(null);
      setReceiptUploadStatus("attached");
      return true;
    } catch (err) {
      setReceiptRetryState({
        ski: { ...skiObj, id: targetSkiId },
        pendingReceipt: receiptDraft,
        cloudSkiSaved: skiSavedNow,
        error: err?.message || "Kvitteringsopplasting feilet.",
        busy: false
      });
      setReceiptUploadStatus("error");
      return false;
    }
  };

  const handleRetryPendingReceiptUpload = async () => {
    if (!receiptRetryState || receiptRetryState.busy) return;
    setReceiptRetryState(prev => prev ? { ...prev, busy: true, error: "" } : null);
    setReceiptUploadStatus("uploading");
    await attachReceiptToSavedSki(receiptRetryState.ski, receiptRetryState.pendingReceipt, receiptRetryState.cloudSkiSaved);
  };

  const attachPrimaryPhotoToSavedSki = async (skiObj, photoDraft, cloudSkiSaved, knownUserId = null) => {
    const activeCloud = Boolean(supabase && isRealCloudUser(user) && activeScopeRef.current && activeScopeRef.current !== "demo");
    if (!activeCloud) {
      setSkiPhotoRetryState({ ski: skiObj, pendingPhoto: photoDraft, cloudSkiSaved: false, error: "Logg inn for å laste opp bildet privat.", busy: false });
      setSkiPhotoUploadStatus("error");
      return false;
    }

    let targetSkiId = skiObj.id;
    let userId = knownUserId || user.id;
    let skiSavedNow = Boolean(cloudSkiSaved);

    if (!skiSavedNow) {
      const cloudRes = await persistSingleSkiToCloud(skiObj);
      if (!cloudRes.ok) {
        setSkiPhotoRetryState({
          ski: skiObj,
          pendingPhoto: photoDraft,
          cloudSkiSaved: false,
          error: `Skiparet ble lagret lokalt, men skylagringen feilet (${cloudRes.error}). Bildet ble ikke lastet opp ennå.`,
          busy: false
        });
        setSkiPhotoUploadStatus("error");
        return false;
      }
      targetSkiId = cloudRes.row.id;
      userId = cloudRes.userId;
      skiSavedNow = true;
    }

    try {
      const newPhoto = await uploadPrivatePrimarySkiPhoto({
        supabase,
        user: { id: userId },
        skiId: targetSkiId,
        pendingPhoto: photoDraft
      });

      const currentList = skisRef.current;
      const updatedWithPhoto = currentList.map(s => {
        if (s.id !== targetSkiId) return s;
        const existingPhotos = Array.isArray(s.photos) ? s.photos.filter(p => p?.id !== newPhoto.id) : [];
        const demoted = existingPhotos.map(p => ({ ...p, isPrimary: false }));
        const nextPhotos = [{ ...newPhoto, isPrimary: true }, ...demoted].slice(0, 5);
        return {
          ...s,
          photos: nextPhotos,
          primaryPhotoId: newPhoto.id,
          updatedAt: new Date().toISOString()
        };
      });
      persistSkis(updatedWithPhoto);

      if (photoDraft?.objectUrl) URL.revokeObjectURL(photoDraft.objectUrl);
      setSkiPhotoRetryState(null);
      setSkiPhotoUploadStatus("attached");
      return true;
    } catch (err) {
      setSkiPhotoRetryState({
        ski: { ...skiObj, id: targetSkiId },
        pendingPhoto: photoDraft,
        cloudSkiSaved: skiSavedNow,
        error: err?.message || "Bildeopplasting feilet.",
        busy: false
      });
      setSkiPhotoUploadStatus("error");
      return false;
    }
  };

  const handleRetryPendingSkiPhotoUpload = async () => {
    if (!skiPhotoRetryState || skiPhotoRetryState.busy) return;
    setSkiPhotoRetryState(prev => prev ? { ...prev, busy: true, error: "" } : null);
    setSkiPhotoUploadStatus("uploading");
    await attachPrimaryPhotoToSavedSki(skiPhotoRetryState.ski, skiPhotoRetryState.pendingPhoto, skiPhotoRetryState.cloudSkiSaved);
  };

  const handleAddSki = async (skiToSave, options = {}) => {
    if (savingNewSki) return;
    const isCloudReady = Boolean(supabase && isRealCloudUser(user) && activeScopeRef.current && activeScopeRef.current !== "demo");
    const attachedReceipt = pendingReceipt;
    const attachedPhoto = pendingSkiPhoto?.useAsPrimary ? pendingSkiPhoto : null;
    const shouldAttachCloudReceipt = Boolean(attachedReceipt && isCloudReady);
    const shouldAttachCloudPhoto = Boolean(attachedPhoto && isCloudReady);

    if (!shouldAttachCloudReceipt && !shouldAttachCloudPhoto) {
      const updated = [skiToSave, ...skisRef.current];
      persistSkis(updated);
      clearPendingReceiptAndPanel();
      clearReceiptRetryState();
      clearPendingSkiPhotoAndPanel();
      clearSkiPhotoRetryState();
      setPurchaseDetailsOpen(false);
      setSelectedSkiId(skiToSave.id);
      if (options.stayOnRegister) {
        setNewSkiData(createEmptyNewSkiData(skiToSave.discipline || "langrenn"));
        setRegisterError("");
        setSavedSkiConfirmation({
          id: skiToSave.id,
          skiNumber: skiToSave.skiNumber,
          brand: skiToSave.brand,
          model: skiToSave.model,
          discipline: getSkiDiscipline(skiToSave)
        });
        setView("manual");
      } else {
        setView("detail");
      }
      return;
    }

    setSavingNewSki(true);
    if (shouldAttachCloudReceipt) {
      setReceiptUploadStatus("uploading");
      setShowReceiptRegister(false);
      setPendingReceipt(null);
    } else {
      clearPendingReceiptAndPanel();
      clearReceiptRetryState();
    }

    if (shouldAttachCloudPhoto) {
      setSkiPhotoUploadStatus("uploading");
      setShowSkiPhotoRegister(false);
      setPendingSkiPhoto(null);
    } else {
      clearPendingSkiPhotoAndPanel();
      clearSkiPhotoRetryState();
    }

    // Lagre skiparet lokalt én gang (sky-skriving gjøres én gang før evt. vedlegg lastes opp)
    const nextLocal = [skiToSave, ...skisRef.current.filter(s => s.id !== skiToSave.id)];
    skisRef.current = nextLocal;
    setSkis(nextLocal);
    const scope = activeScopeRef.current;
    if (scope) localStorage.setItem(getScopedKey(scope, "skis"), JSON.stringify(nextLocal));

    setSelectedSkiId(skiToSave.id);
    setNewSkiData(createEmptyNewSkiData(skiToSave.discipline || "langrenn"));
    setPurchaseDetailsOpen(false);
    setRegisterError("");
    setSavedSkiConfirmation({
      id: skiToSave.id,
      skiNumber: skiToSave.skiNumber,
      brand: skiToSave.brand,
      model: skiToSave.model,
      discipline: getSkiDiscipline(skiToSave)
    });
    setView("manual");

    try {
      const cloudRes = await persistSingleSkiToCloud(skiToSave);
      if (!cloudRes.ok) {
        if (shouldAttachCloudReceipt) {
          setReceiptRetryState({
            ski: skiToSave,
            pendingReceipt: attachedReceipt,
            cloudSkiSaved: false,
            error: `Skiparet ble lagret lokalt, men skylagringen feilet (${cloudRes.error}). Kvitteringen ble ikke lastet opp ennå.`,
            busy: false
          });
          setReceiptUploadStatus("error");
        }
        if (shouldAttachCloudPhoto) {
          setSkiPhotoRetryState({
            ski: skiToSave,
            pendingPhoto: attachedPhoto,
            cloudSkiSaved: false,
            error: `Skiparet ble lagret lokalt, men skylagringen feilet (${cloudRes.error}). Bildet ble ikke lastet opp ennå.`,
            busy: false
          });
          setSkiPhotoUploadStatus("error");
        }
        return;
      }

      const savedSki = { ...skiToSave, id: cloudRes.row.id };
      if (shouldAttachCloudReceipt) {
        await attachReceiptToSavedSki(savedSki, attachedReceipt, true);
      }
      if (shouldAttachCloudPhoto) {
        await attachPrimaryPhotoToSavedSki(savedSki, attachedPhoto, true, cloudRes.userId);
      }
    } finally {
      setSavingNewSki(false);
    }
  };

  const handleDeleteSki = (id, skiName) => {
    if (window.confirm(`Vil du fjerne "${skiName || 'dette paret'}" fra skiparken?`)) {
      const updated = skis.filter(s => s.id !== id);
      persistSkis(updated);
      const nextForMember = updated.find(s => s.memberId === activeMemberId) || null;
      setSelectedSkiId(nextForMember?.id || null);
      setView("park");
    }
  };

  // Forvalg fyller kun identitet (merke/modell/stilart/kammernavn). Aldri antatte målinger som om de var målt!
  const handleApplyPreset = (p) => {
    setSavedSkiConfirmation(null);
    setRegisterError("");
    setNewSkiData(prev => ({
      ...prev,
      brand: p.brand,
      model: p.model,
      type: p.type,
      camberType: p.camber || "",
      lengthCm: "",
      weightKgMin: "",
      weightKgMax: "",
      tempOptimalMin: "",
      tempOptimalMax: "",
      grind: "",
      hbw: "",
      fbw: "",
      pocketFrontCm: "",
      pocketRearCm: ""
    }));
    setRegisterMode("manual");
  };

  const handleConfirmCatalogVariant = (ski, variant) => {
    setSavedSkiConfirmation(null);
    setRegisterError("");
    setNewSkiData(prev => ({
      ...prev,
      brand: ski.brand || "",
      model: ski.model || "",
      type: variant?.style || ski.style || prev.type || "Klassisk",
      lengthCm: variant?.lengthCm !== null && variant?.lengthCm !== undefined ? String(variant.lengthCm) : "",
      camberType: "",
      weightKgMin: "",
      weightKgMax: "",
      tempOptimalMin: "",
      tempOptimalMax: "",
      grind: "",
      hbw: "",
      fbw: "",
      pocketFrontCm: "",
      pocketRearCm: "",
      catalogId: ski.id || null,
      catalogSku: variant?.sku || null,
      catalogBarcode: variant?.barcode || null
    }));
    setRegisterMode("manual");
  };

  const runBarcodeLookup = async (rawCode) => {
    const code = String(rawCode || "").trim();
    if (!code) {
      setScanError("Skriv inn eller skann en gyldig strekkode / SKU.");
      return;
    }
    setScanError("");
    setScanLookupCode(code);
    setScanStatus(`Søker etter «${code}» i lokal skikatalog og smørebod...`);
    const [sCat, pCat] = await Promise.all([ensureSkisCatalogLoaded(), ensurePreppCatalogLoaded()]);
    const skiHits = searchSkisCatalog(sCat, code, "Alle", "Alle");
    const preppHits = searchPreppCatalog(pCat, code, "all");
    setScanMatches({ skis: skiHits, prepp: preppHits });
    const total = skiHits.length + preppHits.length;
    setScanStatus(total > 0 ? `Fant ${skiHits.length} ski-treff og ${preppHits.length} prepp-treff for «${code}».` : `Ingen treff for «${code}».`);
  };

  const startCameraScanner = async (target = "new") => {
    setCameraTarget(target);
    setIsScanningCamera(true);
    setScanError("");
    setScanMatches({ skis: [], prepp: [] });
    setScanLookupCode("");
    setManualBarcodeInput("");
    setScanStatus("Åpner kamera...");
    ensureSkisCatalogLoaded();
    ensurePreppCatalogLoaded();
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setScanError("Kamera er ikke tilgjengelig her. Last opp et bilde eller skriv inn koden manuelt nedenfor.");
      setScanStatus("");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setScanStatus("Pek kameraet mot QR-kode/strekkode og trykk «Les av kode nå».");
      }
    } catch (err) {
      setScanError("Kunne ikke åpne kamera (" + (err?.message || "ingen tilgang") + "). Bruk bildeopplasting eller manuell kode nedenfor.");
      setScanStatus("");
    }
  };

  const stopCameraScanner = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach(t => t.stop());
      videoRef.current.srcObject = null;
    }
    setIsScanningCamera(false);
  };

  const handleCaptureCameraCode = async () => {
    if (!videoRef.current || !videoRef.current.srcObject) {
      setScanError("Kameraet er ikke aktivt. Last opp bilde eller skriv inn koden manuelt.");
      return;
    }
    setScanError("");
    setScanStatus("Dekoder lokalt i nettleseren...");
    const result = await decodeBarcodeFromSource(videoRef.current);
    if (!result.ok) {
      setScanError(result.error);
      setScanStatus("");
      return;
    }
    setManualBarcodeInput(result.code);
    await runBarcodeLookup(result.code);
  };

  const handleUploadBarcodeImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanError("");
    setScanStatus("Leser bilde lokalt...");
    const result = await decodeBarcodeFromFile(file);
    if (!result.ok) {
      setScanError(result.error);
      setScanStatus("");
      return;
    }
    setManualBarcodeInput(result.code);
    await runBarcodeLookup(result.code);
  };

  const handleScanSkiselectorForNewSki = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsOcrProcessing(true);
    setOcrStatus("Starter OCR-skanning av Skiselector-bilde...");

    try {
      const extractedText = await runClientOcr(file, (msg) => setOcrStatus(msg));
      const parsed = parseSkiselectorOcrText(extractedText);

      const fBrand = parsed.brand || newSkiData.brand;
      const fLen = parsed.lengthCm || newSkiData.lengthCm;
      const fMin = parsed.weightKgMin || newSkiData.weightKgMin;
      const fMax = parsed.weightKgMax || newSkiData.weightKgMax;
      const fHbw = parsed.hbw || newSkiData.hbw;
      const fFbw = parsed.fbw || newSkiData.fbw;

      setNewSkiData(prev => ({
        ...prev,
        brand: fBrand,
        lengthCm: fLen,
        weightKgMin: fMin,
        weightKgMax: fMax,
        hbw: fHbw,
        fbw: fFbw,
        pocketFrontCm: parsed.pocketFrontCm || prev.pocketFrontCm,
        pocketRearCm: parsed.pocketRearCm || prev.pocketRearCm,
        notes: `Automatisk avlest fra Skiselector (${file.name}).`
      }));

      setRegisterMode("manual");
      setIsOcrProcessing(false);
      setOcrStatus("");
      alert(`Skiselector-rapport avlest:\n• Vekt: ${fMin}-${fMax} kg\n• HBW: ${fHbw} mm\n• FBW: ${fFbw} mm\n• Lengde: ${fLen} cm\n• Merke: ${fBrand}`);
    } catch (err) {
      setIsOcrProcessing(false);
      setOcrStatus("");
      alert("Klarte ikke å fullføre OCR: " + err.message);
    }
  };

  const handleScanSkiselectorForActiveSki = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeSki) return;

    setIsOcrProcessing(true);
    setOcrStatus("Leser Skiselector-tall...");

    try {
      const extractedText = await runClientOcr(file, (msg) => setOcrStatus(msg));
      const parsed = parseSkiselectorOcrText(extractedText);

      const updated = skis.map(s => {
        if (s.id !== activeSki.id) return s;
        return {
          ...s,
          brand: parsed.brand || s.brand,
          lengthCm: parsed.lengthCm || s.lengthCm,
          weightKgMin: parsed.weightKgMin || s.weightKgMin,
          weightKgMax: parsed.weightKgMax || s.weightKgMax,
          hbw: parsed.hbw ? parseFloat(parsed.hbw) : s.hbw,
          fbw: parsed.fbw ? parseFloat(parsed.fbw) : s.fbw,
          pocketFrontCm: parsed.pocketFrontCm ? parseFloat(parsed.pocketFrontCm) : s.pocketFrontCm,
          pocketRearCm: parsed.pocketRearCm ? parseFloat(parsed.pocketRearCm) : s.pocketRearCm,
          maintenanceLog: [
            { 
              date: new Date().toISOString().split("T")[0], 
              title: `Skiselector OCR: HBW ${parsed.hbw || '-'} mm, FBW ${parsed.fbw || '-'} mm, Vekt ${parsed.weightKgMin || '-'}-${parsed.weightKgMax || '-'} kg`, 
              type: "Måling" 
            },
            ...(s.maintenanceLog || [])
          ]
        };
      });

      persistSkis(updated);
      setIsOcrProcessing(false);
      setOcrStatus("");
      alert(`Skiselector-måling lagret på ${activeSki.brand} ${activeSki.model}.\nHBW: ${parsed.hbw || '-'} mm | FBW: ${parsed.fbw || '-'} mm`);
    } catch (err) {
      setIsOcrProcessing(false);
      setOcrStatus("");
      alert("Feil under OCR: " + err.message);
    }
  };


  const handleExecuteFamilyTransfer = () => {
    if (!passportModalSki || !transferTargetMemberId) return;
    const targetMember = members.find(m => m.id === transferTargetMemberId);
    const targetName = targetMember ? targetMember.name : "Fellespar";

    const updated = skis.map(s => s.id === passportModalSki.id ? {
      ...s,
      memberId: transferTargetMemberId,
      maintenanceLog: [
        { date: new Date().toISOString().split("T")[0], title: `Eierskifte: Overført til ${targetName}`, type: "Eierskifte" },
        ...(s.maintenanceLog || [])
      ]
    } : s);

    persistSkis(updated);
    alert(`Skiparet er overført til ${targetName}.`);
    setPassportModalSki(null);
  };

  const openPassportModal = async (ski) => {
    setPassportModalSki(ski);
    setTransferTargetMemberId(ski.memberId || "");
    setPassportCopiedLink(false);
    setPassportCopiedPin(false);
    setPassportCopiedJson(false);
    setOfferPreviewOpen(false);
    setOfferPreviewSnapshot(null);
    setOfferUuidCode(ski.offerCode || "");

    // Ved ekte Supabase-innlogging brukes RPC for eierskifte (ikke /api/ski/*).
    if (isCloudMode) return;

    // Synkroniser skien til delt server-lagring slik at delingslenken fungerer direkte i lokal/demo-modus
    try {
      const safeSki = sanitizeSkiForShare(ski);
      const res = await fetch(`/api/ski/${encodeURIComponent(ski.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ski: safeSki })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ski) {
          setPassportModalSki(prev => (prev && prev.id === ski.id) ? {
            ...prev,
            transferActive: Boolean(data.transferActive),
            transferCode: data.transferCode || prev.transferCode
          } : prev);
        }
      }
    } catch (err) {
      // tolerer feil ved frakoblet modus
    }
  };

  const handlePrepareOfferPreview = () => {
    if (!passportModalSki) return;
    const snapshot = buildSafeOfferSnapshot(passportModalSki);
    setOfferPreviewSnapshot(snapshot);
    setOfferPreviewOpen(true);
  };

  const handleApproveOfferSki = async () => {
    if (!passportModalSki || !offerPreviewSnapshot || !supabase || !isCloudMode) return;
    setPassportTransferLoading(true);
    try {
      const code = await rpcOfferSki(supabase, passportModalSki.id, offerPreviewSnapshot);
      setOfferUuidCode(code);
      setOfferPreviewOpen(false);
      setPassportModalSki(prev => prev && prev.id === passportModalSki.id ? { ...prev, transferActive: true, offerCode: code } : prev);
      const updated = skisRef.current.map(s => s.id === passportModalSki.id ? { ...s, transferActive: true } : s);
      // Oppdaterer kun lokal status (selve offer ligger i Supabase RPC)
      skisRef.current = updated;
      setSkis(updated);
      const scope = activeScopeRef.current;
      if (scope) localStorage.setItem(getScopedKey(scope, "skis"), JSON.stringify(updated));
      setSyncMessage("Engangskode (24t) opprettet via offer_ski");
    } catch (err) {
      alert("Kunne ikke aktivere eierskifte: " + (err?.message || "ukjent feil"));
    } finally {
      setPassportTransferLoading(false);
    }
  };

  const handleCancelOfferSki = async () => {
    if (!passportModalSki || !supabase || !isCloudMode) return;
    setPassportTransferLoading(true);
    try {
      await rpcCancelSki(supabase, passportModalSki.id);
      setOfferUuidCode("");
      setOfferPreviewOpen(false);
      setOfferPreviewSnapshot(null);
      setPassportModalSki(prev => prev && prev.id === passportModalSki.id ? { ...prev, transferActive: false, offerCode: "" } : prev);
      const updated = skisRef.current.map(s => s.id === passportModalSki.id ? { ...s, transferActive: false } : s);
      skisRef.current = updated;
      setSkis(updated);
      const scope = activeScopeRef.current;
      if (scope) localStorage.setItem(getScopedKey(scope, "skis"), JSON.stringify(updated));
      setSyncMessage("Eierskifte avbrutt (cancel_ski)");
    } catch (err) {
      alert("Kunne ikke avbryte eierskifte: " + (err?.message || "ukjent feil"));
    } finally {
      setPassportTransferLoading(false);
    }
  };

  const handleToggleTransfer = async (active) => {
    if (!passportModalSki) return;
    if (isCloudMode) {
      if (active) handlePrepareOfferPreview();
      else await handleCancelOfferSki();
      return;
    }
    setPassportTransferLoading(true);
    try {
      const res = await fetch(`/api/ski/${encodeURIComponent(passportModalSki.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ski: sanitizeSkiForShare(passportModalSki),
          transferActive: active
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const updatedSki = {
          ...passportModalSki,
          transferActive: data.transferActive,
          transferCode: data.transferCode
        };
        setPassportModalSki(updatedSki);

        const updatedSkis = skis.map(s => s.id === passportModalSki.id ? {
          ...s,
          transferActive: data.transferActive,
          transferCode: data.transferCode
        } : s);
        persistSkis(updatedSkis);
      } else {
        alert("Kunne ikke endre overføringsstatus: " + (data.error || "Ukjent feil"));
      }
    } catch (err) {
      alert("Feil under overføringstilkobling: " + err.message);
    } finally {
      setPassportTransferLoading(false);
    }
  };

  const handleCopyShareLink = (ski) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const shareUrl = `${origin}/ski/${ski.id}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl);
      setPassportCopiedLink(true);
      setTimeout(() => setPassportCopiedLink(false), 2500);
    } else {
      alert("Delingslenke: " + shareUrl);
    }
  };

  const handleCopyTransferPin = (code) => {
    if (!code) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(code));
      setPassportCopiedPin(true);
      setTimeout(() => setPassportCopiedPin(false), 2500);
    }
  };

  const handleCopyJsonExport = (ski) => {
    const payload = buildSkiCardExport(ski);
    if (!payload) return;
    const text = JSON.stringify(payload, null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        setPassportCopiedJson(true);
        setTimeout(() => setPassportCopiedJson(false), 2500);
      }).catch(() => {
        prompt("Kopier JSON-kopi av skikort (uten persondata):", text);
      });
    } else {
      prompt("Kopier JSON-kopi av skikort (uten persondata):", text);
    }
  };

  const handleSaveEditedSki = (e) => {
    e.preventDefault();
    if (!editingSki) return;
    setEditError("");

    const targetMemberId = editingSki.memberId || activeMemberId;
    const discipline = getSkiDiscipline(editingSki);
    const isXC = discipline === "langrenn";

    const validationError = isXC
      ? validateSkiInput(editingSki, skis, targetMemberId, editingSki.id)
      : validateAlpineOrTouringInput(editingSki, skis, targetMemberId, editingSki.id);
    if (validationError) {
      setEditError(validationError);
      return;
    }

    const purchaseError = validatePurchaseFields(editingSki);
    if (purchaseError) {
      setEditError(purchaseError);
      return;
    }

    const nickError = validateNickname(editingSki.nickname);
    if (nickError) {
      setEditError(nickError);
      return;
    }

    const purchaseNorm = normalizePurchaseFields(editingSki);
    const cleanNumber = normalizeHashToken(editingSki.skiNumber);
    const cleanTag = isXC ? normalizeHashToken(editingSki.tag) : "";
    const cleanNickname = normalizeNickname(editingSki.nickname);
    const cleanSki = isXC ? {
      ...editingSki,
      ...purchaseNorm,
      nickname: cleanNickname,
      discipline: "langrenn",
      skiNumber: cleanNumber || getNextSkiNumber(skis.filter(s => s.id !== editingSki.id && s.memberId === targetMemberId)),
      tag: cleanTag,
      brand: String(editingSki.brand || "").trim(),
      model: String(editingSki.model || "").trim(),
      camberType: String(editingSki.camberType || "").trim(),
      grind: String(editingSki.grind || "").trim(),
      lengthCm: parseOptionalNumber(editingSki.lengthCm),
      weightKgMin: parseOptionalNumber(editingSki.weightKgMin),
      weightKgMax: parseOptionalNumber(editingSki.weightKgMax),
      tempOptimalMin: parseOptionalNumber(editingSki.tempOptimalMin),
      tempOptimalMax: parseOptionalNumber(editingSki.tempOptimalMax),
      hbw: parseOptionalNumber(editingSki.hbw),
      fbw: parseOptionalNumber(editingSki.fbw),
      pocketFrontCm: parseOptionalNumber(editingSki.pocketFrontCm),
      pocketRearCm: parseOptionalNumber(editingSki.pocketRearCm),
      goodOn: normalizeConditionMap(editingSki.goodOn),
      badOn: normalizeConditionMap(editingSki.badOn),
      updatedAt: new Date().toISOString()
    } : {
      ...editingSki,
      ...purchaseNorm,
      nickname: cleanNickname,
      discipline,
      skiNumber: cleanNumber || getNextSkiNumber(skis.filter(s => s.id !== editingSki.id && s.memberId === targetMemberId)),
      tag: "",
      brand: String(editingSki.brand || "").trim(),
      model: String(editingSki.model || "").trim(),
      alpineCategory: String(editingSki.alpineCategory || (discipline === "topptur" ? "Topptur" : "")).trim(),
      type: String(editingSki.alpineCategory || (discipline === "topptur" ? "Topptur" : "Alpint")).trim(),
      lengthCm: parseNumOrNull(editingSki.lengthCm),
      waistMm: parseNumOrNull(editingSki.waistMm),
      radiusM: parseNumOrNull(editingSki.radiusM),
      bindingType: String(editingSki.bindingType || "").trim(),
      edgeAngleDeg: parseNumOrNull(editingSki.edgeAngleDeg),
      baseAngleDeg: parseNumOrNull(editingSki.baseAngleDeg),
      skiDays: parseNumOrNull(editingSki.skiDays) ?? 0,
      preferredSurface: String(editingSki.preferredSurface || "").trim(),
      notes: String(editingSki.notes || "").trim(),
      updatedAt: new Date().toISOString()
    };

    const updated = skis.map(s => s.id === cleanSki.id ? cleanSki : s);
    persistSkis(updated);

    // Oppdater offentlig delingsbuffer kun i lokal/demo-modus (skybrukere bruker Supabase)
    if (!isCloudMode) {
      fetch(`/api/ski/${encodeURIComponent(cleanSki.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ski: sanitizeSkiForShare(cleanSki) })
      }).catch(() => {});
    }

    setEditingSki(null);
    setEditError("");
  };

  const handleClaimSkiDirect = async (e) => {
    e.preventDefault();
    let cleanId = importSkiId.trim();
    if (!cleanId) {
      return alert("Oppgi Ski-ID eller delingslenke.");
    }
    if (cleanId.includes('/ski/')) {
      const parts = cleanId.split('/ski/');
      cleanId = parts[parts.length - 1].split('?')[0].replace(/\/$/, '');
    }
    const cleanPin = importPinCode.trim();
    if (!cleanPin) {
      return alert("Oppgi den 4-sifrede overføringskoden fra selger.");
    }

    setImportLoading(true);
    try {
      const res = await fetch('/api/ski/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skiId: cleanId, code: cleanPin })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Overføringen feilet. Sjekk koden.");
      }

      const cleanIncoming = sanitizeSkiForShare(data.ski);
      const claimedId = cleanIncoming.id || ("ski-" + Date.now());
      const existingSame = skis.find(s => s.id === claimedId);
      const transferEntry = {
        date: new Date().toISOString().split("T")[0],
        title: "Eierskifte: Overtatt via SkiPark Pro digitalt skikort",
        type: "Overtakelse"
      };
      const merged = mergeTechnicalHistory(
        existingSame || null,
        {
          grindHistory: cleanIncoming.grindHistory,
          maintenanceLog: [transferEntry, ...(cleanIncoming.maintenanceLog || [])]
        }
      );

      const importedSki = {
        ...cleanIncoming,
        id: claimedId,
        memberId: activeMemberId,
        importKind: "transfer",
        isDemo: false,
        transferActive: false,
        transferCode: null,
        grindHistory: merged.grindHistory,
        maintenanceLog: merged.maintenanceLog
      };

      const updatedSkis = [importedSki, ...skis.filter(s => s.id !== importedSki.id)];
      persistSkis(updatedSkis);
      setShowImportPassportModal(false);
      setImportSkiId("");
      setImportPinCode("");
      alert(`Eierskifte fullført lokalt for ${importedSki.brand} ${importedSki.model} (${importedSki.skiNumber || ''}) med teknisk historikk (uten selgers persondata). Selger sletter selv paret fra sin lokale stall.`);
    } catch (err) {
      alert(err.message);
    } finally {
      setImportLoading(false);
    }
  };

  const handleClaimSkiCloud = async (e) => {
    e.preventDefault();
    if (!supabase || !isCloudMode) return;
    const cleanCode = claimCodeUuid.trim();
    const targetAthlete = claimAthleteId || activeMemberId;
    if (!isUuid(cleanCode)) {
      return alert("Oppgi en gyldig engangskode (UUID) fra selger.");
    }
    if (!isUuid(targetAthlete)) {
      return alert("Velg en gyldig mottaker-løper først.");
    }
    setImportLoading(true);
    try {
      const newSkiId = await rpcClaimSki(supabase, cleanCode, targetAthlete);
      setShowImportPassportModal(false);
      setClaimCodeUuid("");
      await refreshFromCloud({ checkMigration: false });
      setSelectedSkiId(newSkiId);
      setView("detail");
      alert("Eierskifte fullført via Supabase. Skiparet ligger nå i din stall og selgers rad er automatisk arkivert.");
    } catch (err) {
      alert("Overtakelse feilet: " + (err?.message || "ukjent feil"));
    } finally {
      setImportLoading(false);
    }
  };

  const handleImportPassport = (jsonString) => {
    try {
      const data = JSON.parse(jsonString.trim());
      const result = applySkiCardCopyImport(data, skis, activeMemberId, { makeId: makeUuid });
      persistSkis(result.skis);
      setSelectedSkiId(result.ski.id);
      setShowImportPassportModal(false);
      setPassportInputText("");
      setView("detail");
      if (result.status === "merged") {
        alert(`Kopien fantes allerede – slo sammen teknisk historikk uten duplikater for ${result.ski.brand} ${result.ski.model}. Originalen er urørt.`);
      } else {
        alert(`Importert som kopi (uten persondata): ${result.ski.brand} ${result.ski.model}. Originalen er ikke overført eller slettet.`);
      }
    } catch (err) {
      alert("Feil ved import: " + err.message);
    }
  };

  // Privat kvittering håndteres nå i ReceiptVaultAndRedaction (Supabase Storage, aldri base64 i payload)

  const handleConnectStrava = async (overrideId, overrideSecret) => {
    try {
      const scope = activeScopeRef.current;
      const cId = overrideId || customClientId || (typeof window !== 'undefined' && scope ? localStorage.getItem(getScopedKey(scope, "strava_client_id")) : "") || "";
      const cSec = overrideSecret || customClientSecret || (typeof window !== 'undefined' && scope ? localStorage.getItem(getScopedKey(scope, "strava_client_secret")) : "") || "";

      let url = `/api/strava/auth-url?origin=${encodeURIComponent(window.location.origin)}`;
      if (cId && cSec) {
        url += `&client_id=${encodeURIComponent(cId.trim())}&client_secret=${encodeURIComponent(cSec.trim())}`;
      }

      const res = await fetch(url);
      const data = await res.json();

      if (!data.configured) {
        setShowStravaConfigModal(true);
        return;
      }

      window.open(data.url, 'strava_oauth', 'width=600,height=750,left=200,top=100');
    } catch (err) {
      alert("Klarte ikke å åpne Strava: " + err.message);
    }
  };

  const handleSaveStravaCredentials = (e) => {
    e.preventDefault();
    if (!customClientId.trim() || !customClientSecret.trim()) {
      alert("Vennligst fyll ut både Client ID og Client Secret fra Strava.");
      return;
    }
    const scope = activeScopeRef.current;
    if (scope) {
      localStorage.setItem(getScopedKey(scope, "strava_client_id"), customClientId.trim());
      localStorage.setItem(getScopedKey(scope, "strava_client_secret"), customClientSecret.trim());
    }
    setShowStravaConfigModal(false);
    handleConnectStrava(customClientId.trim(), customClientSecret.trim());
  };

  const handleDisconnectStrava = () => {
    if (window.confirm("Vil du koble fra Strava?")) {
      const scope = activeScopeRef.current;
      if (scope) {
        localStorage.removeItem(getScopedKey(scope, "strava_token"));
        localStorage.removeItem(getScopedKey(scope, "strava_athlete"));
        localStorage.removeItem(getScopedKey(scope, "strava_connected"));
      }
      setStravaToken(null);
      setStravaAthlete(null);
      setStravaConnected(false);
      alert("Strava er nå koblet fra.");
    }
  };

  const handleRunDemoSync = () => {
    const demoActivities = [
      { id: "demo-act-1", title: "Kveldstur Sjusjøen #speedmax", distanceKm: 24.5, date: "I dag", type: "NordicSki" },
      { id: "demo-act-2", title: "Klassisk i Nordmarka #redline", distanceKm: 18.0, date: "I går", type: "NordicSki" },
      { id: "demo-act-3", title: "Rundløype Beitostølen", distanceKm: 14.2, date: "3 dager siden", type: "NordicSki" }
    ];

    processIncomingActivities(demoActivities, true);
  };

  const skiSport = {NordicSki:'langrenn',AlpineSki:'alpint',BackcountrySki:'topptur'};
  const normalizeTag = x=>String(x||'').normalize('NFC').trim().replace(/^#+/,'').toLowerCase();
  const logTitle = act=>'Strava: '+act.title+' (+'+act.distanceKm+' km)';
  const alreadyLogged = (list,act)=>list.some(s=>(s.maintenanceLog||[]).some(x=>x.stravaActivityId===act.id || (!x.stravaActivityId && x.title===logTitle(act))));
  const ignoredKey = 'skipark.ignored.' + JSON.stringify([user?.id,activeMemberId]);
  const ignoredTrips = ()=>{try{return new Set(JSON.parse(localStorage.getItem(ignoredKey)||'[]'))}catch{return new Set()}};
  const ignoreTrip = act=>{const ids=ignoredTrips();ids.add(act.id);try{localStorage.setItem(ignoredKey,JSON.stringify([...ids]))}catch{}setUnassignedActivities(prev=>prev.filter(x=>x.id!==act.id))};
  const processIncomingActivities = (activities, isDemo = false) => {
    let matchedCount=0, tempSkis=[...skis];
    const unassigned=[], ignored=ignoredTrips();
    activities.forEach(act=>{
      if(!skiSport[act.type] || ignored.has(act.id) || alreadyLogged(tempSkis,act))return;
      const tags=new Set([...(String(act.title||'').normalize('NFC').match(/#[\p{L}\p{N}_-]+/gu)||[]),...(act.tags||[])].map(normalizeTag));
      const matches=memberSkis.filter(s=>getSkiDiscipline(s)===skiSport[act.type] && normalizeTag(s.tag) && tags.has(normalizeTag(s.tag)));
      const matchedSki=matches.length===1 ? matches[0] : null;













      if (matchedSki) {
        tempSkis = tempSkis.map(s => s.id === matchedSki.id ? {
          ...s,
          stravaKm: Math.round(((s.stravaKm || 0) + act.distanceKm) * 10) / 10,
          maintenanceLog: [
            { 
              date: act.date || new Date().toISOString().split("T")[0], 
              title: `Strava: ${act.title} (+${act.distanceKm} km)`, 
              type: "Økt", stravaActivityId: act.id
            },
            ...(s.maintenanceLog || [])
          ]
        } : s);
        matchedCount++;
      } else {
        unassigned.push(act);
      }
    });

    if(matchedCount) persistSkis(tempSkis);
    setUnassignedActivities(unassigned);

    const modeText = isDemo ? "Demosynkronisering fullført!" : "Ekte Strava-synkronisering fullført!";
    alert(modeText + "\nKoblet automatisk: " + matchedCount + "\nTil gjennomgang: " + unassigned.length);
  };

  const handleSyncStravaActivities = async () => {
    if (!stravaToken) {
      // Hvis ikke ekte token finnes, tilby brukeren valg mellom å koble ekte eller kjøre demodata
      const runDemo = window.confirm(
        "Du har ikke koblet til en aktiv Strava-konto ennå.\n\nVil du kjøre en DEMOSYNKRONISERING med eksempeløkter for å teste funksjonen?\n(Trykk 'Avbryt' for å koble til ekte Strava)."
      );
      if (runDemo) {
        handleRunDemoSync();
      } else {
        handleConnectStrava();
      }
      return;
    }

    setStravaSyncing(true);
    try {
      const res = await fetch('/api/strava/activities', {
        headers: {
          'Authorization': `Bearer ${stravaToken}`
        }
      });

      if (res.status === 401) {
        alert("Innloggingen mot Strava har utløpt. Vennligst koble til på nytt.");
        handleDisconnectStrava();
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Kunne ikke hente Strava-økter");
      }

      const data = await res.json();
      const realActivities = data.activities || [];

      if (realActivities.length === 0) {
        setUnassignedActivities([]); alert("Ingen skiturer blant de 40 siste aktivitetene.");
        return;
      }

      processIncomingActivities(realActivities, false);
    } catch (err) {
      alert("Feil under henting av Strava-økter: " + err.message + "\n\nDu kan teste med demosynk i mellomtiden.");
    } finally {
      setStravaSyncing(false);
    }
  };

  const handleAssignActivity = (act, targetSkiId) => {
    if(alreadyLogged(skis,act))return;
    const updated = skis.map(s => s.id === targetSkiId ? {
      ...s,
      stravaKm: Math.round(((s.stravaKm || 0) + act.distanceKm) * 10) / 10,
      maintenanceLog: [
        { date: act.date, title: logTitle(act), type: "Økt", stravaActivityId: act.id },
        ...(s.maintenanceLog || [])
      ]
    } : s);
    persistSkis(updated);
    setUnassignedActivities(unassignedActivities.filter(a => a.id !== act.id));
  };

  const isWeatherReady = Boolean(weatherReady && weatherData && !weatherLoading && weatherSpotKey === getSpotKey(selectedSpot));

  const evaluateSki = (ski) => {
    if (!isWeatherReady) {
      return {
        matchScore: null,
        hasMatch: false,
        reasons: [],
        warnings: [],
        isWeightMatch: null,
        isTempMatch: null,
        bindingRecommendation: ski.bindingShift || "0 (Nøytral)",
        conditionSummary: weatherLoading ? "Henter værdata..." : "Værdata ikke klare"
      };
    }

    const reasons = [];
    const warnings = [];
    let score = 50; // nøytralt utgangspunkt når ingen målinger/fører er oppgitt
    let hasCriteria = false;

    const minW = parseOptionalNumber(ski.weightKgMin);
    const maxW = parseOptionalNumber(ski.weightKgMax);
    const w = parseOptionalNumber(currentMember?.weightKg);
    let isWeightMatch = null;

    // 1. Vektmatch (kun hvis faktisk registrert)
    if (w !== null && (minW !== null || maxW !== null)) {
      hasCriteria = true;
      const aboveMin = minW === null || w >= minW;
      const belowMax = maxW === null || w <= maxW;
      isWeightMatch = aboveMin && belowMax;
      if (isWeightMatch) {
        score += 18;
        reasons.push(`Vekt passer (${w} kg innenfor ${formatRange(minW, maxW, "kg")})`);
      } else if (minW !== null && w < minW) {
        const diff = Math.round((minW - w) * 10) / 10;
        score -= Math.min(25, Math.round(diff * 3.5));
        warnings.push(`Løper er ${diff} kg under registrert min-vekt (${minW} kg)`);
      } else if (maxW !== null && w > maxW) {
        const diff = Math.round((w - maxW) * 10) / 10;
        score -= Math.min(28, Math.round(diff * 4));
        warnings.push(`Løper er ${diff} kg over registrert maks-vekt (${maxW} kg)`);
      }
    }

    // 2. Temperatur- og førematch (kun hvis faktisk registrert)
    let isTempMatch = null;
    const t = weatherData?.temp;
    const tMin = parseOptionalNumber(ski.tempOptimalMin);
    const tMax = parseOptionalNumber(ski.tempOptimalMax);
    if (typeof t === 'number' && (tMin !== null || tMax !== null)) {
      hasCriteria = true;
      const aboveMin = tMin === null || t >= tMin;
      const belowMax = tMax === null || t <= tMax;
      isTempMatch = aboveMin && belowMax;
      if (isTempMatch) {
        score += 18;
        reasons.push(`Temperatur matcher (${t}°C innenfor ${formatRange(tMin, tMax, "°C")})`);
      } else if (tMin !== null && t < tMin) {
        const diff = Math.round((tMin - t) * 10) / 10;
        score -= Math.min(30, Math.round(diff * 4.5));
        warnings.push(`${diff}°C kaldere enn oppgitt område`);
      } else if (tMax !== null && t > tMax) {
        const diff = Math.round((t - tMax) * 10) / 10;
        score -= Math.min(32, Math.round(diff * 5));
        warnings.push(`${diff}°C varmere enn oppgitt område`);
      }
    }

    // 3. «Bra på» og «Dårlig på» — fungerer også helt UTEN målinger!
    // Snøtype og spor gjettes ALDRI fra lufttemperatur; brukes kun når bruker har valgt dem.
    const goodOn = normalizeConditionMap(ski.goodOn);
    const badOn = normalizeConditionMap(ski.badOn);
    const activeConditions = [];

    const tempBucket = getTempBucket(t);
    if (tempBucket) activeConditions.push({ key: "temp", id: tempBucket, label: `temperatur (${getConditionLabel("temp", tempBucket)})` });

    const humBucket = getHumidityBucket(weatherData?.humidity);
    if (humBucket) activeConditions.push({ key: "humidity", id: humBucket, label: `fuktighet (${getConditionLabel("humidity", humBucket)})` });

    if (todaySnowType) activeConditions.push({ key: "snow", id: todaySnowType, label: `snøtype (${getConditionLabel("snow", todaySnowType)})` });
    if (todayTrack) activeConditions.push({ key: "track", id: todayTrack, label: `spor (${getConditionLabel("track", todayTrack)})` });

    activeConditions.forEach(cond => {
      if (goodOn[cond.key].includes(cond.id)) {
        hasCriteria = true;
        score += 14;
        reasons.push(`Bra på ${cond.label}`);
      }
      if (badOn[cond.key].includes(cond.id)) {
        hasCriteria = true;
        score -= 24;
        warnings.push(`Dårlig på ${cond.label}`);
      }
    });

    // Målt spenn (kun når registrert)
    if (ski.hbw !== null && ski.hbw !== undefined && ski.hbw !== "") {
      reasons.push(`Registrert HBW: ${ski.hbw} mm`);
    }
    if (ski.grind) {
      reasons.push(`Slip: ${ski.grind}`);
    }

    let bindingRecommendation = ski.bindingShift || "0 (Nøytral)";
    if (!ski.bindingShift && typeof t === 'number') {
      if (ski.type === "Felleski") {
        bindingRecommendation = t >= 0 ? "-1 (Bedre glid)" : "+1 (Bedre feste)";
      } else if (ski.type === "Klassisk") {
        bindingRecommendation = t <= -8 ? "-1 (Bedre glid)" : "0 (Standard)";
      }
    }

    const baseScore = hasCriteria ? Math.max(10, Math.min(100, Math.round(score))) : 50;

    // Erfaringsbasert moderat justering (Steg 2) — ren lokal beregning kun for langrenn, aktiv løper og dette paret
    let experienceInsight = null;
    if (getSkiDiscipline(ski) === "langrenn") {
      const waxHint = getWaxAdvice(t, weatherData?.humidity, ski.type || "Klassisk");
      let kickHint = waxHint?.kick || "";
      if (ski.type === "Klassisk" && todaySnowType === "is") kickHint = "isklister";
      else if (ski.type === "Klassisk" && todaySnowType === "vat") kickHint = "våtklister";
      experienceInsight = evaluateSkiExperience(
        ski,
        {
          snowType: todaySnowType,
          track: todayTrack,
          airTempC: typeof t === "number" && Number.isFinite(t) ? t : null,
          humidity: humBucket || "",
          prep: kickHint,
          prepStrict: false
        },
        {
          baseScore,
          todayIso: getOsloTodayIso(),
          activeMemberId,
          expectedDiscipline: "langrenn",
          isWeightMatch
        }
      );
    }

    const finalScore = experienceInsight ? experienceInsight.finalScore : baseScore;

    return {
      matchScore: finalScore,
      baseMatchScore: baseScore,
      experienceInsight,
      hasMatch: true,
      hasCriteria,
      reasons,
      warnings,
      isWeightMatch,
      isTempMatch,
      bindingRecommendation,
      conditionSummary: reasons[0] || warnings[0] || "Ingen målinger eller førevalg registrert"
    };
  };

  const calculateMatch = (ski) => {
    return evaluateSki(ski).matchScore;
  };

  if (loading) {
    return <PWASplash />;
  }

  // Utlogget landingsside (gjenbruker eksisterende sesjon, OAuth, demo og Supabase-logikk)
  if (!user) {
    return (
      <LandingPage
        Logo={RacingSkiLogo}
        pwa={pwa}
        supabase={supabase}
        authMode={authMode}
        setAuthMode={setAuthMode}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        authLoading={authLoading}
        authMessage={authMessage}
        setAuthMessage={setAuthMessage}
        handleGoogleLogin={handleGoogleLogin}
        handleEmailAuth={handleEmailAuth}
        onTryDemo={() =>
          setUser({ id: "demo-user", email: "deg@skipark.pro", user_metadata: { full_name: "Skiløper" } })
        }
      />
    );
  }

  const memberSkis = skis.filter(s => s.memberId === activeMemberId || s.memberId === "all");
  const activeSki = memberSkis.find(s => s.id === selectedSkiId) || memberSkis[0] || null;

  const memberSkisWithScore = memberSkis.map(s => {
    const evalData = evaluateSki(s);
    return {
      ...s,
      ...evalData
    };
  });

  const memberDisciplines = Array.from(new Set(memberSkis.map(getSkiDiscipline)));
  const hasMultipleDisciplines = memberDisciplines.length > 1;
  const memberCrossCountrySkis = memberSkisWithScore.filter(isCrossCountrySki);
  const prefKey='skipark.today.'+JSON.stringify([user?.id || 'demo',activeMemberId]);
  let chosenDisc=todayPrefs[prefKey];
  if (!chosenDisc && typeof window!=='undefined') {try {chosenDisc=localStorage.getItem(prefKey)} catch {}}
  const dayOptions=DISCIPLINES.filter(d=>memberDisciplines.includes(d.id));
  const dayDisc=dayOptions.find(d=>d.id===chosenDisc) || dayOptions[0];
  const dayPairs=memberSkis.filter(s=>getSkiDiscipline(s)===dayDisc?.id);
  const mountain=dayPairs.length>0 && !isCrossCountrySki(dayPairs[0]);

  const advisorDataRevision = memberSkis.map((s) => {
    const logs = Array.isArray(s.maintenanceLog) ? s.maintenanceLog : [];
    const grinds = Array.isArray(s.grindHistory) ? s.grindHistory : [];
    const lastLogSig = logs.length > 0
      ? `${logs[0]?.id || ''}:${logs[0]?.updatedAt || logs[0]?.date || ''}:${String(logs[0]?.comment || logs[0]?.title || '').length}`
      : '0';
    const noteLen = String(s.notes || '').length;
    return `${s.id}:${s.brand || ''}:${s.model || ''}:${s.nickname || ''}:${s.grind || ''}:${noteLen}:${logs.length}:${grinds.length}:${lastLogSig}`;
  }).join('|');

  const searchedSkis = memberSkisWithScore.filter(s => {
    const disc = getSkiDiscipline(s);
    if (parkDisciplineFilter !== "all" && disc !== parkDisciplineFilter) return false;
    if (filter === "Klassisk" && (!isCrossCountrySki(s) || (s.type !== "Klassisk" && s.type !== "Felleski"))) return false;
    if (filter === "Skate" && (!isCrossCountrySki(s) || s.type !== "Skate")) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (s.brand || "").toLowerCase().includes(q) ||
      (s.model || "").toLowerCase().includes(q) ||
      (s.nickname || "").toLowerCase().includes(q) ||
      (s.tag || "").toLowerCase().includes(q) ||
      (s.skiNumber || "").toLowerCase().includes(q) ||
      (s.notes || "").toLowerCase().includes(q) ||
      (s.grind || "").toLowerCase().includes(q) ||
      (s.alpineCategory || "").toLowerCase().includes(q) ||
      (s.bindingType || "").toLowerCase().includes(q)
    );
  });

  const sortedSkis = [...searchedSkis].sort((a, b) => {
    if ((view === "recommender" || sortBy === "match") && isWeatherReady) return (b.matchScore ?? 0) - (a.matchScore ?? 0);
    if (sortBy === "number") return (a.skiNumber || "").localeCompare(b.skiNumber || "", undefined, { numeric: true });
    if (sortBy === "km") return (b.stravaKm || 0) - (a.stravaKm || 0);
    return 0;
  });

  // Skivelger kandidater filtrert på langrenn + valgt stilart (holder Alpint/Topptur helt utenfor)
  const candidateSkis = memberCrossCountrySkis.filter(s => {
    if (recommenderStyle === "Klassisk") return s.type === "Klassisk" || s.type === "Felleski";
    if (recommenderStyle === "Skate") return s.type === "Skate";
    return true;
  });

  const rankedSkis = isWeatherReady
    ? [...candidateSkis].sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))
    : candidateSkis;
  const bestSki = isWeatherReady ? (rankedSkis[0] || null) : null;
  const bestClassicSki = isWeatherReady
    ? memberCrossCountrySkis.filter(s => s.type === "Klassisk" || s.type === "Felleski").sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))[0]
    : null;
  const bestSkateSki = isWeatherReady
    ? memberCrossCountrySkis.filter(s => s.type === "Skate").sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))[0]
    : null;
  const getStoredTodaySkiId = (discipline) => {
    const discKey = discipline || 'langrenn';
    const storageKey = buildTodaySelectionStorageKey({
      userId: user?.id || 'demo',
      memberId: activeMemberId,
      discipline: discKey
    });
    const mem = todaySkiChoices[storageKey];
    if (mem !== undefined) {
      if (!mem) return null;
      return mem.date === todayOsloIso ? mem.skiId : null;
    }
    if (typeof window === 'undefined') return null;
    const read = readStoredTodaySkiChoice(window.localStorage, {
      userId: user?.id || 'demo',
      memberId: activeMemberId,
      discipline: discKey,
      todayIso: todayOsloIso
    });
    return read.skiId;
  };

  const selectTodaySki = (discipline, skiId) => {
    const discKey = discipline || 'langrenn';
    const storageKey = buildTodaySelectionStorageKey({
      userId: user?.id || 'demo',
      memberId: activeMemberId,
      discipline: discKey
    });
    setTodaySkiChoices((prev) => ({
      ...prev,
      [storageKey]: { date: todayOsloIso, skiId }
    }));
    if (typeof window !== 'undefined') {
      writeStoredTodaySkiChoice(window.localStorage, {
        userId: user?.id || 'demo',
        memberId: activeMemberId,
        discipline: discKey,
        todayIso: todayOsloIso,
        skiId
      });
    }
  };

  const resetTodaySkiChoice = (discipline) => {
    const discKey = discipline || 'langrenn';
    const storageKey = buildTodaySelectionStorageKey({
      userId: user?.id || 'demo',
      memberId: activeMemberId,
      discipline: discKey
    });
    setTodaySkiChoices((prev) => ({
      ...prev,
      [storageKey]: null
    }));
    if (typeof window !== 'undefined') {
      clearStoredTodaySkiChoice(window.localStorage, {
        userId: user?.id || 'demo',
        memberId: activeMemberId,
        discipline: discKey
      });
    }
  };

  const rawStoredXcSkiId = getStoredTodaySkiId('langrenn');
  const validXcStoredSkiId = rawStoredXcSkiId && memberCrossCountrySkis.some((s) => s.id === rawStoredXcSkiId)
    ? rawStoredXcSkiId
    : null;
  const resolvedTodayXc = resolveTodayActiveSki({
    rankedSkis,
    recommendedSki: bestSki,
    storedSkiId: validXcStoredSkiId
  });
  const activeTodaySki = resolvedTodayXc.activeSki;
  const isManualTodaySelection = resolvedTodayXc.isManualSelection;

  const rawStoredMountainSkiId = dayDisc?.id && dayDisc.id !== 'langrenn'
    ? getStoredTodaySkiId(dayDisc.id)
    : null;
  const validMountainStoredSkiId = rawStoredMountainSkiId && dayPairs.some((s) => s.id === rawStoredMountainSkiId)
    ? rawStoredMountainSkiId
    : null;

  const todayWaxAdvice = buildTodayWaxAdvice(activeTodaySki, {
    temp: isWeatherReady ? weatherData?.temp : null,
    humidity: isWeatherReady ? weatherData?.humidity : null,
    snowType: todaySnowType,
    track: todayTrack,
    isWeatherReady,
    todayIso: todayOsloIso
  });

  const filteredFaqs = FAQ_ITEMS.filter(item => {
    const matchesCat = faqCategory === "all" || item.category === faqCategory;
    if (!matchesCat) return false;
    if (!faqSearchQuery.trim()) return true;
    const q = faqSearchQuery.toLowerCase();
    return item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q) || item.categoryLabel.toLowerCase().includes(q);
  });

  const activeTab = resolveActiveTab(view, prevTabForPrepp);
  const hasMultipleCandidates = candidateSkis.length > 1;
  const hasMultipleMemberSkis = memberSkis.length > 1;

  const openPreppFrom = (originTab) => {
    setPrevTabForPrepp(originTab);
    setPreppInitialQuery("");
    setView("prepp");
  };

  const handleNavSelect = (tabId) => {
    if (tabId === "park") {
      setView("park");
    } else if (tabId === "history") {
      setView("history");
    } else if (tabId === "profile") {
      setView("profile");
    } else {
      setView("recommender");
    }
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" });
  };

  const buildTodayConditionsForSki = (targetSki) => {
    const disc = getSkiDiscipline(targetSki);
    const out = {};
    if (isWeatherReady) {
      if (selectedSpot?.name) out.location = selectedSpot.name;
      if (typeof weatherData?.temp === "number" && Number.isFinite(weatherData.temp)) out.airTempC = weatherData.temp;
      if (typeof weatherData?.humidity === "number" && Number.isFinite(weatherData.humidity)) {
        out.humidity = getHumidityBucketValue(weatherData.humidity);
      }
    }
    if (todaySnowType) out.snowType = todaySnowType;
    if (disc === "langrenn") {
      if (todayTrack) out.track = todayTrack;
    } else if (todayMountainSurface) {
      out.surface = todayMountainSurface;
    }
    return out;
  };

  const handleSaveExperienceEntry = (input) => {
    if (!experienceModal?.skiId) return { ok: false, error: "Fant ikke skiparet." };
    const targetSki = skis.find(s => s.id === experienceModal.skiId && (s.memberId === activeMemberId || s.memberId === "all"));
    if (!targetSki) return { ok: false, error: "Fant ikke skiparet for aktiv løper." };

    const res = experienceModal.entry
      ? updateLogEntryOnSki(targetSki, experienceModal.entry._entryId || experienceModal.entry.id, input, { mode: "experience" })
      : addExperienceEntryToSki(targetSki, input);

    if (!res.ok) return res;
    persistSkis(skis.map(s => s.id === targetSki.id ? res.ski : s));
    setExperienceModal(null);
    setLogActionFeedback(experienceModal.entry ? "Erfaring oppdatert." : "Erfaring lagret.");
    return { ok: true };
  };

  const handleSaveManualLogEdit = (input) => {
    if (!manualLogEditModal?.skiId || !manualLogEditModal?.entry) return { ok: false, error: "Fant ikke loggposten." };
    const targetSki = skis.find(s => s.id === manualLogEditModal.skiId && (s.memberId === activeMemberId || s.memberId === "all"));
    if (!targetSki) return { ok: false, error: "Fant ikke skiparet for aktiv løper." };

    const res = updateLogEntryOnSki(
      targetSki,
      manualLogEditModal.entry._entryId || manualLogEditModal.entry.id,
      input,
      { mode: "manual" }
    );
    if (!res.ok) return res;
    persistSkis(skis.map(s => s.id === targetSki.id ? res.ski : s));
    setManualLogEditModal(null);
    setLogActionFeedback("Loggpost oppdatert.");
    return { ok: true };
  };

  const handleDeleteLogEntry = (skiId, entryId) => {
    const targetSki = skis.find(s => s.id === skiId && (s.memberId === activeMemberId || s.memberId === "all"));
    if (!targetSki) return;
    const res = deleteLogEntryFromSki(targetSki, entryId);
    if (!res.ok) {
      setLogActionFeedback(res.error || "Kunne ikke slette posten.");
      setConfirmDeleteLogKey(null);
      return;
    }
    persistSkis(skis.map(s => s.id === targetSki.id ? res.ski : s));
    setConfirmDeleteLogKey(null);
    setLogActionFeedback("Loggpost slettet.");
  };

  const handleDeleteGrindEntry = (skiId, grindIdx) => {
    const targetSki = skis.find(s => s.id === skiId && (s.memberId === activeMemberId || s.memberId === "all"));
    if (!targetSki) return;
    const res = deleteGrindHistoryEntry(targetSki, grindIdx);
    if (!res.ok) return;
    persistSkis(skis.map(s => s.id === targetSki.id ? res.ski : s));
    setConfirmDeleteGrindIdx(null);
    setLogActionFeedback("Slippost slettet.");
  };

  const combinedHistoryEntries = (() => {
    const targetSkis = historySkiFilter === "all"
      ? memberSkis
      : memberSkis.filter(s => s.id === historySkiFilter);
    const seen = new Set();
    const rows = [];
    for (const s of targetSkis) {
      const skiLabel = `${s.skiNumber || ''} ${s.brand || ''} ${s.model || ''}`.trim();
      const decorated = decorateLogEntriesWithIds(s);
      for (const l of decorated) {
        const key = l.id ? `${s.id}|id:${l.id}` : `${s.id}|${l.date || ''}|${l.type || ''}|${l.title || ''}|${l.stravaActivityId || ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({
          ski: s,
          skiId: s.id,
          skiNumber: s.skiNumber || '#01',
          skiLabel,
          entryKey: `${s.id}:${l._entryId}`,
          entryId: l._entryId,
          rawEntry: l,
          sourceKind: "log",
          date: l.date || '',
          type: l.type || 'Notat',
          title: l.comment || l.title || '',
          airTempC: l.airTempC,
          snowTempC: l.snowTempC,
          createdAt: l.createdAt || l.updatedAt || ''
        });
      }
      const grindArr = Array.isArray(s.grindHistory) ? s.grindHistory : [];
      grindArr.forEach((g, gIdx) => {
        const title = `${g.code || ''}${g.note ? ' – ' + g.note : ''}`.trim();
        const linked = g.logId && decorated.some(d => d.id === g.logId);
        const dupTitle = decorated.some(d => d.type === 'Slip' && String(d.date || '') === String(g.date || '') && String(d.title || '').trim() === title);
        if (linked || dupTitle) return;
        const key = `${s.id}|${g.date || ''}|Slip|${title}`;
        if (seen.has(key)) return;
        seen.add(key);
        rows.push({
          ski: s,
          skiId: s.id,
          skiNumber: s.skiNumber || '#01',
          skiLabel,
          entryKey: `${s.id}:grind:${gIdx}`,
          grindIndex: gIdx,
          sourceKind: "grind",
          date: g.date || '',
          type: 'Slip',
          title,
          airTempC: undefined,
          snowTempC: undefined,
          createdAt: ''
        });
      });
    }
    return rows.sort((a, b) => {
      const d = String(b.date || '').localeCompare(String(a.date || ''));
      if (d !== 0) return d;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  })();

  return (
    <div className="sp-main">
      <div className="sp-container">

        {/* KOMPAKT TOPP-BAR: LOGO + ENKEL LØPERVELGER */}
        <header style={{ background: '#ffffff', borderRadius: '18px', padding: '10px 14px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
            <RacingSkiLogo size={36} />
            <div style={{ minWidth: 0 }}>
              <h1 style={{ fontSize: '18px', fontWeight: '800', margin: 0, lineHeight: 1.15, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span>SkiPark <span style={{ color: '#0284c7' }}>Pro</span></span>
                <BetaBadge />
              </h1>
              <SponsorCredit compact />
            </div>
          </div>

          <select
            aria-label="Velg løper"
            className="sp-header-select"
            value={activeMemberId}
            onChange={(e) => {
              persistActiveMember(e.target.value);
              setSelectedSkiId(null);
              setHistorySkiFilter("all");
            }}
            style={{ background: '#f8fafc', border: '1.5px solid #cbd5e1', color: '#0f172a', padding: '8px 10px', borderRadius: '12px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', minWidth: 0 }}
          >
            {activeMembers.map(m => (
              <option key={m.id} value={m.id}>{m.name} ({m.weightKg} kg)</option>
            ))}
          </select>
        </header>

        {/* RESPONSIV NAVIGASJON: FAST BUNNMENY PÅ MOBIL, FANER ØVERST PÅ DESKTOP */}
        <AppNav
          activeTab={activeTab}
          onSelect={handleNavSelect}
          placement="both"
          skiCount={memberSkis.length}
        />

        <OfflineStatusBanner
          isOnline={pwa.isOnline}
          hasVerifiedLocalBackup={Boolean(
            activeScopeRef.current &&
            typeof window !== 'undefined' &&
            localStorage.getItem(getScopedKey(activeScopeRef.current, 'skis')) !== null
          )}
        />
        <PWAInstallTip pwa={pwa} />

        {/* KOMPAKT SYNKR.-STATUS, KONFLIKT & BEKREFTET ENGANGSIMPORT */}
        {(isCloudMode || syncStatus === "local") && (
          <div style={{ marginTop: '10px', background: syncStatus === 'conflict' ? '#fef2f2' : syncStatus === 'error' ? '#fff7ed' : isCloudMode ? '#f0fdf4' : '#f8fafc', border: '1px solid ' + (syncStatus === 'conflict' ? '#fca5a5' : syncStatus === 'error' ? '#fdba74' : isCloudMode ? '#bbf7d0' : '#e2e8f0'), borderRadius: '12px', padding: '8px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12px' }}>
            <span style={{ color: syncStatus === 'conflict' ? '#b91c1c' : syncStatus === 'error' ? '#9a3412' : isCloudMode ? '#0f766e' : '#475569', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              {syncStatus === 'syncing' ? <RefreshCw size={13} /> : syncStatus === 'conflict' ? <AlertTriangle size={13} /> : syncStatus === 'error' ? <X size={13} /> : isCloudMode ? <Check size={13} /> : <span style={{ width: '7px', height: '7px', borderRadius: '999px', background: '#94a3b8', display: 'inline-block' }} />}
              {syncMessage || (isCloudMode ? 'Sky tilkoblet' : 'Lokal modus')}
              {syncLastAt && isCloudMode && syncStatus === 'synced' ? ` (${new Date(syncLastAt).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })})` : ''}
            </span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {syncConflicts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowConflictModal(true)}
                  style={{ minHeight: '36px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}
                >
                  Løs konflikt ({syncConflicts.length})
                </button>
              )}
              {isCloudMode && (
                <button
                  type="button"
                  onClick={() => refreshFromCloud({ checkMigration: false })}
                  style={{ minHeight: '44px', background: '#ffffff', color: '#0f172a', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Oppdater
                </button>
              )}
            </div>
          </div>
        )}

        {isCloudMode && migrationOffer && migrationOffer.totalToInsert > 0 && (
          <div style={{ marginTop: '10px', background: '#eff6ff', border: '1.5px solid #0284c7', borderRadius: '14px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '13px', fontWeight: '900', color: '#0369a1' }}>
              Bekreftet engangsimport fra lokal kontobackup
            </div>
            <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.4 }}>
              Fant <strong>{migrationOffer.athletesToInsert.length}</strong> løpere, <strong>{migrationOffer.skisToInsert.length}</strong> skipar og <strong>{migrationOffer.waxToInsert.length}</strong> prepp-oppføringer som ikke finnes i skyen ennå.
              {migrationOffer.skippedExistingCount > 0 ? ` (${migrationOffer.skippedExistingCount} eksisterende rader overskrives ikke.)` : ''}
              {migrationOffer.skippedDemoCount > 0 ? ` (${migrationOffer.skippedDemoCount} demo-rader hoppes over.)` : ''}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                disabled={migrationBusy}
                onClick={handleConfirmMigration}
                style={{ minHeight: '44px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '10px', padding: '8px 14px', fontSize: '13px', fontWeight: '800', cursor: migrationBusy ? 'wait' : 'pointer' }}
              >
                {migrationBusy ? 'Importerer...' : 'Importer til sky uten duplikater'}
              </button>
              <button
                type="button"
                disabled={migrationBusy}
                onClick={() => setMigrationOffer(null)}
                style={{ minHeight: '44px', background: '#ffffff', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '8px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
              >
                Ikke nå
              </button>
            </div>
          </div>
        )}

        {/* OCR PROSESSERING STATUS */}
        {isOcrProcessing && (
          <div style={{ background: '#0c2941', color: '#fff', padding: '14px 18px', borderRadius: '14px', marginTop: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <RefreshCw size={20} color="#2dd4bf" />
            <div>
              <div style={{ fontWeight: '800' }}>Skanner Skiselector-rapport direkte i nettleseren...</div>
              <div style={{ fontSize: '13px', opacity: 0.9 }}>{ocrStatus}</div>
            </div>
          </div>
        )}

        {/* KAMERA / STREKKODE / QR SCANNER (LOKAL DEKODING UTEN AI) */}
        {isScanningCamera && (
          <div style={{ background: '#0f172a', borderRadius: '16px', padding: '16px', color: '#fff', marginTop: '16px', textAlign: 'center' }}>
            <div style={{ position: 'relative', maxWidth: '360px', margin: '0 auto', overflow: 'hidden', borderRadius: '12px', background: '#020617' }}>
              <video ref={videoRef} playsInline muted style={{ width: '100%', height: '210px', objectFit: 'cover' }} />
              <div style={{ position: 'absolute', top: '15%', left: '10%', right: '10%', bottom: '15%', border: '2px dashed #38bdf8', borderRadius: '8px', pointerEvents: 'none' }} />
            </div>

            {scanStatus && <div style={{ margin: '10px 0 6px 0', fontSize: '13px', color: '#93c5fd' }}>{scanStatus}</div>}
            {scanError && (
              <div style={{ margin: '8px auto', maxWidth: '460px', background: '#7f1d1d', border: '1px solid #ef4444', color: '#fee2e2', borderRadius: '10px', padding: '8px 12px', fontSize: '12px' }}>
                {scanError}
              </div>
            )}

            <input
              type="file"
              accept="image/*"
              ref={qrFileInputRef}
              style={{ display: 'none' }}
              onChange={handleUploadBarcodeImage}
            />

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap', marginTop: '10px' }}>
              <button type="button" onClick={handleCaptureCameraCode} style={{ minHeight: '44px', background: '#0d9488', color: '#fff', border: 'none', padding: '9px 14px', borderRadius: '10px', fontWeight: '700', cursor: 'pointer', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Check size={15} />
                Les av kode nå
              </button>
              <button type="button" onClick={() => qrFileInputRef.current?.click()} style={{ minHeight: '44px', background: '#0c2941', color: '#fff', border: '1px solid #334155', padding: '9px 14px', borderRadius: '10px', fontWeight: '700', cursor: 'pointer', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <ImageIcon size={15} />
                Last opp bilde
              </button>
              <button type="button" onClick={stopCameraScanner} style={{ minHeight: '44px', background: '#334155', color: '#fff', border: 'none', padding: '9px 14px', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <X size={15} />
                Lukk
              </button>
            </div>

            {/* MANUELL RESERVE / SØK */}
            <form
              onSubmit={(e) => { e.preventDefault(); runBarcodeLookup(manualBarcodeInput); }}
              style={{ display: 'flex', gap: '8px', maxWidth: '440px', margin: '12px auto 0 auto' }}
            >
              <input
                type="text"
                value={manualBarcodeInput}
                onChange={(e) => setManualBarcodeInput(e.target.value)}
                placeholder="Manuell kode / EAN-13 / SKU..."
                style={{ flex: 1, minWidth: 0, minHeight: '44px', padding: '9px 12px', borderRadius: '10px', border: '1px solid #475569', background: '#1e293b', color: '#fff', fontSize: '13px' }}
              />
              <button type="submit" style={{ minHeight: '44px', background: '#38bdf8', color: '#0f172a', border: 'none', borderRadius: '10px', padding: '9px 14px', fontWeight: '800', cursor: 'pointer', fontSize: '13px' }}>
                Søk
              </button>
            </form>

            {/* UKJENT KODE -> TYDELIG MANUELL RESERVE */}
            {scanLookupCode && scanMatches.skis.length === 0 && scanMatches.prepp.length === 0 && (
              <div style={{ marginTop: '12px', maxWidth: '440px', marginLeft: 'auto', marginRight: 'auto', background: '#1e293b', border: '1px solid #475569', borderRadius: '12px', padding: '12px', fontSize: '12px', color: '#e2e8f0' }}>
                <div style={{ marginBottom: '8px' }}>Ingen treff for «{scanLookupCode}».</div>
                {cameraTarget !== "prepp" && (
                  <button
                    type="button"
                    onClick={() => {
                      stopCameraScanner();
                      setRegisterMode("manual");
                      setView("manual");
                    }}
                    style={{ minHeight: '44px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '10px', padding: '8px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Registrer ski manuelt
                  </button>
                )}
              </div>
            )}

            {/* TREFFLISTE (VISER ALLE TVETYDIGE TREFF) */}
            {(scanMatches.skis.length > 0 || scanMatches.prepp.length > 0) && (
              <div style={{ marginTop: '14px', textAlign: 'left', maxWidth: '540px', marginLeft: 'auto', marginRight: 'auto', background: '#1e293b', borderRadius: '12px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '12px', fontWeight: '800', color: '#f8fafc' }}>
                  Treff for «{scanLookupCode}» {(scanMatches.skis.length + scanMatches.prepp.length) > 1 ? '– flere/tvetydige treff, velg manuelt:' : ':'}
                </div>
                {scanMatches.skis.map((entry) => (
                  <div key={entry.ski.id} style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '13px', fontWeight: '800', color: '#5eead4', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <SkiIcon size={15} color="#2dd4bf" />
                      {entry.ski.brand} {entry.ski.model} ({entry.ski.style})
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {entry.matchedVariants.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            handleConfirmCatalogVariant(entry.ski, null);
                            stopCameraScanner();
                            setView("manual");
                          }}
                          style={{ minHeight: '44px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          Velg modell
                        </button>
                      ) : entry.matchedVariants.slice(0, 6).map((v, vi) => (
                        <button
                          key={vi}
                          type="button"
                          onClick={() => {
                            handleConfirmCatalogVariant(entry.ski, v);
                            stopCameraScanner();
                            setView("manual");
                          }}
                          style={{ minHeight: '44px', background: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          Velg {v.label || v.lengthCm || 'variant'}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {scanMatches.prepp.map(({ item, matchedViaAmbiguousEan }) => (
                  <div key={item.id} style={{ background: '#0f172a', border: matchedViaAmbiguousEan ? '1px solid #f59e0b' : '1px solid #334155', borderRadius: '8px', padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {item._cat === 'grinds' ? <GrindIcon size={15} color="#2dd4bf" /> : <WaxIcon size={15} color="#2dd4bf" />}
                        {item._cat === 'grinds' ? `${item.provider} ${item.code}` : `${item.brand} ${item.name}`}
                      </div>
                      <div style={{ fontSize: '11px', color: matchedViaAmbiguousEan ? '#fbbf24' : '#94a3b8' }}>
                        {CATEGORY_LABELS[item._cat] || item._cat}
                        {matchedViaAmbiguousEan ? ' • Tvetydig EAN-13' : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPreppInitialQuery(scanLookupCode);
                        stopCameraScanner();
                        setView("prepp");
                      }}
                      style={{ minHeight: '44px', background: '#059669', color: '#fff', border: 'none', borderRadius: '8px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Åpne i bod
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* HJELP & Q&A (FAQ) MODAL */}
        {showHelpModal && (
          <div style={{ background: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: '20px', padding: '22px', marginTop: '16px', boxShadow: '0 10px 26px -10px rgba(12, 41, 65, 0.16)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '14px', gap: '10px' }}>
              <div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4', padding: '4px 10px', borderRadius: '10px', fontSize: '12px', fontWeight: '800', marginBottom: '8px' }}>
                  <HelpCircle size={14} />
                  <span>Brukerveiledning & Q&A</span>
                </div>
                <h3 style={{ margin: 0, fontSize: '20px', fontWeight: '900', color: '#0c2941' }}>
                  Ofte stilte spørsmål & hjelp (Q&A)
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                  Alt om Skiselector, spennhøyder (HBW/FBW), smørelommer, skivelger, bindinger og Strava-synkronisering.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setShowHelpModal(false); setFaqSearchQuery(""); }}
                aria-label="Lukk hjelp"
                style={{ background: '#f1f5f9', color: '#334155', border: 'none', borderRadius: '10px', minWidth: '40px', minHeight: '40px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                title="Lukk hjelp"
              >
                <X size={18} />
              </button>
            </div>

            {/* SØKEFELT OG TEMA-FILTER */}
            <div style={{ position: 'relative', marginBottom: '14px' }}>
              <Search size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder="Søk i spørsmål og svar (f.eks. HBW, FBW, binding, klister, skøyting, strava)..."
                value={faqSearchQuery}
                onChange={(e) => setFaqSearchQuery(e.target.value)}
                style={{ width: '100%', minHeight: '44px', background: '#f8fafc', border: '1px solid #cbd5e1', padding: '10px 14px 10px 38px', borderRadius: '12px', fontSize: '14px', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
              {[
                { id: "all", label: "Alle temaer" },
                { id: "skiselector", label: "Måledata (HBW/FBW)" },
                { id: "skivelger", label: "Skivelger & Føre" },
                { id: "bindinger", label: "Move/Shift Binding" },
                { id: "smoring", label: "Smøring & Felle" },
                { id: "skikort", label: "Skikort & Bytte" },
                { id: "strava", label: "Strava Km" }
              ].map(cat => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setFaqCategory(cat.id)}
                  style={{ minHeight: '36px', background: faqCategory === cat.id ? '#0c2941' : '#f1f5f9', color: faqCategory === cat.id ? '#ffffff' : '#334155', border: '1px solid ' + (faqCategory === cat.id ? '#0c2941' : '#e2e8f0'), padding: '6px 12px', borderRadius: '10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* FAQ LISTE OVER SPØRSMÅL OG SVAR */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '460px', overflowY: 'auto', paddingRight: '4px' }}>
              {filteredFaqs.length === 0 ? (
                <div style={{ background: '#f8fafc', padding: '24px', borderRadius: '14px', textAlign: 'center', color: '#64748b' }}>
                  Ingen spørsmål matchet søket &quot;{faqSearchQuery}&quot;. Prøv et annet søkeord.
                </div>
              ) : (
                filteredFaqs.map((item, idx) => {
                  const isOpen = expandedFaq === idx || faqSearchQuery.trim().length > 0;
                  return (
                    <div
                      key={idx}
                      style={{ background: isOpen ? '#f0f9ff' : '#f8fafc', border: isOpen ? '1.5px solid #7dd3fc' : '1px solid #e2e8f0', borderRadius: '14px', overflow: 'hidden', transition: 'all 0.15s ease' }}
                    >
                      <button
                        onClick={() => setExpandedFaq(expandedFaq === idx ? null : idx)}
                        style={{ width: '100%', background: 'none', border: 'none', padding: '14px 18px', textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', gap: '10px' }}
                      >
                        <div>
                          <div style={{ fontSize: '11px', color: '#0284c7', fontWeight: '800', marginBottom: '2px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                            {item.categoryLabel}
                          </div>
                          <div style={{ fontWeight: '800', fontSize: '15px', color: '#0f172a' }}>
                            {item.question}
                          </div>
                        </div>
                        <span style={{ fontSize: '14px', color: '#0284c7', fontWeight: '900', background: isOpen ? '#e0f2fe' : '#ffffff', width: '28px', height: '28px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {isOpen ? '▲' : '▼'}
                        </span>
                      </button>
                      {isOpen && (
                        <div style={{ padding: '0 18px 16px 18px', fontSize: '14px', color: '#334155', lineHeight: '1.6', borderTop: '1px solid #e0f2fe', paddingTop: '12px', whiteSpace: 'pre-line' }}>
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div style={{ marginTop: '18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '14px', borderTop: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                Viser {filteredFaqs.length} av {FAQ_ITEMS.length} spørsmål og svar
              </div>
              <button
                onClick={() => { setShowHelpModal(false); setFaqSearchQuery(""); }}
                style={{ background: '#0284c7', color: '#ffffff', border: 'none', padding: '9px 20px', borderRadius: '10px', fontWeight: '800', fontSize: '13px', cursor: 'pointer' }}
              >
                Lukk Q&A
              </button>
            </div>
          </div>
        )}

        {/* STRAVA MODAL */}
        {showStravaModal && (
          <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '20px', padding: '22px', marginTop: '16px', boxShadow: '0 10px 25px -10px rgba(12, 41, 65, 0.14)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '14px', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', width: '42px', height: '42px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Activity size={20} color="#ea580c" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '900', color: '#0c2941' }}>
                    Strava-synkronisering
                  </h3>
                  <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>
                    Automatisk kilometerføring på skiparene dine via emneknagg (#tag)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStravaModal(false)}
                aria-label="Lukk Strava"
                style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', minWidth: '40px', minHeight: '40px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', flexShrink: 0 }}
              >
                <X size={18} />
              </button>
            </div>

            {/* STATUS / PROFILKORT */}
            {stravaConnected ? (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '16px 18px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {stravaAthlete?.profile ? (
                    <img src={stravaAthlete.profile} alt="Profil" style={{ width: '44px', height: '44px', borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: '#ea580c', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Activity size={20} color="#fff" />
                    </div>
                  )}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: '800', fontSize: '16px', color: '#0c2941' }}>
                        {stravaAthlete?.firstname ? `${stravaAthlete.firstname} ${stravaAthlete.lastname || ''}`.trim() : 'Tilkoblet Strava'}
                      </span>
                      <span style={{ background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Check size={12} /> Aktiv
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '3px' }}>
                      Klar til å hente nye skiturer til stallen din
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleSyncStravaActivities}
                    disabled={stravaSyncing}
                    style={{ minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '10px 18px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: stravaSyncing ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '7px', opacity: stravaSyncing ? 0.7 : 1 }}
                  >
                    <RefreshCw size={15} />
                    <span>{stravaSyncing ? 'Henter økter...' : 'Synkroniser økter nå'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnectStrava}
                    style={{ minHeight: '44px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#475569', padding: '10px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Koble fra
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '18px', marginBottom: '16px' }}>
                <p style={{ margin: '0 0 14px 0', fontSize: '14px', color: '#334155', lineHeight: 1.5 }}>
                  Koble til din Strava-konto for automatisk kilometerføring. Når du merker turen med skiens emneknagg (f.eks. <strong style={{ color: '#0c2941' }}>#speedmax</strong> eller <strong style={{ color: '#0c2941' }}>#redline</strong>), overføres distansen automatisk til rett skipar.
                </p>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleConnectStrava}
                    style={{ minHeight: '44px', background: '#ea580c', color: '#ffffff', border: 'none', padding: '11px 20px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                  >
                    <Activity size={16} />
                    <span>Koble til Strava</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRunDemoSync}
                    style={{ minHeight: '44px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#0c2941', padding: '11px 16px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                  >
                    Test med demoturer
                  </button>
                </div>
              </div>
            )}

            {/* HVORDAN #TAG FUNGERER */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px 16px' }}>
              <div style={{ fontSize: '13px', fontWeight: '800', color: '#0c2941', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Info size={14} color="#0d9488" />
                Slik merker du skiene på Strava:
              </div>
              <p style={{ margin: 0, fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                Hvert skipar har en egen <strong>#tag</strong> (f.eks. <code style={{ background: '#e2e8f0', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>#speedmax</code> eller <code style={{ background: '#e2e8f0', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>#redline</code>). Skriv taggen i tittelen på Strava-økten, så legges kilometerne automatisk til på paret neste gang du synkroniserer.
              </p>
            </div>
          </div>
        )}

        {/* MODAL FOR Å OPPGI STRAVA CLIENT ID / SECRET (DERSOM IKKE SATT I VERCEL) */}
        {showStravaConfigModal && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(12,41,65,0.65)', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div style={{ background: '#ffffff', borderRadius: '20px', padding: '24px', maxWidth: '480px', width: '100%', boxShadow: '0 20px 40px rgba(0,0,0,0.2)', border: '1px solid #cbd5e1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#fff7ed', border: '1px solid #fed7aa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Activity size={18} color="#ea580c" />
                  </div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>
                    Aktiver Strava-kobling
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStravaConfigModal(false)}
                  aria-label="Lukk"
                  style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', minWidth: '40px', minHeight: '40px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569' }}
                >
                  <X size={18} />
                </button>
              </div>

              <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                For at Strava skal tillate innlogging, må appen ha din Strava <strong>Client ID</strong> og <strong>Client Secret</strong>. Disse opprettes gratis på <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer" style={{ color: '#fc4c02', fontWeight: 'bold', textDecoration: 'underline' }}>strava.com/settings/api</a>.
              </p>

              <form onSubmit={handleSaveStravaCredentials} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '800', color: '#334155', marginBottom: '4px' }}>
                    Strava Client ID
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="F.eks. 148291"
                    value={customClientId}
                    onChange={(e) => setCustomClientId(e.target.value)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '800', color: '#334155', marginBottom: '4px' }}>
                    Strava Client Secret
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Din hemmelige nøkkel fra Strava"
                    value={customClientSecret}
                    onChange={(e) => setCustomClientSecret(e.target.value)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px', color: '#64748b' }}>
                  <strong>Tips:</strong> På strava.com må du sette <em>Authorization Callback Domain</em> til <code style={{ color: '#fc4c02', fontWeight: 'bold' }}>{typeof window !== 'undefined' ? window.location.host : 'ski-park-pro.vercel.app'}</code>.
                </div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                  <button
                    type="submit"
                    style={{ flex: 1, background: '#fc4c02', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '12px', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}
                  >
                    Lagre & koble til Strava →
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStravaConfigModal(false)}
                    style={{ background: '#f1f5f9', color: '#475569', border: 'none', padding: '12px 18px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                  >
                    Avbryt
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* UFORDELTE STRAVA ØKTER */}
        {unassignedActivities.length > 0 && (
          <div style={{ background: '#ffffff', border: '2px solid #f59e0b', borderRadius: '16px', padding: '18px 22px', marginTop: '16px' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '15px', fontWeight: '800', color: '#92400e', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <AlertTriangle size={16} color="#d97706" />
              Skiturer uten valgt skipar ({unassignedActivities.length})
            </h4>
            <button type="button" style={{minHeight:44,padding:'0 16px',marginBottom:8}} onClick={()=>setUnassignedActivities([])}>Lukk uten å koble</button>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {unassignedActivities.map(act => (
                <div key={act.id} style={{background:'#f1f5f9',padding:12,borderRadius:12,overflowWrap:'anywhere'}}>
                  <span style={{ fontWeight: '700', fontSize: '14px' }}>{act.title} ({act.distanceKm} km)</span>
                  <div style={{display:'flex',flexWrap:'wrap',gap:6,marginTop:8}}>
                    {memberSkis.filter(s=>getSkiDiscipline(s)===skiSport[act.type]).map(ski => (
                      <button
                        key={ski.id}
                        onClick={() => handleAssignActivity(act, ski.id)}
                        style={{ background: '#ffffff', border: '1px solid #d97706', color: '#b45309', padding: '5px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      >
                        Bruk {ski.brand} ({ski.tag || ski.type})
                      </button>
                    ))}
                    <button type="button" style={{minHeight:44,padding:'0 12px'}} onClick={()=>ignoreTrip(act)}>Ignorer tur</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODAL FOR DIGITALT SKIKORT & SIKKER OVERFØRING */}
        {passportModalSki && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(12,41,65,0.7)', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div style={{ background: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: '20px', padding: '22px', maxWidth: '580px', width: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.22)' }}>
              
              {/* HEADER */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <SkiIcon size={22} color="#0d9488" />
                  <h3 style={{ margin: 0, fontSize: '19px', fontWeight: '900', color: '#0c2941' }}>
                    Digitalt Skikort & Eierskifte
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPassportModalSki(null)}
                  aria-label="Lukk skikort"
                  style={{ background: '#f1f5f9', color: '#334155', border: 'none', borderRadius: '10px', minWidth: '40px', minHeight: '40px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                >
                  <X size={18} />
                </button>
              </div>

              {/* SKI INFO BADGE */}
              <div style={{ background: '#f8fafc', padding: '14px 16px', borderRadius: '14px', marginBottom: '16px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                    <span style={{ background: '#0c2941', color: '#5eead4', padding: '2px 8px', borderRadius: '6px', fontWeight: '800', fontSize: '12px' }}>
                      {passportModalSki.skiNumber || '#01'}
                    </span>
                    <strong style={{ fontSize: '16px', color: '#0c2941' }}>{passportModalSki.brand} {passportModalSki.model}</strong>
                  </div>
                  {isCrossCountrySki(passportModalSki) ? (
                    <div style={{ fontSize: '12px', color: '#475569' }}>
                      {passportModalSki.type} • {passportModalSki.lengthCm ? `${passportModalSki.lengthCm} cm` : 'Lengde ikke oppgitt'} • HBW: {passportModalSki.hbw !== null && passportModalSki.hbw !== undefined && passportModalSki.hbw !== "" ? `${passportModalSki.hbw} mm` : 'Ikke målt'} • Slip: {passportModalSki.grind || 'Ikke oppgitt'}
                    </div>
                  ) : (
                    <div style={{ fontSize: '12px', color: '#475569' }}>
                      {getDisciplineLabel(getSkiDiscipline(passportModalSki))}
                      {passportModalSki.alpineCategory ? ` • ${passportModalSki.alpineCategory}` : ''}
                      {passportModalSki.lengthCm ? ` • ${passportModalSki.lengthCm} cm` : ''}
                      {passportModalSki.waistMm ? ` • ${passportModalSki.waistMm} mm` : ''}
                      {passportModalSki.radiusM ? ` • R${passportModalSki.radiusM}m` : ''}
                    </div>
                  )}
                </div>
                {isCrossCountrySki(passportModalSki) && (
                  <div style={{ background: '#ffffff', padding: '6px 12px', borderRadius: '10px', border: '1px solid #e2e8f0', textAlign: 'right' }}>
                    <div style={{ fontSize: '10px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Løpervekt</div>
                    <div style={{ fontSize: '14px', fontWeight: '900', color: '#0c2941' }}>{formatRange(passportModalSki.weightKgMin, passportModalSki.weightKgMax, 'kg')}</div>
                  </div>
                )}
              </div>

              {/* SEKSJON 1: OFFENTLIG DELINGSLENKE & KOPI */}
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '16px', border: '1px solid #e2e8f0', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: '900', color: '#0c2941', marginBottom: '6px' }}>
                  <Link2 size={15} color="#0d9488" />
                  <span>1. DELING / KOPI (UTEN EIERSKIFTE)</span>
                </div>
                <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#64748b', lineHeight: 1.4 }}>
                  Lenken kan leses uten innlogging og inneholder kun tekniske data og historikk (uten persondata). JSON-kopi oppretter en selvstendig kopi og sletter ikke paret ditt.
                </p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    readOnly
                    value={typeof window !== 'undefined' ? `${window.location.origin}/ski/${passportModalSki.id}` : `/ski/${passportModalSki.id}`}
                    style={{ flex: 1, minWidth: 0, minHeight: '44px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', color: '#334155', fontWeight: '600' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyShareLink(passportModalSki)}
                    style={{ minHeight: '44px', background: passportCopiedLink ? '#f0fdf4' : '#0c2941', color: passportCopiedLink ? '#15803d' : '#ffffff', border: passportCopiedLink ? '1px solid #bbf7d0' : 'none', padding: '8px 14px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    {passportCopiedLink ? <Check size={14} /> : <Copy size={14} />}
                    {passportCopiedLink ? 'Kopiert!' : 'Kopier lenke'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyJsonExport(passportModalSki)}
                    style={{ minHeight: '44px', background: passportCopiedJson ? '#f0fdf4' : '#ffffff', color: passportCopiedJson ? '#15803d' : '#334155', border: '1px solid #cbd5e1', padding: '8px 12px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    {passportCopiedJson && <Check size={14} />}
                    {passportCopiedJson ? 'JSON kopiert!' : 'Kopier JSON-kopi'}
                  </button>
                  <a
                    href={`/ski/${passportModalSki.id}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ minHeight: '44px', background: '#f1f5f9', color: '#0c2941', textDecoration: 'none', padding: '8px 12px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px', border: '1px solid #cbd5e1' }}
                  >
                    <Eye size={14} />
                    <span>Åpne skikort</span>
                  </a>
                </div>
              </div>

              {/* SEKSJON 2: FAKTISK EIERSKIFTE (SUPABASE RPC VED INNLOGGING, ELLERS LOKAL PIN) */}
              <div style={{ background: (offerUuidCode || passportModalSki.transferActive) ? '#f0fdf4' : '#fafafa', padding: '16px', borderRadius: '16px', border: '1.5px solid ' + ((offerUuidCode || passportModalSki.transferActive) ? '#86efac' : '#e2e8f0'), marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: '900', color: (offerUuidCode || passportModalSki.transferActive) ? '#166534' : '#0c2941' }}>
                    {(offerUuidCode || passportModalSki.transferActive) ? <Unlock size={15} color="#0d9488" /> : <Lock size={15} color="#475569" />}
                    <span>{isCloudMode ? '2. FAKTISK EIERSKIFTE (SUPABASE 24T KODE)' : '2. FAKTISK EIERSKIFTE (PIN-KODE)'}</span>
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: '800', padding: '3px 8px', borderRadius: '6px', background: (offerUuidCode || passportModalSki.transferActive) ? '#bbf7d0' : '#e2e8f0', color: (offerUuidCode || passportModalSki.transferActive) ? '#166534' : '#64748b' }}>
                    {(offerUuidCode || passportModalSki.transferActive) ? 'AKTIV OVERFØRING' : 'LÅST / PRIVAT'}
                  </span>
                </div>

                {isCloudMode ? (
                  <>
                    <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: (offerUuidCode || passportModalSki.transferActive) ? '#15803d' : '#64748b', lineHeight: 1.4 }}>
                      {offerUuidCode
                        ? 'Engangskoden (UUID) er gyldig i 24 timer. Når kjøper løser den inn via claim_ski(), arkiveres din rad automatisk.'
                        : 'Før godkjenning vises nøyaktig teknisk ski.payload (spesifikasjoner + strukturert historikk uten persondata, fritekst, ID eller GPS).'}
                    </p>

                    {offerPreviewOpen && offerPreviewSnapshot && (
                      <div style={{ background: '#ffffff', border: '1.5px solid #0284c7', borderRadius: '12px', padding: '12px', marginBottom: '12px' }}>
                        <div style={{ fontSize: '12px', fontWeight: '900', color: '#0369a1', marginBottom: '6px' }}>
                          Forhåndsvisning av eksakt snapshot som sendes til offer_ski()
                        </div>
                        <pre style={{ margin: 0, maxHeight: '190px', overflow: 'auto', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px', fontSize: '11px', lineHeight: 1.35, color: '#0f172a' }}>
                          {JSON.stringify(offerPreviewSnapshot, null, 2)}
                        </pre>
                        <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            disabled={passportTransferLoading}
                            onClick={handleApproveOfferSki}
                            style={{ minHeight: '44px', background: '#0d9488', color: '#ffffff', border: 'none', padding: '8px 14px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: passportTransferLoading ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                          >
                            {!passportTransferLoading && <Check size={14} />}
                            {passportTransferLoading ? 'Oppretter...' : 'Godkjenn og lag engangskode'}
                          </button>
                          <button
                            type="button"
                            onClick={() => { setOfferPreviewOpen(false); setOfferPreviewSnapshot(null); }}
                            style={{ minHeight: '44px', background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', padding: '8px 14px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: 'pointer' }}
                          >
                            Avbryt
                          </button>
                        </div>
                      </div>
                    )}

                    {(offerUuidCode || passportModalSki.transferActive) ? (
                      <div style={{ background: '#ffffff', border: '2px dashed #86efac', borderRadius: '12px', padding: '14px', textAlign: 'center', marginBottom: '10px' }}>
                        <div style={{ fontSize: '11px', fontWeight: '800', color: '#166534', textTransform: 'uppercase', marginBottom: '4px' }}>
                          Engangskode (UUID, 24 timer)
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: '900', color: '#15803d', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                          {offerUuidCode || 'Aktiv i sky (lagret ved opprettelse)'}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            disabled={!offerUuidCode}
                            onClick={() => handleCopyTransferPin(offerUuidCode)}
                            style={{ minHeight: '44px', background: passportCopiedPin ? '#f0fdf4' : '#0d9488', color: passportCopiedPin ? '#15803d' : '#ffffff', border: 'none', padding: '7px 14px', borderRadius: '8px', fontWeight: '700', fontSize: '12px', cursor: offerUuidCode ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                          >
                            {passportCopiedPin ? <Check size={14} /> : <Copy size={14} />}
                            {passportCopiedPin ? 'Kode kopiert!' : 'Kopier UUID-kode'}
                          </button>
                          <button
                            type="button"
                            disabled={passportTransferLoading}
                            onClick={handleCancelOfferSki}
                            style={{ minHeight: '44px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', padding: '7px 14px', borderRadius: '8px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                          >
                            <Ban size={14} />
                            Avbryt eierskifte
                          </button>
                        </div>
                      </div>
                    ) : !offerPreviewOpen ? (
                      <button
                        type="button"
                        disabled={passportTransferLoading}
                        onClick={handlePrepareOfferPreview}
                        style={{ minHeight: '44px', background: '#0d9488', color: '#ffffff', border: 'none', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <KeyRound size={15} />
                        <span>Forhåndsvis & aktiver eierskifte</span>
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: passportModalSki.transferActive ? '#15803d' : '#64748b', lineHeight: 1.4 }}>
                      {passportModalSki.transferActive
                        ? 'Overføring er aktivert. Gi den 4-sifrede engangskoden til kjøper. Koden deaktiveres etter bruk. Fordi stallen lagres lokalt i nettleseren, sletter du selv paret fra din stall etter salg.'
                        : 'Aktiver engangskode for å la kjøper overta paret med teknisk historikk (uten persondata).'}
                    </p>

                    {passportModalSki.transferActive ? (
                      <div style={{ background: '#ffffff', border: '2px dashed #86efac', borderRadius: '12px', padding: '14px', textAlign: 'center', marginBottom: '10px' }}>
                        <div style={{ fontSize: '11px', fontWeight: '800', color: '#166534', textTransform: 'uppercase', marginBottom: '4px' }}>
                          Engangskode (PIN for kjøper)
                        </div>
                        <div style={{ fontSize: '32px', fontWeight: '900', letterSpacing: '0.25em', color: '#15803d', fontFamily: 'monospace' }}>
                          {passportModalSki.transferCode || '—'}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            disabled={!passportModalSki.transferCode}
                            onClick={() => handleCopyTransferPin(passportModalSki.transferCode)}
                            style={{ minHeight: '44px', background: passportCopiedPin ? '#f0fdf4' : '#0d9488', color: passportCopiedPin ? '#15803d' : '#ffffff', border: 'none', padding: '7px 14px', borderRadius: '8px', fontWeight: '700', fontSize: '12px', cursor: passportModalSki.transferCode ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                          >
                            {passportCopiedPin ? <Check size={14} /> : <Copy size={14} />}
                            {passportCopiedPin ? 'PIN kopiert!' : 'Kopier PIN'}
                          </button>
                          <button
                            type="button"
                            disabled={passportTransferLoading}
                            onClick={() => handleToggleTransfer(false)}
                            style={{ minHeight: '44px', background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', padding: '7px 14px', borderRadius: '8px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                          >
                            <Ban size={14} />
                            Deaktiver overføring
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={passportTransferLoading}
                        onClick={() => handleToggleTransfer(true)}
                        style={{ minHeight: '44px', background: '#0d9488', color: '#ffffff', border: 'none', padding: '10px 18px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <KeyRound size={15} />
                        <span>{passportTransferLoading ? 'Aktiverer...' : 'Aktiver eierskifte & lag engangskode'}</span>
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* SEKSJON 3: INTERN OVERFØRING I FAMILIEN */}
              <div style={{ marginBottom: '16px', background: '#f8fafc', padding: '14px', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <label style={{ fontSize: '12px', fontWeight: '900', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px', color: '#0c2941' }}>
                  <Users size={14} color="#0d9488" />
                  3. OVERFØR INTERNT I FAMILIEN:
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <select
                    value={transferTargetMemberId}
                    onChange={(e) => setTransferTargetMemberId(e.target.value)}
                    style={{ flex: 1, padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 'bold', fontSize: '13px' }}
                  >
                    <option value="">Velg familiemedlem...</option>
                    {activeMembers.map(m => (
                      <option key={m.id} value={m.id}>{m.name} ({m.weightKg} kg)</option>
                    ))}
                    <option value="all">Fellespar / Alle</option>
                  </select>
                  <button onClick={handleExecuteFamilyTransfer} style={{ background: '#0284c7', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}>
                    Overfør
                  </button>
                </div>
              </div>

              {/* SLETT FRA STALL */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '6px', borderTop: '1px solid #f1f5f9' }}>
                <button
                  onClick={() => {
                    if (window.confirm("Er paret solgt og skal slettes fra din egen stall?")) {
                      handleDeleteSki(passportModalSki.id, `${passportModalSki.brand} ${passportModalSki.model}`);
                      setPassportModalSki(null);
                    }
                  }}
                  style={{ background: 'none', color: '#dc2626', border: 'none', fontSize: '12px', fontWeight: '700', cursor: 'pointer', padding: '8px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px', minHeight: '40px' }}
                >
                  <Trash2 size={14} />
                  Slett fra min stall
                </button>
              </div>

            </div>
          </div>
        )}

        {/* MODAL FOR MOTTAK / IMPORT AV SKI */}
        {showImportPassportModal && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(12,41,65,0.65)', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div style={{ background: '#ffffff', borderRadius: '20px', padding: '24px', maxWidth: '480px', width: '100%', boxShadow: '0 20px 40px rgba(0,0,0,0.2)', border: '1px solid #cbd5e1' }}>
              
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Download size={20} color="#0d9488" />
                  <h3 style={{ margin: 0, fontSize: '19px', fontWeight: '900', color: '#0c2941' }}>
                    Motta ski i SkiPark Pro
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportPassportModal(false)}
                  aria-label="Lukk"
                  style={{ background: '#f1f5f9', color: '#334155', border: 'none', borderRadius: '10px', minWidth: '40px', minHeight: '40px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X size={18} />
                </button>
              </div>

              {isCloudMode ? (
                <form onSubmit={handleClaimSkiCloud} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <p style={{ margin: 0, fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                    Lim inn <strong>engangskode (UUID)</strong> fra selger og velg hvilken løper som skal motta paret. Selgers rad arkiveres automatisk i skyen.
                  </p>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '800', color: '#334155', marginBottom: '4px' }}>
                      Engangskode (UUID fra selger)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      value={claimCodeUuid}
                      onChange={(e) => setClaimCodeUuid(e.target.value)}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '2px solid #86efac', fontSize: '13px', fontFamily: 'monospace', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '800', color: '#334155', marginBottom: '4px' }}>
                      Mottaker-løper
                    </label>
                    <select
                      value={claimAthleteId || activeMemberId}
                      onChange={(e) => setClaimAthleteId(e.target.value)}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13px', fontWeight: '700', boxSizing: 'border-box' }}
                    >
                      {activeMembers.map(m => (
                        <option key={m.id} value={m.id}>{m.name} ({m.weightKg} kg)</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                    <button
                      type="submit"
                      disabled={importLoading}
                      style={{ flex: 1, minHeight: '44px', background: '#0d9488', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: importLoading ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                      {!importLoading && <Check size={15} />}
                      {importLoading ? 'Overtar...' : 'Overta skipar (claim_ski)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowImportPassportModal(false)}
                      style={{ minHeight: '44px', background: '#f1f5f9', color: '#475569', border: 'none', padding: '12px 16px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                    >
                      Avbryt
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                    Tast inn <strong>Ski-ID / delingslenke</strong> og den <strong>4-sifrede overføringskoden</strong> du har fått fra selger:
                  </p>

                  <form onSubmit={handleClaimSkiDirect} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '800', color: '#334155', marginBottom: '4px' }}>
                        Ski-ID eller delingslenke fra selger
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="F.eks. ski-1 eller https://.../ski/ski-1"
                        value={importSkiId}
                        onChange={(e) => setImportSkiId(e.target.value)}
                        style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '800', color: '#334155', marginBottom: '4px' }}>
                        4-sifret overføringskode (PIN fra selger)
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        placeholder="F.eks. 4829"
                        value={importPinCode}
                        onChange={(e) => setImportPinCode(e.target.value)}
                        style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '2px solid #86efac', fontSize: '18px', fontWeight: '900', textAlign: 'center', letterSpacing: '0.15em', boxSizing: 'border-box' }}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
                      <button
                        type="submit"
                        disabled={importLoading}
                        style={{ flex: 1, minHeight: '44px', background: '#0d9488', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: importLoading ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                      >
                        {!importLoading && <Check size={15} />}
                        {importLoading ? 'Henter ski...' : 'Fullfør overtakelse'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowImportPassportModal(false)}
                        style={{ background: '#f1f5f9', color: '#475569', border: 'none', padding: '12px 16px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                      >
                        Avbryt
                      </button>
                    </div>
                  </form>
                </>
              )}

              {/* FALLBACK: JSON KOPI-IMPORT */}
              <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #e2e8f0' }}>
                <details style={{ fontSize: '12px', color: '#64748b' }}>
                  <summary style={{ cursor: 'pointer', fontWeight: '700', color: '#0369a1' }}>Importer kopi (JSON) – ikke eierskifte</summary>
                  <div style={{ marginTop: '8px' }}>
                    <div style={{ fontSize: '11px', color: '#475569', marginBottom: '6px' }}>
                      Lager en kopi uten persondata og bevarer teknisk historikk (uten duplikater). Originalen slettes ikke.
                    </div>
                    <textarea
                      placeholder="Lim inn JSON-skikortkopi her..."
                      value={passportInputText}
                      onChange={(e) => setPassportInputText(e.target.value)}
                      rows="3"
                      style={{ width: '100%', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px', fontSize: '11px', fontFamily: 'monospace', boxSizing: 'border-box' }}
                    />
                    <button
                      type="button"
                      onClick={() => handleImportPassport(passportInputText)}
                      style={{ minHeight: '44px', marginTop: '6px', background: '#0284c7', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                    >
                      Importer som kopi
                    </button>
                  </div>
                </details>
              </div>

            </div>
          </div>
        )}

        {/* MODAL FOR SYNK-KONFLIKTLØSNING */}
        {showConflictModal && syncConflicts.length > 0 && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.65)', zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div style={{ background: '#ffffff', borderRadius: '22px', padding: '22px', maxWidth: '500px', width: '100%', maxHeight: '85vh', overflowY: 'auto', border: '2px solid #dc2626' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '900', color: '#b91c1c' }}>
                  Synkroniseringskonflikter ({syncConflicts.length})
                </h3>
                <button type="button" onClick={() => setShowConflictModal(false)} aria-label="Lukk" style={{ minHeight: '40px', minWidth: '40px', background: '#f1f5f9', color: '#334155', border: 'none', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <X size={18} />
                </button>
              </div>
              <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: '#475569' }}>
                Disse radene ble endret på en annen enhet før din lagring. Velg hvilken versjon du vil beholde:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {syncConflicts.map(c => (
                  <div key={`${c.table}:${c.id}`} style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontWeight: '800', fontSize: '13px', color: '#0f172a' }}>{c.label}</div>
                    <div style={{ fontSize: '11px', color: '#64748b' }}>
                      Tabell: {c.table} • Sky sist oppdatert: {c.remoteRow?.updated_at ? new Date(c.remoteRow.updated_at).toLocaleString('nb-NO') : 'slettet/ukjent'}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => handleResolveConflict(c, 'remote')}
                        style={{ minHeight: '44px', flex: 1, background: '#0284c7', color: '#fff', border: 'none', borderRadius: '10px', padding: '8px 12px', fontWeight: '800', fontSize: '12px', cursor: 'pointer' }}
                      >
                        Bruk skyversjon
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveConflict(c, 'local')}
                        style={{ minHeight: '44px', flex: 1, background: '#ffffff', color: '#b91c1c', border: '1px solid #dc2626', borderRadius: '10px', padding: '8px 12px', fontWeight: '800', fontSize: '12px', cursor: 'pointer' }}
                      >
                        Behold lokal (overskriv)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* MODAL FOR Å LEGGE TIL NY LØPER */}
        {showAddMember && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.65)', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div style={{ background: '#ffffff', borderRadius: '22px', padding: '22px', maxWidth: '440px', width: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.25)', border: '1.5px solid #059669' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h3 style={{ margin: 0, fontSize: '19px', fontWeight: '900', color: '#0f172a' }}>
                  Legg til løper
                </h3>
                <button
                  type="button"
                  onClick={() => { setShowAddMember(false); setAddMemberError(""); }}
                  aria-label="Lukk dialog"
                  style={{ background: '#f1f5f9', color: '#334155', border: 'none', borderRadius: '8px', minWidth: '44px', minHeight: '44px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X size={18} />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddMember();
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
              >
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '800', color: '#0f172a', marginBottom: '5px' }}>
                    Navn *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="F.eks. Anna eller Martin"
                    value={newMemberName}
                    onChange={(e) => { setNewMemberName(e.target.value); if (addMemberError) setAddMemberError(""); }}
                    style={{ width: '100%', minHeight: '44px', padding: '10px 14px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '800', color: '#0f172a', marginBottom: '5px' }}>
                      Vekt (kg) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="F.eks. 68"
                      value={newMemberWeight}
                      onChange={(e) => { setNewMemberWeight(e.target.value); if (addMemberError) setAddMemberError(""); }}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                      Høyde (cm, valgfritt)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="F.eks. 178"
                      value={newMemberHeight}
                      onChange={(e) => { setNewMemberHeight(e.target.value); if (addMemberError) setAddMemberError(""); }}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                      Fødselsår (valgfritt)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="F.eks. 1995"
                      value={newMemberBirthYear}
                      onChange={(e) => { setNewMemberBirthYear(e.target.value); if (addMemberError) setAddMemberError(""); }}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                      Klubb (valgfritt)
                    </label>
                    <input
                      type="text"
                      placeholder="F.eks. Kjelsås IL"
                      value={newMemberClub}
                      onChange={(e) => { setNewMemberClub(e.target.value); if (addMemberError) setAddMemberError(""); }}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                {addMemberError && (
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 12px', borderRadius: '10px', fontSize: '13px', fontWeight: '700' }}>
                    {addMemberError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                  <button
                    type="submit"
                    style={{ flex: 1, minHeight: '48px', background: '#059669', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '12px', fontWeight: '800', fontSize: '15px', cursor: 'pointer' }}
                  >
                    Lagre løper
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowAddMember(false); setAddMemberError(""); }}
                    style={{ minHeight: '48px', background: '#f1f5f9', color: '#475569', border: 'none', padding: '12px 16px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
                  >
                    Avbryt
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL FOR Å REDIGERE LØPER */}
        {editingMember && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.65)', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div style={{ background: '#ffffff', borderRadius: '22px', padding: '22px', maxWidth: '440px', width: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.25)', border: '1.5px solid #0284c7' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <h3 style={{ margin: 0, fontSize: '19px', fontWeight: '900', color: '#0f172a' }}>
                  Rediger løper
                </h3>
                <button
                  type="button"
                  onClick={() => { setEditingMember(null); setEditMemberError(""); }}
                  aria-label="Lukk dialog"
                  style={{ background: '#f1f5f9', color: '#334155', border: 'none', borderRadius: '8px', minWidth: '44px', minHeight: '44px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveEditedMember} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '800', color: '#0f172a', marginBottom: '5px' }}>
                    Navn *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={editingMember.name}
                    onChange={(e) => { setEditingMember({ ...editingMember, name: e.target.value }); if (editMemberError) setEditMemberError(""); }}
                    style={{ width: '100%', minHeight: '44px', padding: '10px 14px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '800', color: '#0f172a', marginBottom: '5px' }}>
                      Vekt (kg) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={editingMember.weightKg}
                      onChange={(e) => { setEditingMember({ ...editingMember, weightKg: e.target.value }); if (editMemberError) setEditMemberError(""); }}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                      Høyde (cm, valgfritt)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Valgfritt"
                      value={editingMember.heightCm}
                      onChange={(e) => { setEditingMember({ ...editingMember, heightCm: e.target.value }); if (editMemberError) setEditMemberError(""); }}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                      Fødselsår (valgfritt)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="Valgfritt"
                      value={editingMember.birthYear}
                      onChange={(e) => { setEditingMember({ ...editingMember, birthYear: e.target.value }); if (editMemberError) setEditMemberError(""); }}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '5px' }}>
                      Klubb (valgfritt)
                    </label>
                    <input
                      type="text"
                      placeholder="Valgfritt"
                      value={editingMember.club}
                      onChange={(e) => { setEditingMember({ ...editingMember, club: e.target.value }); if (editMemberError) setEditMemberError(""); }}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid #cbd5e1', fontSize: '16px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                {editMemberError && (
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 12px', borderRadius: '10px', fontSize: '13px', fontWeight: '700' }}>
                    {editMemberError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                  <button
                    type="submit"
                    style={{ flex: 1, minHeight: '48px', background: '#0284c7', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '12px', fontWeight: '800', fontSize: '15px', cursor: 'pointer' }}
                  >
                    Lagre endringer
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditingMember(null); setEditMemberError(""); }}
                    style={{ minHeight: '48px', background: '#f1f5f9', color: '#475569', border: 'none', padding: '12px 16px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
                  >
                    Avbryt
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL FOR Å REDIGERE EKSISTERENDE SKIPAR */}
        {editingSki && (() => {
          const editDisc = getSkiDiscipline(editingSki);
          const isEditXC = editDisc === "langrenn";
          return (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(12,41,65,0.6)', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div style={{ background: '#ffffff', borderRadius: '20px', padding: '20px', maxWidth: '580px', width: '100%', maxHeight: '90vh', overflowY: 'auto', border: '1px solid #cbd5e1' }}>
              
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <Pencil size={18} color="#0d9488" />
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0c2941', wordBreak: 'break-word' }}>
                      Rediger: {editingSki.brand} {editingSki.model}
                    </h3>
                    <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>{getDisciplineLabel(editDisc)}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { setEditingSki(null); setEditError(""); }}
                  aria-label="Lukk"
                  style={{ background: '#f1f5f9', border: 'none', borderRadius: '10px', minWidth: '44px', minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, color: '#334155' }}
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveEditedSki} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {editError && (
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 12px', borderRadius: '10px', fontSize: '13px', fontWeight: '700' }}>
                    {editError}
                  </div>
                )}
                
                {/* PAR-NUMMER & VALGFRI STRAVA TAG (KUN LANGRENN) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>
                      Par-nummer / ID
                    </label>
                    <input
                      type="text"
                      value={editingSki.skiNumber || ''}
                      onChange={(e) => { setEditingSki({ ...editingSki, skiNumber: e.target.value }); if (editError) setEditError(""); }}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1.5px solid #0d9488', fontSize: '14px', fontWeight: '700', boxSizing: 'border-box', color: '#0c2941' }}
                    />
                  </div>
                  {isEditXC && (
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>
                        Strava #tag (valgfritt)
                      </label>
                      <input
                        type="text"
                        value={editingSki.tag || ''}
                        onChange={(e) => { setEditingSki({ ...editingSki, tag: e.target.value }); if (editError) setEditError(""); }}
                        style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' }}
                      />
                    </div>
                  )}
                </div>

                {/* MERKE & MODELL */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Merke</label>
                    <input
                      type="text"
                      required
                      value={editingSki.brand || ''}
                      onChange={(e) => setEditingSki({ ...editingSki, brand: e.target.value })}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Modell</label>
                    <input
                      type="text"
                      required
                      value={editingSki.model || ''}
                      onChange={(e) => setEditingSki({ ...editingSki, model: e.target.value })}
                      style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>
                    <Lock size={12} color="#0d9488" />
                    <span>Kallenavn (valgfritt – privat, deles aldri)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="F.eks. Favoritt kald / Marciaski"
                    value={editingSki.nickname || ''}
                    onChange={(e) => setEditingSki({ ...editingSki, nickname: e.target.value })}
                    style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>

                {isEditXC ? (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Stilart</label>
                        <select
                          value={editingSki.type || 'Klassisk'}
                          onChange={(e) => setEditingSki({ ...editingSki, type: e.target.value })}
                          style={{ width: '100%', minHeight: '44px', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box', background: '#fff' }}
                        >
                          <option>Klassisk</option>
                          <option>Skate</option>
                          <option>Felleski</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Lengde (cm)</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="Ikke oppgitt"
                          value={editingSki.lengthCm ?? ''}
                          onChange={(e) => setEditingSki({ ...editingSki, lengthCm: e.target.value })}
                          style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Slip / struktur</label>
                        <input
                          type="text"
                          placeholder="F.eks. M61 Kald"
                          value={editingSki.grind || ''}
                          onChange={(e) => setEditingSki({ ...editingSki, grind: e.target.value })}
                          style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Kammerprofil (valgfritt)</label>
                      <input
                        type="text"
                        placeholder="F.eks. Cold / Universal / Plus"
                        value={editingSki.camberType || ''}
                        onChange={(e) => setEditingSki({ ...editingSki, camberType: e.target.value })}
                        style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Min vekt (kg)</label>
                        <input type="text" inputMode="decimal" placeholder="Ikke oppgitt" value={editingSki.weightKgMin ?? ''} onChange={(e) => setEditingSki({ ...editingSki, weightKgMin: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Maks vekt (kg)</label>
                        <input type="text" inputMode="decimal" placeholder="Ikke oppgitt" value={editingSki.weightKgMax ?? ''} onChange={(e) => setEditingSki({ ...editingSki, weightKgMax: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Min temp (°C)</label>
                        <input type="text" inputMode="decimal" placeholder="F.eks. -12" value={editingSki.tempOptimalMin ?? ''} onChange={(e) => setEditingSki({ ...editingSki, tempOptimalMin: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Maks temp (°C)</label>
                        <input type="text" inputMode="decimal" placeholder="F.eks. -4" value={editingSki.tempOptimalMax ?? ''} onChange={(e) => setEditingSki({ ...editingSki, tempOptimalMax: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                    </div>

                    <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#0c2941', marginBottom: '3px' }}>HBW (mm)</label>
                        <input type="text" inputMode="decimal" placeholder="Ikke målt" value={editingSki.hbw ?? ''} onChange={(e) => setEditingSki({ ...editingSki, hbw: e.target.value })} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#0c2941', marginBottom: '3px' }}>FBW (mm)</label>
                        <input type="text" inputMode="decimal" placeholder="Ikke målt" value={editingSki.fbw ?? ''} onChange={(e) => setEditingSki({ ...editingSki, fbw: e.target.value })} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#0f766e', marginBottom: '3px' }}>Lomme foran (cm)</label>
                        <input type="text" inputMode="decimal" placeholder="Ikke målt" value={editingSki.pocketFrontCm ?? ''} onChange={(e) => setEditingSki({ ...editingSki, pocketFrontCm: e.target.value })} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#0f766e', marginBottom: '3px' }}>Lomme bak (cm)</label>
                        <input type="text" inputMode="decimal" placeholder="Ikke målt" value={editingSki.pocketRearCm ?? ''} onChange={(e) => setEditingSki({ ...editingSki, pocketRearCm: e.target.value })} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                    </div>

                    <ConditionChipEditor
                      title="Bra på (valgfritt)"
                      accentColor="#0f766e"
                      bgActive="#f0fdfa"
                      borderActive="#0d9488"
                      textActive="#115e59"
                      value={editingSki.goodOn}
                      oppositeValue={editingSki.badOn}
                      onChange={(nextGood, nextBad) => setEditingSki({ ...editingSki, goodOn: nextGood, badOn: nextBad })}
                    />

                    <ConditionChipEditor
                      title="Dårlig på (valgfritt)"
                      accentColor="#991b1b"
                      bgActive="#fef2f2"
                      borderActive="#dc2626"
                      textActive="#7f1d1d"
                      value={editingSki.badOn}
                      oppositeValue={editingSki.goodOn}
                      onChange={(nextBad, nextGood) => setEditingSki({ ...editingSki, badOn: nextBad, goodOn: nextGood })}
                    />
                  </>
                ) : (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Kategori</label>
                        <select
                          value={editingSki.alpineCategory || ''}
                          onChange={(e) => setEditingSki({ ...editingSki, alpineCategory: e.target.value })}
                          style={{ width: '100%', minHeight: '44px', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box', background: '#fff' }}
                        >
                          <option value="">Ikke valgt</option>
                          {ALPINE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Lengde (cm)</label>
                        <input type="text" inputMode="decimal" placeholder="F.eks. 170" value={editingSki.lengthCm ?? ''} onChange={(e) => setEditingSki({ ...editingSki, lengthCm: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Midtbredde (mm)</label>
                        <input type="text" inputMode="decimal" placeholder="F.eks. 88" value={editingSki.waistMm ?? ''} onChange={(e) => setEditingSki({ ...editingSki, waistMm: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Radius (m)</label>
                        <input type="text" inputMode="decimal" placeholder="F.eks. 16" value={editingSki.radiusM ?? ''} onChange={(e) => setEditingSki({ ...editingSki, radiusM: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Skidager</label>
                        <input type="text" inputMode="numeric" placeholder="0" value={editingSki.skiDays ?? ''} onChange={(e) => setEditingSki({ ...editingSki, skiDays: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Bindingstype / modell</label>
                        <input type="text" placeholder="Valgfritt" value={editingSki.bindingType || ''} onChange={(e) => setEditingSki({ ...editingSki, bindingType: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Foretrukket underlag</label>
                        <select value={editingSki.preferredSurface || ''} onChange={(e) => setEditingSki({ ...editingSki, preferredSurface: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box', background: '#fff' }}>
                          <option value="">Ikke valgt</option>
                          {ALPINE_SURFACES.map((sf) => <option key={sf} value={sf}>{sf}</option>)}
                        </select>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Kantvinkel (°)</label>
                        <input type="text" inputMode="decimal" placeholder="F.eks. 88" value={editingSki.edgeAngleDeg ?? ''} onChange={(e) => setEditingSki({ ...editingSki, edgeAngleDeg: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>Sålevinkel (°)</label>
                        <input type="text" inputMode="decimal" placeholder="F.eks. 1" value={editingSki.baseAngleDeg ?? ''} onChange={(e) => setEditingSki({ ...editingSki, baseAngleDeg: e.target.value })} style={{ width: '100%', minHeight: '44px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }} />
                      </div>
                    </div>

                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '9px 11px', fontSize: '11px', color: '#475569' }}>
                      Ingen råd om bindingsinnstilling. Kontroller alltid utløserverdier hos fagverksted.
                    </div>
                  </>
                )}

                <PurchaseHistoryFields
                  data={editingSki}
                  onChange={(next) => { setEditingSki(next); if (editError) setEditError(""); }}
                  defaultOpen={false}
                />

                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>
                    <FileText size={14} color="#0d9488" />
                    <span>Notater, merknad og tilstand</span>
                  </label>
                  <textarea
                    rows="3"
                    placeholder={isEditXC ? "F.eks. God i faste, kalde spor..." : "F.eks. Ny slipt kant før sesongstart..."}
                    value={editingSki.notes || ''}
                    onChange={(e) => setEditingSki({ ...editingSki, notes: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', lineHeight: 1.5, boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                  <button
                    type="submit"
                    style={{ flex: 1, minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <Check size={16} color="#2dd4bf" />
                    <span>Lagre endringer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditingSki(null); setEditError(""); }}
                    style={{ minHeight: '44px', background: '#f1f5f9', color: '#334155', border: 'none', padding: '12px 16px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                  >
                    Avbryt
                  </button>
                </div>
              </form>
            </div>
          </div>
          );
        })()}

        {view==='recommender' && dayOptions.length>1 && <div role="group" aria-label="Disiplin i dag" style={{display:'flex',gap:4,background:'#e2e8f0',borderRadius:14,padding:4,marginTop:12}}>
          {dayOptions.map(d=><button key={d.id} type="button" aria-pressed={dayDisc.id===d.id} style={{flex:1,minWidth:0,minHeight:44,padding:2,fontSize:13,fontWeight:750,border:0,borderRadius:11,background:dayDisc.id===d.id?'#0c2941':'transparent',color:dayDisc.id===d.id?'white':'#334155',cursor:'pointer'}} onClick={()=>{setTodayPrefs(prev=>({...prev,[prefKey]:d.id}));try{localStorage.setItem(prefKey,d.id)}catch{}}}>{getDisciplineLabel(d.id)}</button>)}
        </div>}
        {view === "recommender" && (
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '12px 14px', marginTop: '12px', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', width: '44px', height: '44px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {weatherLoading ? <RefreshCw size={20} color="#0d9488" /> : <WeatherIcon symbolCode={weatherData?.symbolCode || ''} conditionText={weatherData?.conditionText || ''} size={22} color="#0c2941" />}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '22px', fontWeight: '900', color: weatherData?.temp <= 0 ? '#0c2941' : '#b45309', lineHeight: 1.1 }}>
                      {weatherLoading ? 'Henter...' : (weatherData ? `${weatherData.temp > 0 ? '+' : ''}${weatherData.temp}°C` : '–°C')}
                    </span>
                    {weatherData?.conditionText && (
                      <span style={{ fontSize: '12px', color: '#475569', fontWeight: '600' }}>
                        {weatherData.conditionText}
                      </span>
                    )}
                  </div>
                  {weatherData && (
                    <div style={{ display: 'flex', gap: '10px', fontSize: '11px', color: '#64748b', fontWeight: '600', flexWrap: 'wrap', marginTop: '2px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Droplets size={12} /> {weatherData.humidity}%</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Wind size={12} /> {weatherData.windSpeed} m/s</span>
                      {weatherData.precipitation > 0 && (
                        <span style={{ color: '#0f766e', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}><SnowIcon size={12} color="#0f766e" /> {weatherData.precipitation} mm</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', flex: '1 1 200px', justifyContent: 'flex-end' }}>
                <select
                  aria-label="Velg sted"
                  value={selectedSpot.name}
                  onChange={(e) => {
                    const found = spots.find(s => s.name === e.target.value);
                    if (found) handleSelectSpot(found);
                  }}
                  style={{ flex: '1 1 130px', minWidth: 0, maxWidth: '100%', minHeight: '44px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', padding: '8px 10px', borderRadius: '10px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                >
                  {spots.map((s, idx) => (
                    <option key={`${s.name}-${idx}`} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowSpotModal(true)}
                  style={{ minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '0 12px', borderRadius: '10px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  title="Søk opp skiløyper, steder og kommuner"
                >
                  <Search size={14} color="#2dd4bf" />
                  Sted
                </button>
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocatingGps}
                  aria-label="Hent posisjon der du er nå"
                  style={{ minHeight: '44px', minWidth: '44px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', padding: '0 11px', borderRadius: '10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                  title="Hent posisjon der du er nå"
                >
                  {isLocatingGps ? <RefreshCw size={16} /> : <Compass size={16} />}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL / SKUFF FOR Å SØKE OPP ELLER ENDRE YR-STED */}
        {showSpotModal && (
          <div style={{ background: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: '20px', padding: '22px', marginTop: '16px', boxShadow: '0 10px 25px -10px rgba(12, 41, 65, 0.14)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '14px', gap: '10px' }}>
              <div>
                <h3 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <MapPin size={18} color="#0d9488" />
                  Velg eller søk opp sted for Yr-føre
                </h3>
                <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                  Søk opp der du er akkurat nå eller dit du skal på ski for å hente oppdaterte temperaturer, snøvarsel og smøretips.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setShowSpotModal(false); setSpotSearchQuery(""); setSpotSearchResults([]); }}
                aria-label="Lukk"
                style={{ background: '#f1f5f9', color: '#334155', border: 'none', borderRadius: '8px', minWidth: '40px', minHeight: '40px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
              >
                <X size={18} />
              </button>
            </div>

            {/* SØKEFELT */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '200px', position: 'relative' }}>
                <input
                  type="text"
                  placeholder="Skriv stedsnavn (f.eks. Sjusjøen, Beitostølen, Geilo, Oslo)..."
                  value={spotSearchQuery}
                  onChange={(e) => handleSearchPlaces(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearchPlaces(spotSearchQuery);
                  }}
                  autoFocus
                  style={{ width: '100%', minHeight: '44px', background: '#f8fafc', border: '1.5px solid #cbd5e1', padding: '10px 14px', borderRadius: '12px', fontSize: '14px', boxSizing: 'border-box' }}
                />
              </div>
              <button
                type="button"
                onClick={() => handleSearchPlaces(spotSearchQuery)}
                disabled={isSearchingPlaces}
                style={{ minHeight: '44px', background: '#0c2941', color: '#fff', border: 'none', padding: '10px 18px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
              >
                {isSearchingPlaces ? 'Søker...' : 'Søk'}
              </button>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={isLocatingGps}
                style={{ minHeight: '44px', background: '#f0fdfa', border: '1px solid #5eead4', color: '#0f766e', padding: '10px 14px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                {isLocatingGps ? <RefreshCw size={15} /> : <Compass size={15} />}
                {isLocatingGps ? 'Finner deg...' : 'Bruk min GPS-posisjon'}
              </button>
            </div>

            {/* SØKERESULTATER */}
            {spotSearchResults.length > 0 && (
              <div style={{ marginBottom: '20px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '14px', padding: '14px' }}>
                <div style={{ fontSize: '12px', fontWeight: '800', color: '#0c2941', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Treff på &quot;{spotSearchQuery}&quot; ({spotSearchResults.length}):
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {spotSearchResults.map((res, i) => (
                    <div
                      key={res.id || i}
                      style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}
                    >
                      <div>
                        <div style={{ fontWeight: '800', fontSize: '14px', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <MapPin size={14} color="#0d9488" />
                          {res.name}
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                          {res.detail} • ({res.lat.toFixed(2)}, {res.lon.toFixed(2)})
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => handleSelectSpot(res, false)}
                          style={{ minHeight: '40px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '7px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Check size={13} color="#2dd4bf" /> Velg nå
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectSpot(res, true)}
                          style={{ minHeight: '40px', background: '#f8fafc', color: '#0c2941', border: '1px solid #cbd5e1', padding: '7px 12px', borderRadius: '8px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          Velg & lagre
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* HURTIGVALG: POPULÆRE SKIDESTINASJONER */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#475569', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Hurtigvalg kjente skidestinasjoner:
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {[
                  { name: "Sjusjøen", lat: 61.15, lon: 10.70 },
                  { name: "Holmenkollen", lat: 59.96, lon: 10.67 },
                  { name: "Beitostølen", lat: 61.25, lon: 8.90 },
                  { name: "Mylla (Nordmarka)", lat: 60.25, lon: 10.61 },
                  { name: "Geilo", lat: 60.53, lon: 8.20 },
                  { name: "Trysil", lat: 61.31, lon: 12.26 },
                  { name: "Skeikampen", lat: 61.34, lon: 10.09 },
                  { name: "Hafjell", lat: 61.23, lon: 10.45 },
                  { name: "Granåsen (Trondheim)", lat: 63.38, lon: 10.31 },
                  { name: "Norefjell", lat: 60.19, lon: 9.59 },
                  { name: "Gålå", lat: 61.50, lon: 9.80 },
                  { name: "Hemsedal", lat: 60.86, lon: 8.56 }
                ].map(pop => (
                  <button
                    type="button"
                    key={pop.name}
                    onClick={() => handleSelectSpot(pop, true)}
                    style={{ minHeight: '36px', background: selectedSpot.name === pop.name ? '#0c2941' : '#f1f5f9', color: selectedSpot.name === pop.name ? '#ffffff' : '#334155', border: '1px solid ' + (selectedSpot.name === pop.name ? '#0c2941' : '#e2e8f0'), borderRadius: '8px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    {selectedSpot.name === pop.name && <Check size={12} color="#2dd4bf" />}
                    {pop.name}
                  </button>
                ))}
              </div>
            </div>

            {/* MINE LAGREDE FAVORITTSTEDER */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#475569', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Mine lagrede steder ({spots.length}):
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                {spots.map((sp, idx) => {
                  const isCur = selectedSpot.name === sp.name;
                  return (
                    <div
                      key={`${sp.name}-${idx}`}
                      onClick={() => handleSelectSpot(sp)}
                      style={{ background: isCur ? '#f0fdfa' : '#f8fafc', border: isCur ? '1.5px solid #0d9488' : '1px solid #cbd5e1', borderRadius: '10px', padding: '8px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                    >
                      <div style={{ overflow: 'hidden' }}>
                        <div style={{ fontWeight: isCur ? '800' : '600', fontSize: '13px', color: isCur ? '#0f766e' : '#0c2941', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {isCur && <Check size={13} color="#0d9488" />}
                          {sp.name}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {sp.lat.toFixed(2)}, {sp.lon.toFixed(2)}
                        </div>
                      </div>
                      {spots.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSpot(sp, e)}
                          title="Fjern fra favoritter"
                          aria-label="Fjern fra favoritter"
                          style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '6px', minWidth: '32px', minHeight: '32px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        )}

        {/* 0. MIN SMØREBOD */}
        {view === "prepp" && (
          <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setView(prevTabForPrepp === "profile" ? "profile" : "recommender")}
                style={{ minHeight: '44px', background: '#fff', border: '1px solid #cbd5e1', padding: '8px 14px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
              >
                ← Tilbake til {prevTabForPrepp === "profile" ? "Profil" : "I dag"}
              </button>
            </div>
            <PreppBod
              key={preppInitialQuery || "default"}
              items={preppItems}
              loading={preppCatalogLoading}
              error={preppCatalogError}
              inventory={preppInventory}
              onUpdateInventory={handleUpdatePreppInventory}
              weatherAirTemp={isWeatherReady ? weatherData?.temp : null}
              onOpenScanner={() => startCameraScanner("prepp")}
              initialQuery={preppInitialQuery}
            />
          </div>
        )}

        {/* 1. I DAG (STARTVISNING) */}
        {view === "recommender" && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px', marginBottom: '20px' }}>

            <button
              type="button"
              onClick={() => setAdvisorModal({ scope: 'all_active', skiId: null })}
              style={{
                width: '100%',
                minHeight: '46px',
                padding: '10px 14px',
                borderRadius: '14px',
                border: '1px solid #bae6fd',
                background: '#f0f9ff',
                color: '#0c2941',
                fontSize: '13px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <MessageSquare size={16} color="#0369a1" />
                <span>Skirådgiveren</span>
                <BetaBadge />
              </span>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#0369a1' }}>
                Spør om egne ski
              </span>
            </button>

            {selectedSpot && <LocalSnow key={[selectedSpot.lat,selectedSpot.lon,dayDisc?.id].join(':')} spot={selectedSpot} tour={dayDisc?.id==='topptur'} xc={!mountain} current={todaySnowType} apply={setTodaySnowType}/>}
            {!selectedSpot&&dayDisc?.id==='topptur'&&<a href="https://www.varsom.no/snoskred/">Velg sted for skredvarsel eller åpne Varsom ↗</a>}
            {mountain ? <MountainToday key={prefKey+dayDisc.id} pairs={dayPairs} discipline={getDisciplineLabel(dayDisc.id)} temp={isWeatherReady ? weatherData?.temp : null} humidity={isWeatherReady ? weatherData?.humidity : null} snowType={todaySnowType} activeMemberId={activeMemberId} surface={todayMountainSurface} onSurfaceChange={setTodayMountainSurface} isWeatherReady={isWeatherReady} storedSkiId={validMountainStoredSkiId} onSelectSki={(id) => selectTodaySki(dayDisc.id, id)} onResetSki={() => resetTodaySkiChoice(dayDisc.id)} todayIso={todayOsloIso} open={id=>{setSelectedSkiId(id);setView('detail')}} register={(id,date)=>persistSkis(skis.map(s=>s.id!==id || (s.maintenanceLog||[]).some(x=>x.type==='Skidag / Notat' && x.date===date) ? s : {...s,skiDays:(Number(s.skiDays)||0)+1,maintenanceLog:[{id:makeUuid(),date,type:'Skidag / Notat',source:'manual',title:'Skidag',createdAt:new Date().toISOString()},...(s.maintenanceLog||[])]}))} /> : <>
            {/* STILART-FILTER */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px', background: '#f1f5f9', padding: '4px', borderRadius: '14px' }}>
              {[
                { id: "Alle", label: `Alle (${memberCrossCountrySkis.length})` },
                { id: "Klassisk", label: "Klassisk" },
                { id: "Skate", label: "Skøyting" }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRecommenderStyle(tab.id)}
                  style={{ minHeight: '44px', background: recommenderStyle === tab.id ? '#ffffff' : 'transparent', color: recommenderStyle === tab.id ? '#0284c7' : '#475569', border: 'none', padding: '8px 6px', borderRadius: '10px', fontSize: '13px', fontWeight: '800', cursor: 'pointer', boxShadow: recommenderStyle === tab.id ? '0 1px 3px rgba(0,0,0,0.08)' : 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* VALGFRITT FØREVALG (SAMMENFOLDET) */}
            <details style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '10px 14px' }}>
              <summary style={{ cursor: 'pointer', fontSize: '13px', fontWeight: '700', color: '#0f172a', minHeight: '28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>
                  Snøtype og spor (valgfritt)
                  {(todaySnowType || todayTrack) ? ' • valgt' : ''}
                </span>
              </summary>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginTop: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '4px' }}>Snøtype</label>
                  <select
                    value={todaySnowType}
                    onChange={(e) => setTodaySnowType(e.target.value)}
                    style={{ width: '100%', minHeight: '44px', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#f8fafc' }}
                  >
                    <option value="">Ikke valgt</option>
                    {CONDITION_GROUPS.find(g => g.key === "snow").options.map(opt => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#64748b', marginBottom: '4px' }}>Spor</label>
                  <select
                    value={todayTrack}
                    onChange={(e) => setTodayTrack(e.target.value)}
                    style={{ width: '100%', minHeight: '44px', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#f8fafc' }}
                  >
                    <option value="">Ikke valgt</option>
                    {CONDITION_GROUPS.find(g => g.key === "track").options.map(opt => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                <span style={{ fontSize: '11px', color: '#64748b' }}>Velges manuelt – gjettes ikke fra lufttemperatur.</span>
                {(todaySnowType || todayTrack) && (
                  <button
                    type="button"
                    onClick={() => { setTodaySnowType(""); setTodayTrack(""); }}
                    style={{ minHeight: '44px', background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', borderRadius: '10px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Nullstill
                  </button>
                )}
              </div>
            </details>

            {/* ANBEFALING (GRUNN KUN VED FLERE RELEVANTE PAR) */}
            {!isWeatherReady ? (
              <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '18px', padding: '20px', textAlign: 'center', color: '#0c2941' }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '8px' }}>
                  <RefreshCw size={22} color="#0d9488" />
                </div>
                <div style={{ fontWeight: '800', fontSize: '15px', marginBottom: '4px' }}>
                  {weatherLoading ? `Henter værdata for ${selectedSpot.name}...` : `Venter på værdata for ${selectedSpot.name}`}
                </div>
                <div style={{ fontSize: '12px', color: '#0f766e' }}>
                  Anbefaling skjules til værdata er klare.
                </div>
              </div>
            ) : candidateSkis.length === 0 ? (
              <div style={{ background: '#ffffff', borderRadius: '18px', padding: '24px', textAlign: 'center', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
                  <SkiIcon size={32} color="#0d9488" />
                </div>
                <h3 style={{ margin: '0 0 6px 0', fontSize: '17px', color: '#0c2941' }}>
                  {memberCrossCountrySkis.length === 0
                    ? (memberSkis.length > 0
                      ? `Ingen langrennsski for ${currentMember.name}`
                      : `Ingen ski for ${currentMember.name} ennå`)
                    : `Ingen ${recommenderStyle.toLowerCase()}-ski for ${currentMember.name}`}
                </h3>
                {memberSkis.length === 0 && <SkiDisciplinesLine />}
                <p style={{ color: '#64748b', fontSize: '13px', margin: '0 0 14px 0', lineHeight: 1.45 }}>
                  {memberCrossCountrySkis.length === 0
                    ? (memberSkis.length > 0
                      ? 'Skivelgeren og smørerådene gjelder kun langrenn. Alpint og topptur finner du under Mine ski.'
                    : 'Velg disiplin når du registrerer ditt første skipar.')
                    : 'Registrer et par i denne stilarten, eller velg «Alle» over.'}
                </p>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => { setSavedSkiConfirmation(null); setRegisterError(""); setRegisterMode("search"); setView("manual"); }}
                    style={{ minHeight: '44px', background: '#0c2941', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
                  >
                    {memberSkis.length === 0 ? 'Registrer første skipar' : '+ Registrer ski'}
                  </button>
                  {memberCrossCountrySkis.length === 0 && memberSkis.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setView("park")}
                      style={{ minHeight: '44px', background: '#f8fafc', color: '#0c2941', border: '1px solid #cbd5e1', padding: '10px 18px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
                    >
                      Åpne Mine ski
                    </button>
                  )}
                </div>
              </div>
            ) : !hasMultipleCandidates && activeTodaySki ? (
              <div style={{ background: '#ffffff', borderRadius: '18px', padding: '18px', border: '1.5px solid #0d9488', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#0d9488', color: '#ffffff', padding: '3px 9px', borderRadius: '8px', fontSize: '11px', fontWeight: '800' }}>
                    <Check size={12} />
                    <span>Valgt i dag</span>
                  </span>
                  <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b' }}>
                    Ditt eneste par i valgt stilart
                  </span>
                </div>
                <h2 style={{ margin: 0, fontSize: '21px', fontWeight: '900', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ background: '#0f172a', color: '#38bdf8', padding: '2px 8px', borderRadius: '6px', fontSize: '13px' }}>{activeTodaySki.skiNumber || '#01'}</span>
                  <span>{activeTodaySki.brand} {activeTodaySki.model}</span>
                </h2>
                {activeTodaySki.nickname && (
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f766e', marginTop: '4px' }}>
                    «{activeTodaySki.nickname}»
                  </div>
                )}
                <TrackStats ski={activeTodaySki} />
                <div style={{ marginTop: '8px', fontSize: '13px', color: '#475569', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <span>{activeTodaySki.type}</span>
                  <span>• {activeTodaySki.lengthCm ? `${activeTodaySki.lengthCm} cm` : 'Lengde ikke oppgitt'}</span>
                  <span>• Slip: <strong style={{ color: '#0f172a' }}>{activeTodaySki.grind || 'Ikke oppgitt'}</strong></span>
                </div>
                <ExperienceInsightCard insight={activeTodaySki.experienceInsight} ski={activeTodaySki} variant="light" />
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '14px' }}>
                  <button
                    type="button"
                    onClick={() => { setSelectedSkiId(activeTodaySki.id); setView("detail"); }}
                    style={{ flex: 1, minHeight: '44px', background: '#0284c7', color: '#ffffff', border: 'none', padding: '10px 16px', borderRadius: '12px', fontWeight: '800', fontSize: '14px', cursor: 'pointer' }}
                  >
                    Se detaljer & logg
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("park")}
                    style={{ minHeight: '44px', background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', padding: '10px 14px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                  >
                    Mine ski
                  </button>
                </div>
              </div>
            ) : activeTodaySki ? (
              <div style={{ background: 'linear-gradient(135deg, #0c2941 0%, #103756 100%)', color: '#ffffff', borderRadius: '20px', padding: '18px', boxShadow: '0 10px 24px -10px rgba(12, 41, 65, 0.3)', border: '1px solid #0d9488' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginBottom: '8px' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#14b8a6', color: '#0c2941', padding: '4px 10px', borderRadius: '10px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                        <CheckCircle2 size={13} />
                        <span>Valgt i dag</span>
                      </div>
                      {!isManualTodaySelection && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(255,255,255,0.14)', color: '#e0f2fe', border: '1px solid rgba(255,255,255,0.22)', padding: '4px 10px', borderRadius: '10px', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                          <span>Best treff</span>
                        </div>
                      )}
                    </div>
                    <h2 style={{ margin: 0, fontSize: '21px', fontWeight: '900', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span>{activeTodaySki.brand} {activeTodaySki.model}</span>
                      <span style={{ fontSize: '13px', color: '#94a3b8', fontWeight: '700' }}>{activeTodaySki.skiNumber}</span>
                    </h2>
                    {activeTodaySki.nickname && (
                      <div style={{ fontSize: '13px', fontWeight: '700', color: '#5eead4', marginTop: '4px' }}>
                        «{activeTodaySki.nickname}»
                      </div>
                    )}
                    <TrackStats ski={activeTodaySki} />
                    <div style={{ marginTop: '6px', fontSize: '12px', color: '#cbd5e1', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <span>{activeTodaySki.type}</span>
                      <span>• {activeTodaySki.lengthCm ? `${activeTodaySki.lengthCm} cm` : 'Lengde ikke oppgitt'}</span>
                      <span>• Slip: <strong style={{ color: '#ffffff' }}>{activeTodaySki.grind || 'Ikke oppgitt'}</strong></span>
                    </div>
                  </div>

                  <div style={{ textAlign: 'center', background: 'rgba(255, 255, 255, 0.08)', padding: '10px 14px', borderRadius: '14px', border: '1px solid rgba(255, 255, 255, 0.14)', minWidth: '88px' }}>
                    <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', fontWeight: '800' }}>Match</div>
                    <div style={{ fontSize: '28px', fontWeight: '900', color: activeTodaySki.matchScore >= 85 ? '#5eead4' : (activeTodaySki.matchScore >= 70 ? '#93c5fd' : '#fde047'), lineHeight: 1.1 }}>
                      {activeTodaySki.matchScore}%
                    </div>
                  </div>
                </div>

                {isManualTodaySelection && bestSki && (
                  <div style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.18)', borderRadius: '12px', padding: '10px 12px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <div style={{ fontSize: '12px', color: '#e2e8f0', lineHeight: 1.35 }}>
                      Best treff er fortsatt <strong style={{ color: '#ffffff' }}>{formatSkiDisplayName(bestSki)}</strong> ({bestSki.matchScore}%).
                    </div>
                    <button
                      type="button"
                      onClick={() => resetTodaySkiChoice('langrenn')}
                      style={{ minHeight: '44px', background: '#ffffff', color: '#0c2941', border: 'none', padding: '8px 12px', borderRadius: '10px', fontSize: '12px', fontWeight: '800', cursor: 'pointer', whiteSpace: 'nowrap' }}
                    >
                      Bruk anbefalt par
                    </button>
                  </div>
                )}

                {/* GRUNN (KUN VED FLERE RELEVANTE PAR) */}
                <div style={{ background: 'rgba(255, 255, 255, 0.06)', borderRadius: '14px', padding: '12px', marginBottom: '12px', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
                  <div style={{ fontSize: '11px', fontWeight: '800', color: '#5eead4', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Grunnlag ({selectedSpot.name}, {weatherData.temp > 0 ? '+' : ''}{weatherData.temp}°C):
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '13px' }}>
                    {activeTodaySki.reasons?.length === 0 && activeTodaySki.warnings?.length === 0 && (
                      <div style={{ color: '#cbd5e1', fontSize: '12px' }}>
                        Ingen målinger eller «Bra på»/«Dårlig på»-valg passer dagens forhold ennå.
                      </div>
                    )}
                    {activeTodaySki.reasons?.map((reason, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', color: '#f8fafc' }}>
                        <Check size={14} color="#5eead4" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>{reason}</span>
                      </div>
                    ))}
                    {activeTodaySki.warnings?.map((warn, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '7px', color: '#fef08a' }}>
                        <AlertTriangle size={14} color="#fde047" style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>{warn}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '10px', paddingTop: '8px', borderTop: '1px solid rgba(255, 255, 255, 0.1)', fontSize: '12px', color: '#cbd5e1' }}>
                    <span>HBW: <strong style={{ color: '#fff' }}>{activeTodaySki.hbw !== null && activeTodaySki.hbw !== undefined && activeTodaySki.hbw !== "" ? `${activeTodaySki.hbw} mm` : 'Ikke målt'}</strong></span>
                    <span>FBW: <strong style={{ color: '#fff' }}>{activeTodaySki.fbw !== null && activeTodaySki.fbw !== undefined && activeTodaySki.fbw !== "" ? `${activeTodaySki.fbw} mm` : 'Ikke målt'}</strong></span>
                    <span>Binding: <strong style={{ color: '#5eead4' }}>{activeTodaySki.bindingRecommendation}</strong></span>
                  </div>
                  <ExperienceInsightCard insight={activeTodaySki.experienceInsight} ski={activeTodaySki} variant="dark" />
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => { setSelectedSkiId(activeTodaySki.id); setView("detail"); }}
                    style={{ flex: 1, minHeight: '44px', background: '#0d9488', color: '#ffffff', border: 'none', padding: '10px 16px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}
                  >
                    Se detaljer & logg
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("park")}
                    style={{ minHeight: '44px', background: 'rgba(255, 255, 255, 0.1)', color: '#ffffff', border: '1px solid rgba(255, 255, 255, 0.2)', padding: '10px 14px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                  >
                    Alle ({memberSkis.length})
                  </button>
                </div>
              </div>
            ) : null}

            {/* RANGERING (KUN VED FLERE RELEVANTE PAR) */}
            {isWeatherReady && hasMultipleCandidates && (
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '14px' }}>
                <div style={{ fontSize: '15px', fontWeight: '800', marginBottom: '10px', color: '#0f172a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span>Rangering ({rankedSkis.length} par)</span>
                  {isManualTodaySelection && (
                    <button
                      type="button"
                      onClick={() => resetTodaySkiChoice('langrenn')}
                      style={{ minHeight: '36px', background: '#f0f9ff', border: '1px solid #bae6fd', color: '#0369a1', borderRadius: '9px', padding: '5px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Bruk anbefalt par
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {rankedSkis.map((ski, index) => {
                    const isBestMatch = index === 0;
                    const isSelectedToday = activeTodaySki?.id === ski.id;
                    return (
                      <div
                        key={ski.id}
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          background: isSelectedToday ? '#f0fdfa' : (isBestMatch ? '#f0fdf4' : '#f8fafc'),
                          border: isSelectedToday ? '2px solid #0d9488' : (isBestMatch ? '1.5px solid #22c55e' : '1px solid #e2e8f0'),
                          borderRadius: '14px',
                          padding: '10px 12px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px'
                        }}
                      >
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                          {isSelectedToday && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#0d9488', color: '#ffffff', padding: '2px 8px', borderRadius: '7px', fontSize: '11px', fontWeight: '800' }}>
                              <Check size={12} />
                              <span>Valgt i dag</span>
                            </span>
                          )}
                          {isBestMatch && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#dcfce7', color: '#166534', border: '1px solid #bbf7d0', padding: '2px 8px', borderRadius: '7px', fontSize: '11px', fontWeight: '800' }}>
                              <span>Best treff</span>
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => { setSelectedSkiId(ski.id); setView("detail"); }}
                          style={{ textAlign: 'left', width: '100%', minHeight: '44px', background: 'transparent', border: 'none', padding: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', cursor: 'pointer' }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                            <span style={{ width: '30px', height: '30px', borderRadius: '10px', background: isBestMatch ? '#16a34a' : (isSelectedToday ? '#0d9488' : '#cbd5e1'), color: isBestMatch || isSelectedToday ? '#ffffff' : '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '900', fontSize: '13px', flexShrink: 0 }}>
                              {index + 1}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: '800', fontSize: '14px', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {ski.skiNumber} {ski.brand} {ski.model}
                              </div>
                              <div style={{ fontSize: '11px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {ski.nickname ? `«${ski.nickname}» • ` : ''}{ski.type}{ski.grind ? ` • Slip ${ski.grind}` : ''}
                              </div>
                            </div>
                          </div>
                          {ski.matchScore !== null && (
                            <span style={{ fontSize: '16px', fontWeight: '900', color: ski.matchScore >= 85 ? '#16a34a' : (ski.matchScore >= 70 ? '#0284c7' : '#ea580c'), flexShrink: 0 }}>
                              {ski.matchScore}%
                            </span>
                          )}
                        </button>
                        {!isSelectedToday && (
                          <button
                            type="button"
                            onClick={() => (isBestMatch ? resetTodaySkiChoice('langrenn') : selectTodaySki('langrenn', ski.id))}
                            style={{
                              width: '100%',
                              minHeight: '44px',
                              borderRadius: '10px',
                              border: isBestMatch ? '1px solid #0d9488' : '1px solid #bae6fd',
                              background: isBestMatch ? '#ffffff' : '#f0f9ff',
                              color: isBestMatch ? '#0f766e' : '#0369a1',
                              fontSize: '13px',
                              fontWeight: '800',
                              cursor: 'pointer'
                            }}
                          >
                            {isBestMatch ? 'Bruk anbefalt par' : 'Velg dette paret'}
                          </button>
                        )}
                        <ExperienceInsightCard insight={ski.experienceInsight} ski={ski} variant="light" />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SMØRETIPS FOR VALGT PAR + INNGANG TIL MIN SMØREBOD */}
            {activeTodaySki && (
              <div
                key={todayWaxAdvice.selectionStamp}
                style={{ background: '#ffffff', border: '1.5px solid #bae6fd', borderRadius: '18px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0c2941', overflowWrap: 'anywhere' }}>
                      {todayWaxAdvice.title}
                    </h3>
                    {isWeatherReady && weatherData && (
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                        {activeTodaySki.type} · {weatherData.temp > 0 ? '+' : ''}{weatherData.temp}°C{typeof weatherData.humidity === 'number' ? ` · ${weatherData.humidity}% fukt` : ''}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openPreppFrom("recommender")}
                    style={{ minHeight: '44px', background: '#f0fdfa', border: '1px solid #5eead4', color: '#0f766e', padding: '8px 14px', borderRadius: '12px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <WaxIcon size={15} color="#0f766e" />
                    Min smørebod
                  </button>
                </div>

                {todayWaxAdvice.hasWeather && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    {todayWaxAdvice.primarySection && (
                      <div
                        style={{
                          background: todayWaxAdvice.primarySection.variant === 'skin' ? '#f0fdfa' : '#f0fdf4',
                          border: `1px solid ${todayWaxAdvice.primarySection.variant === 'skin' ? '#99f6e4' : '#bbf7d0'}`,
                          borderRadius: '14px',
                          padding: '12px'
                        }}
                      >
                        <div
                          style={{
                            fontSize: '11px',
                            fontWeight: '800',
                            color: todayWaxAdvice.primarySection.variant === 'skin' ? '#0f766e' : '#166534',
                            marginBottom: '4px'
                          }}
                        >
                          {todayWaxAdvice.primarySection.label}
                        </div>
                        <div style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a', lineHeight: 1.4 }}>
                          {todayWaxAdvice.primarySection.text}
                        </div>
                      </div>
                    )}
                    {todayWaxAdvice.glideSection && (
                      <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '14px', padding: '12px' }}>
                        <div style={{ fontSize: '11px', fontWeight: '800', color: '#1e40af', marginBottom: '4px' }}>
                          {todayWaxAdvice.glideSection.label}
                        </div>
                        <div style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a', lineHeight: 1.4 }}>
                          {todayWaxAdvice.glideSection.text}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {todayWaxAdvice.pairNotes.length > 0 && (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '12px', color: '#334155' }}>
                    {todayWaxAdvice.pairNotes.map((note, idx) => (
                      <div key={idx}>{note}</div>
                    ))}
                  </div>
                )}

                {todayWaxAdvice.missingBasis.length > 0 && (
                  <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '12px', color: '#78350f' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                      <Info size={13} />
                      <span>Manglende grunnlag</span>
                    </div>
                    {todayWaxAdvice.missingBasis.map((msg, idx) => (
                      <div key={idx}>{msg}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
            </>}
            <InviteSkierControl variant="card" />
          </div>
        )}

        {/* 2. MINE SKI */}
        {view === "park" && (
          <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {memberSkis.length === 0 ? (
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '28px 20px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '52px', height: '52px', borderRadius: '14px', background: '#f0fdfa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <SkiIcon size={26} color="#0d9488" />
                </div>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>Skiparken er tom</h2>
                <SkiDisciplinesLine />
                <p style={{ margin: 0, fontSize: '13px', color: '#475569', maxWidth: '340px', lineHeight: 1.5 }}>
                  Skiparken lagres {isCloudMode ? 'i skyen for din konto' : `lokalt i denne nettleseren for aktiv ${user?.id === 'demo-user' ? 'demobruker' : 'konto'}`}.
                </p>
                <button
                  type="button"
                  onClick={() => { setSavedSkiConfirmation(null); setRegisterError(""); setRegisterMode("search"); setView("manual"); }}
                  style={{ minHeight: '46px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '12px 22px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer', marginTop: '4px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Plus size={16} color="#2dd4bf" />
                  <span>Registrer første skipar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportPassportModal(true)}
                  style={{ minHeight: '44px', background: 'transparent', border: 'none', color: '#0f766e', fontSize: '13px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={15} />
                  <span>Motta eller importer skikort</span>
                </button>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => { setSavedSkiConfirmation(null); setRegisterError(""); setRegisterMode("search"); setView("manual"); }}
                    style={{ flex: '1 1 150px', minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '10px 16px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <Plus size={16} color="#2dd4bf" />
                    <span>Registrer ski</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowImportPassportModal(true)}
                    style={{ flex: '1 1 130px', minHeight: '44px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', padding: '10px 14px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  >
                    <Download size={15} color="#0d9488" />
                    <span>Motta skikort</span>
                  </button>
                </div>

                {hasMultipleDisciplines && (
                  <div role="tablist" aria-label="Filtrer disiplin" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {[{ id: 'all', label: 'Alle' }, ...DISCIPLINES.filter(d => memberDisciplines.includes(d.id))].map((d) => {
                      const active = parkDisciplineFilter === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setParkDisciplineFilter(d.id)}
                          style={{
                            minHeight: '36px',
                            background: active ? '#0c2941' : '#ffffff',
                            color: active ? '#ffffff' : '#475569',
                            border: '1px solid ' + (active ? '#0c2941' : '#cbd5e1'),
                            borderRadius: '8px',
                            padding: '6px 12px',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: 'pointer'
                          }}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative', flex: '1 1 170px', minWidth: 0 }}>
                    <Search size={15} color="#64748b" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                    <input
                      type="text"
                      placeholder="Søk modell, #, slip, binding..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      style={{ width: '100%', minHeight: '44px', background: '#fff', border: '1px solid #cbd5e1', padding: '10px 12px 10px 34px', borderRadius: '12px', fontSize: '14px', boxSizing: 'border-box', color: '#0c2941' }}
                    />
                  </div>
                  <select
                    aria-label="Sorter ski"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    style={{ minHeight: '44px', background: '#fff', border: '1px solid #cbd5e1', padding: '10px 12px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', color: '#0c2941' }}
                  >
                    <option value="number">Par-nr</option>
                    <option value="match">Match %</option>
                    <option value="km">Flest km</option>
                  </select>
                </div>

                {sortedSkis.length === 0 ? (
                  <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
                    Ingen ski matchet søket.
                  </div>
                ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                {sortedSkis.map((ski) => {
                  const disc = getSkiDiscipline(ski);
                  const isXC = disc === "langrenn";
                  const latestPrep = isXC ? null : getLatestAlpinePrep(ski);
                  return (
                  <div key={ski.id} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '14px', minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <SkiThumbnail
                        ski={ski}
                        supabase={supabase}
                        user={user}
                        isCloudMode={isCloudMode}
                        size={56}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ background: '#0c2941', color: '#5eead4', padding: '2px 7px', borderRadius: '6px', fontWeight: '800', fontSize: '12px' }}>
                            {ski.skiNumber || '#01'}
                          </span>
                          {hasMultipleDisciplines && (
                            <span style={{ background: isXC ? '#f0fdfa' : '#f1f5f9', color: isXC ? '#0f766e' : '#334155', border: `1px solid ${isXC ? '#99f6e4' : '#cbd5e1'}`, padding: '2px 6px', borderRadius: '6px', fontWeight: '700', fontSize: '10px' }}>
                              {getDisciplineLabel(disc)}
                            </span>
                          )}
                        </div>
                        <div style={{ fontWeight: '800', fontSize: '15px', color: '#0c2941', overflowWrap: 'anywhere', marginTop: '5px' }}>
                          {ski.brand} {ski.model}
                        </div>
                        {ski.nickname && (
                          <div style={{ fontSize: '12px', fontWeight: '700', color: '#0f766e', marginTop: '1px', overflowWrap: 'anywhere' }}>
                            «{ski.nickname}»
                          </div>
                        )}
                        <div style={{ marginTop: '3px', fontSize: '12px', color: '#64748b' }}>
                          {isXC ? (
                            <>
                              {ski.type}
                              {ski.lengthCm ? ` • ${ski.lengthCm} cm` : ''}
                              {ski.grind ? ` • Slip ${ski.grind}` : ''}
                              {ski.tag ? ` • ${ski.tag}` : ''}
                            </>
                          ) : (
                            <>
                              {ski.alpineCategory || getDisciplineLabel(disc)}
                              {ski.lengthCm ? ` • ${ski.lengthCm} cm` : ''}
                              {ski.waistMm ? ` • ${ski.waistMm} mm` : ''}
                              {ski.radiusM ? ` • R${ski.radiusM} m` : ''}
                              {latestPrep ? ` • Sist: ${latestPrep.type} ${latestPrep.date || ''}` : ''}
                            </>
                          )}
                        </div>
                      </div>

                      {isXC && isWeatherReady && memberCrossCountrySkis.length > 1 && ski.matchScore !== null && (
                        <span style={{ background: ski.matchScore >= 85 ? '#f0fdfa' : '#f1f5f9', color: ski.matchScore >= 85 ? '#0f766e' : '#334155', border: `1px solid ${ski.matchScore >= 85 ? '#99f6e4' : '#cbd5e1'}`, padding: '4px 8px', borderRadius: '8px', fontWeight: '800', fontSize: '12px', flexShrink: 0 }}>
                          {ski.matchScore}%
                        </span>
                      )}
                    </div>

                    {ski.notes && (
                      <div style={{ fontSize: '12px', color: '#475569', background: '#f8fafc', border: '1px solid #e2e8f0', padding: '6px 9px', borderRadius: '8px', marginTop: '8px', lineHeight: 1.35, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                        {ski.notes}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: '8px', marginTop: '10px', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={() => { setSelectedSkiId(ski.id); setView("detail"); }}
                        style={{ flex: 1, minHeight: '44px', background: '#0c2941', border: 'none', padding: '8px 12px', borderRadius: '10px', color: '#ffffff', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                      >
                        Detaljer
                      </button>
                      <button
                        type="button"
                        onClick={() => openPassportModal(ski)}
                        style={{ minHeight: '44px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', padding: '8px 12px', borderRadius: '10px', cursor: 'pointer', fontWeight: '700', fontSize: '13px', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                        title="Del skikort / Overfør ski"
                      >
                        <Link2 size={14} color="#0d9488" />
                        <span>Del</span>
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
                )}
              </>
            )}
          </div>
        )}

        {/* 3. HISTORIKK (TUR / TEST / PREPP / SLIP PER SKI) */}
        {view === "history" && (
          <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800' }}>Historikk</h2>
                <select
                  aria-label="Filtrer på ski"
                  value={historySkiFilter}
                  onChange={(e) => setHistorySkiFilter(e.target.value)}
                  style={{ minHeight: '44px', maxWidth: '100%', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', fontWeight: '700' }}
                >
                  <option value="all">Alle ski ({memberSkis.length})</option>
                  {memberSkis.map(s => (
                    <option key={s.id} value={s.id}>{s.skiNumber || '#01'} {s.brand} {s.model}</option>
                  ))}
                </select>
              </div>
              {historySkiFilter !== "all" && (() => {
                const filterSkiObj = memberSkis.find(s => s.id === historySkiFilter);
                return (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {filterSkiObj && (
                      <button
                        type="button"
                        onClick={() => setExperienceModal({ skiId: filterSkiObj.id, ski: filterSkiObj, entry: null, linkedTrip: null })}
                        style={{ minHeight: '44px', background: '#0c2941', color: '#fff', border: 'none', borderRadius: '10px', padding: '8px 14px', fontSize: '13px', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Plus size={15} color="#5eead4" />
                        <span>Legg til erfaring</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setSelectedSkiId(historySkiFilter); setView("detail"); }}
                      style={{ minHeight: '44px', background: '#f8fafc', color: '#0c2941', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '8px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Åpne skikort
                    </button>
                  </div>
                );
              })()}
              {logActionFeedback && (
                <div role="status" style={{ fontSize: '12px', fontWeight: '700', color: '#0f766e', background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '8px 10px' }}>
                  {logActionFeedback}
                </div>
              )}
            </div>

            {combinedHistoryEntries.length === 0 ? (
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
                <div style={{ marginBottom: '12px' }}>Ingen loggførte turer, prepp eller slip ennå.</div>
                {memberSkis.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setView("park")}
                    style={{ minHeight: '44px', background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#0f172a', borderRadius: '10px', padding: '8px 16px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                  >
                    Åpne Mine ski for å logge
                  </button>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {combinedHistoryEntries.map((item) => {
                  const isRawLog = item.sourceKind === "log" && item.rawEntry;
                  const protectedRow = isRawLog ? isProtectedEntry(item.rawEntry) : false;
                  const stravaRow = isRawLog ? isStravaSourceEntry(item.rawEntry) : false;
                  const expRow = isRawLog ? isExperienceEntry(item.rawEntry) : false;
                  const editableRow = isRawLog ? isEditableLogEntry(item.rawEntry) : (item.sourceKind === "grind");
                  const isConfirmingDelete = confirmDeleteLogKey === item.entryKey;

                  return (
                    <article
                      key={item.entryKey}
                      style={{ textAlign: 'left', width: '100%', boxSizing: 'border-box', background: '#ffffff', border: expRow ? '1px solid #99f6e4' : '1px solid #e2e8f0', borderRadius: '14px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '7px' }}
                    >
                      <button
                        type="button"
                        onClick={() => { setSelectedSkiId(item.skiId); setView("detail"); }}
                        style={{ textAlign: 'left', width: '100%', background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '5px' }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '12px', fontWeight: '800', color: '#0c2941' }}>{item.skiLabel}</span>
                          <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>{item.date}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', fontWeight: '800', background: expRow ? '#f0fdfa' : (item.type === 'Slip' ? '#f1f5f9' : '#e0f2fe'), color: expRow ? '#0f766e' : (item.type === 'Slip' ? '#334155' : '#0369a1'), border: expRow ? '1px solid #99f6e4' : 'none', padding: '2px 7px', borderRadius: '6px' }}>
                            {item.type}
                          </span>
                          {protectedRow && (
                            <span style={{ fontSize: '10px', fontWeight: '700', color: '#475569', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '2px 6px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <Lock size={10} />
                              <span>{stravaRow ? 'Strava-kilde' : 'System'}</span>
                            </span>
                          )}
                          <span style={{ fontSize: '13px', color: '#0c2941', fontWeight: '600', overflowWrap: 'anywhere' }}>{item.title}</span>
                        </div>
                      </button>

                      {isRawLog && expRow && (
                        <>
                          {item.rawEntry.location && (
                            <div style={{ fontSize: '11px', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <MapPin size={11} />
                              <span>{item.rawEntry.location}</span>
                            </div>
                          )}
                          <RatingBadges ski={item.ski} ratings={item.rawEntry.ratings} />
                          <ConditionChips entry={item.rawEntry} />
                          {item.rawEntry.prep && (
                            <div style={{ fontSize: '12px', color: '#475569' }}><strong>Prepp:</strong> {item.rawEntry.prep}</div>
                          )}
                        </>
                      )}

                      {!expRow && (item.airTempC !== undefined || item.snowTempC !== undefined) && (
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {item.airTempC !== undefined ? `Luft ${item.airTempC}°C` : ''}{item.airTempC !== undefined && item.snowTempC !== undefined ? ' / ' : ''}{item.snowTempC !== undefined ? `Snø ${item.snowTempC}°C` : ''}
                        </div>
                      )}

                      {isConfirmingDelete ? (
                        <InlineDeleteConfirm
                          label="Vil du slette denne loggposten?"
                          onConfirm={() => {
                            if (item.sourceKind === "grind") {
                              handleDeleteGrindEntry(item.skiId, item.grindIndex);
                              setConfirmDeleteLogKey(null);
                            } else {
                              handleDeleteLogEntry(item.skiId, item.entryId);
                            }
                          }}
                          onCancel={() => setConfirmDeleteLogKey(null)}
                        />
                      ) : (
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', paddingTop: '2px' }}>
                          {editableRow && isRawLog && (
                            <button
                              type="button"
                              onClick={() => {
                                if (expRow) {
                                  setExperienceModal({ skiId: item.skiId, ski: item.ski, entry: item.rawEntry, linkedTrip: null });
                                } else {
                                  setManualLogEditModal({ skiId: item.skiId, ski: item.ski, entry: item.rawEntry });
                                }
                              }}
                              style={{ minHeight: '40px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', borderRadius: '9px', padding: '6px 11px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                              <Pencil size={12} />
                              <span>Rediger</span>
                            </button>
                          )}
                          {editableRow && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLogKey(item.entryKey)}
                              style={{ minHeight: '40px', background: '#ffffff', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '9px', padding: '6px 11px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                              <Trash2 size={12} />
                              <span>Slett</span>
                            </button>
                          )}
                          {(stravaRow || (isRawLog && item.type === 'Skidag / Notat')) && (
                            <button
                              type="button"
                              onClick={() => setExperienceModal({
                                skiId: item.skiId,
                                ski: item.ski,
                                entry: null,
                                linkedTrip: {
                                  logId: item.rawEntry.id || item.entryId,
                                  stravaActivityId: item.rawEntry.stravaActivityId,
                                  date: item.date,
                                  title: item.title
                                }
                              })}
                              style={{ minHeight: '40px', background: '#f0fdfa', border: '1px solid #99f6e4', color: '#0f766e', borderRadius: '9px', padding: '6px 11px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                              <Plus size={12} />
                              <span>Legg til egen erfaring</span>
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 4. PROFIL (LØPERE, STRAVA, MIN SMØREBOD, HJELP, LOGG UT) */}
        {view === "profile" && (
          <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <section style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '17px', fontWeight: '800' }}>Løpere</h2>
                <button
                  type="button"
                  onClick={() => {
                    setAddMemberError("");
                    setNewMemberName("");
                    setNewMemberWeight("");
                    setNewMemberHeight("");
                    setNewMemberBirthYear("");
                    setNewMemberClub("");
                    setShowAddMember(true);
                  }}
                  style={{ minHeight: '44px', background: '#059669', border: 'none', color: '#fff', borderRadius: '12px', padding: '8px 14px', fontSize: '13px', fontWeight: '800', cursor: 'pointer' }}
                >
                  + Legg til løper
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {activeMembers.map(m => {
                  const isActive = m.id === activeMemberId;
                  const isDefault = m.isDefault === true || (!activeMembers.some(x => x.isDefault === true) && activeMembers[0]?.id === m.id);
                  const isLastActive = activeMembers.length <= 1;
                  const extras = [
                    m.heightCm ? `${m.heightCm} cm` : null,
                    m.birthYear ? `${m.birthYear}` : null,
                    m.club ? m.club : null
                  ].filter(Boolean).join(' • ');
                  return (
                    <div
                      key={m.id}
                      style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: isActive ? '#f0f9ff' : '#f8fafc', border: isActive ? '1.5px solid #0284c7' : '1px solid #e2e8f0', borderRadius: '12px', padding: '10px 12px' }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          persistActiveMember(m.id);
                          setSelectedSkiId(null);
                          setHistorySkiFilter("all");
                        }}
                        style={{ width: '100%', minHeight: '44px', textAlign: 'left', background: 'transparent', border: 'none', padding: '2px 0', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '2px' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '15px', fontWeight: '800', color: isActive ? '#0f766e' : '#0c2941', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            {isActive && <Check size={14} color="#0d9488" />}
                            {m.name} • {m.weightKg} kg
                          </span>
                          {isDefault && (
                            <span style={{ fontSize: '10px', fontWeight: '800', background: '#dcfce7', color: '#166534', padding: '2px 7px', borderRadius: '999px' }}>
                              Standard
                            </span>
                          )}
                        </div>
                        {extras && (
                          <div style={{ fontSize: '12px', color: '#64748b' }}>{extras}</div>
                        )}
                      </button>

                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setEditMemberError("");
                            setEditingMember({
                              id: m.id,
                              name: m.name || "",
                              weightKg: m.weightKg !== null && m.weightKg !== undefined ? String(m.weightKg) : "",
                              heightCm: m.heightCm !== null && m.heightCm !== undefined ? String(m.heightCm) : "",
                              birthYear: m.birthYear !== null && m.birthYear !== undefined ? String(m.birthYear) : "",
                              club: m.club || ""
                            });
                          }}
                          style={{ minHeight: '44px', background: '#ffffff', border: '1px solid #0284c7', color: '#0284c7', borderRadius: '10px', padding: '6px 12px', fontSize: '12px', fontWeight: '800', cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          Rediger løper
                        </button>
                        {!isDefault && (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultMember(m.id)}
                            style={{ minHeight: '44px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#334155', borderRadius: '10px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            Sett som standard
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isLastActive}
                          onClick={() => handleArchiveMember(m)}
                          title={isLastActive ? 'Minst én aktiv løper må beholdes' : 'Arkiver løper'}
                          style={{ minHeight: '44px', background: '#ffffff', border: '1px solid ' + (isLastActive ? '#e2e8f0' : '#fecaca'), color: isLastActive ? '#94a3b8' : '#b91c1c', borderRadius: '10px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', cursor: isLastActive ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap' }}
                        >
                          Arkiver
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {archivedMembers.length > 0 && (
                <div style={{ marginTop: '6px', paddingTop: '10px', borderTop: '1px solid #e2e8f0' }}>
                  <button
                    type="button"
                    onClick={() => setShowArchivedMembers(v => !v)}
                    style={{ minHeight: '44px', width: '100%', textAlign: 'left', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 12px', fontSize: '13px', fontWeight: '700', color: '#475569', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span>Arkiverte løpere ({archivedMembers.length})</span>
                    <span>{showArchivedMembers ? '▲' : '▼'}</span>
                  </button>
                  {showArchivedMembers && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                      {archivedMembers.map(m => {
                        const skiCountForMember = skis.filter(s => s.memberId === m.id).length;
                        return (
                          <div
                            key={m.id}
                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '12px', padding: '10px 12px' }}
                          >
                            <div>
                              <div style={{ fontSize: '14px', fontWeight: '700', color: '#475569' }}>
                                {m.name} • {m.weightKg} kg
                              </div>
                              <div style={{ fontSize: '11px', color: '#64748b' }}>
                                Arkivert • {skiCountForMember} skipar bevart
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRestoreMember(m.id)}
                              style={{ minHeight: '44px', background: '#059669', color: '#fff', border: 'none', borderRadius: '10px', padding: '6px 14px', fontSize: '12px', fontWeight: '800', cursor: 'pointer', whiteSpace: 'nowrap' }}
                            >
                              Gjenopprett
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>

            <section style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h2 style={{ margin: '0 0 4px 0', fontSize: '17px', fontWeight: '800' }}>Verktøy og konto</h2>
              <button
                type="button"
                onClick={() => openPreppFrom("profile")}
                style={{ minHeight: '48px', width: '100%', textAlign: 'left', background: '#f0fdfa', border: '1px solid #99f6e4', color: '#0c2941', padding: '12px 14px', borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <WaxIcon size={17} color="#0d9488" />
                Min smørebod
              </button>
              <button
                type="button"
                onClick={() => setShowStravaModal(true)}
                style={{ minHeight: '48px', width: '100%', textAlign: 'left', background: stravaConnected ? '#fff7ed' : '#f8fafc', border: '1px solid ' + (stravaConnected ? '#fdba74' : '#cbd5e1'), color: stravaConnected ? '#9a3412' : '#0c2941', padding: '12px 14px', borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <Activity size={17} color={stravaConnected ? '#ea580c' : '#475569'} />
                {stravaConnected ? (stravaAthlete?.firstname ? `Strava (${stravaAthlete.firstname})` : "Strava (Tilkoblet)") : "Koble Strava"}
              </button>
              <button
                type="button"
                onClick={() => setShowHelpModal(true)}
                style={{ minHeight: '48px', width: '100%', textAlign: 'left', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', padding: '12px 14px', borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <HelpCircle size={17} color="#0d9488" />
                Hjelp & Q&A
              </button>
              <button
                type="button"
                onClick={() => setShowFeedbackModal(true)}
                style={{ minHeight: '48px', width: '100%', textAlign: 'left', background: '#f0f9ff', border: '1px solid #bae6fd', color: '#0c2941', padding: '12px 14px', borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <MessageSquare size={17} color="#0284c7" />
                Gi tilbakemelding (Beta)
              </button>
              <button
                type="button"
                onClick={handleLogout}
                style={{ minHeight: '48px', width: '100%', textAlign: 'left', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '12px 14px', borderRadius: '12px', fontSize: '14px', fontWeight: '800', cursor: 'pointer', marginTop: '4px' }}
              >
                Logg ut
              </button>
            </section>

            <InviteSkierControl variant="card" />

            {isCloudMode && usage?.owner===user.id && <details style={{background:'white',border:'1px solid #dbe5ea',borderRadius:18,padding:18,color:'#102b40'}}>
              <summary style={{fontWeight:800,cursor:'pointer'}}>Statistikk · SkiPark Pro</summary>
              <p style={{fontSize:13}}>Kun for deg. Din konto er utelatt.</p>
              <div style={{background:'#e6faf5',borderRadius:12,padding:14}}><strong style={{fontSize:22}}>{usage.first} av {usage.accounts}</strong> kontoer har ski</div>
              {Object.entries({'Nye i dag':usage.today,'Nye siste 7 dager':usage.week,'Nye siste 30 dager':usage.month,'Aktive i dag':usage.dau,'Aktive siste 7 dager':usage.wau,'Tilbake innen én uke':usage.returning,'Kontoer med flere par':usage.multi,'Løpere':usage.athletes,'Skipar':usage.pairs,...usage.disc,'Turlogger':usage.trips,'Prepp':usage.prep,'Strava tilkoblet siste 7 dager':usage.strava}).map(([label,value])=><div key={label} style={{display:'flex',justifyContent:'space-between',padding:'9px 0',fontSize:14,borderBottom:'1px solid #edf1f4'}}>{label}<strong>{value??0}</strong></div>)}
              <p style={{fontSize:12}}>Aktivitet måles fra 24. desember 2026 når innloggede åpner appen. Oppdatert {usage.time}</p>
              <button type="button" onClick={()=>refreshUsage(v=>v+1)} style={{padding:10,borderRadius:10,border:0,background:'#102b40',color:'white'}}>Oppdater statistikk</button>
            </details>}
            <PWAProfileInstallCard pwa={pwa} />
          </div>
        )}

        {/* 2. DETALJVISNING */}
        {view === "detail" && activeSki && (() => {
          const activeDisc = getSkiDiscipline(activeSki);
          const isActiveXC = activeDisc === "langrenn";
          const latestAlpinePrep = isActiveXC ? null : getLatestAlpinePrep(activeSki);
          return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setView("park")}
                style={{ minHeight: '44px', background: '#fff', border: '1px solid #cbd5e1', color: '#0c2941', padding: '8px 14px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <ArrowLeft size={15} />
                <span>Mine ski</span>
              </button>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {isActiveXC && (
                  <>
                    <input
                      type="file"
                      accept="image/*"
                      ref={detailSkiselectorFileInputRef}
                      style={{ display: 'none' }}
                      onChange={handleScanSkiselectorForActiveSki}
                    />
                    <button
                      type="button"
                      onClick={() => detailSkiselectorFileInputRef.current?.click()}
                      style={{ minHeight: '44px', background: '#f0fdfa', border: '1px solid #99f6e4', color: '#0f766e', padding: '8px 12px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <Activity size={14} />
                      <span>Rapport</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startCameraScanner("detail")}
                      style={{ minHeight: '44px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', padding: '8px 12px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <Camera size={14} />
                      <span>Skann</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const nextNum = getNextSkiNumber(skis.filter(s => s.memberId === activeMemberId));
                    const draft = buildDuplicateSkiDraft(activeSki, nextNum);
                    if (!draft) return;
                    clearPendingReceiptAndPanel();
                    setSavedSkiConfirmation(null);
                    setRegisterError("");
                    setNewSkiData(draft);
                    setPurchaseDetailsOpen(Boolean(draft.season));
                    setDuplicateNotice(`Duplisert fra ${activeSki.skiNumber || ''} ${activeSki.brand} ${activeSki.model}. Kun merke, modell, årsmodell, lengde, disiplin, type og kategori er kopiert. Ingenting lagres før du trykker Lagre.`);
                    setRegisterMode("manual");
                    setView("manual");
                  }}
                  style={{ minHeight: '44px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', padding: '8px 12px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <Copy size={14} color="#0284c7" />
                  <span>Dupliser</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditError("");
                    setEditingSki({
                      ...activeSki,
                      discipline: activeDisc,
                      nickname: activeSki.nickname || "",
                      season: activeSki.season || "",
                      priorKm: activeSki.priorKm === null || activeSki.priorKm === undefined ? "" : String(activeSki.priorKm),
                      usageCondition: activeSki.usageCondition || "Ukjent",
                      purchaseDate: activeSki.purchaseDate || "",
                      purchaseStore: activeSki.purchaseStore || "",
                      purchasePrice: activeSki.purchasePrice === null || activeSki.purchasePrice === undefined ? "" : String(activeSki.purchasePrice),
                      goodOn: normalizeConditionMap(activeSki.goodOn),
                      badOn: normalizeConditionMap(activeSki.badOn)
                    });
                  }}
                  style={{ minHeight: '44px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', padding: '8px 12px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <Pencil size={14} />
                  <span>Rediger</span>
                </button>
                <button
                  type="button"
                  onClick={() => openPassportModal(activeSki)}
                  style={{ minHeight: '44px', background: '#0c2941', border: 'none', color: '#ffffff', padding: '8px 12px', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <Link2 size={14} color="#2dd4bf" />
                  <span>Del skikort</span>
                </button>
              </div>
            </div>

            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
                <span style={{ background: '#0c2941', color: '#5eead4', padding: '3px 9px', borderRadius: '7px', fontWeight: '800', fontSize: '13px' }}>
                  {activeSki.skiNumber || '#01'}
                </span>
                <span style={{ background: isActiveXC ? '#f0fdfa' : '#f1f5f9', color: isActiveXC ? '#0f766e' : '#334155', border: `1px solid ${isActiveXC ? '#99f6e4' : '#cbd5e1'}`, padding: '3px 9px', borderRadius: '7px', fontWeight: '700', fontSize: '11px' }}>
                  {getDisciplineLabel(activeDisc)}
                </span>
                {isActiveXC && activeSki.tag && (
                  <span style={{ fontSize: '12px', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', padding: '3px 8px', borderRadius: '6px', fontWeight: '700' }}>
                    {activeSki.tag}
                  </span>
                )}
              </div>
              <h2 style={{ margin: '0 0 6px 0', fontSize: '22px', fontWeight: '800', color: '#0c2941', overflowWrap: 'anywhere' }}>{activeSki.brand} {activeSki.model}</h2>
              {activeSki.nickname && (
                <div style={{ fontSize: '14px', fontWeight: '700', color: '#0f766e', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Lock size={13} />
                  <span>«{activeSki.nickname}»</span>
                  <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>(privat)</span>
                </div>
              )}

              {isActiveXC ? (
                <>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '13px', lineHeight: 1.5 }}>
                    {activeSki.type} • {activeSki.lengthCm ? `${activeSki.lengthCm} cm` : 'Lengde ikke oppgitt'} • Slip: <strong style={{ color: '#0c2941' }}>{activeSki.grind || 'Ikke oppgitt'}</strong> • {hasMeasuredData(activeSki) ? `Målt spenn (${formatRange(activeSki.weightKgMin, activeSki.weightKgMax, 'kg')})` : `Spenn ikke målt (${formatRange(activeSki.weightKgMin, activeSki.weightKgMax, 'kg')})`} • Temp: {formatRange(activeSki.tempOptimalMin, activeSki.tempOptimalMax, '°C')}
                  </p>

                  {(() => {
                    const gMap = normalizeConditionMap(activeSki.goodOn);
                    const bMap = normalizeConditionMap(activeSki.badOn);
                    const gList = CONDITION_GROUPS.flatMap(g => gMap[g.key].map(id => getConditionLabel(g.key, id)));
                    const bList = CONDITION_GROUPS.flatMap(g => bMap[g.key].map(id => getConditionLabel(g.key, id)));
                    if (gList.length === 0 && bList.length === 0) return null;
                    return (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '12px' }}>
                        {gList.map((lbl, i) => (
                          <span key={`dg-${i}`} style={{ fontSize: '11px', fontWeight: '700', background: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4', padding: '3px 8px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Check size={12} />
                            <span>Bra på: {lbl}</span>
                          </span>
                        ))}
                        {bList.map((lbl, i) => (
                          <span key={`db-${i}`} style={{ fontSize: '11px', fontWeight: '700', background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', padding: '3px 8px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <X size={12} />
                            <span>Dårlig på: {lbl}</span>
                          </span>
                        ))}
                      </div>
                    );
                  })()}
                </>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', marginTop: '12px' }}>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Kategori</div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{activeSki.alpineCategory || getDisciplineLabel(activeDisc)}</div>
                    </div>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Lengde</div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{activeSki.lengthCm ? `${activeSki.lengthCm} cm` : 'Ikke oppgitt'}</div>
                    </div>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Midtbredde</div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{activeSki.waistMm ? `${activeSki.waistMm} mm` : 'Ikke oppgitt'}</div>
                    </div>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Radius</div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{activeSki.radiusM ? `${activeSki.radiusM} m` : 'Ikke oppgitt'}</div>
                    </div>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Kant / såle</div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>
                        {activeSki.edgeAngleDeg || activeSki.baseAngleDeg ? `${activeSki.edgeAngleDeg ?? '-'}° / ${activeSki.baseAngleDeg ?? '-'}°` : 'Ikke oppgitt'}
                      </div>
                    </div>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Binding</div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{activeSki.bindingType || 'Ikke oppgitt'}</div>
                    </div>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Skidager</div>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{activeSki.skiDays ?? 0}</div>
                    </div>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
                      <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Underlag</div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{activeSki.preferredSurface || 'Ikke oppgitt'}</div>
                    </div>
                  </div>
                  <div style={{ marginTop: '10px', background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '13px' }}>
                    <span style={{ fontWeight: '700', color: '#0f766e' }}>Siste prepp</span>
                    <span style={{ fontWeight: '800', color: '#0c2941' }}>
                      {latestAlpinePrep ? `${latestAlpinePrep.type} – ${latestAlpinePrep.date || ''}${latestAlpinePrep.title ? ` (${latestAlpinePrep.title})` : ''}` : 'Ikke loggført ennå'}
                    </span>
                  </div>
                  <div style={{ marginTop: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '9px 11px', fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <Info size={14} color="#64748b" style={{ flexShrink: 0 }} />
                    <span>Ingen råd om bindingsinnstilling. Få alltid utløserverdier kontrollert hos fagverksted.</span>
                  </div>
                </>
              )}
            </div>

            {/* ERFARINGSLOGG (FREMTREDENDE PÅ SKIKORTET) */}
            {logActionFeedback && (
              <div role="status" style={{ fontSize: '13px', fontWeight: '700', color: '#0f766e', background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '12px', padding: '9px 12px' }}>
                {logActionFeedback}
              </div>
            )}
            <ExperienceLogSection
              ski={activeSki}
              onAddExperience={(linkedTrip) => setExperienceModal({ skiId: activeSki.id, ski: activeSki, entry: null, linkedTrip: linkedTrip || null })}
              onEditExperience={(entry) => setExperienceModal({ skiId: activeSki.id, ski: activeSki, entry, linkedTrip: null })}
              onDeleteExperience={(entryId) => handleDeleteLogEntry(activeSki.id, entryId)}
              confirmDeleteId={confirmDeleteLogKey}
              setConfirmDeleteId={setConfirmDeleteLogKey}
            />

            <button
              type="button"
              onClick={() => setAdvisorModal({ scope: 'selected', skiId: activeSki.id })}
              style={{
                width: '100%',
                minHeight: '46px',
                padding: '10px 14px',
                borderRadius: '14px',
                border: '1px solid #bae6fd',
                background: '#f0f9ff',
                color: '#0c2941',
                fontSize: '13px',
                fontWeight: '800',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px'
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <MessageSquare size={16} color="#0369a1" />
                <span>Skirådgiveren</span>
                <BetaBadge />
              </span>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#0369a1' }}>
                Spør om dette paret
              </span>
            </button>

            {/* NOTATER */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#0c2941', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                <FileText size={15} color="#0d9488" />
                <span>Faste notater om paret</span>
              </div>
              <p style={{ margin: 0, fontSize: '14px', color: '#334155', whiteSpace: 'pre-line', lineHeight: 1.5 }}>
                {activeSki.notes || 'Ingen spesifikke notater registrert for dette paret ennå.'}
              </p>
            </div>

            {/* PRIVATE SKIBILDER (MAKS 5, KOMPRIMERT UTEN EXIF) */}
            <SkiPhotoGallery
              ski={activeSki}
              supabase={supabase}
              user={user}
              isCloudMode={isCloudMode}
              onUpdateSki={(nextSki) => {
                const updated = skis.map(s => s.id === nextSki.id ? nextSki : s);
                persistSkis(updated);
              }}
            />

            {/* KJØP OG HISTORIKK + PRIVAT KVITTERING & SLADDET VIDERESALGSKOPI */}
            <PurchaseHistorySummary ski={activeSki} />
            <ReceiptVaultAndRedaction
              ski={activeSki}
              supabase={supabase}
              user={user}
              isCloudMode={isCloudMode}
              onUpdateSki={(nextSki) => {
                const updated = skis.map(s => s.id === nextSki.id ? nextSki : s);
                persistSkis(updated);
              }}
            />

            {isActiveXC ? (
              <>
                <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '20px' }}>
                  <h3 style={{ margin: '0 0 10px 0', fontSize: '16px', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Activity size={17} color="#0d9488" />
                    <span>Spennkurve</span>
                  </h3>
                  <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '14px' }}>
                    {hasMeasuredData(activeSki) ? (
                      <svg viewBox="0 0 800 140" style={{ width: '100%', height: '130px' }}>
                        <line x1="20" y1="110" x2="780" y2="110" stroke="#cbd5e1" strokeWidth="2.5" strokeDasharray="4" />
                        {activeSki.hbw !== null && activeSki.hbw !== undefined && activeSki.hbw !== "" && <path d="M 60 108 Q 400 24 740 108" fill="none" stroke="#0c2941" strokeWidth="3.5" />}
                        {activeSki.fbw !== null && activeSki.fbw !== undefined && activeSki.fbw !== "" && <path d="M 120 109 Q 400 82 680 109" fill="none" stroke="#0d9488" strokeWidth="3" />}
                      </svg>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '20px 12px', color: '#64748b', fontSize: '13px' }}>
                        Spenn ikke målt ennå. Last opp Skiselector-bilde eller fyll inn målinger under «Rediger».
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', paddingTop: '12px', borderTop: '1px solid #e2e8f0', fontWeight: '700', fontSize: '13px' }}>
                      <div>HBW: <strong style={{ color: '#0c2941' }}>{activeSki.hbw !== null && activeSki.hbw !== undefined && activeSki.hbw !== "" ? `${activeSki.hbw} mm` : 'Ikke målt'}</strong></div>
                      <div>FBW: <strong style={{ color: '#0c2941' }}>{activeSki.fbw !== null && activeSki.fbw !== undefined && activeSki.fbw !== "" ? `${activeSki.fbw} mm` : 'Ikke målt'}</strong></div>
                      <div>Lomme: <strong style={{ color: '#0f766e' }}>{(activeSki.pocketFrontCm !== null && activeSki.pocketFrontCm !== undefined && activeSki.pocketFrontCm !== "") || (activeSki.pocketRearCm !== null && activeSki.pocketRearCm !== undefined && activeSki.pocketRearCm !== "") ? `${activeSki.pocketFrontCm ?? '-'} / ${activeSki.pocketRearCm ?? '-'} cm` : 'Ikke målt'}</strong></div>
                    </div>
                  </div>
                </div>

                {/* SLIPHISTORIKK (DATERT) */}
                <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '18px' }}>
                  <h4 style={{ margin: '0 0 10px 0', fontSize: '15px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <GrindIcon size={17} color="#0d9488" />
                    <span>Slip per par (datert historikk)</span>
                  </h4>
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
                    <input type="date" value={grindDateInput} onChange={(e) => setGrindDateInput(e.target.value)} style={{ minHeight: '44px', padding: '9px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px' }} />
                    <input type="text" list="catalog-grinds-list" placeholder="Slipkode (f.eks. BSK 5 eller M61)" value={grindCodeInput} onChange={(e) => setGrindCodeInput(e.target.value)} style={{ flex: 1, minWidth: '150px', minHeight: '44px', padding: '9px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px' }} />
                    <datalist id="catalog-grinds-list">
                      {preppItems.filter(p => p._cat === "grinds").map(g => (
                        <option key={g.id} value={`${g.provider ? g.provider + ' ' : ''}${g.code || ''}`.trim()} />
                      ))}
                    </datalist>
                    <input type="text" placeholder="Merknad (valgfritt)" value={grindNoteInput} onChange={(e) => setGrindNoteInput(e.target.value)} style={{ flex: 1, minWidth: '140px', minHeight: '44px', padding: '9px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px' }} />
                    <button
                      type="button"
                      onClick={() => {
                        const code = grindCodeInput.trim();
                        if (!code) return;
                        const logId = makeUuid();
                        const date = grindDateInput || getOsloTodayIso();
                        const note = grindNoteInput.trim();
                        const entry = { date, code, note, logId };
                        const updated = skis.map(s => s.id === activeSki.id ? {
                          ...s,
                          grind: code,
                          grindHistory: [entry, ...(Array.isArray(s.grindHistory) ? s.grindHistory : [])],
                          maintenanceLog: [{ id: logId, date, title: `${code}${note ? ' – ' + note : ''}`, type: "Slip", source: "manual", grindCode: code, ...(note ? { grindNote: note } : {}), createdAt: new Date().toISOString() }, ...(s.maintenanceLog || [])]
                        } : s);
                        persistSkis(updated);
                        setGrindCodeInput("");
                        setGrindNoteInput("");
                      }}
                      style={{ minHeight: '44px', background: '#0c2941', color: '#fff', border: 'none', padding: '9px 14px', borderRadius: '10px', fontWeight: '700', cursor: 'pointer', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <Plus size={14} color="#2dd4bf" />
                      <span>Legg til slip</span>
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {(Array.isArray(activeSki.grindHistory) ? activeSki.grindHistory : []).length === 0 ? (
                      <div style={{ fontSize: '12px', color: '#64748b' }}>Ingen datert sliphistorikk ennå.</div>
                    ) : (activeSki.grindHistory || []).map((g, i) => (
                      <div key={g.logId || `${g.date}-${g.code}-${i}`} style={{ background: '#f8fafc', padding: '8px 12px', borderRadius: '8px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span><strong>{g.code}</strong>{g.note ? ` – ${g.note}` : ''}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ color: '#64748b', flexShrink: 0 }}>{g.date}</span>
                            <button
                              type="button"
                              aria-label="Slett slip"
                              onClick={() => setConfirmDeleteGrindIdx(i)}
                              style={{ minHeight: '36px', minWidth: '36px', background: '#fff', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                        {confirmDeleteGrindIdx === i && (
                          <InlineDeleteConfirm
                            label="Slett denne slipposten (og koblet loggpost)?"
                            onConfirm={() => handleDeleteGrindEntry(activeSki.id, i)}
                            onCancel={() => setConfirmDeleteGrindIdx(null)}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* PREPP & TEKNISK LOGG */}
                <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '18px' }}>
                  <h4 style={{ margin: '0 0 10px 0', fontSize: '15px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Wrench size={16} color="#0d9488" />
                    <span>Glider/feste, håndstruktur & turlogg</span>
                  </h4>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
                    {["Glider / Feste", "Håndstruktur"].map(t => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setLogEntryType(t)}
                        style={{ minHeight: '40px', background: logEntryType === t ? '#0c2941' : '#f1f5f9', color: logEntryType === t ? '#fff' : '#334155', border: 'none', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      list="catalog-prepp-log-list"
                      placeholder={logEntryType === "Håndstruktur" ? "F.eks. Swix T401 1mm rett" : "F.eks. Swix VP45 + Marathon"}
                      value={logEntryText}
                      onChange={(e) => { setLogEntryText(e.target.value); setLogPreppSearch(e.target.value); }}
                      style={{ flex: 1, minWidth: '180px', minHeight: '44px', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                    />
                    <datalist id="catalog-prepp-log-list">
                      {preppItems
                        .filter(p => logEntryType === "Håndstruktur" ? p._cat === "structures" : (p._cat === "gliders" || p._cat === "gripWaxes" || p._cat === "klisters" || p._cat === "gripTapes"))
                        .slice(0, 80)
                        .map(p => (
                          <option key={p.id} value={`${p.brand ? p.brand + ' ' : ''}${p.name || ''}`.trim()} />
                        ))}
                    </datalist>
                    <input type="text" inputMode="decimal" placeholder="Luft °C" value={logAirTemp} onChange={(e) => setLogAirTemp(e.target.value)} style={{ width: '78px', minHeight: '44px', padding: '9px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '12px' }} />
                    <input type="text" inputMode="decimal" placeholder="Snø °C" value={logSnowTemp} onChange={(e) => setLogSnowTemp(e.target.value)} style={{ width: '78px', minHeight: '44px', padding: '9px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '12px' }} />
                    <button
                      type="button"
                      onClick={() => {
                        if (!logEntryText.trim()) return;
                        const air = parseOptionalNumber(logAirTemp);
                        const snow = parseOptionalNumber(logSnowTemp);
                        const newEntry = {
                          id: makeUuid(),
                          date: getOsloTodayIso(),
                          title: logEntryText.trim(),
                          type: logEntryType === "Håndstruktur" ? "Håndstruktur" : "Glider / Feste",
                          source: "manual",
                          createdAt: new Date().toISOString(),
                          ...(air !== null && !Number.isNaN(air) ? { airTempC: air } : {}),
                          ...(snow !== null && !Number.isNaN(snow) ? { snowTempC: snow } : {})
                        };
                        const updated = skis.map(s => s.id === activeSki.id ? {
                          ...s,
                          maintenanceLog: [newEntry, ...(s.maintenanceLog || [])]
                        } : s);
                        persistSkis(updated);
                        setLogEntryText("");
                        setLogAirTemp("");
                        setLogSnowTemp("");
                        setLogPreppSearch("");
                      }}
                      style={{ minHeight: '44px', background: '#0c2941', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '10px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <Plus size={14} color="#2dd4bf" />
                      <span>Logg</span>
                    </button>
                  </div>
                  {logPreppSearch.trim().length >= 2 && (() => {
                    const matched = preppItems.find(p => `${p.brand || ''} ${p.name || ''}`.toLowerCase().trim() === logPreppSearch.toLowerCase().trim());
                    if (!matched) return null;
                    return (
                      <div style={{ fontSize: '11px', color: '#475569', marginBottom: '10px' }}>
                        Kataloginfo: {formatPreppTempBadge(matched)}
                      </div>
                    );
                  })()}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {decorateLogEntriesWithIds(activeSki).filter(l => !l._isExperience).length === 0 ? (
                      <div style={{ fontSize: '12px', color: '#64748b' }}>Ingen prepp- eller turposter ennå. Erfaringer vises i Erfaringslogg over.</div>
                    ) : decorateLogEntriesWithIds(activeSki).filter(l => !l._isExperience).map((l) => {
                      const delKey = `detail:${l._entryId}`;
                      return (
                        <div key={l._entryId} style={{ background: '#f8fafc', padding: '9px 12px', borderRadius: '10px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', overflowWrap: 'anywhere' }}>
                              {l.type && <span style={{ fontSize: '10px', fontWeight: '700', background: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4', padding: '2px 6px', borderRadius: '5px' }}>{l.type}</span>}
                              {l._isProtected && (
                                <span style={{ fontSize: '10px', fontWeight: '700', background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', padding: '2px 6px', borderRadius: '5px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  <Lock size={10} />
                                  <span>{l._isStrava ? 'Strava-kilde' : 'System'}</span>
                                </span>
                              )}
                              <span style={{ fontWeight: '600', color: '#0c2941' }}>{l.title}</span>
                              {(l.airTempC !== undefined || l.snowTempC !== undefined) && (
                                <span style={{ fontSize: '11px', color: '#64748b' }}>
                                  {l.airTempC !== undefined ? `Luft ${l.airTempC}°C` : ''}{l.airTempC !== undefined && l.snowTempC !== undefined ? ' / ' : ''}{l.snowTempC !== undefined ? `Snø ${l.snowTempC}°C` : ''}
                                </span>
                              )}
                            </span>
                            <span style={{ color: '#64748b', flexShrink: 0, fontSize: '12px' }}>{l.date}</span>
                          </div>
                          {confirmDeleteLogKey === delKey ? (
                            <InlineDeleteConfirm
                              label="Vil du slette denne loggposten?"
                              onConfirm={() => handleDeleteLogEntry(activeSki.id, l._entryId)}
                              onCancel={() => setConfirmDeleteLogKey(null)}
                            />
                          ) : (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              {l._isEditable && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setManualLogEditModal({ skiId: activeSki.id, ski: activeSki, entry: l })}
                                    style={{ minHeight: '36px', background: '#fff', border: '1px solid #cbd5e1', color: '#0c2941', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                  >
                                    <Pencil size={12} />
                                    <span>Rediger</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteLogKey(delKey)}
                                    style={{ minHeight: '36px', background: '#fff', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                  >
                                    <Trash2 size={12} />
                                    <span>Slett</span>
                                  </button>
                                </>
                              )}
                              {l._isStrava && (
                                <button
                                  type="button"
                                  onClick={() => setExperienceModal({
                                    skiId: activeSki.id,
                                    ski: activeSki,
                                    entry: null,
                                    linkedTrip: {
                                      logId: l.id || l._entryId,
                                      stravaActivityId: l.stravaActivityId,
                                      date: l.date,
                                      title: l.title
                                    }
                                  })}
                                  style={{ minHeight: '36px', background: '#f0fdfa', border: '1px solid #99f6e4', color: '#0f766e', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                >
                                  <Plus size={12} />
                                  <span>Legg til egen erfaring</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              /* ALPINT / TOPPTUR: DATERT LOGG FOR KANTARBEID, SLIP, GLIDING OG SKIDAG */
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '18px' }}>
                <h4 style={{ margin: '0 0 10px 0', fontSize: '15px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Wrench size={16} color="#0d9488" />
                  <span>Kantarbeid, slip, gliding & skidag</span>
                </h4>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
                  {ALPINE_LOG_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setAlpineLogType(t)}
                      style={{
                        minHeight: '40px',
                        background: alpineLogType === t ? '#0c2941' : '#f1f5f9',
                        color: alpineLogType === t ? '#fff' : '#334155',
                        border: 'none',
                        borderRadius: '10px',
                        padding: '8px 12px',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
                  <input
                    type="date"
                    value={alpineLogDate}
                    onChange={(e) => setAlpineLogDate(e.target.value)}
                    style={{ minHeight: '44px', padding: '9px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  />
                  <input
                    type="text"
                    placeholder={alpineLogType === 'Kantarbeid' ? 'F.eks. Fil 88° + diamant' : alpineLogType === 'Slip' ? 'F.eks. Plan- og strukturslip' : alpineLogType === 'Gliding' ? 'F.eks. Universalvoks varmet inn' : 'F.eks. Hard løype, godt kantgrep'}
                    value={alpineLogNote}
                    onChange={(e) => setAlpineLogNote(e.target.value)}
                    style={{ flex: 1, minWidth: '170px', minHeight: '44px', padding: '10px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const entryDate = alpineLogDate || getOsloTodayIso();
                      const title = alpineLogNote.trim() || alpineLogType;
                      const newEntry = { id: makeUuid(), date: entryDate, title, type: alpineLogType, source: "manual", createdAt: new Date().toISOString() };
                      const isSkiDay = alpineLogType === 'Skidag / Notat';
                      const updated = skis.map(s => s.id === activeSki.id ? {
                        ...s,
                        skiDays: isSkiDay ? (Number(s.skiDays) || 0) + 1 : (Number(s.skiDays) || 0),
                        maintenanceLog: [newEntry, ...(s.maintenanceLog || [])]
                      } : s);
                      persistSkis(updated);
                      setAlpineLogNote("");
                    }}
                    style={{ minHeight: '44px', background: '#0c2941', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '10px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Plus size={14} color="#2dd4bf" />
                    <span>Logg</span>
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {decorateLogEntriesWithIds(activeSki).filter(l => !l._isExperience).length === 0 ? (
                    <div style={{ fontSize: '12px', color: '#64748b' }}>Ingen kantarbeid, slip eller gliding loggført ennå.</div>
                  ) : decorateLogEntriesWithIds(activeSki).filter(l => !l._isExperience).map((l) => {
                    const delKey = `detail:${l._entryId}`;
                    return (
                      <div key={l._entryId} style={{ background: '#f8fafc', padding: '9px 12px', borderRadius: '10px', fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', overflowWrap: 'anywhere' }}>
                            {l.type && <span style={{ fontSize: '10px', fontWeight: '700', background: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4', padding: '2px 6px', borderRadius: '5px' }}>{l.type}</span>}
                            {l._isProtected && (
                              <span style={{ fontSize: '10px', fontWeight: '700', background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', padding: '2px 6px', borderRadius: '5px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <Lock size={10} />
                                <span>{l._isStrava ? 'Strava-kilde' : 'System'}</span>
                              </span>
                            )}
                            <span style={{ fontWeight: '600', color: '#0c2941' }}>{l.title}</span>
                          </span>
                          <span style={{ color: '#64748b', flexShrink: 0, fontSize: '12px' }}>{l.date}</span>
                        </div>
                        {confirmDeleteLogKey === delKey ? (
                          <InlineDeleteConfirm
                            label="Vil du slette denne loggposten?"
                            onConfirm={() => handleDeleteLogEntry(activeSki.id, l._entryId)}
                            onCancel={() => setConfirmDeleteLogKey(null)}
                          />
                        ) : (
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {l._isEditable && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setManualLogEditModal({ skiId: activeSki.id, ski: activeSki, entry: l })}
                                  style={{ minHeight: '36px', background: '#fff', border: '1px solid #cbd5e1', color: '#0c2941', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                >
                                  <Pencil size={12} />
                                  <span>Rediger</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteLogKey(delKey)}
                                  style={{ minHeight: '36px', background: '#fff', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                >
                                  <Trash2 size={12} />
                                  <span>Slett</span>
                                </button>
                              </>
                            )}
                            {(l._isStrava || l.type === 'Skidag / Notat') && (
                              <button
                                type="button"
                                onClick={() => setExperienceModal({
                                  skiId: activeSki.id,
                                  ski: activeSki,
                                  entry: null,
                                  linkedTrip: {
                                    logId: l.id || l._entryId,
                                    stravaActivityId: l.stravaActivityId,
                                    date: l.date,
                                    title: l.title
                                  }
                                })}
                                style={{ minHeight: '36px', background: '#f0fdfa', border: '1px solid #99f6e4', color: '#0f766e', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              >
                                <Plus size={12} />
                                <span>Legg til egen erfaring</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          );
        })()}

        {/* 3. REGISTRER SKI (FORENKLET FOR MOBIL) */}
        {view === "manual" && (() => {
          const regDisc = getSkiDiscipline(newSkiData);
          const isRegXC = regDisc === "langrenn";
          return (
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '16px', maxWidth: '680px', margin: '12px auto 0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '19px', margin: 0, fontWeight: '800', color: '#0c2941' }}>Registrer skipar</h2>
              <button
                type="button"
                onClick={() => {
                  clearPendingReceiptAndPanel();
                  clearPendingSkiPhotoAndPanel();
                  setPurchaseDetailsOpen(false);
                  setSavedSkiConfirmation(null);
                  setDuplicateNotice("");
                  setView("park");
                }}
                style={{ minHeight: '44px', background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#334155', borderRadius: '10px', padding: '8px 12px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
              >
                Avbryt
              </button>
            </div>

            {/* DISIPLINVELGER: LANGRENN (STANDARD), ALPINT, TOPPTUR */}
            <div role="radiogroup" aria-label="Velg skidisiplin" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '4px', background: '#f1f5f9', padding: '4px', borderRadius: '12px', marginBottom: '10px' }}>
              {DISCIPLINES.map((d) => {
                const active = regDisc === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setSavedSkiConfirmation(null);
                      setRegisterError("");
                      setNewSkiData((prev) => ({
                        ...createEmptyNewSkiData(d.id),
                        brand: prev.brand || "",
                        model: prev.model || "",
                        skiNumber: prev.skiNumber || "",
                        purchaseDate: prev.purchaseDate || "",
                        purchaseStore: prev.purchaseStore || "",
                        purchasePrice: prev.purchasePrice ?? "",
                        season: prev.season || ""
                      }));
                      if (d.id !== "langrenn") {
                        setRegisterMode("manual");
                      } else {
                        setRegisterMode("search");
                      }
                    }}
                    style={{
                      minHeight: '44px',
                      background: active ? '#0c2941' : 'transparent',
                      color: active ? '#ffffff' : '#475569',
                      border: 'none',
                      borderRadius: '9px',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>

            {/* TYDELIG FØRSTE-SKJERMS INNGANG: TA BILDE AV SKIENE (BETA) + SKANN KVITTERING (ALLE DISIPLINER) */}
            {!showReceiptRegister && !showSkiPhotoRegister && (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setSavedSkiConfirmation(null);
                    setRegisterError("");
                    setShowReceiptRegister(false);
                    setShowSkiPhotoRegister(true);
                  }}
                  style={{
                    minHeight: '46px',
                    flex: '1 1 200px',
                    background: '#f0f9ff',
                    color: '#0c2941',
                    border: '1.5px solid #0284c7',
                    borderRadius: '12px',
                    padding: '10px 12px',
                    fontSize: '14px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px'
                  }}
                >
                  <Camera size={17} color="#0284c7" />
                  <span>{pendingSkiPhoto ? 'Skibilde valgt – åpne' : 'Ta bilde av skiene'}</span>
                  <BetaBadge />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavedSkiConfirmation(null);
                    setRegisterError("");
                    setShowSkiPhotoRegister(false);
                    setShowReceiptRegister(true);
                  }}
                  style={{
                    minHeight: '46px',
                    flex: '1 1 180px',
                    background: '#f0fdfa',
                    color: '#0c2941',
                    border: '1.5px solid #0d9488',
                    borderRadius: '12px',
                    padding: '10px 12px',
                    fontSize: '14px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px'
                  }}
                >
                  <FileText size={17} color="#0d9488" />
                  <span>{pendingReceipt ? 'Kvittering valgt – åpne' : 'Skann kvittering'}</span>
                </button>
                {!isRegXC && (
                  <button
                    type="button"
                    onClick={() => {
                      setRegisterMode("manual");
                      setTimeout(() => registerBrandInputRef.current?.focus(), 0);
                    }}
                    style={{ minHeight: '46px', background: '#ffffff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '10px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Manuelt
                  </button>
                )}
              </div>
            )}

            {showSkiPhotoRegister && (
              <SkiPhotoRegisterPanel
                isCloudMode={isCloudMode}
                supabase={supabase}
                user={user}
                currentDiscipline={regDisc}
                pendingSkiPhoto={pendingSkiPhoto}
                onPendingSkiPhotoChange={setPendingSkiPhotoSafe}
                ensureSkisCatalogLoaded={ensureSkisCatalogLoaded}
                onApplyFields={(chosen, meta) => {
                  const targetDisc = chosen.discipline || regDisc;
                  setNewSkiData((prev) => {
                    const base = targetDisc !== regDisc
                      ? { ...createEmptyNewSkiData(targetDisc), skiNumber: prev.skiNumber || "", nickname: prev.nickname || "" }
                      : { ...prev };
                    if (chosen.brand !== undefined && chosen.brand !== "") base.brand = chosen.brand;
                    if (chosen.model !== undefined && chosen.model !== "") base.model = chosen.model;
                    if (chosen.discipline) base.discipline = chosen.discipline;
                    if (targetDisc === "langrenn" && chosen.type) base.type = chosen.type;
                    if (targetDisc === "langrenn" && chosen.grind !== undefined && chosen.grind !== "") base.grind = chosen.grind;
                    if (targetDisc !== "langrenn" && chosen.alpineCategory) base.alpineCategory = chosen.alpineCategory;
                    if (chosen.lengthCm !== undefined && chosen.lengthCm !== "") base.lengthCm = chosen.lengthCm;
                    if (chosen.season !== undefined && chosen.season !== "") base.season = chosen.season;
                    if (chosen.catalogId !== undefined) base.catalogId = chosen.catalogId;
                    if (chosen.catalogSku !== undefined) base.catalogSku = chosen.catalogSku;
                    if (chosen.catalogBarcode !== undefined) base.catalogBarcode = chosen.catalogBarcode;
                    return base;
                  });
                  if (chosen.season) setPurchaseDetailsOpen(true);
                  if (!meta?.keepPhoto) setPendingSkiPhotoSafe(null);
                  setShowSkiPhotoRegister(false);
                  setRegisterMode("manual");
                  setRegisterError("");
                  setTimeout(() => registerBrandInputRef.current?.focus(), 0);
                }}
                onUsePhotoOnly={(keepPhoto) => {
                  if (!keepPhoto) setPendingSkiPhotoSafe(null);
                  setShowSkiPhotoRegister(false);
                  setRegisterMode("manual");
                  setRegisterError("");
                  setTimeout(() => registerBrandInputRef.current?.focus(), 0);
                }}
                onCancel={() => {
                  clearPendingSkiPhotoAndPanel();
                  setRegisterMode(isRegXC ? "search" : "manual");
                }}
              />
            )}

            {showReceiptRegister && (
              <ReceiptRegisterPanel
                isCloudMode={isCloudMode}
                supabase={supabase}
                user={user}
                currentDiscipline={regDisc}
                pendingReceipt={pendingReceipt}
                onPendingReceiptChange={setPendingReceiptSafe}
                onApplyFields={(chosen) => {
                  const targetDisc = chosen.discipline || regDisc;
                  const hasPurchasePatch = Boolean(
                    chosen.purchaseDate || chosen.purchaseStore || chosen.purchasePrice || chosen.season
                  );
                  setNewSkiData((prev) => {
                    const base = targetDisc !== regDisc
                      ? { ...createEmptyNewSkiData(targetDisc), skiNumber: prev.skiNumber || "" }
                      : { ...prev };
                    if (chosen.brand !== undefined && chosen.brand !== "") base.brand = chosen.brand;
                    if (chosen.model !== undefined && chosen.model !== "") base.model = chosen.model;
                    if (chosen.discipline) base.discipline = chosen.discipline;
                    if (targetDisc === "langrenn" && chosen.type) base.type = chosen.type;
                    if (chosen.lengthCm !== undefined && chosen.lengthCm !== "") base.lengthCm = chosen.lengthCm;
                    if (chosen.purchaseDate !== undefined && chosen.purchaseDate !== "") base.purchaseDate = chosen.purchaseDate;
                    if (chosen.purchaseStore !== undefined && chosen.purchaseStore !== "") base.purchaseStore = chosen.purchaseStore;
                    if (chosen.purchasePrice !== undefined && chosen.purchasePrice !== "") base.purchasePrice = chosen.purchasePrice;
                    if (chosen.season !== undefined && chosen.season !== "") base.season = chosen.season;
                    return base;
                  });
                  if (hasPurchasePatch) setPurchaseDetailsOpen(true);
                  setRegisterMode("manual");
                  setShowReceiptRegister(false);
                  setRegisterError("");
                  setTimeout(() => registerBrandInputRef.current?.focus(), 0);
                }}
                onCancel={() => {
                  clearPendingReceiptAndPanel();
                  setRegisterMode("manual");
                }}
              />
            )}

            {/* BEKREFTELSE ETTER LAGRING + STATUS FOR KVITTERING OG HOVEDBILDE */}
            {savedSkiConfirmation && (
              <div style={{ background: (receiptUploadStatus === "error" || skiPhotoUploadStatus === "error") ? '#fffbeb' : '#f0fdfa', border: `1px solid ${(receiptUploadStatus === "error" || skiPhotoUploadStatus === "error") ? '#fcd34d' : '#5eead4'}`, borderRadius: '14px', padding: '14px', marginBottom: '14px' }}>
                <div style={{ fontWeight: '800', color: '#0c2941', fontSize: '14px', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Check size={16} color="#0d9488" />
                  <span>Lagret: {savedSkiConfirmation.skiNumber} {savedSkiConfirmation.brand} {savedSkiConfirmation.model}</span>
                </div>

                {receiptUploadStatus === "uploading" && (
                  <div style={{ fontSize: '12px', color: '#0f766e', fontWeight: '700', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <RefreshCw size={14} />
                    <span>Lagrer kvittering privat på det nye skiparet...</span>
                  </div>
                )}

                {receiptUploadStatus === "attached" && (
                  <div style={{ fontSize: '12px', color: '#0f766e', fontWeight: '700', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Lock size={14} />
                    <span>Originalkvittering er knyttet privat til skiparet.</span>
                  </div>
                )}

                {receiptUploadStatus === "error" && receiptRetryState && (
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 12px', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '12px', color: '#991b1b', fontWeight: '700', display: 'flex', alignItems: 'flex-start', gap: '6px', lineHeight: 1.4 }}>
                      <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                      <span>
                        Skiparet er lagret uten duplikat, men kvitteringen ble ikke festet: {receiptRetryState.error}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={receiptRetryState.busy}
                        onClick={handleRetryPendingReceiptUpload}
                        style={{ minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '8px 12px', borderRadius: '9px', fontSize: '12px', fontWeight: '700', cursor: receiptRetryState.busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <RefreshCw size={14} color="#2dd4bf" />
                        <span>{receiptRetryState.busy ? 'Prøver på nytt...' : 'Prøv å laste opp kvittering på nytt'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={receiptRetryState.busy}
                        onClick={clearReceiptRetryState}
                        style={{ minHeight: '44px', background: '#ffffff', color: '#475569', border: '1px solid #cbd5e1', padding: '8px 12px', borderRadius: '9px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      >
                        Fjern vedlegg
                      </button>
                    </div>
                  </div>
                )}

                {skiPhotoUploadStatus === "uploading" && (
                  <div style={{ fontSize: '12px', color: '#0369a1', fontWeight: '700', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <RefreshCw size={14} />
                    <span>Lagrer privat hovedbilde på det nye skiparet...</span>
                  </div>
                )}

                {skiPhotoUploadStatus === "attached" && (
                  <div style={{ fontSize: '12px', color: '#0f766e', fontWeight: '700', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Lock size={14} />
                    <span>Bildet er lagret som privat hovedbilde (uten EXIF).</span>
                  </div>
                )}

                {skiPhotoUploadStatus === "error" && skiPhotoRetryState && (
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 12px', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ fontSize: '12px', color: '#991b1b', fontWeight: '700', display: 'flex', alignItems: 'flex-start', gap: '6px', lineHeight: 1.4 }}>
                      <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                      <span>
                        Skiparet er lagret uten duplikat, men hovedbildet ble ikke festet: {skiPhotoRetryState.error}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={skiPhotoRetryState.busy}
                        onClick={handleRetryPendingSkiPhotoUpload}
                        style={{ minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '8px 12px', borderRadius: '9px', fontSize: '12px', fontWeight: '700', cursor: skiPhotoRetryState.busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <RefreshCw size={14} color="#2dd4bf" />
                        <span>{skiPhotoRetryState.busy ? 'Prøver på nytt...' : 'Prøv å laste opp bilde på nytt'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={skiPhotoRetryState.busy}
                        onClick={clearSkiPhotoRetryState}
                        style={{ minHeight: '44px', background: '#ffffff', color: '#475569', border: '1px solid #cbd5e1', padding: '8px 12px', borderRadius: '9px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                      >
                        Fjern bilde
                      </button>
                    </div>
                  </div>
                )}

                <div style={{ fontSize: '12px', color: '#475569', marginBottom: '10px' }}>
                  Skjemaet er nullstilt og klart til neste par.
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setSavedSkiConfirmation(null);
                      setReceiptUploadStatus("");
                      setSkiPhotoUploadStatus("");
                      setRegisterError("");
                      setRegisterMode(isRegXC ? "search" : "manual");
                    }}
                    style={{ minHeight: '44px', background: '#0c2941', color: '#fff', border: 'none', padding: '9px 14px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Plus size={14} color="#2dd4bf" />
                    <span>Legg til neste</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSkiId(savedSkiConfirmation.id);
                      setSavedSkiConfirmation(null);
                      setReceiptUploadStatus("");
                      setSkiPhotoUploadStatus("");
                      setView("detail");
                    }}
                    style={{ minHeight: '44px', background: '#ffffff', color: '#0c2941', border: '1px solid #cbd5e1', padding: '9px 14px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                  >
                    Se skikort
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSavedSkiConfirmation(null); setReceiptUploadStatus(""); setSkiPhotoUploadStatus(""); setView("park"); }}
                    style={{ minHeight: '44px', background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', padding: '9px 14px', borderRadius: '10px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                  >
                    Mine ski
                  </button>
                </div>
              </div>
            )}

            {isRegXC && (
              <>
                <input
                  type="file"
                  accept="image/*"
                  ref={skiselectorFileInputRef}
                  style={{ display: 'none' }}
                  onChange={handleScanSkiselectorForNewSki}
                />

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '4px', background: '#f8fafc', border: '1px solid #e2e8f0', padding: '4px', borderRadius: '12px', marginBottom: '14px' }}>
                  <button
                    type="button"
                    onClick={() => setRegisterMode("search")}
                    style={{ minHeight: '44px', background: registerMode === "search" ? '#ffffff' : 'transparent', color: registerMode === "search" ? '#0c2941' : '#64748b', border: registerMode === "search" ? '1px solid #cbd5e1' : 'none', padding: '6px 4px', borderRadius: '9px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    Søk
                  </button>
                  <button
                    type="button"
                    onClick={() => startCameraScanner("new")}
                    style={{ minHeight: '44px', background: 'transparent', color: '#334155', border: 'none', padding: '6px 4px', borderRadius: '9px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    Skann
                  </button>
                  <button
                    type="button"
                    onClick={() => skiselectorFileInputRef.current?.click()}
                    style={{ minHeight: '44px', background: 'transparent', color: '#334155', border: 'none', padding: '6px 4px', borderRadius: '9px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    Rapport
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRegisterMode("manual");
                      setTimeout(() => registerBrandInputRef.current?.focus(), 0);
                    }}
                    style={{ minHeight: '44px', background: registerMode === "manual" ? '#ffffff' : 'transparent', color: registerMode === "manual" ? '#0c2941' : '#64748b', border: registerMode === "manual" ? '1px solid #cbd5e1' : 'none', padding: '6px 4px', borderRadius: '9px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    Manuelt
                  </button>
                </div>

                {registerMode === "search" && (
                  <SkiCatalogPicker
                    catalog={skisCatalog}
                    loading={skisCatalogLoading}
                    error={skisCatalogError}
                    onConfirmVariant={handleConfirmCatalogVariant}
                    onSwitchToManual={() => {
                      setRegisterMode("manual");
                      setTimeout(() => registerBrandInputRef.current?.focus(), 0);
                    }}
                  />
                )}
              </>
            )}

            {(!isRegXC || registerMode === "manual") && (
            <form onSubmit={(e) => {
              e.preventDefault();
              setRegisterError("");

              const validationError = isRegXC
                ? validateSkiInput(newSkiData, skis, activeMemberId)
                : validateAlpineOrTouringInput(newSkiData, skis, activeMemberId);
              if (validationError) {
                setRegisterError(validationError);
                return;
              }

              const purchaseError = validatePurchaseFields(newSkiData);
              if (purchaseError) {
                setRegisterError(purchaseError);
                return;
              }

              const nickError = validateNickname(newSkiData.nickname);
              if (nickError) {
                setRegisterError(nickError);
                return;
              }

              const purchaseNorm = normalizePurchaseFields(newSkiData);
              const cleanNickname = normalizeNickname(newSkiData.nickname);
              const rawNum = normalizeHashToken(newSkiData.skiNumber);
              const nextNum = getNextSkiNumber(skis.filter(s => s.memberId === activeMemberId));
              setDuplicateNotice("");

              if (isRegXC) {
                const rawTag = normalizeHashToken(newSkiData.tag);
                handleAddSki({
                  id: makeUuid(),
                  isDemo: false,
                  memberId: activeMemberId,
                  discipline: "langrenn",
                  skiNumber: rawNum || nextNum,
                  nickname: cleanNickname,
                  tag: rawTag,
                  brand: String(newSkiData.brand || "").trim(),
                  model: String(newSkiData.model || "").trim(),
                  type: newSkiData.type || "Klassisk",
                  camberType: String(newSkiData.camberType || "").trim(),
                  lengthCm: parseOptionalNumber(newSkiData.lengthCm),
                  weightKgMin: parseOptionalNumber(newSkiData.weightKgMin),
                  weightKgMax: parseOptionalNumber(newSkiData.weightKgMax),
                  tempOptimalMin: parseOptionalNumber(newSkiData.tempOptimalMin),
                  tempOptimalMax: parseOptionalNumber(newSkiData.tempOptimalMax),
                  bindingShift: "",
                  grind: String(newSkiData.grind || "").trim(),
                  grindHistory: [],
                  catalogId: newSkiData.catalogId || null,
                  catalogSku: newSkiData.catalogSku || null,
                  catalogBarcode: newSkiData.catalogBarcode || null,
                  hbw: parseOptionalNumber(newSkiData.hbw),
                  fbw: parseOptionalNumber(newSkiData.fbw),
                  pocketFrontCm: parseOptionalNumber(newSkiData.pocketFrontCm),
                  pocketRearCm: parseOptionalNumber(newSkiData.pocketRearCm),
                  goodOn: normalizeConditionMap(newSkiData.goodOn),
                  badOn: normalizeConditionMap(newSkiData.badOn),
                  ...purchaseNorm,
                  photos: [],
                  primaryPhotoId: null,
                  stravaKm: 0,
                  notes: String(newSkiData.notes || "").trim(),
                  maintenanceLog: []
                }, { stayOnRegister: true });
              } else {
                const cat = String(newSkiData.alpineCategory || (regDisc === "topptur" ? "Topptur" : "")).trim();
                handleAddSki({
                  id: makeUuid(),
                  isDemo: false,
                  memberId: activeMemberId,
                  discipline: regDisc,
                  skiNumber: rawNum || nextNum,
                  nickname: cleanNickname,
                  tag: "",
                  brand: String(newSkiData.brand || "").trim(),
                  model: String(newSkiData.model || "").trim(),
                  type: cat || (regDisc === "topptur" ? "Topptur" : "Alpint"),
                  alpineCategory: cat,
                  lengthCm: parseNumOrNull(newSkiData.lengthCm),
                  waistMm: parseNumOrNull(newSkiData.waistMm),
                  radiusM: parseNumOrNull(newSkiData.radiusM),
                  bindingType: String(newSkiData.bindingType || "").trim(),
                  edgeAngleDeg: parseNumOrNull(newSkiData.edgeAngleDeg),
                  baseAngleDeg: parseNumOrNull(newSkiData.baseAngleDeg),
                  skiDays: parseNumOrNull(newSkiData.skiDays) ?? 0,
                  preferredSurface: String(newSkiData.preferredSurface || "").trim(),
                  ...purchaseNorm,
                  photos: [],
                  primaryPhotoId: null,
                  grindHistory: [],
                  stravaKm: 0,
                  notes: String(newSkiData.notes || "").trim(),
                  maintenanceLog: []
                }, { stayOnRegister: true });
              }
            }} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

              {duplicateNotice && (
                <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', color: '#0c2941', padding: '10px 12px', borderRadius: '10px', fontSize: '12px', fontWeight: '600', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', lineHeight: 1.4 }}>
                  <span>{duplicateNotice}</span>
                  <button
                    type="button"
                    onClick={() => setDuplicateNotice("")}
                    aria-label="Lukk melding"
                    style={{ background: 'none', border: 'none', color: '#475569', cursor: 'pointer', padding: '2px', flexShrink: 0 }}
                  >
                    <X size={15} />
                  </button>
                </div>
              )}

              {registerError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 12px', borderRadius: '10px', fontSize: '13px', fontWeight: '700' }}>
                  {registerError}
                </div>
              )}

              {pendingSkiPhoto && pendingSkiPhoto.useAsPrimary && (
                <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', color: '#0c2941', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: '700', minWidth: 0 }}>
                    <Lock size={14} color="#0284c7" style={{ flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      Hovedbilde klar ({pendingSkiPhoto.fileName}) – lagres privat uten EXIF ved lagring
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => { setShowReceiptRegister(false); setShowSkiPhotoRegister(true); }}
                      style={{ minHeight: '44px', background: '#ffffff', color: '#0c2941', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Åpne
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingSkiPhotoSafe(null)}
                      style={{ minHeight: '44px', background: '#ffffff', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Fjern
                    </button>
                  </div>
                </div>
              )}

              {pendingReceipt && (
                <div style={{ background: '#f0fdfa', border: '1px solid #5eead4', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', color: '#0c2941', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: '700', minWidth: 0 }}>
                    <Lock size={14} color="#0d9488" style={{ flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      Kvittering klar ({pendingReceipt.fileName}) – lastes opp privat ved lagring
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => { setShowSkiPhotoRegister(false); setShowReceiptRegister(true); }}
                      style={{ minHeight: '44px', background: '#ffffff', color: '#0c2941', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Åpne
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingReceiptSafe(null)}
                      style={{ minHeight: '44px', background: '#ffffff', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '4px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                    >
                      Fjern
                    </button>
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '4px' }}>Merke *</label>
                  <input
                    ref={registerBrandInputRef}
                    value={newSkiData.brand}
                    onChange={(e) => { setNewSkiData({ ...newSkiData, brand: e.target.value }); if (registerError) setRegisterError(""); }}
                    required
                    placeholder={isRegXC ? "F.eks. Fischer" : "F.eks. Atomic"}
                    style={{ width: '100%', minHeight: '44px', border: '1px solid #cbd5e1', padding: '10px 11px', borderRadius: '10px', boxSizing: 'border-box', fontSize: '14px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '4px' }}>Modell *</label>
                  <input
                    value={newSkiData.model}
                    onChange={(e) => { setNewSkiData({ ...newSkiData, model: e.target.value }); if (registerError) setRegisterError(""); }}
                    required
                    placeholder={isRegXC ? "F.eks. Speedmax 3D" : (regDisc === "topptur" ? "F.eks. Backland 95" : "F.eks. Redster S9")}
                    style={{ width: '100%', minHeight: '44px', border: '1px solid #cbd5e1', padding: '10px 11px', borderRadius: '10px', boxSizing: 'border-box', fontSize: '14px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                  <Lock size={12} color="#0d9488" />
                  <span>Kallenavn (valgfritt – privat, deles aldri)</span>
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={newSkiData.nickname || ''}
                  onChange={(e) => { setNewSkiData({ ...newSkiData, nickname: e.target.value }); if (registerError) setRegisterError(""); }}
                  placeholder="F.eks. Favoritt kald / Konkurransepar"
                  style={{ width: '100%', minHeight: '44px', border: '1px solid #cbd5e1', padding: '10px 11px', borderRadius: '10px', boxSizing: 'border-box', fontSize: '14px' }}
                />
              </div>

              {isRegXC ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                    <div>
                      <label style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '4px' }}>Stilart</label>
                      <select value={newSkiData.type} onChange={(e) => setNewSkiData({ ...newSkiData, type: e.target.value })} style={{ width: '100%', minHeight: '44px', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', fontSize: '14px', boxSizing: 'border-box', background: '#fff' }}>
                        <option>Klassisk</option>
                        <option>Skate</option>
                        <option>Felleski</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '4px' }}>Par-nummer</label>
                      <input placeholder={getNextSkiNumber(skis.filter(s => s.memberId === activeMemberId))} value={newSkiData.skiNumber} onChange={(e) => { setNewSkiData({ ...newSkiData, skiNumber: e.target.value }); if (registerError) setRegisterError(""); }} style={{ width: '100%', minHeight: '44px', border: '1.5px solid #0d9488', padding: '10px', borderRadius: '10px', boxSizing: 'border-box', fontWeight: '700', fontSize: '14px', color: '#0c2941' }} />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '4px' }}>Strava #tag (valgfritt)</label>
                      <input placeholder="F.eks. #speedmax" value={newSkiData.tag} onChange={(e) => { setNewSkiData({ ...newSkiData, tag: e.target.value }); if (registerError) setRegisterError(""); }} style={{ width: '100%', minHeight: '44px', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box', fontSize: '14px' }} />
                    </div>
                  </div>

                  <details style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                    <summary style={{ cursor: 'pointer', fontSize: '13px', fontWeight: '700', color: '#0c2941' }}>
                      Bra på / Dårlig på (valgfritt førevalg)
                    </summary>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                      <ConditionChipEditor title="Bra på" accentColor="#0f766e" bgActive="#f0fdfa" borderActive="#0d9488" textActive="#115e59" value={newSkiData.goodOn} oppositeValue={newSkiData.badOn} onChange={(nextGood, nextBad) => setNewSkiData({ ...newSkiData, goodOn: nextGood, badOn: nextBad })} />
                      <ConditionChipEditor title="Dårlig på" accentColor="#991b1b" bgActive="#fef2f2" borderActive="#dc2626" textActive="#7f1d1d" value={newSkiData.badOn} oppositeValue={newSkiData.goodOn} onChange={(nextBad, nextGood) => setNewSkiData({ ...newSkiData, badOn: nextBad, goodOn: nextGood })} />
                    </div>
                  </details>

                  <details style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                    <summary style={{ cursor: 'pointer', fontSize: '13px', fontWeight: '700', color: '#0c2941' }}>
                      Avansert (valgfritt): Lengde, slip, vekt, temp og Skiselector
                    </summary>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>La feltene stå tomme dersom skien ikke er målt.</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Lengde (cm)</label><input type="text" inputMode="decimal" placeholder="Ikke oppgitt" value={newSkiData.lengthCm} onChange={(e) => setNewSkiData({ ...newSkiData, lengthCm: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Slip / struktur</label><input placeholder="F.eks. M61" value={newSkiData.grind} onChange={(e) => setNewSkiData({ ...newSkiData, grind: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Kammerprofil</label><input placeholder="F.eks. Cold / Plus" value={newSkiData.camberType} onChange={(e) => setNewSkiData({ ...newSkiData, camberType: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Min vekt (kg)</label><input type="text" inputMode="decimal" placeholder="Ikke oppgitt" value={newSkiData.weightKgMin} onChange={(e) => setNewSkiData({ ...newSkiData, weightKgMin: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Maks vekt (kg)</label><input type="text" inputMode="decimal" placeholder="Ikke oppgitt" value={newSkiData.weightKgMax} onChange={(e) => setNewSkiData({ ...newSkiData, weightKgMax: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Optimal min temp (°C)</label><input type="text" inputMode="decimal" placeholder="F.eks. -12" value={newSkiData.tempOptimalMin} onChange={(e) => setNewSkiData({ ...newSkiData, tempOptimalMin: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Optimal maks temp (°C)</label><input type="text" inputMode="decimal" placeholder="F.eks. -4" value={newSkiData.tempOptimalMax} onChange={(e) => setNewSkiData({ ...newSkiData, tempOptimalMax: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
                        <div><label style={{ fontSize: '11px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '3px' }}>HBW (mm)</label><input type="text" inputMode="decimal" placeholder="Ikke målt" value={newSkiData.hbw} onChange={(e) => setNewSkiData({ ...newSkiData, hbw: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '8px', borderRadius: '8px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '11px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '3px' }}>FBW (mm)</label><input type="text" inputMode="decimal" placeholder="Ikke målt" value={newSkiData.fbw} onChange={(e) => setNewSkiData({ ...newSkiData, fbw: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '8px', borderRadius: '8px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '11px', fontWeight: '700', color: '#0f766e', display: 'block', marginBottom: '3px' }}>Lomme foran (cm)</label><input type="text" inputMode="decimal" placeholder="Ikke målt" value={newSkiData.pocketFrontCm} onChange={(e) => setNewSkiData({ ...newSkiData, pocketFrontCm: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '8px', borderRadius: '8px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '11px', fontWeight: '700', color: '#0f766e', display: 'block', marginBottom: '3px' }}>Lomme bak (cm)</label><input type="text" inputMode="decimal" placeholder="Ikke målt" value={newSkiData.pocketRearCm} onChange={(e) => setNewSkiData({ ...newSkiData, pocketRearCm: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '8px', borderRadius: '8px', boxSizing: 'border-box' }} /></div>
                      </div>
                    </div>
                  </details>
                </>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px' }}>
                    <div>
                      <label style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '4px' }}>Par-nummer</label>
                      <input placeholder={getNextSkiNumber(skis.filter(s => s.memberId === activeMemberId))} value={newSkiData.skiNumber} onChange={(e) => { setNewSkiData({ ...newSkiData, skiNumber: e.target.value }); if (registerError) setRegisterError(""); }} style={{ width: '100%', minHeight: '44px', border: '1.5px solid #0d9488', padding: '10px', borderRadius: '10px', boxSizing: 'border-box', fontWeight: '700', fontSize: '14px', color: '#0c2941' }} />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '4px' }}>Kategori (valgfritt)</label>
                      <select value={newSkiData.alpineCategory} onChange={(e) => setNewSkiData({ ...newSkiData, alpineCategory: e.target.value })} style={{ width: '100%', minHeight: '44px', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', fontSize: '14px', boxSizing: 'border-box', background: '#fff' }}>
                        <option value="">Ikke valgt</option>
                        {ALPINE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  </div>

                  <details style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                    <summary style={{ cursor: 'pointer', fontSize: '13px', fontWeight: '700', color: '#0c2941' }}>
                      Tekniske detaljer (valgfritt): Mål, binding, vinkler og underlag
                    </summary>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px' }}>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Lengde (cm)</label><input type="text" inputMode="decimal" placeholder="F.eks. 170" value={newSkiData.lengthCm} onChange={(e) => setNewSkiData({ ...newSkiData, lengthCm: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Midtbredde (mm)</label><input type="text" inputMode="decimal" placeholder="F.eks. 88" value={newSkiData.waistMm} onChange={(e) => setNewSkiData({ ...newSkiData, waistMm: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Radius (m)</label><input type="text" inputMode="decimal" placeholder="F.eks. 16" value={newSkiData.radiusM} onChange={(e) => setNewSkiData({ ...newSkiData, radiusM: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Bindingstype / modell</label><input type="text" placeholder="Valgfritt" value={newSkiData.bindingType} onChange={(e) => setNewSkiData({ ...newSkiData, bindingType: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Foretrukket underlag</label>
                          <select value={newSkiData.preferredSurface} onChange={(e) => setNewSkiData({ ...newSkiData, preferredSurface: e.target.value })} style={{ width: '100%', minHeight: '42px', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', fontSize: '13px', boxSizing: 'border-box', background: '#fff' }}>
                            <option value="">Ikke valgt</option>
                            {ALPINE_SURFACES.map((sf) => <option key={sf} value={sf}>{sf}</option>)}
                          </select>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '10px' }}>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Kantvinkel (°)</label><input type="text" inputMode="decimal" placeholder="F.eks. 88" value={newSkiData.edgeAngleDeg} onChange={(e) => setNewSkiData({ ...newSkiData, edgeAngleDeg: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Sålevinkel (°)</label><input type="text" inputMode="decimal" placeholder="F.eks. 1" value={newSkiData.baseAngleDeg} onChange={(e) => setNewSkiData({ ...newSkiData, baseAngleDeg: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                        <div><label style={{ fontSize: '12px', fontWeight: '700', display: 'block', marginBottom: '4px' }}>Skidager</label><input type="text" inputMode="numeric" placeholder="0" value={newSkiData.skiDays} onChange={(e) => setNewSkiData({ ...newSkiData, skiDays: e.target.value })} style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box' }} /></div>
                      </div>
                    </div>
                  </details>

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '9px 11px', fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <Info size={14} color="#64748b" style={{ flexShrink: 0 }} />
                    <span>Ingen råd om bindingsinnstilling. Kontroller alltid utløserverdier hos fagverksted.</span>
                  </div>
                </>
              )}

              <PurchaseHistoryFields
                data={newSkiData}
                onChange={(next) => { setNewSkiData(next); if (registerError) setRegisterError(""); }}
                defaultOpen={purchaseDetailsOpen}
              />

              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                  <FileText size={14} color="#0d9488" />
                  <span>Kommentar / merknad (valgfritt)</span>
                </label>
                <textarea
                  rows="2"
                  placeholder={isRegXC ? "F.eks. God allroundski på tørrvoks..." : "F.eks. Ny slipt kant før sesongstart..."}
                  value={newSkiData.notes || ''}
                  onChange={(e) => setNewSkiData({ ...newSkiData, notes: e.target.value })}
                  style={{ width: '100%', border: '1px solid #cbd5e1', padding: '10px', borderRadius: '10px', boxSizing: 'border-box', fontSize: '14px', lineHeight: 1.4 }}
                />
              </div>

              <button
                type="submit"
                disabled={savingNewSki}
                style={{ minHeight: '48px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '12px', fontWeight: '700', cursor: savingNewSki ? 'wait' : 'pointer', fontSize: '15px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', opacity: savingNewSki ? 0.75 : 1 }}
              >
                <Check size={17} color="#2dd4bf" />
                <span>{savingNewSki ? 'Lagrer skipar...' : `Lagre ${getDisciplineLabel(regDisc).toLowerCase()}-ski`}</span>
              </button>
            </form>
            )}
          </div>
          );
        })()}

        <footer style={{ marginTop: '20px', paddingTop: '12px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '12px', color: '#64748b' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <strong style={{ color: '#0c2941' }}>SkiPark Pro</strong>
            <BetaBadge />
          </span>
          <button
            type="button"
            onClick={() => setShowFeedbackModal(true)}
            style={{ minHeight: '44px', background: '#f0f9ff', border: '1px solid #bae6fd', color: '#0369a1', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <MessageSquare size={14} />
            <span>Gi tilbakemelding</span>
          </button>
        </footer>

        <FeedbackModal
          open={showFeedbackModal}
          onClose={() => setShowFeedbackModal(false)}
          supabase={supabase}
          user={user}
          isCloudMode={isCloudMode}
          pagePath={typeof window !== 'undefined' ? sanitizePagePath(window.location.pathname) : '/'}
        />

        {experienceModal?.ski && (
          <ExperienceFormModal
            ski={experienceModal.ski}
            initialEntry={experienceModal.entry}
            linkedTrip={experienceModal.linkedTrip}
            todayConditions={buildTodayConditionsForSki(experienceModal.ski)}
            onSave={handleSaveExperienceEntry}
            onClose={() => setExperienceModal(null)}
          />
        )}

        {manualLogEditModal?.ski && manualLogEditModal?.entry && (
          <ManualLogEditModal
            ski={manualLogEditModal.ski}
            entry={manualLogEditModal.entry}
            onSave={handleSaveManualLogEdit}
            onClose={() => setManualLogEditModal(null)}
          />
        )}

        <SkiAdvisorModal
          open={Boolean(advisorModal)}
          onClose={() => setAdvisorModal(null)}
          skis={memberSkis}
          activeMemberId={activeMemberId}
          memberName={currentMember?.name || 'Meg'}
          initialSelectedSkiId={advisorModal?.skiId || null}
          initialScope={advisorModal?.scope || 'all_active'}
          dataRevision={advisorDataRevision}
          todayContext={{
            discipline: dayDisc?.id || null,
            isWeatherReady,
            airTempC: isWeatherReady && typeof weatherData?.temp === 'number' && Number.isFinite(weatherData.temp) ? weatherData.temp : null,
            humidity: isWeatherReady && typeof weatherData?.humidity === 'number' && Number.isFinite(weatherData.humidity) ? getHumidityBucketValue(weatherData.humidity) : '',
            snowType: todaySnowType || '',
            track: todayTrack || '',
            surface: todayMountainSurface || '',
            locationName: selectedSpot?.name || '',
            rankedXcSkis: memberCrossCountrySkis
          }}
          supabase={supabase}
          user={user}
          isCloudMode={isCloudMode}
          onOpenSki={(id) => {
            setSelectedSkiId(id);
            setView('detail');
          }}
        />

      </div>
    </div>
  );
}
