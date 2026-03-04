// CityMap.jsx - Interactive D3 city map component

import * as d3 from 'd3';
import React, { useEffect, useMemo, useRef } from 'react';
import useSimulationStore from '../store/simulationStore';

const SVG_SIZE = 800;

/* ── Congestion colour scale ─────────────────────────────────────────────── */
const colorLow = '#22c55e';   // green  – free flow
const colorMid = '#f59e0b';   // amber  – moderate
const colorHigh = '#ef4444';   // red    – congested

function congestionColor(ratio) {
    const r = Math.max(0, Math.min(1, ratio || 0));
    if (r < 0.5) return d3.interpolateRgb(colorLow, colorMid)(r * 2);
    return d3.interpolateRgb(colorMid, colorHigh)((r - 0.5) * 2);
}

/* ── Vehicle status colours ──────────────────────────────────────────────── */
const vehicleColor = {
    idle: '#64748b',
    dispatched: '#3b82f6',
    pickup: '#f59e0b',
    dropoff: '#a855f7',
};

export default React.memo(function CityMap() {
    const svgRef = useRef(null);

    const {
        graphData, congestion,
        passengers,
        selectedOrigin, selectedDestination,
        activeBooking,
        setOrigin, setDestination,
    } = useSimulationStore();

    /* ── Build node position lookup ─────────────────────────────────────────── */
    const nodeMap = useMemo(() => {
        if (!graphData) return {};
        const m = {};
        graphData.nodes.forEach(n => { m[n.id] = { x: n.x, y: n.y }; });
        return m;
    }, [graphData]);

    /* ── Passenger count per origin node ────────────────────────────────────── */
    const passengersByNode = useMemo(() => {
        const m = {};
        passengers
            .filter(p => p.status === 'waiting' || p.status === 'assigned')
            .forEach(p => {
                m[p.origin] = (m[p.origin] || 0) + 1;
            });
        return m;
    }, [passengers]);

    /* ── Node click handler ──────────────────────────────────────────────────── */
    const handleNodeClick = (nodeId) => {
        const state = useSimulationStore.getState();
        if (state.selectedOrigin === null) {
            state.setOrigin(nodeId);
        } else if (state.selectedDestination === null && nodeId !== state.selectedOrigin) {
            state.setDestination(nodeId);
        }
    };

    /* ── (Re-)draw static graph structure when graphData loads ──────────────── */
    useEffect(() => {
        if (!graphData || !svgRef.current) return;

        const svg = d3.select(svgRef.current);
        svg.selectAll('*').remove();   // clear on re-draw

        /* Background */
        svg.append('rect')
            .attr('width', SVG_SIZE).attr('height', SVG_SIZE)
            .attr('fill', '#0f172a');

        /* Layer groups — rendered bottom-to-top */
        svg.append('g').attr('id', 'layer-edges');
        svg.append('g').attr('id', 'layer-route-preview');
        svg.append('g').attr('id', 'layer-booking-path');
        svg.append('g').attr('id', 'layer-passengers');
        svg.append('g').attr('id', 'layer-nodes');
        svg.append('g').attr('id', 'layer-vehicles');

        /* ── LAYER 1: EDGES ────────────────────────────────────────────────────── */
        d3.select('#layer-edges')
            .selectAll('line')
            .data(graphData.edges, d => `${d.source}_${d.target}`)
            .join('line')
            .attr('class', 'edge')
            .attr('data-key', d => `${d.source}_${d.target}`)
            .attr('x1', d => nodeMap[d.source]?.x ?? 0)
            .attr('y1', d => nodeMap[d.source]?.y ?? 0)
            .attr('x2', d => nodeMap[d.target]?.x ?? 0)
            .attr('y2', d => nodeMap[d.target]?.y ?? 0)
            .attr('stroke', d => congestionColor(d.congestion_ratio))
            .attr('stroke-width', d => (d.congestion_ratio > 0.7 ? 3 : 2))
            .attr('stroke-opacity', 0.7);

        /* ── LAYER 5: NODES ────────────────────────────────────────────────────── */
        d3.select('#layer-nodes')
            .selectAll('circle')
            .data(graphData.nodes, d => d.id)
            .join(enter => {
                const g = enter.append('g')
                    .attr('class', 'node-group')
                    .attr('transform', d => `translate(${d.x},${d.y})`)
                    .style('cursor', 'pointer')
                    .on('click', (_, d) => handleNodeClick(d.id));

                g.append('circle')
                    .attr('r', 5)
                    .attr('class', 'node-circle')
                    .attr('fill', '#475569')
                    .attr('stroke', '#1e293b')
                    .attr('stroke-width', 1);

                g.append('title').text(d => `Node ${d.id}`);
                return g;
            });

    }, [graphData, nodeMap]); // eslint-disable-line react-hooks/exhaustive-deps

    /* ── Update EDGE colours on congestion change ───────────────────────────── */
    useEffect(() => {
        if (!graphData) return;
        d3.select('#layer-edges')
            .selectAll('line.edge')
            .each(function (d) {
                const ratio = congestion[`${d.source}_${d.target}`] ?? d.congestion_ratio ?? 0;
                d3.select(this)
                    .attr('stroke', congestionColor(ratio))
                    .attr('stroke-width', ratio > 0.7 ? 3 : 2);
            });
    }, [congestion, graphData]);

    /* ── Update NODE colours on selection change ────────────────────────────── */
    useEffect(() => {
        if (!graphData) return;
        d3.select('#layer-nodes')
            .selectAll('.node-group')
            .each(function (d) {
                let fill = '#475569';
                if (d.id === selectedOrigin) fill = '#22c55e';
                else if (d.id === selectedDestination) fill = '#3b82f6';
                d3.select(this).select('.node-circle').attr('fill', fill);
            });
    }, [selectedOrigin, selectedDestination, graphData]);

    /* ── LAYER 2: ROUTE PREVIEW (dashed polyline) ───────────────────────────── */
    useEffect(() => {
        const layer = d3.select('#layer-route-preview');
        layer.selectAll('*').remove();
        if (selectedOrigin === null || selectedDestination === null || !nodeMap[selectedOrigin]) return;

        const o = nodeMap[selectedOrigin];
        const d = nodeMap[selectedDestination];
        if (!o || !d) return;

        layer.append('line')
            .attr('x1', o.x).attr('y1', o.y)
            .attr('x2', d.x).attr('y2', d.y)
            .attr('stroke', 'white')
            .attr('stroke-width', 2)
            .attr('stroke-dasharray', '5,5')
            .attr('opacity', 0.5);
    }, [selectedOrigin, selectedDestination, nodeMap]);

    /* ── LAYER 3: BOOKING PATH (solid coloured line) ────────────────────────── */
    useEffect(() => {
        const layer = d3.select('#layer-booking-path');
        layer.selectAll('*').remove();
        if (!activeBooking || !graphData) return;

        // Find the matching passenger to get origin+destination
        const p = passengers.find(px => px.id === activeBooking.passenger_id);
        if (!p || !nodeMap[p.origin] || !nodeMap[p.destination]) return;

        const o = nodeMap[p.origin];
        const dst = nodeMap[p.destination];

        layer.append('line')
            .attr('x1', o.x).attr('y1', o.y)
            .attr('x2', dst.x).attr('y2', dst.y)
            .attr('stroke', '#a855f7')
            .attr('stroke-width', 2.5)
            .attr('opacity', 0.85);
    }, [activeBooking, passengers, nodeMap, graphData]);

    /* ── LAYER 4: PASSENGER MARKERS (pulsing circles + count badges) ─────────── */
    useEffect(() => {
        const layer = d3.select('#layer-passengers');
        layer.selectAll('*').remove();

        Object.entries(passengersByNode).forEach(([nodeId, count]) => {
            const pos = nodeMap[nodeId];
            if (!pos) return;

            const g = layer.append('g').attr('transform', `translate(${pos.x},${pos.y})`);

            // Outer pulse ring (animated via CSS)
            g.append('circle')
                .attr('r', 10)
                .attr('fill', '#ef4444')
                .attr('opacity', 0.35)
                .attr('class', 'passenger-pulse');

            // Inner solid dot
            g.append('circle')
                .attr('r', 5)
                .attr('fill', '#ef4444');

            // Count badge (only if >1)
            if (count > 1) {
                g.append('circle')
                    .attr('cx', 7).attr('cy', -7).attr('r', 7)
                    .attr('fill', '#1e293b')
                    .attr('stroke', '#ef4444')
                    .attr('stroke-width', 1);
                g.append('text')
                    .attr('x', 7).attr('y', -3)
                    .attr('text-anchor', 'middle')
                    .attr('fill', 'white')
                    .attr('font-size', '8px')
                    .attr('font-weight', 'bold')
                    .text(count);
            }
        });
    }, [passengersByNode, nodeMap]);

    /* ── LAYER 6: VEHICLE MARKERS ───────────────────────────────────────────── */
    useEffect(() => {
        const unsub = useSimulationStore.subscribe((state) => {
            if (!svgRef.current) return;
            const layer = d3.select(svgRef.current).select('#layer-vehicles');
            if (layer.empty()) return;

            const currentVehicles = state.vehicles;
            const currentActiveBooking = state.activeBooking;

            layer.selectAll('.vehicle-group')
                .data(currentVehicles, d => d.id)
                .join(
                    enter => {
                        const g = enter.append('g')
                            .attr('class', 'vehicle-group')
                            .attr('transform', d => `translate(${d.x},${d.y})`);

                        g.append('circle')
                            .attr('class', 'vehicle-ring')
                            .attr('r', 11)
                            .attr('fill', 'none')
                            .attr('stroke', 'white')
                            .attr('stroke-width', 2)
                            .attr('opacity', 0);

                        g.append('circle')
                            .attr('class', 'vehicle-body')
                            .attr('r', 8);

                        g.append('title');
                        return g;
                    },
                    update => update,
                    exit => exit.remove()
                )
                .style('transition', 'transform 0.3s linear')
                .attr('transform', d => `translate(${d.x},${d.y})`)
                .each(function (d) {
                    const g = d3.select(this);
                    g.select('.vehicle-body')
                        .attr('fill', vehicleColor[d.status] ?? '#64748b');

                    g.select('.vehicle-ring')
                        .attr('opacity', currentActiveBooking && d.id === currentActiveBooking.vehicle_id ? 1 : 0);

                    g.select('title').text(`${d.id} [${d.status}]`);
                });
        });

        return unsub;
    }, []);

    return (
        <>
            <style>{`
        @keyframes passenger-pulse {
          0%, 100% { transform: scale(1);   opacity: 0.35; }
          50%       { transform: scale(1.4); opacity: 0.15; }
        }
        .passenger-pulse {
          animation: passenger-pulse 1.4s ease-in-out infinite;
          transform-origin: center;
          transform-box: fill-box;
        }
      `}</style>

            <svg
                ref={svgRef}
                width={SVG_SIZE}
                height={SVG_SIZE}
                style={{ borderRadius: '12px', display: 'block' }}
            />
        </>
    );
});
