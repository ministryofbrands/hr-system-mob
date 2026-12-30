"use client";

import { useEffect, useState } from "react";
import { DollarSign, Plus, Edit2, Save, X } from "lucide-react";
import clsx from "clsx";

type SalarySuggestion = {
  id: string;
  position: string;
  min_salary: number;
  suggested_salary: number;
  max_salary: number;
  description?: string;
};

export default function SalarySuggestions() {
  const [suggestions, setSuggestions] = useState<SalarySuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [formData, setFormData] = useState({
    position: "",
    min_salary: "",
    suggested_salary: "",
    max_salary: "",
    description: "",
  });

  useEffect(() => {
    loadSuggestions();
  }, []);

  async function loadSuggestions() {
    try {
      setLoading(true);
      const res = await fetch("/api/payroll/salary-suggestions");
      if (!res.ok) throw new Error("Failed to load salary suggestions");
      const data = await res.json();
      setSuggestions(data.suggestions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading suggestions");
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!formData.position || !formData.suggested_salary) {
      setError("Position and suggested salary are required");
      return;
    }

    try {
      const res = await fetch("/api/payroll/salary-suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          position: formData.position,
          min_salary: Number(formData.min_salary) || Number(formData.suggested_salary) * 0.8,
          suggested_salary: Number(formData.suggested_salary),
          max_salary: Number(formData.max_salary) || Number(formData.suggested_salary) * 1.2,
          description: formData.description,
        }),
      });

      if (!res.ok) throw new Error("Failed to save salary suggestion");
      
      setFormData({ position: "", min_salary: "", suggested_salary: "", max_salary: "", description: "" });
      setIsAdding(false);
      setEditingId(null);
      await loadSuggestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error saving suggestion");
    }
  }

  const handleEdit = (suggestion: SalarySuggestion) => {
    setFormData({
      position: suggestion.position,
      min_salary: String(suggestion.min_salary),
      suggested_salary: String(suggestion.suggested_salary),
      max_salary: String(suggestion.max_salary),
      description: suggestion.description || "",
    });
    setEditingId(suggestion.id);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-slate-500">Loading salary suggestions...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <DollarSign className="w-5 h-5 text-blue-600" />
          <h3 className="font-semibold text-slate-900">Salary Suggestions by Position</h3>
        </div>
        <button
          onClick={() => {
            setIsAdding(true);
            setFormData({ position: "", min_salary: "", suggested_salary: "", max_salary: "", description: "" });
          }}
          className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Add Suggestion
        </button>
      </div>

      {error && <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>}

      {/* Add/Edit Form */}
      {(isAdding || editingId) && (
        <div className="bg-slate-50 border border-blue-200 rounded-lg p-4 space-y-3">
          <input
            type="text"
            placeholder="Position Title"
            value={formData.position}
            onChange={(e) => setFormData({ ...formData, position: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              placeholder="Min Salary"
              value={formData.min_salary}
              onChange={(e) => setFormData({ ...formData, min_salary: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
            <input
              type="number"
              placeholder="Suggested"
              value={formData.suggested_salary}
              onChange={(e) => setFormData({ ...formData, suggested_salary: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
            <input
              type="number"
              placeholder="Max Salary"
              value={formData.max_salary}
              onChange={(e) => setFormData({ ...formData, max_salary: e.target.value })}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="Description"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => {
                setIsAdding(false);
                setEditingId(null);
                setFormData({ position: "", min_salary: "", suggested_salary: "", max_salary: "", description: "" });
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

      {/* Suggestions List */}
      <div className="grid gap-3">
        {suggestions.length === 0 ? (
          <div className="text-center py-8 text-slate-500">No salary suggestions yet</div>
        ) : (
          suggestions.map((suggestion) => (
            <div
              key={suggestion.id}
              className="bg-white border border-slate-200 rounded-lg p-4 hover:shadow-sm transition"
            >
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h4 className="font-semibold text-slate-900">{suggestion.position}</h4>
                  {suggestion.description && (
                    <p className="text-sm text-slate-500">{suggestion.description}</p>
                  )}
                </div>
                <button
                  onClick={() => handleEdit(suggestion)}
                  className="p-2 text-slate-500 hover:text-blue-600 transition"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center justify-between text-sm">
                <div className="space-y-1">
                  <div>
                    <span className="text-slate-500">Min: </span>
                    <span className="font-semibold text-slate-900">
                      LKR {suggestion.min_salary.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Suggested: </span>
                    <span className="font-semibold text-blue-600">
                      LKR {suggestion.suggested_salary.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Max: </span>
                    <span className="font-semibold text-slate-900">
                      LKR {suggestion.max_salary.toLocaleString()}
                    </span>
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
