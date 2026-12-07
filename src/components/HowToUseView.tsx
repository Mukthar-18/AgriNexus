import React from 'react';
import { BookOpen, FlaskConical, ShieldCheck, Sprout } from 'lucide-react';

export default function HowToUseView() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">
          How to Use AgriNexcus
        </h1>
        <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
          A clear step-by-step guide for farmers and agricultural extension officers to get the most accurate, reliable guidance from AgriNexcus.
        </p>
      </div>

      {/* Step-by-Step Workflow */}
      <section className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-5">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#1B5E3A]" />
          <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">Recommended 5-Step Farm Workflow</h2>
        </div>

        <ol className="space-y-4 text-sm text-[#24382C]">
          <li className="pb-4 border-b border-[#DFEAE3]">
            <div className="font-bold text-[#0F1F16]">
              01. Collect a Representative Field Soil Sample
            </div>
            <p className="mt-1 leading-relaxed">
              Walk across your field in a zig-zag pattern and collect 8–10 V-shaped slices of topsoil
              (0–15 cm depth) after clearing surface grass. Mix them thoroughly in a clean bucket,
              shade-dry ~500 grams, and submit it to your nearest Government Soil Testing Laboratory
              or Krishi Vigyan Kendra (KVK) to obtain a Soil Health Card.
            </p>
          </li>
          <li className="pb-4 border-b border-[#DFEAE3]">
            <div className="font-bold text-[#0F1F16]">
              02. Upload Your Soil Report (OCR) or Enter Lab Readings
            </div>
            <p className="mt-1 leading-relaxed">
              Open <strong>Upload Soil Report</strong> to scan a PDF, JPG, or PNG Soil Health Card, or
              enter lab/sensor numbers directly in <strong>Soil Analysis</strong>. If any number is
              unreadable, AgriNexcus asks you to confirm it rather than guessing.
            </p>
          </li>
          <li className="pb-4 border-b border-[#DFEAE3]">
            <div className="font-bold text-[#0F1F16]">
              03. Check Crop Suitability &amp; “Should I Grow This Crop?”
            </div>
            <p className="mt-1 leading-relaxed">
              Visit <strong>Crop Recommendation</strong> to see crops ready to sow now, crops needing
              targeted soil improvement (such as lime, gypsum, or compost), and crops to avoid under
              your current salinity, pH, or water supply.
            </p>
          </li>
          <li className="pb-4 border-b border-[#DFEAE3]">
            <div className="font-bold text-[#0F1F16]">
              04. Plan Fertilizers, Profitability &amp; Nearby Dealers
            </div>
            <p className="mt-1 leading-relaxed">
              Use <strong>Fertilizer Recommendations</strong> to calculate tailored Urea, DAP, and MOP
              quantities for your acreage, compare crop returns in <strong>Profit &amp; Market Analysis</strong>,
              and locate verified local input dealers in <strong>Nearby Fertilizer Shops</strong>.
            </p>
          </li>
          <li>
            <div className="font-bold text-[#0F1F16]">
              05. Listen in Your Regional Language &amp; Track Progress Over Time
            </div>
            <p className="mt-1 leading-relaxed">
              Use <strong>Voice Assistant</strong> to hear soil explanations in Telugu, Hindi, Tamil,
              Kannada, Marathi, Bengali, or English, and review <strong>My Reports and History</strong>{' '}
              next season to compare Before &amp; After soil test improvements.
            </p>
          </li>
        </ol>
      </section>

      {/* Understanding Soil Numbers */}
      <section className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4">
        <div className="flex items-center gap-2">
          <FlaskConical className="w-4 h-4 text-[#1B5E3A]" />
          <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">
            Understanding ICAR Soil Health Card Parameters
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#CFDCD4] text-[#2B3E33]">
                <th className="py-2 pr-3 font-medium">Parameter</th>
                <th className="py-2 px-3 font-medium">Low / Deficient</th>
                <th className="py-2 px-3 font-medium">Optimal / Medium</th>
                <th className="py-2 pl-3 font-medium">High / Excess</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFEAE3] font-mono tabular-nums text-[#0F1F16]">
              <tr>
                <td className="py-2.5 pr-3 font-sans font-semibold">Soil pH</td>
                <td className="py-2.5 px-3">&lt; 6.0 (Acidic)</td>
                <td className="py-2.5 px-3 text-[#16A34A] font-semibold">6.0 – 7.5 (Neutral)</td>
                <td className="py-2.5 pl-3">&gt; 7.5 (Alkaline)</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-sans font-semibold">Organic Carbon (OC)</td>
                <td className="py-2.5 px-3">&lt; 0.50%</td>
                <td className="py-2.5 px-3 text-[#16A34A] font-semibold">0.50% – 0.75%</td>
                <td className="py-2.5 pl-3">&gt; 0.75% (Rich)</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-sans font-semibold">Available Nitrogen (N)</td>
                <td className="py-2.5 px-3">&lt; 280 kg/ha</td>
                <td className="py-2.5 px-3 text-[#16A34A] font-semibold">280 – 560 kg/ha</td>
                <td className="py-2.5 pl-3">&gt; 560 kg/ha</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-sans font-semibold">Available Phosphorus (P)</td>
                <td className="py-2.5 px-3">&lt; 10 kg/ha</td>
                <td className="py-2.5 px-3 text-[#16A34A] font-semibold">10 – 25 kg/ha</td>
                <td className="py-2.5 pl-3">&gt; 25 kg/ha</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-sans font-semibold">Available Potassium (K)</td>
                <td className="py-2.5 px-3">&lt; 108 kg/ha</td>
                <td className="py-2.5 px-3 text-[#16A34A] font-semibold">108 – 280 kg/ha</td>
                <td className="py-2.5 pl-3">&gt; 280 kg/ha</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-sans font-semibold">Salinity (EC)</td>
                <td className="py-2.5 px-3 text-[#16A34A] font-semibold">&lt; 1.0 dS/m (Normal)</td>
                <td className="py-2.5 px-3">1.0 – 2.0 dS/m (Slight)</td>
                <td className="py-2.5 pl-3 text-[#DC2626]">&gt; 2.0 dS/m (Saline)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Scientific Limitations & Safety */}
      <section className="p-6 rounded-xl bg-[#F4EFE8] border border-[#D9C8B2] space-y-2.5 text-sm text-[#3B2A1A]">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0F1F16]">
          <ShieldCheck className="w-4 h-4 text-[#7A512A]" />
          <span>Transparency &amp; Scientific Limitations</span>
        </div>
        <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
          <li>
            Soil photographs show only visible surface traits (color, clods, moisture sheen) — they
            cannot replace chemical laboratory soil testing for pH, NPK, or micronutrients.
          </li>
          <li>
            Market profitability calculations are planning estimates only and do not guarantee future
            mandi prices or harvest yields.
          </li>
          <li>
            Before applying bulk soil reclamation materials (agricultural lime or gypsum) or treating
            suspected crop diseases, consult your local Krishi Vigyan Kendra (KVK) agronomist.
          </li>
        </ul>
      </section>
    </div>
  );
}
