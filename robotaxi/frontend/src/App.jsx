// App.jsx - Root application layout

import BookingPanel from './components/BookingPanel';
import CityMap from './components/CityMap';
import FleetStatusBar from './components/FleetStatusBar';
import MetricsDashboard from './components/MetricsDashboard';
import SimulationControls from './components/SimulationControls';
import useWebSocket from './hooks/useWebSocket';

export default function App() {
    // Mount WebSocket once at the root; store updates propagate to all children
    useWebSocket();

    return (
        <div className="min-h-screen bg-slate-900 text-white flex flex-col font-sans">
            {/* ── Top Bar (h-12 fixed height) ── */}
            <div className="h-12 shrink-0">
                <FleetStatusBar />
            </div>

            {/* ── Main Content Area ── */}
            <div className="flex flex-1 p-4 gap-6 min-h-0">

                {/* Left Sidebar: BookingPanel (w-72 = 288px) */}
                <aside className="w-72 shrink-0 flex flex-col">
                    <BookingPanel />
                </aside>

                {/* Center: CityMap + SimulationControls directly below it */}
                <main className="flex-1 flex flex-col items-center gap-6">
                    <div className="bg-slate-950 p-2 rounded-2xl border border-slate-800 shadow-xl">
                        <CityMap />
                    </div>
                    <div className="w-full max-w-[800px]">
                        <SimulationControls />
                    </div>
                </main>

            </div>

            {/* ── Bottom Area: Metrics Dashboard (Full Width) ── */}
            <section className="p-4 pt-0 shrink-0">
                <MetricsDashboard />
            </section>
        </div>
    );
}
