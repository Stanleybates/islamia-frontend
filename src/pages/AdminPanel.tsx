import React, { useState, useEffect } from "react";
import { Link, useNavigate, Navigate } from "react-router-dom";
import {
  Home, Users, BookOpen, CreditCard, Award, Settings,
  Plus, Search, Edit, Trash2, Eye, Download, X,
  GraduationCap, BarChart3, CheckCircle, XCircle, FileText,
  LogOut, EyeOff, Mail, Shield, Clock, Lock, Phone,
  ClipboardList, Bell, ChevronDown
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import useSessionTimeout from "@/hooks/useSessionTimeout";
import { validateEmail } from "@/lib/validation";
import { formatSemesterDate, readSemesterSettings, writeSemesterSettings } from "@/lib/semester-settings";
import logo from "@/assets/logo.png";
import { Smartphone } from "lucide-react";
import { useInstallApp, isStandalone } from "@/lib/installPrompt";

// The admin app has its own manifest; it is only active when the page was opened under /admin.
const adminManifestActive = () => document.querySelector('link[rel="manifest"]')?.getAttribute("href") === "/manifest-admin.json";
import adminBg from "@/assets/admin-bg.webp";
import { supabase } from "@/integrations/supabase/client";
import { apiUrl, apiFetch } from "@/lib/apiClient";
import { getCsrfToken } from "@/lib/csrf";
import { jsPDF } from "jspdf";
import useDocumentTitle from "@/hooks/useDocumentTitle";

interface Student { id: string; name: string; email: string; semester: string; status: string; gpa: string; indexNumber?: string; enrolledCourses?: string[]; }
interface Course { id: string; title: string; semester: string; enrolled: number; status: string; }
interface AdminAccount { id: string; username: string; email: string; phone?: string; role?: string; status?: string; createdAt?: string; assignedCourses?: string[]; }
interface Payment { id: string; student: string; amount: string; method: string; date: string; status: string; }
interface Grade { id: string; student: string; course: string; midterm: number; final: number; grade: string; status: "approved" | "pending"; enteredBy?: string; approvedBy?: string; enteredAt?: string; approvedAt?: string; }
interface Application { id: string; fullName: string; email: string; phone: string; semester: string; arabicLevel: string; status: string; date: string; motivation: string; country: string; gender: string; regNumber: string; whatsapp?: string; languages?: string; }

const initialStudents: Student[] = [
  { id: "STU001", name: "Ibrahim Abdullahi", email: "ibrahim@mail.com", semester: "Sem 1", status: "Active", gpa: "3.8" },
  { id: "STU002", name: "Fatimah Yusuf", email: "fatimah@mail.com", semester: "Sem 2", status: "Active", gpa: "3.5" },
  { id: "STU003", name: "Aisha Mohammed", email: "aisha@mail.com", semester: "Sem 1", status: "Active", gpa: "3.9" },
  { id: "STU004", name: "Umar Hassan", email: "umar@mail.com", semester: "Sem 3", status: "Inactive", gpa: "3.2" },
  { id: "STU005", name: "Khadijah Bello", email: "khadijah@mail.com", semester: "Sem 1", status: "Active", gpa: "3.7" },
];

const initialCourses: Course[] = [
  { id: "CRS001", title: "Arabic Language 1", semester: "Sem 1", enrolled: 150, status: "Active" },
  { id: "CRS002", title: "Expression & Communication 1", semester: "Sem 1", enrolled: 130, status: "Active" },
  { id: "CRS003", title: "Reading 2", semester: "Sem 2", enrolled: 95, status: "Active" },
  { id: "CRS004", title: "Qur'ān & Tajweed 1", semester: "Sem 3", enrolled: 110, status: "Upcoming" },
];

const initialPayments: Payment[] = [
  { id: "PAY001", student: "Ibrahim Abdullahi", amount: "GHS 500", method: "MTN MoMo", date: "2026-04-01", status: "Completed" },
  { id: "PAY002", student: "Fatimah Yusuf", amount: "GHS 500", method: "Ecobank", date: "2026-04-02", status: "Completed" },
  { id: "PAY003", student: "Aisha Mohammed", amount: "GHS 250", method: "MTN MoMo", date: "2026-04-03", status: "Pending" },
  { id: "PAY004", student: "Umar Hassan", amount: "GHS 500", method: "MTN MoMo", date: "2026-04-05", status: "Failed" },
];

const initialGrades: Grade[] = [
  { id: "GRD001", student: "Ibrahim Abdullahi", course: "Arabic Language 1", midterm: 85, final: 90, grade: "A", status: "approved", enteredBy: "system", enteredAt: new Date().toISOString(), approvedBy: "system", approvedAt: new Date().toISOString() },
  { id: "GRD002", student: "Fatimah Yusuf", course: "Arabic Language 1", midterm: 78, final: 82, grade: "B+", status: "approved", enteredBy: "system", enteredAt: new Date().toISOString(), approvedBy: "system", approvedAt: new Date().toISOString() },
  { id: "GRD003", student: "Aisha Mohammed", course: "Arabic Language 1", midterm: 92, final: 95, grade: "A+", status: "approved", enteredBy: "system", enteredAt: new Date().toISOString(), approvedBy: "system", approvedAt: new Date().toISOString() },
  { id: "GRD004", student: "Khadijah Bello", course: "Expression & Communication 1", midterm: 70, final: 75, grade: "B", status: "approved", enteredBy: "system", enteredAt: new Date().toISOString(), approvedBy: "system", approvedAt: new Date().toISOString() },
];

type Tab = "overview" | "students" | "courses" | "assigned-courses" | "grades" | "payments" | "admissions" | "staff" | "admins" | "course-assignments" | "settings" | "fee" | "assessments" | "exam-results" | "schedule" | "notifications";

const sidebarItems: { key: Tab; label: string; icon: any; superOnly?: boolean; subOnly?: boolean; requiresCourse?: boolean }[] = [
  { key: "overview", label: "Overview", icon: BarChart3 },
  { key: "admissions", label: "Admissions", icon: FileText, superOnly: true },
  { key: "students", label: "Students", icon: Users, requiresCourse: true },
  { key: "courses", label: "Courses", icon: BookOpen, superOnly: true },
  { key: "assigned-courses", label: "My Courses", icon: BookOpen, subOnly: true, requiresCourse: true },
  { key: "grades", label: "Grades & Results", icon: Award, requiresCourse: true },
  { key: "payments", label: "Payments", icon: CreditCard, superOnly: true },
  { key: "staff", label: "Staff", icon: Users, superOnly: true },
  { key: "admins", label: "Admin Approvals", icon: Shield, superOnly: true },
  { key: "course-assignments", label: "Course Assignments", icon: ClipboardList, superOnly: true },
  { key: "assessments", label: "Assessments", icon: ClipboardList, requiresCourse: true },
  { key: "notifications", label: "Notifications", icon: Bell, subOnly: true, requiresCourse: true },
  { key: "settings", label: "Settings", icon: Settings },
];

interface Staff { id: string; name: string; course: string; contact: string; email: string; department: string; }
const defaultStaff: Staff[] = [
  { id: "STF001", name: "Mustapha Abbass Bah", course: "Reading 1", contact: "+966547763984", email: "mabah9as@gmail.com", department: "Reading & Recitation" },
  { id: "STF002", name: "Ahmed Osama", course: "—", contact: "+233 55 054 5403", email: "—", department: "Administration" },
];

const normalizeAssignedCourses = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean);
  if (typeof value === "string") return value.split(",").map((item) => item.trim()).filter(Boolean);
  return [];
};

const normalizeExamDates = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const getCourseTitle = (courseId: string, allCourses: Course[]) => {
  const found = allCourses.find((course) => course.id === courseId);
  return found ? `${found.title} (${found.semester})` : courseId;
};

function calcGrade(midterm: number, final_: number): string {
  const avg = (midterm + final_) / 2;
  if (avg >= 90) return "A+";
  if (avg >= 85) return "A";
  if (avg >= 80) return "B+";
  if (avg >= 75) return "B";
  if (avg >= 70) return "C+";
  if (avg >= 60) return "C";
  if (avg >= 50) return "D";
  return "F";
}

const validateAdminPassword = (password: string): string[] => {
  const errors: string[] = [];
  if (password.length < 8) errors.push("Password is too short");
  if (password.length > 12) errors.push("Password is too long");
  if (!/[a-zA-Z]/.test(password)) errors.push("Invalid password format");
  if (!/[0-9]/.test(password)) errors.push("Invalid password format");
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) errors.push("Invalid password format");
  return [...new Set(errors)];
};

const FeeSettingsTab = () => {
  const [semester, setSemester] = React.useState('');
  const [fee, setFee] = React.useState('');
  const [semesterFees, setSemesterFees] = React.useState<Record<string, string>>({});
  const [admissionStart, setAdmissionStart] = React.useState('');
  const [classStartDate, setClassStartDate] = React.useState('');
  const [examWindowStart, setExamWindowStart] = React.useState('');
  const [examWindowEnd, setExamWindowEnd] = React.useState('');
  const [vacationDays, setVacationDays] = React.useState('');
  const [reopeningDate, setReopeningDate] = React.useState('');
  const [admissionEnd, setAdmissionEnd] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [notifying, setNotifying] = React.useState(false);
  const [msg, setMsg] = React.useState('');

  React.useEffect(() => {
    const localSettings = readSemesterSettings();
    if (localSettings.semester) setSemester(localSettings.semester);
    if (localSettings.fee) setFee(String(localSettings.fee));
    if (localSettings.admissionStart) setAdmissionStart(localSettings.admissionStart);
    if (localSettings.admissionEnd) setAdmissionEnd(localSettings.admissionEnd);

    const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
    const token = s?.token;
    const headers: any = { Authorization: 'Bearer ' + token };
    // fetch settings
    apiFetch(apiUrl('/api/admin/settings'), { headers })
      .then(r => r.json())
      .then(d => {
        if (d.semester) setSemester(d.semester);
        if (d.fee) setFee(String(d.fee));
        if (d.semesterFees) {
          try { setSemesterFees(JSON.parse(d.semesterFees)); } catch { /* ignore parse errors */ }
        }
        if (d.admissionStart || d.admission_start || d.semesterStart || d.semester_start) setAdmissionStart(d.admissionStart || d.admission_start || d.semesterStart || d.semester_start);
        if (d.classStartDate) setClassStartDate(d.classStartDate);
        if (d.examWindowStart) setExamWindowStart(d.examWindowStart);
        if (d.examWindowEnd) setExamWindowEnd(d.examWindowEnd);
        if (d.vacationDays) setVacationDays(String(d.vacationDays));
        if (d.reopeningDate) setReopeningDate(d.reopeningDate);
        if (d.admissionEnd || d.admission_end || d.semesterEnd || d.semester_end) setAdmissionEnd(d.admissionEnd || d.admission_end || d.semesterEnd || d.semester_end);
      })
      .catch(() => {});

  }, []);

  const save = async (notify = false) => {
    const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
    const token = s?.token;
    notify ? setNotifying(true) : setLoading(true);
    setMsg('');
    try {
      const csrfToken = await getCsrfToken();
      const endpoint = notify ? apiUrl('/api/admin/settings/notify') : apiUrl('/api/admin/settings');
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'x-csrf-token': csrfToken },
        body: JSON.stringify({ semester, fee: Number(fee), admissionStart, admissionEnd, examWindowStart, examWindowEnd, vacationDays: vacationDays ? Number(vacationDays) : null, reopeningDate, semesterFees, classStartDate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.message || 'Failed to save settings');
        return;
      }
      writeSemesterSettings({ semester, fee: Number(fee), admissionStart, admissionEnd });
      setMsg(data.message);
    } catch (e) { setMsg(e.message); }
    finally { setLoading(false); setNotifying(false); }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <h2 className="font-heading text-lg font-bold text-foreground">Fee & Admission Settings</h2>
      <div className="bg-card rounded-xl border border-border p-6 space-y-4">
        {msg && <div className="bg-primary/10 border border-primary/20 rounded p-2 text-xs text-primary">{msg}</div>}
        <div>
          <label className="text-sm font-medium block mb-1">Current Semester</label>
          <input value={semester} onChange={e => setSemester(e.target.value)} className="w-full px-3 py-2 border rounded text-sm" placeholder="e.g. Semester 1 2026" />
        </div>
        <div>
          <label className="text-sm font-medium block mb-1">Semester Fee (GHS)</label>
          <input type="number" value={fee} onChange={e => setFee(e.target.value)} className="w-full px-3 py-2 border rounded text-sm" placeholder="e.g. 500" />
          <p className="text-xs text-muted-foreground mt-1">This is the default fee shown to new applicants. Continuing students pay the fee set for their specific semester below.</p>
        </div>
        <div>
          <label className="text-sm font-medium block mb-2">Per-Semester Fees (GHS) — for continuing students</label>
          <div className="grid gap-3 md:grid-cols-2">
            <div><label className="text-xs text-muted-foreground block mb-1">Semester 1 (Foundation)</label><input type="number" value={semesterFees["Semester 1 (Foundation)"] || ""} onChange={e => setSemesterFees({ ...semesterFees, "Semester 1 (Foundation)": e.target.value })} className="w-full px-3 py-2 border rounded text-sm" placeholder="e.g. 500" /></div>
            <div><label className="text-xs text-muted-foreground block mb-1">Semester 2 (Intermediate)</label><input type="number" value={semesterFees["Semester 2 (Intermediate)"] || ""} onChange={e => setSemesterFees({ ...semesterFees, "Semester 2 (Intermediate)": e.target.value })} className="w-full px-3 py-2 border rounded text-sm" placeholder="e.g. 500" /></div>
            <div><label className="text-xs text-muted-foreground block mb-1">Semester 3 (Advanced)</label><input type="number" value={semesterFees["Semester 3 (Advanced)"] || ""} onChange={e => setSemesterFees({ ...semesterFees, "Semester 3 (Advanced)": e.target.value })} className="w-full px-3 py-2 border rounded text-sm" placeholder="e.g. 500" /></div>
            <div><label className="text-xs text-muted-foreground block mb-1">Semester 4 (Specialization)</label><input type="number" value={semesterFees["Semester 4 (Specialization)"] || ""} onChange={e => setSemesterFees({ ...semesterFees, "Semester 4 (Specialization)": e.target.value })} className="w-full px-3 py-2 border rounded text-sm" placeholder="e.g. 500" /></div>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-medium block mb-1">Admission Start Date</label>
            <input type="date" value={admissionStart} onChange={e => setAdmissionStart(e.target.value)} className="w-full px-3 py-2 border rounded text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Admission End Date</label>
            <input type="date" value={admissionEnd} onChange={e => setAdmissionEnd(e.target.value)} className="w-full px-3 py-2 border rounded text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Class Start Date</label>
            <input type="date" value={classStartDate} onChange={e => setClassStartDate(e.target.value)} className="w-full px-3 py-2 border rounded text-sm" />
          </div>
        </div>
        <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          <p><span className="font-medium text-foreground">Admission Start:</span> {formatSemesterDate(admissionStart)}</p>
          <p><span className="font-medium text-foreground">Admission End:</span> {formatSemesterDate(admissionEnd)}</p>
          <p><span className="font-medium text-foreground">Class Start:</span> {formatSemesterDate(classStartDate)} — approved-but-unpaid applications are only cleared after this date.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-medium block mb-1">Exam Window Start</label>
            <input type="date" value={examWindowStart} onChange={e => setExamWindowStart(e.target.value)} className="w-full px-3 py-2 border rounded text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Exam Window End</label>
            <input type="date" value={examWindowEnd} onChange={e => setExamWindowEnd(e.target.value)} className="w-full px-3 py-2 border rounded text-sm" />
          </div>
        </div>
        {(examWindowStart || examWindowEnd) && (
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <p><span className="font-medium text-foreground">Exam Window:</span> {formatSemesterDate(examWindowStart)} → {formatSemesterDate(examWindowEnd)}</p>
            <p className="mt-1 text-muted-foreground">Sub-admins can only schedule exams within this window.</p>
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-medium block mb-1">Vacation Length (days)</label>
            <input type="number" min="0" value={vacationDays} onChange={e => setVacationDays(e.target.value)} className="w-full px-3 py-2 border rounded text-sm" placeholder="e.g. 14" />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Reopening Date</label>
            <input type="date" value={reopeningDate} onChange={e => setReopeningDate(e.target.value)} className="w-full px-3 py-2 border rounded text-sm" />
          </div>
        </div>
        {(vacationDays || reopeningDate) && (
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            {examWindowEnd && <p><span className="font-medium text-foreground">Vacation Starts:</span> {formatSemesterDate(new Date(new Date(examWindowEnd).getTime() + 86400000).toISOString().slice(0, 10))}</p>}
            {vacationDays && <p><span className="font-medium text-foreground">Vacation Length:</span> {vacationDays} day{Number(vacationDays) === 1 ? '' : 's'}</p>}
            <p><span className="font-medium text-foreground">Reopening Date:</span> {formatSemesterDate(reopeningDate)}</p>
            <p className="mt-1 text-muted-foreground">Eligible students are automatically promoted to the next semester on the reopening date.</p>
          </div>
        )}
        <div className="flex gap-3">
          <Button onClick={() => save(false)} disabled={loading}>{loading ? 'Saving...' : 'Save'}</Button>
          <Button variant="outline" onClick={() => save(true)} disabled={notifying}>{notifying ? 'Notifying...' : 'Save & Notify Students'}</Button>
        </div>
        <p className="text-xs text-muted-foreground">Save only updates the backend. Save & Notify sends SMS and email to all students and approved applicants.</p>
      </div>
    </div>
  );
};

const ChangePasswordForm = () => {
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [success, setSuccess] = React.useState('');

  const handleChange = async () => {
    if (newPassword.length < 6) { setError('New password must be at least 6 characters'); return; }
    if (newPassword !== confirmPassword) { setError('Passwords do not match'); return; }
    setLoading(true); setError(''); setSuccess('');
    try {
      const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
      const token = s?.token;
      const csrfToken = await getCsrfToken();
      const res = await apiFetch(apiUrl('/api/admin/change-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'x-csrf-token': csrfToken },
        body: JSON.stringify({ currentPassword, password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.message || 'Failed to update password'); return; }
      setSuccess('Password updated successfully!');
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-3">
      {error && <div className="bg-destructive/10 border border-destructive/20 rounded p-2 text-xs text-destructive">{error}</div>}
      {success && <div className="bg-primary/10 border border-primary/20 rounded p-2 text-xs text-primary">{success}</div>}
      <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Current password" className="w-full px-3 py-2 border rounded text-sm" />
      <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="New password" className="w-full px-3 py-2 border rounded text-sm" />
      <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Confirm new password" className="w-full px-3 py-2 border rounded text-sm" />
      <Button onClick={handleChange} disabled={loading}>{loading ? 'Updating...' : 'Update Password'}</Button>
    </div>
  );
};

const AdminPanel = () => {
  useDocumentTitle("Admin Panel | Allahul Musta'an Institute");
  const useBackend = import.meta.env.VITE_USE_BACKEND === "true";
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    try {
      const s = JSON.parse(localStorage.getItem("ami_admin_session") || "{}");
      if (!s?.token) return false;
      const payload = JSON.parse(atob(s.token.split('.')[1]));
      return !(payload.exp && payload.exp * 1000 < Date.now());
    } catch { return false; }
  });
  const [showPassword, setShowPassword] = useState(false);
  const [forgotPhone, setForgotPhone] = useState("");
  const [isLocked, setIsLocked] = useState(false);
  const [lockMessage, setLockMessage] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [mfaStep, setMfaStep] = useState<"request" | "verify" | "reset">("request");
  const [mfaCode, setMfaCode] = useState("");
  const [generatedMfa, setGeneratedMfa] = useState("");
  const [mfaTimer, setMfaTimer] = useState(0);
  const [newAdminPw, setNewAdminPw] = useState("");
  const [confirmAdminPw, setConfirmAdminPw] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [studentsPage, setStudentsPage] = useState(1);
  const studentsLimit = 20;
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesPage, setCoursesPage] = useState(1);
  const coursesLimit = 20;
  const [paymentsState, setPaymentsState] = useState<Payment[]>([]);
  const [paymentsPage, setPaymentsPage] = useState(1);
  const paymentsLimit = 20;
  const [stats, setStats] = useState<any>(null);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  useEffect(() => { setStudentsPage(1); }, [searchQuery]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [appsPage, setAppsPage] = useState(1);
  const [appsLimit] = useState(20);
  const [appsTotal, setAppsTotal] = useState(0);
  const [showAddStudent, setShowAddStudent] = useState(false);
  const installApp = useInstallApp();
  const [showInstallPopup, setShowInstallPopup] = useState(false);

  // Offer to install the admin app once per device, after login
  useEffect(() => {
    if (!isLoggedIn || isStandalone() || !adminManifestActive()) return;
    if (!(installApp.canPrompt || installApp.ios)) return;
    try { if (localStorage.getItem('ami_install_dismissed_admin')) return; } catch {}
    const t = setTimeout(() => setShowInstallPopup(true), 2000);
    return () => clearTimeout(t);
  }, [isLoggedIn, installApp.canPrompt, installApp.ios]);

  const dismissInstallPopup = () => {
    try { localStorage.setItem('ami_install_dismissed_admin', '1'); } catch {}
    setShowInstallPopup(false);
  };

  const handleInstallClick = async () => {
    // Opened from another page? Reload on /admin so the browser sees the admin app.
    if (!adminManifestActive()) { window.location.href = '/admin'; return; }
    const outcome = await installApp.promptInstall();
    dismissInstallPopup();
    if (outcome === 'accepted') toast.success('Installing the Admin Portal...');
  };
  const [editingStudent, setEditingStudent] = useState<{ id: string; name: string; semester: string } | null>(null);
  const [editStudentSaving, setEditStudentSaving] = useState(false);
  const [createdStudentInfo, setCreatedStudentInfo] = useState<{ name: string; indexNumber: string } | null>(null);
  const [pendingGradeCount, setPendingGradeCount] = useState(0);
  const [showAddGrade, setShowAddGrade] = useState(false);
  const [showAddCourse, setShowAddCourse] = useState(false);
  const [editingGrade, setEditingGrade] = useState<string | null>(null);
  const [gradesPage, setGradesPage] = useState(1);
  const gradesLimit = 20;
  const [viewingApp, setViewingApp] = useState<Application | null>(null);
  const [newStudent, setNewStudent] = useState({ name: "", email: "", semester: "Sem 1" });
  const [newGrade, setNewGrade] = useState({ student: "", course: "", midterm: "", final: "" });
  const [newCourse, setNewCourse] = useState({ title: "", semester: "Sem 1" });
  const [editGradeData, setEditGradeData] = useState({ midterm: "", final: "" });
  const [currentAdmin, setCurrentAdmin] = useState<any>(null);
  const [settings, setSettings] = useState({ name: "", contactNumber: "", email: "" });
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [newStaff, setNewStaff] = useState({ name: "", course: "", contact: "", email: "", department: "" });
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>([]);
  const [adminsPage, setAdminsPage] = useState(1);
  const adminsLimit = 20;
  const [editingAdmin, setEditingAdmin] = useState<AdminAccount | null>(null);
  const [editingRole, setEditingRole] = useState<string>("");
  const [editingAdminStatus, setEditingAdminStatus] = useState<string>("");
  const [editingAdminCourses, setEditingAdminCourses] = useState<string[]>([]);
  const [assignmentAdminId, setAssignmentAdminId] = useState<string>("");
  const [assignmentFilter, setAssignmentFilter] = useState<"all" | "assigned" | "unassigned">("all");
  const [assessmentInnerTab, setAssessmentInnerTab] = useState<"assessments" | "exams" | "timetable">("assessments");
  const [myCourseInnerTab, setMyCourseInnerTab] = useState<"courses" | "results" | "schedule">("courses");
  const [openMyCourseId, setOpenMyCourseId] = useState<string | null>(null);
  const [courseStudentsMap, setCourseStudentsMap] = useState<Record<string, any>>({});
  const toggleMyCourse = async (courseId: string) => {
    if (openMyCourseId === courseId) { setOpenMyCourseId(null); return; }
    setOpenMyCourseId(courseId);
    setCourseStudentsMap((prev) => ({ ...prev, [courseId]: "loading" }));
    try {
      const sess = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
      const res = await apiFetch(apiUrl('/api/admin/students/by-course-id/' + courseId), { headers: { Authorization: 'Bearer ' + sess?.token } });
      if (!res.ok) throw new Error('failed');
      const json = await res.json();
      setCourseStudentsMap((prev) => ({ ...prev, [courseId]: json.data || [] }));
    } catch {
      setCourseStudentsMap((prev) => ({ ...prev, [courseId]: "error" }));
    }
  };
  const [coursesInnerTab, setCoursesInnerTab] = useState<"courses" | "results" | "schedule">("courses");
  const [exams, setExams] = useState<any[]>([]);
  const [examsPage, setExamsPage] = useState(1);
  const examsLimit = 20;
  const [examWindowMain, setExamWindowMain] = useState<{ start: string | null; end: string | null }>({ start: null, end: null });
  const [expandedExamId, setExpandedExamId] = useState<any>(null);
  const [showAddExam, setShowAddExam] = useState(false);
  const [savingExam, setSavingExam] = useState(false);
  const [newExam, setNewExam] = useState({ course: '', title: '', exam_link: '', start_time: '', end_time: '', num_questions: '', duration: '60', instructions: '' });
  const [examClash, setExamClash] = useState<any>(null);
  const [examResults, setExamResults] = useState<any[]>([]);
  const [selectedResultCourse, setSelectedResultCourse] = useState<string | null>(null);
  const [courseResults, setCourseResults] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [showAddSchedule, setShowAddSchedule] = useState(false);
  const [newSchedule, setNewSchedule] = useState({ course: '', day_of_week: 'Monday', start_time: '', end_time: '', venue: 'Online', platform: '', meeting_link: '', notes: '' });
  const [checkingClash, setCheckingClash] = useState(false);
  const [assignmentDrafts, setAssignmentDrafts] = useState<Record<string, string[]>>({});
  const [dataLoading, setDataLoading] = useState(false);
  // Undo stack: client-side undo entries valid for 5 minutes
  const [undoItems, setUndoItems] = useState<Array<{ id: string; label: string; expiresAt: number; revert: () => Promise<void> | void }>>([]);
  const [, setNowTick] = useState(0);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [showAddAssessment, setShowAddAssessment] = useState(false);
  const [savingAssessment, setSavingAssessment] = useState(false);
  const [newAssessment, setNewAssessment] = useState({ title: "", course: "", type: "Exam", posted: "", examDates: "", status: "Posted", weight: "", duration: "60", examLink: "" });

  const refreshAdminAccounts = () => {
    setAdminAccounts([]);
  };

  const loadDashboardData = async (retries = 2) => {
    if (retries === 0) { console.error('Dashboard load failed after retries'); return; }
    try { await loadDashboardDataInner(); } catch(e) { console.error('Retrying...', e); setTimeout(() => loadDashboardData(retries - 1), 2000); }
  };
  const loadDashboardDataInner = async () => {
    try {
      const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
      const token = s?.token;
      if (!token) return;
      const headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token };
      const [gradesRes, adminsRes, paymentsRes, statsRes, studentsRes, coursesRes] = await Promise.all([
        apiFetch(apiUrl('/api/admin/grades?limit=2000'), { headers }).then(r => r.ok ? r.json() : null),
        apiFetch(apiUrl('/api/admin/admins?limit=2000'), { headers }).then(r => r.ok ? r.json() : null),
        apiFetch(apiUrl('/api/admin/payments?limit=2000'), { headers }).then(r => r.ok ? r.json() : null),
        apiFetch(apiUrl('/api/admin/stats'), { headers }).then(r => r.ok ? r.json() : null),
        apiFetch(apiUrl('/api/admin/students?limit=2000'), { headers }).then(r => r.ok ? r.json() : null),
        apiFetch(apiUrl('/api/admin/courses?limit=2000'), { headers }).then(r => r.ok ? r.json() : null),
      ]);
      if (gradesRes?.data) setGrades(gradesRes.data);
      else if (Array.isArray(gradesRes)) setGrades(gradesRes);
      if (adminsRes?.data || Array.isArray(adminsRes)) {
        const arr = adminsRes?.data || adminsRes;
        setAdminAccounts(arr.map((a: any) => ({
          id: String(a.id),
          username: a.username,
          email: a.email,
          phone: a.phone || a.phone_number,
          role: a.role,
          status: a.status || (a.is_approved ? 'approved' : 'denied'),
          createdAt: a.created_at,
          assignedCourses: normalizeAssignedCourses(a.assignedCourses || a.assigned_courses || a.courses),
        })));
      }
      if (paymentsRes?.data || Array.isArray(paymentsRes)) setPaymentsState(paymentsRes?.data || paymentsRes);
      if (studentsRes?.data) setStudents(studentsRes.data.map((s) => ({ id: String(s.id), name: s.username || s.email, email: s.email, semester: s.semester || 'Sem 1', status: 'Active', gpa: '0.0', indexNumber: s.index_number || '', enrolledCourses: s.enrolled_courses || [] })));
      if (coursesRes?.data) setCourses(coursesRes.data.map((c) => ({ id: String(c.id), title: c.title, semester: c.semester, enrolled: c.enrolled || 0, status: c.status })));
      if (statsRes) {
        setStats(statsRes);
        setPendingGradeCount(Number(statsRes.pendingGrades ?? 0));
      }
    } catch (e) { throw e; }
  };

  useEffect(() => {
    // Validate session with backend when available. Do not trust localStorage alone.
    refreshAdminAccounts();
    const session = localStorage.getItem("ami_admin_session");
    if (session) {
      try {
        const s = JSON.parse(session);
        if (!s?.token) { localStorage.removeItem("ami_admin_session"); return; }
        // Check if browser was reopened (sessionStorage cleared on close)
        if (!sessionStorage.getItem('ami_admin_active')) {
          localStorage.removeItem("ami_admin_session");
          setIsLoggedIn(false);
          return;
        }
        // Validate JWT locally
        const payload = JSON.parse(atob(s.token.split('.')[1]));
        if (payload.exp && payload.exp * 1000 < Date.now()) {
          localStorage.removeItem("ami_admin_session");
          setIsLoggedIn(false);
          return;
        }
        // Fetch current admin's full profile including assigned_courses
        apiFetch(apiUrl('/api/admin/verify'), {
          headers: { Authorization: 'Bearer ' + s.token }
        }).then(r => r.ok ? r.json() : null).then(verified => {
          if (verified) {
            // Get assigned courses from admin accounts list
            apiFetch(apiUrl('/api/admin/admins?limit=2000'), {
              headers: { Authorization: 'Bearer ' + s.token }
            }).then(r => r.ok ? r.json() : null).then(adminsRes => {
              const adminsList = adminsRes?.data || adminsRes || [];
              const myAccount = adminsList.find((a: any) => a.id === verified.id || a.email === verified.email);
              const merged = {
                ...s,
                ...verified,
                assignedCourses: normalizeAssignedCourses(myAccount?.assigned_courses || myAccount?.assignedCourses || s.assignedCourses || [])
              };
              localStorage.setItem("ami_admin_session", JSON.stringify(merged));
              setCurrentAdmin(merged);
              setIsLoggedIn(true);
            }).catch(() => {
              setCurrentAdmin({ ...s, ...verified });
              setIsLoggedIn(true);
            });
          } else {
            localStorage.removeItem("ami_admin_session");
            setIsLoggedIn(false);
          }
        }).catch(() => {
          localStorage.removeItem("ami_admin_session");
          setIsLoggedIn(false);
        });
      } catch { localStorage.removeItem("ami_admin_session"); }
    }

    // Load dashboard data in background
    loadDashboardData();
    if (false) {
      (async () => {
        try {
          setDataLoading(true);
          const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
          const token = s?.token;
          const headers: any = { 'Content-Type': 'application/json' };
          if (token) headers['Authorization'] = 'Bearer ' + token;

   const [gradesRes, adminsRes, paymentsRes, statsRes, studentsRes, coursesRes, settingsRes, assessmentsRes] = await Promise.all([
  apiFetch(apiUrl('/api/admin/grades?limit=2000'), { headers }).then(r => r.ok ? r.json() : []),
  apiFetch(apiUrl('/api/admin/admins?limit=2000'), { headers }).then(r => r.ok ? r.json() : []),
  apiFetch(apiUrl('/api/admin/payments?limit=2000'), { headers }).then(r => r.ok ? r.json() : []),
  apiFetch(apiUrl('/api/admin/stats'), { headers }).then(r => r.ok ? r.json() : {}),
  apiFetch(apiUrl('/api/admin/students?limit=2000'), { headers }).then(r => r.ok ? r.json() : []),
  apiFetch(apiUrl('/api/admin/courses?limit=2000'), { headers }).then(r => r.ok ? r.json() : []),
  apiFetch(apiUrl('/api/admin/settings'), { headers }).then(r => r.ok ? r.json() : {}),
  apiFetch(apiUrl('/api/admin/assessments'), { headers }).then(r => r.ok ? r.json() : { data: [] }),
]);

          if (gradesRes?.data) setGrades(gradesRes.data as any); else if (Array.isArray(gradesRes)) setGrades(gradesRes as any);
          if (adminsRes?.data || Array.isArray(adminsRes)) { const adminsArr = adminsRes?.data || adminsRes;
            // map backend admin rows to UI shape (status string)
            const mapped = (adminsArr as any[]).map(a => ({
              id: a.id,
              username: a.username,
              email: a.email,
              phone: a.phone || a.phone_number,
              role: a.role,
              status: a.status || (a.is_approved ? 'approved' : 'denied'),
              createdAt: a.created_at,
            }));
            setAdminAccounts(mapped as any);
          }
          if (paymentsRes?.data || Array.isArray(paymentsRes)) { const paymentsArr = paymentsRes?.data || paymentsRes;
            setPaymentsState(paymentsArr as any);
          }
         if (coursesRes?.data) {
  setCourses(coursesRes.data.map((c: any) => ({
    id: String(c.id),
    title: c.title,
    semester: c.semester,
    enrolled: c.enrolled || 0,
    status: c.status,
  })));
}
if (studentsRes?.data) {
  const mapped = studentsRes.data.map((s: any) => ({
    id: String(s.id),
    name: s.username || s.email,
    email: s.email,
    semester: 'Sem 1',
    status: 'Active',
    gpa: '0.0',
    indexNumber: s.index_number || '',
    enrolledCourses: s.enrolled_courses || [],
  }));
  setStudents(mapped);
}
          if (statsRes) {
            setStats(statsRes);
            setPendingGradeCount(Number((statsRes.pendingGrades || statsRes.pendingGrades) ?? 0));
            const messages = [];
            if (statsRes.pendingAdmins > 0) messages.push(`${statsRes.pendingAdmins} pending admin approval${statsRes.pendingAdmins > 1 ? 's' : ''}`);
            if (statsRes.pendingGrades > 0) messages.push(`${statsRes.pendingGrades} pending grade approval${statsRes.pendingGrades > 1 ? 's' : ''}`);
            if (statsRes.pendingAdmissions > 0) messages.push(`${statsRes.pendingAdmissions} pending admission${statsRes.pendingAdmissions > 1 ? 's' : ''}`);
            if (statsRes.pendingPayments > 0) messages.push(`${statsRes.pendingPayments} pending payment${statsRes.pendingPayments > 1 ? 's' : ''}`);
            if (!sessionStorage.getItem('ami_welcomed')) {
              sessionStorage.setItem('ami_welcomed', '1');
              if (messages.length > 0) {
                setTimeout(() => toast("Welcome back! You have: " + messages.join(", ") + "."), 500);
              } else {
                setTimeout(() => toast.success('Welcome back! Everything is up to date.'), 500);
              }
            }
          }
          setExamWindowMain({ start: settingsRes?.examWindowStart || null, end: settingsRes?.examWindowEnd || null });
          if (settingsRes?.name) {
  setSettings({ name: settingsRes.name, contactNumber: settingsRes.contact_number, email: settingsRes.email });
}
          if (assessmentsRes?.data) setAssessments(assessmentsRes.data);
      try {
        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
        const examsRes = await apiFetch(apiUrl('/api/admin/exams'), { headers: { Authorization: 'Bearer ' + s?.token } }).then(r => r.ok ? r.json() : { data: [] });
        if (examsRes?.data) setExams(examsRes.data);
        const resultsRes = await apiFetch(apiUrl('/api/admin/exam-results'), { headers: { Authorization: 'Bearer ' + s?.token } }).then(r => r.ok ? r.json() : { data: [] });
        if (resultsRes?.data) setExamResults(resultsRes.data);
        const scheduleRes = await apiFetch(apiUrl('/api/admin/schedule'), { headers: { Authorization: 'Bearer ' + s?.token } }).then(r => r.ok ? r.json() : { data: [] });
        if (scheduleRes?.data) setSchedules(scheduleRes.data);
      } catch(e) { console.error('Exams fetch error:', e); }
        } catch (e) {
          console.error(e);
        } finally {
          setDataLoading(false);
        }
      })();
      return;
    }


  }, [isLoggedIn]);

  useEffect(() => {
    if (!currentAdmin?.email || adminAccounts.length === 0) return;
    const matched = adminAccounts.find((account) => account.email === currentAdmin.email);
    if (!matched) return;
    const merged = { ...currentAdmin, ...matched };
    if (JSON.stringify(merged) !== JSON.stringify(currentAdmin)) {
      setCurrentAdmin(merged);
      localStorage.setItem("ami_admin_session", JSON.stringify(merged));
    }
  }, [adminAccounts, currentAdmin]);

  useEffect(() => {
    if (currentAdmin?.role !== "super" && activeTab === "overview") {
      setActiveTab("assigned-courses");
    }
  }, [currentAdmin, activeTab]);


  const isSuperAdmin = currentAdmin?.role === "super";

  useEffect(() => {
    const session = localStorage.getItem("ami_admin_session");
    if (session) {
      try {
        const s = JSON.parse(session);
        const token = s?.token;
        if (token) {
          const payload = JSON.parse(atob(token.split('.')[1]));
          if (payload.exp && payload.exp * 1000 < Date.now()) {
            localStorage.removeItem('ami_admin_session');
          } else {
            setIsLoggedIn(true);
          }
        }
      } catch {
        localStorage.removeItem('ami_admin_session');
      }
    }
    checkLockout();
  }, []);

  useEffect(() => {
    if (!useBackend) {

    }
    setPendingGradeCount(grades.filter((g) => g.status === "pending").length);
  }, [grades]);

  useEffect(() => {
    if (mfaTimer <= 0) return;
    const interval = setInterval(() => {
      setMfaTimer((t) => {
        if (t <= 1) {
          clearInterval(interval);
          if (mfaStep === "verify") {
            toast.error("MFA code expired. Please request a new one.");
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [mfaTimer, mfaStep]);

  useEffect(() => {
    if (!isLoggedIn) return;

    const loadApplications = async () => {
      try {
        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
        const token = s?.token;
        const headers = { 'Content-Type': 'application/json', ...(token ? { 'Authorization': 'Bearer ' + token } : {}) };
       const res = await apiFetch(apiUrl(`/api/admin/applications?page=${appsPage}&limit=${appsLimit}`), { headers });
        const json = await res.json();
        const fromBackend = (json.data ?? []).map((r) => ({
          id: 'APP-' + String(r.id).padStart(4, '0'),
          fullName: r.full_name,
          email: r.email,
          phone: r.phone,
          semester: r.semester ?? '',
          arabicLevel: r.arabic_level ?? '',
          status: r.status ?? 'Pending',
          date: (r.created_at ?? '').split('T')[0],
          motivation: r.motivation ?? '',
          country: r.country ?? '',
          gender: r.gender ?? '',
          regNumber: r.reg_number ?? '',
          whatsapp: r.whatsapp ?? '',
          languages: r.languages ?? '',
        }));
        setApplications(fromBackend);
        setAppsTotal(json.meta?.total ?? fromBackend.length);
      } catch (e) {
        console.error(e);
        setApplications(localApps);
      }
    };

    loadApplications();
    const interval = setInterval(loadApplications, 30000);
    return () => clearInterval(interval);
  }, [isLoggedIn, appsPage, appsLimit]);

  useEffect(() => {
    if (!isLoggedIn) return;

    const loadExams = async () => {
      try {
        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
        const token = s?.token;
        const headers = { 'Content-Type': 'application/json', ...(token ? { 'Authorization': 'Bearer ' + token } : {}) };
        const res = await apiFetch(apiUrl('/api/admin/exams'), { headers });
        const json = await res.json();
        if (json?.data) setExams(json.data);
      } catch (e) {
        console.error('Exams fetch error:', e);
      }
    };

    loadExams();
    const examsInterval = setInterval(loadExams, 60000);
    return () => clearInterval(examsInterval);
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;

    const loadAssessments = async () => {
      try {
        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
        const token = s?.token;
        const headers = { 'Content-Type': 'application/json', ...(token ? { 'Authorization': 'Bearer ' + token } : {}) };
        const res = await apiFetch(apiUrl('/api/admin/assessments'), { headers });
        const json = await res.json();
        if (json?.data) setAssessments(json.data);
      } catch (e) {
        console.error('Assessments fetch error:', e);
      }
    };

    loadAssessments();
    const assessmentsInterval = setInterval(loadAssessments, 60000);
    return () => clearInterval(assessmentsInterval);
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;

    const loadExamResults = async () => {
      try {
        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
        const token = s?.token;
        const headers = { 'Content-Type': 'application/json', ...(token ? { 'Authorization': 'Bearer ' + token } : {}) };
        const res = await apiFetch(apiUrl('/api/admin/exam-results'), { headers });
        const json = await res.json();
        if (json?.data) setExamResults(json.data);
      } catch (e) {
        console.error('Exam results fetch error:', e);
      }
    };

    loadExamResults();
    const examResultsInterval = setInterval(loadExamResults, 60000);
    return () => clearInterval(examResultsInterval);
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;

    const loadSchedules = async () => {
      try {
        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
        const token = s?.token;
        const headers = { 'Content-Type': 'application/json', ...(token ? { 'Authorization': 'Bearer ' + token } : {}) };
        const res = await apiFetch(apiUrl('/api/admin/schedule'), { headers });
        const json = await res.json();
        if (json?.data) setSchedules(json.data);
      } catch (e) {
        console.error('Schedule fetch error:', e);
      }
    };

    loadSchedules();
    const scheduleInterval = setInterval(loadSchedules, 60000);
    return () => clearInterval(scheduleInterval);
  }, [isLoggedIn]);

  const checkLockout = () => {
    const lockData = JSON.parse(localStorage.getItem("ami_admin_lockout") || "{}");
    const today = new Date().toDateString();
    if (lockData.date === today && lockData.locked) {
      setIsLocked(true);
      setLockMessage("Account is locked due to too many failed attempts. Try again tomorrow.");
    }
  };

  const recordFailedAttempt = () => {
    const today = new Date().toDateString();
    const lockData = JSON.parse(localStorage.getItem("ami_admin_lockout") || "{}");
    if (lockData.date !== today) {
      lockData.date = today;
      lockData.attempts = 0;
      lockData.locked = false;
    }
    lockData.attempts = (lockData.attempts || 0) + 1;
    if (lockData.attempts >= 2) {
      lockData.locked = true;
      setIsLocked(true);
      setLockMessage("Account locked due to too many failed attempts. Try again tomorrow.");
    }
    localStorage.setItem("ami_admin_lockout", JSON.stringify(lockData));
  };



  // Backend action helpers
  const getAuthHeader = async () => {
    const csrfToken = await getCsrfToken();
    try {
      const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
      const token = s?.token;
      const base: Record<string, string> = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken };
      return token ? { ...base, Authorization: 'Bearer ' + token } : base;
    } catch { return { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken }; }
  };

  const approveGradeBackend = async (gradeId: any) => {
    try {
      const headers = await getAuthHeader();
      const res = await apiFetch(apiUrl('/api/admin/grades/approve/' + gradeId), { method: 'PUT', headers });
      if (!res.ok) throw new Error('Failed');
      const updated = await res.json();
      setGrades((g) => g.map(x => String(x.id) === String(updated.id) ? updated : x));
      toast.success('Grade approved');
    } catch (e) { toast.error('Could not approve grade'); }
  };

  const deleteGradeBackend = async (gradeId: any) => {
    try {
      const headers = await getAuthHeader();
      const res = await apiFetch(apiUrl('/api/admin/grades/' + gradeId), { method: 'DELETE', headers });
      if (!res.ok) throw new Error('Failed');
      setGrades((g) => g.filter(x => x.id !== gradeId));
      toast.success('Grade deleted');
    } catch (e) { toast.error('Could not delete grade'); }
  };
 const saveSettings = async () => {
  setSettingsSaving(true);
  try {
    const res = await apiFetch(apiUrl('/api/admin/settings'), { method: 'PUT', headers: await getAuthHeader(), body: JSON.stringify(settings) });
    if (res.ok) toast.success('Settings saved successfully');
    else toast.error('Failed to save settings');
  } catch { toast.error('Failed to save settings'); }
  setSettingsSaving(false);
};

const exportData = async (type: string) => {
  try {
    const sess = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
    const token = sess?.token;
    const res = await apiFetch(apiUrl(`/api/admin/export?type=${type}`), { headers: token ? { Authorization: 'Bearer ' + token } : {} });
    if (!res.ok) { toast.error('Export failed'); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${type}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  } catch { toast.error('Export failed'); }
};
  const approveAdminBackend = async (userId: any) => {
    try {
      const headers = await getAuthHeader();
      const res = await apiFetch(apiUrl('/api/admin/admins/approve/' + userId), { method: 'PUT', headers });
      if (!res.ok) throw new Error('Failed');
      const updated = await res.json();
      // capture previous state for undo
      setAdminAccounts((a) => {
        const prev = a;
        const next = prev.map(x => String(x.id) === String(updated.id) ? updated : x);
        const prevItem = prev.find(x => String(x.id) === String(updated.id));
        addUndoItem(`Revert approval for ${updated.username || updated.email}`, async () => {
          try {
            await updateAdminBackend(updated.id, undefined, 'pending');
          } catch (e) {
            setAdminAccounts((cur) => cur.map(x => String(x.id) === String(updated.id) ? (prevItem || { ...updated, status: 'pending' }) : x));
          }
        });
        toast.success('Admin approved — undo available for 5 seconds');
        return next;
      });
    } catch (e) { toast.error('Could not approve admin'); }
  };

  const deleteAdminBackend = async (userId: any) => {
    try {
      const headers = await getAuthHeader();
      const res = await apiFetch(apiUrl('/api/admin/admins/' + userId), { method: 'DELETE', headers });
      if (!res.ok) throw new Error('Failed');
      const result = await res.json();
      let deleted: any | null = null;
      setAdminAccounts((a) => {
        const found = a.find(x => x.id === userId) || null;
        deleted = found;
        return a.filter(x => x.id !== userId);
      });
      // add undo entry to restore admin locally
      addUndoItem(`Restore admin ${deleted?.username || deleted?.email}`, async () => {
        try {
          const headers2 = await getAuthHeader();
          const res2 = await apiFetch(apiUrl('/api/admin/admins/restore'), { method: 'POST', headers: headers2, body: JSON.stringify({ restoreToken: result.restoreToken }) });
          if (!res2.ok) { const e2 = await res2.json(); throw new Error(e2.message || 'Restore failed'); }
          const restored = await res2.json();
          setAdminAccounts((a) => [restored, ...a]);
          toast.success('Admin restored');
        } catch (e: any) { toast.error(e.message || 'Could not restore admin'); }
      });
      toast.success('Admin deleted — undo available for 5 seconds');
    } catch (e) { toast.error('Could not delete admin'); }
  };

  const denyAdminBackend = async (userId: any) => {
    try {
      const headers = await getAuthHeader();
      const res = await apiFetch(apiUrl('/api/admin/admins/deny/' + userId), { method: 'PUT', headers });
      if (!res.ok) throw new Error('Failed');
      const updated = await res.json();
      const prevItem = adminAccounts.find(x => String(x.id) === String(updated.id));
      setAdminAccounts((a) => a.map(x => String(x.id) === String(updated.id) ? { ...x, status: updated.status } : x));
      addUndoItem(`Revert denial for ${updated.username || updated.email}`, async () => {
        try {
          await updateAdminBackend(updated.id, undefined, 'pending');
        } catch (e) {
          setAdminAccounts((cur) => cur.map(x => String(x.id) === String(updated.id) ? (prevItem || { ...updated, status: 'pending' }) : x));
        }
      });
      toast.success('Admin denied — undo available for 5 seconds');
    } catch (e) { toast.error('Could not deny admin'); }
  };

  const updateAdminBackend = async (userId: any, role?: string, admin_status?: string, assignedCourses?: string[]) => {
    // If only assigning courses, use dedicated endpoint
    if (assignedCourses !== undefined && !role && !admin_status) {
      const session = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
      const token = session?.token;
      const csrfToken = await getCsrfToken();
      const res = await apiFetch(apiUrl(`/api/admin/admins/${userId}/assign-courses`), {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
          'x-csrf-token': csrfToken,
        },
        body: JSON.stringify({ assignedCourses }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.message || 'Failed'); }
      const updated = await res.json();
      setAdminAccounts((a) => a.map(x => String(x.id) === String(updated.id) ? { ...x, assignedCourses: updated.assigned_courses || assignedCourses } : x));
      return;
    }
    try {
      const headers = await getAuthHeader();
      const res = await apiFetch(apiUrl('/api/admin/admins/' + userId), {
        method: 'PUT',
        headers,
        body: JSON.stringify({ role, admin_status, assignedCourses, assigned_courses: assignedCourses }),
      });
      if (!res.ok) throw new Error('Failed');
      const updated = await res.json();
      setAdminAccounts((a) => a.map(x => String(x.id) === String(updated.id) ? { ...x, status: updated.status, role: updated.role, assignedCourses: normalizeAssignedCourses(updated.assignedCourses || updated.assigned_courses || updated.courses || assignedCourses) } : x));
      if (currentAdmin?.id === updated.id) {
        const mergedSession = { ...currentAdmin, status: updated.status, role: updated.role, assignedCourses: normalizeAssignedCourses(updated.assignedCourses || updated.assigned_courses || updated.courses || assignedCourses) };
        setCurrentAdmin(mergedSession);
        localStorage.setItem("ami_admin_session", JSON.stringify(mergedSession));
      }
      toast.success('Admin updated');
      return updated;
    } catch (e) { toast.error('Could not update admin'); throw e; }
  };


  const handleLogout = () => {
    localStorage.removeItem("ami_admin_session");
    sessionStorage.removeItem('ami_admin_active');
    sessionStorage.removeItem('ami_welcomed');
    toast.success("You've been logged out. See you soon!");
    setTimeout(() => setIsLoggedIn(false), 800);
  };

  // Session timeout — 2 mins inactivity for admin
  useSessionTimeout({
    timeoutMinutes: 2,
    isActive: isLoggedIn,
    onTimeout: () => {
      localStorage.removeItem("ami_admin_session");
      sessionStorage.removeItem('ami_welcomed');
      setIsLoggedIn(false);
      toast.warning("You were logged out due to inactivity.");
    },
  });

  const handleAddStudent = async () => {
    if (!newStudent.name || !newStudent.email) return;
    try {
      const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
      const token = s?.token;
      const csrfToken = await getCsrfToken();
      const headers: any = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'x-csrf-token': csrfToken };
      const res = await apiFetch(apiUrl('/api/admin/students'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ username: newStudent.name, email: newStudent.email, semester: newStudent.semester }),
      });
      if (!res.ok) {
        const err = await res.json();
        toast.error(err.message || 'Failed to add student');
        return;
      }
      const created = await res.json();
      setStudents([...students, {
        id: String(created.id),
        name: created.username,
        email: created.email,
        semester: created.semester || newStudent.semester,
        status: "Active",
        gpa: "0.0",
        indexNumber: created.index_number,
        enrolledCourses: [],
      }]);
      setNewStudent({ name: "", email: "", semester: "Sem 1" });
      setShowAddStudent(false);
      setCreatedStudentInfo({ name: created.username, indexNumber: created.index_number });
    } catch (e: any) {
      toast.error(e.message || 'Failed to add student');
    }
  };

  const handleDeleteStudent = async (id: string) => {
    const deleted = students.find(s => s.id === id) || null;
    try {
      const headers = await getAuthHeader();
      const res = await apiFetch(apiUrl('/api/admin/students/' + id), { method: 'DELETE', headers });
      if (!res.ok) { const e = await res.json(); throw new Error(e.message || 'Failed to delete student'); }
      const result = await res.json();
      setStudents(students.filter((s) => s.id !== id));
      addUndoItem(`Restore student ${deleted?.name || deleted?.email}`, async () => {
        try {
          const headers2 = await getAuthHeader();
          const res2 = await apiFetch(apiUrl('/api/admin/students/restore'), { method: 'POST', headers: headers2, body: JSON.stringify({ restoreToken: result.restoreToken }) });
          if (!res2.ok) { const e2 = await res2.json(); throw new Error(e2.message || 'Restore failed'); }
          const restored = await res2.json();
          setStudents((s) => [{ id: String(restored.id), name: restored.username, email: restored.email, semester: restored.semester || 'Sem 1', status: 'Active', gpa: '0.0', indexNumber: restored.index_number, enrolledCourses: [] }, ...s]);
          toast.success('Student restored');
        } catch (e: any) { toast.error(e.message || 'Could not restore student'); }
      });
      toast.success("Student removed — undo available for 5 seconds");
    } catch (e: any) { toast.error(e.message || 'Could not delete student'); }
  };

  const handleAddGrade = async () => {
    if (!newGrade.student || !newGrade.course || !newGrade.midterm || !newGrade.final) return;

    // Validate index number format
    if (/[a-zA-Z\s]{3,}/.test(newGrade.student) && !/\d/.test(newGrade.student)) {
      toast.error("Invalid input", { description: "Please enter the student's index number, not their name." });
      return;
    }

    const midterm = Number(newGrade.midterm);
    const final_ = Number(newGrade.final);
    const grade = calcGrade(midterm, final_);
    const csrfToken = await getCsrfToken();
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}`, 'x-csrf-token': csrfToken };

    try {
      // Look up student by index number
      const studentRes = await apiFetch(apiUrl('/api/admin/students?limit=2000'), { headers });
      const studentData = await studentRes.json();
      const studentList = studentData.data || studentData;
      const student = studentList.find((s: any) => s.index_number === newGrade.student.trim());

      if (!student) {
        toast.error("Student not found", { description: `No student found with index number ${newGrade.student}` });
        return;
      }

      const res = await apiFetch(apiUrl('/api/admin/grades?limit=2000'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          student_id: student.id,
          course: newGrade.course,
          midterm,
          final: final_,
          grade,
          entered_by: currentAdmin?.id,
        })
      });

      if (!res.ok) {
        const err = await res.json();
        toast.error("Failed to save grade", { description: err.message });
        return;
      }

      const saved = await res.json();
      setGrades(prev => [...prev, { ...saved, student: newGrade.student }]);
      setNewGrade({ student: "", course: "", midterm: "", final: "" });
      setShowAddGrade(false);
      toast.success(`Grade submitted for ${newGrade.student} — ${grade}`);
    } catch(e) {
      toast.error("Error saving grade");
    }
  };

  const handleUpdateGrade = async (gradeId: string) => {
    const midterm = Number(editGradeData.midterm);
    const final_ = Number(editGradeData.final);
    const grade = calcGrade(midterm, final_);
    const gradeRow = grades.find((x) => x.id === gradeId);
    if (!gradeRow) {
      toast.error("Could not find that grade — please refresh and try again.");
      return;
    }

    try {
      const csrfToken = await getCsrfToken();
      const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}`, 'x-csrf-token': csrfToken };
      const res = await apiFetch(apiUrl('/api/admin/grades/' + gradeRow.id), {
        method: 'PUT',
        headers,
        body: JSON.stringify({ midterm, final: final_, grade }),
      });
      if (!res.ok) {
        const err = await res.json();
        toast.error("Failed to update grade", { description: err.message });
        return;
      }
      const updatedRow = await res.json();
      setGrades((g) => g.map((x) => x.id === gradeId ? { ...x, ...updatedRow } : x));
      setEditingGrade(null);
      toast.success("Grade updated successfully!");
    } catch (e) {
      toast.error("Error updating grade");
    }
  };

  const handleApproveGrade = (gradeId: string) => {
    const updated = grades.map((grade) =>
      grade.id === gradeId ? {
        ...grade,
        status: "approved",
        approvedBy: currentAdmin?.username || "Unknown",
        approvedAt: new Date().toISOString(),
      } : grade
    );
    setGrades(updated);
    toast.success("Grade approved and released to the student portal.");
  };

  const handleAddCourse = async () => {
    if (!newCourse.title) return;
    try {
      const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
      const token = s?.token;
      const csrfToken = await getCsrfToken();
      const headers: any = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await apiFetch(apiUrl('/api/admin/courses'), { method: 'POST', headers, body: JSON.stringify({ title: newCourse.title, semester: newCourse.semester, status: 'Upcoming' }) });
      const created = await res.json();
      setCourses(prev => [...prev, { id: String(created.id), title: created.title, semester: created.semester, enrolled: created.enrolled || 0, status: created.status }]);
    } catch (e: any) { toast.error(e.message); }
    setNewCourse({ title: "", semester: "Sem 1" });
    setShowAddCourse(false);
    toast.success(`Course "${newCourse.title}" added!`);
  };

  const handleAdmissionAction = async (appId: string, action: "Accepted" | "Declined") => {
    const app = applications.find(a => a.id === appId);
    const dbId = appId.replace('APP-', '');
    const status = action === 'Accepted' ? 'Approved' : 'Denied';

    if (useBackend) {
      try {
        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
        const token = s?.token;
        const csrfToken = await getCsrfToken();
        const headers: any = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        // Update application status first
        const res = await apiFetch(apiUrl('/api/admin/applications/' + parseInt(dbId)), {
          method: 'PUT', headers,
          body: JSON.stringify({ status }),
        });
        if (!res.ok) { const e = await res.json(); throw new Error(e.message || 'Failed to update'); }
        const prevApp = applications.find(a => a.id === appId);
        setApplications(prev => prev.map(a => a.id === appId ? { ...a, status } : a));
        addUndoItem(`Revert ${action.toLowerCase()} for ${app?.fullName || appId}`, async () => {
          // revert locally
          setApplications((cur) => cur.map(x => x.id === appId ? (prevApp || x) : x));
          // attempt backend revert if possible
          try {
            const s2 = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
            const token2 = s2?.token;
            const csrfToken2 = await getCsrfToken();
            const headers2: any = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken2 };
            if (token2) headers2['Authorization'] = `Bearer ${token2}`;
            await apiFetch(apiUrl('/api/admin/applications/' + parseInt(dbId)), { method: 'PUT', headers: headers2, body: JSON.stringify({ status: prevApp?.status || 'Pending' }) });
          } catch (e) {
            // ignore backend revert errors
          }
        });
        toast.success(`Application ${appId} ${action.toLowerCase()}. Notification sent to ${app?.fullName}. Undo available for 5 minutes.`);

        // Payment is confirmed later via Paystack webhook once the student actually pays.
      } catch (e: any) { toast.error(e.message); }
      return;
    }

    // Local/offline mode: update app locally and mark enrolled when accepted
    const prevApp = applications.find((a) => a.id === appId);
    const updated = applications.map((a) => a.id === appId ? { ...a, status: action === 'Accepted' ? 'Enrolled' : action } : a);
    setApplications(updated);
    addUndoItem(`Revert ${action.toLowerCase()} for ${prevApp?.fullName || appId}`, () => {
      setApplications((cur) => cur.map(x => x.id === appId ? (prevApp || x) : x));
    });
    toast.success(`Application ${appId} ${action.toLowerCase()}. Undo available for 5 minutes.`);
  };



  const currentAssignedCourseIds = normalizeAssignedCourses(currentAdmin?.assignedCourses);

  const filteredStudents = students.filter((s) => {
    const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase()) || s.id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  // For sub-admins: only show students enrolled in their assigned courses
  const assignedTitles = currentAssignedCourseIds
    .map((id) => courses.find((c) => c.id === id)?.title)
    .filter(Boolean) as string[];
  const visibleStudents = isSuperAdmin
    ? filteredStudents
    : filteredStudents.filter((s: any) =>
        s.enrolledCourses?.some((c: string) => assignedTitles.includes(c) || currentAssignedCourseIds.includes(c))
      );
  const studentsTotalPages = Math.max(1, Math.ceil(visibleStudents.length / studentsLimit));
  const paginatedStudents = visibleStudents.slice((studentsPage - 1) * studentsLimit, studentsPage * studentsLimit);

  const pendingApps = applications.filter((a) => a.status === "Pending");
  const currentAssignedCourses = currentAssignedCourseIds.map((courseId) => {
    const found = courses.find((course) => course.id === courseId);
    return {
      id: courseId,
      title: found?.title || courseId,
      semester: found?.semester || "—",
      status: found?.status || "Assigned",
      enrolled: (found as any)?.enrolled ?? 0,
    };
  });
  const formatExamDateList = (value: unknown) => {
    const dates = normalizeExamDates(value);
    if (dates.length === 0) return "Not scheduled";
    return dates.map((date) => formatSemesterDate(date)).join(" · ");
  };
  const inputClass = "w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none";
  const glassInputClass = "w-full px-4 py-2.5 rounded-lg border border-white/20 bg-white/10 text-white text-sm placeholder:text-white/50 focus:ring-2 focus:ring-white/30 focus:border-white/40 outline-none backdrop-blur-sm";
  const getAssignedCourseTitles = (courseIds: string[]) => courseIds.map((courseId) => getCourseTitle(courseId, courses));

  useEffect(() => {
    if (!isSuperAdmin) return;
    setAssignmentAdminId((prev) => {
      if (prev && adminAccounts.some((admin) => admin.id === prev && admin.role !== "super")) return prev;
      const firstTarget = adminAccounts.find((admin) => admin.role !== "super");
      return firstTarget?.id || "";
    });
  }, [adminAccounts, isSuperAdmin]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    setAssignmentDrafts((prev) => {
      const next: Record<string, string[]> = { ...prev };
      adminAccounts.forEach((admin) => {
        if (admin.role === "super") return;
        if (!next[admin.id]) next[admin.id] = normalizeAssignedCourses(admin.assignedCourses);
      });
      return next;
    });
  }, [adminAccounts, isSuperAdmin]);

  const saveCourseAssignments = async (adminId: string, courseIds: string[]) => {
    const normalizedAssignedCourses = Array.from(new Set(courseIds));
    const targetAdmin = adminAccounts.find((admin) => admin.id === adminId);
    if (!targetAdmin) return;
    if (targetAdmin.role === "super") {
      toast.error("Super admins cannot be assigned courses.");
      return;
    }

    try {
      if (useBackend) {
        await updateAdminBackend(targetAdmin.id, targetAdmin.role || "sub", targetAdmin.status || "pending", normalizedAssignedCourses);
      } else {
        refreshAdminAccounts();
        if (currentAdmin?.email === targetAdmin.email) {
          const mergedSession = { ...currentAdmin, assignedCourses: normalizedAssignedCourses };
          localStorage.setItem("ami_admin_session", JSON.stringify(mergedSession));
          setCurrentAdmin(mergedSession);
        }
        toast.success("Course assignments saved locally");
      }
      setAssignmentDrafts((prev) => ({ ...prev, [targetAdmin.id]: normalizedAssignedCourses }));
    } catch {
      // updateAdminBackend already surfaces errors
    }
  };

  const addUndoItem = (label: string, revert: () => Promise<void> | void, ttl = 5 * 1000) => {
    const id = String(Date.now()) + Math.random().toString(36).slice(2, 7);
    const expiresAt = Date.now() + ttl;
    setUndoItems((s) => [{ id, label, expiresAt, revert }, ...s]);
    // auto-remove after ttl
    setTimeout(() => setUndoItems((s) => s.filter((it) => it.id !== id)), ttl);
  };

  useEffect(() => {
    const t = setInterval(() => setNowTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const executeUndo = async (id: string) => {
    const it = undoItems.find((u) => u.id === id);
    if (!it) return;
    try {
      await it.revert();
      setUndoItems((s) => s.filter((u) => u.id !== id));
      toast.success('Action reverted');
    } catch (e: any) {
      toast.error('Could not revert action');
    }
  };

  if (!isLoggedIn) {
    return <Navigate to="/admin/login" replace />;
  }

  return (
    <div className="min-h-screen bg-background flex">
      <aside className={`fixed inset-y-0 left-0 z-50 w-64 bg-card border-r border-border transform transition-transform lg:translate-x-0 lg:static flex flex-col ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="p-4 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-primary/10 border border-primary/20 shadow-lg backdrop-blur-md">
              <img src={logo} alt="Logo" className="h-8 w-auto" />
            </div>
            <div>
              <p className="font-heading text-sm font-bold text-primary">Admin Panel</p>
              <p className="text-xs text-muted-foreground">AMI Management</p>
            </div>
          </div>
        </div>
        <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
          {sidebarItems.filter(i => (!i.superOnly || isSuperAdmin) && (!i.subOnly || !isSuperAdmin) && (!i.requiresCourse || isSuperAdmin || currentAssignedCourseIds.length > 0)).map((item) => {
            const pendingAdminCount = adminAccounts.filter((a: any) => a.status === "pending").length;
            const pendingGradesCount = grades.filter((g: any) => currentAssignedCourseIds.includes(g.course) && g.status === "pending").length;
            const pendingAssessmentsCount = assessments.filter((a: any) => currentAssignedCourseIds.includes(a.course) && a.approval_status !== "approved").length;
            const mySemestersSet = new Set(currentAssignedCourses.map((c: any) => c.semester));
            const newAdmissionsCount = applications.filter((a: any) => a.status === "Pending" && mySemestersSet.has(a.semester)).length;
            const notificationCount = pendingGradesCount + pendingAssessmentsCount + newAdmissionsCount;
            const pendingExamsCount = isSuperAdmin ? exams.filter((e: any) => e.approval_status !== 'approved').length : 0;
            return (
            <button
              key={item.key}
              onClick={() => { setActiveTab(item.key); setSidebarOpen(false); }} style={{transition: "transform 0.15s, filter 0.15s"}} onMouseDown={e => e.currentTarget.style.transform="scale(0.95)"} onMouseUp={e => e.currentTarget.style.transform=""} onMouseLeave={e => e.currentTarget.style.transform=""}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all relative ${
                activeTab === item.key ? "bg-primary text-primary-foreground shadow-md" : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <item.icon size={18} />
              <span className="flex-1 text-left">{item.label}</span>
              {item.key === "admissions" && pendingApps.length > 0 && (
                <span className="bg-destructive text-destructive-foreground text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold flex-shrink-0">
                  {pendingApps.length}
                </span>
              )}
              {item.key === "admins" && pendingAdminCount > 0 && (
                <span className="bg-destructive text-destructive-foreground text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold flex-shrink-0">
                  {pendingAdminCount}
                </span>
              )}
              {item.key === "notifications" && notificationCount > 0 && (
                <span className="bg-destructive text-destructive-foreground text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold flex-shrink-0">
                  {notificationCount}
                </span>
              )}
              {item.key === "assessments" && pendingExamsCount > 0 && (
                <span className="bg-destructive text-destructive-foreground text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold flex-shrink-0">
                  {pendingExamsCount}
                </span>
              )}
            </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-border space-y-1 flex-shrink-0">
          <Link to="/" onClick={handleLogout} className="flex items-center gap-3 px-4 py-3 text-sm text-muted-foreground hover:bg-muted hover:text-primary rounded-lg transition-colors">
            <Home size={16} />Back to Website
          </Link>
          <button onClick={handleLogout} className="flex items-center gap-3 px-4 py-3 text-sm text-destructive hover:bg-destructive/10 rounded-lg transition-colors w-full">
            <LogOut size={16} />Logout
          </button>
        </div>
      </aside>
      {sidebarOpen && <div className="fixed inset-0 bg-foreground/20 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-card border-b border-border h-16 flex items-center px-4 sm:px-6 sticky top-0 z-30">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 mr-3 text-foreground hover:text-primary">
            <BarChart3 size={20} />
          </button>
          <h1 className="font-heading text-lg font-bold text-foreground capitalize">{activeTab.split("-").join(" ")}</h1>
        </header>
        <main className="flex-1 p-4 sm:p-6 overflow-auto">
          {dataLoading && (
            <div className="fixed top-0 left-0 right-0 z-50 h-0.5 bg-primary/20">
              <div className="h-full bg-primary animate-pulse w-full" />
            </div>
          )}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: "Total Students", value: String(stats?.totalStudents ?? students.length), icon: Users, color: "bg-primary/10 text-primary", onClick: () => setActiveTab('students') },
                  { label: "Active Courses", value: String(courses.length), icon: BookOpen, color: "bg-accent/10 text-accent", onClick: () => setActiveTab('courses') },
                  { label: "Pending Admissions", value: String(pendingApps.length), icon: FileText, color: "bg-destructive/10 text-destructive", onClick: () => setActiveTab('admissions') },
                  { label: "Total Payments (GHS)", value: String(stats?.approvedPaymentsSum ?? '0'), icon: CreditCard, color: "bg-primary/10 text-primary", onClick: () => setActiveTab('payments') },
                ].map((stat) => (
                  <div key={stat.label} className="bg-card rounded-xl border border-border p-5 cursor-pointer hover:shadow-md transition-all active:scale-95 active:brightness-90" onClick={stat.onClick}>
                    <div className="flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${stat.color}`}>
                        <stat.icon size={22} />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                        <p className="text-xs text-muted-foreground">{stat.label}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {/* Data Analytics Table */}
              <div className="bg-card rounded-xl border border-border p-6">
                <h3 className="font-heading text-lg font-semibold text-foreground mb-4">📊 Data Analytics Overview</h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Metric</th>
                        <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Current</th>
                        <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Previous</th>
                        <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Change</th>
                        <th className="text-left py-3 px-4 font-semibold text-muted-foreground">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { metric: "Total Enrollments", current: students.length, previous: Math.max(students.length - 2, 0), status: "up" },
                        { metric: "Active Courses", current: courses.filter(c => c.status === "Active").length, previous: Math.max(courses.filter(c => c.status === "Active").length - 1, 0), status: "up" },
                        { metric: "Pending Applications", current: pendingApps.length, previous: Math.max(pendingApps.length + 1, 1), status: pendingApps.length > 0 ? "warning" : "up" },
                        { metric: "Completed Payments", current: paymentsState.filter(p => p.status === "Completed").length, previous: Math.max(paymentsState.filter(p => p.status === "Completed").length - 1, 0), status: "up" },
                        { metric: "Failed Payments", current: paymentsState.filter(p => p.status === "Failed").length, previous: 2, status: paymentsState.filter(p => p.status === "Failed").length > 0 ? "down" : "up" },
                        { metric: "Average GPA", current: Number((students.reduce((a, s) => a + parseFloat(s.gpa), 0) / Math.max(students.length, 1)).toFixed(2)), previous: 3.5, status: "up" },
                        { metric: "Graduation Rate", current: 89, previous: 85, status: "up" },
                        { metric: "Student Retention", current: Math.round((students.filter(s => s.status === "Active").length / Math.max(students.length, 1)) * 100), previous: 75, status: "up" },
                      ].map((row) => {
                        const change = typeof row.current === "number" && typeof row.previous === "number"
                          ? ((row.current - row.previous) / Math.max(row.previous, 1) * 100).toFixed(1)
                          : "0";
                        const isPositive = Number(change) >= 0;
                        return (
                          <tr key={row.metric} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                            <td className="py-3 px-4 font-medium text-foreground">{row.metric}</td>
                            <td className="py-3 px-4 font-bold text-foreground">{typeof row.current === "number" && row.metric.includes("Rate") || row.metric.includes("Retention") ? `${row.current}%` : row.current}</td>
                            <td className="py-3 px-4 text-muted-foreground">{typeof row.previous === "number" && row.metric.includes("Rate") || row.metric.includes("Retention") ? `${row.previous}%` : row.previous}</td>
                            <td className={`py-3 px-4 font-semibold ${isPositive ? "text-primary" : "text-destructive"}`}>
                              {isPositive ? "↑" : "↓"} {Math.abs(Number(change))}%
                            </td>
                            <td className="py-3 px-4">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                                row.status === "up" ? "bg-primary/10 text-primary" : row.status === "warning" ? "bg-accent/10 text-accent" : "bg-destructive/10 text-destructive"
                              }`}>
                                {row.status === "up" ? "✓ Good" : row.status === "warning" ? "⚠ Attention" : "↓ Decline"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-card rounded-xl border border-border p-6">
                  <h3 className="font-heading text-lg font-semibold text-foreground mb-4">Recent Students</h3>
                  <div className="space-y-3">
                    {students.slice(0, 4).map((s) => (
                      <div key={s.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary text-sm font-bold">{s.name.charAt(0)}</div>
                          <div>
                            <p className="text-sm font-medium text-foreground">{s.name}</p>
                            <p className="text-xs text-muted-foreground">{s.semester}</p>
                          </div>
                        </div>
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${s.status === "Active" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{s.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-card rounded-xl border border-border p-6">
                  <h3 className="font-heading text-lg font-semibold text-foreground mb-4">Recent Payments</h3>
                  <div className="space-y-3">
                    {paymentsState.slice(0, 6).map((p) => (
                      <div key={p.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                        <div>
                          <p className="text-sm font-medium text-foreground">{p.student || p.user_name || p.user}</p>
                          <p className="text-xs text-muted-foreground">{p.method || p.payment_method || '—'} · {(p.created_at || p.date || '').split('T')[0]}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-foreground">{typeof p.amount === 'number' ? `GHS ${p.amount}` : p.amount}</p>
                          <span className={`text-xs font-medium ${p.status === "Completed" || p.status === 'approved' ? "text-primary" : p.status === "Pending" || p.status === 'pending' ? "text-accent" : "text-destructive"}`}>{p.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
          {activeTab === "admissions" && isSuperAdmin && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-foreground">Admission Applications</h2>
                <span className="text-sm text-muted-foreground">{appsTotal || applications.length} total · {pendingApps.length} pending</span>
              </div>
              {applications.length === 0 ? (
                <div className="bg-card rounded-xl border border-border p-12 text-center">
                  <FileText size={48} className="mx-auto text-muted-foreground/30 mb-4" />
                  <p className="text-muted-foreground">No applications received yet.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {applications.map((app) => (
                    <div key={app.id} className="bg-card rounded-xl border border-border p-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                            {app.fullName?.charAt(0) || "?"}
                          </div>
                          <div>
                            <p className="font-medium text-foreground">{app.fullName} {app.regNumber && <span className="text-xs font-bold text-primary ml-2">{app.regNumber}</span>}</p>
                            <p className="text-xs text-muted-foreground">{app.email} · {app.phone}</p>
                            <p className="text-xs text-muted-foreground">{app.semester} · {app.arabicLevel} · {app.date}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-xs font-semibold px-3 py-1 rounded-full ${
                            app.status === "Pending" ? "bg-accent/10 text-accent" :
                            app.status === "Approved" ? "bg-yellow-500/10 text-yellow-600" :
                            app.status === "Paid" ? "bg-green-500/10 text-green-600" :
                            app.status === "Enrolled" ? "bg-primary/10 text-primary" :
                            "bg-destructive/10 text-destructive"
                          }`}>{app.status === "Paid" ? "Paid" : app.status === "Approved" ? "Awaiting Payment" : app.status}</span>
                          <button onClick={() => setViewingApp(app)} className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-primary">
                            <Eye size={16} />
                          </button>
                          {app.status === "Pending" && isSuperAdmin && (
                            <>
                              <Button size="sm" variant="gold" className="gap-1" onClick={() => handleAdmissionAction(app.id, "Accepted")}>
                                <CheckCircle size={14} /> Accept
                              </Button>
                              <Button size="sm" variant="destructive" className="gap-1" onClick={() => handleAdmissionAction(app.id, "Declined")}>
                                <XCircle size={14} /> Decline
                              </Button>
                            </>
                          )}

                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {appsTotal > appsLimit && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    onClick={() => setAppsPage(p => Math.max(1, p - 1))}
                    disabled={appsPage === 1}
                    className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted"
                  >
                    Prev
                  </button>
                  {Array.from({ length: Math.ceil(appsTotal / appsLimit) }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => setAppsPage(p)}
                      className={`w-8 h-8 rounded-lg text-sm font-medium ${
                        p === appsPage
                          ? "bg-primary text-primary-foreground"
                          : "border border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    onClick={() => setAppsPage(p => Math.min(Math.ceil(appsTotal / appsLimit), p + 1))}
                    disabled={appsPage === Math.ceil(appsTotal / appsLimit)}
                    className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted"
                  >
                    Next
                  </button>
                </div>
              )}
              {viewingApp && (
                <div className="fixed inset-0 bg-foreground/30 z-50 flex items-center justify-center p-4" onClick={() => setViewingApp(null)}>
                  <div className="bg-card rounded-2xl border border-border p-6 max-w-lg w-full shadow-2xl max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-heading text-lg font-bold text-foreground">Application Details</h3>
                      <button onClick={() => setViewingApp(null)} className="p-1 hover:bg-muted rounded-lg"><X size={18} /></button>
                    </div>
                    <div className="space-y-3 text-sm">
                      {[
                        ["Full Name", viewingApp.fullName],
                        ["Email", viewingApp.email],
                        ["Phone", viewingApp.phone],
                        ["WhatsApp", viewingApp.whatsapp || "—"],
                        ["Country", viewingApp.country],
                        ["Gender", viewingApp.gender],
                        ["Languages", viewingApp.languages || "—"],
                        ["Semester", viewingApp.semester],
                        ["Arabic Level", viewingApp.arabicLevel],
                        ["Status", viewingApp.status],
                        ["Reg. Number", viewingApp.regNumber || "Not assigned"],
                        ["Date", viewingApp.date],
                        ["Motivation", viewingApp.motivation],
                      ].map(([label, value]) => (
                        <div key={label} className="flex justify-between border-b border-border pb-2">
                          <span className="text-muted-foreground">{label}</span>
                          <span className="text-foreground font-medium text-right max-w-[60%]">{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          {activeTab === "students" && (
            <div className="space-y-4">
              {!isSuperAdmin && currentAssignedCourseIds.length === 0 && (
                <div className="bg-accent/10 border border-accent/20 rounded-xl p-5 text-center">
                  <p className="text-sm font-semibold text-accent">You have not been assigned to any course yet.</p>
                  <p className="text-xs text-muted-foreground mt-1">You can only view students enrolled in your assigned courses.</p>
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-3 justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className={`${inputClass} pl-10`} placeholder="Search students..." />
                </div>
<div className="flex gap-2">
                  <Button variant="outline" onClick={() => exportData('students')} className="gap-2"><Download size={16} /> Download</Button>
                  {isSuperAdmin && <Button variant="gold" onClick={() => setShowAddStudent(true)} className="gap-2"><Plus size={16} /> Add Student</Button>}
                </div>
              </div>
              {editingStudent && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !editStudentSaving && setEditingStudent(null)}>
                  <div className="bg-card rounded-xl border border-border p-6 max-w-sm w-full space-y-4" onClick={(e) => e.stopPropagation()}>
                    <h3 className="font-heading font-semibold text-lg text-foreground">Edit Student</h3>
                    <div className="space-y-1">
                      <label className="text-sm font-medium text-foreground block">Full Name</label>
                      <input value={editingStudent.name} onChange={(e) => setEditingStudent({ ...editingStudent, name: e.target.value })} className={inputClass} placeholder="Full Name" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-medium text-foreground block">Semester</label>
                      <select value={editingStudent.semester} onChange={(e) => setEditingStudent({ ...editingStudent, semester: e.target.value })} className={inputClass}>
                        {["Sem 1", "Sem 2", "Sem 3", "Sem 4"].map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Button
                        className="w-full sm:w-auto"
                        disabled={editStudentSaving || !editingStudent.name.trim()}
                        onClick={async () => {
                          setEditStudentSaving(true);
                          try {
                            const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                            const token = s?.token;
                            const csrfToken = await getCsrfToken();
                            const headers: any = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken };
                            if (token) headers['Authorization'] = `Bearer ${token}`;
                            const res = await apiFetch(apiUrl('/api/admin/students/' + editingStudent.id), { method: 'PUT', headers, body: JSON.stringify({ username: editingStudent.name, semester: editingStudent.semester }) });
                            if (!res.ok) { const e = await res.json(); throw new Error(e.message || 'Failed to update student'); }
                            const updated = await res.json();
                            setStudents(prev => prev.map(x => x.id === editingStudent.id ? { ...x, name: updated.username, semester: updated.semester } : x));
                            toast.success('Student updated');
                            setEditingStudent(null);
                          } catch (e: any) { toast.error(e.message || 'Failed to update student'); }
                          finally { setEditStudentSaving(false); }
                        }}
                      >
                        {editStudentSaving ? 'Saving...' : 'Save'}
                      </Button>
                      <Button variant="outline" className="w-full sm:w-auto" disabled={editStudentSaving} onClick={() => setEditingStudent(null)}>Cancel</Button>
                    </div>
                  </div>
                </div>
              )}
              {createdStudentInfo && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setCreatedStudentInfo(null)}>
                  <div className="bg-card rounded-xl border border-border p-6 max-w-sm w-full space-y-4" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-2 text-primary">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                      <h3 className="font-heading font-semibold text-lg text-foreground">Student Added Successfully</h3>
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">Full Name</p>
                      <p className="font-medium text-foreground">{createdStudentInfo.name}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">Assigned Index Number</p>
                      <p className="font-heading font-bold text-xl text-primary">{createdStudentInfo.indexNumber}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">A welcome email with this index number and login instructions has been sent to the student.</p>
                    <Button onClick={() => setCreatedStudentInfo(null)} className="w-full">Got it</Button>
                  </div>
                </div>
              )}
              {showAddStudent && (
                <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                  <h3 className="font-heading font-semibold text-foreground">Add New Student</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input value={newStudent.name} onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })} className={inputClass} placeholder="Full Name" />
                    <input value={newStudent.email} onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })} className={inputClass} placeholder="Email" />
                    <select value={newStudent.semester} onChange={(e) => setNewStudent({ ...newStudent, semester: e.target.value })} className={inputClass}>
                      {["Sem 1", "Sem 2", "Sem 3", "Sem 4"].map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={handleAddStudent}>Save</Button>
                    <Button variant="outline" onClick={() => setShowAddStudent(false)}>Cancel</Button>
                  </div>
                </div>
              )}
              <div className="bg-card rounded-xl border border-border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/50">
                        <th className="text-left p-4 font-semibold text-foreground">ID</th>
                        <th className="text-left p-4 font-semibold text-foreground">Name</th>
                        <th className="text-left p-4 font-semibold text-foreground hidden sm:table-cell">Email</th>
                        <th className="text-left p-4 font-semibold text-foreground">Index Number</th>
                        <th className="text-center p-4 font-semibold text-foreground hidden sm:table-cell">Semester</th>
                        <th className="text-center p-4 font-semibold text-foreground">GPA</th>
                        <th className="text-center p-4 font-semibold text-foreground">Status</th>
                        <th className="text-center p-4 font-semibold text-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedStudents.map((s) => (
                        <tr key={s.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                          <td className="p-4 text-muted-foreground">{s.id}</td>
                          <td className="p-4 font-medium text-foreground">{s.name}</td>
                          <td className="p-4 text-muted-foreground hidden sm:table-cell">{s.email}</td>
                          <td className="p-4 text-muted-foreground">{s.indexNumber || '-'}</td>
                          <td className="p-4 text-center text-muted-foreground hidden sm:table-cell">{s.semester}</td>
                          <td className="p-4 text-center font-semibold text-foreground">{s.gpa}</td>
                          <td className="p-4 text-center">
                            <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${s.status === "Active" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{s.status}</span>
                          </td>
                          <td className="p-4 text-center">
                            <div className="flex items-center justify-center gap-1">
                              {isSuperAdmin && <button onClick={() => setEditingStudent({ id: s.id, name: s.name, semester: s.semester || 'Sem 1' })} className="p-1.5 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary"><Edit size={14} /></button>}
                              {isSuperAdmin && <button onClick={() => handleDeleteStudent(s.id)} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              {studentsTotalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    onClick={() => setStudentsPage(p => Math.max(1, p - 1))}
                    disabled={studentsPage === 1}
                    className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted"
                  >
                    Prev
                  </button>
                  {Array.from({ length: studentsTotalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => setStudentsPage(p)}
                      className={`w-8 h-8 rounded-lg text-sm font-medium ${
                        p === studentsPage
                          ? "bg-primary text-primary-foreground"
                          : "border border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    onClick={() => setStudentsPage(p => Math.min(studentsTotalPages, p + 1))}
                    disabled={studentsPage === studentsTotalPages}
                    className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
          {activeTab === "courses" && (
            <div className="space-y-4">
              <h2 className="font-heading text-lg font-bold text-foreground">Courses</h2>
              <div className="flex gap-2 flex-wrap">
                {["courses", "results", "schedule"].map(t => (
                  <button key={t} onClick={() => setCoursesInnerTab(t as any)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${coursesInnerTab === t ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-muted"}`}>
                    {t === "courses" ? "📚 Courses" : t === "results" ? "📊 Exam Results" : "🗓️ Schedule"}
                  </button>
                ))}
              </div>
              {coursesInnerTab === "courses" && (
              <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                {isSuperAdmin && courses.some(c => c.status !== 'Active') && (
                  <Button
                    variant="outline"
                    className="gap-2 w-full sm:w-auto"
                    onClick={async () => {
                      const toActivate = courses.filter(c => c.status !== 'Active');
                      if (!window.confirm(`Activate all ${toActivate.length} upcoming course(s)? Students will immediately be able to see and register for them.`)) return;
                      try {
                        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                        const token = s?.token;
                        const csrfToken = await getCsrfToken();
                        const headers: any = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken };
                        if (token) headers['Authorization'] = `Bearer ${token}`;
                        const results = await Promise.allSettled(
                          toActivate.map(c => apiFetch(apiUrl('/api/admin/courses/' + c.id), { method: 'PUT', headers, body: JSON.stringify({ status: 'Active' }) }))
                        );
                        const succeededIds = new Set(toActivate.filter((_, i) => results[i].status === 'fulfilled' && (results[i] as any).value.ok).map(c => c.id));
                        setCourses(prev => prev.map(x => succeededIds.has(x.id) ? { ...x, status: 'Active' } : x));
                        const failCount = toActivate.length - succeededIds.size;
                        if (failCount > 0) toast.error(`Activated ${succeededIds.size}, ${failCount} failed`);
                        else toast.success(`Activated ${succeededIds.size} course(s)`);
                      } catch (e: any) { toast.error(e.message || 'Failed to activate courses'); }
                    }}
                  >
                    Activate All Upcoming
                  </Button>
                )}
                {isSuperAdmin && <Button variant="gold" onClick={() => setShowAddCourse(true)} className="gap-2 w-full sm:w-auto"><Plus size={16} /> Add Course</Button>}
              </div>
              {showAddCourse && (
                <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                  <h3 className="font-heading font-semibold text-foreground">Add New Course</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input value={newCourse.title} onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })} className={inputClass} placeholder="Course Title" />
                    <select value={newCourse.semester} onChange={(e) => setNewCourse({ ...newCourse, semester: e.target.value })} className={inputClass}>
                      {["Sem 1", "Sem 2", "Sem 3", "Sem 4"].map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={handleAddCourse}>Save</Button>
                    <Button variant="outline" onClick={() => setShowAddCourse(false)}>Cancel</Button>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(() => {
                  const coursesTotalPages = Math.max(1, Math.ceil(courses.length / coursesLimit));
                  const paginatedCourses = courses.slice((coursesPage - 1) * coursesLimit, coursesPage * coursesLimit);
                  return paginatedCourses.map((c) => (
                  <div key={c.id} className="bg-card rounded-xl border border-border p-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-heading font-semibold text-foreground">{c.title}</h4>
                        <p className="text-sm text-muted-foreground mt-1">{c.semester} · {c.enrolled} enrolled</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${c.status === "Active" ? "bg-primary/10 text-primary" : "bg-accent/10 text-accent"}`}>{c.status}</span>
                        {isSuperAdmin && c.status !== "Active" && <button onClick={async () => {
                          try {
                            const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                            const token = s?.token;
                            const csrfToken = await getCsrfToken();
                            const headers: any = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken };
                            if (token) headers['Authorization'] = `Bearer ${token}`;
                            const res = await apiFetch(apiUrl('/api/admin/courses/' + c.id), { method: 'PUT', headers, body: JSON.stringify({ status: 'Active' }) });
                            if (!res.ok) { const err = await res.json(); throw new Error(err.message || 'Failed to activate course'); }
                            const updated = await res.json();
                            setCourses(prev => prev.map(x => x.id === c.id ? { ...x, status: updated.status } : x));
                            toast.success('Course activated');
                          } catch (e: any) { toast.error(e.message); }
                        }} className="text-xs font-medium px-2.5 py-1 rounded-full bg-primary/10 text-primary hover:bg-primary/20">Activate</button>}
                        {isSuperAdmin && <button onClick={async () => {
                          try {
                            const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                            const token = s?.token;
                            const csrfToken = await getCsrfToken();
                            const headers: any = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken };
                            if (token) headers['Authorization'] = `Bearer ${token}`;
                            const res = await apiFetch(apiUrl('/api/admin/courses/' + c.id), { method: 'DELETE', headers });
                            setCourses(prev => prev.filter(x => x.id !== c.id));
                            toast.success('Course deleted');
                          } catch (e: any) { toast.error(e.message); }
                        }} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>}
                      </div>
                    </div>
                  </div>
                  ));
                })()}
              </div>
              {(() => {
                const coursesTotalPages = Math.max(1, Math.ceil(courses.length / coursesLimit));
                if (coursesTotalPages <= 1) return null;
                return (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button onClick={() => setCoursesPage(p => Math.max(1, p - 1))} disabled={coursesPage === 1} className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted">Prev</button>
                    {Array.from({ length: coursesTotalPages }, (_, i) => i + 1).map((p) => (
                      <button key={p} onClick={() => setCoursesPage(p)} className={`w-8 h-8 rounded-lg text-sm font-medium ${p === coursesPage ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:bg-muted"}`}>{p}</button>
                    ))}
                    <button onClick={() => setCoursesPage(p => Math.min(coursesTotalPages, p + 1))} disabled={coursesPage === coursesTotalPages} className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted">Next</button>
                  </div>
                );
              })()}
            </div>
              )}

              {/* Exam Results inner tab for super admin */}
              {coursesInnerTab === "results" && (
                <div className="space-y-4">
                  {!selectedResultCourse ? (
                    <>
                      <p className="text-sm text-muted-foreground">Click a course to view student results.</p>
                      {(() => {
                        const allCourses = [...new Set(examResults.map((r: any) => r.course))];
                        if (allCourses.length === 0) return (
                          <div className="bg-card rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">No exam results yet.</div>
                        );
                        return (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {allCourses.map((course: any) => {
                              const data = examResults.filter((r: any) => r.course === course);
                              const avg = data.length > 0 ? Math.round(data.reduce((s: number, r: any) => s + Number(r.percentage), 0) / data.length) : 0;
                              return (
                                <div key={course} onClick={() => { setSelectedResultCourse(course); setCourseResults(data); }}
                                  className="bg-card rounded-xl border border-border p-5 cursor-pointer hover:border-primary transition-colors">
                                  <h3 className="font-heading text-base font-semibold">{course}</h3>
                                  <p className="text-sm text-muted-foreground mt-1">{data.length} submission{data.length !== 1 ? 's' : ''} · Avg: {avg}%</p>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </>
                  ) : (
                    <div className="space-y-4">
                      <button onClick={() => setSelectedResultCourse(null)} className="text-sm text-primary hover:underline">← Back</button>
                      <div className="bg-card rounded-xl border border-border overflow-x-auto">
                        <table className="w-full min-w-[560px] text-sm">
                          <thead>
                            <tr className="border-b border-border bg-muted/50">
                              <th className="text-left p-4 font-semibold">Student</th>
                              <th className="text-left p-4 font-semibold">Index</th>
                              <th className="text-center p-4 font-semibold">Score</th>
                              <th className="text-center p-4 font-semibold">%</th>
                              <th className="text-left p-4 font-semibold">IP</th>
                              <th className="text-left p-4 font-semibold">MAC</th>
                              <th className="text-left p-4 font-semibold">Submitted</th>
                            </tr>
                          </thead>
                          <tbody>
                            {courseResults.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">No results yet</td></tr>}
                            {courseResults.map((r: any) => (
                              <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                                <td className="p-4 font-medium">{r.student_name || '—'}</td>
                                <td className="p-4 text-muted-foreground">{r.index_number || '—'}</td>
                                <td className="p-4 text-center">{r.score}/{r.total}</td>
                                <td className="p-4 text-center">
                                  <span className={`text-xs font-bold px-2 py-1 rounded-full ${Number(r.percentage) >= 60 ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive'}`}>{r.percentage}%</span>
                                </td>
                                <td className="p-4 text-xs text-muted-foreground">{r.ip_address || '—'}</td>
                                <td className="p-4 text-xs text-muted-foreground">{r.mac_address || '—'}</td>
                                <td className="p-4 text-xs text-muted-foreground">{r.submitted_at ? new Date(r.submitted_at).toLocaleString() : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Schedule inner tab for super admin */}
              {coursesInnerTab === "timetable" && isSuperAdmin && (
                <div className="flex justify-end mb-2">
                  <Button variant="outline" onClick={() => {
                    const doc = new jsPDF();
                    doc.setFontSize(16); doc.setFont('helvetica', 'bold');
                    doc.text("Allahul Musta'an Institute", 105, 15, { align: 'center' });
                    doc.setFontSize(12); doc.text("Exam Timetable", 105, 23, { align: 'center' });
                    doc.line(10, 27, 200, 27);
                    let y = 36;
                    exams.filter((e: any) => e.approval_status === 'approved')
                      .sort((a: any, b: any) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
                      .forEach((e: any, i: number) => {
                        doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
                        doc.text(`${i+1}. ${e.course} - ${e.title}`, 10, y); y += 6;
                        doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
                        doc.text(`   Start: ${e.start_time ? new Date(e.start_time).toLocaleString() : '—'}`, 10, y); y += 5;
                        doc.text(`   End: ${e.end_time ? new Date(e.end_time).toLocaleString() : '—'}`, 10, y); y += 5;
                        doc.text(`   Duration: ${e.duration || '—'} mins | Questions: ${e.num_questions || '—'}`, 10, y); y += 5;
                        y += 3;
                        if (y > 270) { doc.addPage(); y = 20; }
                      });
                    doc.save('exam-timetable.pdf');
                  }} className="gap-2"><FileText size={14} /> Download Exam Timetable</Button>
                </div>
              )}

              {coursesInnerTab === "schedule" && (
                <div className="bg-card rounded-xl border border-border overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/50">
                        <th className="text-left p-4 font-semibold">Course</th>
                        <th className="text-left p-4 font-semibold">Day</th>
                        <th className="text-left p-4 font-semibold">Time</th>
                        <th className="text-left p-4 font-semibold">Venue</th>
                        <th className="text-left p-4 font-semibold">Platform</th>
                        <th className="text-left p-4 font-semibold">Teacher</th>
                      </tr>
                    </thead>
                    <tbody>
                      {schedules.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No schedules set yet</td></tr>}
                      {schedules.map((s: any) => (
                        <tr key={s.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                          <td className="p-4 font-medium">{getCourseTitle(s.course, courses)}</td>
                          <td className="p-4 text-muted-foreground">{s.day_of_week}</td>
                          <td className="p-4 text-muted-foreground">{s.start_time} — {s.end_time}</td>
                          <td className="p-4 text-muted-foreground">{s.venue}</td>
                          <td className="p-4 text-muted-foreground">{s.platform || '—'}</td>
                          <td className="p-4 text-muted-foreground">{s.teacher_name || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {activeTab === "assigned-courses" && (
            <div className="space-y-4">
              <h2 className="font-heading text-lg font-bold text-foreground">My Courses</h2>

              {/* Inner tabs */}
              <div className="flex gap-2 flex-wrap">
                {["courses", "results", "schedule"].map(t => (
                  <button key={t} onClick={() => setMyCourseInnerTab(t as any)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${myCourseInnerTab === t ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-muted"}`}>
                    {t === "courses" ? "📚 My Courses" : t === "results" ? "📊 Exam Results" : "🗓️ Schedule"}
                  </button>
                ))}
              </div>

              {/* My Courses inner tab */}
              {myCourseInnerTab === "courses" && (
                <div className="bg-card rounded-xl border border-border overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/50">
                        <th className="text-left p-4 font-semibold text-foreground">Course</th>
                        <th className="text-left p-4 font-semibold text-foreground">Semester</th>
                        <th className="text-left p-4 font-semibold text-foreground">Students</th>
                        <th className="text-left p-4 font-semibold text-foreground">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentAssignedCourses.length === 0 && (
                        <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">No courses assigned yet.</td></tr>
                      )}
                      {currentAssignedCourses.map((course: any) => {
                        const list = courseStudentsMap[course.id];
                        const isOpen = openMyCourseId === course.id;
                        return (
                          <React.Fragment key={course.id}>
                            <tr onClick={() => toggleMyCourse(course.id)} className="border-b border-border last:border-0 hover:bg-muted/30 cursor-pointer">
                              <td className="p-4 font-medium text-foreground">{course.title}</td>
                              <td className="p-4 text-muted-foreground">{course.semester}</td>
                              <td className="p-4 text-muted-foreground">{Array.isArray(list) ? list.length : (course.enrolled || 0)} enrolled {isOpen ? "▲" : "▼"}</td>
                              <td className="p-4">
                                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">{course.status}</span>
                              </td>
                            </tr>
                            {isOpen && (
                              <tr className="border-b border-border bg-muted/20">
                                <td colSpan={4} className="p-4">
                                  {list === "loading" || list === undefined ? (
                                    <p className="text-xs text-muted-foreground">Loading students...</p>
                                  ) : list === "error" ? (
                                    <p className="text-xs text-destructive">Could not load students. Tap the course to try again.</p>
                                  ) : list.length === 0 ? (
                                    <p className="text-xs text-muted-foreground">No students enrolled yet.</p>
                                  ) : (
                                    <ul className="space-y-1 max-h-72 overflow-y-auto pr-2">
                                      {list.map((st: any, i: number) => (
                                        <li key={st.id} className="text-sm text-foreground flex gap-2">
                                          <span className="text-muted-foreground w-8 flex-shrink-0">{i + 1}.</span>
                                          <span className="font-medium">{st.username || st.email}</span>
                                          <span className="text-muted-foreground">{st.index_number}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Exam Results inner tab */}
              {myCourseInnerTab === "results" && (
                <div className="space-y-4">
                  {!selectedResultCourse ? (
                    <>
                      <p className="text-sm text-muted-foreground">Click a course to view student results.</p>
                      {(() => {
                        const myCourses = [...new Set(examResults.map((r: any) => r.course))];
                        if (myCourses.length === 0) return (
                          <div className="bg-card rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
                            No exam results yet.
                          </div>
                        );
                        return (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {myCourses.map((course: any) => {
                              const data = examResults.filter((r: any) => r.course === course);
                              const avg = data.length > 0 ? Math.round(data.reduce((s: number, r: any) => s + Number(r.percentage), 0) / data.length) : 0;
                              return (
                                <div key={course} onClick={() => { setSelectedResultCourse(course); setCourseResults(data); }}
                                  className="bg-card rounded-xl border border-border p-5 cursor-pointer hover:border-primary transition-colors">
                                  <h3 className="font-heading text-base font-semibold">{course}</h3>
                                  <p className="text-sm text-muted-foreground mt-1">{data.length} submission{data.length !== 1 ? 's' : ''} · Avg: {avg}%</p>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </>
                  ) : (
                    <div className="space-y-4">
                      <button onClick={() => setSelectedResultCourse(null)} className="text-sm text-primary hover:underline">← Back</button>
                      <div className="bg-card rounded-xl border border-border overflow-x-auto">
                        <table className="w-full min-w-[560px] text-sm">
                          <thead>
                            <tr className="border-b border-border bg-muted/50">
                              <th className="text-left p-4 font-semibold">Student</th>
                              <th className="text-left p-4 font-semibold">Index No.</th>
                              <th className="text-center p-4 font-semibold">Score</th>
                              <th className="text-center p-4 font-semibold">%</th>
                              <th className="text-left p-4 font-semibold">IP</th>
                              <th className="text-left p-4 font-semibold">MAC</th>
                              <th className="text-left p-4 font-semibold">Submitted</th>
                            </tr>
                          </thead>
                          <tbody>
                            {courseResults.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">No results yet</td></tr>}
                            {courseResults.map((r: any) => (
                              <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                                <td className="p-4 font-medium">{r.student_name || '—'}</td>
                                <td className="p-4 text-muted-foreground">{r.index_number || '—'}</td>
                                <td className="p-4 text-center">{r.score}/{r.total}</td>
                                <td className="p-4 text-center">
                                  <span className={`text-xs font-bold px-2 py-1 rounded-full ${Number(r.percentage) >= 60 ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive'}`}>{r.percentage}%</span>
                                </td>
                                <td className="p-4 text-xs text-muted-foreground">{r.ip_address || '—'}</td>
                                <td className="p-4 text-xs text-muted-foreground">{r.mac_address || '—'}</td>
                                <td className="p-4 text-xs text-muted-foreground">{r.submitted_at ? new Date(r.submitted_at).toLocaleString() : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Schedule inner tab */}
              {myCourseInnerTab === "schedule" && (
                <div className="space-y-4">
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => {
                      const doc = new jsPDF();
                      doc.setFontSize(16); doc.setFont('helvetica', 'bold');
                      doc.text("Allahul Musta'an Institute", 105, 15, { align: 'center' });
                      doc.setFontSize(12); doc.text("Class Timetable", 105, 23, { align: 'center' });
                      doc.line(10, 27, 200, 27);
                      let y = 36;
                      ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].forEach(day => {
                        const cls = schedules.filter((s: any) => s.day_of_week === day && currentAssignedCourseIds.includes(s.course));
                        if (!cls.length) return;
                        doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
                        doc.text(day, 10, y); y += 5;
                        doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
                        cls.forEach((s: any) => {
                          doc.text(`  ${getCourseTitle(s.course, courses)} | ${s.start_time} - ${s.end_time} | ${s.venue}`, 10, y); y += 5;
                          if (s.meeting_link) { doc.text(`  Link: ${s.meeting_link}`, 10, y); y += 5; }
                        });
                        y += 3;
                      });
                      doc.save('class-timetable.pdf');
                    }} className="gap-2"><FileText size={14} /> Download</Button>
                    <Button variant="gold" onClick={() => setShowAddSchedule(true)} className="gap-2"><Plus size={16} /> Add Schedule</Button>
                  </div>
                  {showAddSchedule && (
                    <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                      <h3 className="font-heading font-semibold">Set Class Schedule</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <select value={newSchedule.course} onChange={e => setNewSchedule({...newSchedule, course: e.target.value})} className={inputClass}>
                          <option value="">Select Course</option>
                          {currentAssignedCourses.map((c: any) => <option key={c.id} value={c.id}>{c.title}</option>)}
                        </select>
                        <select value={newSchedule.day_of_week} onChange={e => setNewSchedule({...newSchedule, day_of_week: e.target.value})} className={inputClass}>
                          {['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d => <option key={d}>{d}</option>)}
                        </select>
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">Start Time</label>
                          <input type="time" value={newSchedule.start_time} onChange={e => setNewSchedule({...newSchedule, start_time: e.target.value})} className={inputClass} />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">End Time</label>
                          <input type="time" value={newSchedule.end_time} onChange={e => setNewSchedule({...newSchedule, end_time: e.target.value})} className={inputClass} />
                        </div>
                        <select value={newSchedule.venue} onChange={e => setNewSchedule({...newSchedule, venue: e.target.value})} className={inputClass}>
                          <option>Online</option><option>Physical</option><option>Hybrid</option>
                        </select>
                        <input value={newSchedule.platform} onChange={e => setNewSchedule({...newSchedule, platform: e.target.value})} className={inputClass} placeholder="Platform (Zoom, Meet...)" />
                        <input value={newSchedule.meeting_link} onChange={e => setNewSchedule({...newSchedule, meeting_link: e.target.value})} className={inputClass} placeholder="Meeting link (optional)" />
                        <input value={newSchedule.notes} onChange={e => setNewSchedule({...newSchedule, notes: e.target.value})} className={inputClass} placeholder="Notes (optional)" />
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={async () => {
                          try {
                            const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                            const csrfToken = await getCsrfToken();
                            const res = await apiFetch(apiUrl('/api/admin/schedule'), {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken },
                              body: JSON.stringify(newSchedule),
                            });
                            if (!res.ok) { const e = await res.json(); throw new Error(e.message); }
                            const data = await res.json();
                            setSchedules(prev => [...prev.filter((x: any) => !(x.course === data.course && x.day_of_week === data.day_of_week)), data]);
                            setShowAddSchedule(false);
                            setNewSchedule({ course: '', day_of_week: 'Monday', start_time: '', end_time: '', venue: 'Online', platform: '', meeting_link: '', notes: '' });
                            toast.success('Schedule saved!');
                          } catch(e: any) { toast.error(e.message); }
                        }}>Save</Button>
                        <Button variant="outline" onClick={() => setShowAddSchedule(false)}>Cancel</Button>
                      </div>
                    </div>
                  )}
                  <div className="bg-card rounded-xl border border-border overflow-x-auto">
                    <table className="w-full min-w-[560px] text-sm">
                      <thead>
                        <tr className="border-b border-border bg-muted/50">
                          <th className="text-left p-4 font-semibold">Course</th>
                          <th className="text-left p-4 font-semibold">Day</th>
                          <th className="text-left p-4 font-semibold">Time</th>
                          <th className="text-left p-4 font-semibold">Venue</th>
                          <th className="text-left p-4 font-semibold">Platform</th>
                          <th className="text-left p-4 font-semibold"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {schedules.filter((s: any) => currentAssignedCourseIds.includes(s.course)).length === 0 && (
                          <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No schedules set yet</td></tr>
                        )}
                        {schedules.filter((s: any) => currentAssignedCourseIds.includes(s.course)).map((s: any) => (
                          <tr key={s.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                            <td className="p-4 font-medium">{getCourseTitle(s.course, courses)}</td>
                            <td className="p-4 text-muted-foreground">{s.day_of_week}</td>
                            <td className="p-4 text-muted-foreground">{s.start_time} — {s.end_time}</td>
                            <td className="p-4 text-muted-foreground">{s.venue}</td>
                            <td className="p-4 text-muted-foreground">{s.platform || '—'}</td>
                            <td className="p-4">
                              <button onClick={async () => {
                                try {
                                  const sess = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                                  const csrfToken = await getCsrfToken();
                                  await apiFetch(apiUrl('/api/admin/schedule/' + s.id), { method: 'DELETE', credentials: 'include', headers: { Authorization: 'Bearer ' + sess?.token, 'x-csrf-token': csrfToken } });
                                  setSchedules(prev => prev.filter((x: any) => x.id !== s.id));
                                  toast.success('Removed');
                                } catch(e: any) { toast.error(e.message); }
                              }} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
          {activeTab === "grades" && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-heading text-lg font-bold text-foreground">Grades & Results</h2>
                  <p className="text-sm text-muted-foreground mt-1">{pendingGradeCount} grade{pendingGradeCount === 1 ? "" : "s"} pending approval.</p>
                </div>
                {(isSuperAdmin || currentAssignedCourseIds.length > 0) && (
                  <Button variant="gold" onClick={() => setShowAddGrade(true)} className="gap-2"><Plus size={16} /> Add Grade</Button>
                )}
              </div>
              {!isSuperAdmin && currentAssignedCourseIds.length === 0 && (
                <div className="bg-accent/10 border border-accent/20 rounded-xl p-5 text-center">
                  <p className="text-sm font-semibold text-accent">You have not been assigned to any course yet.</p>
                  <p className="text-xs text-muted-foreground mt-1">Contact the Super Admin to get a course assigned to you.</p>
                </div>
              )}
              {showAddGrade && (
                <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                  <h3 className="font-heading font-semibold text-foreground">Enter New Grade</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <select value={newGrade.student} onChange={(e) => setNewGrade({ ...newGrade, student: e.target.value })} className={inputClass}>
                      <option value="">{newGrade.course ? 'Select Enrolled Student' : 'Select a course first'}</option>
                      {students.filter((s: any) => !newGrade.course || (s.enrolledCourses || []).includes(newGrade.course)).map((s: any) => (
                        <option key={s.id} value={s.indexNumber}>{s.indexNumber} - {s.name}</option>
                      ))}
                    </select>
                    {(() => {
                      const selectedStudent = students.find((s: any) => s.indexNumber === newGrade.student);
                      const selectedStudentCourses: string[] | null = selectedStudent ? (selectedStudent.enrolledCourses || []) : null;
                      const courseOptions = isSuperAdmin ? courses : currentAssignedCourses;
                      const filteredCourseOptions = courseOptions.filter((c: any) => !selectedStudentCourses || selectedStudentCourses.includes(c.title));
                      return (
                        <select value={newGrade.course} onChange={(e) => setNewGrade({ ...newGrade, course: e.target.value })} className={inputClass}>
                          <option value="">{selectedStudentCourses ? 'Select Enrolled Course' : 'Select Course'}</option>
                          {filteredCourseOptions.map((c: any) => (
                            <option key={c.id} value={c.title}>{c.title}</option>
                          ))}
                        </select>
                      );
                    })()}
                    <input type="number" value={newGrade.midterm} onChange={(e) => setNewGrade({ ...newGrade, midterm: e.target.value })} className={inputClass} placeholder="Midterm" />
                    <input type="number" value={newGrade.final} onChange={(e) => setNewGrade({ ...newGrade, final: e.target.value })} className={inputClass} placeholder="Final" />
                  </div>
                  <p className="text-xs text-muted-foreground">Grades will be reviewed before being published to students.</p>
                  <div className="flex gap-2">
                    <Button onClick={handleAddGrade}>Save</Button>
                    <Button variant="outline" onClick={() => setShowAddGrade(false)}>Cancel</Button>
                  </div>
                </div>
              )}
              <div className="bg-card rounded-xl border border-border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/50">
                        <th className="text-left p-4 font-semibold text-foreground">Student</th>
                        <th className="text-left p-4 font-semibold text-foreground">Course</th>
                        <th className="text-center p-4 font-semibold text-foreground">Midterm</th>
                        <th className="text-center p-4 font-semibold text-foreground">Final</th>
                        <th className="text-center p-4 font-semibold text-foreground">Grade</th>
                        <th className="text-center p-4 font-semibold text-foreground">Status</th>
                        <th className="text-center p-4 font-semibold text-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const visibleGrades = isSuperAdmin ? grades : grades.filter((g: any) => currentAssignedCourseIds.includes(g.course));
                        const gradesTotalPages = Math.max(1, Math.ceil(visibleGrades.length / gradesLimit));
                        const paginatedGrades = visibleGrades.slice((gradesPage - 1) * gradesLimit, gradesPage * gradesLimit);
                        return paginatedGrades.map((g) => (
                        <tr key={g.id} className="border-b border-border last:border-0">
                          <td className="p-4 font-medium text-foreground">{g.student}</td>
                          <td className="p-4 text-muted-foreground">{g.course}</td>
                          <td className="p-4 text-center">
                            {editingGrade === g.id ? <input type="number" value={editGradeData.midterm} onChange={(e) => setEditGradeData({ ...editGradeData, midterm: e.target.value })} className="w-16 text-center border border-border rounded px-1 py-0.5 text-sm" /> : g.midterm}
                          </td>
                          <td className="p-4 text-center">
                            {editingGrade === g.id ? <input type="number" value={editGradeData.final} onChange={(e) => setEditGradeData({ ...editGradeData, final: e.target.value })} className="w-16 text-center border border-border rounded px-1 py-0.5 text-sm" /> : g.final}
                          </td>
                          <td className="p-4 text-center">
                            <span className="bg-primary/10 text-primary font-bold px-3 py-1 rounded-full text-xs">{g.grade}</span>
                          </td>
                          <td className="p-4 text-center">
                            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${g.status === "approved" ? "bg-primary/10 text-primary" : "bg-accent/10 text-accent"}`}>
                              {g.status}
                            </span>
                          </td>
                          <td className="p-4 text-center">
                            {editingGrade === g.id ? (
                              <div className="flex gap-1 justify-center">
                                <Button size="sm" onClick={() => handleUpdateGrade(g.id)}>Save</Button>
                                <Button size="sm" variant="outline" onClick={() => setEditingGrade(null)}>Cancel</Button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-2">
                                <button onClick={() => { setEditingGrade(g.id); setEditGradeData({ midterm: String(g.midterm), final: String(g.final) }); }} className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-primary"><Edit size={14} /></button>
                                {g.status === "pending" && isSuperAdmin ? (
                                  <Button size="sm" onClick={() => useBackend ? approveGradeBackend((g as any).id) : handleApproveGrade(g.id)}>Approve</Button>
                                ) : null}
                              </div>
                            )}
                          </td>
                        </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
              {(() => {
                const visibleGrades = isSuperAdmin ? grades : grades.filter((g: any) => currentAssignedCourseIds.includes(g.course));
                const gradesTotalPages = Math.max(1, Math.ceil(visibleGrades.length / gradesLimit));
                if (gradesTotalPages <= 1) return null;
                return (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      onClick={() => setGradesPage(p => Math.max(1, p - 1))}
                      disabled={gradesPage === 1}
                      className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted"
                    >
                      Prev
                    </button>
                    {Array.from({ length: gradesTotalPages }, (_, i) => i + 1).map((p) => (
                      <button
                        key={p}
                        onClick={() => setGradesPage(p)}
                        className={`w-8 h-8 rounded-lg text-sm font-medium ${
                          p === gradesPage
                            ? "bg-primary text-primary-foreground"
                            : "border border-border text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                    <button
                      onClick={() => setGradesPage(p => Math.min(gradesTotalPages, p + 1))}
                      disabled={gradesPage === gradesTotalPages}
                      className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted"
                    >
                      Next
                    </button>
                  </div>
                );
              })()}
            </div>
          )}
          {activeTab === "payments" && isSuperAdmin && (
            <div className="space-y-4">
              <h2 className="font-heading text-lg font-bold text-foreground">Payment Records</h2>
              <div className="bg-card rounded-xl border border-border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/50">
                        <th className="text-left p-4 font-semibold text-foreground">ID</th>
                        <th className="text-left p-4 font-semibold text-foreground">Student</th>
                        <th className="text-center p-4 font-semibold text-foreground">Amount</th>
                        <th className="text-center p-4 font-semibold text-foreground">Method</th>
                        <th className="text-center p-4 font-semibold text-foreground">Date</th>
                        <th className="text-center p-4 font-semibold text-foreground">Status</th>
                        <th className="text-center p-4 font-semibold text-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const paymentsTotalPages = Math.max(1, Math.ceil(paymentsState.length / paymentsLimit));
                        const paginatedPayments = paymentsState.slice((paymentsPage - 1) * paymentsLimit, paymentsPage * paymentsLimit);
                        return paginatedPayments.map((p) => (
                        <tr key={p.id} className="border-b border-border last:border-0">
                          <td className="p-4 text-muted-foreground">{p.id}</td>
                          <td className="p-4 font-medium text-foreground">{p.student || p.student_name || p.user_name || p.user || p.student_index_number || p.student_email || '-'}</td>
                          <td className="p-4 text-center font-semibold text-foreground">{typeof p.amount === 'number' ? `GHS ${p.amount}` : p.amount}</td>
                          <td className="p-4 text-center text-muted-foreground">{p.method || p.payment_method || '-'}</td>
                          <td className="p-4 text-center text-muted-foreground">{(p.created_at || p.date || '').split('T')[0]}</td>
                          <td className="p-4 text-center">
                            <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${p.status === "Completed" || p.status === 'approved' || p.status === 'paid' ? "bg-primary/10 text-primary" : p.status === "Pending" || p.status === 'pending' ? "bg-accent/10 text-accent" : "bg-destructive/10 text-destructive"}`}>{p.status}</span>
                          </td>
                          <td className="p-4 text-center">
                            <button onClick={async () => {
                              if (!window.confirm('Are you sure you want to delete this payment record? This cannot be undone.')) return;
                              try {
                                const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                                const token = s?.token;
                                const csrfToken = await getCsrfToken();
                                const headers: any = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken };
                                if (token) headers['Authorization'] = `Bearer ${token}`;
                                const res = await apiFetch(apiUrl('/api/admin/payments/' + p.id), { method: 'DELETE', headers });
                                if (!res.ok) { const e = await res.json(); throw new Error(e.message || 'Failed to delete payment'); }
                                setPaymentsState(prev => prev.filter((x: any) => x.id !== p.id));
                                toast.success('Payment record deleted');
                              } catch (e: any) { toast.error(e.message); }
                            }} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                          </td>
                        </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
              {(() => {
                const paymentsTotalPages = Math.max(1, Math.ceil(paymentsState.length / paymentsLimit));
                if (paymentsTotalPages <= 1) return null;
                return (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button onClick={() => setPaymentsPage(p => Math.max(1, p - 1))} disabled={paymentsPage === 1} className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted">Prev</button>
                    {Array.from({ length: paymentsTotalPages }, (_, i) => i + 1).map((p) => (
                      <button key={p} onClick={() => setPaymentsPage(p)} className={`w-8 h-8 rounded-lg text-sm font-medium ${p === paymentsPage ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:bg-muted"}`}>{p}</button>
                    ))}
                    <button onClick={() => setPaymentsPage(p => Math.min(paymentsTotalPages, p + 1))} disabled={paymentsPage === paymentsTotalPages} className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted">Next</button>
                  </div>
                );
              })()}
            </div>
          )}
          {activeTab === "staff" && isSuperAdmin && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-foreground">Staff Directory</h2>
                {isSuperAdmin && (
                  <Button variant="gold" onClick={() => setShowAddStaff(true)} className="gap-2"><Plus size={16} /> Add Staff</Button>
                )}
              </div>
              {showAddStaff && isSuperAdmin && (
                <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                  <h3 className="font-heading font-semibold text-foreground">Add Staff Member</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} className={inputClass} placeholder="Full Name" />
                    <input value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} className={inputClass} placeholder="Email" />
                    <input value={newStaff.contact} onChange={(e) => setNewStaff({ ...newStaff, contact: e.target.value })} className={inputClass} placeholder="Phone Number" />
                  </div>
                  <p className="text-xs text-muted-foreground">A temporary password will be generated automatically and emailed to them.</p>
                  <div className="flex gap-2">
                    <Button onClick={async () => {
                      if (!newStaff.name || !newStaff.email) return;
                      try {
                        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                        const token = s?.token;
                        const csrfToken = await getCsrfToken();
                        const headers: any = { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken };
                        if (token) headers['Authorization'] = `Bearer ${token}`;
                        const res = await apiFetch(apiUrl('/api/admin/staff'), {
                          method: 'POST',
                          headers,
                          body: JSON.stringify({ username: newStaff.name, email: newStaff.email, phone: newStaff.contact }),
                        });
                        if (!res.ok) { const e = await res.json(); throw new Error(e.message || 'Failed to add staff'); }
                        toast.success(`Staff "${newStaff.name}" added — temporary password emailed to them`);
                        setNewStaff({ name: '', course: '', contact: '', email: '', department: '' });
                        setShowAddStaff(false);
                      } catch (e: any) { toast.error(e.message); }
                    }}>Save</Button>
                    <Button variant="outline" onClick={() => setShowAddStaff(false)}>Cancel</Button>
                  </div>
                </div>
              )}
              <div className="bg-card rounded-xl border border-border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/50">
                        <th className="text-left p-4 font-semibold text-foreground">ID</th>
                        <th className="text-left p-4 font-semibold text-foreground">Name</th>
                        <th className="text-left p-4 font-semibold text-foreground">Email</th>
                        <th className="text-left p-4 font-semibold text-foreground">Phone</th>
                        <th className="text-left p-4 font-semibold text-foreground">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminAccounts.length === 0 && (
                        <tr><td colSpan={6} className="p-6 text-center text-muted-foreground text-sm">No staff found</td></tr>
                      )}
                      {adminAccounts.map((s) => (
                        <tr key={s.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                          <td className="p-4 text-muted-foreground text-xs">{s.id}</td>
                          <td className="p-4 font-medium text-foreground">{s.username}</td>
                          <td className="p-4 text-muted-foreground">{s.email || '—'}</td>
                          <td className="p-4 text-muted-foreground">{s.phone_number || '—'}</td>
                          <td className="p-4">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${s.status === 'approved' ? 'bg-green-100 text-green-700' : s.status === 'pending' ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}`}>
                              {s.status || 'pending'}
                            </span>
                          </td>
                          {isSuperAdmin && (
                            <td className="p-4 text-center">
                              <button onClick={async () => {
                                try {
                                  const tok = JSON.parse(localStorage.getItem('ami_admin_session') || '{}')?.token;
                                  const csrfToken = await getCsrfToken();
                                  await apiFetch(apiUrl('/api/admin/admins/' + s.id), { method: 'DELETE', credentials: 'include', headers: { Authorization: 'Bearer ' + tok, 'x-csrf-token': csrfToken } });
                                  setAdminAccounts(prev => prev.filter((x: any) => x.id !== s.id));
                                  toast.success('Staff removed');
                                } catch (e: any) { toast.error(e.message); }
                              }} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          {activeTab === "admins" && isSuperAdmin && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-foreground">Admin Approvals</h2>
                <span className="text-sm text-muted-foreground">{adminAccounts.filter((a:any)=>a.role!=="super").length} total · {adminAccounts.filter((a:any)=>a.status==="pending" && a.role!=="super").length} pending</span>
              </div>
              {adminAccounts.length === 0 ? (
                <div className="bg-card rounded-xl border border-border p-12 text-center">
                  <Shield size={48} className="mx-auto text-muted-foreground/30 mb-4" />
                  <p className="text-muted-foreground">No admin accounts yet.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {(() => {
                    const visibleAdmins = adminAccounts.filter((a: any) => a.role !== "super");
                    const adminsTotalPages = Math.max(1, Math.ceil(visibleAdmins.length / adminsLimit));
                    const paginatedAdmins = visibleAdmins.slice((adminsPage - 1) * adminsLimit, adminsPage * adminsLimit);
                    return paginatedAdmins.map((a: any) => (
                    <div key={a.email} className="bg-card rounded-xl border border-border p-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                            {a.username?.charAt(0)?.toUpperCase() || "A"}
                          </div>
                          <div>
                            <p className="font-medium text-foreground">{a.username} {a.role === "super" && <span className="text-xs font-bold text-accent ml-2">SUPER ADMIN</span>}</p>
                            <p className="text-xs text-muted-foreground">{a.email} · {a.phone || "no phone"}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-xs font-semibold px-3 py-1 rounded-full ${
                            a.status === "approved" ? "bg-primary/10 text-primary" :
                            a.status === "pending" ? "bg-accent/10 text-accent" :
                            "bg-destructive/10 text-destructive"
                          }`}>{a.status}</span>
                          {a.role !== "super" && a.status === "pending" && (
                            <>
                              <Button size="sm" variant="gold" className="gap-1" onClick={async () => {
                                if (useBackend) {
                                  await approveAdminBackend(a.id);
                                  return;
                                }
                                refreshAdminAccounts();
                                toast.success(`${a.username} approved as Sub-Admin`);
                              }}><CheckCircle size={14} /> Approve</Button>
                              <Button size="sm" variant="destructive" className="gap-1" onClick={async () => {
                                if (useBackend) {
                                  await denyAdminBackend(a.id);
                                  return;
                                }
                                                refreshAdminAccounts();
                                toast.success(`${a.username} denied`);
                              }}><XCircle size={14} /> Deny</Button>
                            </>
                          )}
                          {a.role !== "super" && a.status !== "pending" && (
                            <Button size="sm" variant="outline" className="gap-1" onClick={async () => {
                              if (useBackend) {
                                await deleteAdminBackend(a.id);
                                return;
                              }
                              refreshAdminAccounts();
                              toast.success(`${a.username} removed`);
                            }}><Trash2 size={14} /> Remove</Button>
                          )}
                          <Button size="sm" variant="outline" className="gap-1" onClick={() => {
                            setEditingAdmin(a);
                            setEditingRole(a.role || 'sub_admin');
                            setEditingAdminStatus(a.status || 'pending');
                            setEditingAdminCourses(normalizeAssignedCourses(a.assignedCourses));
                          }}><Edit size={14} /> Edit</Button>
                        </div>
                      </div>
                    </div>
                    ));
                  })()}
                </div>
              )}
              {(() => {
                const visibleAdmins = adminAccounts.filter((a: any) => a.role !== "super");
                const adminsTotalPages = Math.max(1, Math.ceil(visibleAdmins.length / adminsLimit));
                if (adminsTotalPages <= 1) return null;
                return (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      onClick={() => setAdminsPage(p => Math.max(1, p - 1))}
                      disabled={adminsPage === 1}
                      className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted"
                    >
                      Prev
                    </button>
                    {Array.from({ length: adminsTotalPages }, (_, i) => i + 1).map((p) => (
                      <button
                        key={p}
                        onClick={() => setAdminsPage(p)}
                        className={`w-8 h-8 rounded-lg text-sm font-medium ${
                          p === adminsPage
                            ? "bg-primary text-primary-foreground"
                            : "border border-border text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                    <button
                      onClick={() => setAdminsPage(p => Math.min(adminsTotalPages, p + 1))}
                      disabled={adminsPage === adminsTotalPages}
                      className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted"
                    >
                      Next
                    </button>
                  </div>
                );
              })()}
            </div>
          )}
          {activeTab === "course-assignments" && isSuperAdmin && (
  <div className="space-y-6">
    <div>
      <h2 className="font-heading text-lg font-bold text-foreground">
        Course Assignments
      </h2>
      <p className="text-sm text-muted-foreground">
        Assign courses to sub-admins and lecturers.
      </p>
    </div>

    <div className="flex gap-2">
      {["assigned", "unassigned"].map((tab) => (
        <button
          key={tab}
          onClick={() => setAssignmentFilter(tab as any)}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
            assignmentFilter === tab
              ? "bg-primary text-primary-foreground"
              : "bg-card border border-border text-muted-foreground"
          }`}
        >
          {tab === "assigned" ? "👥 Assigned" : "⚠️ Unassigned"}
        </button>
      ))}
    </div>

    <div className="bg-card border border-border rounded-xl p-5">
      {adminAccounts
        .filter((a) => a.role !== "super")
        .filter((a) =>
          assignmentFilter === "assigned"
            ? normalizeAssignedCourses(a.assignedCourses).length > 0
            : normalizeAssignedCourses(a.assignedCourses).length === 0
        )
        .map((admin) => (
          <div
            key={admin.id}
            className="flex items-center justify-between border-b border-border py-3"
          >
            <div>
              <p className="font-semibold text-foreground">
                {admin.username}
              </p>
              <p className="text-xs text-muted-foreground">
                {normalizeAssignedCourses(admin.assignedCourses).length} courses assigned
              </p>
            </div>

            <Button
              variant="outline"
              onClick={() => setAssignmentAdminId(admin.id)}
            >
              Manage
            </Button>
          </div>
        ))}
    </div>

    {assignmentAdminId && (
      <div className="bg-card border border-border rounded-xl p-5 space-y-4">

        <Button
          variant="outline"
          onClick={() => setAssignmentAdminId(null)}
        >
          ← Back
        </Button>

        {(() => {
          const selectedAdmin = adminAccounts.find(
            (a) => a.id === assignmentAdminId
          );

          if (!selectedAdmin) return null;

          const current =
            assignmentDrafts[selectedAdmin.id] ||
            normalizeAssignedCourses(selectedAdmin.assignedCourses);

          return (
            <>
              <div>
                <h3 className="font-heading font-bold text-lg">
                  {selectedAdmin.username}
                </h3>
                <p className="text-sm text-muted-foreground">
                  Select courses to assign
                </p>
              </div>

              <div>
                <p className="text-sm font-semibold text-foreground mb-2">Assigned Courses</p>
                {current.length === 0 ? (
                  <p className="text-xs text-muted-foreground mb-3">No courses assigned yet.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 mb-4">
                    {courses.filter((course) => current.includes(course.id)).map((course) => (
                      <div
                        key={course.id}
                        className="flex items-center justify-between gap-3 border border-border rounded-lg p-3 bg-muted/20"
                      >
                        <div>
                          <p className="font-medium">{course.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {course.semester} · {course.status}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-destructive border-destructive/30"
                          onClick={() =>
                            saveCourseAssignments(
                              selectedAdmin.id,
                              current.filter((id) => id !== course.id)
                            )
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-sm font-semibold text-foreground mb-1">Available Courses</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {courses.filter((course) => {
                  const takenByAnyone = adminAccounts.some(
                    (a) => normalizeAssignedCourses(a.assignedCourses).includes(course.id)
                  );
                  return !takenByAnyone;
                }).map((course) => (
                  <label
                    key={course.id}
                    className="flex gap-3 border border-border rounded-lg p-3 cursor-pointer hover:bg-muted/30"
                  >
                    <input
                      type="checkbox"
                      checked={current.includes(course.id)}
                      onChange={() =>
                        setAssignmentDrafts((prev) => {
                          const next = current.includes(course.id)
                            ? current.filter((id) => id !== course.id)
                            : [...current, course.id];

                          return {
                            ...prev,
                            [selectedAdmin.id]: next,
                          };
                        })
                      }
                    />

                    <div>
                      <p className="font-medium">
                        {course.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {course.semester} · {course.status}
                      </p>
                    </div>
                  </label>
                ))}
              </div>

              <Button
                onClick={() =>
                  saveCourseAssignments(
                    selectedAdmin.id,
                    assignmentDrafts[selectedAdmin.id] || []
                  )
                }
              >
                Save Assignments
              </Button>
            </>
          );
        })()}
      </div>
    )}
  </div>
)}
{activeTab === "assessments" && (
            <div className="space-y-4">
              <h2 className="font-heading text-lg font-bold text-foreground">Assessments & Exams</h2>

              {!isSuperAdmin && currentAssignedCourseIds.length === 0 && (
                <div className="bg-accent/10 border border-accent/20 rounded-xl p-5 text-center">
                  <p className="text-sm font-semibold text-accent">You have not been assigned to any course yet.</p>
                  <p className="text-xs text-muted-foreground mt-1">Contact the Super Admin to get a course assigned to you.</p>
                </div>
              )}

              {/* Inner tabs */}
              <div className="flex gap-2 flex-wrap">
                {["assessments", "exams", "timetable"].map((t) => (
                  <button key={t} onClick={() => setAssessmentInnerTab(t as any)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${assessmentInnerTab === t ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground hover:bg-muted"}`}>
                    {t === "assessments" ? "📋 Assessments (CA)" : t === "exams" ? "📝 Exams" : "🗓️ Timetable"}
                  </button>
                ))}
              </div>

              {/* ASSESSMENTS INNER TAB */}
              {assessmentInnerTab === "assessments" && (
              <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">Continuous assessments — quizzes, assignments, class tests.</p>
                {(isSuperAdmin || currentAssignedCourseIds.length > 0) && (
                  <Button variant="gold" onClick={() => setShowAddAssessment(true)} className="gap-2"><Plus size={16} /> Add Assessment</Button>
                )}
              </div>
              {showAddAssessment && (
                <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                  <h3 className="font-heading font-semibold text-foreground">New Assessment</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input value={newAssessment.title} onChange={e => setNewAssessment({...newAssessment, title: e.target.value})} className={inputClass} placeholder="Title" />
                    {isSuperAdmin ? (
                      <input value={newAssessment.course} onChange={e => setNewAssessment({...newAssessment, course: e.target.value})} className={inputClass} placeholder="Course" />
                    ) : (
                      <select value={newAssessment.course} onChange={e => setNewAssessment({...newAssessment, course: e.target.value})} className={inputClass}>
                        <option value="">Select Course</option>
                        {currentAssignedCourses.map((c: any) => (
                          <option key={c.id} value={c.title}>{c.title}</option>
                        ))}
                      </select>
                    )}
                    <select value={newAssessment.type} onChange={e => setNewAssessment({...newAssessment, type: e.target.value})} className={inputClass}>
                      <option>Exam</option>
                      <option>Quiz</option>
                      <option>Assignment</option>
                    </select>
                    <input value={newAssessment.weight} onChange={e => setNewAssessment({...newAssessment, weight: e.target.value})} className={inputClass} placeholder="Weight (e.g. 10%)" />
                    <input type="date" value={newAssessment.posted} onChange={e => setNewAssessment({...newAssessment, posted: e.target.value})} className={inputClass} />
                    <input
                      value={newAssessment.examDates}
                      onChange={e => setNewAssessment({...newAssessment, examDates: e.target.value})}
                      className={inputClass}
                      placeholder="Exam dates: 2026-07-23 or 2026-07-23, 2026-08-04"
                    />
                    <select value={newAssessment.status} onChange={e => setNewAssessment({...newAssessment, status: e.target.value})} className={inputClass}>
                      <option>Posted</option>
                      <option>Upcoming</option>
                    </select>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Enter one date or several dates separated by commas or new lines. Paste the exam link students should open in their portal.
                  </p>
                  <div className="flex gap-2">
                    <Button disabled={savingAssessment} onClick={async () => {
                      setSavingAssessment(true);
                      try {
                        const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                        const csrfToken = await getCsrfToken();
                        const headers: any = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken };
                        const normalizedExamDates = normalizeExamDates(newAssessment.examDates || newAssessment.posted);
                        const payload = {
                          ...newAssessment,
                          examDates: normalizedExamDates,
                          exam_dates: normalizedExamDates,
                          posted: newAssessment.posted || normalizedExamDates[0] || "",
                          type: newAssessment.type || 'Exam',
                          examLink: newAssessment.examLink,
                          exam_link: newAssessment.examLink,
                          // uploads from super admins are published immediately so they appear in sub-admin and student portals
                          approval_status: 'approved'
                        };
                        const res = await apiFetch(apiUrl('/api/admin/assessments'), { method: 'POST', headers, body: JSON.stringify(payload) });
                        if (!res.ok) {
                          let msg = 'Something went wrong. Please check your connection and try again.';
                          try { const e = await res.json(); msg = e.message || msg; } catch {}
                          throw new Error(msg);
                        }
                        const data = await res.json();
                        setAssessments(prev => [data, ...prev]);

                        setNewAssessment({ title: '', course: '', type: 'Exam', posted: '', examDates: '', status: 'Posted', weight: '', duration: '60', examLink: '' });
                        setShowAddAssessment(false);
                        toast.success('Exam link uploaded successfully');
                      } catch (e: any) { toast.error(e.message || 'Something went wrong. Please try again.'); }
                      finally { setSavingAssessment(false); }
                    }}>{savingAssessment ? 'Saving...' : 'Save'}</Button>
                    <Button variant="outline" disabled={savingAssessment} onClick={() => setShowAddAssessment(false)}>Cancel</Button>
                  </div>
                </div>
              )}
              <div className="bg-card rounded-xl border border-border overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="text-left p-4 font-semibold">Title</th>
                      <th className="text-left p-4 font-semibold">Course</th>
                      <th className="text-left p-4 font-semibold">Type</th>
                      <th className="text-left p-4 font-semibold">Status</th>
                      <th className="text-left p-4 font-semibold">Approval</th>
                      <th className="text-left p-4 font-semibold"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {assessments.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No assessments yet</td></tr>}
                    {assessments.map((a: any) => (
                      <tr key={a.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                        <td className="p-4 font-medium">{a.title}</td>
                        <td className="p-4 text-muted-foreground">{a.course}</td>
                        <td className="p-4 text-muted-foreground">{a.type}</td>
                        <td className="p-4">
                          <div className="space-y-1">
                            <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary inline-flex">{a.status}</span>
                            <p className="text-xs text-muted-foreground">{formatExamDateList(a.examDates || a.exam_dates || a.dates || a.posted)}</p>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${a.approval_status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                            {a.approval_status === 'approved' ? 'Approved' : 'Pending'}
                          </span>
                        </td>
                        <td className="p-4 flex gap-2">
                          {isSuperAdmin && a.approval_status !== 'approved' && (
                            <Button size="sm" onClick={async () => {
                              try {
                                const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                                const csrfToken = await getCsrfToken();
                                const headers: any = { Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken };
                                const res = await apiFetch(apiUrl('/api/admin/assessments/' + a.id + '/approve'), { method: 'PUT', headers });
                                if (!res.ok) throw new Error('Failed');
                                setAssessments(prev => prev.map(x => x.id === a.id ? {...x, approval_status: 'approved'} : x));
                                toast.success('Assessment approved — now visible to students');
                              } catch (e: any) { toast.error(e.message); }
                            }}>Approve</Button>
                          )}
                          {isSuperAdmin && (
                            <button onClick={async () => {
                              try {
                                const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                                const csrfToken = await getCsrfToken();
                                await apiFetch(apiUrl('/api/admin/assessments/' + a.id), { method: 'DELETE', credentials: 'include', headers: { Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken } });
                                setAssessments(prev => prev.filter(x => x.id !== a.id));
                                toast.success('Assessment deleted');
                              } catch (e: any) { toast.error(e.message); }
                            }} className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
              )}
              {assessmentInnerTab === "exams" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">Formal exams with time window and third-party link.</p>
                    {(isSuperAdmin || currentAssignedCourseIds.length > 0) && (isSuperAdmin || (examWindowMain.start && examWindowMain.end)) && (
                      <Button variant="gold" onClick={() => setShowAddExam(true)} className="gap-2"><Plus size={16} /> Schedule Exam</Button>
                    )}
                  </div>
                  {!isSuperAdmin && (!examWindowMain.start || !examWindowMain.end) && (
                    <div className="bg-accent/10 border border-accent/20 rounded-xl p-4 text-sm text-accent">
                      The Super Admin has not set an exam window yet. You'll be able to schedule exams once one is configured.
                    </div>
                  )}
                  {showAddExam && (
                    <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                      <h3 className="font-heading font-semibold text-foreground">Schedule New Exam</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input value={newExam.title} onChange={e => setNewExam({...newExam, title: e.target.value})} className={inputClass} placeholder="Exam Title" />
                        {isSuperAdmin ? (
                          <input value={newExam.course} onChange={e => setNewExam({...newExam, course: e.target.value})} className={inputClass} placeholder="Course" />
                        ) : (
                          <select value={newExam.course} onChange={e => setNewExam({...newExam, course: e.target.value})} className={inputClass}>
                            <option value="">Select Course</option>
                            {currentAssignedCourses.map((c: any) => (
                              <option key={c.id} value={c.title}>{c.title}</option>
                            ))}
                          </select>
                        )}
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">Exam Start Time</label>
                          <input type="datetime-local" value={newExam.start_time} onChange={e => setNewExam({...newExam, start_time: e.target.value})} className={inputClass} />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground mb-1 block">Exam End Time</label>
                          <input type="datetime-local" value={newExam.end_time} onChange={async e => {
                          const end = e.target.value;
                          setNewExam({...newExam, end_time: end});
                          if (newExam.course && newExam.start_time && end) {
                            setCheckingClash(true);
                            try {
                              const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                              const csrfToken = await getCsrfToken();
                              const res = await apiFetch(apiUrl('/api/admin/exams/check-clash'), {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken },
                                body: JSON.stringify({ course: newExam.course, start_time: newExam.start_time, end_time: end }),
                              });
                              const data = await res.json();
                              setExamClash(data.clash ? data : null);
                            } catch(e) { setExamClash(null); }
                            setCheckingClash(false);
                          }
                        }} className={inputClass} />
                        </div>
                        <input value={newExam.exam_link} onChange={e => setNewExam({...newExam, exam_link: e.target.value})} className={inputClass} placeholder="Third-party exam link (Google Form, etc.)" />
                        <input type="number" value={newExam.num_questions} onChange={e => setNewExam({...newExam, num_questions: e.target.value})} className={inputClass} placeholder="Number of questions" />
                        <input type="number" value={newExam.duration} onChange={e => setNewExam({...newExam, duration: e.target.value})} className={inputClass} placeholder="Duration (minutes)" />
                        <input value={newExam.instructions} onChange={e => setNewExam({...newExam, instructions: e.target.value})} className={inputClass} placeholder="Instructions (optional)" />
                      </div>
                      {checkingClash && <p className="text-xs text-muted-foreground">Checking for clashes...</p>}
                      {examClash && (
                        <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 space-y-1">
                          <p className="text-sm font-semibold text-destructive">⚠️ Time Clash Detected!</p>
                          <p className="text-xs text-muted-foreground">The following exams clash with your selected time (must be 3+ hours apart):</p>
                          {examClash.clashes?.map((c: any, i: number) => (
                            <p key={i} className="text-xs text-destructive">• {c.course}: {c.title} — {new Date(c.start_time).toLocaleString()} to {new Date(c.end_time).toLocaleString()}</p>
                          ))}
                          <p className="text-xs font-medium text-destructive">Please choose a different date or time.</p>
                        </div>
                      )}
                      <div className="flex gap-2">
                        <Button disabled={savingExam} onClick={async () => {
                          if (examClash) { toast.error('Please resolve time clash before saving'); return; }
                          setSavingExam(true);
                          try {
                            const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                            const csrfToken = await getCsrfToken();
                            const headers: any = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken };
                            const res = await apiFetch(apiUrl('/api/admin/exams'), { method: 'POST', headers, body: JSON.stringify(newExam) });
                            if (!res.ok) {
                              let msg = 'Something went wrong. Please check your connection and try again.';
                              try { const e = await res.json(); msg = e.message || msg; } catch {}
                              throw new Error(msg);
                            }
                            const data = await res.json();
                            setExams(prev => [data, ...prev]);
                            setNewExam({ course: '', title: '', exam_link: '', start_time: '', end_time: '', num_questions: '', duration: '60', instructions: '' });
                            setShowAddExam(false);
                            toast.success('Exam scheduled — awaiting super admin approval');
                          } catch (e: any) { toast.error(e.message || 'Something went wrong. Please try again.'); }
                          finally { setSavingExam(false); }
                        }}>{savingExam ? 'Saving...' : 'Save'}</Button>
                        <Button variant="outline" disabled={savingExam} onClick={() => setShowAddExam(false)}>Cancel</Button>
                      </div>
                    </div>
                  )}
                  <div className="bg-card rounded-xl border border-border overflow-hidden">
                    {exams.length === 0 && <div className="p-6 text-center text-muted-foreground text-sm">No exams scheduled yet</div>}
                    {(() => {
                      const examsTotalPages = Math.max(1, Math.ceil(exams.length / examsLimit));
                      const paginatedExams = exams.slice((examsPage - 1) * examsLimit, examsPage * examsLimit);
                      return paginatedExams.map((e: any) => {
                      const isExpanded = expandedExamId === e.id;
                      return (
                      <div key={e.id} className="border-b border-border last:border-0">
                        <button
                          onClick={() => setExpandedExamId(isExpanded ? null : e.id)}
                          className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-muted/30"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-foreground truncate">{e.title}</p>
                            <p className="text-xs text-muted-foreground truncate">{e.course}</p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${e.approval_status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                              {e.approval_status === 'approved' ? 'Approved' : 'Pending'}
                            </span>
                            <ChevronDown size={16} className={`text-muted-foreground transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                          </div>
                        </button>
                        {isExpanded && (
                          <div className="px-4 pb-4 space-y-3 text-sm">
                            <div className="grid grid-cols-2 gap-3 bg-muted/30 rounded-lg p-3">
                              <div><p className="text-xs text-muted-foreground">Start</p><p>{e.start_time ? new Date(e.start_time).toLocaleString() : '—'}</p></div>
                              <div><p className="text-xs text-muted-foreground">End</p><p>{e.end_time ? new Date(e.end_time).toLocaleString() : '—'}</p></div>
                              <div><p className="text-xs text-muted-foreground">Questions</p><p>{e.num_questions ?? '—'}</p></div>
                              <div><p className="text-xs text-muted-foreground">Duration</p><p>{e.duration ? `${e.duration} mins` : '—'}</p></div>
                              <div><p className="text-xs text-muted-foreground">Set by</p><p>{e.set_by_name || '—'}</p></div>
                              <div><p className="text-xs text-muted-foreground">Link</p><p>{e.exam_link ? <a href={e.exam_link} target="_blank" rel="noopener noreferrer" className="text-primary underline" onClick={(ev) => ev.stopPropagation()}>Open Link</a> : '—'}</p></div>
                              {e.instructions && <div className="col-span-2"><p className="text-xs text-muted-foreground">Instructions</p><p>{e.instructions}</p></div>}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {isSuperAdmin && e.approval_status !== 'approved' && (
                                <Button size="sm" onClick={async () => {
                                  try {
                                    const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                                    const csrfToken = await getCsrfToken();
                                    const res = await apiFetch(apiUrl('/api/admin/exams/' + e.id + '/approve'), { method: 'PUT', credentials: 'include', headers: { Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken } });
                                    if (!res.ok) throw new Error('Failed');
                                    setExams(prev => prev.map(x => x.id === e.id ? {...x, approval_status: 'approved'} : x));
                                    toast.success('Exam approved');
                                  } catch (err: any) { toast.error(err.message); }
                                }}>Approve</Button>
                              )}
                              <Button size="sm" variant="outline" onClick={async () => {
                                const newStart = prompt('New start time (YYYY-MM-DDTHH:MM):');
                                const newEnd = prompt('New end time (YYYY-MM-DDTHH:MM):');
                                if (!newStart || !newEnd) return;
                                try {
                                  const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                                  const csrfToken = await getCsrfToken();
                                  const res = await apiFetch(apiUrl('/api/admin/exams/' + e.id), {
                                    method: 'PUT',
                                    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken },
                                    body: JSON.stringify({ start_time: newStart, end_time: newEnd }),
                                  });
                                  if (!res.ok) throw new Error('Failed');
                                  const data = await res.json();
                                  setExams(prev => prev.map(x => x.id === e.id ? {...x, ...data} : x));
                                  toast.success('Exam rescheduled — students notified');
                                } catch (err: any) { toast.error(err.message); }
                              }}>Reschedule</Button>
                              <Button size="sm" variant="outline" onClick={async () => {
                                try {
                                  const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                                  const csrfToken = await getCsrfToken();
                                  const res = await apiFetch(apiUrl('/api/admin/exams/' + e.id), {
                                    method: 'PUT',
                                    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken },
                                    body: JSON.stringify({ status: 'on_hold' }),
                                  });
                                  if (!res.ok) throw new Error('Failed');
                                  setExams(prev => prev.map(x => x.id === e.id ? {...x, status: 'on_hold'} : x));
                                  toast.success('Exam put on hold — students notified');
                                } catch (err: any) { toast.error(err.message); }
                              }} className="text-accent border-accent/30">Hold</Button>
                              {isSuperAdmin && (
                                <Button size="sm" variant="outline" onClick={async () => {
                                  try {
                                    const s = JSON.parse(localStorage.getItem('ami_admin_session') || '{}');
                                    const csrfToken = await getCsrfToken();
                                    await apiFetch(apiUrl('/api/admin/exams/' + e.id), { method: 'DELETE', credentials: 'include', headers: { Authorization: 'Bearer ' + s?.token, 'x-csrf-token': csrfToken } });
                                    setExams(prev => prev.filter(x => x.id !== e.id));
                                    toast.success('Exam deleted');
                                  } catch (err: any) { toast.error(err.message); }
                                }} className="text-destructive border-destructive/30">Delete</Button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      );
                    });
                  })()}
                  </div>
              {(() => {
                const examsTotalPages = Math.max(1, Math.ceil(exams.length / examsLimit));
                if (examsTotalPages <= 1) return null;
                return (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button onClick={() => setExamsPage(p => Math.max(1, p - 1))} disabled={examsPage === 1} className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted">Prev</button>
                    {Array.from({ length: examsTotalPages }, (_, i) => i + 1).map((p) => (
                      <button key={p} onClick={() => setExamsPage(p)} className={`w-8 h-8 rounded-lg text-sm font-medium ${p === examsPage ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:bg-muted"}`}>{p}</button>
                    ))}
                    <button onClick={() => setExamsPage(p => Math.min(examsTotalPages, p + 1))} disabled={examsPage === examsTotalPages} className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground disabled:opacity-40 disabled:cursor-not-allowed hover:bg-muted">Next</button>
                  </div>
                );
              })()}
                </div>
              )}

              {/* TIMETABLE INNER TAB */}
              {assessmentInnerTab === "timetable" && (
                <div className="space-y-4">
                  <p className="text-sm text-muted-foreground">Approved exams timetable for this semester.</p>
                  {exams.filter((e: any) => e.approval_status === 'approved').length === 0 ? (
                    <div className="bg-card rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
                      No approved exams yet. Approve exams in the Exams tab to see them here.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {exams
                        .filter((e: any) => e.approval_status === 'approved')
                        .sort((a: any, b: any) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
                        .map((e: any) => (
                          <div key={e.id} className="bg-card rounded-xl border border-border p-4">
                            <div className="flex items-start justify-between gap-3 mb-2">
                              <div className="min-w-0">
                                <p className="font-heading font-semibold text-foreground truncate">{e.title}</p>
                                <p className="text-xs text-muted-foreground truncate">{e.course}</p>
                              </div>
                              <p className="text-xs text-muted-foreground flex-shrink-0">{e.start_time ? new Date(e.start_time).toLocaleDateString() : '—'}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground bg-muted/30 rounded-lg p-3">
                              <div><span className="font-medium text-foreground">Start:</span> {e.start_time ? new Date(e.start_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '—'}</div>
                              <div><span className="font-medium text-foreground">End:</span> {e.end_time ? new Date(e.end_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '—'}</div>
                              <div><span className="font-medium text-foreground">Duration:</span> {e.duration ? `${e.duration} mins` : '—'}</div>
                              <div><span className="font-medium text-foreground">Questions:</span> {e.num_questions || '—'}</div>
                              <div className="col-span-2"><span className="font-medium text-foreground">Set by:</span> {e.set_by_name || '—'}</div>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {activeTab === "notifications" && !isSuperAdmin && (
            <div className="space-y-6">
              <h2 className="font-heading text-lg font-bold text-foreground">Notifications</h2>

              <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                <h3 className="font-heading font-semibold text-foreground flex items-center gap-2">
                  <Award size={16} /> Grades Needing Review
                  {grades.filter((g: any) => currentAssignedCourseIds.includes(g.course) && g.status === "pending").length > 0 && (
                    <span className="bg-destructive text-destructive-foreground text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold">
                      {grades.filter((g: any) => currentAssignedCourseIds.includes(g.course) && g.status === "pending").length}
                    </span>
                  )}
                </h3>
                {(() => {
                  const pendingGrades = grades.filter((g: any) => currentAssignedCourseIds.includes(g.course) && g.status === "pending");
                  if (pendingGrades.length === 0) return <p className="text-sm text-muted-foreground">No pending grades right now.</p>;
                  return (
                    <ul className="space-y-2">
                      {pendingGrades.map((g: any) => (
                        <li key={g.id} className="text-sm border border-border rounded-lg p-3">
                          <span className="font-medium">{g.student}</span> — {g.course} · awaiting approval
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </div>

              <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                <h3 className="font-heading font-semibold text-foreground flex items-center gap-2">
                  <ClipboardList size={16} /> Assessments Needing Review
                  {assessments.filter((a: any) => currentAssignedCourseIds.includes(a.course) && a.approval_status !== "approved").length > 0 && (
                    <span className="bg-destructive text-destructive-foreground text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold">
                      {assessments.filter((a: any) => currentAssignedCourseIds.includes(a.course) && a.approval_status !== "approved").length}
                    </span>
                  )}
                </h3>
                {(() => {
                  const pendingAssessments = assessments.filter((a: any) => currentAssignedCourseIds.includes(a.course) && a.approval_status !== "approved");
                  if (pendingAssessments.length === 0) return <p className="text-sm text-muted-foreground">No pending assessments right now.</p>;
                  return (
                    <ul className="space-y-2">
                      {pendingAssessments.map((a: any) => (
                        <li key={a.id} className="text-sm border border-border rounded-lg p-3">
                          <span className="font-medium">{a.title || a.type}</span> — {a.course} · awaiting approval
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </div>

              <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                <h3 className="font-heading font-semibold text-foreground flex items-center gap-2">
                  <FileText size={16} /> New Admissions
                  {(() => {
                    const mySemestersBadge = new Set(currentAssignedCourses.map((c: any) => c.semester));
                    const count = applications.filter((a: any) => a.status === "Pending" && mySemestersBadge.has(a.semester)).length;
                    return count > 0 ? (
                      <span className="bg-destructive text-destructive-foreground text-xs w-5 h-5 rounded-full flex items-center justify-center font-bold">
                        {count}
                      </span>
                    ) : null;
                  })()}
                </h3>
                {(() => {
                  const mySemesters = new Set(currentAssignedCourses.map((c: any) => c.semester));
                  const newAdmissions = applications.filter((a: any) => a.status === "Pending" && mySemesters.has(a.semester));
                  if (newAdmissions.length === 0) return <p className="text-sm text-muted-foreground">No new admissions right now.</p>;
                  return (
                    <ul className="space-y-2">
                      {newAdmissions.map((a: any) => (
                        <li key={a.id} className="text-sm border border-border rounded-lg p-3">
                          <span className="font-medium">{a.fullName}</span> — {a.semester} · pending review
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </div>
            </div>
          )}
          {showInstallPopup && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
              <div className="bg-card rounded-2xl border border-border shadow-2xl p-6 max-w-sm w-full">
                <div className="flex items-center gap-3 mb-2">
                  <img src={logo} alt="" className="w-12 h-12 object-contain" />
                  <h2 className="font-heading text-lg font-bold text-foreground leading-snug">Install the Admin Portal</h2>
                </div>
                <p className="text-sm text-muted-foreground mb-4">Add it to your home screen to open the admin panel faster, like an app.</p>
                {installApp.canPrompt ? (
                  <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={dismissInstallPopup}>Not now</Button>
                    <Button className="flex-1 gap-2" onClick={handleInstallClick}><Download size={16} /> Install</Button>
                  </div>
                ) : (
                  <div className="space-y-3 text-sm text-muted-foreground">
                    <ol className="list-decimal pl-5 space-y-1">
                      <li>Tap the <strong>Share</strong> button in Safari.</li>
                      <li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
                    </ol>
                    <Button variant="outline" className="w-full" onClick={dismissInstallPopup}>Not now</Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-6 max-w-2xl">
              <h2 className="font-heading text-lg font-bold text-foreground">Settings</h2>
              {!isStandalone() && (
                <div className="bg-card rounded-xl border border-border p-5">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
                      <Smartphone size={22} />
                    </div>
                    <div>
                      <h3 className="font-heading font-semibold text-foreground">Install App</h3>
                      <p className="text-sm text-muted-foreground mt-1">Add the Admin Portal to your home screen so it opens like an app.</p>
                    </div>
                  </div>
                  <div className="mt-4 space-y-3 text-sm text-muted-foreground">
                    {installApp.canPrompt || !adminManifestActive() ? (
                      <Button className="gap-2" onClick={handleInstallClick}><Download size={16} /> Install App</Button>
                    ) : installApp.ios ? (
                      <ol className="list-decimal pl-5 space-y-1">
                        <li>Open this page in <strong>Safari</strong>.</li>
                        <li>Tap the <strong>Share</strong> button at the bottom of the screen.</li>
                        <li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
                      </ol>
                    ) : installApp.inApp ? (
                      <p>Open this page in Chrome or Safari first, then come back here to install.</p>
                    ) : (
                      <p>In your browser menu, tap <strong>Install app</strong> or <strong>Add to Home screen</strong>. If you already installed it, open it from your home screen.</p>
                    )}
                  </div>
                </div>
              )}
              {isSuperAdmin && (
                <>
                  <div className="bg-card rounded-xl border border-border p-6 space-y-4">
                    <h3 className="font-heading font-semibold text-foreground">Institute Information</h3>
                    <div className="space-y-3">
                      <div>
                        <label className="text-sm font-medium text-foreground block mb-1.5">Institute Name</label>
                        <input className={inputClass} defaultValue="Allāhul Musta'ān Institute for Teaching Arabic Language" readOnly />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground block mb-1.5">Contact Number</label>
                        <input
                          className={inputClass}
                          value={settings.contactNumber}
                          onChange={(e) => setSettings({ ...settings, contactNumber: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-foreground block mb-1.5">Email</label>
                        <input
                          className={inputClass}
                          value={settings.email}
                          onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="pt-2">
                      <Button onClick={saveSettings} disabled={settingsSaving}>
                        {settingsSaving ? 'Saving...' : 'Save Settings'}
                      </Button>
                    </div>
                  </div>
                  <FeeSettingsTab />
                  <div className="bg-card rounded-xl border border-border p-6">
                    <h3 className="font-heading font-semibold text-foreground mb-3">Data Management</h3>
                    <p className="text-sm text-muted-foreground mb-4">Export or manage stored data.</p>
                    <Button variant="outline" className="gap-2" onClick={() => exportData('students')}><Download size={16} /> Export Students (CSV)</Button>
                  </div>
                </>
              )}
              <div className="bg-card rounded-xl border border-border p-6 space-y-4">
                <h3 className="font-heading font-semibold text-foreground">Change Password</h3>
                <p className="text-sm text-muted-foreground">Update your account password.</p>
                <ChangePasswordForm />
              </div>
            </div>
          )}
        
        {editingAdmin && (
                <div className="fixed inset-0 bg-foreground/30 z-50 flex items-center justify-center p-4" onClick={() => setEditingAdmin(null)}>
                  <div className="bg-card rounded-2xl border border-border p-6 max-w-md w-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="font-heading text-lg font-bold text-foreground">Edit Admin</h3>
                      <button onClick={() => setEditingAdmin(null)} className="p-1 hover:bg-muted rounded-lg"><X size={18} /></button>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1">Username</label>
                        <input className={inputClass} value={editingAdmin.username} readOnly />
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1">Email</label>
                        <input className={inputClass} value={editingAdmin.email} readOnly />
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1">Role</label>
                        <select value={editingRole} onChange={(e) => setEditingRole(e.target.value)} className={inputClass}>
                          <option value="sub_admin">Sub Admin</option>
                          <option value="super">Super Admin</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1">Status</label>
                        <select value={editingAdminStatus} onChange={(e) => setEditingAdminStatus(e.target.value)} className={inputClass}>
                          <option value="pending">Pending</option>
                          <option value="approved">Approved</option>
                          <option value="denied">Denied</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1">Assigned Courses</label>
                        <div className={`max-h-52 overflow-y-auto rounded-lg border border-border p-3 space-y-2 ${editingRole === 'super' ? 'bg-muted/30 opacity-70' : 'bg-muted/20'}`}>
                          {courses.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No courses available yet.</p>
                          ) : (
                            courses.map((course) => {
                              const checked = editingAdminCourses.includes(course.id);
                              return (
                                <label key={course.id} className="flex items-start gap-2 text-sm text-foreground cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={editingRole === 'super'}
                                    onChange={() => {
                                      setEditingAdminCourses((prev) =>
                                        prev.includes(course.id)
                                          ? prev.filter((id) => id !== course.id)
                                          : [...prev, course.id]
                                      );
                                    }}
                                    className="mt-1"
                                  />
                                  <span>
                                    {course.title}
                                    <span className="block text-xs text-muted-foreground">{course.semester} · {course.status}</span>
                                  </span>
                                </label>
                              );
                            })
                          )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">Sub-admins can remain unassigned. Leave this empty if they should not manage any courses yet.</p>
                      </div>
                      <div className="flex gap-2 mt-2">
                        <Button onClick={async () => {
                          try {
                            const normalizedAssignedCourses = editingRole === 'super' ? [] : editingAdminCourses;
                            if (useBackend) {
                              await updateAdminBackend(editingAdmin.id, editingRole, editingAdminStatus, normalizedAssignedCourses);
                            } else {

                              refreshAdminAccounts();
                              if (currentAdmin?.email === editingAdmin.email) {
                                const mergedSession = { ...currentAdmin, role: editingRole === 'super' ? 'super' : 'sub', status: editingAdminStatus, assignedCourses: normalizedAssignedCourses };
                                localStorage.setItem("ami_admin_session", JSON.stringify(mergedSession));
                                setCurrentAdmin(mergedSession);
                              }
                              toast.success('Admin updated locally');
                            }
                            setEditingAdmin(null);
                            setEditingAdminCourses([]);
                          } catch (e) {
                            // error handled in updateAdminBackend
                          }
                        }}>Save</Button>
                        <Button variant="outline" onClick={() => { setEditingAdmin(null); setEditingAdminCourses([]); }}>Cancel</Button>
                      </div>
                    </div>
                  </div>
                </div>
        )}
        </main>
        {/* Undo snackbar - shows active undo items with countdown */}
        <div className="fixed right-4 bottom-6 z-60 space-y-2">
          {undoItems.map((it) => {
            const remaining = Math.max(0, Math.ceil((it.expiresAt - Date.now()) / 1000));
            return (
              <div key={it.id} className="bg-card border border-border rounded-lg p-3 shadow-md flex items-center gap-3 min-w-[260px]">
                <div className="flex-1">
                  <div className="text-sm font-medium text-foreground">{it.label}</div>
                  <div className="text-xs text-muted-foreground">Undo available for {remaining}s</div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => executeUndo(it.id)}>Undo</Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AdminPanel;
