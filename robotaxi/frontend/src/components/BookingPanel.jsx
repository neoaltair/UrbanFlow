// BookingPanel.jsx - Panel for requesting and managing a robotaxi booking

import { useCallback, useMemo, useState } from 'react';
import useWebSocket from '../hooks/useWebSocket';
import useSimulationStore from '../store/simulationStore';

/* ─── helpers ──────────────────────────────────────────────────────────── */

/** Manhattan-like distance in node-grid units (col/row) */
function nodeDist(aId, bId) {
    const aCol = aId % 10, aRow = Math.floor(aId / 10);
    const bCol = bId % 10, bRow = Math.floor(bId / 10);
    return Math.abs(aCol - bCol) + Math.abs(aRow - bRow);
}

/* ─── sub-components ───────────────────────────────────────────────────── */

function DashedBox({ label, value, color }) {
    return (
        <div className="border border-dashed border-slate-600 rounded-lg p-3 flex items-center gap-2">
            <span className="text-slate-400 text-xs font-semibold w-8 shrink-0">{label}</span>
            {value
                ? <span className={`text-sm font-bold ${color}`}>{value}</span>
                : <span className="text-slate-500 text-xs italic">—</span>}
        </div>
    );
}

function Spinner() {
    return (
        <div className="w-8 h-8 rounded-full border-2 border-slate-600 border-t-blue-400 animate-spin mx-auto" />
    );
}

/* ─── main component ───────────────────────────────────────────────────── */

export default function BookingPanel() {
    const {
        selectedOrigin, selectedDestination,
        activeBooking, vehicles, passengers,
        clearBookingSelection, setActiveBooking,
    } = useSimulationStore();

    const { sendBooking } = useWebSocket();
    const [isRequesting, setIsRequesting] = useState(false);
    const [tripSummary, setTripSummary] = useState(null);

    /* nearest idle vehicle distance */
    const nearestIdleDist = useMemo(() => {
        if (selectedOrigin === null) return null;
        const idle = vehicles.filter(v => v.status === 'idle');
        if (!idle.length) return null;
        return Math.min(...idle.map(v => nodeDist(v.node, selectedOrigin)));
    }, [vehicles, selectedOrigin]);

    const estWaitMin = nearestIdleDist !== null
        ? Math.ceil(nearestIdleDist / 3)   // ~3 nodes/tick → minutes
        : null;

    /* active passenger from booking */
    const bookedPassenger = useMemo(() => {
        if (!activeBooking) return null;
        return passengers.find(p => p.id === activeBooking.passenger_id) ?? null;
    }, [activeBooking, passengers]);

    /* assigned vehicle */
    const assignedVehicle = useMemo(() => {
        if (!activeBooking?.vehicle_id) return null;
        return vehicles.find(v => v.id === activeBooking.vehicle_id) ?? null;
    }, [activeBooking, vehicles]);

    /* detect state transitions */
    const bookingStatus = useMemo(() => {
        if (!activeBooking) return 'idle';
        if (tripSummary) return 'complete';
        if (!bookedPassenger) return 'waiting';

        const s = bookedPassenger.status;
        if (s === 'served') {
            // capture summary once
            return 'complete';
        }
        if (s === 'onboard') return 'onboard';
        if (s === 'assigned' || s === 'waiting') return assignedVehicle ? 'en_route' : 'finding';
        return 'finding';
    }, [activeBooking, bookedPassenger, assignedVehicle, tripSummary]);

    /* capture trip summary when served */
    useMemo(() => {
        if (bookedPassenger?.status === 'served' && !tripSummary) {
            setTripSummary({
                wait: bookedPassenger.waiting_time?.toFixed(1) ?? '—',
                travel: bookedPassenger.travel_time?.toFixed(1) ?? '—',
            });
        }
    }, [bookedPassenger, tripSummary]);

    /* handle request */
    const handleRequest = useCallback(async () => {
        if (selectedOrigin === null || selectedDestination === null) return;
        setIsRequesting(true);
        try {
            await sendBooking(selectedOrigin, selectedDestination);
            clearBookingSelection();
        } catch {
            /* error logged in hook */
        } finally {
            setIsRequesting(false);
        }
    }, [selectedOrigin, selectedDestination, sendBooking, clearBookingSelection]);

    /* reset everything */
    const handleReset = useCallback(() => {
        setActiveBooking(null);
        setTripSummary(null);
        clearBookingSelection();
    }, [setActiveBooking, clearBookingSelection]);

    /* ── vehicle en-route progress ───────────────────────────────────────── */
    const vehicleProgress = useMemo(() => {
        if (!assignedVehicle || !bookedPassenger) return 0;
        const total = nodeDist(assignedVehicle.node, bookedPassenger.origin);
        return Math.max(0, Math.min(100, 100 - total * 10));
    }, [assignedVehicle, bookedPassenger]);

    /* ─────────────────────────────────────────────────────────────────────── */
    /* Render                                                                   */
    /* ─────────────────────────────────────────────────────────────────────── */

    return (
        <div
            className="w-70 bg-slate-900 border border-slate-700 rounded-2xl p-4 flex flex-col gap-4 shadow-2xl"
            style={{ width: 280 }}
        >
            {/* ── Header ── */}
            <div className="flex items-center gap-2">
                <span className="text-xl">🚖</span>
                <h2 className="text-white font-bold text-base tracking-tight">Book a Robotaxi</h2>
            </div>

            {/* ── STATE 1: No selection ── */}
            {!activeBooking && selectedOrigin === null && (
                <>
                    <p className="text-slate-400 text-xs leading-relaxed">
                        Click any <span className="text-emerald-400 font-semibold">node</span> on the map to set
                        your pickup location, then click another for your destination.
                    </p>
                    <DashedBox label="From" value={null} />
                    <DashedBox label="To" value={null} />
                </>
            )}

            {/* ── STATE 2: Origin selected, no destination ── */}
            {!activeBooking && selectedOrigin !== null && selectedDestination === null && (
                <>
                    <DashedBox label="From" value={`Node ${selectedOrigin}`} color="text-emerald-400" />
                    <div className="border border-dashed border-blue-500/50 rounded-lg p-3 flex items-center gap-2 animate-pulse">
                        <span className="text-slate-400 text-xs font-semibold w-8 shrink-0">To</span>
                        <span className="text-slate-500 text-xs italic">Click map to set destination…</span>
                    </div>
                    <button
                        onClick={clearBookingSelection}
                        className="text-xs text-slate-400 hover:text-white transition-colors"
                    >
                        ✕ Clear selection
                    </button>
                </>
            )}

            {/* ── STATE 3: Both selected, ready to request ── */}
            {!activeBooking && selectedOrigin !== null && selectedDestination !== null && (
                <>
                    <DashedBox label="From" value={`Node ${selectedOrigin}`} color="text-emerald-400" />
                    <DashedBox label="To" value={`Node ${selectedDestination}`} color="text-blue-400" />

                    <div className="bg-slate-800 rounded-xl p-3 space-y-1">
                        <div className="flex justify-between text-xs text-slate-400">
                            <span>Nearest idle car</span>
                            <span className="text-white font-semibold">
                                {nearestIdleDist !== null ? `${nearestIdleDist} nodes` : 'Searching…'}
                            </span>
                        </div>
                        <div className="flex justify-between text-xs text-slate-400">
                            <span>Est. wait</span>
                            <span className="text-white font-semibold">
                                {estWaitMin !== null ? `~${estWaitMin} min` : '—'}
                            </span>
                        </div>
                    </div>

                    <button
                        onClick={handleRequest}
                        disabled={isRequesting}
                        className="w-full py-3 rounded-xl font-bold text-sm text-white
                       bg-gradient-to-r from-blue-600 to-indigo-600
                       hover:from-blue-500 hover:to-indigo-500
                       disabled:opacity-50 disabled:cursor-not-allowed
                       transition-all duration-200 shadow-lg shadow-blue-900/40"
                    >
                        {isRequesting ? 'Requesting…' : '🚀 REQUEST RIDE'}
                    </button>

                    <button onClick={clearBookingSelection} className="text-xs text-slate-500 hover:text-white transition-colors">
                        ✕ Clear
                    </button>
                </>
            )}

            {/* ── STATE 4: Finding vehicle ── */}
            {activeBooking && bookingStatus === 'finding' && (
                <div className="flex flex-col items-center gap-3 py-4">
                    <Spinner />
                    <p className="text-slate-300 text-sm font-semibold">Finding your vehicle…</p>
                    <p className="text-slate-500 text-xs font-mono">{activeBooking.passenger_id}</p>
                </div>
            )}

            {/* ── STATE 5: Vehicle en-route ── */}
            {activeBooking && bookingStatus === 'en_route' && (
                <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-2 text-blue-400 font-bold text-sm">
                        <span>🚗</span>
                        <span>Vehicle {assignedVehicle?.id} is on the way!</span>
                    </div>

                    <div className="bg-slate-800 rounded-xl p-3 space-y-2">
                        <div className="flex justify-between text-xs text-slate-400">
                            <span>Arriving in</span>
                            <span className="text-white font-semibold">
                                {nearestIdleDist !== null
                                    ? `~${nodeDist(assignedVehicle?.node ?? 0, bookedPassenger?.origin ?? 0)} nodes`
                                    : '…'}
                            </span>
                        </div>
                        {/* Progress bar */}
                        <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-blue-500 to-indigo-400 rounded-full transition-all duration-500"
                                style={{ width: `${vehicleProgress}%` }}
                            />
                        </div>
                    </div>

                    <p className="text-slate-500 text-xs font-mono">{activeBooking.passenger_id}</p>
                </div>
            )}

            {/* ── STATE 6: Onboard ── */}
            {activeBooking && bookingStatus === 'onboard' && (
                <div className="flex flex-col items-center gap-3 py-2">
                    <span className="text-3xl">🎉</span>
                    <p className="text-white font-bold text-sm">Enjoy your ride!</p>
                    <p className="text-slate-400 text-xs">
                        Heading to Node&nbsp;
                        <span className="text-blue-400 font-semibold">{bookedPassenger?.destination}</span>
                    </p>
                    <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-amber-400 to-purple-400 rounded-full animate-pulse" style={{ width: '60%' }} />
                    </div>
                </div>
            )}

            {/* ── STATE 7: Trip complete ── */}
            {(bookingStatus === 'complete' || tripSummary) && (
                <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                        <span>✅</span><span>You've arrived!</span>
                    </div>

                    {tripSummary && (
                        <div className="bg-slate-800 rounded-xl p-3 space-y-1">
                            <div className="flex justify-between text-xs text-slate-400">
                                <span>Wait time</span>
                                <span className="text-white font-semibold">{tripSummary.wait}s</span>
                            </div>
                            <div className="flex justify-between text-xs text-slate-400">
                                <span>Travel time</span>
                                <span className="text-white font-semibold">{tripSummary.travel}s</span>
                            </div>
                        </div>
                    )}

                    <button
                        onClick={handleReset}
                        className="w-full py-2.5 rounded-xl font-bold text-sm text-white
                       bg-gradient-to-r from-emerald-600 to-teal-600
                       hover:from-emerald-500 hover:to-teal-500
                       transition-all duration-200"
                    >
                        Book Another Ride
                    </button>
                </div>
            )}
        </div>
    );
}
