import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  ShieldAlert,
  Volume2,
  Languages,
  AlertCircle,
  CheckCircle2,
  Leaf,
  FlaskConical,
  MapPin,
  Video,
  X,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { audioController } from '../lib/audioController';
import AudioPlaybackControls from './AudioPlaybackControls';
import {
  SUPPORTED_LANGUAGES,
  type DiseaseLaunchRequest,
  type LanguageCode,
  type NavSection,
} from '../types';

interface CropDiseaseViewProps {
  language: LanguageCode;
  onNavigate: (section: NavSection) => void;
  onDataUpdated: () => void;
  voiceSpeed?: number;
  launchRequest?: DiseaseLaunchRequest | null;
  onConsumeLaunchRequest?: () => void;
}

interface PossibleDiseaseMatch {
  name: string;
  likelihood: 'Primary Suspect' | 'Secondary Possibility';
  pathogenType: string;
  summary: string;
}

interface CropDiseaseDetectionResult {
  isValidPlantImage: boolean;
  imageQuality: 'Good' | 'Acceptable' | 'Poor';
  cropName: string;
  isHealthy: boolean;
  primaryDiseaseName: string;
  pathogenType: string;
  severityLevel: 'Healthy' | 'Mild' | 'Moderate' | 'Severe' | 'Uncertain';
  severityScorePct: number;
  confidenceLevel: 'High' | 'Moderate' | 'Low / Uncertain';
  confidenceNotes: string;
  possibleDiseases: PossibleDiseaseMatch[];
  observedSymptoms: string[];
  immediatePrecautions: string[];
  organicAndCulturalTreatments: string[];
  chemicalTreatmentGuidance: string[];
  soilAndPreventionConnection: string;
  voiceExplanation: string;
}

export default function CropDiseaseView({
  language,
  onNavigate,
  onDataUpdated,
  voiceSpeed = 1.0,
  launchRequest = null,
  onConsumeLaunchRequest,
}: CropDiseaseViewProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [cropHint, setCropHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CropDiseaseDetectionResult | null>(null);
  const [resultLang, setResultLang] = useState<LanguageCode>(language);

  // Live camera & upload input refs
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const lastConsumedNonceRef = useRef<number>(0);

  // Voice explanation & language state
  const [voiceLang, setVoiceLang] = useState<LanguageCode>(language);
  const [voiceScript, setVoiceScript] = useState('');
  const [voiceClipId, setVoiceClipId] = useState('disease-voice-0');
  const [translatingVoice, setTranslatingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const voiceCacheRef = useRef<Partial<Record<LanguageCode, string>>>({});
  const voiceReqSeqRef = useRef(0);

  // Treatment tab toggle
  const [treatmentTab, setTreatmentTab] = useState<'organic' | 'chemical'>('organic');

  const buildSummaryPayload = (det: CropDiseaseDetectionResult) =>
    `Crop: ${det.cropName}. Condition: ${det.primaryDiseaseName} (${det.pathogenType}). Severity: ${det.severityLevel} (${det.severityScorePct}%). Symptoms: ${det.observedSymptoms.join('; ')}. Precautions: ${det.immediatePrecautions.join('; ')}. Organic care: ${det.organicAndCulturalTreatments.join('; ')}. Chemical guidance: ${det.chemicalTreatmentGuidance.join('; ')}.`;

  const translateVoiceForLanguage = async (
    det: CropDiseaseDetectionResult,
    newLang: LanguageCode
  ) => {
    audioController.stop();
    setVoiceLang(newLang);
    setVoiceError(null);

    const cached = voiceCacheRef.current[newLang];
    if (cached) {
      setVoiceScript(cached);
      setVoiceClipId(`disease-voice-${newLang}-${cached.length}`);
      return;
    }

    const reqSeq = ++voiceReqSeqRef.current;
    setTranslatingVoice(true);
    try {
      const res = await apiRequest<{ explanation: string }>('/api/reports/explain-language', {
        method: 'POST',
        body: { text: buildSummaryPayload(det), language: newLang },
      });
      if (reqSeq !== voiceReqSeqRef.current) return;
      const script = (res.explanation || det.voiceExplanation || buildSummaryPayload(det)).trim();
      voiceCacheRef.current[newLang] = script;
      setVoiceScript(script);
      setVoiceClipId(`disease-voice-${newLang}-${Date.now()}`);
    } catch (err) {
      if (reqSeq !== voiceReqSeqRef.current) return;
      setVoiceError(
        err instanceof Error ? err.message : 'Could not translate voice explanation right now.'
      );
    } finally {
      if (reqSeq === voiceReqSeqRef.current) {
        setTranslatingVoice(false);
      }
    }
  };

  useEffect(() => {
    if (!result) {
      setVoiceLang(language);
    } else if (language !== voiceLang) {
      void translateVoiceForLanguage(result, language);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleStartCamera = async () => {
    setCameraError(null);
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera access is unavailable in this browser. Please upload a photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('Camera permission was denied or no camera was detected. Use Upload Photo below.');
    }
  };

  const runDiseaseDetection = async (targetFile: File, targetLang: LanguageCode) => {
    audioController.stop();
    setLoading(true);
    setError(null);
    setResult(null);
    setVoiceLang(targetLang);
    try {
      const formData = new FormData();
      formData.append('image', targetFile);
      formData.append('language', targetLang);
      if (cropHint.trim()) {
        formData.append('cropHint', cropHint.trim());
      }

      const res = await apiRequest<{ id: number; detection: CropDiseaseDetectionResult }>(
        '/api/disease/detect',
        {
          method: 'POST',
          formData,
        }
      );

      const initialScript = (
        res.detection.voiceExplanation || buildSummaryPayload(res.detection)
      ).trim();
      voiceCacheRef.current = { [targetLang]: initialScript };
      setVoiceError(null);
      setResultLang(targetLang);
      setResult(res.detection);
      setVoiceScript(initialScript);
      setVoiceClipId(`disease-voice-${res.id}-${targetLang}`);
      setTreatmentTab('organic');
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze crop disease image.');
    } finally {
      setLoading(false);
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `crop-scan-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        setFile(capturedFile);
        setPreview(canvas.toDataURL('image/jpeg', 0.9));
        stopCamera();
        void runDiseaseDetection(capturedFile, voiceLang);
      },
      'image/jpeg',
      0.9
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, autoRun = false) => {
    const selected = e.target.files?.[0] || null;
    e.target.value = '';
    setError(null);
    setCameraError(null);
    setResult(null);
    audioController.stop();
    if (!selected) return;
    if (selected.size > 8 * 1024 * 1024) {
      setError('Image exceeds 8 MB. Please select a smaller JPG, PNG, or WebP photo.');
      return;
    }
    stopCamera();
    setFile(selected);
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result));
    reader.readAsDataURL(selected);
    if (autoRun) {
      void runDiseaseDetection(selected, voiceLang);
    }
  };

  // Handle direct launch from Dashboard "AI Crop Disease Detection" modal
  useEffect(() => {
    if (!launchRequest || launchRequest.nonce === lastConsumedNonceRef.current) return;
    lastConsumedNonceRef.current = launchRequest.nonce;

    if (launchRequest.mode === 'camera') {
      void handleStartCamera();
    } else if (launchRequest.mode === 'upload' && launchRequest.file) {
      const incomingFile = launchRequest.file;
      stopCamera();
      setFile(incomingFile);
      setError(null);
      setCameraError(null);
      const reader = new FileReader();
      reader.onload = () => setPreview(String(reader.result));
      reader.readAsDataURL(incomingFile);
      if (launchRequest.autoAnalyze) {
        void runDiseaseDetection(incomingFile, language);
      }
    }

    onConsumeLaunchRequest?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchRequest]);

  const handleDetectDisease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please take a picture or upload a clear plant leaf/fruit photo.');
      return;
    }
    await runDiseaseDetection(file, voiceLang);
  };

  const handleSwitchVoiceLanguage = async (newLang: LanguageCode) => {
    if (!result) {
      audioController.stop();
      setVoiceLang(newLang);
      return;
    }
    await translateVoiceForLanguage(result, newLang);
  };

  const severityColor = (sev: CropDiseaseDetectionResult['severityLevel']) => {
    switch (sev) {
      case 'Healthy':
        return { text: 'text-[#16A34A]', bar: 'bg-[#16A34A]', bg: 'bg-[#F2F8F4] border-[#CFE3D6]' };
      case 'Mild':
        return { text: 'text-[#15803D]', bar: 'bg-[#22C55E]', bg: 'bg-[#F2F8F4] border-[#CFE3D6]' };
      case 'Moderate':
        return { text: 'text-[#B45309]', bar: 'bg-[#D97706]', bg: 'bg-[#FFFBEB] border-[#FDE68A]' };
      case 'Severe':
        return { text: 'text-[#991B1B]', bar: 'bg-[#DC2626]', bg: 'bg-[#FEF2F2] border-[#F5A8A8]' };
      default:
        return { text: 'text-[#2B3E33]', bar: 'bg-[#3B5245]', bg: 'bg-[#F5F9F6] border-[#CFDCD4]' };
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">
          AI Crop Disease Detection
        </h1>
        <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
          Scan with your camera or upload a photo of an affected leaf, stem, or fruit to identify possible diseases, visible symptoms, severity, precautions, and treatments — with voice guidance in your language.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Capture & Upload Panel */}
        <form
          onSubmit={handleDetectDisease}
          className="lg:col-span-5 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4"
        >
          <div className="space-y-3">
            <span className="block text-sm font-semibold text-[#0F1F16]">Plant Image Input</span>

            {/* Two Clear Action Options: Take a Picture vs Upload Picture */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={handleStartCamera}
                  className="px-4 py-2.5 rounded-xl bg-[#EAF4EE] hover:bg-[#D8ECE0] border border-[#1B5E3A] text-sm font-bold text-[#0D331F] flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
                >
                  <Video className="w-4 h-4 text-[#144A2C] shrink-0" />
                  <span>Take a Picture</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-4 py-2.5 rounded-xl border border-[#F5A8A8] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-sm font-semibold text-[#991B1B] flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
                >
                  <X className="w-4 h-4 shrink-0" />
                  <span>Close Camera</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl border border-[#B5C8BC] bg-white hover:bg-[#F2F8F4] text-sm font-semibold text-[#0F1F16] flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
              >
                <Upload className="w-4 h-4 text-[#1B5E3A] shrink-0" />
                <span>Upload Picture</span>
              </button>
            </div>

            {/* Clean gallery/file picker input (no capture attr so users can browse files) */}
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleFileChange(e, false)}
              className="sr-only"
            />
            {/* Native mobile camera fallback when browser getUserMedia is unavailable */}
            <input
              ref={nativeCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handleFileChange(e, true)}
              className="sr-only"
            />
          </div>

          {cameraActive ? (
            <div className="space-y-3">
              <div className="rounded-xl overflow-hidden bg-[#0D331F] aspect-[4/3] relative">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              </div>
              <button
                type="button"
                onClick={handleCaptureFrame}
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white text-sm sm:text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer min-h-[46px]"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>Capture &amp; Analyze Photo</span>
              </button>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => uploadInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  uploadInputRef.current?.click();
                }
              }}
              className="block border border-dashed border-[#B7C9BD] hover:border-[#1B5E3A] rounded-xl p-5 text-center cursor-pointer bg-[#F5F9F6] transition-colors"
            >
              {preview ? (
                <div className="space-y-2.5">
                  <img
                    src={preview}
                    alt="Uploaded crop leaf or plant photo for disease screening"
                    className="max-h-60 mx-auto rounded-lg object-cover"
                  />
                  <div className="text-sm text-[#1B5E3A] font-medium flex items-center justify-center gap-1">
                    <RefreshCw className="w-4 h-4" />
                    <span>Tap to choose a different photo</span>
                  </div>
                </div>
              ) : (
                <div className="py-6 space-y-2">
                  <Upload className="w-8 h-8 text-[#1B5E3A] mx-auto" />
                  <div className="text-sm font-semibold text-[#0F1F16]">
                    Upload Affected Leaf, Stem, or Fruit Photo
                  </div>
                  <div className="text-sm text-[#2B3E33]">
                    JPG, PNG, WebP (max 8 MB) · Capture close-up spots, wilting, or discoloration in natural daylight
                  </div>
                </div>
              )}
            </div>
          )}

          {cameraError && (
            <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-sm text-[#92400E] space-y-2.5">
              <p>{cameraError}</p>
              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                className="px-3.5 py-2 rounded-lg bg-white border border-[#D97706] text-[#92400E] hover:bg-[#FEF3C7] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Open Device Camera Picker</span>
              </button>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">
              Crop Name (Optional — improves accuracy)
            </label>
            <input
              type="text"
              value={cropHint}
              onChange={(e) => setCropHint(e.target.value)}
              placeholder="e.g. Tomato, Paddy, Cotton, Chilli, Groundnut"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F1F16] mb-1">
              Diagnosis &amp; Voice Explanation Language
            </label>
            <select
              value={voiceLang}
              onChange={(e) => setVoiceLang(e.target.value as LanguageCode)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm notranslate"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} — {l.nativeLabel}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !file}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>{loading ? 'Analyzing crop symptoms...' : 'Detect Crop Disease'}</span>
          </button>

          <div className="pt-3 border-t border-[#DFEAE3] text-sm text-[#2B3E33] space-y-1">
            <div className="font-semibold text-[#0F1F16]">Responsible Field Screening</div>
            <p>
              Visual image screening identifies likely diseases and urgent field precautions. Always verify chemical spray dosages with your local Krishi Vigyan Kendra (KVK) or licensed agro-dealer.
            </p>
          </div>
        </form>

        {/* Right Clinical Diagnosis & Voice Explanation Column */}
        <div className="lg:col-span-7 space-y-5">
          {loading ? (
            <div className="p-8 rounded-2xl bg-white border border-[#CFDCD4] flex flex-col items-center justify-center text-center gap-4 min-h-[300px]">
              <div className="w-14 h-14 rounded-2xl bg-[#EAF4EE] text-[#1B5E3A] flex items-center justify-center">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h2 className="text-xl font-bold text-[#0F1F16]">
                  Analyzing Crop Image...
                </h2>
                <p className="text-sm sm:text-[15px] text-[#2B3E33] leading-relaxed">
                  Checking leaf patterns, spots, and stress cues to prepare possible diseases, precautions, treatments, and voice guidance in your selected language.
                </p>
              </div>
            </div>
          ) : !result ? (
            <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
                <img
                  src="/src/assets/images/crop_leaf_health_1796569789833.jpg"
                  alt="Healthy crop leaves inspected in natural daylight"
                  referrerPolicy="no-referrer"
                  className="rounded-lg w-full h-52 object-cover"
                />
                <div className="space-y-2.5">
                  <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">
                    Instant Field Disease Screening
                  </h2>
                  <ul className="text-sm text-[#24382C] space-y-1.5 list-disc pl-4">
                    <li>Possible disease matches (fungal, bacterial, viral, pest, or stress)</li>
                    <li>Observed leaf/fruit symptoms and visual severity assessment</li>
                    <li>Immediate precautions to prevent field-wide spread</li>
                    <li>Organic, cultural, and chemical treatment guidance</li>
                    <li>Spoken voice explanation in your chosen regional language</li>
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Primary Diagnosis & Severity Header Card */}
              <div className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#CFDCD4]">
                  <div>
                    <div className={`text-sm text-[#2B3E33] ${resultLang === language && language !== 'en' ? 'notranslate' : ''}`}>
                      {result.cropName} · {result.pathogenType} · Image Quality: {result.imageQuality}
                    </div>
                    <h2 className="text-xl font-bold text-[#0F1F16] mt-0.5 flex items-center gap-2">
                      {result.isHealthy ? (
                        <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0" />
                      ) : (
                        <ShieldAlert className="w-5 h-5 text-[#B45309] shrink-0" />
                      )}
                      <span className={resultLang === language && language !== 'en' ? 'notranslate' : ''}>
                        {result.primaryDiseaseName}
                      </span>
                    </h2>
                  </div>

                  <div className="text-right">
                    <div className={`text-sm font-bold ${severityColor(result.severityLevel).text}`}>
                      Severity: {result.severityLevel}
                    </div>
                    <div className="text-sm text-[#2B3E33] mt-0.5">
                      Confidence: {result.confidenceLevel}
                    </div>
                  </div>
                </div>

                {/* Visual Affected Area Severity Meter */}
                {result.isValidPlantImage && (
                  <div className={`p-4 rounded-lg border ${severityColor(result.severityLevel).bg} space-y-2`}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[#0F1F16]">
                        Estimated Visual Severity Impact
                      </span>
                      <span className="font-mono tabular-nums font-bold text-[#0F1F16]">
                        {result.severityScorePct}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden border border-black/5">
                      <div
                        className={`h-full rounded-full transition-all ${severityColor(result.severityLevel).bar}`}
                        style={{ width: `${Math.max(4, result.severityScorePct)}%` }}
                      />
                    </div>
                    <p className="text-sm text-[#24382C]">{result.confidenceNotes}</p>
                  </div>
                )}

                {/* Farmer Voice Explanation Box */}
                <div className="p-6 rounded-2xl bg-[#ECF5EF] border border-[#CFE3D6] space-y-3.5">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[#1B5E3A]" />
                    <h3 className="text-lg font-bold leading-snug text-[#0D331F]">
                      Voice Explanation in Your Language
                    </h3>
                  </div>

                  <AudioPlaybackControls
                    clipId={voiceClipId}
                    text={voiceScript}
                    language={voiceLang}
                    label={`${result.cropName} — Disease Guidance`}
                    playbackRate={voiceSpeed}
                    disabled={translatingVoice || !voiceScript}
                  />

                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    <Languages className="w-4 h-4 text-[#2B3E33]" />
                    <span className="text-[#2B3E33] mr-1">Voice Language:</span>
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => handleSwitchVoiceLanguage(l.code)}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer notranslate ${
                          voiceLang === l.code
                            ? 'bg-[#1B5E3A] text-white'
                            : 'bg-white text-[#24382C] hover:text-[#0F1F16] border border-[#B5C8BC]'
                        }`}
                      >
                        {l.nativeLabel}
                      </button>
                    ))}
                  </div>

                  {voiceError && (
                    <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B]">
                      {voiceError}
                    </div>
                  )}

                  <p className="text-sm text-[#0F1F16] leading-relaxed bg-white/80 p-3.5 rounded-lg border border-[#D8E9DF] notranslate">
                    {translatingVoice ? 'Preparing voice explanation in selected language...' : voiceScript}
                  </p>
                </div>

                {/* Possible Diseases Differential List */}
                {result.possibleDiseases.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-lg font-bold leading-snug text-[#0F1F16]">
                      Possible Diseases &amp; Conditions Identified
                    </h3>
                    <div className={`divide-y divide-[#DFEAE3] border border-[#CFDCD4] rounded-lg px-4 ${resultLang === language && language !== 'en' ? 'notranslate' : ''}`}>
                      {result.possibleDiseases.map((item, idx) => (
                        <div key={`${item.name}-${idx}`} className="py-3 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-bold text-[#0F1F16]">{item.name}</div>
                            <div className="text-sm font-medium text-[#2B3E33]">
                              {item.likelihood} · {item.pathogenType}
                            </div>
                          </div>
                          <p className="text-sm text-[#24382C] leading-relaxed">{item.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Symptoms & Precautions 2-Column Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-lg bg-[#F5F9F6] border border-[#CFDCD4] space-y-2">
                    <div className="text-sm font-bold text-[#0F1F16] flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-[#7A512A]" />
                      <span>Observed Symptoms</span>
                    </div>
                    <ul className={`text-sm text-[#24382C] space-y-1.5 list-disc pl-4 leading-relaxed ${resultLang === language && language !== 'en' ? 'notranslate' : ''}`}>
                      {result.observedSymptoms.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-lg bg-[#F5F9F6] border border-[#CFDCD4] space-y-2">
                    <div className="text-sm font-bold text-[#0F1F16] flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-[#1B5E3A]" />
                      <span>Immediate Field Precautions</span>
                    </div>
                    <ul className={`text-sm text-[#24382C] space-y-1.5 list-disc pl-4 leading-relaxed ${resultLang === language && language !== 'en' ? 'notranslate' : ''}`}>
                      {result.immediatePrecautions.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Treatment Plan (Organic/Cultural vs Chemical Guidance) */}
                <div className="space-y-3 pt-2 border-t border-[#DFEAE3]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-bold leading-snug text-[#0F1F16]">
                      Recommended Treatment Steps
                    </h3>
                    <div className="flex flex-wrap gap-1 p-1.5 bg-[#EDF2EE] rounded-xl max-w-full">
                      <button
                        type="button"
                        onClick={() => setTreatmentTab('organic')}
                        className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer min-h-[40px] ${
                          treatmentTab === 'organic'
                            ? 'bg-white text-[#0F1F16] shadow-xs'
                            : 'text-[#2B3E33] hover:text-[#0F1F16]'
                        }`}
                      >
                        Organic &amp; Cultural Care
                      </button>
                      <button
                        type="button"
                        onClick={() => setTreatmentTab('chemical')}
                        className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer min-h-[40px] ${
                          treatmentTab === 'chemical'
                            ? 'bg-white text-[#0F1F16] shadow-xs'
                            : 'text-[#2B3E33] hover:text-[#0F1F16]'
                        }`}
                      >
                        Chemical Guidance
                      </button>
                    </div>
                  </div>

                  {treatmentTab === 'organic' ? (
                    <div className="p-4 rounded-lg bg-[#F2F8F4] border border-[#CFE3D6] space-y-2">
                      <div className="text-sm font-bold text-[#144A2C] flex items-center gap-1.5">
                        <Leaf className="w-4 h-4" />
                        <span>Biological, Botanical &amp; Cultural Management</span>
                      </div>
                      <ul className={`text-sm text-[#0F1F16] space-y-1.5 list-disc pl-4 leading-relaxed ${resultLang === language && language !== 'en' ? 'notranslate' : ''}`}>
                        {result.organicAndCulturalTreatments.map((t, i) => (
                          <li key={i}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-[#F4EFE8] border border-[#D9C8B2] space-y-2">
                      <div className="text-sm font-bold text-[#3B2A1A] flex items-center gap-1.5">
                        <FlaskConical className="w-4 h-4 text-[#7A512A]" />
                        <span>Targeted Spray Guidance (Verify Label Dose With Local KVK / Agro-Dealer)</span>
                      </div>
                      <ul className={`text-sm text-[#3B2A1A] space-y-1.5 list-disc pl-4 leading-relaxed ${resultLang === language && language !== 'en' ? 'notranslate' : ''}`}>
                        {result.chemicalTreatmentGuidance.map((t, i) => (
                          <li key={i}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Soil Connection & Agro-Dealer Action */}
                <div className="pt-4 border-t border-[#DFEAE3] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="text-sm text-[#24382C] leading-relaxed">
                    <strong className="text-[#0F1F16]">Soil Health &amp; Prevention Link:</strong>{' '}
                    <span className={resultLang === language && language !== 'en' ? 'notranslate' : ''}>
                      {result.soilAndPreventionConnection}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('nearby-shops')}
                    className="px-3.5 py-2 rounded-lg border border-[#B5C8BC] hover:bg-[#F2F8F4] text-sm font-semibold text-[#1B5E3A] flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Nearby Agro Dealers</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
