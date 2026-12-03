// =====================================================================
// Настройки проекта. Это единственный файл, который нужно редактировать
// руками на шаге 1: вставить два значения из Supabase.
// =====================================================================

// Supabase → Project Settings → Data API (или API) → Project URL
const SUPABASE_URL = "https://eyvmkvxpgcmxtyepwadl.supabase.co";
// Supabase → Project Settings → API Keys → Publishable key
// (в старом интерфейсе он называется «anon public»).
// Этот ключ можно показывать публично: защита данных — в правилах базы (RLS).
// НИКОГДА не вставляй сюда secret / service_role ключ.
const SUPABASE_KEY = "sb_publishable_at93cb8R9-4_jaQFsILD7A_1ZU_Wo6A";

// Словари: из этих списков выбирают и тестеры, и синтетические кандидаты.
// Одинаковые слова нужны, чтобы скоринг мог находить совпадения.
const SKILLS = [
  "Excel and spreadsheets",
  "Financial calculations",
  "Data analysis",
  "Finding sources",
  "Academic writing",
  "Text editing",
  "Translation EN↔RU",
  "Slide design",
  "Canva / Figma",
  "Video editing",
  "Public speaking",
  "Surveys and interviews",
  "Legal analysis",
  "Marketing research",
  "Programming"
];

const ROLES = [
  "Analyst",
  "Writer",
  "Designer",
  "Speaker",
  "Coordinator",
  "Researcher"
];
