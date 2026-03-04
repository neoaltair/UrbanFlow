# fleet_manager.py - High-level fleet state management and coordination

from __future__ import annotations

import random
from typing import Any, Dict, List, Optional

import core.routing as routing_module
from config import FLEET_SIZE, ROLLING_HORIZON, TICK_INTERVAL_SECONDS
from core.assignment import AssignmentOptimizer
from core.demand_model import DemandModel
from core.energy import EnergyModel
from core.rolling_horizon import RollingHorizonController
from core.routing import interpolate_position
from core.traffic_model import TrafficModel
from metrics.tracker import PerformanceTracker
from models.city_graph import CityGraph
from models.passenger import Passenger
from models.vehicle import Vehicle
from simulation.baseline import BaselineSystem

# ---------------------------------------------------------------------------
# Vehicle colour palette for proposed-system fleet
# ---------------------------------------------------------------------------
_VEHICLE_COLORS: List[str] = [
    "#00BCD4", "#2196F3", "#9C27B0", "#E91E63",
    "#FF5722", "#4CAF50", "#FF9800", "#03A9F4",
    "#8BC34A", "#F44336", "#673AB7", "#009688",
]


class FleetManager:
    """Central orchestrator for the robotaxi simulation.

    Owns every subsystem and drives the simulation tick-by-tick:

    - :class:`~models.city_graph.CityGraph`  — road network
    - :class:`~core.traffic_model.TrafficModel`  — live edge congestion
    - :class:`~core.demand_model.DemandModel`  — stochastic passenger arrivals
    - :class:`~core.assignment.AssignmentOptimizer`  — Hungarian dispatcher
    - :class:`~core.rolling_horizon.RollingHorizonController`  — look-ahead
    - :class:`~core.energy.EnergyModel`  — fuel / emission per trip
    - :class:`~metrics.tracker.PerformanceTracker`  — time-series metrics
    - :class:`~simulation.baseline.BaselineSystem`  — naive comparator
    """

    def __init__(self) -> None:
        self._init_systems()

    # ------------------------------------------------------------------
    # Initialisation
    # ------------------------------------------------------------------

    def _init_systems(self) -> None:
        """Construct all subsystems and spawn the initial vehicle fleet."""
        # Core infrastructure
        self.graph = CityGraph()
        self.traffic_model = TrafficModel(self.graph)
        self.demand_model = DemandModel(self.graph)

        # Optimisation layer
        self.assignment_optimizer = AssignmentOptimizer(self.graph, routing_module)
        self.rolling_horizon = RollingHorizonController(
            self.assignment_optimizer, routing_module, self.graph
        )

        # Analytics
        self.energy_model = EnergyModel()
        self.tracker = PerformanceTracker()

        # Baseline comparator (owns its own separate fleet)
        self.baseline = BaselineSystem(self.graph)

        # Simulation clock
        self.current_time: float = 0.0
        self.interval: int = 0

        # State stores
        self.vehicles: Dict[str, Vehicle] = {}
        self.passengers: Dict[str, Passenger] = {}
        self._step_delays: List[float] = []   # congestion delays this interval
        self._step_assignments: List[Any] = []  # assignments this interval
        self._tick_count: int = 0  # To track ticks for throttling

        self._spawn_fleet()

    def _spawn_fleet(self) -> None:
        """Spawn FLEET_SIZE vehicles distributed across the city graph."""
        node_ids = list(self.graph.nodes.keys())
        for i in range(FLEET_SIZE):
            node = random.choice(node_ids)
            x, y = self.graph.get_pixel_pos(node)
            color = _VEHICLE_COLORS[i % len(_VEHICLE_COLORS)]
            v = Vehicle(
                id=f"V{i:03d}",
                node=node,
                x=x,
                y=y,
                status="idle",
                passenger_id=None,
                route=[],
                route_progress=0.0,
                speed=60.0,
                energy_used=0.0,
                color=color,
            )
            self.vehicles[v.id] = v

    # ------------------------------------------------------------------
    # Vehicle movement
    # ------------------------------------------------------------------

    def advance_vehicles(self) -> None:
        """Move every active (non-idle) vehicle one tick forward along its route.

        Per tick for each dispatched/pickup vehicle:

        1. Increment ``route_progress`` by ``0.1``.
        2. If ``route_progress >= 1.0``: advance to the next route node,
           accrue energy for the traversed edge, reset progress to ``0.0``.
        3. Interpolate ``(x, y)`` pixel position between current and next node.
        4. **Pickup trigger** — when a ``"dispatched"`` vehicle reaches the
           passenger's origin node, call ``passenger.pickup(t)`` and set
           vehicle status to ``"pickup"``.
        5. **Drop-off trigger** — when a ``"pickup"`` vehicle exhausts its route
           (reached destination), call ``passenger.dropoff(t)``,
           ``vehicle.complete_trip()``, and add trip energy to
           ``vehicle.energy_used``.
        """
        t = self.current_time

        for vehicle in self.vehicles.values():
            if vehicle.status == "idle" or not vehicle.route:
                continue

            passenger: Optional[Passenger] = (
                self.passengers.get(vehicle.passenger_id)
                if vehicle.passenger_id else None
            )

            # Advance progress
            vehicle.route_progress += 0.3

            if vehicle.route_progress >= 1.0:
                # --- Node transition ---
                prev_node = vehicle.node
                next_node = vehicle.route[0]

                # Accrue edge energy
                if prev_node in self.graph.edges and next_node in self.graph.edges[prev_node]:
                    edge = self.graph.edges[prev_node][next_node]
                    trip_energy = self.energy_model.compute_trip_energy(
                        edge["distance"], edge["speed"]
                    )
                    vehicle.energy_used += trip_energy["fuel"]

                # Move to next node
                vehicle.node = next_node
                vehicle.route.pop(0)
                vehicle.route_progress = 0.0

                # Update pixel position to new node
                vehicle.x, vehicle.y = self.graph.get_pixel_pos(vehicle.node)

                # --- Pickup trigger ---
                if (
                    vehicle.status == "dispatched"
                    and passenger is not None
                    and vehicle.node == passenger.origin
                ):
                    passenger.pickup(t)
                    vehicle.status = "pickup"

                # --- Drop-off trigger ---
                if (
                    vehicle.status == "pickup"
                    and passenger is not None
                    and vehicle.node == passenger.destination
                ):
                    passenger.dropoff(t)
                    vehicle.complete_trip()
                    vehicle.status = "idle"
                    print(f"Trip complete: vehicle {vehicle.id} dropped off {passenger.id}")

            else:
                # Interpolate between current node and next node in route
                if vehicle.route:
                    vehicle.x, vehicle.y = interpolate_position(
                        vehicle.node, vehicle.route[0],
                        vehicle.route_progress, self.graph
                    )

    # ------------------------------------------------------------------
    # Simulation step
    # ------------------------------------------------------------------

    def step(self) -> Dict[str, Any]:
        """Advance the simulation by one tick and return the full state.

        Sequence of operations:

        1. Advance clock by ``TICK_INTERVAL_SECONDS``.
        2. Move all active vehicles (``advance_vehicles``).
        3. Generate new passenger requests (demand model).
        4. Update edge traffic state (traffic model).
        5. Run rolling-horizon assignment.
        6. Every ``ROLLING_HORIZON`` ticks, record metrics for both systems.
        7. Return complete state dict for WebSocket broadcast.

        Returns:
            Dict with keys:
            ``tick``, ``vehicles``, ``passengers``, ``metrics``, ``graph_congestion``.
        """
        # 1. Clock
        self.current_time += TICK_INTERVAL_SECONDS

        # 2. Move vehicles
        self.advance_vehicles()

        # 3. Demand generation
        new_passengers: List[Passenger] = self.demand_model.generate_requests(
            self.current_time, TICK_INTERVAL_SECONDS
        )
        for p in new_passengers:
            self.passengers[p.id] = p

        # 4. Traffic update
        self.traffic_model.update(
            self.current_time, list(self.vehicles.values())
        )

        self._tick_count += 1

        # 5. Rolling-horizon dispatch (Throttled to run every 5 ticks)
        if self._tick_count % 5 == 0:
            rh_result = self.rolling_horizon.step(
                list(self.vehicles.values()),
                new_passengers,
                self.current_time,
            )
            self._step_assignments.extend(rh_result["assignments"])
            self._step_delays.append(rh_result["delta"])

            # Also step the baseline with the same new passengers
            self.baseline.step(self.current_time, list(new_passengers))

        # Periodically clear the routing cache since congestion changes
        if self._tick_count % 20 == 0:
            routing_module.clear_cache()

        # 6. Record metrics every ROLLING_HORIZON ticks
        tick_index = int(self.current_time / TICK_INTERVAL_SECONDS)
        if tick_index % ROLLING_HORIZON == 0:
            self.interval += 1
            self.tracker.record(
                self.interval,
                list(self.vehicles.values()),
                list(self.passengers.values()),
                self.traffic_model,
                self._step_assignments,
                self._step_delays,
                self.energy_model,
            )
            self.tracker.record_baseline(
                self.interval,
                self.baseline.vehicles,
                list(self.passengers.values()),
                self.traffic_model,
                self._step_assignments,
                self._step_delays,
                self.energy_model,
            )
            # Clear interval accumulators
            self._step_assignments = []
            self._step_delays = []

        # 7. Build and return state
        return self.get_state()

    # ------------------------------------------------------------------
    # State snapshot
    # ------------------------------------------------------------------

    def get_state(self) -> Dict[str, Any]:
        """Serialise full simulation state for WebSocket broadcast.

        Returns:
            Dict with keys:

            - ``"tick"``             – current simulation time.
            - ``"vehicles"``         – list of all vehicle dicts.
            - ``"passengers"``       – list of active (non-served) passenger dicts.
            - ``"metrics"``          – latest metric snapshot + full time-series.
            - ``"graph_congestion"`` – congestion map for edge colouring.
        """
        active_passengers = [
            p.to_dict()
            for p in self.passengers.values()
            if p.status not in ("served",)
        ]

        return {
            "tick": self.current_time,
            "vehicles": [v.to_dict() for v in self.vehicles.values()],
            "passengers": active_passengers,
            "metrics": {
                "summary": self.tracker.summary(),
            },
            "graph_congestion": self.traffic_model.get_congestion_map(),
        }

    # ------------------------------------------------------------------
    # Reset
    # ------------------------------------------------------------------

    def reset(self) -> None:
        """Reinitialise all subsystems and restart the simulation from zero."""
        self._init_systems()
        self.passengers = {}
