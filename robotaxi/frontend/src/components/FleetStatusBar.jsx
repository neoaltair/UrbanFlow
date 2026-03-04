// FleetStatusBar.jsx - Top status bar with live fleet and passenger stats

import useSimulationStore from '../store/simulationStore';

/* ── Stat pill ────────────────────────────────────────────────────────────── */
function StatPill({ icon, label, value, valueClass = 'text-white' }) {
    return (
        <div className="flex items-center gap-1.5 bg-slate-800 rounded-lg px-3 py-1 border border-slate-700">
            <span className="text-sm">{icon}</span>
            <span className="text-slate-400 text-xs whitespace-nowrap">{label}</span>
            <span className={`font-bold text-xs ${valueClass}`}>{value}</span>
        </div>
    );
}

/* ── Main component ───────────────────────────────────────────────────────── */
export default function FleetStatusBar() {
    const { vehicles, passengers, metrics } = useSimulationStore();

    /* ── Vehicle counts ─── */
    const activeCount = vehicles.filter(v => v.status !== 'idle').length;
    const idleCount = vehicles.filter(v => v.status === 'idle').length;
    const dispatchedCount = vehicles.filter(v => v.status === 'dispatched').length;

    /* ── Passenger counts ─── */
    const waitingCount = passengers.filter(p => p.status === 'waiting').length;
    const servedCount = passengers.filter(p => p.status === 'served').length;

    /* ── Latest metric values ─── */
    const utilization = metrics?.proposed?.fleet_utilization?.slice(-1)[0] ?? 0;
    const avgWait = metrics?.proposed?.waiting_time?.slice(-1)[0] ?? 0;

    /* Utilization colour: green ≥ 70 %, amber < 70 % */
    const utilClass = utilization >= 0.7 ? 'text-emerald-400' : 'text-amber-400';
    /* Wait colour: green ≤ 3 min, amber > 3 */
    const waitClass = avgWait <= 3 ? 'text-emerald-400' : 'text-amber-400';

    return (
        <div className="w-full h-full flex items-center gap-2 px-4 bg-slate-950 border-b border-slate-800 shadow-sm">
            {/* Brand */}
            <span className="text-white font-bold text-sm tracking-tight mr-3 shrink-0 flex items-center gap-2">
                <span className="text-lg">🤖</span> RoboFleet
            </span>

            {/* Divider */}
            <div className="w-px h-5 bg-slate-800 shrink-0 mr-1" />

            {/* Stat pills */}
            <div className="flex items-center gap-3 overflow-x-auto">
                <StatPill icon="🚗" label="Active"
                    value={activeCount}
                    valueClass="text-blue-400" />

                <StatPill icon="⏳" label="Idle"
                    value={idleCount}
                    valueClass="text-slate-300" />

                <StatPill icon="📡" label="Dispatched"
                    value={dispatchedCount}
                    valueClass="text-indigo-400" />

                <StatPill icon="👤" label="Waiting"
                    value={waitingCount}
                    valueClass={waitingCount > 5 ? 'text-amber-400' : 'text-white'} />

                <StatPill icon="✅" label="Served"
                    value={servedCount}
                    valueClass="text-emerald-400" />

                <StatPill icon="⚡" label="Utilization"
                    value={`${(utilization * 100).toFixed(1)}%`}
                    valueClass={utilClass} />

                <StatPill icon="🕐" label="Avg Wait"
                    value={`${avgWait.toFixed(1)} min`}
                    valueClass={waitClass} />
            </div>
        </div>
    );
}
