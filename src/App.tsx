/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Menu,
  X,
  LayoutDashboard,
  FlaskConical,
  FileUp,
  Sprout,
  Camera,
  TrendingUp,
  Package,
  MapPin,
  History,
  Mic,
  MessageSquare,
  BookOpen,
  Settings,
  LogOut,
  Globe,
  Loader2,
  ShieldAlert,
  Play,
  Pause,
  Square,
  Volume2,
} from 'lucide-react';
import { apiRequest, setAuthToken } from './lib/api';
import { isLocationVerified } from './lib/preciseGps';
import { audioController, formatAudioTime, useAudioPlayer } from './lib/audioController';
import { useSiteTranslator } from './i18n/SiteTranslator';
import {
  SUPPORTED_LANGUAGES,
  type DiseaseLaunchRequest,
  type HistoryOverview,
  type LanguageCode,
  type NavSection,
  type ResolvedLocationProfile,
  type UserPreferences,
  type UserProfile,
} from './types';
import AuthScreen from './components/AuthScreen';
import DashboardView from './components/DashboardView';
import SoilAnalysisView from './components/SoilAnalysisView';
import UploadReportView from './components/UploadReportView';
import CropRecommendationView from './components/CropRecommendationView';
import PlantScannerView from './components/PlantScannerView';
import CropDiseaseView from './components/CropDiseaseView';
import ProfitMarketView from './components/ProfitMarketView';
import FertilizerView from './components/FertilizerView';
import NearbyShopsView from './components/NearbyShopsView';
import HistoryView from './components/HistoryView';
import VoiceAssistantView from './components/VoiceAssistantView';
import ChatbotView from './components/ChatbotView';
import HowToUseView from './components/HowToUseView';
import ProfileSettingsView from './components/ProfileSettingsView';
import FloatingAiChatbot from './components/FloatingAiChatbot';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SIDEBAR_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'soil-analysis', label: 'Soil Analysis', icon: FlaskConical },
  { id: 'upload-report', label: 'Upload Soil Report', icon: FileUp },
  { id: 'crop-recommendation', label: 'Crop Recommendation', icon: Sprout },
  { id: 'plant-scanner', label: 'Plant and Fruit Scanner', icon: Camera },
  { id: 'disease-detection', label: 'Crop Disease Detection', icon: ShieldAlert },
  { id: 'profit-market', label: 'Profit and Market Analysis', icon: TrendingUp },
  { id: 'fertilizers', label: 'Fertilizer Recommendations', icon: Package },
  { id: 'nearby-shops', label: 'Nearby Fertilizer Shops', icon: MapPin },
  { id: 'history', label: 'My Reports and History', icon: History },
  { id: 'voice-assistant', label: 'Voice Assistant', icon: Mic },
  { id: 'chatbot', label: 'AI Farming Chatbot', icon: MessageSquare },
  { id: 'how-to-use', label: 'How to Use', icon: BookOpen },
  { id: 'profile', label: 'Profile and Settings', icon: Settings },
];

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>({
    preferred_language: 'en',
    default_area_unit: 'acres',
    voice_speed: 1.0,
    voice_enabled: 1,
  });
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [history, setHistory] = useState<HistoryOverview | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState<boolean>(false);
  const [diseaseLaunchRequest, setDiseaseLaunchRequest] = useState<DiseaseLaunchRequest | null>(null);
  const [verifiedLocation, setVerifiedLocation] = useState<ResolvedLocationProfile | null>(() => {
    try {
      const raw = sessionStorage.getItem('agrinexcus_verified_location');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ResolvedLocationProfile;
      if (isLocationVerified(parsed)) {
        return parsed;
      }
      sessionStorage.removeItem('agrinexcus_verified_location');
    } catch {
      // Ignore malformed session data
    }
    return null;
  });
  const { isTranslating } = useSiteTranslator(language);
  const audioPlayer = useAudioPlayer();

  const handleLocationVerified = useCallback((loc: ResolvedLocationProfile) => {
    if (!isLocationVerified(loc)) {
      return;
    }
    setVerifiedLocation(loc);
    try {
      sessionStorage.setItem('agrinexcus_verified_location', JSON.stringify(loc));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  // Listen for Google Maps Platform Demo Key quota events
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const refreshHistory = useCallback(async () => {
    try {
      const data = await apiRequest<HistoryOverview>('/api/history/overview');
      setHistory(data);
    } catch {
      // Ignore transient errors while fetching overview
    }
  }, []);

  const handleLanguageChange = useCallback(
    (newLang: LanguageCode) => {
      setLanguage(newLang);
      setPreferences((prev) => ({ ...prev, preferred_language: newLang }));
      if (user) {
        setUser((prev) => (prev ? { ...prev, preferred_language: newLang } : prev));
        apiRequest('/api/profile/language', {
          method: 'PATCH',
          body: { preferredLanguage: newLang },
        }).catch(() => {});
      }
    },
    [user]
  );

  const userId = user?.id ?? null;

  useEffect(() => {
    if (userId) {
      refreshHistory();
      apiRequest<{ user: UserProfile; preferences: UserPreferences }>('/api/auth/me')
        .then((res) => {
          setPreferences(res.preferences);
          setLanguage((currentLang) =>
            currentLang !== 'en'
              ? currentLang
              : res.preferences.preferred_language || res.user.preferred_language || 'en'
          );
        })
        .catch(() => {});
    }
  }, [userId, refreshHistory]);

  const handleLogout = async () => {
    audioController.stop();
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with local sign-out
    }
    try {
      sessionStorage.removeItem('agrinexcus_verified_location');
    } catch {
      // Ignore
    }
    setAuthToken(null);
    setUser(null);
    setHistory(null);
    setVerifiedLocation(null);
    setActiveSection('dashboard');
    setMobileMenuOpen(false);
  };

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    if (section === 'history') {
      void refreshHistory();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleMenu = () => {
    if (window.innerWidth < 1024) {
      setMobileMenuOpen((v) => !v);
    } else {
      setSidebarOpen((v) => !v);
    }
  };

  if (!user) {
    return (
      <AuthScreen
        language={language}
        onLanguageChange={handleLanguageChange}
        isTranslating={isTranslating}
        onAuthenticated={(u) => {
          setUser(u);
          if (language === 'en' && u.preferred_language && u.preferred_language !== 'en') {
            setLanguage(u.preferred_language);
          }
        }}
      />
    );
  }

  const activeNavLabel =
    SIDEBAR_ITEMS.find((item) => item.id === activeSection)?.label || 'Dashboard';

  const totalHistoryCount =
    (history?.soilAnalyses.length || 0) +
    (history?.uploadedReports.length || 0) +
    (history?.cropRecommendations.length || 0) +
    (history?.plantScans.length || 0) +
    (history?.diseaseDetections?.length || 0) +
    (history?.profitCalculations.length || 0);

  return (
    <div className="min-h-screen bg-[#F6F9F7] text-[#0F1F16] flex flex-col">
      {/* Google Maps Platform Demo Key Quota Banner */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-300 text-amber-950 px-5 py-3 text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Application Bar — Clear Single Row */}
      <header className="min-h-16 bg-white border-b border-[#CFDCD4] px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={handleToggleMenu}
            aria-label="Toggle navigation sidebar"
            className="w-11 h-11 -ml-1.5 rounded-lg hover:bg-[#EAF4EE] text-[#0F1F16] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <Menu className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="text-lg sm:text-xl font-bold tracking-tight text-[#0D331F] font-[var(--font-display)] whitespace-nowrap shrink-0 cursor-pointer notranslate"
          >
            AgriNexcus
          </button>

          <span className="text-[#9EB5A8] hidden sm:inline font-medium" aria-hidden="true">/</span>
          <span className="text-sm sm:text-base font-semibold text-[#2B3E33] truncate hidden sm:inline">
            {activeNavLabel}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {audioPlayer.status !== 'idle' && (
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#EAF4EE] border border-[#BBD6C6] text-sm text-[#0D331F]">
              <Volume2 className="w-4 h-4 text-[#1B5E3A] shrink-0" />
              <span className="font-mono tabular-nums text-xs font-semibold text-[#233B2D]">
                {formatAudioTime(audioPlayer.currentTimeSec)}
                {audioPlayer.durationSec > 0 ? `/${formatAudioTime(audioPlayer.durationSec)}` : ''}
              </span>
              {audioPlayer.status === 'playing' && (
                <button
                  type="button"
                  onClick={() => void audioController.pause()}
                  aria-label="Pause audio"
                  className="p-1.5 rounded hover:bg-[#D5E9DD] text-[#144A2C] cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                </button>
              )}
              {audioPlayer.status === 'paused' && (
                <button
                  type="button"
                  onClick={() => void audioController.resume()}
                  aria-label="Resume audio"
                  className="p-1.5 rounded hover:bg-[#D5E9DD] text-[#144A2C] cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => audioController.stop()}
                aria-label="Stop audio"
                className="p-1.5 rounded hover:bg-[#FEE2E2] text-[#991B1B] cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isTranslating && (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-sm text-[#144A2C] font-semibold whitespace-nowrap">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Translating...</span>
            </span>
          )}
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#2B3E33] hidden sm:block shrink-0" />
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
              aria-label="Select display and voice language"
              className="px-3 py-2 rounded-lg border border-[#B5C8BC] bg-white text-sm font-semibold text-[#0F1F16] cursor-pointer notranslate min-h-[40px]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => handleNavigate('profile')}
            className="hidden md:flex items-center gap-2 px-3.5 py-2 rounded-lg border border-transparent hover:border-[#CFDCD4] hover:bg-[#F2F8F4] text-sm font-semibold text-[#0F1F16] whitespace-nowrap cursor-pointer notranslate min-h-[40px]"
          >
            <span>{user.full_name.split(' ')[0]}</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('history')}
            aria-label="Open test history and downloadable PDF reports"
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] border ${
              activeSection === 'history'
                ? 'bg-[#1B5E3A] text-white border-[#1B5E3A] shadow-xs'
                : 'bg-[#EAF4EE] hover:bg-[#D8ECE0] text-[#0D331F] border-[#BBD6C6]'
            }`}
          >
            <History
              className={`w-4 h-4 shrink-0 ${
                activeSection === 'history' ? 'text-white' : 'text-[#144A2C]'
              }`}
            />
            <span>History</span>
            {totalHistoryCount > 0 && (
              <span
                className={`font-mono tabular-nums text-xs font-bold px-1.5 py-0.5 rounded-md notranslate ${
                  activeSection === 'history'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-[#144A2C] border border-[#CFE3D6]'
                }`}
              >
                {totalHistoryCount}
              </span>
            )}
          </button>
        </div>
      </header>

      <div className="flex-1 flex relative min-h-0">
        {/* Mobile Drawer Backdrop */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/45 z-40 lg:hidden"
            aria-hidden="true"
          />
        )}

        {/* Collapsible Left Navigation Sidebar (Widened for Full Unclipped English, Telugu & Hindi Labels) */}
        <aside
          className={`fixed lg:sticky top-0 lg:top-16 left-0 z-50 lg:z-20 h-[100dvh] lg:h-[calc(100vh-4rem)] bg-white border-r border-[#CFDCD4] flex flex-col transition-transform duration-200 w-[300px] max-w-[86vw] shrink-0 ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          } ${sidebarOpen ? 'lg:translate-x-0' : 'lg:hidden'}`}
        >
          <div className="h-16 px-5 flex items-center justify-between border-b border-[#CFDCD4] lg:hidden shrink-0">
            <span className="text-lg font-bold text-[#0D331F] font-[var(--font-display)] notranslate">AgriNexcus</span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation sidebar"
              className="w-10 h-10 rounded-lg hover:bg-[#EAF4EE] text-[#0F1F16] flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto overscroll-contain p-3.5 space-y-1.5" aria-label="Primary Navigation">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-[15px] font-bold transition-colors text-left leading-snug cursor-pointer ${
                    isActive
                      ? 'bg-[#1B5E3A] text-white shadow-xs'
                      : 'text-[#13261C] hover:bg-[#EAF4EE] hover:text-[#07170F]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive ? 'text-white' : 'text-[#144A2C]'
                    }`}
                  />
                  <span className="break-words min-w-0">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* 14th Required Sidebar Item: Logout */}
          <div className="p-3.5 border-t border-[#CFDCD4] shrink-0 bg-white">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-3.5 px-4 py-3.5 rounded-xl text-[15px] font-bold text-[#991B1B] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
            >
              <LogOut className="w-5 h-5 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:py-10 max-w-[1460px] mx-auto w-full">
          {activeSection === 'dashboard' && (
            <DashboardView
              user={user}
              history={history}
              language={language}
              verifiedLocation={verifiedLocation}
              onLocationVerified={handleLocationVerified}
              onNavigate={handleNavigate}
              onStartDiseaseDetection={(request) => {
                setDiseaseLaunchRequest(request);
                handleNavigate('disease-detection');
              }}
            />
          )}
          {activeSection === 'soil-analysis' && (
            <SoilAnalysisView
              user={user}
              language={language}
              onDataUpdated={refreshHistory}
            />
          )}
          {activeSection === 'upload-report' && (
            <UploadReportView
              user={user}
              language={language}
              onDataUpdated={refreshHistory}
              voiceSpeed={preferences.voice_speed}
            />
          )}
          {activeSection === 'crop-recommendation' && (
            <CropRecommendationView
              user={user}
              history={history}
              language={language}
              verifiedLocation={verifiedLocation}
              onLocationVerified={handleLocationVerified}
              onDataUpdated={refreshHistory}
            />
          )}
          {activeSection === 'plant-scanner' && (
            <PlantScannerView language={language} onDataUpdated={refreshHistory} />
          )}
          {activeSection === 'disease-detection' && (
            <CropDiseaseView
              language={language}
              onNavigate={handleNavigate}
              onDataUpdated={refreshHistory}
              voiceSpeed={preferences.voice_speed}
              launchRequest={diseaseLaunchRequest}
              onConsumeLaunchRequest={() => setDiseaseLaunchRequest(null)}
            />
          )}
          {activeSection === 'profit-market' && (
            <ProfitMarketView user={user} onDataUpdated={refreshHistory} />
          )}
          {activeSection === 'fertilizers' && (
            <FertilizerView
              user={user}
              history={history}
              verifiedLocation={verifiedLocation}
              onLocationVerified={handleLocationVerified}
              onNavigate={handleNavigate}
            />
          )}
          {activeSection === 'nearby-shops' && (
            <NearbyShopsView
              user={user}
              verifiedLocation={verifiedLocation}
              onLocationVerified={handleLocationVerified}
            />
          )}
          {activeSection === 'history' && (
            <HistoryView user={user} history={history} onRefresh={refreshHistory} />
          )}
          {activeSection === 'voice-assistant' && (
            <VoiceAssistantView
              language={language}
              onLanguageChange={handleLanguageChange}
              history={history}
              voiceSpeed={preferences.voice_speed}
            />
          )}
          {activeSection === 'chatbot' && (
            <ChatbotView
              language={language}
              history={history}
              voiceSpeed={preferences.voice_speed}
            />
          )}
          {activeSection === 'how-to-use' && <HowToUseView />}
          {activeSection === 'profile' && (
            <ProfileSettingsView
              user={user}
              preferences={preferences}
              onUpdated={(updatedUser, updatedPrefs) => {
                setUser(updatedUser);
                setPreferences(updatedPrefs);
                setLanguage(updatedPrefs.preferred_language);
              }}
            />
          )}
        </main>
      </div>

      {/* Floating AI Chatbot with Bot Icon (visible on Dashboard and across pages) */}
      {activeSection !== 'chatbot' && (
        <FloatingAiChatbot
          language={language}
          onLanguageChange={handleLanguageChange}
          history={history}
          voiceSpeed={preferences.voice_speed}
          onNavigate={handleNavigate}
        />
      )}
    </div>
  );
}
