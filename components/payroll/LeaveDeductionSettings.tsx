"use client";

import { useEffect, useState } from "react";
import { Percent, DollarSign, Plus, Edit2, Save, X, Trash2 } from "lucide-react";
import clsx from "clsx";

type DeductionSetting = {
  id: string;
  leave_type: string;
  deduction_type: "percentage" | "fixed_amount";
  deduction_value: number;
  description?: string;
  is_active: boolean;
};

const LEAVE_TYPES = ["Annual", "Casual", "Medical", "Unpaid"];

export default function LeaveDeductionSettings() {
  const [settings, setSettings] = useState<DeductionSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<{
    leave_type: string;
    deduction_type: "percentage" | "fixed_amount";
    deduction_value: string;
    description: string;
  }>({
    leave_type: "Annual",
    deduction_type: "percentage",
    deduction_value: "",
    description: "",
  });

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    try {
      setLoading(true);
      const res = await fetch("/api/payroll/leave-deductions");
      if (!res.ok) throw new Error("Failed to load deduction settings");
      const data = await res.json();
      setSettings(data.settings || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading settings");
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!formData.leave_type || !formData.deduction_value) {
      setError("Leave type and deduction value are required");
      return;
    }

    try {
      const res = await fetch("/api/payroll/leave-deductions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leave_type: formData.leave_type,
          deduction_type: formData.deduction_type,
          deduction_value: Number(formData.deduction_value),
          description: formData.description,
        }),
      });

      if (!res.ok) throw new Error("Failed to save deduction setting");

      setFormData({
        leave_type: "Annual",
        deduction_type: "percentage",
        deduction_value: "",
        description: "",
      });
      setIsAdding(false);
      setEditingId(null);
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving setting");
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Are you sure you want to delete this setting?")) return;

    try {
      const res = await fetch("/api/payroll/leave-deductions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      if (!res.ok) throw new Error("Failed to delete setting");
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error deleting setting");
    }
  }

  const handleEdit = (setting: DeductionSetting) => {
    setFormData({
      leave_type: setting.leave_type,
      deduction_type: setting.deduction_type,
      deduction_value: String(setting.deduction_value),
      description: setting.description || "",
    });
    setEditingId(setting.id);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-slate-500">Loading deduction settings...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-slate-900">Leave Deduction Settings</h3>
        <button
          onClick={() => {
            setIsAdding(true);
            setFormData({
              leave_type: "Annual",
              deduction_type: "percentage",
              deduction_value: "",
              description: "",
            });
          }}
          className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Add Setting
        </button>
      </div>

      {error && <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>}

      {/* Add/Edit Form */}
      {(isAdding || editingId) && (
        <div className="bg-slate-50 border border-blue-200 rounded-lg p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={formData.leave_type}
              onChange={(e) => setFormData({ ...formData, leave_type: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            >
              {LEAVE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type} Leave
                </option>
              ))}
            </select>
            <select
              value={formData.deduction_type}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  deduction_type: e.target.value as "percentage" | "fixed_amount",
                })
              }
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed_amount">Fixed Amount (LKR)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1">
              <input
                type="number"
                placeholder={formData.deduction_type === "percentage" ? "e.g., 100 for 100%" : "e.g., 5000"}
                value={formData.deduction_value}
                onChange={(e) => setFormData({ ...formData, deduction_value: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="text-slate-500 font-semibold">
              {formData.deduction_type === "percentage" ? "%" : "LKR"}
            </div>
          </div>

          <input
            type="text"
            placeholder="Description (optional)"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />

          <div className="flex gap-2 justify-end">
            <button
              onClick={() => {
                setIsAdding(false);
                setEditingId(null);
                setFormData({
                  leave_type: "Annual",
                  deduction_type: "percentage",
                  deduction_value: "",
                  description: "",
                });
              }}
              className="flex items-center gap-2 px-3 py-2 text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-100 text-sm font-medium"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
            >
              <Save className="w-4 h-4" />
              Save
            </button>
          </div>
        </div>
      )}

      {/* Settings List */}
      <div className="grid gap-3">
        {settings.length === 0 ? (
          <div className="text-center py-8 text-slate-500">No deduction settings configured</div>
        ) : (
          settings.map((setting) => (
            <div
              key={setting.id}
              className="bg-white border border-slate-200 rounded-lg p-4 hover:shadow-sm transition"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <div
                    className={clsx(
                      "w-10 h-10 rounded-lg flex items-center justify-center",
                      setting.deduction_type === "percentage" ? "bg-orange-100" : "bg-green-100"
                    )}
                  >
                    {setting.deduction_type === "percentage" ? (
                      <Percent className="w-5 h-5 text-orange-600" />
                    ) : (
                      <DollarSign className="w-5 h-5 text-green-600" />
                    )}
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900">{setting.leave_type} Leave</h4>
                    {setting.description && (
                      <p className="text-xs text-slate-500">{setting.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <div className="font-bold text-slate-900">
                      {setting.deduction_value}
                      {setting.deduction_type === "percentage" ? "%" : " LKR"}
                    </div>
                    <div className="text-xs text-slate-500">
                      {setting.deduction_type === "percentage" ? "of salary" : "per day"}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => handleEdit(setting)}
                      className="p-2 text-slate-500 hover:text-blue-600 transition"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(setting.id)}
                      className="p-2 text-slate-500 hover:text-red-600 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
