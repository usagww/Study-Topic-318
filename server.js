const express = require('express');
const cors = require('cors');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// ✅ CHANGE THIS LINE - point to public folder
const EXCEL_FILE = 'public/dataset_group.xlsx';
const SHEET_NAME = 'datasets with group';

// Rest of your server.js code remains the same...
console.log('🔍 Excel file path:', path.resolve(EXCEL_FILE));

// Ensure Excel file exists
function ensureExcelFile() {
    if (!fs.existsSync(EXCEL_FILE)) {
        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.aoa_to_sheet([
            ['Group Name', 'Item Name']
        ]);
        XLSX.utils.book_append_sheet(workbook, worksheet, SHEET_NAME);
        XLSX.writeFile(workbook, EXCEL_FILE);
    }
}

// GET all groups
app.get('/api/groups', (req, res) => {
    try {
        ensureExcelFile();
        const workbook = XLSX.readFile(EXCEL_FILE);
        const worksheet = workbook.Sheets[SHEET_NAME];
        const data = XLSX.utils.sheet_to_json(worksheet);

        // Group by Group Name
        const groups = {};
        data.forEach(row => {
            const group = row['Group Name'];
            const item = row['Item Name'];
            if (group) {
                if (!groups[group]) groups[group] = [];
                if (item) groups[group].push(item);
            }
        });

        res.json({ success: true, groups });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// POST new group with items
app.post('/api/groups', (req, res) => {
  try {
    const { groupName, items } = req.body;
    
    console.log('📨 Received save request:', { groupName, items });

    ensureExcelFile();
    const workbook = XLSX.readFile(EXCEL_FILE);
    
    // ADD THESE DEBUG LINES:
    console.log('📋 Sheet names:', workbook.SheetNames);
    const worksheet = workbook.Sheets[SHEET_NAME];
    console.log('📄 Worksheet range:', worksheet['!ref']);
    
    // Try different parsing methods:
    let existingData = [];
    try {
      existingData = XLSX.utils.sheet_to_json(worksheet);
      console.log('📊 JSON data:', existingData);
    } catch (e) {
      console.log('❌ JSON parse failed, trying raw data');
      existingData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      console.log('📊 Raw data:', existingData);
    }

// Add new items - SIMPLE VERSION (only creates needed rows)
items.forEach(item => {
  existingData.push({
    'Group Name': groupName,
    'Item Name': item
  });
});

    console.log('💾 Saving total rows:', existingData.length);

    // Save back to Excel
    const newWorksheet = XLSX.utils.json_to_sheet(existingData);
    workbook.Sheets[SHEET_NAME] = newWorksheet;
    XLSX.writeFile(workbook, EXCEL_FILE);

    console.log('✅ Save completed');

    res.json({ 
      success: true, 
      message: `Group "${groupName}" saved with ${items.length} items` 
    });

  } catch (error) {
    console.error('❌ Save error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST bulk groups (for drag-drop interface)
app.post('/api/groups/bulk', (req, res) => {
    try {
        const { groups } = req.body;
        
        if (!groups || !Array.isArray(groups)) {
            return res.status(400).json({ 
                success: false, 
                error: 'Groups array is required' 
            });
        }

        ensureExcelFile();
        
        // Convert to Excel format: [['Group Name', 'Item Name'], ...]
        const excelData = [
            ['Group Name', 'Item Name']  // Header row
        ];
        
        groups.forEach(item => {
            excelData.push([item.groupName, item.item]);
        });

        // Save to Excel
        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.aoa_to_sheet(excelData);
        XLSX.utils.book_append_sheet(workbook, worksheet, SHEET_NAME);
        XLSX.writeFile(workbook, EXCEL_FILE);

        res.json({ 
            success: true, 
            message: `Saved ${groups.length} items to Excel` 
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// DELETE a group
app.delete('/api/groups/:groupName', (req, res) => {
    try {
        const groupName = req.params.groupName;
        
        ensureExcelFile();
        const workbook = XLSX.readFile(EXCEL_FILE);
        const worksheet = workbook.Sheets[SHEET_NAME];
        let data = XLSX.utils.sheet_to_json(worksheet);

        // Filter out the group to delete
        data = data.filter(row => row['Group Name'] !== groupName);

        // Save back to Excel
        const newWorksheet = XLSX.utils.json_to_sheet(data);
        workbook.Sheets[SHEET_NAME] = newWorksheet;
        XLSX.writeFile(workbook, EXCEL_FILE);

        res.json({ 
            success: true, 
            message: `Group "${groupName}" deleted` 
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'Backend is running' });
});

// ↓↓↓ ADD THIS CODE FOR SERVING REACT FRONTEND ↓↓↓

// Serve static files from React build folder
app.use(express.static(path.join(__dirname, 'build')));

// Catch-all handler: send React app for any other request
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'build', 'index.html'));
});

// ↑↑↑ END OF ADDED CODE ↑↑↑

app.listen(PORT, () => {
    console.log(`Node.js backend running on http://localhost:${PORT}`);
    ensureExcelFile();
});