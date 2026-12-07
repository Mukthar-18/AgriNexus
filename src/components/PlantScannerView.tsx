import React, { useState } from 'react';
import { Camera, Upload, AlertCircle, Sprout, Droplets, FlaskConical } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { LanguageCode } from '../types';

interface PlantScannerViewProps {
  language: LanguageCode;
  onDataUpdated: () => void;
}

interface PlantScanApiResult {
  id: number;
  scan: {
    isPlantOrFruit: boolean;
    plantName: string;
    scientificName: string;
    confidenceLevel: 'High' | 'Moderate' | 'Low / Uncertain';
    confidenceNotes: string;
    plantInfo: string;
    fruitInfo: string;
    suitableSoil: string;
    preferredPhMin: number;
    preferredPhMax: number;
    climateIrrigation: string;
    nutrientRequirements: string;
    commonDeficiencies: string[];
    visibleHealthObservations: string;
    farmerSoilCompatibility: string;
  };
}

export default function PlantScannerView({ language, onDataUpdated }: PlantScannerViewProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlantScanApiResult['scan'] | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setError(null);
    setResult(null);
    if (!selected) return;
    if (selected.size > 8 * 1024 * 1024) {
      setError('Image exceeds 8 MB. Please upload a smaller photo.');
      return;
    }
    setFile(selected);
    const reader = new FileReader();
    reader.onload = () => setPreview(String(reader.result));
    reader.readAsDataURL(selected);
  };

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please upload a clear photo of a plant, crop leaf, or fruit.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('language', language);

      const res = await apiRequest<PlantScanApiResult>('/api/plants/scan', {
        method: 'POST',
        formData,
      });
      setResult(res.scan);
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Plant identification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">
          Plant and Fruit Scanner
        </h1>
        <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
          Identify crops, leaves, or fruits from a photograph, review preferred soil &amp; pH ranges, and check compatibility with your saved soil test report.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload Column */}
        <form
          onSubmit={handleScan}
          className="lg:col-span-5 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4"
        >
          <label className="block border border-dashed border-[#B7C9BD] hover:border-[#1B5E3A] rounded-xl p-5 text-center cursor-pointer bg-[#F5F9F6] transition-colors">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={handleFileChange}
              className="sr-only"
            />
            {preview ? (
              <img
                src={preview}
                alt="Selected plant or fruit for scanning"
                className="max-h-60 mx-auto rounded-lg object-cover"
              />
            ) : (
              <div className="py-6 space-y-2">
                <Upload className="w-8 h-8 text-[#1B5E3A] mx-auto" />
                <div className="text-sm font-semibold text-[#0F1F16]">
                  Upload or Capture Plant / Fruit Photo
                </div>
                <div className="text-sm text-[#2B3E33]">
                  JPG, PNG, WebP · Include full leaf, stem, or fruit in natural daylight
                </div>
              </div>
            )}
          </label>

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
            <Camera className="w-4 h-4" />
            <span>{loading ? 'Identifying plant & checking soil...' : 'Identify Plant or Fruit'}</span>
          </button>
        </form>

        {/* Results Column */}
        <div className="lg:col-span-7 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4]">
          {!result ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
              <img
                src="/src/assets/images/crop_leaf_health_1796569789833.jpg"
                alt="Healthy paddy and tomato crop leaves in morning light"
                referrerPolicy="no-referrer"
                className="rounded-lg w-full h-52 object-cover"
              />
              <div className="space-y-2.5">
                <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">What You Will Receive</h2>
                <ul className="text-sm text-[#24382C] space-y-1.5 list-disc pl-4">
                  <li>Botanical name, fruit details, and calibrated confidence disclosure</li>
                  <li>Preferred soil type, pH range, irrigation, and nutrient profile</li>
                  <li>Common deficiency symptoms to watch for in the field</li>
                  <li>Automatic compatibility check against your latest soil test</li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#CFDCD4]">
                <div>
                  <div className="text-sm text-[#2B3E33]">
                    {result.scientificName || 'Botanical Identification'} · Preferred pH{' '}
                    <span className="font-mono tabular-nums font-semibold text-[#0F1F16]">
                      {result.preferredPhMin}–{result.preferredPhMax}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-[#0F1F16] mt-0.5">{result.plantName}</h2>
                </div>
                <div
                  className={`text-sm font-semibold ${
                    result.confidenceLevel === 'High'
                      ? 'text-[#16A34A]'
                      : result.confidenceLevel === 'Moderate'
                      ? 'text-[#D97706]'
                      : 'text-[#DC2626]'
                  }`}
                >
                  Confidence: {result.confidenceLevel}
                </div>
              </div>

              {/* Confidence & Uncertainty Disclosure */}
              <div className="p-3.5 rounded-lg bg-[#F5F9F6] border border-[#CFDCD4] text-sm text-[#24382C] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[#7A512A] shrink-0 mt-0.5" />
                <div>
                  <strong>Confidence &amp; Verification Note:</strong> {result.confidenceNotes}
                </div>
              </div>

              {/* Compatibility with Farmer's Soil */}
              <div className="p-4 rounded-lg bg-[#F2F8F4] border border-[#CFE3D6]">
                <div className="flex items-center gap-2 text-sm font-bold text-[#144A2C] mb-1">
                  <FlaskConical className="w-4 h-4" />
                  <span>Compatibility With Your Saved Soil Report</span>
                </div>
                <p className="text-sm text-[#0F1F16] leading-relaxed">
                  {result.farmerSoilCompatibility}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-sm font-semibold text-[#2B3E33] mb-1">Plant Information</div>
                  <p className="text-sm text-[#0F1F16] leading-relaxed">{result.plantInfo}</p>
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#2B3E33] mb-1">Fruit / Yield Details</div>
                  <p className="text-sm text-[#0F1F16] leading-relaxed">{result.fruitInfo}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#DFEAE3] text-sm">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#2B3E33] mb-1">
                    <Sprout className="w-4 h-4 text-[#1B5E3A]" />
                    <span>Suitable Soil Characteristics</span>
                  </div>
                  <p className="text-sm text-[#24382C] leading-relaxed">{result.suitableSoil}</p>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#2B3E33] mb-1">
                    <Droplets className="w-4 h-4 text-[#1B5E3A]" />
                    <span>Climate &amp; Irrigation</span>
                  </div>
                  <p className="text-sm text-[#24382C] leading-relaxed">
                    {result.climateIrrigation}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[#DFEAE3] space-y-2 text-sm text-[#24382C]">
                <div>
                  <strong className="text-[#0F1F16]">Nutrient Requirements:</strong>{' '}
                  {result.nutrientRequirements}
                </div>
                <div>
                  <strong className="text-[#0F1F16]">Visible Foliage / Health Note:</strong>{' '}
                  {result.visibleHealthObservations}
                </div>
                {result.commonDeficiencies.length > 0 && (
                  <div>
                    <strong className="text-[#0F1F16]">Common Nutrient Deficiencies:</strong>{' '}
                    {result.commonDeficiencies.join(' · ')}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
