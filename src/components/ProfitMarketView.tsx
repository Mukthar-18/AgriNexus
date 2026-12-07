import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  Calculator,
  AlertTriangle,
  Plus,
  Trash2,
  RefreshCw,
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
import { apiRequest } from '../lib/api';
import type { CropProfile, MarketPriceRecord, UserProfile } from '../types';

interface ProfitMarketViewProps {
  user: UserProfile;
  onDataUpdated: () => void;
}

interface ComparisonRow {
  cropName: string;
  areaAcres: number;
  expectedYield: number;
  pricePerQuintal: number;
  totalCost: number;
  revenue: number;
  profit: number;
}

export default function ProfitMarketView({ user, onDataUpdated }: ProfitMarketViewProps) {
  const [marketData, setMarketData] = useState<{
    records: MarketPriceRecord[];
    isLiveApi: boolean;
    notice: string;
  } | null>(null);
  const [stateFilter, setStateFilter] = useState('All');
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [crops, setCrops] = useState<CropProfile[]>([]);

  // Profitability Calculator state
  const [cropName, setCropName] = useState('Maize (Corn)');
  const [areaAcres, setAreaAcres] = useState(String(user.farm_size_acres || 2.5));
  const [expectedYield, setExpectedYield] = useState('60');
  const [sellingPrice, setSellingPrice] = useState('2290');
  const [seedCost, setSeedCost] = useState('7500');
  const [fertilizerCost, setFertilizerCost] = useState('12000');
  const [labourCost, setLabourCost] = useState('24000');
  const [irrigationCost, setIrrigationCost] = useState('6500');
  const [otherCost, setOtherCost] = useState('5000');
  const [marketSource, setMarketSource] = useState('Demonstration Reference Data (MSP & Seasonal APMC Benchmarks)');
  const [marketLocation, setMarketLocation] = useState('Nizamabad APMC, Telangana');
  const [isDemoPrice, setIsDemoPrice] = useState(true);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Innovation Feature E: Multi-Crop Profit Comparison
  const [comparisonList, setComparisonList] = useState<ComparisonRow[]>([
    {
      cropName: 'Maize (Corn)',
      areaAcres: 2.5,
      expectedYield: 60,
      pricePerQuintal: 2290,
      totalCost: 55000,
      revenue: 137400,
      profit: 82400,
    },
    {
      cropName: 'Paddy (Rice)',
      areaAcres: 2.5,
      expectedYield: 55,
      pricePerQuintal: 2380,
      totalCost: 68000,
      revenue: 130900,
      profit: 62900,
    },
    {
      cropName: 'Cotton',
      areaAcres: 2.5,
      expectedYield: 22.5,
      pricePerQuintal: 7280,
      totalCost: 84000,
      revenue: 163800,
      profit: 79800,
    },
  ]);

  const loadMarket = async (stateVal: string) => {
    setLoadingMarket(true);
    try {
      const res = await apiRequest<{
        records: MarketPriceRecord[];
        isLiveApi: boolean;
        notice: string;
      }>(`/api/market/prices?state=${encodeURIComponent(stateVal)}`);
      setMarketData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch market prices.');
    } finally {
      setLoadingMarket(false);
    }
  };

  useEffect(() => {
    loadMarket('All');
    apiRequest<{ crops: CropProfile[] }>('/api/crops/catalog')
      .then((res) => setCrops(res.crops))
      .catch(() => {});
  }, []);

  const totalCost =
    (Number(seedCost) || 0) +
    (Number(fertilizerCost) || 0) +
    (Number(labourCost) || 0) +
    (Number(irrigationCost) || 0) +
    (Number(otherCost) || 0);
  const expectedRevenue = Math.round((Number(expectedYield) || 0) * (Number(sellingPrice) || 0));
  const estimatedProfit = expectedRevenue - totalCost;
  const roiPct = totalCost > 0 ? ((estimatedProfit / totalCost) * 100).toFixed(1) : '0.0';

  const applyMarketRecordToCalculator = (record: MarketPriceRecord) => {
    const matchedCrop = crops.find((c) => c.name.toLowerCase() === record.crop.toLowerCase());
    const acresNum = Math.max(0.1, Number(areaAcres) || 1);
    setCropName(record.crop);
    setSellingPrice(String(record.modalPrice));
    if (matchedCrop) {
      setExpectedYield(String(Math.round(matchedCrop.typicalYieldQuintalsPerAcre * acresNum * 10) / 10));
    }
    setMarketSource(record.source);
    setMarketLocation(`${record.market}, ${record.state}`);
    setIsDemoPrice(record.isDemoData);
    setSaveMessage(`Loaded ${record.crop} modal price (₹${record.modalPrice}/qtl) from ${record.market}.`);
  };

  const handleSaveCalculation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      await apiRequest('/api/profit/calculate', {
        method: 'POST',
        body: {
          cropName,
          areaAcres: Number(areaAcres),
          expectedYieldQuintals: Number(expectedYield),
          sellingPricePerQuintal: Number(sellingPrice),
          seedCost: Number(seedCost),
          fertilizerCost: Number(fertilizerCost),
          labourCost: Number(labourCost),
          irrigationCost: Number(irrigationCost),
          otherCost: Number(otherCost),
          marketSource,
          marketLocation,
          isDemoPrice,
        },
      });
      setSaveMessage('Profitability estimate saved to your farm history.');
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save calculation.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddToComparison = () => {
    const entry: ComparisonRow = {
      cropName,
      areaAcres: Number(areaAcres) || 1,
      expectedYield: Number(expectedYield) || 0,
      pricePerQuintal: Number(sellingPrice) || 0,
      totalCost,
      revenue: expectedRevenue,
      profit: estimatedProfit,
    };
    setComparisonList((prev) => {
      const filtered = prev.filter((item) => item.cropName !== entry.cropName);
      return [...filtered, entry].slice(-5);
    });
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl sm:text-3xl leading-snug font-bold text-[#0F1F16] tracking-tight">
          Crop Profit and Market Analysis
        </h1>
        <p className="text-base text-[#2B3E33] mt-1.5 leading-relaxed">
          Calculate harvest revenue and net profit/loss, compare multiple crops side-by-side, and review mandi price benchmarks with transparent data provenance.
        </p>
      </div>

      {/* Market Source Transparency Banner */}
      {marketData && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
            marketData.isLiveApi
              ? 'bg-[#F2F8F4] border-[#BFE0CB] text-[#144A2C]'
              : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>
              {marketData.isLiveApi ? 'Live AGMARKNET Feed Active:' : 'Demonstration Reference Data Notice:'}
            </strong>{' '}
            {marketData.notice}
          </div>
        </div>
      )}

      {/* Profitability Calculator & Live Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveCalculation}
          className="lg:col-span-7 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#1B5E3A]" />
              <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">Crop Profitability Calculator</h2>
            </div>
            <span className="text-sm text-[#2B3E33]">All currency values in INR (₹)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-sm font-medium text-[#0F1F16] mb-1">Crop Selection</label>
              <input
                type="text"
                list="crop-list-options"
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm"
              />
              <datalist id="crop-list-options">
                {crops.map((c) => (
                  <option key={c.name} value={c.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0F1F16] mb-1">
                Area of Cultivation (Acres)
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={areaAcres}
                onChange={(e) => setAreaAcres(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0F1F16] mb-1">
                Expected Total Yield (Quintals)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.1"
                value={expectedYield}
                onChange={(e) => setExpectedYield(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#0F1F16] mb-1">
                Expected Selling Price (₹ / Quintal)
              </label>
              <input
                type="number"
                step="10"
                min="1"
                value={sellingPrice}
                onChange={(e) => {
                  setSellingPrice(e.target.value);
                  setMarketSource('Farmer Custom Price Entry');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#DFEAE3]">
            <div className="text-sm font-semibold text-[#2B3E33] mb-3">
              Total Cultivation Expenses for Entire Plot (₹)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm text-[#2B3E33] mb-1">Seed Cost (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={seedCost}
                  onChange={(e) => setSeedCost(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm text-[#2B3E33] mb-1">Fertilizer Cost (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={fertilizerCost}
                  onChange={(e) => setFertilizerCost(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm text-[#2B3E33] mb-1">Labour Cost (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={labourCost}
                  onChange={(e) => setLabourCost(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm text-[#2B3E33] mb-1">Irrigation Cost (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={irrigationCost}
                  onChange={(e) => setIrrigationCost(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm text-[#2B3E33] mb-1">
                  Other Expenses (Transport, Pest Care, Machinery ₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={otherCost}
                  onChange={(e) => setOtherCost(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5A8A8] text-sm text-[#991B1B]">
              {error}
            </div>
          )}
          {saveMessage && (
            <div className="p-3 rounded-lg bg-[#F2F8F4] border border-[#BFE0CB] text-sm text-[#144A2C]">
              {saveMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2.5 rounded-lg bg-[#1B5E3A] hover:bg-[#144A2C] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Saving Estimate...' : 'Save Calculation to History'}
            </button>
            <button
              type="button"
              onClick={handleAddToComparison}
              className="px-4 py-2.5 rounded-lg border border-[#1B5E3A] text-[#1B5E3A] hover:bg-[#F2F8F4] text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add to Multi-Crop Compare</span>
            </button>
          </div>
        </form>

        {/* Financial Output Card */}
        <div className="lg:col-span-5 p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-5">
          <div>
            <div className="text-sm text-[#2B3E33]">
              {cropName} · {areaAcres} Acres · {marketLocation}
            </div>
            <h2 className="text-xl font-bold leading-snug text-[#0F1F16] mt-0.5">Estimated Return Summary</h2>
          </div>

          <div className="space-y-3 text-sm font-mono tabular-nums">
            <div className="flex justify-between py-2 border-b border-[#DFEAE3]">
              <span className="font-sans text-[#2B3E33]">Expected Revenue (Yield × Price)</span>
              <span className="font-bold text-[#0F1F16]">
                ₹{expectedRevenue.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#DFEAE3]">
              <span className="font-sans text-[#2B3E33]">Total Cultivation Cost</span>
              <span className="font-semibold text-[#7A512A]">
                ₹{totalCost.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="font-sans font-bold text-[#0F1F16]">
                {estimatedProfit >= 0 ? 'Estimated Net Profit' : 'Estimated Net Loss'}
              </span>
              <span
                className={`text-xl font-bold ${
                  estimatedProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                }`}
              >
                {estimatedProfit >= 0 ? '+' : '-'}₹
                {Math.abs(estimatedProfit).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#DFEAE3] text-sm">
            <div className="p-3 rounded-lg bg-[#F5F9F6]">
              <div className="text-[#2B3E33]">Estimated Profit / Acre</div>
              <div className="font-mono tabular-nums font-bold text-sm text-[#0F1F16] mt-0.5">
                ₹{Math.round(estimatedProfit / Math.max(0.1, Number(areaAcres) || 1)).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F9F6]">
              <div className="text-[#2B3E33]">Estimated Return on Cost</div>
              <div className="font-mono tabular-nums font-bold text-sm text-[#0F1F16] mt-0.5">
                {roiPct}%
              </div>
            </div>
          </div>

          <div className="text-sm text-[#2B3E33] leading-relaxed pt-2 border-t border-[#DFEAE3]">
            <strong>Price Source:</strong> {marketSource}
            <br />
            <strong>Planning Disclaimer:</strong> Returns are mathematical estimates based on your
            inputs and reference mandi prices. Actual profits are never guaranteed and depend on
            rainfall, pest pressure, input inflation, and harvest-day mandi demand.
          </div>
        </div>
      </div>

      {/* Innovation Feature E: Multi-Crop Profit Comparison Chart */}
      <section className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#1B5E3A]" />
              <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">
                Multi-Crop Profit Comparison
              </h2>
            </div>
            <p className="text-sm text-[#2B3E33] mt-0.5">
              Compare estimated revenue, total cultivation cost, and net profit across candidate crops.
            </p>
          </div>
        </div>

        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonList} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#CFDCD4" />
              <XAxis dataKey="cropName" tick={{ fontSize: 13, fill: '#24382C' }} />
              <YAxis tick={{ fontSize: 13, fill: '#24382C' }} />
              <Tooltip
                formatter={(value: unknown) => `₹${Number(value).toLocaleString('en-IN')}`}
              />
              <Legend wrapperStyle={{ fontSize: 13, color: '#0F1F16' }} />
              <Bar dataKey="revenue" name="Expected Revenue (₹)" fill="#1B5E3A" radius={[4, 4, 0, 0]} />
              <Bar dataKey="totalCost" name="Cultivation Cost (₹)" fill="#7A512A" radius={[4, 4, 0, 0]} />
              <Bar dataKey="profit" name="Est. Net Profit (₹)" fill="#2E8B57" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse min-w-[660px]">
            <thead>
              <tr className="border-b border-[#CFDCD4] text-[#2B3E33]">
                <th className="py-2 pr-3 font-medium">Crop</th>
                <th className="py-2 px-3 font-medium text-right">Yield (Qtl)</th>
                <th className="py-2 px-3 font-medium text-right">Price (₹/Qtl)</th>
                <th className="py-2 px-3 font-medium text-right">Total Cost</th>
                <th className="py-2 px-3 font-medium text-right">Revenue</th>
                <th className="py-2 px-3 font-medium text-right">Est. Profit</th>
                <th className="py-2 pl-3 font-medium text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFEAE3] font-mono tabular-nums">
              {comparisonList.map((row) => (
                <tr key={row.cropName}>
                  <td className="py-2.5 pr-3 font-sans font-semibold text-[#0F1F16]">
                    {row.cropName}
                  </td>
                  <td className="py-2.5 px-3 text-right">{row.expectedYield}</td>
                  <td className="py-2.5 px-3 text-right">₹{row.pricePerQuintal.toLocaleString('en-IN')}</td>
                  <td className="py-2.5 px-3 text-right">₹{row.totalCost.toLocaleString('en-IN')}</td>
                  <td className="py-2.5 px-3 text-right">₹{row.revenue.toLocaleString('en-IN')}</td>
                  <td
                    className={`py-2.5 px-3 text-right font-bold ${
                      row.profit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    ₹{row.profit.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setComparisonList((prev) => prev.filter((p) => p.cropName !== row.cropName))
                      }
                      aria-label={`Remove ${row.cropName}`}
                      className="text-[#3B5245] hover:text-[#DC2626] p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Market Prices Table */}
      <section className="p-6 sm:p-7 rounded-2xl bg-white border border-[#CFDCD4] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold leading-snug text-[#0F1F16]">
              Mandi Market Prices &amp; Trends
            </h2>
            <p className="text-sm text-[#2B3E33] mt-0.5">
              Click “Use Price” on any commodity to populate the profitability calculator above.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                loadMarket(e.target.value);
              }}
              className="px-3.5 py-2.5 rounded-xl border border-[#B5C8BC] min-h-[44px] bg-white text-sm"
            >
              {[
                'All',
                'Telangana',
                'Andhra Pradesh',
                'Maharashtra',
                'Karnataka',
                'Madhya Pradesh',
                'Gujarat',
                'Rajasthan',
                'Uttar Pradesh',
              ].map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All States' : st}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => loadMarket(stateFilter)}
              disabled={loadingMarket}
              className="p-2 rounded-lg border border-[#B5C8BC] hover:bg-[#F2F8F4] text-[#0F1F16] cursor-pointer"
              aria-label="Refresh market prices"
            >
              <RefreshCw className={`w-4 h-4 ${loadingMarket ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-[#CFDCD4] text-[#2B3E33]">
                <th className="py-2.5 pr-3 font-medium">Commodity &amp; Variety</th>
                <th className="py-2.5 px-3 font-medium">Market Location</th>
                <th className="py-2.5 px-3 font-medium text-right">Min–Max (₹/Qtl)</th>
                <th className="py-2.5 px-3 font-medium text-right">Modal Price</th>
                <th className="py-2.5 px-3 font-medium">Data Source &amp; Updated</th>
                <th className="py-2.5 pl-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFEAE3]">
              {(marketData?.records || []).map((rec, idx) => (
                <tr key={`${rec.crop}-${rec.market}-${idx}`} className="hover:bg-[#F5F9F6]">
                  <td className="py-3 pr-3">
                    <div className="font-semibold text-[#0F1F16]">{rec.crop}</div>
                    <div className="text-[#2B3E33]">{rec.variety}</div>
                  </td>
                  <td className="py-3 px-3 text-[#24382C]">
                    {rec.market} · {rec.state}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#24382C]">
                    ₹{rec.minPrice.toLocaleString('en-IN')}–₹{rec.maxPrice.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0F1F16]">
                    ₹{rec.modalPrice.toLocaleString('en-IN')}
                    <div className="text-sm font-sans font-normal text-[#2B3E33]">
                      Trend: {rec.trend}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[#2B3E33]">
                    <div>{rec.isDemoData ? 'Demo Reference Benchmark' : 'AGMARKNET Live'}</div>
                    <div>{rec.lastUpdated}</div>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => applyMarketRecordToCalculator(rec)}
                      className="px-3 py-1.5 rounded-md border border-[#1B5E3A] text-[#1B5E3A] hover:bg-[#F2F8F4] font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Use Price
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
