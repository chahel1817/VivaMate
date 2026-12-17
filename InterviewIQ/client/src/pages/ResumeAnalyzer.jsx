import React, { useState, useRef } from 'react';
import {
    Upload,
    ChevronDown,
    Layout,
    AlertCircle,
    CheckCircle2,
    RefreshCcw,
    Sparkles,
    ArrowRight,
    TrendingUp,
    ShieldCheck,
    XCircle,
    ListChecks,
    Percent,
    Briefcase,
    Terminal,
    Award,
    Activity,
    Edit3,
    AlertTriangle,
    Flag,
    Cpu,
    UserCircle,
    ArrowDown,
    FileText,
    Zap,
    Target
} from 'lucide-react';
import { useTheme } from '../context/themeContext';
import Navbar from '../components/Navbar';
import api from '../services/api';
import socket from '../services/socket';
import { useAuth } from '../context/authContext';
import toast from 'react-hot-toast';

const ResumeAnalyzer = () => {
    const { isDarkMode } = useTheme();
    const { user } = useAuth();
    const [file, setFile] = useState(null);
    const [loading, setLoading] = useState(false);
    const [isWaitingForWorker, setIsWaitingForWorker] = useState(false);
    const [activeJobId, setActiveJobId] = useState(null);
    const [result, setResult] = useState(null);
    const [activeTab, setActiveTab] = useState('fixes');
    const [isDragging, setIsDragging] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const reportRef = useRef(null);

    const isValidFile = (f) => {
        const allowed = [
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/msword'
        ];
        return f && allowed.includes(f.type);
    };

    const handleFileChange = (e) => {
        const selectedFile = e.target.files[0];
        if (isValidFile(selectedFile)) {
            setFile(selectedFile);
        } else {
            toast.error('Please upload a PDF or Word (.docx) file');
        }
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = () => {
        setIsDragging(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        const selectedFile = e.dataTransfer.files[0];
        if (isValidFile(selectedFile)) {
            setFile(selectedFile);
        } else {
            toast.error('Please upload a PDF or Word (.docx) file');
        }
    };

    // Socket listener for background analysis
    React.useEffect(() => {
        if (!user || !user._id) return;

        const eventName = `resume-analysis-completed:${user._id}`;

        socket.on(eventName, (data) => {
            if (data.success) {
                setResult(data.analysis);
                setIsWaitingForWorker(false);
                setActiveJobId(null);
                toast.success('AI Analysis Completed!', {
                    duration: 5000,
                    icon: '🚀'
                });
            } else {
                setIsWaitingForWorker(false);
                setActiveJobId(null);
                toast.error(data.message || 'Analysis failed in background');
            }
        });

        return () => {
            socket.off(eventName);
        };
    }, [user]);

    // Polling fallback in case Socket.io misses or drops the background event
    React.useEffect(() => {
        if (!isWaitingForWorker || !activeJobId) return;

        let cancelled = false;
        const startedAt = Date.now();

        const poll = async () => {
            if (cancelled) return;
            if (Date.now() - startedAt > 45000) {
                setIsWaitingForWorker(false);
                setActiveJobId(null);
                toast.error('Resume analysis timed out. Please try again.');
                return;
            }
            try {
                const res = await api.get(`/upload/resume/status/${activeJobId}`);
                if (cancelled) return;
                if (res.data?.status === 'completed' && res.data.analysis) {
                    setResult(res.data.analysis);
                    setIsWaitingForWorker(false);
                    setActiveJobId(null);
                    toast.success('AI Analysis Completed!', { duration: 5000, icon: '🚀' });
                } else if (res.data?.status === 'failed') {
                    setIsWaitingForWorker(false);
                    setActiveJobId(null);
                    toast.error(res.data.message || 'Analysis failed in background');
                }
            } catch (err) {
                // Keep polling on transient errors until timeout
            }
        };

        const interval = setInterval(poll, 2000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [isWaitingForWorker, activeJobId]);

    const handleUpload = async () => {
        if (!file) {
            toast.error('Please select a file first');
            return;
        }

        setLoading(true);
        const formData = new FormData();
        formData.append('resume', file);

        try {
            const response = await api.post('/upload/resume/analyze', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            if (response.status === 202) {
                // Background processing started
                setActiveJobId(response.data.jobId || null);
                setIsWaitingForWorker(true);
                toast('Step 1 Complete: Resume Uploaded. Now Analyzing...', {
                    icon: '📤',
                    duration: 4000
                });
            } else if (response.data.success && response.data.analysis) {
                // Compatibility for sync responses
                setResult(response.data.analysis);
                toast.success('Analysis complete!');
            }
        } catch (err) {
            console.error(err);
            if (!err.handled) {
                toast.error(err.response?.data?.message || 'Analysis failed');
            }
        } finally {
            setLoading(false);
        }
    };

    const downloadReport = async () => {
        if (!reportRef.current) return;
        setDownloading(true);
        try {
            const { default: jsPDF } = await import('jspdf');
            const { default: html2canvas } = await import('html2canvas');
            const canvas = await html2canvas(reportRef.current, { scale: 1.5, useCORS: true });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF('p', 'mm', 'a4');
            const width = pdf.internal.pageSize.getWidth();
            const height = (canvas.height * width) / canvas.width;
            pdf.addImage(imgData, 'PNG', 0, 0, width, height);
            pdf.save(`Resume_Analysis_${file?.name?.replace(/\.[^.]+$/, '') || 'Report'}.pdf`);
            toast.success('Report downloaded!');
        } catch (err) {
            toast.error('Failed to download report');
        } finally {
            setDownloading(false);
        }
    };

    const ProgressBar = ({ percent, colorClass = "bg-green-500", label }) => (
        <div className="w-full">
            <div className="flex justify-between items-end mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider opacity-60">{label}</span>
                <span className="text-[11px] font-black">{percent}%</span>
            </div>
            <div className={`h-1.5 w-full ${isDarkMode ? 'bg-slate-700' : 'bg-slate-100'} rounded-full overflow-hidden`}>
                <div
                    className={`h-full transition-all duration-1000 ${colorClass}`}
                    style={{ width: `${percent}%` }}
                ></div>
            </div>
        </div>
    );

    const SectionHeader = ({ title, icon: Icon, color = "text-green-500" }) => (
        <div className="flex items-center gap-3 mb-6">
            <div className={`p-2 rounded-xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-100'}`}>
                <Icon size={20} className={color} />
            </div>
            <h3 className="text-lg font-black uppercase tracking-tight">{title}</h3>
            <div className="h-[1px] flex-1 bg-current opacity-10"></div>
        </div>
    );

    return (
        <>
            <Navbar />
            <div className={`min-h-screen ${isDarkMode ? 'bg-[#0F172A] text-white' : 'bg-[#F8FAFC] text-slate-900'} py-6 sm:py-8 px-3 sm:px-6 relative overflow-hidden`}>
                {/* Background Blobs */}
                <div className="absolute top-0 left-1/4 w-96 h-96 bg-green-500/5 blur-[120px] rounded-full pointer-events-none" />
                <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />

                <div className="max-w-6xl mx-auto relative z-10">

                    {/* Header */}
                    <div className={`flex flex-col sm:flex-row sm:items-center ${result ? 'sm:justify-between mb-6 text-left' : 'text-center justify-center mb-10'} gap-4`}>
                        <div>
                            <h1 className="text-3xl sm:text-4xl font-black tracking-tighter leading-none">
                                Resume <span className="text-green-500">Clinic.</span>
                            </h1>
                            <p className="text-sm font-medium opacity-60 mt-1.5">
                                Instant ATS compatibility score, keyword gaps, and actionable resume upgrades.
                            </p>
                        </div>
                        {result && (
                            <div className="flex items-center gap-2.5 shrink-0">
                                <button
                                    onClick={() => { setResult(null); setActiveTab('fixes'); }}
                                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider border transition-all active:scale-95 ${isDarkMode ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-200' : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'}`}
                                >
                                    <RefreshCcw size={14} />
                                    New Scan
                                </button>
                                <button
                                    onClick={downloadReport}
                                    disabled={downloading}
                                    className="flex items-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white rounded-xl font-bold text-xs uppercase tracking-wider transition-all active:scale-95 shadow-lg shadow-green-900/20"
                                >
                                    {downloading ? <RefreshCcw size={14} className="animate-spin" /> : <ArrowDown size={14} />}
                                    {downloading ? 'Saving…' : 'Download PDF'}
                                </button>
                            </div>
                        )}
                    </div>

                    {!result ? (
                        /* Upload Stage */
                        <div className="max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-1000">
                            <div
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                                className={`
                                    relative rounded-[24px] sm:rounded-[48px] border-4 border-dashed p-6 sm:p-16 transition-all duration-500
                                    ${isDragging ? 'border-green-500 bg-green-500/5 scale-[1.02]' :
                                        file ? 'border-green-500 bg-green-500/5' :
                                            isDarkMode ? 'border-slate-800 bg-slate-800/30' : 'border-slate-200 bg-white shadow-2xl shadow-slate-200/40'}
                                `}
                            >
                                <div className="flex flex-col items-center text-center">
                                    <div className={`
                                        w-28 h-28 rounded-[32px] flex items-center justify-center mb-10 
                                        transition-all duration-500 relative group
                                        ${file ? 'bg-green-600 text-white rotate-6 scale-110 shadow-2xl shadow-green-500/20' :
                                            isDarkMode ? 'bg-slate-700 text-slate-500' : 'bg-slate-100 text-slate-400 opacity-80'}
                                    `}>
                                        <div className="absolute inset-0 bg-current opacity-10 blur-xl group-hover:opacity-20 transition-opacity" />
                                        {file ? <ShieldCheck size={48} /> : <Upload size={48} />}
                                    </div>

                                    {loading || isWaitingForWorker ? (
                                        <div className="space-y-8 w-full max-w-xs">
                                            <div className="flex flex-col items-center gap-4">
                                                <RefreshCcw className="animate-spin text-green-500" size={40} />
                                                <div className="space-y-1">
                                                    <h3 className="text-2xl font-black uppercase tracking-tighter">
                                                        {isWaitingForWorker ? 'AI is Thinking' : 'De-coding Resume'}
                                                    </h3>
                                                    <p className="text-[10px] font-black uppercase tracking-widest opacity-40">
                                                        {isWaitingForWorker ? 'Scoring your resume & checking ATS fit' : 'Running Initial File Scan'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="h-2 w-full bg-slate-200/10 rounded-full overflow-hidden relative">
                                                <div className={`h-full bg-green-500 rounded-full ${isWaitingForWorker ? 'animate-[pulse_1.5s_infinite]' : 'animate-progress origin-left'}`} />
                                            </div>
                                            {isWaitingForWorker && (
                                                <p className="text-[10px] font-semibold opacity-50 text-center animate-pulse">
                                                    Usually completes in a few seconds…
                                                </p>
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <div className="space-y-2 mb-12">
                                                <h3 className="text-xl sm:text-3xl font-black tracking-tight break-all sm:break-normal">{file ? file.name : 'Boost Your Ranking'}</h3>
                                                <p className="text-sm font-bold opacity-40 max-w-xs mx-auto">
                                                    Upload your PDF to reveal the invisible rejection blocks that ATS bots use to shortlist candidates.
                                                </p>
                                            </div>

                                            <div className="flex flex-col sm:flex-row gap-4 items-center w-full max-w-sm">
                                                <label className="flex-1 w-full py-5 bg-green-600 hover:bg-green-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest cursor-pointer transition-all active:scale-95 shadow-xl shadow-green-900/40 flex items-center justify-center gap-2">
                                                    <FileText size={18} />
                                                    {file ? 'Change File' : 'Select PDF / DOCX'}
                                                    <input type="file" className="hidden" accept=".pdf,.doc,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword" onChange={handleFileChange} />
                                                </label>
                                                {file && (
                                                    <button
                                                        onClick={handleUpload}
                                                        className={`flex-1 w-full py-5 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all hover:-translate-y-1 shadow-xl
                                                            ${isDarkMode ? 'bg-white text-slate-900 shadow-white/10' : 'bg-slate-900 text-white shadow-slate-900/20'}`}
                                                    >
                                                        <Sparkles size={18} />
                                                        Analyze
                                                    </button>
                                                )}
                                            </div>

                                            <div className="mt-12 flex items-center gap-6 opacity-30 grayscale">
                                                <div className="flex items-center gap-2 text-[10px] font-black uppercase"><ShieldCheck size={14} /> SECURE</div>
                                                <div className="flex items-center gap-2 text-[10px] font-black uppercase"><Target size={14} /> ATS OPTIMIZED</div>
                                                <div className="flex items-center gap-2 text-[10px] font-black uppercase"><Award size={14} /> PDF & DOCX</div>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    ) : (
                        /* Compact Visual Dashboard */
                        <div ref={reportRef} className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">

                            {/* 1. COMPACT HERO: SCORE RING + METRICS + KEYWORDS */}
                            <div className="grid lg:grid-cols-12 gap-4">
                                {/* Score Card */}
                                <div className={`lg:col-span-4 p-5 rounded-3xl border ${isDarkMode ? 'bg-slate-800/90 border-slate-700' : 'bg-white border-slate-200 shadow-sm'} flex flex-col items-center justify-center text-center`}>
                                    <div className="relative mb-3">
                                        <svg className="w-32 h-32 transform -rotate-90" viewBox="0 0 128 128">
                                            <circle cx="64" cy="64" r="54" className="stroke-slate-200 dark:stroke-slate-700 fill-none" strokeWidth="10" />
                                            <circle
                                                cx="64"
                                                cy="64"
                                                r="54"
                                                stroke="currentColor"
                                                strokeWidth="10"
                                                strokeDasharray={2 * Math.PI * 54}
                                                strokeDashoffset={2 * Math.PI * 54 * (1 - (result.overallScore || 0) / 100)}
                                                className={`fill-none ${result.overallScore >= 80 ? 'text-green-500' : result.overallScore >= 60 ? 'text-amber-500' : 'text-rose-500'} transition-all duration-1000`}
                                                strokeLinecap="round"
                                            />
                                        </svg>
                                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                                            <span className="text-4xl font-black tracking-tight leading-none">{result.overallScore}</span>
                                            <span className="text-[9px] font-bold uppercase tracking-widest opacity-50 mt-1">/ 100</span>
                                        </div>
                                    </div>
                                    <div className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold text-white ${result.overallScore >= 80 ? 'bg-green-600' : result.overallScore >= 60 ? 'bg-amber-500' : 'bg-rose-500'}`}>
                                        {result.verdict || 'Analyzed'}
                                    </div>
                                </div>

                                {/* Role + Key Metrics + Keyword Snapshot */}
                                <div className={`lg:col-span-8 p-5 rounded-3xl border ${isDarkMode ? 'bg-slate-800/90 border-slate-700' : 'bg-white border-slate-200 shadow-sm'} flex flex-col justify-between gap-4`}>
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div>
                                            <div className="flex items-center gap-2 text-green-500">
                                                <UserCircle size={20} />
                                                <h2 className="text-lg sm:text-xl font-black tracking-tight">
                                                    {result.detectedRole?.role || 'Target Role'}
                                                </h2>
                                            </div>
                                            <p className="text-xs sm:text-sm opacity-70 mt-1">
                                                {result.jdMatch?.text || result.jobTitleAlignment?.analysis || 'ATS compatibility & role fit summary.'}
                                            </p>
                                        </div>
                                        {result.detectedRole?.industry && (
                                            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${isDarkMode ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>
                                                {result.detectedRole.industry}
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-500/10">
                                        <ProgressBar percent={result.jdMatch?.overall ?? 0} label="JD Match" colorClass="bg-green-500" />
                                        <ProgressBar percent={result.jobTitleAlignment?.score ?? 0} label="Title Fit" colorClass="bg-indigo-500" />
                                        <ProgressBar percent={result.quantification?.score ?? 0} label="Impact" colorClass="bg-amber-500" />
                                        <ProgressBar percent={result.benchmarks?.yourPercentile ?? 0} label="Percentile" colorClass="bg-emerald-500" />
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-500/10">
                                        <span className="text-[10px] font-bold uppercase tracking-wider opacity-50 mr-1">Keywords:</span>
                                        {result.keywords?.matched?.slice(0, 7).map((kw, i) => (
                                            <span key={`m-${i}`} className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-green-500/10 text-green-500 border border-green-500/20">
                                                ✓ {kw}
                                            </span>
                                        ))}
                                        {result.keywords?.missing?.slice(0, 4).map((kw, i) => (
                                            <span key={`miss-${i}`} className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-500/10 text-rose-500 border border-rose-500/20">
                                                + {kw.term || kw}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* 2. TABBED DETAILS (NO LONG SCROLLING) */}
                            <div className={`rounded-3xl border overflow-hidden ${isDarkMode ? 'bg-slate-800/90 border-slate-700' : 'bg-white border-slate-200 shadow-sm'}`}>
                                <div className={`flex flex-wrap items-center gap-2 p-3 border-b ${isDarkMode ? 'border-slate-700 bg-slate-900/40' : 'border-slate-100 bg-slate-50/70'}`}>
                                    {[
                                        { id: 'fixes', label: 'Issues & Quick Fixes', icon: AlertTriangle },
                                        { id: 'rewrites', label: 'Bullet Upgrades', icon: TrendingUp },
                                        { id: 'ats', label: 'ATS Breakdown', icon: Briefcase },
                                    ].map((tab) => {
                                        const Icon = tab.icon;
                                        const active = activeTab === tab.id;
                                        return (
                                            <button
                                                key={tab.id}
                                                type="button"
                                                onClick={() => setActiveTab(tab.id)}
                                                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                                                    active
                                                        ? 'bg-green-600 text-white shadow-sm'
                                                        : isDarkMode
                                                            ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                                                            : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                                                }`}
                                            >
                                                <Icon size={14} />
                                                {tab.label}
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="p-5">
                                    {activeTab === 'fixes' && (
                                        <div className="grid md:grid-cols-2 gap-5">
                                            {/* Left: Warnings & Missing Sections */}
                                            <div className="space-y-3">
                                                <h4 className="text-xs font-black uppercase tracking-wider text-rose-500 flex items-center gap-2">
                                                    <Flag size={14} /> What Needs Attention
                                                </h4>
                                                {result.redFlags?.slice(0, 3).map((flag, i) => (
                                                    <div key={i} className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-rose-500/5 border-rose-500/20' : 'bg-rose-50/60 border-rose-200'}`}>
                                                        <p className="text-xs font-bold text-rose-500 mb-0.5">{flag.message}</p>
                                                        <p className="text-xs opacity-75">{flag.solution}</p>
                                                    </div>
                                                ))}
                                                {result.missingSections?.length > 0 && (
                                                    <div className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-amber-500/5 border-amber-500/20' : 'bg-amber-50/60 border-amber-200'}`}>
                                                        <p className="text-xs font-bold text-amber-500 mb-1">Missing Sections</p>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {result.missingSections.map((sec, i) => (
                                                                <span key={i} className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-500">{sec}</span>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                                {(!result.redFlags?.length && !result.missingSections?.length) && (
                                                    <div className="flex items-center gap-2.5 text-green-500 bg-green-500/10 p-3.5 rounded-2xl border border-green-500/20 text-xs font-bold">
                                                        <CheckCircle2 size={16} /> No major rejection risks detected.
                                                    </div>
                                                )}
                                            </div>

                                            {/* Right: Top Recommendations */}
                                            <div className="space-y-3">
                                                <h4 className="text-xs font-black uppercase tracking-wider text-indigo-400 flex items-center gap-2">
                                                    <ListChecks size={14} /> Top Action Items
                                                </h4>
                                                {result.improvements?.slice(0, 3).map((imp, i) => (
                                                    <div key={i} className={`p-3.5 rounded-2xl border ${isDarkMode ? 'bg-slate-900/50 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                                                        <div className="flex items-center justify-between mb-1">
                                                            <span className="text-xs font-bold">{imp.issue}</span>
                                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${imp.priority === 'High' ? 'bg-rose-500/15 text-rose-500' : 'bg-amber-500/15 text-amber-500'}`}>
                                                                {imp.priority || 'Tip'}
                                                            </span>
                                                        </div>
                                                        <p className="text-xs opacity-70">{imp.solution}</p>
                                                    </div>
                                                ))}
                                                <div className="flex flex-wrap gap-2 pt-1">
                                                    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg ${isDarkMode ? 'bg-slate-900 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                                        Layout: {result.formatting?.isOneColumn ? 'Single Column ✓' : 'Multi-Column'}
                                                    </span>
                                                    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg ${isDarkMode ? 'bg-slate-900 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                                        Headings: {result.formatting?.hasStandardHeadings !== false ? 'Standard ✓' : 'Non-Standard'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {activeTab === 'rewrites' && (
                                        <div className="grid md:grid-cols-2 gap-4">
                                            {result.bulletRewrites?.length ? result.bulletRewrites.slice(0, 4).map((rewrite, i) => (
                                                <div key={i} className={`p-4 rounded-2xl border space-y-2.5 ${isDarkMode ? 'bg-slate-900/50 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                                                    <div>
                                                        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400">Before</span>
                                                        <p className="text-xs opacity-60 italic mt-0.5">"{rewrite.before}"</p>
                                                    </div>
                                                    <div className="p-2.5 rounded-xl bg-green-500/10 border border-green-500/20">
                                                        <span className="text-[10px] font-bold uppercase tracking-wider text-green-500">Improved</span>
                                                        <p className="text-xs font-semibold text-green-400 mt-0.5">{rewrite.after}</p>
                                                    </div>
                                                    {rewrite.impact && (
                                                        <p className="text-[11px] opacity-70 flex items-center gap-1.5">
                                                            <Sparkles size={12} className="text-indigo-400 shrink-0" /> {rewrite.impact}
                                                        </p>
                                                    )}
                                                </div>
                                            )) : (
                                                <p className="text-xs opacity-60 col-span-2">No bullet rewrites needed.</p>
                                            )}
                                        </div>
                                    )}

                                    {activeTab === 'ats' && (
                                        <div className="grid md:grid-cols-2 gap-5">
                                            <div className="space-y-3">
                                                <h4 className="text-xs font-black uppercase tracking-wider opacity-60">Section Coverage</h4>
                                                {result.sectionDensity?.map((sec, i) => (
                                                    <ProgressBar
                                                        key={i}
                                                        percent={sec.coverage ?? 0}
                                                        label={`${sec.section} (${sec.status})`}
                                                        colorClass={sec.status === 'Good' ? 'bg-green-500' : sec.status === 'Warning' ? 'bg-amber-500' : 'bg-rose-500'}
                                                    />
                                                ))}
                                                {result.jobTitleAlignment?.suggestedTitle && (
                                                    <div className={`p-3 rounded-xl border text-xs ${isDarkMode ? 'bg-slate-900/50 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                                                        <span className="opacity-60">Suggested Target Title: </span>
                                                        <span className="font-bold text-green-500">{result.jobTitleAlignment.suggestedTitle}</span>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="space-y-3">
                                                <h4 className="text-xs font-black uppercase tracking-wider opacity-60">Score Breakdown</h4>
                                                {result.breakdown && (
                                                    <div className="grid grid-cols-2 gap-2.5">
                                                        {Object.entries(result.breakdown).map(([key, val]) => (
                                                            <div key={key} className={`p-3 rounded-xl border ${isDarkMode ? 'bg-slate-900/50 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                                                                <div className="text-[10px] font-bold uppercase opacity-50">{key}</div>
                                                                <div className="text-base font-black text-green-500">{val?.score ?? 0}<span className="text-xs opacity-50">/{val?.max ?? 10}</span></div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                                {result.formatting?.issues?.length > 0 && (
                                                    <div className="text-xs text-amber-500 space-y-1">
                                                        {result.formatting.issues.map((iss, i) => <p key={i}>• {iss}</p>)}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                        </div>
                    )}
                </div>
            </div>

            <style dangerouslySetInnerHTML={{
                __html: `
                @keyframes progress {
                    from { transform: scaleX(0); }
                    to { transform: scaleX(1); }
                }
                .animate-progress {
                    animation: progress 3s cubic-bezier(0.65, 0, 0.35, 1) forwards;
                }
                .scrollbar-hide::-webkit-scrollbar {
                    display: none;
                }
                .scrollbar-hide {
                    -ms-overflow-style: none;
                    scrollbar-width: none;
                }
            `}} />
        </>
    );
};

export default ResumeAnalyzer;
