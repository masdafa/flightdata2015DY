import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';

export default function EChart({ option, className = 'w-full h-80', onEvents, loading = false }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    chartRef.current = chart;

    const ro = new ResizeObserver(() => {
      if (chartRef.current && !chartRef.current.isDisposed()) {
        chartRef.current.resize();
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      if (chartRef.current && !chartRef.current.isDisposed()) {
        chartRef.current.dispose();
      }
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || chart.isDisposed()) return;
    if (loading) {
      chart.showLoading('default', {
        text: 'Memuat data...',
        color: '#2563eb',
        textColor: '#475569',
        maskColor: 'rgba(255, 255, 255, 0.78)',
      });
    } else {
      chart.hideLoading();
    }
  }, [loading]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || chart.isDisposed() || !option) return;
    chart.setOption(option, { notMerge: true, lazyUpdate: true });
  }, [option]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || chart.isDisposed() || !onEvents) return;
    const entries = Object.entries(onEvents);
    entries.forEach(([eventName, handler]) => {
      chart.off(eventName);
      chart.on(eventName, handler);
    });
    return () => {
      if (chart && !chart.isDisposed()) {
        entries.forEach(([eventName]) => chart.off(eventName));
      }
    };
  }, [onEvents]);

  return <div ref={containerRef} className={className} />;
}
