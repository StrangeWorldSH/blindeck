export const ADMIN_EMAIL = 'strangeworldsh@gmail.com';

export type AccountRoleType = 'pendiente' | 'estudiante' | 'profesor';

export type RequestStatus = 'pendiente' | 'pago_pendiente' | 'confirmado' | 'cancelado';

export const TEACHER_SUBJECTS = [
  'Mensaje de Dios',
  'Orientación y Convivencia',
  'Matemáticas',
  'Física',
  'Química',
  'Grupo de Interés',
  'Educación Física',
  'Inglés',
  'GHC',
  'Arte y Patrimonio',
] as const;

export const STUDENT_YEARS = [
  '1er año',
  '2do año',
  '3er año',
  '4to año',
  '5to año',
] as const;

export type StudentYear = (typeof STUDENT_YEARS)[number];

const EARLY_ONLY_SUBJECTS = new Set(['Arte y Patrimonio']);
const UPPER_ONLY_SUBJECTS = new Set(['Física', 'Química']);

export function getSubjectsForYear(year?: string): string[] {
  if (!year) return [...TEACHER_SUBJECTS];
  const isEarlyYear = year === '1er año' || year === '2do año';
  const isUpperYear = year === '3er año' || year === '4to año' || year === '5to año';

  return TEACHER_SUBJECTS.filter((subject) => {
    if (isEarlyYear && UPPER_ONLY_SUBJECTS.has(subject)) return false;
    if (isUpperYear && EARLY_ONLY_SUBJECTS.has(subject)) return false;
    return true;
  });
}

export function extractYearFromDetail(detail?: string): StudentYear | '' {
  if (!detail) return '';
  for (const year of STUDENT_YEARS) {
    if (detail.startsWith(year)) return year;
  }
  return '';
}

export function parseTeacherSubjects(detail?: string): string[] {
  if (!detail) return [];
  const validSet = new Set<string>(TEACHER_SUBJECTS);
  return detail
    .split(',')
    .map((part) => part.replace(/\s*\([^)]*\)\s*$/, '').trim())
    .filter((subj) => validSet.has(subj));
}

export const DELIVERABLE_OPTIONS = [
  'Diapositivas',
  'Webs',
  'Apps',
  'Diapositivas Webs + Apps',
  'Todas las anteriores',
] as const;

export const PROJECT_TYPES = [
  'Diapositivas',
  'Web',
  'App',
  'Web + App',
  'Diapositivas Webs + Apps',
  'Todas las anteriores',
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];

export const SCHEMA_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 100,
  emailMax: 160,
  phoneMin: 5,
  phoneMax: 30,
  subjectOrYearMax: 300,
  titleMin: 2,
  titleMax: 140,
  descriptionMin: 5,
  descriptionMax: 2000,
  topicMin: 2,
  topicMax: 1000,
  styleMin: 2,
  styleMax: 500,
  notesMax: 1000,
  discountCodeMax: 40,
  deliveryLinkMax: 500,
  customHtmlMax: 100000,
  messageMax: 2000,
  idRegex: /^[a-zA-Z0-9_-]+$/,
  dateRegex: /^\d{4}-\d{2}-\d{2}$/,
  codeRegex: /^[A-Z0-9_-]+$/,
} as const;

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'user' | 'admin';
  accountType: AccountRoleType;
  subjectOrYear: string;
  preferredDeliverables: string;
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  userAccountType: 'estudiante' | 'profesor';
  userSubjectOrYear: string;
  projectType: ProjectType;
  title: string;
  description: string;
  topic: string;
  style: string;
  dueDate: string;
  notes: string;
  status: RequestStatus;
  basePrice: number;
  discountCode: string;
  discountPercent: number;
  finalPrice: number;
  deliveryLink: string;
  customHtml: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PricingConfig {
  slidesPrice: number;
  webPrice: number;
  appPrice: number;
  bothPrice: number;
  allPrice: number;
  currency: string;
  updatedAt?: unknown;
}

export const DEFAULT_PRICING: PricingConfig = {
  slidesPrice: 2,
  webPrice: 2,
  appPrice: 3,
  bothPrice: 5,
  allPrice: 6,
  currency: 'USD',
};

export interface DiscountCode {
  code: string;
  discountPercent: number;
  active: boolean;
  description: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Conversation {
  userId: string;
  userName: string;
  userEmail: string;
  adminInitiated: boolean;
  lastMessageText: string;
  lastMessageSender: 'admin' | 'client';
  lastMessageAt?: unknown;
  unreadByAdmin: boolean;
  unreadByClient: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderRole: 'admin' | 'client';
  senderName: string;
  text: string;
  createdAt?: unknown;
}

export function getPriceForProjectType(type: ProjectType, pricing: PricingConfig): number {
  switch (type) {
    case 'Diapositivas':
      return pricing.slidesPrice;
    case 'Web':
      return pricing.webPrice;
    case 'App':
      return pricing.appPrice;
    case 'Web + App':
    case 'Diapositivas Webs + Apps':
      return pricing.bothPrice;
    case 'Todas las anteriores':
      return pricing.allPrice;
    default:
      return pricing.webPrice;
  }
}

export function getStatusLabel(status: RequestStatus): string {
  switch (status) {
    case 'pendiente':
      return 'Pendiente';
    case 'pago_pendiente':
      return 'Pago pendiente';
    case 'confirmado':
      return 'Confirmado';
    case 'cancelado':
      return 'Cancelado';
  }
}
