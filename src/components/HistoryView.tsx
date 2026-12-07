import React, { useMemo, useState } from 'react';
import {
  History,
  ArrowUpRight,
  ArrowDownRight,
  Download,
  Search,
  GitCompare,
  FileText,
  Camera,
  TrendingUp,
  ShieldAlert,
  FlaskConical,
  Sprout,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { downloadSoilHealthPdf, downloadTestReportPdf } from '../lib/pdf';
import { apiRequest } from '../lib/api';
import type {
  DiseaseDetectionRecord,
  HistoryOverview,
  PlantScanRecord,
  ProfitCalculationRecord,
  SoilAnalysisRecord,
  UploadedReportRecord,
  UserProfile,
} from '../types';

interface HistoryViewProps {
  user: UserProfile;
  history: HistoryOverview | null;
  onRefresh: () => void;
}

type HistoryTab = 'all' | 'soil' | 'reports' | 'diseases' | 'plants' | 'crops' | 'profit' | 'pdfs';

interface UnifiedTestItem {
  key: string;
  category:
    | 'Soil Analysis'
    | 'OCR Soil Report'
    | 'Crop Disease Check'
    | 'Plant & Fruit Scan'
    | 'Crop Recommendation'
    | 'Profit & Market Analysis';
  testName: string;
  createdAt: string;
  resultBadge: string;
  resultTone: 'green' | 'amber' | 'red' | 'neutral';
  resultSummary: string;
  searchText: string;
  onDownloadPdf: () => void;
}

export default function HistoryView({ user, history, onRefresh }: HistoryViewProps) {
  const [tab, setTab] = useState<HistoryTab>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const locationLabel = `${user.district}, ${user.state_region}`;

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const logPdfExport = async (title: string, reportType: string, referenceId: number) => {
    try {
      await apiRequest('/api/reports/pdf-log', {
        method: 'POST',
        body: { title, reportType, referenceId },
      });
      onRefresh();
    } catch {
      // Download already completed locally
    }
  };

  const handleExportSoilPdf = async (record: SoilAnalysisRecord) => {
    downloadSoilHealthPdf({
      farmerName: user.full_name,
      location: locationLabel,
      plotName: record.plot_name,
      sourceLabel: record.source_type.replace('_', ' '),
      dateLabel: formatDate(record.created_at),
      score: record.assessment_score,
      methodology: record.score_methodology || 'ICAR Soil Health Card weighted evaluation.',
      summary: record.soil_condition_summary || 'Archived soil analysis record.',
      parameters: {
        ph: record.ph,
        nitrogen_kg_ha: record.nitrogen_kg_ha,
        phosphorus_kg_ha: record.phosphorus_kg_ha,
        potassium_kg_ha: record.potassium_kg_ha,
        organic_carbon_pct: record.organic_carbon_pct,
        ec_ds_m: record.ec_ds_m,
        soil_texture: record.soil_texture,
      },
      deficiencies: record.deficiencies || [],
      improvementPlan: record.improvement_plan || [],
    });
    await logPdfExport(`Soil Test — ${record.plot_name}`, 'soil_analysis', record.id);
  };

  const handleExportOcrPdf = async (record: UploadedReportRecord) => {
    const params = record.extracted_parameters || {};
    const metricEntries: Array<[string, string]> = Object.entries(params)
      .filter(([, val]) => val !== null && val !== undefined && String(val).trim() !== '')
      .map(([k, val]) => [k.replace(/_/g, ' ').toUpperCase(), String(val)]);

    downloadTestReportPdf({
      reportCategory: 'OCR Soil Report Analysis',
      testName: record.original_filename,
      farmerName: user.full_name,
      location: locationLabel,
      dateLabel: formatDate(record.created_at),
      resultHeadline: record.verified_by_farmer
        ? 'Status: Farmer Verified Lab Report'
        : 'Status: Extracted via OCR (Awaiting Verification)',
      summary: record.ai_summary || 'Uploaded laboratory soil report analyzed by AgriNexcus.',
      metrics: [
        ['File Name', record.original_filename],
        ['OCR Status', record.ocr_status],
        ['File Size', `${(record.file_size_bytes / 1024).toFixed(0)} KB`],
        ...metricEntries,
      ],
      sections: [
        ...(record.missing_fields.length > 0
          ? [{ heading: 'Missing / Unreadable Fields Requested for Verification', items: record.missing_fields }]
          : []),
        ...(record.regional_explanation
          ? [{ heading: `Regional Language Explanation (${record.regional_language})`, items: [record.regional_explanation] }]
          : []),
      ],
      filenameSlug: `ocr-report-${record.id}-${record.original_filename}`,
    });
    await logPdfExport(`OCR Report — ${record.original_filename}`, 'ocr_report', record.id);
  };

  const handleExportDiseasePdf = async (record: DiseaseDetectionRecord) => {
    downloadTestReportPdf({
      reportCategory: 'AI Crop Disease Detection Report',
      testName: `${record.crop_name} — ${record.disease_name}`,
      farmerName: user.full_name,
      location: locationLabel,
      dateLabel: formatDate(record.created_at),
      resultHeadline: `Severity: ${record.severity_level} (${record.severity_score_pct}%) · Confidence: ${record.confidence_level}`,
      summary: record.voice_explanation || 'Visual field disease screening completed.',
      metrics: [
        ['Crop Inspected', record.crop_name],
        ['Identified Condition', record.disease_name],
        ['Pathogen / Cause Type', record.pathogen_type || 'Visual Field Check'],
        ['Severity Level', `${record.severity_level} (${record.severity_score_pct}%)`],
        ['Confidence Level', record.confidence_level],
      ],
      sections: [
        { heading: 'Observed Symptoms', items: record.symptoms || [] },
        { heading: 'Immediate Field Precautions', items: record.precautions || [] },
        { heading: 'Organic & Cultural Treatments', items: record.organic_treatments || [] },
        { heading: 'Chemical Treatment Guidance', items: record.chemical_treatments || [] },
      ],
      filenameSlug: `disease-check-${record.id}-${record.crop_name}`,
    });
    await logPdfExport(`Disease Check — ${record.crop_name} (${record.disease_name})`, 'disease_detection', record.id);
  };

  const handleExportPlantPdf = async (record: PlantScanRecord) => {
    downloadTestReportPdf({
      reportCategory: 'Plant & Fruit Identification Report',
      testName: `${record.plant_name} (${record.scientific_name})`,
      farmerName: user.full_name,
      location: locationLabel,
      dateLabel: formatDate(record.created_at),
      resultHeadline: `Identification Confidence: ${record.confidence_level}`,
      summary: record.farmer_soil_compatibility || record.plant_info,
      metrics: [
        ['Common Name', record.plant_name],
        ['Scientific Name', record.scientific_name],
        ['Suitable Soil', record.suitable_soil],
        ['Preferred pH Range', `${record.preferred_ph_min} – ${record.preferred_ph_max}`],
      ],
      sections: [
        { heading: 'Plant Overview', items: [record.plant_info].filter(Boolean) },
        { heading: 'Fruit / Produce Details', items: [record.fruit_info].filter(Boolean) },
        { heading: 'Compatibility With Your Saved Soil', items: [record.farmer_soil_compatibility].filter(Boolean) },
        { heading: 'Confidence Notes', items: [record.confidence_notes].filter(Boolean) },
      ],
      filenameSlug: `plant-scan-${record.id}-${record.plant_name}`,
    });
    await logPdfExport(`Plant Scan — ${record.plant_name}`, 'plant_scan', record.id);
  };

  const handleExportCropRecPdf = async (
    record: NonNullable<HistoryOverview['cropRecommendations']>[number]
  ) => {
    const recItems = (record.recommended_crops || []).map(
      (c) => `${c.crop.name} (${c.suitabilityScore}/100 — ${c.verdict}): ${c.reasonsMatched.join(' ')}`
    );
    const impItems = (record.needs_improvement_crops || []).map(
      (c) => `${c.crop.name} (${c.suitabilityScore}/100): ${c.requiredImprovements.join(' ')}`
    );
    const avoidItems = (record.avoid_crops || []).map(
      (c) => `${c.crop.name} (${c.suitabilityScore}/100): ${c.limitingFactors.join(' ')}`
    );

    downloadTestReportPdf({
      reportCategory: 'Crop Recommendation Report',
      testName: `Crop Suitability Plan — ${record.soil_type} (${record.region})`,
      farmerName: user.full_name,
      location: locationLabel,
      dateLabel: formatDate(record.created_at),
      resultHeadline: `${record.recommended_crops.length} Recommended · ${record.needs_improvement_crops.length} Needs Soil Prep · ${record.avoid_crops.length} Avoid`,
      summary: `Generated for ${record.soil_type} soil under ${record.climate} climate and ${record.water_availability} water availability.`,
      metrics: [
        ['Soil Type', record.soil_type],
        ['Climate', record.climate],
        ['Water Availability', record.water_availability],
        ['Region', record.region],
      ],
      sections: [
        { heading: 'Recommended Crops', items: recItems },
        { heading: 'Crops Requiring Soil Improvement', items: impItems },
        { heading: 'Crops to Avoid Under Supplied Conditions', items: avoidItems },
      ],
      filenameSlug: `crop-plan-${record.id}-${record.soil_type}`,
    });
    await logPdfExport(`Crop Plan — ${record.soil_type}`, 'crop_recommendation', record.id);
  };

  const handleExportProfitPdf = async (record: ProfitCalculationRecord) => {
    const profitSign = record.estimated_profit >= 0 ? '+' : '-';
    downloadTestReportPdf({
      reportCategory: 'Crop Profit & Market Analysis Report',
      testName: `${record.crop_name} (${record.area_acres} Acres)`,
      farmerName: user.full_name,
      location: locationLabel,
      dateLabel: formatDate(record.created_at),
      resultHeadline: `Estimated Net Profit: ${profitSign}₹${Math.abs(record.estimated_profit).toLocaleString('en-IN')}`,
      summary: `Expected revenue ₹${record.expected_revenue.toLocaleString('en-IN')} minus total cultivation cost ₹${record.total_cost.toLocaleString('en-IN')} at ${record.market_location}.`,
      metrics: [
        ['Crop & Area', `${record.crop_name} · ${record.area_acres} Acres`],
        ['Expected Yield', `${record.expected_yield_quintals} quintals`],
        ['Selling Price', `₹${record.selling_price_per_quintal.toLocaleString('en-IN')} / quintal`],
        ['Market & Source', `${record.market_location} (${record.market_source})`],
        ['Seed Cost', `₹${record.seed_cost.toLocaleString('en-IN')}`],
        ['Fertilizer Cost', `₹${record.fertilizer_cost.toLocaleString('en-IN')}`],
        ['Labour Cost', `₹${record.labour_cost.toLocaleString('en-IN')}`],
        ['Irrigation Cost', `₹${record.irrigation_cost.toLocaleString('en-IN')}`],
        ['Other Costs', `₹${record.other_cost.toLocaleString('en-IN')}`],
        ['Total Cost', `₹${record.total_cost.toLocaleString('en-IN')}`],
        ['Expected Revenue', `₹${record.expected_revenue.toLocaleString('en-IN')}`],
        ['Estimated Net Profit', `${profitSign}₹${Math.abs(record.estimated_profit).toLocaleString('en-IN')}`],
      ],
      filenameSlug: `profit-plan-${record.id}-${record.crop_name}`,
    });
    await logPdfExport(`Profit Plan — ${record.crop_name} (${record.area_acres} ac)`, 'profit_analysis', record.id);
  };

  // Unified chronological list of ALL conducted tests across every AgriNexcus module
  const allConductedTests = useMemo<UnifiedTestItem[]>(() => {
    const items: UnifiedTestItem[] = [];

    for (const rec of history?.soilAnalyses || []) {
      const scoreLabel =
        rec.assessment_score != null ? `Score ${rec.assessment_score}/100` : 'Photo Preliminary';
      const tone: UnifiedTestItem['resultTone'] =
        rec.assessment_score == null
          ? 'neutral'
          : rec.assessment_score >= 70
          ? 'green'
          : rec.assessment_score >= 45
          ? 'amber'
          : 'red';
      items.push({
        key: `soil-${rec.id}`,
        category: 'Soil Analysis',
        testName: rec.plot_name,
        createdAt: rec.created_at,
        resultBadge: scoreLabel,
        resultTone: tone,
        resultSummary: `pH ${rec.ph ?? '—'} · N ${rec.nitrogen_kg_ha ?? '—'} · P ${rec.phosphorus_kg_ha ?? '—'} · K ${rec.potassium_kg_ha ?? '—'} kg/ha${rec.soil_texture ? ` · ${rec.soil_texture}` : ''}`,
        searchText: `soil analysis ${rec.plot_name} ${rec.soil_texture || ''} ${rec.source_type}`.toLowerCase(),
        onDownloadPdf: () => void handleExportSoilPdf(rec),
      });
    }

    for (const rep of history?.uploadedReports || []) {
      items.push({
        key: `ocr-${rep.id}`,
        category: 'OCR Soil Report',
        testName: rep.original_filename,
        createdAt: rep.created_at,
        resultBadge: rep.verified_by_farmer ? 'Farmer Verified' : 'OCR Extracted',
        resultTone: rep.verified_by_farmer ? 'green' : 'amber',
        resultSummary: rep.ai_summary || 'Laboratory soil report parsed via OCR.',
        searchText: `ocr report lab ${rep.original_filename} ${rep.ai_summary || ''}`.toLowerCase(),
        onDownloadPdf: () => void handleExportOcrPdf(rep),
      });
    }

    for (const d of history?.diseaseDetections || []) {
      const tone: UnifiedTestItem['resultTone'] =
        d.severity_level === 'Severe'
          ? 'red'
          : d.severity_level === 'Moderate'
          ? 'amber'
          : 'green';
      items.push({
        key: `disease-${d.id}`,
        category: 'Crop Disease Check',
        testName: `${d.crop_name} — ${d.disease_name}`,
        createdAt: d.created_at,
        resultBadge: `${d.severity_level} (${d.severity_score_pct}%)`,
        resultTone: tone,
        resultSummary:
          d.voice_explanation ||
          `${d.pathogen_type || 'Visual screening'} · Confidence: ${d.confidence_level}`,
        searchText: `disease ${d.crop_name} ${d.disease_name} ${d.pathogen_type || ''} ${d.severity_level}`.toLowerCase(),
        onDownloadPdf: () => void handleExportDiseasePdf(d),
      });
    }

    for (const p of history?.plantScans || []) {
      items.push({
        key: `plant-${p.id}`,
        category: 'Plant & Fruit Scan',
        testName: `${p.plant_name} (${p.scientific_name})`,
        createdAt: p.created_at,
        resultBadge: `Confidence: ${p.confidence_level}`,
        resultTone: 'green',
        resultSummary:
          p.farmer_soil_compatibility || `Preferred pH ${p.preferred_ph_min}–${p.preferred_ph_max}`,
        searchText: `plant fruit scan ${p.plant_name} ${p.scientific_name} ${p.suitable_soil}`.toLowerCase(),
        onDownloadPdf: () => void handleExportPlantPdf(p),
      });
    }

    for (const c of history?.cropRecommendations || []) {
      const topCrops = (c.recommended_crops || [])
        .slice(0, 3)
        .map((x) => x.crop.name)
        .join(', ');
      items.push({
        key: `crop-${c.id}`,
        category: 'Crop Recommendation',
        testName: `${c.soil_type} · ${c.region}`,
        createdAt: c.created_at,
        resultBadge: `${c.recommended_crops.length} Recommended`,
        resultTone: c.recommended_crops.length > 0 ? 'green' : 'amber',
        resultSummary: topCrops
          ? `Top matches: ${topCrops} (${c.climate}, ${c.water_availability} water)`
          : `${c.climate} climate · ${c.water_availability} water availability`,
        searchText: `crop recommendation ${c.soil_type} ${c.region} ${topCrops}`.toLowerCase(),
        onDownloadPdf: () => void handleExportCropRecPdf(c),
      });
    }

    for (const pr of history?.profitCalculations || []) {
      const sign = pr.estimated_profit >= 0 ? '+' : '-';
      items.push({
        key: `profit-${pr.id}`,
        category: 'Profit & Market Analysis',
        testName: `${pr.crop_name} (${pr.area_acres} Acres)`,
        createdAt: pr.created_at,
        resultBadge: `${sign}₹${Math.abs(pr.estimated_profit).toLocaleString('en-IN')}`,
        resultTone: pr.estimated_profit >= 0 ? 'green' : 'red',
        resultSummary: `Revenue ₹${pr.expected_revenue.toLocaleString('en-IN')} − Cost ₹${pr.total_cost.toLocaleString('en-IN')} · ${pr.market_location}`,
        searchText: `profit market ${pr.crop_name} ${pr.market_location}`.toLowerCase(),
        onDownloadPdf: () => void handleExportProfitPdf(pr),
      });
    }

    return items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, user]);

  const labRecords = useMemo(
    () => (history?.soilAnalyses || []).filter((s) => s.source_type !== 'image_preliminary'),
    [history]
  );

  // Before & After Soil Comparison selectors (default oldest vs newest lab test)
  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');

  const resolvedAfter: SoilAnalysisRecord | null = useMemo(() => {
    if (labRecords.length === 0) return null;
    if (afterId) return labRecords.find((r) => String(r.id) === afterId) || labRecords[0];
    return labRecords[0];
  }, [labRecords, afterId]);

  const resolvedBefore: SoilAnalysisRecord | null = useMemo(() => {
    if (labRecords.length < 2) return null;
    if (beforeId) return labRecords.find((r) => String(r.id) === beforeId) || labRecords[labRecords.length - 1];
    return labRecords[labRecords.length - 1];
  }, [labRecords, beforeId]);

  const comparisonChartData = useMemo(() => {
    if (!resolvedBefore || !resolvedAfter) return [];
    return [
      {
        metric: 'Score',
        Before: resolvedBefore.assessment_score ?? 0,
        After: resolvedAfter.assessment_score ?? 0,
      },
      {
        metric: 'pH ×10',
        Before: resolvedBefore.ph != null ? Math.round(resolvedBefore.ph * 10) : 0,
        After: resolvedAfter.ph != null ? Math.round(resolvedAfter.ph * 10) : 0,
      },
      {
        metric: 'OC ×100',
        Before: resolvedBefore.organic_carbon_pct != null ? Math.round(resolvedBefore.organic_carbon_pct * 100) : 0,
        After: resolvedAfter.organic_carbon_pct != null ? Math.round(resolvedAfter.organic_carbon_pct * 100) : 0,
      },
      {
        metric: 'N / 5',
        Before: resolvedBefore.nitrogen_kg_ha != null ? Math.round(resolvedBefore.nitrogen_kg_ha / 5) : 0,
        After: resolvedAfter.nitrogen_kg_ha != null ? Math.round(resolvedAfter.nitrogen_kg_ha / 5) : 0,
      },
      {
        metric: 'P ×3',
        Before: resolvedBefore.phosphorus_kg_ha != null ? Math.round(resolvedBefore.phosphorus_kg_ha * 3) : 0,
        After: resolvedAfter.phosphorus_kg_ha != null ? Math.round(resolvedAfter.phosphorus_kg_ha * 3) : 0,
      },
      {
        metric: 'K / 3',
        Before: resolvedBefore.potassium_kg_ha != null ? Math.round(resolvedBefore.potassium_kg_ha / 3) : 0,
        After: resolvedAfter.potassium_kg_ha != null ? Math.round(resolvedAfter.potassium_kg_ha / 3) : 0,
      },
    ];
  }, [resolvedBefore, resolvedAfter]);

  const renderDelta = (beforeVal: number | null, afterVal: number | null, unit = '') => {
    if (beforeVal == null || afterVal == null) return <span className="text-[#2B3E33]">—</span>;
    const diff = Math.round((afterVal - beforeVal) * 100) / 100;
    const positive = diff >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 font-mono tabular-nums text-sm font-semibold ${
          positive ? 'text-[#16A34A]' : 'text-[#D97706]'
        }`}
      >
        {positive ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
        {positive ? '+' : ''}
        {diff}
        {unit}
      </span>
    );
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.resolve(onRefresh());
    } finally {
      setTimeout(() => setRefreshing(false), 300);
    }
  };

  const handleRedownloadSavedPdf = (reportType: string, referenceId: number | null) => {
    if (referenceId == null) return;
    if (reportType === 'soil_analysis' || reportType === 'archive_export') {
      const rec = history?.soilAnalyses.find((s) => s.id === referenceId);
      if (rec) void handleExportSoilPdf(rec);
    } else if (reportType === 'ocr_report') {
      const rec = history?.uploadedReports.find((r) => r.id === referenceId);
      if (rec) void handleExportOcrPdf(rec);
    } else if (reportType === 'disease_detection') {
      const rec = history?.diseaseDetections?.find((d) => d.id === referenceId);
      if (rec) void handleExportDiseasePdf(rec);
    } else if (reportType === 'plant_scan') {
      const rec = history?.plantScans.find((p) => p.id === referenceId);
      if (rec) void handleExportPlantPdf(rec);
    } else if (reportType === 'crop_recommendation') {
      const rec = history?.cropRecommendations.find((c) => c.id === referenceId);
      if (rec) void handleExportCropRecPdf(rec);
    } else if (reportType === 'profit_analysis') {
      const rec = history?.profitCalculations.find((p) => p.id === referenceId);
      if (rec) void handleExportProfitPdf(rec);
    }
  };

  const toneClasses = (tone: UnifiedTestItem['resultTone']) => {
    switch (tone) {
      case 'green':
        return 'bg-[#EAF4EE] text-[#0D331F] border-[#BFD8C8]';
      case 'amber':
        return 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]';
      case 'red':
        return 'bg-[#FEF2F2] text-[#991B1B] border-[#F5A8A8]';
      default:
        return 'bg-[#F5F9F6] text-[#2B3E33] border-[#CFDCD4]';
    }
  };

  const q = search.trim().toLowerCase();
  const filteredAllTests = allConductedTests.filter((item) => !q || item.searchText.includes(q));

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">
            Test History &amp; Saved Reports
          </h1>
          <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
            View every soil test, lab OCR scan, crop disease check, plant scan, crop plan, and profit estimate permanently saved to your account, with instant PDF report downloads.
          </p>
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          className="px-4 py-2.5 rounded-xl border border-[#B5C8BC] bg-white hover:bg-[#EAF4EE] text-sm font-semibold text-[#0F1F16] flex items-center gap-2 cursor-pointer min-h-[44px]"
        >
          <RefreshCw className={`w-4 h-4 text-[#1B5E3A] ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh History</span>
        </button>
      </div>

      {/* Account Persistence Confirmation Strip */}
      <div className="p-4 rounded-xl bg-[#ECF5EF] border border-[#CFE3D6] flex flex-wrap items-center justify-between gap-3 text-sm text-[#0D331F]">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#1B5E3A] shrink-0" />
          <span>
            <strong>Permanent Account Archive:</strong> All conducted tests are saved securely under{' '}
            <span className="font-semibold notranslate">@{user.username}</span> and stay available every time you sign in.
          </span>
        </div>
        <span className="font-mono tabular-nums font-bold text-[#144A2C]">
          {allConductedTests.length} total saved tests
        </span>
      </div>

      {/* Complete Searchable Farmer History Archive */}
      <section className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#E7F0EA] rounded-xl">
            {[
              { id: 'all' as HistoryTab, label: `All Tests (${allConductedTests.length})` },
              { id: 'soil' as HistoryTab, label: `Soil Tests (${history?.soilAnalyses.length || 0})` },
              { id: 'diseases' as HistoryTab, label: `Disease Checks (${history?.diseaseDetections?.length || 0})` },
              { id: 'reports' as HistoryTab, label: `OCR Reports (${history?.uploadedReports.length || 0})` },
              { id: 'plants' as HistoryTab, label: `Plant Scans (${history?.plantScans.length || 0})` },
              { id: 'crops' as HistoryTab, label: `Crop Plans (${history?.cropRecommendations.length || 0})` },
              { id: 'profit' as HistoryTab, label: `Profit Plans (${history?.profitCalculations.length || 0})` },
              { id: 'pdfs' as HistoryTab, label: `PDF Log (${history?.savedPdfs.length || 0})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-white text-[#0F1F16] shadow-xs'
                    : 'text-[#2B3E33] hover:text-[#0F1F16]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-[#2B3E33] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tests, crops, dates..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#B5C8BC] text-sm text-[#0F1F16] min-h-[44px]"
            />
          </div>
        </div>

        {/* UNIFIED ALL TESTS VIEW: Test Name, Date, Results, Downloadable PDF */}
        {tab === 'all' && (
          <>
            {filteredAllTests.length === 0 ? (
              <div className="py-10 text-center text-base text-[#2B3E33]">
                <History className="w-7 h-7 mx-auto mb-2.5 text-[#3B5245]" />
                {allConductedTests.length === 0
                  ? 'No tests conducted yet. Run a Soil Analysis, OCR Report, Crop Disease Check, or Plant Scan to save your first report.'
                  : 'No saved tests match your search filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full text-left border-collapse text-sm sm:text-[15px] min-w-[740px]">
                  <thead>
                    <tr className="border-b border-[#CFDCD4] text-sm text-[#2B3E33] bg-[#F6F9F7]">
                      <th className="py-3.5 px-4 font-semibold">Test Name</th>
                      <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Date</th>
                      <th className="py-3.5 px-4 font-semibold">Results</th>
                      <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">PDF Report</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFEAE3]">
                    {filteredAllTests.map((item) => (
                      <tr key={item.key} className="hover:bg-[#F6F9F7] align-top">
                        <td className="py-4 px-4">
                          <div className="text-xs font-semibold text-[#144A2C] uppercase tracking-wide mb-0.5">
                            {item.category}
                          </div>
                          <div className="font-bold text-[#0F1F16] leading-snug">{item.testName}</div>
                        </td>
                        <td className="py-4 px-4 font-mono tabular-nums text-sm text-[#2B3E33] whitespace-nowrap">
                          {formatDateTime(item.createdAt)}
                        </td>
                        <td className="py-4 px-4 max-w-md space-y-1.5">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-md border text-xs font-bold ${toneClasses(
                              item.resultTone
                            )}`}
                          >
                            {item.resultBadge}
                          </span>
                          <p className="text-sm text-[#24382C] leading-relaxed line-clamp-2">
                            {item.resultSummary}
                          </p>
                        </td>
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={item.onDownloadPdf}
                            className="px-3.5 py-2 rounded-xl border border-[#1B5E3A] bg-[#EAF4EE] hover:bg-[#D8ECE0] text-sm font-semibold text-[#0D331F] inline-flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                          >
                            <Download className="w-4 h-4 text-[#144A2C] shrink-0" />
                            <span>Download PDF</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {tab === 'soil' && (
          <div className="divide-y divide-[#DFEAE3]">
            {(history?.soilAnalyses || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-[#2B3E33]">
                <FlaskConical className="w-6 h-6 mx-auto mb-2 text-[#3B5245]" />
                No soil analyses recorded yet.
              </div>
            ) : (
              (history?.soilAnalyses || [])
                .filter((r) => !q || r.plot_name.toLowerCase().includes(q) || (r.soil_texture || '').toLowerCase().includes(q))
                .map((rec) => (
                  <div key={rec.id} className="py-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-base font-bold text-[#0F1F16]">{rec.plot_name}</div>
                      <div className="text-sm text-[#2B3E33] mt-0.5">
                        {formatDateTime(rec.created_at)} · {rec.source_type.replace('_', ' ')} ·{' '}
                        pH {rec.ph ?? '—'} · N {rec.nitrogen_kg_ha ?? '—'} · P {rec.phosphorus_kg_ha ?? '—'} · K {rec.potassium_kg_ha ?? '—'}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono tabular-nums text-sm font-bold text-[#1B5E3A]">
                        {rec.assessment_score != null ? `${rec.assessment_score}/100` : 'Preliminary'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleExportSoilPdf(rec)}
                        className="px-3.5 py-2 rounded-xl border border-[#1B5E3A] bg-[#EAF4EE] hover:bg-[#D8ECE0] text-sm font-semibold text-[#0D331F] flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                      >
                        <Download className="w-4 h-4 text-[#144A2C]" />
                        <span>Download PDF</span>
                      </button>
                    </div>
                  </div>
                ))
            )}
          </div>
        )}

        {tab === 'reports' && (
          <div className="divide-y divide-[#DFEAE3]">
            {(history?.uploadedReports || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-[#2B3E33]">
                <FileText className="w-6 h-6 mx-auto mb-2 text-[#3B5245]" />
                No uploaded OCR lab reports archived yet.
              </div>
            ) : (
              (history?.uploadedReports || [])
                .filter((r) => !q || r.original_filename.toLowerCase().includes(q))
                .map((r) => (
                  <div key={r.id} className="py-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 flex-1 min-w-[240px]">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-base font-bold text-[#0F1F16]">{r.original_filename}</span>
                        <span className="text-sm font-semibold text-[#1B5E3A]">
                          {r.verified_by_farmer ? 'Farmer Verified' : 'Awaiting Verification'}
                        </span>
                      </div>
                      <p className="text-sm text-[#24382C] leading-relaxed">{r.ai_summary}</p>
                      <div className="text-sm text-[#2B3E33]">
                        Uploaded {formatDateTime(r.created_at)} · {(r.file_size_bytes / 1024).toFixed(0)} KB
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleExportOcrPdf(r)}
                      className="px-3.5 py-2 rounded-xl border border-[#1B5E3A] bg-[#EAF4EE] hover:bg-[#D8ECE0] text-sm font-semibold text-[#0D331F] flex items-center gap-1.5 cursor-pointer shrink-0 min-h-[40px]"
                    >
                      <Download className="w-4 h-4 text-[#144A2C]" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                ))
            )}
          </div>
        )}

        {tab === 'diseases' && (
          <div className="divide-y divide-[#DFEAE3]">
            {(history?.diseaseDetections || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-[#2B3E33]">
                <ShieldAlert className="w-6 h-6 mx-auto mb-2 text-[#3B5245]" />
                No crop disease checks recorded yet.
              </div>
            ) : (
              (history?.diseaseDetections || [])
                .filter(
                  (d) =>
                    !q ||
                    d.crop_name.toLowerCase().includes(q) ||
                    d.disease_name.toLowerCase().includes(q)
                )
                .map((d) => (
                  <div key={d.id} className="py-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-[240px]">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-base font-bold text-[#0F1F16]">
                          {d.disease_name}{' '}
                          <span className="font-normal text-sm text-[#2B3E33]">
                            · {d.crop_name} ({d.pathogen_type || 'Visual check'})
                          </span>
                        </span>
                        <span
                          className={`text-sm font-semibold ${
                            d.severity_level === 'Severe'
                              ? 'text-[#DC2626]'
                              : d.severity_level === 'Moderate'
                              ? 'text-[#D97706]'
                              : 'text-[#16A34A]'
                          }`}
                        >
                          Severity: {d.severity_level} ({d.severity_score_pct}%)
                        </span>
                      </div>
                      {d.voice_explanation && (
                        <p className="text-sm text-[#24382C] leading-relaxed">{d.voice_explanation}</p>
                      )}
                      <div className="text-sm text-[#2B3E33]">
                        Checked {formatDateTime(d.created_at)} · Confidence: {d.confidence_level}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleExportDiseasePdf(d)}
                      className="px-3.5 py-2 rounded-xl border border-[#1B5E3A] bg-[#EAF4EE] hover:bg-[#D8ECE0] text-sm font-semibold text-[#0D331F] flex items-center gap-1.5 cursor-pointer shrink-0 min-h-[40px]"
                    >
                      <Download className="w-4 h-4 text-[#144A2C]" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                ))
            )}
          </div>
        )}

        {tab === 'plants' && (
          <div className="divide-y divide-[#DFEAE3]">
            {(history?.plantScans || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-[#2B3E33]">
                <Camera className="w-6 h-6 mx-auto mb-2 text-[#3B5245]" />
                No plant or fruit scans recorded yet.
              </div>
            ) : (
              (history?.plantScans || [])
                .filter((p) => !q || p.plant_name.toLowerCase().includes(q))
                .map((p) => (
                  <div key={p.id} className="py-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 flex-1 min-w-[240px]">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-base font-bold text-[#0F1F16]">
                          {p.plant_name}{' '}
                          <span className="font-normal text-sm text-[#2B3E33]">({p.scientific_name})</span>
                        </span>
                        <span className="text-sm font-semibold text-[#1B5E3A]">
                          Confidence: {p.confidence_level}
                        </span>
                      </div>
                      <p className="text-sm text-[#24382C] leading-relaxed">{p.farmer_soil_compatibility}</p>
                      <div className="text-sm text-[#2B3E33]">
                        Scanned {formatDateTime(p.created_at)} · Preferred pH {p.preferred_ph_min}–{p.preferred_ph_max}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleExportPlantPdf(p)}
                      className="px-3.5 py-2 rounded-xl border border-[#1B5E3A] bg-[#EAF4EE] hover:bg-[#D8ECE0] text-sm font-semibold text-[#0D331F] flex items-center gap-1.5 cursor-pointer shrink-0 min-h-[40px]"
                    >
                      <Download className="w-4 h-4 text-[#144A2C]" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                ))
            )}
          </div>
        )}

        {tab === 'crops' && (
          <div className="divide-y divide-[#DFEAE3]">
            {(history?.cropRecommendations || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-[#2B3E33]">
                <Sprout className="w-6 h-6 mx-auto mb-2 text-[#3B5245]" />
                No crop recommendation plans recorded yet.
              </div>
            ) : (
              (history?.cropRecommendations || [])
                .filter((c) => !q || c.soil_type.toLowerCase().includes(q) || c.region.toLowerCase().includes(q))
                .map((c) => (
                  <div key={c.id} className="py-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 flex-1 min-w-[240px]">
                      <div className="text-base font-bold text-[#0F1F16]">
                        {c.soil_type} · {c.region}
                      </div>
                      <p className="text-sm text-[#24382C]">
                        Recommended:{' '}
                        {(c.recommended_crops || [])
                          .slice(0, 4)
                          .map((x) => x.crop.name)
                          .join(', ') || 'See full report'}
                      </p>
                      <div className="text-sm text-[#2B3E33]">
                        {formatDateTime(c.created_at)} · {c.climate} · {c.water_availability} water
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleExportCropRecPdf(c)}
                      className="px-3.5 py-2 rounded-xl border border-[#1B5E3A] bg-[#EAF4EE] hover:bg-[#D8ECE0] text-sm font-semibold text-[#0D331F] flex items-center gap-1.5 cursor-pointer shrink-0 min-h-[40px]"
                    >
                      <Download className="w-4 h-4 text-[#144A2C]" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                ))
            )}
          </div>
        )}

        {tab === 'profit' && (
          <div className="divide-y divide-[#DFEAE3]">
            {(history?.profitCalculations || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-[#2B3E33]">
                <TrendingUp className="w-6 h-6 mx-auto mb-2 text-[#3B5245]" />
                No profit calculations saved yet.
              </div>
            ) : (
              (history?.profitCalculations || [])
                .filter((c) => !q || c.crop_name.toLowerCase().includes(q))
                .map((c) => (
                  <div key={c.id} className="py-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-base font-bold text-[#0F1F16]">
                        {c.crop_name} · {c.area_acres} Acres
                      </div>
                      <div className="text-sm text-[#2B3E33] mt-0.5">
                        {formatDateTime(c.created_at)} · Revenue ₹{c.expected_revenue.toLocaleString('en-IN')} − Cost ₹{c.total_cost.toLocaleString('en-IN')} · {c.market_location}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div
                        className={`font-mono tabular-nums text-sm font-bold ${
                          c.estimated_profit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {c.estimated_profit >= 0 ? '+' : '-'}₹{Math.abs(c.estimated_profit).toLocaleString('en-IN')}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleExportProfitPdf(c)}
                        className="px-3.5 py-2 rounded-xl border border-[#1B5E3A] bg-[#EAF4EE] hover:bg-[#D8ECE0] text-sm font-semibold text-[#0D331F] flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                      >
                        <Download className="w-4 h-4 text-[#144A2C]" />
                        <span>Download PDF</span>
                      </button>
                    </div>
                  </div>
                ))
            )}
          </div>
        )}

        {tab === 'pdfs' && (
          <div className="divide-y divide-[#DFEAE3]">
            {(history?.savedPdfs || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-[#2B3E33]">
                <History className="w-6 h-6 mx-auto mb-2 text-[#3B5245]" />
                No PDF reports downloaded yet. Click “Download PDF” on any test above to generate and log a report.
              </div>
            ) : (
              (history?.savedPdfs || []).map((pdf) => (
                <div key={pdf.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-semibold text-[#0F1F16]">{pdf.title}</div>
                    <div className="text-[#2B3E33]">
                      {pdf.report_type.replace(/_/g, ' ')} · Exported {formatDateTime(pdf.created_at)}
                    </div>
                  </div>
                  {pdf.reference_id != null && (
                    <button
                      type="button"
                      onClick={() => handleRedownloadSavedPdf(pdf.report_type, pdf.reference_id)}
                      className="px-3.5 py-2 rounded-xl border border-[#B5C8BC] hover:bg-[#EAF4EE] text-sm font-semibold text-[#0F1F16] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#1B5E3A]" />
                      <span>Download PDF</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Before and After Soil Health Tracking */}
      <section className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-[#1B5E3A]" />
              <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">
                Before and After Soil Health Tracking
              </h2>
            </div>
            <p className="text-sm text-[#2B3E33] mt-0.5">
              Compare two laboratory-verified soil reports over time to measure the impact of compost, lime, gypsum, or balanced fertilization.
            </p>
          </div>

          {labRecords.length >= 2 && (
            <div className="flex flex-wrap items-center gap-2.5 text-sm">
              <select
                value={resolvedBefore ? String(resolvedBefore.id) : ''}
                onChange={(e) => setBeforeId(e.target.value)}
                aria-label="Baseline before soil report"
                className="px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] bg-white w-full sm:w-auto sm:max-w-[280px] min-h-[44px]"
              >
                {labRecords.map((r) => (
                  <option key={r.id} value={r.id}>
                    Before: {r.plot_name}
                  </option>
                ))}
              </select>
              <span className="text-[#2B3E33] font-semibold">vs</span>
              <select
                value={resolvedAfter ? String(resolvedAfter.id) : ''}
                onChange={(e) => setAfterId(e.target.value)}
                aria-label="Follow-up after soil report"
                className="px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] bg-white w-full sm:w-auto sm:max-w-[280px] min-h-[44px]"
              >
                {labRecords.map((r) => (
                  <option key={r.id} value={r.id}>
                    After: {r.plot_name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {labRecords.length < 2 || !resolvedBefore || !resolvedAfter ? (
          <div className="p-6 rounded-xl bg-[#F5F9F6] border border-[#CFDCD4] text-center text-base text-[#2B3E33]">
            Save at least two laboratory or sensor soil tests to unlock side-by-side Before and After trend comparison.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-6 h-[265px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#CFDCD4" />
                  <XAxis dataKey="metric" tick={{ fontSize: 13, fill: '#24382C' }} />
                  <YAxis tick={{ fontSize: 13, fill: '#24382C' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 13, color: '#0F1F16' }} />
                  <Bar dataKey="Before" fill="#7A512A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="After" fill="#1B5E3A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-6 overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#CFDCD4] text-[#2B3E33]">
                    <th className="py-2 pr-3 font-medium">Parameter</th>
                    <th className="py-2 px-3 font-medium text-right">Before</th>
                    <th className="py-2 px-3 font-medium text-right">After</th>
                    <th className="py-2 pl-3 font-medium text-right">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFEAE3] font-mono tabular-nums">
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-semibold text-[#0F1F16]">Health Score</td>
                    <td className="py-2.5 px-3 text-right">{resolvedBefore.assessment_score ?? '—'}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#1B5E3A]">
                      {resolvedAfter.assessment_score ?? '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {renderDelta(resolvedBefore.assessment_score, resolvedAfter.assessment_score, ' pts')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-semibold text-[#0F1F16]">Soil pH</td>
                    <td className="py-2.5 px-3 text-right">{resolvedBefore.ph ?? '—'}</td>
                    <td className="py-2.5 px-3 text-right">{resolvedAfter.ph ?? '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {renderDelta(resolvedBefore.ph, resolvedAfter.ph)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-semibold text-[#0F1F16]">Organic Carbon</td>
                    <td className="py-2.5 px-3 text-right">
                      {resolvedBefore.organic_carbon_pct != null ? `${resolvedBefore.organic_carbon_pct}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {resolvedAfter.organic_carbon_pct != null ? `${resolvedAfter.organic_carbon_pct}%` : '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {renderDelta(resolvedBefore.organic_carbon_pct, resolvedAfter.organic_carbon_pct, '%')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-semibold text-[#0F1F16]">Nitrogen (kg/ha)</td>
                    <td className="py-2.5 px-3 text-right">{resolvedBefore.nitrogen_kg_ha ?? '—'}</td>
                    <td className="py-2.5 px-3 text-right">{resolvedAfter.nitrogen_kg_ha ?? '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {renderDelta(resolvedBefore.nitrogen_kg_ha, resolvedAfter.nitrogen_kg_ha)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-semibold text-[#0F1F16]">Phosphorus (kg/ha)</td>
                    <td className="py-2.5 px-3 text-right">{resolvedBefore.phosphorus_kg_ha ?? '—'}</td>
                    <td className="py-2.5 px-3 text-right">{resolvedAfter.phosphorus_kg_ha ?? '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {renderDelta(resolvedBefore.phosphorus_kg_ha, resolvedAfter.phosphorus_kg_ha)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans font-semibold text-[#0F1F16]">Potassium (kg/ha)</td>
                    <td className="py-2.5 px-3 text-right">{resolvedBefore.potassium_kg_ha ?? '—'}</td>
                    <td className="py-2.5 px-3 text-right">{resolvedAfter.potassium_kg_ha ?? '—'}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {renderDelta(resolvedBefore.potassium_kg_ha, resolvedAfter.potassium_kg_ha)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
