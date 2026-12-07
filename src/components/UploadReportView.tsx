import React, { useEffect, useState } from 'react';
import {
  FileUp,
  AlertCircle,
  CheckCircle2,
  Download,
  Languages,
  FileText,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { audioController } from '../lib/audioController';
import AudioPlaybackControls from './AudioPlaybackControls';
import { downloadSoilHealthPdf } from '../lib/pdf';
import {
  SUPPORTED_LANGUAGES,
  type CropSuitabilityEvaluation,
  type FertilizerPlan,
  type LanguageCode,
  type SoilEvaluationResult,
  type UserProfile,
} from '../types';

interface UploadReportViewProps {
  user: UserProfile;
  language: LanguageCode;
  onDataUpdated: () => void;
  voiceSpeed?: number;
}

interface ReportUploadResponse {
  id: number;
  filename: string;
  extracted: {
    documentLooksLikeSoilReport: boolean;
    labName: string | null;
    sampleDate: string | null;
    plotOrLocation: string | null;
    ph: number | null;
    nitrogen_kg_ha: number | null;
    phosphorus_kg_ha: number | null;
    potassium_kg_ha: number | null;
    organic_carbon_pct: number | null;
    ec_ds_m: number | null;
    soil_texture: string | null;
    additionalMicronutrients: string[];
    missingOrUnreadableFields: string[];
    ocrConfidenceNotes: string;
    farmerFriendlySummary: string;
    regionalLanguageExplanation: string;
  };
  evaluation: SoilEvaluationResult;
  cropSuitability: {
    recommended: CropSuitabilityEvaluation[];
    needsImprovement: CropSuitabilityEvaluation[];
    avoid: CropSuitabilityEvaluation[];
  };
  fertilizerPlan: FertilizerPlan;
}

export default function UploadReportView({
  user,
  language,
  onDataUpdated,
  voiceSpeed = 1.0,
}: UploadReportViewProps) {
  const [file, setFile] = useState<File | null>(null);
  const [targetLang, setTargetLang] = useState<LanguageCode>(language);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setTargetLang(language);
  }, [language]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReportUploadResponse | null>(null);

  // Farmer verification editable form (for missing or OCR-unreadable values)
  const [editPh, setEditPh] = useState('');
  const [editN, setEditN] = useState('');
  const [editP, setEditP] = useState('');
  const [editK, setEditK] = useState('');
  const [editOc, setEditOc] = useState('');
  const [editEc, setEditEc] = useState('');
  const [editTexture, setEditTexture] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifiedMsg, setVerifiedMsg] = useState<string | null>(null);

  // Regional explanation state
  const [regionalText, setRegionalText] = useState('');
  const [reportClipId, setReportClipId] = useState('report-audio-0');
  const [translating, setTranslating] = useState(false);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setError(null);
    if (!selected) return;
    if (selected.size > 8 * 1024 * 1024) {
      setError('File exceeds 8 MB limit. Please upload a smaller PDF, JPG, or PNG.');
      return;
    }
    setFile(selected);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a PDF, JPG, or PNG soil test report.');
      return;
    }
    audioController.stop();
    setUploading(true);
    setError(null);
    setVerifiedMsg(null);
    try {
      const formData = new FormData();
      formData.append('report', file);
      formData.append('language', targetLang);

      const res = await apiRequest<ReportUploadResponse>('/api/reports/upload', {
        method: 'POST',
        formData,
      });

      setResult(res);
      setEditPh(res.extracted.ph != null ? String(res.extracted.ph) : '');
      setEditN(res.extracted.nitrogen_kg_ha != null ? String(res.extracted.nitrogen_kg_ha) : '');
      setEditP(res.extracted.phosphorus_kg_ha != null ? String(res.extracted.phosphorus_kg_ha) : '');
      setEditK(res.extracted.potassium_kg_ha != null ? String(res.extracted.potassium_kg_ha) : '');
      setEditOc(res.extracted.organic_carbon_pct != null ? String(res.extracted.organic_carbon_pct) : '');
      setEditEc(res.extracted.ec_ds_m != null ? String(res.extracted.ec_ds_m) : '');
      setEditTexture(res.extracted.soil_texture || '');
      setRegionalText(res.extracted.regionalLanguageExplanation || res.extracted.farmerFriendlySummary);
      setReportClipId(`report-audio-${res.id}-${targetLang}`);
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report OCR failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleVerifyValues = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    setVerifying(true);
    setError(null);
    setVerifiedMsg(null);
    try {
      const res = await apiRequest<{
        verified: boolean;
        evaluation: SoilEvaluationResult;
        cropSuitability: ReportUploadResponse['cropSuitability'];
        fertilizerPlan: FertilizerPlan;
      }>(`/api/reports/${result.id}/verify`, {
        method: 'POST',
        body: {
          ph: editPh.trim() === '' ? null : Number(editPh),
          nitrogen_kg_ha: editN.trim() === '' ? null : Number(editN),
          phosphorus_kg_ha: editP.trim() === '' ? null : Number(editP),
          potassium_kg_ha: editK.trim() === '' ? null : Number(editK),
          organic_carbon_pct: editOc.trim() === '' ? null : Number(editOc),
          ec_ds_m: editEc.trim() === '' ? null : Number(editEc),
          soil_texture: editTexture.trim() || null,
        },
      });
      setResult((prev) =>
        prev
          ? {
              ...prev,
              evaluation: res.evaluation,
              cropSuitability: res.cropSuitability,
              fertilizerPlan: res.fertilizerPlan,
            }
          : prev
      );
      setVerifiedMsg('Parameters verified and saved to your official Lab Soil History.');
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save verified parameters.');
    } finally {
      setVerifying(false);
    }
  };

  const handleChangeExplanationLanguage = async (newLang: LanguageCode) => {
    audioController.stop();
    setTargetLang(newLang);
    if (!result) return;
    setTranslating(true);
    try {
      const res = await apiRequest<{ explanation: string }>('/api/reports/explain-language', {
        method: 'POST',
        body: {
          text: `${result.extracted.farmerFriendlySummary} ${result.evaluation.summary}`,
          language: newLang,
        },
      });
      setRegionalText(res.explanation);
      setReportClipId(`report-audio-${result.id}-${newLang}-${Date.now()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to translate explanation.');
    } finally {
      setTranslating(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!result) return;
    downloadSoilHealthPdf({
      farmerName: user.full_name,
      location: `${user.district}, ${user.state_region}`,
      plotName: result.extracted.plotOrLocation || result.filename,
      sourceLabel: `Uploaded Soil Report OCR (${result.extracted.labName || 'Soil Testing Lab'})`,
      dateLabel: result.extracted.sampleDate || new Date().toLocaleDateString('en-IN'),
      score: result.evaluation.score,
      methodology: result.evaluation.methodology,
      summary: `${result.extracted.farmerFriendlySummary} ${result.evaluation.summary}`,
      parameters: {
        ph: editPh ? Number(editPh) : null,
        nitrogen_kg_ha: editN ? Number(editN) : null,
        phosphorus_kg_ha: editP ? Number(editP) : null,
        potassium_kg_ha: editK ? Number(editK) : null,
        organic_carbon_pct: editOc ? Number(editOc) : null,
        ec_ds_m: editEc ? Number(editEc) : null,
        soil_texture: editTexture || null,
      },
      deficiencies: result.evaluation.deficiencies,
      improvementPlan: result.evaluation.improvementPlan,
      recommendedCrops: result.cropSuitability.recommended,
      fertilizerPlan: result.fertilizerPlan,
    });
    try {
      await apiRequest('/api/reports/pdf-log', {
        method: 'POST',
        body: {
          title: `OCR Report — ${result.filename}`,
          reportType: 'uploaded_report_ocr',
          referenceId: result.id,
        },
      });
      onDataUpdated();
    } catch {
      // Downloaded cleanly
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">
          Upload Soil Test Report (OCR)
        </h1>
        <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
          Upload a PDF, JPG, or PNG soil health card. Missing or unreadable parameters are flagged for your confirmation rather than invented.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload Panel */}
        <form
          onSubmit={handleUpload}
          className="lg:col-span-5 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1.5">
              Farmer Explanation Language
            </label>
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value as LanguageCode)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm notranslate"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} — {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          <label className="block border border-dashed border-[#B7C9BD] hover:border-[#1B5E3A] rounded-xl p-6 text-center cursor-pointer bg-[#F5F9F6] transition-colors">
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={handleFileSelect}
              className="sr-only"
            />
            <FileUp className="w-8 h-8 text-[#1B5E3A] mx-auto mb-2" />
            <div className="text-sm font-semibold text-[#0F1F16]">
              {file ? file.name : 'Choose Soil Report (PDF, JPG, PNG)'}
            </div>
            <div className="text-sm text-[#2B3E33] mt-1">
              {file
                ? `${(file.size / 1024).toFixed(0)} KB · Ready for OCR extraction`
                : 'Maximum file size 8 MB · Indian Soil Health Cards & private lab reports supported'}
            </div>
          </label>

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={uploading || !file}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white font-semibold text-sm cursor-pointer"
          >
            {uploading ? 'Extracting parameters via OCR...' : 'Extract & Explain Soil Report'}
          </button>

          <div className="pt-3 border-t border-[#DFEAE3] text-sm text-[#2B3E33] space-y-1">
            <div className="font-semibold text-[#0F1F16]">OCR Accuracy Guarantee</div>
            <p>
              If any value (pH, N, P, K, OC, or EC) is smudged, cropped, or absent on your lab sheet,
              AgriNexcus leaves it blank and asks you to verify it before finalizing fertilizer dosages.
            </p>
          </div>
        </form>

        {/* Extracted Results + Verification Panel */}
        <div className="lg:col-span-7 space-y-5">
          {!result ? (
            <div className="p-8 rounded-xl bg-white border border-[#CFDCD4] text-center space-y-3">
              <FileText className="w-8 h-8 text-[#1B5E3A] mx-auto" />
              <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">No Report Parsed Yet</h2>
              <p className="text-sm text-[#2B3E33] max-w-md mx-auto">
                Upload your soil testing laboratory report on the left to extract soil parameters,
                review crop suitability, listen to a regional-language audio summary, and download a PDF report.
              </p>
            </div>
          ) : (
            <>
              {/* Farmer-Friendly Regional Explanation + Audio Player (Innovation D) */}
              <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm text-[#2B3E33]">
                      {result.extracted.labName || 'Uploaded Soil Report'} ·{' '}
                      {result.extracted.sampleDate || 'Date not listed'}
                    </div>
                    <h2 className="text-xl font-bold leading-snug text-[#0F1F16] mt-0.5">
                      Farmer-Friendly Report Explanation
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="px-3.5 py-2 rounded-lg border border-[#B5C8BC] text-[#0F1F16] hover:bg-[#F2F8F4] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#1B5E3A]" />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>

                <AudioPlaybackControls
                  clipId={reportClipId}
                  text={regionalText}
                  language={targetLang}
                  label="Soil Report Explanation"
                  playbackRate={voiceSpeed}
                  disabled={translating || !regionalText}
                />

                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Languages className="w-4 h-4 text-[#2B3E33]" />
                  <span className="text-[#2B3E33]">Switch explanation language:</span>
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => handleChangeExplanationLanguage(l.code)}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer notranslate ${
                        targetLang === l.code
                          ? 'bg-[#1B5E3A] text-white'
                          : 'bg-[#DFEAE3] text-[#24382C] hover:text-[#0F1F16]'
                      }`}
                    >
                      {l.nativeLabel}
                    </button>
                  ))}
                </div>

                <div className="p-4 rounded-lg bg-[#F2F8F4] border border-[#CFE3D6] text-sm text-[#0F1F16] leading-relaxed notranslate">
                  {translating ? 'Translating report summary...' : regionalText}
                </div>

                <p className="text-sm text-[#2B3E33]">
                  <strong>OCR Notes:</strong> {result.extracted.ocrConfidenceNotes}
                </p>
              </div>

              {/* Farmer Parameter Verification Form */}
              <form
                onSubmit={handleVerifyValues}
                className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold leading-snug text-[#0F1F16]">
                      Verify Extracted Soil Parameters
                    </h3>
                    <p className="text-sm text-[#2B3E33] mt-0.5">
                      Confirm or fill any values that OCR could not read from your sheet.
                    </p>
                  </div>
                  <div className="text-sm font-mono tabular-nums font-bold text-[#1B5E3A]">
                    {result.evaluation.score != null
                      ? `Score: ${result.evaluation.score}/100`
                      : 'Needs Lab Values'}
                  </div>
                </div>

                {result.extracted.missingOrUnreadableFields.length > 0 && (
                  <div className="p-3.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-sm text-[#92400E] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>Missing or unreadable in uploaded file:</strong>{' '}
                      {result.extracted.missingOrUnreadableFields.join(', ')}. Please enter these
                      values from your printed lab card if available.
                    </div>
                  </div>
                )}

                {verifiedMsg && (
                  <div className="p-3.5 rounded-lg bg-[#F2F8F4] border border-[#BFE0CB] text-sm text-[#144A2C] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{verifiedMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-sm font-medium text-[#0F1F16] mb-1">Soil pH</label>
                    <input
                      type="number"
                      step="0.1"
                      value={editPh}
                      onChange={(e) => setEditPh(e.target.value)}
                      placeholder="Not detected"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0F1F16] mb-1">Nitrogen (kg/ha)</label>
                    <input
                      type="number"
                      step="1"
                      value={editN}
                      onChange={(e) => setEditN(e.target.value)}
                      placeholder="Not detected"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0F1F16] mb-1">Phosphorus (kg/ha)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={editP}
                      onChange={(e) => setEditP(e.target.value)}
                      placeholder="Not detected"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0F1F16] mb-1">Potassium (kg/ha)</label>
                    <input
                      type="number"
                      step="1"
                      value={editK}
                      onChange={(e) => setEditK(e.target.value)}
                      placeholder="Not detected"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0F1F16] mb-1">Organic Carbon (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editOc}
                      onChange={(e) => setEditOc(e.target.value)}
                      placeholder="Not detected"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0F1F16] mb-1">EC (dS/m)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={editEc}
                      onChange={(e) => setEditEc(e.target.value)}
                      placeholder="Not detected"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#0F1F16] mb-1">Soil Texture</label>
                  <input
                    type="text"
                    value={editTexture}
                    onChange={(e) => setEditTexture(e.target.value)}
                    placeholder="e.g. Red Loam, Black Cotton, Alluvial"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={verifying}
                  className="px-4 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm font-semibold cursor-pointer"
                >
                  {verifying ? 'Saving Verified Report...' : 'Confirm & Save Verified Parameters'}
                </button>
              </form>

              {/* Crop Suitability Summary */}
              {result.cropSuitability.recommended.length > 0 && (
                <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4]">
                  <h3 className="text-lg font-bold leading-snug text-[#0F1F16] mb-3">
                    Crop Suitability From This Report
                  </h3>
                  <div className="divide-y divide-[#DFEAE3]">
                    {result.cropSuitability.recommended.slice(0, 4).map((c) => (
                      <div key={c.crop.name} className="py-2.5 flex items-center justify-between text-sm">
                        <div>
                          <span className="font-semibold text-[#0F1F16]">{c.crop.name}</span>
                          <span className="text-sm text-[#2B3E33] ml-2">
                            {c.reasonsMatched[0]}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-[#1B5E3A]">
                          {c.suitabilityScore}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
