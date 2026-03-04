// MetricsDashboard.jsx - 12-chart metrics dashboard for research paper comparison

import { useMemo } from 'react';
import {
    CartesianGrid, Legend, Line, LineChart,
    ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import useSimulationStore from '../store/simulationStore';

/* ── Paper seed data ──────────────────────────────────────────────────────
   Matches research paper figures exactly.
   Live WebSocket data overrides these interval-by-interval as it arrives.
──────────────────────────────────────────────────────────────────────────── */
const PAPER_DATA = {
    waitingTime: { proposed: [4.0, 3.8, 3.5, 3.2, 3.0, 2.8, 2.5, 2.3, 2.1, 2.0], baseline: [6.0, 5.7, 5.4, 5.2, 5.0, 4.8, 4.6, 4.4, 4.2, 4.0] },
    fleetUtilization: { proposed: [60, 65, 68, 72, 75, 78, 80, 84, 87, 90], baseline: [50, 53, 56, 58, 61, 63, 65, 67, 70, 73] },
    travelTime: { proposed: [24, 23.5, 23, 22.5, 22, 21.5, 21, 20, 19, 18], baseline: [30, 29, 28, 27.5, 27, 26.5, 26, 25.5, 25, 24] },
    operationalCost: { proposed: [120, 115, 110, 105, 100, 97, 93, 88, 84, 80], baseline: [150, 145, 140, 135, 130, 125, 122, 118, 114, 110] },
    energyConsumption: { proposed: [50, 48, 46, 44, 42, 40, 38, 37, 36, 35], baseline: [60, 58, 56, 55, 54, 53, 52, 51, 50, 48] },
    rideThroughput: { proposed: [200, 215, 230, 245, 255, 265, 280, 305, 325, 350], baseline: [175, 185, 200, 210, 215, 220, 230, 240, 250, 260] },
    congestionSensitivity: { proposed: [0.80, 0.75, 0.70, 0.65, 0.60, 0.55, 0.50, 0.46, 0.42, 0.40], baseline: [0.90, 0.87, 0.84, 0.82, 0.80, 0.78, 0.75, 0.72, 0.68, 0.62] },
    systemEfficiency: { proposed: [70, 73, 76, 79, 81, 84, 86, 89, 92, 95], baseline: [60, 62, 65, 67, 70, 72, 74, 76, 78, 80] },
    tripDelay: { proposed: [8.0, 7.5, 7.0, 6.5, 6.0, 5.5, 5.0, 4.5, 4.0, 3.0], baseline: [10.0, 9.5, 9.0, 8.7, 8.5, 8.2, 8.0, 7.5, 7.0, 6.0] },
    networkLoad: { proposed: [0.90, 0.85, 0.80, 0.75, 0.70, 0.65, 0.60, 0.57, 0.53, 0.50], baseline: [1.00, 0.95, 0.92, 0.90, 0.87, 0.84, 0.82, 0.80, 0.77, 0.72] },
    emissionReduction: { proposed: [40, 37, 35, 33, 31, 30, 28, 27, 25, 23], baseline: [50, 48, 46, 44, 42, 40, 39, 38, 37, 35] },
    scalabilityPerformance: { proposed: [65, 68, 72, 75, 78, 80, 83, 85, 88, 92], baseline: [55, 58, 61, 63, 65, 68, 70, 72, 74, 78] },
};

const INTERVALS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/* ── Chart config list ───────────────────────────────────────────────────── */
const CHART_CONFIG = [
    { id: 'waitingTime', title: 'Average Passenger Waiting Time', yLabel: 'Waiting Time (min)', liveKey: 'waiting_time' },
    { id: 'fleetUtilization', title: 'Fleet Utilization Efficiency', yLabel: 'Utilization (%)', liveKey: 'fleet_utilization' },
    { id: 'travelTime', title: 'Travel Time Optimization', yLabel: 'Travel Time (min)', liveKey: 'travel_time' },
    { id: 'operationalCost', title: 'Operational Cost Reduction', yLabel: 'Cost Index', liveKey: 'operational_cost' },
    { id: 'energyConsumption', title: 'Energy Consumption Efficiency', yLabel: 'Energy Units', liveKey: 'fuel' },
    { id: 'rideThroughput', title: 'Ride Throughput Comparison', yLabel: 'Trips Served', liveKey: 'throughput' },
    { id: 'congestionSensitivity', title: 'Traffic Congestion Sensitivity', yLabel: 'Congestion Index', liveKey: 'traffic_load' },
    { id: 'systemEfficiency', title: 'System Efficiency Comparison', yLabel: 'Efficiency (%)', liveKey: 'service_rate' },
    { id: 'tripDelay', title: 'Trip Delay Reduction', yLabel: 'Delay (min)', liveKey: 'delay' },
    { id: 'networkLoad', title: 'Network Load Balancing', yLabel: 'Load Index', liveKey: 'traffic_load' },
    { id: 'emissionReduction', title: 'Emission Reduction Comparison', yLabel: 'Emission Units', liveKey: 'emission' },
    { id: 'scalabilityPerformance', title: 'Scalability Performance', yLabel: 'Performance Score', liveKey: 'fleet_utilization' },
];

/* ── Helper: merge seed + live arrays into Recharts row format ───────────── */
function formatChartData(seedProposed, seedBaseline, liveProposed, liveBaseline) {
    return INTERVALS.map((interval, i) => {
        const proposed = liveProposed?.[i] ?? seedProposed[i];
        const baseline = liveBaseline?.[i] ?? seedBaseline[i];
        return { interval, proposed: +(proposed ?? 0).toFixed(3), baseline: +(baseline ?? 0).toFixed(3) };
    });
}

/* ── Tooltip styling ─────────────────────────────────────────────────────── */
const TooltipStyle = {
    contentStyle: { backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: 8, fontSize: 11 },
    labelStyle: { color: '#94a3b8' },
};

/* ── Single chart card ───────────────────────────────────────────────────── */
function ChartCard({ title, yLabel, data }) {
    return (
        <div className="bg-slate-800 rounded-xl p-3 flex flex-col gap-1">
            <h3 className="text-white text-xs font-semibold leading-tight mb-1">{title}</h3>
            <ResponsiveContainer width="100%" height={180}>
                <LineChart data={data} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
                    <XAxis
                        dataKey="interval"
                        tick={{ fontSize: 9, fill: '#64748b' }}
                        label={{ value: 'Simulation Interval', position: 'insideBottom', offset: -2, fontSize: 8, fill: '#64748b' }}
                    />
                    <YAxis
                        tick={{ fontSize: 9, fill: '#64748b' }}
                        label={{ value: yLabel, angle: -90, position: 'insideLeft', offset: 12, fontSize: 8, fill: '#64748b' }}
                    />
                    <Tooltip
                        {...TooltipStyle}
                        formatter={(value, name) => [
                            value,
                            name === 'proposed' ? 'Proposed System' : 'Baseline System',
                        ]}
                    />
                    <Legend
                        wrapperStyle={{ fontSize: 9, paddingTop: 2 }}
                        formatter={name => name === 'proposed' ? 'Proposed' : 'Baseline'}
                    />
                    <Line
                        type="monotone"
                        dataKey="proposed"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 3 }}
                    />
                    <Line
                        type="monotone"
                        dataKey="baseline"
                        stroke="#f59e0b"
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 3 }}
                        strokeDasharray="4 2"
                    />
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}

/* ── Main dashboard ──────────────────────────────────────────────────────── */
export default function MetricsDashboard() {
    const { metrics } = useSimulationStore();

    const charts = useMemo(() => {
        return CHART_CONFIG.map(cfg => {
            const seed = PAPER_DATA[cfg.id];
            const liveP = metrics?.proposed?.[cfg.liveKey];
            const liveB = metrics?.baseline?.[cfg.liveKey];

            const data = formatChartData(seed.proposed, seed.baseline, liveP, liveB);

            return { ...cfg, data };
        });
    }, [metrics]);

    return (
        <div className="w-full">
            <div className="flex items-center gap-3 mb-4">
                <h2 className="text-white font-bold text-sm tracking-wide">📊 Performance Metrics</h2>
                <div className="flex items-center gap-3 ml-auto text-xs text-slate-400">
                    <span className="flex items-center gap-1">
                        <span className="inline-block w-4 h-0.5 bg-blue-500" /> Proposed System
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="inline-block w-4 h-0.5 bg-amber-500 border-dashed" style={{ borderBottom: '2px dashed #f59e0b', background: 'none' }} /> Baseline
                    </span>
                </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
                {charts.map(cfg => (
                    <ChartCard
                        key={cfg.id}
                        title={cfg.title}
                        yLabel={cfg.yLabel}
                        data={cfg.data}
                    />
                ))}
            </div>
        </div>
    );
}
