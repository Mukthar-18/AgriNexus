import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2, User } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  SUPPORTED_LANGUAGES,
  type LanguageCode,
  type UserPreferences,
  type UserProfile,
} from '../types';

interface ProfileSettingsViewProps {
  user: UserProfile;
  preferences: UserPreferences;
  onUpdated: (user: UserProfile, preferences: UserPreferences) => void;
}

const INDIAN_STATES = [
  'Telangana',
  'Andhra Pradesh',
  'Maharashtra',
  'Karnataka',
  'Tamil Nadu',
  'Madhya Pradesh',
  'Gujarat',
  'Punjab',
  'Uttar Pradesh',
  'Rajasthan',
  'West Bengal',
  'Kerala',
  'Bihar',
  'Odisha',
];

export default function ProfileSettingsView({
  user,
  preferences,
  onUpdated,
}: ProfileSettingsViewProps) {
  const [fullName, setFullName] = useState(user.full_name);
  const [stateRegion, setStateRegion] = useState(user.state_region);
  const [district, setDistrict] = useState(user.district);
  const [farmSizeAcres, setFarmSizeAcres] = useState(String(user.farm_size_acres));
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(
    preferences.preferred_language || user.preferred_language || 'en'
  );
  useEffect(() => {
    if (preferences.preferred_language) {
      setPreferredLanguage(preferences.preferred_language);
    }
  }, [preferences.preferred_language]);
  const [defaultAreaUnit, setDefaultAreaUnit] = useState<'acres' | 'hectares'>(
    preferences.default_area_unit || 'acres'
  );
  const [voiceSpeed, setVoiceSpeed] = useState(String(preferences.voice_speed || 1.0));
  const [voiceEnabled, setVoiceEnabled] = useState(Boolean(preferences.voice_enabled));

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await apiRequest<{ user: UserProfile; preferences: UserPreferences }>(
        '/api/profile',
        {
          method: 'PUT',
          body: {
            fullName,
            stateRegion,
            district,
            farmSizeAcres: Number(farmSizeAcres) || 1,
            preferredLanguage,
            defaultAreaUnit,
            voiceSpeed: Number(voiceSpeed) || 1.0,
            voiceEnabled,
          },
        }
      );
      onUpdated(res.user, res.preferences);
      setSavedMsg('Profile and farming preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">
          Profile and Settings
        </h1>
        <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
          Manage your farm details, default acreage, regional language, and voice preferences.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-5"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-[#DFEAE3]">
          <div className="w-11 h-11 rounded-full bg-[#F2F8F4] text-[#1B5E3A] flex items-center justify-center">
            <User className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#0F1F16]">{user.full_name}</div>
            <div className="text-sm text-[#2B3E33] font-mono">
              @{user.username} {user.is_demo === 1 ? '· Sample Sandbox Session' : '· Registered Farmer Account'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-[#B5C8BC] min-h-[46px] text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">State / Region</label>
            <select
              value={stateRegion}
              onChange={(e) => setStateRegion(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#B5C8BC] bg-white text-sm"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">District</label>
            <input
              type="text"
              required
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-[#B5C8BC] min-h-[46px] text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">
              Total Cultivated Area (Acres)
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={farmSizeAcres}
              onChange={(e) => setFarmSizeAcres(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-[#B5C8BC] min-h-[46px] text-sm font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">
              Preferred Area Display Unit
            </label>
            <select
              value={defaultAreaUnit}
              onChange={(e) => setDefaultAreaUnit(e.target.value as 'acres' | 'hectares')}
              className="w-full px-3 py-2.5 rounded-lg border border-[#B5C8BC] bg-white text-sm"
            >
              <option value="acres">Acres</option>
              <option value="hectares">Hectares</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">
              Default Language (Voice, OCR &amp; Chat)
            </label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#B5C8BC] bg-white text-sm notranslate"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} — {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">
              Voice Playback Speed
            </label>
            <select
              value={voiceSpeed}
              onChange={(e) => setVoiceSpeed(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#B5C8BC] bg-white text-sm font-mono"
            >
              <option value="0.85">0.85x (Slower &amp; Clear)</option>
              <option value="1">1.0x (Standard)</option>
              <option value="1.15">1.15x (Slightly Faster)</option>
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-[#0F1F16] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={voiceEnabled}
            onChange={(e) => setVoiceEnabled(e.target.checked)}
            className="w-4 h-4 accent-[#1B5E3A]"
          />
          <span>Enable audio narration prompts on soil reports and voice answers</span>
        </label>

        {error && (
          <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B]">
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="p-3 rounded-lg bg-[#F2F8F4] border border-[#BFE0CB] text-sm text-[#144A2C] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
        </button>
      </form>
    </div>
  );
}
