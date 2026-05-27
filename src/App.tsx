import React, { useEffect, useState, useRef } from 'react';
import PipelineInfographic from './assets/audit-pipeline.png.png';

interface Metrics {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  total: number;
}

// 1. DYNAMIC API ROUTING
// Uses the Netlify environment variable in production, falls back to localhost for local dev
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3000';

export default function App() {
  const [metrics, setMetrics] = useState<Metrics>({
    pending: 0, processing: 0, completed: 0, failed: 0, total: 0,
  });
  const [isLive, setIsLive] = useState(true);
  const [isInjecting, setIsInjecting] = useState(false);
  const [manualQueue, setManualQueue] = useState(0);
  const [throughput, setThroughput] = useState(0);
  
  // Use a ref to track the previous completion count for throughput calculation
  const prevCompleted = useRef(0);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        // 2. UPDATED FETCH CALL
        const response = await fetch(`${API_BASE_URL}/webhooks/metrics`);
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        
        // Calculate jobs per second (polling interval is 2s)
        const jobsProcessedSinceLastPoll = Math.max(0, data.completed - prevCompleted.current);
        setThroughput(jobsProcessedSinceLastPoll / 2);
        prevCompleted.current = data.completed;

        setMetrics(data);
        setIsLive(true);
      } catch (error) {
        setIsLive(false);
        setThroughput(0);
      }
    };

    fetchMetrics();
    const interval = setInterval(fetchMetrics, 2000);
    return () => clearInterval(interval);
  }, []);

  // --- TRAFFIC INJECTION LOGIC ---
  const fireWebhook = async (id: string) => {
    try {
      // 3. UPDATED FETCH CALL
      await fetch(`${API_BASE_URL}/webhooks/records`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerEventId: id,
          patientId: `pt_ui_${Math.floor(Math.random() * 10000)}`,
          documentType: "ClinicalNote",
          filePayload: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.mock_phi_payload"
        })
      });
    } catch (e) {
      console.error("Failed to inject payload", e);
    }
  };

  const injectSingle = async () => {
    setManualQueue((prev) => Math.min(prev + 1, 10)); 
    await fireWebhook(`UI-SINGLE-${Date.now()}`);
    setTimeout(() => {
      setManualQueue((prev) => Math.max(prev - 1, 0));
    }, 400); 
  };

  const injectStressTest = async () => {
    setIsInjecting(true);
    const promises = [];
    // Firing 500 concurrent requests from the browser to simulate a traffic spike
    for (let i = 0; i < 500; i++) {
      promises.push(fireWebhook(`UI-STRESS-${Date.now()}-${i}`));
    }
    await Promise.all(promises);
    setIsInjecting(false);
  };

  // Calculate queue capacity visual (Assuming we want to warn if queue > 500)
  const queueLoadPercentage = Math.min(100, (metrics.pending / 500) * 100);

  return (
    <div className="min-h-screen bg-slate-50 p-8 font-sans text-slate-900">
      <div className="max-w-6xl mx-auto">
        
        {/* Header Section */}
        <div className="flex justify-between items-end mb-8 border-b border-slate-200 pb-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Ingestion Audit</h1>
            <p className="text-sm text-slate-500 mt-1">Event-driven PHI processing pipeline & load testing</p>
          </div>
          <div className="flex flex-col items-end space-y-2">
            <div className="flex items-center space-x-2">
              <span className="text-sm font-medium text-slate-600">Gatekeeper Node:</span>
              {isLive ? (
                <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-sm font-medium text-green-700 ring-1 ring-inset ring-green-600/20">
                  <span className="w-2 h-2 rounded-full bg-green-500 mr-2 animate-pulse"></span>
                  Active
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-sm font-medium text-red-700 ring-1 ring-inset ring-red-600/10">
                  <span className="w-2 h-2 rounded-full bg-red-500 mr-2"></span>
                  Offline
                </span>
              )}
            </div>
            <p className="text-xs font-mono text-slate-400">Processing Speed: {throughput} req/sec</p>
          </div>
        </div>

        {/* Traffic Controller Panel */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-8 flex justify-between items-center">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Traffic Controller</h2>
            <p className="text-sm text-slate-500">Inject mock payloads directly into the API Gateway to observe asynchronous queue processing.</p>
          </div>
          <div className="flex space-x-4">
            <button 
              onClick={injectSingle}
              disabled={!isLive || isInjecting} 
              className="relative overflow-hidden px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-sm font-medium transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              {/* Dynamic Background Fill */}
              <div 
                className="absolute left-0 top-0 bottom-0 bg-blue-100 transition-all duration-200 ease-out z-0"
                style={{ width: `${(manualQueue / 10) * 100}%` }}
              ></div>
              
              {/* Text layered above the fill */}
              <span className="relative z-10 flex items-center justify-center">
                Inject Single Record 
                {manualQueue > 0 && (
                  <span className="text-blue-600 font-bold ml-1 animate-pulse">
                    ({manualQueue})
                  </span>
                )}
              </span>
            </button>
            <button 
              onClick={injectStressTest}
              disabled={!isLive || isInjecting}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50 flex items-center"
            >
              {isInjecting ? (
                <span className="animate-pulse">Injecting Traffic...</span>
              ) : (
                <span>Launch Stress Test (500 Webhooks)</span>
              )}
            </button>
          </div>
        </div>

        {/* Real-time Queue Visualizer */}
        <div className="mb-8">
          <div className="flex justify-between text-sm mb-2">
            <span className="font-medium text-slate-600">Pending Queue Load</span>
            <span className="font-mono text-slate-500">{metrics.pending} payloads waiting</span>
          </div>
          <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
            <div 
              className={`h-2.5 rounded-full transition-all duration-500 ease-in-out ${queueLoadPercentage > 80 ? 'bg-red-500' : queueLoadPercentage > 40 ? 'bg-amber-400' : 'bg-blue-500'}`}
              style={{ width: `${queueLoadPercentage}%` }}
            ></div>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <p className="text-sm font-medium text-slate-500 mb-1">Total Ingested</p>
            <p className="text-4xl font-bold text-slate-900 font-mono">{metrics.total.toLocaleString()}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-blue-100 p-6 border-t-4 border-t-blue-500">
            <p className="text-sm font-medium text-blue-600 mb-1">Active Queue</p>
            <p className="text-4xl font-bold text-slate-900 font-mono">{metrics.pending.toLocaleString()}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-green-100 p-6 border-t-4 border-t-green-500">
            <p className="text-sm font-medium text-green-600 mb-1">Encrypted</p>
            <p className="text-4xl font-bold text-slate-900 font-mono">{metrics.completed.toLocaleString()}</p>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-red-100 p-6 border-t-4 border-t-red-500">
            <p className="text-sm font-medium text-red-600 mb-1">Dead Letter</p>
            <p className="text-4xl font-bold text-slate-900 font-mono">{metrics.failed.toLocaleString()}</p>
          </div>
        </div>

        {/* Architecture Guide Section */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 mb-8">
          <h2 className="text-xl font-bold text-slate-900 mb-6">System Architecture Overview</h2>
          <img 
            src={PipelineInfographic} 
            alt="Event-driven medical record ingestion pipeline architecture showing traffic control, Redis queuing, headless worker concurrency, and PostgreSQL persistence with integrated fault tolerance." 
            className="w-full h-auto rounded-lg border border-slate-100 shadow-sm"
          />
          <p className="mt-6 text-sm text-slate-600 leading-relaxed max-w-5.5xl">
            This pipeline is designed for high-concurrency PHI ingestion. It utilizes a <strong>Gatekeeper API</strong> for immediate validation, a <strong>Redis (BullMQ)</strong> message broker to buffer high-volume traffic, and a cluster of <strong>headless background workers</strong> to handle intensive cryptographic operations. The system features automated <strong>exponential backoff retries</strong> for transient errors and a <strong>Dead Letter Queue (DLQ)</strong> to isolate corrupted payloads, ensuring that the primary ingestion path remains stable under heavy load.
          </p>
        </div>
      </div>
    </div>
  );
}