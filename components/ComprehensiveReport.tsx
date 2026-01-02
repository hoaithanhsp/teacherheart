
import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Student } from '../types';
import { useApiKey } from '../contexts/ApiKeyContext';
import { useAuth } from '../contexts/AuthContext';
import { extractStudentListFromFiles, generateClassReportAssessment } from '../services/geminiService';
import { BarChart, PieChart, FileSpreadsheet, Upload, Loader2, Sparkles, AlertCircle, FileText, CheckCircle, Trophy, User, Calendar, Activity, XCircle, Download } from 'lucide-react';
import { Document, Packer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, BorderStyle, WidthType } from 'docx';
import saveAs from 'file-saver';

const ComprehensiveReport: React.FC = () => {
    const { apiKey, selectedModel, setIsSettingsOpen } = useApiKey();
    const { user } = useAuth();
    
    // State
    const [students, setStudents] = useState<Student[]>([]);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [aiAssessment, setAiAssessment] = useState('');
    const [isGeneratingAi, setIsGeneratingAi] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Derived Statistics
    const stats = React.useMemo(() => {
        if (students.length === 0) return null;

        const totalStudents = students.length;
        let excellent = 0, good = 0, average = 0, weak = 0;
        let conductGood = 0, conductFair = 0, conductAvg = 0;
        let totalViolations = 0;
        let totalRewards = 0;
        let totalAbsence = 0;
        let totalScoreSum = 0;
        let validScoreCount = 0;

        students.forEach(s => {
            const score = s.averageScore || 0;
            if (score >= 8.0) excellent++;
            else if (score >= 6.5) good++;
            else if (score >= 5.0) average++;
            else if (score > 0) weak++;

            if (score > 0) {
                totalScoreSum += score;
                validScoreCount++;
            }

            const c = s.conduct?.toLowerCase() || '';
            if (c.includes('tốt')) conductGood++;
            else if (c.includes('khá')) conductFair++;
            else if (c.includes('trung bình')) conductAvg++;

            totalViolations += s.violationCount || 0;
            totalRewards += (s.achievements?.length || 0);
            totalAbsence += s.absenceCount || 0;
        });

        const avgScore = validScoreCount > 0 ? (totalScoreSum / validScoreCount).toFixed(1) : "N/A";
        const avgAttendance = totalStudents > 0 ? (100 - ((totalAbsence / (totalStudents * 90)) * 100)).toFixed(1) : 100; // Mock calculation (90 days/semester)

        return {
            totalStudents,
            excellent, good, average, weak,
            conductGood, conductFair, conductAvg,
            totalViolations, totalRewards, totalAbsence,
            classAverageScore: avgScore,
            attendanceRate: avgAttendance
        };
    }, [students]);

    const topStudents = React.useMemo(() => {
        return [...students]
            .sort((a, b) => (b.averageScore || 0) - (a.averageScore || 0))
            .slice(0, 5);
    }, [students]);


    // Handlers
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if(!apiKey) { setIsSettingsOpen(true); return; }
        const file = e.target.files?.[0];
        if (!file) return;

        setStudents([]);
        setAiAssessment('');
        setError(null);
        setIsAnalyzing(true);

        try {
            let extractedStudents: Student[] = [];
            if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
                 const reader = new FileReader();
                 reader.onload = async (event) => {
                     const bstr = event.target?.result;
                     const wb = XLSX.read(bstr, { type: 'binary' });
                     const wsname = wb.SheetNames[0];
                     const ws = wb.Sheets[wsname];
                     const csv = XLSX.utils.sheet_to_csv(ws);
                     extractedStudents = await extractStudentListFromFiles(csv, 'text/csv', apiKey, selectedModel);
                     setStudents(extractedStudents);
                     setIsAnalyzing(false);
                 };
                 reader.readAsBinaryString(file);
            } else {
                 throw new Error("Vui lòng tải lên file Excel (.xlsx, .xls) để có dữ liệu chính xác nhất.");
            }
        } catch (err: any) {
            console.error(err);
            setError(err.message || "Lỗi xử lý file.");
            setIsAnalyzing(false);
        }
    };

    const handleGenerateAiAssessment = async () => {
        if (!apiKey || !stats) return;
        setIsGeneratingAi(true);
        try {
            const text = await generateClassReportAssessment(stats, topStudents, apiKey, selectedModel);
            setAiAssessment(text);
        } catch (e) {
            setError("Lỗi tạo đánh giá AI.");
        } finally {
            setIsGeneratingAi(false);
        }
    };

    const handleExportDocx = () => {
        if (!stats) return;

        const doc = new Document({
            sections: [{
                properties: {},
                children: [
                    new Paragraph({
                        children: [new TextRun({ text: "BÁO CÁO TỔNG KẾT LỚP HỌC", bold: true, size: 36, color: "008080" })],
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 200 }
                    }),
                    new Paragraph({
                        children: [new TextRun({ text: `GVCN: ${user?.title || ''} ${user?.fullName || ''}`, bold: true, size: 24 })],
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 400 }
                    }),

                    // Stats Table
                    new Table({
                        width: { size: 100, type: WidthType.PERCENTAGE },
                        rows: [
                            new TableRow({ children: [
                                new TableCell({ children: [new Paragraph(`Sĩ số: ${stats.totalStudents}`)] }),
                                new TableCell({ children: [new Paragraph(`Giỏi: ${stats.excellent} (${((stats.excellent/stats.totalStudents)*100).toFixed(0)}%)`)] }),
                                new TableCell({ children: [new Paragraph(`TB Lớp: ${stats.classAverageScore}`)] }),
                            ]}),
                            new TableRow({ children: [
                                new TableCell({ children: [new Paragraph(`Khen thưởng: ${stats.totalRewards}`)] }),
                                new TableCell({ children: [new Paragraph(`Vi phạm: ${stats.totalViolations}`)] }),
                                new TableCell({ children: [new Paragraph(`Chuyên cần: ${stats.attendanceRate}%`)] }),
                            ]})
                        ]
                    }),

                    new Paragraph({ text: "", spacing: { after: 400 } }),
                    
                    new Paragraph({
                        children: [new TextRun({ text: "ĐÁNH GIÁ CỦA GVCN", bold: true, size: 28, color: "2E74B5" })],
                        spacing: { after: 200 }
                    }),
                    new Paragraph({
                        children: [new TextRun(aiAssessment || "(Chưa có nội dung)")],
                        spacing: { after: 400 }
                    }),

                    new Paragraph({
                         children: [new TextRun({ text: "DANH SÁCH HỌC SINH TIÊU BIỂU", bold: true, size: 24 })],
                         spacing: { after: 200 }
                    }),
                    ...topStudents.map(s => new Paragraph({
                        text: `• ${s.name} - ĐTB: ${s.averageScore} - ${s.achievements?.join(', ') || 'Thành tích tốt'}`,
                        spacing: { after: 100 }
                    }))
                ]
            }]
        });

        Packer.toBlob(doc).then(blob => {
            saveAs(blob, `Bao_Cao_Tong_Ket_${new Date().toISOString().slice(0,10)}.docx`);
        });
    };

    // Components for Charts (Simple CSS Implementation)
    const AcademicChart = () => {
        if (!stats || stats.totalStudents === 0) return null;
        const max = Math.max(stats.excellent, stats.good, stats.average, stats.weak) || 1;
        const getHeight = (val: number) => Math.max(10, (val / max) * 100);

        return (
            <div className="flex items-end justify-around h-48 gap-4 pt-6 px-4 border-b border-slate-200 pb-2">
                {[
                    { label: 'Giỏi', val: stats.excellent, color: 'bg-green-500', textColor: 'text-green-700' },
                    { label: 'Khá', val: stats.good, color: 'bg-blue-500', textColor: 'text-blue-700' },
                    { label: 'TB', val: stats.average, color: 'bg-yellow-500', textColor: 'text-yellow-700' },
                    { label: 'Yếu', val: stats.weak, color: 'bg-red-500', textColor: 'text-red-700' },
                ].map((item, idx) => (
                    <div key={idx} className="flex flex-col items-center gap-2 w-16 group relative">
                        {/* Tooltip-like value display always visible if > 0, else on hover */}
                        <span className={`text-sm font-bold text-slate-700 mb-1 transition-all ${item.val > 0 ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                            {item.val}
                        </span>
                        
                        <div 
                            className={`w-full rounded-t-lg ${item.color} transition-all shadow-md relative overflow-hidden group-hover:brightness-110`} 
                            style={{height: `${getHeight(item.val)}%`}}
                        >
                            <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform"></div>
                        </div>
                        
                        <span className={`text-sm font-extrabold uppercase tracking-wide mt-1 ${item.textColor}`}>
                            {item.label}
                        </span>
                    </div>
                ))}
            </div>
        );
    };

    if (students.length === 0 && !isAnalyzing) {
        return (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-slate-50/50">
                <div className="bg-white p-10 rounded-3xl shadow-xl border border-dashed border-teal-200 max-w-2xl w-full">
                    <div className="w-20 h-20 bg-teal-50 rounded-full flex items-center justify-center mx-auto mb-6 text-teal-600">
                        <FileText size={40} />
                    </div>
                    <h2 className="text-2xl font-bold text-slate-800 mb-3">Tạo Báo Cáo Tổng Hợp</h2>
                    <p className="text-slate-500 mb-8 leading-relaxed">
                        Tải lên bảng điểm Excel (có cột Điểm TB, Hạnh kiểm, Vi phạm...) để hệ thống tự động phân tích và tạo báo cáo tổng kết học kỳ chuyên nghiệp.
                    </p>
                    
                    <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="bg-teal-600 text-white px-8 py-4 rounded-xl font-bold shadow-lg shadow-teal-200 hover:bg-teal-700 transition flex items-center justify-center gap-3 w-full sm:w-auto mx-auto"
                    >
                        <Upload size={20} />
                        Tải lên bảng điểm Excel
                    </button>
                    <input 
                        ref={fileInputRef}
                        type="file" 
                        accept=".xlsx, .xls"
                        onChange={handleFileUpload}
                        className="hidden"
                    />
                    {error && <p className="text-red-500 mt-4 font-medium">{error}</p>}
                </div>
            </div>
        );
    }

    if (isAnalyzing) {
        return (
            <div className="h-full flex flex-col items-center justify-center text-teal-600">
                <Loader2 size={48} className="animate-spin mb-4" />
                <p className="text-lg font-bold">Đang phân tích dữ liệu...</p>
                <p className="text-sm opacity-70">Vui lòng đợi trong giây lát</p>
            </div>
        );
    }

    return (
        <div className="h-full bg-slate-50 p-6 overflow-y-auto">
            <div className="max-w-6xl mx-auto space-y-6">
                
                {/* Header */}
                <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-teal-100 rounded-lg text-teal-700">
                            <FileText size={24} />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-800">Báo Cáo Tổng Kết Lớp Học</h2>
                            <p className="text-sm text-slate-500">{students.length} học sinh • Ngày xuất: {new Date().toLocaleDateString()}</p>
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <button 
                            onClick={() => { setStudents([]); setAiAssessment(''); }}
                            className="px-4 py-2 text-slate-500 hover:bg-slate-100 rounded-lg font-medium transition"
                        >
                            Tải lại
                        </button>
                        <button 
                            onClick={handleExportDocx}
                            className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition flex items-center gap-2 shadow-sm"
                        >
                            <Download size={18} /> Xuất Word
                        </button>
                    </div>
                </div>

                {/* KPI Cards */}
                {stats && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                            <div className="p-3 bg-blue-50 text-blue-600 rounded-full"><User size={20}/></div>
                            <div>
                                <p className="text-xs text-slate-500 uppercase font-bold">Sĩ số</p>
                                <p className="text-2xl font-bold text-slate-800">{stats.totalStudents}</p>
                            </div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                            <div className="p-3 bg-green-50 text-green-600 rounded-full"><Trophy size={20}/></div>
                            <div>
                                <p className="text-xs text-slate-500 uppercase font-bold">HS Giỏi</p>
                                <p className="text-2xl font-bold text-slate-800">{stats.excellent} <span className="text-sm font-normal text-slate-400">({((stats.excellent/stats.totalStudents)*100).toFixed(0)}%)</span></p>
                            </div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                            <div className="p-3 bg-purple-50 text-purple-600 rounded-full"><Activity size={20}/></div>
                            <div>
                                <p className="text-xs text-slate-500 uppercase font-bold">Điểm TB Lớp</p>
                                <p className="text-2xl font-bold text-slate-800">{stats.classAverageScore}</p>
                            </div>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                            <div className="p-3 bg-orange-50 text-orange-600 rounded-full"><AlertCircle size={20}/></div>
                            <div>
                                <p className="text-xs text-slate-500 uppercase font-bold">Vi phạm</p>
                                <p className="text-2xl font-bold text-slate-800">{stats.totalViolations} <span className="text-sm font-normal text-slate-400">lượt</span></p>
                            </div>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Charts Column */}
                    <div className="lg:col-span-2 space-y-6">
                         {/* Academic Chart */}
                        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                            <h3 className="font-bold text-slate-700 mb-4 flex items-center gap-2"><BarChart size={18}/> Phổ điểm học lực</h3>
                            <div className="bg-slate-50 rounded-lg p-4">
                                <AcademicChart />
                            </div>
                        </div>
                        
                        {/* Top Students */}
                         <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                            <h3 className="font-bold text-slate-700 mb-4 flex items-center gap-2"><Trophy size={18} className="text-yellow-500"/> Học sinh tiêu biểu</h3>
                            <div className="space-y-3">
                                {topStudents.map((s, i) => (
                                    <div key={i} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg hover:bg-slate-100 transition">
                                        <div className="flex items-center gap-3">
                                            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white text-xs ${i===0?'bg-yellow-400':i===1?'bg-slate-400':'bg-orange-400'}`}>
                                                {i+1}
                                            </div>
                                            <div>
                                                <p className="font-bold text-slate-800 text-sm">{s.name}</p>
                                                <p className="text-xs text-slate-500">{s.achievements && s.achievements.length > 0 ? s.achievements[0] : "Thành tích học tập tốt"}</p>
                                            </div>
                                        </div>
                                        <div className="font-bold text-teal-600">{s.averageScore}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Assessment Column */}
                    <div className="lg:col-span-1">
                        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm h-full flex flex-col">
                            <h3 className="font-bold text-slate-700 mb-4 flex items-center gap-2"><Sparkles size={18} className="text-purple-500"/> Đánh giá của GVCN</h3>
                            
                            <div className="flex-1 mb-4 relative">
                                <textarea 
                                    className="w-full h-full min-h-[300px] p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 outline-none text-sm leading-relaxed text-slate-700 resize-none"
                                    value={aiAssessment}
                                    onChange={(e) => setAiAssessment(e.target.value)}
                                    placeholder="Nhấn nút bên dưới để AI soạn thảo đánh giá tổng kết..."
                                />
                                {isGeneratingAi && (
                                    <div className="absolute inset-0 bg-white/50 backdrop-blur-sm flex items-center justify-center rounded-xl">
                                        <Loader2 className="animate-spin text-teal-600" size={32} />
                                    </div>
                                )}
                            </div>
                            
                            <button 
                                onClick={handleGenerateAiAssessment}
                                disabled={isGeneratingAi}
                                className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl font-bold hover:shadow-lg transition flex items-center justify-center gap-2"
                            >
                                <Sparkles size={18} />
                                {aiAssessment ? "Viết lại đánh giá" : "AI Soạn đánh giá"}
                            </button>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default ComprehensiveReport;
