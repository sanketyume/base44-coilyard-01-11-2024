
import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import ImageUpload from "./ImageUpload";
import { Building, Plus, Save, Truck, Edit2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

// Main component to manage company branding and suppliers
export default function BrandingManager() {
  return (
    <div className="space-y-8">
      <CompanyProfileManager />
      <SupplierManager />
    </div>
  );
}

// Component to manage the main Company Profile
function CompanyProfileManager() {
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState({ company_name: '', company_logo_url: '', developer_name: 'Datanimics Technologies', platform_name: 'Industri Fusion' });

  const { data: profileData } = useQuery({
    queryKey: ['companyProfile'],
    queryFn: async () => {
      const results = await base44.entities.CompanyProfile.list();
      return results[0] || null;
    },
    onSuccess: (data) => {
      if (data) setProfile(data);
    },
    staleTime: 15 * 60 * 1000, // 15 minutes - rarely changes
    cacheTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 2,
  });

  const mutation = useMutation({
    mutationFn: (data) => {
      if (profileData?.id) {
        return base44.entities.CompanyProfile.update(profileData.id, data);
      }
      return base44.entities.CompanyProfile.create(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companyProfile'] });
    }
  });

  const handleSave = () => mutation.mutate(profile);

  const handleChange = (field, value) => setProfile((p) => ({ ...p, [field]: value }));

  return (
    <Card className="shadow-lg border-none">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building className="w-5 h-5 text-blue-900" /> 
          My Company Profile
        </CardTitle>
        <CardDescription>Set your main company logo, name, and footer branding for the application.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid md:grid-cols-2 gap-6 items-start">
          <ImageUpload label="Company Logo" value={profile.company_logo_url} onChange={(url) => handleChange('company_logo_url', url)} />
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Company Name</Label>
              <Input value={profile.company_name} onChange={(e) => handleChange('company_name', e.target.value)} placeholder="Your Company Inc." />
            </div>
          </div>
        </div>
        <div className="border-t pt-6 space-y-4">
          <h3 className="text-md font-semibold text-slate-800">Footer Configuration</h3>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label>Developer Name</Label>
              <Input value={profile.developer_name} onChange={(e) => handleChange('developer_name', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Platform Name</Label>
              <Input value={profile.platform_name} onChange={(e) => handleChange('platform_name', e.target.value)} />
            </div>
          </div>
        </div>
      </CardContent>
      <CardFooter>
        <Button onClick={handleSave} disabled={mutation.isPending} className="bg-blue-900 hover:bg-blue-800">
          <Save className="w-4 h-4 mr-2" /> 
          {mutation.isPending ? 'Saving...' : 'Save Branding Settings'}
        </Button>
      </CardFooter>
    </Card>
  );
}

// Component to manage Suppliers with logos
function SupplierManager() {
  const queryClient = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [formState, setFormState] = useState({ name: '', logo_url: '' });

  const { data: suppliers = [] } = useQuery({ 
    queryKey: ['suppliers'], 
    queryFn: () => base44.entities.Supplier.list(),
    staleTime: 10 * 60 * 1000,
    cacheTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 2,
  });

  const createMutation = useMutation({ 
    mutationFn: (data) => base44.entities.Supplier.create(data), 
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setShowDialog(false);
    } 
  });
  
  const updateMutation = useMutation({ 
    mutationFn: ({ id, data }) => base44.entities.Supplier.update(id, data), 
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setShowDialog(false);
    } 
  });
  
  const deleteMutation = useMutation({ 
    mutationFn: (id) => base44.entities.Supplier.delete(id), 
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['suppliers'] }) 
  });

  const handleOpenDialog = (supplier = null) => {
    setEditingSupplier(supplier);
    setFormState(supplier ? { ...supplier } : { name: '', logo_url: '' });
    setShowDialog(true);
  };

  const handleSave = () => {
    if (editingSupplier) {
      updateMutation.mutate({ id: editingSupplier.id, data: formState });
    } else {
      createMutation.mutate(formState);
    }
  };

  return (
    <Card className="shadow-lg border-none">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-orange-700" />
            Supplier Master
          </CardTitle>
          <CardDescription className="mt-2">Manage supplier information and logos</CardDescription>
        </div>
        <Button size="sm" onClick={() => handleOpenDialog()} className="bg-blue-900 hover:bg-blue-800">
          <Plus className="w-4 h-4 mr-2" />
          Add Supplier
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-100 border-b">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Logo</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Supplier Name</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-slate-600 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {suppliers.map((supplier) => (
                <tr key={supplier.id} className="hover:bg-slate-50">
                  <td className="px-6 py-4">
                    <img 
                      src={supplier.logo_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(supplier.name)}&background=random`} 
                      alt={supplier.name} 
                      className="w-12 h-12 rounded-md object-contain bg-white border"
                    />
                  </td>
                  <td className="px-6 py-4 font-semibold text-slate-900">{supplier.name}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleOpenDialog(supplier)}>
                        <Edit2 className="w-3 h-3" />
                      </Button>
                      <Button 
                        size="sm" 
                        variant="outline" 
                        className="text-red-600 hover:text-red-700" 
                        onClick={() => deleteMutation.mutate(supplier.id)}
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingSupplier ? 'Edit' : 'Add'} Supplier</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <ImageUpload 
              label="Supplier Logo" 
              value={formState.logo_url} 
              onChange={(url) => setFormState((s) => ({ ...s, logo_url: url }))} 
            />
            <div className="space-y-2">
              <Label>Supplier Name *</Label>
              <Input 
                value={formState.name} 
                onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))} 
                placeholder="e.g., Steel Suppliers Inc."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleSave} 
              disabled={!formState.name}
              className="bg-blue-900 hover:bg-blue-800"
            >
              {editingSupplier ? 'Update' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
