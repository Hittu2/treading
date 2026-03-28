import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Download, Camera, TrendingUp, DollarSign, Activity, ArrowUpRight, ArrowDownRight, Maximize2, Move, Layout, ShieldCheck, Zap } from 'lucide-react';
import html2canvas from 'html2canvas';

const SYMBOL = 'BTCUSDT';
const KLINE_WS_URL = `wss://stream.binance.com:9443/ws/${SYMBOL.toLowerCase()}@kline_1m`;
const TICKER_WS_URL = `wss://stream.binance.com:9443/ws/${SYMBOL.toLowerCase()}@ticker`;
const DEPTH_WS_URL = `wss://stream.binance.com:9443/ws/${SYMBOL.toLowerCase()}@depth10@100ms`;

// Colors from reference image
const COLORS = {
  BULL: '#00c176', // Vivid Green
  BEAR: '#cf4b43', // Vivid Red
  ZIGZAG: '#ffbe00', // Amber Yellow
  GRID: 'rgba(255, 255, 255, 0.03)',
  LABEL: 'rgba(255, 255, 255, 0.4)',
};

const calculateZigZag = (data, percent = 0.05) => {
  if (data.length < 5) return [];
  const points = [];
  let lastVal = data[0].close;
  let lastIdx = 0;
  let direction = 0; // 1 for up, -1 for down

  for (let i = 1; i < data.length; i++) {
    const currentVal = (data[i].high + data[i].low) / 2;
    const diff = ((currentVal - lastVal) / lastVal) * 100;

    if (Math.abs(diff) >= percent) {
      if (direction === 0) {
        direction = diff > 0 ? 1 : -1;
        points.push({ index: lastIdx, price: direction > 0 ? data[lastIdx].low : data[lastIdx].high });
      } else if ((diff > 0 && direction === -1) || (diff < 0 && direction === 1)) {
        points.push({ index: i, price: diff > 0 ? data[i].high : data[i].low });
        lastVal = currentVal;
        lastIdx = i;
        direction = diff > 0 ? 1 : -1;
      }
    }
  }
  // Add latest price point
  if (data.length > 0) {
     points.push({ index: data.length - 1, price: data[data.length-1].close });
  }
  return points;
};

const getChartSVGContent = (data, width, height, isExport = false) => {
  const margin = isExport ? { top: 100, right: 200, bottom: 100, left: 100 } : { top: 40, right: 75, bottom: 40, left: 20 };
  const chartWidth = width - margin.left - margin.right;
  const chartHeight = height - margin.top - margin.bottom;

  if (!data || data.length === 0) return '';

  const prices = data.flatMap(d => [d.high, d.low]);
  const minPrice = Math.min(...prices) * 0.9995;
  const maxPrice = Math.max(...prices) * 1.0005;
  const priceRange = maxPrice - minPrice;

  const getY = (price) => chartHeight - ((price - minPrice) / priceRange) * chartHeight + margin.top;
  const getX = (index) => (index / (data.length - 1)) * chartWidth + margin.left;

  const candleWidth = Math.max(3, (chartWidth / data.length) * 0.7);
  const zigZagPoints = calculateZigZag(data);

  const gridY = [0, 0.25, 0.5, 0.75, 1];
  const fontSize = isExport ? 40 : 11;

  return `
    <rect width="${width}" height="${height}" fill="#030303" />
    <defs>
      <filter id="glow-bull-final" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="${isExport ? 10 : 3}" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    
    <!-- Grid -->
    ${gridY.map(p => `
      <line x1="${margin.left}" y1="${margin.top + p * chartHeight}" x2="${chartWidth + margin.left}" y2="${margin.top + p * chartHeight}" stroke="${COLORS.GRID}" stroke-width="${isExport ? 2 : 1}" />
      <text x="${chartWidth + margin.left + (isExport ? 20 : 8)}" y="${margin.top + (1 - p) * chartHeight + (fontSize/3)}" fill="${COLORS.LABEL}" font-size="${fontSize}" font-family="monospace">
        ${(minPrice + p * priceRange).toLocaleString(undefined, { minimumFractionDigits: 2 })}
      </text>
    `).join('')}

    <!-- Zig Zag Line -->
    <polyline 
      points="${zigZagPoints.map(p => `${getX(p.index)},${getY(p.price)}`).join(' ')}" 
      fill="none" 
      stroke="${COLORS.ZIGZAG}" 
      stroke-width="${isExport ? 8 : 2.5}" 
      stroke-linejoin="round" 
      stroke-linecap="round"
    />

    <!-- Candlesticks -->
    ${data.map((d, i) => {
      const isBullish = d.close >= d.open;
      const color = isBullish ? COLORS.BULL : COLORS.BEAR;
      const x = getX(i);
      const yHigh = getY(d.high);
      const yLow = getY(d.low);
      const yOpen = getY(d.open);
      const yClose = getY(d.close);
      
      return `
        <line x1="${x}" y1="${yHigh}" x2="${x}" y2="${yLow}" stroke="${color}" stroke-width="${isExport ? 4 : 1.2}" />
        <rect 
          x="${x - candleWidth / 2}" 
          y="${Math.min(yOpen, yClose)}" 
          width="${candleWidth}" 
          height="${Math.max(1, Math.abs(yOpen - yClose))}" 
          fill="${color}" 
          rx="${isExport ? 4 : 1}" 
          filter="${isBullish ? 'url(#glow-bull-final)' : ''}"
        />
      `;
    }).join('')}

    <!-- Current Price Line -->
    ${data.length > 0 ? `
      <line x1="${margin.left}" y1="${getY(data[data.length-1].close)}" x2="${chartWidth + margin.left}" y2="${getY(data[data.length-1].close)}" stroke="rgba(255,255,255,0.4)" stroke-width="${isExport ? 2 : 1}" stroke-dasharray="${isExport ? '20,10' : '4,4'}" />
      <rect x="${chartWidth + margin.left}" y="${getY(data[data.length-1].close) - (isExport ? 40 : 10)}" width="${isExport ? 200 : 70}" height="${isExport ? 80 : 20}" fill="${data[data.length-1].close >= data[data.length-1].open ? COLORS.BULL : COLORS.BEAR}" rx="4" />
      <text x="${chartWidth + margin.left + (isExport ? 10 : 5)}" y="${getY(data[data.length-1].close) + (isExport ? 15 : 4)}" fill="#000" font-size="${fontSize}" font-weight="bold" font-family="monospace">
        ${data[data.length-1].close.toFixed(2)}
      </text>
    ` : ''}

    <!-- Info Overlay -->
    <text x="${margin.left}" y="${margin.top - (isExport ? 40 : 15)}" fill="#fff" font-size="${fontSize * 1.5}" font-weight="bold" font-family="sans-serif">
      ${SYMBOL} <tspan fill="${COLORS.BULL}" font-weight="normal">LIVE M1</tspan>
    </text>
  `;
};

const CandlestickChart = ({ data, width, height }) => {
  const content = useMemo(() => getChartSVGContent(data, width, height, false), [data, width, height]);
  if (!data || data.length === 0) return <div className="flex items-center justify-center h-full text-gray-500 font-mono animate-pulse">Establishing Binance Stream...</div>;

  return (
    <svg 
      id="trading-chart-svg" 
      width={width} 
      height={height} 
      className="overflow-visible select-none"
      dangerouslySetInnerHTML={{ __html: content }}
    />
  );
};

const App = () => {
  const [candles, setCandles] = useState([]);
  const [ticker, setTicker] = useState(null);
  const [bids, setBids] = useState([]);
  const [asks, setAsks] = useState([]);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 500 });
  const chartContainerRef = useRef(null);

  useEffect(() => {
    if (chartContainerRef.current) {
      const resizeObserver = new ResizeObserver((entries) => {
        for (let entry of entries) {
          setContainerSize({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          });
        }
      });
      resizeObserver.observe(chartContainerRef.current);
      return () => resizeObserver.disconnect();
    }
  }, []);

  useEffect(() => {
    // Initial fetch
    fetch(`https://api.binance.com/api/v3/klines?symbol=${SYMBOL}&interval=1m&limit=100`)
      .then(res => res.json())
      .then(data => {
        const formatted = data.map(d => ({
          time: d[0],
          open: parseFloat(d[1]),
          high: parseFloat(d[2]),
          low: parseFloat(d[3]),
          close: parseFloat(d[4]),
        }));
        setCandles(formatted);
      });

    // WebSockets
    const klineWs = new WebSocket(KLINE_WS_URL);
    klineWs.onmessage = (event) => {
      const { k } = JSON.parse(event.data);
      const newCandle = {
        time: k.t,
        open: parseFloat(k.o),
        high: parseFloat(k.h),
        low: parseFloat(k.l),
        close: parseFloat(k.c),
      };
      setCandles(prev => {
        const lastCandle = prev[prev.length - 1];
        if (lastCandle && lastCandle.time === newCandle.time) {
          return [...prev.slice(0, -1), newCandle];
        } else {
          return [...prev, newCandle].slice(-100);
        }
      });
    };

    const tickerWs = new WebSocket(TICKER_WS_URL);
    tickerWs.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setTicker({
        price: parseFloat(data.c).toFixed(2),
        change: parseFloat(data.P).toFixed(2),
        high: parseFloat(data.h).toFixed(2),
        low: parseFloat(data.l).toFixed(2),
        volume: parseFloat(data.v).toFixed(2),
        lastPrice: parseFloat(data.c)
      });
    };

    const depthWs = new WebSocket(DEPTH_WS_URL);
    depthWs.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const b = data?.bids || data?.b;
        const a = data?.asks || data?.a;
        if (Array.isArray(b)) setBids(b.slice(0, 15));
        if (Array.isArray(a)) setAsks(a.slice(0, 15).reverse());
      } catch (err) {
        console.error("Depth stream error:", err);
      }
    };

    return () => {
      klineWs.close();
      tickerWs.close();
      depthWs.close();
    };
  }, []);

  const takeScreenshot = async () => {
    const element = document.body;
    const canvas = await html2canvas(element, {
      backgroundColor: '#030303',
      scale: 2,
      logging: false,
      useCORS: true
    });
    const link = document.createElement('a');
    link.download = `CSV-SIGNAL-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const downloadSVG = () => {
    try {
      // Generate high-res 5000x3000 SVG
      const svgWidth = 5000;
      const svgHeight = 3000;
      const chartContent = getChartSVGContent(candles, svgWidth, svgHeight, true);
      
      const fullSVG = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${svgHeight}" width="${svgWidth}" height="${svgHeight}">
        ${chartContent}
      </svg>`;

      const blob = new Blob([fullSVG], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = url;
      link.download = `Signal_Evolution_${Date.now()}.svg`;
      link.target = '_blank';
      link.rel = 'noopener';
      
      document.body.appendChild(link);
      link.click();
      
      // Clean up with a small delay to ensure browser handles the link
      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 100);
      
      console.log("SVG Download triggered successfully");
    } catch (error) {
      console.error("SVG Download failed:", error);
      alert("Download failed. Please check your browser settings.");
    }
  };

  return (
    <div className="min-h-screen bg-[#030303] text-white p-4 md:p-8 font-main overflow-x-hidden">
      {/* Header Bar */}
      <header className="flex flex-col md:flex-row justify-between items-center mb-8 gap-6 glass-card px-8 py-5 border-white/5 bg-white/2">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
             <div className="p-3 bg-emerald-500/10 rounded-2xl border border-emerald-500/20 shadow-[0_0_20px_rgba(0,255,136,0.1)]">
               <TrendingUp className="w-8 h-8 text-[#00c176]" />
             </div>
             <div>
               <h1 className="text-3xl font-black tracking-tight mb-0 flex items-center gap-2">
                 CSV <span className="gradient-text">HAHAMUD</span>
               </h1>
               <div className="flex items-center gap-2">
                  <span className="live-indicator"></span>
                  <span className="text-[10px] text-gray-500 uppercase tracking-widest font-bold">Signal Revolution v3.0</span>
               </div>
             </div>
          </div>
          
          <div className="hidden lg:flex gap-8 border-l border-white/10 pl-8">
             <TopStat label="Symbol" value={SYMBOL} color="text-yellow-400" />
             <TopStat label="Live Price" value={`$${ticker?.price || '...'}`} change={ticker?.change} />
             <TopStat label="24h High" value={ticker?.high} color="text-emerald-400" />
             <TopStat label="Volume" value={ticker?.volume} color="text-blue-400" />
          </div>
        </div>

        <div className="flex gap-4">
          <button onClick={takeScreenshot} className="btn-secondary group">
            <Camera className="w-5 h-5 group-hover:scale-110 transition-transform" /> 
            <span>Screenshot</span>
          </button>
          <button onClick={downloadSVG} className="btn-premium">
            <Download className="w-5 h-5" /> 
            <span>SVG 5000x3000</span>
          </button>
        </div>
      </header>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-12 gap-6 h-[calc(100vh-200px)]">
        
        {/* Toolbar */}
        <div className="col-span-12 lg:col-span-1 flex lg:flex-col gap-4">
           <ToolbarIcon icon={<Layout className="w-6 h-6" />} active />
           <ToolbarIcon icon={<Activity className="w-6 h-6" />} />
           <ToolbarIcon icon={<Zap className="w-6 h-6" />} />
           <ToolbarIcon icon={<ShieldCheck className="w-6 h-6" />} />
        </div>

        {/* Chart Area */}
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-6">
           <div className="glass-card shadow-2xl flex-1 flex flex-col p-0 border-white/10 relative overflow-hidden">
              <div className="flex justify-between items-center px-6 py-4 border-b border-white/5 bg-white/2 z-10">
                 <div className="flex items-center gap-4">
                    <span className="text-lg font-black tracking-tighter uppercase">{SYMBOL}/USDT</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px] font-bold border border-emerald-500/20">TRADINGVIEW LIVE</span>
                 </div>
                 <div className="flex gap-2">
                    <span className="px-3 py-1 bg-white/5 rounded border border-white/10 text-xs font-bold text-gray-400">Timeframe: 1m</span>
                 </div>
              </div>
              <div ref={chartContainerRef} className="flex-1 w-full bg-[#030303] relative cursor-crosshair">
                 <CandlestickChart data={candles} width={containerSize.width} height={containerSize.height} />
              </div>
           </div>
        </div>

        {/* Sidebar - Order Book */}
        <div className="col-span-12 lg:col-span-3">
           <div className="glass-card h-full flex flex-col border-white/10 bg-[#070707] overflow-hidden">
              <div className="p-6 border-b border-white/5">
                 <h3 className="text-xl font-black mb-1 flex items-center gap-2">
                    <Zap className="w-5 h-5 text-emerald-400 shadow-[0_0_10px_#00ff88]" /> Signal Hub
                 </h3>
                 <p className="text-[10px] text-gray-500 uppercase font-bold tracking-widest">Live Doler Bading</p>
              </div>

              <div className="flex-1 overflow-hidden p-4 space-y-6">
                 {/* Asks */}
                 <div className="space-y-1">
                    {asks.map((ask, i) => (
                       <div key={`ask-${i}`} className="flex justify-between font-mono text-xs text-rose-400/90 hover:bg-rose-500/5 px-2 py-1 rounded transition-colors group relative">
                          <div className="absolute right-0 top-0 bottom-0 bg-rose-500/10" style={{ width: `${(parseFloat(ask[1])*100).toFixed(0)}%` }}></div>
                          <span className="relative z-10">{parseFloat(ask[0]).toFixed(2)}</span>
                          <span className="relative z-10 opacity-70">{parseFloat(ask[1]).toFixed(5)}</span>
                       </div>
                    ))}
                 </div>

                 {/* Price Divider */}
                 <div className="py-2 border-y border-white/5 text-center">
                    <div className={`text-3xl font-black font-mono tracking-tighter ${parseFloat(ticker?.change) >= 0 ? 'text-[#00c176]' : 'text-[#cf4b43]'}`}>
                       {ticker?.price || '0.00'}
                    </div>
                 </div>

                 {/* Bids */}
                 <div className="space-y-1">
                    {bids.map((bid, i) => (
                       <div key={`bid-${i}`} className="flex justify-between font-mono text-xs text-emerald-400/90 hover:bg-emerald-500/5 px-2 py-1 rounded transition-colors group relative">
                          <div className="absolute right-0 top-0 bottom-0 bg-emerald-500/10" style={{ width: `${(parseFloat(bid[1])*100).toFixed(0)}%` }}></div>
                          <span className="relative z-10">{parseFloat(bid[0]).toFixed(2)}</span>
                          <span className="relative z-10 opacity-70">{parseFloat(bid[1]).toFixed(5)}</span>
                       </div>
                    ))}
                 </div>
              </div>

              <div className="p-6 border-t border-white/5 bg-white/2">
                 <div className="grid grid-cols-2 gap-4">
                    <div className="px-3 py-3 rounded-2xl bg-[#00c176]/10 border border-[#00c176]/20 text-center shadow-[0_0_15px_rgba(0,193,118,0.1)]">
                       <p className="text-sm font-black text-[#00c176]">BULLISH</p>
                    </div>
                    <div className="px-3 py-3 rounded-2xl bg-white/5 border border-white/10 text-center">
                       <p className="text-sm font-black text-white">96.5%</p>
                    </div>
                 </div>
              </div>
           </div>
        </div>

      </div>

      <style>{`
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }
        .gradient-text {
          background: linear-gradient(135deg, #00c176 0%, #00d4ff 100%);
          -webkit-background-clip: text;
          background-clip: text;
          -webkit-text-fill-color: transparent;
        }
      `}</style>
    </div>
  );
};

const TopStat = ({ label, value, change, color = "text-white" }) => (
  <div className="flex flex-col">
    <span className="text-[10px] text-gray-500 uppercase tracking-widest font-black mb-1">{label}</span>
    <div className="flex items-baseline gap-2">
      <span className={`text-xl font-black font-mono leading-none tracking-tighter ${color}`}>{value || '...'}</span>
      {change && (
        <span className={`text-[10px] font-bold ${parseFloat(change) >= 0 ? 'text-[#00c176]' : 'text-[#cf4b43]'}`}>
          {parseFloat(change) >= 0 ? '+' : ''}{change}%
        </span>
      )}
    </div>
  </div>
);

const ToolbarIcon = ({ icon, active }) => (
  <button className={`p-4 rounded-2xl border transition-all duration-300 ${active ? 'bg-[#00c176] text-[#030303] border-[#00c176] shadow-[0_0_20px_rgba(0,193,118,0.4)]' : 'bg-white/5 border-white/5 text-gray-500 hover:bg-white/10 hover:text-white'}`}>
    {icon}
  </button>
);

export default App;
