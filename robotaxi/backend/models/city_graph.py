# city_graph.py - City road network graph model

from __future__ import annotations

import math
import random
from typing import Any, Dict, List, Tuple

from config import GRID_WIDTH_PX

# ---------------------------------------------------------------------------
# Layout constants
# ---------------------------------------------------------------------------
_GRID_N: int = 10                          # Nodes along each axis (10×10 = 100 nodes)
_PADDING: float = GRID_WIDTH_PX * 0.05    # 5 % padding on each side (40 px for 800-px grid)
_CELL: float = (GRID_WIDTH_PX - 2 * _PADDING) / (_GRID_N - 1)  # Pixel step between adjacent nodes

_FREE_FLOW_SPEED: float = 60.0
_CAPACITY: float = 100.0
_INIT_DENSITY: float = 0.1
_NUM_SHORTCUTS: int = 15                   # Extra diagonal edges added at construction


def _pixel(col: int, row: int) -> Tuple[float, float]:
    """Convert grid (col, row) to pixel (x, y) with padding."""
    return _PADDING + col * _CELL, _PADDING + row * _CELL


def _euclidean(x1: float, y1: float, x2: float, y2: float) -> float:
    return math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)


class CityGraph:
    """10 × 10 Manhattan-style directed road network.

    Node numbering: node ``i`` occupies grid column ``i % 10``, row ``i // 10``.
    Pixel coordinates are stored as node attributes ``x`` and ``y``.
    """

    def __init__(self, seed: int = 42) -> None:
        self.nodes: Dict[int, Dict[str, Any]] = {}
        # adjacency: self.edges[u][v] = { 'distance': ..., 'speed': ..., etc }
        self.edges: Dict[int, Dict[int, Dict[str, Any]]] = {}
        
        rng = random.Random(seed)
        self._build_nodes()
        self._build_grid_edges()
        self._add_diagonal_shortcuts(rng)

    # ------------------------------------------------------------------
    # Construction helpers
    # ------------------------------------------------------------------

    def _build_nodes(self) -> None:
        """Add 100 nodes with pixel-coordinate attributes."""
        for i in range(_GRID_N * _GRID_N):
            col, row = i % _GRID_N, i // _GRID_N
            x, y = _pixel(col, row)
            self.nodes[i] = {"x": x, "y": y, "col": col, "row": row}
            self.edges[i] = {}

    def _build_grid_edges(self) -> None:
        """Connect every node to its horizontal and vertical neighbours (both directions)."""
        for i in range(_GRID_N * _GRID_N):
            col, row = i % _GRID_N, i // _GRID_N
            # Right neighbour
            if col + 1 < _GRID_N:
                self._add_edge(i, i + 1)
                self._add_edge(i + 1, i)
            # Bottom neighbour
            if row + 1 < _GRID_N:
                self._add_edge(i, i + _GRID_N)
                self._add_edge(i + _GRID_N, i)

    def _add_diagonal_shortcuts(self, rng: random.Random) -> None:
        nodes = list(self.nodes.keys())
        added = 0
        attempts = 0
        while added < _NUM_SHORTCUTS and attempts < 500:
            attempts += 1
            u, v = rng.sample(nodes, 2)
            if v in self.edges.get(u, {}):
                continue
            # Only add if they are not direct grid neighbours (Manhattan distance > 1)
            col_u, row_u = u % _GRID_N, u // _GRID_N
            col_v, row_v = v % _GRID_N, v // _GRID_N
            if abs(col_u - col_v) + abs(row_u - row_v) <= 1:
                continue
            self._add_edge(u, v)
            added += 1

    def _add_edge(self, u: int, v: int) -> None:
        """Add a directed edge with default traffic attributes."""
        xu, yu = self.nodes[u]["x"], self.nodes[u]["y"]
        xv, yv = self.nodes[v]["x"], self.nodes[v]["y"]
        dist = _euclidean(xu, yu, xv, yv)
        density = _INIT_DENSITY
        speed = _FREE_FLOW_SPEED
        
        if u not in self.edges:
            self.edges[u] = {}
            
        self.edges[u][v] = {
            "distance": dist,
            "speed": speed,
            "density": density,
            "capacity": _CAPACITY,
            "flow": density * speed,
        }

    # ------------------------------------------------------------------
    # Public interface
    # ------------------------------------------------------------------

    def get_pixel_pos(self, node_id: int) -> Tuple[float, float]:
        """Return the (x, y) pixel coordinate of a node.

        Args:
            node_id: Integer node index (0 – 99).

        Returns:
            Tuple ``(x, y)`` in pixels.
        """
        n = self.nodes[node_id]
        return n["x"], n["y"]

    def update_congestion(self, t: float) -> None:
        """Recompute edge densities, speeds, and flows for simulation time *t*.

        Uses a sinusoidal demand pattern (Eq. 8 in the framework):

        .. code-block::

            density = 0.1 + 0.4 * |sin(ω t)|
            speed   = v_f * (1 − min(density, 0.9))   [Greenshields]
            flow    = density * speed

        Args:
            t: Current simulation time step.
        """
        new_density: float = 0.1 + 0.4 * abs(math.sin(0.628 * t))
        new_speed: float = _FREE_FLOW_SPEED * (1.0 - min(new_density, 0.9))
        new_flow: float = new_density * new_speed

        for u in self.edges:
            for v, data in self.edges[u].items():
                data["density"] = new_density
                data["speed"] = new_speed
                data["flow"] = new_flow

    def get_travel_cost(self, i: int, j: int) -> float:
        """Travel cost for edge (i → j): c_ij = d_ij / v_ij  (Equation 5).

        Args:
            i: Source node.
            j: Target node.

        Returns:
            Travel time in abstract cost units.
        """
        data = self.edges[i][j]
        return data["distance"] / data["speed"]

    def get_congestion_ratio(self, i: int, j: int) -> float:
        """Volume-to-capacity ratio for edge (i → j): flow / capacity  (Equation 8).

        Args:
            i: Source node.
            j: Target node.

        Returns:
            Float in [0, 1+]; values > 1 indicate over-capacity.
        """
        data = self.edges[i][j]
        return data["flow"] / data["capacity"]

    def to_json(self) -> Dict[str, Any]:
        """Serialise the graph for the frontend.

        Returns:
            A dict with:
            - ``"nodes"``: list of ``{id, x, y}`` dicts.
            - ``"edges"``: list of ``{source, target, congestion_ratio, distance}`` dicts.
        """
        nodes: List[Dict[str, Any]] = [
            {"id": n, "x": data["x"], "y": data["y"]}
            for n, data in self.nodes.items()
        ]
        
        edges: List[Dict[str, Any]] = []
        for u in self.edges:
            for v, data in self.edges[u].items():
                edges.append({
                    "source": u,
                    "target": v,
                    "congestion_ratio": self.get_congestion_ratio(u, v),
                    "distance": data["distance"],
                })
                
        return {"nodes": nodes, "edges": edges}
