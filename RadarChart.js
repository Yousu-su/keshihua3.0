// src/RadarChart.js
export function createRadarChart(container, config = {}) {
  if (!container) throw new Error('容器元素不存在');
  if (!window.echarts) throw new Error('请先引入 ECharts');

  const chart = echarts.init(container);
  let currentMaxRadius = config.maxRadius || 200;
  let currentData = [];
  let selectedIndex = -1;

  const PLANE_PATH = 'path://M 0,-12 C 2,-12 3,-6 3,-2 L 14,4 L 14,7 L 3,3 L 3,9 L 7,12 L 7,14 L 0,11 L -7,14 L -7,12 L -3,9 L -3,3 L -14,7 L -14,4 L -3,-2 C -3,-6 -2,-12 0,-12 Z';

  function getColor(alt) {
    if (alt == null || !Number.isFinite(alt)) return '#94a3b8';
    if (alt < 3000) return '#3b82f6'; // 低空 宝蓝
    if (alt < 8000) return '#f59e0b'; // 中空 琥珀
    return '#f43f5e';                 // 高空 玫红
  }

  function buildOption(data) {
    const planePoints = data.map((d, idx) => {
      const isSelected = idx === selectedIndex;
      const color = getColor(d.altitude);
      return {
        name: d.callsign,
        value: [d.azimuth, d.distance, d.altitude, d.velocity, d.heading, d.callsign, d.country, idx],
        symbol: PLANE_PATH,
        symbolRotate: d.heading || 0,
        symbolSize: isSelected ? 28 : Math.max(12, Math.min(22, (d.velocity || 0) / 40)),
        itemStyle: {
          color: isSelected ? '#0f172a' : color,
          shadowBlur: isSelected ? 20 : 6,
          shadowColor: isSelected ? 'rgba(15, 23, 42, 0.5)' : color,
          shadowOffsetY: 3
        },
        label: {
          show: true,
          position: 'right',
          formatter: '{b}',
          color: isSelected ? '#0f172a' : '#475569',
          fontSize: 10,
          fontFamily: 'monospace',
          fontWeight: isSelected ? 'bold' : 'normal',
          backgroundColor: isSelected ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.7)',
          padding: [2, 4],
          borderRadius: 4,
          distance: 10
        },
        emphasis: { scale: 1.5 }
      };
    });

    const trailLines = [];
    const predictLines = [];

    data.forEach(d => {
      const rad = (d.heading || 0) * Math.PI / 180;
      const speedFactor = (d.velocity || 100) / 50;
      
      // 1. 历史尾迹 (实线)
      const tailDist = Math.max(0, d.distance - speedFactor);
      trailLines.push({
        coords: [
          [d.azimuth, d.distance],
          [d.azimuth - (Math.sin(rad) * 2), tailDist]
        ],
        lineStyle: { color: getColor(d.altitude), opacity: 0.3, width: 2, type: 'solid' }
      });

      // 2. 预测航线 (虚线，向前延伸)
      const predictDist = Math.min(currentMaxRadius, d.distance + speedFactor * 3);
      predictLines.push({
        coords: [
          [d.azimuth, d.distance],
          [d.azimuth + (Math.sin(rad) * 2), predictDist]
        ],
        lineStyle: { color: getColor(d.altitude), opacity: 0.5, width: 1.5, type: 'dashed' }
      });
    });

    const lockLine = selectedIndex !== -1 && data[selectedIndex] ? [{
      coords: [
        [data[selectedIndex].azimuth, 0],
        [data[selectedIndex].azimuth, data[selectedIndex].distance]
      ],
      lineStyle: { color: '#3b82f6', width: 2, type: 'dashed', opacity: 0.8 },
      effect: { show: true, period: 2, trailLength: 0.5, symbol: 'circle', symbolSize: 4, color: '#3b82f6' }
    }] : [];

    // 动态计算刻度间隔，适配 50~1000km 的范围
    const interval = currentMaxRadius / 5;

    return {
      backgroundColor: 'transparent',
      polar: { center: ['50%', '52%'], radius: '75%' },
      angleAxis: {
        type: 'value', min: 0, max: 360, interval: 30, startAngle: 90,
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, fontFamily: 'monospace' },
        splitLine: { lineStyle: { color: '#e2e8f0', type: 'dashed' } }
      },
      radiusAxis: {
        type: 'value', min: 0, max: currentMaxRadius, interval: interval,
        axisLine: { show: false },
        axisLabel: { color: '#94a3b8', fontSize: 10, fontFamily: 'monospace', formatter: v => v + 'km' },
        splitLine: { lineStyle: { color: '#e2e8f0', type: 'dashed' } },
        splitArea: {
          show: true,
          areaStyle: { color: ['rgba(248, 250, 252, 0.5)', 'transparent'] }
        }
      },
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(255, 255, 255, 0.98)',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        textStyle: { color: '#1e293b', fontSize: 12 },
        extraCssText: 'backdrop-filter: blur(8px); border-radius: 8px; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);',
        formatter: p => {
          if (p.seriesType !== 'effectScatter') return '';
          const v = p.value;
          return `
            <div style="font-family:monospace;font-weight:bold;color:#3b82f6;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin-bottom:6px;">
              [TARGET: ${v[5]}]
            </div>
            <div style="font-family:monospace;line-height:1.6;color:#475569;">
              ALT: <span style="color:#1e293b;font-weight:bold">${v[2]} m</span><br/>
              SPD: <span style="color:#1e293b;font-weight:bold">${Math.round(v[3] * 3.6)} km/h</span><br/>
              HDG: ${Math.round(v[4])}°<br/>
              DIST: ${Math.round(v[1])} km
            </div>
          `;
        }
      },
      series: [
        {
          type: 'pie', radius: ['0%', '100%'], center: ['50%', '52%'], silent: true, animation: false,
          data: [
            { value: 360, itemStyle: { color: 'transparent' } },
            { value: 30, itemStyle: { color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
              { offset: 0, color: 'rgba(59, 130, 246, 0)' }, { offset: 1, color: 'rgba(59, 130, 246, 0.08)' }
            ]) } }
          ]
        },
        { type: 'lines', coordinateSystem: 'polar', polyline: false, zlevel: 1, data: predictLines, silent: true },
        { type: 'lines', coordinateSystem: 'polar', polyline: false, zlevel: 1, data: trailLines, silent: true },
        { type: 'lines', coordinateSystem: 'polar', polyline: false, zlevel: 1, data: lockLine, silent: true },
        {
          type: 'effectScatter', coordinateSystem: 'polar', zlevel: 2,
          data: planePoints,
          rippleEffect: { brushType: 'stroke', scale: 1.5, period: 4 }
        }
      ]
    };
  }

  chart.setOption(buildOption(currentData));

  const ro = new ResizeObserver(() => chart.resize());
  ro.observe(container);

  return {
    getInstance: () => chart,
    update(data) {
      currentData = Array.isArray(data) ? data : [];
      if (selectedIndex !== -1 && !currentData[selectedIndex]) selectedIndex = -1;
      chart.setOption(buildOption(currentData), { notMerge: true });
    },
    setSelected(index) {
      selectedIndex = index;
      chart.setOption(buildOption(currentData), { notMerge: true });
    },
    setMaxRadius(r) {
      currentMaxRadius = r;
      chart.setOption(buildOption(currentData), { notMerge: true });
    },
    dispose() {
      ro.disconnect();
      chart.dispose();
    }
  };
}