'use client';

import React from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Bar, Line, Doughnut } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export function ParticipationLineChart({
  data,
}: {
  data: Array<{ date: string; count: number; avgPercentage: number }>;
}) {
  return (
    <div style={{ height: 260 }}>
      <Line
        data={{
          labels: data.map((d) => d.date),
          datasets: [
            {
              label: 'Completed Attempts',
              data: data.map((d) => d.count),
              borderColor: '#2563eb',
              backgroundColor: 'rgba(37, 99, 235, 0.12)',
              fill: true,
              tension: 0.35,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { precision: 0 } },
          },
        }}
      />
    </div>
  );
}

export function ScoreDistributionBarChart({
  data,
}: {
  data: Array<{ range: string; count: number }>;
}) {
  return (
    <div style={{ height: 260 }}>
      <Bar
        data={{
          labels: data.map((d) => d.range),
          datasets: [
            {
              label: 'Students',
              data: data.map((d) => d.count),
              backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#059669'],
              borderRadius: 6,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, ticks: { precision: 0 } },
          },
        }}
      />
    </div>
  );
}

export function GradeDoughnutChart({
  data,
}: {
  data: Array<{ grade: string; count: number; color: string }>;
}) {
  return (
    <div style={{ height: 260 }}>
      <Doughnut
        data={{
          labels: data.map((d) => d.grade),
          datasets: [
            {
              data: data.map((d) => d.count),
              backgroundColor: data.map((d) => d.color || '#2563eb'),
              borderWidth: 2,
              borderColor: '#ffffff',
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom' },
          },
        }}
      />
    </div>
  );
}

export function PassFailChart({ passed, failed }: { passed: number; failed: number }) {
  return (
    <div style={{ height: 260 }}>
      <Doughnut
        data={{
          labels: ['Passed', 'Needs Improvement'],
          datasets: [
            {
              data: [passed, failed],
              backgroundColor: ['#059669', '#dc2626'],
              borderWidth: 2,
              borderColor: '#ffffff',
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom' },
          },
        }}
      />
    </div>
  );
}

export function ExamComparisonBarChart({
  data,
}: {
  data: Array<{ examTitle: string; avgPercentage: number; passRate: number }>;
}) {
  return (
    <div style={{ height: 280 }}>
      <Bar
        data={{
          labels: data.map((d) =>
            d.examTitle.length > 22 ? `${d.examTitle.slice(0, 22)}...` : d.examTitle
          ),
          datasets: [
            {
              label: 'Avg Score (%)',
              data: data.map((d) => d.avgPercentage),
              backgroundColor: '#2563eb',
              borderRadius: 6,
            },
            {
              label: 'Pass Rate (%)',
              data: data.map((d) => d.passRate),
              backgroundColor: '#10b981',
              borderRadius: 6,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            y: { beginAtZero: true, max: 100 },
          },
        }}
      />
    </div>
  );
}
