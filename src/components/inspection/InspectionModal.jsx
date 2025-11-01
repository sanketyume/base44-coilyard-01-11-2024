import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClipboardCheck, CheckCircle, AlertTriangle } from "lucide-react";

export default function InspectionModal({ 
  isOpen, 
  onClose, 
  onSave, 
  inspectionCategories = [], 
  inspectionPoints = [], 
  initialInspectionState = null,
  inspectionType = "incoming",
  isSaving = false
}) {
  const [inspectionState, setInspectionState] = useState({
    overall_status: 'Pass',
    general_remarks: '',
    results: {}
  });

  // Initialize inspection state when modal opens - ONLY ONCE
  useEffect(() => {
    if (!isOpen) return; // Don't run if modal is closed
    
    if (initialInspectionState && Object.keys(initialInspectionState.results || {}).length > 0) {
      setInspectionState(initialInspectionState);
    } else {
      // Initialize all points as unchecked (Not OK)
      const initialResults = {};
      inspectionPoints.forEach(point => {
        initialResults[point.id] = {
          checked: false,
          status: 'Not OK',
          remarks: ''
        };
      });
      setInspectionState({
        overall_status: 'Pass',
        general_remarks: '',
        results: initialResults
      });
    }
  }, [isOpen]); // Only depend on isOpen, not on inspectionPoints to avoid re-initialization

  // Group inspection points by category - memoize to prevent recalculation
  const inspectionChecklist = React.useMemo(() => {
    return inspectionCategories
      .filter(cat => cat.type === inspectionType && cat.is_active)
      .map(cat => ({
        ...cat,
        points: inspectionPoints.filter(p => p.category_id === cat.id && p.is_active)
      }))
      .filter(cat => cat.points.length > 0);
  }, [inspectionCategories, inspectionPoints, inspectionType]);

  const handleCheckboxChange = (pointId, checked) => {
    setInspectionState(prev => ({
      ...prev,
      results: {
        ...prev.results,
        [pointId]: {
          ...prev.results[pointId],
          checked,
          status: checked ? 'OK' : 'Not OK'
        }
      }
    }));
  };

  const handleRemarksChange = (pointId, remarks) => {
    setInspectionState(prev => ({
      ...prev,
      results: {
        ...prev.results,
        [pointId]: {
          ...prev.results[pointId],
          remarks
        }
      }
    }));
  };

  const handleSave = () => {
    onSave(inspectionState);
  };

  // Calculate statistics - memoize to prevent recalculation
  const { totalPoints, checkedPoints, completionRate } = React.useMemo(() => {
    const total = inspectionPoints.filter(p => {
      const category = inspectionCategories.find(c => c.id === p.category_id);
      return category && category.type === inspectionType && category.is_active && p.is_active;
    }).length;

    const checked = Object.values(inspectionState.results).filter(r => r.checked).length;
    const rate = total > 0 ? Math.round((checked / total) * 100) : 0;

    return { totalPoints: total, checkedPoints: checked, completionRate: rate };
  }, [inspectionState.results, inspectionPoints, inspectionCategories, inspectionType]);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-blue-900" />
            {inspectionType === 'incoming' ? 'Incoming' : 'Outgoing'} Inspection Checklist
          </DialogTitle>
        </DialogHeader>

        {/* Progress Indicator */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-blue-900">Inspection Progress</span>
            <Badge variant={completionRate === 100 ? "default" : "secondary"} className="bg-blue-900 text-white">
              {checkedPoints} / {totalPoints} Checked
            </Badge>
          </div>
          <div className="w-full bg-slate-200 rounded-full h-2.5">
            <div 
              className="bg-blue-900 h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${completionRate}%` }}
            ></div>
          </div>
          <p className="text-xs text-blue-700 mt-2">
            ✓ Check the box for each inspection point that passes. Add remarks for any issues.
          </p>
        </div>

        {/* Inspection Categories and Points */}
        <div className="flex-1 overflow-y-auto pr-2">
          {inspectionChecklist.length > 0 ? (
            <Accordion type="multiple" defaultValue={inspectionChecklist.map(c => c.id)} className="w-full">
              {inspectionChecklist.map(category => (
                <AccordionItem key={category.id} value={category.id} className="border rounded-lg mb-3 overflow-hidden">
                  <AccordionTrigger className="px-4 py-3 hover:bg-slate-50 hover:no-underline">
                    <div className="flex items-center justify-between w-full pr-2">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                          <span className="text-sm font-bold text-blue-900">{category.points.length}</span>
                        </div>
                        <div className="text-left">
                          <div className="font-semibold text-slate-900">{category.name}</div>
                          {category.description && (
                            <div className="text-xs text-slate-500">{category.description}</div>
                          )}
                        </div>
                      </div>
                      <Badge variant="outline" className="mr-2">
                        {category.points.filter(p => inspectionState.results[p.id]?.checked).length} / {category.points.length}
                      </Badge>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-4 pb-4 pt-2 bg-slate-50">
                    <div className="space-y-3">
                      {category.points.map(point => {
                        const isChecked = inspectionState.results[point.id]?.checked || false;
                        const remarks = inspectionState.results[point.id]?.remarks || '';

                        return (
                          <div 
                            key={point.id} 
                            className={`p-3 rounded-lg border-2 transition-all ${
                              isChecked 
                                ? 'border-emerald-500 bg-emerald-50' 
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className="pt-1">
                                <Checkbox
                                  id={`point-${point.id}`}
                                  checked={isChecked}
                                  onCheckedChange={(checked) => handleCheckboxChange(point.id, checked)}
                                  className="w-5 h-5"
                                />
                              </div>
                              <div className="flex-1">
                                <Label 
                                  htmlFor={`point-${point.id}`} 
                                  className={`font-medium cursor-pointer ${isChecked ? 'text-emerald-900' : 'text-slate-900'}`}
                                >
                                  {point.name}
                                  {isChecked && <CheckCircle className="inline-block w-4 h-4 ml-2 text-emerald-600" />}
                                </Label>
                                {point.description && (
                                  <p className="text-xs text-slate-500 mt-1">{point.description}</p>
                                )}
                                
                                {/* Remarks input */}
                                <div className="mt-2">
                                  <Textarea
                                    placeholder={isChecked ? "Optional remarks..." : "⚠️ Please specify the issue..."}
                                    value={remarks}
                                    onChange={(e) => handleRemarksChange(point.id, e.target.value)}
                                    className={`text-sm h-16 ${!isChecked ? 'border-orange-300 bg-orange-50' : ''}`}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          ) : (
            <div className="text-center py-12 text-slate-400">
              <ClipboardCheck className="w-16 h-16 mx-auto mb-4 opacity-30" />
              <p className="text-sm">No inspection criteria configured for {inspectionType} inspections.</p>
              <p className="text-xs mt-2">Please configure inspection categories and points in the Masters page.</p>
            </div>
          )}
        </div>

        {/* Overall Status and General Remarks */}
        <div className="border-t pt-4 space-y-4 bg-white">
          <div className="space-y-2">
            <Label className="text-md font-semibold">Overall Inspection Status *</Label>
            <Select 
              value={inspectionState.overall_status} 
              onValueChange={(value) => setInspectionState(prev => ({ ...prev, overall_status: value }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Pass">✓ Pass</SelectItem>
                <SelectItem value="Pass with Remarks">⚠ Pass with Remarks</SelectItem>
                <SelectItem value="Fail">✗ Fail</SelectItem>
                {inspectionType === 'incoming' && <SelectItem value="Quarantined">🔒 Quarantined</SelectItem>}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-md font-semibold">General Remarks</Label>
            <Textarea
              placeholder="Overall comments about the inspection..."
              value={inspectionState.general_remarks}
              onChange={(e) => setInspectionState(prev => ({ ...prev, general_remarks: e.target.value }))}
              className="h-20"
            />
          </div>
        </div>

        <DialogFooter className="border-t pt-4">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button 
            onClick={handleSave} 
            disabled={isSaving}
            className="bg-blue-900 hover:bg-blue-800"
          >
            {isSaving ? 'Saving...' : 'Save Inspection'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}