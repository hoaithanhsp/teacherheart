
import { GoogleGenAI, Type } from "@google/genai";
import { Student, GeneratedEmail, GenerationConfig, ZaloConfig, AIModelId } from "../types";

// Fallback chain: Default -> Pro -> Backup
const FALLBACK_CHAIN: AIModelId[] = ['gemini-3-flash-preview', 'gemini-3-pro-preview', 'gemini-2.5-flash'];

/**
 * Wrapper to call Gemini with Fallback Logic
 */
async function callGeminiWithFallback(
    apiKey: string,
    initialModel: AIModelId,
    apiCall: (ai: GoogleGenAI, model: string) => Promise<any>
): Promise<any> {
    if (!apiKey) throw new Error("Vui lòng nhập API Key trong phần Cài đặt.");

    // Determine the order of models to try
    // Start with the user selected model, then proceed through the rest of the chain
    const modelsToTry = [initialModel, ...FALLBACK_CHAIN.filter(m => m !== initialModel)];

    let lastError: any;

    for (const model of modelsToTry) {
        try {
            console.log(`Trying model: ${model}...`);
            const ai = new GoogleGenAI({ apiKey: apiKey });
            const result = await apiCall(ai, model);
            return result; // Success!
        } catch (error: any) {
            console.warn(`Model ${model} failed:`, error);
            lastError = error;

            // If error is related to Invalid Key (400/401), stop immediately. Don't retry.
            const status = error?.status || error?.response?.status;
            if (status === 400 || status === 401 || (error.message && error.message.includes('API key'))) {
                 throw new Error(`API Key không hợp lệ (${status}). Vui lòng kiểm tra lại.`);
            }
            
            // Continue to next model if it's a server error or rate limit (429, 5xx)
        }
    }

    // If all failed
    throw lastError || new Error("Tất cả các model đều gặp lỗi. Vui lòng thử lại sau.");
}

const getToneInstruction = (tone: string, custom?: string): string => {
  switch (tone) {
    case 'professional':
      return "Giọng văn trang trọng, lịch sự, ngắn gọn, tập trung vào sự chuyên nghiệp và tôn trọng.";
    case 'cheerful':
      return "Giọng văn vui tươi, hào hứng, tràn đầy năng lượng tích cực.";
    case 'encouraging':
      return "Giọng văn tập trung vào việc khích lệ, động viên, nhìn vào tiềm năng phát triển của học sinh.";
    case 'critical':
      return "Giọng văn thẳng thắn, nghiêm khắc chỉ ra khuyết điểm/lỗi sai một cách rõ ràng nhưng vẫn giữ tinh thần xây dựng, kết thúc bằng động viên để học sinh sửa đổi.";
    case 'other':
      return `Yêu cầu về giọng văn: ${custom || 'Tự do theo ngữ cảnh'}.`;
    case 'friendly':
    default:
      return "Giọng văn thân mật, ấm áp, gần gũi như người nhà, thể hiện sự quan tâm sâu sắc.";
  }
};

const getScenarioInstruction = (scenario: string, custom?: string): string => {
  switch (scenario) {
    case 'achievement':
      return "Mục đích: Khen ngợi thành tích xuất sắc hoặc sự nỗ lực vượt bậc của học sinh.";
    case 'homework':
      return "Mục đích: Nhắc nhở về tình hình làm bài tập về nhà, nhưng theo cách nhẹ nhàng và cùng tìm giải pháp.";
    case 'meeting':
      return "Mục đích: Trân trọng mời phụ huynh tham gia cuộc họp hoặc buổi gặp mặt trao đổi.";
    case 'event':
      return "Mục đích: Thông báo về sự kiện sắp tới của lớp/trường và khuyến khích học sinh tham gia.";
    case 'other':
      return `Mục đích: ${custom || 'Viết email theo yêu cầu cụ thể của giáo viên.'}`;
    case 'general':
    default:
      return "Mục đích: Thông báo tổng hợp tình hình học tập và rèn luyện định kỳ.";
  }
};

const getEducationLevelContext = (grade?: string): string => {
    if (!grade) return "";
    
    // Handle Preschool case
    if (grade === "MamNon") {
        return "Đối tượng: Phụ huynh MẦM NON (3-5 tuổi). Lưu ý: Giọng văn cực kỳ ân cần, chi tiết về ăn ngủ, sức khỏe. Dùng nhiều icon dễ thương (bông hoa, mặt trời, trái tim).";
    }

    const g = parseInt(grade);
    if (isNaN(g)) return "";

    if (g >= 1 && g <= 5) {
        return "Đối tượng: Phụ huynh TIỂU HỌC. Lưu ý: Cần viết nhẹ nhàng, ân cần, dỗ dành. Tập trung vào nề nếp, bài tập về nhà và sự ngoan ngoãn. Phụ huynh ở độ tuổi này thường rất lo lắng cho con.";
    } else if (g >= 6 && g <= 9) {
        return "Đối tượng: Phụ huynh TRUNG HỌC CƠ SỞ (Cấp 2). Lưu ý: Cần viết nghiêm túc hơn nhưng vẫn khích lệ. Tập trung vào ý thức tự giác, lịch thi, kỷ luật và hoạt động Đoàn Đội.";
    } else if (g >= 10 && g <= 12) {
        return "Đối tượng: Phụ huynh TRUNG HỌC PHỔ THÔNG (Cấp 3). Lưu ý: Cần viết tôn trọng, chuyên nghiệp. Tập trung vào định hướng thi đại học, hướng nghiệp, kỹ năng mềm và trách nhiệm cá nhân.";
    }
    return "";
};

export const generateEmailContent = async (
    student: Student, 
    config: GenerationConfig, 
    apiKey: string, 
    model: AIModelId,
    teacherName?: string,
    teacherTitle?: string
): Promise<GeneratedEmail> => {
  const toneInstruction = getToneInstruction(config.tone, config.customTone);
  const scenarioInstruction = getScenarioInstruction(config.scenario, config.customScenario);
  const educationContext = getEducationLevelContext(student.grade);
  
  const senderInfo = (teacherName && teacherTitle) ? `${teacherTitle} ${teacherName}` : "Giáo viên chủ nhiệm";

  const scoreInfo = student.examType 
    ? `Kỳ thi: ${student.examType}. Điểm số: ${student.score || 'Chưa cập nhật'}`
    : `Điểm số/Học lực: ${student.score || 'Không có dữ liệu cụ thể'}`;

  const classInfo = student.className ? `Lớp: ${student.className}` : (student.grade ? `Khối: ${student.grade}` : "");

  const SYSTEM_INSTRUCTION = `
Bạn là một giáo viên chủ nhiệm tận tâm (${senderInfo}). Nhiệm vụ của bạn là viết email gửi phụ huynh.
CẤU HÌNH: ${toneInstruction} | ${scenarioInstruction} | ${educationContext}
QUY TẮC: 
1. Bắt đầu bằng sự trân trọng. 
2. Dùng từ ngữ xây dựng. Xưng hô: "${teacherTitle || 'Giáo viên'}" và "Phụ huynh/Anh/Chị".
3. Kết thúc bằng lời chúc và ký tên: "${senderInfo}".
`;

  const prompt = `
    Thông tin học sinh:
    - Tên: ${student.name}
    - ${classInfo}
    - Phụ huynh: ${student.parentName || 'Phụ huynh'}
    - ${scoreInfo}
    - Hành vi: ${student.behavior || 'Bình thường'}
    - Tiến bộ/Ghi chú: ${student.progress || student.notes || 'Không có'}
    - Người gửi: ${senderInfo}
    Hãy viết email hoàn chỉnh (Tiêu đề và Nội dung).
  `;

  return callGeminiWithFallback(apiKey, model, async (ai, currentModel) => {
      const response = await ai.models.generateContent({
        model: currentModel,
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING },
              body: { type: Type.STRING },
            },
            required: ["subject", "body"],
          },
        },
      });

      const jsonText = response.text;
      if (!jsonText) throw new Error("Empty response");
      const result = JSON.parse(jsonText);
      return {
        studentId: student.id,
        subject: result.subject,
        body: result.body,
      };
  });
};

export const generateZaloContent = async (
    config: ZaloConfig, 
    apiKey: string, 
    model: AIModelId,
    teacherName?: string,
    teacherTitle?: string
): Promise<GeneratedEmail> => {
    const educationContext = getEducationLevelContext(config.grade);
    const classInfo = config.className ? `Lớp: ${config.className}` : (config.grade ? `Khối: ${config.grade}` : "");
    const senderInfo = (teacherName && teacherTitle) ? `${teacherTitle} ${teacherName}` : "GVCN";

    const SYSTEM_INSTRUCTION = `
Bạn là giáo viên chủ nhiệm (${senderInfo}). Soạn tin nhắn Zalo nhóm.
NGỮ CẢNH: ${educationContext}
QUY TẮC: 
1. Ngắn gọn, súc tích. Dùng icon emoji sinh động. 
2. Bố cục rõ ràng (Tiêu đề hoa, nội dung, lời nhắc).
3. Xưng hô trong tin nhắn là "${teacherTitle || 'Thầy/Cô'}".
MỤC ĐÍCH: ${config.topic === 'other' ? 'Thông báo tự chọn' : config.topic}
`;

    const prompt = `
    Lớp: ${classInfo}
    Chi tiết: ${config.details}
    Người gửi: ${senderInfo}
    Hãy soạn tin nhắn Zalo hoàn chỉnh dạng JSON (subject, body).
    `;

    return callGeminiWithFallback(apiKey, model, async (ai, currentModel) => {
        const response = await ai.models.generateContent({
            model: currentModel,
            contents: prompt,
            config: {
                systemInstruction: SYSTEM_INSTRUCTION,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        subject: { type: Type.STRING },
                        body: { type: Type.STRING },
                    },
                    required: ["subject", "body"],
                },
            },
        });

        const jsonText = response.text;
        if (!jsonText) throw new Error("No response");
        const result = JSON.parse(jsonText);
        
        return {
            studentId: 'group',
            subject: result.subject,
            body: result.body
        };
    });
}

export const generateZaloTemplate = async (topicDescription: string, apiKey: string, model: AIModelId): Promise<string> => {
    const prompt = `
    Tạo CẤU TRÚC MẪU (Template) thông báo Zalo cho giáo viên về chủ đề: "${topicDescription}".
    Yêu cầu: Dùng icon. Dùng dấu [...] cho chỗ điền. Ngắn gọn.
    `;

    return callGeminiWithFallback(apiKey, model, async (ai, currentModel) => {
        const response = await ai.models.generateContent({
            model: currentModel,
            contents: prompt,
        });
        return response.text || "";
    });
}

export const generateStudentReport = async (
    student: Student, 
    config: GenerationConfig, 
    apiKey: string, 
    model: AIModelId,
    teacherName?: string,
    teacherTitle?: string
): Promise<string> => {
    const toneInstruction = getToneInstruction(config.tone, config.customTone);
    const senderInfo = (teacherName && teacherTitle) ? `${teacherTitle} ${teacherName}` : "GVCN";
    
    const SYSTEM_INSTRUCTION = `
    Bạn là ${senderInfo} - GVCN lớp. Viết nhận xét học sinh theo cấu trúc 4 phần (Khen ngợi 30%, Phân tích 40%, Gợi ý 20%, Động viên 10%).
    Định dạng: BẮT BUỘC xuống dòng (\n) giữa các phần. Không viết thành 1 khối.
    TONE (Giọng văn): ${toneInstruction}
    Độ dài: 150-250 từ.
    `;

    const detailedScores = student.detailedScores || {};
    const scoresText = Object.entries(detailedScores)
        .map(([subject, score]) => `- ${subject}: ${score}`)
        .join("\n");

    const prompt = `
    Học sinh: ${student.name} (${student.className || 'N/A'})
    Điểm:
    ${scoresText}
    ${student.behavior ? `- Hành vi: ${student.behavior}` : ''}
    ${student.progress ? `- Tiến bộ: ${student.progress}` : ''}
    Hãy viết nhận xét chi tiết.
    `;

    return callGeminiWithFallback(apiKey, model, async (ai, currentModel) => {
        const response = await ai.models.generateContent({
            model: currentModel,
            contents: prompt,
            config: { systemInstruction: SYSTEM_INSTRUCTION }
        });
        return response.text || "Không thể tạo nhận xét.";
    });
}

export const extractStudentListFromFiles = async (
    fileData: string, 
    mimeType: string,
    apiKey: string,
    model: AIModelId
): Promise<Student[]> => {
    const SYSTEM_INSTRUCTION = `
    Trích xuất danh sách học sinh và điểm số từ dữ liệu (Ảnh/PDF/Excel/CSV) thành JSON Array.
    Mỗi phần tử: { name, className, dob, detailedScores: { Toan: number... }, behavior, progress }.
    Chỉ trả về JSON.
    `;

    const parts = [];
    if (mimeType === 'text/csv' || mimeType === 'text/plain') {
        parts.push({ text: fileData });
    } else {
        parts.push({ inlineData: { mimeType: mimeType, data: fileData } });
        parts.push({ text: "Trích xuất danh sách học sinh." });
    }

    // Extraction requires smart models, prefer Pro if available/fallback mechanism allows, but respect input
    // Note: Gemini 1.5 Flash is good for this, using passed model might be 3.0-flash which is also good.
    return callGeminiWithFallback(apiKey, model, async (ai, currentModel) => {
        const response = await ai.models.generateContent({
            model: currentModel,
            contents: { parts },
            config: {
                systemInstruction: SYSTEM_INSTRUCTION,
                responseMimeType: "application/json"
            }
        });
        
        const jsonText = response.text;
        if (!jsonText) throw new Error("Empty response");
        const cleanJson = jsonText.replace(/```json/g, '').replace(/```/g, '').trim();
        const data = JSON.parse(cleanJson);
        
        return data.map((item: any, idx: number) => ({
            id: `extracted-${idx}`,
            name: item.name || `Học sinh ${idx+1}`,
            className: item.className || '',
            dob: item.dob || '',
            detailedScores: item.detailedScores || {},
            behavior: item.behavior || '',
            progress: item.progress || '',
        }));
    });
}
