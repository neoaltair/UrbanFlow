# UrbanFlow: Dynamic Robotaxi Fleet Optimization

UrbanFlow is a sophisticated simulation platform designed to study and optimize robotaxi fleet operations under time-varying traffic conditions. It implements a **Rolling Horizon Optimization** strategy to dynamically assign vehicles to passengers, considering real-time traffic flow and demand.

## 🚀 Key Features

- **Dynamic Fleet Management**: Real-time vehicle dispatching and routing using a rolling-horizon framework.
- **Traffic Simulation**: Time-dependent edge weights in the city graph to simulate realistic congestion patterns.
- **Interactive Visualization**: A high-performance D3.js-powered map for monitoring vehicle movements and passenger statuses.
- **Real-time Metrics**: Live dashboards showing performance indicators like wait times, vehicle occupancy, and system throughput.
- **Simulation Controls**: Ability to pause, resume, reset, and adjust simulation speed (1x to 10x).

## 🛠️ Tech Stack

- **Backend**: Python, FastAPI, Uvicorn, Pydantic.
- **Frontend**: React, Vite, D3.js, TailwindCSS, Framer Motion, Recharts.
- **Communication**: WebSockets for low-latency state streaming.

## 📁 Project Structure

```text
dsc-robo/
├── robotaxi/
│   ├── backend/          # FastAPI server & simulation core
│   │   ├── core/         # Fleet management & optimization logic
│   │   ├── models/       # Data models (Passenger, Vehicle, Graph)
│   │   └── main.py       # Entry point
│   └── frontend/         # React + Vite application
│       ├── src/          # Components, Hooks, and D3 logic
│       └── package.json
└── README.md             # Project documentation
```

## ⚙️ Getting Started

### Prerequisites

- Python 3.9+
- Node.js 18+

### 1. Setup Backend

Navigate to the backend directory and install dependencies:

```bash
cd robotaxi/backend
pip install -r requirements.txt
python main.py
```
The backend will start at `http://localhost:8000`.

### 2. Setup Frontend

Navigate to the frontend directory, install dependencies, and start the development server:

```bash
cd robotaxi/frontend
npm install
npm run dev
```
The frontend will be available at `http://localhost:5173`.

## 📈 Optimization Strategy

The core of UrbanFlow is the **Rolling Horizon** algorithm. Instead of solving a static optimization problem, the system continuously re-evaluates the fleet state and passenger requests within a shifting time window. This allows the system to adapt to new requests and changing traffic speeds dynamically.

## 📝 License

This project is for research and educational purposes.
