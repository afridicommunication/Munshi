"use client";

import { Line, LineChart as RechartsLineChart, Tooltip as RechartsTooltip } from "recharts";

export interface SparklineChartProps {
  data: number[];
  color: string;
  height?: number;
  width?: number;
  label?: string;
  isCurrency?: boolean;
  currencySymbol?: string;
  labels?: string[];
}

export function SparklineChart({
  data,
  color,
  height = 32,
  width = 80,
  label = "Trend",
  isCurrency = false,
  currencySymbol = "Rs. ",
  labels,
}: SparklineChartProps) {
  // Format data for recharts
  const chartData = data.map((val, i) => ({
    value: val,
    index: i,
    pointLabel: labels && labels[i] ? labels[i] : `Period ${i + 1}`,
  }));

  return (
    <div style={{ width, height }} className="relative overflow-visible">
      <RechartsLineChart
        data={chartData}
        width={width}
        height={height}
        margin={{ top: 3, right: 3, left: 3, bottom: 3 }}
      >
        <RechartsTooltip
          isAnimationActive={false}
          position={{ y: -44 }}
          allowEscapeViewBox={{ x: true, y: true }}
          cursor={{ stroke: color, strokeWidth: 1.5, strokeDasharray: "2 2" }}
          wrapperStyle={{ zIndex: 100, pointerEvents: "none" }}
          content={({ active, payload }) => {
            if (active && payload && payload.length) {
              const item = payload[0].payload;
              const val = item.value as number;
              const formattedVal = isCurrency
                ? `${currencySymbol}${val.toLocaleString()}`
                : val.toLocaleString();

              return (
                <div className="relative -translate-x-1/2 rounded-md border border-[#1b1f1c]/20 bg-[#18201a] px-2 py-1 text-[10px] font-medium text-white shadow-xl pointer-events-none whitespace-nowrap">
                  <div className="text-[9px] font-normal text-gray-400 leading-tight">
                    {item.pointLabel || label}
                  </div>
                  <div className="font-bold text-white font-mono leading-tight">{formattedVal}</div>
                  <div className="absolute left-1/2 -bottom-1 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-[#18201a] border-r border-b border-[#1b1f1c]/20" />
                </div>
              );
            }
            return null;
          }}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3.5, fill: color, stroke: "#ffffff", strokeWidth: 1.5 }}
          isAnimationActive={true}
          animationDuration={600}
          animationEasing="ease-out"
        />
      </RechartsLineChart>
    </div>
  );
}
