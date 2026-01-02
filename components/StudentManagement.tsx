
import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { Student } from '../types';
import { useApiKey } from '../contexts/ApiKeyContext';
import { useAuth } from '../contexts/AuthContext';
import { generatePersonalityAnalysis, extractStudentListFromFiles, exportStudentAnalysesToDocx, generateSolutionForStudent, exportSolutionToDocx, generateClassCommitteeSuggestion, generateSeatingArrangementSuggestion, generateDisciplinePlan, generateSpecialSituationPlan } from '../services/geminiService';
import { SPECIAL_SITUATIONS, SEATING_STRATEGIES, COMMITTEE_ROLES, VIOLATION_TYPES, SPECIAL_SITUATION_TYPES } from '../data/advancedManagementData';
import { Upload, BrainCircuit, Search, Crown, Loader2, AlertCircle, User, Activity, Sparkles, Target, Lightbulb, Home, Lock, Save, Folder, FolderOpen, ChevronRight, FileText, MessageSquare, ArrowRight, Copy, Download, FileSpreadsheet, Gavel, Award, AlertTriangle, Scale, Clock, ShieldAlert, Users, Grid, Zap, Calendar, Siren, CheckCircle, Trash2, XCircle, RefreshCw, Plus, UserPlus, X, CheckSquare, Square, MoreVertical } from 'lucide-react';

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
    const [viewMode, setViewMode] = useState<'upload' | 'folders' | 'class_detail' | 'student_detail' | 'quick_consult' | 'advanced_management'>('upload');
    const [advancedModule, setAdvancedModule] = useState<'discipline' | 'special' | 'seating' | 'committee' | null>(null);
    
    // Advanced Management State
    const [advancedLoading, setAdvancedLoading] = useState(false);
    const [advancedResult, setAdvancedResult] = useState('');

    // Module 1 Specific State
    const [disciplineStudentName, setDisciplineStudentName] = useState('');
    const [disciplineStudentDob, setDisciplineStudentDob] = useState('');
    const [selectedViolation, setSelectedViolation] = useState('');
    const [customViolation, setCustomViolation] = useState('');
    const [disciplineResult, setDisciplineResult] = useState('');
    const [isGeneratingDiscipline, setIsGeneratingDiscipline] = useState(false);

    // Module 2 Specific State
    const [specialStudentName, setSpecialStudentName] = useState('');
    const [specialStudentDob, setSpecialStudentDob] = useState('');
    const [selectedSpecialSituation, setSelectedSpecialSituation] = useState('');
    const [customSpecialSituation, setCustomSpecialSituation] = useState('');
    const [specialResult, setSpecialResult] = useState('');
    const [isGeneratingSpecial, setIsGeneratingSpecial] = useState(false);

    // Folder/Saved State
    const [savedClasses, setSavedClasses] = useState<SavedClass[]>([]);
    const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

    // Manage Students in Class State
    const [selectedStudentIdsForAction, setSelectedStudentIdsForAction] = useState<Set<string>>(new Set());
    const [isAddStudentModalOpen, setIsAddStudentModalOpen] = useState(false);
    const [newStudentData, setNewStudentData] = useState({ name: '', dob: '', behavior: '' });

    // Problem Solving State (For Saved Students)
    const [teacherProblem, setTeacherProblem] = useState('');
    const [solution, setSolution] = useState('');
    const [isSolving, setIsSolving] = useState(false);

    // Quick Consult State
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

    // Helper to update persistent storage whenever savedClasses changes
    const updateStorage = (updatedClasses: SavedClass[]) => {
        setSavedClasses(updatedClasses);
        try {
            localStorage.setItem('vip_saved_classes', JSON.stringify(updatedClasses));
        } catch (e) {
            console.error("Lỗi khi lưu vào LocalStorage", e);
            alert("Bộ nhớ trình duyệt đã đầy hoặc gặp lỗi. Không thể lưu thay đổi.");
        }
    };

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
        updateStorage(updated);
        
        // Switch view
        setViewMode('folders');
        setStudents([]);
        setAnalysisResults({});
        alert(`Đã lưu hồ sơ vào thư mục: ${folderName}`);
    };

    const deleteClass = (e: React.MouseEvent, classId: string) => {
        e.stopPropagation(); 
        e.preventDefault();
        
        const clsToDelete = savedClasses.find(c => c.id === classId);
        const confirmMsg = `XÁC NHẬN XÓA LỚP:\n\nBạn có chắc chắn muốn xóa hồ sơ "${clsToDelete?.name}" không?\n\nHành động này sẽ xóa vĩnh viễn dữ liệu của lớp này và không thể hoàn tác.`;

        if (window.confirm(confirmMsg)) {
            const updatedClasses = savedClasses.filter(c => c.id !== classId);
            updateStorage(updatedClasses);
            
            // Nếu lớp đang chọn bị xóa, reset state và quay về view folders
            if (selectedClassId === classId) {
                setSelectedClassId(null);
                setStudents([]);
                setAnalysisResults({});
                if (viewMode === 'class_detail' || viewMode === 'student_detail') {
                    setViewMode('folders');
                }
            }
        }
    };

    // --- STUDENT MANAGEMENT LOGIC (ADD/DELETE) ---

    const toggleStudentSelection = (id: string) => {
        const newSet = new Set(selectedStudentIdsForAction);
        if (newSet.has(id)) {
            newSet.delete(id);
        } else {
            newSet.add(id);
        }
        setSelectedStudentIdsForAction(newSet);
    };

    const toggleSelectAll = (currentStudents: Student[]) => {
        if (selectedStudentIdsForAction.size === currentStudents.length) {
            setSelectedStudentIdsForAction(new Set());
        } else {
            const allIds = new Set(currentStudents.map(s => s.id));
            setSelectedStudentIdsForAction(allIds);
        }
    };

    const deleteSelectedStudents = () => {
        if (selectedStudentIdsForAction.size === 0) {
            alert("Vui lòng chọn ít nhất một học sinh để xóa.");
            return;
        }
        if (!selectedClassId) {
            alert("Không xác định được lớp học hiện tại.");
            return;
        }

        if (window.confirm(`Bạn có chắc muốn xóa ${selectedStudentIdsForAction.size} học sinh đã chọn khỏi lớp?`)) {
            const updatedClasses = savedClasses.map(cls => {
                if (cls.id === selectedClassId) {
                    const newStudents = cls.students.filter(s => !selectedStudentIdsForAction.has(s.id));
                    return { ...cls, students: newStudents };
                }
                return cls;
            });
            updateStorage(updatedClasses);
            setSelectedStudentIdsForAction(new Set());
            // alert("Đã xóa học sinh thành công!");
        }
    };

    const handleAddStudent = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedClassId || !newStudentData.name) return;

        const newStudent: Student = {
            id: `manual-${Date.now()}`,
            name: newStudentData.name,
            dob: newStudentData.dob,
            behavior: newStudentData.behavior,
            className: '' // Will inherit or leave blank
        };

        const updatedClasses = savedClasses.map(cls => {
            if (cls.id === selectedClassId) {
                // Also assign class name if the class has one commonly used
                const commonClassName = cls.students.length > 0 ? cls.students[0].className : '';
                newStudent.className = commonClassName;
                return { ...cls, students: [...cls.students, newStudent] };
            }
            return cls;
        });

        updateStorage(updatedClasses);
        setNewStudentData({ name: '', dob: '', behavior: '' });
        setIsAddStudentModalOpen(false);
    };

    // ----------------------------------------------------

    const handleResetUpload = () => {
        setStudents([]);
        setAnalysisResults({});
        setViewMode('upload');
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
            const msg = "Thầy cô cần nâng cấp tài khoản VIP để sử dụng tính năng này và không giới hạn thời gian sử dụng";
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

    // --- LOGIC FOR QUICK CONSULT ---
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

    // --- LOGIC FOR ADVANCED MODULES ---

    const handleGenerateAdvanced = async (type: 'committee' | 'seating') => {
        if (user?.expiry !== 'VIP') {
            const msg = "Thầy cô cần nâng cấp tài khoản VIP để sử dụng tính năng này và không giới hạn thời gian sử dụng";
            setError(msg);
            window.alert(msg);
            return;
        }

        if (!apiKey) { setIsSettingsOpen(true); return; }
        
        let targetStudents = students;
        // If we are viewing a saved class, use those students
        if (viewMode === 'advanced_management' && selectedClassId) {
             const cls = savedClasses.find(c => c.id === selectedClassId);
             if (cls) targetStudents = cls.students;
        } else if (students.length === 0) {
            alert("Vui lòng tải lên danh sách học sinh hoặc chọn Lớp đã lưu trước!");
            return;
        }

        setAdvancedLoading(true);
        setAdvancedResult('');
        try {
            let res = '';
            if (type === 'committee') {
                res = await generateClassCommitteeSuggestion(targetStudents, apiKey, selectedModel);
            } else {
                res = await generateSeatingArrangementSuggestion(targetStudents, apiKey, selectedModel, "D. Kết hợp đa yếu tố (Tối ưu nhất)");
            }
            setAdvancedResult(res);
        } catch (e) {
            console.error(e);
            setAdvancedResult("Có lỗi xảy ra. Vui lòng thử lại.");
        } finally {
            setAdvancedLoading(false);
        }
    };

    const handleGenerateDiscipline = async () => {
        if (user?.expiry !== 'VIP') {
            const msg = "Thầy cô cần nâng cấp tài khoản VIP để sử dụng tính năng này và không giới hạn thời gian sử dụng";
            setError(msg);
            window.alert(msg);
            return;
        }

        if (!apiKey) { setIsSettingsOpen(true); return; }
        if (!disciplineStudentName || !disciplineStudentDob || !selectedViolation) return;

        const violationDetail = selectedViolation === 'khac' ? customViolation : VIOLATION_TYPES.find(v => v.value === selectedViolation)?.label;
        if (!violationDetail) return;

        setIsGeneratingDiscipline(true);
        setDisciplineResult('');
        try {
            const res = await generateDisciplinePlan(disciplineStudentName, disciplineStudentDob, violationDetail, apiKey, selectedModel);
            setDisciplineResult(res);
        } catch (e) {
            console.error(e);
            alert("Có lỗi xảy ra: " + (e as Error).message);
        } finally {
            setIsGeneratingDiscipline(false);
        }
    };

    const handleGenerateSpecial = async () => {
        if (user?.expiry !== 'VIP') {
            const msg = "Thầy cô cần nâng cấp tài khoản VIP để sử dụng tính năng này và không giới hạn thời gian sử dụng";
            setError(msg);
            window.alert(msg);
            return;
        }

        if (!apiKey) { setIsSettingsOpen(true); return; }
        if (!specialStudentName || !specialStudentDob || !selectedSpecialSituation) return;

        const situationDetail = selectedSpecialSituation === 'khac' ? customSpecialSituation : SPECIAL_SITUATION_TYPES.find(v => v.value === selectedSpecialSituation)?.label;
        if (!situationDetail) return;

        setIsGeneratingSpecial(true);
        setSpecialResult('');
        try {
            const res = await generateSpecialSituationPlan(specialStudentName, specialStudentDob, situationDetail, apiKey, selectedModel);
            setSpecialResult(res);
        } catch (e) {
            console.error(e);
            alert("Có lỗi xảy ra: " + (e as Error).message);
        } finally {
            setIsGeneratingSpecial(false);
        }
    };


    // --- RENDER HELPERS ---

    const renderFolderView = () => (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 p-2">
            {savedClasses.map(cls => (
                <div 
                    key={cls.id} 
                    className="relative group h-full hover:z-10 transition-all"
                >
                    {/* The Card */}
                    <div 
                        onClick={() => { 
                            setSelectedClassId(cls.id); 
                            setSelectedStudentIdsForAction(new Set()); 
                            if (viewMode !== 'advanced_management') setViewMode('class_detail'); 
                        }}
                        className={`bg-white rounded-2xl border shadow-sm hover:shadow-md transition-all p-5 cursor-pointer h-full flex flex-col justify-between
                            ${selectedClassId === cls.id ? 'border-teal-500 ring-2 ring-teal-500 bg-teal-50/50' : 'border-slate-200 hover:border-teal-300'}`}
                    >
                        <div>
                            <div className="flex items-start justify-between gap-3 mb-4 relative">
                                <div className="p-3 bg-teal-100 rounded-xl text-teal-600">
                                    <FolderOpen size={28} />
                                </div>
                                <div className="flex gap-2">
                                    {selectedClassId === cls.id && <Award size={20} className="text-teal-600"/>}
                                    {/* Delete Button moved inside the card for better clickability */}
                                    <button 
                                        onClick={(e) => deleteClass(e, cls.id)}
                                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                        title="Xóa lớp này"
                                        type="button"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            </div>
                            
                            <h3 className="font-bold text-slate-800 text-lg mb-1 line-clamp-1" title={cls.name}>{cls.name}</h3>
                            <p className="text-xs text-slate-500 font-medium">{new Date(cls.createdAt).toLocaleDateString()}</p>
                        </div>

                        <div className="flex justify-between items-center text-sm text-slate-500 border-t border-slate-100 pt-4 mt-4">
                             <span className="flex items-center gap-1.5 font-medium"><User size={16}/> {cls.students.length} Học sinh</span>
                             <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-teal-600 group-hover:bg-teal-50 transition-colors">
                                <ChevronRight size={18} />
                             </div>
                        </div>
                    </div>
                </div>
            ))}
            {savedClasses.length === 0 && (
                <div className="col-span-full text-center py-16 text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                    <Folder size={64} className="mx-auto mb-4 opacity-20" />
                    <p className="font-medium">Chưa có lớp nào được lưu.</p>
                    <p className="text-sm mt-1">Hãy tải lên danh sách và lưu lại để quản lý.</p>
                </div>
            )}
        </div>
    );

    const renderAddStudentModal = () => {
        if (!isAddStudentModalOpen) return null;
        return (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-fade-in-up">
                    <div className="bg-teal-600 px-6 py-4 flex justify-between items-center">
                        <h3 className="text-white font-bold text-lg flex items-center gap-2">
                            <UserPlus size={20}/> Thêm học sinh mới
                        </h3>
                        <button onClick={() => setIsAddStudentModalOpen(false)} className="text-white/80 hover:text-white transition">
                            <X size={20} />
                        </button>
                    </div>
                    <form onSubmit={handleAddStudent} className="p-6 space-y-4">
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Họ và tên <span className="text-red-500">*</span></label>
                            <input 
                                required
                                value={newStudentData.name}
                                onChange={(e) => setNewStudentData({...newStudentData, name: e.target.value})}
                                placeholder="Nguyễn Văn A"
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Ngày sinh</label>
                            <input 
                                value={newStudentData.dob}
                                onChange={(e) => setNewStudentData({...newStudentData, dob: e.target.value})}
                                placeholder="dd/mm/yyyy"
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-700 mb-1">Ghi chú hành vi (Tùy chọn)</label>
                            <input 
                                value={newStudentData.behavior}
                                onChange={(e) => setNewStudentData({...newStudentData, behavior: e.target.value})}
                                placeholder="Ngoan, hơi trầm tính..."
                                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 outline-none"
                            />
                        </div>
                        <div className="pt-2 flex justify-end gap-2">
                            <button 
                                type="button" 
                                onClick={() => setIsAddStudentModalOpen(false)}
                                className="px-4 py-2 bg-slate-100 text-slate-600 font-bold rounded-lg hover:bg-slate-200 transition"
                            >
                                Hủy
                            </button>
                            <button 
                                type="submit"
                                disabled={!newStudentData.name}
                                className="px-4 py-2 bg-teal-600 text-white font-bold rounded-lg hover:bg-teal-700 transition shadow-md disabled:bg-slate-300"
                            >
                                Thêm vào lớp
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        );
    }

    const renderClassDetailView = () => {
        const cls = savedClasses.find(c => c.id === selectedClassId);
        if (!cls) return <div>Class not found</div>;

        return (
            <div className="h-full flex flex-col relative">
                 {/* Breadcrumb */}
                 <div className="flex items-center gap-2 mb-6 text-sm text-slate-500 flex-none">
                    <button onClick={() => setViewMode('folders')} className="hover:text-teal-600 font-medium">Thư mục</button>
                    <ChevronRight size={14} />
                    <span className="text-teal-800 font-bold">{cls.name}</span>
                </div>

                {/* Toolbar */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-4 flex-none bg-white p-3 rounded-xl border border-slate-100 shadow-sm">
                    <div className="flex items-center gap-3">
                        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            <User size={20} className="text-teal-600"/>
                            Danh sách ({cls.students.length})
                        </h2>
                        
                        {/* Select All Toggle */}
                        <button 
                            onClick={() => toggleSelectAll(cls.students)}
                            className="flex items-center gap-1 text-xs font-bold px-2 py-1 rounded bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200 transition"
                        >
                            {selectedStudentIdsForAction.size === cls.students.length && cls.students.length > 0 ? <CheckSquare size={14} className="text-teal-600"/> : <Square size={14}/>}
                            {selectedStudentIdsForAction.size === cls.students.length && cls.students.length > 0 ? "Bỏ chọn" : "Chọn tất cả"}
                        </button>
                    </div>

                    <div className="flex gap-2 w-full md:w-auto overflow-x-auto no-scrollbar">
                        {/* Delete Action Button */}
                        {selectedStudentIdsForAction.size > 0 && (
                            <button
                                onClick={deleteSelectedStudents}
                                className="flex items-center gap-2 px-3 py-2 bg-red-50 text-red-600 border border-red-100 rounded-lg text-xs font-bold hover:bg-red-100 transition animate-fade-in whitespace-nowrap"
                            >
                                <Trash2 size={16} /> Xóa ({selectedStudentIdsForAction.size})
                            </button>
                        )}

                        <button 
                            onClick={() => setIsAddStudentModalOpen(true)}
                            className="flex items-center gap-2 px-3 py-2 bg-teal-50 text-teal-700 border border-teal-100 rounded-lg text-xs font-bold hover:bg-teal-100 transition whitespace-nowrap"
                        >
                            <Plus size={16} /> Thêm HS
                        </button>

                        <button 
                            onClick={handleDownloadWord}
                            className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 shadow-sm transition whitespace-nowrap"
                        >
                            <FileText size={16} /> Xuất Word
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                    <div className="grid grid-cols-1 gap-3">
                        {cls.students.map(std => {
                            const isSelected = selectedStudentIdsForAction.has(std.id);
                            return (
                                <div 
                                    key={std.id}
                                    className={`relative p-4 rounded-lg border cursor-pointer flex justify-between items-center group transition-all
                                    ${isSelected ? 'bg-teal-50 border-teal-300' : 'bg-white border-slate-200 hover:border-teal-300'}`}
                                    onClick={(e) => {
                                        // Prevent opening detail if clicking checkbox area
                                        if ((e.target as HTMLElement).closest('.checkbox-area')) return;
                                        setSelectedStudentId(std.id); 
                                        setViewMode('student_detail'); 
                                        setTeacherProblem(''); 
                                        setSolution('');
                                    }}
                                >
                                     <div className="flex items-center gap-4">
                                        {/* Checkbox Area */}
                                        <div 
                                            className="checkbox-area p-2 -ml-2 rounded-full hover:bg-black/5 transition-colors cursor-pointer"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                toggleStudentSelection(std.id);
                                            }}
                                        >
                                            {isSelected ? (
                                                <CheckSquare className="text-teal-600" size={20} />
                                            ) : (
                                                <Square className="text-slate-300 group-hover:text-slate-400" size={20} />
                                            )}
                                        </div>

                                        <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-bold shrink-0">
                                            {std.name.charAt(0)}
                                        </div>
                                        <div>
                                            <h4 className={`font-bold group-hover:text-teal-700 ${isSelected ? 'text-teal-800' : 'text-slate-700'}`}>{std.name}</h4>
                                            <p className="text-xs text-slate-500">Ngày sinh: {std.dob || 'N/A'}</p>
                                        </div>
                                     </div>
                                     <div className="flex items-center gap-2 text-teal-600 bg-teal-50 px-3 py-1 rounded-full text-xs font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                                         Xem chi tiết & Tư vấn <ArrowRight size={12} />
                                     </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
                {renderAddStudentModal()}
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

    const renderAdvancedManagementView = () => (
        <div className="h-full flex flex-col">
            {/* Dashboard Navigation for Advanced Modules */}
            {!advancedModule ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 overflow-y-auto">
                    {/* Module 1: Discipline */}
                    <div 
                        onClick={() => setAdvancedModule('discipline')}
                        className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg cursor-pointer transition-all group relative overflow-hidden"
                    >
                        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                            <Clock size={80} className="text-blue-500"/>
                        </div>
                        <div className="mb-4 p-3 bg-blue-100 rounded-xl w-fit text-blue-700">
                            <Clock size={28} />
                        </div>
                        <h3 className="text-xl font-bold text-slate-800 mb-2 group-hover:text-blue-700">1. Xử lý Vi phạm Nề nếp</h3>
                        <p className="text-sm text-slate-500 leading-relaxed">
                            Công cụ xây dựng quy trình xử lý vi phạm thông minh. Phân tích hành vi & Thần số học để đưa ra giải pháp "Thấu tình đạt lý".
                        </p>
                    </div>

                    {/* Module 2: Special Situations */}
                    <div 
                        onClick={() => setAdvancedModule('special')}
                        className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg cursor-pointer transition-all group relative overflow-hidden"
                    >
                         <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                            <ShieldAlert size={80} className="text-orange-500"/>
                        </div>
                        <div className="mb-4 p-3 bg-orange-100 rounded-xl w-fit text-orange-700">
                            <ShieldAlert size={28} />
                        </div>
                        <h3 className="text-xl font-bold text-slate-800 mb-2 group-hover:text-orange-700">2. Xử lý Tình huống Đặc biệt</h3>
                        <p className="text-sm text-slate-500 leading-relaxed">
                            Hỗ trợ xử lý các tình huống nghiêm trọng, khủng hoảng tâm lý hoặc vi phạm pháp luật với quy trình khẩn cấp.
                        </p>
                    </div>

                    {/* Module 3: Smart Seating */}
                    <div 
                        onClick={() => setAdvancedModule('seating')}
                        className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg cursor-pointer transition-all group relative overflow-hidden"
                    >
                         <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                            <Grid size={80} className="text-purple-500"/>
                        </div>
                        <div className="mb-4 p-3 bg-purple-100 rounded-xl w-fit text-purple-700">
                            <Grid size={28} />
                        </div>
                        <h3 className="text-xl font-bold text-slate-800 mb-2 group-hover:text-purple-700">3. Gợi ý Xếp chỗ ngồi</h3>
                        <p className="text-sm text-slate-500 leading-relaxed">
                            4 Phương án xếp chỗ thông minh (Thần số, Năng lực, Thể chất). Tự động tạo sơ đồ lớp.
                        </p>
                    </div>

                    {/* Module 4: Committee */}
                    <div 
                        onClick={() => setAdvancedModule('committee')}
                        className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-lg cursor-pointer transition-all group relative overflow-hidden"
                    >
                         <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                            <Users size={80} className="text-teal-500"/>
                        </div>
                        <div className="mb-4 p-3 bg-teal-100 rounded-xl w-fit text-teal-700">
                            <Users size={28} />
                        </div>
                        <h3 className="text-xl font-bold text-slate-800 mb-2 group-hover:text-teal-700">4. Đề xuất Ban Cán Sự</h3>
                        <p className="text-sm text-slate-500 leading-relaxed">
                            Phân tích năng lực lãnh đạo và đề xuất đội ngũ BCS phù hợp dựa trên Thần số học.
                        </p>
                    </div>
                </div>
            ) : (
                <div className="flex-1 flex flex-col min-h-0 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center gap-2 mb-4">
                        <button onClick={() => setAdvancedModule(null)} className="flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-teal-600 transition">
                            <ArrowRight className="rotate-180" size={16}/> Quay lại
                        </button>
                        <span className="text-slate-300">|</span>
                        <h3 className="text-lg font-bold text-slate-800">
                            {advancedModule === 'discipline' && "1. Xử lý Vi phạm Nề nếp"}
                            {advancedModule === 'special' && "2. Xử lý Tình huống Đặc biệt"}
                            {advancedModule === 'seating' && "3. Gợi ý Xếp chỗ ngồi"}
                            {advancedModule === 'committee' && "4. Đề xuất Ban Cán Sự"}
                        </h3>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                        
                        {/* MODULE 1 CONTENT: INTERACTIVE DISCIPLINE TOOL */}
                        {advancedModule === 'discipline' && (
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
                                {/* Left: Form Input */}
                                <div className="lg:col-span-1 border-r border-slate-100 pr-6 space-y-5">
                                    <h4 className="text-blue-700 font-bold mb-3 uppercase text-sm border-b border-blue-100 pb-1 flex items-center gap-2">
                                        <Scale size={16}/> Nhập thông tin vi phạm
                                    </h4>
                                    
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Loại vi phạm</label>
                                        <select 
                                            value={selectedViolation}
                                            onChange={(e) => setSelectedViolation(e.target.value)}
                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                        >
                                            <option value="">-- Chọn hành vi --</option>
                                            {VIOLATION_TYPES.map(v => (
                                                <option key={v.value} value={v.value}>{v.label}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {selectedViolation === 'khac' && (
                                        <div className="animate-fade-in-up">
                                            <label className="block text-sm font-semibold text-slate-700 mb-1">Mô tả vi phạm</label>
                                            <textarea
                                                value={customViolation}
                                                onChange={(e) => setCustomViolation(e.target.value)}
                                                placeholder="Nhập chi tiết hành vi..."
                                                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm min-h-[80px]"
                                            />
                                        </div>
                                    )}

                                    {selectedViolation && (
                                        <div className="space-y-4 animate-fade-in-up">
                                            <div>
                                                <label className="block text-sm font-semibold text-slate-700 mb-1">Tên học sinh</label>
                                                <input 
                                                    value={disciplineStudentName}
                                                    onChange={(e) => setDisciplineStudentName(e.target.value)}
                                                    placeholder="Nguyễn Văn A"
                                                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-sm font-semibold text-slate-700 mb-1">Ngày sinh</label>
                                                <div className="relative">
                                                    <input 
                                                        value={disciplineStudentDob}
                                                        onChange={(e) => setDisciplineStudentDob(e.target.value)}
                                                        placeholder="dd/mm/yyyy"
                                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                                    />
                                                    <Calendar size={16} className="absolute right-3 top-2.5 text-slate-400 pointer-events-none"/>
                                                </div>
                                            </div>

                                            <button 
                                                onClick={handleGenerateDiscipline}
                                                disabled={isGeneratingDiscipline || !disciplineStudentName || !disciplineStudentDob}
                                                className={`w-full py-2.5 rounded-lg text-white font-bold flex items-center justify-center gap-2 transition shadow-md mt-4
                                                ${isGeneratingDiscipline || !disciplineStudentName || !disciplineStudentDob
                                                    ? 'bg-slate-300 cursor-not-allowed' 
                                                    : 'bg-blue-600 hover:bg-blue-700'}`}
                                            >
                                                {isGeneratingDiscipline ? <Loader2 className="animate-spin" size={16}/> : <Zap size={16}/>}
                                                {isGeneratingDiscipline ? 'Đang phân tích...' : 'Xây dựng quy trình xử lý'}
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Right: Result Display */}
                                <div className="lg:col-span-2 flex flex-col h-full bg-slate-50/50 rounded-xl border border-slate-100 p-4">
                                    <h4 className="text-blue-700 font-bold mb-3 uppercase text-sm flex items-center gap-2">
                                        <FileText size={16}/> Quy trình xử lý đề xuất
                                    </h4>
                                    
                                    <div className="flex-1 overflow-y-auto bg-white rounded-lg border border-slate-200 shadow-inner p-6">
                                        {disciplineResult ? (
                                            <div className="animate-fade-in-up">
                                                <div className="flex justify-between items-start mb-4">
                                                    <div>
                                                        <h3 className="font-bold text-lg text-slate-800">HỒ SƠ XỬ LÝ VI PHẠM</h3>
                                                        <p className="text-sm text-slate-500">Học sinh: {disciplineStudentName} ({disciplineStudentDob})</p>
                                                    </div>
                                                    <button 
                                                        onClick={() => {
                                                            const w = window.open('', '_blank');
                                                            w?.document.write(`<html><head><script src="https://cdn.tailwindcss.com"></script></head><body class="p-8">${disciplineResult}</body></html>`);
                                                            w?.document.close();
                                                        }}
                                                        className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                                                    >
                                                        <FileText size={12}/> In hồ sơ
                                                    </button>
                                                </div>
                                                <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{__html: disciplineResult}} />
                                            </div>
                                        ) : (
                                            <div className="h-full flex flex-col items-center justify-center text-slate-400">
                                                <Gavel size={48} className="mb-4 opacity-20" />
                                                <p className="text-center italic max-w-xs">
                                                    Hãy chọn hành vi vi phạm và nhập thông tin học sinh để AI xây dựng quy trình xử lý phù hợp nhất.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* MODULE 2 CONTENT: INTERACTIVE SPECIAL SITUATION TOOL */}
                        {advancedModule === 'special' && (
                             <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
                                {/* Left: Form Input */}
                                <div className="lg:col-span-1 border-r border-slate-100 pr-6 space-y-5">
                                    <h4 className="text-orange-700 font-bold mb-3 uppercase text-sm border-b border-orange-100 pb-1 flex items-center gap-2">
                                        <Siren size={16}/> Thông tin tình huống khẩn
                                    </h4>
                                    
                                    <div>
                                        <label className="block text-sm font-semibold text-slate-700 mb-1">Loại tình huống</label>
                                        <select 
                                            value={selectedSpecialSituation}
                                            onChange={(e) => setSelectedSpecialSituation(e.target.value)}
                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                                        >
                                            <option value="">-- Chọn tình huống --</option>
                                            {SPECIAL_SITUATION_TYPES.map(v => (
                                                <option key={v.value} value={v.value}>{v.label}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {selectedSpecialSituation === 'khac' && (
                                        <div className="animate-fade-in-up">
                                            <label className="block text-sm font-semibold text-slate-700 mb-1">Mô tả tình huống</label>
                                            <textarea
                                                value={customSpecialSituation}
                                                onChange={(e) => setCustomSpecialSituation(e.target.value)}
                                                placeholder="Nhập chi tiết tình huống..."
                                                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-orange-500 text-sm min-h-[80px]"
                                            />
                                        </div>
                                    )}

                                    {selectedSpecialSituation && (
                                        <div className="space-y-4 animate-fade-in-up">
                                            <div>
                                                <label className="block text-sm font-semibold text-slate-700 mb-1">Tên học sinh</label>
                                                <input 
                                                    value={specialStudentName}
                                                    onChange={(e) => setSpecialStudentName(e.target.value)}
                                                    placeholder="Nguyễn Văn A"
                                                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-sm font-semibold text-slate-700 mb-1">Ngày sinh</label>
                                                <div className="relative">
                                                    <input 
                                                        value={specialStudentDob}
                                                        onChange={(e) => setSpecialStudentDob(e.target.value)}
                                                        placeholder="dd/mm/yyyy"
                                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                                                    />
                                                    <Calendar size={16} className="absolute right-3 top-2.5 text-slate-400 pointer-events-none"/>
                                                </div>
                                            </div>

                                            <button 
                                                onClick={handleGenerateSpecial}
                                                disabled={isGeneratingSpecial || !specialStudentName || !specialStudentDob}
                                                className={`w-full py-2.5 rounded-lg text-white font-bold flex items-center justify-center gap-2 transition shadow-md mt-4
                                                ${isGeneratingSpecial || !specialStudentName || !specialStudentDob
                                                    ? 'bg-slate-300 cursor-not-allowed' 
                                                    : 'bg-orange-600 hover:bg-orange-700'}`}
                                            >
                                                {isGeneratingSpecial ? <Loader2 className="animate-spin" size={16}/> : <ShieldAlert size={16}/>}
                                                {isGeneratingSpecial ? 'Đang phân tích...' : 'Lập kế hoạch xử lý'}
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Right: Result Display */}
                                <div className="lg:col-span-2 flex flex-col h-full bg-slate-50/50 rounded-xl border border-slate-100 p-4">
                                    <h4 className="text-orange-700 font-bold mb-3 uppercase text-sm flex items-center gap-2">
                                        <FileText size={16}/> Kế hoạch xử lý khủng hoảng
                                    </h4>
                                    
                                    <div className="flex-1 overflow-y-auto bg-white rounded-lg border border-slate-200 shadow-inner p-6">
                                        {specialResult ? (
                                            <div className="animate-fade-in-up">
                                                <div className="flex justify-between items-start mb-4">
                                                    <div>
                                                        <h3 className="font-bold text-lg text-slate-800">HỒ SƠ TÌNH HUỐNG KHẨN</h3>
                                                        <p className="text-sm text-slate-500">Học sinh: {specialStudentName} ({specialStudentDob})</p>
                                                    </div>
                                                    <button 
                                                        onClick={() => {
                                                            const w = window.open('', '_blank');
                                                            w?.document.write(`<html><head><script src="https://cdn.tailwindcss.com"></script></head><body class="p-8">${specialResult}</body></html>`);
                                                            w?.document.close();
                                                        }}
                                                        className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                                                    >
                                                        <FileText size={12}/> In hồ sơ
                                                    </button>
                                                </div>
                                                <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{__html: specialResult}} />
                                            </div>
                                        ) : (
                                            <div className="h-full flex flex-col items-center justify-center text-slate-400">
                                                <ShieldAlert size={48} className="mb-4 opacity-20" />
                                                <p className="text-center italic max-w-xs">
                                                    Chọn tình huống nghiêm trọng để AI hỗ trợ xây dựng quy trình xử lý an toàn và đúng đắn.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                    
                                    {/* Optional Reference Material */}
                                    {!specialResult && (
                                        <div className="mt-4 pt-4 border-t border-slate-200">
                                            <h5 className="text-xs font-bold text-slate-500 uppercase mb-2">Tham khảo nhanh</h5>
                                            <div className="grid grid-cols-2 gap-2">
                                                <div className="bg-orange-50 p-2 rounded border border-orange-100 text-xs text-orange-800">
                                                    <strong>Mất đồ:</strong> Bình tĩnh, không khám xét công khai.
                                                </div>
                                                <div className="bg-orange-50 p-2 rounded border border-orange-100 text-xs text-orange-800">
                                                    <strong>Xung đột:</strong> Tách riêng, lắng nghe, không phán xét vội.
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* MODULE 3 CONTENT (With AI) */}
                        {advancedModule === 'seating' && (
                            <div className="h-full flex flex-col">
                                <div className="grid grid-cols-2 gap-4 mb-6">
                                    {SEATING_STRATEGIES.map((s, i) => (
                                        <div key={i} className="bg-purple-50 p-3 rounded-lg border border-purple-100 text-sm">
                                            <div className="font-bold text-purple-800 mb-1">{s.type}. {s.name}</div>
                                            <p className="text-slate-600 mb-2 min-h-[40px]">{s.desc}</p>
                                            <div className="flex justify-between text-xs">
                                                <span className="text-green-600">👍 {s.pros}</span>
                                                <span className="text-red-500">👎 {s.cons}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                
                                {/* AI Action Area */}
                                <div className="bg-gradient-to-r from-purple-100 to-white p-4 rounded-xl border border-purple-200 mt-auto">
                                    <div className="flex justify-between items-center mb-2">
                                        <h4 className="font-bold text-purple-900 flex items-center gap-2"><Sparkles size={16}/> Công cụ AI xếp chỗ</h4>
                                        <span className="text-xs text-purple-600 bg-white px-2 py-1 rounded-md border border-purple-100">
                                            Đang chọn: {selectedClassId ? savedClasses.find(c=>c.id === selectedClassId)?.name : (students.length > 0 ? "Danh sách tải lên" : "Chưa có danh sách")}
                                        </span>
                                    </div>
                                    <p className="text-sm text-slate-600 mb-4">
                                        AI sẽ phân tích danh sách học sinh hiện tại để đề xuất sơ đồ chỗ ngồi tối ưu nhất (Kết hợp Thần số học & Năng lực).
                                    </p>
                                    <div className="flex gap-2">
                                        {/* Dropdown to select class if in advanced mode but no class selected */}
                                        {!selectedClassId && students.length === 0 && (
                                            <select 
                                                onChange={(e) => {
                                                    setSelectedClassId(e.target.value);
                                                    const cls = savedClasses.find(c => c.id === e.target.value);
                                                    if (cls) setStudents(cls.students); // Temp load for calculation
                                                }}
                                                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm outline-none"
                                            >
                                                <option value="">-- Chọn lớp đã lưu --</option>
                                                {savedClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                            </select>
                                        )}

                                        <button 
                                            onClick={() => handleGenerateAdvanced('seating')}
                                            disabled={advancedLoading}
                                            className="flex-1 bg-purple-600 text-white font-bold py-2 rounded-lg hover:bg-purple-700 transition flex justify-center items-center gap-2"
                                        >
                                            {advancedLoading ? <Loader2 className="animate-spin" size={16}/> : <Zap size={16}/>}
                                            {advancedLoading ? "Đang sắp xếp..." : "Tạo sơ đồ gợi ý"}
                                        </button>
                                    </div>
                                </div>

                                {advancedResult && (
                                    <div className="mt-6 bg-white border border-purple-200 rounded-xl p-6 shadow-sm animate-fade-in-up">
                                        <div className="flex justify-between mb-4">
                                            <h3 className="font-bold text-slate-800">Kết quả đề xuất</h3>
                                            <button 
                                                onClick={() => {
                                                     const w = window.open('', '_blank');
                                                     w?.document.write(`<html><body>${advancedResult}</body></html>`);
                                                     w?.document.close();
                                                }}
                                                className="text-xs text-blue-600 hover:underline"
                                            >
                                                Mở cửa sổ mới / In
                                            </button>
                                        </div>
                                        <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{__html: advancedResult}} />
                                    </div>
                                )}
                            </div>
                        )}

                        {/* MODULE 4 CONTENT (With AI) */}
                        {advancedModule === 'committee' && (
                             <div className="h-full flex flex-col">
                                <div className="grid grid-cols-2 gap-4 mb-6">
                                    {COMMITTEE_ROLES.map((r, i) => (
                                        <div key={i} className="bg-teal-50 p-3 rounded-lg border border-teal-100 text-sm flex gap-3">
                                            <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center font-bold text-teal-700 border border-teal-100 shadow-sm shrink-0">
                                                {r.numbers.join('/')}
                                            </div>
                                            <div>
                                                <div className="font-bold text-teal-800">{r.role}</div>
                                                <div className="text-slate-600 text-xs">{r.traits}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* AI Action Area */}
                                <div className="bg-gradient-to-r from-teal-100 to-white p-4 rounded-xl border border-teal-200 mt-auto">
                                    <div className="flex justify-between items-center mb-2">
                                        <h4 className="font-bold text-teal-900 flex items-center gap-2"><Sparkles size={16}/> Công cụ AI đề xuất</h4>
                                        <span className="text-xs text-teal-600 bg-white px-2 py-1 rounded-md border border-teal-100">
                                            Đang chọn: {selectedClassId ? savedClasses.find(c=>c.id === selectedClassId)?.name : (students.length > 0 ? "Danh sách tải lên" : "Chưa có danh sách")}
                                        </span>
                                    </div>
                                    <p className="text-sm text-slate-600 mb-4">
                                        AI sẽ tính toán chỉ số Thần số học của từng học sinh để đề xuất đội ngũ Ban Cán Sự phù hợp nhất.
                                    </p>
                                    <div className="flex gap-2">
                                         {/* Dropdown to select class if in advanced mode but no class selected */}
                                         {!selectedClassId && students.length === 0 && (
                                            <select 
                                                onChange={(e) => {
                                                    setSelectedClassId(e.target.value);
                                                    const cls = savedClasses.find(c => c.id === e.target.value);
                                                    if (cls) setStudents(cls.students); // Temp load for calculation
                                                }}
                                                className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm outline-none"
                                            >
                                                <option value="">-- Chọn lớp đã lưu --</option>
                                                {savedClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                            </select>
                                        )}

                                        <button 
                                            onClick={() => handleGenerateAdvanced('committee')}
                                            disabled={advancedLoading}
                                            className="flex-1 bg-teal-600 text-white font-bold py-2 rounded-lg hover:bg-teal-700 transition flex justify-center items-center gap-2"
                                        >
                                            {advancedLoading ? <Loader2 className="animate-spin" size={16}/> : <Users size={16}/>}
                                            {advancedLoading ? "Đang tính toán..." : "Đề xuất Ban Cán Sự"}
                                        </button>
                                    </div>
                                </div>

                                {advancedResult && (
                                    <div className="mt-6 bg-white border border-teal-200 rounded-xl p-6 shadow-sm animate-fade-in-up">
                                         <div className="flex justify-between mb-4">
                                            <h3 className="font-bold text-slate-800">Kết quả đề xuất</h3>
                                            <button 
                                                onClick={() => {
                                                     const w = window.open('', '_blank');
                                                     w?.document.write(`<html><body>${advancedResult}</body></html>`);
                                                     w?.document.close();
                                                }}
                                                className="text-xs text-blue-600 hover:underline"
                                            >
                                                Mở cửa sổ mới / In
                                            </button>
                                        </div>
                                        <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{__html: advancedResult}} />
                                    </div>
                                )}
                             </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );

    return (
        <div className="h-full flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            {/* Header / Tabs */}
            <div className="flex-none border-b border-slate-100 p-4 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                    <button 
                        onClick={() => setViewMode('upload')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold whitespace-nowrap transition-colors flex items-center gap-2
                        ${viewMode === 'upload' ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'}`}
                    >
                        <Upload size={16} /> Tải dữ liệu
                    </button>
                    <button 
                        onClick={() => setViewMode('folders')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold whitespace-nowrap transition-colors flex items-center gap-2
                        ${(viewMode === 'folders' || viewMode === 'class_detail' || viewMode === 'student_detail') ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'}`}
                    >
                        <FolderOpen size={16} /> Hồ sơ lớp ({savedClasses.length})
                    </button>
                    <div className="w-px h-6 bg-slate-200 mx-2"></div>
                    <button 
                        onClick={() => setViewMode('quick_consult')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold whitespace-nowrap transition-colors flex items-center gap-2
                        ${viewMode === 'quick_consult' ? 'bg-purple-50 text-purple-700' : 'text-slate-500 hover:bg-slate-50'}`}
                    >
                        <Zap size={16} /> Xử lý nhanh
                    </button>
                    <button 
                        onClick={() => setViewMode('advanced_management')}
                        className={`px-4 py-2 rounded-lg text-sm font-bold whitespace-nowrap transition-colors flex items-center gap-2
                        ${viewMode === 'advanced_management' ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:bg-slate-50'}`}
                    >
                        <Crown size={16} className="text-orange-500"/> Quản lý cao cấp
                    </button>
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 overflow-hidden p-6 bg-slate-50/30">
                {viewMode === 'upload' && (
                    <div className="h-full flex flex-col items-center justify-center p-8 text-center max-w-2xl mx-auto">
                        <div className="bg-white p-8 rounded-2xl border border-dashed border-slate-300 w-full hover:border-teal-400 transition-colors group">
                             <div className="w-16 h-16 bg-teal-50 rounded-full flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                                 {analyzingFile ? <Loader2 className="animate-spin text-teal-600" size={32}/> : <Upload className="text-teal-600" size={32}/>}
                             </div>
                             
                             <h3 className="text-xl font-bold text-slate-800 mb-2">Tải lên danh sách học sinh</h3>
                             
                             <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 mb-6 text-sm text-blue-800">
                                 <div className="flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 flex-wrap">
                                    <span className="font-bold flex items-center gap-1"><AlertCircle size={16}/> File Excel cần có cột:</span>
                                    <span className="font-semibold bg-white px-2 py-0.5 rounded border border-blue-200 shadow-sm">Họ và tên</span>
                                    <span className="font-semibold bg-white px-2 py-0.5 rounded border border-blue-200 shadow-sm">Ngày sinh (dd/mm/yyyy)</span>
                                    <span className="font-semibold bg-white px-2 py-0.5 rounded border border-blue-200 shadow-sm">Lớp</span>
                                 </div>
                             </div>
                             
                             <div className="relative">
                                 <input 
                                     type="file" 
                                     onChange={handleFileUpload}
                                     accept=".xlsx,.xls,.pdf,.docx,.doc"
                                     disabled={analyzingFile}
                                     className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                 />
                                 <button className="bg-teal-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-teal-700 transition shadow-lg shadow-teal-200 pointer-events-none">
                                     {analyzingFile ? "Đang phân tích..." : "Chọn file từ máy tính"}
                                 </button>
                             </div>
                             
                             {error && <p className="text-red-500 mt-4 text-sm font-medium">{error}</p>}
                        </div>

                        {students.length > 0 && (
                            <div className="mt-8 w-full animate-fade-in-up">
                                <div className="mb-6 p-4 bg-teal-50 border border-teal-100 rounded-xl flex items-center justify-between shadow-sm">
                                    <div>
                                        <h4 className="font-bold text-teal-800 flex items-center gap-2"><Sparkles size={18} className="text-teal-600"/> Phân tích Thần số học & Tâm lý</h4>
                                        <p className="text-xs text-teal-600 mt-1">Phân tích sâu cho toàn bộ danh sách (Mất khoảng vài phút)</p>
                                    </div>
                                    <div className="flex gap-2">
                                        <button 
                                            onClick={handleAnalyzeAll}
                                            disabled={isAnalyzing}
                                            className="bg-teal-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-teal-700 transition shadow-md flex items-center gap-2 disabled:bg-slate-400"
                                        >
                                            {isAnalyzing ? <Loader2 className="animate-spin" size={18}/> : <Sparkles size={18}/>}
                                            {isAnalyzing ? `Đang xử lý ${Object.keys(analysisResults).length}/${students.length}...` : "Phân tích ngay"}
                                        </button>

                                        {Object.keys(analysisResults).length > 0 && !isAnalyzing && (
                                            <button 
                                                onClick={handleDownloadWord}
                                                className="bg-blue-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-blue-700 transition shadow-md flex items-center gap-2 animate-fade-in"
                                            >
                                                <FileText size={18} /> Tải báo cáo Word
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="flex justify-between items-center mb-4">
                                    <h3 className="font-bold text-slate-700 flex items-center gap-2"><CheckCircle size={18} className="text-green-500"/> Đã tìm thấy {students.length} học sinh</h3>
                                    <div className="flex gap-2">
                                        <button onClick={handleResetUpload} className="text-sm text-red-500 hover:bg-red-50 px-3 py-1.5 rounded-lg transition font-medium">Hủy bỏ</button>
                                        <button 
                                            onClick={saveClassToStorage}
                                            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-blue-700 transition shadow-sm"
                                        >
                                            <Save size={16}/> Lưu hồ sơ lớp
                                        </button>
                                    </div>
                                </div>
                                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden max-h-60 overflow-y-auto custom-scrollbar shadow-sm">
                                    <table className="w-full text-sm text-left">
                                        <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-xs sticky top-0">
                                            <tr>
                                                <th className="px-4 py-3">STT</th>
                                                <th className="px-4 py-3">Họ và tên</th>
                                                <th className="px-4 py-3">Ngày sinh</th>
                                                <th className="px-4 py-3">Lớp</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {students.map((s, idx) => (
                                                <tr key={idx} className="hover:bg-slate-50 transition">
                                                    <td className="px-4 py-2.5 text-slate-400">{idx + 1}</td>
                                                    <td className="px-4 py-2.5 font-medium text-slate-800">{s.name}</td>
                                                    <td className="px-4 py-2.5 text-slate-600">{s.dob || '-'}</td>
                                                    <td className="px-4 py-2.5 text-slate-600">{s.className || '-'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {viewMode === 'folders' && renderFolderView()}
                {viewMode === 'class_detail' && renderClassDetailView()}
                {viewMode === 'student_detail' && renderStudentDetailView()}
                {viewMode === 'quick_consult' && renderQuickConsultView()}
                {viewMode === 'advanced_management' && renderAdvancedManagementView()}
            </div>
        </div>
    );
};

export default StudentManagement;
