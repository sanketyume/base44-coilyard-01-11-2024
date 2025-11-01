
import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Edit2, Trash2, Users } from "lucide-react";
import ImageUpload from "../branding/ImageUpload";

export default function CustomerManager() {
  const queryClient = useQueryClient();
  const [showDialog, setShowDialog] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [formState, setFormState] = useState({ name: '', address: '', contact_person: '', email: '', phone: '', logo_url: '' });

  const { data: customers = [] } = useQuery({ 
    queryKey: ['customers'], 
    queryFn: () => base44.entities.Customer.list(),
    staleTime: 10 * 60 * 1000, // 10 minutes - customer data changes infrequently
    cacheTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 2,
  });

  const createMutation = useMutation({ 
    mutationFn: (data) => base44.entities.Customer.create(data), 
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setShowDialog(false);
    } 
  });
  
  const updateMutation = useMutation({ 
    mutationFn: ({ id, data }) => base44.entities.Customer.update(id, data), 
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setShowDialog(false);
    } 
  });
  
  const deleteMutation = useMutation({ 
    mutationFn: (id) => base44.entities.Customer.delete(id), 
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['customers'] }) 
  });

  const handleOpenDialog = (customer = null) => {
    setEditingCustomer(customer);
    setFormState(customer ? { ...customer } : { name: '', address: '', contact_person: '', email: '', phone: '', logo_url: '' });
    setShowDialog(true);
  };

  const handleSave = () => {
    if (editingCustomer) {
      updateMutation.mutate({ id: editingCustomer.id, data: formState });
    } else {
      createMutation.mutate(formState);
    }
  };

  return (
    <>
      <Card className="shadow-lg border-none">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-900" />
              Customer Master Data
            </CardTitle>
            <p className="text-sm text-slate-500 mt-2">Manage all customer accounts and contact information</p>
          </div>
          <Button onClick={() => handleOpenDialog()} className="bg-blue-900 hover:bg-blue-800">
            <Plus className="w-4 h-4 mr-2" />
            Add Customer
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-100 border-b">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Logo</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Customer Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Contact Person</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Email</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Phone</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Address</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-slate-600 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {customers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <img 
                        src={customer.logo_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(customer.name)}&background=random`} 
                        alt={customer.name} 
                        className="w-12 h-12 rounded-md object-contain bg-white border"
                      />
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-900">{customer.name}</td>
                    <td className="px-6 py-4 text-slate-600">{customer.contact_person || '-'}</td>
                    <td className="px-6 py-4 text-slate-600">{customer.email || '-'}</td>
                    <td className="px-6 py-4 text-slate-600">{customer.phone || '-'}</td>
                    <td className="px-6 py-4 text-slate-600 max-w-xs truncate">{customer.address}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => handleOpenDialog(customer)}>
                          <Edit2 className="w-3 h-3" />
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          className="text-red-600 hover:text-red-700" 
                          onClick={() => deleteMutation.mutate(customer.id)}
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
      </Card>

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingCustomer ? 'Edit' : 'Add'} Customer</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <ImageUpload 
              label="Customer Logo" 
              value={formState.logo_url} 
              onChange={(url) => setFormState((s) => ({ ...s, logo_url: url }))} 
            />
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Customer Name *</Label>
                <Input 
                  value={formState.name} 
                  onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))} 
                  placeholder="e.g., ABC Industries"
                />
              </div>
              <div className="space-y-2">
                <Label>Contact Person</Label>
                <Input 
                  value={formState.contact_person} 
                  onChange={(e) => setFormState((s) => ({ ...s, contact_person: e.target.value }))} 
                  placeholder="e.g., John Smith"
                />
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Email</Label>
                <Input 
                  type="email"
                  value={formState.email} 
                  onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))} 
                  placeholder="e.g., contact@customer.com"
                />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input 
                  value={formState.phone} 
                  onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))} 
                  placeholder="e.g., +1 234 567 8900"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Address *</Label>
              <Input 
                value={formState.address} 
                onChange={(e) => setFormState((s) => ({ ...s, address: e.target.value }))} 
                placeholder="Full shipping address"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleSave} 
              disabled={!formState.name || !formState.address}
              className="bg-blue-900 hover:bg-blue-800"
            >
              {editingCustomer ? 'Update' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
