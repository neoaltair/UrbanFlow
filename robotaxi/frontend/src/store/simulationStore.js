// simulationStore.js - Global state store for simulation data (Zustand)

import { create } from 'zustand';

const useSimulationStore = create((set) => ({
    // -------------------------------------------------------------------------
    // State
    // -------------------------------------------------------------------------

    /** Array of vehicle objects received from the backend */
    vehicles: [],

    /** Array of active (non-served) passenger objects from the backend */
    passengers: [],

    /** City graph data: { nodes: [{id, x, y}], edges: [{source, target, ...}] } */
    graphData: null,

    /** Edge congestion map: { "source_target": ratio } */
    congestion: {},

    /** Metric time-series: { proposed: { metric: [values] }, baseline: { metric: [values] } } */
    metrics: { proposed: {}, baseline: {} },

    /** Current simulation clock tick */
    tick: 0,

    /** Whether the simulation is actively ticking (WS connected + not paused) */
    isRunning: false,

    /** Whether the simulation has been explicitly paused by the user */
    isPaused: false,

    /** Current speed multiplier (1 = real-time, 2 = 2× speed, etc.) */
    simulationSpeed: 1,

    /** Node id of the selected pickup origin (for manual booking) */
    selectedOrigin: null,

    /** Node id of the selected drop-off destination (for manual booking) */
    selectedDestination: null,

    /** Active booking details: { passenger_id, status, vehicle_id } | null */
    activeBooking: null,

    /** Whether the WebSocket connection is currently open */
    isConnected: false,

    // -------------------------------------------------------------------------
    // Actions
    // -------------------------------------------------------------------------

    setVehicles: (vehicles) => set({ vehicles }),

    setPassengers: (passengers) => set({ passengers }),

    setGraphData: (data) => set({ graphData: data }),

    updateCongestion: (congestionMap) => set({ congestion: congestionMap }),

    updateMetrics: (metrics) =>
        set({
            metrics: {
                proposed: metrics?.proposed ?? {},
                baseline: metrics?.baseline ?? {},
            },
        }),

    setTick: (tick) => set({ tick }),

    setRunning: (bool) => set({ isRunning: bool }),

    setPaused: (bool) => set({ isPaused: bool }),

    setSpeed: (multiplier) => set({ simulationSpeed: multiplier }),

    setOrigin: (nodeId) => set({ selectedOrigin: nodeId }),

    setDestination: (nodeId) => set({ selectedDestination: nodeId }),

    setActiveBooking: (booking) => set({ activeBooking: booking }),

    setConnected: (bool) => set({ isConnected: bool, isRunning: bool }),

    /** Reset origin + destination selections without clearing an active booking */
    clearBookingSelection: () =>
        set({ selectedOrigin: null, selectedDestination: null }),

    /**
     * Atomic update from a WebSocket message.
     * Parses the raw message object and updates vehicles, passengers,
     * congestion, metrics, and tick in a single set() call to avoid
     * intermediate re-renders.
     *
     * @param {Object} message - Parsed JSON from the WebSocket broadcast:
     *   { tick, vehicles, passengers, graph_congestion, metrics: { summary, series } }
     */
    updateFromWebSocket: (message) => {
        if (!message) return;

        const update = {};

        if (message.tick !== undefined) update.tick = message.tick;
        if (message.vehicles) update.vehicles = message.vehicles;
        if (message.passengers) update.passengers = message.passengers;
        if (message.graph_congestion) update.congestion = message.graph_congestion;

        if (message.metrics?.series) {
            update.metrics = {
                proposed: message.metrics.series.proposed ?? {},
                baseline: message.metrics.series.baseline ?? {},
            };
        }

        set(update);
    },
}));

export default useSimulationStore;
