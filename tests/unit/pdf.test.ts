import { beforeEach, describe, expect, it, vi } from 'vitest';

const savedPdfs = vi.hoisted(
  () => [] as Array<{ filename: string; pageCount: number; header: string; byteLength: number }>
);

vi.mock('jspdf', async () => {
  const actual = await vi.importActual<typeof import('jspdf')>('jspdf');
  class TrackedJsPDF extends actual.jsPDF {
    constructor(options?: ConstructorParameters<typeof actual.jsPDF>[0]) {
      super(options);
      this.save = ((filename?: string) => {
        const buffer = Buffer.from(this.output('arraybuffer'));
        savedPdfs.push({
          filename: String(filename || ''),
          pageCount: this.getNumberOfPages(),
          header: buffer.subarray(0, 5).toString('ascii'),
          byteLength: buffer.byteLength,
        });
        return this;
      }) as unknown as typeof this.save;
    }
  }
  return { ...actual, jsPDF: TrackedJsPDF };
});

import { downloadSoilHealthPdf, downloadTestReportPdf } from '../../src/lib/pdf';
import {
  calculateFertilizerPlan,
  evaluateSoilLabParameters,
  recommendCrops,
} from '../../server/agronomy.ts';

describe('src/lib/pdf — real jsPDF report generation', () => {
  beforeEach(() => {
    savedPdfs.length = 0;
  });

  it('generates valid %PDF- bytes for a complete multi-section soil health report with safe filename slug', () => {
    const soil = {
      ph: 5.4,
      nitrogen_kg_ha: 210,
      phosphorus_kg_ha: 8,
      potassium_kg_ha: 130,
      organic_carbon_pct: 0.4,
      ec_ds_m: 0.9,
      soil_texture: 'Red Loam',
    };
    const evaluation = evaluateSoilLabParameters(soil);
    const crops = recommendCrops(soil, { state: 'Telangana', areaAcres: 3 });
    const fert = calculateFertilizerPlan('Maize (Corn)', 3, soil);

    downloadSoilHealthPdf({
      farmerName: 'Ramesh Reddy',
      location: 'Warangal, Telangana',
      plotName: 'North Plot #1 / Kharif',
      sourceLabel: 'Lab Verified',
      dateLabel: '2026-12-07',
      score: evaluation.score,
      methodology: evaluation.methodology,
      summary: evaluation.summary,
      parameters: soil,
      deficiencies: evaluation.deficiencies,
      improvementPlan: evaluation.improvementPlan,
      recommendedCrops: crops.recommended.slice(0, 4),
      fertilizerPlan: fert,
    });

    expect(savedPdfs).toHaveLength(1);
    expect(savedPdfs[0].header).toBe('%PDF-');
    expect(savedPdfs[0].byteLength).toBeGreaterThan(1500);
    expect(savedPdfs[0].filename).toBe('agrinexcus-report-north-plot-1-kharif.pdf');
  });

  it('handles unscored preliminary soil records with null parameters without throwing', () => {
    downloadSoilHealthPdf({
      farmerName: 'Lakshmi Devi',
      location: 'Guntur, Andhra Pradesh',
      plotName: '   ',
      sourceLabel: 'Preliminary Photo Only',
      dateLabel: '2026-12-07',
      score: null,
      methodology: 'Score withheld without lab readings.',
      summary: 'Visual cue only.',
      parameters: {
        ph: null,
        nitrogen_kg_ha: null,
        phosphorus_kg_ha: null,
        potassium_kg_ha: null,
        organic_carbon_pct: null,
        ec_ds_m: null,
        soil_texture: null,
      },
      deficiencies: [],
    });

    expect(savedPdfs).toHaveLength(1);
    expect(savedPdfs[0].header).toBe('%PDF-');
    expect(savedPdfs[0].filename).toMatch(/^agrinexcus-report-.*\.pdf$/);
  });

  it('paginates multi-section generic ASCII PDF reports across multiple pages', () => {
    downloadTestReportPdf({
      reportCategory: 'Profit & Market Analysis',
      testName: 'Maize Season Budget',
      farmerName: 'Suresh Patil',
      location: 'Nashik, Maharashtra',
      dateLabel: '2026-12-07',
      resultHeadline: 'Estimated Net Profit: ₹82,400 — ROI 149.8%',
      summary: 'Detailed seasonal cost and expected mandi revenue summary.',
      metrics: [
        ['Area', '2.5 acres'],
        ['Expected Yield', '60 quintals'],
        ['Selling Price', '₹2,290 / quintal'],
        ['Total Cost', '₹55,000'],
      ],
      sections: Array.from({ length: 12 }, (_, idx) => ({
        heading: `Section ${idx + 1}: Detailed Field Notes`,
        items: [
          `Item A for section ${idx + 1} with realistic agronomic advisory text and ₹1,200 cost reference.`,
          `Item B for section ${idx + 1} covering irrigation timing and basal dose split schedule.`,
          `Item C for section ${idx + 1} noting pre-harvest moisture checks.`,
        ],
      })),
      filenameSlug: 'maize-profit-2026',
    });

    expect(savedPdfs).toHaveLength(1);
    expect(savedPdfs[0].header).toBe('%PDF-');
    expect(savedPdfs[0].pageCount).toBeGreaterThan(1);
    expect(savedPdfs[0].filename).toContain('maize-profit-2026');
  });
});
