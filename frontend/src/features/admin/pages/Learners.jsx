import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import AppLayout from "@/app/layouts/AppLayout";
import { Users, Bolt, School, Award, Search, Trash2, Edit, Eye, ChevronRight, UserPlus } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";
import DeleteDialog from "@/shared/components/DeleteDialog";
import EmptyState from "@/shared/components/EmptyState";
import { toast } from "sonner";
import studentService from "@/features/student/services/studentService";

export default function Learners() {
  const [learners, setLearners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("Department");
  const [statusFilter, setStatusFilter] = useState("Status");
  const [showAddForm, setShowAddForm] = useState(false);
  const [viewingLearner, setViewingLearner] = useState(null);
  const [editingLearner, setEditingLearner] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [savingAdd, setSavingAdd] = useState(false);

  // New learner form state
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newDept, setNewDept] = useState("Cloud Architecture");
  const [newStatus, setNewStatus] = useState("Active");

  const loadLearners = async () => {
    setLoading(true);
    try {
      const res = await studentService.getStudents({ all: true });
      if (res && res.data) {
        const dataList = Array.isArray(res.data) ? res.data : (res.data.content || []);
        setLearners(dataList.map(item => ({
          id: item.id || item.email,
          name: item.name || "Student",
          email: item.email || "",
          department: item.dept || item.department || "General",
          courses: Array.isArray(item.courses) ? item.courses : [item.course || "GEN"],
          progress: item.progress || 0,
          status: item.status || "Active",
          avatar: item.avatar || ""
        })));
      } else {
        setLearners([]);
      }
    } catch (err) {
      console.error("Failed to load learners from API:", err);
      toast.error("Unable to fetch learners from server.");
      setLearners([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLearners();
  }, []);

  const confirmDelete = () => {
    if (!deleteTarget) return;
    setLearners((prev) => prev.filter((l) => l.id !== deleteTarget.id));
    toast.success(`Removed ${deleteTarget.name} from directory`);
    setDeleteTarget(null);
  };

  const handleUpdateLearner = (e) => {
    e.preventDefault();
    if (!editingLearner || !editingLearner.name.trim() || !editingLearner.email.trim()) {
      toast.error("Name and email are required.");
      return;
    }
    setLearners((prev) => prev.map((l) => (l.id === editingLearner.id ? editingLearner : l)));
    toast.success("Learner record updated");
    setEditingLearner(null);
  };

  const handleAddLearner = async (e) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) {
      toast.error("Please enter both full name and email address.");
      return;
    }
    setSavingAdd(true);
    const newL = {
      name: newName.trim(),
      email: newEmail.trim(),
      dept: newDept,
      department: newDept,
      course: "GEN",
      status: newStatus,
    };
    try {
      const createdRes = await studentService.createStudent(newL);
      const createdItem = createdRes?.data || newL;
      setLearners((prev) => [
        {
          id: createdItem.id || Date.now(),
          name: createdItem.name,
          email: createdItem.email,
          department: createdItem.dept || createdItem.department,
          courses: ["GEN"],
          progress: 0,
          status: createdItem.status,
          avatar: ""
        },
        ...prev
      ]);
      toast.success(`Learner "${createdItem.name}" added`);
      setNewName("");
      setNewEmail("");
      setShowAddForm(false);
    } catch (err) {
      console.error("Failed to create student on server:", err);
      toast.error("Failed to create learner. Please check server connection.");
    } finally {
      setSavingAdd(false);
    }
  };

  const filtered = learners.filter((l) => {
    const matchesSearch = l.name.toLowerCase().includes(search.toLowerCase()) || l.email.toLowerCase().includes(search.toLowerCase());
    const matchesDept = deptFilter === "Department" || l.department === deptFilter;
    const matchesStatus = statusFilter === "Status" || l.status === statusFilter;
    return matchesSearch && matchesDept && matchesStatus;
  });

  return (
    <AppLayout>
      <div className="max-w-[1400px] mx-auto w-full space-y-6">
        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-slate-400 font-medium">
          <Link to="/admin" className="hover:text-[#6C1D5F] transition-colors">Dashboard</Link>
          <ChevronRight size={14} className="text-slate-300" />
          <span className="text-slate-800 font-semibold">Learners</span>
        </nav>

        {/* Page header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-[21px] font-bold text-slate-900 tracking-tight leading-snug">
              Learners Dashboard
            </h1>
            <p className="text-[13px] text-slate-500 mt-1">
              Manage student registrations, academic progress, and directory details.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-semibold text-white bg-[#6C1D5F] hover:bg-[#4A1E47] transition-colors cursor-pointer w-fit"
          >
            <UserPlus size={14} /> Add Learner
          </button>
        </div>

        {/* Quick Add Form */}
        {showAddForm && (
          <form onSubmit={handleAddLearner} className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5 w-full">
            <h3 className="text-[15px] font-bold text-slate-800">Add New Learner</h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="flex flex-col gap-2">
                <label className="text-[12px] font-semibold text-slate-600 uppercase tracking-wide">Full Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter learner's full name"
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[12px] font-semibold text-slate-600 uppercase tracking-wide">Email Address</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Enter email address"
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[12px] font-semibold text-slate-600 uppercase tracking-wide">Department</label>
                <Select value={newDept} onValueChange={setNewDept}>
                  <SelectTrigger className="w-full bg-white border border-slate-200 rounded-lg text-[13px] h-[38px] focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                    <SelectValue placeholder="Select Department" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-slate-200 shadow-md">
                    <SelectItem value="Cloud Architecture">Cloud Architecture</SelectItem>
                    <SelectItem value="Data Science">Data Science</SelectItem>
                    <SelectItem value="Product Management">Product Management</SelectItem>
                    <SelectItem value="Legal & Compliance">Legal & Compliance</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[12px] font-semibold text-slate-600 uppercase tracking-wide">Status</label>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger className="w-full bg-white border border-slate-200 rounded-lg text-[13px] h-[38px] focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                    <SelectValue placeholder="Select Status" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-slate-200 shadow-md">
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex gap-3 justify-end pt-3">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 text-[13px] font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAdd}
                className="px-4 py-2 text-[13px] font-bold bg-[#6C1D5F] text-white hover:bg-[#4A1E47] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {savingAdd ? "Creating..." : "Create Learner"}
              </button>
            </div>
          </form>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
          {/* Card 1 */}
          <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-sm flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Total Learners</span>
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                <Users size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-[28px] font-bold text-slate-800">{learners.length}</span>
              <span className="text-emerald-600 font-bold text-[11px]">+14%</span>
            </div>
            <p className="text-[11px] text-slate-400">From last month activity</p>
          </div>
          {/* Card 2 */}
          <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-sm flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Active Learners</span>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
                <Bolt size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-[28px] font-bold text-slate-800">
                {learners.filter((l) => l.status === "Active").length}
              </span>
              <span className="text-emerald-600 font-bold text-[11px]">+3%</span>
            </div>
            <p className="text-[11px] text-slate-400">Users online in last 24h</p>
          </div>
          {/* Card 3 */}
          <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-sm flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Completions</span>
              <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                <School size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-[28px] font-bold text-slate-800">45</span>
              <span className="text-primary font-bold text-[11px]">-2%</span>
            </div>
            <p className="text-[11px] text-slate-400">Aggregate course completions</p>
          </div>
          {/* Card 4 */}
          <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-sm flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Certificates</span>
              <div className="w-10 h-10 rounded-lg bg-purple-50 flex items-center justify-center text-purple-600">
                <Award size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-[28px] font-bold text-slate-800">38</span>
              <span className="text-emerald-600 font-bold text-[11px]">+22%</span>
            </div>
            <p className="text-[11px] text-slate-400">Verified credentials</p>
          </div>
        </div>

        {/* Table Container */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
          {/* Controls */}
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/50">
            <div className="flex items-center gap-3">
              <h3 className="text-[16px] font-bold text-slate-800">Learner Records</h3>
              <span className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded-full text-[11px] font-bold">
                {filtered.length} RESULTS
              </span>
            </div>
            <div className="flex items-center gap-3 flex-wrap w-full sm:w-auto">
              <div className="relative flex items-center bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 w-full sm:w-64">
                <Search size={14} className="text-slate-400 mr-2 shrink-0" />
                <input
                  type="text"
                  aria-label="Search learners by name or email"
                  placeholder="Search name or email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="bg-transparent border-none focus:ring-0 text-[13px] w-full outline-none"
                />
              </div>
              <Select value={deptFilter} onValueChange={setDeptFilter}>
                <SelectTrigger aria-label="Filter by department" className="h-[34px] bg-white border border-slate-200 text-slate-700 text-[13px] rounded-lg min-w-[130px] font-medium focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent className="bg-white border border-slate-200 shadow-md">
                  <SelectItem value="Department">Department</SelectItem>
                  <SelectItem value="Cloud Architecture">Cloud Architecture</SelectItem>
                  <SelectItem value="Data Science">Data Science</SelectItem>
                  <SelectItem value="Product Management">Product Management</SelectItem>
                  <SelectItem value="Legal & Compliance">Legal & Compliance</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger aria-label="Filter by status" className="h-[34px] bg-white border border-slate-200 text-slate-700 text-[13px] rounded-lg min-w-[130px] font-medium focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent className="bg-white border border-slate-200 shadow-md">
                  <SelectItem value="Status">Status</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Pending">Pending</SelectItem>
                  <SelectItem value="Inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                size="sm"
                icon={Users}
                title="No learners found"
                description="Try adjusting your search or filter criteria, or add a new learner."
                primaryAction={
                  search || deptFilter !== "Department" || statusFilter !== "Status"
                    ? {
                        label: "Reset Filters",
                        onClick: () => {
                          setSearch("");
                          setDeptFilter("Department");
                          setStatusFilter("Status");
                        },
                      }
                    : { label: "Add Learner", onClick: () => setShowAddForm(true) }
                }
              />
            </div>
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="px-3 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap min-w-[160px] max-w-xs">Learner</th>
                  <th className="px-3 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap min-w-[110px]">Department</th>
                  <th className="px-3 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap min-w-[70px]">Courses</th>
                  <th className="px-3 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap min-w-[90px]">Progress</th>
                  <th className="px-3 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap min-w-[80px]">Status</th>
                  <th className="px-3 py-3 text-[11px] font-bold text-slate-500 uppercase tracking-wider text-right whitespace-nowrap min-w-[90px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {l.avatar ? (
                          <img className="w-8 h-8 rounded-full border border-slate-200 object-cover shrink-0" src={l.avatar} alt={l.name} />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-600 text-[10px] shrink-0">
                            {l.name.split(" ").map(n => n[0]).join("").slice(0, 2)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-slate-800 text-[12.5px] truncate">{l.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{l.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-[12px] text-slate-700 whitespace-nowrap">{l.department}</td>
                    <td className="px-3 py-3.5">
                      <div className="flex -space-x-1 flex-wrap">
                        {l.courses.map((c, i) => (
                          <div
                            key={i}
                            className="w-6 h-6 rounded-full border border-white bg-slate-100 flex items-center justify-center text-[8px] font-bold text-slate-600 shadow-xs shrink-0"
                          >
                            {c}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-bold text-slate-600">{l.progress}%</span>
                        <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${l.progress === 100 ? "bg-emerald-500" : "bg-[#6C1D5F]"}`}
                            style={{ width: `${l.progress}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border inline-block ${
                          l.status === "Active"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : l.status === "Pending"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => setViewingLearner(l)}
                          aria-label={`View ${l.name}`}
                          className="p-1.5 text-slate-500 hover:text-[#6C1D5F] transition-colors cursor-pointer hover:bg-slate-100 rounded-md"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingLearner({ ...l })}
                          aria-label={`Edit ${l.name}`}
                          className="p-1.5 text-slate-500 hover:text-[#6C1D5F] transition-colors cursor-pointer hover:bg-slate-100 rounded-md"
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(l)}
                          aria-label={`Delete ${l.name}`}
                          className="p-1.5 text-slate-500 hover:text-red-600 transition-colors cursor-pointer hover:bg-red-50 rounded-md"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </div>
      </div>

      {/* View Learner Dialog */}
      <Dialog open={!!viewingLearner} onOpenChange={() => setViewingLearner(null)}>
        <DialogContent className="max-w-[480px] rounded-xl shadow-xl bg-white border border-slate-200 p-6 text-left">
          <DialogHeader className="border-b border-slate-50 pb-4">
            <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary/5 text-primary flex items-center justify-center shrink-0">
                <Users size={16} />
              </div>
              <div className="flex flex-col text-left">
                <span className="leading-tight">Learner Profile</span>
                <span className="text-[11px] text-slate-400 font-medium mt-0.5 normal-case">
                  Detailed registration and progress record.
                </span>
              </div>
            </DialogTitle>
          </DialogHeader>
          {viewingLearner && (
            <div className="py-4 space-y-4 animate-fadeIn">
              <div className="flex items-center gap-3">
                {viewingLearner.avatar ? (
                  <img className="w-12 h-12 rounded-full border border-slate-200 object-cover flex-shrink-0" src={viewingLearner.avatar} alt={viewingLearner.name} />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-600 text-sm flex-shrink-0">
                    {viewingLearner.name.split(" ").map(n => n[0]).join("")}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-slate-800 text-sm truncate">{viewingLearner.name}</h3>
                  <p className="text-[11px] text-slate-400 truncate">{viewingLearner.email}</p>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <span className="text-slate-400 font-semibold block uppercase tracking-wider text-[10px]">Department</span>
                  <span className="text-slate-700 font-bold">{viewingLearner.department}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400 font-semibold block uppercase tracking-wider text-[10px]">Status</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase border inline-block ${
                    viewingLearner.status === "Active"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                      : viewingLearner.status === "Pending"
                      ? "bg-amber-50 text-amber-700 border-amber-100"
                      : "bg-slate-50 text-slate-500 border-slate-100"
                  }`}>
                    {viewingLearner.status}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400 font-semibold block uppercase tracking-wider text-[10px]">Courses Enrolled</span>
                  <span className="text-slate-700 font-bold">{viewingLearner.courses.join(", ")}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-400 font-semibold block uppercase tracking-wider text-[10px]">Overall Progress</span>
                  <span className="text-slate-700 font-bold">{viewingLearner.progress}%</span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="pt-3 border-t border-slate-50 flex items-center justify-end">
            <Button
              type="button"
              onClick={() => setViewingLearner(null)}
              className="text-[12.5px] font-semibold cursor-pointer border border-slate-200 text-slate-700 bg-white hover:bg-slate-50"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Learner Dialog */}
      <Dialog open={!!editingLearner} onOpenChange={() => setEditingLearner(null)}>
        <DialogContent className="max-w-[480px] rounded-xl shadow-xl bg-white border border-slate-200 p-6 text-left">
          <DialogHeader className="border-b border-slate-50 pb-4">
            <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary/5 text-primary flex items-center justify-center shrink-0">
                <Edit size={16} />
              </div>
              <div className="flex flex-col text-left">
                <span className="leading-tight">Edit Learner Records</span>
                <span className="text-[11px] text-slate-400 font-medium mt-0.5 normal-case">
                  Update credentials, department, or enrollment status.
                </span>
              </div>
            </DialogTitle>
          </DialogHeader>
          {editingLearner && (
            <form onSubmit={handleUpdateLearner} className="py-4 space-y-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Full Name</label>
                <input
                  type="text"
                  required
                  value={editingLearner.name}
                  onChange={(e) => setEditingLearner({ ...editingLearner, name: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-[#6C1D5F] focus:ring-1 focus:ring-[#6C1D5F] transition-colors"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Email Address</label>
                <input
                  type="email"
                  required
                  value={editingLearner.email}
                  onChange={(e) => setEditingLearner({ ...editingLearner, email: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-[#6C1D5F] focus:ring-1 focus:ring-[#6C1D5F] transition-colors"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Department</label>
                <Select
                  value={editingLearner.department}
                  onValueChange={(val) => setEditingLearner({ ...editingLearner, department: val })}
                >
                  <SelectTrigger className="w-full bg-white border border-slate-200 rounded-lg text-[13px] h-[36px] focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                    <SelectValue placeholder="Select Department" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-slate-200 shadow-md">
                    <SelectItem value="Cloud Architecture">Cloud Architecture</SelectItem>
                    <SelectItem value="Data Science">Data Science</SelectItem>
                    <SelectItem value="Product Management">Product Management</SelectItem>
                    <SelectItem value="Legal & Compliance">Legal & Compliance</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Status</label>
                <Select
                  value={editingLearner.status}
                  onValueChange={(val) => setEditingLearner({ ...editingLearner, status: val })}
                >
                  <SelectTrigger className="w-full bg-white border border-slate-200 rounded-lg text-[13px] h-[36px] focus:ring-0 focus:ring-offset-0 focus-visible:ring-0">
                    <SelectValue placeholder="Select Status" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border border-slate-200 shadow-md">
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="flex gap-3 justify-end pt-3 border-t border-slate-50">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingLearner(null)}
                  className="text-[12.5px] font-semibold cursor-pointer border border-slate-200 text-slate-700 bg-white hover:bg-slate-50"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="text-[12.5px] font-bold bg-[#6C1D5F] text-white hover:bg-[#521347] cursor-pointer border-none"
                >
                  Save Changes
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <DeleteDialog
        show={!!deleteTarget}
        title="Remove Learner"
        message="Are you sure you want to remove this learner from the directory?"
        itemName={deleteTarget?.name}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </AppLayout>
  );
}
