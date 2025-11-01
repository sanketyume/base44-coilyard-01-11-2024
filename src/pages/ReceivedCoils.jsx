
import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Package,
  MapPin,
  Search,
  CheckCircle,
  AlertCircle,
  Filter,
  Camera,
  Layers
} from "lucide-react";
import { differenceInDays, format } from "date-fns";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import BarcodeScannerDialog from "@/components/barcode/BarcodeScannerDialog"; // Corrected path
// Assuming getCoilIdFromBarcode is a utility function, ensure its path is correct
// import { getCoilIdFromBarcode } from '../components/utils/barcodeParser'; // Not used for placeholder IDs, keeping for completeness if needed elsewhere later

export default function ReceivedCoils() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [message, setMessage] = useState(null);
  const [selectedCoil, setSelectedCoil] = useState(null);
  const [showAssignDialog, setShowAssignDialog] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState('');
  const [showPlaceholderScanner, setShowPlaceholderScanner] = useState(false);

  const { data: coils = [] } = useQuery({
    queryKey: ['received-coils'],
    queryFn: () => base44.entities.Coil.filter({ status: 'incoming' }),
    staleTime: 2 * 60 * 1000,
    cacheTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 2,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
    onError: (error) => {
      console.error('Error loading received coils:', error);
      setMessage({ type: 'error', text: 'Failed to load received coils. Please refresh.' });
    }
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: () => base44.entities.Customer.list(),
    staleTime: 10 * 60 * 1000,
    cacheTime: 15 * 60 * 1000,
  });

  const { data: inspections = [] } = useQuery({
    queryKey: ['incoming-inspections'],
    queryFn: () => base44.entities.CoilInspection.filter({ inspection_type: 'incoming' }),
    staleTime: 2 * 60 * 1000,
    cacheTime: 5 * 60 * 1000,
  });

  const { data: stackingPositions = [] } = useQuery({
    queryKey: ['stackingPositions'],
    queryFn: () => base44.entities.StackingPosition.list(),
    staleTime: 2 * 60 * 1000,
    cacheTime: 5 * 60 * 1000,
  });

  // Get available empty positions
  const availablePositions = stackingPositions.filter(pos =>
    pos.is_active && pos.is_visible && !pos.coil_barcode
  );

  // Filter coils
  const filteredCoils = coils.filter(coil => {
    const matchesSearch = !searchQuery ||
      coil.barcode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      coil.coil_type?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      coil.supplier?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesPriority = priorityFilter === 'all' || coil.priority === priorityFilter;

    return matchesSearch && matchesPriority;
  });

  const getCustomerName = (customerId) => {
    const customer = customers.find(c => c.id === customerId);
    return customer?.name || 'N/A';
  };

  const getInspectionStatus = (coilBarcode) => {
    const inspection = inspections.find(i => i.coil_barcode === coilBarcode);
    return inspection?.overall_status || 'Pending';
  };

  const getDaysIncoming = (receivedDate) => {
    if (!receivedDate) return 0;
    return differenceInDays(new Date(), new Date(receivedDate));
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'urgent': return 'bg-red-100 text-red-800 border-red-300';
      case 'high': return 'bg-orange-100 text-orange-800 border-orange-300';
      case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      default: return 'bg-blue-100 text-blue-800 border-blue-300';
    }
  };

  const getInspectionColor = (status) => {
    switch (status) {
      case 'Pass': return 'bg-emerald-100 text-emerald-800';
      case 'Pass with Remarks': return 'bg-yellow-100 text-yellow-800';
      case 'Fail': return 'bg-red-100 text-red-800';
      case 'Quarantined': return 'bg-purple-100 text-purple-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  const handleAssignClick = (coil) => {
    setSelectedCoil(coil);
    setSelectedPosition(''); // Reset selected position when dialog opens
    setShowAssignDialog(true);
    setMessage(null); // Clear any previous general page messages
  };

  const handlePlaceholderScanned = (barcode) => {
    const scannedPlaceholderId = barcode.trim();
    setShowPlaceholderScanner(false);

    const foundPosition = availablePositions.find(pos => pos.placeholder_id === scannedPlaceholderId);

    if (foundPosition) {
      setSelectedPosition(foundPosition.id);
      setMessage({
        type: 'success',
        text: `✓ Placeholder ${scannedPlaceholderId} scanned successfully`
      });
      setTimeout(() => setMessage(null), 3000);
    } else {
      setMessage({
        type: 'error',
        text: `Placeholder ${scannedPlaceholderId} not found or not available.`
      });
    }
  };

  const assignMutation = useMutation({
    mutationFn: async ({ coil, positionId }) => {
      const stackingPosition = stackingPositions.find(p => p.id === positionId);
      if (!stackingPosition) throw new Error('Position not found');

      if (stackingPosition.coil_barcode) {
        throw new Error(`Position ${stackingPosition.placeholder_id} is already occupied`);
      }

      // Find the primary ground location to check interlock setting
      const allLocations = await base44.entities.StorageLocation.list();
      const primaryGroundLocation = allLocations.find(loc => loc.id === stackingPosition.primary_ground_location_id);

      // Validate layer dependencies ONLY if interlock is enforced
      // Layer interlock is enforced if enforce_layer_interlock is true or if it's undefined/null (default to true).
      // It's explicitly NOT enforced only if enforce_layer_interlock is set to false.
      if (primaryGroundLocation?.enforce_layer_interlock !== false) {
        if (stackingPosition.layer > 1) {
          // Fetch all stacking positions to get their current occupied status, as the `stackingPositions` in state
          // might be stale (e.g., if another user just assigned a coil).
          const allCurrentStackingPositions = await base44.entities.StackingPosition.list();
          
          // Identify supporting positions in the layer directly below
          const supportingPositions = allCurrentStackingPositions.filter(pos => 
            // Check if the current position's `supported_by_ground_location_ids` includes the ground location of the position below
            stackingPosition.supported_by_ground_location_ids.includes(pos.primary_ground_location_id) &&
            // Ensure the supporting position is in the layer directly below
            pos.layer === stackingPosition.layer - 1
          );
          
          // Check if all identified supporting positions are occupied by a coil
          const allSupportsOccupied = supportingPositions.every(pos => pos.coil_barcode);
          if (!allSupportsOccupied) {
            const emptySupports = supportingPositions
                                  .filter(pos => !pos.coil_barcode)
                                  .map(pos => pos.placeholder_id)
                                  .join(', ');
            throw new Error(`Cannot assign to Layer ${stackingPosition.layer}. Lower layer positions must be filled first. Missing: ${emptySupports} (Layer interlock is enforced for this location)`);
          }
        }
      }

      // Update stacking position
      await base44.entities.StackingPosition.update(stackingPosition.id, {
        coil_barcode: coil.barcode
      });

      // Update coil
      await base44.entities.Coil.update(coil.id, {
        current_stacking_position_id: stackingPosition.id,
        storage_location: stackingPosition.primary_ground_location_code,
        status: 'in_yard', // Change status from 'incoming' to 'in_yard'
        last_moved_date: new Date().toISOString()
      });

      // Log movement
      await base44.entities.CoilMovement.create({
        coil_barcode: coil.barcode,
        from_location: 'Incoming Area', // Or a more specific default
        to_location: stackingPosition.placeholder_id,
        movement_type: 'receipt',
        movement_date: new Date().toISOString(),
        moved_by: 'user', // Assuming this is handled by backend or context
        reason: `Assigned from Received Coils to ${stackingPosition.placeholder_id}`
      });

      return { coilBarcode: coil.barcode, positionId: stackingPosition.placeholder_id };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['stackingPositions'] });
      queryClient.invalidateQueries({ queryKey: ['coils'] }); // General coils query
      queryClient.invalidateQueries({ queryKey: ['received-coils'] }); // Specifically for this page
      queryClient.invalidateQueries({ queryKey: ['movements'] }); // Invalidate movements for the new log
      setMessage({
        type: 'success',
        text: `✓ Coil ${result.coilBarcode} assigned to position ${result.positionId}`
      });
      setShowAssignDialog(false);
      setSelectedCoil(null);
      setSelectedPosition('');
      setTimeout(() => setMessage(null), 5000); // Clear success message after 5 seconds
    },
    onError: (error) => {
      setMessage({ type: 'error', text: error.message });
      setTimeout(() => setMessage(null), 5000); // Clear error message after 5 seconds
    }
  });

  const handleAssignSubmit = () => {
    if (!selectedPosition) {
      setMessage({ type: 'error', text: 'Please select a position.' });
      return;
    }
    if (!selectedCoil) {
        setMessage({ type: 'error', text: 'No coil selected for assignment.' });
        return;
    }
    assignMutation.mutate({ coil: selectedCoil, positionId: selectedPosition });
  };

  return (
    <div className="p-6 lg:p-8 bg-slate-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900">Received Coils</h1>
          <p className="text-slate-600 mt-2">
            Coils awaiting storage assignment • Status: Incoming
          </p>
        </div>

        {message && (
          <Alert className={`mb-6 ${message.type === 'success' ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
            {message.type === 'success' ? (
              <CheckCircle className="h-4 w-4 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-600" />
            )}
            <AlertDescription className={message.type === 'success' ? 'text-emerald-900' : 'text-red-900'}>
              {message.text}
            </AlertDescription>
          </Alert>
        )}

        {/* Summary Cards */}
        <div className="grid md:grid-cols-4 gap-6 mb-8">
          <Card className="shadow-lg border-none bg-gradient-to-br from-blue-50 to-blue-100">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-600 mb-1">Total Received</p>
                  <p className="text-3xl font-bold text-blue-900">{filteredCoils.length}</p>
                  <p className="text-xs text-slate-600 mt-1">Awaiting assignment</p>
                </div>
                <Package className="w-12 h-12 text-blue-900 opacity-30" />
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-lg border-none bg-gradient-to-br from-emerald-50 to-emerald-100">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-600 mb-1">Inspected (Pass)</p>
                  <p className="text-3xl font-bold text-emerald-900">
                    {filteredCoils.filter(c => getInspectionStatus(c.barcode) === 'Pass').length}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">Ready for storage</p>
                </div>
                <CheckCircle className="w-12 h-12 text-emerald-900 opacity-30" />
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-lg border-none bg-gradient-to-br from-orange-50 to-orange-100">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-600 mb-1">High Priority</p>
                  <p className="text-3xl font-bold text-orange-900">
                    {filteredCoils.filter(c => c.priority === 'high' || c.priority === 'urgent').length}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">Need attention</p>
                </div>
                <AlertCircle className="w-12 h-12 text-orange-900 opacity-30" />
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-lg border-none bg-gradient-to-br from-purple-50 to-purple-100">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-600 mb-1">Total Weight</p>
                  <p className="text-3xl font-bold text-purple-900">
                    {filteredCoils.reduce((sum, c) => sum + (c.weight || 0), 0).toFixed(1)}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">Tons</p>
                </div>
                <Package className="w-12 h-12 text-purple-900 opacity-30" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="mb-6 shadow-lg border-none">
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input
                    placeholder="Search by barcode, type, or supplier..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-500" />
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Priority</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Coils List */}
        <Card className="shadow-lg border-none">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Received Coils List</span>
              <Link to={createPageUrl('StorageAssignment')}>
                <Button className="bg-blue-900 hover:bg-blue-800">
                  <MapPin className="w-4 h-4 mr-2" />
                  Go to Storage Assignment
                </Button>
              </Link>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-100 border-b">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Barcode</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Customer</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Weight</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Type</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Priority</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Inspection</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Days</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Received</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-600 uppercase">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredCoils.length > 0 ? (
                    filteredCoils.map((coil) => (
                      <tr key={coil.id} className="hover:bg-slate-50">
                        <td className="px-6 py-4">
                          <div>
                            <p className="font-mono font-bold text-slate-900">{coil.barcode}</p>
                            {coil.mes_reference && (
                              <p className="text-xs text-slate-500">MES: {coil.mes_reference}</p>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-slate-900">{getCustomerName(coil.customer_id)}</p>
                          {coil.destination_address && (
                            <p className="text-xs text-slate-500">{coil.destination_address.substring(0, 30)}...</p>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-semibold text-slate-900">{coil.weight} t</p>
                          {coil.width && coil.thickness && (
                            <p className="text-xs text-slate-500">{coil.thickness}x{coil.width}</p>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-slate-900">{coil.coil_type || 'N/A'}</p>
                          {coil.supplier && (
                            <p className="text-xs text-slate-500">{coil.supplier}</p>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <Badge className={getPriorityColor(coil.priority)}>
                            {coil.priority}
                          </Badge>
                        </td>
                        <td className="px-6 py-4">
                          <Badge className={getInspectionColor(getInspectionStatus(coil.barcode))}>
                            {getInspectionStatus(coil.barcode)}
                          </Badge>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`font-medium ${
                            getDaysIncoming(coil.received_date) > 7 ? 'text-orange-600' : 'text-slate-900'
                          }`}>
                            {getDaysIncoming(coil.received_date)} days
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-slate-600">
                          {coil.received_date ? format(new Date(coil.received_date), 'MMM d, yyyy') : 'N/A'}
                        </td>
                        <td className="px-6 py-4">
                          <Button
                            size="sm"
                            onClick={() => handleAssignClick(coil)}
                            className="bg-blue-900 hover:bg-blue-800"
                          >
                            <MapPin className="w-3 h-3 mr-1" />
                            Assign
                          </Button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="9" className="px-6 py-12 text-center">
                        <Package className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                        <p className="text-slate-500">No received coils found</p>
                        <p className="text-sm text-slate-400 mt-1">
                          All coils have been assigned to storage or no coils match your filters
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Assignment Dialog */}
      <Dialog open={showAssignDialog} onOpenChange={setShowAssignDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Layers className="w-5 h-5" />
              Assign Coil to Position
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {message && message.type === 'error' && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{message.text}</AlertDescription>
              </Alert>
            )}

            {message && message.type === 'success' && (
              <Alert className="bg-emerald-50 border-emerald-200">
                <CheckCircle className="h-4 w-4 text-emerald-600" />
                <AlertDescription className="text-emerald-900">{message.text}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <p className="text-sm text-slate-600">Coil:</p>
              <div className="bg-blue-50 p-3 rounded-lg">
                <Badge className="bg-blue-900 text-white text-base px-4 py-2">
                  {selectedCoil?.barcode}
                </Badge>
                <div className="mt-2 text-sm text-slate-700">
                  <p>Weight: {selectedCoil?.weight} tons</p>
                  {selectedCoil?.coil_type && <p>Type: {selectedCoil.coil_type}</p>}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Select Position *</Label>
              <Select value={selectedPosition} onValueChange={setSelectedPosition}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a stacking position..." />
                </SelectTrigger>
                <SelectContent>
                  {availablePositions.length > 0 ? (
                    availablePositions.map(pos => (
                      <SelectItem key={pos.id} value={pos.id}>
                        {pos.placeholder_id} - Layer {pos.layer} ({pos.bay}, {pos.zone})
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value="none" disabled>No empty positions available</SelectItem>
                  )}
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-500">
                {availablePositions.length} empty positions available
              </p>
            </div>

            {/* Placeholder Scanning Section */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">Or Scan Placeholder ID</Label>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-xs text-blue-900 mb-3">
                  <strong>📍 Quick Scan:</strong> Scan the barcode on the placeholder sign to select it instantly.
                </p>
                <div className="flex gap-2">
                  <Input
                    placeholder="Or type placeholder ID (e.g., AB-01-01-L1)"
                    value={selectedPosition ? availablePositions.find(p => p.id === selectedPosition)?.placeholder_id || '' : ''}
                    onChange={(e) => {
                      const typedId = e.target.value.trim();
                      const foundPos = availablePositions.find(p => p.placeholder_id === typedId);
                      if (foundPos) {
                        setSelectedPosition(foundPos.id);
                        setMessage({ type: 'success', text: `✓ Position found: ${foundPos.placeholder_id}` });
                        setTimeout(() => setMessage(null), 3000);
                      } else {
                        if (!typedId) setSelectedPosition(''); // Clear if input doesn't match any position
                      }
                    }}
                    className="flex-grow"
                  />
                  <Button
                    variant="outline"
                    onClick={() => {
                      setMessage(null); // Clear any dialog-specific messages before opening scanner
                      setShowPlaceholderScanner(true);
                    }}
                    className="border-2 border-blue-600 text-blue-600 hover:bg-blue-50"
                    size="icon"
                  >
                    <Camera className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAssignDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAssignSubmit}
              disabled={!selectedPosition || assignMutation.isPending}
              className="bg-blue-900 hover:bg-blue-800"
            >
              <MapPin className="w-4 h-4 mr-2" />
              {assignMutation.isPending ? 'Assigning...' : 'Assign to Position'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Placeholder Scanner Dialog */}
      <BarcodeScannerDialog
        isOpen={showPlaceholderScanner}
        onClose={() => setShowPlaceholderScanner(false)}
        onScan={handlePlaceholderScanned}
        title="Scan Placeholder ID"
      />
    </div>
  );
}
