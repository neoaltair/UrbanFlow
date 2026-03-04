import sys
import os
import matplotlib.pyplot as plt
import numpy as np

# Ensure the backend directory is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from core.fleet_manager import FleetManager
from config import SIMULATION_STEPS, ROLLING_HORIZON

def run_simulation(steps=200):
    print(f"Starting simulation for {steps} steps...")
    fleet_manager = FleetManager()
    
    for i in range(steps):
        fleet_manager.step()
        if (i+1) % 50 == 0:
            print(f"  Step {i+1}/{steps}...")
            
    return fleet_manager.tracker.to_dict()

def plot_metrics(metrics, output_dir="results"):
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
        
    proposed = metrics['proposed']
    baseline = metrics['baseline']
    
    # Define which metrics to plot
    plots = [
        ("waiting_time", "Average Waiting Time", "Time (s)"),
        ("fleet_utilization", "Fleet Utilization", "Ratio"),
        ("vehicle_energy", "Total Vehicle Energy", "Energy Units"),
        ("service_rate", "Service Rate", "Ratio"),
        ("operational_cost", "Operational Cost", "Cost Units")
    ]
    
    for key, title, ylabel in plots:
        plt.figure(figsize=(10, 6))
        
        # Proposed system data
        p_data = proposed.get(key, [])
        # IEEE 2025 (Baseline) system data
        b_data = baseline.get(key, [])
        
        intervals = range(len(p_data))
        
        plt.plot(intervals, p_data, label='Proposed System', color='#2196F3', linewidth=2, marker='o', markersize=4)
        plt.plot(intervals, b_data, label='IEEE 2025 System', color='#9E9E9E', linewidth=2, linestyle='--', marker='s', markersize=4)
        
        plt.title(f"Comparison: {title}", fontsize=14, pad=15)
        plt.xlabel("Simulation Interval", fontsize=12)
        plt.ylabel(ylabel, fontsize=12)
        plt.legend()
        plt.grid(True, linestyle=':', alpha=0.6)
        
        plt.tight_layout()
        filename = f"{key}_comparison.png"
        plt.savefig(os.path.join(output_dir, filename), dpi=300)
        plt.close()
        print(f"Saved plot: {filename}")

if __name__ == "__main__":
    # Run simulation
    # We run for more steps than config.SIMULATION_STEPS to get a better graph
    simulation_metrics = run_simulation(steps=500)
    
    # Generate plots
    plot_metrics(simulation_metrics)
    
    print("\nSimulation and plotting complete. Results saved in 'backend/results/'")
