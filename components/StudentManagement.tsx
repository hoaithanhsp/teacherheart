import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { Student } from '../types';
import { useApiKey } from '../contexts/ApiKeyContext';
import { useAuth } from '../contexts/AuthContext';
import { generatePersonalityAnalysis, extractStudentListFromFiles, exportStudentAnalysesToDocx, generateSolutionForStudent, exportSolutionToDocx } from '../services/geminiService';
import { Upload, BrainCircuit, Search, Crown, Loader2, AlertCircle, User, Activity, Sparkles, Target, Lightbulb, Home, Lock, Save, Folder, FolderOpen, ChevronRight, FileText, MessageSquare, ArrowRight, Copy, Download, FileSpreadsheet, Gavel, Award, AlertTriangle, Scale } from 'lucide-react';

interface SavedClass {
    id: string;
    name: string;
    students: Student[];
    analysisResults: Record<string, string>;
    createdAt: number;
}

const StudentManagement: React.FC = () => {
    const { apiKey, selectedModel, setIsSettingsOpen } = useApiKey();
    const { user } = useAuth();
    
    // Core State
    const [students, setStudents] = useState<Student[]>([]);
    const [analysisResults, setAnalysisResults] = useState<Record<string, string>>({});
    
    // UI State
    const [analyzingFile, setAnalyzingFile] = useState(false);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [viewMode, setViewMode] = useState<'upload' | 'folders' | 'class_detail' | 'student_detail' | 'quick_consult'>('upload');
    
    // Folder/Saved State
    const [savedClasses, setSavedClasses] = useState<SavedClass[]>([]);
    const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

    // Problem Solving State (For Saved Students)
    const [teacherProblem, setTeacherProblem] = useState('');
    const [solution, setSolution] = useState('');
    const [isSolving, setIsSolving] = useState(false);

    // Quick Consult State (New Feature)
    const [quickName, setQuickName] = useState('');
    const [quickDob, setQuickDob] = useState('');
    const [quickType, setQuickType] = useState<'reward' | 'violation'>('violation');
    const [quickIssue, setQuickIssue] = useState('');
    const [quickAnalysis, setQuickAnalysis] = useState('');
    const [quickSolution, setQuickSolution] = useState('');

    useEffect(() => {
        const saved = localStorage.getItem('vip_saved_classes');
        if (saved) {
            try {
                setSavedClasses(JSON.parse(saved));
            } catch (e) {
                console.error("Error loading saved classes", e);
            }
        }
    }, []);

    const saveClassToStorage = () => {
        if (students.length === 0) return;
        
        // Determine class name
        const classNameRaw = students[0].className || 'Unknown';
        const year = new Date().getFullYear();
        let birthYear = '';
        if (students[0].dob) {
            const parts = students[0].dob.split('/');
            if (parts.length === 3) birthYear = parts[2];
        }

        const folderName = `Lớp ${classNameRaw} - ${birthYear ? birthYear : year}`;
        
        const newClass: SavedClass = {
            id: Date.now().toString(),
            name: folderName,
            students: students,
            analysisResults: analysisResults,
            createdAt: Date.now()
        };

        const updated = [...savedClasses, newClass];
        setSavedClasses(updated);
        localStorage.setItem('vip_saved_classes', JSON.stringify(updated));
        
        // Switch view
        setViewMode('folders');
        setStudents([]);
        setAnalysisResults({});
        alert(`Đã lưu hồ sơ vào thư mục: ${folderName}`);
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if(!apiKey) {
            setIsSettingsOpen(true);
            e.target.value = "";
            return;
        }

        const file = e.target.files?.[0];
        if (!file) return;

        setError(null);
        setStudents([]);
        setAnalysisResults({});
        setAnalyzingFile(true);
        setViewMode('upload'); // Ensure we are in upload view

        try {
            let extractedStudents: Student[] = [];
            if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
                extractedStudents = await processExcelFile(file);
            } else if (file.name.endsWith('.pdf') || file.name.endsWith('.docx') || file.name.endsWith('.doc')) {
                 extractedStudents = await processPdfFile(file); 
            } else {
                throw new Error("Định dạng file không được hỗ trợ.");
            }

            if (extractedStudents.length === 0) {
                setError("Không tìm thấy dữ liệu học sinh nào trong file.");
            } else {
                setStudents(extractedStudents);
            }
        } catch (err: any) {
            console.error(err);
            setError(err.message || "Lỗi khi phân tích file.");
        } finally {
            setAnalyzingFile(false);
        }
    };

    const processExcelFile = (file: File): Promise<Student[]> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const bstr = event.target?.result;
                    const wb = XLSX.read(bstr, { type: 'binary' });
                    const wsname = wb.SheetNames[0];
                    const ws = wb.Sheets[wsname];
                    const csv = XLSX.utils.sheet_to_csv(ws);
                    const results = await extractStudentListFromFiles(csv, 'text/csv', apiKey, selectedModel);
                    resolve(results);
                } catch (e) {
                    reject(e);
                }
            };
            reader.readAsBinaryString(file);
        });
    }

    const processPdfFile = (file: File): Promise<Student[]> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const base64String = (event.target?.result as string).split(',')[1];
                    let mimeType = file.type;
                    if(!mimeType) {
                        if(file.name.endsWith('.pdf')) mimeType = 'application/pdf';
                        else if(file.name.endsWith('.docx')) mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                    }
                    const results = await extractStudentListFromFiles(base64String, mimeType, apiKey, selectedModel);
                    resolve(results);
                } catch (e) {
                    reject(e);
                }
            };
            reader.readAsDataURL(file);
        });
    }

    const handleAnalyzeAll = async () => {
        setError(null);
        if (user?.expiry !== 'VIP') {
            const msg = "Chỉ dành cho tài khoản VIP - Liên hệ thầy Trần Hoài Thanh 0348296773 để được cấp tài khoản VIP.";
            setError(msg);
            window.alert(msg);
            return;
        }

        if(!apiKey) { setIsSettingsOpen(true); return; }
        setIsAnalyzing(true);
        
        for (const student of students) {
            if (analysisResults[student.id]) continue;
            try {
                const result = await generatePersonalityAnalysis(student, apiKey, selectedModel);
                setAnalysisResults(prev => ({...prev, [student.id]: result}));
            } catch (err) {
                console.error(err);
            }
            await new Promise(r => setTimeout(r, 500));
        }
        setIsAnalyzing(false);
    };

    const handleDownloadWord = () => {
         let currentStds = students;
         let currentAnls = analysisResults;
         let clsName = "Moi";

         if (viewMode === 'class_detail' && selectedClassId) {
             const cls = savedClasses.find(c => c.id === selectedClassId);
             if (cls) {
                 currentStds = cls.students;
                 currentAnls = cls.analysisResults;
                 clsName = cls.name;
             }
         }

         if (currentStds.length === 0) return;
         exportStudentAnalysesToDocx(currentStds, currentAnls, clsName);
    };

    // --- LOGIC FOR SAVED STUDENT CONSULTATION ---
    const handleSolveProblem = async () => {
        if (!apiKey || !teacherProblem.trim()) return;
        setIsSolving(true);
        
        // Identify current student context
        let currentStudent: Student | undefined;
        let currentAnalysis = "";

        if (viewMode === 'student_detail' && selectedClassId && selectedStudentId) {
             const cls = savedClasses.find(c => c.id === selectedClassId);
             currentStudent = cls?.students.find(s => s.id === selectedStudentId);
             currentAnalysis = cls?.analysisResults[selectedStudentId] || "";
        }

        if (currentStudent) {
            try {
                const res = await generateSolutionForStudent(currentStudent, currentAnalysis, teacherProblem, apiKey, selectedModel, 'other');
                setSolution(res);
            } catch (e) {
                setSolution("Có lỗi xảy ra khi tạo giải pháp.");
            }
        }
        setIsSolving(false);
    };

    // --- LOGIC FOR QUICK CONSULT (NEW) ---
    const handleQuickConsult = async (e: React.FormEvent) => {
        e.preventDefault();

        // VIP CHECK: Kiểm tra quyền VIP
        if (user?.expiry !== 'VIP') {
            const msg = "Thầy cô cần nâng cấp tài khoản VIP để sử dụng tính năng này và không giới hạn thời gian sử dụng";
            setError(msg);
            window.alert(msg);
            return;
        }

        if (!apiKey) {
            setIsSettingsOpen(true);
            return;
        }
        setIsSolving(true);
        setQuickAnalysis('');
        setQuickSolution('');
        setError(null);

        const tempStudent: Student = {
            id: 'temp',
            name: quickName,
            dob: quickDob,
            className: 'N/A'
        };

        try {
            // Step 1: Analyze Personality
            const analysis = await generatePersonalityAnalysis(tempStudent, apiKey, selectedModel);
            setQuickAnalysis(analysis);

            // Step 2: Propose Solution based on Analysis
            const sol = await generateSolutionForStudent(tempStudent, analysis, quickIssue, apiKey, selectedModel, quickType);
            setQuickSolution(sol);

        } catch (error: any) {
            console.error(error);
            setError("Có lỗi xảy ra trong quá trình xử lý: " + (error.message || ""));
        } finally {
            setIsSolving(false);
        }
    };

    const handleDownloadQuickAnalysis = () => {
        if (!quickAnalysis || !quickName) return;
        const tempStudent: Student = {
            id: 'quick-consult',
            name: quickName,
            dob: quickDob,
            className: 'Tu_Van_Nhanh'
        };
        exportStudentAnalysesToDocx([tempStudent], {[tempStudent.id]: quickAnalysis}, "Tu_Van_Nhanh");
    };

    // --- RENDER HELPERS ---

    const renderFolderView = () => (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedClasses.map(cls => (
                <div 
                    key={cls.id} 
                    onClick={() => { setSelectedClassId(cls.id); setViewMode('class_detail'); }}
                    className="bg-white p-6 rounded-xl border border-teal-100 shadow-sm hover:shadow-md cursor-pointer group transition-all"
                >
                    <div className="flex items-center gap-3 mb-4">
                        <div className="p-3 bg-teal-50 rounded-lg group-hover:bg-teal-100 transition-colors">
                            <FolderOpen size={24} className="text-teal-600" />
                        </div>
                        <div>
                            <h3 className="font-bold text-slate-800 group-hover:text-teal-700 transition-colors">{cls.name}</h3>
                            <p className="text-xs text-slate-500">{new Date(cls.createdAt).toLocaleDateString()}</p>
                        </div>
                    </div>
                    <div className="flex justify-between items-center text-sm text-slate-500 border-t border-slate-50 pt-3">
                        <span className="flex items-center gap-1"><User size={14}/> {cls.students.length} HS</span>
                        <ChevronRight size={16} className="text-slate-300 group-hover:text-teal-500 group-hover:translate-x-1 transition-transform" />
                    </div>
                </div>
            ))}
            {savedClasses.length === 0 && (
                <div className="col-span-full text-center py-12 text-slate-400">
                    <Folder size={48} className="mx-auto mb-3 opacity-20" />
                    <p>Chưa có lớp nào được lưu.</p>
                </div>
            )}
        </div>
    );

    const renderClassDetailView = () => {
        const cls = savedClasses.find(c => c.id === selectedClassId);
        if (!cls) return <div>Class not found</div>;

        return (
            <div>
                 <div className="flex items-center gap-2 mb-6 text-sm text-slate-500">
                    <button onClick={() => setViewMode('folders')} className="hover:text-teal-600 font-medium">Thư mục</button>
                    <ChevronRight size={14} />
                    <span className="text-teal-800 font-bold">{cls.name}</span>
                </div>

                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-xl font-bold text-slate-800">Danh sách học sinh</h2>
                    <button 
                        onClick={handleDownloadWord}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 shadow-sm transition"
                    >
                        <FileText size={16} /> Xuất Word
                    </button>
                </div>

                <div className="grid grid-cols-1 gap-3">
                    {cls.students.map(std => (
                        <div 
                            key={std.id}
                            onClick={() => { setSelectedStudentId(std.id); setViewMode('student_detail'); setTeacherProblem(''); setSolution(''); }}
                            className="bg-white p-4 rounded-lg border border-slate-200 hover:border-teal-300 cursor-pointer flex justify-between items-center group transition-all"
                        >
                             <div className="flex items-center gap-4">
                                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-bold">
                                    {std.name.charAt(0)}
                                </div>
                                <div>
                                    <h4 className="font-bold text-slate-700 group-hover:text-teal-700">{std.name}</h4>
                                    <p className="text-xs text-slate-500">Ngày sinh: {std.dob || 'N/A'}</p>
                                </div>
                             </div>
                             <div className="flex items-center gap-2 text-teal-600 bg-teal-50 px-3 py-1 rounded-full text-xs font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                                 Xem chi tiết & Tư vấn <ArrowRight size={12} />
                             </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const renderStudentDetailView = () => {
        const cls = savedClasses.find(c => c.id === selectedClassId);
        const std = cls?.students.find(s => s.id === selectedStudentId);
        const analysis = cls?.analysisResults[selectedStudentId || ''];

        if (!std) return <div>Student not found</div>;

        return (
            <div className="h-full flex flex-col">
                <div className="flex items-center gap-2 mb-4 text-sm text-slate-500 flex-none">
                    <button onClick={() => setViewMode('folders')} className="hover:text-teal-600">Thư mục</button>
                    <ChevronRight size={14} />
                    <button onClick={() => setViewMode('class_detail')} className="hover:text-teal-600">{cls?.name}</button>
                    <ChevronRight size={14} />
                    <span className="text-teal-800 font-bold">{std.name}</span>
                </div>

                <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 overflow-hidden min-h-0">
                    {/* Left: Analysis */}
                    <div className="overflow-y-auto pr-2 custom-scrollbar border-r border-slate-100">
                        <h3 className="text-lg font-bold text-teal-800 mb-4 flex items-center gap-2">
                            <Sparkles size={18} /> Hồ sơ thấu hiểu
                        </h3>
                         <div 
                            className="analysis-content"
                            dangerouslySetInnerHTML={{ __html: analysis || "Chưa có dữ liệu" }}
                        />
                    </div>

                    {/* Right: Consultation */}
                    <div className="flex flex-col h-full bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <h3 className="text-lg font-bold text-blue-800 mb-4 flex items-center gap-2">
                            <Lightbulb size={18} /> Tham khảo cách xử lý
                        </h3>
                        
                        <div className="flex-none mb-4">
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Vấn đề cần xử lý</label>
                            <textarea 
                                value={teacherProblem}
                                onChange={(e) => setTeacherProblem(e.target.value)}
                                placeholder="VD: Em hay mất tập trung trong giờ toán, hay nói chuyện riêng..."
                                className="w-full p-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 outline-none text-sm min-h-[100px]"
                            />
                            <button 
                                onClick={handleSolveProblem}
                                disabled={isSolving || !teacherProblem}
                                className={`mt-3 w-full py-2.5 rounded-lg text-white font-bold text-sm flex items-center justify-center gap-2 transition
                                ${isSolving || !teacherProblem ? 'bg-slate-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 shadow-md'}`}
                            >
                                {isSolving ? <Loader2 className="animate-spin" size={16} /> : <MessageSquare size={16} />}
                                {isSolving ? 'AI đang suy nghĩ...' : 'Hỏi chuyên gia AI'}
                            </button>
                        </div>

                        <div className="flex-1 bg-white rounded-lg border border-slate-200 shadow-inner flex flex-col overflow-hidden relative">
                            {solution ? (
                                <>
                                    <div className="flex-1 overflow-y-auto p-4 custom-scrollbar pb-14">
                                        <div className="prose prose-sm text-slate-700 whitespace-pre-line leading-relaxed">
                                            <strong className="text-blue-700 block mb-2">Gợi ý xử lý:</strong>
                                            {solution}
                                        </div>
                                    </div>
                                    <div className="absolute bottom-2 right-2 flex gap-2 z-10">
                                        <button 
                                            onClick={() => {
                                                navigator.clipboard.writeText(solution);
                                                window.alert("Đã sao chép nội dung gợi ý!");
                                            }}
                                            className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-xs font-bold transition shadow-sm border border-slate-300"
                                            title="Sao chép"
                                        >
                                            <Copy size={14} /> Sao chép
                                        </button>
                                        <button 
                                            onClick={() => exportSolutionToDocx(std.name, teacherProblem, solution)}
                                            className="flex items-center gap-1 px-3 py-1.5 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg text-xs font-bold transition shadow-sm border border-blue-200"
                                            title="Tải Word"
                                        >
                                            <Download size={14} /> Tải Word
                                        </button>
                                    </div>
                                </>
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center p-4">
                                    <BrainCircuit size={32} className="mb-2 opacity-30" />
                                    <p className="text-xs">Nhập vấn đề và bấm nút để nhận tư vấn <br/> dựa trên tính cách học sinh.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const renderQuickConsultView = () => (
        <div className="h-full flex flex-col lg:flex-row gap-6">
            {/* Input Form */}
            <div className="w-full lg:w-1/3 bg-white p-6 rounded-xl border border-teal-100 shadow-sm overflow-y-auto flex-none">
                <div className="flex items-center gap-2 mb-6 border-b border-slate-100 pb-4">
                    <div className="p-2 bg-purple-100 rounded-lg text-purple-600">
                        <Scale size={24} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-800">Xử lý nhanh</h3>
                </div>

                <form onSubmit={handleQuickConsult} className="space-y-4">
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Tên học sinh</label>
                        <input
                            required
                            value={quickName}
                            onChange={(e) => setQuickName(e.target.value)}
                            placeholder="Nguyễn Văn A"
                            className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Ngày tháng năm sinh</label>
                        <input
                            required
                            value={quickDob}
                            onChange={(e) => setQuickDob(e.target.value)}
                            placeholder="dd/mm/yyyy (VD: 15/05/2012)"
                            className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                        />
                    </div>
                    
                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-2">Loại hình xử lý</label>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setQuickType('violation')}
                                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg border font-bold text-sm transition-all
                                ${quickType === 'violation' 
                                    ? 'bg-red-50 border-red-200 text-red-600 shadow-sm' 
                                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}`}
                            >
                                <AlertTriangle size={16} /> Vi phạm
                            </button>
                            <button
                                type="button"
                                onClick={() => setQuickType('reward')}
                                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg border font-bold text-sm transition-all
                                ${quickType === 'reward' 
                                    ? 'bg-green-50 border-green-200 text-green-600 shadow-sm' 
                                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}`}
                            >
                                <Award size={16} /> Khen thưởng
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Vấn đề / Thành tích</label>
                        <textarea
                            required
                            value={quickIssue}
                            onChange={(e) => setQuickIssue(e.target.value)}
                            placeholder={quickType === 'violation' 
                                ? "VD: Em hay nói chuyện riêng, không làm bài tập..." 
                                : "VD: Em đạt điểm 10 môn Toán, giúp đỡ bạn bè..."}
                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none min-h-[120px]"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={isSolving || !quickName || !quickDob || !quickIssue}
                        className={`w-full py-3 rounded-xl text-white font-bold flex items-center justify-center gap-2 transition shadow-md
                        ${isSolving || !quickName || !quickDob || !quickIssue
                            ? 'bg-slate-300 cursor-not-allowed'
                            : 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700'}`}
                    >
                        {isSolving ? <Loader2 className="animate-spin" size={18} /> : <Gavel size={18} />}
                        {isSolving ? 'Đang phân tích...' : 'Phân tích & Đề xuất'}
                    </button>
                </form>
            </div>

            {/* Result Area */}
            <div className="flex-1 flex flex-col gap-4 overflow-hidden min-h-0">
                {/* Result: Analysis */}
                <div className="flex-1 bg-white p-4 rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col relative">
                    <h4 className="text-sm font-bold text-slate-500 uppercase tracking-wide mb-3 flex-none flex items-center gap-2">
                         <Sparkles size={16} className="text-teal-500"/> Hồ sơ thấu hiểu
                    </h4>
                    {quickAnalysis ? (
                        <>
                            <div className="flex-1 overflow-y-auto custom-scrollbar pb-12">
                                <div className="analysis-content scale-95 origin-top-left" dangerouslySetInnerHTML={{ __html: quickAnalysis }} />
                            </div>
                            <div className="absolute bottom-3 right-3 flex gap-2 z-10 bg-white/80 backdrop-blur-sm p-1 rounded-lg">
                                <button 
                                    onClick={handleDownloadQuickAnalysis}
                                    className="flex items-center gap-2 px-3 py-2 bg-teal-100 hover:bg-teal-200 text-teal-700 rounded-lg text-xs font-bold transition"
                                >
                                    <Download size={16} /> Tải Word
                                </button>
                            </div>
                        </>
                    ) : (
                         <div className="flex-1 flex items-center justify-center text-slate-300 italic text-sm">
                             Chưa có dữ liệu phân tích
                         </div>
                    )}
                </div>
                
                {/* Result: Solution */}
                <div className="flex-[1.5] bg-white p-4 rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col relative">
                     <h4 className="text-sm font-bold text-slate-500 uppercase tracking-wide mb-3 flex-none flex items-center gap-2">
                         <Lightbulb size={16} className="text-purple-500"/> Hướng xử lý đề xuất
                    </h4>
                    {quickSolution ? (
                        <>
                            <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 pb-12">
                                <div className="prose prose-sm text-slate-700 whitespace-pre-line leading-relaxed">
                                    {quickSolution}
                                </div>
                            </div>
                            <div className="absolute bottom-3 right-3 flex gap-2 z-10 bg-white/80 backdrop-blur-sm p-1 rounded-lg">
                                <button 
                                    onClick={() => {
                                        navigator.clipboard.writeText(quickSolution);
                                        window.alert("Đã sao chép nội dung gợi ý!");
                                    }}
                                    className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition"
                                    title="Sao chép"
                                >
                                    <Copy size={16} />
                                </button>
                                <button 
                                    onClick={() => exportSolutionToDocx(quickName, quickIssue, quickSolution)}
                                    className="flex items-center gap-2 px-3 py-2 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg text-xs font-bold transition"
                                >
                                    <Download size={16} /> Tải Word
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-slate-300">
                             <Scale size={48} className="mb-2 opacity-20"/>
                             <p className="italic text-sm">Nhập thông tin bên trái để nhận giải pháp</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );

    // --- MAIN RENDER ---

    return (
        <div className="bg-white rounded-xl shadow-sm p-6 border border-teal-100/50 h-full flex flex-col">
            {/* Header Area */}
            <div className="flex items-center justify-between mb-6 border-b border-slate-100 pb-4 flex-none">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-red-100 rounded-lg text-red-600">
                            <Crown size={24} />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                Quản lý Học Sinh <span className="text-red-600 font-extrabold border border-red-200 bg-red-50 px-2 py-0.5 rounded text-sm">VIP</span>
                            </h2>
                            <p className="text-xs text-slate-500">Phân tích chuyên sâu tính cách và tâm lý học đường</p>
                        </div>
                    </div>

                    {/* Navigation Tabs */}
                    <div className="flex bg-slate-100 p-1 rounded-lg ml-6">
                        <button 
                            onClick={() => setViewMode('upload')}
                            className={`px-4 py-1.5 rounded-md text-sm font-semibold transition ${viewMode === 'upload' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-teal-600'}`}
                        >
                            Phân tích mới
                        </button>
                        <button 
                            onClick={() => setViewMode('folders')}
                            className={`px-4 py-1.5 rounded-md text-sm font-semibold transition ${viewMode === 'folders' || viewMode === 'class_detail' || viewMode === 'student_detail' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-teal-600'}`}
                        >
                            Lớp đã lưu
                        </button>
                        <button 
                            onClick={() => setViewMode('quick_consult')}
                            className={`px-4 py-1.5 rounded-md text-sm font-semibold transition flex items-center gap-2 ${viewMode === 'quick_consult' ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-500 hover:text-purple-600'}`}
                        >
                            <Gavel size={14} /> Xử lý nhanh
                        </button>
                    </div>
                </div>
                
                {/* Upload Button (Only in Upload Mode) */}
                {viewMode === 'upload' && (
                    <label className="cursor-pointer text-slate-400 hover:text-teal-600 transition p-2">
                        <Upload size={20} />
                        <input 
                            type="file" 
                            className="hidden" 
                            accept=".xlsx, .xls, .pdf, .docx, .doc" 
                            onChange={handleFileUpload}
                            disabled={analyzingFile}
                        />
                    </label>
                )}
            </div>

            {/* ERROR DISPLAY */}
            {error && (
                <div className="flex-none mb-4 animate-shake">
                    <div className="flex items-start gap-3 text-red-700 bg-red-50 p-4 rounded-xl border border-red-200 shadow-sm">
                        <AlertCircle size={20} className="flex-shrink-0 mt-0.5" />
                        <span className="font-semibold">{error}</span>
                    </div>
                </div>
            )}

            {/* Main Content Area */}
            <div className="flex-1 overflow-hidden min-h-0">
                
                {/* MODE: UPLOAD & ANALYZE */}
                {viewMode === 'upload' && (
                    students.length === 0 ? (
                        /* Empty State / Intro */
                        <div className="h-full flex flex-col p-2 overflow-y-auto scrollbar-thin scrollbar-thumb-teal-200">
                            {/* Same Intro UI as before ... */}
                             <div className="bg-gradient-to-r from-teal-600 to-emerald-600 rounded-3xl p-8 text-white shadow-xl mb-8 relative overflow-hidden flex-none">
                                <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-16 -mt-16 blur-2xl"></div>
                                <div className="relative z-10 max-w-3xl">
                                    <h1 className="text-3xl md:text-4xl font-bold mb-4 leading-tight">
                                        Khám phá "Bản đồ Tâm lý" Học sinh
                                    </h1>
                                    <p className="text-teal-50 text-lg leading-relaxed mb-6 max-w-2xl">
                                        Tải lên danh sách (Excel/PDF) có Ngày Sinh. AI sẽ tính toán các chỉ số Thần số học và đưa ra lời khuyên giáo dục.
                                    </p>
                                    <label className={`inline-flex items-center gap-2 px-6 py-3 bg-white text-teal-700 rounded-xl font-bold shadow-lg hover:bg-teal-50 transition cursor-pointer group
                                        ${analyzingFile ? 'opacity-80 pointer-events-none' : ''}`}>
                                        {analyzingFile ? <Loader2 className="animate-spin" /> : <Upload className="group-hover:-translate-y-1 transition-transform" />}
                                        <span>{analyzingFile ? 'Đang đọc dữ liệu...' : 'Tải danh sách học sinh ngay'}</span>
                                        <input 
                                            type="file" 
                                            className="hidden" 
                                            accept=".xlsx, .xls, .pdf, .docx, .doc" 
                                            onChange={handleFileUpload}
                                            disabled={analyzingFile}
                                        />
                                    </label>
                                </div>
                            </div>
                            
                            {/* Illustrative Mockups */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-6xl mx-auto w-full pb-10 px-4">
                                {/* Excel Input Mockup */}
                                <div className="bg-white rounded-2xl p-6 shadow-lg border border-teal-100 hover:shadow-xl transition-shadow">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="bg-green-100 p-2 rounded-lg text-green-700">
                                            <FileSpreadsheet size={24} />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-slate-800 text-lg">1. Mẫu Excel nhập vào</h3>
                                            <p className="text-slate-500 text-sm">Chỉ cần 4 cột đơn giản: STT, Họ tên, Ngày sinh, Lớp</p>
                                        </div>
                                    </div>
                                    <div className="rounded-xl overflow-hidden border border-green-200 shadow-inner">
                                        <div className="bg-green-50 px-4 py-2 border-b border-green-200 font-bold text-green-800 text-center text-sm">
                                            MẪU EXCEL NHẬP VÀO
                                        </div>
                                        <table className="w-full text-sm text-left">
                                            <thead className="bg-white text-slate-900 font-bold">
                                                <tr>
                                                    <th className="p-3 border-b border-r border-slate-200 text-center w-12">STT</th>
                                                    <th className="p-3 border-b border-r border-slate-200">Họ và tên</th>
                                                    <th className="p-3 border-b border-r border-slate-200 text-center">Ngày sinh</th>
                                                    <th className="p-3 border-b border-slate-200 text-center w-20">LỚP</th>
                                                </tr>
                                            </thead>
                                            <tbody className="bg-white">
                                                <tr className="border-b border-slate-100">
                                                    <td className="p-3 border-r border-slate-100 text-center">1</td>
                                                    <td className="p-3 border-r border-slate-100 font-medium">Nguyễn Minh Khang</td>
                                                    <td className="p-3 border-r border-slate-100 text-center">11/02/2010</td>
                                                    <td className="p-3 text-center">10A</td>
                                                </tr>
                                                <tr className="border-b border-slate-100">
                                                    <td className="p-3 border-r border-slate-100 text-center">2</td>
                                                    <td className="p-3 border-r border-slate-100 font-medium">Hà Văn Thắng</td>
                                                    <td className="p-3 border-r border-slate-100 text-center">12/03/2010</td>
                                                    <td className="p-3 text-center">10A</td>
                                                </tr>
                                                <tr>
                                                    <td className="p-3 border-r border-slate-100 text-center">3</td>
                                                    <td className="p-3 border-r border-slate-100"></td>
                                                    <td className="p-3 border-r border-slate-100"></td>
                                                    <td className="p-3"></td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Analysis Output Mockup */}
                                <div className="bg-white rounded-2xl p-6 shadow-lg border border-teal-100 hover:shadow-xl transition-shadow">
                                    <div className="flex items-center gap-3 mb-4">
                                        <div className="bg-teal-100 p-2 rounded-lg text-teal-700">
                                            <Sparkles size={24} />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-slate-800 text-lg">2. Kết quả phân tích</h3>
                                            <p className="text-slate-500 text-sm">AI phân tích sâu sắc về tính cách & phương pháp học</p>
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-teal-600 p-3 shadow-inner">
                                         <div className="text-center text-white text-xs font-bold mb-3 uppercase opacity-90">Báo cáo chi tiết dành riêng cho ĐẶNG MINH HẢI</div>
                                         <div className="grid grid-cols-2 gap-2 text-[10px] md:text-xs">
                                            <div className="bg-white p-3 rounded-lg shadow-sm">
                                                <div className="text-purple-600 font-bold mb-1 uppercase flex items-center gap-1">✨ TỔNG QUAN TÍNH CÁCH</div>
                                                <div className="text-slate-600 leading-tight">Người Truyền Cảm Hứng - Sáng tạo, lạc quan, hoạt ngôn và hài hước. Con là tâm điểm của sự chú ý.</div>
                                            </div>
                                            <div className="bg-white p-3 rounded-lg shadow-sm">
                                                <div className="text-blue-600 font-bold mb-1 uppercase flex items-center gap-1">📖 PHONG CÁCH HỌC TẬP</div>
                                                <div className="text-slate-600 leading-tight">Học qua hình ảnh, âm nhạc, câu chuyện, trò chơi (Gamification).</div>
                                            </div>
                                            <div className="bg-white p-3 rounded-lg shadow-sm">
                                                <div className="text-red-600 font-bold mb-1 uppercase flex items-center gap-1">🎯 KHIẾU NĂNG LỰC TẬP TRUNG</div>
                                                <div className="text-slate-600 leading-tight">Thấp, đặc biệt với những chủ đề không hứng thú. Cần sự mới mẻ liên tục.</div>
                                            </div>
                                            <div className="bg-white p-3 rounded-lg shadow-sm">
                                                <div className="text-orange-600 font-bold mb-1 uppercase flex items-center gap-1">⚡ ĐỘNG LỰC HỌC TẬP</div>
                                                <div className="text-slate-600 leading-tight">Niềm vui, sự hứng thú, được thể hiện bản thân và nhận lời khen ngợi.</div>
                                            </div>
                                         </div>
                                         <div className="mt-3 flex justify-center">
                                             <button className="bg-slate-900 text-white text-[10px] py-1.5 px-4 rounded-full font-bold flex items-center gap-1">
                                                Thiết lập lộ trình học <ArrowRight size={10} />
                                             </button>
                                         </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        /* List of Uploaded Students */
                        <div className="flex flex-col h-full">
                            <div className="flex justify-between items-center mb-4 flex-none">
                                <div className="text-sm text-slate-600">
                                    Tìm thấy <b>{students.length}</b> hồ sơ
                                </div>
                                <div className="flex gap-2">
                                     {/* Save Button appears if analysis is done for some students */}
                                    {Object.keys(analysisResults).length > 0 && !isAnalyzing && (
                                        <button 
                                            onClick={saveClassToStorage}
                                            className="flex items-center gap-2 px-4 py-2 bg-teal-100 text-teal-700 rounded-lg font-bold hover:bg-teal-200 transition"
                                        >
                                            <Save size={18} /> Lưu hồ sơ lớp
                                        </button>
                                    )}

                                    {/* Export Word Button */}
                                    {Object.keys(analysisResults).length > 0 && !isAnalyzing && (
                                        <button 
                                            onClick={handleDownloadWord}
                                            className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg font-bold hover:bg-blue-100 transition"
                                        >
                                            <FileText size={18} /> Tải Word
                                        </button>
                                    )}

                                    <button
                                        onClick={handleAnalyzeAll}
                                        disabled={isAnalyzing}
                                        className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-white font-bold transition shadow-md
                                        ${isAnalyzing 
                                            ? 'bg-slate-400 cursor-not-allowed' 
                                            : 'bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-700 hover:to-pink-700'}`}
                                    >
                                        {isAnalyzing ? <Loader2 className="animate-spin" size={18}/> : <BrainCircuit size={18} />}
                                        {isAnalyzing ? 'Đang phân tích...' : 'Phân tích Đặc điểm & Tính cách'}
                                    </button>
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                                <div className="flex flex-col gap-6">
                                    {students.map((student) => (
                                        <div key={student.id} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition-all relative overflow-hidden">
                                            <div className="flex flex-col lg:flex-row gap-8">
                                                <div className="flex-none w-full lg:w-1/4 space-y-4">
                                                    <div className="flex items-start gap-4">
                                                        <div className="w-14 h-14 bg-slate-100 rounded-full flex items-center justify-center text-slate-400 border border-slate-200">
                                                            <User size={28} />
                                                        </div>
                                                        <div>
                                                            <h3 className="font-bold text-slate-800 text-xl">{student.name}</h3>
                                                            <div className="text-sm text-slate-500 mt-1">
                                                                🎂 {student.dob || <span className="text-red-400">Thiếu ngày sinh</span>}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex-1 border-l border-slate-100 lg:pl-8">
                                                    {analysisResults[student.id] ? (
                                                        <div 
                                                            className="analysis-content"
                                                            dangerouslySetInnerHTML={{ __html: analysisResults[student.id] }}
                                                        />
                                                    ) : (
                                                        <div className="h-full flex items-center justify-center text-slate-300 border-2 border-dashed border-slate-100 rounded-xl p-8">
                                                            <p>Đang chờ phân tích...</p>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )
                )}

                {/* MODE: FOLDERS */}
                {viewMode === 'folders' && renderFolderView()}

                {/* MODE: CLASS DETAIL */}
                {viewMode === 'class_detail' && renderClassDetailView()}

                {/* MODE: STUDENT DETAIL + CONSULTATION */}
                {viewMode === 'student_detail' && renderStudentDetailView()}

                {/* MODE: QUICK CONSULT */}
                {viewMode === 'quick_consult' && renderQuickConsultView()}

            </div>
        </div>
    );
};

export default StudentManagement;