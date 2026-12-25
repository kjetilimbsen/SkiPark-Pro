'use client';

import {
  Sun,
  Moon,
  CloudSun,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudFog,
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
  ShieldCheck,
  Users,
  Activity,
  Compass,
  SlidersHorizontal,
  Layers,
  Mountain,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  LogOut,
  RotateCcw,
  ExternalLink,
  Smartphone,
  QrCode,
  Scale,
  Ruler,
  Thermometer,
  Wind,
  Droplets,
  HelpCircle,
  Ban,
  CheckCircle2,
  Image as ImageIcon,
  FileSpreadsheet,
  ArrowLeft,
  ArrowRightLeft,
  MessageSquare,
  UserPlus,
  Star,
  ImagePlus,
} from 'lucide-react';

export {
  Sun,
  Moon,
  CloudSun,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudFog,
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
  ShieldCheck,
  Users,
  Activity,
  Compass,
  SlidersHorizontal,
  Layers,
  Mountain,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  LogOut,
  RotateCcw,
  ExternalLink,
  Smartphone,
  QrCode,
  Scale,
  Ruler,
  Thermometer,
  Wind,
  Droplets,
  HelpCircle,
  Ban,
  CheckCircle2,
  ImageIcon,
  FileSpreadsheet,
  ArrowLeft,
  ArrowRightLeft,
  MessageSquare,
  UserPlus,
  Star,
  ImagePlus,
};

// Eget linjeikon for ski (parallelle ski)
export function SkiIcon({ size = 18, color = 'currentColor', strokeWidth = 1.8, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6.5 21 15.5 4.5a2 2 0 0 1 2.2-1" />
      <path d="M12.5 21 20.5 6.3a1.8 1.8 0 0 1 1.5-.9" />
      <line x1="9.2" y1="16" x2="11.2" y2="17" />
      <line x1="15.2" y1="16" x2="17.2" y2="17" />
    </svg>
  );
}

// Eget linjeikon for slip / sålestruktur
export function GrindIcon({ size = 18, color = 'currentColor', strokeWidth = 1.8, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <line x1="7" y1="9" x2="17" y2="9" />
      <line x1="7" y1="12" x2="17" y2="12" />
      <line x1="7" y1="15" x2="14" y2="15" />
    </svg>
  );
}

// Eget linjeikon for smøring / voks
export function WaxIcon({ size = 18, color = 'currentColor', strokeWidth = 1.8, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 15h14l-1.5 4h-11L5 15Z" />
      <path d="M7 15V9.5A2.5 2.5 0 0 1 9.5 7h5A2.5 2.5 0 0 1 17 9.5V15" />
      <path d="M10 7V5h4v2" />
      <line x1="9" y1="11.5" x2="15" y2="11.5" />
    </svg>
  );
}

// Eget linjeikon for snø
export function SnowIcon({ size = 18, color = 'currentColor', strokeWidth = 1.8, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <line x1="12" y1="2.5" x2="12" y2="21.5" />
      <line x1="3.8" y1="7.2" x2="20.2" y2="16.8" />
      <line x1="20.2" y1="7.2" x2="3.8" y2="16.8" />
      <polyline points="9.5 4.8 12 7.2 14.5 4.8" />
      <polyline points="9.5 19.2 12 16.8 14.5 19.2" />
    </svg>
  );
}

// Konsistent værikon fra Yr symbolCode / tekst
export function WeatherIcon({ symbolCode = '', conditionText = '', size = 22, color = '#0c2941' }) {
  const key = `${symbolCode} ${conditionText}`.toLowerCase();
  if (key.includes('fog') || key.includes('tåke')) return <CloudFog size={size} color={color} strokeWidth={1.8} />;
  if (key.includes('snow') || key.includes('sleet') || key.includes('snø') || key.includes('sludd')) {
    return <CloudSnow size={size} color={color} strokeWidth={1.8} />;
  }
  if (key.includes('rain') || key.includes('regn') || key.includes('byger')) {
    return <CloudRain size={size} color={color} strokeWidth={1.8} />;
  }
  if (key.includes('partly') || key.includes('fair') || key.includes('lettskyet') || key.includes('delvis')) {
    return <CloudSun size={size} color={color} strokeWidth={1.8} />;
  }
  if (key.includes('cloudy') || key.includes('overskyet') || key.includes('skyet')) {
    return <Cloud size={size} color={color} strokeWidth={1.8} />;
  }
  if (key.includes('night') || key.includes('natt')) return <Moon size={size} color={color} strokeWidth={1.8} />;
  return <Sun size={size} color={color} strokeWidth={1.8} />;
}
