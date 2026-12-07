import React, { useState } from 'react';
import {
  Camera,
  FlaskConical,
  AlertTriangle,
  CheckCircle2,
  Download,
  Upload,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { downloadSoilHealthPdf } from '../lib/pdf';
import type {
  CropSuitabilityEvaluation,
  FertilizerPlan,
  LanguageCode,
  SoilEvaluationResult,
  SoilImageObservation,
  UserProfile,
} from '../types';

interface SoilAnalysisViewProps {
  user: UserProfile;
  language: LanguageCode;
  onDataUpdated: () => void;
}

interface LabAnalysisResponse {
  id: number;
  plotName: string;
  sourceType: 'lab_verified' | 'sensor_measured' | 'combined';
  parameters: {
    ph?: number | null;
    nitrogen_kg_ha?: number | null;
    phosphorus_kg_ha?: number | null;
    potassium_kg_ha?: number | null;
    organic_carbon_pct?: number | null;
    ec_ds_m?: number | null;
    soil_texture?: string | null;
  };
  evaluation: SoilEvaluationResult;
  recommendedCrops: CropSuitabilityEvaluation[];
  needsImprovementCrops: CropSuitabilityEvaluation[];
  avoidCrops: CropSuitabilityEvaluation[];
  fertilizerPreview: FertilizerPlan;
}

export default function SoilAnalysisView({
  user,
  language,
  onDataUpdated,
}: SoilAnalysisViewProps) {
  const [activeTab, setActiveTab] = useState<'lab' | 'photo'>('lab');

  // Photo Preliminary State
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoPlotName, setPhotoPlotName] = useState('Field Surface Check');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoResult, setPhotoResult] = useState<SoilImageObservation | null>(null);

  // Lab / Sensor Measurement State
  const [plotName, setPlotName] = useState('South Plot — Kharif Sample');
  const [sourceType, setSourceType] = useState<'lab_verified' | 'sensor_measured'>('lab_verified');
  const [ph, setPh] = useState('6.4');
  const [nitrogen, setNitrogen] = useState('245');
  const [phosphorus, setPhosphorus] = useState('11.5');
  const [potassium, setPotassium] = useState('185');
  const [organicCarbon, setOrganicCarbon] = useState('0.46');
  const [ec, setEc] = useState('0.72');
  const [soilTexture, setSoilTexture] = useState('Red Loam');
  const [climateZone, setClimateZone] = useState('Semi-Arid');
  const [waterAvailability, setWaterAvailability] = useState<'Low' | 'Moderate' | 'High'>('Moderate');
  const [labLoading, setLabLoading] = useState(false);
  const [labError, setLabError] = useState<string | null>(null);
  const [labResult, setLabResult] = useState<LabAnalysisResponse | null>(null);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setPhotoError(null);
    setPhotoResult(null);
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setPhotoError('Image exceeds 8 MB limit. Please select a smaller photograph.');
      return;
    }
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleAnalyzePhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoFile) {
      setPhotoError('Please choose a soil photograph first.');
      return;
    }
    setPhotoLoading(true);
    setPhotoError(null);
    try {
      const formData = new FormData();
      formData.append('image', photoFile);
      formData.append('plotName', photoPlotName);
      formData.append('language', language);

      const res = await apiRequest<{ observation: SoilImageObservation }>('/api/soil/analyze-image', {
        method: 'POST',
        formData,
      });
      setPhotoResult(res.observation);
      onDataUpdated();
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to inspect soil photograph.');
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleAnalyzeLab = async (e: React.FormEvent) => {
    e.preventDefault();
    setLabLoading(true);
    setLabError(null);
    try {
      const res = await apiRequest<LabAnalysisResponse>('/api/soil/analyze-lab', {
        method: 'POST',
        body: {
          plotName,
          sourceType: photoResult ? 'combined' : sourceType,
          ph: ph.trim() === '' ? null : Number(ph),
          nitrogen_kg_ha: nitrogen.trim() === '' ? null : Number(nitrogen),
          phosphorus_kg_ha: phosphorus.trim() === '' ? null : Number(phosphorus),
          potassium_kg_ha: potassium.trim() === '' ? null : Number(potassium),
          organic_carbon_pct: organicCarbon.trim() === '' ? null : Number(organicCarbon),
          ec_ds_m: ec.trim() === '' ? null : Number(ec),
          soil_texture: soilTexture,
          climate_zone: climateZone,
          water_availability: waterAvailability,
          imageObservations: photoResult || undefined,
        },
      });
      setLabResult(res);
      onDataUpdated();
    } catch (err) {
      setLabError(err instanceof Error ? err.message : 'Soil evaluation failed.');
    } finally {
      setLabLoading(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!labResult) return;
    downloadSoilHealthPdf({
      farmerName: user.full_name,
      location: `${user.district}, ${user.state_region}`,
      plotName: labResult.plotName,
      sourceLabel:
        labResult.sourceType === 'sensor_measured'
          ? 'Digital Sensor Measurement'
          : labResult.sourceType === 'combined'
          ? 'Photo Inspection + Laboratory Verified Measurements'
          : 'Laboratory-Verified Measurements',
      dateLabel: new Date().toLocaleDateString('en-IN'),
      score: labResult.evaluation.score,
      methodology: labResult.evaluation.methodology,
      summary: labResult.evaluation.summary,
      parameters: labResult.parameters,
      deficiencies: labResult.evaluation.deficiencies,
      improvementPlan: labResult.evaluation.improvementPlan,
      recommendedCrops: labResult.recommendedCrops,
      fertilizerPlan: labResult.fertilizerPreview,
    });
    try {
      await apiRequest('/api/reports/pdf-log', {
        method: 'POST',
        body: {
          title: `Soil Analysis — ${labResult.plotName}`,
          reportType: 'soil_analysis',
          referenceId: labResult.id,
        },
      });
      onDataUpdated();
    } catch {
      // PDF already downloaded locally
    }
  };

  return (
    <div className="space-y-7">
      {/* Header & Scientific Integrity Notice */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">Soil Health Analysis</h1>
          <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
            Strictly separates visual soil photograph observations from laboratory-verified and digital sensor measurements.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap gap-1 p-1.5 bg-[#EBF0EC] rounded-xl self-start max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('lab')}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer min-h-[42px] ${
              activeTab === 'lab'
                ? 'bg-white text-[#0F1F16] shadow-xs'
                : 'text-[#2B3E33] hover:text-[#0F1F16]'
            }`}
          >
            <FlaskConical className="w-4 h-4 text-[#1B5E3A] shrink-0" />
            <span>Laboratory / Sensor Input</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('photo')}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer min-h-[42px] ${
              activeTab === 'photo'
                ? 'bg-white text-[#0F1F16] shadow-xs'
                : 'text-[#2B3E33] hover:text-[#0F1F16]'
            }`}
          >
            <Camera className="w-4 h-4 text-[#1B5E3A] shrink-0" />
            <span>Soil Photo Inspection</span>
          </button>
        </div>
      </div>

      {/* Scientific Honesty Callout (All-around subtle hairline, no thick left border) */}
      <div className="p-4 rounded-xl bg-[#F4EFE8] border border-[#D9C8B2] flex items-start gap-3 text-sm text-[#3B2A1A]">
        <AlertTriangle className="w-4 h-4 text-[#7A512A] mt-0.5 shrink-0" />
        <div>
          <span className="font-semibold">Measurement Integrity Policy:</span> A photograph alone can
          describe soil surface color, visible texture, and residue — it cannot measure soil pH,
          Nitrogen, Phosphorus, Potassium, Organic Carbon, or Salinity (EC). AgriNexcus never
          fabricates lab numbers from photographs and only calculates a Soil Health Score when
          laboratory or calibrated sensor measurements are supplied.
        </div>
      </div>

      {activeTab === 'photo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAnalyzePhoto}
            className="lg:col-span-5 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4"
          >
            <div>
              <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">
                Tier 1: Preliminary Visual Soil Inspection
              </h2>
              <p className="text-sm text-[#2B3E33] mt-1">
                Upload a clear daylight photograph of topsoil (JPG, PNG, WebP · max 8 MB).
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#0F1F16] mb-1">Plot Label</label>
              <input
                type="text"
                value={photoPlotName}
                onChange={(e) => setPhotoPlotName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm"
              />
            </div>

            <label className="block border border-dashed border-[#B7C9BD] hover:border-[#1B5E3A] rounded-xl p-5 text-center cursor-pointer bg-[#F5F9F6] transition-colors">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="sr-only"
              />
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Uploaded soil sample preview"
                  className="max-h-52 mx-auto rounded-lg object-cover"
                />
              ) : (
                <div className="space-y-2 py-4">
                  <Upload className="w-7 h-7 text-[#1B5E3A] mx-auto" />
                  <div className="text-sm font-semibold text-[#0F1F16]">
                    Click to select a soil photograph
                  </div>
                  <div className="text-sm text-[#2B3E33]">
                    Use even natural daylight without shadows for accurate image quality validation
                  </div>
                </div>
              )}
            </label>

            {photoError && (
              <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B]">
                {photoError}
              </div>
            )}

            <button
              type="submit"
              disabled={photoLoading || !photoFile}
              className="w-full py-2.5 px-4 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{photoLoading ? 'Inspecting soil photo...' : 'Run Preliminary Visual Inspection'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4]">
            {!photoResult ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
                <img
                  src="/src/assets/images/soil_loam_sample_1796569787058.jpg"
                  alt="Reference alluvial loam soil in stainless steel scoop"
                  referrerPolicy="no-referrer"
                  className="rounded-lg w-full h-48 object-cover"
                />
                <div className="space-y-2.5">
                  <h3 className="text-lg font-bold leading-snug text-[#0F1F16]">
                    What Visual Inspection Checks
                  </h3>
                  <ul className="text-sm text-[#24382C] space-y-1.5 list-disc pl-4">
                    <li>Image quality validation (lighting, focus, and soil visibility)</li>
                    <li>Surface color and preliminary soil appearance class</li>
                    <li>Visible crumb/clod structure and surface moisture cue</li>
                    <li>Recommended laboratory tests to order next</li>
                  </ul>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#CFDCD4]">
                  <div>
                    <div className="text-sm text-[#2B3E33]">
                      Preliminary Visual Observation · Image Quality: {photoResult.imageQuality}
                    </div>
                    <h3 className="text-lg font-bold text-[#0F1F16] mt-0.5">
                      {photoResult.isValidSoilImage
                        ? photoResult.preliminarySoilClass
                        : 'Soil Not Clearly Detected'}
                    </h3>
                  </div>
                  <span
                    className={`text-sm font-semibold ${
                      photoResult.isValidSoilImage ? 'text-[#1B5E3A]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {photoResult.isValidSoilImage ? 'Valid Soil Image' : 'Retake Recommended'}
                  </span>
                </div>

                <p className="text-sm text-[#24382C]">{photoResult.qualityNotes}</p>

                {photoResult.isValidSoilImage && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div className="p-3.5 rounded-lg bg-[#F5F9F6] border border-[#CFDCD4]">
                      <div className="text-sm text-[#2B3E33]">Observed Surface Color</div>
                      <div className="font-semibold text-[#0F1F16] mt-0.5">{photoResult.visualColor}</div>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#F5F9F6] border border-[#CFDCD4]">
                      <div className="text-sm text-[#2B3E33]">Visible Texture Appearance</div>
                      <div className="font-semibold text-[#0F1F16] mt-0.5">
                        {photoResult.visibleTextureAppearance}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#F5F9F6] border border-[#CFDCD4]">
                      <div className="text-sm text-[#2B3E33]">Surface Moisture Cue</div>
                      <div className="font-semibold text-[#0F1F16] mt-0.5">
                        {photoResult.visibleMoistureCue}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-lg bg-[#F5F9F6] border border-[#CFDCD4]">
                      <div className="text-sm text-[#2B3E33]">Organic Residue Visibility</div>
                      <div className="font-semibold text-[#0F1F16] mt-0.5">
                        {photoResult.visibleOrganicResidue}
                      </div>
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-lg bg-[#F4EFE8] border border-[#D9C8B2] text-sm text-[#3B2A1A]">
                  <strong>Scientific Limitation:</strong> {photoResult.scientificLimitationNotice}
                </div>

                {photoResult.suggestedNextLabTests.length > 0 && (
                  <div>
                    <div className="text-sm font-semibold text-[#0F1F16] mb-2">
                      Suggested Laboratory Tests to Complete Your Profile
                    </div>
                    <ul className="text-sm text-[#24382C] list-disc pl-5 space-y-1">
                      {photoResult.suggestedNextLabTests.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('lab')}
                    className="px-4 py-2 rounded-lg bg-[#1B5E3A] text-white text-sm font-semibold cursor-pointer"
                  >
                    Proceed to Enter Laboratory / Sensor Values
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'lab' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Input Form */}
          <form
            onSubmit={handleAnalyzeLab}
            className="lg:col-span-5 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4"
          >
            <div>
              <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">
                Tier 2 &amp; 3: Laboratory or Sensor Soil Parameters
              </h2>
              <p className="text-sm text-[#2B3E33] mt-1">
                Leave any unmeasured parameter blank — AgriNexcus will score only verified readings and list missing tests transparently.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Plot / Sample Name</label>
                <input
                  type="text"
                  required
                  value={plotName}
                  onChange={(e) => setPlotName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Measurement Source</label>
                <select
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as 'lab_verified' | 'sensor_measured')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                >
                  <option value="lab_verified">Laboratory-Verified Report</option>
                  <option value="sensor_measured">Calibrated Field Sensor</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Soil pH (2.0 – 12.0)</label>
                <input
                  type="number"
                  step="0.1"
                  min="2"
                  max="12"
                  value={ph}
                  onChange={(e) => setPh(e.target.value)}
                  placeholder="e.g. 6.5"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Organic Carbon (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  value={organicCarbon}
                  onChange={(e) => setOrganicCarbon(e.target.value)}
                  placeholder="e.g. 0.55"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Nitrogen N (kg/ha)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={nitrogen}
                  onChange={(e) => setNitrogen(e.target.value)}
                  placeholder="e.g. 280"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Phosphorus P (kg/ha)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={phosphorus}
                  onChange={(e) => setPhosphorus(e.target.value)}
                  placeholder="e.g. 16"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Potassium K (kg/ha)</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={potassium}
                  onChange={(e) => setPotassium(e.target.value)}
                  placeholder="e.g. 190"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Salinity EC (dS/m)</label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  value={ec}
                  onChange={(e) => setEc(e.target.value)}
                  placeholder="e.g. 0.65"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Soil Texture</label>
                <select
                  value={soilTexture}
                  onChange={(e) => setSoilTexture(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                >
                  {['Red Loam', 'Black Cotton', 'Alluvial', 'Clay Loam', 'Loam', 'Sandy Loam', 'Clay', 'Sandy'].map(
                    (t) => (
                      <option key={t} value={t}>{t}</option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Climate Zone</label>
                <select
                  value={climateZone}
                  onChange={(e) => setClimateZone(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                >
                  {['Semi-Arid', 'Tropical Humid', 'Subtropical', 'Coastal', 'Temperate', 'Arid'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F1F16] mb-1">Water Supply</label>
                <select
                  value={waterAvailability}
                  onChange={(e) => setWaterAvailability(e.target.value as 'Low' | 'Moderate' | 'High')}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
                >
                  <option value="Low">Low (Rainfed)</option>
                  <option value="Moderate">Moderate (Well / Drip)</option>
                  <option value="High">High (Canal / Assured)</option>
                </select>
              </div>
            </div>

            {labError && (
              <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B]">
                {labError}
              </div>
            )}

            <button
              type="submit"
              disabled={labLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white font-semibold text-sm cursor-pointer"
            >
              {labLoading ? 'Evaluating soil health...' : 'Analyze & Save Soil Profile'}
            </button>
          </form>

          {/* Results Workspace */}
          <div className="lg:col-span-7 space-y-5">
            {!labResult ? (
              <div className="p-8 rounded-xl bg-white border border-[#CFDCD4] text-center space-y-3">
                <FlaskConical className="w-8 h-8 text-[#1B5E3A] mx-auto" />
                <h3 className="text-lg font-bold leading-snug text-[#0F1F16]">Ready to Evaluate Your Soil Test</h3>
                <p className="text-sm text-[#2B3E33] max-w-md mx-auto">
                  Enter your laboratory Soil Health Card or digital sensor readings on the left to
                  compute a transparent ICAR soil score, nutrient deficiencies, Soil Improvement Plan,
                  and top crop matches.
                </p>
              </div>
            ) : (
              <>
                {/* Score & Methodology Header */}
                <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4]">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-sm text-[#2B3E33]">
                        {labResult.sourceType === 'sensor_measured'
                          ? 'Sensor-Measured Analysis'
                          : labResult.sourceType === 'combined'
                          ? 'Photo + Lab Verified Analysis'
                          : 'Laboratory-Verified Analysis'}{' '}
                        · {labResult.evaluation.parametersEvaluated}/{labResult.evaluation.totalParameters}{' '}
                        Parameters Evaluated
                      </div>
                      <h2 className="text-xl font-bold text-[#0F1F16] mt-1">
                        {labResult.evaluation.conditionLabel}
                      </h2>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-3xl font-bold font-mono tabular-nums text-[#1B5E3A]">
                          {labResult.evaluation.score !== null ? `${labResult.evaluation.score}` : '—'}
                          <span className="text-sm font-normal text-[#2B3E33]">/100</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        className="px-3.5 py-2 rounded-lg border border-[#1B5E3A] text-[#1B5E3A] hover:bg-[#F2F8F4] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download PDF</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-[#24382C] mt-3 leading-relaxed">
                    {labResult.evaluation.summary}
                  </p>
                  <p className="text-sm text-[#2B3E33] mt-3 pt-3 border-t border-[#DFEAE3]">
                    <strong>Scoring Methodology:</strong> {labResult.evaluation.methodology}
                  </p>
                  {labResult.evaluation.missingParameters.length > 0 && (
                    <p className="text-sm text-[#7A512A] mt-2">
                      <strong>Unmeasured parameters (not estimated):</strong>{' '}
                      {labResult.evaluation.missingParameters.join(', ')}
                    </p>
                  )}
                </div>

                {/* Parameter Breakdown Table */}
                <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4]">
                  <h3 className="text-lg font-bold leading-snug text-[#0F1F16] mb-4">
                    Nutrient &amp; Soil Parameter Breakdown
                  </h3>
                  <div className="divide-y divide-[#DFEAE3]">
                    {labResult.evaluation.deficiencies.map((item) => (
                      <div key={item.parameter} className="py-3.5 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="font-semibold text-sm text-[#0F1F16]">
                            {item.parameter}
                          </div>
                          <div className="flex items-center gap-3 text-sm font-mono tabular-nums">
                            <span className="font-semibold text-[#0F1F16]">{item.measuredValue}</span>
                            <span
                              className={`font-sans font-semibold ${
                                item.severity === 'Critical'
                                  ? 'text-[#DC2626]'
                                  : item.severity === 'Moderate'
                                  ? 'text-[#D97706]'
                                  : 'text-[#16A34A]'
                              }`}
                            >
                              {item.rating} ({item.severity})
                            </span>
                          </div>
                        </div>
                        <p className="text-sm text-[#24382C] mt-1">{item.explanation}</p>
                        <p className="text-sm text-[#1B5E3A] mt-1 font-medium">
                          Recommended Action: {item.action}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Innovation Feature B: Soil Improvement Planner */}
                {labResult.evaluation.improvementPlan.length > 0 && (
                  <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4]">
                    <div className="flex items-center gap-2 mb-4">
                      <Wrench className="w-4 h-4 text-[#1B5E3A]" />
                      <h3 className="text-lg font-bold leading-snug text-[#0F1F16]">
                        Soil Improvement Planner
                      </h3>
                    </div>
                    <div className="space-y-4">
                      {labResult.evaluation.improvementPlan.map((step, idx) => (
                        <div key={idx} className="p-4 rounded-lg bg-[#F5F9F6] border border-[#CFDCD4]">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#2B3E33]">
                            <span className="font-semibold text-[#1B5E3A]">
                              {step.priority} Priority · {step.targetParameter}
                            </span>
                            <span>{step.estimatedTimeline}</span>
                          </div>
                          <div className="font-semibold text-sm text-[#0F1F16] mt-1">
                            {step.whatToImprove}
                          </div>
                          <p className="text-sm text-[#24382C] mt-1">
                            <strong>Why it matters:</strong> {step.whyItMatters}
                          </p>
                          <ol className="list-decimal pl-5 mt-2 space-y-1 text-sm text-[#0F1F16]">
                            {step.farmerActionSteps.map((s, si) => (
                              <li key={si}>{s}</li>
                            ))}
                          </ol>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Top Suitable Crops Preview */}
                {labResult.recommendedCrops.length > 0 && (
                  <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4]">
                    <div className="flex items-center gap-2 mb-3">
                      <CheckCircle2 className="w-4 h-4 text-[#1B5E3A]" />
                      <h3 className="text-lg font-bold leading-snug text-[#0F1F16]">
                        Top Suitable Crops for This Soil
                      </h3>
                    </div>
                    <div className="divide-y divide-[#DFEAE3]">
                      {labResult.recommendedCrops.slice(0, 4).map((c) => (
                        <div key={c.crop.name} className="py-3 flex items-start justify-between gap-4">
                          <div>
                            <div className="text-sm font-semibold text-[#0F1F16]">
                              {c.crop.name}{' '}
                              <span className="text-sm font-normal text-[#2B3E33]">
                                · {c.crop.season} · {c.crop.durationDays}
                              </span>
                            </div>
                            <p className="text-sm text-[#24382C] mt-0.5">
                              {c.reasonsMatched[0] || c.crop.nutrientNotes}
                            </p>
                          </div>
                          <div className="text-sm font-mono tabular-nums font-bold text-[#1B5E3A] shrink-0">
                            {c.suitabilityScore}%
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
