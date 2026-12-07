import { jsPDF } from 'jspdf';
import type {
  CropSuitabilityEvaluation,
  DeficiencyItem,
  FertilizerPlan,
  ImprovementStep,
} from '../types';

export interface SoilPdfPayload {
  farmerName: string;
  location: string;
  plotName: string;
  sourceLabel: string;
  dateLabel: string;
  score: number | null;
  methodology: string;
  summary: string;
  parameters: {
    ph?: number | null;
    nitrogen_kg_ha?: number | null;
    phosphorus_kg_ha?: number | null;
    potassium_kg_ha?: number | null;
    organic_carbon_pct?: number | null;
    ec_ds_m?: number | null;
    soil_texture?: string | null;
  };
  deficiencies: DeficiencyItem[];
  improvementPlan?: ImprovementStep[];
  recommendedCrops?: CropSuitabilityEvaluation[];
  fertilizerPlan?: FertilizerPlan | null;
}

export function downloadSoilHealthPdf(payload: SoilPdfPayload): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;
  const left = 16;
  const maxWidth = 178;

  const ensureSpace = (needed: number) => {
    if (y + needed > 278) {
      doc.addPage();
      y = 18;
    }
  };

  // Header band
  doc.setFillColor(27, 94, 58);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('AgriNexcus — Soil Health & Farming Advisory Report', left, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Farmer: ${payload.farmerName}  |  Location: ${payload.location}  |  Date: ${payload.dateLabel}`,
    left,
    20
  );

  y = 35;
  doc.setTextColor(20, 33, 25);

  // Plot & Data Source
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(payload.plotName, left, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(82, 100, 89);
  doc.text(`Data Verification Tier: ${payload.sourceLabel}`, left, y);
  y += 6;

  // Score box
  doc.setDrawColor(210, 224, 215);
  doc.setFillColor(242, 248, 244);
  doc.roundedRect(left, y, maxWidth, 24, 2, 2, 'FD');
  doc.setTextColor(20, 33, 25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    payload.score !== null
      ? `Verified Soil Health Score: ${payload.score} / 100`
      : 'Soil Health Score: Laboratory Parameters Required',
    left + 4,
    y + 7
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const summaryLines = doc.splitTextToSize(payload.summary, maxWidth - 8);
  doc.text(summaryLines.slice(0, 3), left + 4, y + 13);
  y += 30;

  // Measured Parameters Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Measured Soil Parameters', left, y);
  y += 6;

  const rows: Array<[string, string]> = [
    ['Soil Texture', payload.parameters.soil_texture || 'Not provided'],
    ['Soil pH', payload.parameters.ph != null ? String(payload.parameters.ph) : 'Not measured'],
    [
      'Available Nitrogen (N)',
      payload.parameters.nitrogen_kg_ha != null
        ? `${payload.parameters.nitrogen_kg_ha} kg/ha`
        : 'Not measured',
    ],
    [
      'Available Phosphorus (P)',
      payload.parameters.phosphorus_kg_ha != null
        ? `${payload.parameters.phosphorus_kg_ha} kg/ha`
        : 'Not measured',
    ],
    [
      'Available Potassium (K)',
      payload.parameters.potassium_kg_ha != null
        ? `${payload.parameters.potassium_kg_ha} kg/ha`
        : 'Not measured',
    ],
    [
      'Organic Carbon (OC)',
      payload.parameters.organic_carbon_pct != null
        ? `${payload.parameters.organic_carbon_pct}%`
        : 'Not measured',
    ],
    [
      'Electrical Conductivity (EC)',
      payload.parameters.ec_ds_m != null ? `${payload.parameters.ec_ds_m} dS/m` : 'Not measured',
    ],
  ];

  doc.setFontSize(9.5);
  for (const [label, val] of rows) {
    ensureSpace(7);
    doc.setFont('helvetica', 'bold');
    doc.text(label, left, y);
    doc.setFont('helvetica', 'normal');
    doc.text(val, left + 70, y);
    doc.setDrawColor(235, 240, 237);
    doc.line(left, y + 2, left + maxWidth, y + 2);
    y += 6.5;
  }

  // Methodology note
  y += 2;
  doc.setFontSize(8);
  doc.setTextColor(95, 110, 100);
  const methLines = doc.splitTextToSize(`Methodology: ${payload.methodology}`, maxWidth);
  ensureSpace(methLines.length * 4 + 4);
  doc.text(methLines, left, y);
  y += methLines.length * 4 + 6;
  doc.setTextColor(20, 33, 25);

  // Deficiencies & Findings
  if (payload.deficiencies.length > 0) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('2. Parameter Evaluation & Nutrient Findings', left, y);
    y += 6;
    doc.setFontSize(9);
    for (const d of payload.deficiencies) {
      const lines = doc.splitTextToSize(
        `${d.parameter} (${d.measuredValue} — ${d.rating}): ${d.explanation} Action: ${d.action}`,
        maxWidth
      );
      ensureSpace(lines.length * 4.5 + 3);
      doc.setFont('helvetica', 'normal');
      doc.text(lines, left, y);
      y += lines.length * 4.5 + 2.5;
    }
    y += 3;
  }

  // Improvement Plan
  if (payload.improvementPlan && payload.improvementPlan.length > 0) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('3. Soil Improvement Action Plan', left, y);
    y += 6;
    doc.setFontSize(9);
    for (const step of payload.improvementPlan) {
      const text = `[${step.priority}] ${step.targetParameter}: ${step.whatToImprove} Steps: ${step.farmerActionSteps.join(' ')}`;
      const lines = doc.splitTextToSize(text, maxWidth);
      ensureSpace(lines.length * 4.5 + 3);
      doc.setFont('helvetica', 'normal');
      doc.text(lines, left, y);
      y += lines.length * 4.5 + 2.5;
    }
    y += 3;
  }

  // Recommended Crops
  if (payload.recommendedCrops && payload.recommendedCrops.length > 0) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('4. Recommended Crops', left, y);
    y += 6;
    doc.setFontSize(9);
    for (const item of payload.recommendedCrops.slice(0, 5)) {
      const text = `${item.crop.name} (${item.suitabilityScore}/100 — ${item.verdict}): ${item.reasonsMatched.join(' ')}`;
      const lines = doc.splitTextToSize(text, maxWidth);
      ensureSpace(lines.length * 4.5 + 3);
      doc.setFont('helvetica', 'normal');
      doc.text(lines, left, y);
      y += lines.length * 4.5 + 2.5;
    }
    y += 3;
  }

  // Fertilizer Plan
  if (payload.fertilizerPlan) {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(
      `5. Fertilizer Guidance (${payload.fertilizerPlan.cropName}, ${payload.fertilizerPlan.areaAcres} acres)`,
      left,
      y
    );
    y += 6;
    doc.setFontSize(9);
    for (const prod of payload.fertilizerPlan.products) {
      const text = `${prod.fertilizer}: ${prod.quantityKgPerAcre} kg/acre (Total: ${prod.totalQuantityKg} kg) — ${prod.applicationTiming}`;
      const lines = doc.splitTextToSize(text, maxWidth);
      ensureSpace(lines.length * 4.5 + 3);
      doc.setFont('helvetica', 'normal');
      doc.text(lines, left, y);
      y += lines.length * 4.5 + 2.5;
    }
  }

  // Disclaimer Footer
  ensureSpace(16);
  y += 4;
  doc.setFontSize(8);
  doc.setTextColor(100, 110, 104);
  const disclaimer = doc.splitTextToSize(
    'Advisory Notice: AgriNexcus recommendations follow ICAR soil health standards for decision support. Confirm major soil reclamation inputs (lime, gypsum) and local variety choices with your nearest Soil Testing Laboratory or Krishi Vigyan Kendra (KVK).',
    maxWidth
  );
  doc.text(disclaimer, left, y);

  const safeSlug = payload.plotName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  doc.save(`agrinexcus-report-${safeSlug || 'analysis'}.pdf`);
}

export interface GenericTestPdfSection {
  heading: string;
  items: string[];
}

export interface GenericTestPdfPayload {
  reportCategory: string;
  testName: string;
  farmerName: string;
  location: string;
  dateLabel: string;
  resultHeadline: string;
  summary: string;
  metrics?: Array<[string, string]>;
  sections?: GenericTestPdfSection[];
  filenameSlug: string;
}

const HAS_INDIC_SCRIPT = /[\u0900-\u0DFF]/;

function sanitizeAsciiForHelvetica(text: string): string {
  return text
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function renderUnicodePdf(payload: GenericTestPdfPayload): void {
  const pageW = 1240;
  const pageH = 1754;
  const marginX = 88;
  const maxWidth = pageW - marginX * 2;
  const fontStack =
    '"Noto Sans Telugu", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Kannada", "Noto Sans Bengali", "DM Sans", sans-serif';

  const pages: HTMLCanvasElement[] = [];

  const createPage = (withHeader: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageW, pageH);

    let y = 80;
    if (withHeader) {
      ctx.fillStyle = '#1B5E3A';
      ctx.fillRect(0, 0, pageW, 175);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 38px ${fontStack}`;
      ctx.fillText(`AgriNexcus — ${payload.reportCategory}`, marginX, 78);
      ctx.font = `500 24px ${fontStack}`;
      ctx.fillStyle = '#DCEEE3';
      ctx.fillText(
        `Farmer: ${payload.farmerName}  |  Location: ${payload.location}  |  Date: ${payload.dateLabel}`,
        marginX,
        130
      );
      y = 235;
    }

    pages.push(canvas);
    return { canvas, ctx, y };
  };

  let { ctx, y } = createPage(true);

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 90) {
      const next = createPage(false);
      ctx = next.ctx;
      y = next.y;
    }
  };

  // Test Title & Result Banner
  ctx.fillStyle = '#0F1F16';
  ctx.font = `700 34px ${fontStack}`;
  for (const line of wrapCanvasText(ctx, payload.testName, maxWidth)) {
    ensureSpace(46);
    ctx.fillText(line, marginX, y);
    y += 44;
  }

  y += 10;
  ctx.font = `600 26px ${fontStack}`;
  const headlineLines = wrapCanvasText(ctx, payload.resultHeadline, maxWidth - 48);
  ctx.font = `400 23px ${fontStack}`;
  const summaryLines = payload.summary
    ? wrapCanvasText(ctx, payload.summary, maxWidth - 48)
    : [];
  const boxHeight = 36 + headlineLines.length * 36 + summaryLines.length * 34 + 24;
  ensureSpace(boxHeight + 24);
  ctx.fillStyle = '#F2F8F4';
  ctx.strokeStyle = '#BFD6C8';
  ctx.lineWidth = 2;
  ctx.fillRect(marginX, y, maxWidth, boxHeight);
  ctx.strokeRect(marginX, y, maxWidth, boxHeight);

  let boxY = y + 44;
  ctx.fillStyle = '#0D331F';
  ctx.font = `700 26px ${fontStack}`;
  for (const line of headlineLines) {
    ctx.fillText(line, marginX + 24, boxY);
    boxY += 36;
  }
  ctx.fillStyle = '#24382C';
  ctx.font = `400 23px ${fontStack}`;
  for (const line of summaryLines) {
    ctx.fillText(line, marginX + 24, boxY);
    boxY += 34;
  }
  y += boxHeight + 36;

  // Key Metrics Table
  if (payload.metrics && payload.metrics.length > 0) {
    ensureSpace(70);
    ctx.fillStyle = '#0F1F16';
    ctx.font = `700 28px ${fontStack}`;
    ctx.fillText('Key Test Details & Measurements', marginX, y);
    y += 38;

    for (const [label, value] of payload.metrics) {
      ctx.font = `400 23px ${fontStack}`;
      const valLines = wrapCanvasText(ctx, value, maxWidth - 360);
      const rowH = Math.max(42, valLines.length * 32 + 14);
      ensureSpace(rowH);

      ctx.fillStyle = '#0F1F16';
      ctx.font = `700 23px ${fontStack}`;
      ctx.fillText(label, marginX, y);

      ctx.fillStyle = '#24382C';
      ctx.font = `400 23px ${fontStack}`;
      let vy = y;
      for (const vl of valLines) {
        ctx.fillText(vl, marginX + 360, vy);
        vy += 32;
      }

      ctx.strokeStyle = '#DFEAE3';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(marginX, y + rowH - 22);
      ctx.lineTo(marginX + maxWidth, y + rowH - 22);
      ctx.stroke();
      y += rowH;
    }
    y += 18;
  }

  // Detailed Sections
  for (const sec of payload.sections || []) {
    if (!sec.items || sec.items.length === 0) continue;
    ensureSpace(80);
    ctx.fillStyle = '#144A2C';
    ctx.font = `700 27px ${fontStack}`;
    ctx.fillText(sec.heading, marginX, y);
    y += 38;

    ctx.fillStyle = '#1F2F25';
    ctx.font = `400 23px ${fontStack}`;
    for (const item of sec.items) {
      const lines = wrapCanvasText(ctx, `• ${item}`, maxWidth - 16);
      ensureSpace(lines.length * 34 + 14);
      for (const line of lines) {
        ctx.fillText(line, marginX + 12, y);
        y += 34;
      }
      y += 6;
    }
    y += 18;
  }

  // Footer Notice
  ensureSpace(80);
  ctx.fillStyle = '#536B5D';
  ctx.font = `400 20px ${fontStack}`;
  const notice =
    'Advisory Notice: AgriNexcus reports are archived for farm decision support. Please confirm major chemical dosages and soil amendments with your nearest Soil Testing Laboratory or Krishi Vigyan Kendra (KVK).';
  for (const line of wrapCanvasText(ctx, notice, maxWidth)) {
    ctx.fillText(line, marginX, y);
    y += 28;
  }

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  pages.forEach((canvas, idx) => {
    if (idx > 0) doc.addPage();
    doc.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const safeSlug = payload.filenameSlug.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
  doc.save(`agrinexcus-${safeSlug || 'test-report'}.pdf`);
}

export function downloadTestReportPdf(payload: GenericTestPdfPayload): void {
  const combinedText = [
    payload.testName,
    payload.resultHeadline,
    payload.summary,
    ...(payload.metrics || []).flat(),
    ...(payload.sections || []).flatMap((s) => [s.heading, ...s.items]),
  ].join(' ');

  if (HAS_INDIC_SCRIPT.test(combinedText) && typeof document !== 'undefined') {
    renderUnicodePdf(payload);
    return;
  }

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;
  const left = 16;
  const maxWidth = 178;

  const ensureSpace = (needed: number) => {
    if (y + needed > 278) {
      doc.addPage();
      y = 18;
    }
  };

  // Header band
  doc.setFillColor(27, 94, 58);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(sanitizeAsciiForHelvetica(`AgriNexcus — ${payload.reportCategory}`), left, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    sanitizeAsciiForHelvetica(
      `Farmer: ${payload.farmerName}  |  Location: ${payload.location}  |  Date: ${payload.dateLabel}`
    ),
    left,
    20
  );

  y = 35;
  doc.setTextColor(20, 33, 25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  const titleLines = doc.splitTextToSize(sanitizeAsciiForHelvetica(payload.testName), maxWidth);
  doc.text(titleLines, left, y);
  y += titleLines.length * 6 + 3;

  // Result Summary Box
  const headlineLines = doc.splitTextToSize(
    sanitizeAsciiForHelvetica(payload.resultHeadline),
    maxWidth - 8
  );
  const summaryLines = payload.summary
    ? doc.splitTextToSize(sanitizeAsciiForHelvetica(payload.summary), maxWidth - 8)
    : [];
  const boxHeight = 10 + headlineLines.length * 5.2 + summaryLines.length * 4.5 + 4;
  ensureSpace(boxHeight + 6);
  doc.setDrawColor(207, 220, 212);
  doc.setFillColor(242, 248, 244);
  doc.roundedRect(left, y, maxWidth, boxHeight, 2, 2, 'FD');

  let innerY = y + 7;
  doc.setTextColor(13, 51, 31);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(headlineLines, left + 4, innerY);
  innerY += headlineLines.length * 5.2 + 1;

  if (summaryLines.length > 0) {
    doc.setTextColor(36, 56, 44);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(summaryLines, left + 4, innerY);
  }
  y += boxHeight + 7;
  doc.setTextColor(20, 33, 25);

  // Metrics Table
  if (payload.metrics && payload.metrics.length > 0) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Test Details & Measurements', left, y);
    y += 6;

    doc.setFontSize(9.5);
    for (const [label, value] of payload.metrics) {
      const valLines = doc.splitTextToSize(sanitizeAsciiForHelvetica(value), maxWidth - 65);
      const rowH = Math.max(6.5, valLines.length * 4.6 + 2);
      ensureSpace(rowH + 2);
      doc.setFont('helvetica', 'bold');
      doc.text(sanitizeAsciiForHelvetica(label), left, y);
      doc.setFont('helvetica', 'normal');
      doc.text(valLines, left + 65, y);
      doc.setDrawColor(232, 239, 235);
      doc.line(left, y + rowH - 2, left + maxWidth, y + rowH - 2);
      y += rowH;
    }
    y += 4;
  }

  // Detailed Sections
  for (const section of payload.sections || []) {
    if (!section.items || section.items.length === 0) continue;
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(20, 74, 44);
    doc.text(sanitizeAsciiForHelvetica(section.heading), left, y);
    y += 6;

    doc.setTextColor(20, 33, 25);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    for (const item of section.items) {
      const lines = doc.splitTextToSize(sanitizeAsciiForHelvetica(`- ${item}`), maxWidth - 2);
      ensureSpace(lines.length * 4.5 + 2.5);
      doc.text(lines, left + 2, y);
      y += lines.length * 4.5 + 2;
    }
    y += 3;
  }

  // Disclaimer Footer
  ensureSpace(16);
  y += 3;
  doc.setFontSize(8);
  doc.setTextColor(95, 110, 100);
  const disclaimer = doc.splitTextToSize(
    'Advisory Notice: AgriNexcus reports are permanently archived for farm decision support. Confirm major soil reclamation inputs and chemical spray dosages with your nearest Soil Testing Laboratory or Krishi Vigyan Kendra (KVK).',
    maxWidth
  );
  doc.text(disclaimer, left, y);

  const safeSlug = payload.filenameSlug.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
  doc.save(`agrinexcus-${safeSlug || 'test-report'}.pdf`);
}
