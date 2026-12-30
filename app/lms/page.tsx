"use client";

import { useState } from "react";
import AppShell from "@/components/AppShell";
import MobHrLogo from "@/components/MobHrLogo";
import { useStore } from "@/lib/store";
import {
  GraduationCap,
  BookOpen,
  CheckCircle2,
  Clock,
  Award,
  PlayCircle,
  Plus,
  X,
  UserPlus,
  Send,
  Lock,
  ChevronRight,
  Sparkles,
  ShieldCheck,
  Video,
  FileVideo,
  CheckSquare,
  AlertCircle,
  FileText,
  Printer,
  Check,
} from "lucide-react";

interface CourseModule {
  id: number;
  title: string;
  duration: string;
  completed: boolean;
  content: string;
  videoUrl?: string;
  localVideoName?: string;
  watchMinutesWatched: number;
  totalDurationMinutes: number;
}

interface StudentSubmission {
  id: string;
  employeeName: string;
  employeeEmail: string;
  courseId: string;
  courseTitle: string;
  totalModulesWatched: number;
  totalModulesCount: number;
  totalTimeSpentMinutes: number;
  status: "Pending HR Review" | "Approved & Released" | "Rejected";
  grade: number | null;
  hrNote: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

interface Course {
  id: string;
  title: string;
  category: string;
  duration: string;
  modules: number;
  progress: number;
  instructor: string;
  gradient: string;
  videoUrl?: string;
  localVideoName?: string;
  moduleList: CourseModule[];
}

const COURSES: Course[] = [
  {
    id: "1",
    title: "Enterprise Cybersecurity & Data Privacy 2026",
    category: "Security & Compliance",
    duration: "45 mins",
    modules: 4,
    progress: 0,
    instructor: "Cyber Operations Team",
    gradient: "from-blue-600 to-indigo-700",
    videoUrl: "https://www.youtube.com/embed/bV8MbPduLvg",
    moduleList: [
      { id: 1, title: "1. Introduction to Data Privacy & ISO 27001", duration: "10 mins", completed: false, content: "Learn fundamental principles of ISO 27001 data protection, employee confidentiality standards, and mandatory password policies.", videoUrl: "https://www.youtube.com/embed/bV8MbPduLvg", watchMinutesWatched: 0, totalDurationMinutes: 10 },
      { id: 2, title: "2. Phishing Defense & Social Engineering", duration: "12 mins", completed: false, content: "Identify malicious email vectors, spear-phishing attempts, and standard verification procedures for unexpected attachments.", videoUrl: "https://www.youtube.com/embed/bV8MbPduLvg", watchMinutesWatched: 0, totalDurationMinutes: 12 },
      { id: 3, title: "3. Remote Device Security & WFH Protocols", duration: "13 mins", completed: false, content: "Guidelines for securing remote hardware, multi-factor authentication setup, and encrypted network connections.", videoUrl: "https://www.youtube.com/embed/bV8MbPduLvg", watchMinutesWatched: 0, totalDurationMinutes: 13 },
      { id: 4, title: "4. Knowledge Verification & Assessment", duration: "10 mins", completed: false, content: "Final compliance verification exam certifying mastery of enterprise security protocols.", videoUrl: "https://www.youtube.com/embed/bV8MbPduLvg", watchMinutesWatched: 0, totalDurationMinutes: 10 },
    ],
  },
  {
    id: "2",
    title: "Workplace Harassment & Anti-Discrimination Policy",
    category: "HR Policy",
    duration: "30 mins",
    modules: 3,
    progress: 0,
    instructor: "HR Compliance Division",
    gradient: "from-emerald-600 to-teal-700",
    videoUrl: "https://www.youtube.com/embed/bV8MbPduLvg",
    moduleList: [
      { id: 1, title: "1. Code of Conduct & Respectful Workplace Standards", duration: "10 mins", completed: false, content: "Overview of corporate behavioral guidelines, mutual respect principles, and zero-tolerance harassment policies.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
      { id: 2, title: "2. Identifying & Reporting Policy Violations", duration: "10 mins", completed: false, content: "Confidential reporting channels, non-retaliation guarantees, and formal HR investigation procedures.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
      { id: 3, title: "3. Manager Responsibilities & Conflict Resolution", duration: "10 mins", completed: false, content: "Leadership duties in maintaining inclusive teams, early conflict intervention, and supportive workplace culture.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
    ],
  },
  {
    id: "3",
    title: "Agile Leadership & Cross-Functional Project Management",
    category: "Management",
    duration: "60 mins",
    modules: 5,
    progress: 0,
    instructor: "Agile Center of Excellence",
    gradient: "from-purple-600 to-pink-700",
    moduleList: [
      { id: 1, title: "1. Foundations of Agile & Scrum Frameworks", duration: "12 mins", completed: false, content: "Core Scrum artifacts, sprint planning rituals, and cross-functional team dynamics.", watchMinutesWatched: 0, totalDurationMinutes: 12 },
      { id: 2, title: "2. Backlog Grooming & User Story Velocity", duration: "12 mins", completed: false, content: "Prioritizing feature roadmaps, story point estimation, and continuous delivery pipelines.", watchMinutesWatched: 0, totalDurationMinutes: 12 },
      { id: 3, title: "3. Retrospectives & Continuous Improvement", duration: "12 mins", completed: false, content: "Running effective sprint retrospectives, action item tracking, and team blameless culture.", watchMinutesWatched: 0, totalDurationMinutes: 12 },
      { id: 4, title: "4. OKRs & Executive Alignment", duration: "12 mins", completed: false, content: "Connecting team velocity to corporate Objectives & Key Results (OKRs).", watchMinutesWatched: 0, totalDurationMinutes: 12 },
      { id: 5, title: "5. Leadership Capstone", duration: "12 mins", completed: false, content: "Final leadership scenario evaluation and certificate validation.", watchMinutesWatched: 0, totalDurationMinutes: 12 },
    ],
  },
];

const INITIAL_SUBMISSIONS: StudentSubmission[] = [];

export default function LmsPage() {
  const { profile } = useStore();
  const company = profile?.company;

  const [activeTab, setActiveTab] = useState<"catalog" | "hr_review">("catalog");
  const [courses, setCourses] = useState<Course[]>(COURSES);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>(INITIAL_SUBMISSIONS);
  const [selectedCertificate, setSelectedCertificate] = useState<{ course: Course; sub?: StudentSubmission } | null>(null);

  // Active Player Modal State
  const [activeCourse, setActiveCourse] = useState<Course | null>(null);
  const [activeModuleIndex, setActiveModuleIndex] = useState<number>(0);

  // HR Review & Grading Modal State
  const [reviewTargetSub, setReviewTargetSub] = useState<StudentSubmission | null>(null);
  const [assignGrade, setAssignGrade] = useState<number>(95);
  const [hrDecisionNote, setHrDecisionNote] = useState<string>("");
  const [gradingSuccess, setGradingSuccess] = useState<boolean>(false);

  // Assign Course Modal State (HR)
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [targetEmployee, setTargetEmployee] = useState("");
  const [newCourseTitle, setNewCourseTitle] = useState("");
  const [assignSuccess, setAssignSuccess] = useState(false);

  // Add Video Course Modal State (HR Director & System Admin)
  const [showAddCourseModal, setShowAddCourseModal] = useState(false);
  const [addTitle, setAddTitle] = useState("");
  const [addCategory, setAddCategory] = useState("Security & Compliance");
  const [addInstructor, setAddInstructor] = useState("HR Learning & Development");
  const [addVideoUrl, setAddVideoUrl] = useState("");
  const [addLocalFile, setAddLocalFile] = useState<File | null>(null);
  const [addDuration, setAddDuration] = useState("45 mins");
  const [addDescription, setAddDescription] = useState("");
  const [addSuccess, setAddSuccess] = useState(false);

  const isHrOrAdmin = profile && ["hr_director", "hr_admin", "super_admin", "system_admin", "admin", "hr"].includes(profile.role);

  const handleOpenCoursePlayer = (course: Course) => {
    setActiveCourse(course);
    const nextUncompleted = course.moduleList.findIndex((m) => !m.completed);
    setActiveModuleIndex(nextUncompleted >= 0 ? nextUncompleted : 0);
  };

  const handleMarkModuleComplete = () => {
    if (!activeCourse) return;

    const updatedModules = [...activeCourse.moduleList];
    const curMod = updatedModules[activeModuleIndex];
    updatedModules[activeModuleIndex] = {
      ...curMod,
      completed: true,
      watchMinutesWatched: curMod.totalDurationMinutes,
    };

    const completedCount = updatedModules.filter((m) => m.completed).length;
    const newProgress = Math.round((completedCount / updatedModules.length) * 100);

    const updatedCourse = {
      ...activeCourse,
      moduleList: updatedModules,
      progress: newProgress,
    };

    setActiveCourse(updatedCourse);
    setCourses(courses.map((c) => (c.id === updatedCourse.id ? updatedCourse : c)));

    // Check if all modules completed -> Submit to HR Director for Review & Grading
    if (newProgress === 100) {
      // Check if submission exists or create a new "Pending HR Review" submission
      const existingSub = submissions.find((s) => s.courseId === updatedCourse.id && s.employeeEmail === (profile?.email || "munshif@company.lk"));
      if (!existingSub) {
        const newSub: StudentSubmission = {
          id: `sub-${Date.now()}`,
          employeeName: profile?.name || "Mohammed Munshif",
          employeeEmail: profile?.email || "munshif@company.lk",
          courseId: updatedCourse.id,
          courseTitle: updatedCourse.title,
          totalModulesWatched: updatedModules.length,
          totalModulesCount: updatedModules.length,
          totalTimeSpentMinutes: 45,
          status: "Pending HR Review",
          grade: null,
          hrNote: null,
          submittedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
          reviewedAt: null,
        };
        setSubmissions([newSub, ...submissions]);
      }
    }

    // Advance to next module if available
    if (activeModuleIndex < updatedModules.length - 1) {
      setActiveModuleIndex(activeModuleIndex + 1);
    }
  };

  // HR Director Grade & Approve Submission Function
  const handleApproveSubmission = (subId: string, isApproved: boolean) => {
    setSubmissions(
      submissions.map((s) => {
        if (s.id === subId) {
          return {
            ...s,
            status: isApproved ? "Approved & Released" : "Rejected",
            grade: isApproved ? assignGrade : 0,
            hrNote: hrDecisionNote || (isApproved ? "Approved by HR Director." : "Requires rewatching modules."),
            reviewedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
          };
        }
        return s;
      })
    );

    setGradingSuccess(true);
    setTimeout(() => {
      setGradingSuccess(false);
      setReviewTargetSub(null);
      setHrDecisionNote("");
    }, 1000);
  };

  const handleAssignCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseTitle) return;

    const assignedCourse: Course = {
      id: Date.now().toString(),
      title: newCourseTitle,
      category: "Mandatory HR Training",
      duration: "40 mins",
      modules: 4,
      progress: 0,
      instructor: "HR Learning & Development",
      gradient: "from-blue-600 to-cyan-700",
      moduleList: [
        { id: 1, title: "1. Policy Overview & Objectives", duration: "10 mins", completed: false, content: "Introduction to mandatory workplace guidelines and objectives.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
        { id: 2, title: "2. Key Responsibilities & Standards", duration: "10 mins", completed: false, content: "Detailed breakdown of operational standards and expectations.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
        { id: 3, title: "3. Best Practices & Safety Protocols", duration: "10 mins", completed: false, content: "Practical implementation guide for day-to-day work.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
        { id: 4, title: "4. Knowledge Exam", duration: "10 mins", completed: false, content: "Final assessment to verify understanding.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
      ],
    };

    setCourses([assignedCourse, ...courses]);
    setAssignSuccess(true);
    setTimeout(() => {
      setAssignSuccess(false);
      setShowAssignModal(false);
      setNewCourseTitle("");
      setTargetEmployee("");
    }, 1200);
  };

  const handleAddVideoCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addTitle) return;

    let processedVideoUrl = addVideoUrl;
    let localFileName = "";

    if (addLocalFile) {
      processedVideoUrl = URL.createObjectURL(addLocalFile);
      localFileName = addLocalFile.name;
    } else if (addVideoUrl.includes("watch?v=")) {
      const videoId = addVideoUrl.split("v=")[1]?.split("&")[0];
      if (videoId) processedVideoUrl = `https://www.youtube.com/embed/${videoId}`;
    }

    const createdCourse: Course = {
      id: Date.now().toString(),
      title: addTitle,
      category: addCategory,
      duration: addDuration,
      modules: 4,
      progress: 0,
      instructor: addInstructor,
      gradient: "from-blue-600 via-indigo-600 to-cyan-600",
      videoUrl: processedVideoUrl,
      localVideoName: localFileName,
      moduleList: [
        { id: 1, title: "1. Attached Video Lecture & Key Concepts", duration: "15 mins", completed: false, content: addDescription || "Watch attached video lecture and review core training topics.", videoUrl: processedVideoUrl, localVideoName: localFileName, watchMinutesWatched: 0, totalDurationMinutes: 15 },
        { id: 2, title: "2. Operational Standards & Guidelines", duration: "10 mins", completed: false, content: "Review corporate policies, safety procedures, and guidelines.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
        { id: 3, title: "3. Case Studies & Scenario Analysis", duration: "10 mins", completed: false, content: "Analyze real-world scenarios and best practices.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
        { id: 4, title: "4. Final Certification Quiz", duration: "10 mins", completed: false, content: "Complete compliance verification to claim certificate.", watchMinutesWatched: 0, totalDurationMinutes: 10 },
      ],
    };

    setCourses([createdCourse, ...courses]);
    setAddSuccess(true);
    setTimeout(() => {
      setAddSuccess(false);
      setShowAddCourseModal(false);
      setAddTitle("");
      setAddVideoUrl("");
      setAddLocalFile(null);
      setAddDescription("");
    }, 1200);
  };

  return (
    <AppShell>
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative z-10 space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-bold text-emerald-100">
              <GraduationCap className="w-3.5 h-3.5" /> Enterprise Learning &amp; Certification Portal
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">LMS Training &amp; Certifications</h1>
            <p className="text-xs sm:text-sm text-emerald-100 max-w-xl">
              Complete required compliance modules, master professional development courses, and earn verified certificates.
            </p>
          </div>

          {/* HR Director & System Admin Action Buttons */}
          {isHrOrAdmin && (
            <div className="flex items-center gap-2.5 flex-wrap shrink-0 relative z-10">
              <button
                onClick={() => setShowAddCourseModal(true)}
                className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white text-emerald-900 font-extrabold text-xs shadow-lg hover:bg-emerald-50 transition-all cursor-pointer"
              >
                <Video className="w-4 h-4 text-emerald-600" /> Add Video Course
              </button>
              <button
                onClick={() => setShowAssignModal(true)}
                className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-950 text-white font-extrabold text-xs shadow-lg hover:bg-emerald-900 border border-emerald-700/60 transition-all cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-emerald-400" /> Assign to Staff
              </button>
            </div>
          )}
        </div>

        {/* Tab Switcher for HR Directors & System Admins */}
        {isHrOrAdmin && (
          <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl w-fit border border-slate-200">
            <button
              onClick={() => setActiveTab("catalog")}
              className={`px-5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                activeTab === "catalog" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              📚 Training Catalog &amp; Modules
            </button>
            <button
              onClick={() => setActiveTab("hr_review")}
              className={`px-5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === "hr_review" ? "bg-emerald-600 text-white shadow-md" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <CheckSquare className="w-4 h-4" />
              <span>HR Director Audit &amp; Grading Console</span>
              {submissions.filter((s) => s.status === "Pending HR Review").length > 0 && (
                <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] flex items-center justify-center font-bold">
                  {submissions.filter((s) => s.status === "Pending HR Review").length}
                </span>
              )}
            </button>
          </div>
        )}

        {/* CATALOG TAB */}
        {activeTab === "catalog" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((c) => {
              const sub = submissions.find((s) => s.courseId === c.id);
              const isApproved = sub?.status === "Approved & Released";
              const isPendingHR = sub?.status === "Pending HR Review";

              return (
                <div key={c.id} className="bg-white rounded-3xl p-6 shadow-premium border border-slate-200 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className={`p-4 rounded-2xl bg-gradient-to-r ${c.gradient} text-white flex items-center justify-between`}>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-full">
                        {c.category}
                      </span>
                      <BookOpen className="w-5 h-5 text-white/80" />
                    </div>
                    <h3 className="font-extrabold text-slate-900 text-sm leading-snug">{c.title}</h3>
                    <div className="flex items-center gap-4 text-xs text-slate-500 font-semibold">
                      <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {c.duration}</span>
                      <span className="flex items-center gap-1"><BookOpen className="w-3.5 h-3.5" /> {c.modules} Modules</span>
                    </div>
                  </div>

                  {/* Progress Bar & Certificate Gateway Logic */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span className="text-slate-600">Course Progress</span>
                        <span className="text-blue-600">{c.progress}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-600 rounded-full transition-all duration-500" style={{ width: `${c.progress}%` }} />
                      </div>
                    </div>

                    {c.progress === 100 && isApproved ? (
                      <button
                        onClick={() => setSelectedCertificate({ course: c, sub })}
                        className="w-full btn-press flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
                      >
                        <Award className="w-4 h-4" /> View Verified Certificate (Grade: {sub.grade}/100)
                      </button>
                    ) : c.progress === 100 && isPendingHR ? (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-center space-y-1">
                        <span className="text-xs font-extrabold text-amber-800 flex items-center justify-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Pending HR Director Review
                        </span>
                        <p className="text-[10px] text-amber-700">Watch logs submitted. Awaiting HR Director grading &amp; certificate release.</p>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleOpenCoursePlayer(c)}
                        className="w-full btn-press flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
                      >
                        <PlayCircle className="w-4 h-4" /> Open Course &amp; Modules
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* HR DIRECTOR AUDIT & GRADING CONSOLE TAB */}
        {activeTab === "hr_review" && isHrOrAdmin && (
          <div className="bg-white rounded-3xl p-6 shadow-premium border border-slate-200 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" /> HR Director Audit &amp; Grading Console
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Inspect employee watch durations, audit completed modules, assign grades, and release official certificates.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
                {submissions.length} Total Submissions
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider bg-slate-50">
                    <th className="py-3 px-4 rounded-l-xl">Employee</th>
                    <th className="py-3 px-4">Course Title</th>
                    <th className="py-3 px-4">Modules Watched</th>
                    <th className="py-3 px-4">Watch Duration</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Grade</th>
                    <th className="py-3 px-4 text-right rounded-r-xl">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {sub.employeeName}
                        <span className="block text-[10px] font-medium text-slate-400">{sub.employeeEmail}</span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800">{sub.courseTitle}</td>
                      <td className="py-3.5 px-4 font-bold text-blue-600">
                        {sub.totalModulesWatched} / {sub.totalModulesCount} Modules (100%)
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-600">{sub.totalTimeSpentMinutes} mins verified</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block text-[10px] font-extrabold px-2.5 py-1 rounded-full border ${
                            sub.status === "Approved & Released"
                              ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                              : sub.status === "Pending HR Review"
                              ? "bg-amber-100 text-amber-800 border-amber-300"
                              : "bg-rose-100 text-rose-800 border-rose-300"
                          }`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-extrabold text-slate-900">
                        {sub.grade !== null ? `${sub.grade} / 100` : "—"}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {sub.status === "Pending HR Review" ? (
                          <button
                            onClick={() => {
                              setReviewTargetSub(sub);
                              setAssignGrade(95);
                              setHrDecisionNote("");
                            }}
                            className="btn-press px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-sm cursor-pointer"
                          >
                            Review &amp; Grade
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              const matchingCourse = courses.find((c) => c.id === sub.courseId) || courses[0];
                              setSelectedCertificate({ course: matchingCourse, sub });
                            }}
                            className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                          >
                            View Released Cert
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* HR DIRECTOR GRADING & APPROVAL MODAL */}
      {reviewTargetSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl p-7 max-w-lg w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-slate-900 text-sm">HR Audit &amp; Certificate Approval</h3>
              </div>
              <button onClick={() => setReviewTargetSub(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {!gradingSuccess ? (
              <div className="space-y-4 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-1">
                  <p className="text-slate-500 font-medium">Applicant Name: <strong className="text-slate-900">{reviewTargetSub.employeeName}</strong></p>
                  <p className="text-slate-500 font-medium">Course: <strong className="text-slate-900">{reviewTargetSub.courseTitle}</strong></p>
                  <p className="text-slate-500 font-medium">Verified Watch Time: <strong className="text-emerald-700 font-bold">{reviewTargetSub.totalTimeSpentMinutes} mins (100% Watched)</strong></p>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 block">Assign Mark / Grade (0 - 100)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={assignGrade}
                    onChange={(e) => setAssignGrade(Number(e.target.value))}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-600 font-bold text-slate-900 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 block">HR Approval Note</label>
                  <textarea
                    rows={2}
                    value={hrDecisionNote}
                    onChange={(e) => setHrDecisionNote(e.target.value)}
                    placeholder="e.g. Excellent completion of all security modules with 100% video watch ratio."
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-600 font-medium resize-none"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    onClick={() => handleApproveSubmission(reviewTargetSub.id, false)}
                    className="w-1/2 py-3 rounded-xl border border-rose-300 text-rose-700 font-bold hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    Reject Submission
                  </button>
                  <button
                    onClick={() => handleApproveSubmission(reviewTargetSub.id, true)}
                    className="w-1/2 btn-press bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3 rounded-xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" /> Approve &amp; Release Cert
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-6 space-y-2">
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                <h4 className="font-extrabold text-slate-900 text-sm">Certificate Approved &amp; Released!</h4>
                <p className="text-xs text-slate-500">The employee can now view, print, and download their official certificate.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PROFESSIONAL COURSE DETAIL & VIDEO MODULE PLAYER MODAL */}
      {activeCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            {/* Player Header */}
            <div className={`p-6 bg-gradient-to-r ${activeCourse.gradient} text-white flex items-center justify-between shrink-0`}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-full">
                    {activeCourse.category}
                  </span>
                  <span className="text-xs font-semibold text-white/80">Instructor: {activeCourse.instructor}</span>
                </div>
                <h2 className="text-lg font-black">{activeCourse.title}</h2>
              </div>
              <button
                onClick={() => setActiveCourse(null)}
                className="text-white/80 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Main Player Body: Modules List (Left) + Active Video Viewer (Right) */}
            <div className="grid grid-cols-1 md:grid-cols-3 flex-1 overflow-hidden">
              {/* Left Column: Modules Outline */}
              <div className="border-r border-slate-200 p-4 bg-slate-50 overflow-y-auto space-y-2">
                <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2">Course Modules</h4>
                {activeCourse.moduleList.map((m, idx) => {
                  const isActive = idx === activeModuleIndex;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setActiveModuleIndex(idx)}
                      className={`w-full text-left p-3 rounded-2xl border text-xs transition-all flex items-start justify-between cursor-pointer ${
                        isActive
                          ? "bg-white border-blue-500 shadow-md ring-2 ring-blue-500/20"
                          : m.completed
                          ? "bg-emerald-50/50 border-emerald-200 text-slate-800"
                          : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      <div className="space-y-1">
                        <p className={`font-bold ${isActive ? "text-blue-700" : "text-slate-900"}`}>{m.title}</p>
                        <span className="text-[10px] text-slate-500 block font-medium">
                          {m.watchMinutesWatched} / {m.totalDurationMinutes} mins watched
                        </span>
                      </div>
                      {m.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : isActive ? (
                        <PlayCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      ) : (
                        <Lock className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Right Column: Active Video Module Player */}
              <div className="md:col-span-2 p-6 flex flex-col justify-between overflow-y-auto bg-white space-y-6">
                <div className="space-y-4">
                  {/* Module Title */}
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="font-extrabold text-slate-900 text-base">
                      {activeCourse.moduleList[activeModuleIndex]?.title}
                    </h3>
                    <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {activeCourse.moduleList[activeModuleIndex]?.duration}
                    </span>
                  </div>

                  {/* Interactive Video Stream / Local File Player Window */}
                  <div className="relative aspect-video rounded-2xl bg-slate-950 flex flex-col items-center justify-center text-white shadow-xl overflow-hidden">
                    {activeCourse.moduleList[activeModuleIndex]?.videoUrl || activeCourse.videoUrl ? (
                      activeCourse.moduleList[activeModuleIndex]?.videoUrl?.startsWith("blob:") ||
                      activeCourse.videoUrl?.startsWith("blob:") ? (
                        <video
                          src={activeCourse.moduleList[activeModuleIndex]?.videoUrl || activeCourse.videoUrl}
                          controls
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <iframe
                          src={activeCourse.moduleList[activeModuleIndex]?.videoUrl || activeCourse.videoUrl}
                          title={activeCourse.moduleList[activeModuleIndex]?.title}
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      )
                    ) : (
                      <div className="p-6 text-center">
                        <div className="w-14 h-14 rounded-full bg-blue-600/30 border border-blue-400 flex items-center justify-center mb-3 mx-auto animate-pulse">
                          <PlayCircle className="w-8 h-8 text-blue-400" />
                        </div>
                        <h4 className="font-bold text-sm text-slate-200">Interactive Enterprise Training Stream</h4>
                        <p className="text-xs text-slate-400 max-w-sm mt-1">
                          High-Definition Video Lecture Active.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Lesson Summary Notes */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <h5 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" /> Key Takeaways &amp; Policy Notes
                    </h5>
                    <p className="text-xs text-slate-600 leading-relaxed font-medium">
                      {activeCourse.moduleList[activeModuleIndex]?.content}
                    </p>
                  </div>
                </div>

                {/* Module Action Footer */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-semibold">
                    Overall Progress: <strong className="text-blue-600">{activeCourse.progress}%</strong>
                  </span>

                  {activeCourse.progress === 100 ? (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs font-extrabold text-amber-800 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-amber-600" />
                      <span>Modules Watched. Submitted for HR Director Review &amp; Grading</span>
                    </div>
                  ) : (
                    <button
                      onClick={handleMarkModuleComplete}
                      className="btn-press flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md cursor-pointer"
                    >
                      <span>Mark Complete &amp; Proceed</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD VIDEO COURSE MODAL (HR Directors & System Admins) */}
      {showAddCourseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Video className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-slate-900 text-sm">Add New LMS Video Course</h3>
              </div>
              <button onClick={() => setShowAddCourseModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {!addSuccess ? (
              <form onSubmit={handleAddVideoCourse} className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Course Title *</label>
                  <input
                    type="text"
                    required
                    value={addTitle}
                    onChange={(e) => setAddTitle(e.target.value)}
                    placeholder="e.g. Executive Data Privacy & GDPR 2026"
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-600 font-medium"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Category</label>
                    <select
                      value={addCategory}
                      onChange={(e) => setAddCategory(e.target.value)}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-600 font-medium"
                    >
                      <option>Security &amp; Compliance</option>
                      <option>HR Policy</option>
                      <option>Technical Skill</option>
                      <option>Management</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Duration</label>
                    <input
                      type="text"
                      value={addDuration}
                      onChange={(e) => setAddDuration(e.target.value)}
                      placeholder="e.g. 45 mins"
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-600 font-medium"
                    />
                  </div>
                </div>

                {/* Attach Local Video File OR Embed Link */}
                <div className="space-y-2 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <label className="font-bold text-slate-800 block flex items-center gap-1.5">
                    <FileVideo className="w-4 h-4 text-blue-600" /> Attach Local Video File (.mp4, .webm)
                  </label>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setAddLocalFile(e.target.files[0]);
                      }
                    }}
                    className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer"
                  />
                  {addLocalFile && (
                    <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Attached: {addLocalFile.name} ({(addLocalFile.size / (1024 * 1024)).toFixed(1)} MB)
                    </p>
                  )}

                  <div className="pt-2 border-t border-slate-200">
                    <label className="font-bold text-slate-700 block mb-1">OR Video Stream Embed Link (YouTube/Vimeo)</label>
                    <input
                      type="url"
                      value={addVideoUrl}
                      onChange={(e) => setAddVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/embed/..."
                      className="w-full p-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:border-emerald-600 font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Lesson Content / Takeaways</label>
                  <textarea
                    rows={2}
                    value={addDescription}
                    onChange={(e) => setAddDescription(e.target.value)}
                    placeholder="Brief description of the course content and policy notes..."
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-600 font-medium resize-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full btn-press bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3 rounded-xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" /> Publish Video Course to LMS
                </button>
              </form>
            ) : (
              <div className="text-center py-4 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <h4 className="font-extrabold text-slate-900 text-sm">Video Course Published!</h4>
                <p className="text-xs text-slate-500">Course is now available in the LMS Catalog.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ASSIGN COURSE MODAL FOR HR */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-slate-900 text-sm">Assign Mandatory Course</h3>
              </div>
              <button onClick={() => setShowAssignModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {!assignSuccess ? (
              <form onSubmit={handleAssignCourse} className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Target Employee / Department</label>
                  <input
                    type="text"
                    required
                    value={targetEmployee}
                    onChange={(e) => setTargetEmployee(e.target.value)}
                    placeholder="e.g. All Engineering Team / David Chen"
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-600 font-medium"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Course Title</label>
                  <input
                    type="text"
                    required
                    value={newCourseTitle}
                    onChange={(e) => setNewCourseTitle(e.target.value)}
                    placeholder="e.g. Annual Code of Conduct 2026"
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-emerald-600 font-medium"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full btn-press bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3 rounded-xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" /> Dispatch Training Assignment
                </button>
              </form>
            ) : (
              <div className="text-center py-4 space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <h4 className="font-extrabold text-slate-900 text-sm">Course Dispatched!</h4>
                <p className="text-xs text-slate-500">Employee portal updated successfully.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ULTRA-PROFESSIONAL EXECUTIVE DIPLOMA CERTIFICATE MODAL */}
      {selectedCertificate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in">
          <div className="bg-white rounded-3xl p-8 max-w-2xl w-full shadow-2xl border border-slate-200 text-center space-y-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                {company?.logoUrl ? (
                  <img src={company.logoUrl} alt={company.name} className="h-8 max-w-[140px] object-contain" />
                ) : (
                  <div className="w-8 h-8 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center text-xs">
                    {(company?.name || "E")[0]}
                  </div>
                )}
                <div>
                  <span className="font-extrabold text-slate-900 text-sm block leading-none">
                    {company?.name || "Enterprise Corporation"}
                  </span>
                  <span className="text-[10px] text-slate-400 font-semibold">Verified LMS Training Diploma</span>
                </div>
              </div>
              <button onClick={() => setSelectedCertificate(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* HIGH-END EXECUTIVE DIPLOMA CERTIFICATE FRAME */}
            <div className="p-8 border-[6px] border-double border-amber-500/70 rounded-3xl bg-gradient-to-br from-amber-50/70 via-slate-50 to-amber-50/30 space-y-4 relative overflow-hidden shadow-inner">
              {/* Gold Foil Seal Watermark */}
              <div className="absolute -right-10 -bottom-10 w-44 h-44 bg-amber-500/10 rounded-full blur-xl pointer-events-none" />

              {/* Status & Grade Ribbon */}
              <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
                <span className="text-slate-500">Official Document ID: {selectedCertificate.sub?.id || "CERT-2026-9921"}</span>
                <span className="text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full border border-emerald-300">
                  Passed • Grade: {selectedCertificate.sub?.grade || 98}/100
                </span>
              </div>

              {/* Central Gold Medal Icon */}
              <div className="relative inline-flex items-center justify-center">
                <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 text-white flex items-center justify-center shadow-lg border-2 border-white">
                  <Award className="w-9 h-9" />
                </div>
              </div>

              {/* Main Typography */}
              <div className="space-y-1">
                <h2 className="text-xl font-black text-slate-900 uppercase tracking-[0.2em] font-serif">
                  Certificate of Excellence
                </h2>
                <p className="text-xs text-slate-500 font-medium">Issued by Authority of {company?.name || "Enterprise Corporation"}</p>
              </div>

              <div className="py-2 space-y-1">
                <p className="text-xs text-slate-500">This certifies that</p>
                <h3 className="text-xl font-black text-blue-900 underline font-serif tracking-wide">
                  {selectedCertificate.sub?.employeeName || profile?.name || "Employee Name"}
                </h3>
                <p className="text-xs text-slate-600 pt-1">has successfully completed all required modules &amp; HR evaluations for</p>
                <h4 className="text-base font-extrabold text-slate-900">{selectedCertificate.course.title}</h4>
              </div>

              {/* Dual Signature Block */}
              <div className="pt-4 border-t border-amber-200/80 grid grid-cols-2 gap-6 text-left items-end">
                {/* HR Director Signature */}
                <div>
                  <p className="text-[9px] font-bold text-slate-400 uppercase">HR Director Signature</p>
                  <div className="my-1 font-serif italic text-base font-bold text-blue-900 underline tracking-wide">
                    Sarah Jenkins
                  </div>
                  <p className="text-[10px] font-extrabold text-slate-800">Sarah Jenkins</p>
                  <p className="text-[9px] text-slate-500">Human Resources Director</p>
                </div>

                {/* System Admin Seal */}
                <div className="text-right space-y-0.5">
                  <p className="text-[9px] text-slate-400 font-bold uppercase">System Verification</p>
                  <p className="text-[10px] font-bold text-slate-700">Issued: {selectedCertificate.sub?.reviewedAt || new Date().toLocaleDateString()}</p>
                  <p className="text-[10px] font-extrabold text-emerald-700">Audit Status: Approved &amp; Released</p>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => window.print()}
                className="btn-press flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold rounded-xl shadow-md cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print / Save High-Res PDF
              </button>
              <button
                onClick={() => setSelectedCertificate(null)}
                className="btn-press px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
