import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Heart, Lock, User, AlertCircle, Phone } from 'lucide-react';

const LoginScreen: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    const success = login(username, password);
    
    if (!success) {
        setError("LIÊN HỆ THẦY TRẦN HOÀI THANH 0348296773 ĐỂ ĐƯỢC HỖ TRỢ DÙNG APP");
    }
  };

  return (
    <div className="min-h-screen bg-teal-50 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Background Decor */}
      <div className="absolute top-0 right-0 -mt-20 -mr-20 w-96 h-96 bg-teal-200/20 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-80 h-80 bg-blue-200/20 rounded-full blur-3xl pointer-events-none"></div>

      <div className="bg-white/80 backdrop-blur-md p-8 rounded-2xl shadow-xl w-full max-w-md border border-white relative z-10 animate-fade-in-up">
        
        <div className="flex flex-col items-center mb-8">
            <div className="bg-teal-600 p-3 rounded-xl text-white shadow-lg shadow-teal-200 mb-4">
                <Heart size={32} fill="currentColor" />
            </div>
            <h1 className="text-2xl font-bold text-teal-900 text-center uppercase tracking-wide">Teacher's Heart</h1>
            <p className="text-slate-500 text-sm">Hệ thống hỗ trợ GVCN</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
            <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Tài khoản</label>
                <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <User size={18} />
                    </div>
                    <input 
                        type="text" 
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition"
                        placeholder="Nhập tên tài khoản"
                        required
                    />
                </div>
            </div>

            <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Mật khẩu</label>
                <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Lock size={18} />
                    </div>
                    <input 
                        type="password" 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition"
                        placeholder="Nhập mật khẩu"
                        required
                    />
                </div>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-red-700 text-sm font-bold animate-shake">
                    <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                    <span>{error}</span>
                </div>
            )}

            <button 
                type="submit"
                className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-teal-200 transition-all active:scale-[0.98] mt-2"
            >
                ĐĂNG NHẬP
            </button>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-100 text-center">
             <div className="flex items-center justify-center gap-2 text-slate-500 text-sm">
                <Phone size={14} />
                <span>Hỗ trợ kỹ thuật: </span>
                <span className="font-bold text-teal-700">0348296773</span>
             </div>
        </div>
      </div>
    </div>
  );
};

export default LoginScreen;
