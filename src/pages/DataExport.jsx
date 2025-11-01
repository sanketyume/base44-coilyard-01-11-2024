import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Download, Database, CheckCircle, Loader2, AlertCircle, Code, FileJson } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

export default function DataExport() {
  const [selectedEntities, setSelectedEntities] = useState([]);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState(null);
  const [isExportingAPI, setIsExportingAPI] = useState(false);

  // Define all entities with their schemas and relationships
  const entities = [
    { 
      name: 'Coil', 
      tableName: 'Coils',
      description: 'All coil records with full details',
      schema: {
        barcode: { type: 'string', required: true, unique: true, description: 'Unique barcode identifier' },
        coil_type: { type: 'string', description: 'Type/grade of the coil' },
        weight: { type: 'number', required: true, description: 'Weight in tons' },
        width: { type: 'number', description: 'Width in mm' },
        thickness: { type: 'number', description: 'Thickness in mm' },
        diameter: { type: 'number', description: 'Diameter in mm' },
        status: { type: 'string', enum: ['incoming', 'in_yard', 'in_process', 'outgoing', 'shipped'], default: 'incoming' },
        current_stacking_position_id: { type: 'string', foreignKey: 'StackingPosition.id', description: 'Current position ID' },
        storage_location: { type: 'string', description: 'DEPRECATED - use current_stacking_position_id' },
        supplier: { type: 'string', description: 'Supplier name' },
        received_date: { type: 'datetime', description: 'Receipt timestamp' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
        destination_address: { type: 'string', description: 'Final destination address' },
        mes_reference: { type: 'string', description: 'MES system reference' },
        last_moved_date: { type: 'datetime', description: 'Last movement timestamp' },
        heat_number: { type: 'string', description: 'Heat number for traceability' },
        shipment_id: { type: 'string', foreignKey: 'Shipment.id', description: 'Assigned shipment ID' },
        customer_id: { type: 'string', foreignKey: 'Customer.id', description: 'Customer ID' }
      },
      relationships: [
        { field: 'current_stacking_position_id', references: 'StackingPosition', type: 'many-to-one' },
        { field: 'shipment_id', references: 'Shipment', type: 'many-to-one' },
        { field: 'customer_id', references: 'Customer', type: 'many-to-one' }
      ]
    },
    { 
      name: 'StorageLocation', 
      tableName: 'StorageLocations',
      description: 'Ground-level storage location definitions',
      schema: {
        location_code: { type: 'string', required: true, unique: true, description: 'Unique location code (e.g., A-01-01)' },
        bay: { type: 'string', required: true, description: 'Bay name' },
        zone: { type: 'string', required: true, description: 'Zone/area name' },
        row_num: { type: 'number', description: 'Row number in grid' },
        col_num: { type: 'number', description: 'Column number in grid' },
        capacity_tons: { type: 'number', required: true, description: 'Maximum weight capacity in tons' },
        max_layers: { type: 'number', default: 3, description: 'Maximum stacking layers' },
        enforce_layer_interlock: { type: 'boolean', default: true, description: 'Enforce lower-layer-first rule' },
        is_active: { type: 'boolean', default: true, description: 'Location is active' },
        is_visible: { type: 'boolean', default: true, description: 'Location is visible in UI' },
        location_type: { type: 'string', enum: ['ground', 'rack', 'special'], default: 'ground' }
      },
      relationships: []
    },
    { 
      name: 'StackingPosition', 
      tableName: 'StackingPositions',
      description: 'Multi-layer stacking positions',
      schema: {
        placeholder_id: { type: 'string', required: true, unique: true, description: 'Unique placeholder ID (e.g., A-01-01-L2)' },
        layer: { type: 'number', required: true, description: 'Layer number (1=ground, 2, 3, etc.)' },
        type: { type: 'string', enum: ['ground', 'bridging'], default: 'ground', description: 'Position type' },
        coil_barcode: { type: 'string', foreignKey: 'Coil.barcode', description: 'Occupying coil barcode (null if empty)' },
        primary_ground_location_id: { type: 'string', required: true, foreignKey: 'StorageLocation.id' },
        primary_ground_location_code: { type: 'string', description: 'Primary location code for display' },
        supported_by_ground_location_ids: { type: 'array', items: 'string', description: 'IDs of supporting ground locations' },
        supported_by_ground_location_codes: { type: 'array', items: 'string', description: 'Codes for display' },
        bay: { type: 'string', description: 'Bay name (derived)' },
        zone: { type: 'string', description: 'Zone name (derived)' },
        is_active: { type: 'boolean', default: true },
        is_visible: { type: 'boolean', default: true }
      },
      relationships: [
        { field: 'coil_barcode', references: 'Coil', type: 'one-to-one' },
        { field: 'primary_ground_location_id', references: 'StorageLocation', type: 'many-to-one' }
      ]
    },
    { 
      name: 'CoilMovement', 
      tableName: 'CoilMovements',
      description: 'Complete movement history and audit trail',
      schema: {
        coil_barcode: { type: 'string', required: true, foreignKey: 'Coil.barcode' },
        from_location: { type: 'string', description: 'Source location' },
        to_location: { type: 'string', description: 'Destination location' },
        movement_type: { type: 'string', required: true, enum: ['receipt', 'shuffle', 'loading', 'return'] },
        movement_date: { type: 'datetime', required: true },
        moved_by: { type: 'string', description: 'User who performed movement' },
        reason: { type: 'string', description: 'Reason for movement' },
        remarks: { type: 'string', description: 'Additional remarks' }
      },
      relationships: [
        { field: 'coil_barcode', references: 'Coil', type: 'many-to-one' }
      ]
    },
    { 
      name: 'CoilType', 
      tableName: 'CoilTypes',
      description: 'Coil type master data',
      schema: {
        type_code: { type: 'string', required: true, unique: true },
        type_name: { type: 'string', required: true },
        grade: { type: 'string', description: 'Material grade' },
        typical_weight_range: { type: 'string', description: 'Typical weight range' },
        is_active: { type: 'boolean', default: true }
      },
      relationships: []
    },
    { 
      name: 'Customer', 
      tableName: 'Customers',
      description: 'Customer master data',
      schema: {
        name: { type: 'string', required: true },
        contact_person: { type: 'string' },
        email: { type: 'string', format: 'email' },
        phone: { type: 'string' },
        address: { type: 'string', required: true },
        logo_url: { type: 'string', format: 'uri' }
      },
      relationships: []
    },
    { 
      name: 'Supplier', 
      tableName: 'Suppliers',
      description: 'Supplier master data',
      schema: {
        name: { type: 'string', required: true },
        logo_url: { type: 'string', format: 'uri' }
      },
      relationships: []
    },
    { 
      name: 'Shipment', 
      tableName: 'Shipments',
      description: 'Outgoing shipment records',
      schema: {
        vehicle_number: { type: 'string', required: true },
        status: { type: 'string', required: true, enum: ['Planned', 'Loading', 'In Transit', 'Delivered', 'Cancelled'], default: 'Planned' },
        planned_shipment_date: { type: 'datetime' },
        actual_shipment_date: { type: 'datetime' },
        estimated_delivery_date: { type: 'date' },
        coil_barcodes: { type: 'array', items: 'string', description: 'List of coil barcodes' },
        total_weight: { type: 'number', description: 'Total weight of shipment' }
      },
      relationships: []
    },
    { 
      name: 'InspectionCategory', 
      tableName: 'InspectionCategories',
      description: 'Inspection category definitions',
      schema: {
        name: { type: 'string', required: true },
        description: { type: 'string' },
        type: { type: 'string', enum: ['incoming', 'outgoing'], default: 'incoming' },
        is_active: { type: 'boolean', default: true }
      },
      relationships: []
    },
    { 
      name: 'InspectionPoint', 
      tableName: 'InspectionPoints',
      description: 'Inspection checkpoint definitions',
      schema: {
        category_id: { type: 'string', required: true, foreignKey: 'InspectionCategory.id' },
        name: { type: 'string', required: true },
        description: { type: 'string' },
        is_active: { type: 'boolean', default: true }
      },
      relationships: [
        { field: 'category_id', references: 'InspectionCategory', type: 'many-to-one' }
      ]
    },
    { 
      name: 'CoilInspection', 
      tableName: 'CoilInspections',
      description: 'Incoming and outgoing inspection records',
      schema: {
        coil_barcode: { type: 'string', required: true, foreignKey: 'Coil.barcode' },
        shipment_id: { type: 'string', foreignKey: 'Shipment.id' },
        inspection_date: { type: 'datetime', required: true },
        inspection_type: { type: 'string', required: true, enum: ['incoming', 'outgoing'], default: 'incoming' },
        overall_status: { type: 'string', required: true, enum: ['Pass', 'Pass with Remarks', 'Fail', 'Quarantined'] },
        inspection_results: { 
          type: 'array', 
          items: {
            category_name: 'string',
            point_name: 'string',
            status: { enum: ['OK', 'Not OK', 'N/A'] },
            remarks: 'string'
          }
        },
        general_remarks: { type: 'string' },
        photo_urls: { type: 'array', items: 'string' }
      },
      relationships: [
        { field: 'coil_barcode', references: 'Coil', type: 'many-to-one' },
        { field: 'shipment_id', references: 'Shipment', type: 'many-to-one' }
      ]
    },
    { 
      name: 'StockTake', 
      tableName: 'StockTakes',
      description: 'Stock take and reconciliation records',
      schema: {
        stock_take_date: { type: 'datetime', required: true },
        location: { type: 'string' },
        bay: { type: 'string' },
        zone: { type: 'string' },
        physical_count: { type: 'number' },
        system_count: { type: 'number' },
        variance: { type: 'number' },
        remarks: { type: 'string' },
        coils_found: { type: 'array', items: { coil_barcode: 'string', found_at_placeholder_id: 'string', scanned_timestamp: 'datetime' } },
        non_traceable_coils: { type: 'array', items: { barcode: 'string', description: 'string', estimated_weight: 'number', condition: 'string', found_at_placeholder_id: 'string' } },
        empty_placeholders: { type: 'array', items: 'string' },
        status: { type: 'string', enum: ['in_progress', 'completed', 'reconciling', 'reconciled'], default: 'in_progress' }
      },
      relationships: []
    },
    { 
      name: 'CompanyProfile', 
      tableName: 'CompanyProfile',
      description: 'Company branding and configuration',
      schema: {
        company_name: { type: 'string' },
        company_logo_url: { type: 'string', format: 'uri' },
        developer_name: { type: 'string', default: 'Datanimics Technologies' },
        platform_name: { type: 'string', default: 'Industri Fusion' }
      },
      relationships: []
    },
    { 
      name: 'User', 
      tableName: 'Users',
      description: 'User accounts and profiles',
      schema: {
        full_name: { type: 'string', description: 'Built-in field' },
        email: { type: 'string', format: 'email', unique: true, description: 'Built-in field' },
        role: { type: 'string', enum: ['admin', 'user'], description: 'Built-in field' },
        username: { type: 'string' },
        phone: { type: 'string' },
        department: { type: 'string' },
        employee_id: { type: 'string' },
        custom_role: { type: 'string', enum: ['Operator', 'Supervisor', 'Manager', 'Admin'] },
        is_active: { type: 'boolean', default: true },
        last_login: { type: 'datetime' }
      },
      relationships: []
    }
  ];

  const integrations = [
    {
      package: 'Core',
      endpoints: [
        {
          name: 'InvokeLLM',
          description: 'Generates AI responses with optional web context',
          input: {
            prompt: { type: 'string', required: true },
            add_context_from_internet: { type: 'boolean', default: false },
            response_json_schema: { type: 'object', description: 'Expected JSON output schema' },
            file_urls: { type: 'array', items: 'string', description: 'File URLs for context' }
          },
          output: { type: 'object | string', description: 'JSON object if schema provided, else string' }
        },
        {
          name: 'SendEmail',
          description: 'Sends email notification',
          input: {
            from_name: { type: 'string' },
            to: { type: 'string', required: true, format: 'email' },
            subject: { type: 'string', required: true },
            body: { type: 'string', required: true }
          },
          output: { success: 'boolean' }
        },
        {
          name: 'UploadFile',
          description: 'Uploads file to public storage',
          input: {
            file: { type: 'binary', required: true }
          },
          output: {
            file_url: { type: 'string', format: 'uri' }
          }
        },
        {
          name: 'GenerateImage',
          description: 'Generate AI image from prompt',
          input: {
            prompt: { type: 'string', required: true }
          },
          output: {
            url: { type: 'string', format: 'uri' }
          }
        },
        {
          name: 'ExtractDataFromUploadedFile',
          description: 'Extract structured data from uploaded files (CSV, PDF, images)',
          input: {
            file_url: { type: 'string', required: true },
            json_schema: { type: 'object', required: true, description: 'Target JSON schema for extraction' }
          },
          output: {
            status: { type: 'string', enum: ['success', 'error'] },
            details: { type: 'string' },
            output: { type: 'array | object', description: 'Extracted data matching schema' }
          }
        },
        {
          name: 'UploadPrivateFile',
          description: 'Upload file to private storage',
          input: {
            file: { type: 'binary', required: true }
          },
          output: {
            file_uri: { type: 'string', description: 'Private file URI (not directly accessible)' }
          }
        },
        {
          name: 'CreateFileSignedUrl',
          description: 'Create temporary signed URL for private file',
          input: {
            file_uri: { type: 'string', required: true },
            expires_in: { type: 'number', default: 300, description: 'URL expiry in seconds' }
          },
          output: {
            signed_url: { type: 'string', format: 'uri', description: 'Temporary access URL' }
          }
        }
      ]
    }
  ];

  const businessLogic = {
    'Coil Assignment': {
      description: 'Logic for assigning coils to stacking positions',
      rules: [
        'Cannot assign coil if position is already occupied',
        'If enforce_layer_interlock is true for location: Layer 2+ positions require all supporting Layer 1 positions to be filled',
        'If enforce_layer_interlock is false: Can assign to any layer freely',
        'Coil can only be assigned if status is "incoming"',
        'Check position supported_by_ground_location_ids for layer dependencies'
      ],
      code_location: 'pages/StorageAssignment.js - assignCoilMutation'
    },
    'Coil Shuffling': {
      description: 'Logic for moving coils between positions',
      rules: [
        'Cannot shuffle if coils exist in upper layers (respects interlock setting)',
        'New position must be empty',
        'Creates CoilMovement record with type "shuffle"',
        'Updates current_stacking_position_id and last_moved_date',
        'Validates layer dependencies based on enforce_layer_interlock setting'
      ],
      code_location: 'pages/CoilShuffling.js - shuffleCoilMutation'
    },
    'Inspection Workflow': {
      description: 'Incoming and outgoing inspection process',
      rules: [
        'Incoming inspection performed during coil receipt',
        'Outgoing inspection before dispatch',
        'Inspection results linked to coil_barcode',
        'Photo evidence stored as URLs',
        'Overall status: Pass, Pass with Remarks, Fail, Quarantined'
      ],
      code_location: 'pages/CoilReceipt.js, pages/OutgoingInspection.js'
    },
    'Shipment Planning': {
      description: 'Dispatch and delivery management',
      rules: [
        'Shipment status flow: Planned → Loading → In Transit → Delivered',
        'Coils assigned via coil_barcodes array',
        'Total weight calculated automatically',
        'Outgoing inspection required before dispatch',
        'Updates coil status to "outgoing" then "shipped"'
      ],
      code_location: 'pages/Deliveries.js, pages/Dispatch.js'
    },
    'Stock Reconciliation': {
      description: 'Physical vs system inventory verification',
      rules: [
        'Scan coils at physical locations',
        'Compare with system records',
        'Handle missing coils (unassign or mark missing)',
        'Handle extra coils (assign to correct positions)',
        'Generate variance reports',
        'Update positions based on actual findings'
      ],
      code_location: 'pages/YardReconciliation.js'
    }
  };

  const authentication = {
    method: 'Base44 Platform Authentication',
    description: 'Built-in authentication handled by Base44 platform',
    endpoints: {
      'base44.auth.me()': {
        description: 'Get current authenticated user',
        returns: {
          id: 'string (GUID)',
          email: 'string',
          full_name: 'string',
          role: 'admin | user',
          created_date: 'datetime'
        }
      },
      'base44.auth.updateMe(data)': {
        description: 'Update current user profile',
        input: { custom_fields: 'object' }
      },
      'base44.auth.logout(redirectUrl?)': {
        description: 'Logout current user'
      },
      'base44.auth.isAuthenticated()': {
        description: 'Check if user is authenticated',
        returns: 'Promise<boolean>'
      }
    },
    authorization: {
      description: 'Role-based access control',
      roles: [
        {
          name: 'admin',
          permissions: [
            'Full access to all entities',
            'Can manage users',
            'Can configure system settings',
            'Can access all pages including User Administration'
          ]
        },
        {
          name: 'user',
          permissions: [
            'Read/write access to operational entities (Coils, Movements, Inspections)',
            'Cannot manage other users',
            'Cannot modify master data without permissions',
            'Standard operational access'
          ]
        }
      ],
      'entity_level_rules': {
        User: 'Admin users can list/update/delete all users. Regular users can only view/update their own record.'
      }
    }
  };

  const toggleEntity = (entityName) => {
    if (selectedEntities.includes(entityName)) {
      setSelectedEntities(selectedEntities.filter(e => e !== entityName));
    } else {
      setSelectedEntities([...selectedEntities, entityName]);
    }
  };

  const selectAll = () => {
    setSelectedEntities(entities.map(e => e.name));
  };

  const deselectAll = () => {
    setSelectedEntities([]);
  };

  // Enhanced SQL escaping for MS SQL Server
  const escapeSQLString = (value) => {
    if (value === null || value === undefined) return 'NULL';
    
    if (typeof value === 'boolean') {
      return value ? '1' : '0';
    }
    
    if (typeof value === 'number') {
      return value.toString();
    }
    
    if (value instanceof Date || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value))) {
      try {
        const date = new Date(value);
        if (!isNaN(date.getTime())) {
          const year = date.getFullYear();
          const month = String(date.getMonth() + 1).padStart(2, '0');
          const day = String(date.getDate()).padStart(2, '0');
          const hours = String(date.getHours()).padStart(2, '0');
          const minutes = String(date.getMinutes()).padStart(2, '0');
          const seconds = String(date.getSeconds()).padStart(2, '0');
          const ms = String(date.getMilliseconds()).padStart(3, '0');
          return `'${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${ms}'`;
        }
      } catch (e) {
        // Treat as string if date parsing fails
      }
    }
    
    if (Array.isArray(value) || (typeof value === 'object' && value !== null)) {
      const jsonString = JSON.stringify(value);
      return "N'" + jsonString.replace(/'/g, "''") + "'";
    }
    
    if (typeof value === 'string') {
      return "N'" + value.replace(/'/g, "''") + "'";
    }
    
    return 'NULL';
  };

  // Generate CREATE TABLE statement for MS SQL Server
  const generateTableSchema = (entity) => {
    let sql = `-- Table: ${entity.tableName}\n`;
    sql += `IF OBJECT_ID(N'dbo.${entity.tableName}', N'U') IS NOT NULL DROP TABLE dbo.${entity.tableName};\n`;
    sql += `CREATE TABLE dbo.${entity.tableName} (\n`;
    
    // Built-in fields
    sql += `  id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),\n`;
    sql += `  created_date DATETIME2 NOT NULL DEFAULT GETDATE(),\n`;
    sql += `  updated_date DATETIME2 NOT NULL DEFAULT GETDATE(),\n`;
    sql += `  created_by NVARCHAR(255) NULL,\n`;
    
    // Entity-specific fields
    Object.entries(entity.schema).forEach(([fieldName, fieldDef]) => {
      let sqlType = 'NVARCHAR(MAX)';
      
      if (fieldDef.type === 'string') {
        if (fieldDef.format === 'email') {
          sqlType = 'NVARCHAR(255)';
        } else if (fieldDef.enum) {
          sqlType = 'NVARCHAR(50)';
        } else {
          sqlType = 'NVARCHAR(MAX)';
        }
      } else if (fieldDef.type === 'number') {
        sqlType = 'DECIMAL(18, 2)';
      } else if (fieldDef.type === 'boolean') {
        sqlType = 'BIT';
      } else if (fieldDef.type === 'datetime') {
        sqlType = 'DATETIME2';
      } else if (fieldDef.type === 'date') {
        sqlType = 'DATE';
      } else if (fieldDef.type === 'array') {
        sqlType = 'NVARCHAR(MAX)';
      }
      
      const nullable = fieldDef.required ? 'NOT NULL' : 'NULL';
      const defaultValue = fieldDef.default !== undefined ? ` DEFAULT ${escapeSQLString(fieldDef.default)}` : '';
      
      sql += `  ${fieldName} ${sqlType} ${nullable}${defaultValue},\n`;
    });
    
    sql = sql.slice(0, -2) + '\n);\n\n';
    
    // Add indexes for foreign keys
    if (entity.relationships && entity.relationships.length > 0) {
      entity.relationships.forEach(rel => {
        sql += `CREATE INDEX IX_${entity.tableName}_${rel.field} ON dbo.${entity.tableName}(${rel.field});\n`;
      });
      sql += '\n';
    }
    
    // Add unique constraints
    Object.entries(entity.schema).forEach(([fieldName, fieldDef]) => {
      if (fieldDef.unique) {
        sql += `ALTER TABLE dbo.${entity.tableName} ADD CONSTRAINT UQ_${entity.tableName}_${fieldName} UNIQUE (${fieldName});\n`;
      }
    });
    
    sql += '\n';
    return sql;
  };

  // Generate INSERT statements
  const generateInsertSQL = (entity, records) => {
    if (!records || records.length === 0) {
      return `-- No data for ${entity.tableName}\n\n`;
    }
    
    let sql = `-- Data for ${entity.tableName} (${records.length} records)\n`;
    sql += `SET IDENTITY_INSERT dbo.${entity.tableName} OFF;\n`;
    sql += `GO\n\n`;
    
    records.forEach(record => {
      const fields = ['id', 'created_date', 'updated_date', 'created_by', ...Object.keys(entity.schema)];
      const values = fields.map(field => {
        if (field === 'id') {
          return `'${record.id || 'NEWID()'}'`;
        } else if (field === 'created_date' || field === 'updated_date') {
          return escapeSQLString(record[field] || new Date().toISOString());
        } else {
          return escapeSQLString(record[field]);
        }
      });
      
      sql += `INSERT INTO dbo.${entity.tableName} (${fields.join(', ')})\n`;
      sql += `VALUES (${values.join(', ')});\n`;
    });
    
    sql += 'GO\n\n';
    return sql;
  };

  // Main export function
  const handleExport = async () => {
    if (selectedEntities.length === 0) {
      setExportMessage({ type: 'error', text: 'Please select at least one entity to export.', context: 'data' });
      return;
    }

    setIsExporting(true);
    setExportMessage({ type: 'info', text: 'Fetching data from database...', context: 'data' });

    try {
      let sqlOutput = `-- CoilYard Pro SQL Server Export
-- Generated: ${new Date().toISOString()}
-- Selected Entities: ${selectedEntities.join(', ')}
-- 
-- IMPORTANT: This export includes both schema and data
-- Execute this script in your Microsoft SQL Server instance
--\n\n`;

      sqlOutput += `-- ==============================================\n`;
      sqlOutput += `-- SECTION 1: CREATE TABLES\n`;
      sqlOutput += `-- ==============================================\n\n`;

      // Generate all table schemas first
      for (const entityName of selectedEntities) {
        const entity = entities.find(e => e.name === entityName);
        if (entity) {
          sqlOutput += generateTableSchema(entity);
        }
      }

      sqlOutput += `-- ==============================================\n`;
      sqlOutput += `-- SECTION 2: INSERT DATA\n`;
      sqlOutput += `-- ==============================================\n\n`;

      // Fetch and generate insert statements for each entity
      for (const entityName of selectedEntities) {
        const entity = entities.find(e => e.name === entityName);
        if (!entity) continue;

        setExportMessage({
          type: 'info',
          text: `Exporting ${entity.tableName}...`,
          context: 'data'
        });

        try {
          const records = await base44.entities[entityName].list();
          sqlOutput += generateInsertSQL(entity, records);
        } catch (error) {
          console.error(`Error fetching ${entityName}:`, error);
          sqlOutput += `-- Error fetching data for ${entity.tableName}: ${error.message}\n\n`;
        }
      }

      sqlOutput += `-- ==============================================\n`;
      sqlOutput += `-- EXPORT COMPLETE\n`;
      sqlOutput += `-- Total Entities: ${selectedEntities.length}\n`;
      sqlOutput += `-- ==============================================\n`;

      // Create and download the file
      const blob = new Blob([sqlOutput], { type: 'text/plain' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
      a.download = `CoilYard_Export_${timestamp}.sql`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      setExportMessage({
        type: 'success',
        text: `✓ Successfully exported ${selectedEntities.length} entities with data and schema!`,
        context: 'data'
      });
    } catch (error) {
      console.error('Export error:', error);
      setExportMessage({
        type: 'error',
        text: `Export failed: ${error.message}`,
        context: 'data'
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Generate OpenAPI 3.0 Specification
  const generateOpenAPISpec = () => {
    const spec = {
      openapi: '3.0.3',
      info: {
        title: 'CoilYard Pro API Documentation',
        version: '1.0.0',
        description: 'Complete API specification for CoilYard Pro steel coil management system built on Base44 platform',
        contact: {
          name: 'API Support',
          email: 'support@example.com'
        }
      },
      servers: [
        {
          url: 'https://api.base44.com/v1',
          description: 'Base44 Production API'
        },
        {
          url: 'http://localhost:3000/api',
          description: 'Local Development Server'
        }
      ],
      tags: entities.map(e => ({
        name: e.name,
        description: e.description
      })).concat([
        { name: 'Authentication', description: 'Authentication and authorization endpoints' },
        { name: 'Integrations', description: 'Third-party integrations and utilities' }
      ]),
      paths: {},
      components: {
        schemas: {},
        securitySchemes: {
          BearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Base44 platform authentication token'
          }
        }
      },
      security: [{ BearerAuth: [] }]
    };

    // Generate schemas and paths for each entity
    entities.forEach(entity => {
      const schemaProperties = {
        id: {
          type: 'string',
          format: 'uuid',
          description: 'Unique identifier (GUID)',
          readOnly: true
        },
        created_date: {
          type: 'string',
          format: 'date-time',
          description: 'Record creation timestamp',
          readOnly: true
        },
        updated_date: {
          type: 'string',
          format: 'date-time',
          description: 'Last update timestamp',
          readOnly: true
        },
        created_by: {
          type: 'string',
          format: 'email',
          description: 'Email of user who created the record',
          readOnly: true
        }
      };

      const required = ['id', 'created_date'];

      Object.entries(entity.schema).forEach(([fieldName, fieldDef]) => {
        const property = {
          description: fieldDef.description || fieldName
        };

        if (fieldDef.type === 'string') {
          property.type = 'string';
          if (fieldDef.format) property.format = fieldDef.format;
          if (fieldDef.enum) property.enum = fieldDef.enum;
          if (fieldDef.default) property.default = fieldDef.default;
        } else if (fieldDef.type === 'number') {
          property.type = 'number';
        } else if (fieldDef.type === 'boolean') {
          property.type = 'boolean';
          if (fieldDef.default !== undefined) property.default = fieldDef.default;
        } else if (fieldDef.type === 'datetime') {
          property.type = 'string';
          property.format = 'date-time';
        } else if (fieldDef.type === 'date') {
          property.type = 'string';
          property.format = 'date';
        } else if (fieldDef.type === 'array') {
          property.type = 'array';
          if (fieldDef.items === 'string') {
            property.items = { type: 'string' };
          } else if (typeof fieldDef.items === 'object') {
            property.items = {
              type: 'object',
              properties: {}
            };
            Object.entries(fieldDef.items).forEach(([key, value]) => {
              if (typeof value === 'string') {
                property.items.properties[key] = { type: value };
              } else {
                property.items.properties[key] = value;
              }
            });
          }
        }

        if (fieldDef.foreignKey) {
          property['x-foreign-key'] = fieldDef.foreignKey;
        }

        schemaProperties[fieldName] = property;

        if (fieldDef.required) {
          required.push(fieldName);
        }
      });

      spec.components.schemas[entity.name] = {
        type: 'object',
        properties: schemaProperties,
        required: required,
        'x-table-name': entity.tableName,
        'x-relationships': entity.relationships
      };

      // Generate CRUD endpoints
      const entityPath = `/entities/${entity.name}`;
      
      spec.paths[entityPath] = {
        get: {
          tags: [entity.name],
          summary: `List all ${entity.name} records`,
          description: `Retrieve all ${entity.name} entities with optional sorting and pagination`,
          parameters: [
            {
              name: 'sort',
              in: 'query',
              description: 'Sort field (prefix with - for descending)',
              schema: { type: 'string', example: '-created_date' }
            },
            {
              name: 'limit',
              in: 'query',
              description: 'Maximum number of records to return',
              schema: { type: 'integer', default: 100 }
            }
          ],
          responses: {
            '200': {
              description: 'Successful response',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: { $ref: `#/components/schemas/${entity.name}` }
                  }
                }
              }
            },
            '401': { description: 'Unauthorized' },
            '500': { description: 'Server error' }
          }
        },
        post: {
          tags: [entity.name],
          summary: `Create new ${entity.name} record`,
          description: `Create a new ${entity.name} entity`,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: `#/components/schemas/${entity.name}` }
              }
            }
          },
          responses: {
            '201': {
              description: 'Created successfully',
              content: {
                'application/json': {
                  schema: { $ref: `#/components/schemas/${entity.name}` }
                }
              }
            },
            '400': { description: 'Invalid input' },
            '401': { description: 'Unauthorized' },
            '500': { description: 'Server error' }
          }
        }
      };

      spec.paths[`${entityPath}/{id}`] = {
        get: {
          tags: [entity.name],
          summary: `Get ${entity.name} by ID`,
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'string', format: 'uuid' }
            }
          ],
          responses: {
            '200': {
              description: 'Successful response',
              content: {
                'application/json': {
                  schema: { $ref: `#/components/schemas/${entity.name}` }
                }
              }
            },
            '404': { description: 'Not found' },
            '401': { description: 'Unauthorized' }
          }
        },
        put: {
          tags: [entity.name],
          summary: `Update ${entity.name} by ID`,
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'string', format: 'uuid' }
            }
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: `#/components/schemas/${entity.name}` }
              }
            }
          },
          responses: {
            '200': {
              description: 'Updated successfully',
              content: {
                'application/json': {
                  schema: { $ref: `#/components/schemas/${entity.name}` }
                }
              }
            },
            '400': { description: 'Invalid input' },
            '404': { description: 'Not found' },
            '401': { description: 'Unauthorized' }
          }
        },
        delete: {
          tags: [entity.name],
          summary: `Delete ${entity.name} by ID`,
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'string', format: 'uuid' }
            }
          ],
          responses: {
            '204': { description: 'Deleted successfully' },
            '404': { description: 'Not found' },
            '401': { description: 'Unauthorized' }
          }
        }
      };

      spec.paths[`${entityPath}/filter`] = {
        post: {
          tags: [entity.name],
          summary: `Filter ${entity.name} records`,
          description: `Query ${entity.name} entities with filter conditions`,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  description: 'Filter conditions (field: value pairs)',
                  example: { status: 'in_yard', priority: 'high' }
                }
              }
            }
          },
          parameters: [
            {
              name: 'sort',
              in: 'query',
              schema: { type: 'string' }
            },
            {
              name: 'limit',
              in: 'query',
              schema: { type: 'integer' }
            }
          ],
          responses: {
            '200': {
              description: 'Filtered results',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: { $ref: `#/components/schemas/${entity.name}` }
                  }
                }
              }
            },
            '401': { description: 'Unauthorized' }
          }
        }
      };

      spec.paths[`${entityPath}/bulk`] = {
        post: {
          tags: [entity.name],
          summary: `Bulk create ${entity.name} records`,
          description: `Create multiple ${entity.name} entities in one request`,
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: `#/components/schemas/${entity.name}` }
                }
              }
            }
          },
          responses: {
            '201': {
              description: 'Created successfully',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: { $ref: `#/components/schemas/${entity.name}` }
                  }
                }
              }
            },
            '400': { description: 'Invalid input' },
            '401': { description: 'Unauthorized' }
          }
        }
      };

      spec.paths[`${entityPath}/schema`] = {
        get: {
          tags: [entity.name],
          summary: `Get ${entity.name} JSON schema`,
          description: `Retrieve the JSON schema definition for ${entity.name}`,
          responses: {
            '200': {
              description: 'Schema definition',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    description: 'JSON Schema definition'
                  }
                }
              }
            }
          }
        }
      };
    });

    // Add authentication endpoints
    spec.paths['/auth/me'] = {
      get: {
        tags: ['Authentication'],
        summary: 'Get current user',
        description: 'Retrieve authenticated user information',
        responses: {
          '200': {
            description: 'Current user details',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    id: { type: 'string', format: 'uuid' },
                    email: { type: 'string', format: 'email' },
                    full_name: { type: 'string' },
                    role: { type: 'string', enum: ['admin', 'user'] },
                    created_date: { type: 'string', format: 'date-time' }
                  }
                }
              }
            }
          },
          '401': { description: 'Not authenticated' }
        }
      }
    };

    spec.paths['/auth/me/update'] = {
      put: {
        tags: ['Authentication'],
        summary: 'Update current user',
        description: 'Update authenticated user profile',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                description: 'Fields to update'
              }
            }
          }
        },
        responses: {
          '200': { description: 'Updated successfully' },
          '401': { description: 'Not authenticated' }
        }
      }
    };

    spec.paths['/auth/logout'] = {
      post: {
        tags: ['Authentication'],
        summary: 'Logout',
        description: 'Terminate current user session',
        responses: {
          '200': { description: 'Logged out successfully' }
        }
      }
    };

    // Add integration endpoints
    integrations.forEach(pkg => {
      pkg.endpoints.forEach(endpoint => {
        const path = `/integrations/${pkg.package}/${endpoint.name}`;
        spec.paths[path] = {
          post: {
            tags: ['Integrations'],
            summary: endpoint.name,
            description: endpoint.description,
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: endpoint.input,
                    required: Object.entries(endpoint.input)
                      .filter(([, def]) => def.required)
                      .map(([name]) => name)
                  }
                }
              }
            },
            responses: {
              '200': {
                description: 'Success',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: endpoint.output
                    }
                  }
                }
              },
              '400': { description: 'Invalid input' },
              '401': { description: 'Unauthorized' },
              '500': { description: 'Server error' }
            }
          }
        };
      });
    });

    // Add custom metadata
    spec['x-business-logic'] = businessLogic;
    spec['x-authentication'] = authentication;
    spec['x-integrations-detail'] = integrations;

    return spec;
  };

  const handleExportAPI = async () => {
    setIsExportingAPI(true);
    setExportMessage(null);

    try {
      setExportMessage({ type: 'info', text: 'Generating API documentation...', context: 'api' });

      const openAPISpec = generateOpenAPISpec();

      const blob = new Blob([JSON.stringify(openAPISpec, null, 2)], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
      a.download = `CoilYard_API_OpenAPI_${timestamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      setExportMessage({
        type: 'success',
        text: `✓ API documentation exported successfully! OpenAPI 3.0 specification with ${entities.length} entities and complete business logic.`,
        context: 'api'
      });
    } catch (error) {
      console.error('API export error:', error);
      setExportMessage({
        type: 'error',
        text: `Export failed: ${error.message}`,
        context: 'api'
      });
    } finally {
      setIsExportingAPI(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 bg-slate-50 min-h-screen">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <Database className="w-8 h-8 text-blue-900" />
            Data & API Export
          </h1>
          <p className="text-slate-600 mt-2">
            Export your data or API documentation for migration and integration
          </p>
        </div>

        <Tabs defaultValue="data" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="data">
              <Database className="w-4 h-4 mr-2" />
              Data Export (SQL)
            </TabsTrigger>
            <TabsTrigger value="api">
              <Code className="w-4 h-4 mr-2" />
              API Documentation
            </TabsTrigger>
          </TabsList>

          <TabsContent value="data">
            {exportMessage && exportMessage.context === 'data' && (
              <Alert className={`mb-6 ${
                exportMessage.type === 'success' ? 'bg-emerald-50 border-emerald-200' :
                exportMessage.type === 'error' ? 'bg-red-50 border-red-200' :
                'bg-blue-50 border-blue-200'
              }`}>
                {exportMessage.type === 'success' ? <CheckCircle className="h-4 w-4 text-emerald-600" /> :
                 exportMessage.type === 'error' ? <AlertCircle className="h-4 w-4 text-red-600" /> :
                 <Loader2 className="h-4 w-4 text-blue-600 animate-spin" />}
                <AlertDescription className={
                  exportMessage.type === 'success' ? 'text-emerald-900' :
                  exportMessage.type === 'error' ? 'text-red-900' :
                  'text-blue-900'
                }>
                  {exportMessage.text}
                </AlertDescription>
              </Alert>
            )}

            <Card className="shadow-lg border-none mb-6">
              <CardHeader>
                <CardTitle>Select Entities to Export</CardTitle>
                <CardDescription>
                  Choose which data tables you want to export to SQL Server format
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2 mb-4">
                  <Button onClick={selectAll} variant="outline" size="sm">
                    Select All
                  </Button>
                  <Button onClick={deselectAll} variant="outline" size="sm">
                    Deselect All
                  </Button>
                  <Badge variant="secondary" className="ml-auto">
                    {selectedEntities.length} / {entities.length} selected
                  </Badge>
                </div>
                
                <div className="grid md:grid-cols-2 gap-3">
                  {entities.map((entity) => (
                    <div
                      key={entity.name}
                      className="flex items-start space-x-3 p-3 rounded-lg border hover:bg-slate-50 cursor-pointer"
                      onClick={() => toggleEntity(entity.name)}
                    >
                      <Checkbox
                        checked={selectedEntities.includes(entity.name)}
                        onCheckedChange={() => toggleEntity(entity.name)}
                        className="mt-1"
                      />
                      <div className="flex-1">
                        <Label className="cursor-pointer font-semibold">
                          {entity.tableName}
                        </Label>
                        <p className="text-xs text-slate-500 mt-1">
                          {entity.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <Button
                  onClick={handleExport}
                  disabled={isExporting || selectedEntities.length === 0}
                  className="w-full bg-blue-900 hover:bg-blue-800"
                  size="lg"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Exporting Data...
                    </>
                  ) : (
                    <>
                      <Download className="w-5 h-5 mr-2" />
                      Export to SQL Server ({selectedEntities.length} entities)
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            <Card className="shadow-lg border-none bg-blue-50 border-blue-200">
              <CardHeader>
                <CardTitle className="text-blue-900">📘 SQL Export Format</CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-2 text-slate-700">
                <p>✓ <strong>CREATE TABLE</strong> statements with proper column types</p>
                <p>✓ <strong>INSERT</strong> statements with all your data</p>
                <p>✓ <strong>GUID</strong> generation for primary keys</p>
                <p>✓ <strong>DATETIME2</strong> format for all timestamps</p>
                <p>✓ <strong>Unicode support</strong> with N prefix for strings</p>
                <p>✓ <strong>Foreign key indexes</strong> for better query performance</p>
                <p>✓ <strong>Unique constraints</strong> where applicable</p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="api">
            {exportMessage && exportMessage.context === 'api' && (
              <Alert className={`mb-6 ${
                exportMessage.type === 'success' ? 'bg-emerald-50 border-emerald-200' :
                exportMessage.type === 'error' ? 'bg-red-50 border-red-200' :
                'bg-blue-50 border-blue-200'
              }`}>
                {exportMessage.type === 'success' ? <CheckCircle className="h-4 w-4 text-emerald-600" /> :
                 exportMessage.type === 'error' ? <AlertCircle className="h-4 w-4 text-red-600" /> :
                 <Loader2 className="h-4 w-4 text-blue-600 animate-spin" />}
                <AlertDescription className={
                  exportMessage.type === 'success' ? 'text-emerald-900' :
                  exportMessage.type === 'error' ? 'text-red-900' :
                  'text-blue-900'
                }>
                  {exportMessage.text}
                </AlertDescription>
              </Alert>
            )}

            <Card className="shadow-lg border-none mb-6 bg-indigo-50 border-indigo-200">
              <CardHeader>
                <CardTitle className="text-indigo-900 flex items-center gap-2">
                  <FileJson className="w-5 h-5" />
                  API Documentation Export
                </CardTitle>
                <CardDescription>
                  Complete OpenAPI 3.0 specification for backend recreation
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="font-semibold mb-2 text-indigo-900">✓ What's Included</p>
                    <ul className="list-disc list-inside space-y-1 text-xs ml-2 text-slate-700">
                      <li>{entities.length} entity schemas with all fields</li>
                      <li>Complete CRUD endpoints for each entity</li>
                      <li>Foreign key relationships documented</li>
                      <li>Authentication & authorization rules</li>
                      <li>Business logic and validation rules</li>
                      <li>Integration endpoints (File upload, AI, Email)</li>
                    </ul>
                  </div>
                  <div>
                    <p className="font-semibold mb-2 text-indigo-900">✓ Export Format</p>
                    <ul className="list-disc list-inside space-y-1 text-xs ml-2 text-slate-700">
                      <li>OpenAPI 3.0.3 standard format</li>
                      <li>JSON schema for all data types</li>
                      <li>Request/response examples</li>
                      <li>Field descriptions and constraints</li>
                      <li>Custom business logic metadata</li>
                      <li>Ready for Swagger/Postman import</li>
                    </ul>
                  </div>
                </div>

                <div className="bg-white border border-indigo-200 rounded-lg p-4">
                  <p className="text-sm font-semibold mb-2 text-indigo-900">API Coverage Summary:</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                    <div>
                      <p className="text-2xl font-bold text-indigo-600">{entities.length}</p>
                      <p className="text-xs text-slate-600">Entities</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-indigo-600">{entities.length * 6}</p>
                      <p className="text-xs text-slate-600">Endpoints</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-indigo-600">{integrations.reduce((sum, pkg) => sum + pkg.endpoints.length, 0)}</p>
                      <p className="text-xs text-slate-600">Integrations</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-indigo-600">{Object.keys(businessLogic).length}</p>
                      <p className="text-xs text-slate-600">Business Rules</p>
                    </div>
                  </div>
                </div>

                <Button
                  onClick={handleExportAPI}
                  disabled={isExportingAPI}
                  className="w-full bg-indigo-600 hover:bg-indigo-700"
                  size="lg"
                >
                  {isExportingAPI ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Generating API Documentation...
                    </>
                  ) : (
                    <>
                      <Download className="w-5 h-5 mr-2" />
                      Export OpenAPI 3.0 Specification
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            <Card className="shadow-lg border-none bg-blue-50 border-blue-200">
              <CardHeader>
                <CardTitle className="text-blue-900">📘 How to Use the API Documentation</CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-3 text-slate-700">
                <div className="space-y-2">
                  <p className="font-semibold">1. Import into Development Tools</p>
                  <p className="text-xs ml-4">
                    • <strong>Swagger Editor:</strong> Import the JSON file at editor.swagger.io for interactive API documentation
                    <br />
                    • <strong>Postman:</strong> Import as OpenAPI 3.0 collection for API testing
                    <br />
                    • <strong>VS Code:</strong> Use OpenAPI extensions for code generation
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-semibold">2. Generate Backend Code</p>
                  <p className="text-xs ml-4">
                    Use tools like <code className="bg-white px-2 py-1 rounded">openapi-generator</code> or <code className="bg-white px-2 py-1 rounded">swagger-codegen</code> to generate server stubs in your preferred language (Node.js, Python, Java, C#, etc.)
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-semibold">3. Implement Business Logic</p>
                  <p className="text-xs ml-4">
                    The exported specification includes custom <code className="bg-white px-2 py-1 rounded">x-business-logic</code> metadata describing all validation rules and workflows. Implement these in your backend handlers.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-semibold">4. Database Schema Creation</p>
                  <p className="text-xs ml-4">
                    Each entity schema includes <code className="bg-white px-2 py-1 rounded">x-table-name</code> and <code className="bg-white px-2 py-1 rounded">x-relationships</code> metadata. Use these to create your database tables with proper foreign keys. Combine with the SQL Data Export for complete migration.
                  </p>
                </div>

                <div className="bg-orange-100 border border-orange-300 rounded p-3 mt-4">
                  <p className="font-semibold text-orange-900 text-sm">💡 Pro Tip:</p>
                  <p className="text-xs text-orange-800 mt-1">
                    Export both the API Documentation (this tab) and the SQL Data Export. The API spec tells you HOW to build the backend, and the SQL export gives you the actual data to migrate.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-lg border-none mt-6">
              <CardHeader>
                <CardTitle className="text-sm">Entity Endpoints Preview</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 text-xs">
                  {entities.slice(0, 5).map(entity => (
                    <div key={entity.name} className="p-3 bg-slate-50 rounded border">
                      <p className="font-semibold text-slate-900">{entity.name}</p>
                      <p className="text-slate-600 text-[10px] mb-2">{entity.description}</p>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="outline" className="text-[9px]">GET /entities/{entity.name}</Badge>
                        <Badge variant="outline" className="text-[9px]">POST /entities/{entity.name}</Badge>
                        <Badge variant="outline" className="text-[9px]">PUT /entities/{entity.name}/:id</Badge>
                        <Badge variant="outline" className="text-[9px]">DELETE /entities/{entity.name}/:id</Badge>
                        <Badge variant="outline" className="text-[9px]">POST /entities/{entity.name}/filter</Badge>
                        <Badge variant="outline" className="text-[9px]">POST /entities/{entity.name}/bulk</Badge>
                      </div>
                    </div>
                  ))}
                  <p className="text-center text-slate-500 pt-2">
                    + {entities.length - 5} more entities with complete CRUD operations
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}